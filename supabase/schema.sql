-- Motley52 accounts, game history and leaderboard.
-- Run this once in the Supabase SQL Editor (safe to run again).

-- 1. Profiles: one public username per account -------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null
    check (char_length(username) between 3 and 16 and username ~ '^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$'),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_username_lower on public.profiles (lower(username));
-- The player's crest: six picks (shape, pattern, two field colors, center, center color). Looks only.
-- The lists match crest.js. The two field colors differ. Null means the player has not saved one yet, and
-- the game draws the starter crest. Players save a crest only through set_crest() (section 16), which also
-- checks they own every piece of it.
alter table public.profiles add column if not exists crest jsonb;
-- the player's favorite beer (section 17): one of the 52 on tap, or null
alter table public.profiles add column if not exists fav_beer text;
-- the favorite deck (Dec 22): the one a player's challenges start on. None picked is the Classic deck. deck_check still decides who may deal it
alter table public.profiles add column if not exists fav_deck text;
alter table public.profiles drop constraint if exists profiles_fav_deck_check;
alter table public.profiles add constraint profiles_fav_deck_check check (fav_deck is null or fav_deck in ('classic', 'space'));
-- the trophies shown beside a player's name on the leaderboard: up to nine, picked once they have more than that (troKey in app.js). Null: none
-- picked, the newest show. Only a choice: which trophies a player has is read from the trophies themselves
alter table public.profiles add column if not exists lb_trophies text[];
alter table public.profiles drop constraint if exists profiles_lb_trophies_check;
alter table public.profiles add constraint profiles_lb_trophies_check check (lb_trophies is null or (cardinality(lb_trophies) <= 9 and char_length(array_to_string(lb_trophies, ',', '')) <= 400));
alter table public.profiles drop constraint if exists profiles_crest_check;
alter table public.profiles add constraint profiles_crest_check check (crest is null or (
  jsonb_typeof(crest) = 'object'
  and crest - array['s', 'p', 'a', 'b', 'c', 'k'] = '{}'::jsonb
  and coalesce(crest->>'s' in ('shield', 'round', 'banner', 'diamond', 'kite', 'hex', 'point', 'seal'), false)
  and coalesce(crest->>'p' in ('split', 'diagonal', 'chevron', 'quarters', 'checkers', 'stripes', 'argyle', 'plain'), false)
  and coalesce(crest->>'a' in ('crimson', 'royal', 'forest', 'purple', 'teal', 'orange', 'black', 'gold', 'silver', 'bone'), false)
  and coalesce(crest->>'b' in ('crimson', 'royal', 'forest', 'purple', 'teal', 'orange', 'black', 'gold', 'silver', 'bone'), false)
  and coalesce(crest->>'c' in ('letter', 'crown', 'sword', 'star', 'spade', 'heart', 'club', 'diamond', 'bomb', 'nuke', 'skull', 'bolt',
    'tomb', 'flag', 'target', 'flame', 'horseshoe', 'acorn', 'swords', 'medal', 'feather', 'gem'), false)
  and coalesce(crest->>'k' in ('gold', 'silver', 'bone', 'black'), false)
  and crest->>'a' <> crest->>'b'));

alter table public.profiles enable row level security;
drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public" on public.profiles for select using (true);
drop policy if exists "create own profile" on public.profiles;
create policy "create own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "rename own profile" on public.profiles;
create policy "rename own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- The Tavern Regulars (section 19): ten house players the tavern-keeper function plays. Defined here, early,
-- because report_match and duel_block (below) look them up. Players can read this table; only the keeper writes it.
create table if not exists public.regulars (
  id uuid primary key references public.profiles (id) on delete cascade,
  key text not null unique,                     -- the persona in supabase/functions/tavern-keeper/regulars.ts
  lore text,                                    -- one line shown on their profile
  here_until timestamptz,                       -- in the Tavern until then
  next_visit timestamptz,                       -- not back before then
  data jsonb not null default '{}'::jsonb       -- the keeper's own notes (games it said good game in, and so on)
);
alter table public.regulars enable row level security;
revoke all on public.regulars from anon, authenticated;
grant select (id, key, lore, here_until) on public.regulars to authenticated;
drop policy if exists "regulars are public" on public.regulars;
create policy "regulars are public" on public.regulars for select to authenticated using (true);
create or replace function public.is_regular(p uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.regulars where id = p) $$;
revoke all on function public.is_regular(uuid) from public, anon;
grant execute on function public.is_regular(uuid) to authenticated;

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
alter table public.matches add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space', 'motley')); -- section 34
create index if not exists matches_winner on public.matches (winner);
create index if not exists matches_loser on public.matches (loser);
alter table public.matches enable row level security;
drop policy if exists "matches are public" on public.matches;
create policy "matches are public" on public.matches for select using (true);
-- no insert/update/delete policies: only report_match() can add a match

-- Which games count on the leaderboard (wins, losses, rank), since Dec 15 2026: the first game a pair STARTS each
-- day, Central time. A game is judged by the day it began, so an unranked game that runs past midnight stays
-- unranked. A ranked game that runs past midnight uses up every day it touches: no other game the pair starts on
-- those days is ranked. Put another way, two ranked games of a pair never share a day. The answer is worked out once,
-- when the result is saved (report_match), and kept in `ranked`.
-- Every game is still saved and still counts for badges, pace, game history and the head-to-head record on a profile.
alter table public.matches add column if not exists began_at timestamptz;  -- when it was dealt (from game_log, section 24)
alter table public.matches add column if not exists ended_at timestamptz;  -- when it finished (played_at is when both reports were in)
alter table public.matches add column if not exists ranked boolean;

-- the day a moment falls in, Central time
create or replace function public.rank_day(t timestamptz) returns date
language sql immutable as $$ select (t at time zone 'America/Chicago')::date $$;

-- The old rules, kept only to fill in `ranked` for games saved before that: the first game to FINISH each day from
-- Dec 8 2026, and one a week (Monday to Sunday) before then. Old standings don't change.
create or replace function public.rank_week(t timestamptz) returns timestamp
language sql immutable as $$
  select case when t >= timestamptz '2026-12-08 00:00:00 America/Chicago'
              then date_trunc('day', t at time zone 'America/Chicago')
              else date_trunc('week', t at time zone 'America/Chicago') end
$$;

update public.matches m set ranked = q.r
from (select game_id, row_number() over (partition by least(winner, loser), greatest(winner, loser), public.rank_week(played_at)
                                         order by played_at, game_id) = 1 as r from public.matches) q
where q.game_id = m.game_id and m.ranked is null;

create or replace function public.match_ranked(p_game uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select ranked from public.matches where game_id = p_game), false) $$;
revoke all on function public.match_ranked(uuid) from public, anon, authenticated;

-- would a game these two began then and finished then be ranked? Not if it shares a day with one that already is.
create or replace function public.pair_day_free(p_a uuid, p_b uuid, p_began timestamptz, p_ended timestamptz) returns boolean
language sql stable security definer set search_path = public
as $$
  select not exists (
    select 1 from public.matches x
    where x.ranked and least(x.winner, x.loser) = least(p_a, p_b) and greatest(x.winner, x.loser) = greatest(p_a, p_b)
      and public.rank_day(coalesce(x.ended_at, x.played_at)) >= public.rank_day(p_began)
      and public.rank_day(coalesce(x.began_at, x.ended_at, x.played_at)) <= public.rank_day(p_ended))
$$;
revoke all on function public.pair_day_free(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;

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
  t0 timestamptz; t1 timestamptz;               -- when the game began and ended
begin
  if me is null then raise exception 'Sign in to save games.'; end if;
  if p_game is null or p_opponent is null or p_won is null or me = p_opponent then raise exception 'Bad game report.'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Pick a username first.'; end if;
  if not exists (select 1 from public.profiles where id = p_opponent) then return 'unranked'; end if;
  -- games against a Tavern Regular (section 19) are friendlies: no leaderboard, badges or coins
  if public.is_regular(me) or public.is_regular(p_opponent) then return 'unranked'; end if;

  insert into public.match_reports (game_id, reporter, opponent, won, turns, stats)
  values (p_game, me, p_opponent, p_won, least(greatest(coalesce(p_turns, 0), 0), 9999), public.match_stats_clean(p_stats, me, p_opponent))
  on conflict (game_id, reporter) do nothing;

  select * into mine from public.match_reports where game_id = p_game and reporter = me;
  select * into theirs from public.match_reports where game_id = p_game and reporter = mine.opponent and opponent = me;
  if not found then return 'pending'; end if;          -- waiting for the other player's report
  if theirs.won = mine.won then return 'disputed'; end if; -- both claim the same result: not counted

  -- the start comes from the dealing device's clock, so it is held between the saved game's creation and the end
  select x.ended_at, greatest(coalesce(x.began_at, g.created_at), g.created_at) into t1, t0
    from public.game_log x left join public.games g on g.id = x.game where x.gid = p_game;
  t1 := coalesce(t1, now()); t0 := least(coalesce(t0, t1), t1);

  insert into public.matches (game_id, winner, loser, turns, stats, deck, began_at, ended_at, ranked)
  values (p_game,
          case when mine.won then me else mine.opponent end,
          case when mine.won then mine.opponent else me end,
          greatest(mine.turns, theirs.turns),
          case when mine.stats = theirs.stats then mine.stats end,
          case when 'motley' in (mine.stats->>'deck', theirs.stats->>'deck') then 'motley' when 'space' in (mine.stats->>'deck', theirs.stats->>'deck') then 'space' else 'classic' end,
          t0, t1, public.pair_day_free(me, mine.opponent, t0, t1))
  on conflict (game_id) do nothing;
  get diagnostics added = row_count;
  if added > 0 then
    begin
      perform public.award_badges(p_game);
    exception when others then null;                   -- a badge problem must never lose a result
    end;
    begin                                              -- coins for the game (section 16)
      if coalesce((mine.stats->>'forfeit')::boolean, false) or coalesce((theirs.stats->>'forfeit')::boolean, false) then
        if public.match_ranked(p_game) then            -- a forfeit: 1 to the winner of a ranked game, nothing otherwise
          perform public.coin_give((select winner from public.matches where game_id = p_game), 1, 'win', p_game::text);
        end if;
      elsif public.match_ranked(p_game) then           -- ranked (the pair's first game today): 2 to the winner, 1 to the loser
        perform public.coin_give((select winner from public.matches where game_id = p_game), 2, 'win', p_game::text);
        perform public.coin_give((select loser from public.matches where game_id = p_game), 1, 'loss', p_game::text);
      else                                             -- unranked (a later game that day): 1 to the winner
        perform public.coin_give((select winner from public.matches where game_id = p_game), 1, 'win', p_game::text);
      end if;
    exception when others then null;                   -- nor a coin problem
    end;
  end if;
  if not public.match_ranked(p_game) then return 'repeat'; end if; -- saved, but not the first game they started that day
  return 'recorded';
end $$;
revoke all on function public.report_match(uuid, uuid, boolean, int, jsonb) from public, anon;
grant execute on function public.report_match(uuid, uuid, boolean, int, jsonb) to authenticated;

-- 4. Read-only views the game uses --------------------------------------------
-- The leaderboard runs by the calendar (Dec 18, 2026): `leaderboard` is this year's board and clears on Jan 1,
-- `leaderboard_month` (section 34) is this month's and clears on the 1st. A ranked game belongs to the month and year it
-- ENDED, Central time (the same moment that decides its ranked day). Ties: fewer losses, then whoever reached their win
-- total first (the earlier last win), then the name. board_awards() (section 37) hands out the trophies.
create or replace function public.board_from(p_unit text) returns timestamptz   -- the start of this year or month
language sql stable as $$ select date_trunc(p_unit, now() at time zone 'America/Chicago') at time zone 'America/Chicago' $$;
-- streak: how many games in a row the player has won (positive) or lost (negative), counting back from their latest
--   to END (played_at is when both reports were in, which can be hours later)
-- pace: the player's usual time per turn in seconds. For each ranked game it is the time on their clock divided
-- by their share of the turns; the pace is the middle one of those, so one game left overnight does not swing it.
-- Off the board (Dec 31, 2026): a player listed in board_out holds no official rank from `since` on. They still play
-- ranked games, and those still count for whoever they play. On the boards everyone else is numbered as if they were not
-- there, and nobody but the player sees their row. No rank on their profile, no crown, no Grandmaster or Underdog, and no
-- leaderboard trophy for a month or year that ends after `since`. Only the database owner adds or removes a row.
create table if not exists public.board_out (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  since timestamptz not null default now()
);
alter table public.board_out enable row level security;
drop policy if exists "who is off the board is public" on public.board_out;
create policy "who is off the board is public" on public.board_out for select using (true);
revoke all on public.board_out from anon, authenticated;
grant select on public.board_out to anon, authenticated;
create or replace function public.board_off(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.board_out o where o.user_id = p_user and o.since <= now()) $$;
revoke all on function public.board_off(uuid) from public;
grant execute on function public.board_off(uuid) to anon, authenticated;
-- board_all: every player with a game this year, `off` for the ones above. The game reads `leaderboard` below, never this.
create or replace view public.board_all with (security_invoker = true) as
select p.id, p.username,
       count(*) filter (where m.winner = p.id and m.ranked)::int as wins,   -- first game per pair per day only, this year
       count(*) filter (where m.loser = p.id and m.ranked)::int as losses,
       max(m.played_at) as last_played,
       (select (case when bool_or(q.won) filter (where q.rn = 1) then 1 else -1 end
                * (coalesce(min(q.rn) filter (where q.won <> q.first_won), count(*) + 1) - 1))::int
        from (select (m2.winner = p.id) as won,
                     row_number() over (order by coalesce(m2.ended_at, m2.played_at) desc, m2.played_at desc, m2.game_id) as rn,
                     first_value(m2.winner = p.id) over (order by coalesce(m2.ended_at, m2.played_at) desc, m2.played_at desc, m2.game_id) as first_won
              from public.matches m2 where p.id in (m2.winner, m2.loser)) q) as streak,
       (select round((percentile_cont(0.5) within group (order by (m3.stats->'p'->(p.id::text)->>'ms')::numeric / 1000 / (m3.turns / 2.0)))::numeric, 1)
        from public.matches m3
        where p.id in (m3.winner, m3.loser) and m3.turns >= 4 and (m3.stats->'p'->(p.id::text)->>'ms') is not null) as pace,
       p.crest,
       max(coalesce(m.ended_at, m.played_at)) filter (where m.winner = p.id and m.ranked) as reached,  -- for ties
       exists (select 1 from public.board_out o where o.user_id = p.id and o.since <= now()) as off
from public.profiles p
join public.matches m on p.id in (m.winner, m.loser)
where coalesce(m.ended_at, m.played_at) >= public.board_from('year')
group by p.id, p.username, p.crest;
grant select on public.board_all to anon, authenticated;
-- what the game shows: the same, without the players who are off the board, except that each of them sees their own row
create or replace view public.leaderboard with (security_invoker = true) as
select b.id, b.username, b.wins, b.losses, b.last_played, b.streak, b.pace, b.crest, b.reached, b.off
from public.board_all b
where not b.off or b.id = auth.uid();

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
-- nobody can change or delete notes from the game, and only admins can read them there (section 42).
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
  tourney uuid,                                 -- set on a tournament match (section 10); players cannot write these two
  tmatch text,
  check (guest is null or guest <> host)
);
alter table public.games add column if not exists tourney uuid;
alter table public.games add column if not exists tmatch text;
-- true on a game that began as a challenge (section 8): the deck wears the challenger's crest. Players cannot write it.
alter table public.games add column if not exists chal boolean not null default false;
-- false on a match of a player-hosted tournament (section 61): it is dealt like any game with that deck. The yearly tournaments (true) wear their Christmas
-- or summer clothes whatever the date. Set by tourney_ready; players cannot write it.
alter table public.games add column if not exists tskin boolean not null default true;
-- game modes (Ruston, Dec 30, 2026): Pick 5 ('pick') took the place of Wild Hearts. 'wild' is retired and only stays allowed for games saved with it
alter table public.games drop constraint if exists games_teams_check;
alter table public.games add constraint games_teams_check check (teams in ('random', 'pick', 'pick3', 'wild'));
alter table public.games add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space', 'motley')); -- which deck it is dealt from (section 34). Only challenge() and duel_answer() set it, after checking the challenger owns the deck.
create unique index if not exists games_open_code on public.games (code) where status = 'waiting';
create index if not exists games_host on public.games (host);
create index if not exists games_guest on public.games (guest);

-- Two players can only have one game going between them at a time (tournament matches aside). True when
-- they have another game in progress, or an open challenge, besides p_skip. Checked when a challenge is
-- sent or accepted, when a friend joins by room code, and when a finished game is restarted (rematch).
create or replace function public.games_pair_busy(p_a uuid, p_b uuid, p_skip uuid default null)
returns boolean
language sql stable set search_path = public
as $$
  select exists (select 1 from public.games
    where least(host, guest) = least(p_a, p_b) and greatest(host, guest) = greatest(p_a, p_b)
      and tourney is null and id is distinct from p_skip
      and (status = 'active' or (status = 'challenge' and created_at >= now() - interval '7 days')));
$$;
revoke all on function public.games_pair_busy(uuid, uuid, uuid) from public, anon;
grant execute on function public.games_pair_busy(uuid, uuid, uuid) to authenticated;
-- one at a time per pair of players, so two of those checks can never pass each other
create or replace function public.games_pair_lock(p_a uuid, p_b uuid)
returns void
language sql set search_path = public
as $$ select pg_advisory_xact_lock(hashtextextended(least(p_a, p_b)::text || greatest(p_a, p_b)::text, 1)); $$;
revoke all on function public.games_pair_lock(uuid, uuid) from public, anon;
grant execute on function public.games_pair_lock(uuid, uuid) to authenticated;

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
  h uuid;
  hn text;
begin
  if me is null then raise exception 'Sign in to join this game.'; end if;
  select username into nm from public.profiles where id = me;
  if nm is null then raise exception 'Pick a username first.'; end if;
  select id into gid from public.games
    where code = upper(p_code) and status in ('waiting', 'active') and me in (host, guest)
    order by created_at desc limit 1;
  if gid is not null then return gid; end if;   -- already in it: just open it
  select host, host_name into h, hn from public.games
    where code = upper(p_code) and status = 'waiting' and guest is null and host <> me;
  if h is null then return null; end if;
  perform public.games_pair_lock(h, me);
  if public.games_pair_busy(h, me) then
    raise exception 'You and % already have a game or a challenge going. Finish that one first.', hn;
  end if;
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
-- two players, 20 open challenges per challenger, and a challenge expires after 7 days. A challenge
-- cannot be sent or accepted while the two players have a game in progress (games_pair_busy, section 7).
alter table public.games drop constraint if exists games_status_check;
alter table public.games add constraint games_status_check check (status in ('waiting', 'active', 'over', 'challenge'));
create unique index if not exists games_open_challenge on public.games (least(host, guest), greatest(host, guest)) where status = 'challenge';

drop policy if exists "players drop an open challenge" on public.games;
create policy "players drop an open challenge" on public.games for delete to authenticated
  using ((select auth.uid()) in (host, guest) and status = 'challenge');

drop function if exists public.challenge(uuid, text); -- before decks (section 34)
create or replace function public.challenge(p_opponent uuid, p_teams text default 'random', p_deck text default 'classic')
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
  if public.is_regular(p_opponent) then raise exception 'The Tavern Regulars have left and take no new duels.'; end if;
  if exists (select 1 from public.chat_mutes where user_id = p_opponent and other = me) then raise exception '% isn''t taking challenges from you.', them; end if;   -- blocked (section 67)
  if p_teams is null or p_teams not in ('random', 'pick3', 'pick') then raise exception 'Pick a game mode.'; end if;
  perform public.deck_check(me, p_deck);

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
  if (select count(*) from public.games where status = 'challenge' and host = me) >= 20 then
    raise exception 'You have 20 open challenges. Wait for an answer or withdraw one first.';
  end if;

  begin
    insert into public.games (code, host, guest, host_name, guest_name, teams, status, chal, deck)
    values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
            me, p_opponent, nm, them, p_teams, 'challenge', true, p_deck)
    returning id into gid;
  exception when unique_violation then
    raise exception 'You and % already have an open challenge.', them;
  end;
  return gid;
end $$;
revoke all on function public.challenge(uuid, text, text) from public, anon;
grant execute on function public.challenge(uuid, text, text) to authenticated;

-- the challenged player accepts: the challenge becomes a saved game, dealt when either player opens it
create or replace function public.accept_challenge(p_game uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  gid uuid;
  h uuid;
  hn text;
begin
  if me is null then raise exception 'Sign in to accept this challenge.'; end if;
  select host, host_name into h, hn from public.games where id = p_game and guest = me and status = 'challenge';
  if h is not null then
    perform public.games_pair_lock(h, me);
    if public.games_pair_busy(h, me, p_game) then
      raise exception 'You and % already have a game going. Finish it, then accept this challenge.', hn;
    end if;
  end if;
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
--   bomb               knock out 2 of the other player's Players in one turn (win or lose)
--   nuke               knock out 3 or more of the other player's Players in one turn (win or lose); also gives bomb
--   double_kill        one of your Players knocks out 2 of the other player's Players over the game (win or lose)
--   triple_kill        the same Player knocks out 3 (win or lose); also gives double_kill
--   quadruple_kill     the same Player knocks out 4 (win or lose); also gives triple_kill and double_kill
--   squad_wipe         the same Player knocks out 5, a whole team (win or lose); also gives the three above
--   A knockout belongs to the attacking Player (its Bench damage too), or for infection, poison and burn to the Player
--   that put it there. Until Dec 2026 double_kill and triple_kill meant what bomb and nuke mean now; the badges earned
--   then were renamed to bomb and nuke once, by hand (migration kill_badges_rework), so a fresh database needs nothing.
--   field_medic        heal 300 HP or more on your own Players in one game (win or lose)
--   sticky_fingers     steal 6 or more cards in one game (win or lose)
--   one_punch          knock out a Player of 100 HP or more from full health with one attack (win or lose)
--   contagious         win a game where infection, poison or burn did 3 or more of your knockouts
--   against_the_odds   lose 6 or more coin flips in a game (Loaded Coin aside) and win
--   comeback_kid       win after being down to your last Player while the other side had 3 or more standing
--   perfect_game       win Flawless with one Player knocking out the whole other team (Flawless and Squad Wipe together)
--   on_fire, blazing, white_hot, eternal_flame   3, 5, 7, 10 ranked wins in a row (leaderboard games only)
--   underdog           win a ranked game against a player 10 or more places above you on the leaderboard (as it stood before the game)
--   grandmaster        be #1 on the leaderboard after a ranked game
--   family_feud, davy_jones, daddy_issues, bullseye, black_death   character matchups (win or lose): Barbarian knocks out
--                      the Undead Barbarian; Siren's Drowning Wave or the Kraken knocks out the Pirate Gang; Demi God knocks out Zeus; Elf's
--                      Moonlit Arrow knocks out a Cyclops on the Bench; Street Rat's Plague knocks out the Jolly King (the hit or its infection)
--   martyr             win a game in which one of your attacks knocked out an opposing Player and your own attacker with it
--   tiny_but_mighty    Tiny Punch knocks out a Player of 100 HP or more (win or lose)
--   lucky_dog          win more than 5 coin flips in one game; Loaded Coin flips don't count (win or lose). The 5 is LUCKY_DOG in engine.js
--   got_em             your Booby Trap knocks out the Player that attacked into it (win or lose)
--   david_goliath      Village Idiot knocks out a Player of 100 HP or more (win or lose)
--   scorched_earth     Eruption knocks out 2 or more Players at once, either side (win or lose)
--   hoarder            win holding 9 cards
--   nemesis            beat the same player 5 times (needs no game summary; forfeits count)
--   punching_bag       lose to the same player 5 times (needs no game summary; forfeits count)
--   bench_warmer       win with at least 3 Players still on your Bench that never stood in the Arena
--   marathon           win a game of 60 turns or more
--   double_fisting     win a game in which you used 2 Rage Draughts in one turn (took the place of cleared_the_bar, Dec 22, 2026)
--   headhunter_1/2/3   10 / 100 / 1,000 knockouts
--   veteran_1/2/3      10 / 50 / 250 ranked games
--   collector          win with every Player in the roster
--   flush_magic        win with a team that is all Magic (diamonds); Classless (hearts) Players are wild, but the team needs at least one Magic Player
--   flush_cunning      the same for Cunning (spades)
--   flush_brute        the same for Brute (clubs)
--   full_deck          the shared draw pile runs out during the game (both players, win or lose)
-- A forfeit counts as a win and toward Veteran and Headhunter. The only other badges a forfeited game can
-- give are the ones already earned on the table (Patient Zero, Overkill, Bomb, Nuke, the Kill badges, Squad Wipe, Tiny But Mighty, Lucky Dog,
-- Got 'Em, David and Goliath, Scorched Earth, Playing With a Full Deck), Nemesis and Punching Bag, and Rage Quit.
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
      'dj', coalesce((x->>'dj')::boolean, false),                     -- Siren's Drowning Wave or the Kraken knocked out the Pirate Gang (Davy Jones)
      'di', coalesce((x->>'di')::boolean, false),                     -- Demi God knocked out Zeus (Daddy Issues)
      'be', coalesce((x->>'be')::boolean, false),                     -- Elf's Moonlit Arrow knocked out a Bench Cyclops (Bullseye)
      'bd', coalesce((x->>'bd')::boolean, false),                     -- Street Rat's Plague knocked out the Jolly King, on the hit or by its infection (Black Death)
      'df', coalesce((x->>'df')::boolean, false),                     -- two Rage Draughts in one turn (Double Fisting)
      'ms', case when x->>'ms' is not null then least(greatest((x->>'ms')::bigint, 0), 31536000000) end));  -- time on the player's clock; null before clocks existed
    if s->>'deck' = 'space' and jsonb_typeof(x->'b') = 'array' then  -- the Space Bar's badges earned in this game (section 35)
      seats := jsonb_set(seats, array[k::text, 'b'], (select coalesce(jsonb_agg(distinct t order by t), '[]'::jsonb) from jsonb_array_elements_text(x->'b') t where t = any (public.space_badges())));
    end if;
  end loop;
  return jsonb_build_object('v', 1,
    'mode', case when s->>'mode' in ('random', 'pick', 'pick3', 'wild') then s->>'mode' else 'random' end,
    'forfeit', coalesce((s->>'forfeit')::boolean, false),
    'roster', (select coalesce(jsonb_agg(left(t, 40) order by t), '[]'::jsonb) from jsonb_array_elements_text(s->'roster') t),
    'p', seats) || case when s->>'deck' in ('space', 'motley') then jsonb_build_object('deck', s->>'deck') else '{}'::jsonb end;  -- sections 34 and 54
exception when others then
  return null;
end $$;
revoke all on function public.match_stats_clean(jsonb, uuid, uuid) from public, anon, authenticated;

-- the same two numbers for one deck's games (the Space Bar's career badges, section 35)
create or replace function public.deck_knockouts(p_user uuid, p_deck text)
returns int
language sql stable security definer set search_path = public
as $$
  select coalesce(sum(((m.stats->'p'->((case when m.winner = p_user then m.loser else m.winner end)::text))->>'lost')::int), 0)::int
  from public.matches m where p_user in (m.winner, m.loser) and m.stats is not null and m.deck = p_deck;
$$;
revoke all on function public.deck_knockouts(uuid, text) from public, anon, authenticated;
create or replace function public.deck_won_with(p_user uuid, p_deck text)
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(distinct t order by t), '{}')
  from public.matches m, jsonb_array_elements_text(m.stats->'p'->(p_user::text)->'team') t
  where m.winner = p_user and m.stats is not null and m.deck = p_deck and not (m.stats->>'forfeit')::boolean;
$$;
revoke all on function public.deck_won_with(uuid, text) from public, anon, authenticated;

-- knockouts: every opposing Player knocked out in the player's ranked games
create or replace function public.player_knockouts(p_user uuid)
returns int
language sql stable security definer set search_path = public
as $$
  select coalesce(sum(((m.stats->'p'->((case when m.winner = p_user then m.loser else m.winner end)::text))->>'lost')::int), 0)::int
  from public.matches m where p_user in (m.winner, m.loser) and m.stats is not null and m.deck = 'classic';
$$;
revoke all on function public.player_knockouts(uuid) from public, anon, authenticated;

-- the Players this player has won with (forfeits left out), for Collector
create or replace function public.player_won_with(p_user uuid)
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(distinct t order by t), '{}')
  from public.matches m, jsonb_array_elements_text(m.stats->'p'->(p_user::text)->'team') t
  where m.winner = p_user and m.stats is not null and m.deck = 'classic' and not (m.stats->>'forfeit')::boolean;
$$;
revoke all on function public.player_won_with(uuid) from public, anon, authenticated;

create or replace function public.badge_give(p_user uuid, p_badge text, p_game uuid)
returns void
language sql security definer set search_path = public
as $$ insert into public.badges (user_id, badge, game_id) values (p_user, p_badge, p_game) on conflict do nothing; $$;
revoke all on function public.badge_give(uuid, text, uuid) from public, anon, authenticated;

-- called by report_match the moment a match is recorded
-- ranked_streak: ranked wins in a row (the leaderboard's games: each pair's first game of the day), counting back from the latest
create or replace function public.ranked_streak(p_user uuid)
returns int
language sql stable security definer set search_path = public
as $$
  with q as (
    select (m.winner = p_user) as won, row_number() over (order by m.played_at desc, m.game_id desc) as rn
    from public.matches m where p_user in (m.winner, m.loser) and public.match_ranked(m.game_id))
  select coalesce(min(rn) filter (where not won) - 1, count(*))::int from q;
$$;
revoke all on function public.ranked_streak(uuid) from public, anon, authenticated;

-- board_rank: a player's place on this year's leaderboard (same order: wins, fewest losses, first to get there, name),
-- leaving out one game (p_skip) to see the board as it stood before it. Null when the player is not on the board, or is off it (board_out).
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
    from public.profiles p join m0 on p.id in (m0.winner, m0.loser)
    where not public.board_off(p.id)   -- off the board: no place, and the others are numbered without them
    group by p.id, p.username),
  r as (select id, row_number() over (order by wins desc, losses asc, reached asc nulls last, username asc)::int as rk from lb)
  select rk from r where id = p_user;
$$;
revoke all on function public.board_rank(uuid, uuid) from public, anon, authenticated;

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
  if m.deck = 'space' then perform public.award_space_badges(m); return; end if; -- its own 52 badges (section 35)
  if m.deck <> 'classic' then return; end if; -- the 52 below belong to the Classic deck

  foreach u in array array[m.winner, m.loser] loop
    select count(*) into n from public.matches where u in (winner, loser) and deck = 'classic';
    if n >= 10 then perform public.badge_give(u, 'veteran_1', p_game); end if;
    if n >= 50 then perform public.badge_give(u, 'veteran_2', p_game); end if;
    if n >= 250 then perform public.badge_give(u, 'veteran_3', p_game); end if;
    n := public.player_knockouts(u);
    if n >= 10 then perform public.badge_give(u, 'headhunter_1', p_game); end if;
    if n >= 100 then perform public.badge_give(u, 'headhunter_2', p_game); end if;
    if n >= 1000 then perform public.badge_give(u, 'headhunter_3', p_game); end if;
  end loop;

  -- win streaks, Underdog and Grandmaster go by the leaderboard's games only (each pair's first game of the day)
  if public.match_ranked(p_game) then
    n := public.ranked_streak(m.winner);
    if n >= 3 then perform public.badge_give(m.winner, 'on_fire', p_game); end if;
    if n >= 5 then perform public.badge_give(m.winner, 'blazing', p_game); end if;
    if n >= 7 then perform public.badge_give(m.winner, 'white_hot', p_game); end if;
    if n >= 10 then perform public.badge_give(m.winner, 'eternal_flame', p_game); end if;
    -- Underdog: the loser stood 10 or more places above the winner on the board before this game (a winner not yet on the board counts as last + 1)
    declare lr int := public.board_rank(m.loser, p_game); wr int := public.board_rank(m.winner, p_game);
    begin
      if wr is null and not public.board_off(m.winner) then
        select count(distinct u2) + 1 into wr from public.matches x, unnest(array[x.winner, x.loser]) u2 where x.game_id <> p_game;
      end if;
      if lr is not null and wr - lr >= 10 then perform public.badge_give(m.winner, 'underdog', p_game); end if;
    end;
    if public.board_rank(m.winner) = 1 then perform public.badge_give(m.winner, 'grandmaster', p_game); end if;
  end if;

  -- Nemesis and Punching Bag: the fifth time this winner beats this loser
  select count(*) into n from public.matches x where x.winner = m.winner and x.loser = m.loser and x.deck = 'classic';
  if n >= 5 then
    perform public.badge_give(m.winner, 'nemesis', p_game);
    perform public.badge_give(m.loser, 'punching_bag', p_game);
  end if;

  s := m.stats;
  if s is null then return; end if;
  w := s->'p'->(m.winner::text);
  l := s->'p'->(m.loser::text);
  if (w->>'pz')::boolean then perform public.badge_give(m.winner, 'patient_zero', p_game); end if;
  if (l->>'pz')::boolean then perform public.badge_give(m.loser, 'patient_zero', p_game); end if;
  if (w->>'ok')::boolean then perform public.badge_give(m.winner, 'overkill', p_game); end if;
  if (l->>'ok')::boolean then perform public.badge_give(m.loser, 'overkill', p_game); end if;
  if (w->>'dk')::boolean then perform public.badge_give(m.winner, 'full_deck', p_game); end if;
  if (l->>'dk')::boolean then perform public.badge_give(m.loser, 'full_deck', p_game); end if;
  if (w->>'mk')::int >= 2 then perform public.badge_give(m.winner, 'bomb', p_game); end if;
  if (l->>'mk')::int >= 2 then perform public.badge_give(m.loser, 'bomb', p_game); end if;
  if (w->>'mk')::int >= 3 then perform public.badge_give(m.winner, 'nuke', p_game); end if;
  if (l->>'mk')::int >= 3 then perform public.badge_give(m.loser, 'nuke', p_game); end if;
  if coalesce((w->>'pk')::int, 0) >= 2 then perform public.badge_give(m.winner, 'double_kill', p_game); end if;
  if coalesce((l->>'pk')::int, 0) >= 2 then perform public.badge_give(m.loser, 'double_kill', p_game); end if;
  if coalesce((w->>'pk')::int, 0) >= 3 then perform public.badge_give(m.winner, 'triple_kill', p_game); end if;
  if coalesce((l->>'pk')::int, 0) >= 3 then perform public.badge_give(m.loser, 'triple_kill', p_game); end if;
  if coalesce((w->>'pk')::int, 0) >= 4 then perform public.badge_give(m.winner, 'quadruple_kill', p_game); end if;
  if coalesce((l->>'pk')::int, 0) >= 4 then perform public.badge_give(m.loser, 'quadruple_kill', p_game); end if;
  if coalesce((w->>'pk')::int, 0) >= 5 then perform public.badge_give(m.winner, 'squad_wipe', p_game); end if;
  if coalesce((l->>'pk')::int, 0) >= 5 then perform public.badge_give(m.loser, 'squad_wipe', p_game); end if;
  foreach u in array array[m.winner, m.loser] loop
    w := s->'p'->(u::text);
    if (w->>'tm')::boolean then perform public.badge_give(u, 'tiny_but_mighty', p_game); end if;
    if (w->>'ld')::boolean then perform public.badge_give(u, 'lucky_dog', p_game); end if;
    if (w->>'ge')::boolean then perform public.badge_give(u, 'got_em', p_game); end if;
    if (w->>'dg')::boolean then perform public.badge_give(u, 'david_goliath', p_game); end if;
    if (w->>'se')::boolean then perform public.badge_give(u, 'scorched_earth', p_game); end if;
    if coalesce((w->>'hl')::int, 0) >= 300 then perform public.badge_give(u, 'field_medic', p_game); end if;
    if coalesce((w->>'sf')::int, 0) >= 6 then perform public.badge_give(u, 'sticky_fingers', p_game); end if;
    if coalesce((w->>'op')::boolean, false) then perform public.badge_give(u, 'one_punch', p_game); end if;
    if coalesce((w->>'ff')::boolean, false) then perform public.badge_give(u, 'family_feud', p_game); end if;
    if coalesce((w->>'dj')::boolean, false) then perform public.badge_give(u, 'davy_jones', p_game); end if;
    if coalesce((w->>'di')::boolean, false) then perform public.badge_give(u, 'daddy_issues', p_game); end if;
    if coalesce((w->>'be')::boolean, false) then perform public.badge_give(u, 'bullseye', p_game); end if;
    if coalesce((w->>'bd')::boolean, false) then perform public.badge_give(u, 'black_death', p_game); end if;
  end loop;
  w := s->'p'->(m.winner::text);
  if (s->>'forfeit')::boolean then
    select count(*) into n from public.matches x where x.loser = m.loser and x.deck = 'classic' and (x.stats->>'forfeit')::boolean;
    if n >= 5 then perform public.badge_give(m.loser, 'rage_quit', p_game); end if;
    return;
  end if;

  if (l->>'dar')::boolean then perform public.badge_give(m.loser, 'darwin_award', p_game); end if;
  if (w->>'flex')::int >= 3 then perform public.badge_give(m.winner, 'peacock', p_game); end if;
  if (w->>'warm')::int >= 3 then perform public.badge_give(m.winner, 'bench_warmer', p_game); end if;
  if (w->>'mar')::boolean then perform public.badge_give(m.winner, 'martyr', p_game); end if;
  if (w->>'hd')::boolean then perform public.badge_give(m.winner, 'hoarder', p_game); end if;
  if m.turns >= 60 then perform public.badge_give(m.winner, 'marathon', p_game); end if;
  if coalesce((w->>'df')::boolean, false) then perform public.badge_give(m.winner, 'double_fisting', p_game); end if;
  if w->'team' ? 'village_idiot' then perform public.badge_give(m.winner, 'dumb_luck', p_game); end if;
  if w->>'fl' = 'D' then perform public.badge_give(m.winner, 'flush_magic', p_game); end if;
  if w->>'fl' = 'S' then perform public.badge_give(m.winner, 'flush_cunning', p_game); end if;
  if w->>'fl' = 'C' then perform public.badge_give(m.winner, 'flush_brute', p_game); end if;
  if (w->>'left')::int = 1 and (w->>'hp')::int <= 30 then perform public.badge_give(m.winner, 'not_today', p_game); end if;
  if (w->>'lost')::int = 0 then perform public.badge_give(m.winner, 'flawless', p_game); end if;
  if (w->>'lost')::int = 0 and coalesce((w->>'pk')::int, 0) >= 5 then perform public.badge_give(m.winner, 'perfect_game', p_game); end if;
  if coalesce((w->>'ct')::int, 0) >= 3 then perform public.badge_give(m.winner, 'contagious', p_game); end if;
  if coalesce((w->>'fz')::int, 0) >= 6 then perform public.badge_give(m.winner, 'against_the_odds', p_game); end if;
  if coalesce((w->>'cb')::boolean, false) then perform public.badge_give(m.winner, 'comeback_kid', p_game); end if;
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

