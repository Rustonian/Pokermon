-- Patrons of the Tavern (section 55 of schema.sql). Safe to run again. Changes nothing players see until: update public.features set open = true where name = 'patrons';
-- Patrons (section 55): players who support the game. Here because crest_owned() reads it.
create table if not exists public.patrons (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  since timestamptz not null default now(),
  until timestamptz,                            -- a patron until then; null: no end date
  how text not null check (how in ('gift', 'paid', 'test')),
  founder boolean not null default false,       -- one of the Founding 52, for good: everyone in this table
  card text unique check (card is null or card ~ '^(10|[2-9AJQK])[SHDC]$'),  -- the founder's playing card, for good
  shown boolean not null default true,          -- their name on the Patrons' Wall
  round_at timestamptz                          -- when they last poured their free round
);

alter table public.patrons enable row level security;

-- no policies: only the functions of section 55 touch it
revoke all on public.patrons from anon, authenticated;

create or replace function public.is_patron(p_user uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.patrons where user_id = p_user and (until is null or until > now())) $$;

revoke all on function public.is_patron(uuid) from public, anon, authenticated;

-- every crest piece a player can use: the free ones, the ones bought or given, the symbols of the badges they hold, and
-- while they are a patron every paint, shape and pattern and the four patron felts
create or replace function public.crest_owned(p_user uuid) returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(distinct x.id order by x.id), '{}') from (
    select id from public.shop_items where price = 0
    union select item from public.crest_items where user_id = p_user
    union select s.id from public.shop_items s where s.badge is not null and exists (
      select 1 from public.badges b where b.user_id = p_user and (b.badge = s.badge or b.badge ~ ('^' || s.badge || '_[0-9]$')))
    union select s.id from public.shop_items s where public.is_patron(p_user)
      and (s.id ~ '^(paint|shape|pattern):' or s.id in ('table:sage', 'table:tavern', 'table:purple', 'table:velvet'))
  ) x
$$;

alter table public.tabs add column if not exists free boolean not null default false;

-- one drink from p_buyer into p_for's hand: the beer's id, or null when their hands are full or the buyer has no coin.
-- The caller already holds the buyer's coin lock (the same order as buy_beer: coins, then the drinker)
-- p_free: a patron's round, which costs nobody a coin (section 55)
drop function if exists public.round_pour(uuid, uuid, text);

create or replace function public.round_pour(p_buyer uuid, p_for uuid, p_beer text, p_free boolean default false) returns bigint
language plpgsql security definer set search_path = public
as $$
declare bid bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('beers:' || p_for::text, 0));
  if (select count(*) from public.beers where holder = p_for and created_at > now() - interval '30 minutes') >= 2 then return null; end if;
  if not p_free and public.coin_balance(p_buyer) < 1 then return null; end if;
  insert into public.beers (holder, beer, bought_by) values (p_for, p_beer, p_buyer) returning id into bid;
  if not p_free then insert into public.coins (user_id, amount, reason, ref) values (p_buyer, -1, 'beer', bid::text); end if;
  return bid;
end $$;

revoke all on function public.round_pour(uuid, uuid, text, boolean) from public, anon, authenticated;

-- what the round sheet shows: { others, pours, coins, tab: { beer, cap, poured } or null }. pours: how many would get one now
create or replace function public.round_look() returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'others', (select count(*) from public.round_here(auth.uid()) h where h.user_id <> auth.uid()),
    'pours', (select count(*) from public.round_here(auth.uid()) h
      where (select count(*) from public.beers b where b.holder = h.user_id and b.created_at > now() - interval '30 minutes') < 2),
    'coins', public.coin_balance(auth.uid()),
    'tab', (select jsonb_build_object('beer', t.beer, 'cap', t.cap, 'poured', t.poured, 'free', t.free) from public.tabs t
      where t.buyer = auth.uid() and t.closed_at is null and t.opened_at > now() - interval '1 day'))
  where auth.uid() is not null;
