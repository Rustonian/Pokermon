-- The New Year's Eve Tournament (Dec 31, 2026): a one-night tournament, a round an hour, with a consolation bracket for third place.
-- This is the upgrade for a database on build 466 (main with the open bar). It is the same as sections 10, 61 and 64 of schema.sql, so
-- running it twice is safe. See section 64 of schema.sql for how it works.
alter table public.tourneys add column if not exists hourly_from timestamptz;
alter table public.tourneys drop constraint if exists tourneys_format_check;
alter table public.tourneys add constraint tourneys_format_check check (format in ('double', 'single', 'third'));
set check_function_bodies = off;

create or replace function public.games_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.ver <> old.ver + 1 then raise exception 'Out of date. Reload the game.'; end if;
  if old.status = 'challenge' then
    if new.status <> 'active' or new.state is not null or auth.uid() is distinct from old.guest then
      raise exception 'This challenge has not been accepted yet.';
    end if;
    if old.created_at < now() - interval '7 days' then raise exception 'That challenge has expired.'; end if;
  elsif new.status = 'challenge' then
    raise exception 'Bad game update.';
  end if;
  -- a rematch restarts a finished game: not while the same two players have another game or a challenge open
  if old.status = 'over' and new.status = 'active' and old.tourney is null and old.guest is not null then
    perform public.games_pair_lock(old.host, old.guest);
    if public.games_pair_busy(old.host, old.guest, old.id) then
      raise exception 'You and % already have another game going. Finish that one first.',
        case when auth.uid() = old.host then old.guest_name else old.host_name end;
    end if;
  end if;
  -- tournament matches (section 10): a finished match stays finished (no rematch), and it can only be dealt by a
  -- copy of the game that knows it is a tournament match (Christmas or summer Players in the pool, not ranked)
  if old.tourney is not null then
    if old.status = 'over' then raise exception 'This tournament match is finished.'; end if;
    if new.state is not null and ((old.tskin and (case when new.deck = 'space' then new.state->>'summer' else new.state->>'xmas' end) is distinct from 'true') or (new.state->'meta'->>'unranked') is distinct from 'true') then
      raise exception 'Reload the page to play this tournament match.';
    end if;
    -- a daily tournament match (section 10) plays from 8 AM to its deadline on its own day; the sweep closes it after
    if coalesce(current_setting('motley.sweep', true), '') <> '1' then
      if exists (select 1 from public.tourney_matches m where m.tourney = old.tourney and m.id = old.tmatch and m.opens_at > now()) then
        if exists (select 1 from public.tourneys t where t.id = old.tourney and t.hourly_from is not null) then
          raise exception 'This match starts at % Central.', (select public.tourney_hour(m.opens_at, 'America/Chicago') from public.tourney_matches m where m.tourney = old.tourney and m.id = old.tmatch);
        end if;
        raise exception 'This tournament match starts at 8 AM on its day.';
      end if;
      if exists (select 1 from public.tourney_matches m where m.tourney = old.tourney and m.id = old.tmatch and m.due_at < now()) then
        raise exception 'This tournament match ended at %. Reload to see the result.',
          (select public.tourney_hour(m.due_at, t.tz) from public.tourney_matches m join public.tourneys t on t.id = m.tourney where m.tourney = old.tourney and m.id = old.tmatch);
      end if;
    end if;
  end if;
  -- the Motley Deck (section 54): dealt only by a copy of the game that knows it, and every minted card in the game has to be
  -- the one in the database, word for word. An old copy would swap the minted Players for Classic ones, so a side's Players can't change either.
  if new.state is not null then
    if new.deck = 'motley' and (new.state->>'motley') is distinct from 'true' and (new.state->>'xmas') is distinct from 'true' then
      raise exception 'Reload the page to play the Motley Deck.';
    end if;
    if (new.state->>'motley') = 'true' and (new.deck <> 'motley' or not public.motley_state_ok(new.state, old.state)) then
      raise exception 'Reload the page to play this game.';
    end if;
  end if;
  -- the Space Bar deck (section 34): a game is dealt from it only when its challenger picked it, and only by a copy of the
  -- game that knows its cards (an old copy would deal or save Classic Players). While Christmas is on, it is dealt the Christmas deck.
  if new.state is not null then
    if new.deck = 'space' and (new.state->>'space') is distinct from 'true' and (new.state->>'xmas') is distinct from 'true' then
      raise exception 'Reload the page to play the Sci-fi deck.';
    end if;
    if (new.state->>'space') = 'true' and (new.deck <> 'space' or exists (
        select 1 from jsonb_array_elements(new.state->'players') pl, jsonb_each(pl->'chars') c where c.value->>'cid' not like 'sb\_%')) then
      raise exception 'Reload the page to play this game.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.tourney_build(p_t uuid, n int)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  k int := round(log(2::numeric, n::numeric))::int;
  r int; q int; i int; m int;
  fmt text := coalesce((select format from public.tourneys where id = p_t), 'double');
  single boolean := fmt = 'single';
