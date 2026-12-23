-- Database update for the two yearly tournaments, summer and Christmas (section 53 of schema.sql). Run it on top of build 340 (tavern-fade), before the site goes out.
-- Made by: python3 tools/schema-diff.py origin/tavern-fade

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
    if new.state is not null and ((case when new.deck = 'space' then new.state->>'summer' else new.state->>'xmas' end) is distinct from 'true' or (new.state->'meta'->>'unranked') is distinct from 'true') then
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

-- 10. Tournaments ------------------------------------------------------------------
-- A double elimination bracket that signed-in players join from the home screen. It starts by itself when the
-- last place is taken (or its start date comes): seeds follow the leaderboard and every match becomes a saved game (section 7) that is already
-- seated, like an accepted challenge. Lose once and you drop to the losers bracket, lose twice and you are out.
-- The winners bracket champion (p1 of the final, F1) has to be beaten twice: if they lose F1, F2 decides it.
-- Tournament games are Classic games with the Christmas Players in the pool, and they are not ranked: the result
-- comes from the saved game itself (trigger games_tourney), not from report_match.
-- A match has match_hours to finish. After that, tourney_sweep() ends it: the player the game is waiting on
-- forfeits, or the lower seed when it is waiting on both. Any visitor's device calls the sweep now and then,
-- and so does the database itself every 5 minutes (pg_cron, at the end of this section).
-- A daily tournament (daily = true) runs on a fixed schedule instead: every match has its own day, and plays from
-- open_hour (8 AM) to close_hour (24 is midnight) in the tournament's time zone (Central). Day 1 is the day after the bracket fills.
-- Day of each match: winners round r on day r, losers round q on day q + 1, the final on day 2k and the deciding
-- final on day 2k + 1 (k = rounds in the winners bracket), so nobody plays twice in one day. 16 players: 8 days,
-- 9 if the final needs its deciding game. A match can't be dealt before its 8 AM. At closing an unfinished match
-- ends: a player the game has been waiting on for 10 minutes or more loses (so stalling never pays); otherwise
-- whoever has less time on their turn clock wins; still level, or nobody started, the higher seed advances.
-- Match ids: W<round>-<n> winners bracket, L<round>-<n> losers bracket, F1 final, F2 the deciding final.
create table if not exists public.tourneys (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  size int not null check (size in (4, 8, 16, 32, 64, 128)),
  status text not null default 'open' check (status in ('open', 'live', 'done')),
  match_hours int not null default 72 check (match_hours between 1 and 720),
  badge text,                                   -- no longer used: tournaments give trophies, not a badge
  trophy text,                                  -- the trophy set the top three win ('xmas'); null: no trophies
  champion uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);

-- deck: what its matches are dealt from: 'classic' (the Christmas deck, for the Christmas Tournament) or 'space' (the summer deck). annual: which
-- yearly tournament it is, a key of tourney_calendar (section 53); null for any other. fit: size is the most it can hold, and the bracket is
-- sized to the entries when it starts: 16, 32, 64 or 128 places. status 'off': called off, too few had joined.
alter table public.tourneys add column if not exists deck text not null default 'classic';

alter table public.tourneys drop constraint if exists tourneys_deck_check;

alter table public.tourneys drop constraint if exists tourneys_deck_check;

alter table public.tourneys add constraint tourneys_deck_check check (deck in ('classic', 'space'));

alter table public.tourneys add column if not exists annual text;

alter table public.tourneys add column if not exists fit boolean not null default false;

alter table public.tourneys drop constraint if exists tourneys_size_check;

alter table public.tourneys drop constraint if exists tourneys_size_check;

alter table public.tourneys add constraint tourneys_size_check check (size in (4, 8, 16, 32, 64, 128));

alter table public.tourneys drop constraint if exists tourneys_status_check;

alter table public.tourneys drop constraint if exists tourneys_status_check;

alter table public.tourneys add constraint tourneys_status_check check (status in ('open', 'live', 'done', 'off'));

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
  insert into public.games (code, host, guest, host_name, guest_name, teams, status, waiting_on, tourney, tmatch, deck)
  values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
          m.p1, m.p2,
          (select username from public.profiles where id = m.p1), (select username from public.profiles where id = m.p2),
          'random', 'active', 2, p_t, p_match, (select deck from public.tourneys where id = p_t))
  returning id into gid;
  update public.tourney_matches set game = gid, ready_at = now() where tourney = p_t and id = p_match;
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
  if n < 2 or (n < t.size and not p_force) then return; end if;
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
  if t.host is not null then                            -- the host filled it: 5 coins (section 16)
    begin perform public.coin_give(t.host, 5, 'host', p_t::text); exception when others then null; end;
  end if;
  for s in select slot from public.tourney_matches where tourney = p_t and bracket = 'W' and round = 1 order by slot loop
    perform public.tourney_ready(p_t, 'W1-' || s);
  end loop;
  perform public.tourney_settle(p_t);                   -- byes go through
