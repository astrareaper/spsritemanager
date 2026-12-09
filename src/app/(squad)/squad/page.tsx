"use client";

import { useMemo } from "react";
import { useSquad } from "@/components/squad-provider";
import { useSeason } from "@/components/season-context";
import { useAchievements, playerHref } from "@/components/achievements-provider";
import { Medal, MedalCounts } from "@/components/medal";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { ProgressBar } from "@/components/progress-bar";
import { SpriteArt } from "@/components/sprite-art";
import { spriteLabel } from "@/lib/types";

function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function SquadPage() {
  const { me, members, sprites: allSprites, spritesByUser, ownersBySprite, ownership } = useSquad();
  const { visibleSprites: sprites, selectedSeason, seasons, spritesIn, select } = useSeason();
  const { medals } = useAchievements();
  const total = sprites.length;
  const countIn = (userId: string, list: { id: number }[]) => {
    const owned = spritesByUser.get(userId);
    return owned ? list.filter((s) => owned.has(s.id)).length : 0;
  };

  const stats = useMemo(() => {
    let anyone = 0;
    let everyone = 0;
    const loneWolves: { spriteId: number; ownerId: string }[] = [];
    for (const s of sprites) {
      const owners = ownersBySprite.get(s.id);
      const n = owners?.size ?? 0;
      if (n > 0) anyone += 1;
      if (n === members.length && n > 0) everyone += 1;
      if (n === 1 && members.length > 1) loneWolves.push({ spriteId: s.id, ownerId: [...owners!][0] });
    }
    return { anyone, everyone, loneWolves };
  }, [sprites, ownersBySprite, members.length]);

  const ranked = useMemo(
    () => {
      const count = (id: string) => {
        const owned = spritesByUser.get(id);
        return owned ? sprites.filter((s) => owned.has(s.id)).length : 0;
      };
      return [...members].sort((a, b) => count(b.id) - count(a.id));
    },
    [members, spritesByUser, sprites],
  );

  // Activity feed: skip the rows copied over from the spreadsheet when each person claimed their name
  const feed = useMemo(() => {
    const claimedAt = new Map(members.map((m) => [m.id, m.claimed_at ? new Date(m.claimed_at).getTime() : 0]));
    const spriteById = new Map(allSprites.map((s) => [s.id, s]));
    const memberById = new Map(members.map((m) => [m.id, m]));
    return ownership
      .filter((o) => memberById.has(o.user_id))
      .filter((o) => new Date(o.acquired_at).getTime() > (claimedAt.get(o.user_id) ?? 0) + 10_000)
      .sort((a, b) => b.acquired_at.localeCompare(a.acquired_at))
      .slice(0, 12)
      .map((o) => ({ ...o, sprite: spriteById.get(o.sprite_id), member: memberById.get(o.user_id)! }))
      .filter((o) => o.sprite);
  }, [ownership, members, allSprites]);

  const memberById = new Map(members.map((m) => [m.id, m]));
  const spriteById = new Map(sprites.map((s) => [s.id, s]));

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <h1 className="font-display text-3xl">
          Squad{selectedSeason ? <span className="text-slate-400"> · {selectedSeason.name}</span> : null}
        </h1>
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Squad coverage" value={`${stats.anyone}/${total}`} hint="owned by at least one of you" />
          <Stat label="Everyone has" value={`${stats.everyone}/${total}`} hint="all four collected" />
          <Stat label="Only one has" value={`${stats.loneWolves.length}`} hint="worth passing around" />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl text-zap">Leaderboard</h2>
        <ol className="flex flex-col gap-2">
          {ranked.map((m, i) => {
            const count = countIn(m.id, sprites);
            return (
              <li
                key={m.id}
                className={`flex items-center gap-4 rounded-2xl border p-4 ${
                  m.id === me.id ? "border-zap/40 bg-night-800" : "border-white/10 bg-night-900/70"
                }`}
              >
                <span className="w-6 text-center font-display text-xl text-slate-400">{i + 1}</span>
                <Avatar name={m.display_name} url={m.avatar_url} color={m.color} size={44} />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate font-semibold">
                      {m.display_name} <span className="text-xs font-normal text-slate-400">({m.player_name})</span>
                    </p>
                    <span className="shrink-0 tabular-nums text-sm text-slate-300">
                      {count}/{total} · {total ? Math.round((count / total) * 100) : 0}%
                    </span>
                  </div>
                  <ProgressBar value={count} max={total} color={m.color} />
                  <Link href={playerHref(m.id)} className="flex flex-wrap items-center gap-2" title={`See ${m.display_name}'s achievements`}>
                    <div className="flex gap-1">
                      {(medals.get(m.id)?.badges ?? []).slice(0, 6).map((b) => (
                        <Medal key={b.achievement.id} icon={b.achievement.icon} tier={b.achievement.tier} size={24} title={b.achievement.title} />
                      ))}
                    </div>
                    {medals.get(m.id) && <MedalCounts counts={medals.get(m.id)!.counts} compact />}
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {seasons.length > 0 && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-display text-xl text-zap">Season history</h2>
            <p className="text-sm text-slate-400">How the squad did in every season. Tap one to open it.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {seasons.map((season) => {
              const list = spritesIn(season.id);
              const covered = list.filter((s) => (ownersBySprite.get(s.id)?.size ?? 0) > 0).length;
              return (
                <button
                  key={season.id}
                  onClick={() => {
                    select(season.id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className={`flex flex-col gap-3 rounded-2xl border p-4 text-left transition hover:border-white/25 ${
                    selectedSeason?.id === season.id ? "border-zap/50 bg-night-800" : "border-white/10 bg-night-900/70"
                  }`}
                >
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-lg">{season.name}</span>
                    {season.short && <span className="text-xs text-slate-400">{season.short}</span>}
                    {season.is_current && (
                      <span className="rounded bg-zap px-1 py-px text-[9px] font-bold uppercase tracking-wider text-night-950">
                        Now
                      </span>
                    )}
                    <span className="ml-auto text-xs tabular-nums text-slate-400">
                      squad {covered}/{list.length}
                    </span>
                  </div>
                  <ul className="flex flex-col gap-2">
                    {members.map((m) => {
                      const c = countIn(m.id, list);
                      return (
                        <li key={m.id} className="flex items-center gap-2">
                          <Avatar name={m.display_name} url={m.avatar_url} color={m.color} size={20} />
                          <div className="flex-1">
                            <ProgressBar value={c} max={list.length} color={m.color} height={6} />
                          </div>
                          <span className="w-16 text-right text-xs tabular-nums text-slate-300">
                            {c}/{list.length}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid gap-10 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl text-zap">Recent registrations</h2>
          {feed.length === 0 ? (
            <p className="text-sm text-slate-500">Nothing new yet. Go register some sprites!</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {feed.map((f) => (
                <li key={`${f.user_id}-${f.sprite_id}`} className="flex items-center gap-3 rounded-xl bg-night-900/70 p-2">
                  <SpriteArt sprite={f.sprite!} size="sm" />
                  <p className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold" style={{ color: f.member.color }}>
                      {f.member.display_name}
                    </span>{" "}
                    got <span className="font-semibold">{spriteLabel(f.sprite!)}</span>
                  </p>
                  <span className="shrink-0 text-xs text-slate-500">{timeAgo(f.acquired_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl text-zap">Only one of you has</h2>
          {stats.loneWolves.length === 0 ? (
            <p className="text-sm text-slate-500">No sprites are held by just one person.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {stats.loneWolves.map(({ spriteId, ownerId }) => {
                const s = spriteById.get(spriteId)!;
                const owner = memberById.get(ownerId)!;
                return (
                  <li key={spriteId} className="flex items-center gap-3 rounded-xl bg-night-900/70 p-2">
                    <SpriteArt sprite={s} size="sm" />
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold">{spriteLabel(s)}</p>
                    <Avatar name={owner.display_name} url={owner.avatar_url} color={owner.color} size={26} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-night-800/60 p-4">
      <p className="text-xs uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-1 font-display text-3xl tabular-nums text-zap">{value}</p>
      <p className="text-xs text-slate-500">{hint}</p>
    </div>
  );
}