$$;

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
    if not t.free and public.coin_balance(t.buyer) < 1 then update public.tabs set closed_at = now() where id = t.id; continue; end if;
    drink := public.round_drink(t.beer);
    if public.round_pour(t.buyer, p_for, drink, t.free) is null then return null; end if;   -- both hands full: next time
    insert into public.tab_pours (tab, user_id) values (t.id, p_for);
    update public.tabs set poured = poured + 1, closed_at = case when poured + 1 >= cap then now() end where id = t.id;
    select username into who from public.profiles where id = t.buyer;
    select username into nm from public.profiles where id = p_for;
    insert into public.tavern (kind, user_id, name, body, data)
      values ('beer', t.buyer, who, '🍻 bought ' || nm || ' a drink on the tab', jsonb_build_object('beer', drink, 'for', p_for, 'for_name', nm, 'tab', true, 'patron', t.free));
    return jsonb_build_object('from', who, 'beer', drink, 'mine', t.buyer = p_for, 'patron', t.free, 'by', t.buyer);
  end loop;
  return null;
end $$;

-- 55. Patrons of the Tavern (Ruston, Dec 28, 2026) ------------------------------------------------------------------------
-- Players who support the game: 3 dollars a month or 30 a year. Looks, thanks and a free round for the house, never coins, cards or an
-- edge. The table is in section 16. What a patron has, all of it only while they are one, except where it says for good:
--   a wax seal beside the name (patron_look)            every crest paint, shape and pattern (crest_owned)
--   four felts, shop items not sold (crest_owned)       their own deck back in challenges they start (deckPile in app.js)
--   a free round once a calendar month, Central time    a place on the Patrons' Wall
--   offered to 52 players only, the Founding 52 (Ruston, Dec 29). Each claims one playing card, for good. A place stays theirs when
--   they stop paying and is never sold again. The payment function must check for a place BEFORE it charges anyone
-- A saved crest stays after the patronage ends, until the player changes it. Pieces bought with coins are theirs either way.
-- PAYMENTS ARE NOT BUILT. Nothing in the game can make someone a patron: patron_set() is for the payment function to come and the
-- SQL editor: select public.patron_set((select id from public.profiles where username = 'NAME'), 'gift', null);
-- Closed to everyone but testers until: update public.features set open = true where name = 'patrons';
insert into public.features (name, open, note) values ('patrons', false, 'Patrons of the Tavern (section 55): the seal, the wall, the felts and the sign-up page') on conflict (name) do nothing;

insert into public.shop_items (id, price, badge, sort) values ('table:sage', null, null, 120), ('table:tavern', null, null, 121), ('table:purple', null, null, 122), ('table:velvet', null, null, 123)
  on conflict (id) do update set price = null, sort = excluded.sort;

create or replace function public.patron_set(p_user uuid, p_how text, p_until timestamptz) returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('patrons', 0));   -- so there are never 53
  if not exists (select 1 from public.patrons where user_id = p_user) and (select count(*) from public.patrons) >= 52 then
    raise exception 'All 52 places are taken.';
  end if;
  insert into public.patrons (user_id, how, until, founder) values (p_user, p_how, p_until, true)
  on conflict (user_id) do update set how = excluded.how, until = excluded.until;
end $$;

revoke all on function public.patron_set(uuid, text, timestamptz) from public, anon, authenticated;

-- everything the game shows about patrons, or null while the feature is closed to this player.
-- seals: { player: since }. wall: founders in the order they joined, then the others who are patrons now; a name taken off the wall
-- comes without a name or an id. cards: the ones claimed. test: this database has the pretend switch (the Tarpit)
create or replace function public.patron_look() returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when public.feature_ok(auth.uid(), 'patrons') then jsonb_build_object(
    'seals', coalesce((select jsonb_object_agg(user_id, since) from public.patrons where until is null or until > now()), '{}'::jsonb),
    'wall', coalesce((select jsonb_agg(jsonb_build_object('id', case when p.shown then p.user_id end, 'name', case when p.shown then f.username end,
        'since', p.since, 'founder', p.founder, 'card', p.card) order by p.founder desc, p.since, p.user_id)
      from public.patrons p join public.profiles f on f.id = p.user_id where p.founder or p.until is null or p.until > now()), '[]'::jsonb),
    'founders', (select count(*) from public.patrons where founder),
    'test', to_regprocedure('public.patron_test(boolean)') is not null,
    'me', (select jsonb_build_object('on', public.is_patron(p.user_id), 'since', p.since, 'until', p.until, 'how', p.how, 'founder', p.founder,
        'card', p.card, 'shown', p.shown, 'round', public.is_patron(p.user_id) and (p.round_at is null or p.round_at < public.board_from('month')))
      from public.patrons p where p.user_id = auth.uid())) end
