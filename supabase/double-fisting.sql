-- Database update for the Double Fisting badge (it takes the place of Cleared the Bar). Run it on top of summer-tournament.sql, before the site goes out.
-- Made by: python3 tools/schema-diff.py origin/release-jan-3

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
