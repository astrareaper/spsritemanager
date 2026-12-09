"use client";

import { useEffect, useRef, useState } from "react";
import type { Sprite } from "@/lib/types";
import { spriteLabel } from "@/lib/types";
import { variantStyle } from "@/lib/variants";
import { FAMILIES, RARITY_STYLE, VARIANT_INFO, sourceHost } from "@/lib/library-data";
import { useSquad } from "./squad-provider";
import { useSeason } from "./season-context";
import { Avatar } from "./avatar";
import { SpriteArt } from "./sprite-art";

/** Modal with everything about one sprite: ability, variant bonus, seasons, owners. */
export function SpriteDetail({
  sprite,
  family,
  onClose,
  onSelect,
}: {
  sprite: Sprite;
  family: Sprite[];
  onClose: () => void;
  onSelect: (s: Sprite) => void;
}) {
  const { me, members, ownersBySprite, toggle, pending, uploadImage } = useSquad();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const { seasonsOf, label } = useSeason();
  const closeRef = useRef<HTMLButtonElement>(null);
  const owners = ownersBySprite.get(sprite.id) ?? new Set<string>();
  const mine = owners.has(me.id);
  const fam = FAMILIES[sprite.base_name];
  const variant = VARIANT_INFO[sprite.variant];
  const v = variantStyle(sprite.variant);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={spriteLabel(sprite)}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-white/10 bg-night-900 p-5 shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${v.chip}`}>{sprite.variant}</span>
            {sprite.rarity && (
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${RARITY_STYLE[sprite.rarity] ?? ""}`}>
                {sprite.rarity}
              </span>
            )}
            {(seasonsOf.get(sprite.id) ?? []).map((id) => (
              <span key={id} className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                {label(id)}
              </span>
            ))}
          </div>
          <button ref={closeRef} onClick={onClose} aria-label="Close" className="rounded-full px-2 text-2xl leading-none text-slate-400 hover:text-white">
            ×
          </button>
        </div>

        <div className="mt-4 grid gap-5 sm:grid-cols-[220px_1fr]">
          <div className="mx-auto flex w-48 flex-col gap-2 sm:w-full">
            <SpriteArt sprite={sprite} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="min-h-11 rounded-xl border border-white/10 px-3 text-sm text-slate-300 hover:border-white/30 hover:text-white disabled:opacity-60"
            >
              {uploading ? "Uploading…" : sprite.image_url ? "📷 Change picture" : "📷 Add picture"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setUploading(true);
                await uploadImage(sprite.id, file);
                setUploading(false);
              }}
            />
          </div>
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-3xl leading-tight">{spriteLabel(sprite)}</h2>

            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">{sprite.base_name} ability</p>
              <p className="mt-1 text-slate-100">{fam?.ability ?? "No description yet."}</p>
              {sourceHost(fam?.source) && (
                <a href={fam!.source} target="_blank" rel="noreferrer" className="text-[11px] text-slate-500 underline hover:text-slate-300">
                  via {sourceHost(fam!.source)}
                </a>
              )}
            </div>

            {sprite.variant !== "Base" && (
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">{sprite.variant} bonus</p>
                <p className="mt-1 text-slate-100">{variant?.effect ?? "No description yet."}</p>
                {sourceHost(variant?.source) && (
                  <a href={variant!.source} target="_blank" rel="noreferrer" className="text-[11px] text-slate-500 underline hover:text-slate-300">
                    via {sourceHost(variant!.source)}
                  </a>
                )}
              </div>
            )}

            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">Squad</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {members.map((m) => (
                  <span
                    key={m.id}
                    className={`flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2.5 text-xs ${owners.has(m.id) ? "bg-white/10" : "bg-white/[0.03] text-slate-500"}`}
                  >
                    <Avatar name={m.display_name} url={m.avatar_url} color={m.color} size={20} dim={!owners.has(m.id)} />
                    {m.display_name} {owners.has(m.id) ? "✓" : ""}
                  </span>
                ))}
              </div>
            </div>

            <button
              onClick={() => toggle(sprite.id)}
              disabled={pending.has(sprite.id)}
              className={`min-h-11 w-fit rounded-xl px-4 py-2 font-semibold transition ${
                mine ? "bg-white/10 text-white hover:bg-white/15" : "bg-zap text-night-950 hover:bg-zap-deep"
              }`}
            >
              {mine ? "✓ You have it · tap to unregister" : "+ I have this one"}
            </button>
          </div>
        </div>

        {family.length > 1 && (
          <div className="mt-6 border-t border-white/10 pt-4">
            <p className="mb-2 text-xs uppercase tracking-wider text-slate-400">All {sprite.base_name} sprites</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {family.map((s) => (
                <button
                  key={s.id}
                  onClick={() => onSelect(s)}
                  title={spriteLabel(s)}
                  className={`flex w-20 shrink-0 flex-col items-center gap-1 rounded-xl p-1.5 text-center ${
                    s.id === sprite.id ? "bg-white/10 ring-1 ring-zap" : "hover:bg-white/5"
                  }`}
                >
                  <div className={(ownersBySprite.get(s.id)?.has(me.id) ?? false) ? "" : "opacity-50 grayscale"}>
                    <SpriteArt sprite={s} size="sm" />
                  </div>
                  <span className="text-[10px] leading-tight text-slate-300">{s.variant}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
