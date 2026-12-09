"use client";

import type { Density } from "@/lib/use-density";

/** Two-option segmented control: small grid vs large grid. */
export function DensityToggle({ value, onChange }: { value: Density; onChange: (d: Density) => void }) {
  const opt = (d: Density, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      role="radio"
      aria-checked={value === d}
      aria-label={label}
      title={label}
      onClick={() => onChange(d)}
      className={`flex h-9 w-11 items-center justify-center rounded-lg transition ${
        value === d ? "bg-zap text-night-950" : "text-slate-400 hover:text-white"
      }`}
    >
      {icon}
    </button>
  );
  return (
    <div role="radiogroup" aria-label="Card size" className="flex shrink-0 rounded-xl border border-white/10 bg-night-900 p-0.5">
      {opt(
        "compact",
        "Compact cards",
        <svg viewBox="0 0 16 16" className="h-4 w-4 fill-current" aria-hidden>
          {[0, 5.5, 11].flatMap((y) => [0, 5.5, 11].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="4.5" height="4.5" rx="1" />))}
        </svg>,
      )}
      {opt(
        "large",
        "Large cards",
        <svg viewBox="0 0 16 16" className="h-4 w-4 fill-current" aria-hidden>
          {[0, 8.5].flatMap((y) => [0, 8.5].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="7.5" height="7.5" rx="1.5" />))}
        </svg>,
      )}
    </div>
  );
}
