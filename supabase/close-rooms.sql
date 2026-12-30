-- Upgrade for the live database: sections 26 and 59 of schema.sql, only what changed. Safe to run twice. Run it just before the site goes live.
-- The Arcade and the poker tables are closed (Ruston, Dec 30, 2026: back to the base game) 
--   Hidden, not deleted. To open one again: update public.features set open = true where name = 'arcade' (or 'motley_poker'),
--   ARCADE_OPEN or POKER_OPEN in app.js, and take the first script out of its page (arcade/, the three in tavern/, poker/).
--   Nobody can score any more, so whoever holds an Arcade trophy keeps it. Credits left on a machine come back as coins:
--   1 coin for every 3, rounded up for each machine.
insert into public.features (name, open, note) values ('arcade', false, 'The Arcade (section 26): buying credits and starting a game') on conflict (name) do nothing;
update public.features set open = false where name in ('arcade', 'motley_poker');

create or replace function public.arcade_coin(p_machine text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  have int;
begin
  if not public.feature_open('arcade') then raise exception 'The Arcade has closed.'; end if;
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'Sign in first.'; end if;
  if p_machine is null or not (p_machine = any (public.arcade_machines())) then raise exception 'There is no such machine.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0)); -- one purchase at a time per player
  select credits into have from public.arcade_credits where user_id = me and machine = p_machine;
  if coalesce(have, 0) + 3 > 99 then raise exception 'That machine is full of credits. Play a few first.'; end if;
  if public.coin_balance(me) < 1 then raise exception 'Not enough coins. Play at the card table to earn more.'; end if;
  insert into public.coins (user_id, amount, reason, ref) values (me, -1, 'arcade', p_machine || ':' || gen_random_uuid());
  insert into public.arcade_credits (user_id, machine, credits) values (me, p_machine, 3)
    on conflict (user_id, machine) do update set credits = public.arcade_credits.credits + 3, updated_at = now();
  return public.arcade_state();
end $$;

create or replace function public.arcade_play(p_machine text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  pid bigint;
begin
  if not public.feature_open('arcade') then raise exception 'The Arcade has closed.'; end if;
  if me is null then raise exception 'Sign in first.'; end if;
  update public.arcade_credits set credits = credits - 1, plays = plays + 1, updated_at = now()
    where user_id = me and machine = p_machine and credits > 0;
  if not found then raise exception 'No credits on this machine. Insert a coin.'; end if;
  insert into public.arcade_plays (user_id, machine) values (me, p_machine) returning id into pid;
  return public.arcade_state() || jsonb_build_object('play', pid);
end $$;

insert into public.coins (user_id, amount, reason, ref)
  select user_id, ceil(credits / 3.0)::int, 'refund', 'arcade:' || machine || ':closed' from public.arcade_credits where credits > 0
  on conflict (user_id, reason, ref) do nothing;
update public.arcade_credits set credits = 0, updated_at = now() where credits > 0;