begin
  delete from public.tourney_matches where tourney = p_t;
  if fmt = 'third' then
    -- a consolation bracket (section 64): W rounds 1..k-1 lead to the final F1. Every loser drops to the L bracket, as in double
    -- elimination, but the L bracket ends in F3, the match for third place: nobody comes back for the title, and the final's loser is second.
    -- F1 and F3 are played in the same round, the last one.
    for r in 1..(k - 1) loop
      m := n / (2 ^ r)::int;
      for i in 1..m loop
        insert into public.tourney_matches (tourney, id, bracket, round, slot, day, win_to, win_slot, lose_to, lose_slot)
        values (p_t, 'W' || r || '-' || i, 'W', r, i, r,
          case when r < k - 1 then 'W' || (r + 1) || '-' || ((i + 1) / 2) else 'F1' end,
          case when i % 2 = 1 then 1 else 2 end,
          case when k = 2 then 'F3' when r = 1 then 'L1-' || ((i + 1) / 2) else 'L' || (2 * r - 2) || '-' || (m + 1 - i) end,
          case when k = 2 or r = 1 then (case when i % 2 = 1 then 1 else 2 end) else 2 end);
      end loop;
    end loop;
    for q in 1..(2 * (k - 2)) loop
      m := n / (2 ^ ((q + 1) / 2 + 1))::int;
      for i in 1..m loop
        insert into public.tourney_matches (tourney, id, bracket, round, slot, day, win_to, win_slot)
        values (p_t, 'L' || q || '-' || i, 'L', q, i, q + 1,
          case when q = 2 * (k - 2) then 'F3' when q % 2 = 1 then 'L' || (q + 1) || '-' || i else 'L' || (q + 1) || '-' || ((i + 1) / 2) end,
          case when q = 2 * (k - 2) then i when q % 2 = 1 then 1 else (case when i % 2 = 1 then 1 else 2 end) end);
      end loop;
    end loop;
    insert into public.tourney_matches (tourney, id, bracket, round, slot, day) values (p_t, 'F1', 'F', 1, 1, 2 * k - 2), (p_t, 'F3', 'F', 3, 1, 2 * k - 2);
    return;
  end if;
  if single then
    for r in 1..(k - 1) loop
      m := n / (2 ^ r)::int;
      for i in 1..m loop
        insert into public.tourney_matches (tourney, id, bracket, round, slot, day, win_to, win_slot, lose_to, lose_slot)
        values (p_t, 'W' || r || '-' || i, 'W', r, i, r,
          case when r < k - 1 then 'W' || (r + 1) || '-' || ((i + 1) / 2) else 'F1' end,
          case when i % 2 = 1 then 1 else 2 end,
          case when r = k - 1 then 'F3' end,                -- the semifinal losers meet for third place
          case when r = k - 1 then (case when i % 2 = 1 then 1 else 2 end) end);
      end loop;
    end loop;
    insert into public.tourney_matches (tourney, id, bracket, round, slot, day) values (p_t, 'F1', 'F', 1, 1, k), (p_t, 'F3', 'F', 3, 1, k);
    return;
  end if;
  for r in 1..k loop                                -- winners bracket
    m := n / (2 ^ r)::int;
    for i in 1..m loop
      insert into public.tourney_matches (tourney, id, bracket, round, slot, day, win_to, win_slot, lose_to, lose_slot)
      values (p_t, 'W' || r || '-' || i, 'W', r, i, r,
        case when r < k then 'W' || (r + 1) || '-' || ((i + 1) / 2) else 'F1' end,
        case when r < k then (case when i % 2 = 1 then 1 else 2 end) else 1 end,
        -- round 1 losers pair up in L1; later losers drop in against a losers bracket winner, from the far side
        -- of the bracket so nobody meets the player who just beat them
        case when r = 1 then 'L1-' || ((i + 1) / 2) else 'L' || (2 * r - 2) || '-' || (m + 1 - i) end,
        case when r = 1 then (case when i % 2 = 1 then 1 else 2 end) else 2 end);
    end loop;
  end loop;
  for q in 1..(2 * (k - 1)) loop                    -- losers bracket
    m := n / (2 ^ ((q + 1) / 2 + 1))::int;
    for i in 1..m loop
      insert into public.tourney_matches (tourney, id, bracket, round, slot, day, win_to, win_slot)
      values (p_t, 'L' || q || '-' || i, 'L', q, i, q + 1,
        case when q = 2 * (k - 1) then 'F1' when q % 2 = 1 then 'L' || (q + 1) || '-' || i else 'L' || (q + 1) || '-' || ((i + 1) / 2) end,
        case when q = 2 * (k - 1) then 2 when q % 2 = 1 then 1 else (case when i % 2 = 1 then 1 else 2 end) end);
    end loop;
  end loop;
  insert into public.tourney_matches (tourney, id, bracket, round, slot, day) values (p_t, 'F1', 'F', 1, 1, 2 * k), (p_t, 'F2', 'F', 2, 1, 2 * k + 1);
end $$;
revoke all on function public.tourney_build(uuid, int) from public, anon, authenticated;

