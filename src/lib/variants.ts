/** Visual style per sprite variant. Unknown variants fall back to "Base". */
export const VARIANT_STYLES: Record<string, { chip: string; ring: string; glow: string }> = {
  Base: { chip: "bg-slate-600/60 text-slate-100", ring: "ring-slate-500/40", glow: "from-slate-500/30" },
  Gold: { chip: "bg-amber-400 text-amber-950", ring: "ring-amber-400/70", glow: "from-amber-400/40" },
  Gummy: { chip: "bg-pink-400 text-pink-950", ring: "ring-pink-400/70", glow: "from-pink-400/40" },
  Galaxy: { chip: "bg-indigo-500 text-white", ring: "ring-indigo-400/70", glow: "from-indigo-500/50" },
  Holofoil: { chip: "holo text-slate-900", ring: "ring-cyan-300/70", glow: "from-cyan-300/40" },
  Quack: { chip: "bg-yellow-300 text-yellow-950", ring: "ring-yellow-300/70", glow: "from-yellow-300/40" },
  Gem: { chip: "bg-emerald-400 text-emerald-950", ring: "ring-emerald-400/70", glow: "from-emerald-400/40" },
  Cube: { chip: "bg-teal-400 text-teal-950", ring: "ring-teal-300/70", glow: "from-teal-400/40" },
  Unvaulted: { chip: "bg-lime-400 text-lime-950", ring: "ring-lime-300/70", glow: "from-lime-400/40" },
  Infinite: { chip: "bg-fuchsia-500 text-white", ring: "ring-fuchsia-400/70", glow: "from-fuchsia-500/50" },
  "Out of Time": { chip: "bg-orange-500 text-orange-950", ring: "ring-orange-400/70", glow: "from-orange-500/40" },
};

export function variantStyle(variant: string) {
  return VARIANT_STYLES[variant] ?? VARIANT_STYLES.Base;
}

/** Order variants show up in filters. */
export const VARIANT_ORDER = Object.keys(VARIANT_STYLES);