end $$;

-- the yearly tournament the game shows: the one that is open or being played, else the last one that was. Null until there is one
create or replace function public.tourney_current()
returns text
language sql stable security definer set search_path = public
as $$
  select slug from public.tourneys where annual is not null and status <> 'off'
  order by (status in ('open', 'live')) desc, coalesce(day1, start_day) desc nulls last, created_at desc limit 1;
$$;

revoke all on function public.tourney_current() from public;

grant execute on function public.tourney_current() to anon, authenticated;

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
    'podium', coalesce((select jsonb_agg(jsonb_build_object('place', y.place, 'id', y.user_id, 'name', p.username) order by y.place)
                        from public.trophies y join public.profiles p on p.id = y.user_id where y.tourney = t.id), '[]'::jsonb),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', e.user_id, 'name', p.username, 'seed', e.seed) order by e.seed nulls last, e.joined_at)
                         from public.tourney_entries e join public.profiles p on p.id = e.user_id where e.tourney = t.id), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'b', m.bracket, 'r', m.round, 's', m.slot, 'p1', m.p1, 'p2', m.p2,
                           'w', m.winner, 'ff', m.forfeit, 'game', m.game, 'ready', m.ready_at, 'done', m.done_at,
                           'day', m.day, 'opens', m.opens_at, 'due', m.due_at,
                           'turn', g.turn_no, 'on', g.waiting_on) order by m.bracket, m.round, m.slot)
                         from public.tourney_matches m left join public.games g on g.id = m.game where m.tourney = t.id), '[]'::jsonb))
  from public.tourneys t where t.slug = coalesce(p_slug, public.tourney_current());
$$;

-- The Christmas Champion badge was replaced by the trophies (Dec 5, 2026).
update public.tourneys set trophy = 'xmas', badge = null, annual = 'xmas' where slug = 'xmas-2026';

-- the same days as SEASON in data.js (December 5 through 25, every year, Central time)
create or replace function public.cocoa_time(p_at timestamptz default now()) returns boolean
language sql stable set search_path = public
as $$ select to_char(p_at at time zone 'America/Chicago', 'MMDD') between '1205' and '1225' $$;

-- 27. Tournament emails ----------------------------------------------------------
-- Emails to the players in a daily tournament, sent by the Edge Function tourney-email (Resend), which pg_cron calls
-- every 10 minutes. The database decides who is due what; the function only writes the email and sends it. Kinds:
--   open   a yearly tournament is open to join: to everyone who has not joined yet, once, from the 8 AM it opens (section 53)
--   start  8 AM on Day 1: the bracket is drawn, and who you play today (or that you have a first-round bye)
--   match  8 AM on a later day you have a match: who you play, and whether a loss puts you out
--   out    the 8 AM after your second loss (the player who finishes third gets the trophy email instead)
--   trophy the tournament is over and you placed: gold, silver or bronze
-- Nothing goes out between 9 PM and 8 AM, or to anyone with emails switched off. tourney_mails has one row per email,
-- claimed before it is sent, so nobody gets the same one twice.
create table if not exists public.tourney_mails (
  tourney uuid not null references public.tourneys (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('open', 'start', 'match', 'out', 'trophy')),
  ref text not null default '',                 -- match: the match id
  sent_at timestamptz not null default now(),
  primary key (tourney, user_id, kind, ref)
);

alter table public.tourney_mails drop constraint if exists tourney_mails_kind_check;

alter table public.tourney_mails drop constraint if exists tourney_mails_kind_check;

alter table public.tourney_mails add constraint tourney_mails_kind_check check (kind in ('open', 'start', 'match', 'out', 'trophy'));