$$;

revoke all on function public.patron_look() from public;

grant execute on function public.patron_look() to anon, authenticated;

-- a founder claims a playing card nobody has: once, for good
create or replace function public.patron_card(p_card text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare p public.patrons;
begin
  if not public.feature_ok(auth.uid(), 'patrons') then raise exception 'The Patrons'' Wall is not open yet.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('patrons', 0));
  select * into p from public.patrons where user_id = auth.uid();
  if not found or not p.founder then raise exception 'Only the Founding 52 claim a card.'; end if;
  if p.card is not null then raise exception 'You already have a card, for good.'; end if;
  if p_card is null or p_card !~ '^(10|[2-9AJQK])[SHDC]$' then raise exception 'There is no such card.'; end if;
  if exists (select 1 from public.patrons where card = p_card) then raise exception 'Someone just claimed that card. Pick another.'; end if;
  update public.patrons set card = p_card where user_id = auth.uid();
  return public.patron_look();
end $$;

revoke all on function public.patron_card(text) from public, anon;

grant execute on function public.patron_card(text) to authenticated;

-- my name on the wall, or not
create or replace function public.patron_shown(p_on boolean) returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  update public.patrons set shown = coalesce(p_on, true) where user_id = auth.uid();
  return public.patron_look();
end $$;

revoke all on function public.patron_shown(boolean) from public, anon;

grant execute on function public.patron_shown(boolean) to authenticated;

-- the free round: a tab of 20 that costs nobody a coin. One for everyone here, then for whoever walks in, for a day. Once a month.
create or replace function public.patron_round(p_beer text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); nm text; drink text; x record; n int := 0; t bigint; p public.patrons;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if not public.feature_ok(me, 'patrons') or not public.is_patron(me) then raise exception 'The free round is for patrons.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'The barkeep won''t serve you.'; end if;
  if p_beer is null or not (public.beer_names() ? p_beer or public.cocoa_names() ? p_beer or public.space_drinks() ? p_beer) then raise exception 'The barkeep has no such beer.'; end if;
  if public.space_drinks() ? p_beer and not 'table:space' = any (public.crest_owned(me)) then
    raise exception 'That one is only poured at the Space Bar. It opens with the Space Bar theme, after 25 ranked games.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0));   -- the same lock as buy_round: one round at a time per player
  select * into p from public.patrons where user_id = me;
  if p.round_at >= public.board_from('month') then raise exception 'You already poured this month''s round. The next one is ready on the 1st.'; end if;
  update public.tabs set closed_at = now() where buyer = me and closed_at is null and opened_at <= now() - interval '1 day';
  if exists (select 1 from public.tabs where buyer = me and closed_at is null) then raise exception 'You already have a tab open. Close it first.'; end if;
  drink := public.round_drink(p_beer);
  insert into public.tabs (buyer, beer, cap, free) values (me, drink, 20, true) returning id into t;
  for x in select h.user_id from public.round_here(me) h order by h.user_id loop
    exit when n >= 20;
    if public.round_pour(me, x.user_id, drink, true) is null then continue; end if;
    n := n + 1;
    insert into public.tab_pours (tab, user_id) values (t, x.user_id);
  end loop;
  update public.tabs set poured = n, closed_at = case when n >= cap then now() end where id = t;
  update public.patrons set round_at = now() where user_id = me;
  begin
    insert into public.tavern (kind, user_id, name, body, data)
      values ('beer', me, nm, '🍻 bought a round for the Tavern', jsonb_build_object('beer', drink, 'house', true, 'n', n, 'cap', 20, 'patron', true));
    perform public.tavern_prune();
  exception when others then null;
  end;
  return jsonb_build_object('n', n, 'tab', n < 20);
end $$;

revoke all on function public.patron_round(text) from public, anon;

grant execute on function public.patron_round(text) to authenticated;
