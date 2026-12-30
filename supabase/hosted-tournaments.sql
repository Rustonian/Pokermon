-- Player-hosted tournaments (Dec 30, 2026): sections 7, 10, 27, 29, 31 and 61 of schema.sql, only what changed. Safe to run twice.
-- Run it on the live database (build 438) just before the site goes live. Made with tools/schema-diff.py origin/main.
-- false on a match of a player-hosted tournament (section 61): it is dealt like any game with that deck. The yearly tournaments (true) wear their Christmas
-- or summer clothes whatever the date. Set by tourney_ready; players cannot write it.
alter table public.games add column if not exists tskin boolean not null default true;

-- every save must move the version up by exactly one. An open challenge (section 8) can only
-- turn into a game, and only the challenged player can make that happen.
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

alter table public.tourneys drop constraint if exists tourneys_deck_check;

alter table public.tourneys add constraint tourneys_deck_check check (deck in ('classic', 'space', 'motley'));

-- Player-hosted tournaments (section 61): any player with a ranked game hosts one, free to enter.
--   hosted      true for a player's tournament (false for the house ones, like the Christmas Tournament)
--   format      'double' elimination (the usual) or 'single': one loss and you are out, with a match for third place
--   teams       the game mode of every match: 'random' (Classic), 'pick3' (Pick 3) or 'wild' (Hearts are wild)
--   deck        any deck the host owns (above). Whoever enters plays it, owner or not
--   visibility  'public' (anyone with a ranked game), or invite only: 'friends', 'foes' or 'both', from the host's friends and foes
--               (section 20). Which of the three is the host's secret, as a foe never learns they are one: players can't read a hosted
--               row directly (the policy below), and tourney_state and tourney_list tell everyone else only 'private'.
--   Called off (by the host, or fewer than 4 joined): status 'off'.
alter table public.tourneys add column if not exists hosted boolean not null default false;

alter table public.tourneys add column if not exists format text not null default 'double';

alter table public.tourneys add column if not exists teams text not null default 'random';

alter table public.tourneys add column if not exists visibility text not null default 'public';

alter table public.tourneys drop constraint if exists tourneys_format_check;

alter table public.tourneys drop constraint if exists tourneys_format_check;

alter table public.tourneys add constraint tourneys_format_check check (format in ('double', 'single'));

alter table public.tourneys drop constraint if exists tourneys_teams_check;

alter table public.tourneys drop constraint if exists tourneys_teams_check;

alter table public.tourneys add constraint tourneys_teams_check check (teams in ('random', 'pick3', 'wild'));

alter table public.tourneys drop constraint if exists tourneys_visibility_check;

alter table public.tourneys drop constraint if exists tourneys_visibility_check;

alter table public.tourneys add constraint tourneys_visibility_check check (visibility in ('public', 'friends', 'foes', 'both'));

create index if not exists tourneys_host on public.tourneys (host) where hosted;

drop policy if exists "tournaments are public" on public.tourneys;

create policy "tournaments are public" on public.tourneys for select using (not hosted);

-- no insert/update/delete policies: only the functions below change a tournament

-- lay out every match of the bracket for a tournament of n players (n a power of two, 4 or more)
-- Double elimination: W rounds 1..k, L rounds 1..2(k-1), F1 and F2. Single elimination (format 'single'): W rounds 1..k-1,
-- then the final F1 and, on the same day, F3: the two semifinal losers play for third place. Nobody plays twice in one day.
create or replace function public.tourney_build(p_t uuid, n int)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  k int := round(log(2::numeric, n::numeric))::int;
  r int; q int; i int; m int;
  single boolean := coalesce((select format = 'single' from public.tourneys where id = p_t), false);
begin
  delete from public.tourney_matches where tourney = p_t;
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