-- every email due at p_now that has not been sent
create or replace function public.tourney_mail_due(p_now timestamptz default now())
returns table (tourney uuid, user_id uuid, kind text, ref text, data jsonb)
language sql stable security definer set search_path = public
as $$
  with t as (
    select x.*, (p_now at time zone x.tz)::date as today, extract(hour from p_now at time zone x.tz)::int as hr
    from public.tourneys x where x.daily and x.day1 is not null and x.status in ('live', 'done')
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
  where t.slug = p_slug and m.id = p_match;
$$;

-- the facts of one day. From each finished game: what is left of both teams, the tallies and the time used
create or replace function public.tourney_recap_data(p_t uuid, p_day int)
returns jsonb
language sql stable security definer set search_path = public as $$
  with who as (
    select e.user_id as id, jsonb_build_object('id', p.id, 'name', coalesce(p.username, e.username), 'seed', e.seed) as j
    from public.tourney_entries e left join public.profiles p on p.id = e.user_id where e.tourney = p_t)
  select jsonb_build_object('slug', t.slug, 'name', t.name, 'size', t.size, 'day', p_day,
    -- the hour this day's matches ended and the hour the next day's will, so she can say when it changes
    'close', (select public.tourney_hour(max(m.due_at), t.tz) from public.tourney_matches m where m.tourney = p_t and m.day = p_day),
    'close_next', (select public.tourney_hour(max(m.due_at), t.tz) from public.tourney_matches m where m.tourney = p_t and m.day = p_day + 1),
    'champion', case when t.champion is not null then (select j from who where id = t.champion) end,
    'rounds', (select jsonb_agg(r order by r desc) from (select distinct m.bracket || m.round as r from public.tourney_matches m
        where m.tourney = p_t and m.day = p_day and (m.p1 is not null or m.p2 is not null)) x),
    'next', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'a', a.j, 'b', b.j) order by m.bracket desc, m.round, m.slot)
        from public.tourney_matches m join who a on a.id = m.p1 join who b on b.id = m.p2
        where m.tourney = p_t and m.day = p_day + 1 and m.winner is null), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'w', m.winner, 'a', a.j, 'b', b.j,
          'early', m.done_at < m.due_at, 'out', m.bracket = 'L',
          'g', case when jsonb_typeof(g.state->'players') = 'array' then jsonb_build_object(
            'turns', g.state->'turnNo', 'xmas', g.state->'xmas', 'summer', g.state->'summer', 'why', g.state->'midnight', 'tally', g.state->'tally', 'ms', g.state->'clock'->'ms',
            'quit', coalesce((g.state->>'forfeit')::boolean, false) or coalesce((g.state->'sum'->>'forfeit')::boolean, false),
            'pl', (select jsonb_agg(jsonb_build_object('ko', jsonb_array_length(coalesce(p.v->'ko', '[]'::jsonb)),
                'up', case when jsonb_typeof(p.v->'arena') = 'string' then jsonb_build_array(p.v->'arena') else '[]'::jsonb end || coalesce(p.v->'bench', '[]'::jsonb),
                'chars', (select jsonb_object_agg(c.key, jsonb_build_object('c', c.value->'cid', 'd', c.value->'dmg', 'r', coalesce(c.value->'revived', 'false'::jsonb)))
                  from jsonb_each(p.v->'chars') c)) order by p.n) from jsonb_array_elements(g.state->'players') with ordinality p(v, n))) end)
          order by m.bracket desc, m.round, m.slot)
        from public.tourney_matches m left join who a on a.id = m.p1 left join who b on b.id = m.p2 left join public.games g on g.id = m.game
        where m.tourney = p_t and m.day = p_day and m.winner is not null), '[]'::jsonb))
  from public.tourneys t where t.id = p_t;
$$;

-- 53. The yearly tournaments run themselves (Dec 23, 2026) -------------------------------------------------------------
-- Ruston: two tournaments a year, the Christmas one and a sci-fi one in June, announced and run without him. A row here is a tournament
-- that comes back every year. tourney_calendar_run(), every 10 minutes:
--   from 8 AM on the 1st of its month   makes that year's tournament ('summer-2027'), open to join. The Games tab shows it to everyone, the
--                                       Tavern Keeper announces it, and everyone with emails on gets one (tourney_mail_due, kind 'open')
--   10 AM the day before it starts      she makes the last call, with how many are in
-- The rest was already automatic (sections 10, 27 and 31): the bracket at midnight, the matches, deadlines, recaps, trophies, coins and emails.
-- Fewer than 4 entries at the start: it is called off, and she says so.
-- It starts `early` days before the nth Sunday of the month: 3, so a Thursday (Ruston, Dec 23: room for 128, and 3 days sooner).
-- 16 players take 8 days, 32 take 10, 64 take 12 and 128 take 14, and one more if the final needs its deciding game. To skip a year or stop one: update public.tourney_calendar set live = false where key = 'summer';
-- Christmas works the same way in December: it starts between the 5th and the 11th, so 128 players are done by the 24th, or by the 25th if it
-- started on the 11th and the final needs its deciding game. The Christmas deck is dealt everywhere from the 5th through the 25th (SEASON in data.js, and cocoa_time). 2026's was made by hand (section 10).
create table if not exists public.tourney_calendar (
  key text primary key check (key ~ '^[a-z]+$'),
  name text not null,
  trophy text not null,
  deck text not null default 'classic' check (deck in ('classic', 'space')),
  month int not null check (month between 1 and 12),
  sunday int not null check (sunday between 1 and 4),
  early int not null default 3 check (early between 0 and 6),
  spots int not null default 128 check (spots in (16, 32, 64, 128)),
  close_hour int not null default 22 check (close_hour between 9 and 24),
  prizes jsonb not null default '{}'::jsonb,
  tz text not null default 'America/Chicago',
  live boolean not null default true
);

