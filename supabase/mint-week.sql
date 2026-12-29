-- One card a player a week (build 385). Only for a database that has mint-steps.sql, as the Tarpit; the live site gets minting.sql.
-- ---------- what the Mint may cost (Ruston, Dec 28): a hard limit a month, in dollars, in daily shares ----------
-- Every card is entered with what its AI calls really cost. The month runs in Central time. Each day adds one day's share of the limit; what a day leaves
-- over is there the next day. A new card needs room in the share. The one change to it, and pictures an admin asks for, only need room in the month: they go first.
-- An order is booked at RESERVE dollars when it starts and put right when it is done, so that ten orders at once can't run past the limit.
create table if not exists public.mint_settings (
  id boolean primary key default true check (id),
  month_usd numeric not null default 20 check (month_usd between 0 and 1000),
  days int not null default 7 check (days between 0 and 90)       -- one card a player per so many days (Ruston, Dec 28 for random cards, Dec 29 for their own). 0: no limit
);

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
