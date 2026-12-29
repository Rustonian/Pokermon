-- From build 377 (Monsters and myths) to build 383 (the Mint one step at a time). Only for a database that has minting.sql of build 372 or later, as the Tarpit; the live site gets minting.sql.
-- Made with: python3 tools/schema-diff.py d4f58f9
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

-- the red dots: cards waiting for an admin (null for everyone else), and news about your own
create or replace function public.mint_dots() returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'review', case when public.is_admin() then (select count(*) from public.card_requests where status = 'pending') end,
    'news', (select count(*) from public.card_requests where maker = auth.uid() and not seen) + (select count(*) from public.card_orders where maker = auth.uid() and not seen))
$$;

create or replace function public.mint_seen() returns void
language sql security definer set search_path = public
as $$ update public.card_requests set seen = true where maker = auth.uid() and not seen; update public.card_orders set seen = true where maker = auth.uid() and not seen $$;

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

-- Random cards are off (Ruston, Dec 29: only custom cards, at least for now). Everything they need is still here; the button for them is in app.js of commit d4f58f9.
alter table public.mint_settings add column if not exists random boolean not null default false;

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
