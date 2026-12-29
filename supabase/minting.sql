-- Minting, the Motley Deck, the AI check, cards made from a player's words and the icon maker (section 54 of schema.sql, build 385). Run after double-fisting.sql.
-- Made with: python3 tools/schema-diff.py origin/release-jan-3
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
  -- copy of the game that knows it is a tournament match (Christmas or summer Players in the pool, not ranked)
  if old.tourney is not null then
    if old.status = 'over' then raise exception 'This tournament match is finished.'; end if;
    if new.state is not null and ((case when new.deck = 'space' then new.state->>'summer' else new.state->>'xmas' end) is distinct from 'true' or (new.state->'meta'->>'unranked') is distinct from 'true') then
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

alter table public.duels add column if not exists deck text not null default 'classic' check (deck in ('classic', 'space', 'motley'));

alter table public.tavern drop constraint if exists tavern_kind_check;

alter table public.tavern add constraint tavern_kind_check check (kind in ('say', 'win', 'badge', 'duel', 'beer', 'score', 'keeper', 'mint'));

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

alter table public.tavern drop constraint if exists tavern_kind_check;

alter table public.tavern add constraint tavern_kind_check check (kind in ('say', 'win', 'badge', 'duel', 'beer', 'score', 'keeper', 'mint'));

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
-- (section 18), which are each deck's own. Cards are dealt at random; in Pick 3 both players' own cards can be picked too (motley_own).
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

-- the live cards these players minted, newest first, 30 each at most: what Pick 3 adds to the draw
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