-- player_profile() is defined in section 10, after the trophies table it reads.

-- Hidden features (Dec 20, 2026; Motley Poker, section 38, is the first). A feature that is built but not rolled out is closed: only the
-- players in testers can see and use it. Opening it for everyone is one line in the SQL editor:
--   update public.features set open = true where name = 'motley_poker';
-- Add a tester (Table Editor, or): insert into public.testers (user_id) select id from public.profiles where username = 'NAME';
create table if not exists public.features (
  name text primary key,
  open boolean not null default false,
  note text
);
create table if not exists public.testers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.features enable row level security;
alter table public.testers enable row level security;   -- no policies: read through the functions below, changed in the SQL editor
revoke all on public.features, public.testers from anon, authenticated;
create or replace function public.is_tester(p_user uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select p_user is not null and exists (select 1 from public.testers t where t.user_id = p_user) $$;
revoke all on function public.is_tester(uuid) from public, anon, authenticated;
-- may this player use the feature? Open to everyone, or they are a tester
create or replace function public.feature_ok(p_user uuid, p_name text) returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select f.open from public.features f where f.name = p_name), false) or public.is_tester(p_user) $$;
revoke all on function public.feature_ok(uuid, text) from public, anon, authenticated;
create or replace function public.feature_open(p_name text) returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select f.open from public.features f where f.name = p_name), false) $$;
revoke all on function public.feature_open(text) from public, anon, authenticated;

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
create table if not exists public.tourney_entries (
  tourney uuid not null references public.tourneys (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  username text not null,
  seed int,
  joined_at timestamptz not null default now(),
  primary key (tourney, user_id)
);
create table if not exists public.tourney_matches (
  tourney uuid not null references public.tourneys (id) on delete cascade,
  id text not null,
  bracket text not null check (bracket in ('W', 'L', 'F')),
  round int not null,
  slot int not null,
  p1 uuid references public.profiles (id) on delete set null,
  p2 uuid references public.profiles (id) on delete set null,
  winner uuid references public.profiles (id) on delete set null,
  loser uuid references public.profiles (id) on delete set null,
  forfeit boolean not null default false,       -- ended by the deadline
  game uuid,
  ready_at timestamptz,                         -- both players known: the clock for match_hours starts here
  done_at timestamptz,
  win_to text, win_slot smallint,               -- where the winner goes next (null: the tournament decides)
  lose_to text, lose_slot smallint,             -- where the loser drops to (null: out)
  primary key (tourney, id)
);
create index if not exists games_tourney on public.games (tourney) where tourney is not null;
alter table public.tourneys add column if not exists trophy text;
-- deck: what its matches are dealt from: 'classic' (the Christmas deck, for the Christmas Tournament) or 'space' (the summer deck). annual: which
-- yearly tournament it is, a key of tourney_calendar (section 53); null for any other. fit: size is the most it can hold, and the bracket is
-- sized to the entries when it starts: 16, 32, 64 or 128 places. status 'off': called off, too few had joined.
alter table public.tourneys add column if not exists deck text not null default 'classic';
alter table public.tourneys drop constraint if exists tourneys_deck_check;
alter table public.tourneys add constraint tourneys_deck_check check (deck in ('classic', 'space', 'motley'));
alter table public.tourneys add column if not exists annual text;
alter table public.tourneys add column if not exists fit boolean not null default false;
alter table public.tourneys drop constraint if exists tourneys_size_check;
alter table public.tourneys add constraint tourneys_size_check check (size in (4, 8, 16, 32, 64, 128));
alter table public.tourneys drop constraint if exists tourneys_status_check;
alter table public.tourneys add constraint tourneys_status_check check (status in ('open', 'live', 'done', 'off'));
-- the daily schedule (see the top of this section)
alter table public.tourneys add column if not exists daily boolean not null default false;
alter table public.tourneys add column if not exists tz text not null default 'America/Chicago';
alter table public.tourneys add column if not exists open_hour int not null default 8;
alter table public.tourneys add column if not exists close_hour int not null default 24;   -- 24 is midnight
alter table public.tourneys drop constraint if exists tourneys_close_hour_check;
alter table public.tourneys add constraint tourneys_close_hour_check check (close_hour between 1 and 24 and close_hour > open_hour);
alter table public.tourneys add column if not exists day1 date;
-- the hour of a deadline in words: 'midnight', '10 PM'
create or replace function public.tourney_hour(p_at timestamptz, p_tz text)
returns text
language sql stable set search_path = public as $$
  select case when to_char(p_at at time zone p_tz, 'HH24') = '00' then 'midnight' else to_char(p_at at time zone p_tz, 'FMHH12 AM') end;
$$;
revoke all on function public.tourney_hour(timestamptz, text) from public;
grant execute on function public.tourney_hour(timestamptz, text) to anon, authenticated, service_role;
-- a set start date (daily tournaments): Day 1 is this date whenever the bracket fills. Joining closes at midnight
-- before it; if fewer than size players joined, the bracket starts anyway and the top seeds get first-round byes.
alter table public.tourneys add column if not exists start_day date;
alter table public.tourney_matches add column if not exists day int;               -- 1 = the first day of the bracket
alter table public.tourney_matches add column if not exists opens_at timestamptz;  -- daily: 8 AM on its day
alter table public.tourney_matches add column if not exists due_at timestamptz;    -- daily: close_hour on its day
-- host: the player who hosts it, paid 5 coins when it fills. prizes: coins by place, like {"1": 25, "2": 15, "3": 10}.
alter table public.tourneys add column if not exists host uuid references public.profiles (id) on delete set null;
alter table public.tourneys add column if not exists prizes jsonb not null default '{}'::jsonb;
alter table public.tourneys drop constraint if exists tourneys_prizes_check;
alter table public.tourneys add constraint tourneys_prizes_check check (
  jsonb_typeof(prizes) = 'object' and prizes - array['1', '2', '3', '4'] = '{}'::jsonb
  and coalesce((prizes->>'1')::int, 0) between 0 and 1000 and coalesce((prizes->>'2')::int, 0) between 0 and 1000
  and coalesce((prizes->>'3')::int, 0) between 0 and 1000 and coalesce((prizes->>'4')::int, 0) between 0 and 1000);
-- Player-hosted tournaments (section 61): any player with a ranked game hosts one, free to enter.
--   hosted      true for a player's tournament (false for the house ones, like the Christmas Tournament)
--   format      'double' elimination (the usual) or 'single': one loss and you are out, with a match for third place
--   teams       the game mode of every match: 'random' (Classic), 'pick3' (Pick 3) or 'pick' (Pick 5)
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
alter table public.tourneys add constraint tourneys_format_check check (format in ('double', 'single', 'third'));
-- A one-night tournament (section 64): hourly_from is when round 1 starts, and every round after it starts an hour later. Null for the rest.
-- Its format is 'third': lose once and you drop to the consolation bracket, where the best you can do is third place.
alter table public.tourneys add column if not exists hourly_from timestamptz;
alter table public.tourneys drop constraint if exists tourneys_teams_check;
alter table public.tourneys add constraint tourneys_teams_check check (teams in ('random', 'pick3', 'pick'));
alter table public.tourneys drop constraint if exists tourneys_visibility_check;
alter table public.tourneys add constraint tourneys_visibility_check check (visibility in ('public', 'friends', 'foes', 'both'));
create index if not exists tourneys_host on public.tourneys (host) where hosted;

-- The Trophy Cabinet: a finished tournament gives gold (1), silver (2) and bronze (3). Trophies are kept apart
-- from badges and show in their own section of the profile. kind is the tournament's trophy set; the game
-- draws it (TROPHIES in app.js).
create table if not exists public.trophies (
  tourney uuid not null references public.tourneys (id) on delete cascade,
  place smallint not null check (place between 1 and 3),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  earned_at timestamptz not null default now(),
  primary key (tourney, place)
);
create index if not exists trophies_user on public.trophies (user_id);
alter table public.trophies enable row level security;
drop policy if exists "trophies are public" on public.trophies;
create policy "trophies are public" on public.trophies for select using (true);
revoke all on public.trophies from anon, authenticated;
grant select on public.trophies to anon, authenticated;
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

-- The leaderboard's trophies (Dec 18, 2026), handed out by board_awards() (section 37) once a year or month is over.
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
create policy "board trophies are public" on public.board_trophies for select using (true);
revoke all on public.board_trophies from anon, authenticated;
grant select on public.board_trophies to anon, authenticated;

-- The Arcade's high score trophies (the rest of the Arcade is section 26; this part sits here because
-- player_profile() below reads it). Every game started on a machine is a row in arcade_plays, and its score is
-- written once when the game ends (arcade_score, section 26). The three players with the best scores on a
-- machine hold its gold, silver and bronze trophy for as long as they stay in the top three: nothing is stored,
-- the holders are worked out from the scores each time. A player counts once, by their best score, and a tie
-- goes to whoever set the score first. Trebuchet of the Dead gives the zombie trophy, Pizza Tavern the beer,
-- Magic Labyrinth the Minotaur (added Dec 20), Grand Pip Falls an ace, a playing card (added Dec 31).
create or replace function public.arcade_machines() returns text[]
language sql immutable set search_path = public
as $$ select array['trebuchet', 'pizza', 'labyrinth', 'fullhouse'] $$;  -- 'fullhouse' is Grand Pip Falls (section 65)
revoke all on function public.arcade_machines() from public, anon, authenticated;

create table if not exists public.arcade_plays (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  machine text not null check (machine in ('trebuchet', 'pizza', 'labyrinth')),
  started_at timestamptz not null default now(),
  score int check (score is null or score between 0 and 1000000),  -- null until the game ends
  ended_at timestamptz
);
create index if not exists arcade_plays_top on public.arcade_plays (machine, score desc) where score > 0;
create index if not exists arcade_plays_user on public.arcade_plays (user_id, machine);
-- Dec 20: Magic Labyrinth joins; a table made before then gets the wider check
alter table public.arcade_plays drop constraint if exists arcade_plays_machine_check;
alter table public.arcade_plays add constraint arcade_plays_machine_check check (machine in ('trebuchet', 'pizza', 'labyrinth', 'fullhouse'));
alter table public.arcade_plays enable row level security;
revoke all on public.arcade_plays from anon, authenticated;   -- read and written through the arcade functions only

-- the top three on one machine: place 1 gold, 2 silver, 3 bronze. A player who is off the board (board_out, Jan 1 2027)
-- is left out for everyone, themselves included: their scores stay on record and they still see their own best.
create or replace function public.arcade_top(p_machine text)
returns table (place int, user_id uuid, username text, score int, at timestamptz)
language sql stable security definer set search_path = public
as $$
  with best as (
    select distinct on (a.user_id) a.user_id, a.score, a.ended_at
    from public.arcade_plays a where a.machine = p_machine and a.score > 0
      and not public.board_off(a.user_id)   -- off the board (board_out): never on a machine's top three, so no arcade trophy and no Tavern line
    order by a.user_id, a.score desc, a.ended_at asc, a.id asc
  )
  select (row_number() over (order by b.score desc, b.ended_at asc, b.user_id))::int, b.user_id, p.username, b.score, b.ended_at
  from best b join public.profiles p on p.id = b.user_id
  order by 1 limit 3
$$;
revoke all on function public.arcade_top(text) from public, anon, authenticated;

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

-- Everything a profile card shows about one player. "vs" is the viewer's own record against them.
-- pace is the player's usual seconds per turn; pace25 and pace75 are the quartiles across all players
-- with a pace (the game shows a rabbit below pace25 and a turtle above pace75).
set check_function_bodies = off;  -- player_profile() reads crest_owned(), which comes later in this file (section 16)
create or replace function public.player_profile(p_user uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with lb as (
    -- stands: the place counting only the players who are on the board. For someone off it (board_out), where they would be
    select id, wins, losses, streak, pace, off,
           row_number() over w - count(*) filter (where off) over (w rows between unbounded preceding and 1 preceding) as stands
    from public.board_all window w as (order by wins desc, losses asc, reached asc nulls last, username asc)
  )
  select jsonb_build_object(
    'id', p.id, 'username', p.username, 'joined', p.created_at, 'crest', p.crest, 'fav_beer', p.fav_beer,
    'decks', (select coalesce(jsonb_agg(d), '[]'::jsonb) from unnest(public.crest_owned(p.id)) d where d like 'deck:%'),  -- the decks on their shelf (section 34)
    'regular', exists (select 1 from public.regulars r where r.id = p.id),                     -- a Tavern Regular (section 19)
    'lore', (select r.lore from public.regulars r where r.id = p.id),
    'wins', coalesce(lb.wins, 0), 'losses', coalesce(lb.losses, 0), 'streak', coalesce(lb.streak, 0),
    'pace', lb.pace,
    'pace25', (select percentile_cont(0.25) within group (order by pace) from lb where pace is not null),
    'pace75', (select percentile_cont(0.75) within group (order by pace) from lb where pace is not null),
    'rank', case when not lb.off then lb.stands end, 'ranked', (select count(*) from lb where not off),
    'off', public.board_off(p.id),                                       -- holds no official rank (board_out)
    'stands', case when lb.off and auth.uid() = p.id then lb.stands end,  -- where they would stand: for their eyes only
    'knockouts', public.player_knockouts(p.id),
    'classic_games', (select count(*) from public.matches x where p.id in (x.winner, x.loser) and x.deck = 'classic'),  -- Veteran
    'forfeits', (select count(*) from public.matches x where x.loser = p.id and x.deck = 'classic' and (x.stats->>'forfeit')::boolean),
    'beat_most', coalesce((select max(c) from (select count(*) c from public.matches x where x.winner = p.id and x.deck = 'classic' group by x.loser) q), 0),  -- most wins over one player (Nemesis)
    'lost_most', coalesce((select max(c) from (select count(*) c from public.matches x where x.loser = p.id and x.deck = 'classic' group by x.winner) q), 0),  -- most losses to one player (Punching Bag)
    'won_with', to_jsonb(public.player_won_with(p.id)),
    'space_games', (select count(*) from public.matches x where p.id in (x.winner, x.loser) and x.deck = 'space'),  -- the Space Bar's career badges (section 35)
    'space_knockouts', public.deck_knockouts(p.id, 'space'), 'space_won_with', to_jsonb(public.deck_won_with(p.id, 'space')),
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
set check_function_bodies = on;
revoke all on function public.player_profile(uuid) from public;
grant execute on function public.player_profile(uuid) to anon, authenticated;

alter table public.tourneys enable row level security;
alter table public.tourney_entries enable row level security;
alter table public.tourney_matches enable row level security;
drop policy if exists "tournaments are public" on public.tourneys;
create policy "tournaments are public" on public.tourneys for select using (not hosted);   -- a hosted one is read through tourney_state and tourney_list, which keep its guest list secret
drop policy if exists "entries are public" on public.tourney_entries;
create policy "entries are public" on public.tourney_entries for select using (true);
drop policy if exists "brackets are public" on public.tourney_matches;
create policy "brackets are public" on public.tourney_matches for select using (true);
revoke all on public.tourneys, public.tourney_entries, public.tourney_matches from anon, authenticated;
grant select on public.tourneys, public.tourney_entries, public.tourney_matches to anon, authenticated;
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
revoke all on function public.tourney_ready(uuid, text) from public, anon, authenticated;

-- A finished tournament hands out its trophies: gold to the champion, silver to the player who lost the
-- deciding final, bronze to the player who lost the losers bracket final (the last one out before the final).
-- Safe to run again: a place that is already taken is left alone.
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

-- the coins a player-hosted tournament pays by place, by how many play (Ruston, Dec 30). The game pays them; nobody pays to enter.
-- Set on the tournament when it starts (tourney_start). app.js has the same table (HPRIZE).
create or replace function public.tourney_host_prizes(p_players int) returns jsonb
language sql immutable set search_path = public
as $$
  select case when p_players >= 32 then '{"1": 25, "2": 15, "3": 10, "4": 5}'::jsonb
              when p_players >= 16 then '{"1": 15, "2": 10, "3": 5}'::jsonb
              when p_players >= 8 then '{"1": 5}'::jsonb else '{}'::jsonb end;
$$;
revoke all on function public.tourney_host_prizes(int) from public, anon, authenticated;

-- a tournament is over: crown the champion, hand out trophies and prizes (a player-hosted one has no trophies)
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
  if exists (select 1 from public.tourneys where id = p_t and status = 'live' and format in ('single', 'third')) then perform public.tourney_single_done(p_t); end if;
end $$;
revoke all on function public.tourney_settle(uuid) from public, anon, authenticated;

-- the saved game of a tournament match ended (a win, a forfeit or the deadline): record it in the bracket
create or replace function public.games_tourney() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tourney is not null and new.status = 'over' and old.status is distinct from 'over' and new.winner is not null then
    perform public.tourney_result(new.tourney, new.tmatch, case new.winner when 0 then new.host else new.guest end,
      coalesce((new.state->>'timeout')::boolean, false));
  end if;
  return null;
end $$;
drop trigger if exists games_tourney on public.games;
create trigger games_tourney after update on public.games for each row execute function public.games_tourney();

drop function if exists public.tourney_start(uuid);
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
    -- a one-night one keeps the prizes it was posted with, and its format follows the head count (section 64): up to 8, the consolation
    -- bracket; 9 to 16, single elimination with a match for third, so that either way it is over in four rounds
    update public.tourneys set size = t.size, prizes = case when t.hourly_from is null then public.tourney_host_prizes(n) else prizes end,
        format = case when t.hourly_from is null then format when n > 8 then 'single' else 'third' end where id = p_t;
  end if;
  if t.fit then
    t.size := case when n <= 16 then 16 when n <= 32 then 32 when n <= 64 then 64 else 128 end;
    update public.tourneys set size = t.size, fit = false where id = p_t;
  end if;
  -- seeds follow the leaderboard (most wins, then fewest losses); players with no ranked games come after, in random order
  update public.tourney_entries e set seed = s.rn
    from (select x.user_id, row_number() over (
            order by (coalesce(lb.wins, 0) + coalesce(lb.losses, 0) = 0), lb.wins desc nulls last, lb.losses asc nulls last, random()) as rn
          from public.tourney_entries x left join public.board_all lb on lb.id = x.user_id where x.tourney = p_t) s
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

-- a tournament with a set start date starts at midnight before it, full or not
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

-- change your mind before it starts
create or replace function public.tourney_leave(p_slug text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  t public.tourneys;
begin
  select * into t from public.tourneys where slug = p_slug for update;
  if not found or auth.uid() is null then return; end if;
  if t.status <> 'open' then raise exception 'The tournament has started, so you can no longer leave. You can forfeit your match instead.'; end if;
  delete from public.tourney_entries where tourney = t.id and user_id = auth.uid();
end $$;
revoke all on function public.tourney_leave(text) from public, anon;
grant execute on function public.tourney_leave(text) to authenticated;

-- end every match that has run past its deadline. Returns how many it ended. Ending one can make the next match
-- ready, and on a daily tournament that runs late (nobody looked for a day) that one can be past its midnight
-- already, so it keeps going until a pass ends nothing.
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

-- for tourney_state, which is read before section 61 exists: may this player enter, and who placed
create or replace function public.tourney_can(p_t uuid, p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public
as $$ begin return coalesce((select public.tourney_allowed(t, p_user) from public.tourneys t where t.id = p_t), false); end $$;
revoke all on function public.tourney_can(uuid, uuid) from public, anon, authenticated;
create or replace function public.tourney_names(p_t uuid) returns jsonb
language plpgsql stable security definer set search_path = public
as $$ begin return coalesce((select jsonb_agg(jsonb_build_object('place', x.n, 'id', p.id, 'name', p.username) order by x.n)
  from unnest(public.tourney_places(p_t)) with ordinality x(id, n) join public.profiles p on p.id = x.id where x.n <= 4), '[]'::jsonb); end $$;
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

-- The Christmas Tournament: 16 players, 3 days a match, and gold, silver and bronze Christmas tree trophies.
insert into public.tourneys (slug, name, size, match_hours, trophy)
values ('xmas-2026', 'Christmas Tournament', 16, 72, 'xmas')
on conflict (slug) do nothing;
-- The Christmas Tournament runs on the daily schedule (Dec 8, 2026): one match a day, 8 AM to midnight Central.
update public.tourneys set daily = true, tz = 'America/Chicago', open_hour = 8, start_day = '2026-12-16' where slug = 'xmas-2026' and status = 'open';
-- From Day 2 (Dec 17, 2026) matches end at 10 PM instead of midnight. Day 1 kept its midnight.
update public.tourneys set close_hour = 22 where slug = 'xmas-2026';
update public.tourney_matches m set due_at = ((t.day1 + m.day - 1)::timestamp + make_interval(hours => t.close_hour)) at time zone t.tz
  from public.tourneys t where t.id = m.tourney and t.slug = 'xmas-2026' and t.day1 is not null and m.day >= 2;
-- the deadline is enforced by the database itself, not only when someone has the page open
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tourney-sweep';
    perform cron.schedule('tourney-sweep', '* * * * *', 'select public.tourney_sweep()');   -- every minute since section 64 (it was every 5)
  end if;
end $$;
-- The Christmas Champion badge was replaced by the trophies (Dec 5, 2026).
update public.tourneys set trophy = 'xmas', badge = null, annual = 'xmas' where slug = 'xmas-2026';
delete from public.badges where badge = 'xmas_champ';
do $$ declare r record; begin   -- a tournament that already finished still gets its trophies
  for r in select id from public.tourneys where status = 'done' loop perform public.tourney_trophies(r.id); end loop;
end $$;

-- 11. Emails -------------------------------------------------------------------
-- profiles.emails: the player's own switch for emails from the game (challenges). On by default.
alter table public.profiles add column if not exists emails boolean not null default true;
-- Nudges (an email asking the other player to take their turn) were removed from the game.
drop table if exists public.nudges;

-- 12. Turn notifications (web push) ----------------------------------------------
-- A player who has added the game to their home screen (or uses a browser that allows it) can switch
-- on notifications. Each device that does gets a row in push_subs. When a move hands the game to the
-- other player, the mover's device calls the turn-push function, which sends "your turn" to every
-- device that player has switched on. Players never read or write these tables directly:
-- push_subscribe / push_unsubscribe below are the only way in, and the turn-push function does the rest.
create table if not exists public.push_subs (
  endpoint text primary key,                    -- the address the browser's push service gave this device
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  ua text,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index if not exists push_subs_user on public.push_subs (user_id);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon, authenticated;

-- The signing keys for push (VAPID). The turn-push function makes them the first time it runs and is
-- the only thing that reads them; the private key never leaves the database and the function.
create table if not exists public.push_keys (
  id int primary key check (id = 1),
  pub text not null,
  priv text not null,
  created_at timestamptz not null default now()
);
alter table public.push_keys enable row level security;
revoke all on public.push_keys from anon, authenticated;

-- The last "your turn" sent for each game and player, so one turn is one notification.
create table if not exists public.turn_pushes (
  game uuid not null references public.games (id) on delete cascade,
  target uuid not null references public.profiles (id) on delete cascade,
  turn_no int not null default 0,
  ver int not null default 0,
  sent_at timestamptz not null default now(),
  primary key (game, target)
);
create index if not exists turn_pushes_target on public.turn_pushes (target);
alter table public.turn_pushes enable row level security;
revoke all on public.turn_pushes from anon, authenticated;

-- Switch notifications on for this device. A device belongs to whoever switched it on last,
-- and only the real push services are accepted as addresses.
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'Sign in first.'; end if;
  if p_endpoint is null or char_length(p_endpoint) > 1000
     or p_endpoint !~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com|mozaws\.net)/'
     or coalesce(char_length(p_p256dh), 0) not between 20 and 200 or coalesce(char_length(p_auth), 0) not between 8 and 100 then
    raise exception 'This device can not get notifications.';
  end if;
  insert into public.push_subs (endpoint, user_id, p256dh, auth, ua)
    values (p_endpoint, me, p_p256dh, p_auth, left(p_ua, 300))
    on conflict (endpoint) do update set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua, seen_at = now();
  -- ten devices is plenty: drop the ones not seen for longest
  delete from public.push_subs where user_id = me and endpoint not in
    (select endpoint from public.push_subs where user_id = me order by seen_at desc limit 10);
end $$;
revoke all on function public.push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;

-- Switch notifications off for this device (also called when the player signs out on it).
create or replace function public.push_unsubscribe(p_endpoint text)
returns void
language sql security definer set search_path = public
as $$
  delete from public.push_subs where endpoint = p_endpoint and user_id = auth.uid();
$$;
revoke all on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_unsubscribe(text) to authenticated;

-- 13. Chat ----------------------------------------------------------------------
-- Two kinds of chat, both live:
--   Game chat: the two players of a saved game talk while they play, on either turn. Messages live
--     beside the game (never inside the saved game), so chatting can't clash with a move. Only the two
--     players can read them. Since Dec 15 the chat belongs to the two players, not to one game: it carries
--     on into every later game between them. The newest 200 per pair are kept. Live rooms (games that are not saved)
--     send their chat straight between the two devices and never touch the database.
--   The Tavern: one room for every signed-in player. The newest 500 lines are kept and the game shows
--     the last 100. Besides what players say, a line is posted when someone orders a beer (section 17).
--     It used to post ranked wins, badges and gauntlets too; since Dec 8 the Tavern is messages only.
-- Players never write either table directly: game_say() and tavern_say() are the only way in.
-- Moderation: chat_words is the word filter for the Tavern (edit it in the Table Editor), chat_admins
-- lists who can delete Tavern messages and ban players, chat_bans lists who can't post there.

-- a message tidied: control characters out, runs of spaces squeezed, trimmed, cut to n characters
create or replace function public.chat_tidy(s text, n int) returns text
language sql immutable set search_path = public
as $$
  select btrim(left(btrim(regexp_replace(regexp_replace(coalesce(s, ''), '[[:cntrl:]\u2028\u2029]', ' ', 'g'), '\s+', ' ', 'g')), n));
$$;

create table if not exists public.game_chat (
  id bigint generated always as identity primary key,
  game uuid not null references public.games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  body text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists game_chat_game on public.game_chat (game, id);
create index if not exists game_chat_user on public.game_chat (user_id);
alter table public.game_chat enable row level security;
revoke all on public.game_chat from anon, authenticated;
grant select on public.game_chat to authenticated;
-- the two players the line belongs to (p1 the smaller id), so one chat runs through all their games
alter table public.game_chat add column if not exists p1 uuid references public.profiles (id) on delete cascade;
alter table public.game_chat add column if not exists p2 uuid references public.profiles (id) on delete cascade;
update public.game_chat c set p1 = least(g.host, g.guest), p2 = greatest(g.host, g.guest)
from public.games g where g.id = c.game and g.guest is not null and c.p1 is null;
create index if not exists game_chat_pair on public.game_chat (p1, p2, id);
create index if not exists game_chat_p2 on public.game_chat (p2);
drop policy if exists "players read their game chat" on public.game_chat;
create policy "players read their game chat" on public.game_chat for select to authenticated
  using ((select auth.uid()) in (p1, p2));

-- say something in a saved game; returns the new message's id
create or replace function public.game_say(p_game uuid, p_text text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  g public.games;
  t text := public.chat_tidy(p_text, 200);
  nm text;
  nid bigint;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into g from public.games where id = p_game;
  if not found or g.guest is null or me not in (g.host, g.guest) then raise exception 'You are not in that game.'; end if;
  if t = '' then raise exception 'Type a message first.'; end if;
  if (select count(*) from public.game_chat where game = p_game and user_id = me and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Slow down a moment.';
  end if;
  select username into nm from public.profiles where id = me;
  insert into public.game_chat (game, user_id, name, body, p1, p2)
    values (p_game, me, coalesce(nm, 'Player'), t, least(g.host, g.guest), greatest(g.host, g.guest)) returning id into nid;
  delete from public.game_chat where p1 = least(g.host, g.guest) and p2 = greatest(g.host, g.guest)
    and id < (select id from public.game_chat where p1 = least(g.host, g.guest) and p2 = greatest(g.host, g.guest) order by id desc offset 199 limit 1);
  return nid;
end $$;
revoke all on function public.game_say(uuid, text) from public, anon;
grant execute on function public.game_say(uuid, text) to authenticated;

create table if not exists public.tavern (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('say', 'win', 'badge')),
  user_id uuid references public.profiles (id) on delete cascade,
  name text,
  body text check (body is null or char_length(body) between 1 and 200),
  data jsonb,                                   -- win: loser, loser_name, turns. badge: badge
  created_at timestamptz not null default now()
);
create index if not exists tavern_user on public.tavern (user_id);
alter table public.tavern enable row level security;
revoke all on public.tavern from anon, authenticated;
grant select on public.tavern to authenticated;
drop policy if exists "signed-in players read the tavern" on public.tavern;
create policy "signed-in players read the tavern" on public.tavern for select to authenticated using (true);
-- the game hears new lines (and deleted ones) as they happen
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tavern') then
    alter publication supabase_realtime add table public.tavern;
  end if;
end $$;

create table if not exists public.chat_admins (
  user_id uuid primary key references public.profiles (id) on delete cascade
);
alter table public.chat_admins enable row level security;
revoke all on public.chat_admins from anon, authenticated;

create table if not exists public.chat_bans (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  banned_by uuid references public.profiles (id) on delete set null,
  banned_at timestamptz not null default now()
);
alter table public.chat_bans enable row level security;
revoke all on public.chat_bans from anon, authenticated;

-- whole words (and their -s, -ed, -ing, -er, -y, -ty forms) starred out of Tavern messages. Lower case letters only.
create table if not exists public.chat_words (
  word text primary key check (word ~ '^[a-z]{2,30}$')
);
alter table public.chat_words enable row level security;
revoke all on public.chat_words from anon, authenticated;
insert into public.chat_words (word) values
  ('fuck'), ('fucker'), ('fucking'), ('motherfucker'), ('shit'), ('bullshit'), ('cunt'), ('bitch'), ('asshole'), ('dick'),
  ('cock'), ('pussy'), ('whore'), ('slut'), ('bastard'), ('nigger'), ('nigga'), ('faggot'), ('fag'), ('retard'),
  ('spic'), ('chink'), ('kike'), ('wetback'), ('tranny'), ('dyke')
on conflict do nothing;

-- The Tavern Keeper minds the talk (Jan 1 2027, Ruston). A word list only, nobody reads the chat.
-- Every word on chat_words has a level (edit the table in the Table Editor; lower case letters only):
--   1  a watch word: the message stays as written, and the Keeper may tell the player to mind their tongue
--   2  a swear: posted as typed in the Tavern (no stars since Jan 1 2027, Ruston: don't ban cuss words), and the Keeper may say
--      something. Still refused in usernames and on minted cards (chat_filter)
--   3  a slur: the whole message is wiped before anyone sees it, and the Keeper says so
-- She speaks as an ordinary chat line (kind 'say', no user_id, name 'Tavern Keeper'), naming the player. For levels 1 and 2
-- about one time in three, and never within 3 minutes of her last word. Her lines are in keeper_says ({name} is the player).
-- Wiped messages are kept in chat_wipes, for admins only, so a ban can be judged later.
alter table public.chat_words add column if not exists level smallint not null default 2;
do $$ begin
  alter table public.chat_words add constraint chat_words_level_check check (level between 1 and 3);
exception when duplicate_object then null; end $$;
update public.chat_words set level = 3
  where word in ('nigger', 'nigga', 'faggot', 'fag', 'retard', 'spic', 'chink', 'kike', 'wetback', 'tranny', 'dyke') and level <> 3;
insert into public.chat_words (word, level) values
  ('damn', 1), ('goddamn', 1), ('hell', 1), ('crap', 1), ('piss', 1), ('ass', 1), ('arse', 1), ('jackass', 1), ('dumbass', 1),
  ('boob', 1), ('tit', 1), ('penis', 1), ('vagina', 1), ('horny', 1), ('sexy', 1), ('porn', 1), ('nude', 1), ('wanker', 1),
  ('douche', 1), ('turd', 1), ('skank', 1), ('hooker', 1), ('stfu', 1), ('wtf', 1)
on conflict do nothing;

-- levels 2 and 3 starred out: used to refuse usernames and words on minted cards, no longer on what is said in the Tavern
create or replace function public.chat_filter(s text) returns text
language plpgsql stable set search_path = public
as $$
declare w text;
begin
  for w in select word from public.chat_words where level >= 2 loop
    s := regexp_replace(s, '\m' || w || '(s|es|ed|ing|er|ers|y|ty)?\M', '****', 'gi');
  end loop;
  return s;
end $$;
revoke all on function public.chat_filter(text) from public, anon, authenticated;

-- the highest level of any listed word in a message, 0 when it is clean
create or replace function public.chat_level(s text) returns int
language sql stable set search_path = public
as $$
  select coalesce(max(w.level), 0)::int from public.chat_words w
  where coalesce(s, '') ~* ('\m' || w.word || '(s|es|ed|ing|er|ers|y|ty)?\M');
$$;
revoke all on function public.chat_level(text) from public, anon, authenticated;

create table if not exists public.chat_wipes (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  name text,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists chat_wipes_user on public.chat_wipes (user_id);
alter table public.chat_wipes enable row level security;
revoke all on public.chat_wipes from anon, authenticated;

create table if not exists public.keeper_says (
  id int generated always as identity primary key,
  kind text not null check (kind in ('hush', 'wipe')),
  line text not null unique check (char_length(line) between 5 and 150)
);
alter table public.keeper_says enable row level security;
revoke all on public.keeper_says from anon, authenticated;
insert into public.keeper_says (kind, line) values
  ('hush', 'Watch your tongue, {name}. I run a tavern, not a pirate ship.'),
  ('hush', 'Easy, {name}. There are ladies and goblins present.'),
  ('hush', '{name}, keep it up and you are drinking from the mop bucket.'),
  ('hush', 'Quiet down, {name}. The orc in the corner is trying to read.'),
  ('hush', 'Mind your manners, {name}. I have thrown out bigger than you.'),
  ('hush', '{name}, my grandmother drinks here. She would box your ears.'),
  ('hush', 'That mouth, {name}. Did a troll raise you?'),
  ('hush', 'Simmer down, {name}, or the next round is dishwater.'),
  ('hush', '{name}, say that again and I water down your ale for a month.'),
  ('hush', 'Language, {name}. This is a respectable hole in the wall.'),
  ('hush', 'I heard that, {name}. I hear everything back here.'),
  ('hush', '{name}, the swear jar is nearly full, and most of it is yours.'),
  ('hush', 'Hush now, {name}. You are scaring the new folk.'),
  ('hush', '{name}, one more like that and you are on mop duty.'),
  ('hush', 'Behave, {name}. I keep a ladle back here and I know how to use it.'),
  ('wipe', 'I wiped that one off the board, {name}. None of that talk in my tavern.'),
  ('wipe', 'Not in here, {name}. That one went out with the slop.'),
  ('wipe', '{name}, that is not welcome under this roof. Gone. Mind yourself.'),
  ('wipe', 'Scrubbed it, {name}. Say it again and you can find another tavern.'),
  ('wipe', 'That kind of talk gets the rag, {name}. Consider this your warning.')
on conflict do nothing;

-- the Keeper's word to a player, if she has one. Never stops a message: any failure here is swallowed.
create or replace function public.keeper_hush(p_user uuid, p_name text, p_level int) returns void
language plpgsql security definer set search_path = public
as $$
declare
  last_at timestamptz; last_line text; ln text;
begin
  if coalesce(p_level, 0) < 1 or p_user is null or p_name is null or public.is_regular(p_user) then return; end if;
  select t.created_at, t.body into last_at, last_line from public.tavern t
    where t.kind = 'say' and t.user_id is null and t.name = 'Tavern Keeper' order by t.id desc limit 1;
  if p_level >= 3 then
    if last_at > now() - interval '20 seconds' then return; end if;
  elsif last_at > now() - interval '3 minutes' or random() >= 0.34 then return;
  end if;
  select k.line into ln from public.keeper_says k where k.kind = case when p_level >= 3 then 'wipe' else 'hush' end
    order by (replace(k.line, '{name}', '@' || p_name) is not distinct from last_line), random() limit 1;
  if ln is null then return; end if;
  insert into public.tavern (kind, user_id, name, body, data)
  values ('say', null, 'Tavern Keeper', left(replace(ln, '{name}', '@' || p_name), 200),
    jsonb_build_object('keeper', true, 'at', jsonb_build_array(jsonb_build_object('id', p_user, 'name', p_name))));
exception when others then null;
end $$;
revoke all on function public.keeper_hush(uuid, text, int) from public, anon, authenticated;

-- keep the newest 500 messages and the newest 200 of everything else (drink orders, high scores), counted apart:
-- until Dec 16 they shared one 500, and the Regulars' drinks pushed what people had said out of the Tavern.
-- Drink orders are erased for good once they're 15 minutes old. The app drops them at 10; the
-- spare minutes keep the two halves of a round together until both are off the screen.
create or replace function public.tavern_prune() returns void
language sql security definer set search_path = public
as $$
  delete from public.tavern where id in (
    select id from (select id, kind = 'say' as said, row_number() over (partition by kind = 'say' order by id desc) as n from public.tavern
      where data->>'pin' is distinct from 'true') x   -- a pinned message stays until it is unpinned (section 53)
    where n > case when said then 500 else 200 end)
    or (kind = 'beer' and created_at < now() - interval '15 minutes');
$$;
revoke all on function public.tavern_prune() from public, anon, authenticated;

-- who a message @mentions (Dec 16): [{ id, name }], at most 5, never the writer. After each @ the longest username that
-- fits wins, capitals or not ("@Bryan D" is Bryan D, "@Bryan did it" is Bryan); an @ inside a word (an email) is nobody.
create or replace function public.tavern_mentions(p_body text, p_me uuid) returns jsonb
language sql stable set search_path = public
as $$
  with ats as (
    select i from generate_series(1, char_length(p_body)) i
    where substr(p_body, i, 1) = '@' and (i = 1 or substr(p_body, i - 1, 1) !~ '[A-Za-z0-9_]') order by i limit 8),
  hits as (
    select distinct on (a.i) a.i, p.id, substr(p_body, a.i + 1, char_length(p.username)) as name
    from ats a join public.profiles p
      on lower(substr(p_body, a.i + 1, char_length(p.username))) = lower(p.username)
     and substr(p_body, a.i + 1 + char_length(p.username), 1) !~ '[A-Za-z0-9_]'
    order by a.i, char_length(p.username) desc),
  who as (select distinct on (id) id, name, i from hits where id <> p_me order by id, i)
  select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by i) from (select * from who order by i limit 5) w;
$$;
revoke all on function public.tavern_mentions(text, uuid) from public, anon, authenticated;

-- say something in the Tavern; returns the new line's id (null when the Keeper wiped it: a word of the worst kind)
create or replace function public.tavern_say(p_text text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  t text := public.chat_tidy(p_text, 200);
  nm text;
  nid bigint;
  at jsonb;
  lvl int;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'You can''t post in the Tavern.'; end if;
  if t = '' then raise exception 'Type a message first.'; end if;
  if exists (select 1 from public.tavern where user_id = me and kind = 'say' and created_at > now() - interval '3 seconds') then
    raise exception 'Easy there. One message every few seconds.';
  end if;
  lvl := public.chat_level(t);
  if lvl >= 3 then   -- the worst: never posted. Kept for admins, and the Keeper says why it is gone
    insert into public.chat_wipes (user_id, name, body) values (me, nm, t);
    perform public.keeper_hush(me, nm, lvl);
    return null;
  end if;
  at := public.tavern_mentions(t, me);   -- swears are posted as typed (Ruston, Jan 1 2027): chat_filter no longer runs here
  insert into public.tavern (kind, user_id, name, body, data)
  values ('say', me, nm, t, nullif(jsonb_strip_nulls(jsonb_build_object('at', at))
    || coalesce(nullif(current_setting('motley.re', true), '')::jsonb, '{}'::jsonb), '{}'::jsonb)) returning id into nid;   -- motley.re: set by tavern_reply
  perform public.tavern_prune();
  perform public.keeper_hush(me, nm, lvl);
  return nid;
end $$;
revoke all on function public.tavern_say(text) from public, anon;
grant execute on function public.tavern_say(text) to authenticated;

-- what the Tavern needs to know about the player: can they post, can they moderate
create or replace function public.tavern_me()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'admin', exists (select 1 from public.chat_admins where user_id = auth.uid()),
    'banned', exists (select 1 from public.chat_bans where user_id = auth.uid()));
$$;
revoke all on function public.tavern_me() from public, anon;
grant execute on function public.tavern_me() to authenticated;

-- admins: take a line down
create or replace function public.tavern_delete(p_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.chat_admins where user_id = auth.uid()) then raise exception 'Only an admin can do that.'; end if;
  delete from public.tavern where id = p_id;
end $$;
revoke all on function public.tavern_delete(bigint) from public, anon;
grant execute on function public.tavern_delete(bigint) to authenticated;

-- admins: ban a player from posting (their messages come down too), or lift the ban
create or replace function public.tavern_ban(p_user uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.chat_admins where user_id = me) then raise exception 'Only an admin can do that.'; end if;
  if p_user = me then raise exception 'You can''t ban yourself.'; end if;
  if p_on then
    insert into public.chat_bans (user_id, banned_by) values (p_user, me) on conflict do nothing;
    delete from public.tavern where user_id = p_user and kind = 'say';
  else
    delete from public.chat_bans where user_id = p_user;
  end if;
end $$;
revoke all on function public.tavern_ban(uuid, boolean) from public, anon;
grant execute on function public.tavern_ban(uuid, boolean) to authenticated;

-- news for the Tavern: a ranked game recorded, a badge earned. Not posted any more (the triggers are dropped below);
-- the functions are kept so nothing that refers to them breaks.
create or replace function public.tavern_on_match() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  begin
    insert into public.tavern (kind, user_id, name, data)
      select 'win', new.winner, w.username, jsonb_build_object('loser', new.loser, 'loser_name', l.username, 'turns', new.turns)
      from public.profiles w, public.profiles l where w.id = new.winner and l.id = new.loser;
    perform public.tavern_prune();
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.tavern_on_match() from public, anon, authenticated;
drop trigger if exists tavern_on_match on public.matches;   -- no longer posts (Dec 8: the Tavern is messages only)

create or replace function public.tavern_on_badge() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  begin
    insert into public.tavern (kind, user_id, name, data)
      select 'badge', new.user_id, p.username, jsonb_build_object('badge', new.badge) from public.profiles p where p.id = new.user_id;
    perform public.tavern_prune();
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.tavern_on_badge() from public, anon, authenticated;
drop trigger if exists tavern_on_badge on public.badges;    -- no longer posts (Dec 8: the Tavern is messages only)

-- 14. Tomatoes ----------------------------------------------------------------------
-- Throwing a tomato in a game is looks only and never touches the database. In a saved game the
-- tomato-push function also sends the other player a notification, at most once an hour from one
-- thrower to one target. This table remembers the last one. Only the function reads or writes it.
create table if not exists public.tomato_pushes (
  thrower uuid not null references public.profiles (id) on delete cascade,
  target uuid not null references public.profiles (id) on delete cascade,
  game uuid references public.games (id) on delete set null,
  sent_at timestamptz not null default now(),
  primary key (thrower, target)
);
alter table public.tomato_pushes enable row level security;
revoke all on public.tomato_pushes from anon, authenticated;

-- 15. Tavern duels --------------------------------------------------------------------
-- Matchmaking in the Tavern. A signed-in player throws down the gauntlet: an open duel anyone in the Tavern
-- can see. Another player takes it up, the challenger says yes or no, and on yes it becomes an ordinary saved
-- game (section 7) between the two, already seated, with the deck wearing the challenger's crest like a challenge.
-- A duel is an ordinary game, so it is ranked when it is the pair's first game together today (midnight to
-- midnight Central, see pair_day_free) and a friendly otherwise. Two players with a game or a
-- challenge going can't start another (games_pair_busy, section 7).
-- Limits: one open gauntlet per player; it comes down after 24 hours (15 minutes until Dec 29). Taking it up starts
-- the game at once (Ruston, Dec 29; before that the challenger said yes or no first: duel_unask and duel_answer are only left for
-- open tabs of older builds). Someone the challenger has muted can't take it up. Banned players (chat_bans) can't throw one down.
-- Players never write the table: duel_throw, duel_withdraw, duel_ask, duel_unask and duel_answer are the only
-- way in, and duel_board is what the Tavern shows. The game hears changes live.
create table if not exists public.duels (
  id bigint generated always as identity primary key,
  host uuid not null references public.profiles (id) on delete cascade,
  host_name text not null,
  teams text not null default 'random' check (teams in ('random', 'pick', 'pick3')),
  taker uuid references public.profiles (id) on delete set null,   -- the player waiting on the challenger's answer
  taker_name text,
  asked_at timestamptz,
  refused uuid[] not null default '{}',                             -- told no for this gauntlet
  game uuid references public.games (id) on delete cascade,         -- set once the challenger says yes
  created_at timestamptz not null default now(),
  check (taker is null or taker <> host)
);
-- game modes (Ruston, Dec 30, 2026): Pick 5 ('pick') took the place of Wild Hearts. 'wild' is retired and only stays allowed for games saved with it
alter table public.duels drop constraint if exists duels_teams_check;
alter table public.duels add constraint duels_teams_check check (teams in ('random', 'pick', 'pick3', 'wild'));
alter table public.duels add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space', 'motley')); -- section 34
create unique index if not exists duels_one_open on public.duels (host) where game is null;
create index if not exists duels_taker on public.duels (taker);
alter table public.duels add column if not exists answered_at timestamptz; -- when the challenger said yes
alter table public.duels enable row level security;
revoke all on public.duels from anon, authenticated;
grant select on public.duels to authenticated;
drop policy if exists "signed-in players see the duels" on public.duels;
create policy "signed-in players see the duels" on public.duels for select to authenticated using (true);
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'duels') then
    alter publication supabase_realtime add table public.duels;
  end if;
end $$;

-- the Tavern used to post a line when a gauntlet went down (kind 'duel'); old lines of that kind may still be there.
alter table public.tavern drop constraint if exists tavern_kind_check;
alter table public.tavern add constraint tavern_kind_check check (kind in ('say', 'win', 'badge', 'duel', 'beer', 'score', 'keeper', 'mint')); -- beer: section 17, score: section 26

-- gauntlets past 24 hours come down; finished duels are kept an hour after the yes so both devices hear the answer
create or replace function public.duel_sweep() returns void
language sql security definer set search_path = public
as $$
  delete from public.duels where (game is null and created_at < now() - interval '24 hours')
    or (game is not null and coalesce(answered_at, created_at) < now() - interval '1 hour');
$$;
revoke all on function public.duel_sweep() from public, anon, authenticated;

-- 'busy' when two players can't duel right now; 'week' when they can, but it will be a friendly (they already
-- had their ranked game today: the code keeps its old name); null when it will be ranked
create or replace function public.duel_block(p_a uuid, p_b uuid) returns text
language sql stable security definer set search_path = public
as $$
  select case
    when public.is_regular(p_a) or public.is_regular(p_b)               -- a Tavern Regular (section 19): always a friendly
      then case when public.games_pair_busy(p_a, p_b) then 'busy' else 'week' end
    when not public.pair_day_free(p_a, p_b, now(), now()) then 'week'
    when public.games_pair_busy(p_a, p_b) then 'busy'
  end;
$$;
revoke all on function public.duel_block(uuid, uuid) from public, anon, authenticated;

-- what the Tavern shows: open gauntlets, newest first, plus the player's own duels that were just answered.
-- block is why the player can't take one up: 'week' (only a friendly today, and they can still take it up), 'busy' (a game going), 'refused'.
create or replace function public.duel_board()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then return '[]'::jsonb; end if;
  perform public.duel_sweep();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', d.id, 'host', d.host, 'host_name', d.host_name, 'teams', d.teams, 'deck', d.deck, 'created_at', d.created_at,
      'taker', d.taker, 'taker_name', d.taker_name, 'asked_at', d.asked_at, 'answered_at', d.answered_at,
      'game', case when me in (d.host, d.taker) then d.game end,
      'block', case when d.game is not null or d.host = me then null
                    when me = any (d.refused) or exists (select 1 from public.chat_mutes c where c.user_id = d.host and c.other = me) then 'refused'
                    else public.duel_block(d.host, me) end)
    order by d.id desc)
    from public.duels d where d.game is null or me in (d.host, d.taker)), '[]'::jsonb);
