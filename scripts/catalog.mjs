#!/usr/bin/env node
/**
 * Validate catalog/sprites.json, and optionally sync it into Supabase.
 *
 *   node scripts/catalog.mjs          -> validate only
 *   node scripts/catalog.mjs --sync   -> validate, then upsert into Supabase
 *
 * --sync needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.
 * Sync never deletes anything: it adds new sprites and updates name/rarity/season,
 * and only fills image_url where the database doesn't have one yet.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const VARIANTS = [
  "Base", "Gold", "Gummy", "Galaxy", "Holofoil", "Quack", "Gem", "Cube",
  "Infinite", "Unvaulted", "Out of Time",
];
const RARITIES = ["Rare", "Epic", "Legendary", "Mythic"];

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = join(root, "catalog", "sprites.json");

function fail(errors) {
  console.error(`✗ catalog/sprites.json has ${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

let entries;
try {
  entries = JSON.parse(readFileSync(file, "utf8"));
} catch (e) {
  fail([`not valid JSON: ${e.message}`]);
}
if (!Array.isArray(entries)) fail(["top level must be an array"]);

const errors = [];
const seenKey = new Set();
const seenName = new Set();
entries.forEach((s, i) => {
  const at = `entry ${i + 1}${s?.name ? ` ("${s.name}")` : ""}`;
  if (typeof s !== "object" || s === null) return errors.push(`${at}: must be an object`);
  for (const f of ["name", "base_name", "variant"]) {
    if (typeof s[f] !== "string" || !s[f].trim()) errors.push(`${at}: "${f}" is required`);
    else if (s[f] !== s[f].trim()) errors.push(`${at}: "${f}" has leading/trailing spaces`);
  }
  if (s.variant && !VARIANTS.includes(s.variant))
    errors.push(`${at}: unknown variant "${s.variant}" (allowed: ${VARIANTS.join(", ")})`);
  if (s.rarity != null && !RARITIES.includes(s.rarity))
    errors.push(`${at}: unknown rarity "${s.rarity}" (allowed: ${RARITIES.join(", ")})`);
  if (s.base_name && /\bsprite\b/i.test(s.base_name))
    errors.push(`${at}: base_name shouldn't include the word "Sprite"`);
  if (s.added != null && !/^\d{4}-\d{2}-\d{2}$/.test(s.added)) errors.push(`${at}: "added" must be YYYY-MM-DD`);
  if (s.image_url != null && !/^(https:\/\/|\/sprite-images\/)/.test(s.image_url)) errors.push(`${at}: image_url must be https or /sprite-images/...`);
  const key = `${s.base_name}|${s.variant}`;
  if (seenKey.has(key)) errors.push(`${at}: duplicate base_name + variant (${s.base_name} / ${s.variant})`);
  seenKey.add(key);
  if (seenName.has(s.name)) errors.push(`${at}: duplicate name`);
  seenName.add(s.name);
});
if (errors.length) fail(errors);
console.log(`✓ catalog OK: ${entries.length} sprites`);

if (!process.argv.includes("--sync")) process.exit(0);

// ---------------------------------------------------------------- sync
const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) fail(["--sync needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"]);

const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

async function req(path, init = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...init.headers } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

const before = await req("sprites?select=id,base_name,variant,image_url");
const existing = new Map(before.map((r) => [`${r.base_name}|${r.variant}`, r]));

// 1. Upsert core fields (image_url left out so it's never overwritten)
const rows = entries.map(({ name, base_name, variant, rarity = null, season = null }) => ({
  name, base_name, variant, rarity, season,
}));
await req("sprites?on_conflict=base_name,variant", {
  method: "POST",
  headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
  body: JSON.stringify(rows),
});

// 2. Fill missing images only
let imagesFilled = 0;
for (const s of entries) {
  if (!s.image_url) continue;
  const row = existing.get(`${s.base_name}|${s.variant}`);
  if (row?.image_url) continue;
  await req(
    `sprites?base_name=eq.${encodeURIComponent(s.base_name)}&variant=eq.${encodeURIComponent(s.variant)}&image_url=is.null`,
    { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ image_url: s.image_url }) },
  );
  imagesFilled += 1;
}

const added = entries.filter((s) => !existing.has(`${s.base_name}|${s.variant}`));
console.log(`✓ synced to Supabase: ${added.length} new, ${imagesFilled} image(s) filled`);
for (const s of added) console.log(`  + ${s.name}`);
