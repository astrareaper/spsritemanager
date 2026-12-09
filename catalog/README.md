# Sprite catalog

The catalog is the master list of collectible Fortnite sprites. When anything in this folder changes
on `main`, the **Sync sprite catalog** GitHub Action loads it into Supabase. It adds new sprites and
seasons and updates names and rarity, but it **never deletes** a sprite, a season lineup, or anyone's ownership.

- `seasons.json`: the seasons (`id`, `name`, `short`, `sort` where higher = newer, and exactly one `is_current: true`).
- `sprites.json`: every sprite, with the season ids it appears in.
- `families.json`: each sprite family's ability, shown in the app's Library: `{ "Water": { "ability": "…", "source": "https://…" } }`.
- `variants.json`: what each variant or finish adds on top: `{ "Gold": { "effect": "…", "source": "https://…" } }`.
- `legacy-ownership.json`: who owned what in the old spreadsheet. It's a one-time backfill: each
  (player, sprite) pair is only ever applied once, so unregistering in the app sticks.

## Starting a new season

1. Add the season to `seasons.json` with a higher `sort`, set `is_current: true` on it, and set it to false on the old one.
2. Add its sprites to `sprites.json` with `"seasons": ["<new id>"]`. For a sprite that's returning
   from an earlier season, don't add a duplicate. Instead, append the new season id to its existing `seasons` list.

## Entry format

```json
{
  "name": "Gold Water Sprite",
  "base_name": "Water",
  "variant": "Gold",
  "rarity": "Rare",
  "seasons": ["c7s3"],
  "added": "2026-12-08",
  "source": "https://example.com/article-confirming-it",
  "image_url": "https://... (optional)"
}
```

`base_name` + `variant` together identify a sprite and must be unique.

## Library descriptions

Every `base_name` in `sprites.json` needs an entry in `families.json`, and every `variant` used needs one in
`variants.json`. The validator fails without them. When adding a new family or variant:

- Write the ability or effect in **your own words**: one short, plain sentence about what it does in a match
  (e.g. "You turn cloaked for a moment every time you reload."). Don't copy a guide's wording.
- Add a `source` link to a page that confirms it.
- If sources disagree, prefer the one written after release and from an official Epic source or patch notes.

## Naming rules (match the in-game English names)

- **variant** is one of: `Base`, `Gold`, `Gummy`, `Galaxy`, `Holofoil`, `Quack`, `Gem`, `Cube`,
  `Cheat Master`, `Loot Hacker`, `Bounty Hunter`, `Trick or Treat`, `Fortune`, `Cursed`,
  `Infinite`, `Unvaulted`, `Out of Time`. To add a new finish, also add it to `VARIANTS` in
  `scripts/catalog.mjs` and give it a color in `src/lib/variants.ts`.
- **base_name** is the sprite family without the word "Sprite": `Water`, `Ghost`, `Peeky Peely`, `Nox`.
- **name** is the full in-game name:
  - Chapter 7 sprites end in "Sprite", with the variant in front: `Water Sprite`,
    `Gold Water Sprite`, `Loot Hacker Jonesy Sprite`, `Fortune Re-Pete Sprite`.
  - Fortnite Infinite sprites have no "Sprite" suffix: `Nox`, `Infinite Nox`.
  - Special finishes go in parentheses: `Nox (Out of Time)`.
  - Follow how the game and news coverage write it. If unsure, copy the pattern of the same family.
- **seasons** lists the season ids (from `seasons.json`) whose lineup includes this sprite.
- **rarity** is one of: `Rare`, `Epic`, `Legendary`, `Mythic` (use the base sprite's rarity for variants), or omit it.
- **added** is the date the sprite was added to this file (YYYY-MM-DD).
- **source** is a link confirming the sprite exists in the game.

Check your changes with `node scripts/catalog.mjs` before committing.
