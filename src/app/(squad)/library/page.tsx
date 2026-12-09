"use client";

import { useMemo, useState } from "react";
import { useSquad } from "@/components/squad-provider";
import { useSeason } from "@/components/season-context";
import { SpriteArt } from "@/components/sprite-art";
import { SpriteDetail } from "@/components/sprite-detail";
import { spriteLabel, type Sprite } from "@/lib/types";
import { VARIANT_ORDER, variantStyle } from "@/lib/variants";
import { FAMILIES, RARITY_ORDER, RARITY_STYLE, VARIANT_INFO } from "@/lib/library-data";
import { DensityToggle } from "@/components/density-toggle";
import { GRID_CLASSES, useDensity } from "@/lib/use-density";

type View = "families" | "sprites" | "variants";
type Owned = "all" | "mine" | "missing" | "nobody";
type Sort = "catalog" | "name" | "rarity";

export default function LibraryPage() {
  const { me, sprites, ownersBySprite } = useSquad();
  const { seasons, seasonsOf, label } = useSeason();
  const [view, setView] = useState<View>("families");
  const [query, setQuery] = useState("");
  const [season, setSeason] = useState<string>("all");
  const [rarities, setRarities] = useState<Set<string>>(new Set());
  const [variants, setVariants] = useState<Set<string>>(new Set());
  const [owned, setOwned] = useState<Owned>("all");
  const [sort, setSort] = useState<Sort>("catalog");
  const [open, setOpen] = useState<Sprite | null>(null);
  const [density, setDensity] = useDensity();

  const byFamily = useMemo(() => {
    const m = new Map<string, Sprite[]>();
    for (const s of sprites) {
      if (!m.has(s.base_name)) m.set(s.base_name, []);
      m.get(s.base_name)!.push(s);
    }
    for (const list of m.values())
      list.sort((a, b) => VARIANT_ORDER.indexOf(a.variant) - VARIANT_ORDER.indexOf(b.variant) || a.id - b.id);
    return m;
  }, [sprites]);

  const allVariants = useMemo(() => {
    const present = new Set(sprites.map((s) => s.variant));
    return VARIANT_ORDER.filter((v) => present.has(v));
  }, [sprites]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (s: Sprite) => {
      if (season !== "all" && !(seasonsOf.get(s.id) ?? []).includes(season)) return false;
      if (rarities.size && !rarities.has(s.rarity ?? "")) return false;
      if (variants.size && !variants.has(s.variant)) return false;
      const owners = ownersBySprite.get(s.id);
      if (owned === "mine" && !owners?.has(me.id)) return false;
      if (owned === "missing" && owners?.has(me.id)) return false;
      if (owned === "nobody" && owners && owners.size > 0) return false;
      if (q) {
        const hay = `${spriteLabel(s)} ${s.base_name} ${s.variant} ${FAMILIES[s.base_name]?.ability ?? ""} ${VARIANT_INFO[s.variant]?.effect ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    };
  }, [query, season, rarities, variants, owned, ownersBySprite, me.id, seasonsOf]);

  const rarityRank = (s: Sprite) => RARITY_ORDER.indexOf((s.rarity ?? "") as (typeof RARITY_ORDER)[number]);
  const filteredSprites = useMemo(() => {
    const list = sprites.filter(matches);
    if (sort === "name") list.sort((a, b) => spriteLabel(a).localeCompare(spriteLabel(b)));
    if (sort === "rarity") list.sort((a, b) => rarityRank(b) - rarityRank(a) || spriteLabel(a).localeCompare(spriteLabel(b)));
    return list;
  }, [sprites, matches, sort]);

  const filteredFamilies = useMemo(() => {
    const out = [...byFamily.entries()]
      .map(([name, list]) => ({ name, list, shown: list.filter(matches) }))
      .filter((f) => f.shown.length > 0);
    if (sort === "name") out.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "rarity") out.sort((a, b) => rarityRank(b.list[0]) - rarityRank(a.list[0]) || a.name.localeCompare(b.name));
    return out;
  }, [byFamily, matches, sort]);

  const toggleIn = (set: Set<string>, setter: (s: Set<string>) => void, v: string) => {
    const next = new Set(set);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    setter(next);
  };
  const clearAll = () => {
    setQuery("");
    setSeason("all");
    setRarities(new Set());
    setVariants(new Set());
    setOwned("all");
  };
  const filtersOn = query || season !== "all" || rarities.size || variants.size || owned !== "all";

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-1">
        <h1 className="font-display text-3xl">Library</h1>
        <p className="text-sm text-slate-400">
          Every sprite ever: {byFamily.size} families, {sprites.length} sprites. Tap one for its ability, its variant bonus, and who has it.
        </p>
      </section>

      {/* View */}
      <div className="flex gap-2" role="tablist" aria-label="View">
        {(
          [
            ["families", "Families"],
            ["sprites", "All sprites"],
            ["variants", "Variant guide"],
          ] as const
        ).map(([id, text]) => (
          <button
            key={id}
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${view === id ? "bg-zap text-night-950" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}
          >
            {text}
          </button>
        ))}
      </div>

      {/* Filters */}
      {view !== "variants" && (
        <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-night-900/60 p-4">
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search names or abilities (e.g. “cloak”, “shield”)…"
              aria-label="Search the library"
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-night-950 px-4 py-2.5 text-sm outline-none placeholder:text-slate-500 focus:border-zap"
            />
            <select
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              aria-label="Season"
              className="rounded-xl border border-white/10 bg-night-950 px-3 py-2.5 text-sm"
            >
              <option value="all">All seasons</option>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.short ? ` (${s.short})` : ""}
                </option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label="Sort"
              className="rounded-xl border border-white/10 bg-night-950 px-3 py-2.5 text-sm"
            >
              <option value="catalog">Oldest first</option>
              <option value="name">A–Z</option>
              <option value="rarity">Rarest first</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Ownership">
            {(
              [
                ["all", "Everything"],
                ["mine", "I have"],
                ["missing", "I'm missing"],
                ["nobody", "Nobody has"],
              ] as const
            ).map(([id, text]) => (
              <button
                key={id}
                onClick={() => setOwned(id)}
                aria-pressed={owned === id}
                className={`rounded-full px-3 py-1 text-sm font-semibold ${owned === id ? "bg-zap text-night-950" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}
              >
                {text}
              </button>
            ))}
            <span className="mx-1 h-5 w-px bg-white/10" aria-hidden />
            {RARITY_ORDER.map((r) => (
              <button
                key={r}
                onClick={() => toggleIn(rarities, setRarities, r)}
                aria-pressed={rarities.has(r)}
                className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-wider ${
                  rarities.has(r) ? RARITY_STYLE[r] : "bg-white/5 text-slate-400 hover:text-slate-200"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Variants">
            {allVariants.map((v) => (
              <button
                key={v}
                onClick={() => toggleIn(variants, setVariants, v)}
                aria-pressed={variants.has(v)}
                className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-wider ${
                  variants.has(v) ? variantStyle(v).chip : "bg-white/5 text-slate-400 hover:text-slate-200"
                }`}
              >
                {v}
              </button>
            ))}
            {filtersOn ? (
              <button onClick={clearAll} className="ml-auto px-2 text-xs text-slate-400 underline hover:text-white">
                Clear filters
              </button>
            ) : null}
          </div>
        </section>
      )}

      {/* Families view */}
      {view === "families" && (
        <section className="grid gap-4 md:grid-cols-2">
          {filteredFamilies.length === 0 && <Empty />}
          {filteredFamilies.map(({ name, list, shown }) => {
            const base = list.find((s) => s.variant === "Base") ?? list[0];
            const have = list.filter((s) => ownersBySprite.get(s.id)?.has(me.id)).length;
            const famSeasons = [...new Set(list.flatMap((s) => seasonsOf.get(s.id) ?? []))];
            return (
              <article key={name} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-night-800/60 p-4">
                <button onClick={() => setOpen(base)} className="flex items-start gap-3 text-left">
                  <div className="w-20 shrink-0">
                    <SpriteArt sprite={base} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl">{name}</h2>
                      {base.rarity && (
                        <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${RARITY_STYLE[base.rarity] ?? ""}`}>
                          {base.rarity}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-200">{FAMILIES[name]?.ability ?? "No description yet."}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {famSeasons.map(label).join(" · ")} · you have {have}/{list.length}
                    </p>
                  </div>
                </button>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {list.map((s) => {
                    const mine = ownersBySprite.get(s.id)?.has(me.id) ?? false;
                    const dim = !shown.includes(s);
                    return (
                      <button
                        key={s.id}
                        onClick={() => setOpen(s)}
                        title={`${spriteLabel(s)}${mine ? " · you have it" : ""}`}
                        className={`flex w-16 shrink-0 flex-col items-center gap-1 rounded-xl p-1 text-center transition hover:bg-white/5 ${dim ? "opacity-30" : ""}`}
                      >
                        <div className={`relative ${mine ? "" : "opacity-50 grayscale"}`}>
                          <SpriteArt sprite={s} size="sm" />
                          {mine && (
                            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-zap text-[9px] font-bold text-night-950">
                              ✓
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] leading-tight text-slate-400">{s.variant}</span>
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* All sprites view */}
      {view === "sprites" && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">{filteredSprites.length} sprites</p>
            <DensityToggle value={density} onChange={setDensity} />
          </div>
          {filteredSprites.length === 0 && <Empty />}
          <div className={GRID_CLASSES[density]}>
            {filteredSprites.map((s) => {
              const mine = ownersBySprite.get(s.id)?.has(me.id) ?? false;
              return (
                <button
                  key={s.id}
                  onClick={() => setOpen(s)}
                  className={`flex flex-col text-left transition hover:border-white/30 ${density === "compact" ? "gap-1 rounded-2xl border p-1.5" : "gap-1.5 rounded-2xl border p-2"} ${
                    mine ? "border-white/15 bg-night-800" : "border-white/5 bg-night-900/60"
                  }`}
                >
                  <div className={mine ? "" : "opacity-60 grayscale-[60%]"}>
                    <SpriteArt sprite={s} size={density === "compact" ? "card" : "md"} />
                  </div>
                  <span className={`w-fit max-w-full truncate rounded px-1 py-px font-bold uppercase tracking-wider ${density === "compact" ? "text-[8px]" : "text-[9px]"} ${variantStyle(s.variant).chip}`}>
                    {s.variant}
                  </span>
                  <span className={`line-clamp-2 font-semibold leading-tight ${density === "compact" ? "text-[11px]" : "text-xs"}`}>{spriteLabel(s)}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Variant guide */}
      {view === "variants" && (
        <section className="grid gap-3 md:grid-cols-2">
          {allVariants.map((v) => {
            const list = sprites.filter((s) => s.variant === v);
            const have = list.filter((s) => ownersBySprite.get(s.id)?.has(me.id)).length;
            const vSeasons = [...new Set(list.flatMap((s) => seasonsOf.get(s.id) ?? []))];
            return (
              <article key={v} className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-night-800/60 p-4">
                <div className="flex items-center gap-2">
                  <span className={`rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${variantStyle(v).chip}`}>{v}</span>
                  <span className="ml-auto text-xs tabular-nums text-slate-400">
                    you have {have}/{list.length}
                  </span>
                </div>
                <p className="text-sm text-slate-100">{VARIANT_INFO[v]?.effect ?? "No description yet."}</p>
                <p className="text-[11px] text-slate-500">{vSeasons.map(label).join(" · ")}</p>
                <button
                  onClick={() => {
                    setVariants(new Set([v]));
                    setView("sprites");
                  }}
                  className="w-fit text-xs font-semibold text-zap hover:underline"
                >
                  See all {list.length} →
                </button>
              </article>
            );
          })}
        </section>
      )}

      {open && (
        <SpriteDetail
          sprite={open}
          family={byFamily.get(open.base_name) ?? [open]}
          onClose={() => setOpen(null)}
          onSelect={setOpen}
        />
      )}
    </div>
  );
}

function Empty() {
  return (
    <p className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-slate-400 md:col-span-2">
      Nothing matches these filters.
    </p>
  );
}
