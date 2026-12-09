/**
 * Achievement engine. Pure functions only: given the squad's data, work out every
 * achievement each member has earned (and when), plus progress toward the rest.
 *
 * Works retroactively: ownership copied from the old spreadsheet counts as
 * "spreadsheet era" (no real date). Anything earned then is dated to when the
 * person claimed their name, and "first to…" medals earned in that era are shared.
 */
import type { Season, Sprite } from "./types";

// ------------------------------------------------------------------ types

export type Tier = "bronze" | "silver" | "gold" | "platinum" | "legend";
export type Category = "collection" | "seasons" | "sets" | "firsts" | "leadership" | "squad" | "weekly" | "secret";

export type Achievement = {
  /** Unique id, e.g. "collector:gold" or "season-first:c7s3". */
  id: string;
  /** Achievements with the same group are tiers of one ladder. */
  group: string;
  title: string;
  description: string;
  icon: string;
  tier: Tier;
  category: Category;
  /** Only one winner (ties at the same moment share it). */
  exclusive?: boolean;
  /** Shown as ??? until someone earns it. */
  secret?: boolean;
  /** Not shown on its own (used to build other achievements). */
  hidden?: boolean;
  /** Target for progress bars. */
  target?: number;
  /** Repeats per scope (e.g. per week); awards carry the scope. */
  repeatable?: boolean;
};

export type Award = {
  achievementId: string;
  userId: string;
  /** "" for one-off achievements; week id, family, sprite id… for scoped ones. */
  scope: string;
  /** ISO time it was earned. */
  at: string;
  /** Earned in the spreadsheet era (date unknown). */
  legacy: boolean;
  exclusive: boolean;
};

export type Progress = { value: number; target: number };

export type EngineInput = {
  members: { id: string; claimed_at: string | null }[];
  sprites: Sprite[];
  seasons: Season[]; // newest first
  lineup: Map<string, number[]>; // season id -> sprite ids
  ownership: { user_id: string; sprite_id: number; acquired_at: string }[];
  now: Date;
  /** Squad-wide medals wait until this many members have joined. */
  squadSize?: number;
};

export type EngineOutput = {
  achievements: Achievement[];
  awards: Award[];
  /** achievement group -> user id -> progress toward that group's next tier */
  progress: Map<string, Map<string, Progress>>;
  week: { id: string; start: Date; end: Date };
};

export const TIER_POINTS: Record<Tier, number> = { bronze: 1, silver: 2, gold: 3, platinum: 5, legend: 5 };
export const TIER_ORDER: Tier[] = ["bronze", "silver", "gold", "platinum", "legend"];

// ------------------------------------------------------------------ helpers

const DAY = 24 * 60 * 60 * 1000;
/** The squad plays in Mexico City; weeks and "days" use that clock so everyone sees the same thing. */
const TZ_OFFSET_MS = -6 * 60 * 60 * 1000;
const LEGACY_GRACE_MS = 10_000;
/** Time used to order spreadsheet-era events before any in-app event. */
const ERA = -1;

export function weekOf(t: number): { id: string; start: Date; end: Date } {
  const local = new Date(t + TZ_OFFSET_MS);
  const dow = (local.getUTCDay() + 6) % 7; // Monday = 0
  const startLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - dow);
  const start = new Date(startLocal - TZ_OFFSET_MS);
  const end = new Date(start.getTime() + 7 * DAY);
  // ISO week number
  const thursday = new Date(startLocal + 3 * DAY);
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const wk = Math.ceil(((thursday.getTime() - yearStart) / DAY + 1) / 7);
  return { id: `${thursday.getUTCFullYear()}-W${String(wk).padStart(2, "0")}`, start, end };
}

function localHour(t: number) {
  return new Date(t + TZ_OFFSET_MS).getUTCHours();
}
function localDay(t: number) {
  return new Date(t + TZ_OFFSET_MS).toISOString().slice(0, 10);
}

type Row = { user: string; sprite: number; t: number; legacy: boolean };

// ------------------------------------------------------------------ static definitions

const tiers = (
  group: string,
  category: Category,
  icon: string,
  steps: [Tier, number, string, string][],
): Achievement[] =>
  steps.map(([tier, target, title, description]) => ({ id: `${group}:${tier}`, group, title, description, icon, tier, category, target }));

