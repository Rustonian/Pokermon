-- Motley52: monthly and yearly leaderboards, what each player has read and unwrapped, the tournament's lumps of coal, and the game modes (Wild Hearts in, Pick 5 retired). Made by tools/schema-diff.py against main. Apply before the site goes out.
-- 4. Read-only views the game uses --------------------------------------------
-- The leaderboard runs by the calendar (Dec 18, 2026): `leaderboard` is this year's board and clears on Jan 1,
-- `leaderboard_month` (section 34) is this month's and clears on the 1st. A ranked game belongs to the month and year it
-- ENDED, Central time (the same moment that decides its ranked day). Ties: fewer losses, then whoever reached their win
-- total first (the earlier last win), then the name. board_awards() (section 34) hands out the trophies.
create or replace function public.board_from(p_unit text) returns timestamptz   -- the start of this year or month
language sql stable as $$ select date_trunc(p_unit, now() at time zone 'America/Chicago') at time zone 'America/Chicago' $$;

-- streak: how many games in a row the player has won (positive) or lost (negative), counting back from their latest
-- pace: the player's usual time per turn in seconds. For each ranked game it is the time on their clock divided
-- by their share of the turns; the pace is the middle one of those, so one game left overnight does not swing it.
create or replace view public.leaderboard with (security_invoker = true) as
select p.id, p.username,
       count(*) filter (where m.winner = p.id and m.ranked)::int as wins,   -- first game per pair per day only, this year
       count(*) filter (where m.loser = p.id and m.ranked)::int as losses,
       max(m.played_at) as last_played,
       (select (case when bool_or(q.won) filter (where q.rn = 1) then 1 else -1 end
                * (coalesce(min(q.rn) filter (where q.won <> q.first_won), count(*) + 1) - 1))::int
        from (select (m2.winner = p.id) as won,
                     row_number() over (order by m2.played_at desc, m2.game_id) as rn,
                     first_value(m2.winner = p.id) over (order by m2.played_at desc, m2.game_id) as first_won
              from public.matches m2 where p.id in (m2.winner, m2.loser)) q) as streak,
       (select round((percentile_cont(0.5) within group (order by (m3.stats->'p'->(p.id::text)->>'ms')::numeric / 1000 / (m3.turns / 2.0)))::numeric, 1)
        from public.matches m3
        where p.id in (m3.winner, m3.loser) and m3.turns >= 4 and (m3.stats->'p'->(p.id::text)->>'ms') is not null) as pace,
       p.crest,
       max(coalesce(m.ended_at, m.played_at)) filter (where m.winner = p.id and m.ranked) as reached  -- for ties
from public.profiles p
join public.matches m on p.id in (m.winner, m.loser)
where coalesce(m.ended_at, m.played_at) >= public.board_from('year')
group by p.id, p.username, p.crest;

-- game modes (Ruston, Dec 20 and 23, 2026): Wild Hearts came in. 'pick' (Pick 5) is retired and only stays allowed for games saved with it
alter table public.games drop constraint if exists games_teams_check;

alter table public.games drop constraint if exists games_teams_check;

alter table public.games add constraint games_teams_check check (teams in ('random', 'pick', 'pick3', 'wild'));

create or replace function public.challenge(p_opponent uuid, p_teams text default 'random')
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text;
  them text;
  gid uuid;
begin
  if me is null then raise exception 'Sign in to challenge a player.'; end if;
  select username into nm from public.profiles where id = me;
  if nm is null then raise exception 'Pick a username first.'; end if;
  if p_opponent is null or p_opponent = me then raise exception 'Pick another player to challenge.'; end if;
  select username into them from public.profiles where id = p_opponent;
  if them is null then raise exception 'That player is no longer here.'; end if;
  if p_teams is null or p_teams not in ('random', 'pick3', 'wild') then raise exception 'Pick a game mode.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));  -- one challenge at a time per challenger
  delete from public.games where status = 'challenge' and created_at < now() - interval '7 days';
  if exists (select 1 from public.games where status = 'challenge' and host = me and guest = p_opponent) then
    raise exception 'You already have an open challenge to %.', them;
  end if;
  if exists (select 1 from public.games where status = 'challenge' and host = p_opponent and guest = me) then
    raise exception '% has already challenged you. Answer it under Your games.', them;
  end if;
  perform public.games_pair_lock(me, p_opponent);
  if public.games_pair_busy(me, p_opponent) then
    raise exception 'You and % already have a game going. Finish it before you start another.', them;
  end if;
  if (select count(*) from public.games where status = 'challenge' and host = me) >= 5 then
    raise exception 'You have 5 open challenges. Wait for an answer or withdraw one first.';
  end if;

  begin
    insert into public.games (code, host, guest, host_name, guest_name, teams, status, chal)
    values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
            me, p_opponent, nm, them, p_teams, 'challenge', true)
    returning id into gid;
  exception when unique_violation then
    raise exception 'You and % already have an open challenge.', them;
  end;
  return gid;
