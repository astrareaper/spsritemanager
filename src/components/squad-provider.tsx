"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";
import type { Ownership, Profile, Season, Slot, Sprite, SpriteSeason } from "@/lib/types";
import { ClaimScreen } from "./claim-screen";
import { FullScreenMessage } from "./full-screen-message";

type OwnershipRow = Ownership & { acquired_at: string };

export type Member = Profile & {
  player_name: string;
  claimed_at: string | null;
  color: string;
};

type SquadState = {
  meId: string;
  me: Member;
  members: Member[];
  sprites: Sprite[];
  /** Seasons, newest first. Empty if the seasons tables aren't set up yet. */
  seasons: Season[];
  spriteSeasons: SpriteSeason[];
  ownership: OwnershipRow[];
  /** sprite id -> set of user ids that own it */
  ownersBySprite: Map<number, Set<string>>;
  /** user id -> set of sprite ids they own */
  spritesByUser: Map<string, Set<number>>;
  pending: Set<number>;
  toggle: (spriteId: number) => Promise<void>;
  /** Upload a picture for a sprite (stored in Supabase Storage) and save it. */
  uploadImage: (spriteId: number, file: File) => Promise<boolean>;
  error: string | null;
  clearError: () => void;
};

const SquadContext = createContext<SquadState | null>(null);

export function useSquad(): SquadState {
  const ctx = useContext(SquadContext);
  if (!ctx) throw new Error("useSquad must be used inside <SquadProvider>");
  return ctx;
}

const MEMBER_COLORS = ["#38bdf8", "#a3e635", "#fb7185", "#c084fc", "#fbbf24", "#2dd4bf"];

/** Supabase returns max 1000 rows per request, so page through bigger tables. */
async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const pageSize = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return out;
}

type Loaded =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "claim"; slots: Slot[] }
  | {
      status: "ready";
      meId: string;
      slots: Slot[];
      profiles: Profile[];
      sprites: Sprite[];
      seasons: Season[];
      spriteSeasons: SpriteSeason[];
      ownership: OwnershipRow[];
    };

