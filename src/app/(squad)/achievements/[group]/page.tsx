"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { useSquad } from "@/components/squad-provider";
import { useAchievements, playerHref } from "@/components/achievements-provider";
import { awardWhen, sortByTier } from "@/components/achievement-card";
import { Avatar } from "@/components/avatar";
import { Medal, TIER_STYLE } from "@/components/medal";
import { ProgressBar } from "@/components/progress-bar";
import { TIER_POINTS, weekOf, type Award } from "@/lib/achievements";
import { spriteLabel } from "@/lib/types";

const CATEGORY_LABEL: Record<string, string> = {
  seasons: "Seasons",
  collection: "Collection",
  sets: "Sets",
  firsts: "Firsts & rarities",
  leadership: "Leadership",
  squad: "Squad",
  weekly: "Weekly challenge",
  secret: "Secret",
};

/** Hidden per-item "first" awards that explain a ladder. */
const RELATED: Record<string, { id: string; title: string; item: string }> = {
  trailblazer: { id: "family-first", title: "Family firsts", item: "Family" },
  scout: { id: "sprite-first", title: "Sprite firsts", item: "Sprite" },
};

export default function AchievementDetailPage() {
  const params = useParams<{ group: string }>();
  const groupId = decodeURIComponent(params.group);
  const { me, members, sprites } = useSquad();
  const { groups, progress, earned } = useAchievements();
  const g = groups.find((x) => x.group === groupId);
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const spriteById = useMemo(() => new Map(sprites.map((s) => [String(s.id), s])), [sprites]);

  const related = RELATED[groupId];
  const relatedRows = useMemo(() => {
    if (!related) return [];
    const byScope = new Map<string, Award[]>();
    for (const w of earned) {
      if (w.achievementId !== related.id) continue;
      if (!byScope.has(w.scope)) byScope.set(w.scope, []);
      byScope.get(w.scope)!.push(w);
    }
    return [...byScope.entries()]
      .map(([scope, list]) => ({
        scope,
        label: related.id === "sprite-first" ? (spriteById.get(scope) ? spriteLabel(spriteById.get(scope)!) : `Sprite #${scope}`) : scope,
        list,
        legacy: list.every((w) => w.legacy),
      }))
      .sort((a, b) => Number(a.legacy) - Number(b.legacy) || b.list[0].at.localeCompare(a.list[0].at) || a.label.localeCompare(b.label));
  }, [related, earned, spriteById]);

  if (!g) {
    return (
      <div className="flex flex-col items-start gap-4">
        <BackLink />
        <p className="text-slate-300">That achievement doesn&apos;t exist (anymore).</p>
      </div>
    );
  }

  const first = g.tiers[0];
  const last = g.tiers[g.tiers.length - 1];
  const anyone = g.byUser.size > 0;
  const secretLocked = !!first.secret && !anyone;
  const exclusive = g.tiers.some((t) => t.exclusive);
  const repeatable = g.tiers.some((t) => t.repeatable);
  const myBest = sortByTier(g.byUser.get(me.id) ?? [])[0];
  const heroTier = myBest?.achievement ?? last;

  // Repeatable history, newest first
  const history = repeatable
    ? [...new Set(earned.filter((w) => g.tiers.some((t) => t.id === w.achievementId)).map((w) => w.scope))]
        .map((scope) => ({
          scope,
          winners: earned.filter((w) => w.scope === scope && g.tiers.some((t) => t.id === w.achievementId)),
        }))
        .sort((a, b) => b.scope.localeCompare(a.scope))
    : [];

  return (
    <div className="flex flex-col gap-8">
      <BackLink />

      {/* Hero */}
      <section className="flex flex-col items-start gap-5 rounded-3xl border border-white/10 bg-night-800/60 p-6 sm:flex-row sm:items-center">
        <Medal icon={secretLocked ? "❔" : heroTier.icon} tier={heroTier.tier} size={96} locked={!myBest} />
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-xs uppercase tracking-wider text-slate-400">{CATEGORY_LABEL[g.category] ?? g.category}</p>
          <h1 className="font-display text-3xl leading-tight">
            {secretLocked ? "???" : g.tiers.length > 1 ? `${first.title} → ${last.title}` : first.title}
          </h1>
          <p className="text-slate-300">{secretLocked ? "A secret achievement. Someone has to unlock it first." : last.description}</p>
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-wider">
            {g.tiers.length > 1 && <Tag>{g.tiers.length} tiers</Tag>}
            {exclusive && <Tag>First one wins · ties share</Tag>}
            {repeatable && <Tag>Repeats every week</Tag>}
            {first.secret && <Tag>Secret</Tag>}
            {myBest ? (
              <Tag strong>
                You: {TIER_STYLE[myBest.achievement.tier].label}
                {repeatable ? ` ×${g.byUser.get(me.id)!.length}` : ` · ${awardWhen(myBest.award, true)}`}
              </Tag>
            ) : (
              <Tag>You: not yet</Tag>
            )}
          </div>
        </div>
      </section>

      {/* Tiers */}
      {!secretLocked && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl text-zap">{g.tiers.length > 1 ? "Tiers" : "Who has it"}</h2>
          <ol className="flex flex-col gap-3">
            {g.tiers.map((t) => {
              const holders = members
                .map((m) => ({ m, w: (g.byUser.get(m.id) ?? []).filter((x) => x.achievement.id === t.id) }))
                .filter((x) => x.w.length > 0)
                .sort((a, b) => Number(b.w[0].award.legacy) - Number(a.w[0].award.legacy) || a.w[0].award.at.localeCompare(b.w[0].award.at));
              return (
                <li key={t.id} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-night-900/70 p-4 sm:flex-row sm:items-center">
                  <div className="flex flex-1 items-center gap-3">
                    <Medal icon={t.icon} tier={t.tier} size={48} locked={holders.length === 0} />
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {t.title}{" "}
                        <span className={`text-xs ${TIER_STYLE[t.tier].text}`}>
                          {TIER_STYLE[t.tier].label} · {TIER_POINTS[t.tier]} pt{TIER_POINTS[t.tier] > 1 ? "s" : ""}
                        </span>
                      </p>
                      <p className="text-xs text-slate-400">{t.description}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    {holders.length === 0 && <span className="text-xs text-slate-500">{exclusive ? "Up for grabs" : "Nobody yet"}</span>}
                    {holders.map(({ m, w }) => (
                      <Link
                        key={m.id}
                        href={playerHref(m.id)}
                        className="flex items-center gap-2 rounded-full bg-white/5 py-1 pl-1 pr-3 text-xs hover:bg-white/10"
                      >
                        <Avatar name={m.display_name} url={m.avatar_url} color={m.color} size={22} />
                        <span className="font-semibold">{m.display_name}</span>
                        <span className="text-slate-400">{repeatable ? `×${w.length}` : awardWhen(w[0].award)}</span>
                      </Link>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Everyone's progress */}
      {!secretLocked && progress.get(g.group) && !repeatable && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl text-zap">Squad progress</h2>
          <ul className="flex flex-col gap-2">
            {members.map((m) => {
              const p = progress.get(g.group)!.get(m.id);
              const best = sortByTier(g.byUser.get(m.id) ?? [])[0];
              const done = !!best && best.achievement.id === last.id;
              return (
                <li key={m.id}>
                  <Link href={playerHref(m.id)} className="flex items-center gap-3 rounded-2xl bg-night-900/70 p-3 hover:bg-night-800">
                    <Avatar name={m.display_name} url={m.avatar_url} color={m.color} size={32} />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="truncate font-semibold">{m.display_name}</span>
                        <span className="shrink-0 text-xs tabular-nums text-slate-400">
                          {done ? "Maxed out" : p ? `${p.value}/${p.target}` : "—"}
                        </span>
                      </div>
                      <ProgressBar value={done ? 1 : (p?.value ?? 0)} max={done ? 1 : (p?.target ?? 1)} color={m.color} height={6} />
                    </div>
                    {best && <Medal icon={best.achievement.icon} tier={best.achievement.tier} size={28} title={best.achievement.title} />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Weekly history */}
      {repeatable && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl text-zap">History</h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">No winners yet. This week could be the first.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {history.map((h) => (
                <li key={h.scope} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-night-900/70 px-4 py-2.5">
                  <span className="text-sm font-semibold">
                    Week of {weekOf(new Date(h.winners[0].at).getTime()).start.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {h.winners.map((w) => {
                      const m = memberById.get(w.userId);
                      return m ? (
                        <span key={w.userId} className="flex items-center gap-1.5 text-xs">
                          <Avatar name={m.display_name} url={m.avatar_url} color={m.color} size={20} />
                          {m.display_name}
                        </span>
                      ) : null;
                    })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Family / sprite firsts behind Trailblazer & Scout */}
      {related && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-display text-xl text-zap">{related.title}</h2>
            <p className="text-sm text-slate-400">
              Only firsts held alone count toward this ladder. Shared ones (ties, usually from the spreadsheet era) are listed
              but don&apos;t count.
            </p>
          </div>
          {relatedRows.length === 0 ? (
            <p className="text-sm text-slate-500">None yet.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {relatedRows.map((r) => (
                <li key={r.scope} className="flex items-center justify-between gap-3 rounded-xl bg-night-900/70 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{r.label}</p>
                    <p className="text-[11px] text-slate-500">
                      {r.list.length > 1 ? `Shared by ${r.list.length}` : "Sole first ✓"} · {awardWhen(r.list[0])}
                    </p>
                  </div>
                  <div className="flex -space-x-1.5">
                    {r.list.map((w) => {
                      const m = memberById.get(w.userId);
                      return m ? <Avatar key={w.userId} name={m.display_name} url={m.avatar_url} color={m.color} size={24} /> : null;
                    })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/achievements" className="w-fit text-sm text-slate-400 hover:text-white">
      ← All achievements
    </Link>
  );
}

function Tag({ children, strong = false }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <span className={`rounded-md px-2 py-1 ${strong ? "bg-zap text-night-950" : "bg-white/5 text-slate-300"}`}>{children}</span>
  );
}
