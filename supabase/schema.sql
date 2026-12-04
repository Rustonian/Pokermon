-- Pokermon accounts, game history and leaderboard.
-- Run this once in the Supabase SQL Editor (safe to run again).

-- 1. Profiles: one public username per account -------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null
    check (char_length(username) between 3 and 16 and username ~ '^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$'),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_username_lower on public.profiles (lower(username));

alter table public.profiles enable row level security;
drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public" on public.profiles for select using (true);
drop policy if exists "create own profile" on public.profiles;
create policy "create own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "rename own profile" on public.profiles;
create policy "rename own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- 2. Reports: each player reports the result of a game from their own device --
create table if not exists public.match_reports (
  game_id uuid not null,
  reporter uuid not null references public.profiles (id) on delete cascade,
  opponent uuid not null references public.profiles (id) on delete cascade,
  won boolean not null,
  turns int,
  created_at timestamptz not null default now(),
  stats jsonb,                                  -- the game summary badges are worked out from (section 9)
  primary key (game_id, reporter),
  check (reporter <> opponent)
);
alter table public.match_reports add column if not exists stats jsonb;
alter table public.match_reports enable row level security;
-- no policies: reports are only written and read by report_match() below

-- 3. Matches: a game counts once BOTH players' reports agree ------------------
create table if not exists public.matches (
  game_id uuid primary key,
  winner uuid not null references public.profiles (id) on delete cascade,
  loser uuid not null references public.profiles (id) on delete cascade,
  turns int,
  played_at timestamptz not null default now(),
  stats jsonb,                                  -- set only when both players' summaries match
  check (winner <> loser)
);
alter table public.matches add column if not exists stats jsonb;
create index if not exists matches_winner on public.matches (winner);
create index if not exists matches_loser on public.matches (loser);
alter table public.matches enable row level security;
drop policy if exists "matches are public" on public.matches;
create policy "matches are public" on public.matches for select using (true);
-- no insert/update/delete policies: only report_match() can add a match

-- p_stats is the game summary from the reporter's device. It is tidied by match_stats_clean and kept
-- on the match only when both players sent the same one; badges (section 9) are worked out from it.
drop function if exists public.report_match(uuid, uuid, boolean, int);
create or replace function public.report_match(p_game uuid, p_opponent uuid, p_won boolean, p_turns int default null, p_stats jsonb default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  mine public.match_reports;
  theirs public.match_reports;
  added int;
begin
  if me is null then raise exception 'Sign in to save games.'; end if;
  if p_game is null or p_opponent is null or p_won is null or me = p_opponent then raise exception 'Bad game report.'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Pick a username first.'; end if;
  if not exists (select 1 from public.profiles where id = p_opponent) then return 'unranked'; end if;

  insert into public.match_reports (game_id, reporter, opponent, won, turns, stats)
  values (p_game, me, p_opponent, p_won, least(greatest(coalesce(p_turns, 0), 0), 9999), public.match_stats_clean(p_stats, me, p_opponent))
  on conflict (game_id, reporter) do nothing;

  select * into mine from public.match_reports where game_id = p_game and reporter = me;
  select * into theirs from public.match_reports where game_id = p_game and reporter = mine.opponent and opponent = me;
  if not found then return 'pending'; end if;          -- waiting for the other player's report
  if theirs.won = mine.won then return 'disputed'; end if; -- both claim the same result: not counted

  insert into public.matches (game_id, winner, loser, turns, stats)
  values (p_game,
          case when mine.won then me else mine.opponent end,
          case when mine.won then mine.opponent else me end,
          greatest(mine.turns, theirs.turns),
          case when mine.stats = theirs.stats then mine.stats end)
  on conflict (game_id) do nothing;
  get diagnostics added = row_count;
  if added > 0 then
    begin
      perform public.award_badges(p_game);
    exception when others then null;                   -- a badge problem must never lose a result
    end;
  end if;
  return 'recorded';
end $$;
revoke all on function public.report_match(uuid, uuid, boolean, int, jsonb) from public, anon;
grant execute on function public.report_match(uuid, uuid, boolean, int, jsonb) to authenticated;

-- 4. Read-only views the game uses --------------------------------------------
-- streak: how many games in a row the player has won (positive) or lost (negative), counting back from their latest
-- pace: the player's usual time per turn in seconds. For each ranked game it is the time on their clock divided
-- by their share of the turns; the pace is the middle one of those, so one game left overnight does not swing it.
create or replace view public.leaderboard with (security_invoker = true) as
select p.id, p.username,
       count(*) filter (where m.winner = p.id)::int as wins,
       count(*) filter (where m.loser = p.id)::int as losses,
       max(m.played_at) as last_played,
       (select (case when bool_or(q.won) filter (where q.rn = 1) then 1 else -1 end
                * (coalesce(min(q.rn) filter (where q.won <> q.first_won), count(*) + 1) - 1))::int
        from (select (m2.winner = p.id) as won,
                     row_number() over (order by m2.played_at desc, m2.game_id) as rn,
                     first_value(m2.winner = p.id) over (order by m2.played_at desc, m2.game_id) as first_won
              from public.matches m2 where p.id in (m2.winner, m2.loser)) q) as streak,
       (select round((percentile_cont(0.5) within group (order by (m3.stats->'p'->(p.id::text)->>'ms')::numeric / 1000 / (m3.turns / 2.0)))::numeric, 1)
        from public.matches m3
        where p.id in (m3.winner, m3.loser) and m3.turns >= 4 and (m3.stats->'p'->(p.id::text)->>'ms') is not null) as pace
from public.profiles p
join public.matches m on p.id in (m.winner, m.loser)
group by p.id, p.username;

create or replace view public.match_list with (security_invoker = true) as
select m.game_id, m.played_at, m.turns, m.winner, m.loser,
       w.username as winner_name, l.username as loser_name
from public.matches m
join public.profiles w on w.id = m.winner
join public.profiles l on l.id = m.loser;

grant select on public.profiles, public.matches, public.leaderboard, public.match_list to anon, authenticated;
grant insert, update on public.profiles to authenticated;

-- 5. Belt and braces: players can never touch reports or matches directly -----
revoke all on public.match_reports from anon, authenticated;
revoke insert, update, delete, truncate on public.matches from anon, authenticated;
revoke delete, truncate on public.profiles from anon, authenticated;

-- 6. Playtest feedback ---------------------------------------------------------
-- The "Send feedback" link writes here. Anyone can add a note (signed in or not);
-- nobody can read, change or delete notes from the game. Read them in the Supabase
-- Table Editor.
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  name text check (name is null or char_length(name) <= 40),
  message text not null check (char_length(message) between 3 and 2000),
  context jsonb
);
alter table public.feedback enable row level security;
drop policy if exists "anyone can send feedback" on public.feedback;
create policy "anyone can send feedback" on public.feedback for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());
revoke all on public.feedback from anon, authenticated;
grant insert on public.feedback to anon, authenticated;

