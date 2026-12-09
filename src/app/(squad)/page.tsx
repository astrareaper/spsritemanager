"use client";

import { useMemo, useState } from "react";
import { useSquad } from "@/components/squad-provider";
import { ALL_SEASONS, useSeason } from "@/components/season-context";
import { SpriteCard } from "@/components/sprite-card";
import { ProgressBar } from "@/components/progress-bar";
import { isNew, spriteLabel, type Sprite } from "@/lib/types";
import { VARIANT_ORDER, variantStyle } from "@/lib/variants";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "missing", label: "Missing" },
  { id: "have", label: "Have" },
  { id: "squad", label: "Squad can give" },
  { id: "new", label: "New" },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];

/** Group sprites by family, keeping the given order. */
function byFamily(list: Sprite[]): [string, Sprite[]][] {
  const map = new Map<string, Sprite[]>();
  for (const s of list) {
    if (!map.has(s.base_name)) map.set(s.base_name, []);
    map.get(s.base_name)!.push(s);
  }
  return [...map.entries()];
}

export default function CollectionPage() {
  const { me, ownersBySprite } = useSquad();
  const { seasons, selected, selectedSeason, visibleSprites, spritesIn, seasonsOf } = useSeason();
  const [filter, setFilter] = useState<FilterId>("all");
  const [variants, setVariants] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");

  const availableVariants = useMemo(() => {
    const present = new Set(visibleSprites.map((s) => s.variant));
    return [...VARIANT_ORDER.filter((v) => present.has(v)), ...[...present].filter((v) => !VARIANT_ORDER.includes(v))];
  }, [visibleSprites]);

  const passes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (s: Sprite) => {
      const owners = ownersBySprite.get(s.id);
      const mine = owners?.has(me.id) ?? false;
      if (filter === "missing" && mine) return false;
      if (filter === "have" && !mine) return false;
      if (filter === "squad" && (mine || !owners || owners.size === 0)) return false;
      if (filter === "new" && !isNew(s)) return false;
      if (variants.size > 0 && !variants.has(s.variant)) return false;
      if (q && !spriteLabel(s).toLowerCase().includes(q) && !s.base_name.toLowerCase().includes(q)) return false;
      return true;
    };
  }, [ownersBySprite, me.id, filter, variants, query]);

  // Sections: one per season in "All seasons", otherwise just the selected season
  const sections = useMemo(() => {
    if (selected !== ALL_SEASONS) {
      return [{ id: selected, title: null as string | null, sub: null as string | null, sprites: visibleSprites }];
    }
    const out: { id: string; title: string | null; sub: string | null; sprites: Sprite[] }[] = seasons.map((s) => ({
      id: s.id,
      title: s.name,
      sub: s.short,
      sprites: spritesIn(s.id),
    }));
    const unassigned = visibleSprites.filter((s) => !seasonsOf.has(s.id));
    if (unassigned.length || out.length === 0) {
      out.push({ id: "other", title: out.length ? "Other sprites" : null, sub: null, sprites: unassigned.length ? unassigned : visibleSprites });
    }
    return out;
  }, [selected, seasons, spritesIn, visibleSprites, seasonsOf]);

  const familyTotals = useMemo(() => {
    const totals = new Map<string, { have: number; total: number }>();
    for (const s of visibleSprites) {
      const t = totals.get(s.base_name) ?? { have: 0, total: 0 };
      t.total += 1;
      if (ownersBySprite.get(s.id)?.has(me.id)) t.have += 1;
      totals.set(s.base_name, t);
    }
    return totals;
  }, [visibleSprites, ownersBySprite, me.id]);

  const toggleVariant = (v: string) =>
    setVariants((prev) => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return next;
    });

  const anyVisible = sections.some((sec) => sec.sprites.some(passes));

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl">
              {selectedSeason ? selectedSeason.name : seasons.length ? "Every season" : "Collection"}
            </h1>
            <p className="text-sm text-slate-400">Tap a sprite to register it. Tap again to undo.</p>
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sprites…"
            aria-label="Search sprites"
            className="w-full rounded-xl border border-white/10 bg-night-900 px-4 py-2.5 text-sm outline-none placeholder:text-slate-500 focus:border-zap sm:w-64"
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                filter === f.id ? "bg-zap text-night-950" : "bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Variants">
          {availableVariants.map((v) => {
            const on = variants.has(v);
            return (
              <button
                key={v}
                onClick={() => toggleVariant(v)}
                aria-pressed={on}
                className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-wider transition ${
                  on ? variantStyle(v).chip : "bg-white/5 text-slate-400 hover:text-slate-200"
                }`}
              >
                {v}
              </button>
            );
          })}
          {variants.size > 0 && (
            <button onClick={() => setVariants(new Set())} className="px-2 py-1 text-[11px] text-slate-400 underline">
              clear
            </button>
          )}
        </div>
      </section>

      {!anyVisible && (
        <p className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-slate-400">
          {visibleSprites.length === 0 ? "No sprites in this season yet." : "Nothing matches these filters."}
        </p>
      )}

      {sections.map((sec) => {
        const shown = sec.sprites.filter(passes);
        if (shown.length === 0) return null;
        const seasonHave = sec.sprites.filter((s) => ownersBySprite.get(s.id)?.has(me.id)).length;
        return (
          <div key={sec.id} className="flex flex-col gap-6">
            {sec.title && (
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/10 bg-night-900/80 px-4 py-2">
                <h2 className="font-display text-2xl text-zap">{sec.title}</h2>
                {sec.sub && <span className="text-xs text-slate-400">{sec.sub}</span>}
                <span className="ml-auto text-xs tabular-nums text-slate-300">
                  {seasonHave}/{sec.sprites.length}
                </span>
                <div className="w-24">
                  <ProgressBar value={seasonHave} max={sec.sprites.length} height={5} color={me.color} />
                </div>
              </div>
            )}
            {byFamily(shown).map(([family, list]) => {
              const t = familyTotals.get(family)!;
              const complete = t.have === t.total;
              return (
                <section key={`${sec.id}-${family}`} className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <h3 className="font-display text-xl">{family}</h3>
                    <span className={`text-xs tabular-nums ${complete ? "font-bold text-zap" : "text-slate-400"}`}>
                      {complete ? "★ Complete" : `${t.have}/${t.total}`}
                    </span>
                    <div className="w-24">
                      <ProgressBar value={t.have} max={t.total} height={5} color={me.color} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {list.map((s) => (
                      <SpriteCard key={`${sec.id}-${s.id}`} sprite={s} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
