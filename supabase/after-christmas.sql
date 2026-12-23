-- The database update for the Christmas release (the space-bar-deck branch): everything in
-- schema.sql that the live database (main at build 294) doesn't have yet. Made by tools/schema-diff.py origin/main.
-- Run it before the site update goes out (it is safe to run again). It replaces space-bar-deck.sql, which predates main's
-- holiday drinks and would undo them.
-- the favorite deck (Dec 22): the one a player's challenges start on. None picked is the Classic Tavern. deck_check still decides who may deal it
alter table public.profiles add column if not exists fav_deck text;

alter table public.profiles drop constraint if exists profiles_fav_deck_check;

alter table public.profiles drop constraint if exists profiles_fav_deck_check;

alter table public.profiles add constraint profiles_fav_deck_check check (fav_deck is null or fav_deck in ('classic', 'space'));

-- the trophies shown beside a player's name on the leaderboard: up to three they tapped (troKey in app.js). Null: none picked, the first
-- three show. Only a choice: which trophies a player has is read from the trophies themselves
alter table public.profiles add column if not exists lb_trophies text[];

alter table public.profiles drop constraint if exists profiles_lb_trophies_check;

alter table public.profiles drop constraint if exists profiles_lb_trophies_check;

alter table public.profiles add constraint profiles_lb_trophies_check check (lb_trophies is null or (cardinality(lb_trophies) <= 3 and char_length(array_to_string(lb_trophies, ',', '')) <= 200));

alter table public.matches add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space'));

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
          case when 'space' in (mine.stats->>'deck', theirs.stats->>'deck') then 'space' else 'classic' end,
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
      elsif public.match_ranked(p_game) then           -- ranked (the pair's first game today): 5 to the winner, 2 to the loser
        perform public.coin_give((select winner from public.matches where game_id = p_game), 5, 'win', p_game::text);
        perform public.coin_give((select loser from public.matches where game_id = p_game), 2, 'loss', p_game::text);
      else                                             -- unranked (a later game that day): 1 to each player
        perform public.coin_give((select winner from public.matches where game_id = p_game), 1, 'win', p_game::text);
        perform public.coin_give((select loser from public.matches where game_id = p_game), 1, 'loss', p_game::text);
      end if;
    exception when others then null;                   -- nor a coin problem
    end;
  end if;
  if not public.match_ranked(p_game) then return 'repeat'; end if; -- saved, but not the first game they started that day
  return 'recorded';
end $$;

-- 4. Read-only views the game uses --------------------------------------------
-- The leaderboard runs by the calendar (Dec 18, 2026): `leaderboard` is this year's board and clears on Jan 1,
-- `leaderboard_month` (section 34) is this month's and clears on the 1st. A ranked game belongs to the month and year it
-- ENDED, Central time (the same moment that decides its ranked day). Ties: fewer losses, then whoever reached their win
-- total first (the earlier last win), then the name. board_awards() (section 37) hands out the trophies.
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

-- which deck it is dealt from (section 34). Only challenge() and duel_answer() set it, after checking the challenger owns the deck.
-- game modes (Dec 20, 2026): Hearts are wild came in. 'pick' (Pick 5) is retired and only stays allowed for games saved with it
alter table public.games drop constraint if exists games_teams_check;

alter table public.games drop constraint if exists games_teams_check;

alter table public.games add constraint games_teams_check check (teams in ('random', 'pick', 'pick3', 'wild'));

alter table public.games add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space'));

-- a tournament match dealt from the Christmas deck (the Christmas Tournament, section 10). Set by tourney_ready; players cannot write it.
alter table public.games add column if not exists txmas boolean not null default false;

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
  -- copy of the game that knows it is a tournament match (not ranked; the Christmas Tournament's with Christmas Players in the pool)
  if old.tourney is not null then
    if old.status = 'over' then raise exception 'This tournament match is finished.'; end if;
    if new.state is not null and ((old.txmas and (new.state->>'xmas') is distinct from 'true') or (new.state->'meta'->>'unranked') is distinct from 'true') then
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

drop function if exists public.challenge(uuid, text);

-- before decks (section 34)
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
  if p_teams is null or p_teams not in ('random', 'pick3', 'wild') then raise exception 'Pick a game mode.'; end if;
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
  if (select count(*) from public.games where status = 'challenge' and host = me) >= 5 then
    raise exception 'You have 5 open challenges. Wait for an answer or withdraw one first.';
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
    'p', seats) || case when s->>'deck' = 'space' then '{"deck": "space"}'::jsonb else '{}'::jsonb end;  -- section 34
exception when others then
  return null;
end $$;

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

-- the Players this player has won with (forfeits left out), for Collector
create or replace function public.player_won_with(p_user uuid)
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(distinct t order by t), '{}')
  from public.matches m, jsonb_array_elements_text(m.stats->'p'->(p_user::text)->'team') t
  where m.winner = p_user and m.stats is not null and m.deck = 'classic' and not (m.stats->>'forfeit')::boolean;
$$;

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
      if wr is null then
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

