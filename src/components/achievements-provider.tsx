"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase/client";
import {
  evaluate,
  TIER_ORDER,
  TIER_POINTS,
  type Achievement,
  type Award,
  type EngineOutput,
  type Tier,
} from "@/lib/achievements";
import { useSquad } from "./squad-provider";

type StoredAward = {
  achievement_id: string;
  user_id: string;
  scope: string;
  awarded_at: string;
  legacy: boolean;
};

export type GroupInfo = {
  group: string;
  tiers: Achievement[];
  category: Achievement["category"];
  /** user id -> awards in this group */
  byUser: Map<string, { achievement: Achievement; award: Award }[]>;
};

/** URL for an achievement's detail page. */
export const achievementHref = (group: string) => `/achievements/${encodeURIComponent(group)}`;
/** URL for a player's achievements page. */
export const playerHref = (userId: string) => `/achievements/player/${userId}`;

export type MemberMedals = {
  points: number;
  counts: Record<Tier, number>;
  /** Best award per visible group, highest tier first. */
  badges: { achievement: Achievement; award: Award }[];
};

type AchievementsState = EngineOutput & {
  byId: Map<string, Achievement>;
  /** Saved awards plus newly computed ones not saved yet. */
  earned: Award[];
  medals: Map<string, MemberMedals>;
  /** Visible achievements grouped into ladders, with who earned what. */
  groups: GroupInfo[];
  /** Whether awards are being saved (06_achievements.sql has been run). */
  persistent: boolean;
};

/** Load every saved award (pages of 1000). Returns null if the table isn't set up. */
async function loadAwards(): Promise<StoredAward[] | null> {
  const sb = getSupabase();
  const all: StoredAward[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from("achievement_awards")
      .select("achievement_id, user_id, scope, awarded_at, legacy")
      .range(from, from + 999);
    if (error) return null;
    all.push(...(data ?? []));
    if (!data || data.length < 1000) return all;
  }
}

const AchievementsContext = createContext<AchievementsState | null>(null);

export function useAchievements(): AchievementsState {
  const ctx = useContext(AchievementsContext);
  if (!ctx) throw new Error("useAchievements must be used inside <AchievementsProvider>");
  return ctx;
}

const keyOf = (a: { achievementId: string; userId: string; scope: string }) => `${a.achievementId}|${a.userId}|${a.scope}`;
const fromStored = (s: StoredAward): Award => ({
  achievementId: s.achievement_id,
  userId: s.user_id,
  scope: s.scope,
  at: s.awarded_at,
  legacy: s.legacy,
  exclusive: false,
});

