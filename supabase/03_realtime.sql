-- Live updates: when a teammate registers a sprite, everyone's screen updates instantly.
-- Run once in Supabase -> SQL Editor. (The app still works without it; it refreshes when you return to the tab.)
alter publication supabase_realtime add table ownership;
alter publication supabase_realtime add table sprites;