const VARIANT_SETS: Record<string, [string, string]> = {
  Gold: ["Gold Rush", "🪙"],
  Gummy: ["Sugar Rush", "🍬"],
  Galaxy: ["Galaxy Brain", "🌌"],
  Holofoil: ["Holo Hero", "🪩"],
  Quack: ["Quack Pack", "🦆"],
  Gem: ["Gem Cutter", "💎"],
  Cube: ["Cubed", "🧊"],
  "Cheat Master": ["Cheat Codes", "🕹️"],
  "Loot Hacker": ["Loot Goblin", "💰"],
  "Bounty Hunter": ["Most Wanted", "🎯"],
  "Trick or Treat": ["Spooky Season", "🎃"],
  Fortune: ["Fortune Teller", "🔮"],
  Cursed: ["Hex Collector", "🕯️"],
  Infinite: ["To Infinity", "♾️"],
};

/** Planned for later: they need features the app doesn't track yet. */
export const PLANNED: { title: string; description: string; icon: string; needs: string }[] = [
  { title: "Generous", description: "Pass 10 sprites to squadmates.", icon: "🤝", needs: "trade logging" },
  { title: "Photographer", description: "Add pictures for 10 sprites.", icon: "📸", needs: "tracking who uploads pictures" },
  { title: "Wish Granted", description: "Get a sprite that was on your wishlist.", icon: "🌠", needs: "wishlists" },
  { title: "Sprite Master", description: "Master (max level) 25 sprites.", icon: "🎓", needs: "mastery tracking" },
  { title: "Season Opener", description: "Register a sprite on the first day of a new season.", icon: "🚀", needs: "the next season starting" },
];

// ------------------------------------------------------------------ engine