-- player_profile() is defined in section 10, after the trophies table it reads.

-- Hidden features (Dec 20, 2026; the rest is section 36). A feature that is built but not rolled out is closed: only the
-- players in testers can see and use it. Opening it for everyone is one line in the SQL editor:
--   update public.features set open = true where name = 'hosted_tournaments';
-- Add a tester (Table Editor, or): insert into public.testers (user_id) select id from public.profiles where username = 'NAME';
create table if not exists public.features (
  name text primary key,
  open boolean not null default false,
  note text
);

insert into public.features (name, note) values
  ('hosted_tournaments', 'Players host their own tournaments (section 36): the Tournaments tab under Ranks, the host sheet, invites'),
  ('deck_builder', 'Players build their own decks (not built yet)'),
  ('deck_shop', 'Decks sold for coins (not built yet; the Space Bar deck is earned with 10 ranked games)')
on conflict (name) do nothing;

create table if not exists public.testers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now()
);

alter table public.features enable row level security;

alter table public.testers enable row level security;

-- no policies: read through the functions below, changed in the SQL editor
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

-- Player-hosted tournaments (section 36): any ranked player hosts one, with their own entry fee, format, game mode and start date.
--   hosted      true for a player's tournament (false for the house ones, like the Christmas Tournament)
--   format      'double' elimination (the usual) or 'single': one loss and you are out, with a match for third place
--   teams       the game mode of every match: 'random' (Classic), 'pick3' (Pick 3) or 'wild' (Hearts are wild); 'pick' (Pick 5) is retired
--   deck        the deck every match is dealt from: 'classic', or 'space' for the Space Bar (section 34). Whoever enters plays it, owner or not
--   fee         coins to enter (0, or 1, 3, 5 or 10 on a hosted one); held from the moment you join (section 16)
--   visibility  'public' (any ranked player), or private: 'friends', 'foes' or 'both', from the host's friends and foes (section 20)
--   pot         the coins in the pot, fixed when the bracket is drawn (fee x players); paid out by place when it ends
--   cancelled   status 'cancelled': the host called it off, or fewer than 4 had joined when joining closed. Everyone is refunded.
alter table public.tourneys add column if not exists hosted boolean not null default false;

alter table public.tourneys add column if not exists format text not null default 'double';

alter table public.tourneys add column if not exists teams text not null default 'random';

alter table public.tourneys add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space'));

alter table public.tourneys add column if not exists fee int not null default 0;

alter table public.tourneys add column if not exists visibility text not null default 'public';

alter table public.tourneys add column if not exists pot int not null default 0;

alter table public.tourneys add column if not exists cancelled_at timestamptz;

alter table public.tourneys drop constraint if exists tourneys_format_check;

alter table public.tourneys drop constraint if exists tourneys_format_check;

alter table public.tourneys add constraint tourneys_format_check check (format in ('double', 'single'));

alter table public.tourneys drop constraint if exists tourneys_teams_check;

alter table public.tourneys drop constraint if exists tourneys_teams_check;

alter table public.tourneys add constraint tourneys_teams_check check (teams in ('random', 'pick', 'pick3', 'wild'));

alter table public.tourneys drop constraint if exists tourneys_fee_check;

alter table public.tourneys drop constraint if exists tourneys_fee_check;

alter table public.tourneys add constraint tourneys_fee_check check (fee in (0, 1, 3, 5, 10));

alter table public.tourneys drop constraint if exists tourneys_visibility_check;

alter table public.tourneys drop constraint if exists tourneys_visibility_check;

alter table public.tourneys add constraint tourneys_visibility_check check (visibility in ('public', 'friends', 'foes', 'both'));

alter table public.tourneys drop constraint if exists tourneys_status_check;

alter table public.tourneys drop constraint if exists tourneys_status_check;

alter table public.tourneys add constraint tourneys_status_check check (status in ('open', 'live', 'done', 'cancelled'));

create index if not exists tourneys_host on public.tourneys (host) where hosted;

-- no insert/update/delete policies: only tourney_trophies() can hand out a trophy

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
    'decks', (select coalesce(jsonb_agg(d), '[]'::jsonb) from unnest(public.crest_owned(p.id)) d where d like 'deck:%'),  -- the decks on their shelf (section 34)
    'regular', exists (select 1 from public.regulars r where r.id = p.id),                     -- a Tavern Regular (section 19)
    'lore', (select r.lore from public.regulars r where r.id = p.id),
    'wins', coalesce(lb.wins, 0), 'losses', coalesce(lb.losses, 0), 'streak', coalesce(lb.streak, 0),
    'pace', lb.pace,
    'pace25', (select percentile_cont(0.25) within group (order by pace) from lb where pace is not null),
    'pace75', (select percentile_cont(0.75) within group (order by pace) from lb where pace is not null),
    'rank', lb.rank, 'ranked', (select count(*) from lb),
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
                || public.arcade_trophies(p.id),  -- the Trophy Cabinet: tournament and leaderboard trophies are kept, arcade trophies only while held
    'vs', case when auth.uid() is not null and auth.uid() <> p.id then jsonb_build_object(
      'wins', (select count(*) from public.matches x where x.winner = auth.uid() and x.loser = p.id),
      'losses', (select count(*) from public.matches x where x.loser = auth.uid() and x.winner = p.id)) end)
  from public.profiles p left join lb on lb.id = p.id
  where p.id = p_user;