create or replace function public.tourney_trophies(p_t uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  t public.tourneys;
  f public.tourney_matches;
  third uuid;
begin
  select * into t from public.tourneys where id = p_t;
  if not found or t.status <> 'done' or t.trophy is null or t.champion is null then return; end if;
  if t.format in ('single', 'third') then               -- the final's loser is second, the winner of the match for third is third (section 64)
    select winner, loser into f.winner, f.loser from public.tourney_matches where tourney = p_t and id = 'F1';
    select winner into third from public.tourney_matches where tourney = p_t and id = 'F3';
  else
    select * into f from public.tourney_matches where tourney = p_t and bracket = 'F' and winner = t.champion order by round desc limit 1;
    select loser into third from public.tourney_matches where tourney = p_t and bracket = 'L' and win_to = 'F1';
  end if;
  insert into public.trophies (tourney, place, user_id, kind) values (p_t, 1, t.champion, t.trophy) on conflict do nothing;
  if f.loser is not null then insert into public.trophies (tourney, place, user_id, kind) values (p_t, 2, f.loser, t.trophy) on conflict do nothing; end if;
  if third is not null then insert into public.trophies (tourney, place, user_id, kind) values (p_t, 3, third, t.trophy) on conflict do nothing; end if;
end $$;
revoke all on function public.tourney_trophies(uuid) from public, anon, authenticated;

create or replace function public.tourney_result(p_t uuid, p_match text, p_winner uuid, p_forfeit boolean default false)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  m public.tourney_matches;
  single boolean := coalesce((select format in ('single', 'third') from public.tourneys where id = p_t), false);
  l uuid;
begin
  select * into m from public.tourney_matches where tourney = p_t and id = p_match for update;
  if not found or m.winner is not null or p_winner is null or p_winner not in (m.p1, m.p2) then return; end if;
  l := case when p_winner = m.p1 then m.p2 else m.p1 end;
  update public.tourney_matches set winner = p_winner, loser = l, forfeit = coalesce(p_forfeit, false), done_at = now()
    where tourney = p_t and id = p_match;

  if single and p_match in ('F1', 'F3') then            -- single elimination: over once the final and the match for third are both done
    perform public.tourney_single_done(p_t);
  elsif p_match = 'F1' and p_winner = m.p2 then          -- the losers bracket winner took the final: one more decides it
    update public.tourney_matches set p1 = m.p1, p2 = m.p2 where tourney = p_t and id = 'F2';
    perform public.tourney_ready(p_t, 'F2');
  elsif p_match in ('F1', 'F2') then
    perform public.tourney_finish(p_t, p_winner);
  else
    if m.win_to is not null then
      update public.tourney_matches set p1 = case when m.win_slot = 1 then p_winner else p1 end, p2 = case when m.win_slot = 2 then p_winner else p2 end
        where tourney = p_t and id = m.win_to;
      perform public.tourney_ready(p_t, m.win_to);
    end if;
    if m.lose_to is not null then
      update public.tourney_matches set p1 = case when m.lose_slot = 1 then l else p1 end, p2 = case when m.lose_slot = 2 then l else p2 end
        where tourney = p_t and id = m.lose_to;
      perform public.tourney_ready(p_t, m.lose_to);
    end if;
  end if;
  perform public.tourney_settle(p_t);                   -- a bye further along the bracket may be decided now
end $$;
revoke all on function public.tourney_result(uuid, text, uuid, boolean) from public, anon, authenticated;

create or replace function public.tourney_settle(p_t uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  m record;
  moved boolean;
  n int := 0;
begin
  if current_setting('motley.settling', true) = '1' then return; end if;
  perform set_config('motley.settling', '1', true);
  loop
    moved := false;
    for m in
      select x.* from public.tourney_matches x
      where x.tourney = p_t and x.winner is null and x.done_at is null and x.game is null and x.id <> 'F2'
        and (x.p1 is null or x.p2 is null)
        and not exists (select 1 from public.tourney_matches f where f.tourney = p_t and f.done_at is null
                          and (f.win_to = x.id or f.lose_to = x.id))
      order by x.day, x.id
    loop
      if m.p1 is not null or m.p2 is not null then
        perform public.tourney_result(p_t, m.id, coalesce(m.p1, m.p2), false); -- its own settle call returns at once
      else
        update public.tourney_matches set done_at = now() where tourney = p_t and id = m.id;
      end if;
      moved := true;
    end loop;
    n := n + 1;
    exit when not moved or n > 64;
  end loop;
  perform set_config('motley.settling', '0', true);
  if exists (select 1 from public.tourneys where id = p_t and status = 'live' and format in ('single', 'third')) then perform public.tourney_single_done(p_t); end if;
end $$;
revoke all on function public.tourney_settle(uuid) from public, anon, authenticated;

create or replace function public.tourney_start(p_t uuid, p_force boolean default false)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  t public.tourneys;
  n int;
  ord int[] := array[1];
  nxt int[];
  s int;
  d1 date;
begin
  select * into t from public.tourneys where id = p_t for update;
  if not found or t.status <> 'open' then return; end if;
  n := (select count(*) from public.tourney_entries where tourney = p_t);
  -- a yearly one that hardly anyone joined is called off; the Tavern Keeper says so (section 53)
  if t.annual is not null and n < 4 and p_force then
    update public.tourneys set status = 'off', ended_at = now() where id = p_t;
    perform public.tourney_say(p_t, 'off');
    return;
  end if;
  if t.hosted and n < 4 and p_force then update public.tourneys set status = 'off', ended_at = now() where id = p_t; return; end if;  -- a player's needs 4 too (section 61)
  if n < 2 or (n < t.size and not p_force) then return; end if;
  if t.hosted then                                      -- up to 32, in the smallest bracket that fits everyone who joined
    t.size := case when n <= 4 then 4 when n <= 8 then 8 when n <= 16 then 16 else 32 end;
    update public.tourneys set size = t.size, prizes = case when t.hourly_from is null then public.tourney_host_prizes(n) else prizes end where id = p_t;   -- a one-night one keeps the prizes it was posted with
  end if;
  if t.fit then
    t.size := case when n <= 16 then 16 when n <= 32 then 32 when n <= 64 then 64 else 128 end;
    update public.tourneys set size = t.size, fit = false where id = p_t;
  end if;
  -- seeds follow the leaderboard (most wins, then fewest losses); players with no ranked games come after, in random order
  update public.tourney_entries e set seed = s.rn
    from (select x.user_id, row_number() over (
            order by (coalesce(lb.wins, 0) + coalesce(lb.losses, 0) = 0), lb.wins desc nulls last, lb.losses asc nulls last, random()) as rn
          from public.tourney_entries x left join public.leaderboard lb on lb.id = x.user_id where x.tourney = p_t) s
    where e.tourney = p_t and e.user_id = s.user_id;
  perform public.tourney_build(p_t, t.size);
  -- the usual bracket order (1 v 16, 8 v 9, ...), so the empty places sit against the top seeds
  while array_length(ord, 1) < t.size loop
    nxt := '{}';
    foreach s in array ord loop nxt := nxt || s || (2 * array_length(ord, 1) + 1 - s); end loop;
    ord := nxt;
  end loop;
  update public.tourney_matches x set
      p1 = (select user_id from public.tourney_entries where tourney = p_t and seed = ord[2 * x.slot - 1]),
      p2 = (select user_id from public.tourney_entries where tourney = p_t and seed = ord[2 * x.slot])
    where x.tourney = p_t and x.bracket = 'W' and x.round = 1;
  d1 := case when t.daily then coalesce(t.start_day, (now() at time zone t.tz)::date + 1) end;
  update public.tourneys set status = 'live', started_at = now(), day1 = d1 where id = p_t;
  if t.daily then
    update public.tourney_matches x set
        opens_at = ((d1 + x.day - 1)::timestamp + make_interval(hours => t.open_hour)) at time zone t.tz,
        due_at = ((d1 + x.day - 1)::timestamp + make_interval(hours => t.close_hour)) at time zone t.tz
      where x.tourney = p_t;
  end if;
  if t.hourly_from is not null then                     -- a one-night one (section 64): a round an hour
    update public.tourney_matches x set
        opens_at = t.hourly_from + make_interval(hours => x.day - 1),
        due_at = t.hourly_from + make_interval(hours => x.day)
      where x.tourney = p_t;
  end if;
  if t.host is not null and (not t.hosted or n >= 8) then   -- 5 coins to the host (section 16); a player's own tournament needs 8 players for it
    begin perform public.coin_give(t.host, 5, 'host', p_t::text); exception when others then null; end;
  end if;
  for s in select slot from public.tourney_matches where tourney = p_t and bracket = 'W' and round = 1 order by slot loop
    perform public.tourney_ready(p_t, 'W1-' || s);
  end loop;
  perform public.tourney_settle(p_t);                   -- byes go through
end $$;
revoke all on function public.tourney_start(uuid, boolean) from public, anon, authenticated;

create or replace function public.tourney_due_starts()
returns void
language plpgsql security definer set search_path = public
as $$
declare r record;
begin
  for r in select id from public.tourneys where status = 'open' and start_day is not null and hourly_from is null
             and now() >= (start_day::timestamp at time zone tz) loop
    perform public.tourney_start(r.id, true);
  end loop;
  for r in select id from public.tourneys where status = 'open' and hourly_from is not null and now() >= hourly_from loop   -- a one-night one starts on its hour
    perform public.tourney_start(r.id, true);
  end loop;
end $$;
revoke all on function public.tourney_due_starts() from public, anon, authenticated;

create or replace function public.tourney_join(p_slug text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text;
  t public.tourneys;
  n int;
begin
  if me is null then raise exception 'Sign in to join the tournament.'; end if;
  select username into nm from public.profiles where id = me;
  if nm is null then raise exception 'Pick a username first.'; end if;
  select * into t from public.tourneys where slug = p_slug for update;
  if not found then raise exception 'That tournament is not here.'; end if;
  if exists (select 1 from public.tourney_entries where tourney = t.id and user_id = me) then return t.status; end if;
  if t.status = 'open' and t.start_day is not null and t.hourly_from is null and now() >= (t.start_day::timestamp at time zone t.tz) then
    raise exception 'Joining has closed. The tournament starts today.';
  end if;
  if t.status = 'open' and t.hourly_from is not null and now() >= t.hourly_from then raise exception 'Joining has closed. The tournament is starting.'; end if;
  if t.hosted and t.status = 'off' then raise exception 'That tournament was called off.'; end if;
  if t.status <> 'open' then raise exception 'The tournament has already started.'; end if;
  select count(*) into n from public.tourney_entries where tourney = t.id;
  if n >= t.size then raise exception 'The tournament is full.'; end if;
  if t.hosted then perform public.tourney_entry_check(t, me); end if;   -- who may enter (section 61)
  insert into public.tourney_entries (tourney, user_id, username) values (t.id, me, nm);
  if n + 1 >= t.size and t.hourly_from is null then perform public.tourney_start(t.id); return 'live'; end if;   -- a one-night one waits for its hour
  return 'open';
end $$;
revoke all on function public.tourney_join(text) from public, anon;
grant execute on function public.tourney_join(text) to authenticated;

create or replace function public.tourney_sweep()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  x record;
  g public.games;
  w smallint;
  nm text;
  msg text;
  why jsonb;
  hr text;                                              -- the deadline in words: 'midnight', '10 PM'
  s0 int; s1 int;
  ms0 float8; ms1 float8; cut float8; clk jsonb;
  n int := 0; pass int;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('tourney_sweep', 0)) then return 0; end if;
  perform set_config('motley.sweep', '1', true);      -- lets games_touch close a match after its midnight
  perform public.tourney_due_starts();
  -- a one-night tournament (section 64): 15 minutes into a round, a game still on turn 0 is over. The player it is waiting on did not
  -- show and loses; waiting on both, or never opened, the higher seed advances.
  for x in
    select m.tourney, m.id, m.game, m.opens_at, t.tz from public.tourney_matches m join public.tourneys t on t.id = m.tourney
    where t.status = 'live' and t.hourly_from is not null and m.winner is null and m.game is not null
      and m.opens_at + interval '15 minutes' <= now() and m.due_at > now()
    order by m.opens_at, m.id
  loop
    select * into g from public.games where id = x.game for update;
    if not found or g.status = 'over' or coalesce(g.turn_no, 0) > 0 then continue; end if;
    s0 := (select seed from public.tourney_entries where tourney = x.tourney and user_id = g.host);
    s1 := (select seed from public.tourney_entries where tourney = x.tourney and user_id = g.guest);
    hr := to_char((x.opens_at + interval '15 minutes') at time zone x.tz, 'FMHH12:MI AM');
    if g.state is not null and g.waiting_on in (0, 1) then
      w := 1 - g.waiting_on;
      why := jsonb_build_object('by', 'noshow', 'at', hr);
      msg := hr || ': ' || case w when 0 then g.guest_name else g.host_name end || ' had not made a move, so ' || case w when 0 then g.host_name else g.guest_name end || ' advances.';
    else
      w := case when coalesce(s0, 99) <= coalesce(s1, 99) then 0 else 1 end;
      why := jsonb_build_object('by', 'noshows', 'at', hr);
      msg := hr || ': neither player had made a move, so ' || case w when 0 then g.host_name else g.guest_name end || ' advances as the higher seed.';
    end if;
    perform public.tourney_result(x.tourney, x.id, case w when 0 then g.host else g.guest end, true);
    update public.games set status = 'over', winner = w, waiting_on = null, ver = ver + 1,
        state = case when state is null then null else
          state || jsonb_build_object('phase', 'over', 'winner', w, 'forfeit', false, 'timeout', true, 'pending', '[]'::jsonb,
            'log', coalesce(state->'log', '[]'::jsonb) || to_jsonb(msg), 'midnight', why) end
      where id = g.id;
    n := n + 1;
  end loop;
  loop
    pass := 0;
    for x in
      select m.tourney, m.id, m.game, m.p1, m.p2, m.due_at, t.daily, t.tz from public.tourney_matches m join public.tourneys t on t.id = m.tourney
      where t.status = 'live' and m.winner is null and m.game is not null
        and coalesce(m.due_at, m.ready_at + make_interval(hours => t.match_hours)) < now()
      order by coalesce(m.due_at, m.ready_at), m.id
    loop
      select * into g from public.games where id = x.game for update;
      if not found or g.status = 'over' then continue; end if;
      s0 := (select seed from public.tourney_entries where tourney = x.tourney and user_id = g.host);
      s1 := (select seed from public.tourney_entries where tourney = x.tourney and user_id = g.guest);
      why := null;
      if x.daily then
        -- closing time on a daily tournament. The result is kept in the game as state.midnight, whatever the hour
        hr := public.tourney_hour(x.due_at, x.tz);
        clk := g.state->'clock';
        if g.state is not null and g.waiting_on in (0, 1) and g.updated_at < x.due_at - interval '10 minutes' then
          w := 1 - g.waiting_on;
          why := jsonb_build_object('by', 'stall', 'at', hr);
          msg := overlay(hr placing upper(left(hr, 1)) from 1 for 1) || ': the game was waiting on ' || case w when 0 then g.guest_name else g.host_name end || ', who loses.';
        else
          ms0 := 0; ms1 := 0;
          if clk is not null and jsonb_typeof(clk->'ms') = 'array' then
            cut := extract(epoch from x.due_at) * 1000;           -- a running clock counts up to the deadline, no further
            ms0 := coalesce((clk->'ms'->>0)::float8, 0); ms1 := coalesce((clk->'ms'->>1)::float8, 0);
            if (clk->>'who') = '0' then ms0 := ms0 + greatest(0, cut - coalesce((clk->>'at')::float8, cut)); end if;
            if (clk->>'who') = '1' then ms1 := ms1 + greatest(0, cut - coalesce((clk->>'at')::float8, cut)); end if;
          end if;
          if g.state is not null and round(ms0 / 1000) <> round(ms1 / 1000) then
            w := case when ms0 < ms1 then 0 else 1 end;
            why := jsonb_build_object('by', 'clock', 'at', hr, 'n', jsonb_build_array(round(ms0), round(ms1)));
            msg := overlay(hr placing upper(left(hr, 1)) from 1 for 1) || ': ' || case w when 0 then g.host_name else g.guest_name end || ' wins with less time on the clock.';
          else
            w := case when coalesce(s0, 99) <= coalesce(s1, 99) then 0 else 1 end;
            why := jsonb_build_object('by', 'seed', 'at', hr);
            msg := overlay(hr placing upper(left(hr, 1)) from 1 for 1) || ': ' || case w when 0 then g.host_name else g.guest_name end || ' advances as the higher seed.';
          end if;
        end if;
      else
        -- the player the game is waiting on loses; waiting on both (or on nobody), the lower seed loses
        w := case g.waiting_on when 0 then 1 when 1 then 0
             else (case when s0 <= s1 then 0 else 1 end) end;
        nm := case w when 0 then g.guest_name else g.host_name end;
        msg := nm || ' ran out of time and forfeits.';
      end if;
      -- recorded here, before the game is closed, so a game nobody ever opened (no state) still counts as a deadline forfeit
      perform public.tourney_result(x.tourney, x.id, case w when 0 then g.host else g.guest end, true);
      update public.games set status = 'over', winner = w, waiting_on = null, ver = ver + 1,
          state = case when state is null then null else
            state || jsonb_build_object('phase', 'over', 'winner', w, 'forfeit', why is null, 'timeout', true, 'pending', '[]'::jsonb,
              'log', coalesce(state->'log', '[]'::jsonb) || to_jsonb(msg))
              || case when why is null then '{}'::jsonb else jsonb_build_object('midnight', why) end end
        where id = g.id;
      n := n + 1; pass := pass + 1;
    end loop;
    exit when pass = 0;
  end loop;
  return n;
end $$;
revoke all on function public.tourney_sweep() from public;
grant execute on function public.tourney_sweep() to anon, authenticated;

create or replace function public.tourney_state(p_slug text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'id', t.id, 'slug', t.slug, 'name', t.name, 'size', t.size, 'status', t.status, 'match_hours', t.match_hours,
    'daily', t.daily, 'tz', t.tz, 'open_hour', t.open_hour, 'close_hour', t.close_hour, 'day1', coalesce(t.day1, t.start_day), 'start_day', t.start_day,
    'champion', t.champion, 'champion_name', (select username from public.profiles where id = t.champion),
    'started_at', t.started_at, 'ended_at', t.ended_at, 'now', now(), 'trophy', t.trophy, 'prizes', t.prizes, 'deck', t.deck, 'fit', t.fit, 'annual', t.annual,
    'host', t.host, 'host_name', (select username from public.profiles where id = t.host),
    'host_crest', (select crest from public.profiles where id = t.host),
    -- a player's hosted tournament (section 61). Only the host reads who it is for
    'hosted', t.hosted, 'format', t.format, 'teams', t.teams, 'cap', case when t.hosted and t.hourly_from is null then 32 else t.size end, 'hourly', t.hourly_from,
    'visibility', case when t.visibility = 'public' or t.host = auth.uid() then t.visibility else 'private' end,
    'can', t.hosted and t.status = 'open' and public.tourney_can(t.id, auth.uid()),
    'places', case when t.hosted and t.status = 'done' then public.tourney_names(t.id) end,
    'podium', coalesce((select jsonb_agg(jsonb_build_object('place', y.place, 'id', y.user_id, 'name', p.username) order by y.place)
                        from public.trophies y join public.profiles p on p.id = y.user_id where y.tourney = t.id), '[]'::jsonb),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', e.user_id, 'name', p.username, 'seed', e.seed) order by e.seed nulls last, e.joined_at)
                         from public.tourney_entries e join public.profiles p on p.id = e.user_id where e.tourney = t.id), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'b', m.bracket, 'r', m.round, 's', m.slot, 'p1', m.p1, 'p2', m.p2,
                           'w', m.winner, 'ff', m.forfeit, 'game', m.game, 'ready', m.ready_at, 'done', m.done_at,
                           'day', m.day, 'opens', m.opens_at, 'due', m.due_at,
                           'turn', g.turn_no, 'on', g.waiting_on) order by m.bracket, m.round, m.slot)
                         from public.tourney_matches m left join public.games g on g.id = m.game where m.tourney = t.id), '[]'::jsonb))
  from public.tourneys t where (t.slug = coalesce(p_slug, public.tourney_current()) or t.id::text = p_slug)   -- by its link name, or by its id (a tournament game knows only that)
    and (not t.hosted or public.feature_ok(auth.uid(), 'hosted_tournaments'));   -- section 61
