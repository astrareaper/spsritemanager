"use client";

import { useRef, useState } from "react";
import type { Sprite } from "@/lib/types";
import { isNew, spriteLabel } from "@/lib/types";
import { variantStyle } from "@/lib/variants";
import type { Density } from "@/lib/use-density";
import { useSquad } from "./squad-provider";
import { Avatar } from "./avatar";
import { SpriteArt } from "./sprite-art";

/**
 * A sprite you tap to register/unregister. The whole card is the tap target
 * (well above the ~44px minimum even in compact mode); the picture button is a
 * separate control with an enlarged invisible hit area.
 */
export function SpriteCard({ sprite, density = "compact" }: { sprite: Sprite; density?: Density }) {
  const { me, members, ownersBySprite, pending, toggle, uploadImage } = useSquad();
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const owners = ownersBySprite.get(sprite.id) ?? new Set<string>();
  const owned = owners.has(me.id);
  const busy = pending.has(sprite.id);
  const v = variantStyle(sprite.variant);
  const label = spriteLabel(sprite);
  const teammatesWithIt = members.filter((m) => m.id !== me.id && owners.has(m.id));
  const compact = density === "compact";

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
        aria-label={`${label}. ${owned ? "You have it. Tap to unregister." : "Tap to register."}${
          teammatesWithIt.length ? ` ${teammatesWithIt.map((m) => m.display_name).join(", ")} can give it to you.` : ""
        }`}
        title={label}
        className={`relative flex w-full flex-col text-left transition active:scale-[0.96] ${
          compact ? "gap-1 rounded-2xl border p-1.5" : "gap-2 rounded-3xl border p-2.5"
        } ${owned ? `border-transparent bg-night-800 ring-2 ${v.ring}` : "border-white/5 bg-night-900/70 hover:border-white/15"} ${
          busy ? "opacity-70" : ""
        }`}
      >
        <div className={`relative transition ${owned ? "" : "opacity-45 grayscale-[70%] group-hover:opacity-80"}`}>
          <SpriteArt sprite={sprite} size={compact ? "card" : "md"} />
          {/* A squadmate can pass it to you */}
          {compact && !owned && teammatesWithIt.length > 0 && (
            <span aria-hidden className="absolute bottom-1 left-1 h-2.5 w-2.5 rounded-full bg-zap ring-2 ring-night-900" />
          )}
        </div>

        {/* Owned check */}
        <span
          aria-hidden
          className={`absolute flex items-center justify-center rounded-full font-bold transition ${
            compact ? "right-2.5 top-2.5 h-5 w-5 text-[11px]" : "right-3.5 top-3.5 h-7 w-7 text-sm"
          } ${owned ? "bg-zap text-night-950 shadow-lg" : "bg-black/40 text-white/40"}`}
        >
          {owned ? "✓" : "+"}
        </span>

        {isNew(sprite) && (
          <span
            className={`absolute rounded bg-rose-500 font-bold uppercase tracking-wider ${
              compact ? "left-2.5 top-2.5 px-1 py-px text-[8px]" : "left-3.5 top-3.5 px-1.5 py-0.5 text-[10px]"
            }`}
          >
            New
          </span>
        )}

        <div className={`flex flex-col px-0.5 ${compact ? "min-h-[1.9rem] gap-0.5" : "min-h-[2.5rem] gap-1"}`}>
          <span
            className={`w-fit font-bold uppercase tracking-wider ${v.chip} ${
              compact ? "max-w-full truncate rounded px-1 py-px text-[8px]" : "rounded-md px-1.5 py-0.5 text-[10px]"
            }`}
          >
            {sprite.variant}
          </span>
          <span className={`font-semibold ${compact ? "line-clamp-2 text-[11px] leading-[1.15]" : "text-sm leading-tight"}`}>
            {compact ? stripVariant(label, sprite.variant) : label}
          </span>
        </div>

        <div className="flex items-center justify-between px-0.5">
          <div className={`flex ${compact ? "-space-x-1" : "-space-x-1.5"}`}>
            {members.map((m) => (
              <Avatar
                key={m.id}
                name={m.display_name}
                url={m.avatar_url}
                color={m.color}
                size={compact ? 14 : 22}
                dim={!owners.has(m.id)}
                title={`${m.display_name}${owners.has(m.id) ? " has it" : " doesn't have it"}`}
              />
            ))}
          </div>
          {!compact && !owned && teammatesWithIt.length > 0 && (
            <span className="text-[10px] font-semibold uppercase tracking-wide text-zap">Ask squad</span>
          )}
        </div>
      </button>

      {/* Add / change picture: separate control with an enlarged invisible hit area */}
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        aria-label={sprite.image_url ? `Change picture for ${label}` : `Add a picture for ${label}`}
        title={sprite.image_url ? "Change picture" : "Add picture"}
        className={`absolute z-10 flex items-center justify-center rounded-full shadow-lg transition before:absolute before:-inset-2 before:content-[''] ${
          compact ? "right-2.5 top-[calc(100%-4.4rem)] h-6 w-6" : "bottom-[42%] right-4 h-8 gap-1 px-2.5 text-xs font-semibold"
        } ${
          sprite.image_url
            ? "invisible bg-black/60 text-white group-hover:visible focus-visible:visible pointer-coarse:!invisible"
            : "bg-white/90 text-night-950 hover:bg-white"
        } ${uploading ? "visible! animate-pulse" : ""}`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className={`fill-none stroke-current stroke-2 ${compact ? "h-3.5 w-3.5" : "h-4 w-4"}`}>
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
        {!compact && (uploading ? "Uploading…" : sprite.image_url ? "" : "Add")}
      </button>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onFile} className="hidden" />
    </div>
  );
}

/** The variant chip already says "Gold", so compact cards show "Water Sprite" instead of "Gold Water Sprite". */
function stripVariant(label: string, variant: string) {
  if (variant !== "Base" && label.startsWith(`${variant} `)) return label.slice(variant.length + 1);
  return label;
}