-- 7. Saved games ---------------------------------------------------------------
-- A game between two signed-in players lives here, so either of them can close the
-- page and come back, and a player can have several games going at once. Both devices
-- run the rules and write the whole game back after each move; `ver` goes up by one
-- with every save, so two devices can never overwrite each other. Both players can
-- read the whole saved game (hands included): this is the trust-your-friends version.
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[A-Z]{4}$'),
  host uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  guest uuid references public.profiles (id) on delete cascade,
  host_name text not null check (char_length(host_name) between 1 and 16),
  guest_name text,
  teams text not null default 'random' check (teams in ('random', 'pick', 'pick3')),
  state jsonb,
  ver int not null default 0,
  status text not null default 'waiting' check (status in ('waiting', 'active', 'over', 'challenge')),
  waiting_on smallint check (waiting_on in (0, 1, 2)),  -- 0 host, 1 guest, 2 both
  turn_no int,
  winner smallint check (winner in (0, 1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (guest is null or guest <> host)
);
create unique index if not exists games_open_code on public.games (code) where status = 'waiting';
create index if not exists games_host on public.games (host);
create index if not exists games_guest on public.games (guest);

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
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists games_touch on public.games;
create trigger games_touch before update on public.games for each row execute function public.games_touch();

alter table public.games enable row level security;
drop policy if exists "players read their games" on public.games;
create policy "players read their games" on public.games for select to authenticated
  using ((select auth.uid()) in (host, guest));
drop policy if exists "start a game" on public.games;
create policy "start a game" on public.games for insert to authenticated
  with check (host = (select auth.uid()));
drop policy if exists "players save their games" on public.games;
create policy "players save their games" on public.games for update to authenticated
  using ((select auth.uid()) in (host, guest)) with check ((select auth.uid()) in (host, guest));
drop policy if exists "host cancels an unjoined game" on public.games;
create policy "host cancels an unjoined game" on public.games for delete to authenticated
  using (host = (select auth.uid()) and status = 'waiting');

-- players can only fill in the columns the game needs; who is playing is set by the database
revoke all on public.games from anon, authenticated;
grant select, delete on public.games to authenticated;
grant insert (code, host_name, teams) on public.games to authenticated;
grant update (state, ver, status, waiting_on, turn_no, winner) on public.games to authenticated;

-- join a friend's game by its room code; returns the game id, or null when no saved game has that code
create or replace function public.join_game(p_code text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text;
  gid uuid;
begin
  if me is null then raise exception 'Sign in to join this game.'; end if;
  select username into nm from public.profiles where id = me;
  if nm is null then raise exception 'Pick a username first.'; end if;
  select id into gid from public.games
    where code = upper(p_code) and status in ('waiting', 'active') and me in (host, guest)
    order by created_at desc limit 1;
  if gid is not null then return gid; end if;   -- already in it: just open it
  update public.games set guest = me, guest_name = nm, status = 'active', ver = ver + 1
    where code = upper(p_code) and status = 'waiting' and guest is null and host <> me
    returning id into gid;
  return gid;
end $$;
revoke all on function public.join_game(text) from public, anon;
grant execute on function public.join_game(text) to authenticated;

-- lets the join screen tell a saved game (sign in to join) from a live room, before signing in
create or replace function public.game_open(p_code text)
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.games where code = upper(p_code) and status = 'waiting'); $$;
revoke all on function public.game_open(text) from public;
grant execute on function public.game_open(text) to anon, authenticated;

-- 8. Challenges ----------------------------------------------------------------
-- A signed-in player can challenge another player from the leaderboard. A challenge is a row in
-- `games` with status 'challenge': the challenger is the host, the challenged player is the guest.
-- The challenged player accepts (it becomes an ordinary saved game) or declines (the row is
-- deleted). The challenger can withdraw it the same way. Limits: one open challenge between any
-- two players, 5 open challenges per challenger, and a challenge expires after 7 days.
alter table public.games drop constraint if exists games_status_check;
alter table public.games add constraint games_status_check check (status in ('waiting', 'active', 'over', 'challenge'));
create unique index if not exists games_open_challenge on public.games (least(host, guest), greatest(host, guest)) where status = 'challenge';

drop policy if exists "players drop an open challenge" on public.games;
create policy "players drop an open challenge" on public.games for delete to authenticated
  using ((select auth.uid()) in (host, guest) and status = 'challenge');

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
  if p_teams is null or p_teams not in ('random', 'pick', 'pick3') then raise exception 'Pick a game mode.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));  -- one challenge at a time per challenger
  delete from public.games where status = 'challenge' and created_at < now() - interval '7 days';
  if exists (select 1 from public.games where status = 'challenge' and host = me and guest = p_opponent) then
    raise exception 'You already have an open challenge to %.', them;
  end if;
  if exists (select 1 from public.games where status = 'challenge' and host = p_opponent and guest = me) then
    raise exception '% has already challenged you. Answer it under Your games.', them;
  end if;
  if (select count(*) from public.games where status = 'challenge' and host = me) >= 5 then
    raise exception 'You have 5 open challenges. Wait for an answer or withdraw one first.';
  end if;

  begin
    insert into public.games (code, host, guest, host_name, guest_name, teams, status)
    values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
            me, p_opponent, nm, them, p_teams, 'challenge')
    returning id into gid;
  exception when unique_violation then
    raise exception 'You and % already have an open challenge.', them;
  end;
  return gid;
