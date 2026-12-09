-- =====================================================================
-- Squad claim system: first 4 logins each claim Jimmy / Ale / Dany / Erik
-- Paste into Supabase -> SQL Editor -> Run (all at once). Safe to re-run.
-- =====================================================================
begin;

-- 1. The 4 claimable spots -------------------------------------------
create table if not exists slots (
  player_name text primary key,                       -- matches legacy_ownership
  claimed_by  uuid unique references auth.users on delete set null,
  claimed_at  timestamptz
);
insert into slots (player_name) values ('Jimmy'), ('Ale'), ('Dany'), ('Erik')
on conflict do nothing;
alter table slots enable row level security;

-- Logged-in users can see the spots (the app shows only unclaimed ones)
drop policy if exists "logged-in users see slots" on slots;
create policy "logged-in users see slots"
  on slots for select to authenticated using (true);

-- Which spot each profile claimed
alter table profiles
  add column if not exists player_name text unique references slots(player_name);

-- 2. Helper: is the current user one of the 4? ------------------------
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from slots where claimed_by = auth.uid());
$$;

-- 3. Claim a spot ------------------------------------------------------
-- Called from the app: supabase.rpc('claim_slot', { p_player_name: 'Ale' })
create or replace function public.claim_slot(p_player_name text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_discord_name text;
begin
  if v_uid is null then
    raise exception 'Not logged in';
  end if;
  if exists (select 1 from slots where claimed_by = v_uid) then
    raise exception 'You already claimed a profile';
  end if;

  -- Atomic: if two people click the same name at once, only one wins
  update slots set claimed_by = v_uid, claimed_at = now()
  where player_name = p_player_name and claimed_by is null;
  if not found then
    raise exception 'That profile is already taken';
  end if;

  -- In-app name = their Discord name
  select coalesce(raw_user_meta_data->'custom_claims'->>'global_name',
                  raw_user_meta_data->>'full_name',
                  raw_user_meta_data->>'name')
    into v_discord_name
  from auth.users where id = v_uid;

  update profiles
     set player_name  = p_player_name,
         display_name = coalesce(v_discord_name, display_name)
   where id = v_uid;

  -- Bring over their sprites from the old spreadsheet
  insert into ownership (user_id, sprite_id)
  select v_uid, sprite_id from legacy_ownership where player_name = p_player_name
  on conflict do nothing;

  return p_player_name;
end;
$$;
revoke execute on function public.claim_slot(text) from public, anon;
grant  execute on function public.claim_slot(text) to authenticated;

-- 4. Tighten access: only the 4 members see squad data -----------------
drop policy if exists "profiles readable by logged-in users" on profiles;
drop policy if exists "members read profiles" on profiles;
create policy "members read profiles"
  on profiles for select to authenticated
  using (is_member() or id = auth.uid());

-- Users can edit their display name/avatar, but not which spot they hold
drop policy if exists "users update own profile" on profiles;
create policy "users update own profile"
  on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on profiles from authenticated;
grant  update (display_name, avatar_url) on profiles to authenticated;

drop policy if exists "sprites readable by logged-in users" on sprites;
drop policy if exists "members read sprites" on sprites;
create policy "members read sprites"
  on sprites for select to authenticated using (is_member());

drop policy if exists "ownership readable by logged-in users" on ownership;
drop policy if exists "members read ownership" on ownership;
create policy "members read ownership"
  on ownership for select to authenticated using (is_member());

drop policy if exists "users register own sprites" on ownership;
drop policy if exists "members register own sprites" on ownership;
create policy "members register own sprites"
  on ownership for insert to authenticated
  with check (user_id = auth.uid() and is_member());

-- 5. Block new sign-ups once all 4 spots are claimed --------------------
-- Enable it afterwards: Authentication -> Hooks -> "Before User Created"
-- -> Postgres -> public.hook_before_user_created
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from slots where claimed_by is null) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'This squad is full.'));
  end if;
  return '{}'::jsonb;
end;
$$;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant  execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

commit;

-- =====================================================================
-- Admin snippets (run only when needed)
-- =====================================================================
-- See who claimed what:
--   select s.player_name, p.display_name, s.claimed_at
--   from slots s left join profiles p on p.id = s.claimed_by;
--
-- Free a spot (e.g. someone picked the wrong name):
--   update profiles set player_name = null where player_name = 'Ale';
--   delete from ownership where user_id = (select claimed_by from slots where player_name = 'Ale');
--   update slots set claimed_by = null, claimed_at = null where player_name = 'Ale';