$$;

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
  insert into public.games (code, host, guest, host_name, guest_name, teams, status, waiting_on, tourney, tmatch, txmas, deck)
  select (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
          m.p1, m.p2,
          (select username from public.profiles where id = m.p1), (select username from public.profiles where id = m.p2),
          t.teams, 'active', 2, p_t, p_match, coalesce(t.trophy = 'xmas', false), t.deck   -- the tournament's game mode and deck; Christmas Players only in the Christmas one
  from public.tourneys t where t.id = p_t
  returning id into gid;
  update public.tourney_matches set game = gid, ready_at = now() where tourney = p_t and id = p_match;
end $$;

-- a tournament is over: crown the champion, hand out trophies and prizes, and pay a hosted tournament's pot (section 36)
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
  if t.hosted then perform public.tourney_payout(p_t); end if;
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
  if t.hosted and n < 4 and p_force then perform public.tourney_cancel(p_t); return; end if;  -- a hosted one needs 4 (section 36)
  if n < 2 or (n < t.size and not p_force) then return; end if;
  -- a hosted tournament takes up to 32 and draws the smallest bracket that fits everyone who joined (4, 8, 16 or 32)
  if t.hosted then
    t.size := greatest(4, (2 ^ ceil(log(2::numeric, n::numeric)))::int);
    update public.tourneys set size = t.size, pot = fee * n where id = p_t;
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
  if t.status = 'cancelled' then raise exception 'That tournament was called off.'; end if;
  if t.status <> 'open' then raise exception 'The tournament has already started.'; end if;
  select count(*) into n from public.tourney_entries where tourney = t.id;
  if n >= t.size then raise exception 'The tournament is full.'; end if;
  if t.hosted then perform public.tourney_entry_check(t, me); end if;   -- who may enter, and the entry fee (section 36)
  insert into public.tourney_entries (tourney, user_id, username) values (t.id, me, nm);
  if t.hosted and t.fee > 0 then
    insert into public.coins (user_id, amount, reason, ref) values (me, -t.fee, 'entry', t.id::text || ':' || (extract(epoch from clock_timestamp()) * 1000)::bigint);
  end if;
  if n + 1 >= t.size then perform public.tourney_start(t.id); return 'live'; end if;
  return 'open';
end $$;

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
  if found and t.hosted then perform public.tourney_refund(t.id, auth.uid()); end if;   -- the entry fee comes back (section 36)
end $$;

-- the coins a finished hosted tournament paid, by place: [{ place, id, name, coins }] (the coins table is section 16)
create or replace function public.tourney_payouts(p_t uuid) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  return coalesce((select jsonb_agg(jsonb_build_object('place', split_part(c.ref, ':', 2)::int, 'id', c.user_id, 'name', p.username, 'coins', c.amount)
      order by split_part(c.ref, ':', 2)::int)
    from public.coins c join public.profiles p on p.id = c.user_id where c.reason = 'place' and c.ref like p_t::text || ':%'), '[]'::jsonb);
end $$;

revoke all on function public.tourney_payouts(uuid) from public, anon, authenticated;

-- everything the tournament page shows, in one call
create or replace function public.tourney_state(p_slug text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'id', t.id, 'slug', t.slug, 'name', t.name, 'size', t.size, 'status', t.status, 'match_hours', t.match_hours,
    'daily', t.daily, 'tz', t.tz, 'open_hour', t.open_hour, 'close_hour', t.close_hour, 'day1', coalesce(t.day1, t.start_day), 'start_day', t.start_day,
    'champion', t.champion, 'champion_name', (select username from public.profiles where id = t.champion),
    'started_at', t.started_at, 'ended_at', t.ended_at, 'now', now(), 'trophy', t.trophy, 'prizes', t.prizes,
    'host', t.host, 'host_name', (select username from public.profiles where id = t.host),
    'host_crest', (select crest from public.profiles where id = t.host),
    -- a player's hosted tournament (section 36)
    'hosted', t.hosted, 'format', t.format, 'teams', t.teams, 'deck', t.deck, 'fee', t.fee, 'visibility', t.visibility, 'cap', case when t.hosted then 32 else t.size end,
    'pot', case when t.status = 'open' then t.fee * (select count(*) from public.tourney_entries e where e.tourney = t.id) else t.pot end,
    'cancelled_at', t.cancelled_at,
    'payouts', case when t.hosted and t.status = 'done' then public.tourney_payouts(t.id) end,
    'podium', coalesce((select jsonb_agg(jsonb_build_object('place', y.place, 'id', y.user_id, 'name', p.username) order by y.place)
                        from public.trophies y join public.profiles p on p.id = y.user_id where y.tourney = t.id), '[]'::jsonb),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', e.user_id, 'name', p.username, 'seed', e.seed) order by e.seed nulls last, e.joined_at)
                         from public.tourney_entries e join public.profiles p on p.id = e.user_id where e.tourney = t.id), '[]'::jsonb),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'b', m.bracket, 'r', m.round, 's', m.slot, 'p1', m.p1, 'p2', m.p2,
                           'w', m.winner, 'ff', m.forfeit, 'game', m.game, 'ready', m.ready_at, 'done', m.done_at,
                           'day', m.day, 'opens', m.opens_at, 'due', m.due_at,
                           'turn', g.turn_no, 'on', g.waiting_on) order by m.bracket, m.round, m.slot)
                         from public.tourney_matches m left join public.games g on g.id = m.game where m.tourney = t.id), '[]'::jsonb))
  from public.tourneys t where (t.slug = p_slug or t.id::text = p_slug)   -- by its link name, or by its id (a tournament game knows only that)
    and (not t.hosted or public.feature_ok(auth.uid(), 'hosted_tournaments'));   -- a hidden feature (section 36)
