"use client";

import { useMemo } from "react";
import { useSquad, type Member } from "@/components/squad-provider";
import { useSeason } from "@/components/season-context";
import { Avatar } from "@/components/avatar";
import { SpriteArt } from "@/components/sprite-art";
import { spriteLabel, type Sprite } from "@/lib/types";
import { variantStyle } from "@/lib/variants";

function SpriteRow({ sprite }: { sprite: Sprite }) {
  const v = variantStyle(sprite.variant);
  return (
    <li className="flex items-center gap-3 rounded-xl bg-night-900/70 p-2">
      <SpriteArt sprite={sprite} size="sm" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-sm font-semibold">{spriteLabel(sprite)}</span>
        <span className={`w-fit rounded px-1.5 py-px text-[10px] font-bold uppercase tracking-wider ${v.chip}`}>
          {sprite.variant}
        </span>
      </div>
    </li>
  );
}

function TeammateBlock({
  member,
  sprites,
  verb,
}: {
  member: Member;
  sprites: Sprite[];
  verb: string;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-night-800/60 p-4">
      <div className="flex items-center gap-3">
        <Avatar name={member.display_name} url={member.avatar_url} color={member.color} size={36} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{member.display_name}</p>
          <p className="text-xs text-slate-400">
            {sprites.length} {verb}
          </p>
        </div>
      </div>
      {sprites.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {sprites.map((s) => (
            <SpriteRow key={s.id} sprite={s} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">Nothing here right now.</p>
      )}
    </div>
  );
}

export default function TradesPage() {
  const { me, members, spritesByUser, ownersBySprite } = useSquad();
  const { visibleSprites: sprites, selectedSeason } = useSeason();
  const teammates = useMemo(() => members.filter((m) => m.id !== me.id), [members, me.id]);

  const { canGet, canGive, nobody } = useMemo(() => {
    const mine = spritesByUser.get(me.id) ?? new Set<number>();
    const canGet = teammates.map((m) => ({
      member: m,
      list: sprites.filter((s) => !mine.has(s.id) && spritesByUser.get(m.id)?.has(s.id)),
    }));
    const canGive = teammates.map((m) => ({
      member: m,
      list: sprites.filter((s) => mine.has(s.id) && !spritesByUser.get(m.id)?.has(s.id)),
    }));
    const nobody = sprites.filter((s) => (ownersBySprite.get(s.id)?.size ?? 0) === 0);
    return { canGet, canGive, nobody };
  }, [teammates, sprites, me.id, spritesByUser, ownersBySprite]);

  const totalGet = new Set(canGet.flatMap((g) => g.list.map((s) => s.id))).size;

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <div>
          <h1 className="font-display text-3xl">
            Trades{selectedSeason ? <span className="text-slate-400"> · {selectedSeason.name}</span> : null}
          </h1>
          <p className="text-sm text-slate-400">
            {totalGet > 0
              ? `Your squad can pass you ${totalGet} sprite${totalGet === 1 ? "" : "s"} you're missing.`
              : "Nobody in the squad has a sprite you're missing right now."}
          </p>
        </div>
        <h2 className="font-display text-xl text-zap">You can get</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {canGet.map(({ member, list }) => (
            <TeammateBlock key={member.id} member={member} sprites={list} verb="to pass you" />
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl text-zap">You can give</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {canGive.map(({ member, list }) => (
            <TeammateBlock key={member.id} member={member} sprites={list} verb="they need from you" />
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="font-display text-xl text-zap">Nobody has these yet</h2>
          <p className="text-sm text-slate-400">The squad&apos;s hunt list: {nobody.length} sprites.</p>
        </div>
        {nobody.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {nobody.map((s) => (
              <SpriteRow key={s.id} sprite={s} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
