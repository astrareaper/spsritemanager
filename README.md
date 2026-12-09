# Sprite Squad

Track our Fortnite sprite collection: who has what, what's missing, and what to pass around the squad.

**Stack:** Next.js 16 · Supabase (Postgres, Discord login, Realtime) · Tailwind CSS · Vercel

## Features

- **Discord login** with a one-time claim: the first four people to log in each claim Jimmy, Ale, Dany or Erik. After that the squad is full and new sign-ups are refused.
- **Collection:** tap a sprite to register it and tap again to undo. Each card shows which squad members own it. You can filter by Missing / Have / Squad can give / New, search, and filter by variant.
- **Trades:** what each teammate can pass you, what you can give them, and the hunt list of sprites nobody has yet.
- **Squad:** coverage stats, a leaderboard, recent registrations, and the sprites only one of you owns.
- **Seasons:** switch between seasons or view the full story across all of them.
- **Achievements:** medals for milestones, completed sets, firsts, leadership streaks, squad goals, weekly challenges and secrets, with a Bronze/Silver/Gold/Platinum/Legend medal table. They're applied retroactively to the spreadsheet history and saved permanently.
- **Live:** when a teammate registers a sprite, everyone's screen updates.

## Database setup (Supabase SQL Editor, in order)

1. The base tables (`profiles`, `sprites`, `ownership`, `legacy_ownership`, `shareable` view) plus their RLS policies and the new-user trigger. These are already done.
2. `supabase/01_seed_sprites.sql`: the 38 sprites from the old spreadsheet, with English in-game names and spreadsheet ownership. ⚠️ It wipes sprites and ownership, so only run it before anyone uses the app.
3. `supabase/02_claim_profiles.sql`: the claim system. Afterwards, turn on **Authentication → Hooks → Before User Created → Postgres → `public.hook_before_user_created`**.
4. `supabase/03_realtime.sql`: live updates (optional).
5. `supabase/04_sprite_images.sql`: picture uploads.
6. `supabase/05_seasons.sql`: seasons and season lineups (run before the catalog sync loads past seasons).
7. `supabase/06_achievements.sql`: saves medals permanently. Without it, medals still show but aren't saved.

`scripts/sheet_to_sql.py` turns a CSV export of the old spreadsheet into `01_seed_sprites.sql`.

## Achievements

Defined in `src/lib/achievements.ts`. They're computed in the app from ownership history, and new awards are saved
through the `record_achievements` function, which is append-only and won't overwrite a "first to…" medal someone
already holds. To add an achievement, add it to `evaluate()`. It applies retroactively the next time anyone opens the app.
Ideas that need new tracking (trades, picture uploads, wishlists, mastery) are listed in `PLANNED`.

## Deploy (Vercel)

1. In Vercel, go to **Add New → Project** and import this repo.
2. Add these environment variables (see `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the anon or publishable key)
3. Deploy.
4. In **Supabase → Authentication → URL Configuration**:
   - **Site URL:** your Vercel URL, e.g. `https://spsritemanager.vercel.app`
   - **Redirect URLs:** add `https://spsritemanager.vercel.app/auth/callback` and `https://*-<your-vercel-team>.vercel.app/**` (for preview deploys)

## Local development (optional)

```bash
cp .env.example .env.local   # fill in the two values
npm install
npm run dev
```

For local login, also add `http://localhost:3000/auth/callback` to the Supabase redirect URLs.

## Project layout

```
src/proxy.ts                  session refresh + redirect to /login
src/app/login                 Discord login page
src/app/auth/callback         OAuth code -> session
src/app/(squad)/              Collection (/), Trades, Squad pages
src/components/squad-provider data loading, live updates, tap-to-register
src/components/claim-screen   "Who are you?" one-time claim
supabase/                     SQL to run in Supabase
```