end $$;
revoke all on function public.challenge(uuid, text) from public, anon;
grant execute on function public.challenge(uuid, text) to authenticated;

-- the challenged player accepts: the challenge becomes a saved game, dealt when either player opens it
create or replace function public.accept_challenge(p_game uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  gid uuid;
begin
  if me is null then raise exception 'Sign in to accept this challenge.'; end if;
  update public.games set status = 'active', ver = ver + 1
    where id = p_game and guest = me and status = 'challenge' and created_at >= now() - interval '7 days'
    returning id into gid;
  if gid is null then raise exception 'That challenge is no longer open.'; end if;
  return gid;
end $$;
revoke all on function public.accept_challenge(uuid) from public, anon;
grant execute on function public.accept_challenge(uuid) to authenticated;

-- 9. Badges and player profiles --------------------------------------------------
-- Badges are earned in ranked games only and are handed out by the database when a match is
-- recorded. Most need the game summary both devices send with their result (see report_match);
-- a match recorded without one (an old copy of the game, or two summaries that differ) still
-- counts as a win and a loss, and toward Veteran, but earns nothing else.
--   dumb_luck          win with Village Idiot on your team
--   patient_zero       The Plague infects a whole team that has not lost a Player yet (win or lose)
--   not_today          win with one Player left, at 30 HP or less
--   flawless           win without losing a Player
--   blitz              win in under 25 turns (Classic), 28 (Pick 5) or 17 (Pick 3)
--   darwin_award       lose when Village Idiot's Faceplant knocks out your own last Player
--   rage_quit          forfeit 5 ranked games
--   peacock            use Vanity Flex 3 times in one game and win
--   overkill           knock out a Player that has 10 HP left with an attack doing 100 or more (win or lose)
--   double_kill        knock out 2 of the other player's Players in one turn (win or lose)
--   triple_kill        knock out 3 or more of the other player's Players in one turn (win or lose); also gives double_kill
--   bench_warmer       win with at least 3 Players still on your Bench that never stood in the Arena
--   marathon           win a game of 60 turns or more
--   headhunter_1/2/3   10 / 100 / 1,000 knockouts
--   veteran_1/2/3      10 / 50 / 250 ranked games
--   collector          win with every Player in the roster
-- A forfeit counts as a win and toward Veteran and Headhunter. The only other badges a forfeited game can
-- give are Patient Zero and Overkill (already earned on the table) and Rage Quit.
create table if not exists public.badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  badge text not null,
  game_id uuid,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge)
);
alter table public.badges enable row level security;
drop policy if exists "badges are public" on public.badges;
create policy "badges are public" on public.badges for select using (true);
revoke all on public.badges from anon, authenticated;
grant select on public.badges to anon, authenticated;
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
      'warm', least(greatest(coalesce((x->>'warm')::int, 0), 0), 9),
      'ms', case when x->>'ms' is not null then least(greatest((x->>'ms')::bigint, 0), 31536000000) end));  -- time on the player's clock; null before clocks existed
  end loop;
  return jsonb_build_object('v', 1,
    'mode', case when s->>'mode' in ('random', 'pick', 'pick3') then s->>'mode' else 'random' end,
    'forfeit', coalesce((s->>'forfeit')::boolean, false),
    'roster', (select coalesce(jsonb_agg(left(t, 40) order by t), '[]'::jsonb) from jsonb_array_elements_text(s->'roster') t),
    'p', seats);
