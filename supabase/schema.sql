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
