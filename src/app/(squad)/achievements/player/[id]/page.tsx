"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useSquad } from "@/components/squad-provider";
import { useAchievements, achievementHref } from "@/components/achievements-provider";
import { AchievementCard, awardWhen } from "@/components/achievement-card";
import { Avatar } from "@/components/avatar";
import { Medal, MedalCounts, TIER_STYLE } from "@/components/medal";
import { ProgressBar } from "@/components/progress-bar";
import type { Category } from "@/lib/achievements";

const CATEGORIES: { id: Category; label: string }[] = [
  { id: "seasons", label: "Seasons" },
  { id: "collection", label: "Collection" },
  { id: "sets", label: "Sets" },
  { id: "firsts", label: "Firsts & rarities" },
  { id: "leadership", label: "Leadership" },
  { id: "squad", label: "Squad" },
  { id: "weekly", label: "Weekly" },
  { id: "secret", label: "Secret" },
];

export default function PlayerAchievementsPage() {
  const { id } = useParams<{ id: string }>();
  const { me, members } = useSquad();
  const { groups, medals, earned, byId, progress } = useAchievements();
  const [show, setShow] = useState<"all" | "earned" | "locked">("all");
  const player = members.find((m) => m.id === id);

  const timeline = useMemo(
    () =>
      earned
        .filter((w) => w.userId === id && byId.get(w.achievementId) && !byId.get(w.achievementId)!.hidden)
        .map((w) => ({ w, a: byId.get(w.achievementId)! }))
        .sort((x, y) => Number(x.w.legacy) - Number(y.w.legacy) || y.w.at.localeCompare(x.w.at)),
    [earned, byId, id],
  );

  if (!player) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Link href="/achievements" className="text-sm text-slate-400 hover:text-white">
          ← All achievements
        </Link>
        <p className="text-slate-300">That player isn&apos;t in the squad.</p>
      </div>
    );
  }

  const md = medals.get(player.id)!;
  const ranked = [...members].sort((a, b) => (medals.get(b.id)?.points ?? 0) - (medals.get(a.id)?.points ?? 0));
  const rank = ranked.findIndex((m) => m.id === player.id) + 1;
  const visible = groups.filter((g) => g.category !== "weekly");
  const unlocked = visible.filter((g) => g.byUser.has(player.id)).length;
  const isMe = player.id === me.id;
  const appTimeline = timeline.filter((t) => !t.w.legacy);
  const legacyTimeline = timeline.filter((t) => t.w.legacy);

  const filtered = groups.filter((g) => {
    const has = g.byUser.has(player.id);
    return show === "all" || (show === "earned" ? has : !has);
  });

  return (
    <div className="flex flex-col gap-8">
      <Link href="/achievements" className="w-fit text-sm text-slate-400 hover:text-white">
        ← All achievements
      </Link>

      {/* Hero */}
      <section className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-night-800/60 p-6 sm:flex-row sm:items-center">
        <Avatar name={player.display_name} url={player.avatar_url} color={player.color} size={88} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-xs uppercase tracking-wider text-slate-400">
            #{rank} in the medal table{isMe ? " · that's you" : ""}
          </p>
          <h1 className="font-display text-3xl leading-tight">
            {player.display_name} <span className="text-lg text-slate-400">({player.player_name})</span>
          </h1>
          <MedalCounts counts={md.counts} />
          <div className="flex items-center gap-3">
            <div className="w-48">
              <ProgressBar value={unlocked} max={visible.length} color={player.color} />
            </div>
            <span className="text-xs tabular-nums text-slate-400">
              {unlocked}/{visible.length} unlocked
            </span>
          </div>
        </div>
        <div className="text-right">
          <p className="font-display text-5xl text-zap">{md.points}</p>
          <p className="text-xs uppercase tracking-wider text-slate-400">points</p>
        </div>
      </section>

      {/* Showcase */}
      {md.badges.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl text-zap">Showcase</h2>
          <div className="flex flex-wrap gap-3">
            {md.badges.slice(0, 12).map((b) => (
              <Link
                key={b.achievement.id}
                href={achievementHref(b.achievement.group)}
                className="flex w-24 flex-col items-center gap-1.5 rounded-2xl p-2 text-center hover:bg-white/5"
                title={b.achievement.description}
              >
                <Medal icon={b.achievement.icon} tier={b.achievement.tier} size={56} />
                <span className="text-[11px] font-semibold leading-tight">{b.achievement.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Timeline */}
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl text-zap">Timeline</h2>
        {timeline.length === 0 && <p className="text-sm text-slate-500">No achievements yet.</p>}
        <ol className="flex flex-col gap-2">
          {appTimeline.map(({ w, a }) => (
            <TimelineRow key={`${w.achievementId}|${w.scope}`} w={w} a={a} />
          ))}
        </ol>
        {legacyTimeline.length > 0 && (
          <details className="rounded-2xl border border-white/10 bg-night-900/50 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-slate-300">
              Spreadsheet era · {legacyTimeline.length} achievement{legacyTimeline.length === 1 ? "" : "s"}
            </summary>
            <ol className="mt-3 flex flex-col gap-2">
              {legacyTimeline.map(({ w, a }) => (
                <TimelineRow key={`${w.achievementId}|${w.scope}`} w={w} a={a} />
              ))}
            </ol>
          </details>
        )}
      </section>

      {/* Every achievement from this player's point of view */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl text-zap">All achievements</h2>
          <div className="flex gap-2" role="group" aria-label="Show">
            {(["all", "earned", "locked"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setShow(v)}
                aria-pressed={show === v}
                className={`rounded-full px-3 py-1 text-sm font-semibold capitalize ${
                  show === v ? "bg-zap text-night-950" : "bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        {CATEGORIES.map((c) => {
          const list = filtered.filter((g) => g.category === c.id);
          if (!list.length) return null;
          return (
            <div key={c.id} className="flex flex-col gap-3">
              <h3 className="font-display text-lg">{c.label}</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((g) => (
                  <AchievementCard key={g.group} g={g} viewer={player} members={members} progress={progress.get(g.group)?.get(player.id)} />
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function TimelineRow({ w, a }: { w: import("@/lib/achievements").Award; a: import("@/lib/achievements").Achievement }) {
  return (
    <li>
      <Link href={achievementHref(a.group)} className="flex items-center gap-3 rounded-xl bg-night-900/70 p-2.5 hover:bg-night-800">
        <Medal icon={a.icon} tier={a.tier} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{a.title}</p>
          <p className="truncate text-[11px] text-slate-400">{a.description}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-[11px] font-semibold ${TIER_STYLE[a.tier].text}`}>{TIER_STYLE[a.tier].label}</p>
          <p className="text-[11px] text-slate-500">{awardWhen(w)}</p>
        </div>
      </Link>
    </li>
  );
}