export function SquadProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Loaded>({ status: "loading" });
  const [pending, setPending] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const supabaseRef = useRef<SupabaseClient | null>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    if (!SUPABASE_URL || !SUPABASE_KEY) {
      const missing = [
        !SUPABASE_URL && "NEXT_PUBLIC_SUPABASE_URL",
        !SUPABASE_KEY && "NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)",
      ].filter(Boolean);
      setState({
        status: "error",
        message: `This build is missing: ${missing.join(" and ")}. Add it in Vercel → Settings → Environment Variables (type Config, Production checked), then redeploy.`,
      });
      return;
    }
    try {
      const sb = (supabaseRef.current ??= getSupabase());
      const {
        data: { user },
      } = await sb.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: slots, error: slotErr } = await sb
        .from("slots")
        .select("player_name, claimed_by, claimed_at")
        .order("player_name");
      if (slotErr) throw new Error(slotErr.message);

      if (!slots?.some((s) => s.claimed_by === user.id)) {
        setState({ status: "claim", slots: slots ?? [] });
        return;
      }

      // Seasons are optional: if 05_seasons.sql hasn't been run yet, the app just shows everything.
      const seasonsQuery = Promise.all([
        sb.from("seasons").select("id, name, short, sort, is_current").order("sort", { ascending: false }),
        fetchAll<SpriteSeason>((a, b) =>
          sb.from("sprite_seasons").select("sprite_id, season_id, position").range(a, b),
        ),
      ])
        .then(([{ data, error }, lineup]) => (error ? { seasons: [], lineup: [] } : { seasons: data ?? [], lineup }))
        .catch(() => ({ seasons: [] as Season[], lineup: [] as SpriteSeason[] }));

      const [profiles, sprites, ownership, seasonData] = await Promise.all([
        fetchAll<Profile>((a, b) =>
          sb.from("profiles").select("id, display_name, avatar_url, player_name").range(a, b),
        ),
        fetchAll<Sprite>((a, b) => sb.from("sprites").select("*").order("id").range(a, b)),
        fetchAll<OwnershipRow>((a, b) =>
          sb.from("ownership").select("user_id, sprite_id, acquired_at").range(a, b),
        ),
        seasonsQuery,
      ]);

      setState({
        status: "ready",
        meId: user.id,
        slots,
        profiles,
        sprites,
        seasons: seasonData.seasons,
        spriteSeasons: seasonData.lineup,
        ownership,
      });
    } catch (e) {
      setState({ status: "error", message: e instanceof Error ? e.message : String(e) });
    }
  }, [router]);

  // Initial load + refresh when you come back to the tab
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- kicking off the async load
    void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  // Live updates when a teammate registers a sprite or a new sprite is added
  const ready = state.status === "ready";
  useEffect(() => {
    if (!ready) return;
    const sb = (supabaseRef.current ??= getSupabase());
    const channel = sb
      .channel("squad-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ownership" },
        (payload) => {
          setState((prev) => {
            if (prev.status !== "ready") return prev;
            if (payload.eventType === "INSERT") {
              const row = payload.new as OwnershipRow;
              if (prev.ownership.some((o) => o.user_id === row.user_id && o.sprite_id === row.sprite_id)) {
                return prev;
              }
              return { ...prev, ownership: [...prev.ownership, row] };
            }
            if (payload.eventType === "DELETE") {
              const row = payload.old as Partial<OwnershipRow>;
              return {
                ...prev,
                ownership: prev.ownership.filter(
                  (o) => !(o.user_id === row.user_id && o.sprite_id === row.sprite_id),
                ),
              };
            }
            return prev;
          });
        },
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sprites" }, (payload) => {
        setState((prev) => {
          if (prev.status !== "ready") return prev;
          const s = payload.new as Sprite;
          return { ...prev, sprites: prev.sprites.map((x) => (x.id === s.id ? { ...x, ...s } : x)) };
        });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "sprite_seasons" }, (payload) => {
        setState((prev) => {
          if (prev.status !== "ready") return prev;
          const row = payload.new as SpriteSeason;
          if (prev.spriteSeasons.some((x) => x.sprite_id === row.sprite_id && x.season_id === row.season_id)) return prev;
          return { ...prev, spriteSeasons: [...prev.spriteSeasons, row] };
        });
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "sprites" }, (payload) => {
        setState((prev) => {
          if (prev.status !== "ready") return prev;
          const s = payload.new as Sprite;
          if (prev.sprites.some((x) => x.id === s.id)) return prev;
          return { ...prev, sprites: [...prev.sprites, s].sort((a, b) => a.id - b.id) };
        });
      })
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [ready]);

  const toggle = useCallback(
    async (spriteId: number) => {
      if (state.status !== "ready") return;
      const meId = state.meId;
      const owned = state.ownership.some((o) => o.user_id === meId && o.sprite_id === spriteId);
      const sb = (supabaseRef.current ??= getSupabase());

      setPending((p) => new Set(p).add(spriteId));
      // Optimistic update
      setState((prev) =>
        prev.status !== "ready"
          ? prev
          : {
              ...prev,
              ownership: owned
                ? prev.ownership.filter((o) => !(o.user_id === meId && o.sprite_id === spriteId))
                : [...prev.ownership, { user_id: meId, sprite_id: spriteId, acquired_at: new Date().toISOString() }],
            },
      );

      const { error: err } = owned
        ? await sb.from("ownership").delete().match({ user_id: meId, sprite_id: spriteId })
        : await sb.from("ownership").upsert(
            { user_id: meId, sprite_id: spriteId },
            { onConflict: "user_id,sprite_id", ignoreDuplicates: true },
          );

      if (err) {
        // Roll back
        setState((prev) =>
          prev.status !== "ready"
            ? prev
            : {
                ...prev,
                ownership: owned
                  ? [...prev.ownership, { user_id: meId, sprite_id: spriteId, acquired_at: new Date().toISOString() }]
                  : prev.ownership.filter((o) => !(o.user_id === meId && o.sprite_id === spriteId)),
              },
        );
        setError(`Couldn't save that change: ${err.message}`);
      }
      setPending((p) => {
        const next = new Set(p);
        next.delete(spriteId);
        return next;
      });
    },
    [state],
  );

  const uploadImage = useCallback(async (spriteId: number, file: File): Promise<boolean> => {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
      setError("Pictures must be PNG, JPG, WEBP or GIF.");
      return false;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("That picture is over 2 MB. Try a smaller one.");
      return false;
    }
    const sb = (supabaseRef.current ??= getSupabase());
    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${spriteId}-${Date.now()}.${ext}`;

    const { error: upErr } = await sb.storage
      .from("sprite-images")
      .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
    if (upErr) {
      setError(`Couldn't upload the picture: ${upErr.message}`);
      return false;
    }
    const url = sb.storage.from("sprite-images").getPublicUrl(path).data.publicUrl;

    const { error: dbErr } = await sb.from("sprites").update({ image_url: url }).eq("id", spriteId);
    if (dbErr) {
      setError(`Uploaded, but couldn't save it on the sprite: ${dbErr.message}`);
      return false;
    }
    setState((prev) =>
      prev.status !== "ready"
        ? prev
        : { ...prev, sprites: prev.sprites.map((x) => (x.id === spriteId ? { ...x, image_url: url } : x)) },
    );
    return true;
  }, []);

  const value = useMemo<SquadState | null>(() => {
    if (state.status !== "ready") return null;
    const slotByUser = new Map(state.slots.filter((s) => s.claimed_by).map((s) => [s.claimed_by!, s]));
    const slotOrder = state.slots.map((s) => s.player_name);

    const members: Member[] = state.profiles
      .filter((p) => slotByUser.has(p.id))
      .map((p) => {
        const slot = slotByUser.get(p.id)!;
        return {
          ...p,
          player_name: slot.player_name,
          claimed_at: slot.claimed_at,
          color: MEMBER_COLORS[slotOrder.indexOf(slot.player_name) % MEMBER_COLORS.length],
        };
      })
      .sort((a, b) => slotOrder.indexOf(a.player_name) - slotOrder.indexOf(b.player_name));

    const memberIds = new Set(members.map((m) => m.id));
    const ownersBySprite = new Map<number, Set<string>>();
    const spritesByUser = new Map<string, Set<number>>(members.map((m) => [m.id, new Set<number>()]));
    for (const o of state.ownership) {
      if (!memberIds.has(o.user_id)) continue;
      if (!ownersBySprite.has(o.sprite_id)) ownersBySprite.set(o.sprite_id, new Set());
      ownersBySprite.get(o.sprite_id)!.add(o.user_id);
      spritesByUser.get(o.user_id)!.add(o.sprite_id);
    }

    const me = members.find((m) => m.id === state.meId);
    if (!me) return null;

    return {
      meId: state.meId,
      me,
      members,
      sprites: state.sprites,
      seasons: state.seasons,
      spriteSeasons: state.spriteSeasons,
      ownership: state.ownership,
      ownersBySprite,
      spritesByUser,
      pending,
      toggle,
      uploadImage,
      error,
      clearError: () => setError(null),
    };
  }, [state, pending, toggle, uploadImage, error]);

  if (state.status === "loading") {
    return <FullScreenMessage title="Loading the squad…" />;
  }
  if (state.status === "error") {
    return (
      <FullScreenMessage title="Something went wrong" body={state.message}>
        <button
          onClick={() => {
            setState({ status: "loading" });
            void load();
          }}
          className="rounded-xl bg-zap px-5 py-2.5 font-display text-night-950 hover:bg-zap-deep"
        >
          Try again
        </button>
      </FullScreenMessage>
    );
  }
  if (state.status === "claim") {
    return <ClaimScreen slots={state.slots} onClaimed={load} />;
  }
  if (!value) {
    return <FullScreenMessage title="Loading the squad…" />;
  }

  return <SquadContext.Provider value={value}>{children}</SquadContext.Provider>;
}
