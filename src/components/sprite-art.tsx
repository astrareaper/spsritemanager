/* eslint-disable @next/next/no-img-element -- sprite images come from Supabase Storage / the wiki */
import type { Sprite } from "@/lib/types";
import { variantStyle } from "@/lib/variants";

/** The sprite picture, or a styled placeholder if there's no image yet. */
export function SpriteArt({ sprite, size = "md" }: { sprite: Sprite; size?: "sm" | "md" | "card" }) {
  const v = variantStyle(sprite.variant);
  const box =
    size === "sm" ? "h-12 w-12 rounded-xl" : size === "card" ? "aspect-square w-full rounded-xl" : "aspect-square w-full rounded-2xl";

  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${v.glow} to-night-800 ${box}`}>
      {sprite.image_url ? (
        <img
          src={sprite.image_url}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-contain p-[8%] drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]"
        />
      ) : (
        <span
          aria-hidden
          className={`absolute inset-0 flex items-center justify-center font-display text-white/80 ${
            size === "sm" ? "text-xl" : size === "card" ? "text-2xl" : "text-5xl"
          }`}
        >
          {sprite.base_name.slice(0, 1)}
        </span>
      )}
    </div>
  );
}
