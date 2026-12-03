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
  primary key (game_id, reporter),
  check (reporter <> opponent)
);
alter table public.match_reports enable row level security;
-- no policies: reports are only written and read by report_match() below

-- 3. Matches: a game counts once BOTH players' reports agree ------------------
create table if not exists public.matches (
  game_id uuid primary key,
  winner uuid not null references public.profiles (id) on delete cascade,
  loser uuid not null references public.profiles (id) on delete cascade,
  turns int,
  played_at timestamptz not null default now(),
  check (winner <> loser)
);
create index if not exists matches_winner on public.matches (winner);
create index if not exists matches_loser on public.matches (loser);
alter table public.matches enable row level security;
drop policy if exists "matches are public" on public.matches;
create policy "matches are public" on public.matches for select using (true);
-- no insert/update/delete policies: only report_match() can add a match

create or replace function public.report_match(p_game uuid, p_opponent uuid, p_won boolean, p_turns int default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  mine public.match_reports;
  theirs public.match_reports;
begin
  if me is null then raise exception 'Sign in to save games.'; end if;
  if p_game is null or p_opponent is null or p_won is null or me = p_opponent then raise exception 'Bad game report.'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Pick a username first.'; end if;
  if not exists (select 1 from public.profiles where id = p_opponent) then return 'unranked'; end if;

  insert into public.match_reports (game_id, reporter, opponent, won, turns)
  values (p_game, me, p_opponent, p_won, least(greatest(coalesce(p_turns, 0), 0), 9999))
  on conflict (game_id, reporter) do nothing;

  select * into mine from public.match_reports where game_id = p_game and reporter = me;
  select * into theirs from public.match_reports where game_id = p_game and reporter = mine.opponent and opponent = me;
  if not found then return 'pending'; end if;          -- waiting for the other player's report
  if theirs.won = mine.won then return 'disputed'; end if; -- both claim the same result: not counted

  insert into public.matches (game_id, winner, loser, turns)
  values (p_game,
          case when mine.won then me else mine.opponent end,
          case when mine.won then mine.opponent else me end,
          greatest(mine.turns, theirs.turns))
  on conflict (game_id) do nothing;
  return 'recorded';
end $$;
revoke all on function public.report_match(uuid, uuid, boolean, int) from public, anon;
grant execute on function public.report_match(uuid, uuid, boolean, int) to authenticated;

-- 4. Read-only views the game uses --------------------------------------------
create or replace view public.leaderboard with (security_invoker = true) as
select p.id, p.username,
       count(*) filter (where m.winner = p.id)::int as wins,
       count(*) filter (where m.loser = p.id)::int as losses,
       max(m.played_at) as last_played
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
