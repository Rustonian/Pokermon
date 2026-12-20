-- Motley52: the Space Bar deck, with its badges and drinks (sections 17, 27 and 28 of schema.sql). Built from schema.sql; run once.

alter table public.matches add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space'));

alter table public.games add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space'));

alter table public.duels add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space'));

alter table public.shop_items drop constraint if exists shop_items_id_check;
alter table public.shop_items add constraint shop_items_id_check check (id ~ '^(paint|shape|pattern|symbol|deck):[a-z]+$');
insert into public.shop_items (id, price, badge, sort) values ('deck:space', 20, null, 100) on conflict (id) do nothing;

-- may this player deal that deck? Says why not.
create or replace function public.deck_check(p_user uuid, p_deck text) returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if p_deck is null or p_deck not in ('classic', 'space') then raise exception 'Pick a deck.'; end if;
  if p_deck = 'space' and not 'deck:space' = any (public.crest_owned(p_user)) then
    raise exception 'You don''t own the Space Bar deck yet.';
  end if;
end $$;
revoke all on function public.deck_check(uuid, text) from public, anon, authenticated;

drop function if exists public.challenge(uuid, text);
drop function if exists public.duel_throw(text);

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
alter table public.beers add constraint beers_beer_check check (public.beer_names() ? beer or public.space_drinks() ? beer);

alter table public.profiles drop constraint if exists profiles_fav_beer_check;
alter table public.profiles add constraint profiles_fav_beer_check check (fav_beer is null or public.beer_names() ? fav_beer or public.space_drinks() ? fav_beer);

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
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'The barkeep won''t serve you.'; end if;
  if p_beer is null or not names ? p_beer then raise exception 'The barkeep has no such beer.'; end if;
  if public.space_drinks() ? p_beer and not 'deck:space' = any (public.crest_owned(me)) then
    raise exception 'That one is only poured at the Space Bar. You need the Space Bar deck to order it.';
  end if;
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
        case when p_for = me then '🍺 ordered ' else '🍺 bought ' || for_nm || ' ' end || case when (names->>p_beer) ~* '^[aeiou]' then 'an ' else 'a ' end || (names->>p_beer) || case when held = 1 then ', now double fisting' else '' end,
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
  -- copy of the game that knows it is a tournament match (Christmas Players in the pool, not ranked)
  if old.tourney is not null then
    if old.status = 'over' then raise exception 'This tournament match is finished.'; end if;
    if new.state is not null and ((new.state->>'xmas') is distinct from 'true' or (new.state->'meta'->>'unranked') is distinct from 'true') then
      raise exception 'Reload the page to play this tournament match.';
    end if;
    -- a daily tournament match (section 10) plays from 8 AM to midnight on its own day; the sweep closes it after
    if coalesce(current_setting('motley.sweep', true), '') <> '1' then
      if exists (select 1 from public.tourney_matches m where m.tourney = old.tourney and m.id = old.tmatch and m.opens_at > now()) then
        raise exception 'This tournament match starts at 8 AM on its day.';
      end if;
      if exists (select 1 from public.tourney_matches m where m.tourney = old.tourney and m.id = old.tmatch and m.due_at < now()) then
        raise exception 'This tournament match ended at midnight. Reload to see the result.';
      end if;
    end if;
  end if;
  -- the Space Bar deck (section 34): a game is dealt from it only when its challenger picked it, and only by a copy of the
  -- game that knows its cards (an old copy would deal or save Classic Players). While Christmas is on, it is dealt the Christmas deck.
  if new.state is not null then
    if new.deck = 'space' and (new.state->>'space') is distinct from 'true' and (new.state->>'xmas') is distinct from 'true' then
      raise exception 'Reload the page to play the Space Bar deck.';
    end if;
    if (new.state->>'space') = 'true' and (new.deck <> 'space' or exists (
        select 1 from jsonb_array_elements(new.state->'players') pl, jsonb_each(pl->'chars') c where c.value->>'cid' not like 'sb\_%')) then
      raise exception 'Reload the page to play this game.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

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
  if p_teams is null or p_teams not in ('random', 'pick', 'pick3') then raise exception 'Pick a game mode.'; end if;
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
    if s->>'deck' = 'space' and jsonb_typeof(x->'b') = 'array' then  -- the Space Bar's badges earned in this game (section 35)
      seats := jsonb_set(seats, array[k::text, 'b'], (select coalesce(jsonb_agg(distinct t order by t), '[]'::jsonb) from jsonb_array_elements_text(x->'b') t where t = any (public.space_badges())));
    end if;
  end loop;
  return jsonb_build_object('v', 1,
    'mode', case when s->>'mode' in ('random', 'pick', 'pick3') then s->>'mode' else 'random' end,
    'forfeit', coalesce((s->>'forfeit')::boolean, false),
    'roster', (select coalesce(jsonb_agg(left(t, 40) order by t), '[]'::jsonb) from jsonb_array_elements_text(s->'roster') t),
    'p', seats) || case when s->>'deck' = 'space' then '{"deck": "space"}'::jsonb else '{}'::jsonb end;  -- section 34