$$;
revoke all on function public.tourney_state(text) from public;
grant execute on function public.tourney_state(text) to anon, authenticated;

create or replace function public.tourney_places(p_t uuid) returns uuid[]
language plpgsql stable security definer set search_path = public
as $$
declare t public.tourneys; lf text; a uuid; b uuid; c uuid; d uuid;
begin
  select * into t from public.tourneys where id = p_t;
  if not found or t.champion is null then return array[]::uuid[]; end if;
  if t.format in ('single', 'third') then
    select winner, loser into a, b from public.tourney_matches where tourney = p_t and id = 'F1';
    select winner, loser into c, d from public.tourney_matches where tourney = p_t and id = 'F3';
  else
    a := t.champion;
    select loser into b from public.tourney_matches where tourney = p_t and bracket = 'F' and winner = t.champion order by round desc limit 1;
    select id, loser into lf, c from public.tourney_matches where tourney = p_t and bracket = 'L' and win_to = 'F1';
    select loser into d from public.tourney_matches where tourney = p_t and bracket = 'L' and win_to = lf;
  end if;
  return array[a, b, c, d];
end $$;
revoke all on function public.tourney_places(uuid) from public, anon, authenticated;

create or replace function public.tourney_list() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(x.j order by x.ord, x.start_day, x.created_at desc), '[]'::jsonb) from (
    select t.start_day, t.created_at,
      case t.status when 'live' then 0 when 'open' then 1 else 2 end as ord,
      jsonb_build_object('id', t.id, 'slug', t.slug, 'name', t.name, 'status', t.status, 'format', t.format, 'teams', t.teams, 'deck', t.deck,
        'visibility', case when t.visibility = 'public' or t.host = auth.uid() then t.visibility else 'private' end, 'start_day', t.start_day, 'day1', t.day1, 'size', t.size, 'cap', case when t.hourly_from is null then 32 else t.size end, 'hourly', t.hourly_from,
        'host', t.host, 'host_name', h.username, 'host_crest', h.crest, 'created_at', t.created_at, 'ended_at', t.ended_at,
        'players', (select count(*) from public.tourney_entries e where e.tourney = t.id),
        'champion_name', (select username from public.profiles where id = t.champion),
        'joined', exists (select 1 from public.tourney_entries e where e.tourney = t.id and e.user_id = auth.uid()),
        'mine', t.host = auth.uid(),
        'invited', t.visibility <> 'public' and t.host <> auth.uid(),
        'can', t.status = 'open' and public.tourney_allowed(t, auth.uid()),
        'seen', s.seen_at is not null, 'dismissed', s.dismissed_at is not null,
        'next', (select jsonb_build_object('id', m.id, 'game', m.game, 'opens', m.opens_at, 'due', m.due_at, 'day', m.day) from public.tourney_matches m
                 where m.tourney = t.id and m.winner is null and m.done_at is null and auth.uid() in (m.p1, m.p2) order by m.day limit 1)) as j
    from public.tourneys t
    left join public.profiles h on h.id = t.host
    left join public.tourney_seen s on s.tourney = t.id and s.user_id = auth.uid()
    where t.hosted and auth.uid() is not null and public.feature_ok(auth.uid(), 'hosted_tournaments')
      and (t.status in ('open', 'live') or t.ended_at > now() - interval '30 days')
      and (t.visibility = 'public' or t.host = auth.uid() or public.tourney_allowed(t, auth.uid())
           or exists (select 1 from public.tourney_entries e where e.tourney = t.id and e.user_id = auth.uid()))
  ) x
