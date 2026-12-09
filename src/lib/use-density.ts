"use client";

import { useCallback, useEffect, useState } from "react";

export type Density = "compact" | "large";
const KEY = "sprite-squad-density";
const EVENT = "sprite-squad-density";

/** Card size preference, remembered per device and shared across pages. */
export function useDensity(): [Density, (d: Density) => void] {
  const [density, setDensity] = useState<Density>("compact");

  useEffect(() => {
    const read = () => {
      try {
        const v = window.localStorage.getItem(KEY);
        if (v === "compact" || v === "large") setDensity(v);
      } catch {
        /* storage unavailable */
      }
    };
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, []);

  const set = useCallback((d: Density) => {
    setDensity(d);
    try {
      window.localStorage.setItem(KEY, d);
    } catch {
      /* storage unavailable */
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return [density, set];
}

/** Grid columns for sprite cards: compact fits ~2x as many per row. */
export const GRID_CLASSES: Record<Density, string> = {
  compact: "grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10",
  large: "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5",
};
