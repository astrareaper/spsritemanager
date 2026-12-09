"use client";

import { ALL_SEASONS, useSeason } from "./season-context";

/** Horizontal pill row: one pill per season (newest first) plus "All seasons". */
export function SeasonSwitcher() {
  const { seasons, selected, select } = useSeason();
  if (seasons.length === 0) return null;

  const options = [
    ...seasons.map((s) => ({ id: s.id, name: s.name, sub: s.short, current: s.is_current })),
    { id: ALL_SEASONS, name: "All seasons", sub: "Full story", current: false },
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Season"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      {options.map((o) => {
        const active = selected === o.id;
        return (
          <button
            key={o.id}
            role="radio"
            aria-checked={active}
            onClick={() => select(o.id)}
            className={`flex shrink-0 flex-col items-start rounded-xl border px-3 py-1.5 text-left transition ${
              active
                ? "border-zap bg-zap/10 text-white"
                : "border-white/10 bg-night-900/70 text-slate-300 hover:border-white/25 hover:text-white"
            }`}
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold leading-tight">
              {o.name}
              {o.current && (
                <span className="rounded bg-zap px-1 py-px text-[9px] font-bold uppercase tracking-wider text-night-950">
                  Now
                </span>
              )}
            </span>
            {o.sub && <span className="text-[11px] leading-tight text-slate-400">{o.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}
