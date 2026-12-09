"use client";

import { useRef, useState } from "react";
import type { Sprite } from "@/lib/types";
import { isNew, spriteLabel } from "@/lib/types";
import { variantStyle } from "@/lib/variants";
import { useSquad } from "./squad-provider";
import { Avatar } from "./avatar";
import { SpriteArt } from "./sprite-art";

export function SpriteCard({ sprite }: { sprite: Sprite }) {
  const { me, members, ownersBySprite, pending, toggle, uploadImage } = useSquad();
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const owners = ownersBySprite.get(sprite.id) ?? new Set<string>();
  const owned = owners.has(me.id);
  const busy = pending.has(sprite.id);
  const v = variantStyle(sprite.variant);
  const label = spriteLabel(sprite);
  const teammatesWithIt = members.filter((m) => m.id !== me.id && owners.has(m.id));

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    await uploadImage(sprite.id, file);
    setUploading(false);
  }

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => toggle(sprite.id)}
        aria-pressed={owned}
        aria-label={`${label}. ${owned ? "You have it. Tap to unregister." : "Tap to register."}`}
        className={`relative flex w-full flex-col gap-2 rounded-3xl border p-2.5 text-left transition active:scale-[0.97] ${
          owned
            ? `border-transparent bg-night-800 ring-2 ${v.ring}`
            : "border-white/5 bg-night-900/70 hover:border-white/15"
        } ${busy ? "opacity-70" : ""}`}
      >
        <div className={`relative transition ${owned ? "" : "opacity-45 grayscale-[70%] group-hover:opacity-80"}`}>
          <SpriteArt sprite={sprite} />
        </div>

        {/* Owned check */}
        <span
          aria-hidden
          className={`absolute right-3.5 top-3.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold transition ${
            owned ? "bg-zap text-night-950 shadow-lg" : "bg-black/40 text-white/40"
          }`}
        >
          {owned ? "✓" : "+"}
        </span>

        {isNew(sprite) && (
          <span className="absolute left-3.5 top-3.5 rounded-md bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
            New
          </span>
        )}

        <div className="flex min-h-[2.5rem] flex-col gap-1 px-0.5">
          <span className={`w-fit rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${v.chip}`}>
            {sprite.variant}
          </span>
          <span className="text-sm font-semibold leading-tight">{label}</span>
        </div>

        <div className="flex items-center justify-between px-0.5">
          <div className="flex -space-x-1.5">
            {members.map((m) => (
              <Avatar
                key={m.id}
                name={m.display_name}
                url={m.avatar_url}
                color={m.color}
                size={22}
                dim={!owners.has(m.id)}
                title={`${m.display_name}${owners.has(m.id) ? " has it" : " doesn't have it"}`}
              />
            ))}
          </div>
          {!owned && teammatesWithIt.length > 0 && (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-zap">Ask squad</span>
          )}
        </div>
      </button>

      {/* Add / change picture (separate from the register button) */}
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        aria-label={sprite.image_url ? `Change picture for ${label}` : `Add a picture for ${label}`}
        title={sprite.image_url ? "Change picture" : "Add picture"}
        className={`absolute bottom-[42%] right-4 flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold shadow-lg transition ${
          sprite.image_url
            ? "bg-black/60 text-white opacity-0 focus:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-80"
            : "bg-white/90 text-night-950 hover:bg-white"
        } ${uploading ? "opacity-100" : ""}`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2">
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
        {uploading ? "Uploading…" : sprite.image_url ? "" : "Add"}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={onFile}
        className="hidden"
      />
    </div>
  );
}
