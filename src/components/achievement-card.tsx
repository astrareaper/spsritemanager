"use client";

import Link from "next/link";
import { TIER_ORDER, type Achievement, type Award } from "@/lib/achievements";
import type { Member } from "./squad-provider";
import { achievementHref, type GroupInfo } from "./achievements-provider";
import { Avatar } from "./avatar";
import { Medal, TIER_STYLE } from "./medal";
import { ProgressBar } from "./progress-bar";

/** "Spreadsheet era" or a short date. */
export function awardWhen(a: Award, long = false) {
  if (a.legacy) return "Spreadsheet era";
  return new Date(a.at).toLocaleDateString(undefined, long ? { month: "long", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });
}

/** Highest-tier award first. */
export function sortByTier<T extends { achievement: Achievement }>(list: T[]): T[] {
  return [...list].sort((a, b) => TIER_ORDER.indexOf(b.achievement.tier) - TIER_ORDER.indexOf(a.achievement.tier));
}

/**
 * One achievement ladder as a card, from `viewer`'s point of view.
 * The whole card links to the achievement's detail page.
 */
export function AchievementCard({
  g,
  viewer,
  members,
  progress,
}: {
  g: GroupInfo;
  viewer: Member;
  members: Member[];
  progress?: { value: number; target: number };
}) {
  const mine = g.byUser.get(viewer.id) ?? [];
  const myIds = new Set(mine.map((x) => x.achievement.id));
  const best = sortByTier(mine)[0];
  const next = g.tiers.find((t) => !myIds.has(t.id));
  const shownTier = best?.achievement ?? g.tiers[0];
  const anyone = g.byUser.size > 0;
  const secretLocked = shownTier.secret && !anyone;
  const exclusive = g.tiers.some((t) => t.exclusive);
  const repeatable = g.tiers.some((t) => t.repeatable);

  return (
    <Link
      href={achievementHref(g.group)}
      className={`flex flex-col gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:border-white/30 ${
        best ? "border-white/15 bg-night-800" : "border-white/5 bg-night-900/60"
      }`}
    >
      <div className="flex items-start gap-3">
        <Medal icon={secretLocked ? "❔" : shownTier.icon} tier={shownTier.tier} size={52} locked={!best} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">{secretLocked ? "???" : shownTier.title}</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {secretLocked ? "A secret achievement." : (next ?? shownTier).description}
          </p>
          {best && (
            <p className={`mt-1 text-[11px] font-semibold ${TIER_STYLE[best.achievement.tier].text}`}>
              {TIER_STYLE[best.achievement.tier].label}
              {repeatable ? ` ×${mine.length}` : ` · ${awardWhen(best.award)}`}
            </p>
          )}
        </div>
        <span aria-hidden className="text-slate-500">
          ›
        </span>
      </div>

      {g.tiers.length > 1 && (
        <div className="flex items-center gap-1.5" aria-label="Tiers">
          {g.tiers.map((t) => (
            <span
              key={t.id}
              title={`${TIER_STYLE[t.tier].label}: ${t.title}`}
              className="h-2 flex-1 rounded-full"
              style={{ background: myIds.has(t.id) ? TIER_STYLE[t.tier].ring : "rgba(255,255,255,0.08)" }}
            />
          ))}
        </div>
      )}

      {next && progress && progress.target > 1 && !secretLocked && !repeatable && (
        <div className="flex items-center gap-2">
          <ProgressBar value={progress.value} max={progress.target} color={viewer.color} height={5} />
          <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
            {progress.value}/{progress.target}
          </span>
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/5 pt-2">
        <span className="text-[11px] text-slate-500">{exclusive ? (anyone ? "Claimed by" : "Up for grabs") : "Earned by"}</span>
        <div className="flex gap-1">
          {members.map((m) => {
            const top = sortByTier(g.byUser.get(m.id) ?? [])[0];
            return (
              <span
                key={m.id}
                className="rounded-full p-[2px]"
                style={{ background: top ? TIER_STYLE[top.achievement.tier].ring : "transparent" }}
                title={top ? `${m.display_name}: ${top.achievement.title} (${awardWhen(top.award)})` : `${m.display_name}: not yet`}
              >
                <Avatar name={m.display_name} url={m.avatar_url} color={m.color} size={22} dim={!top} />
              </span>
            );
          })}
        </div>
      </div>
    </Link>
  );
}