end $$;
revoke all on function public.duel_board() from public, anon;
grant execute on function public.duel_board() to authenticated;

-- throw down the gauntlet; returns the duel's id
drop function if exists public.duel_throw(text); -- before decks (section 34)
create or replace function public.duel_throw(p_teams text default 'random', p_deck text default 'classic')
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
  if p_teams is null or p_teams not in ('random', 'pick3', 'pick') then raise exception 'Pick a game mode.'; end if;
  perform public.deck_check(me, p_deck);
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  perform public.duel_sweep();
  if exists (select 1 from public.duels where host = me and game is null) then raise exception 'Your gauntlet is already down.'; end if;
  insert into public.duels (host, host_name, teams, deck) values (me, nm, p_teams, p_deck) returning id into did;
  -- (no Tavern line any more: the Tavern is messages only; the open gauntlet shows on the duel board)
  return did;
end $$;
revoke all on function public.duel_throw(text, text) from public, anon;
grant execute on function public.duel_throw(text, text) to authenticated;

-- pick the gauntlet back up
create or replace function public.duel_withdraw(p_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.duels where id = p_id and host = auth.uid() and game is null;
end $$;
revoke all on function public.duel_withdraw(bigint) from public, anon;
grant execute on function public.duel_withdraw(bigint) to authenticated;

-- take up someone's gauntlet: the challenger is asked. Asking for one drops any other ask the player had waiting.
create or replace function public.duel_ask(p_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text;
  d public.duels;
  gid uuid;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  perform public.duel_sweep();
  select * into d from public.duels where id = p_id and game is null for update;
  if not found then raise exception 'That gauntlet is no longer down.'; end if;
  if d.host = me then raise exception 'That is your own gauntlet.'; end if;
  if me = any (d.refused) or exists (select 1 from public.chat_mutes where user_id = d.host and other = me) then
    raise exception 'You can''t take up this one.';
  end if;
  perform public.games_pair_lock(me, d.host);
  if public.duel_block(d.host, me) = 'busy' then raise exception 'You and % already have a game going. Finish that one first.', d.host_name; end if;
  insert into public.games (code, host, guest, host_name, guest_name, teams, status, chal, deck)
  values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
          d.host, me, d.host_name, nm, d.teams, 'active', true, d.deck)
  returning id into gid;
  update public.duels set taker = me, taker_name = nm, asked_at = now(), answered_at = now(), game = gid where id = p_id;
end $$;
revoke all on function public.duel_ask(bigint) from public, anon;
grant execute on function public.duel_ask(bigint) to authenticated;

-- stop waiting on an answer
create or replace function public.duel_unask(p_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.duels set taker = null, taker_name = null, asked_at = null where id = p_id and taker = auth.uid() and game is null;
end $$;
revoke all on function public.duel_unask(bigint) from public, anon;
grant execute on function public.duel_unask(bigint) to authenticated;

-- the challenger answers. Yes: the saved game is made and its id returned (both players open it). No: null,
-- and that player can't ask for this gauntlet again; it stays down for everyone else.
create or replace function public.duel_answer(p_id bigint, p_yes boolean)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  d public.duels;
  why text;
  gid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into d from public.duels where id = p_id and host = me and game is null for update;
  if not found then raise exception 'That gauntlet is no longer down.'; end if;
  if d.taker is null then raise exception 'Nobody is waiting on you for this one any more.'; end if;
  if not p_yes then
    update public.duels set refused = array_append(refused, d.taker), taker = null, taker_name = null, asked_at = null where id = p_id;
    return null;
  end if;
  if d.created_at < now() - interval '24 hours' then raise exception 'Your gauntlet came down before you answered.'; end if;
  perform public.games_pair_lock(me, d.taker);
  why := public.duel_block(me, d.taker);
  if why = 'busy' then                                  -- they became busy after asking: the challenger can still say no
    raise exception 'You and % already have a game going.', d.taker_name;
  end if;
  insert into public.games (code, host, guest, host_name, guest_name, teams, status, chal, deck)
  values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
          me, d.taker, d.host_name, d.taker_name, d.teams, 'active', true, d.deck)
  returning id into gid;
  update public.duels set game = gid, answered_at = now() where id = p_id;
  -- both players are seated now: any other gauntlet either of them was waiting on is let go
  update public.duels set taker = null, taker_name = null, asked_at = null where taker in (me, d.taker) and game is null;
  return gid;
end $$;
revoke all on function public.duel_answer(bigint, boolean) from public, anon;
grant execute on function public.duel_answer(bigint, boolean) to authenticated;

-- 16. Coins and the merchant ------------------------------------------------------------
-- Coins buy crest pieces from the merchant (looks only) and decks to deal (section 34).
-- Earning (each one paid once, so running anything twice never pays twice):
--   win    2 coins for a ranked win: the pair's first game of the day (match_ranked); 1 if the other player forfeited.
--          1 coin for an unranked win (a later game that day); nothing if the other player forfeited (report_match)
--   loss   1 coin for a ranked loss; nothing for forfeiting or for an unranked loss (report_match)
--          Games before Dec 9 2026 paid 1 per ranked win only. Games against Tavern Regulars and tournament games pay nothing.
--   host   5 coins to a tournament's host when it fills; to a player hosting their own, when 8 or more play (tourney_start)
--   place  a tournament's prizes by place, set per tournament in tourneys.prizes (tourney_prizes)
--   gift   anything handed out by hand in the SQL editor
-- Spending: buy, one row per item bought (shop_buy). Also beer (section 17) and arcade (section 26: a coin dropped in an arcade machine).
-- Everyone starts with the starter crest pieces (price 0). Other pieces have a price in coins, or are symbols
-- earned with a badge (badge set, price null). Change prices in the Table Editor (shop_items); running this
-- file again adds new items but leaves prices alone. The item lists match crest.js.
create table if not exists public.coins (
  id bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount int not null check (amount <> 0),
  reason text not null check (reason in ('win', 'loss', 'host', 'place', 'buy', 'gift')),
  ref text not null,                            -- the game, tournament or item it was for
  created_at timestamptz not null default now(),
  unique (user_id, reason, ref)
);
create index if not exists coins_user on public.coins (user_id);
alter table public.coins enable row level security;
drop policy if exists "own coins" on public.coins;
create policy "own coins" on public.coins for select to authenticated using (auth.uid() = user_id);
revoke all on public.coins from anon, authenticated;
grant select on public.coins to authenticated;

create table if not exists public.shop_items (
  id text primary key check (id ~ '^(paint|shape|pattern|symbol|deck|table):[a-z]+$'),   -- deck: section 34; table: a background, section 51
  price int check (price is null or price between 0 and 10000), -- 0: everyone has it; null: not sold (a badge symbol)
  badge text,                                   -- a symbol that comes with this badge (any tier) instead of coins
  sort int not null default 0
);
alter table public.shop_items enable row level security;
drop policy if exists "shop is public" on public.shop_items;
create policy "shop is public" on public.shop_items for select using (true);
revoke all on public.shop_items from anon, authenticated;
grant select on public.shop_items to anon, authenticated;
insert into public.shop_items (id, price, badge, sort) values
  ('paint:black', 0, null, 1), ('paint:bone', 0, null, 2), ('paint:crimson', 3, null, 3), ('paint:royal', 3, null, 4),
  ('paint:forest', 3, null, 5), ('paint:purple', 3, null, 6), ('paint:teal', 3, null, 7), ('paint:orange', 3, null, 8),
  ('paint:silver', 6, null, 9), ('paint:gold', 6, null, 10),
  ('pattern:split', 0, null, 20), ('pattern:diagonal', 4, null, 21), ('pattern:quarters', 4, null, 22), ('pattern:stripes', 4, null, 23),
  ('pattern:chevron', 5, null, 24), ('pattern:checkers', 5, null, 25), ('pattern:argyle', 5, null, 26), ('pattern:plain', 5, null, 27),
  ('shape:shield', 0, null, 40), ('shape:point', 6, null, 41), ('shape:banner', 6, null, 42), ('shape:round', 6, null, 43),
  ('shape:kite', 6, null, 44), ('shape:hex', 6, null, 45), ('shape:diamond', 6, null, 46), ('shape:seal', 10, null, 47),
  ('symbol:letter', 0, null, 60), ('symbol:sword', 5, null, 61), ('symbol:star', 5, null, 62), ('symbol:heart', 5, null, 63),
  ('symbol:crown', 8, null, 64),
  ('symbol:spade', null, 'flush_cunning', 70), ('symbol:club', null, 'flush_brute', 71), ('symbol:diamond', null, 'flush_magic', 72),
  ('symbol:bomb', null, 'bomb', 73), ('symbol:nuke', null, 'nuke', 74), ('symbol:skull', null, 'headhunter', 75),
  ('symbol:bolt', null, 'blitz', 76), ('symbol:tomb', null, 'darwin_award', 77), ('symbol:flag', null, 'rage_quit', 78),
  ('symbol:target', null, 'overkill', 79), ('symbol:flame', null, 'scorched_earth', 80), ('symbol:horseshoe', null, 'lucky_dog', 81),
  ('symbol:acorn', null, 'hoarder', 82), ('symbol:swords', null, 'nemesis', 83), ('symbol:medal', null, 'veteran', 84),
  ('symbol:feather', null, 'peacock', 85), ('symbol:gem', null, 'flawless', 86)
on conflict (id) do update set badge = excluded.badge, sort = excluded.sort;

-- pieces a player bought (or was given by hand)
create table if not exists public.crest_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  item text not null references public.shop_items (id) on delete cascade,
  how text not null default 'buy' check (how in ('buy', 'gift')),
  got_at timestamptz not null default now(),
  primary key (user_id, item)
);
alter table public.crest_items enable row level security;
drop policy if exists "own crest items" on public.crest_items;
create policy "own crest items" on public.crest_items for select to authenticated using (auth.uid() = user_id);
revoke all on public.crest_items from anon, authenticated;
grant select on public.crest_items to authenticated;

create or replace function public.coin_balance(p_user uuid) returns int
language sql stable security definer set search_path = public
as $$ select coalesce(sum(amount), 0)::int from public.coins where user_id = p_user $$;
revoke all on function public.coin_balance(uuid) from public, anon, authenticated;

-- pay a player once for one thing; a second call for the same thing pays nothing
create or replace function public.coin_give(p_user uuid, p_amount int, p_reason text, p_ref text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_user is null or coalesce(p_amount, 0) <= 0 then return; end if;
  insert into public.coins (user_id, amount, reason, ref) values (p_user, p_amount, p_reason, p_ref) on conflict do nothing;
end $$;
revoke all on function public.coin_give(uuid, int, text, text) from public, anon, authenticated;

-- every crest piece a player can use: the free ones, the ones bought or given, and the symbols of the badges they hold
create or replace function public.crest_owned(p_user uuid) returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(distinct x.id order by x.id), '{}') from (
    select id from public.shop_items where price = 0
    union select item from public.crest_items where user_id = p_user
    union select s.id from public.shop_items s where s.badge is not null and exists (
      select 1 from public.badges b where b.user_id = p_user and (b.badge = s.badge or b.badge ~ ('^' || s.badge || '_[0-9]$')))
  ) x
$$;
revoke all on function public.crest_owned(uuid) from public, anon, authenticated;

-- the signed-in player's purse: coins, the pieces they own, the shop's price list, and their latest coin lines
-- ranked games a player has finished, won or lost, counted like the leaderboard; and how many of them earn the Sci-fi deck and the
-- Space Bar theme (section 51)
create or replace function public.ranked_games(p_user uuid) returns int
language sql stable security definer set search_path = public
as $$ select count(*)::int from public.matches m where m.ranked and p_user in (m.winner, m.loser) $$;
revoke all on function public.ranked_games(uuid) from public, anon, authenticated;
create or replace function public.space_goal() returns int language sql immutable as $$ select 25 $$;
-- ranked games it takes to open the Mint: none, it is open to everyone (Ruston, Dec 29; it was 25). Section 54
create or replace function public.mint_goal() returns int language sql immutable set search_path = public as $$ select 0 $$;
revoke all on function public.mint_goal() from public, anon, authenticated;
-- the Motley Deck is unlocked by minting: a card of theirs has been approved at least once (Ruston, Dec 29). minted_cards is in section 54
create or replace function public.motley_ok(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public
as $$ begin return exists (select 1 from public.minted_cards where maker = p_user); end $$;

revoke all on function public.motley_ok(uuid) from public, anon, authenticated;

create or replace function public.my_wallet() returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'coins', public.coin_balance(auth.uid()),
    'owned', to_jsonb(public.crest_owned(auth.uid())),
    'ranked', public.ranked_games(auth.uid()), 'space_goal', public.space_goal(), 'mint_goal', public.mint_goal(), 'motley', public.motley_ok(auth.uid()),  -- how close the Sci-fi deck is (section 51)
    'features', (select jsonb_object_agg(f.name, public.feature_ok(auth.uid(), f.name)) from public.features f),  -- hidden features this player may use
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'price', price, 'badge', badge) order by sort, id) from public.shop_items), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('amount', amount, 'reason', reason, 'ref', ref, 'at', created_at) order by created_at desc)
                     from (select * from public.coins where user_id = auth.uid() order by created_at desc, id desc limit 20) c), '[]'::jsonb)) end
$$;
revoke all on function public.my_wallet() from public, anon;
grant execute on function public.my_wallet() to authenticated;

-- buy one piece from the merchant
create or replace function public.shop_buy(p_item text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  it public.shop_items;
begin
  if me is null then raise exception 'Sign in to visit the merchant.'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Pick a username first.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0)); -- one purchase at a time per player
  select * into it from public.shop_items where id = p_item;
  if not found then raise exception 'The merchant has no such thing.'; end if;
  if p_item = any (public.crest_owned(me)) then raise exception 'You already own that.'; end if;
  if it.price is null and p_item like 'table:%' then raise exception 'That background is not for sale.'; end if;
  if it.price is null and p_item like 'deck:%' then raise exception 'That deck is not for sale.'; end if;
  if it.price is null then raise exception 'That one cannot be bought. It comes with a badge.'; end if;
  if public.coin_balance(me) < it.price then raise exception 'Not enough coins for that.'; end if;
  insert into public.crest_items (user_id, item, how) values (me, p_item, 'buy');
  insert into public.coins (user_id, amount, reason, ref) values (me, -it.price, 'buy', p_item);
  return public.my_wallet();
end $$;
revoke all on function public.shop_buy(text) from public, anon;
grant execute on function public.shop_buy(text) to authenticated;

-- save the player's crest (null puts the starter crest back); every piece of it must be theirs
create or replace function public.set_crest(p_crest jsonb) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  missing text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_crest is not null and jsonb_typeof(p_crest) = 'object' then
    select string_agg(n, ', ') into missing from unnest(array['shape:' || (p_crest->>'s'), 'pattern:' || (p_crest->>'p'), 'paint:' || (p_crest->>'a'),
      'paint:' || (p_crest->>'b'), 'paint:' || (p_crest->>'k'), 'symbol:' || (p_crest->>'c')]) n
      where n is null or not n = any (public.crest_owned(me));
    if missing is not null then raise exception 'You don''t own every piece of that crest yet: %', missing; end if;
  end if;
  update public.profiles set crest = p_crest where id = me;
  if not found then raise exception 'Pick a username first.'; end if;
  return p_crest;
end $$;
revoke all on function public.set_crest(jsonb) from public, anon;
grant execute on function public.set_crest(jsonb) to authenticated;

-- players change their crest through set_crest() only (it runs as the database owner, so it passes)
create or replace function public.profiles_crest_guard() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon')
     and ((tg_op = 'INSERT' and new.crest is not null) or (tg_op = 'UPDATE' and new.crest is distinct from old.crest)) then
    raise exception 'Save your crest from the crest builder.';
  end if;
  return new;
end $$;
drop trigger if exists profiles_crest_guard on public.profiles;
create trigger profiles_crest_guard before insert or update on public.profiles for each row execute function public.profiles_crest_guard();

-- a finished tournament pays its prizes by place, the same places as its trophies (tourney_trophies)
create or replace function public.tourney_prizes(p_t uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  t public.tourneys;
  second uuid;
  third uuid;
  won uuid[];
begin
  select * into t from public.tourneys where id = p_t;
  if not found or t.status <> 'done' or t.champion is null or t.prizes = '{}'::jsonb then return; end if;
  if t.hosted then                                      -- a player's tournament: up to four places, in either format (section 61)
    won := public.tourney_places(p_t);
    for i in 1..4 loop perform public.coin_give(won[i], (t.prizes->>(i::text))::int, 'place', p_t::text || ':' || i); end loop;
    return;
  end if;
  select loser into second from public.tourney_matches where tourney = p_t and bracket = 'F' and winner = t.champion order by round desc limit 1;
  select loser into third from public.tourney_matches where tourney = p_t and bracket = 'L' and win_to = 'F1';
  perform public.coin_give(t.champion, (t.prizes->>'1')::int, 'place', p_t::text || ':1');
  perform public.coin_give(second, (t.prizes->>'2')::int, 'place', p_t::text || ':2');
  perform public.coin_give(third, (t.prizes->>'3')::int, 'place', p_t::text || ':3');
end $$;
revoke all on function public.tourney_prizes(uuid) from public, anon, authenticated;

-- The Christmas Tournament's prizes (only if none are set yet)
update public.tourneys set prizes = '{"1": 25, "2": 15, "3": 10}'::jsonb where slug = 'xmas-2026' and prizes = '{}'::jsonb;

-- Going live (safe to run again): a coin for every ranked win so far, and the pieces of any crest already
-- saved are given to its owner, so nobody loses the crest they picked before there was a merchant.
insert into public.coins (user_id, amount, reason, ref)
  select m.winner, 1, 'win', m.game_id::text from public.matches m where public.match_ranked(m.game_id)
on conflict do nothing;
insert into public.crest_items (user_id, item, how)
  select p.id, n, 'gift' from public.profiles p,
    unnest(array['shape:' || (p.crest->>'s'), 'pattern:' || (p.crest->>'p'), 'paint:' || (p.crest->>'a'), 'paint:' || (p.crest->>'b'),
                 'paint:' || (p.crest->>'k'), 'symbol:' || (p.crest->>'c')]) n
  where p.crest is not null and exists (select 1 from public.shop_items s where s.id = n and s.price is distinct from 0)
on conflict do nothing;
do $$ declare r record; begin   -- a tournament that already finished still pays its prizes
  for r in select id from public.tourneys where status = 'done' loop perform public.tourney_prizes(r.id); end loop;
end $$;

-- 17. Tavern beers ----------------------------------------------------------------------
-- A player buys a beer for themselves or for anyone else, for 1 coin (section 16). A beer drains over
-- 30 minutes and shows beside the drinker's name: in the Tavern, on their profile, at the top of a game.
-- A player can hold two at once ("double fisting"); a third waits until one is finished. Every order is
-- posted in the Tavern (kind 'beer'). Looks only: beers never touch the rules.
-- The beers (Dec 8; replaced by Ruston's own picks Dec 9): 52 on tap, one per playing card, listed in beer_names() below and in BEERS in beers.js
-- (tests/run.js checks they match). A player can also pick a favorite (profiles.fav_beer, section 1).
-- Players never write the table: buy_beer() is the only way in. Everyone signed in can read it.
-- every beer on tap, id to name
create or replace function public.beer_names() returns jsonb
language sql immutable set search_path = public
as $$
  select '{
    "stout": "Nottingham Stout",
    "thornwood": "Thornwood Porter",
    "bogbock": "Black Bog Bock",
    "espresso": "Warlock’s Espresso Stout",
    "skeleton": "Skeleton Key Stout",
    "troll": "Cave Troll",
    "choc": "Chocolate Milk Stout",
    "kingjohn": "King John’s Oatmeal Stout",
    "schwarz": "Dark Forest Schwarzbier",
    "lantern": "Lantern-Out Lager",
    "smuggler": "Smuggler’s Rum Porter",
    "tower": "Dark Tower Porter",
    "reaper": "Reaper’s Reserve",
    "ipa": "Shire IPA",
    "red": "Sherwood Red",
    "longbow": "Longbow IPA",
    "tuck": "Friar Tuck’s Tripel",
    "bramble": "Bramble Bitter",
    "stag": "Stag’s Head Amber",
    "jester": "Jester’s Juicy IPA",
    "dank": "Dank Cellar IPA",
    "house": "Motley Tavern Amber",
    "ironbeard": "Ironbeard Barleywine",
    "mist": "Mist Valley IPA",
    "trebuchet": "Trebuchet Triple IPA",
    "littlejohn": "Little John’s Big Bitter",
    "burp": "Thunder Burp Bock",
    "phoenix": "Phoenix Sunrise",
    "ghost": "Ghost Pale",
    "starfall": "Starfall Stout",
    "mana": "Mana Potion",
    "lightning": "Liquid Lightning",
    "eggnog": "Dragon Egg Nog",
    "poison": "Poison Apple Ale",
    "bean": "Magic Bean Brew",
    "serpent": "Sea Serpent Cider",
    "youth": "Elixir of Youth",
    "moonbeam": "Moonbeam Elixir",
    "dew": "Morning Dew",
    "elven": "Elven Ale",
    "spellbook": "Spellbook Sour",
    "weefolk": "Wee Folk Wheat",
    "troubadour": "Troubadour Blonde",
    "gose": "Gooseberry Gose",
    "rhubarb": "Rhubarb Crumble Sour",
    "bloodorange": "Blood Orange Wheat",
    "cobbler": "Peach Cobbler Ale",
    "favor": "Lady’s Favor Lager",
    "hydra": "Hydra Head Ale",
    "elderflower": "Elderflower Ale",
    "pils": "Peasant’s Pils",
    "pear": "Spiced Pear Cider"
  }'::jsonb
$$;
grant execute on function public.beer_names() to anon, authenticated;
-- the Space Bar's own drinks (section 35), id to name: SPACE_DRINKS in space.js (tests/run.js checks they match). Only an owner of the
-- Space Bar background can buy one, for anyone (buy_beer below)
create or replace function public.space_drinks() returns jsonb
language sql immutable set search_path = public
as $$
  select '{
    "zerog": "Zero-G Zinger",
    "shirley": "Shirley Temporal",
    "orbitade": "Orbit Orangeade",
    "rocketpop": "Rocket Pop Fizz",
    "saturnslush": "Saturn Slush",
    "cosmicade": "Cosmic Lemonade",
    "milkyshake": "Milky Way Shake",
    "limealien": "Alien Limeade",
    "bubblegum": "Bubblegum Nebula",
    "cometcoco": "Comet Coconut Cooler",
    "sherbot": "Sherbet the Robot",
    "blueberry": "Blueberry Black Hole",
    "captainapple": "Captain''s Apple Juice",
    "interipa": "Interplanetary Pale Ale",
    "liftoff": "Liftoff Lager",
    "redgiant": "Red Giant Ale",
    "darkmatter": "Dark Matter Stout",
    "smallsip": "Moon Landing Pilsner",
    "hopdrive": "Hop Drive IPA",
    "asteroid": "Asteroid Amber",
    "martianred": "Martian Red",
    "warpwheat": "Warp Wheat",
    "slimemold": "Slime Mold Saison",
    "wormhole": "Wormhole Porter",
    "supernova": "Supernova Sour",
    "jupiterbock": "Jupiter Bock",
    "oldfuture": "Old Fashioned Future",
    "moonshine": "Actual Moonshine",
    "neutron": "Neutron Neat",
    "rustyrobot": "Rusty Robot",
    "gravity": "Gravity Sour",
    "contraband": "Smuggler''s Cut",
    "bountybourbon": "Bounty Hunter''s Bourbon",
    "cryosleep": "Cryosleep on the Rocks",
    "meteorrye": "Meteor Rye",
    "degreaser": "Engine Degreaser",
    "airlock": "Dead Man''s Airlock",
    "saturnqueen": "Queen of Saturn",
    "emperors": "Emperor''s Reserve",
    "lasertini": "Laser Martini",
    "eveningstar": "Evening Star Martini",
    "cosmonaut": "Cosmonaut Cosmo",
    "lightspeed": "Lightspeed Espresso Martini",
    "greentini": "Little Green Martini",
    "moonboots": "Dirty Moon Boots",
    "electricsheep": "Electric Sheep",
    "appletini": "Newton''s Appletini",
    "plasmatini": "Plasma Martini",
    "abduction": "Lychee Abduction",
    "baydoor": "Bay Door Martini",
    "venus": "Venus in Vermouth",
    "voidtini": "Void Martini"
  }'::jsonb