exception when others then
  return null;
end $$;
revoke all on function public.match_stats_clean(jsonb, uuid, uuid) from public, anon, authenticated;

-- knockouts: every opposing Player knocked out in the player's ranked games
create or replace function public.player_knockouts(p_user uuid)
returns int
language sql stable security definer set search_path = public
as $$
  select coalesce(sum(((m.stats->'p'->((case when m.winner = p_user then m.loser else m.winner end)::text))->>'lost')::int), 0)::int
  from public.matches m where p_user in (m.winner, m.loser) and m.stats is not null;
$$;
revoke all on function public.player_knockouts(uuid) from public, anon, authenticated;

-- the Players this player has won with (forfeits left out), for Collector
create or replace function public.player_won_with(p_user uuid)
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(distinct t order by t), '{}')
  from public.matches m, jsonb_array_elements_text(m.stats->'p'->(p_user::text)->'team') t
  where m.winner = p_user and m.stats is not null and not (m.stats->>'forfeit')::boolean;
$$;
revoke all on function public.player_won_with(uuid) from public, anon, authenticated;

create or replace function public.badge_give(p_user uuid, p_badge text, p_game uuid)
returns void
language sql security definer set search_path = public
as $$ insert into public.badges (user_id, badge, game_id) values (p_user, p_badge, p_game) on conflict do nothing; $$;
revoke all on function public.badge_give(uuid, text, uuid) from public, anon, authenticated;

