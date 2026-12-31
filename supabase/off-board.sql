-- Off the board (Dec 31, 2026). Ruston takes himself off the leaderboard as of 2027: he sees where he would stand, nobody
-- else does, and he holds no official rank. Everything here is also in schema.sql (sections 4, 9, 10, 12 and 37), made
-- with tools/schema-diff.py. Safe to run twice. Run it before the site that goes with it; the older site works with it too.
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

-- player_profile() reads crest_owned(), which comes later in this file (section 16)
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


-- Ruston's own account, from the first moment of 2027, Central time. 2026's board and its trophies are untouched.
insert into public.board_out (user_id, since)
  select id, timestamptz '2027-01-01 00:00:00-06' from public.profiles where username = 'Ruswood'
  on conflict (user_id) do nothing;