$$;
revoke all on function public.tourney_list() from public, anon;
grant execute on function public.tourney_list() to authenticated;

create or replace function public.tourney_notice_due(p_now timestamptz default now())
returns table (tourney uuid, user_id uuid, kind text, ref text, email boolean, push boolean, data jsonb)
language sql stable security definer set search_path = public
as $$
  with t as (
    select x.*, (p_now at time zone x.tz)::date as today, extract(hour from p_now at time zone x.tz)::int as hr
    from public.tourneys x where x.hosted and (x.status in ('open', 'live') or p_now - x.ended_at < interval '2 days')
  ), due as (
    -- invite: a private one, to everyone the host's list lets in who hasn't joined or put it away
    select t.id as tourney, p.id as user_id, 'invite'::text as kind, ''::text as ref, true as push, jsonb_build_object('host', (select username from public.profiles where id = t.host)) as data
    from t join public.profiles p on p.id <> t.host
    where t.status = 'open' and (t.visibility <> 'public' or t.hourly_from is not null) and t.hr between 8 and 20 and p_now - t.created_at < interval '3 days'   -- a one-night one calls everyone who may enter
      and (t.hourly_from is null or (p_now < t.hourly_from and p_now >= t.hourly_from - interval '3 hours' and public.ranked_games(p.id) >= 1))   -- no sooner than 3 hours before: 5 PM for an 8 PM start
      and public.tourney_allowed((select y from public.tourneys y where y.id = t.id), p.id)
      and not exists (select 1 from public.tourney_entries e where e.tourney = t.id and e.user_id = p.id)
      and not exists (select 1 from public.tourney_seen s where s.tourney = t.id and s.user_id = p.id and s.dismissed_at is not null)
    union all
    -- eve: the evening before the start date, to everyone in it
    select t.id, e.user_id, 'eve', '', false, jsonb_build_object('players', (select count(*) from public.tourney_entries c where c.tourney = t.id))
    from t join public.tourney_entries e on e.tourney = t.id
    where t.status = 'open' and t.today = t.start_day - 1 and t.hr between 17 and 20
    union all
    -- match: the morning of each match day, once the match is ready
    select t.id, u.id, 'match', m.id, true, jsonb_build_object('foe', (select username from public.profiles where id = case when u.id = m.p1 then m.p2 else m.p1 end), 'game', m.game, 'match', m.id, 'close', t.close_hour, 'until', public.tourney_hour(m.due_at, t.tz))
    from t join public.tourney_matches m on m.tourney = t.id cross join lateral (values (m.p1), (m.p2)) u(id)
    where t.status = 'live' and (t.hr between 8 and 20 or t.hourly_from is not null) and m.p1 is not null and m.p2 is not null and m.winner is null and m.game is not null
      and m.opens_at <= p_now and m.due_at > p_now
    union all
    -- remind: 2 hours to go and the match has not started (nobody has made a move)
    select t.id, u.id, 'remind', m.id, true, jsonb_build_object('foe', (select username from public.profiles where id = case when u.id = m.p1 then m.p2 else m.p1 end), 'game', m.game, 'match', m.id, 'close', t.close_hour)
    from t join public.tourney_matches m on m.tourney = t.id join public.games g on g.id = m.game cross join lateral (values (m.p1), (m.p2)) u(id)
    where t.status = 'live' and t.hourly_from is null and m.winner is null and g.status = 'active' and g.state is null
      and m.due_at > p_now and m.due_at - p_now <= interval '2 hours' and m.opens_at <= p_now
    union all
    -- host: it has started
    select t.id, t.host, 'host', '', true, jsonb_build_object('players', (select count(*) from public.tourney_entries c where c.tourney = t.id), 'size', t.size)
    from t where t.status in ('live', 'done') and t.host is not null and t.hr between 8 and 20 and p_now - t.started_at < interval '1 day'
    union all
    -- won: the champion
    select t.id, t.champion, 'won', '', true, jsonb_build_object('coins', coalesce((t.prizes->>'1')::int, 0))
    from t where t.status = 'done' and t.champion is not null and (t.hr between 8 and 20 or t.hourly_from is not null)
    union all
    -- off: called off, to everyone who was in it
    select t.id, e.user_id, 'off', '', true, jsonb_build_object('players', (select count(*) from public.tourney_entries c where c.tourney = t.id))
    from t join public.tourney_entries e on e.tourney = t.id
    where t.status = 'off' and t.hr between 8 and 20
  )
  select d.tourney, d.user_id, d.kind, d.ref, p.emails, d.push,
    d.data || jsonb_build_object('name', p.username, 'title', x.name, 'slug', x.slug, 'start', x.start_day, 'teams', x.teams, 'deck', x.deck, 'format', x.format, 'hourly', x.hourly_from is not null,
      'from', case when x.hourly_from is not null then public.tourney_hour(x.hourly_from, x.tz) end)
  from due d join public.profiles p on p.id = d.user_id join public.tourneys x on x.id = d.tourney
  where public.feature_ok(d.user_id, 'hosted_tournaments') and not exists (select 1 from public.regulars r where r.id = d.user_id)
    and not exists (select 1 from public.tourney_notices s where s.tourney = d.tourney and s.user_id = d.user_id and s.kind = d.kind and s.ref = d.ref)
  order by d.kind, p.username
