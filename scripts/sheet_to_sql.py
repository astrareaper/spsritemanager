#!/usr/bin/env python3
"""
Convert the "almohadas" sheet (exported as CSV) into SQL for Supabase.

Usage:  python3 sheet_to_sql.py almohadas.csv > seed.sql
Then paste seed.sql into Supabase -> SQL Editor -> Run.

Reads:  sprite name + one column per player (Jimmy, Ale, Dany, Erik) where "1" = owns it.
Stops at the summary rows ("Adquiridas", ...). Safe to re-run (upserts).
"""
import csv
import re
import sys

PLAYERS = ["Jimmy", "Ale", "Dany", "Erik"]
VARIANTS = ["Dorada", "Goma", "Galaxia", "Holofoil", "Quack", "Gem", "Infinite"]

# Spanish sheet names -> in-game English names
BASE_EN = {"Agua": "Water", "Fantasma": "Ghost", "Peely": "Peeky Peely", "Fuego": "Fire",
           "Tierra": "Earth", "Aire": "Air", "Pato": "Duck", "Demonio": "Demon", "Rey": "King"}
VARIANT_EN = {"Base": "Base", "Dorada": "Gold", "Goma": "Gummy", "Galaxia": "Galaxy",
              "Holofoil": "Holofoil", "Quack": "Quack", "Gem": "Gem", "Infinite": "Infinite",
              "Out of time": "Out of Time"}
# Fortnite Infinite sprites have no "Sprite" suffix in-game (Nox, Infinite Nox, Nox (Out of Time))
NO_SUFFIX = {"Nox", "Specks", "Stitchup", "Fixem", "Burdie", "Maddival", "Durrry", "Cammo", "Dirk", "Fin"}


def full_name(base: str, variant: str) -> str:
    stem = base if base in NO_SUFFIX else f"{base} Sprite"
    if variant == "Base":
        return stem
    if variant == "Out of Time":
        return f"{stem} (Out of Time)"
    return f"{variant} {stem}"
STOP_WORDS = ("adquiridas", "faltantes", "total de")


def split_name(name: str):
    """'Agua Dorada' -> ('Agua','Dorada'); 'Nox (Out of time)' -> ('Nox','Out of time')."""
    name = " ".join(name.split())
    m = re.match(r"^(.*?)\s*\((.+)\)\s*$", name)
    if m:
        return m.group(1).strip(), m.group(2).strip()
    words = name.split(" ")
    if len(words) > 1 and words[-1].capitalize() in VARIANTS:
        return " ".join(words[:-1]), words[-1].capitalize()
    return name, "Base"


def q(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def main(path: str):
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.reader(f))
    if not rows:
        sys.exit("CSV is empty")

    header = [h.strip() for h in rows[0]]
    # first occurrence of each player column = the "1" ownership columns
    player_cols = {}
    for i, h in enumerate(header):
        if h in PLAYERS and h not in player_cols:
            player_cols[h] = i
    missing = [p for p in PLAYERS if p not in player_cols]
    if missing:
        sys.exit(f"Couldn't find player columns: {missing}. Header was: {header}")
    first_player_col = min(player_cols.values())

    sprites, owned = [], []
    for row in rows[1:]:
        # sprite name = first non-empty, non-numeric cell before the player columns
        name = next((c.strip() for c in row[:first_player_col]
                     if c.strip() and not c.strip().isdigit()), "")
        if not name:
            continue
        if name.lower().startswith(STOP_WORDS):
            break
        base, variant = split_name(name)
        base, variant = BASE_EN.get(base, base), VARIANT_EN.get(variant, variant)
        sprites.append((base, variant))
        for p, col in player_cols.items():
            if col < len(row) and row[col].strip() not in ("", "0"):
                owned.append((p, base, variant))

    out = ["-- Generated from the almohadas sheet (English in-game names)", "begin;", "",
           "alter table sprites add column if not exists name text unique;  -- full in-game name",
           "",
           "-- Wipe any earlier import. Only safe before anyone has registered sprites in the app!",
           "truncate sprites restart identity cascade;", ""]
    out.append("insert into sprites (base_name, variant, name) values")
    out.append(",\n".join(f"  ({q(b)}, {q(v)}, {q(full_name(b, v))})" for b, v in sprites))
    out.append("on conflict (base_name, variant) do nothing;\n")
    if owned:
        out.append("insert into legacy_ownership (player_name, sprite_id)")
        out.append("select v.player, s.id from (values")
        out.append(",\n".join(f"  ({q(p)}, {q(b)}, {q(v)})" for p, b, v in owned))
        out.append(") as v(player, base_name, variant)")
        out.append("join sprites s using (base_name, variant)")
        out.append("on conflict do nothing;\n")
    out.append("commit;")
    out.append(f"-- {len(sprites)} sprites, {len(owned)} ownership marks")
    print("\n".join(out))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
