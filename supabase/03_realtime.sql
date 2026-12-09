-- Live updates: when a teammate registers a sprite, everyone's screen updates instantly.
-- Run once in Supabase -> SQL Editor. Safe to re-run.
-- (The app still works without it; it refreshes when you return to the tab.)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ownership') then
    alter publication supabase_realtime add table ownership;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'sprites') then
    alter publication supabase_realtime add table sprites;
  end if;
end $$;
