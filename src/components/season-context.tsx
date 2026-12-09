"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Season, Sprite } from "@/lib/types";
import { useSquad } from "./squad-provider";

export const ALL_SEASONS = "all";
const STORAGE_KEY = "sprite-squad-season";

type SeasonState = {
  /** Seasons, newest first (empty if seasons aren't set up yet). */
  seasons: Season[];
  /** Selected season id, or "all". */
  selected: string;
  select: (id: string) => void;
  selectedSeason: Season | null;
  /** Sprites in the selected season, in season order (or every sprite once, for "all"). */
  visibleSprites: Sprite[];
  /** sprite id -> season ids it appears in (newest first) */
  seasonsOf: Map<number, string[]>;
  /** Sprites in a given season, in season order. */
  spritesIn: (seasonId: string) => Sprite[];
  /** Short label for a season id. */
  label: (seasonId: string) => string;
};

const SeasonContext = createContext<SeasonState | null>(null);

export function useSeason(): SeasonState {
  const ctx = useContext(SeasonContext);
  if (!ctx) throw new Error("useSeason must be used inside <SeasonProvider>");
  return ctx;
}

function readStored(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function SeasonProvider({ children }: { children: ReactNode }) {
  const { sprites, seasons, spriteSeasons } = useSquad();
  const current = seasons.find((s) => s.is_current) ?? seasons[0] ?? null;
  const [chosen, setChosen] = useState<string | null>(null);

  // Restore the last choice on this device
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage after mount
    setChosen(readStored());
  }, []);

  const valid = (id: string | null) => id === ALL_SEASONS || seasons.some((s) => s.id === id);
  const selected = seasons.length === 0 ? ALL_SEASONS : valid(chosen) ? chosen! : (current?.id ?? ALL_SEASONS);

  const select = useCallback((id: string) => {
    setChosen(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* storage unavailable: choice just won't be remembered */
    }
  }, []);

  const value = useMemo<SeasonState>(() => {
    const spriteById = new Map(sprites.map((s) => [s.id, s]));
    const order = new Map(seasons.map((s, i) => [s.id, i]));

    const seasonsOf = new Map<number, string[]>();
    const lineups = new Map<string, { sprite: Sprite; position: number }[]>();
    for (const row of spriteSeasons) {
      const sprite = spriteById.get(row.sprite_id);
      if (!sprite) continue;
      if (!seasonsOf.has(row.sprite_id)) seasonsOf.set(row.sprite_id, []);
      seasonsOf.get(row.sprite_id)!.push(row.season_id);
      if (!lineups.has(row.season_id)) lineups.set(row.season_id, []);
      lineups.get(row.season_id)!.push({ sprite, position: row.position ?? sprite.id });
    }
    for (const list of seasonsOf.values()) list.sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));

    const spritesIn = (seasonId: string) =>
      (lineups.get(seasonId) ?? []).sort((a, b) => a.position - b.position).map((x) => x.sprite);

    const visibleSprites = selected === ALL_SEASONS ? sprites : spritesIn(selected);
    const label = (id: string) => {
      const s = seasons.find((x) => x.id === id);
      return s ? s.name : id;
    };

    return {
      seasons,
      selected,
      select,
      selectedSeason: seasons.find((s) => s.id === selected) ?? null,
      visibleSprites,
      seasonsOf,
      spritesIn,
      label,
    };
  }, [sprites, seasons, spriteSeasons, selected, select]);

  return <SeasonContext.Provider value={value}>{children}</SeasonContext.Provider>;
}