-- both players of a match are known: create its saved game, already seated (p1 hosts)
create or replace function public.tourney_ready(p_t uuid, p_match text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  m public.tourney_matches;
  gid uuid;
begin
  select * into m from public.tourney_matches where tourney = p_t and id = p_match for update;
  if not found or m.p1 is null or m.p2 is null or m.game is not null or m.winner is not null then return; end if;
  insert into public.games (code, host, guest, host_name, guest_name, teams, status, waiting_on, tourney, tmatch, deck, tskin)
  select (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
          m.p1, m.p2,
          (select username from public.profiles where id = m.p1), (select username from public.profiles where id = m.p2),
          t.teams, 'active', 2, p_t, p_match, t.deck, not t.hosted
  from public.tourneys t where t.id = p_t
  returning id into gid;
  update public.tourney_matches set game = gid, ready_at = now() where tourney = p_t and id = p_match;
end $$;

-- a tournament is over: crown the champion, hand out trophies and prizes (a player-hosted one has neither)
create or replace function public.tourney_finish(p_t uuid, p_champion uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare t public.tourneys;
begin
  update public.tourneys set status = 'done', champion = p_champion, ended_at = now() where id = p_t and status = 'live' returning * into t;
  if not found then return; end if;
  perform public.tourney_trophies(p_t);
  begin perform public.tourney_prizes(p_t); exception when others then null; end; -- coins by place (section 16)
end $$;

revoke all on function public.tourney_finish(uuid, uuid) from public, anon, authenticated;

-- a match has a winner: move both players on through the bracket
create or replace function public.tourney_result(p_t uuid, p_match text, p_winner uuid, p_forfeit boolean default false)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  m public.tourney_matches;
  single boolean := coalesce((select format = 'single' from public.tourneys where id = p_t), false);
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

-- single elimination: once the final and the match for third are both settled, the final's winner is champion
create or replace function public.tourney_single_done(p_t uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare champ uuid;
begin
  if exists (select 1 from public.tourney_matches where tourney = p_t and id in ('F1', 'F3') and done_at is null) then return; end if;
  select winner into champ from public.tourney_matches where tourney = p_t and id = 'F1';
  if champ is not null then perform public.tourney_finish(p_t, champ); end if;
end $$;

revoke all on function public.tourney_single_done(uuid) from public, anon, authenticated;

-- Byes. A slot of a match is settled once every match that feeds it is finished (round 1 slots always are). A match
-- with both slots settled and only one player is a bye: that player goes through (no game, not a forfeit). With
-- nobody at all it is an empty match: marked done, sending nobody on. Repeats until nothing changes.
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
  if exists (select 1 from public.tourneys where id = p_t and status = 'live' and format = 'single') then perform public.tourney_single_done(p_t); end if;
end $$;

-- p_force: start with fewer than size players (a set start date has come); empty places are byes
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
    update public.tourneys set size = t.size where id = p_t;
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
  if t.host is not null and (not t.hosted or n >= 8) then   -- 5 coins to the host (section 16); a player's own tournament needs 8 players for it
    begin perform public.coin_give(t.host, 5, 'host', p_t::text); exception when others then null; end;
  end if;
  for s in select slot from public.tourney_matches where tourney = p_t and bracket = 'W' and round = 1 order by slot loop
    perform public.tourney_ready(p_t, 'W1-' || s);
  end loop;
  perform public.tourney_settle(p_t);                   -- byes go through
end $$;

-- join an open tournament; the bracket starts the moment the last place is taken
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
  if t.status = 'open' and t.start_day is not null and now() >= (t.start_day::timestamp at time zone t.tz) then
    raise exception 'Joining has closed. The tournament starts today.';
  end if;
  if t.hosted and t.status = 'off' then raise exception 'That tournament was called off.'; end if;
  if t.status <> 'open' then raise exception 'The tournament has already started.'; end if;
  select count(*) into n from public.tourney_entries where tourney = t.id;
  if n >= t.size then raise exception 'The tournament is full.'; end if;
  if t.hosted then perform public.tourney_entry_check(t, me); end if;   -- who may enter (section 61)
  insert into public.tourney_entries (tourney, user_id, username) values (t.id, me, nm);
  if n + 1 >= t.size then perform public.tourney_start(t.id); return 'live'; end if;
  return 'open';
end $$;

-- for tourney_state, which is read before section 61 exists: may this player enter, and who placed
create or replace function public.tourney_can(p_t uuid, p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public
as $$ begin return coalesce((select public.tourney_allowed(t, p_user) from public.tourneys t where t.id = p_t), false); end $$;

revoke all on function public.tourney_can(uuid, uuid) from public, anon, authenticated;

create or replace function public.tourney_names(p_t uuid) returns jsonb
language plpgsql stable security definer set search_path = public
as $$ begin return coalesce((select jsonb_agg(jsonb_build_object('place', x.n, 'id', p.id, 'name', p.username) order by x.n)
  from unnest(public.tourney_places(p_t)) with ordinality x(id, n) join public.profiles p on p.id = x.id where x.n <= 3), '[]'::jsonb); end $$;

revoke all on function public.tourney_names(uuid) from public, anon, authenticated;

-- everything the tournament page shows, in one call. p_slug null: the current one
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
    'hosted', t.hosted, 'format', t.format, 'teams', t.teams, 'cap', case when t.hosted then 32 else t.size end,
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

-- every email due at p_now that has not been sent
create or replace function public.tourney_mail_due(p_now timestamptz default now())
returns table (tourney uuid, user_id uuid, kind text, ref text, data jsonb)
language sql stable security definer set search_path = public
as $$
  with t as (
    select x.*, (p_now at time zone x.tz)::date as today, extract(hour from p_now at time zone x.tz)::int as hr
    from public.tourneys x where x.daily and x.day1 is not null and x.status in ('live', 'done') and not x.hosted   -- hosted ones: section 61
  ), open as (select * from t where hr >= open_hour and hr < 21),
  mine as (   -- each player's match today, if it can be played now
    select m.tourney, u.id as user_id, m.id, m.bracket, m.round, m.game, u.id = m.p1 as first,
      (select username from public.profiles where id = case when u.id = m.p1 then m.p2 else m.p1 end) as foe
    from public.tourney_matches m cross join lateral (values (m.p1), (m.p2)) u(id)
    where m.p1 is not null and m.p2 is not null and m.winner is null and m.game is not null and m.opens_at <= p_now and m.due_at > p_now
  ), due as (
    select x.id as tourney, p.id as user_id, 'open'::text as kind, ''::text as ref, '{}'::jsonb as data
    from public.tourneys x cross join public.profiles p
    where x.daily and x.annual is not null and x.status = 'open' and x.start_day is not null and p_now < (x.start_day::timestamp at time zone x.tz)
      and extract(hour from p_now at time zone x.tz) between x.open_hour and 20
      and not exists (select 1 from public.tourney_entries e where e.tourney = x.id and e.user_id = p.id)
    union all
    select t.id as tourney, e.user_id, 'start'::text as kind, ''::text as ref,
      jsonb_build_object('foe', mine.foe, 'game', mine.game, 'seed', e.seed, 'players', (select count(*) from public.tourney_entries c where c.tourney = t.id),
        'next', (select min(m.day) from public.tourney_matches m where m.tourney = t.id and m.winner is null and m.done_at is null and e.user_id in (m.p1, m.p2))) as data
    from open t join public.tourney_entries e on e.tourney = t.id left join mine on mine.tourney = t.id and mine.user_id = e.user_id
    where t.status = 'live' and t.today = t.day1
      and (mine.foe is not null or exists (select 1 from public.tourney_matches b   -- a match today, or a true bye; nothing if today's match is already over
        where b.tourney = t.id and b.bracket = 'W' and b.round = 1 and e.user_id in (b.p1, b.p2) and (b.p1 is null or b.p2 is null)))
    union all
    select t.id, mine.user_id, 'match', mine.id, jsonb_build_object('foe', mine.foe, 'game', mine.game, 'bracket', mine.bracket, 'round', mine.round, 'first', mine.first)
    from open t join mine on mine.tourney = t.id
    where t.status = 'live' and t.today > t.day1
    union all
    select t.id, m.loser, 'out', '', jsonb_build_object('foe', (select username from public.profiles where id = m.winner))
    from open t join public.tourney_matches m on m.tourney = t.id
    where m.bracket = 'L' and m.loser is not null and m.win_to <> 'F1' and (m.done_at at time zone t.tz) < t.today and p_now - m.done_at < interval '2 days'
    union all
    select t.id, y.user_id, 'trophy', '', jsonb_build_object('place', y.place, 'coins', coalesce((t.prizes->>y.place::text)::int, 0))
    from open t join public.trophies y on y.tourney = t.id
    where t.status = 'done' and p_now - t.ended_at < interval '2 days'
  )
  select d.tourney, d.user_id, d.kind, d.ref, d.data || jsonb_build_object('name', p.username, 'title', x.name, 'day1', coalesce(x.day1, x.start_day), 'close', x.close_hour, 'look', x.trophy, 'spots', x.size)
  from due d join public.profiles p on p.id = d.user_id join public.tourneys x on x.id = d.tourney
  where p.emails and not exists (select 1 from public.regulars r where r.id = d.user_id)
    and not exists (select 1 from public.tourney_mails s where s.tourney = d.tourney and s.user_id = d.user_id and s.kind = d.kind and s.ref = d.ref)
  order by d.kind, p.username
$$;

-- 29. Watching tournament matches (Dec 15) ------------------------------------------
-- Anyone who can see the bracket can tap a match and read its board and game log. A match's saved game holds both
-- hands, the decks and any hidden Booby Trap, and only its two players can read that row, so this hands out a picked
-- copy instead: what both players can already see, and nothing else. Hands and Activity cards are only counted (a set
-- trap still counts as one in hand, as it does for the opponent), lines private to one player (they start with
-- chr(1)) and old chat lines are left out, and nobody's opening Arena pick shows until both have picked.
create or replace function public.tourney_watch(p_slug text, p_match text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'now', now(), 'status', g.status, 'on', g.waiting_on, 'winner', g.winner, 'moved', g.updated_at,
    'host', g.host, 'guest', g.guest,
    'game', case when g.state is null or jsonb_typeof(g.state->'players') is distinct from 'array' then null else
      jsonb_build_object(
        'phase', g.state->'phase', 'turn', g.state->'turn', 'turnNo', g.state->'turnNo', 'xmas', g.state->'xmas', 'space', g.state->'space', 'summer', g.state->'summer',
        'winner', g.state->'winner', 'forfeit', g.state->'forfeit', 'midnight', g.state->'midnight', 'limit', g.state->'limit',
        'clock', g.state->'clock', 'rage', g.state->'t'->'rage',
        'players', (select jsonb_agg(jsonb_build_object(
            'name', p.v->'name', 'ko', coalesce(p.v->'ko', '[]'::jsonb),
            'arena', case when g.state->>'phase' = 'setup' then null else p.v->'arena' end,
            'bench', case when g.state->>'phase' = 'setup' then (select coalesce(jsonb_agg(k order by k), '[]'::jsonb) from jsonb_object_keys(p.v->'chars') k) else p.v->'bench' end,
            'hand', jsonb_array_length(coalesce(p.v->'hand', '[]'::jsonb)),
            'acts', jsonb_array_length(coalesce(p.v->'acts', '[]'::jsonb)) + jsonb_array_length(coalesce(p.v->'traps', '[]'::jsonb)),
            'chars', (select coalesce(jsonb_object_agg(c.key, c.value #- '{status,trap}'), '{}'::jsonb) from jsonb_each(p.v->'chars') c)) order by p.n)
          from jsonb_array_elements(g.state->'players') with ordinality p(v, n)),
        'log', (select coalesce(jsonb_agg(l.v order by l.n), '[]'::jsonb) from jsonb_array_elements_text(coalesce(g.state->'log', '[]'::jsonb)) with ordinality l(v, n)
          where left(l.v, 1) not in (chr(1), chr(128172)))) end)
  from public.tourneys t join public.tourney_matches m on m.tourney = t.id join public.games g on g.id = m.game
  where t.slug = p_slug and m.id = p_match and (not t.hosted or public.feature_ok(auth.uid(), 'hosted_tournaments'));
$$;

-- post what is due. A day more than 12 hours gone is left alone, and so is a day nobody played (an unneeded deciding final)
create or replace function public.tourney_recap()
returns int
language plpgsql security definer set search_path = public as $$
declare x record; n int := 0;
begin
  for x in
    select m.tourney, m.day from public.tourney_matches m join public.tourneys t on t.id = m.tourney
    where t.daily and t.day1 is not null and m.day is not null and not t.hosted   -- nobody is told about a player's own tournament in the Tavern (section 61)
      and not exists (select 1 from public.tourney_recaps r where r.tourney = m.tourney and r.day = m.day)
    group by m.tourney, m.day
    having max(m.due_at) <= now() and max(m.due_at) > now() - interval '12 hours'
      and bool_or(m.winner is not null and m.p1 is not null and m.p2 is not null)
      and not bool_or(m.winner is null and m.p1 is not null and m.p2 is not null)
    order by m.tourney, m.day
  loop
    insert into public.tourney_recaps (tourney, day) values (x.tourney, x.day) on conflict do nothing;
    if not found then continue; end if;
    insert into public.tavern (kind, name, data) values ('keeper', 'Tavern Keeper', public.tourney_recap_data(x.tourney, x.day));
    n := n + 1;
  end loop;
  return n;
end $$;

-- 61. Player-hosted tournaments (built Dec 20, 2026; free to enter since Dec 30) --------------------------
--   Any player with a ranked game hosts one with tourney_host(), one at a time: a name (word filter), the game mode, a deck they own,
--     single or double elimination, a start date 2 to 30 days out, and who may enter: anyone with a ranked game (public), or
--     their friends, their foes, or both. Which of those three it is stays the host's secret; everyone else reads "invite only".
--   Free. No pot, no trophies, not ranked. The host gets the usual 5 coins (section 16) when 8 or more play.
--   Played like the yearly ones (section 10): one match a day, 8 AM to 10 PM Central, decided at 10 PM if unfinished.
--   Up to 32. Joining closes at midnight before the start date, and the bracket is drawn then at the smallest size that fits
--     (4, 8, 16 or 32), byes to the top seeds. Fewer than 4: called off. A player can be in 2 of them at once.
--   Announced by a box on the Games tab, which can be put away (tourney_seen), never in the Tavern (Ruston, Dec 30). The app: Play > Tournaments.
--   Notices, by email and push: tourney_notice_due() lists what is due and the Edge Function tourney-notice sends it (every 10 min).
--   The feature 'hosted_tournaments' decides who sees any of it: closed, only testers. Everything below checks it. To open it:
--     update public.features set open = true where name = 'hosted_tournaments';
insert into public.features (name, note) values ('hosted_tournaments', 'Players host their own tournaments (section 61)') on conflict (name) do nothing;

-- may p_user enter t? Hosted only. 'public': any ranked player. 'friends' / 'foes' / 'both': connected to the host (section 20)
-- with the host's own label for them (no label counts as a friend). The host may always enter their own.
create or replace function public.tourney_allowed(t public.tourneys, p_user uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select t.hosted and public.feature_ok(p_user, 'hosted_tournaments') and not exists (select 1 from public.regulars r where r.id = p_user)
    and (p_user = t.host or t.visibility = 'public' or exists (
      select 1 from public.friends f
      where f.accepted and (f.a, f.b) = (least(t.host, p_user), greatest(t.host, p_user))
        and case t.visibility when 'both' then true
              when 'foes' then (case when f.a = t.host then f.a_kind else f.b_kind end) = 'foe'
              else coalesce(case when f.a = t.host then f.a_kind else f.b_kind end, 'friend') = 'friend' end))
$$;

revoke all on function public.tourney_allowed(public.tourneys, uuid) from public, anon, authenticated;

-- every check for joining a hosted tournament, with the reason when not.
create or replace function public.tourney_entry_check(t public.tourneys, p_user uuid) returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.feature_ok(p_user, 'hosted_tournaments') then raise exception 'That tournament is not here.'; end if;
  if not public.tourney_allowed(t, p_user) then raise exception 'This tournament is invite only.'; end if;   -- never says which list: foes are a secret
  if public.ranked_games(p_user) < 1 then raise exception 'Play a ranked game first. Then thou art ready for a tournament.'; end if;
  if (select count(*) from public.tourney_entries e join public.tourneys x on x.id = e.tourney
      where e.user_id = p_user and x.hosted and x.status in ('open', 'live') and x.id <> t.id) >= 2 then
    raise exception 'You are already in 2 tournaments. Finish one first.';
  end if;
end $$;

revoke all on function public.tourney_entry_check(public.tourneys, uuid) from public, anon, authenticated;

-- 1st to 4th of a finished tournament (null where nobody holds that place, like a bye)
create or replace function public.tourney_places(p_t uuid) returns uuid[]
language plpgsql stable security definer set search_path = public
as $$
declare t public.tourneys; lf text; a uuid; b uuid; c uuid; d uuid;
begin
  select * into t from public.tourneys where id = p_t;
  if not found or t.champion is null then return array[]::uuid[]; end if;
  if t.format = 'single' then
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

-- host one. Returns its slug. p_enter: the host joins it right away.
drop function if exists public.tourney_host(text, text, text, int, date, text, boolean);

-- before it knew decks
drop function if exists public.tourney_host(text, text, text, int, date, text, boolean, text);

-- with an entry fee
create or replace function public.tourney_host(p_name text, p_teams text, p_format text, p_start date, p_visibility text, p_enter boolean default true, p_deck text default 'classic')
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  today date := (now() at time zone 'America/Chicago')::date;
  sl text; tid uuid;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'Sign in to host a tournament.'; end if;
  if not public.feature_ok(me, 'hosted_tournaments') then raise exception 'Hosting tournaments is not open yet.'; end if;
  if public.ranked_games(me) < 1 then raise exception 'Play a ranked game first. Then thou mayest host.'; end if;
  if exists (select 1 from public.regulars r where r.id = me) then raise exception 'The Regulars do not host.'; end if;
  if char_length(nm) < 3 or char_length(nm) > 40 then raise exception 'Give it a name of 3 to 40 letters.'; end if;
  if public.chat_filter(nm) <> nm then raise exception 'Pick another name. A word in that one is on the word filter.'; end if;
  if p_teams not in ('random', 'pick3', 'wild') then raise exception 'Pick a game mode.'; end if;
  perform public.deck_check(me, p_deck); -- the host has to own the deck
  if p_format not in ('double', 'single') then raise exception 'Pick single or double elimination.'; end if;
  if p_visibility not in ('public', 'friends', 'foes', 'both') then raise exception 'Pick who may enter.'; end if;
  if p_start is null or p_start < today + 2 or p_start > today + 30 then raise exception 'The start date must be 2 to 30 days from today.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('host:' || me::text, 0));
  if exists (select 1 from public.tourneys where host = me and hosted and status in ('open', 'live')) then
    raise exception 'You are already hosting a tournament. One at a time.';
  end if;
  sl := 'h-' || substr(md5(gen_random_uuid()::text), 1, 8);
  insert into public.tourneys (slug, name, size, match_hours, daily, tz, open_hour, close_hour, start_day, host, hosted, format, teams, visibility, deck)
  values (sl, nm, 32, 24, true, 'America/Chicago', 8, 22, p_start, me, true, p_format, p_teams, p_visibility, p_deck)
  returning id into tid;
  insert into public.tourney_seen (user_id, tourney, seen_at) values (me, tid, now()) on conflict do nothing;
  if p_enter then perform public.tourney_join(sl); end if;
  return sl;
end $$;

revoke all on function public.tourney_host(text, text, text, date, text, boolean, text) from public, anon;

grant execute on function public.tourney_host(text, text, text, date, text, boolean, text) to authenticated;

-- the host calls it off before it starts
create or replace function public.tourney_host_cancel(p_slug text) returns void
language plpgsql security definer set search_path = public
as $$
declare t public.tourneys;
begin
  select * into t from public.tourneys where slug = p_slug for update;
  if not found or t.host is distinct from auth.uid() or not t.hosted then raise exception 'Only the host can call it off.'; end if;
  if t.status <> 'open' then raise exception 'It has already started, so it can no longer be called off.'; end if;
  update public.tourneys set status = 'off', ended_at = now() where id = t.id;
end $$;

revoke all on function public.tourney_host_cancel(text) from public, anon;

grant execute on function public.tourney_host_cancel(text) to authenticated;

-- what each player has seen and put away
create table if not exists public.tourney_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  tourney uuid not null references public.tourneys (id) on delete cascade,
  seen_at timestamptz,
  dismissed_at timestamptz,
  primary key (user_id, tourney)
);

alter table public.tourney_seen enable row level security;

revoke all on public.tourney_seen from anon, authenticated;

-- every hosted tournament the signed-in player can see: public ones, private ones they may enter, and any they host or are in.
-- Finished or called off ones for 30 days. Empty for a player the feature is closed to.
create or replace function public.tourney_list() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(x.j order by x.ord, x.start_day, x.created_at desc), '[]'::jsonb) from (
    select t.start_day, t.created_at,
      case t.status when 'live' then 0 when 'open' then 1 else 2 end as ord,
      jsonb_build_object('id', t.id, 'slug', t.slug, 'name', t.name, 'status', t.status, 'format', t.format, 'teams', t.teams, 'deck', t.deck,
        'visibility', case when t.visibility = 'public' or t.host = auth.uid() then t.visibility else 'private' end, 'start_day', t.start_day, 'day1', t.day1, 'size', t.size, 'cap', 32,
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

-- mark tournaments seen (the Tournaments page was opened) or dismissed (the X on a Games tab tile)
create or replace function public.tourney_mark(p_ids uuid[], p_dismiss boolean default false) returns void
language sql security definer set search_path = public
as $$
  insert into public.tourney_seen (user_id, tourney, seen_at, dismissed_at)
  select auth.uid(), t.id, now(), case when p_dismiss then now() end from public.tourneys t where t.id = any (p_ids[1:200]) and auth.uid() is not null
  on conflict (user_id, tourney) do update set seen_at = coalesce(tourney_seen.seen_at, now()),
    dismissed_at = case when p_dismiss then coalesce(tourney_seen.dismissed_at, now()) else tourney_seen.dismissed_at end;
$$;

revoke all on function public.tourney_mark(uuid[], boolean) from public, anon;

grant execute on function public.tourney_mark(uuid[], boolean) to authenticated;

-- ---- notices (email and push), sent by the Edge Function tourney-notice. One row per notice, claimed before it is sent.
create table if not exists public.tourney_notices (
  tourney uuid not null references public.tourneys (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('invite', 'eve', 'match', 'remind', 'host', 'won', 'off')),
  ref text not null default '',
  sent_at timestamptz not null default now(),
  primary key (tourney, user_id, kind, ref)
);

alter table public.tourney_notices enable row level security;

revoke all on public.tourney_notices from anon, authenticated;

-- every notice due now. email / push: whether that player takes emails, and whether this kind goes by push too.
-- Quiet from 9 PM to 8 AM Central, except the reminder, which comes when it is due.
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
    where t.status = 'open' and t.visibility <> 'public' and t.hr between 8 and 20 and p_now - t.created_at < interval '3 days'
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
    select t.id, u.id, 'match', m.id, true, jsonb_build_object('foe', (select username from public.profiles where id = case when u.id = m.p1 then m.p2 else m.p1 end), 'game', m.game, 'match', m.id, 'close', t.close_hour)
    from t join public.tourney_matches m on m.tourney = t.id cross join lateral (values (m.p1), (m.p2)) u(id)
    where t.status = 'live' and t.hr between 8 and 20 and m.p1 is not null and m.p2 is not null and m.winner is null and m.game is not null
      and m.opens_at <= p_now and m.due_at > p_now
    union all
    -- remind: 2 hours to go and the match has not started (nobody has made a move)
    select t.id, u.id, 'remind', m.id, true, jsonb_build_object('foe', (select username from public.profiles where id = case when u.id = m.p1 then m.p2 else m.p1 end), 'game', m.game, 'match', m.id, 'close', t.close_hour)
    from t join public.tourney_matches m on m.tourney = t.id join public.games g on g.id = m.game cross join lateral (values (m.p1), (m.p2)) u(id)
    where t.status = 'live' and m.winner is null and g.status = 'active' and g.state is null
      and m.due_at > p_now and m.due_at - p_now <= interval '2 hours' and m.opens_at <= p_now
    union all
    -- host: it has started
    select t.id, t.host, 'host', '', true, jsonb_build_object('players', (select count(*) from public.tourney_entries c where c.tourney = t.id), 'size', t.size)
    from t where t.status in ('live', 'done') and t.host is not null and t.hr between 8 and 20 and p_now - t.started_at < interval '1 day'
    union all
    -- won: the champion
    select t.id, t.champion, 'won', '', true, '{}'::jsonb
    from t where t.status = 'done' and t.champion is not null and t.hr between 8 and 20
    union all
    -- off: called off, to everyone who was in it
    select t.id, e.user_id, 'off', '', true, jsonb_build_object('players', (select count(*) from public.tourney_entries c where c.tourney = t.id))
    from t join public.tourney_entries e on e.tourney = t.id
    where t.status = 'off' and t.hr between 8 and 20
  )
  select d.tourney, d.user_id, d.kind, d.ref, p.emails, d.push,
    d.data || jsonb_build_object('name', p.username, 'title', x.name, 'slug', x.slug, 'start', x.start_day, 'teams', x.teams, 'deck', x.deck, 'format', x.format)
  from due d join public.profiles p on p.id = d.user_id join public.tourneys x on x.id = d.tourney
  where public.feature_ok(d.user_id, 'hosted_tournaments') and not exists (select 1 from public.regulars r where r.id = d.user_id)
    and not exists (select 1 from public.tourney_notices s where s.tourney = d.tourney and s.user_id = d.user_id and s.kind = d.kind and s.ref = d.ref)
  order by d.kind, p.username
$$;

revoke all on function public.tourney_notice_due(timestamptz) from public, anon, authenticated;

grant execute on function public.tourney_notice_due(timestamptz) to service_role;

grant select, insert, delete on public.tourney_notices to service_role;

-- every 10 minutes (offset from tourney-email), only when something is due
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tourney-notice';
    perform cron.schedule('tourney-notice', '5-59/10 * * * *', $job$
      select net.http_post(url := 'https://pbjmprzfpukeofqjqpqp.supabase.co/functions/v1/tourney-notice', body := '{}'::jsonb)
      where exists (select 1 from public.tourney_notice_due()) $job$);
  end if;
end $$;

=======
-- 60. The Tavern back to the people (Ruston, Dec 30, 2026) -----------------------------------------------------------------
-- A parting shot: one thing each player of a finished game can say to the Tavern from its game over screen. It is an ordinary message
-- (tavern_say, with all its checks) that carries the result and tags the opponent. The result comes from game_log, never from the
-- caller, and stays right even after a rematch has been dealt on the same row. data.shot: { gid, w, wn, l, ln, turns, quit, t }
create or replace function public.tavern_shot(p_gid uuid, p_text text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); g public.game_log; opp uuid; hn text; gn text; at jsonb; nid bigint;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into g from public.game_log where gid = p_gid;
  if not found then raise exception 'That game is still being saved.'; end if;
  if (me is distinct from g.host and me is distinct from g.guest) or g.winner is null or g.host is null or g.guest is null then raise exception 'That is not a game of yours.'; end if;
  if g.ended_at < now() - interval '1 day' then raise exception 'That game is old news by now.'; end if;
  perform pg_advisory_xact_lock(hashtext('shot' || me || p_gid));
  if exists (select 1 from public.tavern where user_id = me and kind = 'say' and data->'shot'->>'gid' = p_gid::text) then
    raise exception 'You already said your piece about that game.';
  end if;
  opp := case when me = g.host then g.guest else g.host end;
  hn := coalesce((select username from public.profiles where id = g.host), g.host_name);
  gn := coalesce((select username from public.profiles where id = g.guest), g.guest_name);
  -- the opponent first, then whoever else the words mention: five at most, like any message
  select jsonb_agg(x order by n) into at from (
    select x, n from (select jsonb_build_object('id', opp, 'name', case when opp = g.host then hn else gn end) as x, 0::bigint as n
      union all select v, i from jsonb_array_elements(coalesce(public.tavern_mentions(public.chat_tidy(p_text, 200), me), '[]'::jsonb)) with ordinality t(v, i) where v->>'id' <> opp::text) a
    order by n limit 5) b;
  perform set_config('motley.re', jsonb_strip_nulls(jsonb_build_object('at', at, 'shot', jsonb_build_object('gid', g.gid,
    'w', case g.winner when 0 then g.host else g.guest end, 'wn', case g.winner when 0 then hn else gn end,
    'l', case g.winner when 0 then g.guest else g.host end, 'ln', case g.winner when 0 then gn else hn end,
    'turns', g.turns, 'quit', case when g.forfeit then true end, 't', case when g.tourney is not null then true end)))::text, true);
  nid := public.tavern_say(p_text);
  perform set_config('motley.re', '', true);
  return nid;
end $$;