end $$;

-- no insert/update/delete policies: only award_badges() can hand out a badge

-- Rebuild a device's game summary into a strict shape, or null when anything about it is off.
-- a and b are the two players; the summary has one entry for each under "p".
create or replace function public.match_stats_clean(s jsonb, a uuid, b uuid)
returns jsonb
language plpgsql immutable set search_path = public
as $$
declare
  k uuid;
  x jsonb;
  seats jsonb := '{}'::jsonb;
begin
  if s is null or jsonb_typeof(s) <> 'object' or length(s::text) > 8000 then return null; end if;
  if jsonb_typeof(s->'roster') <> 'array' or jsonb_array_length(s->'roster') > 200 then return null; end if;
  foreach k in array array[a, b] loop
    x := s->'p'->(k::text);
    if x is null or jsonb_typeof(x->'team') <> 'array' or jsonb_array_length(x->'team') > 8 then return null; end if;
    seats := seats || jsonb_build_object(k::text, jsonb_build_object(
      'team', (select coalesce(jsonb_agg(left(t, 40) order by t), '[]'::jsonb) from jsonb_array_elements_text(x->'team') t),  -- empty when a game is forfeited before teams are picked
      'lost', least(greatest((x->>'lost')::int, 0), 99),
      'left', least(greatest((x->>'left')::int, 0), 99),
      'hp', least(greatest((x->>'hp')::int, 0), 9999),
      'pz', coalesce((x->>'pz')::boolean, false),
      'flex', least(greatest(coalesce((x->>'flex')::int, 0), 0), 999),
      'ok', coalesce((x->>'ok')::boolean, false),
      'dar', coalesce((x->>'dar')::boolean, false),
      'mk', least(greatest(coalesce((x->>'mk')::int, 0), 0), 9),
      'pk', least(greatest(coalesce((x->>'pk')::int, 0), 0), 9),  -- most opposing Players knocked out by one and the same Player
      'mar', coalesce((x->>'mar')::boolean, false),
      'tm', coalesce((x->>'tm')::boolean, false),
      'ld', coalesce((x->>'ld')::boolean, false),
      'ge', coalesce((x->>'ge')::boolean, false),
      'dg', coalesce((x->>'dg')::boolean, false),
      'se', coalesce((x->>'se')::boolean, false),
      'hd', coalesce((x->>'hd')::boolean, false),
      'dk', coalesce((x->>'dk')::boolean, false),
      'fl', case when x->>'fl' in ('D', 'C', 'S') then x->>'fl' else '' end,  -- the team's one class suit, hearts wild; worked out by engine.js (teamSuit)
      'warm', least(greatest(coalesce((x->>'warm')::int, 0), 0), 9),
      'hl', least(greatest(coalesce((x->>'hl')::int, 0), 0), 9999),   -- HP healed on the player's own Players (Field Medic)
      'sf', least(greatest(coalesce((x->>'sf')::int, 0), 0), 99),     -- cards stolen (Sticky Fingers)
      'op', coalesce((x->>'op')::boolean, false),                     -- a 100+ HP Player knocked out from full health in one attack (One Punch)
      'ct', least(greatest(coalesce((x->>'ct')::int, 0), 0), 9),      -- knockouts by infection, poison or burn (Contagious)
      'fz', least(greatest(coalesce((x->>'fz')::int, 0), 0), 99),     -- coin flips lost, Loaded Coin aside (Against the Odds)
      'cb', coalesce((x->>'cb')::boolean, false),                     -- down to one Player while the other side had 3 or more (Comeback Kid)
      'ff', coalesce((x->>'ff')::boolean, false),                     -- character matchups: Barbarian knocked out the Undead Barbarian (Family Feud)
      'dj', coalesce((x->>'dj')::boolean, false),                     -- Siren's Drowning Wave knocked out the Pirate Gang (Davy Jones)
      'di', coalesce((x->>'di')::boolean, false),                     -- Demi God knocked out Zeus (Daddy Issues)
      'be', coalesce((x->>'be')::boolean, false),                     -- Elf's Moonlit Arrow knocked out a Bench Cyclops (Bullseye)
      'bd', coalesce((x->>'bd')::boolean, false),                     -- Street Rat's Plague knocked out the Jolly King, on the hit or by its infection (Black Death)
      'ms', case when x->>'ms' is not null then least(greatest((x->>'ms')::bigint, 0), 31536000000) end));  -- time on the player's clock; null before clocks existed
  end loop;
  return jsonb_build_object('v', 1,
    'mode', case when s->>'mode' in ('random', 'pick', 'pick3', 'wild') then s->>'mode' else 'random' end,
    'forfeit', coalesce((s->>'forfeit')::boolean, false),
    'roster', (select coalesce(jsonb_agg(left(t, 40) order by t), '[]'::jsonb) from jsonb_array_elements_text(s->'roster') t),
    'p', seats);
