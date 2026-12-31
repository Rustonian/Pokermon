-- Upgrade for a running database: the Arcade back in the card game with Grand Pip Falls (sections 10, 26 and 65 of schema.sql), only what changed.
-- Safe to run twice. Run it just before the site goes live. Nothing is deleted: every old score and trophy holder stays.
create or replace function public.arcade_machines() returns text[]
language sql immutable set search_path = public
as $$ select array['trebuchet', 'pizza', 'labyrinth', 'fullhouse'] $$;  -- 'fullhouse' is Grand Pip Falls (section 65)
revoke all on function public.arcade_machines() from public, anon, authenticated;
alter table public.arcade_plays drop constraint if exists arcade_plays_machine_check;
alter table public.arcade_plays add constraint arcade_plays_machine_check check (machine in ('trebuchet', 'pizza', 'labyrinth', 'fullhouse'));
alter table public.arcade_credits drop constraint if exists arcade_credits_machine_check;
alter table public.arcade_credits add constraint arcade_credits_machine_check check (machine in ('trebuchet', 'pizza', 'labyrinth', 'fullhouse'));
-- the arcade trophies one player holds right now, in the shape the Trophy Cabinet reads
create or replace function public.arcade_trophies(p_user uuid) returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'kind', case m when 'trebuchet' then 'zombie' when 'labyrinth' then 'minotaur' when 'fullhouse' then 'ace' else 'beer' end, 'place', t.place,
      'name', case m when 'trebuchet' then 'Trebuchet of the Dead' when 'labyrinth' then 'Magic Labyrinth' when 'fullhouse' then 'Grand Pip Falls' else 'Pizza Tavern' end,
      'at', t.at, 'score', t.score, 'held', true) order by t.place, m), '[]'::jsonb)
  from unnest(public.arcade_machines()) m cross join lateral public.arcade_top(m) t
  where t.user_id = p_user
$$;
revoke all on function public.arcade_trophies(uuid) from public, anon, authenticated;

-- 65. The Arcade is back in the card game (Ruston, Dec 31, 2026) ----------------------------------------------------------
--   Open again, with coins as before: 1 coin buys 3 credits on a machine. The scores and the trophy holders from before
--   Dec 30 were never deleted, so they stand as they were. A fourth machine, Grand Pip Falls ('fullhouse'), joins: its id,
--   the two checks, arcade_machines() and its Ace trophy (a playing card) in arcade_trophies() are in sections 10 and 26 above.
--   Credits refunded as coins on Dec 30 stay refunded. The poker tables stay closed.
insert into public.features (name, open, note) values ('arcade', true, 'The Arcade (section 26): buying credits and starting a game') on conflict (name) do nothing;
update public.features set open = true where name = 'arcade';
