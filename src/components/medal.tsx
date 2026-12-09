import type { Tier } from "@/lib/achievements";

export const TIER_STYLE: Record<Tier, { ring: string; bg: string; label: string; text: string }> = {
  bronze: { ring: "#c97a3d", bg: "bg-gradient-to-br from-amber-800 via-orange-500 to-amber-300", label: "Bronze", text: "text-orange-300" },
  silver: { ring: "#cbd5e1", bg: "bg-gradient-to-br from-slate-500 via-slate-200 to-slate-400", label: "Silver", text: "text-slate-200" },
  gold: { ring: "#facc15", bg: "bg-gradient-to-br from-yellow-600 via-yellow-300 to-amber-500", label: "Gold", text: "text-yellow-300" },
  platinum: { ring: "#a5f3fc", bg: "bg-gradient-to-br from-cyan-300 via-white to-violet-300", label: "Platinum", text: "text-cyan-200" },
  legend: { ring: "#f0abfc", bg: "bg-gradient-to-br from-fuchsia-600 via-pink-400 to-yellow-300", label: "Legend", text: "text-fuchsia-300" },
};

/** A round medal with the achievement's icon. */
export function Medal({
  icon,
  tier,
  size = 56,
  locked = false,
  title,
}: {
  icon: string;
  tier: Tier;
  size?: number;
  locked?: boolean;
  title?: string;
}) {
  const t = TIER_STYLE[tier];
  return (
    <span
      title={title ?? `${t.label} medal`}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full p-[3px] shadow-lg ${
        locked ? "bg-white/10 shadow-none" : t.bg
      }`}
      style={{ width: size, height: size }}
    >
      <span
        className={`flex h-full w-full items-center justify-center rounded-full ${locked ? "bg-night-900" : "bg-night-900/85"}`}
        style={{ fontSize: size * 0.46 }}
      >
        <span className={locked ? "opacity-30 grayscale" : ""} aria-hidden>
          {icon}
        </span>
      </span>
    </span>
  );
}

/** Small row of tier counts, e.g. 🟠3 ⚪2 🟡5 */
export function MedalCounts({ counts, compact = false }: { counts: Record<Tier, number>; compact?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      {(["legend", "platinum", "gold", "silver", "bronze"] as Tier[]).map((tier) =>
        counts[tier] > 0 || !compact ? (
          <span key={tier} className="flex items-center gap-1" title={`${TIER_STYLE[tier].label}: ${counts[tier]}`}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: TIER_STYLE[tier].ring }} aria-hidden />
            <span className="text-xs tabular-nums text-slate-300">{counts[tier]}</span>
          </span>
        ) : null,
      )}
    </span>
  );
}
