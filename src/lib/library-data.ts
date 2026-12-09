/**
 * Descriptions for the Library, bundled from the catalog at build time.
 * The daily catalog job keeps these files up to date; every push redeploys the app.
 */
import familiesJson from "../../catalog/families.json";
import variantsJson from "../../catalog/variants.json";

export type FamilyInfo = { ability: string; source?: string };
export type VariantInfo = { effect: string; source?: string };

export const FAMILIES = familiesJson as Record<string, FamilyInfo>;
export const VARIANT_INFO = variantsJson as Record<string, VariantInfo>;

export const RARITY_ORDER = ["Rare", "Epic", "Legendary", "Mythic"] as const;

export const RARITY_STYLE: Record<string, string> = {
  Rare: "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40",
  Epic: "bg-purple-500/20 text-purple-300 ring-1 ring-purple-400/40",
  Legendary: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40",
  Mythic: "bg-fuchsia-500/20 text-fuchsia-300 ring-1 ring-fuchsia-400/40",
};

/** Hostname of a source link, for a compact "via site.com" label. */
export function sourceHost(url?: string) {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}