export function evaluate(input: EngineInput): EngineOutput {
  const { members, sprites, seasons, lineup, now } = input;
  const fullSquad = members.length >= (input.squadSize ?? 4);
  const nowT = now.getTime();
  const memberIds = new Set(members.map((m) => m.id));
  const claimedAt = new Map(members.map((m) => [m.id, m.claimed_at ? new Date(m.claimed_at).getTime() : 0]));
  const appStart = Math.min(...[...claimedAt.values()].filter((t) => t > 0), nowT);
  const spriteById = new Map(sprites.map((s) => [s.id, s]));

  const rows: Row[] = input.ownership
    .filter((o) => memberIds.has(o.user_id) && spriteById.has(o.sprite_id))
    .map((o) => {
      const t = new Date(o.acquired_at).getTime();
      return { user: o.user_id, sprite: o.sprite_id, t, legacy: t <= (claimedAt.get(o.user_id) ?? 0) + LEGACY_GRACE_MS };
    });
  /** Ordering key: spreadsheet era first, then real time. */
  const key = (r: Row) => (r.legacy ? ERA : r.t);
  rows.sort((a, b) => key(a) - key(b) || a.t - b.t);

  const byUser = new Map<string, Row[]>(members.map((m) => [m.id, []]));
  for (const r of rows) byUser.get(r.user)!.push(r);
  const ownedAt = new Map<string, Map<number, Row>>(
    members.map((m) => [m.id, new Map(byUser.get(m.id)!.map((r) => [r.sprite, r]))]),
  );

  const achievements: Achievement[] = [];
  const awards: Award[] = [];
  const progress = new Map<string, Map<string, Progress>>();
  const def = (a: Achievement) => (achievements.push(a), a);
  const award = (a: Achievement, userId: string, at: number, legacy: boolean, scope = "") =>
    awards.push({
      achievementId: a.id,
      userId,
      scope,
      at: new Date(legacy ? claimedAt.get(userId) || at : Math.min(at, nowT)).toISOString(),
      legacy,
      exclusive: !!a.exclusive,
    });
  const setProgress = (group: string, userId: string, value: number, target: number) => {
    if (!progress.has(group)) progress.set(group, new Map());
    progress.get(group)!.set(userId, { value: Math.min(value, target), target });
  };

  /** When did `user` own all of `ids`? Returns the moment the last one arrived, or null. */
  const completedAt = (user: string, ids: number[]): Row | null => {
    if (ids.length === 0) return null;
    const owned = ownedAt.get(user)!;
    let last: Row | null = null;
    for (const id of ids) {
      const r = owned.get(id);
      if (!r) return null;
      if (!last || key(r) > key(last) || (key(r) === key(last) && r.t > last.t)) last = r;
    }
    return last;
  };
  /** When did `user` reach `n` sprites matching `pred`? */
  const nthAt = (user: string, n: number, pred: (s: Sprite) => boolean): Row | null => {
    let c = 0;
    for (const r of byUser.get(user)!) if (pred(spriteById.get(r.sprite)!) && ++c >= n) return r;
    return null;
  };
  const countOf = (user: string, pred: (s: Sprite) => boolean) =>
    byUser.get(user)!.filter((r) => pred(spriteById.get(r.sprite)!)).length;
  /** Exclusive "first to" over candidates; spreadsheet-era ties are shared. */
  const firsts = (a: Achievement, cands: { user: string; row: Row }[], scope = "") => {
    if (cands.length === 0) return;
    const best = Math.min(...cands.map((c) => key(c.row)));
    for (const c of cands) if (key(c.row) === best) award(a, c.user, c.row.t, c.row.legacy, scope);
  };

  // ---- Collection ladder (all seasons)
  const total = sprites.length;
  const collector = tiers("collector", "collection", "📦", [
    ["bronze", 25, "Collector", "Own 25 sprites."],
    ["silver", 100, "Hoarder", "Own 100 sprites."],
    ["gold", 250, "Curator", "Own 250 sprites."],
    ["platinum", total, "Living Encyclopedia", "Own every sprite in the catalog."],
  ]).map(def);
  for (const m of members) {
    for (const a of collector) {
      const r = nthAt(m.id, a.target!, () => true);
      if (r) award(a, m.id, r.t, r.legacy);
    }
    const have = byUser.get(m.id)!.length;
    const next = collector.find((a) => have < a.target!) ?? collector[collector.length - 1];
    setProgress("collector", m.id, have, next.target!);
  }

  // ---- Rarity
  const mythics = sprites.filter((s) => s.rarity === "Mythic");
  if (mythics.length) {
    const ladder = tiers("mythic", "collection", "🦄", [
      ["silver", Math.min(5, mythics.length), "Mythic Hunter", "Own 5 Mythic sprites."],
      ["gold", Math.min(15, mythics.length), "Myth Maker", "Own 15 Mythic sprites."],
      ["platinum", mythics.length, "Living Legend", "Own every Mythic sprite."],
    ]).filter((a, i, arr) => i === arr.findIndex((b) => b.target === a.target)).map(def);
    for (const m of members) {
      for (const a of ladder) {
        const r = nthAt(m.id, a.target!, (s) => s.rarity === "Mythic");
        if (r) award(a, m.id, r.t, r.legacy);
      }
      const have = countOf(m.id, (s) => s.rarity === "Mythic");
      setProgress("mythic", m.id, have, (ladder.find((a) => have < a.target!) ?? ladder[ladder.length - 1]).target!);
    }
  }

  // ---- Families
  const families = new Map<string, number[]>();
  for (const s of sprites) {
    if (!families.has(s.base_name)) families.set(s.base_name, []);
    families.get(s.base_name)!.push(s.id);
  }
  const multiFamilies = [...families.entries()].filter(([, ids]) => ids.length >= 2);
  const famLadder = tiers("families", "sets", "👪", [
    ["bronze", 1, "Family Reunion", "Own every variant of a sprite family."],
    ["silver", 10, "Family Tree", "Complete 10 sprite families."],
    ["gold", 30, "Dynasty", "Complete 30 sprite families."],
    ["platinum", multiFamilies.length, "Whole Clan", "Complete every sprite family."],
  ]).map(def);
  const firstFamily = def({
    id: "family-first", group: "family-first", title: "First of the Family", description: "First to complete a family.",
    icon: "🥇", tier: "legend", category: "firsts", exclusive: true, hidden: true, repeatable: true,
  });
  const famDone = new Map<string, Row[]>(members.map((m) => [m.id, []]));
  for (const [fam, ids] of multiFamilies) {
    const cands: { user: string; row: Row }[] = [];
    for (const m of members) {
      const r = completedAt(m.id, ids);
      if (r) {
        famDone.get(m.id)!.push(r);
        cands.push({ user: m.id, row: r });
      }
    }
    firsts(firstFamily, cands, fam);
  }
  for (const m of members) {
    const done = famDone.get(m.id)!.sort((a, b) => key(a) - key(b) || a.t - b.t);
    for (const a of famLadder) {
      const r = done[a.target! - 1];
      if (r) award(a, m.id, r.t, r.legacy);
    }
    setProgress("families", m.id, done.length, (famLadder.find((a) => done.length < a.target!) ?? famLadder[3]).target!);
  }
  // Trailblazer ladder: built from family firsts
  const trail = tiers("trailblazer", "firsts", "🧭", [
    ["silver", 1, "Trailblazer", "Be the only one first to complete a sprite family (shared firsts don't count)."],
    ["gold", 5, "Pathfinder", "Be the sole first to complete 5 families."],
    ["platinum", 15, "Pioneer", "Be the sole first to complete 15 families."],
  ]).map(def);
  for (const m of members) {
    const winners = (scope: string) => awards.filter((w) => w.achievementId === firstFamily.id && w.scope === scope).length;
    const mine = awards
      .filter((w) => w.achievementId === firstFamily.id && w.userId === m.id && winners(w.scope) === 1)
      .sort((a, b) => Number(b.legacy) - Number(a.legacy) || a.at.localeCompare(b.at));
    for (const a of trail) {
      const w = mine[a.target! - 1];
      if (w) award(a, m.id, new Date(w.at).getTime(), w.legacy);
    }
    setProgress("trailblazer", m.id, mine.length, (trail.find((a) => mine.length < a.target!) ?? trail[2]).target!);
  }

  // ---- Variant sets
  for (const [variant, [title, icon]] of Object.entries(VARIANT_SETS)) {
    const ids = sprites.filter((s) => s.variant === variant).map((s) => s.id);
    if (ids.length < 3) continue;
    const a = def({
      id: `variant:${variant}`, group: `variant:${variant}`, title, icon, tier: "gold", category: "sets",
      description: `Own every ${variant} sprite (${ids.length}).`, target: ids.length,
    });
    for (const m of members) {
      const r = completedAt(m.id, ids);
      if (r) award(a, m.id, r.t, r.legacy);
      setProgress(a.group, m.id, ids.filter((id) => ownedAt.get(m.id)!.has(id)).length, ids.length);
    }
  }

  // ---- Seasons
  const current = seasons.find((s) => s.is_current) ?? null;
  for (const season of seasons) {
    const ids = lineup.get(season.id) ?? [];
    if (!ids.length) continue;
    const done = def({
      id: `season:${season.id}`, group: `season:${season.id}`, title: `${season.name} Complete`, icon: "🏆",
      tier: "gold", category: "seasons", description: `Collect all ${ids.length} sprites of ${season.name}.`, target: ids.length,
    });
    const first = def({
      id: `season-first:${season.id}`, group: `season-first:${season.id}`, title: `First to Finish ${season.name}`,
      icon: "👑", tier: "legend", category: "seasons", exclusive: true,
      description: `Be the first in the squad to complete ${season.name}.`,
    });
    const squad = def({
      id: `season-squad:${season.id}`, group: `season-squad:${season.id}`, title: `Squad Goals: ${season.name}`,
      icon: "🤜", tier: "platinum", category: "squad", description: `Everyone in the squad completes ${season.name}.`,
    });
    const half =
      season.id === current?.id
        ? def({
            id: `season-half:${season.id}`, group: `season-half:${season.id}`, title: `Halfway There`, icon: "🌗",
            tier: "bronze", category: "seasons", description: `Collect half of ${season.name}.`, target: Math.ceil(ids.length / 2),
          })
        : null;
    const set = new Set(ids);
    const cands: { user: string; row: Row }[] = [];
    for (const m of members) {
      const r = completedAt(m.id, ids);
      if (r) {
        award(done, m.id, r.t, r.legacy);
        cands.push({ user: m.id, row: r });
      }
      setProgress(done.group, m.id, ids.filter((id) => ownedAt.get(m.id)!.has(id)).length, ids.length);
      if (half) {
        const h = nthAt(m.id, half.target!, (s) => set.has(s.id));
        if (h) award(half, m.id, h.t, h.legacy);
      }
    }
    firsts(first, cands);
    if (fullSquad && cands.length === members.length) {
      const last = cands.reduce((a, b) => (key(b.row) > key(a.row) || (key(b.row) === key(a.row) && b.row.t > a.row.t) ? b : a));
      for (const m of members) award(squad, m.id, last.row.t, last.row.legacy);
    }
    // No One Left Behind: squad covers every sprite of the current season
    if (season.id === current?.id) {
      const cover = def({
        id: `season-cover:${season.id}`, group: `season-cover:${season.id}`, title: "No One Left Behind", icon: "🛡️",
        tier: "gold", category: "squad", description: `Between you, the squad owns every sprite of ${season.name}.`, target: ids.length,
      });
      let latest: Row | null = null;
      let covered = 0;
      for (const id of ids) {
        const owners = members.map((m) => ownedAt.get(m.id)!.get(id)).filter(Boolean) as Row[];
        if (!owners.length) continue;
        covered += 1;
        const earliest = owners.reduce((a, b) => (key(b) < key(a) ? b : a));
        if (!latest || key(earliest) > key(latest)) latest = earliest;
      }
      if (covered === ids.length && latest && fullSquad) for (const m of members) award(cover, m.id, latest.t, latest.legacy);
      for (const m of members) setProgress(cover.group, m.id, covered, ids.length);
    }
  }

  // ---- Four seasons
  if (seasons.length >= 2) {
    const a = def({
      id: "all-seasons", group: "all-seasons", title: "Seasoned", icon: "🗓️", tier: "silver", category: "seasons",
      description: `Own at least one sprite from every season (${seasons.length}).`, target: seasons.length,
    });
    for (const m of members) {
      const owned = ownedAt.get(m.id)!;
      const hits = seasons
        .map((s) => (lineup.get(s.id) ?? []).map((id) => owned.get(id)).filter(Boolean) as Row[])
        .filter((rs) => rs.length)
        .map((rs) => rs.reduce((x, y) => (key(y) < key(x) ? y : x)));
      if (hits.length === seasons.length) {
        const r = hits.reduce((x, y) => (key(y) > key(x) ? y : x));
        award(a, m.id, r.t, r.legacy);
      }
      setProgress(a.group, m.id, hits.length, seasons.length);
    }
  }

  // ---- Firsts on individual sprites (in-app only)
  const scoutHidden = def({
    id: "sprite-first", group: "sprite-first", title: "First Catch", description: "First in the squad to register a sprite.",
    icon: "🔭", tier: "legend", category: "firsts", exclusive: true, hidden: true, repeatable: true,
  });
  const legacyOwned = new Set(rows.filter((r) => r.legacy).map((r) => r.sprite));
  for (const s of sprites) {
    if (legacyOwned.has(s.id)) continue;
    const cands = members.map((m) => ({ user: m.id, row: ownedAt.get(m.id)!.get(s.id)! })).filter((c) => c.row);
    firsts(scoutHidden, cands, String(s.id));
  }
  const scout = tiers("scout", "firsts", "🔭", [
    ["bronze", 1, "Scout", "Be the first in the squad to register a sprite."],
    ["silver", 10, "Tracker", "Be first to register 10 sprites."],
    ["gold", 25, "Bloodhound", "Be first to register 25 sprites."],
  ]).map(def);
  for (const m of members) {
    const mine = awards.filter((w) => w.achievementId === scoutHidden.id && w.userId === m.id).sort((a, b) => a.at.localeCompare(b.at));
    for (const a of scout) {
      const w = mine[a.target! - 1];
      if (w) award(a, m.id, new Date(w.at).getTime(), false);
    }
    setProgress("scout", m.id, mine.length, (scout.find((a) => mine.length < a.target!) ?? scout[2]).target!);
  }

  // ---- Lone wolf (right now)
  const lone = tiers("lone-wolf", "firsts", "🐺", [
    ["bronze", 1, "Lone Wolf", "Be the only one in the squad who owns a sprite."],
    ["silver", 5, "Pack Leader", "Be the only owner of 5 sprites at once."],
  ]).map(def);
  if (members.length >= 2) {
    for (const m of members) {
      const solo = [...ownedAt.get(m.id)!.keys()].filter((id) => members.every((o) => o.id === m.id || !ownedAt.get(o.id)!.has(id)));
      for (const a of lone) if (solo.length >= a.target!) award(a, m.id, nowT, false);
      setProgress("lone-wolf", m.id, solo.length, (lone.find((a) => solo.length < a.target!) ?? lone[1]).target!);
    }
  }

  // ---- Activity (in-app registrations)
  const live = rows.filter((r) => !r.legacy);
  const hot = tiers("hot-streak", "collection", "🔥", [
    ["bronze", 5, "Hot Streak", "Register 5 sprites in one day."],
    ["silver", 10, "On Fire", "Register 10 sprites in one day."],
    ["gold", 20, "Unstoppable", "Register 20 sprites in one day."],
  ]).map(def);
  const early = def({
    id: "early-bird", group: "early-bird", title: "Early Bird", icon: "🐦", tier: "silver", category: "firsts",
    description: "Register a sprite within 24 hours of it being added to the app.",
  });
  const owl = def({
    id: "night-owl", group: "night-owl", title: "Night Owl", icon: "🦉", tier: "bronze", category: "secret", secret: true,
    description: "Register a sprite between 2 and 5 am.",
  });
  for (const m of members) {
    const mine = live.filter((r) => r.user === m.id);
    const perDay = new Map<string, Row[]>();
    for (const r of mine) {
      const d = localDay(r.t);
      if (!perDay.has(d)) perDay.set(d, []);
      perDay.get(d)!.push(r);
    }
    let best = 0;
    for (const list of perDay.values()) best = Math.max(best, list.length);
    for (const a of hot) {
      const hit = [...perDay.values()].map((l) => l[a.target! - 1]).filter(Boolean).sort((x, y) => x.t - y.t)[0];
      if (hit) award(a, m.id, hit.t, false);
    }
    setProgress("hot-streak", m.id, best, (hot.find((a) => best < a.target!) ?? hot[2]).target!);
    const eb = mine.find((r) => {
      const created = new Date(spriteById.get(r.sprite)!.created_at).getTime();
      return created > appStart + DAY && r.t - created <= DAY && r.t >= created;
    });
    if (eb) award(early, m.id, eb.t, false);
    const ow = mine.find((r) => {
      const h = localHour(r.t);
      return h >= 2 && h < 5;
    });
    if (ow) award(owl, m.id, ow.t, false);
  }

  // ---- Leadership (current season, sole #1 over time)
  const leadLadder = tiers("leader", "leadership", "⭐", [
    ["bronze", 1, "Top Dog", "Hold sole first place in the current season for a day."],
    ["silver", 7, "Front Runner", "Hold sole first place for a whole week."],
    ["gold", 30, "Reigning Champ", "Hold sole first place for 30 days straight."],
  ]).map(def);
  const comeback = def({
    id: "comeback", group: "comeback", title: "Comeback Kid", icon: "🚀", tier: "gold", category: "leadership",
    description: "Go from last place to sole first place in the current season.",
  });
  if (current && members.length >= 2) {
    const ids = new Set(lineup.get(current.id) ?? []);
    type Ev = { t: number; user: string; delta: number };
    const evs: Ev[] = [];
    for (const m of members) {
      const c = claimedAt.get(m.id) ?? 0;
      const legacyCount = byUser.get(m.id)!.filter((r) => r.legacy && ids.has(r.sprite)).length;
      evs.push({ t: c, user: m.id, delta: legacyCount }); // joins the race when they claim
    }
    for (const r of live) if (ids.has(r.sprite)) evs.push({ t: r.t, user: r.user, delta: 1 });
    evs.sort((a, b) => a.t - b.t);
    const counts = new Map<string, number>();
    let leader: string | null = null;
    let since = 0;
    const best = new Map<string, { len: number; crossed: Map<number, number> }>();
    const wasLast = new Set<string>();
    const close = (until: number) => {
      if (!leader) return;
      const len = until - since;
      const b = best.get(leader) ?? { len: 0, crossed: new Map() };
      for (const a of leadLadder) {
        const need = a.target! * DAY;
        if (len >= need && !b.crossed.has(a.target!)) b.crossed.set(a.target!, since + need);
      }
      b.len = Math.max(b.len, len);
      best.set(leader, b);
    };
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      counts.set(e.user, (counts.get(e.user) ?? 0) + e.delta);
      if (i + 1 < evs.length && evs[i + 1].t === e.t) continue; // apply simultaneous events together
      const racers = [...counts.entries()];
      if (racers.length < 2) continue;
      const max = Math.max(...racers.map(([, c]) => c));
      const min = Math.min(...racers.map(([, c]) => c));
      const tops = racers.filter(([, c]) => c === max).map(([u]) => u);
      const bottoms = racers.filter(([, c]) => c === min).map(([u]) => u);
      if (racers.length >= 3 && bottoms.length === 1 && max !== min) wasLast.add(bottoms[0]);
      const newLeader = tops.length === 1 ? tops[0] : null;
      if (newLeader !== leader) {
        close(e.t);
        if (newLeader && wasLast.has(newLeader)) award(comeback, newLeader, e.t, false);
        leader = newLeader;
        since = e.t;
      }
    }
    close(nowT);
    for (const m of members) {
      const b = best.get(m.id);
      for (const a of leadLadder) {
        const t = b?.crossed.get(a.target!);
        if (t) award(a, m.id, t, false);
      }
      const days = Math.floor((leader === m.id ? Math.max(b?.len ?? 0, nowT - since) : (b?.len ?? 0)) / DAY);
      setProgress("leader", m.id, days, (leadLadder.find((a) => days < a.target!) ?? leadLadder[2]).target!);
    }
  }

  // ---- Weekly challenges (repeatable, scope = week id)
  const week = weekOf(nowT);
  const grind = def({
    id: "weekly-grind", group: "weekly-grind", title: "Weekly Grind", icon: "📅", tier: "bronze", category: "weekly",
    repeatable: true, description: "Register 5 sprites in one week.", target: 5,
  });
  const fresh = def({
    id: "weekly-fresh", group: "weekly-fresh", title: "Fresh Catch", icon: "🎣", tier: "bronze", category: "weekly",
    repeatable: true, description: "Register a sprite that was added to the app the same week.", target: 1,
  });
  const mvp = def({
    id: "weekly-mvp", group: "weekly-mvp", title: "Week MVP", icon: "🏅", tier: "silver", category: "weekly", repeatable: true,
    exclusive: true, description: "Register the most sprites in a week (at least 3). Awarded when the week ends.",
  });
  const byWeek = new Map<string, Row[]>();
  for (const r of live) {
    const w = weekOf(r.t).id;
    if (!byWeek.has(w)) byWeek.set(w, []);
    byWeek.get(w)!.push(r);
  }
  for (const [wid, list] of byWeek) {
    const per = new Map<string, Row[]>();
    for (const r of list) {
      if (!per.has(r.user)) per.set(r.user, []);
      per.get(r.user)!.push(r);
    }
    for (const [u, rs] of per) {
      if (rs.length >= 5) award(grind, u, rs[4].t, false, wid);
      const f = rs.find((r) => {
        const created = new Date(spriteById.get(r.sprite)!.created_at).getTime();
        return created > appStart + DAY && weekOf(created).id === wid;
      });
      if (f) award(fresh, u, f.t, false, wid);
    }
    if (wid !== week.id) {
      const max = Math.max(...[...per.values()].map((rs) => rs.length));
      if (max >= 3) {
        const end = weekOf(list[0].t).end.getTime() - 1;
        for (const [u, rs] of per) if (rs.length === max) award(mvp, u, end, false, wid);
      }
    }
  }
  for (const m of members) {
    const thisWeek = (byWeek.get(week.id) ?? []).filter((r) => r.user === m.id);
    setProgress("weekly-grind", m.id, thisWeek.length, 5);
    setProgress("weekly-mvp", m.id, thisWeek.length, Math.max(3, ...members.map((o) => (byWeek.get(week.id) ?? []).filter((r) => r.user === o.id).length)));
  }

  // ---- Founders
  const og = def({
    id: "og", group: "og", title: "OG", icon: "📜", tier: "bronze", category: "squad",
    description: "Was in the squad back in the spreadsheet days.",
  });
  const full = def({
    id: "full-house", group: "full-house", title: "Full House", icon: "🏠", tier: "bronze", category: "squad",
    description: "All four squad members joined the app.",
  });
  for (const m of members) if (byUser.get(m.id)!.some((r) => r.legacy)) award(og, m.id, claimedAt.get(m.id) || nowT, true);
  if (fullSquad) {
    const lastJoin = Math.max(...members.map((m) => claimedAt.get(m.id) ?? 0));
    for (const m of members) award(full, m.id, lastJoin, false);
  }

  // One award per (achievement, member, scope): keep the earliest
  const unique = new Map<string, Award>();
  for (const w of awards) {
    const k = `${w.achievementId}|${w.userId}|${w.scope}`;
    const prev = unique.get(k);
    if (!prev || w.at < prev.at) unique.set(k, w);
  }

  return { achievements, awards: [...unique.values()], progress, week };
}