$$;
grant execute on function public.space_drinks() to anon, authenticated;
-- Holiday drinks (Dec 15; first 15 hot chocolates, then Ruston's own twelve): poured instead of beers on the days the Christmas deck is dealt. Listed in COCOAS in beers.js too.
create or replace function public.cocoa_names() returns jsonb
language sql immutable set search_path = public
as $$
  select '{
    "hc_classic": "Classic Hot Chocolate",
    "hc_fudge": "Double Fudge",
    "hc_white": "White Chocolate Marshmallow",
    "hc_coal": "Lump of Coal Cocoa",
    "hc_ginger": "Gingerbread House Party",
    "hc_toffee": "Troll Toll Toffee",
    "hc_pixie": "Pixie Dust Peppermint",
    "hc_sugarplum": "Sugar Plum Swirl",
    "hc_apple": "Candy Apple Cider",
    "hc_toddy": "Hot Toddy",
    "hc_eggnog": "Spiked Eggnog",
    "hc_mimosa": "Cranberry Mimosa"
  }'::jsonb
$$;
grant execute on function public.cocoa_names() to anon, authenticated;
-- the same days as SEASON in data.js (December 5 through 25, every year, Central time)
create or replace function public.cocoa_time(p_at timestamptz default now()) returns boolean
language sql stable set search_path = public
as $$ select to_char(p_at at time zone 'America/Chicago', 'MMDD') between '1205' and '1225' $$;
grant execute on function public.cocoa_time(timestamptz) to anon, authenticated;
-- New Year's Eve 2026 (Ruston, Dec 31): the open bar. One night only, 5 PM to 3 AM Central. Every drink is free, and these twelve are on the
-- menu. The same names and hours are in beers.js (NYE, NYE_DRINKS). They stay listed here afterwards, so a drink already poured still shows.
create or replace function public.nye_drinks() returns jsonb
language sql immutable set search_path = public
as $$
  select '{
    "ny_grendel": "Grendel’s Bubbly",
    "ny_royal": "Royal Fizz",
    "ny_peasant": "Peasant’s Prosecco",
    "ny_witching": "Witching Hour Martini",
    "ny_appletini": "Poison Appletini",
    "ny_slipper": "Glass Slipper",
    "ny_smokedorc": "Smoked Orc Bourbon",
    "ny_minotaur": "Maple Minotaur",
    "ny_nightcap": "Father Time’s Nightcap",
    "ny_idiot": "Village Idiot Punch",
    "ny_glitter": "Goblin Glitter Bomb",
    "ny_colada": "Zombie Cat Colada"
  }'::jsonb
$$;
grant execute on function public.nye_drinks() to anon, authenticated;
create or replace function public.nye_time(p_at timestamptz default now()) returns boolean
language sql stable set search_path = public
as $$ select p_at >= '2026-12-31T23:00:00Z'::timestamptz and p_at < '2027-01-01T09:00:00Z'::timestamptz $$;
grant execute on function public.nye_time(timestamptz) to anon, authenticated;
-- what a drink costs right now, in coins
create or replace function public.bar_price() returns int
language sql stable set search_path = public
as $$ select case when public.nye_time() then 0 else 1 end $$;
grant execute on function public.bar_price() to anon, authenticated;

