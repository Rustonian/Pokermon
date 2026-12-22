-- The database update for minted cards and the Motley Deck (the motley-deck branch, planned for January 2027): everything in schema.sql
-- that the after-Christmas release doesn't have. Made by tools/schema-diff.py origin/space-bar-deck. NOT applied yet. Run it before
-- the site update goes out (it is safe to run again).

alter table public.matches add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space', 'motley'));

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

alter table public.games add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space', 'motley'));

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
  -- the Motley Deck (section 40): dealt only by a copy of the game that knows it, and every minted card in the game has to be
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
    if s->>'deck' = 'space' and jsonb_typeof(x->'b') = 'array' then  -- the Space Bar's badges earned in this game (section 35)
      seats := jsonb_set(seats, array[k::text, 'b'], (select coalesce(jsonb_agg(distinct t order by t), '[]'::jsonb) from jsonb_array_elements_text(x->'b') t where t = any (public.space_badges())));
    end if;
  end loop;
  return jsonb_build_object('v', 1,
    'mode', case when s->>'mode' in ('random', 'pick', 'pick3', 'wild') then s->>'mode' else 'random' end,
    'forfeit', coalesce((s->>'forfeit')::boolean, false),
    'roster', (select coalesce(jsonb_agg(left(t, 40) order by t), '[]'::jsonb) from jsonb_array_elements_text(s->'roster') t),
    'p', seats) || case when s->>'deck' in ('space', 'motley') then jsonb_build_object('deck', s->>'deck') else '{}'::jsonb end;  -- sections 34 and 40
exception when others then
  return null;
end $$;

alter table public.duels add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space', 'motley'));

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
  where m.ranked and m.deck <> 'motley' and not coalesce((m.stats->>'forfeit')::boolean, false)  -- a Motley Deck game (section 40) mixes the decks, so it ranks nobody
  group by c.card
$$;

-- may this player deal that deck? Says why not.
create or replace function public.deck_check(p_user uuid, p_deck text) returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if p_deck is null or p_deck not in ('classic', 'space', 'motley') then raise exception 'Pick a deck.'; end if;
  if p_deck = 'motley' and not public.motley_owned(p_user) then raise exception 'Mint a card to unlock the Motley Deck.'; end if;  -- section 40
  if p_deck = 'space' and not 'deck:space' = any (public.crest_owned(p_user)) then
    raise exception 'You don''t own the Space Bar deck yet.';
  end if;
end $$;

-- 40. Minted cards and the Motley Deck (Dec 22, 2026) --------------------------------------------------------------
-- A HIDDEN feature: only testers can use it until  update public.features set open = true where name = 'card_minting';
-- A minted card is a Player a player made. minted_cards is the card (who made it, which version is in play, whether it is live);
-- minted_versions is what each version says. A version never changes, and none is ever deleted: a game under way keeps the version it
-- was dealt (its own copy, in state.cards), and games_touch (section 7) checks that copy against the row here.
--   Put a card in the deck, or a new version of one:  select public.card_publish(maker, card, definition);   (card: null for a new one)
--   Take a card out of the deck:  update public.minted_cards set live = false where id = 12;   (games already dealt play on)
-- card_publish is what the approval page will call; nobody can call it from a browser. The definition is the same shape as a Player in
-- data.js, without the id. cleanCard in engine.js is the full check on what a card may say; the one here keeps markup and nonsense out.
-- The Motley Deck: every Classic, Space Bar and live minted card. It unlocks with a player's first approved card and stays
-- unlocked. A game counts on the leaderboard and pays coins like any other, but earns no badges (matches.deck = 'motley'), and stays
-- out of the card rankings (section 18), which are each deck's own.
insert into public.features (name, note) values ('card_minting', 'Players mint their own cards, and the Motley Deck (section 40)') on conflict (name) do nothing;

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

alter table public.minted_versions enable row level security;

-- no policies: read and written through the functions below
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
    update public.minted_cards set rev = rev + 1, live = true, updated_at = now() where id = p_card returning * into c;
    if not found then raise exception 'No such card.'; end if;
  end if;
  select username into nm from public.profiles where id = c.maker;
  k := 'm' || c.id || 'r' || c.rev;
  insert into public.minted_versions (cid, card, def) values (k, c.id, d || jsonb_build_object('id', k) || case when nm is null then '{}'::jsonb else jsonb_build_object('by', nm) end);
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

-- may this player deal the Motley Deck? They may use minting, and a card of theirs has been approved (even if it was pulled since)
create or replace function public.motley_owned(p_user uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select public.feature_ok(p_user, 'card_minting') and exists (select 1 from public.minted_cards c where c.maker = p_user) $$;

revoke all on function public.motley_owned(uuid) from public, anon, authenticated;

-- a saved Motley Deck game: its draw, its minted cards and its Players agree with each other and with minted_versions, and in one and
-- the same game (state.meta.gid) nobody's Players change once they are on the table
create or replace function public.motley_state_ok(p_new jsonb, p_old jsonb) returns boolean
language plpgsql stable security definer set search_path = public
as $$
begin
  if jsonb_typeof(p_new->'pool') is distinct from 'array' or jsonb_array_length(p_new->'pool') > 60 or jsonb_typeof(p_new->'cards') is distinct from 'object' then return false; end if;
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

grant execute on function public.motley_state_ok(jsonb, jsonb) to authenticated, service_role;

-- games_touch runs as the player who saves
-- the deck column takes the new deck (the checks in sections 3, 7 and 15 only apply to a fresh database)
alter table public.matches drop constraint if exists matches_deck_check;

alter table public.matches drop constraint if exists matches_deck_check;

alter table public.matches add constraint matches_deck_check check (deck in ('classic', 'space', 'motley'));

alter table public.games drop constraint if exists games_deck_check;

alter table public.games drop constraint if exists games_deck_check;

alter table public.games add constraint games_deck_check check (deck in ('classic', 'space', 'motley'));

alter table public.duels drop constraint if exists duels_deck_check;

alter table public.duels drop constraint if exists duels_deck_check;

alter table public.duels add constraint duels_deck_check check (deck in ('classic', 'space', 'motley'));