$$;

-- game modes (Dec 20, 2026): Hearts are wild came in. 'pick' (Pick 5) is retired and only stays allowed for games saved with it
alter table public.duels drop constraint if exists duels_teams_check;

alter table public.duels drop constraint if exists duels_teams_check;

alter table public.duels add constraint duels_teams_check check (teams in ('random', 'pick', 'pick3', 'wild'));

alter table public.duels add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space'));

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
      'taker', d.taker, 'taker_name', d.taker_name, 'asked_at', d.asked_at,
      'game', case when me in (d.host, d.taker) then d.game end,
      'block', case when d.game is not null or d.host = me then null
                    when me = any (d.refused) then 'refused'
                    else public.duel_block(d.host, me) end)
    order by d.id desc)
    from public.duels d where d.game is null or me in (d.host, d.taker)), '[]'::jsonb);
end $$;

-- throw down the gauntlet; returns the duel's id
drop function if exists public.duel_throw(text);

-- before decks (section 34)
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
  if p_teams is null or p_teams not in ('random', 'pick3', 'wild') then raise exception 'Pick a game mode.'; end if;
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
  if d.created_at < now() - interval '15 minutes' then raise exception 'Your gauntlet came down before you answered.'; end if;
  perform public.games_pair_lock(me, d.taker);
  why := public.duel_block(me, d.taker);
  if why = 'busy' then                                  -- they became busy after asking: the challenger can still say no
    raise exception 'You and % already have a game going.', d.taker_name;
  end if;
  insert into public.games (code, host, guest, host_name, guest_name, teams, status, chal, deck)
  values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
          me, d.taker, d.host_name, d.taker_name, d.teams, 'active', true, d.deck)
  returning id into gid;
  update public.duels set game = gid where id = p_id;
  -- both players are seated now: any other gauntlet either of them was waiting on is let go
  update public.duels set taker = null, taker_name = null, asked_at = null where taker in (me, d.taker) and game is null;
  return gid;
end $$;

create table if not exists public.shop_items (
  id text primary key check (id ~ '^(paint|shape|pattern|symbol|deck|table):[a-z]+$'),   -- deck: section 34; table: a background, section 51
  price int check (price is null or price between 0 and 10000), -- 0: everyone has it; null: not sold (a badge symbol)
  badge text,                                   -- a symbol that comes with this badge (any tier) instead of coins
  sort int not null default 0
);

-- the signed-in player's purse: coins, the pieces they own, the shop's price list, and their latest coin lines
create or replace function public.my_wallet() returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'coins', public.coin_balance(auth.uid()),
    'owned', to_jsonb(public.crest_owned(auth.uid())),
    'features', (select jsonb_object_agg(f.name, public.feature_ok(auth.uid(), f.name)) from public.features f),  -- hidden features this player may use
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'price', price, 'badge', badge) order by sort, id) from public.shop_items), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('amount', amount, 'reason', reason, 'ref', ref, 'at', created_at) order by created_at desc)
                     from (select * from public.coins where user_id = auth.uid() order by created_at desc, id desc limit 20) c), '[]'::jsonb)) end
$$;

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

alter table public.beers drop constraint if exists beers_beer_check;

-- was the first five only
alter table public.beers add constraint beers_beer_check check (public.beer_names() ? beer or public.space_drinks() ? beer or public.cocoa_names() ? beer);

alter table public.profiles drop constraint if exists profiles_fav_beer_check;

alter table public.profiles add constraint profiles_fav_beer_check check (fav_beer is null or public.beer_names() ? fav_beer or public.space_drinks() ? fav_beer);

