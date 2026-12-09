#!/usr/bin/env node
/**
 * Validate the sprite catalog, and optionally sync it into Supabase.
 *
 *   node scripts/catalog.mjs          -> validate only
 *   node scripts/catalog.mjs --sync   -> validate, then sync into Supabase
 *
 * Files:
 *   catalog/seasons.json            seasons (id, name, short, sort, is_current)
 *   catalog/sprites.json            every sprite, with the seasons it appears in
 *   catalog/legacy-ownership.json   who owned what in the old spreadsheet (one-time backfill)
 *   catalog/families.json           each sprite family's ability (shown in the app's Library)
 *   catalog/variants.json           what each variant/finish adds (shown in the Library)
 *
 * --sync needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.
 * Sync never deletes anything. It adds/updates seasons and sprites, adds sprites to
 * seasons, fills image_url only where the database has none, and backfills spreadsheet
 * ownership only the first time each (player, sprite) pair is seen.
 */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const VARIANTS = [
  "Base", "Gold", "Gummy", "Galaxy", "Holofoil", "Quack", "Gem", "Cube",
  "Cheat Master", "Loot Hacker", "Bounty Hunter", "Trick or Treat",
  "Fortune", "Cursed",
  "Infinite", "Unvaulted", "Out of Time",
];
const RARITIES = ["Rare", "Epic", "Legendary", "Mythic"];
const PLAYERS = ["Jimmy", "Ale", "Dany", "Erik"];

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(readFileSync(join(root, "catalog", f), "utf8"));

function fail(errors) {
  console.error(`✗ catalog has ${errors.length} problem(s):`);
  for (const e of errors.slice(0, 50)) console.error(`  - ${e}`);
  if (errors.length > 50) console.error(`  … and ${errors.length - 50} more`);
  process.exit(1);
}

// ---------------------------------------------------------------- load
let seasons, entries, legacy, families, variantInfo;
try {
  families = read("families.json");
  variantInfo = read("variants.json");
  seasons = read("seasons.json");
  entries = read("sprites.json");
  legacy = existsSync(join(root, "catalog", "legacy-ownership.json")) ? read("legacy-ownership.json") : [];
} catch (e) {
  fail([`couldn't read catalog files: ${e.message}`]);
}

// ---------------------------------------------------------------- validate
const errors = [];
if (!Array.isArray(seasons)) errors.push("seasons.json: top level must be an array");
if (!Array.isArray(entries)) errors.push("sprites.json: top level must be an array");
if (!Array.isArray(legacy)) errors.push("legacy-ownership.json: top level must be an array");
if (errors.length) fail(errors);

const seasonIds = new Set();
seasons.forEach((s, i) => {
  const at = `season ${i + 1}${s?.id ? ` ("${s.id}")` : ""}`;
  if (!/^[a-z0-9-]+$/.test(s?.id ?? "")) errors.push(`${at}: id must be lowercase letters, digits, dashes`);
  if (seasonIds.has(s.id)) errors.push(`${at}: duplicate id`);
  seasonIds.add(s.id);
  if (typeof s.name !== "string" || !s.name.trim()) errors.push(`${at}: "name" is required`);
  if (!Number.isInteger(s.sort)) errors.push(`${at}: "sort" must be an integer (higher = newer)`);
});
if (seasons.filter((s) => s.is_current).length !== 1) errors.push("seasons.json: exactly one season must have is_current: true");

const seenKey = new Set();
const seenName = new Set();
entries.forEach((s, i) => {
  const at = `sprite ${i + 1}${s?.name ? ` ("${s.name}")` : ""}`;
  if (typeof s !== "object" || s === null) return errors.push(`${at}: must be an object`);
  for (const f of ["name", "base_name", "variant"]) {
    if (typeof s[f] !== "string" || !s[f].trim()) errors.push(`${at}: "${f}" is required`);
    else if (s[f] !== s[f].trim()) errors.push(`${at}: "${f}" has leading/trailing spaces`);
  }
  if (s.variant && !VARIANTS.includes(s.variant))
    errors.push(`${at}: unknown variant "${s.variant}" (allowed: ${VARIANTS.join(", ")})`);
  if (s.rarity != null && !RARITIES.includes(s.rarity))
    errors.push(`${at}: unknown rarity "${s.rarity}" (allowed: ${RARITIES.join(", ")})`);
  if (s.base_name && /\bsprite\b/i.test(s.base_name)) errors.push(`${at}: base_name shouldn't include the word "Sprite"`);
  if (!Array.isArray(s.seasons) || s.seasons.length === 0) errors.push(`${at}: "seasons" must list at least one season id`);
  else for (const id of s.seasons) if (!seasonIds.has(id)) errors.push(`${at}: unknown season "${id}" (add it to seasons.json)`);
  if (s.added != null && !/^\d{4}-\d{2}-\d{2}$/.test(s.added)) errors.push(`${at}: "added" must be YYYY-MM-DD`);
  if (s.image_url != null && !/^(https:\/\/|\/sprite-images\/)/.test(s.image_url))
    errors.push(`${at}: image_url must be https or /sprite-images/...`);
  const key = `${s.base_name}|${s.variant}`;
  if (seenKey.has(key)) errors.push(`${at}: duplicate base_name + variant (${s.base_name} / ${s.variant})`);
  seenKey.add(key);
  if (seenName.has(s.name)) errors.push(`${at}: duplicate name`);
  seenName.add(s.name);
});

