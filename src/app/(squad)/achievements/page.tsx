"use client";

import { useMemo, useState } from "react";
import { useSquad, type Member } from "@/components/squad-provider";
import { useAchievements } from "@/components/achievements-provider";
import { Avatar } from "@/components/avatar";
import { Medal, MedalCounts, TIER_STYLE } from "@/components/medal";
import { ProgressBar } from "@/components/progress-bar";
import { PLANNED, TIER_ORDER, type Achievement, type Award, type Category } from "@/lib/achievements";

const CATEGORIES: { id: Category; label: string; blurb: string }[] = [
  { id: "seasons", label: "Seasons", blurb: "Finish a season, and be first to do it." },
  { id: "collection", label: "Collection", blurb: "Grow the pile." },
  { id: "sets", label: "Sets", blurb: "Complete families and whole variant sets." },
  { id: "firsts", label: "Firsts & rarities", blurb: "Get there before anyone else." },
  { id: "leadership", label: "Leadership", blurb: "Hold first place in the current season." },
  { id: "squad", label: "Squad", blurb: "Medals the whole squad earns together." },
  { id: "secret", label: "Secret", blurb: "You'll know it when you see it." },
];

function when(a: Award) {
  if (a.legacy) return "Spreadsheet era";
  return new Date(a.at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function timeLeft(end: Date) {
  const ms = end.getTime() - Date.now();
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  return d > 0 ? `${d}d ${h}h left` : `${h}h left`;
}

type GroupInfo = {
  group: string;
  tiers: Achievement[];
  category: Category;
  /** user id -> awards in this group */
  byUser: Map<string, { achievement: Achievement; award: Award }[]>;
};

export default function AchievementsPage() {
  const { me, members } = useSquad();
  const { achievements, earned, byId, progress, medals, week, persistent } = useAchievements();
  const [category, setCategory] = useState<Category | "all">("all");

  const groups = useMemo(() => {
    const map = new Map<string, GroupInfo>();
    for (const a of achievements) {
      if (a.hidden) continue;
      if (!map.has(a.group)) map.set(a.group, { group: a.group, tiers: [], category: a.category, byUser: new Map() });
      map.get(a.group)!.tiers.push(a);
    }
    for (const g of map.values()) g.tiers.sort((x, y) => TIER_ORDER.indexOf(x.tier) - TIER_ORDER.indexOf(y.tier));
    for (const w of earned) {
      const a = byId.get(w.achievementId);
      if (!a || a.hidden) continue;
      const g = map.get(a.group)!;
      if (!g.byUser.has(w.userId)) g.byUser.set(w.userId, []);
      g.byUser.get(w.userId)!.push({ achievement: a, award: w });
    }
    return [...map.values()];
  }, [achievements, earned, byId]);

  const nonWeekly = groups.filter((g) => g.category !== "weekly");
  const myUnlocked = nonWeekly.filter((g) => g.byUser.has(me.id)).length;
  const myMedals = medals.get(me.id)!;
  const table = [...members].sort((a, b) => (medals.get(b.id)?.points ?? 0) - (medals.get(a.id)?.points ?? 0));

  // Up next: my closest locked tiers
  const upNext = useMemo(() => {
    return nonWeekly
      .filter((g) => g.category !== "secret")
      .map((g) => {
        const mine = new Set((g.byUser.get(me.id) ?? []).map((x) => x.achievement.id));
        const next = g.tiers.find((t) => !mine.has(t.id));
        const p = progress.get(g.group)?.get(me.id);
        return { g, next, p };
      })
      .filter((x) => x.next && x.p && x.p.target > 0 && x.p.value < x.p.target)
      .sort((a, b) => b.p!.value / b.p!.target - a.p!.value / a.p!.target)
      .slice(0, 6);
  }, [nonWeekly, progress, me.id]);

  const weekly = groups.filter((g) => g.category === "weekly");
  const shown = nonWeekly.filter((g) => category === "all" || g.category === category);

  return (
    <div className="flex flex-col gap-10">
      {/* Summary */}
      <section className="flex flex-col gap-4">
        <div>
          <h1 className="font-display text-3xl">Achievements</h1>
          <p className="text-sm text-slate-400">
            Medals for milestones, sets, firsts and streaks. Everything before the app counts too.
          </p>
        </div>
        {!persistent && (
          <p className="rounded-xl bg-amber-500/15 px-4 py-3 text-sm text-amber-200">
            Medals aren&apos;t being saved yet. Run <code>supabase/06_achievements.sql</code> in Supabase so they become
            permanent.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-night-800/60 p-4">
            <p className="text-xs uppercase tracking-wider text-slate-400">Your medal points</p>
            <p className="mt-1 font-display text-4xl text-zap">{myMedals.points}</p>
            <MedalCounts counts={myMedals.counts} />
          </div>
          <div className="rounded-2xl border border-white/10 bg-night-800/60 p-4">
            <p className="text-xs uppercase tracking-wider text-slate-400">Unlocked</p>
            <p className="mt-1 font-display text-4xl tabular-nums text-zap">
              {myUnlocked}
              <span className="text-xl text-slate-400">/{nonWeekly.length}</span>
            </p>
            <ProgressBar value={myUnlocked} max={nonWeekly.length} color={me.color} />
          </div>
          <div className="rounded-2xl border border-white/10 bg-night-800/60 p-4">
            <p className="text-xs uppercase tracking-wider text-slate-400">Latest</p>
            {myMedals.badges[0] ? (
              (() => {
                const latest = [...myMedals.badges].sort((x, y) => y.award.at.localeCompare(x.award.at))[0];
                return (
                  <div className="mt-2 flex items-center gap-3">
                    <Medal icon={latest.achievement.icon} tier={latest.achievement.tier} size={44} />
                    <div>
                      <p className="font-semibold">{latest.achievement.title}</p>
                      <p className="text-xs text-slate-400">{when(latest.award)}</p>
                    </div>
                  </div>
                );
              })()
            ) : (
              <p className="mt-2 text-sm text-slate-500">Nothing yet, go collect!</p>
            )}
          </div>
        </div>
      </section>

      {/* Medal table */}
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl text-zap">Medal table</h2>
        <ol className="flex flex-col gap-2">
          {table.map((m, i) => {
            const md = medals.get(m.id)!;
            return (
              <li
                key={m.id}
                className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3 ${
                  m.id === me.id ? "border-zap/40 bg-night-800" : "border-white/10 bg-night-900/70"
                }`}
              >
                <span className="w-6 text-center font-display text-xl text-slate-400">{i + 1}</span>
                <Avatar name={m.display_name} url={m.avatar_url} color={m.color} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{m.display_name}</p>
                  <MedalCounts counts={md.counts} compact />
                </div>
                <div className="hidden gap-1 sm:flex">
                  {md.badges.slice(0, 5).map((b) => (
                    <Medal key={b.achievement.id} icon={b.achievement.icon} tier={b.achievement.tier} size={30} title={b.achievement.title} />
                  ))}
                </div>
                <span className="w-16 text-right font-display text-2xl tabular-nums text-zap">{md.points}</span>
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-slate-500">Points: Bronze 1 · Silver 2 · Gold 3 · Platinum 5 · Legend 5</p>
      </section>

      {/* This week */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl text-zap">This week&apos;s challenges</h2>
          <span className="text-xs text-slate-400">{timeLeft(week.end)}</span>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {weekly.map((g) => {
            const a = g.tiers[0];
            const doneThisWeek = members.filter((m) => (g.byUser.get(m.id) ?? []).some((x) => x.award.scope === week.id));
            const p = progress.get(g.group)?.get(me.id);
            const mineDone = doneThisWeek.some((m) => m.id === me.id);
            return (
              <div key={g.group} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-night-800/60 p-4">
                <div className="flex items-center gap-3">
                  <Medal icon={a.icon} tier={a.tier} size={44} locked={!mineDone} />
                  <div className="min-w-0">
                    <p className="font-semibold">{a.title}</p>
                    <p className="text-xs text-slate-400">{a.description}</p>
                  </div>
                </div>
                {p && a.id !== "weekly-fresh" && (
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-slate-400">
                      <span>{a.id === "weekly-mvp" ? "You vs the week's best" : "You"}</span>
                      <span className="tabular-nums">
                        {p.value}/{p.target}
                      </span>
                    </div>
                    <ProgressBar value={p.value} max={p.target} color={me.color} height={6} />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span>{doneThisWeek.length ? "Done this week:" : "Nobody yet this week"}</span>
                  <div className="flex -space-x-1.5">
                    {doneThisWeek.map((m) => (
                      <Avatar key={m.id} name={m.display_name} url={m.avatar_url} color={m.color} size={22} />
                    ))}
                  </div>
                </div>
                <WinCounts g={g} members={members} />
              </div>
            );
          })}
        </div>
      </section>

      {/* Up next */}
      {upNext.length > 0 && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-display text-xl text-zap">Up next for you</h2>
            <p className="text-sm text-slate-400">The medals you&apos;re closest to.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upNext.map(({ g, next, p }) => (
              <div key={g.group} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-night-900/70 p-3">
                <Medal icon={next!.icon} tier={next!.tier} size={44} locked />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{next!.title}</p>
                  <p className="truncate text-xs text-slate-400">{next!.description}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <ProgressBar value={p!.value} max={p!.target} color={me.color} height={5} />
                    <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
                      {p!.value}/{p!.target}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* All achievements */}
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl text-zap">All achievements</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          {[{ id: "all" as const, label: "All" }, ...CATEGORIES].map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              aria-pressed={category === c.id}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                category === c.id ? "bg-zap text-night-950" : "bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        {CATEGORIES.filter((c) => category === "all" || c.id === category).map((c) => {
          const list = shown.filter((g) => g.category === c.id);
          if (!list.length) return null;
          return (
            <div key={c.id} className="flex flex-col gap-3">
              <div className="flex items-baseline gap-3">
                <h3 className="font-display text-lg">{c.label}</h3>
                <span className="text-xs text-slate-400">{c.blurb}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((g) => (
                  <GroupCard key={g.group} g={g} me={me} members={members} progress={progress.get(g.group)?.get(me.id)} />
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* Planned */}
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-display text-xl text-zap">Planned</h2>
          <p className="text-sm text-slate-400">Coming once the app can track what they need.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PLANNED.map((p) => (
            <div key={p.title} className="flex items-center gap-3 rounded-2xl border border-dashed border-white/10 p-3 opacity-80">
              <Medal icon={p.icon} tier="gold" size={40} locked />
              <div className="min-w-0">
                <p className="font-semibold">{p.title}</p>
                <p className="text-xs text-slate-400">{p.description}</p>
                <p className="text-[11px] text-slate-500">Needs {p.needs}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function WinCounts({ g, members }: { g: GroupInfo; members: Member[] }) {
  const counts = members
    .map((m) => ({ m, n: (g.byUser.get(m.id) ?? []).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  if (!counts.length) return null;
  return (
    <p className="border-t border-white/5 pt-2 text-[11px] text-slate-500">
      All-time:{" "}
      {counts.map((x, i) => (
        <span key={x.m.id}>
          {i > 0 && " · "}
          <span style={{ color: x.m.color }}>{x.m.display_name}</span> ×{x.n}
        </span>
      ))}
    </p>
  );
}

function GroupCard({
  g,
  me,
  members,
  progress,
}: {
  g: GroupInfo;
  me: Member;
  members: Member[];
  progress?: { value: number; target: number };
}) {
  const mine = g.byUser.get(me.id) ?? [];
  const myIds = new Set(mine.map((x) => x.achievement.id));
  const best = [...mine].sort((a, b) => TIER_ORDER.indexOf(b.achievement.tier) - TIER_ORDER.indexOf(a.achievement.tier))[0];
  const next = g.tiers.find((t) => !myIds.has(t.id));
  const shownTier = best?.achievement ?? g.tiers[0];
  const anyone = g.byUser.size > 0;
  const secretLocked = shownTier.secret && !anyone;
  const exclusive = g.tiers.some((t) => t.exclusive);

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border p-4 ${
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
          {best && <p className={`mt-1 text-[11px] font-semibold ${TIER_STYLE[best.achievement.tier].text}`}>
            {TIER_STYLE[best.achievement.tier].label} · {when(best.award)}
          </p>}
        </div>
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

      {next && progress && progress.target > 1 && !secretLocked && (
        <div className="flex items-center gap-2">
          <ProgressBar value={progress.value} max={progress.target} color={me.color} height={5} />
          <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
            {progress.value}/{progress.target}
          </span>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-2">
        <span className="text-[11px] text-slate-500">{exclusive ? (anyone ? "Claimed by" : "Up for grabs") : "Earned by"}</span>
        <div className="flex gap-1">
          {members.map((m) => {
            const list = g.byUser.get(m.id);
            const top = list?.sort((a, b) => TIER_ORDER.indexOf(b.achievement.tier) - TIER_ORDER.indexOf(a.achievement.tier))[0];
            return (
              <span
                key={m.id}
                className="rounded-full p-[2px]"
                style={{ background: top ? TIER_STYLE[top.achievement.tier].ring : "transparent" }}
                title={top ? `${m.display_name}: ${top.achievement.title} (${when(top.award)})` : `${m.display_name}: not yet`}
              >
                <Avatar name={m.display_name} url={m.avatar_url} color={m.color} size={22} dim={!top} />
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