$$;
revoke all on function public.tourney_notice_due(timestamptz) from public, anon, authenticated;
grant execute on function public.tourney_notice_due(timestamptz) to service_role;

set check_function_bodies = on;

-- both jobs every minute, so a round ends and the next one is announced on the hour
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tourney-sweep';
    perform cron.schedule('tourney-sweep', '* * * * *', 'select public.tourney_sweep()');
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tourney-notice';
    perform cron.schedule('tourney-notice', '* * * * *', $job$
      select net.http_post(url := 'https://pbjmprzfpukeofqjqpqp.supabase.co/functions/v1/tourney-notice', body := '{}'::jsonb)
      where exists (select 1 from public.tourney_notice_due()) $job$);
  end if;
end $$;

-- 64. The New Year's Eve Tournament: one night, a round an hour (Ruston, Dec 31, 2026) -----------------------------------------
-- A hosted tournament (section 61) the game posts itself, with two things of its own:
--   hourly_from  round 1 starts then (8 PM Central on Dec 31), and each round after it an hour later. Up to 8 play, Pick 3.
--                Joining closes when round 1 starts; the bracket is drawn then (4 or 8 places, byes to the top seeds; under 4, called off).
--   format 'third'  a consolation bracket (tourney_build, section 10). Lose once and you drop to it, where the best you can do is third.
--                The two unbeaten players meet in the final. With 8: 8 PM round 1, 9 PM semifinals and consolation round 1,
--                10 PM consolation round 2 (the finalists rest), 11 PM the final and the match for third.
-- No-shows (tourney_sweep): 15 minutes into a round, a game still on turn 0 ends, against the player it is waiting on. At the top of the
-- next hour an unfinished game is decided like any daily match: waiting on you 10 minutes or more, you lose; else less time on the clock wins.
-- The sweep and the notices run every minute now. Everyone who may enter is called once by push and email (the 'invite' notice), each
-- round's players are told when it opens, and the champion when it is over. The call goes out no sooner than 3 hours before the start (5 PM).
-- Prizes: 25, 15 and 10 coins (Claude's pick), and the trophy 'toast' (Ruston, 4:43pm): two champagne glasses clinking, in gold, silver and
-- bronze for first, second and third (tourney_trophies; TROPHIES in app.js; tools/make-trophies.py).
-- The host is the first admin, so the page has a name on it. To call it off: update public.tourneys set status = 'off', ended_at = now() where slug = 'nye-2026';
insert into public.tourneys (slug, name, size, match_hours, daily, tz, open_hour, close_hour, start_day, hourly_from, trophy, host, hosted, format, teams, visibility, deck, prizes)
select 'nye-2026', 'New Year''s Eve Tournament', 8, 1, true, 'America/Chicago', 20, 24, '2026-12-31', '2027-01-01T02:00:00Z'::timestamptz, 'toast',
  (select a.user_id from public.chat_admins a join public.profiles p on p.id = a.user_id order by p.created_at limit 1),
  true, 'third', 'pick3', 'public', 'classic', '{"1": 25, "2": 15, "3": 10}'::jsonb
where now() < '2027-01-01T02:00:00Z'::timestamptz
on conflict (slug) do nothing;
update public.tourneys set trophy = 'toast' where slug = 'nye-2026' and trophy is null;