export function AchievementsProvider({ children }: { children: ReactNode }) {
  const { me, members, sprites, seasons, spriteSeasons, ownership } = useSquad();
  const [stored, setStored] = useState<StoredAward[] | null>(null); // null = not loaded / unavailable
  const [persistent, setPersistent] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [toast, setToast] = useState<string | null>(null);
  const recording = useRef(false);

  // Clock tick so time-based medals (leader streaks, weekly) update
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);

  // Load saved awards (optional: works without the table, just not permanent)
  useEffect(() => {
    let cancelled = false;
    const sb = getSupabase();
    (async () => {
      const all = await loadAwards();
      if (cancelled) return;
      setStored(all ?? []);
      setPersistent(all !== null);
    })();
    const channel = sb
      .channel("awards-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "achievement_awards" }, (payload) => {
        const row = payload.new as StoredAward;
        setStored((prev) =>
          prev && !prev.some((x) => x.achievement_id === row.achievement_id && x.user_id === row.user_id && x.scope === row.scope)
            ? [...prev, row]
            : prev,
        );
      })
      .subscribe();
    return () => {
      cancelled = true;
      void sb.removeChannel(channel);
    };
  }, []);

  const output = useMemo(() => {
    const lineup = new Map<string, number[]>();
    for (const row of [...spriteSeasons].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))) {
      if (!lineup.has(row.season_id)) lineup.set(row.season_id, []);
      lineup.get(row.season_id)!.push(row.sprite_id);
    }
    return evaluate({
      members: members.map((m) => ({ id: m.id, claimed_at: m.claimed_at })),
      sprites,
      seasons,
      lineup,
      ownership,
      now,
    });
  }, [members, sprites, seasons, spriteSeasons, ownership, now]);

  const byId = useMemo(() => new Map(output.achievements.map((a) => [a.id, a])), [output.achievements]);

  // Which computed awards aren't saved yet
  const pending = useMemo(() => {
    if (!stored) return [];
    const have = new Set(stored.map((s) => `${s.achievement_id}|${s.user_id}|${s.scope}`));
    const heldExclusive = new Set(stored.map((s) => `${s.achievement_id}|${s.scope}`));
    return output.awards.filter(
      (a) => !have.has(keyOf(a)) && !(a.exclusive && heldExclusive.has(`${a.achievementId}|${a.scope}`)),
    );
  }, [stored, output.awards]);

  // Save new awards, and celebrate the ones that are mine
  useEffect(() => {
    if (!persistent || pending.length === 0 || recording.current) return;
    recording.current = true;
    const sb = getSupabase();
    (async () => {
      // Batches of ~500, never splitting one achievement+scope across batches,
      // so everyone tied for a "first" is saved together.
      const groups = new Map<string, Award[]>();
      for (const a of pending) {
        const k = `${a.achievementId}|${a.scope}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k)!.push(a);
      }
      const batches: Award[][] = [[]];
      for (const g of groups.values()) {
        if (batches[batches.length - 1].length + g.length > 500) batches.push([]);
        batches[batches.length - 1].push(...g);
      }
      for (const batch of batches) {
        const part = batch.map((a) => ({
          achievement_id: a.achievementId,
          user_id: a.userId,
          scope: a.scope,
          awarded_at: a.at,
          legacy: a.legacy,
          exclusive: a.exclusive,
        }));
        const { error } = await sb.rpc("record_achievements", { p_awards: part });
        if (error) break;
      }
      const fresh = await loadAwards();
      if (fresh) setStored(fresh);
      const mine = pending.filter((a) => a.userId === me.id && !byId.get(a.achievementId)?.hidden);
      if (mine.length === 1) {
        const a = byId.get(mine[0].achievementId)!;
        setToast(`${a.icon} Achievement unlocked: ${a.title}`);
      } else if (mine.length > 1) {
        const legacy = mine.every((a) => a.legacy);
        setToast(`🏅 You unlocked ${mine.length} achievements${legacy ? " from your spreadsheet history" : ""}!`);
      }
      recording.current = false;
    })();
  }, [persistent, pending, me.id, byId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const value = useMemo<AchievementsState>(() => {
    // Saved awards are the record; computed-but-unsaved ones fill in until saved
    const map = new Map<string, Award>();
    for (const s of stored ?? []) {
      if (!byId.has(s.achievement_id)) continue;
      const a = fromStored(s);
      a.exclusive = !!byId.get(s.achievement_id)!.exclusive;
      map.set(keyOf(a), a);
    }
    for (const a of persistent ? pending : output.awards) if (!map.has(keyOf(a))) map.set(keyOf(a), a);
    const earned = [...map.values()];

    const medals = new Map<string, MemberMedals>();
    for (const m of members) {
      const counts = { bronze: 0, silver: 0, gold: 0, platinum: 0, legend: 0 } as Record<Tier, number>;
      const bestByGroup = new Map<string, { achievement: Achievement; award: Award }>();
      for (const w of earned) {
        if (w.userId !== m.id) continue;
        const a = byId.get(w.achievementId);
        if (!a || a.hidden) continue;
        counts[a.tier] += 1;
        const prev = bestByGroup.get(a.group);
        if (!prev || TIER_ORDER.indexOf(a.tier) > TIER_ORDER.indexOf(prev.achievement.tier)) bestByGroup.set(a.group, { achievement: a, award: w });
      }
      const points = (Object.keys(counts) as Tier[]).reduce((n, t) => n + counts[t] * TIER_POINTS[t], 0);
      const badges = [...bestByGroup.values()].sort(
        (x, y) => TIER_ORDER.indexOf(y.achievement.tier) - TIER_ORDER.indexOf(x.achievement.tier) || y.award.at.localeCompare(x.award.at),
      );
      medals.set(m.id, { points, counts, badges });
    }

    const groupMap = new Map<string, GroupInfo>();
    for (const a of output.achievements) {
      if (a.hidden) continue;
      if (!groupMap.has(a.group)) groupMap.set(a.group, { group: a.group, tiers: [], category: a.category, byUser: new Map() });
      groupMap.get(a.group)!.tiers.push(a);
    }
    for (const g of groupMap.values()) g.tiers.sort((x, y) => TIER_ORDER.indexOf(x.tier) - TIER_ORDER.indexOf(y.tier));
    for (const w of earned) {
      const a = byId.get(w.achievementId);
      if (!a || a.hidden) continue;
      const g = groupMap.get(a.group)!;
      if (!g.byUser.has(w.userId)) g.byUser.set(w.userId, []);
      g.byUser.get(w.userId)!.push({ achievement: a, award: w });
    }

    return { ...output, byId, earned, medals, groups: [...groupMap.values()], persistent };
  }, [stored, output, pending, persistent, byId, members]);

  return (
    <AchievementsContext.Provider value={value}>
      {children}
      {toast && (
        <div role="status" className="fixed inset-x-0 top-20 z-40 flex justify-center px-4">
          <button
            onClick={() => setToast(null)}
            className="rounded-2xl border border-zap/50 bg-night-800 px-5 py-3 font-semibold text-zap shadow-2xl shadow-black/50"
          >
            {toast}
          </button>
        </div>
      )}
    </AchievementsContext.Provider>
  );
}
