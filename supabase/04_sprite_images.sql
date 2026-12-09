-- =====================================================================
-- Sprite pictures: a public "sprite-images" bucket that squad members can
-- upload to, and permission for members to set a sprite's image_url.
-- Paste into Supabase -> SQL Editor -> Run. Safe to re-run.
-- Requires 02_claim_profiles.sql (uses is_member()).
-- =====================================================================
begin;

-- 1. Public bucket (anyone with the link can view; only members can upload)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sprite-images', 'sprite-images', true, 2097152,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "members upload sprite images" on storage.objects;
create policy "members upload sprite images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'sprite-images' and public.is_member());

drop policy if exists "members replace sprite images" on storage.objects;
create policy "members replace sprite images"
  on storage.objects for update to authenticated
  using (bucket_id = 'sprite-images' and public.is_member())
  with check (bucket_id = 'sprite-images' and public.is_member());

-- 2. Members may change a sprite's picture (and nothing else about it)
drop policy if exists "members set sprite image" on public.sprites;
create policy "members set sprite image"
  on public.sprites for update to authenticated
  using (public.is_member()) with check (public.is_member());

revoke update on public.sprites from authenticated;
grant  update (image_url) on public.sprites to authenticated;

commit;
