export type Sprite = {
  id: number;
  base_name: string;
  variant: string;
  name: string | null;
  image_url: string | null;
  rarity: string | null;
  season: string | null;
  created_at: string;
};

export type Profile = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  player_name: string | null;
};

export type Slot = {
  player_name: string;
  claimed_by: string | null;
  claimed_at: string | null;
};

export type Season = {
  id: string;
  name: string;
  short: string | null;
  sort: number;
  is_current: boolean;
};

export type SpriteSeason = {
  sprite_id: number;
  season_id: string;
  position: number | null;
};

export type Ownership = {
  user_id: string;
  sprite_id: number;
};

/** Display name for a sprite: the full in-game name, falling back to base + variant. */
export function spriteLabel(s: Sprite): string {
  if (s.name) return s.name;
  return s.variant === "Base" ? s.base_name : `${s.variant} ${s.base_name}`;
}

/** Sprites added in the last 7 days get a NEW badge. */
export function isNew(s: Sprite): boolean {
  return Date.now() - new Date(s.created_at).getTime() < 7 * 24 * 60 * 60 * 1000;
}