create table if not exists public.beers (
  id bigint generated always as identity primary key,
  holder uuid not null references public.profiles (id) on delete cascade,
  beer text not null,
  bought_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists beers_holder on public.beers (holder, created_at);
-- Dec 9: Ruston's own 52 replaced the menu. A beer that left the tap becomes the nearest one still on it, wherever it
-- is still named: a beer in someone's hand, a favorite, a Tavern order line. Runs again harmlessly (nothing old is left).
do $$
begin
  create temp table _gone (old text primary key, new text not null) on commit drop;
  insert into _gone values ('porter','thornwood'),('coffee','espresso'),('oatmeal','kingjohn'),('smoke','lantern'),('tyrant','reaper'),('vampire','tower'),('shadow','schwarz'),('mild','smuggler'),('raven','tower'),('ink','skeleton'),('hazy','jester'),('pine','dank'),('amber','stag'),('bitter','bramble'),('barleywine','ironbeard'),('heavy','house'),('double','trebuchet'),('bock','bogbock'),('session','littlejohn'),('brown','house'),('tripel','tuck'),('witch','moonbeam'),('goblin','bean'),('mermaid','serpent'),('unicorn','youth'),('nightshade','poison'),('necro','poison'),('fairy','dew'),('lava','phoenix'),('pilsner','pils'),('wheat','bloodorange'),('cider','pear'),('mead','favor'),('raspberry','rhubarb'),('radler','weefolk'),('blueberry','spellbook'),('pumpkin','cobbler'),('watermelon','rhubarb'),('rootbeer','troubadour'),('rose','elderflower'),('kriek','rhubarb');
  update public.beers b set beer = g.new from _gone g where b.beer = g.old;
  update public.profiles p set fav_beer = g.new from _gone g where p.fav_beer = g.old;
  update public.tavern t set data = jsonb_set(t.data, '{beer}', to_jsonb(g.new)) from _gone g where t.kind = 'beer' and t.data->>'beer' = g.old;
end $$;
alter table public.beers drop constraint if exists beers_beer_check;   -- was the first five only
alter table public.beers add constraint beers_beer_check check (public.beer_names() ? beer or public.space_drinks() ? beer or public.cocoa_names() ? beer or public.nye_drinks() ? beer);
-- a player's favorite beer: theirs to set (the profiles update policy, section 1), one on tap or none
alter table public.profiles drop constraint if exists profiles_fav_beer_check;
alter table public.profiles add constraint profiles_fav_beer_check check (fav_beer is null or public.beer_names() ? fav_beer or public.space_drinks() ? fav_beer);
alter table public.beers enable row level security;
revoke all on public.beers from anon, authenticated;
grant select on public.beers to authenticated;
drop policy if exists "signed-in players see the beers" on public.beers;
create policy "signed-in players see the beers" on public.beers for select to authenticated using (true);

-- a coin spent on a beer is a coin line of its own
alter table public.coins drop constraint if exists coins_reason_check;
alter table public.coins add constraint coins_reason_check check (reason in ('win', 'loss', 'host', 'place', 'buy', 'gift', 'beer', 'arcade')); -- 'arcade': section 26

-- the Tavern posts beer orders. Its old line kinds stay allowed so old lines keep their place.
alter table public.tavern drop constraint if exists tavern_kind_check;
alter table public.tavern add constraint tavern_kind_check check (kind in ('say', 'win', 'badge', 'duel', 'beer', 'score', 'keeper', 'mint')); -- score: section 26

-- buy a beer for p_for (yourself or anyone); returns the buyer's coins left
create or replace function public.buy_beer(p_for uuid, p_beer text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text;
  for_nm text;
  held int;
  bid bigint;
  names jsonb := public.beer_names() || public.space_drinks() || public.nye_drinks();
  hot boolean := public.cocoa_time();
  mug text;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'The barkeep won''t serve you.'; end if;
  if p_beer is null or not (names ? p_beer or public.cocoa_names() ? p_beer) then raise exception 'The barkeep has no such beer.'; end if;
  if public.nye_drinks() ? p_beer and not public.nye_time() then raise exception 'The open bar is for New Year''s Eve only. Reload for the draughts.'; end if;
  if public.space_drinks() ? p_beer and not 'table:space' = any (public.crest_owned(me)) then
    raise exception 'That one is only poured at the Space Bar. It opens with the Space Bar theme, after 25 ranked games.';
  end if;
  -- Christmas: only holiday drinks are poured. A beer ordered then (by a Tavern Regular, or from a page left open) comes as one.
  if not hot and public.cocoa_names() ? p_beer then raise exception 'The holiday drinks are gone until next Christmas. Reload for the draughts.'; end if;
  -- The Space Bar keeps its own menu all year, so its drinks are poured as ordered.
  hot := hot and not public.space_drinks() ? p_beer;
  if hot then
    if not public.cocoa_names() ? p_beer then
      select k into p_beer from jsonb_object_keys(public.cocoa_names()) k order by md5(k || p_beer || me::text) limit 1;
    end if;
    names := public.cocoa_names();
  end if;
  mug := case when hot then '🎄' when public.nye_drinks() ? p_beer then '🥂' else '🍺' end;
  select username into for_nm from public.profiles where id = p_for;
  if for_nm is null then raise exception 'That player is no longer here.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0));     -- one purchase at a time per buyer
  perform pg_advisory_xact_lock(hashtextextended('beers:' || p_for::text, 0));  -- and one pour at a time per drinker
  select count(*) into held from public.beers where holder = p_for and created_at > now() - interval '30 minutes';
  if held >= 2 then
    raise exception '%', case when p_for = me then 'Both hands are full. Finish one first.' else for_nm || '''s hands are full. Try again when they finish one.' end;
  end if;
  if public.coin_balance(me) < public.bar_price() then raise exception 'Not enough coins. Play a ranked game to earn more.'; end if;
  insert into public.beers (holder, beer, bought_by) values (p_for, p_beer, me) returning id into bid;
  insert into public.coins (user_id, amount, reason, ref) select me, -public.bar_price(), 'beer', bid::text where public.bar_price() > 0;
  begin
    insert into public.tavern (kind, user_id, name, body, data)
      values ('beer', me, nm,
        case when p_for = me then mug || ' ordered ' else mug || ' bought ' || for_nm || ' ' end || case when (names->>p_beer) ~* '^[aeiou]' then 'an ' else 'a ' end || (names->>p_beer) || case when held = 1 then ', now double fisting' else '' end,
        jsonb_build_object('beer', p_beer, 'for', p_for, 'for_name', for_nm, 'two', held = 1));
    perform public.tavern_prune();
  exception when others then null;                      -- the Tavern line is a nicety; the beer stands without it
  end;
  -- finished beers are kept a day, then cleared away
  delete from public.beers where created_at < now() - interval '1 day';
  return jsonb_build_object('coins', public.coin_balance(me), 'beer', bid);
end $$;
revoke all on function public.buy_beer(uuid, text) from public, anon;
grant execute on function public.buy_beer(uuid, text) to authenticated;

-- 18. Card rankings ---------------------------------------------------------------------
-- Every Player card's record in ranked games (matches.ranked): how many it was on a team for, and how many of those its team won.
-- Every deck and every way of picking teams; the character list ranks each deck's 36 on its own (cardRanks in engine.js), which
-- works because a Player belongs to one deck. Forfeits are left out; tournament games never reach matches.
-- Public and read-only: it shows no player's name, only card totals.
create or replace function public.card_rankings() returns table (card text, games int, wins int)
language sql stable security definer set search_path = public
as $$
  select c.card, count(*)::int, count(*) filter (where s.key = m.winner::text)::int
  from public.matches m
  cross join lateral jsonb_each(case when jsonb_typeof(m.stats->'p') = 'object' then m.stats->'p' else '{}'::jsonb end) s
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(s.value->'team') = 'array' then s.value->'team' else '[]'::jsonb end) c(card)
  where m.ranked and m.deck <> 'motley' and not coalesce((m.stats->>'forfeit')::boolean, false)  -- a Motley Deck game (section 54) mixes the decks, so it ranks nobody
  group by c.card
$$;
revoke all on function public.card_rankings() from public;
grant execute on function public.card_rankings() to anon, authenticated;

-- 19. The Tavern Regulars -----------------------------------------------------------------
-- GONE from the Tavern since Dec 29, 2026 (Ruston): they take no gauntlets, challenges or friend requests and buy no drinks.
-- tavern-keeper only plays out the games they were already in. They still fill chairs at poker tables that allow them
-- (section 38). What follows is how they were.
-- Ten house players who keep the Tavern from ever feeling empty. They drop in and out on their own hours, order
-- beers (and now and then buy a newcomer one), take up gauntlets that have sat for 2 minutes, accept challenges and
-- play whole games, at a person's pace. They speak only in short stock lines; they never hold a conversation.
-- They are not hidden: each profile says "Tavern Regular" with a lantern, and the Tavern's ⓘ says who they are.
-- Every game against a Regular is a friendly: report_match (section 3) refuses it, so no leaderboard, badges or
-- coins come from it, and a Regular never enters a tournament. duel_block (section 15) calls their duels friendlies.
-- The table itself is made in section 1. Who they are and how they behave: supabase/functions/tavern-keeper.
-- That function runs every minute (pg_cron, at the bottom) and acts for them through regular_do() below, which
-- calls the very same functions a player's device calls, so every rule (one gauntlet at a time, busy pairs,
-- the word filter) applies to them too. The game also pokes the function right after a move against a Regular,
-- so they answer in seconds rather than at the next minute.

-- players signed in and on the Tavern page say so every minute (tavern_seen), so the Regulars know someone is there
create table if not exists public.tavern_seen (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.tavern_seen enable row level security;
revoke all on public.tavern_seen from anon, authenticated;

-- Dec 16: whoever walks in gets a drink if someone has a tab open (section 33). Returns { from, beer } when one was poured.
drop function if exists public.tavern_seen();   -- it used to return nothing
create function public.tavern_seen() returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then return null; end if;
  insert into public.tavern_seen (user_id, at) values (auth.uid(), now()) on conflict (user_id) do update set at = now();
  begin
    return public.tab_pour(auth.uid());
  exception when others then return null;   -- a drink is a nicety; being seen is not
  end;
end $$;
revoke all on function public.tavern_seen() from public, anon;
grant execute on function public.tavern_seen() to authenticated;

-- the Regulars and who of them is in the Tavern now (the game adds those to the "here now" count)
create or replace function public.regulars_list() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'username', p.username, 'here', coalesce(r.here_until > now(), false)) order by p.username), '[]'::jsonb)
  from public.regulars r join public.profiles p on p.id = r.id;
$$;
revoke all on function public.regulars_list() from public, anon;
grant execute on function public.regulars_list() to authenticated;

-- the keeper acts as one Regular: p_what is say, beer, throw, withdraw, ask, unask, answer, accept or game_say.
-- It signs in as that Regular for this one call (auth.uid() reads these settings) and calls the player's function.
create or replace function public.regular_do(p_bot uuid, p_what text, p_args jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare r jsonb;
begin
  if not public.is_regular(p_bot) then raise exception 'Not a Tavern Regular.'; end if;
  perform set_config('request.jwt.claim.sub', p_bot::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_bot, 'role', 'authenticated')::text, true);
  case p_what
    when 'say' then r := to_jsonb(public.tavern_say(p_args->>'text'));
    when 'beer' then
      if public.coin_balance(p_bot) < 2 then          -- Regulars drink on the house: their coins are topped up by hand
        insert into public.coins (user_id, amount, reason, ref) values (p_bot, 20, 'gift', 'regular:' || gen_random_uuid());
      end if;
      r := public.buy_beer(coalesce((p_args->>'for')::uuid, p_bot), p_args->>'beer');
    when 'throw' then r := to_jsonb(public.duel_throw(coalesce(p_args->>'teams', 'random')));
    when 'withdraw' then perform public.duel_withdraw((p_args->>'id')::bigint);
    when 'ask' then perform public.duel_ask((p_args->>'id')::bigint);
    when 'unask' then perform public.duel_unask((p_args->>'id')::bigint);
    when 'answer' then r := to_jsonb(public.duel_answer((p_args->>'id')::bigint, coalesce((p_args->>'yes')::boolean, true)));
    when 'accept' then r := to_jsonb(public.accept_challenge((p_args->>'game')::uuid));
    when 'game_say' then r := to_jsonb(public.game_say((p_args->>'game')::uuid, p_args->>'text'));
    else raise exception 'Unknown action %.', p_what;
  end case;
  return coalesce(r, 'null'::jsonb);
end $$;
revoke all on function public.regular_do(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.regular_do(uuid, text, jsonb) to service_role;

-- Every minute the database knocks on the keeper's door, showing the key kept in the Vault as 'keeper_key'
-- (see supabase/SETUP.md). The keeper checks it with keeper_key_ok. Needs the pg_cron and pg_net extensions.
create or replace function public.keeper_key_ok(p_key text) returns boolean
language plpgsql stable security definer set search_path = public
as $$ begin
  return coalesce(length(p_key) >= 32 and p_key = (select decrypted_secret from vault.decrypted_secrets where name = 'keeper_key'), false);
end $$;
revoke all on function public.keeper_key_ok(text) from public, anon, authenticated;
grant execute on function public.keeper_key_ok(text) to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tavern-keeper';
    perform cron.schedule('tavern-keeper', '* * * * *', $job$
      select net.http_post(
        url := 'https://pbjmprzfpukeofqjqpqp.supabase.co/functions/v1/tavern-keeper',
        headers := jsonb_build_object('Content-Type', 'application/json',
          'x-keeper-key', (select decrypted_secret from vault.decrypted_secrets where name = 'keeper_key')),
        body := '{"tick": true}'::jsonb,
        timeout_milliseconds := 60000);
    $job$);
  end if;
end $$;

-- 20. Friends and foes ----------------------------------------------------------------------
-- A player sends a friend request; once the other player accepts, the two are connected. Each of them labels the
-- other 'friend' or 'foe': only a label (both work the same), and only the player who chose it can see it.
-- Either player can remove the connection; a declined or cancelled request is simply gone. The Tavern uses the
-- connections to decide which beer orders to show, and later things (a friends-only tournament) can use them too.
-- One row per pair: a is the smaller id. Players never touch the table: the friend_* functions are the only way in.
-- The Tavern Regulars (section 19) accept requests on their own, through regular_do ('friend_accept').
create table if not exists public.friends (
  a uuid not null references public.profiles (id) on delete cascade,
  b uuid not null references public.profiles (id) on delete cascade,
  asked_by uuid not null references public.profiles (id) on delete cascade,
  accepted boolean not null default false,
  a_kind text check (a_kind in ('friend', 'foe')),     -- a's label for b (set by a only)
  b_kind text check (b_kind in ('friend', 'foe')),     -- b's label for a (set by b only)
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (a, b),
  check (a < b),
  check (asked_by in (a, b))
);
create index if not exists friends_b on public.friends (b);
alter table public.friends enable row level security;
revoke all on public.friends from anon, authenticated;

-- the signed-in player's list: connections, requests to them ('in') and from them ('out'), with their own label only
create or replace function public.my_friends() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', o.id, 'username', o.username, 'crest', o.crest,
      'regular', exists (select 1 from public.regulars r where r.id = o.id),
      'status', case when f.accepted then 'friend' when f.asked_by = auth.uid() then 'out' else 'in' end,
      'kind', case when f.a = auth.uid() then f.a_kind else f.b_kind end,
      'at', coalesce(f.accepted_at, f.created_at))
    order by f.accepted, o.username), '[]'::jsonb)
  from public.friends f join public.profiles o on o.id = case when f.a = auth.uid() then f.b else f.a end
  where auth.uid() in (f.a, f.b);
$$;
revoke all on function public.my_friends() from public, anon;
grant execute on function public.my_friends() to authenticated;

-- ask p_other to be connected, labelling them p_kind ('friend' or 'foe'). If they had already asked you, this accepts.
-- Returns 'out' (sent) or 'friend' (connected).
create or replace function public.friend_request(p_other uuid, p_kind text default 'friend') returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  lo uuid := least(me, p_other); hi uuid := greatest(me, p_other);
  f public.friends;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'Sign in first.'; end if;
  if p_other is null or p_other = me then raise exception 'Pick another player.'; end if;
  if not exists (select 1 from public.profiles where id = p_other) or public.is_regular(p_other) then raise exception 'That player is no longer here.'; end if;
  if exists (select 1 from public.chat_mutes where user_id = p_other and other = me) then raise exception 'That player isn''t taking requests from you.'; end if;   -- blocked (section 67)
  if p_kind is null or p_kind not in ('friend', 'foe') then raise exception 'Friend or foe?'; end if;
  perform pg_advisory_xact_lock(hashtextextended('friends:' || lo::text || hi::text, 0));
  select * into f from public.friends where a = lo and b = hi;
  if found and f.accepted then return 'friend'; end if;
  if found and f.asked_by = p_other then
    update public.friends set accepted = true, accepted_at = now(),
      a_kind = case when a = me then p_kind else a_kind end, b_kind = case when b = me then p_kind else b_kind end
    where a = lo and b = hi;
    return 'friend';
  end if;
  if found then return 'out'; end if;
  if (select count(*) from public.friends where asked_by = me and not accepted) >= 30 then
    raise exception 'You have 30 requests waiting. Wait for some answers, or cancel a few.';
  end if;
  insert into public.friends (a, b, asked_by, a_kind, b_kind)
  values (lo, hi, me, case when lo = me then p_kind end, case when hi = me then p_kind end);
  return 'out';
end $$;
revoke all on function public.friend_request(uuid, text) from public, anon;
grant execute on function public.friend_request(uuid, text) to authenticated;

-- answer a request from p_other: yes (with your label for them) connects you; no removes the request
create or replace function public.friend_answer(p_other uuid, p_yes boolean, p_kind text default 'friend') returns text
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); lo uuid := least(me, p_other); hi uuid := greatest(me, p_other);
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.friends where a = lo and b = hi and asked_by = p_other and not accepted) then
    raise exception 'That request is no longer there.';
  end if;
  if not coalesce(p_yes, false) then
    delete from public.friends where a = lo and b = hi and not accepted;
    return null;
  end if;
  if p_kind is null or p_kind not in ('friend', 'foe') then raise exception 'Friend or foe?'; end if;
  update public.friends set accepted = true, accepted_at = now(),
    a_kind = case when a = me then p_kind else a_kind end, b_kind = case when b = me then p_kind else b_kind end
  where a = lo and b = hi;
  return 'friend';
end $$;
revoke all on function public.friend_answer(uuid, boolean, text) from public, anon;
grant execute on function public.friend_answer(uuid, boolean, text) to authenticated;

-- change your own label for a connection
create or replace function public.friend_label(p_other uuid, p_kind text) returns text
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); lo uuid := least(me, p_other); hi uuid := greatest(me, p_other);
begin
  if p_kind is null or p_kind not in ('friend', 'foe') then raise exception 'Friend or foe?'; end if;
  update public.friends set a_kind = case when a = me then p_kind else a_kind end, b_kind = case when b = me then p_kind else b_kind end
  where a = lo and b = hi and me in (a, b);
  if not found then raise exception 'You are not connected to that player.'; end if;
  return p_kind;
end $$;
revoke all on function public.friend_label(uuid, text) from public, anon;
grant execute on function public.friend_label(uuid, text) to authenticated;

-- remove a connection, or cancel a request either way
create or replace function public.friend_remove(p_other uuid) returns void
language sql security definer set search_path = public
as $$ delete from public.friends where a = least(auth.uid(), p_other) and b = greatest(auth.uid(), p_other); $$;
revoke all on function public.friend_remove(uuid) from public, anon;
grant execute on function public.friend_remove(uuid) to authenticated;

-- the Regulars accept friend requests (labelling the player a friend); see regular_do in section 19
create or replace function public.regular_friend_accept(p_bot uuid, p_other uuid) returns text
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_regular(p_bot) then raise exception 'Not a Tavern Regular.'; end if;
  perform set_config('request.jwt.claim.sub', p_bot::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_bot, 'role', 'authenticated')::text, true);
  return public.friend_answer(p_other, true, 'friend');
end $$;
revoke all on function public.regular_friend_accept(uuid, uuid) from public, anon, authenticated;
grant execute on function public.regular_friend_accept(uuid, uuid) to service_role;

-- 21. Wins over the Tavern Regulars ----------------------------------------------
-- These counted toward the Cleared the Bar badge until Dec 22, 2026 (Double Fisting took its place). The wins are still
-- kept, but nothing in the game shows them.
-- Beat every Tavern Regular at least once. Games against a Regular are friendlies (no report_match), so a finished
-- game is read straight off public.games. A rematch reuses the game's row, so each win is kept here. A forfeit doesn't
-- count either way: a Regular bows out of a game left waiting 48 hours, and that is not beating it.
create table if not exists public.regular_wins (
  user_id uuid not null references public.profiles (id) on delete cascade,
  regular uuid not null references public.profiles (id) on delete cascade,
  game_id uuid,
  won_at timestamptz not null default now(),
  primary key (user_id, regular)
);
alter table public.regular_wins enable row level security;
revoke all on public.regular_wins from anon, authenticated;

create or replace function public.games_regular_win() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  champ uuid; beaten uuid;
begin
  if new.winner is null or new.guest is null or coalesce((new.state->>'forfeit')::boolean, false) then return null; end if;
  champ := case new.winner when 0 then new.host else new.guest end;
  beaten := case new.winner when 0 then new.guest else new.host end;
  if public.is_regular(champ) or not public.is_regular(beaten) then return null; end if;
  insert into public.regular_wins (user_id, regular, game_id) values (champ, beaten, new.id) on conflict do nothing;
  return null;
exception when others then return null;                -- a badge problem must never stop a game saving
end $$;
revoke all on function public.games_regular_win() from public, anon, authenticated;
drop trigger if exists games_regular_win on public.games;
create trigger games_regular_win after update on public.games for each row
  when (new.status = 'over' and old.status is distinct from 'over') execute function public.games_regular_win();

-- =====================================================================================================
-- 22. Tavern reactions (Dec 9): like, dislike, heart and draught on any message in the Tavern.
--   One of each kind per player per message; tapping it again takes it back. Like and dislike cancel each
--   other out. Players never write the table directly: tavern_react() is the only way in.
-- =====================================================================================================
create table if not exists public.tavern_reacts (
  line_id bigint not null references public.tavern (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now(),
  primary key (line_id, user_id, kind)
);
create index if not exists tavern_reacts_user on public.tavern_reacts (user_id);
alter table public.tavern_reacts enable row level security;
revoke all on public.tavern_reacts from anon, authenticated;
grant select on public.tavern_reacts to authenticated;
drop policy if exists "signed-in players read reactions" on public.tavern_reacts;
create policy "signed-in players read reactions" on public.tavern_reacts for select to authenticated using (true);
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tavern_reacts') then
    alter publication supabase_realtime add table public.tavern_reacts;
  end if;
end $$;

-- every reaction there is (Jan 1 2027, section 66): the nine on a message's bar, then the ones behind its +. The same list as RX and RX_MORE in app.js
create or replace function public.react_kinds() returns text[] language sql immutable as $$
  select array['like', 'dislike', 'heart', 'beer', 'laugh', 'smh', 'bang', 'fire', 'hundred', 'clap', 'hooray', 'pray', 'flex', 'shake', 'fist', 'rofl', 'phew', 'cool', 'loveeyes', 'party', 'smirk', 'hmm', 'yikes', 'blush', 'scream', 'mindblown', 'cry', 'huff', 'rage', 'sleepy', 'clown', 'skull', 'poop', 'eyes', 'crown', 'trophy', 'goat', 'bullseye', 'joker', 'clover', 'zap', 'heartbreak']::text[]
$$;
-- react to a Tavern message, or take the reaction back. Returns true when it is now on, false when taken back
create or replace function public.tavern_react(p_id bigint, p_kind text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not (p_kind = any (public.react_kinds())) then raise exception 'Unknown reaction.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'You can''t react in the Tavern.'; end if;
  if not exists (select 1 from public.tavern where id = p_id and kind in ('say', 'keeper')) then raise exception 'That message is gone.'; end if;
  if exists (select 1 from public.tavern_reacts where line_id = p_id and user_id = me and kind = p_kind) then
    delete from public.tavern_reacts where line_id = p_id and user_id = me and kind = p_kind;
    return false;
  end if;
  if p_kind in ('like', 'dislike') then
    delete from public.tavern_reacts where line_id = p_id and user_id = me and kind = case p_kind when 'like' then 'dislike' else 'like' end;
  end if;
  if (select count(*) from public.tavern_reacts where line_id = p_id and user_id = me) >= 6 then raise exception 'Six reactions on one message is plenty. Take one back first.'; end if;
  insert into public.tavern_reacts (line_id, user_id, kind) values (p_id, me, p_kind);
  return true;
end $$;
revoke all on function public.tavern_react(bigint, text) from public, anon;
grant execute on function public.tavern_react(bigint, text) to authenticated;

-- =====================================================================================================
-- 23. Two more Tavern reactions (Dec 9): laugh (😂) and smh (🤦). Section 22 above already lists them for a
--   fresh database; this widens the check on a database that ran section 22 before they were added.
-- =====================================================================================================
-- Jan 1 2027: the list is public.react_kinds() now and tavern_react() does the checking (section 66), so the check is gone
alter table public.tavern_reacts drop constraint if exists tavern_reacts_kind_check;

-- =====================================================================================================
-- 24. Admin: every game (Dec 10). The admins in chat_admins (section 13) can see every game on the site:
--   the ones in progress and every finished one, whether or not it counted on the leaderboard.
--   A saved game's row in `games` is dealt again on a rematch, so finished games are copied to game_log the
--   moment they end. That keeps the friendlies against Tavern Regulars, tournament matches and games whose
--   reports never agreed, none of which reach `matches`. Players cannot read or write game_log; the only
--   way in is admin_games(), which refuses anyone who is not an admin. It never returns hands or chat.
-- =====================================================================================================
create table if not exists public.game_log (
  gid uuid primary key,                         -- the game's own id (state.meta.gid), the same id `matches` uses
  game uuid,                                    -- the saved game's row at the time
  host uuid,
  guest uuid,
  host_name text,
  guest_name text,
  mode text,
  winner smallint,                              -- seat: 0 host, 1 guest
  turns int,
  forfeit boolean not null default false,
  regular boolean not null default false,       -- one side was a Tavern Regular
  tourney uuid,
  tmatch text,
  teams jsonb,                                  -- [[the host's Players], [the guest's Players]]
  lefts jsonb,                                  -- [Players the host had left, Players the guest had left]
  ms jsonb,                                     -- [the host's turn clock, the guest's], in milliseconds
  began_at timestamptz,
  ended_at timestamptz not null default now()
);
create index if not exists game_log_ended on public.game_log (ended_at desc);
alter table public.game_log enable row level security;
revoke all on public.game_log from anon, authenticated;
-- no policies: written by the trigger below, read by admin_games()

create or replace function public.games_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s jsonb := new.state;
  g uuid;
begin
  if new.status <> 'over' or new.guest is null then return null; end if;
  if tg_op = 'UPDATE' and old.status = 'over'
     and (old.state->'meta'->>'gid') is not distinct from (s->'meta'->>'gid') then return null; end if;
  g := coalesce(case when s->'meta'->>'gid' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (s->'meta'->>'gid')::uuid end, new.id);
  insert into public.game_log (gid, game, host, guest, host_name, guest_name, mode, winner, turns, forfeit, regular,
                               tourney, tmatch, teams, lefts, ms, began_at, ended_at)
  values (g, new.id, new.host, new.guest, new.host_name, new.guest_name, new.teams,
          coalesce(new.winner, case when s->>'winner' in ('0', '1') then (s->>'winner')::smallint end),
          coalesce(new.turn_no, case when s->>'turnNo' ~ '^\d{1,6}$' then (s->>'turnNo')::int end),
          coalesce(s->>'forfeit', '') = 'true',
          public.is_regular(new.host) or public.is_regular(new.guest),
          new.tourney, new.tmatch,
          case when jsonb_typeof(s->'sum'->'seats') = 'array' then jsonb_build_array(s->'sum'->'seats'->0->'team', s->'sum'->'seats'->1->'team') end,
          case when jsonb_typeof(s->'sum'->'seats') = 'array' then jsonb_build_array(s->'sum'->'seats'->0->'left', s->'sum'->'seats'->1->'left') end,
          case when jsonb_typeof(s->'clock'->'ms') = 'array' then s->'clock'->'ms' end,
          case when s->'meta'->>'at' ~ '^\d{12,14}$' then to_timestamp((s->'meta'->>'at')::bigint / 1000.0) end,
          now())
  on conflict (gid) do nothing;
  return null;
exception when others then return null;                -- the log must never stop a game saving
end $$;
revoke all on function public.games_log() from public, anon, authenticated;
drop trigger if exists games_log on public.games;
create trigger games_log after insert or update on public.games for each row execute function public.games_log();

-- the finished games still sitting in `games` when this section first ran
insert into public.game_log (gid, game, host, guest, host_name, guest_name, mode, winner, turns, forfeit, regular,
                             tourney, tmatch, teams, lefts, ms, began_at, ended_at)
select coalesce(case when g.state->'meta'->>'gid' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (g.state->'meta'->>'gid')::uuid end, g.id),
       g.id, g.host, g.guest, g.host_name, g.guest_name, g.teams,
       coalesce(g.winner, case when g.state->>'winner' in ('0', '1') then (g.state->>'winner')::smallint end),
       coalesce(g.turn_no, case when g.state->>'turnNo' ~ '^\d{1,6}$' then (g.state->>'turnNo')::int end),
       coalesce(g.state->>'forfeit', '') = 'true',
       public.is_regular(g.host) or public.is_regular(g.guest),
       g.tourney, g.tmatch,
       case when jsonb_typeof(g.state->'sum'->'seats') = 'array' then jsonb_build_array(g.state->'sum'->'seats'->0->'team', g.state->'sum'->'seats'->1->'team') end,
       case when jsonb_typeof(g.state->'sum'->'seats') = 'array' then jsonb_build_array(g.state->'sum'->'seats'->0->'left', g.state->'sum'->'seats'->1->'left') end,
       case when jsonb_typeof(g.state->'clock'->'ms') = 'array' then g.state->'clock'->'ms' end,
       case when g.state->'meta'->>'at' ~ '^\d{12,14}$' then to_timestamp((g.state->'meta'->>'at')::bigint / 1000.0) end,
       g.updated_at
from public.games g
where g.status = 'over' and g.guest is not null
on conflict (gid) do nothing;

-- when each already saved match began and ended (section 3), as far as the log knows
update public.matches m set began_at = least(coalesce(x.began_at, x.ended_at), x.ended_at), ended_at = x.ended_at
from public.game_log x where x.gid = m.game_id and m.ended_at is null;
update public.matches set began_at = played_at, ended_at = played_at where ended_at is null;

-- Everything the admin's Games sheet shows, in one call.
--   live:  games in progress, open challenges and rooms waiting for a friend
--   done:  finished games, newest first, p_limit at a time (p_before pages back). kind is
--          ranked  the pair's first game that day: counts on the leaderboard
--          repeat  a later game that day: saved, but off the leaderboard
--          regular a friendly against a Tavern Regular
--          tourney a tournament match
--          open    two players finished it but it never reached `matches` (reports missing or not agreeing)
--   stats: head counts, and finished games per day for the last 14 days (Central time)
create or replace function public.admin_games(p_limit int default 100, p_before timestamptz default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  lim int := least(greatest(coalesce(p_limit, 100), 1), 500);
  res jsonb;
begin
  if auth.uid() is null or not exists (select 1 from public.chat_admins where user_id = auth.uid()) then
    raise exception 'Only an admin can do that.';
  end if;
  with fin as (
    select m.game_id as gid, m.played_at as at, m.winner as w, m.loser as l, null::text as w_was, null::text as l_was,
           true as decided, m.turns, m.stats->>'mode' as mode, coalesce(m.stats->>'forfeit', '') = 'true' as forfeit,
           case when m.ranked then 'ranked' else 'repeat' end as kind,
           m.stats->'p'->(m.winner::text)->'team' as w_team, m.stats->'p'->(m.loser::text)->'team' as l_team,
           m.stats->'p'->(m.winner::text)->'left' as w_left, m.stats->'p'->(m.loser::text)->'left' as l_left,
           m.stats->'p'->(m.winner::text)->'ms' as w_ms, m.stats->'p'->(m.loser::text)->'ms' as l_ms
    from public.matches m
    union all
    select x.gid, x.ended_at, case when x.winner = 1 then x.guest else x.host end, case when x.winner = 1 then x.host else x.guest end,
           case when x.winner = 1 then x.guest_name else x.host_name end, case when x.winner = 1 then x.host_name else x.guest_name end,
           x.winner is not null, x.turns, x.mode, x.forfeit,
           case when x.tourney is not null then 'tourney' when x.regular then 'regular' else 'open' end,
           x.teams->(case when x.winner = 1 then 1 else 0 end), x.teams->(case when x.winner = 1 then 0 else 1 end),
           x.lefts->(case when x.winner = 1 then 1 else 0 end), x.lefts->(case when x.winner = 1 then 0 else 1 end),
           x.ms->(case when x.winner = 1 then 1 else 0 end), x.ms->(case when x.winner = 1 then 0 else 1 end)
    from public.game_log x
    where not exists (select 1 from public.matches m where m.game_id = x.gid)
  ),
  page as (
    select f.*, coalesce(pw.username, f.w_was, 'Gone') as w_name, coalesce(pl.username, f.l_was, 'Gone') as l_name
    from fin f
    left join public.profiles pw on pw.id = f.w
    left join public.profiles pl on pl.id = f.l
    where p_before is null or f.at < p_before
    order by f.at desc, f.gid
    limit lim + 1
  ),
  live as (
    select g.id, g.status, g.host, g.guest, g.host_name, g.guest_name, g.teams as mode, g.turn_no, g.waiting_on,
           g.created_at, g.updated_at, g.tourney is not null as tourney,
           public.is_regular(g.host) or public.is_regular(g.guest) as regular,
           case when g.state->'meta'->>'at' ~ '^\d{12,14}$' then to_timestamp((g.state->'meta'->>'at')::bigint / 1000.0) end as began_at
    from public.games g
    where g.status in ('active', 'waiting') or (g.status = 'challenge' and g.created_at >= now() - interval '7 days')
  ),
  humans as (select p.id, p.created_at from public.profiles p where not exists (select 1 from public.regulars r where r.id = p.id)),
  days as (
    select d::date as day,
           (select count(*) from fin f where (f.at at time zone 'America/Chicago')::date = d::date) as n,
           (select count(*) from fin f where (f.at at time zone 'America/Chicago')::date = d::date and f.kind <> 'regular') as h
    from generate_series((now() at time zone 'America/Chicago')::date - 13, (now() at time zone 'America/Chicago')::date, interval '1 day') d
  )
  select jsonb_build_object(
    'live', coalesce((select jsonb_agg(to_jsonb(v) order by v.updated_at desc) from live v), '[]'::jsonb),
    'done', coalesce((select jsonb_agg(to_jsonb(q) - 'w_was' - 'l_was' order by q.at desc, q.gid)
                      from (select * from page order by at desc, gid limit lim) q), '[]'::jsonb),
    'more', (select count(*) from page) > lim,
    'stats', jsonb_build_object(
      'players', (select count(*) from humans),
      'new_7d', (select count(*) from humans where created_at >= now() - interval '7 days'),
      'newest', coalesce((select jsonb_agg(jsonb_build_object('name', q.username, 'at', q.created_at) order by q.created_at desc)
                          from (select p.username, h.created_at from humans h join public.profiles p on p.id = h.id
                                order by h.created_at desc limit 10) q), '[]'::jsonb),
      'active_7d', (select count(*) from humans h where exists (select 1 from fin f where h.id in (f.w, f.l) and f.at >= now() - interval '7 days')
                                                     or exists (select 1 from live v where h.id in (v.host, v.guest) and v.status = 'active' and v.updated_at >= now() - interval '7 days')),
      'in_progress', (select count(*) from live where status = 'active'),
      'today', (select n from days order by day desc limit 1),
      'week', (select count(*) from fin where at >= now() - interval '7 days'),
      'total', (select count(*) from fin),
      'days', (select jsonb_agg(jsonb_build_object('d', day, 'n', n, 'h', h) order by day) from days))
  ) into res;
  return res;
end $$;
revoke all on function public.admin_games(int, timestamptz) from public, anon;
grant execute on function public.admin_games(int, timestamptz) to authenticated;


-- =====================================================================================================
-- 25. Reactions in a game's chat (Dec 11): the Tavern's six (like, dislike, heart, draught, laugh, smh) on
--   any message in a saved game's chat. Only the game's two players can see or add them. One of each kind
--   per player per message; tapping it again takes it back. Like and dislike cancel each other out.
--   Players never write the table directly: game_react() is the only way in. No realtime publication:
--   the other player hears through the game's own channel, the same way a new message is announced.
-- =====================================================================================================
create table if not exists public.game_chat_reacts (
  line_id bigint not null references public.game_chat (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now(),
  primary key (line_id, user_id, kind)
);
create index if not exists game_chat_reacts_user on public.game_chat_reacts (user_id);
alter table public.game_chat_reacts enable row level security;
revoke all on public.game_chat_reacts from anon, authenticated;
grant select on public.game_chat_reacts to authenticated;
drop policy if exists "players read their game chat reactions" on public.game_chat_reacts;
create policy "players read their game chat reactions" on public.game_chat_reacts for select to authenticated
  using (exists (select 1 from public.game_chat c
                 where c.id = game_chat_reacts.line_id and (select auth.uid()) in (c.p1, c.p2)));

-- react to a message in one of your games, or take the reaction back. Returns true when it is now on
create or replace function public.game_react(p_id bigint, p_kind text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not (p_kind = any (public.react_kinds())) then raise exception 'Unknown reaction.'; end if;
  if not exists (select 1 from public.game_chat c
                 where c.id = p_id and me in (c.p1, c.p2)) then raise exception 'That message is gone.'; end if;
  if exists (select 1 from public.game_chat_reacts where line_id = p_id and user_id = me and kind = p_kind) then
    delete from public.game_chat_reacts where line_id = p_id and user_id = me and kind = p_kind;
    return false;
  end if;
  if p_kind in ('like', 'dislike') then
    delete from public.game_chat_reacts where line_id = p_id and user_id = me and kind = case p_kind when 'like' then 'dislike' else 'like' end;
  end if;
  if (select count(*) from public.game_chat_reacts where line_id = p_id and user_id = me) >= 6 then raise exception 'Six reactions on one message is plenty. Take one back first.'; end if;
  insert into public.game_chat_reacts (line_id, user_id, kind) values (p_id, me, p_kind);
  return true;
end $$;
revoke all on function public.game_react(bigint, text) from public, anon;
grant execute on function public.game_react(bigint, text) to authenticated;

-- 26. The Arcade (Dec 11): two machines to start, Trebuchet of the Dead ('trebuchet') and Pizza Tavern ('pizza').
--   Magic Labyrinth ('labyrinth') joined Dec 20, Grand Pip Falls ('fullhouse', its name when it was made) Dec 31.
--   A coin buys 1 credit on one machine (3 until Jan 1 2027: Ruston, so it costs more to play), and starting a game there uses 1 credit. Credits are kept per player
--   per machine and do not run out. Players never write the table directly: arcade_coin() and arcade_play()
--   are the only ways in. Nothing here touches the card game. The page is /arcade/ (arcade/cabinet.js calls these).
--   High scores: arcade_play() opens a row in arcade_plays and arcade_score() writes that game's score, once.
--   The top three on each machine hold its trophies (see "The Arcade's high score trophies" in section 10).
--   Scores come from the player's own device, the same trust as the rest of the site.
--   To add a machine: add its id to both tables' checks and to arcade_machines() (section 10), and give it a
--   trophy in arcade_trophies() (section 10) and TROPHIES in app.js.
-- =====================================================================================================
-- a coin dropped in a machine is a coin line of its own
alter table public.coins drop constraint if exists coins_reason_check;
alter table public.coins add constraint coins_reason_check check (reason in ('win', 'loss', 'host', 'place', 'buy', 'gift', 'beer', 'arcade'));

create table if not exists public.arcade_credits (
  user_id uuid not null references public.profiles (id) on delete cascade,
  machine text not null check (machine in ('trebuchet', 'pizza', 'labyrinth')),
  credits int not null default 0 check (credits between 0 and 99),
  plays int not null default 0,                 -- games started on this machine, ever
  updated_at timestamptz not null default now(),
  primary key (user_id, machine)
);
alter table public.arcade_credits drop constraint if exists arcade_credits_machine_check;
alter table public.arcade_credits add constraint arcade_credits_machine_check check (machine in ('trebuchet', 'pizza', 'labyrinth', 'fullhouse'));
alter table public.arcade_credits enable row level security;
revoke all on public.arcade_credits from anon, authenticated;
grant select on public.arcade_credits to authenticated;
drop policy if exists "own arcade credits" on public.arcade_credits;
create policy "own arcade credits" on public.arcade_credits for select to authenticated using ((select auth.uid()) = user_id);

-- the signed-in player's coins, their credits and best score on every machine, and each machine's top three:
-- { coins, per_coin, off, credits: { trebuchet, pizza, labyrinth }, best: { ... }, top: { trebuchet: [{ place, id, name, score }], pizza: [...], labyrinth: [...] } }
create or replace function public.arcade_state() returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'coins', public.coin_balance(auth.uid()),
    'per_coin', 1,
    'off', public.board_off(auth.uid()),   -- off the board: this player's scores are kept but never shown on a machine's top three
    'credits', (select jsonb_object_agg(m, coalesce((select c.credits from public.arcade_credits c where c.user_id = auth.uid() and c.machine = m), 0))
                from unnest(public.arcade_machines()) m),
    'best', (select jsonb_object_agg(m, coalesce((select max(a.score) from public.arcade_plays a where a.user_id = auth.uid() and a.machine = m), 0))
             from unnest(public.arcade_machines()) m),
    'top', (select jsonb_object_agg(m, coalesce((select jsonb_agg(jsonb_build_object('place', t.place, 'id', t.user_id, 'name', t.username, 'score', t.score) order by t.place)
                                                  from public.arcade_top(m) t), '[]'::jsonb))
            from unnest(public.arcade_machines()) m)) end
$$;
revoke all on function public.arcade_state() from public, anon;
grant execute on function public.arcade_state() to authenticated;

-- drop a coin in a machine: 1 coin for 1 credit there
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
  if coalesce(have, 0) + 1 > 99 then raise exception 'That machine is full of credits. Play a few first.'; end if;
  if public.coin_balance(me) < 1 then raise exception 'Not enough coins. Play at the card table to earn more.'; end if;
  insert into public.coins (user_id, amount, reason, ref) values (me, -1, 'arcade', p_machine || ':' || gen_random_uuid());
  insert into public.arcade_credits (user_id, machine, credits) values (me, p_machine, 1)
    on conflict (user_id, machine) do update set credits = public.arcade_credits.credits + 1, updated_at = now();
  return public.arcade_state();
end $$;
revoke all on function public.arcade_coin(text) from public, anon;
grant execute on function public.arcade_coin(text) to authenticated;

-- start a game on a machine: uses 1 credit there. "play" in the answer is the game's number, for arcade_score()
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
revoke all on function public.arcade_play(text) from public, anon;
grant execute on function public.arcade_play(text) to authenticated;

-- a game ended: write its score. Once per game, by the player who started it, within 6 hours of the start.
-- The answer is arcade_state() plus { machine, score, place, was, new_best }: place is where the player now
-- stands on that machine (1 to 3, or null) and was is where they stood before this game.
-- The Tavern hears about it (kind 'score') when the game moves the player up into or within the top three, or when
-- the leader beats their own high score. data: { machine, score, place, was, over, over_name }, where over is the player
-- just knocked out of first place. Players banned from the Tavern's chat are not announced.
create or replace function public.arcade_score(p_play bigint, p_score int) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  r public.arcade_plays;
  was_place int;
  old_best int;
  new_place int;
  nm text;
  led uuid;
  led_name text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_score is null or p_score < 0 or p_score > 1000000 then raise exception 'That score cannot be saved.'; end if;
  select * into r from public.arcade_plays where id = p_play and user_id = me for update;
  if not found then raise exception 'That game is not on record.'; end if;
  if r.score is not null then                         -- already saved (a second send of the same game): change nothing
    return public.arcade_state() || jsonb_build_object('machine', r.machine, 'score', r.score, 'again', true,
      'place', (select t.place from public.arcade_top(r.machine) t where t.user_id = me));
  end if;
  if r.started_at < now() - interval '6 hours' then raise exception 'That game was started too long ago to count.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('arcade:' || r.machine, 0)); -- one score at a time per machine, so "was" and "place" are true
  select t.place into was_place from public.arcade_top(r.machine) t where t.user_id = me;
  select t.user_id, t.username into led, led_name from public.arcade_top(r.machine) t where t.place = 1;
  select coalesce(max(a.score), 0) into old_best from public.arcade_plays a where a.user_id = me and a.machine = r.machine;
  update public.arcade_plays set score = p_score, ended_at = now() where id = r.id;
  select t.place into new_place from public.arcade_top(r.machine) t where t.user_id = me;
  if p_score > old_best and (new_place < coalesce(was_place, 4) or new_place = 1)
     and not exists (select 1 from public.chat_bans where user_id = me) then
    begin
      select username into nm from public.profiles where id = me;
      insert into public.tavern (kind, user_id, name, data) values ('score', me, nm,
        jsonb_build_object('machine', r.machine, 'score', p_score, 'place', new_place, 'was', was_place)
        || case when new_place = 1 and led <> me then jsonb_build_object('over', led, 'over_name', led_name) else '{}'::jsonb end);
      perform public.tavern_prune();
    exception when others then null;                    -- the Tavern line is a nicety; the score stands without it
    end;
  end if;
  return public.arcade_state() || jsonb_build_object('machine', r.machine, 'score', p_score, 'was', was_place, 'new_best', p_score > old_best,
    'place', new_place);
end $$;
revoke all on function public.arcade_score(bigint, int) from public, anon;
grant execute on function public.arcade_score(bigint, int) to authenticated;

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
alter table public.tourney_mails add constraint tourney_mails_kind_check check (kind in ('open', 'start', 'match', 'out', 'trophy'));
alter table public.tourney_mails enable row level security;   -- no policies: only the functions below touch it
revoke all on public.tourney_mails from anon, authenticated;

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
revoke all on function public.tourney_mail_due(timestamptz) from public, anon, authenticated;
grant execute on function public.tourney_mail_due(timestamptz) to service_role;
grant select, insert, delete on public.tourney_mails to service_role;

-- the function is called without a key, on purpose: it takes no input and can only send what is due, once
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tourney-email';
    perform cron.schedule('tourney-email', '*/10 * * * *', $job$
      select net.http_post(url := 'https://pbjmprzfpukeofqjqpqp.supabase.co/functions/v1/tourney-email', body := '{}'::jsonb)
      where exists (select 1 from public.tourney_mail_due()) $job$);
  end if;
end $$;

-- 28. Coin gifts (Dec 15) --------------------------------------------------------
-- Every new account starts with 10 coins ('gift', ref 'welcome'), given the moment it picks a username.
-- Everyone who joined before that gets 10 the next time they open the game ('gift', ref 'thanks-2026-12'): the game asks
-- gift_claim() when it is ready to show the pop-up, and it answers with the amount once, then null forever after.
create or replace function public.profiles_welcome_coins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.coin_give(new.id, 10, 'gift', 'welcome');
  return null;
exception when others then return null; -- coins must never stand in the way of signing up
end $$;
revoke all on function public.profiles_welcome_coins() from public, anon, authenticated;
drop trigger if exists profiles_welcome_coins on public.profiles;
create trigger profiles_welcome_coins after insert on public.profiles for each row execute function public.profiles_welcome_coins();

create or replace function public.gift_claim() returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); got int;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) or public.is_regular(me) then return null; end if;
  if exists (select 1 from public.coins where user_id = me and reason = 'gift' and ref = 'welcome') then return null; end if;
  insert into public.coins (user_id, amount, reason, ref) values (me, 10, 'gift', 'thanks-2026-12')
    on conflict do nothing returning amount into got;
  return got;
end $$;
revoke all on function public.gift_claim() from public, anon;
grant execute on function public.gift_claim() to authenticated;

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
revoke all on function public.tourney_watch(text, text) from public;
grant execute on function public.tourney_watch(text, text) to anon, authenticated;

-- 30. @mentions in the Tavern (Dec 16) ------------------------------------------------
-- tavern_say() (section 13) notes who a message mentions in its data ({ at: [{ id, name }] }), and the mention-push
-- function tells the ones who switched notifications on. At most one notification a minute from one player to another.
create table if not exists public.mention_pushes (
  sender uuid not null references public.profiles (id) on delete cascade,
  target uuid not null references public.profiles (id) on delete cascade,
  line bigint not null,
  sent_at timestamptz not null default now(),
  primary key (sender, target)
);
create index if not exists mention_pushes_target on public.mention_pushes (target);
alter table public.mention_pushes enable row level security;
revoke all on public.mention_pushes from anon, authenticated;

-- Muting still hides messages on the device it was done on. It is noted here as well, only so that a muted player
-- can't reach you with a notification by mentioning you.
create table if not exists public.chat_mutes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  other uuid not null references public.profiles (id) on delete cascade,
  primary key (user_id, other)
);
create index if not exists chat_mutes_other on public.chat_mutes (other);
alter table public.chat_mutes enable row level security;
revoke all on public.chat_mutes from anon, authenticated;

create or replace function public.chat_mute(p_ids uuid[], p_on boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if p_on then
    insert into public.chat_mutes (user_id, other)
    select me, p.id from public.profiles p where p.id = any (p_ids[1:200]) and p.id <> me on conflict do nothing;
  else
    delete from public.chat_mutes where user_id = me and other = any (p_ids);
  end if;
end $$;
revoke all on function public.chat_mute(uuid[], boolean) from public, anon;
grant execute on function public.chat_mute(uuid[], boolean) to authenticated;

-- 31. The Tavern Keeper's nightly word (Dec 16) ---------------------------------------
-- Once a day of a daily tournament is settled (every match has a winner and the deadline has passed), one Tavern line of
-- kind 'keeper' is posted with that day's facts. The game writes what she says from them (recap.js). She is a voice of
-- the house, not an account: the line has no user_id. Players can react to it like any message.
create table if not exists public.tourney_recaps (
  tourney uuid not null references public.tourneys (id) on delete cascade,
  day int not null,
  posted_at timestamptz not null default now(),
  primary key (tourney, day)
);
alter table public.tourney_recaps enable row level security;
revoke all on public.tourney_recaps from anon, authenticated;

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
revoke all on function public.tourney_recap_data(uuid, int) from public, anon, authenticated;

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
revoke all on function public.tourney_recap() from public, anon, authenticated;

-- every 5 minutes, a minute behind tourney_sweep, which settles the day at its deadline: so she speaks a minute after
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tourney-recap';
    perform cron.schedule('tourney-recap', '1-59/5 * * * *', 'select public.tourney_recap()');
  end if;
end $$;

-- 33. A round for the house ---------------------------------------------------------------
-- A player buys everyone in the Tavern a drink (Dec 16), 1 coin a drink, two ways:
--   here now    one drink for each player on the Tavern page (tavern_seen in the last 2 and a half minutes), buyer included
--   an open tab the same, and then one for each player who walks in after, until the limit the buyer set is poured,
--               a day has passed, the buyer closes it, or the buyer's coins run out. One drink a player on each tab.
-- Anyone with both hands full is passed over and costs nothing; on a tab they get theirs once a hand is free.
-- Coins are paid drink by drink, so nothing is ever held back or refunded. The Regulars are not poured for.
create table if not exists public.tabs (
  id bigint generated always as identity primary key,
  buyer uuid not null references public.profiles (id) on delete cascade,
  beer text not null,
  cap int not null check (cap between 1 and 50),
  poured int not null default 0,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index if not exists tabs_one_open on public.tabs (buyer) where closed_at is null;
create table if not exists public.tab_pours (
  tab bigint not null references public.tabs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (tab, user_id)
);
alter table public.tabs enable row level security;        -- no policies: only the functions below touch them
alter table public.tab_pours enable row level security;
revoke all on public.tabs, public.tab_pours from anon, authenticated;

-- who is in the Tavern now, the buyer always among them
create or replace function public.round_here(p_me uuid) returns table (user_id uuid)
language sql stable security definer set search_path = public
as $$
  select s.user_id from public.tavern_seen s
    where s.at > now() - interval '150 seconds' and not exists (select 1 from public.regulars r where r.id = s.user_id)
  union select p_me;
$$;
revoke all on function public.round_here(uuid) from public, anon, authenticated;

-- one drink from p_buyer into p_for's hand: the beer's id, or null when their hands are full or the buyer has no coin.
-- The caller already holds the buyer's coin lock (the same order as buy_beer: coins, then the drinker)
create or replace function public.round_pour(p_buyer uuid, p_for uuid, p_beer text) returns bigint
language plpgsql security definer set search_path = public
as $$
declare bid bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('beers:' || p_for::text, 0));
  if (select count(*) from public.beers where holder = p_for and created_at > now() - interval '30 minutes') >= 2 then return null; end if;
  if public.coin_balance(p_buyer) < public.bar_price() then return null; end if;
  insert into public.beers (holder, beer, bought_by) values (p_for, p_beer, p_buyer) returning id into bid;
  insert into public.coins (user_id, amount, reason, ref) select p_buyer, -public.bar_price(), 'beer', bid::text where public.bar_price() > 0;
  return bid;
end $$;
revoke all on function public.round_pour(uuid, uuid, text) from public, anon, authenticated;

-- the drink as it is poured today: in the holiday season a draught comes as a holiday drink, and the other way round after it
create or replace function public.round_drink(p_beer text) returns text
language sql stable security definer set search_path = public
as $$
  select case when names ? p_beer then p_beer else (select k from jsonb_object_keys(names) k where not public.space_drinks() ? k order by md5(k || p_beer) limit 1) end
  from (select case when public.cocoa_time() then public.cocoa_names() else public.beer_names() end || public.space_drinks() || case when public.nye_time() then public.nye_drinks() else '{}'::jsonb end as names) x;
$$;
revoke all on function public.round_drink(text) from public, anon, authenticated;

-- what the round sheet shows: { others, pours, coins, tab: { beer, cap, poured } or null }. pours: how many would get one now
create or replace function public.round_look() returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'others', (select count(*) from public.round_here(auth.uid()) h where h.user_id <> auth.uid()),
    'pours', (select count(*) from public.round_here(auth.uid()) h
      where (select count(*) from public.beers b where b.holder = h.user_id and b.created_at > now() - interval '30 minutes') < 2),
    'coins', public.coin_balance(auth.uid()),
    'tab', (select jsonb_build_object('beer', t.beer, 'cap', t.cap, 'poured', t.poured) from public.tabs t
      where t.buyer = auth.uid() and t.closed_at is null and t.opened_at > now() - interval '1 day'))
  where auth.uid() is not null;
$$;
revoke all on function public.round_look() from public, anon;
grant execute on function public.round_look() to authenticated;

-- buy it. p_max: the most drinks to pour now (the number the buyer was shown, so it never costs more than that).
-- p_tab: 0 for the players here now, or the limit of an open tab. Returns { coins, n, tab }
create or replace function public.buy_round(p_beer text, p_max int, p_tab int default 0) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text; drink text; x record; n int := 0; most int; t bigint; have int;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'The barkeep won''t serve you.'; end if;
  if p_beer is null or not (public.beer_names() ? p_beer or public.cocoa_names() ? p_beer or public.space_drinks() ? p_beer or (public.nye_drinks() ? p_beer and public.nye_time())) then raise exception 'The barkeep has no such beer.'; end if;
  if public.space_drinks() ? p_beer and not 'table:space' = any (public.crest_owned(me)) then
    raise exception 'That one is only poured at the Space Bar. It opens with the Space Bar theme, after 25 ranked games.';
  end if;
  if coalesce(p_tab, 0) <> 0 and p_tab not between 2 and 50 then raise exception 'A tab runs from 2 to 50 drinks.'; end if;
  drink := public.round_drink(p_beer);
  most := case when coalesce(p_tab, 0) > 0 then p_tab else least(greatest(coalesce(p_max, 0), 0), 50) end;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0));
  have := public.coin_balance(me);
  if have < most and (coalesce(p_tab, 0) > 0 or public.bar_price() > 0) then raise exception 'That is % coins, and you have %.', most, have; end if;
  if coalesce(p_tab, 0) > 0 then
    update public.tabs set closed_at = now() where buyer = me and closed_at is null and opened_at <= now() - interval '1 day';
    if exists (select 1 from public.tabs where buyer = me and closed_at is null) then raise exception 'You already have a tab open. Close it first.'; end if;
    insert into public.tabs (buyer, beer, cap) values (me, drink, p_tab) returning id into t;
  elsif not exists (select 1 from public.round_here(me) h where h.user_id <> me) then
    raise exception 'Nobody else is in the Tavern right now. Open a tab instead.';
  end if;
  for x in select h.user_id from public.round_here(me) h order by h.user_id loop   -- always in the same order, so two rounds at once never block each other
    exit when n >= most;
    if public.round_pour(me, x.user_id, drink) is null then continue; end if;
    n := n + 1;
    if t is not null then insert into public.tab_pours (tab, user_id) values (t, x.user_id); end if;
  end loop;
  if t is null and n = 0 then raise exception 'Every hand in the Tavern is full. Try again in a few minutes.'; end if;
  if t is not null then update public.tabs set poured = n, closed_at = case when n >= cap then now() end where id = t; end if;
  begin
    insert into public.tavern (kind, user_id, name, body, data)
      values ('beer', me, nm, '🍻 bought a round for the Tavern', jsonb_build_object('beer', drink, 'house', true, 'n', n, 'cap', case when t is not null then p_tab end));
    perform public.tavern_prune();
  exception when others then null;
  end;
  return jsonb_build_object('coins', public.coin_balance(me), 'n', n, 'tab', t is not null and n < p_tab);
end $$;
revoke all on function public.buy_round(text, int, int) from public, anon;
grant execute on function public.buy_round(text, int, int) to authenticated;

create or replace function public.close_tab() returns void
language sql security definer set search_path = public
as $$ update public.tabs set closed_at = now() where buyer = auth.uid() and closed_at is null $$;
revoke all on function public.close_tab() from public, anon;
grant execute on function public.close_tab() to authenticated;

-- someone is in the Tavern (tavern_seen, section 19): pour them one from the oldest open tab they haven't had a drink on.
-- Returns { from, beer } when a drink was poured, else null
create or replace function public.tab_pour(p_for uuid) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare t public.tabs; who text; nm text; drink text;
begin
  for t in select * from public.tabs where closed_at is null and opened_at > now() - interval '1 day'
    and not exists (select 1 from public.tab_pours p where p.tab = tabs.id and p.user_id = p_for) order by id
  loop
    perform pg_advisory_xact_lock(hashtextextended('coins:' || t.buyer::text, 0));
    -- look again now that the tab is ours alone: someone else may have had the last one
    select * into t from public.tabs where id = t.id and closed_at is null and poured < cap
      and not exists (select 1 from public.tab_pours p where p.tab = tabs.id and p.user_id = p_for);
    if not found then continue; end if;
    if public.coin_balance(t.buyer) < 1 then update public.tabs set closed_at = now() where id = t.id; continue; end if;
    drink := public.round_drink(t.beer);
    if public.round_pour(t.buyer, p_for, drink) is null then return null; end if;   -- both hands full: next time
    insert into public.tab_pours (tab, user_id) values (t.id, p_for);
    update public.tabs set poured = poured + 1, closed_at = case when poured + 1 >= cap then now() end where id = t.id;
    select username into who from public.profiles where id = t.buyer;
    select username into nm from public.profiles where id = p_for;
    insert into public.tavern (kind, user_id, name, body, data)
      values ('beer', t.buyer, who, '🍻 bought ' || nm || ' a drink on the tab', jsonb_build_object('beer', drink, 'for', p_for, 'for_name', nm, 'tab', true));
    return jsonb_build_object('from', who, 'beer', drink, 'mine', t.buyer = p_for);
  end loop;
  return null;
end $$;
revoke all on function public.tab_pour(uuid) from public, anon, authenticated;

-- =====================================================================================================
-- 34. Decks (Dec 14): a second deck of Players, the Space Bar. Earned with 25 ranked games, never sold (section 51).
--   Owning: a row for 'deck:space' in crest_items (section 16), put there by space_unlock().
--   Dealing: only its owner, and only as the challenger: a challenge (section 8) or a gauntlet (section 15) carries the deck
--     on `deck`, and both players play it. Every other game is dealt the Classic deck. From December 16 through 25 every
--     game is dealt the Christmas deck instead (SEASON in data.js).
--   Guarding: players can't write games.deck, and games_touch (section 7) refuses a saved game whose cards and deck disagree.
--   Results: a Space Bar game counts on the leaderboard and pays coins like any other (matches.deck = 'space'), but earns
--     none of the 52 Classic badges and doesn't count toward them. It has 52 of its own: section 35.
-- The columns and the function changes are in the sections above; this section is the rest.
-- =====================================================================================================
alter table public.shop_items drop constraint if exists shop_items_id_check;
alter table public.shop_items add constraint shop_items_id_check check (id ~ '^(paint|shape|pattern|symbol|deck|table):[a-z]+$');
insert into public.shop_items (id, price, badge, sort) values ('deck:space', null, null, 100) on conflict (id) do nothing;
-- may this player deal that deck? Says why not.
create or replace function public.deck_check(p_user uuid, p_deck text) returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if p_deck is null or p_deck not in ('classic', 'space', 'motley') then raise exception 'Pick a deck.'; end if;
  if p_deck = 'motley' and not public.feature_ok(p_user, 'card_minting') then raise exception 'The Motley Deck is not open yet.'; end if;  -- section 54
  if p_deck = 'motley' and not public.motley_ok(p_user) then raise exception 'Mint a card to unlock the Motley Deck.'; end if;
  if p_deck = 'space' and not 'deck:space' = any (public.crest_owned(p_user)) then
    raise exception 'You don''t own the Sci-fi deck yet.';
  end if;
end $$;
revoke all on function public.deck_check(uuid, text) from public, anon, authenticated;

-- =====================================================================================================
-- 35. The Space Bar's badges and drinks (Dec 15): what comes with owning the deck, besides dealing it.
--   Badges: 52 of their own (SPACE_BADGES in space.js), each stored with sb_ in front. Earned in ranked Space Bar games, and only by a
--     player who owns the deck: their opponent plays the same game but gets none. 49 are worked out by the game itself and come with
--     the result both devices report (seat.b, cleaned by match_stats_clean against the list here); the rest are career counts.
--     Career counts take in every ranked Space Bar game the player has played, also those from before they bought the deck.
--   Drinks: space_drinks() and buy_beer in section 17.
-- =====================================================================================================
create or replace function public.space_badges() returns text[]
language sql immutable set search_path = public
as $$ select array[
    'small_step', 'perfect_landing', 'escape_pod', 'warp_speed', 'light_years', 'houston', 'machines',
    'invaders', 'outlaw_country', 'skeleton_crew', 'royal', 'full_house', 'to_the_moon', 'flush_gordon',
    'clowns', 'dead_mans_hand', 'high_roller', 'fours', 'dead_or_alive', 'work_day', 'rebellion',
    'foretold', 'monster_mash', 'city_limits', 'leader', 'turned_off', 'rebel_yell', 'dino_killer',
    'not_the_droid', 'red_shirt', 'beginners_luck', 'montage', 'core_breach', 'clones', 'be_back',
    'dinner_guest', 'lab_leak', 'can_run', 'read_em', 'ctrl_freak', 'deja_vu', 'protection',
    'last_call', 'helmets', 'bad_trip', 'spaghettified', 'own_medicine', 'hug_it_out', 'partners'
  ] $$;
revoke all on function public.space_badges() from public, anon, authenticated;

create or replace function public.award_space_badges(m public.matches) returns void
language plpgsql security definer set search_path = public
as $$
declare
  u uuid;
  b text;
  n int;
begin
  foreach u in array array[m.winner, m.loser] loop
    continue when not 'deck:space' = any (public.crest_owned(u));
    if m.stats is not null and jsonb_typeof(m.stats->'p'->(u::text)->'b') = 'array' then
      for b in select jsonb_array_elements_text(m.stats->'p'->(u::text)->'b') loop
        if b = any (public.space_badges()) then perform public.badge_give(u, 'sb_' || b, m.game_id); end if;
      end loop;
    end if;
    select count(*) into n from public.matches where u in (winner, loser) and deck = 'space';
    if n >= 10 then perform public.badge_give(u, 'sb_frequent_flyer_1', m.game_id); end if;
    if n >= 50 then perform public.badge_give(u, 'sb_frequent_flyer_2', m.game_id); end if;
    if n >= 250 then perform public.badge_give(u, 'sb_frequent_flyer_3', m.game_id); end if;
    n := public.deck_knockouts(u, 'space');
    if n >= 10 then perform public.badge_give(u, 'sb_exterminator_1', m.game_id); end if;
    if n >= 100 then perform public.badge_give(u, 'sb_exterminator_2', m.game_id); end if;
    if n >= 1000 then perform public.badge_give(u, 'sb_exterminator_3', m.game_id); end if;
    if u = m.winner and (select count(*) from unnest(public.deck_won_with(u, 'space')) t where t like 'sb\_%') >= 36 then
      perform public.badge_give(u, 'sb_full_manifest', m.game_id);
    end if;
  end loop;
end $$;
revoke all on function public.award_space_badges(public.matches) from public, anon, authenticated;
-- 37. Monthly and yearly leaderboards, and their trophies (Dec 18, 2026) --------------------------------------------
-- This month's board, the same shape as this year's (section 4). Clears on the 1st, Central time.
create or replace view public.leaderboard_month with (security_invoker = true) as
select l.id, l.username,
       count(*) filter (where m.winner = l.id and m.ranked)::int as wins,
       count(*) filter (where m.loser = l.id and m.ranked)::int as losses,
       max(m.played_at) as last_played, l.streak, l.pace, l.crest,
       max(coalesce(m.ended_at, m.played_at)) filter (where m.winner = l.id and m.ranked) as reached,
       l.off   -- off the board (section 4): only that player gets this row
from public.leaderboard l
join public.matches m on l.id in (m.winner, m.loser)
where coalesce(m.ended_at, m.played_at) >= public.board_from('month')
group by l.id, l.username, l.streak, l.pace, l.crest, l.off;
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
        and not exists (select 1 from public.board_out o where o.user_id = p.id and o.since < p_to)  -- off the board before it ended: no trophy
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
         from public.profiles p join g on p.id in (g.winner, g.loser)
         where not exists (select 1 from public.board_out o where o.user_id = p.id and o.since < p_to)  -- off the board: not named
         group by p.id, p.username)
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
drop function if exists public.board_awards();  -- the first draft took no argument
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

-- 39. Stale games are cleared (Dec 21, 2026) ------------------------------------------------------------------------
-- A saved game with no move for 7 days is deleted, whoever it was waiting on: no win, loss, coins, badge or Rage Quit,
-- and nothing in the match history. Rooms nobody joined and challenges nobody answered go the same way. The game's chat
-- goes with it. Finished games stay, and tournament games are left to tourney_sweep (section 10). Runs every hour.
-- Live since Dec 21, 2026, ahead of the after-Christmas release. Stop it: select cron.unschedule('games-clear');
create or replace function public.games_clear() returns int
language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  delete from public.games
   where status in ('active', 'waiting', 'challenge') and tourney is null and updated_at < now() - interval '7 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.games_clear() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'games-clear';
    perform cron.schedule('games-clear', '17 * * * *', 'select public.games_clear()');
  end if;
end $$;

-- 38. Motley Poker tables (Dec 21, 2026) --------------------------------------------------------------------------
--   Open to everyone from the day it ships (Ruston, Dec 21). To close it to all but testers, in the SQL editor:
--     update public.features set open = false where name = 'motley_poker';
--   A table has 2 to 4 seats. The rules are poker/poker.js, and ONLY the server runs them: the Edge Function poker-table deals,
--   keeps the clock, plays the Regulars and moves the coins. The whole table, hidden cards and all, is in poker_tables.state,
--   which no player can read; the function sends each seat what that seat may see.
--   Whoever opens a table picks its size and whether Tavern Regulars may sit at it (poker_tables.regulars). They only fill empty
--   seats, once a player has waited 2 minutes, and give the seat up between hands when a player wants it.
--   Coins: a hand counts when 2 or more players with 5 coins are dealt in. Each stakes the most a hand can cost (5) as it is dealt,
--   'stake'; what they did not bet comes back when they are done, 'refund'; the winner gets the pot, 'pot'. So nobody can
--   spend the coins somewhere else half way through a hand. ref is 'poker:' and the hand's id, once each. A hand nobody wins gives
--   everything back. With fewer than 2 such players it is a practice hand and no coins move.
--   The table and its coins are saved together or not at all (poker_commit), and only on top of the version that was read.
insert into public.features (name, open, note) values ('motley_poker', false, 'Motley Poker tables (section 38): open a table, sit down, play for the pot') on conflict (name) do nothing;
alter table public.coins drop constraint if exists coins_reason_check;
alter table public.coins add constraint coins_reason_check check (reason in ('win', 'loss', 'host', 'place', 'buy', 'gift', 'beer', 'arcade', 'refund', 'stake', 'pot'));

create table if not exists public.poker_tables (
  id uuid primary key default gen_random_uuid(),
  creator uuid references public.profiles (id) on delete set null,
  size int not null check (size between 2 and 4),
  regulars boolean not null default true,       -- may Tavern Regulars sit here? The creator's choice
  open boolean not null default true,
  ver int not null default 1,
  state jsonb not null,                         -- everything, hidden cards included: never sent to a player as it is
  phase text not null default 'wait',
  hand int not null default 0,
  counts boolean not null default false,        -- is the hand on the table for real coins?
  due_at timestamptz,                           -- when the server has something to do by itself (time is up, a Regular's move, the next hand)
  driver uuid,                                  -- the run of the function that is looking after the table now, until driver_until
  driver_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists poker_tables_due on public.poker_tables (due_at) where open;
create table if not exists public.poker_seats (
  user_id uuid primary key references public.profiles (id) on delete cascade,   -- so a player is at one table at a time
  table_id uuid not null references public.poker_tables (id) on delete cascade,
  seat int check (seat between 0 and 3),        -- null: waiting for a Regular to give up a seat
  seen_at timestamptz not null default now()    -- when their device last asked about the table
);
create index if not exists poker_seats_table on public.poker_seats (table_id);
alter table public.poker_tables enable row level security;   -- no policies: players only see poker_list() and what the function sends
alter table public.poker_seats enable row level security;
revoke all on public.poker_tables, public.poker_seats from anon, authenticated;

-- the open tables, for the Tavern. No cards.
create or replace function public.poker_list() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.feature_ok(auth.uid(), 'motley_poker') then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'size', t.size, 'regulars', t.regulars, 'phase', t.phase, 'hand', t.hand, 'counts', t.counts,
      'by', (select username from public.profiles where id = t.creator),
      'mine', exists (select 1 from public.poker_seats m where m.table_id = t.id and m.user_id = auth.uid()),
      'seats', coalesce((select jsonb_agg(jsonb_build_object('seat', s.seat, 'user', s.user_id, 'name', p.username, 'regular', public.is_regular(s.user_id)) order by s.seat)
        from public.poker_seats s join public.profiles p on p.id = s.user_id where s.table_id = t.id), '[]'::jsonb)) order by t.created_at)
    from public.poker_tables t where t.open), '[]'::jsonb);
end $$;
revoke all on function public.poker_list() from public, anon;
grant execute on function public.poker_list() to authenticated;

-- ---- everything below is for the Edge Function only (service_role)
create or replace function public.poker_user(p_user uuid) returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('ok', public.feature_ok(p.id, 'motley_poker') and not public.is_regular(p.id), 'name', p.username, 'coins', public.coin_balance(p.id),
    'table', (select s.table_id from public.poker_seats s where s.user_id = p.id))
  from public.profiles p where p.id = p_user;
$$;

-- one table, with who is there: their coins, and how long ago each was last seen. p_user: the player asking, who is thereby seen.
create or replace function public.poker_load(p_table uuid, p_user uuid default null) returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if p_user is not null then
    update public.poker_seats set seen_at = now() where user_id = p_user and table_id = p_table and seen_at < now() - interval '10 seconds';
  end if;
  return (select jsonb_build_object('id', t.id, 'ver', t.ver, 'open', t.open, 'state', t.state, 'now', (extract(epoch from now()) * 1000)::bigint,
    'people', coalesce((select jsonb_object_agg(s.user_id, jsonb_build_object('coins', public.coin_balance(s.user_id), 'away', (extract(epoch from now() - s.seen_at) * 1000)::bigint))
      from public.poker_seats s where s.table_id = t.id), '{}'::jsonb))
    from public.poker_tables t where t.id = p_table);
end $$;

-- Regulars who are not at a poker table
create or replace function public.poker_regulars() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', p.username)), '[]'::jsonb) from public.regulars r join public.profiles p on p.id = r.id
  where not exists (select 1 from public.poker_seats s where s.user_id = r.id);
$$;

create or replace function public.poker_new(p_user uuid, p_size int, p_regulars boolean, p_state jsonb, p_due timestamptz) returns uuid
language plpgsql security definer set search_path = public
as $$
declare tid uuid;
begin
  if not public.feature_ok(p_user, 'motley_poker') then raise exception 'Poker tables are not open yet.'; end if;
  if exists (select 1 from public.poker_seats where user_id = p_user) then raise exception 'You are already at a table.'; end if;
  insert into public.poker_tables (creator, size, regulars, state, due_at) values (p_user, p_size, p_regulars, p_state, p_due) returning id into tid;
  insert into public.poker_seats (user_id, table_id, seat) values (p_user, tid, 0);
  return tid;
end $$;

-- Save a table, who is at it, and the coins that moved, together. Returns the new version, or null when somebody else saved first (read
-- it again). p_coins: [{ user, amount, reason, ref }]. Raises 'short <user>' when a player can't cover a stake.
create or replace function public.poker_commit(p_table uuid, p_ver int, p_state jsonb, p_due timestamptz, p_phase text, p_hand int, p_counts boolean, p_open boolean, p_seats jsonb, p_coins jsonb)
returns int
language plpgsql security definer set search_path = public
as $$
declare t public.poker_tables; c record; s record;
begin
  select * into t from public.poker_tables where id = p_table for update;
  if not found or not t.open or t.ver <> p_ver then return null; end if;
  for c in select (x->>'user')::uuid as u, (x->>'amount')::int as n, x->>'reason' as why, x->>'ref' as ref from jsonb_array_elements(p_coins) x order by 1 loop
    if c.why not in ('stake', 'refund', 'pot') or c.ref not like 'poker:%' or (c.why = 'stake') <> (c.n < 0) then raise exception 'bad coin line'; end if;
    if c.n < 0 then
      perform 1 from public.profiles where id = c.u for update;   -- one stake at a time for each player
      if public.coin_balance(c.u) < -c.n then
        if public.is_regular(c.u) then insert into public.coins (user_id, amount, reason, ref) values (c.u, 20, 'gift', 'regular:' || gen_random_uuid()); -- Regulars play on the house
        else raise exception 'short %', c.u; end if;
      end if;
    end if;
    insert into public.coins (user_id, amount, reason, ref) values (c.u, c.n, c.why, c.ref);   -- a second line for the same thing is an error, and nothing is saved
  end loop;
  delete from public.poker_seats where table_id = p_table and (not p_open or user_id not in (select (x->>'user')::uuid from jsonb_array_elements(p_seats) x));
  if p_open then
    for s in select (x->>'user')::uuid as u, (x->>'seat')::int as seat from jsonb_array_elements(p_seats) x order by 1 loop
      if exists (select 1 from public.poker_seats where user_id = s.u and table_id <> p_table) then raise exception 'You are already at a table.'; end if;
      insert into public.poker_seats (user_id, table_id, seat) values (s.u, p_table, s.seat) on conflict (user_id) do update set seat = excluded.seat;
    end loop;
  end if;
  update public.poker_tables set state = p_state, ver = ver + 1, due_at = case when p_open then p_due end, phase = p_phase, hand = p_hand, counts = p_counts, open = p_open, updated_at = now()
    where id = p_table;
  return p_ver + 1;
end $$;

-- one run of the function looks after a table at a time. True: it's yours for the next p_secs seconds. p_secs 0 lets go of it.
create or replace function public.poker_drive(p_table uuid, p_driver uuid, p_secs int) returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  update public.poker_tables set driver = case when p_secs > 0 then p_driver end, driver_until = case when p_secs > 0 then now() + make_interval(secs => p_secs) end
    where id = p_table and open and (driver is null or driver = p_driver or driver_until < now());
  return found;
end $$;

-- tables left with something to do (everybody closed the game, say): the minute knock below has the function see to them
create or replace function public.poker_due() returns jsonb
language sql stable security definer set search_path = public
as $$ select coalesce(jsonb_agg(id), '[]'::jsonb) from (select id from public.poker_tables where open and due_at < now() - interval '3 seconds' order by due_at limit 20) x $$;

do $$ declare f text; begin
  foreach f in array array['poker_user(uuid)', 'poker_load(uuid, uuid)', 'poker_regulars()', 'poker_new(uuid, int, boolean, jsonb, timestamptz)',
    'poker_commit(uuid, int, jsonb, timestamptz, text, int, boolean, boolean, jsonb, jsonb)', 'poker_drive(uuid, uuid, int)', 'poker_due()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'poker-table';
    perform cron.schedule('poker-table', '* * * * *', $job$
      select net.http_post(url := 'https://pbjmprzfpukeofqjqpqp.supabase.co/functions/v1/poker-table', body := '{"tick":true}'::jsonb,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-keeper-key', (select decrypted_secret from vault.decrypted_secrets where name = 'keeper_key')))
      where public.poker_due() <> '[]'::jsonb
    $job$);
    -- closed tables are kept two days, in case a hand needs looking into
    perform cron.unschedule(jobid) from cron.job where jobname = 'poker-tidy';
    perform cron.schedule('poker-tidy', '17 9 * * *', $job$delete from public.poker_tables where not open and updated_at < now() - interval '2 days'$job$);
  end if;
end $$;

-- 40. Better chat: answers, and "Seen" (Dec 22, 2026) -----------------------------------------------------------------
-- An answer remembers which message it is about. game_say() and tavern_say() (section 13) stay as they are, with all their
-- checks; game_reply() and tavern_reply() say the message through them, then note what it answers. If that message is gone
-- by then, the answer is posted as an ordinary message. Only the id (and in the Tavern the name) is kept, never a copy of
-- the words, so a message an admin takes down disappears from the answers to it as well.
alter table public.game_chat add column if not exists re bigint;

create or replace function public.game_reply(p_game uuid, p_text text, p_re bigint)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare nid bigint;
begin
  nid := public.game_say(p_game, p_text);
  update public.game_chat c set re = o.id from public.game_chat o
    where c.id = nid and o.id = p_re and o.id < nid and o.p1 = c.p1 and o.p2 = c.p2;
  return nid;
end $$;
revoke all on function public.game_reply(uuid, text, bigint) from public, anon;
grant execute on function public.game_reply(uuid, text, bigint) to authenticated;

-- What it answers is written with the message itself (Dec 23), so a reply never shows in the main chat before it joins its thread
create or replace function public.tavern_reply(p_text text, p_re bigint)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare nid bigint; re jsonb;
begin
  select jsonb_build_object('re', jsonb_build_object('id', o.id, 'uid', o.user_id, 'name', o.name)) into re from public.tavern o where o.id = p_re and o.kind = 'say';
  if re is null then raise exception 'That message is gone.'; end if;
  perform set_config('motley.re', re::text, true);
  nid := public.tavern_say(p_text);
  perform set_config('motley.re', '', true);
  return nid;
end $$;
revoke all on function public.tavern_reply(text, bigint) from public, anon;
grant execute on function public.tavern_reply(text, bigint) to authenticated;

-- how far each player has read the chat they share with another (saved games only; not in the Tavern). Only the two of them see it
create table if not exists public.game_chat_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  other uuid not null references public.profiles (id) on delete cascade,
  line bigint not null,
  seen_at timestamptz not null default now(),
  primary key (user_id, other)
);
create index if not exists game_chat_seen_other on public.game_chat_seen (other);
alter table public.game_chat_seen enable row level security;
revoke all on public.game_chat_seen from anon, authenticated;
grant select on public.game_chat_seen to authenticated;
drop policy if exists "players see who has read their chat" on public.game_chat_seen;
create policy "players see who has read their chat" on public.game_chat_seen for select to authenticated
  using ((select auth.uid()) in (user_id, other));

create or replace function public.game_seen(p_game uuid, p_line bigint)
returns void
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); g public.games; o uuid; top bigint;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into g from public.games where id = p_game;
  if not found or g.guest is null or me not in (g.host, g.guest) then raise exception 'You are not in that game.'; end if;
  o := case when me = g.host then g.guest else g.host end;
  -- never further than the newest message there is
  select max(id) into top from public.game_chat where p1 = least(me, o) and p2 = greatest(me, o) and id <= p_line;
  if top is null then return; end if;
  insert into public.game_chat_seen as s (user_id, other, line) values (me, o, top)
    on conflict (user_id, other) do update set line = excluded.line, seen_at = now() where s.line < excluded.line;
end $$;
revoke all on function public.game_seen(uuid, bigint) from public, anon;
grant execute on function public.game_seen(uuid, bigint) to authenticated;


-- 42. Feedback: the first game's three questions, and the admin's view of it all (Dec 22, 2026) ------------------------
-- After a finished game the page asks three quick things (stars, how easy it was to learn, a note): a new player after
-- their first one, and everyone from before this went live after their next one.
-- One row per account, written the moment it is asked, so nobody is ever asked twice, on any device, even if they skip.
--   survey_start()  'first' or 'later' if this player should be asked now (and marks them asked), otherwise null
--   survey_send()   their answers; all empty means they skipped
-- Admins (chat_admins) read those answers and the notes in `feedback` (section 6) through admin_feedback().
-- Both tables are closed to everyone: these functions are the only way in.
create table if not exists public.surveys (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  asked_at timestamptz not null default now(),
  done_at timestamptz,
  status text not null default 'asked' check (status in ('asked', 'skipped', 'answered')),
  stars smallint check (stars between 1 and 5),
  learn text check (learn in ('easy', 'ok', 'hard')),
  note text check (char_length(note) <= 2000),
  game jsonb,
  read_at timestamptz
);
alter table public.surveys enable row level security;
revoke all on public.surveys from anon, authenticated;
alter table public.feedback add column if not exists read_at timestamptz;

create or replace function public.survey_start()
returns text
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); n int; got int;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then return null; end if;
  if exists (select 1 from public.surveys where user_id = me) then return null; end if;
  -- the game that just ended may be saved already or not, so one finished game still counts as the first.
  -- games against the computer are not saved, so they are not counted here. It only picks the pop-up's title
  select count(*) into n from (
    select m.game_id from public.matches m where me in (m.winner, m.loser)
    union select x.gid from public.game_log x where me in (x.host, x.guest)) g;
  insert into public.surveys (user_id) values (me) on conflict do nothing;
  get diagnostics got = row_count;
  return case when got = 0 then null when n > 1 then 'later' else 'first' end;
end $$;
revoke all on function public.survey_start() from public, anon;
grant execute on function public.survey_start() to authenticated;

create or replace function public.survey_send(p_stars int, p_learn text, p_note text, p_game jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare t text := nullif(left(btrim(coalesce(p_note, '')), 2000), ''); empty boolean;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  empty := p_stars is null and p_learn is null and t is null;
  update public.surveys set status = case when empty then 'skipped' else 'answered' end, done_at = now(),
      stars = p_stars, learn = p_learn, note = t,
      game = case when jsonb_typeof(p_game) = 'object' and length(p_game::text) <= 1000 then p_game end
    where user_id = auth.uid() and (status = 'asked' or (status = 'skipped' and not empty));
end $$;
revoke all on function public.survey_send(int, text, text, jsonb) from public, anon;
grant execute on function public.survey_send(int, text, text, jsonb) to authenticated;

-- p_limit notes at a time, newest first (p_before is the id to page from), and with the first page the
-- first-game answers: the newest 200, and totals over all of them. unread counts both kinds.
create or replace function public.admin_feedback(p_limit int default 50, p_before bigint default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare lim int := least(greatest(coalesce(p_limit, 50), 1), 200); res jsonb;
begin
  if auth.uid() is null or not exists (select 1 from public.chat_admins where user_id = auth.uid()) then
    raise exception 'Only an admin can do that.';
  end if;
  with page as (
    select f.id, f.created_at as at, f.name, p.username, f.message, f.context, f.read_at is not null as read
    from public.feedback f left join public.profiles p on p.id = f.user_id
    where p_before is null or f.id < p_before
    order by f.id desc limit lim + 1
  )
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(to_jsonb(q) order by q.id desc) from (select * from page order by id desc limit lim) q), '[]'::jsonb),
    'more', (select count(*) from page) > lim,
    'total', (select count(*) from public.feedback),
    'unread', (select count(*) from public.feedback where read_at is null)
            + (select count(*) from public.surveys where status = 'answered' and read_at is null)) into res;
  if p_before is null then
    res := res || jsonb_build_object('first', (select jsonb_build_object(
      'asked', count(*),
      'answered', count(*) filter (where s.status = 'answered'),
      'avg', round(avg(s.stars), 1),
      'rated', count(s.stars),
      'stars', jsonb_build_array(count(*) filter (where s.stars = 1), count(*) filter (where s.stars = 2),
        count(*) filter (where s.stars = 3), count(*) filter (where s.stars = 4), count(*) filter (where s.stars = 5)),
      'learn', jsonb_build_object('easy', count(*) filter (where s.learn = 'easy'), 'ok', count(*) filter (where s.learn = 'ok'),
        'hard', count(*) filter (where s.learn = 'hard')),
      'rows', coalesce((select jsonb_agg(to_jsonb(q) order by q.at desc) from (
        select a.user_id as id, a.done_at as at, p.username, a.stars, a.learn, a.note, a.game, a.read_at is not null as read
        from public.surveys a join public.profiles p on p.id = a.user_id
        where a.status = 'answered' order by a.done_at desc limit 200) q), '[]'::jsonb))
      from public.surveys s));
  end if;
  return res;
end $$;
revoke all on function public.admin_feedback(int, bigint) from public, anon;
grant execute on function public.admin_feedback(int, bigint) to authenticated;

-- marks what the admin has seen as read, on every device: notes up to p_upto, answers up to p_first
create or replace function public.admin_feedback_read(p_upto bigint, p_first timestamptz default null)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.chat_admins where user_id = auth.uid()) then
    raise exception 'Only an admin can do that.';
  end if;
  update public.feedback set read_at = now() where read_at is null and id <= p_upto;
  update public.surveys set read_at = now() where read_at is null and status = 'answered' and done_at <= p_first;
end $$;
revoke all on function public.admin_feedback_read(bigint, timestamptz) from public, anon;
grant execute on function public.admin_feedback_read(bigint, timestamptz) to authenticated;

-- 50. The notice box: what each player has unwrapped and read (Dec 22, 2026) --------------------------------------------
-- One row per gift: 'deck:space', a theme ('item:table:...'), a trophy ('cup:...', 'board:...', 'arcade:...') or a piece of news ('news:...'). place is the
-- trophy's place when it was shown (0: an Arcade place since lost). Written by the game (loadGifts and giftSeen in app.js) and
-- worth nothing: trophies and decks are handed out elsewhere.
create table if not exists public.gifts_seen (
  user_id uuid not null references public.profiles(id) on delete cascade,
  gift text not null check (char_length(gift) between 1 and 80),
  place smallint not null default 1 check (place between 0 and 3),
  primary key (user_id, gift)
);
alter table public.gifts_seen enable row level security;
drop policy if exists "your own gifts" on public.gifts_seen;
create policy "your own gifts" on public.gifts_seen for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.gifts_seen from anon, authenticated;
grant select, insert, update on public.gifts_seen to authenticated;

-- 51. The Sci-fi deck and the Space Bar theme: earned with 25 ranked games (Ruston, Dec 23, 2026) ------------------------
-- Nobody can buy either one: their price in shop_items is empty, and shop_buy() refuses. The 25th ranked game a player finishes, won
-- or lost, puts both in crest_items with how = 'gift', and they wait in that player's notice box as two presents. Ranked games are
-- counted the way the leaderboard counts them (matches.ranked). Change the number in space_goal(); the game reads it from my_wallet().
-- A theme is a shop item, 'table:<id>' (SPACE_FELTS in app.js). The plain felts are everyone's and are not listed. The Space Bar's
-- drinks come with 'table:space' (buy_beer, buy_round).
-- To give an item away by hand: insert into public.crest_items (user_id, item, how) values ('<player>', 'table:space', 'gift') on conflict do nothing;
insert into public.shop_items (id, price, badge, sort) values ('deck:space', null, null, 100), ('table:space', null, null, 111)
  on conflict (id) do update set price = null, sort = excluded.sort;
create or replace function public.space_unlock(p_user uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_user is null or exists (select 1 from public.regulars where id = p_user) or public.ranked_games(p_user) < public.space_goal() then return; end if;
  insert into public.crest_items (user_id, item, how) values (p_user, 'deck:space', 'gift'), (p_user, 'table:space', 'gift') on conflict do nothing;
end $$;
revoke all on function public.space_unlock(uuid) from public, anon, authenticated;
create or replace function public.matches_space_unlock() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.ranked then perform public.space_unlock(new.winner); perform public.space_unlock(new.loser); end if;
  return null;
exception when others then return null;                -- a gift problem must never lose a result: the next ranked game tries again
end $$;
revoke all on function public.matches_space_unlock() from public, anon, authenticated;
drop trigger if exists matches_space_unlock on public.matches;
create trigger matches_space_unlock after insert or update of ranked on public.matches for each row execute function public.matches_space_unlock();
-- everyone who is already there
select public.space_unlock(p.id) from public.profiles p;

-- 52. A lump of coal for everyone who played in the 2026 Christmas Tournament (Dec 23, 2026) ----------------------------
-- Ruston: only its players, as a thank you for playing. It waits in each one's notice box as a gift.
insert into public.keepsakes (tourney, user_id, kind)
  select e.tourney, e.user_id, 'coal' from public.tourney_entries e join public.tourneys t on t.id = e.tourney where t.slug = 'xmas-2026'
on conflict do nothing;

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

-- 53. Pinned Tavern messages (Ruston, Dec 23, 2026) ---------------------------------------------------------------------
-- An admin can pin a message so it stays on top of the Tavern's chat: data.pin is true.
create or replace function public.tavern_pin(p_id bigint, p_on boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.chat_admins where user_id = auth.uid()) then raise exception 'Only an admin can do that.'; end if;
  update public.tavern set data = coalesce(data, '{}'::jsonb) || jsonb_build_object('pin', coalesce(p_on, false)) where id = p_id and kind in ('say', 'keeper');
  if not found then raise exception 'That message is gone.'; end if;
end $$;
revoke all on function public.tavern_pin(bigint, boolean) from public, anon;
grant execute on function public.tavern_pin(bigint, boolean) to authenticated;

-- 54. Minted cards and the Motley Deck (Dec 22, 2026; new rules Dec 26) ----------------------------------------------
-- A HIDDEN feature: only testers can use it until  update public.features set open = true where name = 'card_minting';
-- A minted card is a Player a player made. minted_cards is the card (who made it, which version is in play, whether it is live);
-- minted_versions is what each version says. A version never changes, and none is ever deleted: a game under way keeps the version it
-- was dealt (its own copy, in state.cards), and games_touch (section 7) checks that copy against the row here.
--   Put a card in the deck, or a new version of one:  select public.card_publish(maker, card, definition);   (card: null for a new one)
--   Take a card out of the deck:  update public.minted_cards set live = false where id = 12;   (games already dealt play on)
-- The approval page does both (card_approve and card_live below); nobody can call card_publish from a browser. The definition is the same shape as a Player in
-- data.js, without the id. cleanCard in engine.js is the full check on what a card may say; the one here keeps markup and nonsense out.
-- The Motley Deck: every Classic and live minted card (no Sci-fi: that deck is earned). Everyone has it once minting is open. A game counts
-- on the leaderboard and pays coins like any other, but earns no badges (matches.deck = 'motley'), and stays out of the card rankings
-- (section 18), which are each deck's own. Cards are dealt at random; in Pick 3 and Pick 5 both players' own cards can be picked too (motley_own).
-- The Mint itself opens to a player at mint_goal() ranked games: 0, so to everyone.
insert into public.features (name, note) values ('card_minting', 'Players mint their own cards, and the Motley Deck (section 54)') on conflict (name) do nothing;
create table if not exists public.minted_cards (
  id bigint generated always as identity primary key,
  maker uuid references public.profiles (id) on delete set null,   -- the card outlives the account
  rev int not null default 1,
  live boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists minted_cards_maker on public.minted_cards (maker);
create table if not exists public.minted_versions (
  cid text primary key check (cid ~ '^m[1-9][0-9]{0,8}r[1-9][0-9]{0,3}$'),
  card bigint not null references public.minted_cards (id),
  def jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.minted_cards enable row level security;
alter table public.minted_versions enable row level security;   -- no policies: read and written through the functions below
revoke all on public.minted_cards, public.minted_versions from anon, authenticated;

create or replace function public.card_def_ok(d jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
declare a jsonb;
begin
  if jsonb_typeof(d) is distinct from 'object' or length(d::text) > 3000 or d::text ~ '[<>]' then return false; end if;
  if coalesce(d->>'cls', '') not in ('magic', 'brute', 'cunning', 'royal') or length(coalesce(d->>'name', '')) not between 1 and 24
    or length(coalesce(d->>'icon', '')) not between 1 and 24 then return false; end if;
  if (d->>'hp')::int not between 30 and 200 or (d->>'hp')::int % 10 <> 0 or (d->>'retreat')::int not between 0 and 3 then return false; end if;
  if jsonb_typeof(d->'attacks') is distinct from 'array' or jsonb_array_length(d->'attacks') not between 1 and 2 then return false; end if;
  for a in select jsonb_array_elements(d->'attacks') loop
    if length(coalesce(a->>'name', '')) not between 1 and 24 or (a->>'dmg')::int not between 0 and 150 or (a->>'dmg')::int % 10 <> 0
      or (a->>'total')::int not between 0 and 40 or (a->>'min')::int not between 0 and (a->>'total')::int
      or (d->>'cls' = 'royal' and (a->>'min')::int <> 0) then return false; end if;
    if (a->>'dmg') is null or (a->>'total') is null or (a->>'min') is null then return false; end if;
  end loop;
  return (d->>'hp') is not null and (d->>'retreat') is not null;
exception when others then return false;
end $$;
revoke all on function public.card_def_ok(jsonb) from public, anon, authenticated;

create or replace function public.card_publish(p_maker uuid, p_card bigint, p_def jsonb) returns text
language plpgsql security definer set search_path = public
as $$
declare
  c public.minted_cards;
  d jsonb := p_def - 'id' - 'event' - 'by';
  nm text;
  k text;
begin
  if not public.card_def_ok(d) then raise exception 'That card is not right: check its class, HP, retreat and attack costs.'; end if;
  if p_card is null then
    if not exists (select 1 from public.profiles where id = p_maker) then raise exception 'No such player.'; end if;
    insert into public.minted_cards (maker) values (p_maker) returning * into c;
  else
    update public.minted_cards set rev = rev + 1, updated_at = now() where id = p_card returning * into c;
    if not found then raise exception 'No such card.'; end if;
  end if;
  select username into nm from public.profiles where id = c.maker;
  k := 'm' || c.id || 'r' || c.rev;
  d := d || jsonb_build_object('id', k) || case when nm is null then '{}'::jsonb else jsonb_build_object('by', nm) end;
  insert into public.minted_versions (cid, card, def) values (k, c.id, d);
  -- a new card shows in the Tavern (kind 'mint'); a change to one shows on its line there. Never a reason to lose the card
  begin
    if p_card is null then
      insert into public.tavern (kind, user_id, name, data) values ('mint', c.maker, nm, jsonb_build_object('card', c.id, 'def', d));
    else
      update public.tavern set data = data || jsonb_build_object('def', d) where kind = 'mint' and (data->>'card')::bigint = c.id;
    end if;
  exception when others then null;
  end;
  return k;
end $$;
revoke all on function public.card_publish(uuid, bigint, jsonb) from public, anon, authenticated;

-- every live minted card, oldest first: what a Motley Deck game is dealt from besides the two decks in data.js
create or replace function public.motley_cards() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(v.def order by c.id), '[]'::jsonb)
  from public.minted_cards c join public.minted_versions v on v.cid = 'm' || c.id || 'r' || c.rev
  where c.live
$$;
revoke all on function public.motley_cards() from public, anon;
grant execute on function public.motley_cards() to authenticated, service_role;

-- the live cards these players minted, newest first, 30 each at most: what Pick 3 and Pick 5 add to the draw
create or replace function public.motley_own(p_users uuid[]) returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg('m' || x.id || 'r' || x.rev order by x.id desc), '[]'::jsonb)
  from (select c.id, c.rev, row_number() over (partition by c.maker order by c.id desc) n from public.minted_cards c where c.live and c.maker = any (p_users[1:4])) x where x.n <= 30
$$;
revoke all on function public.motley_own(uuid[]) from public, anon;
grant execute on function public.motley_own(uuid[]) to authenticated, service_role;

-- a saved Motley Deck game: its draw, its minted cards and its Players agree with each other and with minted_versions, and in one and
-- the same game (state.meta.gid) nobody's Players change once they are on the table
create or replace function public.motley_state_ok(p_new jsonb, p_old jsonb) returns boolean
language plpgsql stable security definer set search_path = public
as $$
begin
  if jsonb_typeof(p_new->'pool') is distinct from 'array' or jsonb_array_length(p_new->'pool') > 100 or jsonb_typeof(p_new->'cards') is distinct from 'object' then return false; end if;
  -- every minted card it carries is ours, unchanged
  if exists (select 1 from jsonb_each(p_new->'cards') c left join public.minted_versions v on v.cid = c.key
             where v.cid is null or (c.value - 'event') is distinct from v.def) then return false; end if;
  -- it carries every minted card in its draw, and every Player came from the draw
  if exists (select 1 from jsonb_array_elements_text(p_new->'pool') p(id) where p.id ~ '^m[0-9]' and not (p_new->'cards') ? p.id) then return false; end if;
  if exists (select 1 from jsonb_array_elements(p_new->'players') pl, jsonb_each(pl->'chars') c where not (p_new->'pool') ? (c.value->>'cid')) then return false; end if;
  if p_old is not null and p_old->>'phase' <> 'draft' and p_old->'meta'->>'gid' = p_new->'meta'->>'gid' and (
      p_old->'pool' is distinct from p_new->'pool'
      or (select jsonb_agg(c.value->>'cid' order by c.key) from jsonb_array_elements(p_old->'players') pl, jsonb_each(pl->'chars') c)
         is distinct from (select jsonb_agg(c.value->>'cid' order by c.key) from jsonb_array_elements(p_new->'players') pl, jsonb_each(pl->'chars') c)) then return false; end if;
  return true;
end $$;
revoke all on function public.motley_state_ok(jsonb, jsonb) from public, anon;
grant execute on function public.motley_state_ok(jsonb, jsonb) to authenticated, service_role;   -- games_touch runs as the player who saves
-- the deck column takes the new deck (the checks in sections 3, 7 and 15 only apply to a fresh database)
alter table public.matches drop constraint if exists matches_deck_check;
alter table public.matches add constraint matches_deck_check check (deck in ('classic', 'space', 'motley'));
alter table public.games drop constraint if exists games_deck_check;
alter table public.games add constraint games_deck_check check (deck in ('classic', 'space', 'motley'));
alter table public.duels drop constraint if exists duels_deck_check;
alter table public.duels add constraint duels_deck_check check (deck in ('classic', 'space', 'motley'));

-- Minting a card: the builder (step 2, Dec 22). A player sends a draft (mint.js says what it may hold: numbers and picks from lists, the
-- names they typed, no rule text, class or attack costs), pays when they send it, and it waits for an admin. The coins are taken at once
-- and come back in full if the card is withdrawn or turned down. One of a kind: no two cards in the deck or waiting share a name.
-- card_requests is one row per card a player sent, whatever became of it:
--   pending   waiting for the admin; the player may still change it (a dearer card costs the difference, a cheaper one gives it back) or withdraw it
--   returned  the admin sent it back with a note; the player changes it and sends it again, or withdraws it
--   approved  in the deck (card points at minted_cards)
--   rejected, withdrawn   over, coins returned
alter table public.coins drop constraint if exists coins_reason_check;
alter table public.coins add constraint coins_reason_check check (reason in ('win', 'loss', 'host', 'place', 'buy', 'gift', 'beer', 'arcade', 'refund', 'stake', 'pot', 'mint', 'mintback'));
create table if not exists public.card_requests (
  id bigint generated always as identity primary key,
  maker uuid not null references public.profiles (id) on delete cascade,
  draft jsonb not null,
  points numeric not null,
  paid int not null,
  status text not null default 'pending' check (status in ('pending', 'returned', 'approved', 'rejected', 'withdrawn')),
  note text,                                    -- what the admin said
  card bigint references public.minted_cards (id),
  sends int not null default 1,                 -- how often it was sent, so every coin line has a name of its own
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- agreed_at, agreed_terms: when the player said their card may be changed, printed and sold, and which wording they said yes to (MT.AGREE in mint.js).
alter table public.card_requests add column if not exists agreed_at timestamptz;
alter table public.card_requests add column if not exists agreed_terms text;
-- ai: what the AI made of the words on the card (the function card-check): { sends, state: checking | clean | flag | error, why: [kinds], note, at }.
-- It only sorts the cards for the admins. It never approves one or turns one down.
alter table public.card_requests add column if not exists ai jsonb;
-- pic: what the icon maker did with the icon (card-check, card-random): { sends, state: ask | drawing | done | error, note, marks, file, seen: { done, clean, note }, error, at }.
-- marks are the four invisible marks that name the picture on the card (emoji.js), file its name in the bucket mint-icons. pic_tries: pictures made for it without an admin asking.
-- theme: set on a random card (everyday, fantasy, scifi). The game made it up, so its player can't change it or take it back.
alter table public.card_requests add column if not exists pic jsonb;
alter table public.card_requests add column if not exists pic_tries int not null default 0;
alter table public.card_requests add column if not exists theme text;
-- one row for every picture asked of the icon maker, to keep a day's bill in bounds (mint_pic_room)
create table if not exists public.mint_pics (id bigint generated always as identity primary key, at timestamptz not null default now());
alter table public.mint_pics enable row level security;
revoke all on public.mint_pics from anon, authenticated;
-- the finished pictures: anyone may look at one whose name they know, only the functions put them there
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('mint-icons', 'mint-icons', true) on conflict (id) do nothing;
  end if;
end $$;
create index if not exists card_requests_maker on public.card_requests (maker);
create unique index if not exists card_requests_name on public.card_requests (lower(draft->>'name')) where status in ('pending', 'returned', 'approved');
alter table public.card_requests enable row level security;
revoke all on public.card_requests from anon, authenticated;

-- What each part costs in power, and what the coins buy. The same numbers as mint.js, which tests/run.js checks: change both.
create or replace function public.mint_parts() returns jsonb
language sql immutable set search_path = public
as $$ select '{"powers":{"regrow":2,"armor":3,"dodge":5,"revive":3,"clone":6,"lives":4,"recon":3,"immune":2,"thorns":2,"laugh":2,"dread":2,"bully":3,"quick":1,"avenge":2,"foresight":1,"hearts":2,"teleport":2,"hidden":2,"slippery":1,"drums":3,"medic":2,"shelter":2,"comic":2,"door":1,"lesson":2,"share":2},"effects":{"burn":2,"poison":3,"infect":3,"sleep":3,"dazzle":2,"curse":2,"hold":1,"lure":2,"drag":2,"snipe":2,"splash":2,"wave":4,"twin":2,"ambush":1,"stab":2,"grudge":2,"heavy":2,"hoard":3,"heart":2,"royal":2,"drain":2,"devour":2,"guard":3,"slip":1,"draw":2,"peek":3,"snatch":3,"pocket":3,"snip":2,"smash":4,"coins":5,"fate":4,"mend":3,"bandage":4,"feast":6,"mimic":5,"possess":4},"drawbacks":{"hurt1":1,"hurt2":2,"hurt3":3,"toss1":1,"toss2":2,"rest":1,"tired":3,"bench":2,"windup":4,"once":4,"boom":5},"nodmg":["coins","fate","mend","bandage","feast","mimic","possess"],"retreat":[3,2,1,0],"free":24,"step":2,"coin":10,"luck":10,"extra":[5,10,20,40]}'::jsonb $$;
revoke all on function public.mint_parts() from public, anon, authenticated;

-- the power a draft adds up to, or null when it isn't one the builder could have made
create or replace function public.mint_points(d jsonb) returns numeric
language plpgsql immutable set search_path = public
as $$
declare
  p jsonb := public.mint_parts();
  a jsonb;
  n numeric := 0;
  x numeric;
  dmg int;
  e text;
  w text;
begin
  if jsonb_typeof(d) is distinct from 'object' or length(d::text) > 1500 then return null; end if;
  if exists (select 1 from jsonb_object_keys(d) k where k not in ('name', 'icon', 'tint', 'hair', 'accent', 'art', 'hp', 'retreat', 'power', 'powerName', 'wish', 'attacks')) then return null; end if;
  if coalesce((d->>'hp')::int not between 40 and 150 or (d->>'hp')::int % 10 <> 0, true) or coalesce((d->>'retreat')::int not between 0 and 3, true)
    or coalesce((d->>'tint')::int not between 0 and 12, true) or coalesce((d->>'hair')::int, 0) not between 0 and 12 or coalesce((d->>'accent')::int, 0) not between 0 and 12 or coalesce(length(d->>'icon') not between 1 and 12, true) then return null; end if;
  if length(d->>'art') > 140 or jsonb_typeof(d->'art') not in ('string', 'null') then return null; end if;   -- a note for the admins about the icon ("add horns")
  if d->>'wish' is not null and d->>'wish' not in ('magic', 'brute', 'cunning', 'royal') then return null; end if;
  if not public.mint_name_ok(d->>'name') then return null; end if;
  n := (d->>'hp')::int / 10 + (p->'retreat'->>((d->>'retreat')::int))::int;
  if d->>'power' is not null then
    if p->'powers'->(d->>'power') is null or not public.mint_name_ok(d->>'powerName') then return null; end if;
    n := n + (p->'powers'->>(d->>'power'))::int;
  end if;
  if jsonb_typeof(d->'attacks') is distinct from 'array' or jsonb_array_length(d->'attacks') <> 2 then return null; end if;
  for a in select jsonb_array_elements(d->'attacks') loop
    if exists (select 1 from jsonb_object_keys(a) k where k not in ('name', 'dmg', 'effect', 'drawback')) then return null; end if;
    dmg := (a->>'dmg')::int; e := a->>'effect'; w := a->>'drawback';
    if coalesce(dmg not between 0 and 120 or dmg % 10 <> 0, true) or not public.mint_name_ok(a->>'name') then return null; end if;
    if (e is not null and p->'effects'->e is null) or (w is not null and p->'drawbacks'->w is null) then return null; end if;
    if (dmg = 0) <> (e is not null and p->'nodmg' ? e) then return null; end if;   -- an attack does damage, or has one of the effects that take its place
    -- pairs that don't go together
    if w is not null and (e in ('mimic', 'possess') or (w = 'windup' and dmg = 0) or (e = 'stab' and w in ('toss1', 'toss2')) or (e in ('snatch', 'pocket') and w in ('rest', 'tired'))) then return null; end if;
    x := dmg / 10 + coalesce((p->'effects'->>e)::int, 0) - coalesce((p->'drawbacks'->>w)::int, 0);
    n := n + greatest(x, 0);
  end loop;
  if lower(d->'attacks'->0->>'name') = lower(d->'attacks'->1->>'name') then return null; end if;
  return n;
exception when others then return null;
end $$;
revoke all on function public.mint_points(jsonb) from public, anon, authenticated;

create or replace function public.mint_name_ok(s text) returns boolean
language sql immutable set search_path = public
as $$ select coalesce(length(s) between 1 and 24 and s ~ '^[[:alnum:]][[:alnum:] ''’!?.,-]*$' and s = btrim(s), false) $$;
revoke all on function public.mint_name_ok(text) from public, anon, authenticated;

-- coins for that much power, or null when no card may have so much
create or replace function public.mint_price(p_points numeric) returns int
language sql immutable set search_path = public
as $$
  select case when p_points is null or s.n > jsonb_array_length(m.p->'extra') then null
    else (m.p->>'coin')::int + coalesce((select sum(v::int) from jsonb_array_elements_text(m.p->'extra') with ordinality t(v, i) where i <= s.n), 0)::int end
  from (select public.mint_parts() p) m,
    lateral (select greatest(0, ceil((p_points - (m.p->>'free')::int) / (m.p->>'step')::int))::int n) s
$$;
revoke all on function public.mint_price(numeric) from public, anon, authenticated;

-- A card made from a player's words (Ruston, Dec 29). One row for each: what they wrote, step by step (brief: { name, about, attack1, attack2, ideas }), how much extra
-- power they pay for (extra: 0 to 4), and what came of it. versions: up to two before it is sent, [{ draft, pic, ai, say }], the second after the one change a player may
-- ask for (changes counts them). The function card-make does the work. state: making, ready (the player is to look at it), sent (it is in card_requests), failed (coins paid back).
-- A card an admin sends back is changed the same way: state making again, with request set.
create table if not exists public.card_orders (
  id bigint generated always as identity primary key,
  maker uuid not null references public.profiles (id) on delete cascade,
  brief jsonb not null,
  extra int not null default 0 check (extra between 0 and 4),
  paid int not null,
  terms text not null,
  state text not null default 'making' check (state in ('making', 'ready', 'sent', 'failed')),
  versions jsonb not null default '[]'::jsonb,
  changes int not null default 0,
  tweak text,                                   -- the change being made, in the player's words
  request bigint references public.card_requests (id) on delete set null,
  error text,                                   -- for the admins: what went wrong last
  seen boolean not null default true,
  created_at timestamptz not null default now(),
  started_at timestamptz not null default now() -- when the elves last set to work on it
);
create index if not exists card_orders_maker on public.card_orders (maker, id);
create unique index if not exists card_orders_name on public.card_orders (lower(brief->>'name')) where state in ('making', 'ready');
create index if not exists card_orders_request on public.card_orders (request);
alter table public.card_orders enable row level security;
revoke all on public.card_orders from anon, authenticated;

-- does another card have this name already? Not counting this request and this order
create or replace function public.mint_name_taken(p_name text, p_request bigint, p_order bigint) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.minted_cards c join public.minted_versions v on v.cid = 'm' || c.id || 'r' || c.rev where lower(v.def->>'name') = lower(p_name))
    or exists (select 1 from public.card_requests q where lower(q.draft->>'name') = lower(p_name) and q.status in ('pending', 'returned', 'approved') and q.id is distinct from p_request)
    or exists (select 1 from public.card_orders o where lower(o.brief->>'name') = lower(p_name) and o.state in ('making', 'ready') and o.id is distinct from p_order)
$$;
revoke all on function public.mint_name_taken(text, bigint, bigint) from public, anon, authenticated;

-- a player's own cards, newest first; for the ones in the deck, the card as it plays
create or replace function public.my_cards() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'draft', r.draft, 'status', r.status, 'note', r.note, 'paid', r.paid, 'at', r.updated_at, 'agreed', r.agreed_at is not null,
      'theme', r.theme, 'marks', case when r.pic->>'state' = 'done' then r.pic->>'marks' end, 'order', (select o.id from public.card_orders o where o.request = r.id), 'live', c.live, 'def', v.def) order by r.id desc), '[]'::jsonb)
  from public.card_requests r left join public.minted_cards c on c.id = r.card left join public.minted_versions v on v.cid = 'm' || c.id || 'r' || c.rev
  where r.maker = auth.uid() and r.status <> 'withdrawn'
$$;
revoke all on function public.my_cards() from public, anon;
grant execute on function public.my_cards() to authenticated;

-- Players used to put a card together themselves and send it with card_submit. Since Dec 29 the mint makes it from their words (card_order, further down).
drop function if exists public.card_submit(jsonb, int, bigint, text);

-- give up on a card that was sent back, for the coins. (One that waits can't be taken back: it has cost real money to make.)
create or replace function public.card_withdraw(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  r public.card_requests;
begin
  update public.card_requests set status = 'withdrawn', updated_at = now() where id = p_id and maker = me and theme is null and status = 'returned' returning * into r;
  if not found then raise exception 'Only a card that was sent back can be given up.'; end if;
  update public.card_orders set state = 'sent', seen = true, error = null where request = r.id;
  perform public.coin_give(me, r.paid, 'mintback', r.id || ':back');
  return jsonb_build_object('coins', public.coin_balance(me));
end $$;
revoke all on function public.card_withdraw(bigint) from public, anon;
grant execute on function public.card_withdraw(bigint) to authenticated;

-- Looking a card over (step 3, Dec 22): the admins in chat_admins (section 13) approve a waiting card, send it back with a word, or turn it
-- down. Approving sets its class and what each attack costs, and puts it in the Motley Deck. Afterwards they can change those again (a new
-- version, for new games only) or take the card out of the deck and put it back. Every function here refuses anyone else.
-- seen: whether the player knows what became of their card (the red dot on their You tab).
alter table public.card_requests add column if not exists seen boolean not null default true;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select auth.uid() is not null and exists (select 1 from public.chat_admins where user_id = auth.uid()) $$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- the red dots: cards waiting for an admin (null for everyone else), and news about your own
create or replace function public.mint_dots() returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'review', case when public.is_admin() then (select count(*) from public.card_requests where status = 'pending') end,
    'news', (select count(*) from public.card_requests where maker = auth.uid() and not seen) + (select count(*) from public.card_orders where maker = auth.uid() and not seen))
$$;
revoke all on function public.mint_dots() from public, anon;
grant execute on function public.mint_dots() to authenticated;
create or replace function public.mint_seen() returns void
language sql security definer set search_path = public
as $$ update public.card_requests set seen = true where maker = auth.uid() and not seen; update public.card_orders set seen = true where maker = auth.uid() and not seen $$;
revoke all on function public.mint_seen() from public, anon;
grant execute on function public.mint_seen() to authenticated;

-- everything the approval page shows: what waits (oldest first), what was decided lately, and every live minted card
create or replace function public.mint_queue() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare w jsonb; d jsonb;
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'status', r.status, 'draft', r.draft, 'points', r.points, 'paid', r.paid, 'sends', r.sends, 'note', r.note, 'at', r.updated_at, 'by', p.username, 'maker', r.maker, 'ai', r.ai, 'pic', r.pic, 'theme', r.theme, 'agreed', r.agreed_at, 'brief', (select o.brief || jsonb_build_object('tweak', o.tweak) from public.card_orders o where o.request = r.id),
      'others', (select count(*) from public.card_requests x where x.maker = r.maker and x.status = 'approved')) order by r.updated_at), '[]'::jsonb)
    into w from public.card_requests r join public.profiles p on p.id = r.maker where r.status = 'pending';
  select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb) into d from (
    select r.updated_at as at, jsonb_build_object('id', r.id, 'draft', r.draft, 'points', r.points, 'paid', r.paid, 'sends', r.sends, 'status', r.status, 'note', r.note, 'at', r.updated_at, 'by', p.username, 'maker', r.maker, 'pic', r.pic, 'theme', r.theme, 'brief', (select o.brief || jsonb_build_object('tweak', o.tweak) from public.card_orders o where o.request = r.id),
      'card', r.card, 'live', c.live, 'def', v.def) as j
    from public.card_requests r join public.profiles p on p.id = r.maker left join public.minted_cards c on c.id = r.card left join public.minted_versions v on v.cid = 'm' || c.id || 'r' || c.rev
    where r.status in ('approved', 'returned', 'rejected') order by r.updated_at desc limit 200) x;
  return jsonb_build_object('waiting', w, 'decided', d, 'cards', public.motley_cards());
end $$;
revoke all on function public.mint_queue() from public, anon;
grant execute on function public.mint_queue() to authenticated;

-- does the finished card say what the player sent? Only its class and costs are the admin's to set.
create or replace function public.card_matches(d jsonb, f jsonb) returns boolean
language sql immutable set search_path = public
as $$
  select coalesce(f->>'name' = d->>'name' and starts_with(f->>'icon', d->>'icon') and (f->>'hp')::int = (d->>'hp')::int and (f->>'retreat')::int = (d->>'retreat')::int
    and (f->>'ability' is not null) = (d->>'power' is not null) and (d->>'power' is null or starts_with(f->>'ability', (d->>'powerName') || ': '))
    and jsonb_array_length(f->'attacks') = 2
    and (select bool_and(f->'attacks'->i->>'name' = d->'attacks'->i->>'name' and (f->'attacks'->i->>'dmg')::int = (d->'attacks'->i->>'dmg')::int) from generate_series(0, 1) i), false)
$$;
revoke all on function public.card_matches(jsonb, jsonb) from public, anon, authenticated;

-- Approve a waiting card, or (when it is in the deck already) give it a new class and costs. p_def: the finished card, made by mint.js.
-- p_sends: which sending of it the admin was looking at, so a card the player changed meanwhile isn't approved unseen.
create or replace function public.card_approve(p_id bigint, p_sends int, p_def jsonb) returns text
language plpgsql security definer set search_path = public
as $$
declare r public.card_requests; k text;
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  select * into r from public.card_requests where id = p_id for update;
  if not found or r.status not in ('pending', 'approved') then raise exception 'That card is not waiting any more.'; end if;
  if r.sends is distinct from p_sends then raise exception 'The player has changed that card. Look at it again.'; end if;
  if r.agreed_at is null then raise exception 'This player has not agreed to the printing terms. Send it back so they can.'; end if;
  -- the picture on it is its own, or the plain icon
  if exists (select 1 from regexp_split_to_table(p_def->>'icon', '') x where ascii(x) between 917808 and 917999)
    and not coalesce(r.pic->>'state' = 'done' and p_def->>'icon' = (r.draft->>'icon') || (r.pic->>'marks'), false) then raise exception 'The icon has changed. Reload the page and look again.'; end if;
  if not public.card_matches(r.draft, p_def) then raise exception 'That is not the card the player sent. Reload the page and look again.'; end if;
  k := public.card_publish(r.maker, r.card, p_def);
  update public.card_requests set status = 'approved', note = case when r.status = 'approved' then r.note end, card = (substring(k from '^m([0-9]+)r'))::bigint, updated_at = now(),
    seen = (r.status = 'approved' and r.seen) where id = p_id;
  return k;
end $$;
revoke all on function public.card_approve(bigint, int, jsonb) from public, anon;
grant execute on function public.card_approve(bigint, int, jsonb) to authenticated;

-- An admin changes a waiting card before approving it: its name, numbers, power, attacks or icon. It costs the player nothing. Another look gets its picture drawn again.
create or replace function public.card_edit(p_id bigint, p_sends int, p_draft jsonb) returns void
language plpgsql security definer set search_path = public
as $$
declare r public.card_requests; same boolean;
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  if public.mint_price(public.mint_points(p_draft)) is null then raise exception 'That card is not right. Look at its names and its power.'; end if;
  select * into r from public.card_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'That card is not waiting any more.'; end if;
  if r.sends is distinct from p_sends then raise exception 'The player has changed that card. Look at it again.'; end if;
  if public.mint_name_taken(p_draft->>'name', p_id, null) then raise exception 'There is already a card named %.', p_draft->>'name'; end if;
  select bool_and(r.draft->k is not distinct from p_draft->k) into same from unnest(array['icon', 'tint', 'hair', 'accent', 'art']) k;
  update public.card_requests set draft = p_draft, points = public.mint_points(p_draft),
    pic = case when same then pic when p_draft->>'art' is not null then jsonb_build_object('state', 'ask', 'sends', sends, 'note', p_draft->>'art', 'at', now()) end where id = p_id;
end $$;
revoke all on function public.card_edit(bigint, int, jsonb) from public, anon;
grant execute on function public.card_edit(bigint, int, jsonb) to authenticated;

-- say no to a waiting card. p_back: true sends it back to be changed (the coins stay in), false turns it down (the coins go back).
create or replace function public.card_decline(p_id bigint, p_sends int, p_back boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public
as $$
declare r public.card_requests; n text := nullif(left(btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')), 300), '');
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  select * into r from public.card_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'That card is not waiting any more.'; end if;
  if r.sends is distinct from p_sends then raise exception 'The player has changed that card. Look at it again.'; end if;
  if p_back and r.theme is not null then raise exception 'A random card can''t be changed. Approve it or turn it down.'; end if;
  if p_back and n is null then raise exception 'Say what should change, so they know what to do.'; end if;
  update public.card_requests set status = case when p_back then 'returned' else 'rejected' end, note = n, updated_at = now(), seen = false where id = p_id;
  if not p_back then perform public.coin_give(r.maker, r.paid, 'mintback', r.id || ':no'); end if;
end $$;
revoke all on function public.card_decline(bigint, int, boolean, text) from public, anon;
grant execute on function public.card_decline(bigint, int, boolean, text) to authenticated;

-- take a card out of the Motley Deck, or put it back. Games already dealt play on.
create or replace function public.card_live(p_id bigint, p_live boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  update public.minted_cards c set live = p_live, updated_at = now() from public.card_requests r where r.id = p_id and r.status = 'approved' and c.id = r.card;
  if not found then raise exception 'That card is not in the deck.'; end if;
  if not p_live then delete from public.tavern t using public.card_requests r where r.id = p_id and t.kind = 'mint' and (t.data->>'card')::bigint = r.card; end if; -- its line in the Tavern goes too
end $$;
revoke all on function public.card_live(bigint, boolean) from public, anon;
grant execute on function public.card_live(bigint, boolean) to authenticated;

-- The feed of minted cards on the Characters page (Dec 22): the ones in the deck, newest first, 30 at a time, with who made each and when it
-- was minted (the day it was approved: a later change of class or costs doesn't move it up). p_before: the last card already shown.
create or replace function public.mint_feed(p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare j jsonb; n int;
begin
  if not public.feature_ok(auth.uid(), 'card_minting') then raise exception 'Minting is not open yet.'; end if;
  select coalesce(jsonb_agg(x.j order by x.id desc), '[]'::jsonb) into j from (
    select c.id, jsonb_build_object('id', c.id, 'def', v.def, 'at', c.created_at, 'maker', c.maker, 'by', coalesce(p.username, v.def->>'by'), 'crest', p.crest) as j
    from public.minted_cards c join public.minted_versions v on v.cid = 'm' || c.id || 'r' || c.rev left join public.profiles p on p.id = c.maker
    where c.live and (p_before is null or c.id < p_before) order by c.id desc limit 30) x;
  select count(*) into n from public.minted_cards where live;
  return jsonb_build_object('cards', j, 'total', n);
end $$;
revoke all on function public.mint_feed(bigint) from public, anon;
grant execute on function public.mint_feed(bigint) to authenticated;

-- The AI check (Dec 26): the function card-check asks for the waiting cards nobody has looked at in their present form, and writes back what it
-- thinks. A check that died is tried again after two minutes, one that failed after ten.
create or replace function public.card_check_take(p_max int default 5) returns jsonb
language sql security definer set search_path = public
as $$
  with t as (
    select id from public.card_requests
    where status = 'pending' and (ai is null or (ai->>'sends')::int is distinct from sends
      or (ai->>'state' = 'checking' and (ai->>'at')::timestamptz < now() - interval '2 minutes')
      or (ai->>'state' = 'error' and (ai->>'at')::timestamptz < now() - interval '10 minutes'))
    order by updated_at limit least(greatest(p_max, 1), 10) for update skip locked),
  u as (update public.card_requests r set ai = jsonb_build_object('state', 'checking', 'sends', r.sends, 'at', now()) from t where r.id = t.id returning r.id, r.sends, r.draft)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'sends', sends, 'draft', draft)), '[]'::jsonb) from u
$$;
revoke all on function public.card_check_take(int) from public, anon, authenticated;
grant execute on function public.card_check_take(int) to service_role;
-- p_icon: may the icon maker do what the note about the icon asks for? A card can be flagged for its name and still have a harmless note.
drop function if exists public.card_check_done(bigint, int, text, text[], text);
create or replace function public.card_check_done(p_id bigint, p_sends int, p_state text, p_why text[], p_note text, p_icon boolean) returns void
language sql security definer set search_path = public
as $$
  update public.card_requests set ai = jsonb_build_object('state', p_state, 'sends', p_sends, 'why', to_jsonb(coalesce(p_why, '{}'::text[])), 'note', left(p_note, 300), 'icon', coalesce(p_icon, false), 'at', now())
  where id = p_id and sends = p_sends and status = 'pending' and p_state in ('clean', 'flag', 'error')
$$;
revoke all on function public.card_check_done(bigint, int, text, text[], text, boolean) from public, anon, authenticated;
grant execute on function public.card_check_done(bigint, int, text, text[], text, boolean) to service_role;

-- The icon maker (Dec 26). A card with a note about its icon gets the change drawn before an admin sees it, once the AI has read the card and has nothing
-- against the note. Every picture costs a few cents: at most 200 a day in all, and 3 for a card unless an admin asks for more.
create or replace function public.mint_pic_room(p_n int) returns int
language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtextextended('mint_pics', 0));
  n := least(p_n, greatest(0, 200 - (select count(*) from public.mint_pics where at > now() - interval '1 day')::int));
  insert into public.mint_pics (at) select now() from generate_series(1, n);
  return n;
end $$;
revoke all on function public.mint_pic_room(int) from public, anon, authenticated;
grant execute on function public.mint_pic_room(int) to service_role;

create or replace function public.card_pic_take(p_max int default 2) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare ids bigint[]; j jsonb;
begin
  select array_agg(x.id) into ids from (select id from public.card_requests
    where status = 'pending' and coalesce(pic->>'note', draft->>'art') is not null and (
      (pic->>'state' = 'ask' and (pic->>'sends')::int = sends)
      or (pic->>'state' = 'drawing' and (pic->>'sends')::int = sends and (pic->>'at')::timestamptz < now() - interval '3 minutes' and pic_tries < 6)
      or (theme is null and pic_tries < 3 and draft->>'art' is not null and (ai->>'sends')::int = sends and ai->>'state' in ('clean', 'flag') and (ai->>'icon')::boolean
          and (pic is null or (pic->>'sends')::int <> sends or (pic->>'state' = 'error' and (pic->>'at')::timestamptz < now() - interval '10 minutes'))))
    order by (pic->>'state' = 'ask') desc nulls last, updated_at limit least(greatest(p_max, 1), 4) for update skip locked) x;
  if ids is null then return '[]'::jsonb; end if;
  -- the month's money goes for these pictures before it goes for random cards (mint_purse)
  perform pg_advisory_xact_lock(hashtextextended('mint_purse', 0));
  ids := ids[1:least(cardinality(ids), greatest(0, floor((public.mint_purse()->>'left')::numeric / 0.06))::int)];
  if cardinality(ids) = 0 then return '[]'::jsonb; end if;
  ids := ids[1:public.mint_pic_room(cardinality(ids))];
  insert into public.mint_spend (what, ref, usd, booked) select 'card', x, 0.06, true from unnest(ids) x;
  with u as (update public.card_requests r set pic_tries = pic_tries + 1,
      pic = jsonb_build_object('state', 'drawing', 'sends', r.sends, 'note', case when (r.pic->>'sends')::int = r.sends then coalesce(r.pic->>'note', r.draft->>'art') else r.draft->>'art' end, 'at', now())
    where r.id = any (ids) returning r.id, r.sends, r.draft, r.pic)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'sends', sends, 'draft', draft, 'note', pic->>'note')), '[]'::jsonb) into j from u;
  return j;
end $$;
revoke all on function public.card_pic_take(int) from public, anon, authenticated;
grant execute on function public.card_pic_take(int) to service_role;

create or replace function public.card_pic_done(p_id bigint, p_sends int, p_pic jsonb) returns void
language sql security definer set search_path = public
as $$
  update public.card_requests set pic = pic || p_pic || jsonb_build_object('at', now())
  where id = p_id and sends = p_sends and status = 'pending' and pic->>'state' = 'drawing' and p_pic->>'state' in ('done', 'error')
$$;
revoke all on function public.card_pic_done(bigint, int, jsonb) from public, anon, authenticated;
grant execute on function public.card_pic_done(bigint, int, jsonb) to service_role;

-- an admin asks for the picture (again), in their own words
create or replace function public.card_pic_again(p_id bigint, p_sends int, p_note text) returns void
language plpgsql security definer set search_path = public
as $$
declare n text := btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g'));
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  if length(n) not between 1 and 200 then raise exception 'Say what should change on the icon.'; end if;
  update public.card_requests set pic = jsonb_build_object('state', 'ask', 'sends', sends, 'note', n, 'at', now()) where id = p_id and sends = p_sends and status = 'pending';
  if not found then raise exception 'That card is not waiting any more.'; end if;
end $$;
revoke all on function public.card_pic_again(bigint, int, text) from public, anon;
grant execute on function public.card_pic_again(bigint, int, text) to authenticated;

-- A random card (Dec 26): 10 coins, a theme, and the function card-random makes it up. card_rolls is one such order. The coins go when it is
-- ordered and come back by themselves if nothing came of it. The finished card goes straight into the Motley Deck.
create table if not exists public.card_rolls (
  id bigint generated always as identity primary key,
  maker uuid not null references public.profiles (id) on delete cascade,
  theme text not null,
  terms text not null,
  state text not null default 'making' check (state in ('making', 'done', 'failed')),
  request bigint references public.card_requests (id) on delete set null,
  error text,                                   -- for the admins: what went wrong
  created_at timestamptz not null default now()
);
create index if not exists card_rolls_maker on public.card_rolls (maker, id);
alter table public.card_rolls enable row level security;
revoke all on public.card_rolls from anon, authenticated;

-- ---------- what the Mint may cost (Ruston, Dec 28): a hard limit a month, in dollars, in daily shares ----------
-- Every card is entered with what its AI calls really cost. The month runs in Central time. Each day adds one day's share of the limit; what a day leaves
-- over is there the next day. A new card needs room in the share. The one change to it, and pictures an admin asks for, only need room in the month: they go first.
-- An order is booked at RESERVE dollars when it starts and put right when it is done, so that ten orders at once can't run past the limit.
create table if not exists public.mint_settings (
  id boolean primary key default true check (id),
  month_usd numeric not null default 20 check (month_usd between 0 and 1000),
  days int not null default 7 check (days between 0 and 90)       -- one card a player per so many days (Ruston, Dec 28 for random cards, Dec 29 for their own). 0: no limit
);
insert into public.mint_settings (id) values (true) on conflict (id) do nothing;
-- Random cards are off (Ruston, Dec 29: only custom cards, at least for now). Everything they need is still here; the button for them is in app.js of commit d4f58f9.
alter table public.mint_settings add column if not exists random boolean not null default false;
alter table public.mint_settings enable row level security;
revoke all on public.mint_settings from anon, authenticated;
create table if not exists public.mint_spend (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  what text not null,                                             -- ref: random an order in card_rolls, order one in card_orders, card a card in card_requests
  ref bigint not null,
  usd numeric(10,5) not null check (usd >= 0),
  booked boolean not null default false                           -- a guess, until mint_spent puts it right
);
alter table public.mint_spend drop constraint if exists mint_spend_what_check;
alter table public.mint_spend add constraint mint_spend_what_check check (what in ('random', 'order', 'card'));
create index if not exists mint_spend_at on public.mint_spend (at);
create index if not exists mint_spend_ref on public.mint_spend (what, ref);
alter table public.mint_spend enable row level security;
revoke all on public.mint_spend from anon, authenticated;

-- the state of the purse. room: what today still has for new cards. left: what the month has. wakes: when there is room again, if there is none now
create or replace function public.mint_purse(p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  tz constant text := 'America/Chicago'; need constant numeric := 0.10;
  lim numeric; m timestamp := date_trunc('month', p_now at time zone tz); nxt timestamp := m + interval '1 month';
  dim int := extract(day from nxt - m)::int; d int := extract(day from p_now at time zone tz)::int; used numeric; day int; why text; wakes timestamptz;
begin
  select month_usd into lim from public.mint_settings;
  select coalesce(sum(usd), 0) into used from public.mint_spend where at >= m at time zone tz and at < nxt at time zone tz;
  if exists (select 1 from public.card_rolls where state = 'failed' and created_at > p_now - interval '10 minutes' and error ~* 'credit|quota|billing|spend_limit|spend limit')
    or exists (select 1 from public.card_orders where started_at > p_now - interval '10 minutes' and error ~* 'credit|quota|billing|spend_limit|spend limit') then why := 'credit';
  elsif (select count(*) from public.mint_pics where at > p_now - interval '1 day') >= 200 then why := 'day'; wakes := (date_trunc('day', p_now at time zone tz) + interval '1 day') at time zone tz;
  elsif lim * d / dim - used < need then
    day := case when lim > 0 then ceil((used + need) * dim / lim)::int else dim + 1 end;
    why := case when day > dim then 'month' else 'day' end;
    wakes := (case when day > dim then nxt else m + (day - 1) * interval '1 day' end) at time zone tz;
  end if;
  return jsonb_build_object('limit', lim, 'used', used, 'left', lim - used, 'room', lim * d / dim - used, 'need', need, 'why', why, 'wakes', wakes, 'awake', why is null);
end $$;
revoke all on function public.mint_purse(timestamptz) from public, anon, authenticated;
grant execute on function public.mint_purse(timestamptz) to service_role;

-- what an order or a card cost, from the functions. Puts the booking right, or adds to the list
create or replace function public.mint_spent(p_what text, p_ref bigint, p_usd numeric) returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.mint_spend set usd = greatest(p_usd, 0), booked = false where id = (select id from public.mint_spend where what = p_what and ref = p_ref and booked order by id limit 1);
  if not found and p_usd > 0 then insert into public.mint_spend (what, ref, usd) values (p_what, p_ref, p_usd); end if;
end $$;
revoke all on function public.mint_spent(text, bigint, numeric) from public, anon, authenticated;
grant execute on function public.mint_spent(text, bigint, numeric) to service_role;

-- when this player may order the next random card, or null for now
create or replace function public.random_next(p_user uuid) returns timestamptz
language sql stable security definer set search_path = public
as $$
  select case when x.t > now() then x.t end from (
    select max(r.created_at) + s.days * interval '1 day' as t from public.card_rolls r, public.mint_settings s where r.maker = p_user and r.state = 'done' and s.days > 0 group by s.days) x
$$;
revoke all on function public.random_next(uuid) from public, anon, authenticated;

-- When this player may have the next card of their own made, or null for now. Counts from when the last one was ordered; one that could not be made doesn't count, and
-- the change to a card is always free of it.
create or replace function public.order_next(p_user uuid) returns timestamptz
language sql stable security definer set search_path = public
as $$
  select case when x.t > now() then x.t end from (
    select max(o.created_at) + s.days * interval '1 day' as t from public.card_orders o, public.mint_settings s where o.maker = p_user and o.state <> 'failed' and s.days > 0 group by s.days) x
$$;
revoke all on function public.order_next(uuid) from public, anon, authenticated;

-- what a player sees of it: no amounts
create or replace function public.mint_state() returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('awake', p->'awake', 'why', p->'why', 'wakes', p->'wakes', 'next', public.order_next(auth.uid()), 'days', (select days from public.mint_settings)) from public.mint_purse() p where auth.uid() is not null
$$;
revoke all on function public.mint_state() from public, anon;
grant execute on function public.mint_state() to authenticated;

-- the admins' page
create or replace function public.mint_budget() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare p jsonb := public.mint_purse(); m timestamptz := date_trunc('month', now() at time zone 'America/Chicago') at time zone 'America/Chicago';
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  return p || (select jsonb_build_object('days', days) from public.mint_settings)
    || (select jsonb_build_object('random', count(distinct ref) filter (where what = 'random' and not booked and usd > 0), 'randomusd', coalesce(sum(usd) filter (where what = 'random' and not booked), 0),
          'own', count(distinct ref) filter (where what = 'order' and not booked and usd > 0), 'ownusd', coalesce(sum(usd) filter (where what in ('order', 'card') and not booked), 0)) from public.mint_spend where at >= m)
    || jsonb_build_object('ideas', (select count(*) from public.mint_ideas i where public.idea_free(i)),
         'trouble', (select x.error from (select error, created_at at from public.card_rolls where state = 'failed' union all select error, started_at from public.card_orders where error is not null) x where x.at > now() - interval '1 day' order by x.at desc limit 1));
end $$;
revoke all on function public.mint_budget() from public, anon;
grant execute on function public.mint_budget() to authenticated;

create or replace function public.mint_budget_set(p_usd numeric, p_days int) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  if p_usd is null or p_usd not between 0 and 1000 then raise exception 'The limit is a number from 0 to 1000 dollars.'; end if;
  if p_days is null or p_days not between 0 and 90 then raise exception 'The wait is a number of days from 0 to 90.'; end if;
  update public.mint_settings set month_usd = p_usd, days = p_days where id;
end $$;
revoke all on function public.mint_budget_set(numeric, int) from public, anon;
grant execute on function public.mint_budget_set(numeric, int) to authenticated;

-- ---------- the idea bank (Ruston, Dec 28: "I like re-using good cards for later") ----------
-- Claude thinks of 14 characters for a random card and one is used. The other great ones wait here for the next players' cards.
create table if not exists public.mint_ideas (
  id bigint generated always as identity primary key,
  theme text not null,
  name text not null check (length(name) between 1 and 24),
  icon text not null check (length(icon) between 1 and 40),
  off boolean not null default false,                             -- the check would not have it, or it turned out forgettable
  created_at timestamptz not null default now()
);
create unique index if not exists mint_ideas_name on public.mint_ideas (lower(name));
alter table public.mint_ideas enable row level security;
revoke all on public.mint_ideas from anon, authenticated;
-- not thrown out, and no card has the name
create or replace function public.idea_free(i public.mint_ideas) returns boolean
language sql stable security definer set search_path = public
as $$ select not i.off and not exists (select 1 from public.card_requests q where lower(q.draft->>'name') = lower(i.name)) and not exists (select 1 from public.minted_versions v where lower(v.def->>'name') = lower(i.name)) $$;
revoke all on function public.idea_free(public.mint_ideas) from public, anon, authenticated;
create or replace function public.mint_ideas_take(p_theme text, p_n int) returns jsonb
language sql stable security definer set search_path = public
as $$ select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'icon', x.icon)), '[]'::jsonb) from (select i.name, i.icon from public.mint_ideas i where i.theme = p_theme and public.idea_free(i) order by random() limit least(p_n, 20)) x $$;
revoke all on function public.mint_ideas_take(text, int) from public, anon, authenticated;
grant execute on function public.mint_ideas_take(text, int) to service_role;
create or replace function public.mint_ideas_keep(p_theme text, p_ideas jsonb) returns void
language sql security definer set search_path = public
as $$ insert into public.mint_ideas (theme, name, icon) select p_theme, x->>'name', x->>'icon' from jsonb_array_elements(p_ideas) x where length(x->>'name') between 1 and 24 and public.chat_filter(x->>'name') = x->>'name' on conflict do nothing $$;
revoke all on function public.mint_ideas_keep(text, jsonb) from public, anon, authenticated;
grant execute on function public.mint_ideas_keep(text, jsonb) to service_role;
create or replace function public.mint_idea_off(p_name text) returns void
language sql security definer set search_path = public
as $$ update public.mint_ideas set off = true where lower(name) = lower(p_name) $$;
revoke all on function public.mint_idea_off(text) from public, anon, authenticated;
grant execute on function public.mint_idea_off(text) to service_role;


create or replace function public.random_fail(p_roll bigint, p_error text) returns void
language plpgsql security definer set search_path = public
as $$
declare r public.card_rolls;
begin
  update public.card_rolls set state = 'failed', error = left(p_error, 300) where id = p_roll and state = 'making' returning * into r;
  if found then perform public.coin_give(r.maker, (public.mint_parts()->>'luck')::int, 'mintback', 'roll' || r.id || ':back'); end if;
end $$;
revoke all on function public.random_fail(bigint, text) from public, anon, authenticated;
grant execute on function public.random_fail(bigint, text) to service_role;

create or replace function public.random_take(p_theme text, p_price int, p_terms text) returns bigint
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); cost int := (public.mint_parts()->>'luck')::int; x bigint; purse jsonb;
begin
  if me is null then raise exception 'Sign in to mint a card.'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Pick a username first.'; end if;
  if not (select random from public.mint_settings) then raise exception 'The elves only make cards you think up yourself now. Reload the page.'; end if;
  if not public.feature_ok(me, 'card_minting') then raise exception 'Minting is not open yet.'; end if;
  if public.ranked_games(me) < public.mint_goal() then raise exception 'Play % ranked games to open the Mint. You have played %.', public.mint_goal(), public.ranked_games(me); end if;
  if coalesce(p_theme, '') not in ('everyday', 'fantasy', 'scifi') then raise exception 'Pick what the card should be about.'; end if;
  if p_price is distinct from cost then raise exception 'The price has changed. Reload the page and look again.'; end if;
  if coalesce(p_terms, '') !~ '^random [0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Tick the box first.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0));
  perform public.random_fail(id, 'It never came back.') from public.card_rolls where maker = me and state = 'making' and created_at < now() - interval '4 minutes';
  if exists (select 1 from public.card_rolls where maker = me and state = 'making') then raise exception 'One card at a time. Yours is still being made.'; end if;
  if public.random_next(me) is not null then raise exception 'One random card every % days. Your next one: %.', (select days from public.mint_settings), to_char(public.random_next(me) at time zone 'America/Chicago', 'FMDay, FMMonth FMDD'); end if;
  perform pg_advisory_xact_lock(hashtextextended('mint_purse', 0)); purse := public.mint_purse();
  if not (purse->>'awake')::boolean then raise exception '%', case purse->>'why' when 'month' then 'The elves are asleep until next month.' when 'day' then 'The elves are asleep. They made all they can for today.' else 'The elves are asleep. Try again later.' end; end if;
  if public.coin_balance(me) < cost then raise exception 'Not enough coins. A random card takes % and you have %.', cost, public.coin_balance(me); end if;
  insert into public.card_rolls (maker, theme, terms) values (me, p_theme, p_terms) returning id into x;
  insert into public.coins (user_id, amount, reason, ref) values (me, -cost, 'mint', 'roll' || x);
  insert into public.mint_spend (what, ref, usd, booked) values ('random', x, (purse->>'need')::numeric, true);
  return x;
end $$;
revoke all on function public.random_take(text, int, text) from public, anon;
grant execute on function public.random_take(text, int, text) to authenticated;

-- what is wrong with a random card, or null: the same rules as for a card a player sends
create or replace function public.random_wrong(d jsonb) returns text
language sql stable security definer set search_path = public
as $$
  select case
    when public.mint_price(public.mint_points(d)) is distinct from (public.mint_parts()->>'coin')::int then 'It breaks the rules for a card.'
    when exists (select 1 from (values (d->>'name'), (d->>'powerName'), (d->'attacks'->0->>'name'), (d->'attacks'->1->>'name'), (d->>'art')) t(s) where s is not null and public.chat_filter(s) <> s) then 'A word on it is on the word filter.'
    when exists (select 1 from public.minted_versions v where lower(v.def->>'name') = lower(d->>'name'))
      or exists (select 1 from public.card_requests q where lower(q.draft->>'name') = lower(d->>'name')) then 'There is already a card with that name.'
  end
$$;
revoke all on function public.random_wrong(jsonb) from public, anon, authenticated;
grant execute on function public.random_wrong(jsonb) to service_role;

-- the names random cards had lately, so the AI doesn't keep having the same idea
create or replace function public.random_names() returns jsonb
language sql stable security definer set search_path = public
as $$ select coalesce(jsonb_agg(x.n), '[]'::jsonb) from (select draft->>'name' n from public.card_requests where theme is not null and theme <> 'abstract' order by id desc limit 300) x $$;
revoke all on function public.random_names() from public, anon, authenticated;
grant execute on function public.random_names() to service_role;

-- Files the finished card. p_def: the card as it plays, with its class and costs (the function works them out with mint.js, as the approval page does).
-- With it the card goes straight into the Motley Deck, nobody has to approve it (Ruston, Dec 28); without it the card waits like any other.
drop function if exists public.random_done(bigint, jsonb, jsonb);
create or replace function public.random_done(p_roll bigint, p_draft jsonb, p_pic jsonb, p_def jsonb default null) returns text
language plpgsql security definer set search_path = public
as $$
declare o public.card_rolls; x bigint; k text; bad text := public.random_wrong(p_draft);
begin
  if bad is not null then return bad; end if;
  select * into o from public.card_rolls where id = p_roll and state = 'making' for update;
  if not found then return 'That order is closed.'; end if;
  if p_def is not null and not (public.card_matches(p_draft, p_def) and (p_def->>'icon' !~ ('[' || chr(917808) || '-' || chr(917999) || ']') or coalesce(p_pic->>'state' = 'done' and p_def->>'icon' = (p_draft->>'icon') || (p_pic->>'marks'), false))) then
    return 'The finished card is not the card that was made up.'; end if;
  insert into public.card_requests (maker, draft, points, paid, agreed_at, agreed_terms, theme, ai, pic, pic_tries)
    values (o.maker, p_draft, public.mint_points(p_draft), (public.mint_parts()->>'luck')::int, o.created_at, o.terms, o.theme,
      jsonb_build_object('state', 'clean', 'sends', 1, 'why', '[]'::jsonb, 'note', '', 'icon', true, 'at', now()),
      case when p_pic is not null then p_pic || jsonb_build_object('sends', 1, 'at', now()) end, 1) returning id into x;
  if p_def is not null then
    k := public.card_publish(o.maker, null, p_def);
    update public.card_requests set status = 'approved', card = (substring(k from '^m([0-9]+)r'))::bigint, seen = false where id = x;
  end if;
  update public.card_rolls set state = 'done', request = x where id = o.id;
  return null;
exception when unique_violation then return 'There is already a card with that name.';
end $$;
revoke all on function public.random_done(bigint, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.random_done(bigint, jsonb, jsonb, jsonb) to service_role;

-- your newest order, or null. One that never came back is closed here and paid back.
create or replace function public.my_roll() returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return null; end if;
  perform public.random_fail(id, 'It never came back.') from public.card_rolls where maker = auth.uid() and state = 'making' and created_at < now() - interval '4 minutes';
  return (select jsonb_build_object('id', id, 'theme', theme, 'state', state, 'request', request, 'secs', extract(epoch from now() - created_at)::int) from public.card_rolls where maker = auth.uid() order by id desc limit 1);
end $$;
revoke all on function public.my_roll() from public, anon;
grant execute on function public.my_roll() to authenticated;

-- ---------- a card from a player's words (Ruston, Dec 29), see card_orders above ----------
-- what a player wrote, tidied, or an error they can read
create or replace function public.brief_clean(b jsonb) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare k text; v text; x jsonb := '{}'::jsonb; most int;
begin
  if jsonb_typeof(b) is distinct from 'object' or length(b::text) > 6000 then raise exception 'That did not come through. Reload the page and try again.'; end if;
  foreach k in array array['name', 'about', 'attack1', 'attack2', 'ideas'] loop
    v := btrim(regexp_replace(coalesce(b->>k, ''), '\s+', ' ', 'g'));
    most := case when k in ('about', 'ideas') then 400 else 24 end;
    if length(v) > most then raise exception 'That is too long: % letters at most.', most; end if;
    if v <> '' and public.chat_filter(v) <> v then raise exception 'Mind thy tongue: something you wrote won''t do.'; end if;
    x := x || jsonb_build_object(k, v);
  end loop;
  if x->>'name' = '' then raise exception 'Give your card a name.'; end if;
  if not public.mint_name_ok(x->>'name') then raise exception 'A name can have letters, numbers, spaces and simple punctuation, up to 24.'; end if;
  if (x->>'attack1' <> '' and not public.mint_name_ok(x->>'attack1')) or (x->>'attack2' <> '' and not public.mint_name_ok(x->>'attack2')) then
    raise exception 'An attack''s name can have letters, numbers, spaces and simple punctuation, up to 24.'; end if;
  if x->>'attack1' <> '' and lower(x->>'attack1') = lower(x->>'attack2') then raise exception 'The two attacks need different names.'; end if;
  return x;
end $$;
revoke all on function public.brief_clean(jsonb) from public, anon, authenticated;

create or replace function public.order_price(p_extra int) returns int
language sql immutable set search_path = public
as $$ select public.mint_price((p->>'free')::int + p_extra * (p->>'step')::int) from public.mint_parts() p $$;
revoke all on function public.order_price(int) from public, anon, authenticated;

-- An order that died, or could not be made. A new card is paid back; one that was being changed is as it was, and the change may be asked for again.
create or replace function public.order_fail(p_order bigint, p_error text) returns void
language plpgsql security definer set search_path = public
as $$
declare o public.card_orders;
begin
  select * into o from public.card_orders where id = p_order and state = 'making' for update;
  if not found then return; end if;
  if jsonb_array_length(o.versions) = 0 then
    update public.card_orders set state = 'failed', error = left(p_error, 300), seen = false where id = o.id;
    perform public.coin_give(o.maker, o.paid, 'mintback', 'order' || o.id || ':back');
  else
    update public.card_orders set state = case when request is null then 'ready' else 'sent' end, error = left(p_error, 300), changes = greatest(changes - 1, 0), seen = false where id = o.id;
  end if;
end $$;
revoke all on function public.order_fail(bigint, text) from public, anon, authenticated;
grant execute on function public.order_fail(bigint, text) to service_role;

create or replace function public.orders_tidy(p_user uuid) returns void
language sql security definer set search_path = public
as $$ select public.order_fail(id, 'It never came back.') from public.card_orders where maker = p_user and state = 'making' and started_at < now() - interval '5 minutes' $$;
revoke all on function public.orders_tidy(uuid) from public, anon, authenticated;

create or replace function public.card_order(p_brief jsonb, p_extra int, p_price int, p_terms text) returns bigint
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); b jsonb; cost int := public.order_price(p_extra); x bigint; purse jsonb;
begin
  if me is null then raise exception 'Sign in to mint a card.'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Pick a username first.'; end if;
  if not public.feature_ok(me, 'card_minting') then raise exception 'Minting is not open yet.'; end if;
  if public.ranked_games(me) < public.mint_goal() then raise exception 'Play % ranked games to open the Mint. You have played %.', public.mint_goal(), public.ranked_games(me); end if;
  if p_extra is null or p_extra not between 0 and 4 or cost is null or cost is distinct from p_price then raise exception 'The price has changed. Reload the page and look again.'; end if;
  if coalesce(p_terms, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Tick the box about printing first.'; end if;
  b := public.brief_clean(p_brief);
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0));   -- the same lock as every other purchase
  perform public.orders_tidy(me);
  if exists (select 1 from public.card_orders where maker = me and state = 'making') then raise exception 'One card at a time. Yours is still being made.'; end if;
  if public.order_next(me) is not null then raise exception 'One card every % days. You can make your next one %.', (select days from public.mint_settings), to_char(public.order_next(me) at time zone 'America/Chicago', 'FMDay, FMMonth FMDD'); end if;
  if (select count(*) from public.card_requests where maker = me and theme is null and status in ('pending', 'returned')) + (select count(*) from public.card_orders where maker = me and state = 'ready') >= 3 then
    raise exception 'You have 3 cards waiting already. Let one through first.'; end if;
  if public.mint_name_taken(b->>'name', null, null) then raise exception 'There is already a card named %. Yours has to be one of a kind.', b->>'name'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mint_purse', 0)); purse := public.mint_purse();
  if not (purse->>'awake')::boolean then raise exception '%', case purse->>'why' when 'month' then 'The elves are asleep until next month.' when 'day' then 'The elves are asleep. They made all they can for today.' else 'The elves are asleep. Try again later.' end; end if;
  if public.coin_balance(me) < cost then raise exception 'Not enough coins. That takes % and you have %.', cost, public.coin_balance(me); end if;
  insert into public.card_orders (maker, brief, extra, paid, terms) values (me, b, p_extra, cost, p_terms) returning id into x;
  insert into public.coins (user_id, amount, reason, ref) values (me, -cost, 'mint', 'order' || x);
  insert into public.mint_spend (what, ref, usd, booked) values ('order', x, (purse->>'need')::numeric, true);
  return x;
exception when unique_violation then
  raise exception 'There is already a card named %. Yours has to be one of a kind.', b->>'name';
end $$;
revoke all on function public.card_order(jsonb, int, int, text) from public, anon;
grant execute on function public.card_order(jsonb, int, int, text) to authenticated;

-- The one change a player may ask for before the card is sent, and one more each time an admin sends it back. p_name: the name it should have now.
create or replace function public.card_change(p_order bigint, p_text text, p_name text) returns void
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); o public.card_orders; b jsonb; t text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')); r public.card_requests;
begin
  perform public.orders_tidy(me);
  select * into o from public.card_orders where id = p_order and maker = me for update;
  if not found then raise exception 'That card is not yours.'; end if;
  if o.state = 'making' then raise exception 'The elves are still busy with it.'; end if;
  if o.state = 'sent' then
    select * into r from public.card_requests where id = o.request for update;
    if r.status is distinct from 'returned' then raise exception 'That card can''t be changed any more.'; end if;
  elsif o.state <> 'ready' or o.changes >= 1 then raise exception 'You''ve had your change for this card.'; end if;
  if exists (select 1 from public.card_orders where maker = me and state = 'making') then raise exception 'One card at a time. Another one is still being made.'; end if;
  if length(t) > 400 then raise exception 'That is too long: 400 letters at most.'; end if;
  if t <> '' and public.chat_filter(t) <> t then raise exception 'Mind thy tongue: something you wrote won''t do.'; end if;
  b := public.brief_clean(o.brief || jsonb_build_object('name', p_name));
  if t = '' and b->>'name' = o.brief->>'name' then raise exception 'Say what should change.'; end if;
  if public.mint_name_taken(b->>'name', o.request, o.id) then raise exception 'There is already a card named %. Yours has to be one of a kind.', b->>'name'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mint_purse', 0));
  if (public.mint_purse()->>'left')::numeric < 0.10 then raise exception 'The elves are asleep until next month. You can still send the card as it is.'; end if;
  update public.card_orders set state = 'making', brief = b, tweak = nullif(t, ''), changes = changes + 1, error = null, started_at = now(), seen = true where id = o.id;
  insert into public.mint_spend (what, ref, usd, booked) values ('order', o.id, 0.10, true);
exception when unique_violation then
  raise exception 'There is already a card named %. Yours has to be one of a kind.', b->>'name';
end $$;
revoke all on function public.card_change(bigint, text, text) from public, anon;
grant execute on function public.card_change(bigint, text, text) to authenticated;

-- for card-make: what to do. was: the card as it is now, when it is to be changed
create or replace function public.order_job(p_order bigint) returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('brief', o.brief, 'extra', o.extra, 'tweak', o.tweak, 'said', r.note,
      'was', case when r.id is not null then jsonb_build_object('draft', r.draft, 'pic', r.pic) else o.versions->-1 end)
  from public.card_orders o left join public.card_requests r on r.id = o.request where o.id = p_order and o.state = 'making'
$$;
revoke all on function public.order_job(bigint) from public, anon, authenticated;
grant execute on function public.order_job(bigint) to service_role;

-- what is wrong with a card made for an order, or null
create or replace function public.order_wrong(p_order bigint, d jsonb) returns text
language sql stable security definer set search_path = public
as $$
  select case
    when public.mint_price(public.mint_points(d)) is null or public.mint_price(public.mint_points(d)) > public.order_price(o.extra) then 'It breaks the rules for a card, or has more power than was paid for.'
    when d->>'name' is distinct from o.brief->>'name' then 'It has another name than the player gave it.'
    when exists (select 1 from (values (d->>'powerName'), (d->'attacks'->0->>'name'), (d->'attacks'->1->>'name'), (d->>'art')) t(s) where s is not null and public.chat_filter(s) <> s) then 'A word on it is on the word filter.'
  end from public.card_orders o where o.id = p_order
$$;
revoke all on function public.order_wrong(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.order_wrong(bigint, jsonb) to service_role;

-- the finished card. p_version: { draft, pic, ai, say }
create or replace function public.order_done(p_order bigint, p_version jsonb) returns text
language plpgsql security definer set search_path = public
as $$
declare o public.card_orders; bad text;
begin
  select * into o from public.card_orders where id = p_order and state = 'making' for update;
  if not found then return 'That order is closed.'; end if;
  bad := public.order_wrong(p_order, p_version->'draft'); if bad is not null then return bad; end if;
  update public.card_orders set state = 'ready', seen = false, error = null,
    versions = case when o.request is null then o.versions else coalesce((select jsonb_build_array(jsonb_build_object('draft', r.draft, 'pic', r.pic, 'ai', r.ai)) from public.card_requests r where r.id = o.request), '[]'::jsonb) end || jsonb_build_array(p_version) where id = o.id;
  return null;
end $$;
revoke all on function public.order_done(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.order_done(bigint, jsonb) to service_role;

-- your cards that are being made, or that wait for you to look at them, newest first. Also one that failed in the last day, so that the page can say so.
create or replace function public.my_orders() returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  perform public.orders_tidy(auth.uid());
  return (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'brief', o.brief, 'extra', o.extra, 'paid', o.paid, 'state', o.state, 'request', o.request, 'left', case when o.request is null then greatest(0, 1 - o.changes) else 0 end,
      'broke', o.error is not null, 'secs', extract(epoch from now() - o.started_at)::int,
      'versions', (select coalesce(jsonb_agg(jsonb_build_object('draft', v->'draft', 'say', v->>'say', 'marks', case when v->'pic'->>'state' = 'done' then v->'pic'->>'marks' end) order by i), '[]'::jsonb) from jsonb_array_elements(o.versions) with ordinality t(v, i))) order by o.id desc), '[]'::jsonb)
    from public.card_orders o where o.maker = auth.uid() and (o.state in ('making', 'ready') or (o.state in ('failed', 'sent') and o.error is not null and o.started_at > now() - interval '1 day')));
end $$;
revoke all on function public.my_orders() from public, anon;
grant execute on function public.my_orders() to authenticated;

-- The player is happy with it: the card goes to the admins. p_pick: which version, counted from 0.
create or replace function public.card_send(p_order bigint, p_pick int) returns bigint
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); o public.card_orders; v jsonb; n int := 1; x bigint; pts numeric; d jsonb;
begin
  select * into o from public.card_orders where id = p_order and maker = me for update;
  if not found or o.state <> 'ready' then raise exception 'That card is not waiting for you any more.'; end if;
  v := o.versions->p_pick; d := v->'draft';
  if p_pick is null or p_pick < 0 or d is null then raise exception 'Pick which one to send.'; end if;
  if public.mint_name_taken(d->>'name', o.request, o.id) then raise exception 'There is already a card named %.', d->>'name'; end if;
  pts := public.mint_points(d);
  if o.request is not null then
    update public.card_requests set sends = sends + 1 where id = o.request and status = 'returned' returning id, sends into x, n;
    if x is null then raise exception 'That card can''t be changed any more.'; end if;
  else
    insert into public.card_requests (maker, draft, points, paid, agreed_at, agreed_terms) values (me, d, pts, o.paid, o.created_at, o.terms) returning id into x;
  end if;
  update public.card_requests set draft = d, points = pts, status = 'pending', updated_at = now(), seen = true, pic_tries = 1,
    ai = case when jsonb_typeof(v->'ai') = 'object' then (v->'ai') || jsonb_build_object('sends', n, 'at', now()) end,
    pic = case when jsonb_typeof(v->'pic') = 'object' then (v->'pic') || jsonb_build_object('sends', n, 'at', now()) end where id = x;
  update public.card_orders set state = 'sent', request = x, seen = true, error = null, brief = brief || jsonb_build_object('name', d->>'name') where id = o.id;
  return x;
exception when unique_violation then
  raise exception 'There is already a card named %.', d->>'name';
end $$;
revoke all on function public.card_send(bigint, int) from public, anon;
grant execute on function public.card_send(bigint, int) to authenticated;

-- 59. The poker tables are closed (Ruston, Dec 30, 2026: back to the base game). The Arcade was closed here too until Dec 31: see section 65 ----------
--   Hidden, not deleted. To open one again: update public.features set open = true where name = 'arcade' (or 'motley_poker'),
--   ARCADE_OPEN or POKER_OPEN in app.js, and take the first script out of its page (arcade/, the three in tavern/, poker/).
--   Nobody can score any more, so whoever holds an Arcade trophy keeps it. Credits left on a machine come back as coins:
--   1 coin for every 3, rounded up for each machine.
insert into public.features (name, open, note) values ('arcade', false, 'The Arcade (section 26): buying credits and starting a game') on conflict (name) do nothing;
update public.features set open = false where name = 'motley_poker';
-- (Dec 30 only, in supabase/close-rooms.sql, not to be run again: the Arcade was closed and the credits left on its machines came back as coins.)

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
revoke all on function public.tavern_shot(uuid, text) from public, anon;
grant execute on function public.tavern_shot(uuid, text) to authenticated;

-- News from an admin. A line of kind 'keeper' like the Tavern Keeper's own words, all of which the game shows as notice boxes on the
-- Games tab and never in the chat. tavern_delete() takes one down.
create or replace function public.post_notice(p_title text, p_text text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare t text := btrim(coalesce(p_title, '')); x text := btrim(coalesce(p_text, '')); nid bigint;
begin
  if not exists (select 1 from public.chat_admins where user_id = auth.uid()) then raise exception 'Only an admin can do that.'; end if;
  if char_length(t) not between 1 and 40 or char_length(x) not between 1 and 600 then raise exception 'It needs a title and a few words.'; end if;
  insert into public.tavern (kind, name, data) values ('keeper', 'Tavern Keeper', jsonb_build_object('type', 'notice', 'title', t, 'text', x)) returning id into nid;
  return nid;
end $$;
revoke all on function public.post_notice(text, text) from public, anon;
grant execute on function public.post_notice(text, text) to authenticated;

-- Who a minted card is, in its maker's own words (what they typed under the name when they ordered it), for the card shown from the Tavern.
create or replace function public.card_about(p_card bigint) returns text
language sql stable security definer set search_path = public
as $$
  select public.chat_filter(btrim(o.brief->>'about')) from public.card_requests r join public.card_orders o on o.request = r.id
  where auth.uid() is not null and r.card = p_card and r.status = 'approved' and btrim(coalesce(o.brief->>'about', '')) <> ''
    and exists (select 1 from public.minted_cards c where c.id = p_card and c.live)
  order by o.id desc limit 1;
$$;
revoke all on function public.card_about(bigint) from public, anon;
grant execute on function public.card_about(bigint) to authenticated;

-- =====================================================================================================
-- 61. Player-hosted tournaments (built Dec 20, 2026; free to enter since Dec 30) --------------------------
--   Any player with a ranked game hosts one with tourney_host(), one at a time: a name (word filter), the game mode, a deck they own,
--     single or double elimination, a start date 2 to 30 days out, and who may enter: anyone with a ranked game (public), or
--     their friends, their foes, or both. Which of those three it is stays the host's secret; everyone else reads "invite only".
--   Free. No pot, no trophies, not ranked. With 8 or more playing, the host gets the usual 5 coins (section 16) and the game pays prizes:
--     8 to 15 play: 5 to the champion. 16 to 31: 15, 10, 5. A full 32: 25, 15, 10, 5 (tourney_host_prizes).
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
  -- a one-night tournament (section 64) takes anyone with an account, ranked game or not (Ruston, Dec 31, 6:35pm)
  if public.ranked_games(p_user) < 1 and t.hourly_from is null then raise exception 'Play a ranked game first. Then thou art ready for a tournament.'; end if;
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

-- host one. Returns its slug. p_enter: the host joins it right away.
drop function if exists public.tourney_host(text, text, text, int, date, text, boolean); -- before it knew decks
drop function if exists public.tourney_host(text, text, text, int, date, text, boolean, text); -- with an entry fee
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
  if p_teams not in ('random', 'pick3', 'pick') then raise exception 'Pick a game mode.'; end if;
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
-- 'away': put away after it ended (the X on a finished one's Games tab tile, Jan 1 2027); 'dismissed': put away at any time.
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
        'away', s.dismissed_at is not null and t.ended_at is not null and s.dismissed_at >= t.ended_at,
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

-- mark tournaments seen (the Tournaments page was opened) or dismissed (the X on a Games tab tile).
-- A later X moves dismissed_at forward, so one on a finished tournament counts even if its invitation was put away long before.
create or replace function public.tourney_mark(p_ids uuid[], p_dismiss boolean default false) returns void
language sql security definer set search_path = public
as $$
  insert into public.tourney_seen (user_id, tourney, seen_at, dismissed_at)
  select auth.uid(), t.id, now(), case when p_dismiss then now() end from public.tourneys t where t.id = any (p_ids[1:200]) and auth.uid() is not null
  on conflict (user_id, tourney) do update set seen_at = coalesce(tourney_seen.seen_at, now()),
    dismissed_at = case when p_dismiss then now() else tourney_seen.dismissed_at end;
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
    where t.status = 'open' and (t.visibility <> 'public' or t.hourly_from is not null) and t.hr between 8 and 20 and p_now - t.created_at < interval '3 days'   -- a one-night one calls everyone who may enter
      and (t.hourly_from is null or (p_now < t.hourly_from and p_now >= t.hourly_from - interval '3 hours'))   -- no sooner than 3 hours before: 5 PM for an 8 PM start. Ranked game or not, like the entry rule (Ruston, Dec 31, 6:42pm)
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
    d.data || jsonb_build_object('name', p.username, 'title', x.name, 'slug', x.slug, 'start', x.start_day, 'teams', x.teams, 'deck', x.deck, 'format', x.format, 'hourly', x.hourly_from is not null, 'room', x.size,
      'from', case when x.hourly_from is not null then public.tourney_hour(x.hourly_from, x.tz) end)
  from due d join public.profiles p on p.id = d.user_id join public.tourneys x on x.id = d.tourney
  where public.feature_ok(d.user_id, 'hosted_tournaments') and not exists (select 1 from public.regulars r where r.id = d.user_id)
    and not exists (select 1 from public.tourney_notices s where s.tourney = d.tourney and s.user_id = d.user_id and s.kind = d.kind and s.ref = d.ref)
  order by d.kind, p.username
$$;
revoke all on function public.tourney_notice_due(timestamptz) from public, anon, authenticated;
grant execute on function public.tourney_notice_due(timestamptz) to service_role;
grant select, insert, delete on public.tourney_notices to service_role;

-- every minute since section 64 (it was every 10), only when something is due
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tourney-notice';
    perform cron.schedule('tourney-notice', '* * * * *', $job$
      select net.http_post(url := 'https://pbjmprzfpukeofqjqpqp.supabase.co/functions/v1/tourney-notice', body := '{}'::jsonb)
      where exists (select 1 from public.tourney_notice_due()) $job$);
  end if;
end $$;

-- 62. Step counts: how newcomers get from the front page to a duel (Ruston, Dec 31, 2026) ----------------------------------
-- One row per day, step, way in and kind of device, holding only a number. Nothing says who: no account, no device id, no address.
-- The site sends each step once per device, and only from devices that came in through the front page, a dare or a friend's invite
-- (app.js, "step counts"). Anyone can call step_count, so treat the numbers as a guide, not as accounts.
create table if not exists public.step_days (
  day date not null, step text not null, src text not null, phone boolean not null, n int not null default 0,
  primary key (day, step, src, phone)
);
alter table public.step_days enable row level security;
revoke all on public.step_days from public, anon, authenticated;

create or replace function public.step_count(p_step text, p_src text, p_phone boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_step is null or p_step not in ('visit', 'fight', 'help', 'fight_done', 'signup', 'duel', 'duel_done', 'home') then return; end if;
  if p_src is null or p_src not in ('page', 'dare', 'invite', 'home') then return; end if;
  insert into public.step_days as d (day, step, src, phone, n)
  values ((now() at time zone 'America/Chicago')::date, p_step, p_src, coalesce(p_phone, false), 1)
  on conflict (day, step, src, phone) do update set n = d.n + 1;
end $$;
revoke all on function public.step_count(text, text, boolean) from public;
grant execute on function public.step_count(text, text, boolean) to anon, authenticated;

-- admins only: the totals for the last p_days days, today included, and the first day anything was counted
create or replace function public.admin_steps(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare v_from date := (now() at time zone 'America/Chicago')::date - (greatest(1, least(coalesce(p_days, 7), 366)) - 1);
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  return jsonb_build_object(
    'since', (select min(day) from public.step_days),
    'rows', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select step, src, phone, sum(n)::int as n from public.step_days where day >= v_from group by step, src, phone) x), '[]'::jsonb));
end $$;
revoke all on function public.admin_steps(int) from public, anon;
grant execute on function public.admin_steps(int) to authenticated;

-- 63. New Year's Eve: "there's an open tab at the Tavern" (Ruston, Dec 31, 2026) -------------------------------------------
-- One notification to every player with notifications on, from 5 PM Central on December 31, 2026 (it was 6 PM until Ruston moved it up). Until 9 PM anyone it missed is tried again.
-- The Edge Function bar-push takes no input: open_bar_due() says who, and each one is claimed in open_bar_calls before it goes out.
create table if not exists public.open_bar_calls (user_id uuid primary key references auth.users on delete cascade, sent_at timestamptz not null default now());
alter table public.open_bar_calls enable row level security;
revoke all on public.open_bar_calls from public, anon, authenticated;
grant select, insert, delete on public.open_bar_calls to service_role;
create or replace function public.open_bar_due(p_now timestamptz default now()) returns table (user_id uuid)
language sql stable security definer set search_path = public
as $$
  select distinct s.user_id from public.push_subs s
  where p_now >= '2026-12-31T23:00:00Z'::timestamptz and p_now < '2027-01-01T03:00:00Z'::timestamptz
    and not exists (select 1 from public.open_bar_calls c where c.user_id = s.user_id)
$$;
revoke all on function public.open_bar_due(timestamptz) from public, anon, authenticated;
grant execute on function public.open_bar_due(timestamptz) to service_role;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'open-bar';
    perform cron.schedule('open-bar', '* * 31,1 12,1 *', $job$   -- any minute of those days; open_bar_due() keeps it to 5 PM to 9 PM Central on Dec 31
      select net.http_post(url := 'https://pbjmprzfpukeofqjqpqp.supabase.co/functions/v1/bar-push', body := '{}'::jsonb)
      where exists (select 1 from public.open_bar_due()) $job$);
  end if;
end $$;

-- 64. The New Year's Eve Tournament: one night, a round an hour (Ruston, Dec 31, 2026) -----------------------------------------
-- A hosted tournament (section 61) the game posts itself, with two things of its own:
--   hourly_from  round 1 starts then (8 PM Central on Dec 31), and each round after it an hour later. Pick 3. Up to 8 at first; up to 16 since
--                5:57pm (Ruston: the 8 places filled in under an hour). With 9 to 16 players it is single elimination with a match for third
--                (8 PM round 1, 9 PM quarterfinals, 10 PM semifinals, 11 PM the final and the match for third); tourney_start picks by head count.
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
update public.tourneys set size = 16 where slug = 'nye-2026' and status = 'open' and size = 8;   -- room for 16 (Ruston, Dec 31, 5:57pm)
-- 65. The Arcade is back in the card game (Ruston, Dec 31, 2026) ----------------------------------------------------------
--   Open again, with coins as before: 1 coin bought 3 credits on a machine then (1 credit since Jan 1 2027). The scores and the trophy holders from before
--   Dec 30 were never deleted, so they stand as they were. A fourth machine, Grand Pip Falls ('fullhouse'), joins: its id,
--   the two checks, arcade_machines() and its Ace trophy (a playing card) in arcade_trophies() are in sections 10 and 26 above.
--   Credits refunded as coins on Dec 30 stay refunded. The poker tables stay closed.
insert into public.features (name, open, note) values ('arcade', true, 'The Arcade (section 26): buying credits and starting a game') on conflict (name) do nothing;
update public.features set open = true where name = 'arcade';
-- 66. More reactions, and a + for the rest (Ruston, Jan 1 2027) ------------------------------------------------------------
--   Nine on a message's bar now: the six from before, then ❗ (bang), 🔥 (fire) and 💯 (hundred). A + at the end of the bar opens the rest,
--   33 more, in the Tavern and in a game's chat alike. The list lives in one place, public.react_kinds() (section 22), and the two
--   functions check against it; the checks on the tables are gone, since players can only get in through the functions.
--   New: six of your own on one message at most, so nobody buries a message in icons. Nothing already given is changed or deleted.
--   The list and the functions are in sections 22 and 25 above; this takes the old checks off a database that has them.
alter table public.tavern_reacts drop constraint if exists tavern_reacts_kind_check;
alter table public.game_chat_reacts drop constraint if exists game_chat_reacts_kind_check;
-- 67. Report, Block and Delete my account (Ruston, Jan 2 2027: the first step toward the App Store) ------------------------
--   Block: the Mute from Dec 16 under a new name (chat_mutes, chat_mute). It already hid a player's messages and kept them off your
--   gauntlets and mentions; now they also can't challenge you or send you a friend request (challenge in section 8, friend_request above).
--   Report: report_send() writes a line into feedback, so it lands in the admin's Feedback list with the rest. The words reported are read
--   here from the message itself, so nobody can report words that were never said. 20 reports a day each.
--   Delete my account: delete_account() removes the sign-in, and everything tied to the account goes with it (every table hangs off
--   profiles with on delete cascade): profile, crest, coins, chat, friends, games and results. Minted cards stay in the Motley Deck
--   without a maker, and tournament brackets keep an empty place. Refused while the player is in a tournament that has started and
--   not ended, so a bracket is never left with a hole mid-round; the Regulars and the last admin can't be deleted.
create or replace function public.report_send(p_user uuid, p_kind text, p_ref text, p_why text, p_note text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  mine text; them text; said text; what text;
begin
  select username into mine from public.profiles where id = me;
  if me is null or mine is null then raise exception 'Sign in first.'; end if;
  if p_kind is null or p_kind not in ('player', 'tavern', 'chat', 'card') then raise exception 'Report what?'; end if;
  if p_why is null or p_why not in ('abuse', 'hate', 'sexual', 'spam', 'cheat', 'other') then raise exception 'Pick a reason.'; end if;
  if (select count(*) from public.feedback where user_id = me and context ? 'report' and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That''s a lot of reports for one day. Send feedback from Settings if there is more to tell.';
  end if;
  if p_kind = 'tavern' then
    select t.user_id, coalesce(t.body, t.data ->> 'gif', '(no words)') into p_user, said from public.tavern t where t.id = p_ref::bigint and t.kind = 'say';
    if p_user is null then raise exception 'That message is gone already.'; end if;
  elsif p_kind = 'chat' then
    select c.user_id, c.body into p_user, said from public.game_chat c where c.id = p_ref::bigint and me in (c.p1, c.p2);
    if p_user is null then raise exception 'That message is gone already.'; end if;
  elsif p_kind = 'card' then
    select m.maker into p_user from public.minted_cards m where m.id = p_ref::bigint;
    if not found then raise exception 'That card is gone already.'; end if;
  end if;
  if p_user = me then raise exception 'That one is yours.'; end if;
  select username into them from public.profiles where id = p_user;
  if them is null and p_kind <> 'card' then raise exception 'That player is no longer here.'; end if;
  what := case p_kind when 'tavern' then 'a Tavern message' when 'chat' then 'a game chat message' when 'card' then 'minted card ' || p_ref else 'the player' end;
  insert into public.feedback (user_id, name, message, context)
  values (me, mine,
    left('REPORT of ' || coalesce(them, 'a player who left') || ' (' || what || '): ' || p_why
      || case when said is not null then '. They wrote: "' || said || '"' else '' end
      || case when nullif(btrim(coalesce(p_note, '')), '') is not null then '. Note: ' || btrim(p_note) else '' end, 2000),
    jsonb_build_object('report', jsonb_build_object('user', p_user, 'name', them, 'kind', p_kind, 'ref', p_ref, 'why', p_why)));
end $$;
revoke all on function public.report_send(uuid, text, text, text, text) from public, anon;
grant execute on function public.report_send(uuid, text, text, text, text) to authenticated;

create or replace function public.delete_account(p_name text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  mine text;
begin
  select username into mine from public.profiles where id = me;
  if me is null then raise exception 'Sign in first.'; end if;
  if mine is not null and lower(btrim(coalesce(p_name, ''))) <> lower(mine) then raise exception 'Type your username exactly to delete the account.'; end if;
  if public.is_regular(me) then raise exception 'The Regulars stay.'; end if;
  if exists (select 1 from public.chat_admins where user_id = me) and (select count(*) from public.chat_admins) = 1 then
    raise exception 'You are the only admin. Make someone else an admin first.';
  end if;
  if exists (select 1 from public.tourney_entries e join public.tourneys t on t.id = e.tourney where e.user_id = me and t.status = 'live') then
    raise exception 'You are in a tournament that is under way. Delete your account once it has ended.';
  end if;
  delete from auth.users where id = me;
end $$;
revoke all on function public.delete_account(text) from public, anon;
grant execute on function public.delete_account(text) to authenticated;