-- called by report_match the moment a match is recorded
create or replace function public.award_badges(p_game uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  m public.matches;
  s jsonb; w jsonb; l jsonb;
  u uuid;
  n int;
begin
  select * into m from public.matches where game_id = p_game;
  if not found then return; end if;

  foreach u in array array[m.winner, m.loser] loop
    select count(*) into n from public.matches where u in (winner, loser);
    if n >= 10 then perform public.badge_give(u, 'veteran_1', p_game); end if;
    if n >= 50 then perform public.badge_give(u, 'veteran_2', p_game); end if;
    if n >= 250 then perform public.badge_give(u, 'veteran_3', p_game); end if;
    n := public.player_knockouts(u);
    if n >= 10 then perform public.badge_give(u, 'headhunter_1', p_game); end if;
    if n >= 100 then perform public.badge_give(u, 'headhunter_2', p_game); end if;
    if n >= 1000 then perform public.badge_give(u, 'headhunter_3', p_game); end if;
  end loop;

  s := m.stats;
  if s is null then return; end if;
  w := s->'p'->(m.winner::text);
  l := s->'p'->(m.loser::text);
  if (w->>'pz')::boolean then perform public.badge_give(m.winner, 'patient_zero', p_game); end if;
  if (l->>'pz')::boolean then perform public.badge_give(m.loser, 'patient_zero', p_game); end if;
  if (w->>'ok')::boolean then perform public.badge_give(m.winner, 'overkill', p_game); end if;
  if (l->>'ok')::boolean then perform public.badge_give(m.loser, 'overkill', p_game); end if;
  if (w->>'mk')::int >= 2 then perform public.badge_give(m.winner, 'double_kill', p_game); end if;
  if (l->>'mk')::int >= 2 then perform public.badge_give(m.loser, 'double_kill', p_game); end if;
  if (w->>'mk')::int >= 3 then perform public.badge_give(m.winner, 'triple_kill', p_game); end if;
  if (l->>'mk')::int >= 3 then perform public.badge_give(m.loser, 'triple_kill', p_game); end if;
  if (s->>'forfeit')::boolean then
    select count(*) into n from public.matches x where x.loser = m.loser and (x.stats->>'forfeit')::boolean;
    if n >= 5 then perform public.badge_give(m.loser, 'rage_quit', p_game); end if;
    return;
  end if;

  if (l->>'dar')::boolean then perform public.badge_give(m.loser, 'darwin_award', p_game); end if;
  if (w->>'flex')::int >= 3 then perform public.badge_give(m.winner, 'peacock', p_game); end if;
  if (w->>'warm')::int >= 3 then perform public.badge_give(m.winner, 'bench_warmer', p_game); end if;
  if m.turns >= 60 then perform public.badge_give(m.winner, 'marathon', p_game); end if;
  if w->'team' ? 'village_idiot' then perform public.badge_give(m.winner, 'dumb_luck', p_game); end if;
  if (w->>'left')::int = 1 and (w->>'hp')::int <= 30 then perform public.badge_give(m.winner, 'not_today', p_game); end if;
  if (w->>'lost')::int = 0 then perform public.badge_give(m.winner, 'flawless', p_game); end if;
  if m.turns > 0 and m.turns < (case s->>'mode' when 'pick3' then 17 when 'pick' then 28 else 25 end) then
    perform public.badge_give(m.winner, 'blitz', p_game);
  end if;

  -- Collector: every Player in the roster the game was played with
  if jsonb_array_length(s->'roster') >= 20
     and (select array_agg(t) from jsonb_array_elements_text(s->'roster') t) <@ public.player_won_with(m.winner) then
    perform public.badge_give(m.winner, 'collector', p_game);
  end if;
end $$;
revoke all on function public.award_badges(uuid) from public, anon, authenticated;

-- Everything a profile card shows about one player. "vs" is the viewer's own record against them.
-- pace is the player's usual seconds per turn; pace25 and pace75 are the quartiles across all players
-- with a pace (the game shows a rabbit below pace25 and a turtle above pace75).
create or replace function public.player_profile(p_user uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with lb as (
    select id, wins, losses, streak, pace, row_number() over (order by wins desc, losses asc, username asc) as rank from public.leaderboard
  )
  select jsonb_build_object(
    'id', p.id, 'username', p.username, 'joined', p.created_at,
    'wins', coalesce(lb.wins, 0), 'losses', coalesce(lb.losses, 0), 'streak', coalesce(lb.streak, 0),
    'pace', lb.pace,
    'pace25', (select percentile_cont(0.25) within group (order by pace) from lb where pace is not null),
    'pace75', (select percentile_cont(0.75) within group (order by pace) from lb where pace is not null),
    'rank', lb.rank, 'ranked', (select count(*) from lb),
    'knockouts', public.player_knockouts(p.id),
    'forfeits', (select count(*) from public.matches x where x.loser = p.id and (x.stats->>'forfeit')::boolean),
    'won_with', to_jsonb(public.player_won_with(p.id)),
    'badges', coalesce((select jsonb_object_agg(b.badge, jsonb_build_object('at', b.earned_at, 'game', b.game_id)) from public.badges b where b.user_id = p.id), '{}'::jsonb),
    'vs', case when auth.uid() is not null and auth.uid() <> p.id then jsonb_build_object(
      'wins', (select count(*) from public.matches x where x.winner = auth.uid() and x.loser = p.id),
      'losses', (select count(*) from public.matches x where x.loser = auth.uid() and x.winner = p.id)) end)
  from public.profiles p left join lb on lb.id = p.id
  where p.id = p_user;
$$;
revoke all on function public.player_profile(uuid) from public;
grant execute on function public.player_profile(uuid) to anon, authenticated;