exception when others then
  return null;
end $$;

-- board_rank: a player's place on this year's leaderboard (same order: wins, fewest losses, first to get there, name),
-- leaving out one game (p_skip) to see the board as it stood before it. Null when the player is not on the board.
create or replace function public.board_rank(p_user uuid, p_skip uuid default null)
returns int
language sql stable security definer set search_path = public
as $$
  with m0 as (
    select m.* from public.matches m where (p_skip is null or m.game_id <> p_skip)
      and coalesce(m.ended_at, m.played_at) >= public.board_from('year')),   -- this year's board (Dec 18)
  lb as (
    select p.id, p.username,
           count(*) filter (where m0.winner = p.id and m0.ranked) as wins,
           count(*) filter (where m0.loser = p.id and m0.ranked) as losses,
           max(coalesce(m0.ended_at, m0.played_at)) filter (where m0.winner = p.id and m0.ranked) as reached
    from public.profiles p join m0 on p.id in (m0.winner, m0.loser) group by p.id, p.username),
  r as (select id, row_number() over (order by wins desc, losses asc, reached asc nulls last, username asc)::int as rk from lb)
  select rk from r where id = p_user;
$$;

-- no insert/update/delete policies: only tourney_trophies() can hand out a trophy

-- Thank-yous for playing (Dec 23, 2026): one for everyone who entered a tournament, whatever place they came in. Kept forever, like
-- the trophies above, but apart from them: they never count for the podium. The leaderboard shows them too (Dec 23).
create table if not exists public.keepsakes (
  tourney uuid not null references public.tourneys (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,                         -- TROPHIES in app.js
  earned_at timestamptz not null default now(),
  primary key (tourney, user_id)
);

create index if not exists keepsakes_user on public.keepsakes (user_id);

alter table public.keepsakes enable row level security;

drop policy if exists "keepsakes are public" on public.keepsakes;

create policy "keepsakes are public" on public.keepsakes for select using (true);

revoke all on public.keepsakes from anon, authenticated;

grant select on public.keepsakes to anon, authenticated;

-- The leaderboard's trophies (Dec 18, 2026), handed out by board_awards() (section 34) once a year or month is over.
-- A year: gold, silver and bronze of that year's Chinese zodiac animal (2026 the horse). A month: one trophy, the
-- top player of the month, with that month's star sign (January Capricorn). Kept forever.
create table if not exists public.board_trophies (
  period text not null check (period ~ '^[0-9]{4}(-[0-9]{2})?$'),  -- '2026' (a year) or '2027-01' (a month)
  place smallint not null check (place between 1 and 3),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,                                              -- 'horse', 'capricorn' ...
  wins int not null, losses int not null,                          -- their record on that board
  earned_at timestamptz not null default now(),
  primary key (period, place)
);

create index if not exists board_trophies_user on public.board_trophies (user_id);

alter table public.board_trophies enable row level security;

drop policy if exists "board trophies are public" on public.board_trophies;

drop policy if exists "board trophies are public" on public.board_trophies;

create policy "board trophies are public" on public.board_trophies for select using (true);

revoke all on public.board_trophies from anon, authenticated;

grant select on public.board_trophies to anon, authenticated;

-- Everything a profile card shows about one player. "vs" is the viewer's own record against them.
-- pace is the player's usual seconds per turn; pace25 and pace75 are the quartiles across all players
-- with a pace (the game shows a rabbit below pace25 and a turtle above pace75).
create or replace function public.player_profile(p_user uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with lb as (
    select id, wins, losses, streak, pace, row_number() over (order by wins desc, losses asc, reached asc nulls last, username asc) as rank from public.leaderboard
  )
  select jsonb_build_object(
    'id', p.id, 'username', p.username, 'joined', p.created_at, 'crest', p.crest, 'fav_beer', p.fav_beer,
    'regular', exists (select 1 from public.regulars r where r.id = p.id),                     -- a Tavern Regular (section 19)
    'lore', (select r.lore from public.regulars r where r.id = p.id),
    'wins', coalesce(lb.wins, 0), 'losses', coalesce(lb.losses, 0), 'streak', coalesce(lb.streak, 0),
    'pace', lb.pace,
    'pace25', (select percentile_cont(0.25) within group (order by pace) from lb where pace is not null),
    'pace75', (select percentile_cont(0.75) within group (order by pace) from lb where pace is not null),
    'rank', lb.rank, 'ranked', (select count(*) from lb),
    'knockouts', public.player_knockouts(p.id),
    'forfeits', (select count(*) from public.matches x where x.loser = p.id and (x.stats->>'forfeit')::boolean),
    'beat_most', coalesce((select max(c) from (select count(*) c from public.matches x where x.winner = p.id group by x.loser) q), 0),  -- most wins over one player (Nemesis)
    'lost_most', coalesce((select max(c) from (select count(*) c from public.matches x where x.loser = p.id group by x.winner) q), 0),  -- most losses to one player (Punching Bag)
    'won_with', to_jsonb(public.player_won_with(p.id)),
    'badges', coalesce((select jsonb_object_agg(b.badge, jsonb_build_object('at', b.earned_at, 'game', b.game_id)) from public.badges b where b.user_id = p.id), '{}'::jsonb),
    'trophies', coalesce((select jsonb_agg(jsonb_build_object('kind', y.kind, 'place', y.place, 'name', t.name, 'at', y.earned_at) order by y.earned_at desc, y.place)
                          from public.trophies y join public.tourneys t on t.id = y.tourney where y.user_id = p.id), '[]'::jsonb)
                || coalesce((select jsonb_agg(jsonb_build_object('kind', b.kind, 'place', b.place, 'board', b.period, 'at', b.earned_at) order by b.period desc, b.place)
                             from public.board_trophies b where b.user_id = p.id), '[]'::jsonb)   -- the leaderboard's (Dec 18)
                || coalesce((select jsonb_agg(jsonb_build_object('kind', k.kind, 'place', 1, 'thanks', true, 'name', t.name, 'at', k.earned_at) order by k.earned_at desc)
                             from public.keepsakes k join public.tourneys t on t.id = k.tourney where k.user_id = p.id), '[]'::jsonb)   -- thank-yous for playing (Dec 23)
                || public.arcade_trophies(p.id),  -- the Trophy Cabinet: tournament and leaderboard trophies are kept, arcade trophies only while held
    'vs', case when auth.uid() is not null and auth.uid() <> p.id then jsonb_build_object(
      'wins', (select count(*) from public.matches x where x.winner = auth.uid() and x.loser = p.id),
      'losses', (select count(*) from public.matches x where x.loser = auth.uid() and x.winner = p.id)) end)
  from public.profiles p left join lb on lb.id = p.id
  where p.id = p_user;
$$;

-- game modes (Ruston, Dec 20 and 23, 2026): Wild Hearts came in. 'pick' (Pick 5) is retired and only stays allowed for games saved with it
alter table public.duels drop constraint if exists duels_teams_check;

alter table public.duels drop constraint if exists duels_teams_check;

alter table public.duels add constraint duels_teams_check check (teams in ('random', 'pick', 'pick3', 'wild'));

-- throw down the gauntlet; returns the duel's id
create or replace function public.duel_throw(p_teams text default 'random')
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text;
  did bigint;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'You can''t throw down a gauntlet in the Tavern.'; end if;
  if p_teams is null or p_teams not in ('random', 'pick3', 'wild') then raise exception 'Pick a game mode.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  perform public.duel_sweep();
  if exists (select 1 from public.duels where host = me and game is null) then raise exception 'Your gauntlet is already down.'; end if;
  insert into public.duels (host, host_name, teams) values (me, nm, p_teams) returning id into did;
  -- (no Tavern line any more: the Tavern is messages only; the open gauntlet shows on the duel board)
  return did;
end $$;

-- 37. Monthly and yearly leaderboards, and their trophies (Dec 18, 2026) --------------------------------------------
-- This month's board, the same shape as this year's (section 4). Clears on the 1st, Central time.
create or replace view public.leaderboard_month with (security_invoker = true) as
select l.id, l.username,
       count(*) filter (where m.winner = l.id and m.ranked)::int as wins,
       count(*) filter (where m.loser = l.id and m.ranked)::int as losses,
       max(m.played_at) as last_played, l.streak, l.pace, l.crest,
       max(coalesce(m.ended_at, m.played_at)) filter (where m.winner = l.id and m.ranked) as reached
from public.leaderboard l
join public.matches m on l.id in (m.winner, m.loser)
where coalesce(m.ended_at, m.played_at) >= public.board_from('month')
group by l.id, l.username, l.streak, l.pace, l.crest;

grant select on public.leaderboard_month to anon, authenticated;

-- the top of the board for [p_from, p_to): players with at least one ranked win, in the leaderboard's order
create or replace function public.board_top(p_from timestamptz, p_to timestamptz, p_n int)
returns table (place int, user_id uuid, wins int, losses int)
language sql stable security definer set search_path = public
as $$
  select q.place, q.id, q.w, q.l from (
    select row_number() over (order by w desc, l asc, reached asc, username asc)::int as place, id, w, l from (
      select p.id, p.username,
             count(*) filter (where m.winner = p.id)::int as w, count(*) filter (where m.loser = p.id)::int as l,
             max(coalesce(m.ended_at, m.played_at)) filter (where m.winner = p.id) as reached
      from public.profiles p join public.matches m on p.id in (m.winner, m.loser)
      where m.ranked and coalesce(m.ended_at, m.played_at) >= p_from and coalesce(m.ended_at, m.played_at) < p_to
      group by p.id, p.username) s
    where w > 0) q
  where q.place <= p_n order by q.place;
$$;

revoke all on function public.board_top(timestamptz, timestamptz, int) from public, anon, authenticated;

-- the year's animal (2020 the rat ... 2026 the horse, 2027 the goat) and the month's star sign (the one covering most of it)
create or replace function public.year_animal(y int) returns text language sql immutable as $$
  select (array['rat','ox','tiger','rabbit','dragon','snake','horse','goat','monkey','rooster','dog','pig'])[((y - 2020) % 12 + 12) % 12 + 1] $$;

create or replace function public.month_sign(mo int) returns text language sql immutable as $$
  select (array['capricorn','aquarius','pisces','aries','taurus','gemini','cancer','leo','virgo','libra','scorpio','sagittarius'])[mo] $$;

-- The Tavern Keeper's word when a month or a year is over (Dec 18): the facts for one Tavern line of kind 'keeper'
-- (type 'board'); recap.js says it. The top three, who played the most, the best record over 5+ games, how many games,
-- and for a year, each month's winner.
create or replace function public.board_recap_data(p_period text, p_from timestamptz, p_to timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
  with g as (select m.* from public.matches m
             where m.ranked and coalesce(m.ended_at, m.played_at) >= p_from and coalesce(m.ended_at, m.played_at) < p_to),
  pl as (select p.id, p.username as name, count(*) filter (where g.winner = p.id)::int as wins, count(*) filter (where g.loser = p.id)::int as losses
         from public.profiles p join g on p.id in (g.winner, g.loser) group by p.id, p.username)
  select jsonb_build_object('type', 'board', 'period', p_period,
    'kind', (select b.kind from public.board_trophies b where b.period = p_period limit 1),
    'top', coalesce((select jsonb_agg(jsonb_build_object('id', t.user_id, 'name', p.username, 'place', t.place, 'wins', t.wins, 'losses', t.losses) order by t.place)
                     from public.board_top(p_from, p_to, 3) t join public.profiles p on p.id = t.user_id), '[]'::jsonb),
    'busy', (select jsonb_build_object('id', id, 'name', name, 'n', wins + losses) from pl order by wins + losses desc, wins desc, name limit 1),
    'sharp', (select jsonb_build_object('id', id, 'name', name, 'wins', wins, 'losses', losses) from pl where wins + losses >= 5
              order by wins::numeric / (wins + losses) desc, wins desc, name limit 1),
    'games', (select count(*) from g), 'players', (select count(*) from pl),
    'months', case when p_period !~ '-' then (select jsonb_agg(jsonb_build_object('period', b.period, 'id', b.user_id, 'name', p.username) order by b.period)
                   from public.board_trophies b join public.profiles p on p.id = b.user_id where b.period like p_period || '-%' and b.place = 1) end);
$$;

revoke all on function public.board_recap_data(text, timestamptz, timestamptz) from public, anon, authenticated;

-- Hands out the trophies of every year and month that is over: the year's top three from 2026, the month's top player
-- from January 2027. It waits until noon Central on the 1st, so a game that ended just before midnight and was saved
-- late still counts. Once handed out, a trophy is kept, and the Tavern Keeper announces it (months first, then the year).
-- Safe to run any time: run by pg_cron every 15 minutes.
drop function if exists public.board_awards();

-- the first draft took no argument
create or replace function public.board_awards(p_now timestamptz default now()) returns int  -- p_now: for testing
language plpgsql security definer set search_path = public
as $$
declare
  now_c timestamp := p_now at time zone 'America/Chicago';
  done int := 0;
  y int; mo date; t0 timestamptz; t1 timestamptz;
begin
  for mo in select generate_series(date '2027-01-01', (date_trunc('month', now_c) - interval '1 month')::date, interval '1 month')::date loop
    t0 := mo::timestamp at time zone 'America/Chicago';
    t1 := (mo + interval '1 month')::timestamp at time zone 'America/Chicago';
    if p_now < t1 + interval '12 hours' or exists (select 1 from public.board_trophies where period = to_char(mo, 'YYYY-MM')) then continue; end if;
    insert into public.board_trophies (period, place, user_id, kind, wins, losses)
      select to_char(mo, 'YYYY-MM'), b.place, b.user_id, public.month_sign(extract(month from mo)::int), b.wins, b.losses
      from public.board_top(t0, t1, 1) b
      on conflict do nothing;
    if found then
      insert into public.tavern (kind, name, data) values ('keeper', 'Tavern Keeper', public.board_recap_data(to_char(mo, 'YYYY-MM'), t0, t1));
    end if;
    done := done + 1;
  end loop;
  for y in 2026 .. extract(year from now_c)::int - 1 loop
    t0 := make_timestamp(y, 1, 1, 0, 0, 0) at time zone 'America/Chicago';
    t1 := make_timestamp(y + 1, 1, 1, 0, 0, 0) at time zone 'America/Chicago';
    if p_now < t1 + interval '12 hours' or exists (select 1 from public.board_trophies where period = y::text) then continue; end if;
    insert into public.board_trophies (period, place, user_id, kind, wins, losses)
      select y::text, b.place, b.user_id, public.year_animal(y), b.wins, b.losses from public.board_top(t0, t1, 3) b
      on conflict do nothing;
    if found then
      insert into public.tavern (kind, name, data) values ('keeper', 'Tavern Keeper', public.board_recap_data(y::text, t0, t1));
    end if;
    done := done + 1;
  end loop;
  return done;
end $$;

revoke all on function public.board_awards(timestamptz) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'board-awards';
    perform cron.schedule('board-awards', '*/15 * * * *', 'select public.board_awards()');
  end if;
end $$;

-- 50. The notice box: what each player has unwrapped and read (Dec 22, 2026) --------------------------------------------
-- One row per gift: a trophy ('cup:...', 'board:...', 'arcade:...') or a piece of news ('news:...'). place is the
-- trophy's place when it was shown (0: an Arcade place since lost). Written by the game (loadGifts and giftSeen in app.js) and
-- worth nothing: trophies are handed out elsewhere.
create table if not exists public.gifts_seen (
  user_id uuid not null references public.profiles(id) on delete cascade,
  gift text not null check (char_length(gift) between 1 and 80),
  place smallint not null default 1 check (place between 0 and 3),
  primary key (user_id, gift)
);

alter table public.gifts_seen enable row level security;

drop policy if exists "your own gifts" on public.gifts_seen;

drop policy if exists "your own gifts" on public.gifts_seen;

create policy "your own gifts" on public.gifts_seen for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.gifts_seen from anon, authenticated;

grant select, insert, update on public.gifts_seen to authenticated;

-- 52. A lump of coal for everyone who played in the 2026 Christmas Tournament (Dec 23, 2026) ----------------------------
-- Ruston: only its players, as a thank you for playing. It waits in each one's notice box as a gift.
insert into public.keepsakes (tourney, user_id, kind)
  select e.tourney, e.user_id, 'coal' from public.tourney_entries e join public.tourneys t on t.id = e.tourney where t.slug = 'xmas-2026'
on conflict do nothing;