-- score: section 26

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
  names jsonb := public.beer_names() || public.space_drinks();
  hot boolean := public.cocoa_time();
  mug text;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'The barkeep won''t serve you.'; end if;
  if p_beer is null or not (names ? p_beer or public.cocoa_names() ? p_beer) then raise exception 'The barkeep has no such beer.'; end if;
  if public.space_drinks() ? p_beer and not 'table:space' = any (public.crest_owned(me)) then
    raise exception 'That one is only poured at the Space Bar. Unlock the Space Bar background to order it.';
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
  mug := case when hot then '🎄' else '🍺' end;
  select username into for_nm from public.profiles where id = p_for;
  if for_nm is null then raise exception 'That player is no longer here.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0));     -- one purchase at a time per buyer
  perform pg_advisory_xact_lock(hashtextextended('beers:' || p_for::text, 0));  -- and one pour at a time per drinker
  select count(*) into held from public.beers where holder = p_for and created_at > now() - interval '30 minutes';
  if held >= 2 then
    raise exception '%', case when p_for = me then 'Both hands are full. Finish one first.' else for_nm || '''s hands are full. Try again when they finish one.' end;
  end if;
  if public.coin_balance(me) < 1 then raise exception 'Not enough coins. Play a ranked game to earn more.'; end if;
  insert into public.beers (holder, beer, bought_by) values (p_for, p_beer, me) returning id into bid;
  insert into public.coins (user_id, amount, reason, ref) values (me, -1, 'beer', bid::text);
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

-- every email due at p_now that has not been sent
create or replace function public.tourney_mail_due(p_now timestamptz default now())
returns table (tourney uuid, user_id uuid, kind text, ref text, data jsonb)
language sql stable security definer set search_path = public
as $$
  with t as (
    select x.*, (p_now at time zone x.tz)::date as today, extract(hour from p_now at time zone x.tz)::int as hr
    from public.tourneys x where x.daily and x.day1 is not null and x.status in ('live', 'done') and not x.hosted   -- hosted ones: section 36
  ), open as (select * from t where hr >= open_hour and hr < 21),
  mine as (   -- each player's match today, if it can be played now
    select m.tourney, u.id as user_id, m.id, m.bracket, m.round, m.game, u.id = m.p1 as first,
      (select username from public.profiles where id = case when u.id = m.p1 then m.p2 else m.p1 end) as foe
    from public.tourney_matches m cross join lateral (values (m.p1), (m.p2)) u(id)
    where m.p1 is not null and m.p2 is not null and m.winner is null and m.game is not null and m.opens_at <= p_now and m.due_at > p_now
  ), due as (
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
  select d.tourney, d.user_id, d.kind, d.ref, d.data || jsonb_build_object('name', p.username, 'title', x.name, 'day1', x.day1, 'close', x.close_hour)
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
        'phase', g.state->'phase', 'turn', g.state->'turn', 'turnNo', g.state->'turnNo', 'xmas', g.state->'xmas',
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
    where t.daily and t.day1 is not null and m.day is not null and not t.hosted   -- a hosted tournament gets one line when posted and one when won (section 36)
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

-- the drink as it is poured today: in the holiday season a draught comes as a holiday drink, and the other way round after it
create or replace function public.round_drink(p_beer text) returns text
language sql stable security definer set search_path = public
as $$
  select case when names ? p_beer then p_beer else (select k from jsonb_object_keys(names) k where not public.space_drinks() ? k order by md5(k || p_beer) limit 1) end
  from (select case when public.cocoa_time() then public.cocoa_names() else public.beer_names() end || public.space_drinks() as names) x;
$$;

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
  if p_beer is null or not (public.beer_names() ? p_beer or public.cocoa_names() ? p_beer or public.space_drinks() ? p_beer) then raise exception 'The barkeep has no such beer.'; end if;
  if public.space_drinks() ? p_beer and not 'table:space' = any (public.crest_owned(me)) then
    raise exception 'That one is only poured at the Space Bar. Unlock the Space Bar background to order it.';
  end if;
  if coalesce(p_tab, 0) <> 0 and p_tab not between 2 and 50 then raise exception 'A tab runs from 2 to 50 drinks.'; end if;
  drink := public.round_drink(p_beer);
  most := case when coalesce(p_tab, 0) > 0 then p_tab else least(greatest(coalesce(p_max, 0), 0), 50) end;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0));
  have := public.coin_balance(me);
  if have < most then raise exception 'That is % coins, and you have %.', most, have; end if;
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

-- =====================================================================================================
-- 34. Decks (Dec 14): a second deck of Players, the Space Bar. A gift to everyone who played the 2026 Christmas Tournament (section 51), 20 coins for anyone else.
--   Owning: a row for 'deck:space' in crest_items (section 16), bought with shop_buy() or given.
--   Dealing: only its owner, and only as the challenger: a challenge (section 8) or a gauntlet (section 15) carries the deck
--     on `deck`, and both players play it. Every other game is dealt the Classic deck. From December 16 through 25 every
--     game is dealt the Christmas deck instead (SEASON in data.js).
--   Guarding: players can't write games.deck, and games_touch (section 7) refuses a saved game whose cards and deck disagree.
--   Results: a Space Bar game counts on the leaderboard and pays coins like any other (matches.deck = 'space'), but earns
--     none of the 52 Classic badges and doesn't count toward them. It has 52 of its own: section 35.
-- The columns and the function changes are in the sections above; this section is the rest.
-- =====================================================================================================
alter table public.shop_items drop constraint if exists shop_items_id_check;

alter table public.shop_items drop constraint if exists shop_items_id_check;

alter table public.shop_items add constraint shop_items_id_check check (id ~ '^(paint|shape|pattern|symbol|deck|table):[a-z]+$');

insert into public.shop_items (id, price, badge, sort) values ('deck:space', 20, null, 100) on conflict (id) do nothing;

-- may this player deal that deck? Says why not.
create or replace function public.deck_check(p_user uuid, p_deck text) returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if p_deck is null or p_deck not in ('classic', 'space') then raise exception 'Pick a deck.'; end if;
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

alter table public.coins drop constraint if exists coins_reason_check;

alter table public.coins add constraint coins_reason_check check (reason in ('win', 'loss', 'host', 'place', 'buy', 'gift', 'beer', 'arcade', 'entry', 'refund'));

create or replace function public.ranked_games(p_user uuid) returns int
language sql stable security definer set search_path = public
as $$ select count(*)::int from public.matches m where m.ranked and p_user in (m.winner, m.loser) $$;

revoke all on function public.ranked_games(uuid) from public, anon, authenticated;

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

-- every check for joining a hosted tournament, with the reason when not. The fee itself is taken by tourney_join.
create or replace function public.tourney_entry_check(t public.tourneys, p_user uuid) returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.feature_ok(p_user, 'hosted_tournaments') then raise exception 'That tournament is not here.'; end if;
  if not public.tourney_allowed(t, p_user) then
    raise exception '%', case t.visibility when 'foes' then 'This tournament is only for the host''s foes.' when 'both' then 'This tournament is only for the host''s friends and foes.' else 'This tournament is only for the host''s friends.' end;
  end if;
  if public.ranked_games(p_user) < 1 then raise exception 'Play a ranked game first. Then thou art ready for a tournament.'; end if;
  if (select count(*) from public.tourney_entries e join public.tourneys x on x.id = e.tourney
      where e.user_id = p_user and x.hosted and x.status in ('open', 'live') and x.id <> t.id) >= 2 then
    raise exception 'You are already in 2 tournaments. Finish one first.';
  end if;
  if public.coin_balance(p_user) < t.fee then raise exception 'Entry is % coins, and you have %.', t.fee, public.coin_balance(p_user); end if;
end $$;

revoke all on function public.tourney_entry_check(public.tourneys, uuid) from public, anon, authenticated;

-- give back every entry fee p_user paid for p_t that has not been given back yet (one refund row per entry row)
create or replace function public.tourney_refund(p_t uuid, p_user uuid) returns void
language sql security definer set search_path = public
as $$
  insert into public.coins (user_id, amount, reason, ref)
  select c.user_id, -c.amount, 'refund', c.ref from public.coins c
  where c.reason = 'entry' and c.user_id = p_user and c.ref like p_t::text || ':%'
  on conflict do nothing;
$$;

revoke all on function public.tourney_refund(uuid, uuid) from public, anon, authenticated;

-- call a hosted tournament off before it starts: everyone who joined gets their fee back
create or replace function public.tourney_cancel(p_t uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare x record;
begin
  update public.tourneys set status = 'cancelled', cancelled_at = now() where id = p_t and status = 'open' and hosted;
  if not found then return; end if;
  for x in select user_id from public.tourney_entries where tourney = p_t loop perform public.tourney_refund(p_t, x.user_id); end loop;
end $$;

revoke all on function public.tourney_cancel(uuid) from public, anon, authenticated;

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

-- how many places a pot pays, and each one's share in percent
create or replace function public.tourney_split(p_players int) returns int[]
language sql immutable set search_path = public
as $$ select case when p_players <= 5 then array[100] when p_players <= 10 then array[70, 30] when p_players <= 15 then array[50, 30, 20] else array[40, 30, 20, 10] end $$;

grant execute on function public.tourney_split(int) to anon, authenticated;

-- pay a finished hosted tournament's pot by place. Safe to run again (one 'place' row per place).
create or replace function public.tourney_payout(p_t uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  t public.tourneys; who uuid[]; sh int[]; n int; amt int[]; i int; given int := 0; first int;
begin
  select * into t from public.tourneys where id = p_t;
  if not found or not t.hosted or t.status <> 'done' then return; end if;
  n := (select count(*) from public.tourney_entries where tourney = p_t);
  who := public.tourney_places(p_t); sh := public.tourney_split(n); amt := array[]::int[];
  for i in 1..array_length(sh, 1) loop
    amt := amt || case when who[i] is null then 0 else (t.pot * sh[i] / 100) end;
    given := given + amt[i];
  end loop;
  first := amt[1] + (t.pot - given);                     -- the odd coins, and any place nobody holds, go to 1st
  for i in 1..array_length(sh, 1) loop
    perform public.coin_give(who[i], case when i = 1 then first else amt[i] end, 'place', p_t::text || ':' || i);
  end loop;
  if public.feature_open('hosted_tournaments') and t.visibility = 'public' then   -- the Tavern hears who won (not while the feature is hidden)
    begin
      insert into public.tavern (kind, name, data) values ('keeper', 'Tavern Keeper', jsonb_build_object('hosted', 'done', 'name', t.name, 'slug', t.slug,
        'champion', (select jsonb_build_object('id', id, 'name', username) from public.profiles where id = t.champion),
        'payouts', coalesce((select jsonb_agg(jsonb_build_object('place', split_part(c.ref, ':', 2)::int, 'id', c.user_id, 'name', p.username, 'coins', c.amount) order by split_part(c.ref, ':', 2)::int)
          from public.coins c join public.profiles p on p.id = c.user_id where c.reason = 'place' and c.ref like p_t::text || ':%'), '[]'::jsonb)));
    exception when others then null; end;
  end if;
end $$;

revoke all on function public.tourney_payout(uuid) from public, anon, authenticated;

-- host one. Returns its slug. p_enter: the host joins it right away (and pays the fee).
drop function if exists public.tourney_host(text, text, text, int, date, text, boolean);

-- before it knew decks
drop function if exists public.tourney_host(text, text, text, int, date, text, boolean, text);

create or replace function public.tourney_host(p_name text, p_teams text, p_format text, p_fee int, p_start date, p_visibility text, p_enter boolean default true, p_deck text default 'classic')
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
  if p_teams not in ('random', 'pick3', 'wild') then raise exception 'Pick a game mode.'; end if;
  perform public.deck_check(me, p_deck); -- the host has to own the deck
  if p_format not in ('double', 'single') then raise exception 'Pick single or double elimination.'; end if;
  if p_fee not in (1, 3, 5, 10) then raise exception 'The entry is 1, 3, 5 or 10 coins.'; end if;
  if p_visibility not in ('public', 'friends', 'foes', 'both') then raise exception 'Pick who may enter.'; end if;
  if p_start is null or p_start < today + 2 or p_start > today + 30 then raise exception 'The start date must be 2 to 30 days from today.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('host:' || me::text, 0));
  if exists (select 1 from public.tourneys where host = me and hosted and status in ('open', 'live')) then
    raise exception 'You are already hosting a tournament. One at a time.';
  end if;
  sl := 'h-' || substr(md5(gen_random_uuid()::text), 1, 8);
  insert into public.tourneys (slug, name, size, match_hours, daily, tz, open_hour, close_hour, start_day, host, hosted, format, teams, fee, visibility, deck)
  values (sl, nm, 32, 24, true, 'America/Chicago', 8, 22, p_start, me, true, p_format, p_teams, p_fee, p_visibility, p_deck)
  returning id into tid;
  insert into public.tourney_seen (user_id, tourney, seen_at) values (me, tid, now()) on conflict do nothing;
  if p_enter then perform public.tourney_join(sl); end if;
  if public.feature_open('hosted_tournaments') and p_visibility = 'public' then   -- the Tavern hears of it (not while the feature is hidden)
    begin
      insert into public.tavern (kind, name, data) values ('keeper', 'Tavern Keeper', jsonb_build_object('hosted', 'new', 'name', nm, 'slug', sl,
        'host', (select jsonb_build_object('id', id, 'name', username) from public.profiles where id = me),
        'teams', p_teams, 'deck', p_deck, 'format', p_format, 'fee', p_fee, 'start', p_start));
    exception when others then null; end;
  end if;
  return sl;
end $$;

revoke all on function public.tourney_host(text, text, text, int, date, text, boolean, text) from public, anon;

grant execute on function public.tourney_host(text, text, text, int, date, text, boolean, text) to authenticated;

-- the host calls it off before it starts
create or replace function public.tourney_host_cancel(p_slug text) returns void
language plpgsql security definer set search_path = public
as $$
declare t public.tourneys;
begin
  select * into t from public.tourneys where slug = p_slug for update;
  if not found or t.host is distinct from auth.uid() or not t.hosted then raise exception 'Only the host can call it off.'; end if;
  if t.status <> 'open' then raise exception 'It has already started, so it can no longer be called off.'; end if;
  perform public.tourney_cancel(t.id);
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
        'fee', t.fee, 'visibility', t.visibility, 'start_day', t.start_day, 'day1', t.day1, 'size', t.size, 'cap', 32,
        'host', t.host, 'host_name', h.username, 'host_crest', h.crest, 'created_at', t.created_at, 'ended_at', t.ended_at,
        'players', (select count(*) from public.tourney_entries e where e.tourney = t.id),
        'pot', case when t.status = 'open' then t.fee * (select count(*) from public.tourney_entries e where e.tourney = t.id) else t.pot end,
        'champion_name', (select username from public.profiles where id = t.champion),
        'joined', exists (select 1 from public.tourney_entries e where e.tourney = t.id and e.user_id = auth.uid()),
        'mine', t.host = auth.uid(),
        'invited', t.visibility <> 'public' and t.host <> auth.uid(),
        'can', t.status = 'open' and public.tourney_allowed(t, auth.uid()),
        'seen', s.seen_at is not null, 'dismissed', s.dismissed_at is not null,
        'won', (select c.amount from public.coins c where c.reason = 'place' and c.user_id = auth.uid() and c.ref like t.id::text || ':%' limit 1),
        'next', (select jsonb_build_object('id', m.id, 'game', m.game, 'opens', m.opens_at, 'due', m.due_at, 'day', m.day) from public.tourney_matches m
                 where m.tourney = t.id and m.winner is null and m.done_at is null and auth.uid() in (m.p1, m.p2) order by m.day limit 1)) as j
    from public.tourneys t
    left join public.profiles h on h.id = t.host
    left join public.tourney_seen s on s.tourney = t.id and s.user_id = auth.uid()
    where t.hosted and auth.uid() is not null and public.feature_ok(auth.uid(), 'hosted_tournaments')
      and (t.status in ('open', 'live') or coalesce(t.ended_at, t.cancelled_at) > now() - interval '30 days')
      and (t.visibility = 'public' or t.host = auth.uid() or public.tourney_allowed(t, auth.uid())
           or exists (select 1 from public.tourney_entries e where e.tourney = t.id and e.user_id = auth.uid()))
  ) x
$$;

revoke all on function public.tourney_list() from public, anon;

grant execute on function public.tourney_list() to authenticated;

-- mark tournaments seen (the Tournaments tab was opened) or dismissed (the X on a Games tab tile)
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
  kind text not null check (kind in ('invite', 'eve', 'match', 'remind', 'host', 'paid', 'refund')),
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
    from public.tourneys x where x.hosted and (x.status in ('open', 'live') or p_now - coalesce(x.ended_at, x.cancelled_at) < interval '2 days')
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
    select t.id, t.host, 'host', '', true, jsonb_build_object('players', (select count(*) from public.tourney_entries c where c.tourney = t.id), 'size', t.size, 'pot', t.pot)
    from t where t.status in ('live', 'done') and t.host is not null and t.hr between 8 and 20 and p_now - t.started_at < interval '1 day'
    union all
    -- paid: coins won
    select t.id, c.user_id, 'paid', '', true, jsonb_build_object('coins', c.amount, 'place', split_part(c.ref, ':', 2)::int)
    from t join public.coins c on c.reason = 'place' and c.ref like t.id::text || ':%'
    where t.status = 'done' and t.hr between 8 and 20
    union all
    -- refund: called off
    select t.id, e.user_id, 'refund', '', false, jsonb_build_object('fee', t.fee, 'players', (select count(*) from public.tourney_entries c where c.tourney = t.id))
    from t join public.tourney_entries e on e.tourney = t.id
    where t.status = 'cancelled' and t.hr between 8 and 20
  )
  select d.tourney, d.user_id, d.kind, d.ref, p.emails, d.push,
    d.data || jsonb_build_object('name', p.username, 'title', x.name, 'slug', x.slug, 'start', x.start_day, 'fee', x.fee, 'teams', x.teams, 'deck', x.deck, 'format', x.format)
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

-- tournament games made before games.txmas existed were all the Christmas Tournament's
update public.games set txmas = true where not txmas and tourney in (select id from public.tourneys where trophy = 'xmas');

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

-- 50. The notice box: what each player has unwrapped and read (Dec 22, 2026) --------------------------------------------
-- One row per gift: 'deck:space', a background ('item:table:...'), a trophy ('cup:...', 'board:...', 'arcade:...') or a piece of news ('news:...'). place is the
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

drop policy if exists "your own gifts" on public.gifts_seen;

create policy "your own gifts" on public.gifts_seen for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.gifts_seen from anon, authenticated;

grant select, insert, update on public.gifts_seen to authenticated;

-- 51. Themes, and the Christmas Tournament's thank-you gifts (Dec 22, 2026) ----------------------------------------------
-- A theme is a shop item, 'table:<id>' (SPACE_FELTS in app.js), bought with coins like a crest piece (shop_buy) or given. The plain
-- felts are everyone's and are not listed. Change a price in shop_items: running this file again leaves prices alone.
-- To give an item away: insert into public.crest_items (user_id, item, how) values ('<player>', 'table:space', 'gift') on conflict do nothing;
-- it waits in that player's notice box as a present. The Space Bar's drinks come with 'table:space' (buy_beer, buy_round).
insert into public.shop_items (id, price, badge, sort) values ('table:space', 40, null, 111) on conflict (id) do update set sort = excluded.sort;

-- everyone who entered the 2026 Christmas Tournament is given the Sci-fi deck and the Space Bar theme (Ruston: tournament players only)
insert into public.crest_items (user_id, item, how)
  select e.user_id, i.item, 'gift' from public.tourney_entries e join public.tourneys t on t.id = e.tourney and t.slug = 'xmas-2026'
  cross join (values ('deck:space'), ('table:space')) i(item)
on conflict do nothing;