alter table public.tourney_calendar enable row level security;

revoke all on public.tourney_calendar from anon, authenticated;

insert into public.tourney_calendar (key, name, trophy, deck, month, sunday, prizes)
values ('summer', 'Summer Tournament', 'sun', 'space', 6, 2, '{"1": 25, "2": 15, "3": 10}'::jsonb),
  ('xmas', 'Christmas Tournament', 'xmas', 'classic', 12, 2, '{"1": 25, "2": 15, "3": 10}'::jsonb)
on conflict (key) do nothing;

-- the nth Sunday of a month
create or replace function public.nth_sunday(p_year int, p_month int, p_n int) returns date
language sql immutable as $$
  select make_date(p_year, p_month, 1) + (7 - extract(dow from make_date(p_year, p_month, 1))::int) % 7 + 7 * (p_n - 1);
$$;

-- the Tavern Keeper's word on a yearly tournament: 'open', 'call' (last call) or 'off'. Each is said once. recap.js has the words.
-- tourney_recaps keeps count: the bracket's days start at 1, so these three use -1, 0 and -2.
create or replace function public.tourney_say(p_t uuid, p_what text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.tourney_recaps (tourney, day) values (p_t, case p_what when 'open' then -1 when 'call' then 0 else -2 end) on conflict do nothing;
  if not found then return; end if;
  insert into public.tavern (kind, name, data)
    select 'keeper', 'Tavern Keeper', jsonb_build_object('type', 'tourney', 'what', p_what, 'slug', t.slug, 'name', t.name, 'deck', t.deck, 'trophy', t.trophy,
      'start', t.start_day, 'spots', t.size, 'prizes', t.prizes, 'in', (select count(*) from public.tourney_entries e where e.tourney = t.id))
    from public.tourneys t where t.id = p_t;
end $$;

revoke all on function public.tourney_say(uuid, text) from public, anon, authenticated;

create or replace function public.tourney_calendar_run(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public
as $$
declare
  c public.tourney_calendar;
  t public.tourneys;
  y int;
  d date;
  id uuid;
  n int := 0;
begin
  for c in select * from public.tourney_calendar where live loop
    y := extract(year from p_now at time zone c.tz)::int;
    d := public.nth_sunday(y, c.month, c.sunday) - c.early;
    continue when p_now < ((make_date(y, c.month, 1)::timestamp + interval '8 hours') at time zone c.tz) or p_now >= (d::timestamp at time zone c.tz);
    insert into public.tourneys (slug, name, size, fit, trophy, deck, annual, daily, tz, open_hour, close_hour, start_day, prizes)
    values (c.key || '-' || y, c.name, c.spots, true, c.trophy, c.deck, c.key, true, c.tz, 8, c.close_hour, d, c.prizes)
    on conflict (slug) do nothing returning tourneys.id into id;
    if found then perform public.tourney_say(id, 'open'); n := n + 1; end if;
  end loop;
  for t in select * from public.tourneys x where x.annual is not null and x.status = 'open' and x.start_day is not null
      and p_now >= ((x.start_day - 1)::timestamp + interval '10 hours') at time zone x.tz and p_now < (x.start_day::timestamp at time zone x.tz)
      and not exists (select 1 from public.tourney_recaps r where r.tourney = x.id and r.day = 0) loop
    perform public.tourney_say(t.id, 'call'); n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.tourney_calendar_run(timestamptz) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tourney-calendar';
    perform cron.schedule('tourney-calendar', '2-59/10 * * * *', 'select public.tourney_calendar_run()');
  end if;
end $$;