exception when others then
  return null;
end $$;
revoke all on function public.match_stats_clean(jsonb, uuid, uuid) from public, anon, authenticated;

create or replace function public.player_knockouts(p_user uuid)
returns int
language sql stable security definer set search_path = public
as $$
  select coalesce(sum(((m.stats->'p'->((case when m.winner = p_user then m.loser else m.winner end)::text))->>'lost')::int), 0)::int
  from public.matches m where p_user in (m.winner, m.loser) and m.stats is not null and m.deck = 'classic';
$$;
revoke all on function public.player_knockouts(uuid) from public, anon, authenticated;

create or replace function public.player_won_with(p_user uuid)
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(distinct t order by t), '{}')
  from public.matches m, jsonb_array_elements_text(m.stats->'p'->(p_user::text)->'team') t
  where m.winner = p_user and m.stats is not null and m.deck = 'classic' and not (m.stats->>'forfeit')::boolean;
$$;
revoke all on function public.player_won_with(uuid) from public, anon, authenticated;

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

create or replace function public.player_profile(p_user uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with lb as (
    select id, wins, losses, streak, pace, row_number() over (order by wins desc, losses asc, username asc) as rank from public.leaderboard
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
                || public.arcade_trophies(p.id),  -- the Trophy Cabinet: tournament trophies are kept, arcade trophies only while held
    'vs', case when auth.uid() is not null and auth.uid() <> p.id then jsonb_build_object(
      'wins', (select count(*) from public.matches x where x.winner = auth.uid() and x.loser = p.id),
      'losses', (select count(*) from public.matches x where x.loser = auth.uid() and x.winner = p.id)) end)
  from public.profiles p left join lb on lb.id = p.id
  where p.id = p_user;
$$;
revoke all on function public.player_profile(uuid) from public;
grant execute on function public.player_profile(uuid) to anon, authenticated;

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
revoke all on function public.duel_board() from public, anon;
grant execute on function public.duel_board() to authenticated;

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
  if p_teams is null or p_teams not in ('random', 'pick', 'pick3') then raise exception 'Pick a game mode.'; end if;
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
revoke all on function public.duel_answer(bigint, boolean) from public, anon;
grant execute on function public.duel_answer(bigint, boolean) to authenticated;

create or replace function public.card_rankings() returns table (card text, games int, wins int)
language sql stable security definer set search_path = public
as $$
  select c.card, count(*)::int, count(*) filter (where s.key = m.winner::text)::int
  from public.matches m
  cross join lateral jsonb_each(case when jsonb_typeof(m.stats->'p') = 'object' then m.stats->'p' else '{}'::jsonb end) s
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(s.value->'team') = 'array' then s.value->'team' else '[]'::jsonb end) c(card)
  where m.ranked and not coalesce((m.stats->>'forfeit')::boolean, false)
  group by c.card
$$;
revoke all on function public.card_rankings() from public;
grant execute on function public.card_rankings() to anon, authenticated;