// Every family and variant used needs a Library description
const describe = (obj, key, field, label) => {
  const d = obj[key];
  if (!d) return errors.push(`${label} "${key}" has no entry (add it with a "${field}" description and a "source" link)`);
  if (typeof d[field] !== "string" || d[field].trim().length < 8) errors.push(`${label} "${key}": "${field}" must be a sentence`);
  if (d.source != null && !/^https:\/\//.test(d.source)) errors.push(`${label} "${key}": "source" must be an https link`);
};
for (const fam of new Set(entries.map((s) => s.base_name))) describe(families, fam, "ability", "families.json: family");
for (const v of VARIANTS) if (entries.some((s) => s.variant === v)) describe(variantInfo, v, "effect", "variants.json: variant");

legacy.forEach((o, i) => {
  if (!PLAYERS.includes(o?.player)) errors.push(`legacy ownership ${i + 1}: unknown player "${o?.player}"`);
  if (!seenName.has(o?.sprite)) errors.push(`legacy ownership ${i + 1}: unknown sprite "${o?.sprite}"`);
});

if (errors.length) fail(errors);
console.log(`✓ catalog OK: ${seasons.length} seasons, ${entries.length} sprites, ${legacy.length} spreadsheet ownership marks`);

if (!process.argv.includes("--sync")) process.exit(0);

// ---------------------------------------------------------------- sync
const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) fail(["--sync needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"]);

const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

async function req(path, init = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...init.headers } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path.split("?")[0]} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

async function getAll(path) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const page = await req(path, { headers: { Range: `${from}-${from + 999}` } });
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

function chunks(arr, n = 500) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

// 1. Seasons (upsert)
await req("seasons?on_conflict=id", {
  method: "POST",
  headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
  body: JSON.stringify(seasons.map(({ id, name, short = null, sort, is_current = false }) => ({ id, name, short, sort, is_current }))),
});

// 2. Sprites (upsert core fields; image_url left out so it's never overwritten)
const before = await getAll("sprites?select=id,base_name,variant,image_url");
const existing = new Map(before.map((r) => [`${r.base_name}|${r.variant}`, r]));
for (const part of chunks(entries)) {
  await req("sprites?on_conflict=base_name,variant", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(part.map(({ name, base_name, variant, rarity = null }) => ({ name, base_name, variant, rarity }))),
  });
}
const after = await getAll("sprites?select=id,name,base_name,variant,image_url");
const idByKey = new Map(after.map((r) => [`${r.base_name}|${r.variant}`, r.id]));
const idByName = new Map(after.map((r) => [r.name, r.id]));

// 3. Season lineups (add/update position, never remove)
const lineup = [];
const position = new Map();
for (const s of entries) {
  for (const season_id of s.seasons) {
    const p = (position.get(season_id) ?? 0) + 1;
    position.set(season_id, p);
    lineup.push({ sprite_id: idByKey.get(`${s.base_name}|${s.variant}`), season_id, position: p });
  }
}
for (const part of chunks(lineup)) {
  await req("sprite_seasons?on_conflict=sprite_id,season_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(part),
  });
}

// 4. Fill missing images only
let imagesFilled = 0;
const afterByKey = new Map(after.map((r) => [`${r.base_name}|${r.variant}`, r]));
for (const s of entries) {
  if (!s.image_url) continue;
  const row = afterByKey.get(`${s.base_name}|${s.variant}`);
  if (!row || row.image_url) continue;
  await req(`sprites?id=eq.${row.id}&image_url=is.null`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ image_url: s.image_url }),
  });
  imagesFilled += 1;
}

// 5. Spreadsheet ownership backfill: only pairs never seen before
let ownershipAdded = 0;
if (legacy.length) {
  const rows = legacy.map((o) => ({ player_name: o.player, sprite_id: idByName.get(o.sprite) }));
  const inserted = [];
  for (const part of chunks(rows)) {
    const res = await req("legacy_ownership?on_conflict=player_name,sprite_id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify(part),
    });
    inserted.push(...(res ?? []));
  }
  // Give newly backfilled sprites to people who already claimed their name
  // (people who claim later get them through claim_slot).
  const slots = await req("slots?select=player_name,claimed_by,claimed_at&claimed_by=not.is.null");
  const bySlot = new Map(slots.map((s) => [s.player_name, s]));
  const own = inserted
    .filter((r) => bySlot.has(r.player_name))
    .map((r) => ({
      user_id: bySlot.get(r.player_name).claimed_by,
      sprite_id: r.sprite_id,
      acquired_at: bySlot.get(r.player_name).claimed_at, // keeps them out of "recent registrations"
    }));
  for (const part of chunks(own)) {
    await req("ownership?on_conflict=user_id,sprite_id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(part),
    });
  }
  ownershipAdded = own.length;
}

const added = entries.filter((s) => !existing.has(`${s.base_name}|${s.variant}`));
console.log(
  `✓ synced to Supabase: ${added.length} new sprite(s), ${lineup.length} season entries, ` +
    `${imagesFilled} image(s) filled, ${ownershipAdded} spreadsheet ownership mark(s) backfilled`,
);
for (const s of added.slice(0, 40)) console.log(`  + ${s.name}`);
if (added.length > 40) console.log(`  … and ${added.length - 40} more`);
