-- =====================================================================
-- Seasons: each season has its own sprite lineup. A sprite that returns
-- in a later season belongs to both. Ownership stays per sprite.
-- Paste into Supabase -> SQL Editor -> Run. Safe to re-run.
-- Run this BEFORE the catalog sync loads past seasons.
-- =====================================================================
begin;

create table if not exists seasons (
  id          text primary key,           -- e.g. 'c7s3'
  name        text not null,              -- e.g. 'Runners'
  short       text,                       -- e.g. 'C7 S3'
  sort        int  not null,              -- higher = newer
  is_current  boolean not null default false
);

create table if not exists sprite_seasons (
  sprite_id int  references sprites on delete cascade,
  season_id text references seasons on delete cascade,
  position  int,                          -- order within the season (from the catalog)
  primary key (sprite_id, season_id)
);

alter table seasons        enable row level security;
alter table sprite_seasons enable row level security;

drop policy if exists "members read seasons" on seasons;
create policy "members read seasons"
  on seasons for select to authenticated using (public.is_member());

drop policy if exists "members read sprite seasons" on sprite_seasons;
create policy "members read sprite seasons"
  on sprite_seasons for select to authenticated using (public.is_member());

-- Live updates when the daily job adds sprites to a season
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'sprite_seasons') then
    alter publication supabase_realtime add table sprite_seasons;
  end if;
end $$;

commit;
