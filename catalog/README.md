# Sprite catalog

`sprites.json` is the master list of collectible Fortnite sprites. When it changes on `main`, the
**Sync sprite catalog** GitHub Action loads it into Supabase. It adds new sprites and updates
names, rarity and season, but it **never deletes** a sprite or anyone's ownership.

## Entry format

```json
{
  "name": "Gold Water Sprite",
  "base_name": "Water",
  "variant": "Gold",
  "rarity": "Rare",
  "season": "Chapter 7 Season 3",
  "added": "2026-12-08",
  "source": "https://example.com/article-confirming-it",
  "image_url": "https://... (optional)"
}
```

`base_name` + `variant` together identify a sprite and must be unique.

## Naming rules (match the in-game English names)

- **variant** is one of: `Base`, `Gold`, `Gummy`, `Galaxy`, `Holofoil`, `Quack`, `Gem`, `Cube`,
  `Infinite`, `Unvaulted`, `Out of Time`. To add a new finish, also add it to `VARIANTS` in
  `scripts/catalog.mjs` and give it a color in `src/lib/variants.ts`.
- **base_name** is the sprite family without the word "Sprite": `Water`, `Ghost`, `Peeky Peely`, `Nox`.
- **name** is the full in-game name:
  - Older sprites (Chapter 7) end in "Sprite", with the variant in front: `Water Sprite`,
    `Gold Water Sprite`, `Holofoil Peeky Peely Sprite`.
  - Fortnite Infinite sprites have no "Sprite" suffix: `Nox`, `Infinite Nox`.
  - Special finishes go in parentheses: `Nox (Out of Time)`.
  - Follow how the game and news coverage write it. If unsure, copy the pattern of the same family.
- **rarity** is one of: `Rare`, `Epic`, `Legendary`, `Mythic` (use the base sprite's rarity for variants), or omit it.
- **added** is the date the sprite was added to this file (YYYY-MM-DD).
- **source** is a link confirming the sprite exists in the game.

Check your changes with `node scripts/catalog.mjs` before committing.
