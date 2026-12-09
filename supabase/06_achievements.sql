-- =====================================================================
-- Achievements: medals are worked out in the app from the squad's data,
-- then saved here so they're permanent (a "first to…" medal can't be lost
-- by unregistering a sprite later).
-- Paste into Supabase -> SQL Editor -> Run. Safe to re-run.
-- =====================================================================
begin;

create table if not exists achievement_awards (
  achievement_id text        not null,
  user_id        uuid        not null references auth.users on delete cascade,
  scope          text        not null default '',  -- week id, family, sprite id… ('' for one-offs)
  awarded_at     timestamptz not null,
  legacy         boolean     not null default false, -- earned in the spreadsheet era
  recorded_at    timestamptz not null default now(),
  primary key (achievement_id, user_id, scope)
);

alter table achievement_awards enable row level security;

drop policy if exists "members read awards" on achievement_awards;
create policy "members read awards"
  on achievement_awards for select to authenticated using (public.is_member());
-- No insert/update/delete policies: awards are only written through record_achievements().

-- Save newly earned awards. Append-only: never changes or removes an award.
-- For "exclusive" awards (first to…), nothing is saved if someone already holds
-- that achievement for that scope; winners tied in the same call all get it.
create or replace function public.record_achievements(p_awards jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  if not public.is_member() then
    raise exception 'Only squad members can record achievements';
  end if;

  with incoming as (
    select a.achievement_id, a.user_id, coalesce(a.scope, '') as scope,
           least(a.awarded_at, now()) as awarded_at, coalesce(a.legacy, false) as legacy,
           coalesce(a.exclusive, false) as exclusive
    from jsonb_to_recordset(p_awards) as a(
      achievement_id text, user_id uuid, scope text, awarded_at timestamptz, legacy boolean, exclusive boolean)
    where a.achievement_id is not null
      and a.user_id in (select claimed_by from slots where claimed_by is not null)
  ), ins as (
    insert into achievement_awards (achievement_id, user_id, scope, awarded_at, legacy)
    select i.achievement_id, i.user_id, i.scope, i.awarded_at, i.legacy
    from incoming i
    where not i.exclusive
       or not exists (
         select 1 from achievement_awards x
         where x.achievement_id = i.achievement_id and x.scope = i.scope)
    on conflict do nothing
    returning 1
  )
  select count(*) into v_count from ins;
  return v_count;
end;
$$;
revoke execute on function public.record_achievements(jsonb) from public, anon;
grant  execute on function public.record_achievements(jsonb) to authenticated;

-- Live updates so everyone sees new medals right away
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'achievement_awards') then
    alter publication supabase_realtime add table achievement_awards;
  end if;
end $$;

commit;
