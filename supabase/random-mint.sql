-- From build 362 (the Mint) to build 363 (random cards, the icon maker). Only for a database that has minting.sql of build 362, as the Tarpit; the live site gets minting.sql.
-- pic: what the icon maker did with the icon (card-check, card-random): { sends, state: ask | drawing | done | error, note, marks, file, seen: { done, clean, note }, error, at }.
-- marks are the four invisible marks that name the picture on the card (emoji.js), file its name in the bucket mint-icons. pic_tries: pictures made for it without an admin asking.
-- theme: set on a random card (fantasy, scifi, abstract). The game made it up, so its player can't change it or take it back.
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

-- What each part costs in power, and what the coins buy. The same numbers as mint.js, which tests/run.js checks: change both.
create or replace function public.mint_parts() returns jsonb
language sql immutable set search_path = public
as $$ select '{"powers":{"regrow":2,"armor":3,"dodge":5,"revive":3,"clone":6,"lives":4,"recon":3,"immune":2,"thorns":2,"laugh":2,"dread":2,"bully":3,"quick":1,"avenge":2,"foresight":1,"hearts":2,"teleport":2,"hidden":2,"slippery":1,"drums":3,"medic":2,"shelter":2,"comic":2,"door":1,"lesson":2,"share":2},"effects":{"burn":2,"poison":3,"infect":3,"sleep":3,"dazzle":2,"curse":2,"hold":1,"lure":2,"drag":2,"snipe":2,"splash":2,"wave":4,"twin":2,"ambush":1,"stab":2,"grudge":2,"heavy":2,"hoard":3,"heart":2,"royal":2,"drain":2,"devour":2,"guard":3,"slip":1,"draw":2,"peek":3,"snatch":3,"pocket":3,"snip":2,"smash":4,"coins":5,"fate":4,"mend":3,"bandage":4,"feast":6,"mimic":5,"possess":4},"drawbacks":{"hurt1":1,"hurt2":2,"hurt3":3,"toss1":1,"toss2":2,"rest":1,"tired":3,"bench":2,"windup":4,"once":4,"boom":5},"nodmg":["coins","fate","mend","bandage","feast","mimic","possess"],"retreat":[3,2,1,0],"free":24,"step":2,"coin":20,"luck":10,"extra":[5,10,20,40]}'::jsonb $$;

-- a player's own cards, newest first; for the ones in the deck, the card as it plays
create or replace function public.my_cards() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'draft', r.draft, 'status', r.status, 'note', r.note, 'paid', r.paid, 'at', r.updated_at, 'agreed', r.agreed_at is not null,
      'theme', r.theme, 'marks', case when r.theme is not null and r.pic->>'state' = 'done' then r.pic->>'marks' end, 'live', c.live, 'def', v.def) order by r.id desc), '[]'::jsonb)
  from public.card_requests r left join public.minted_cards c on c.id = r.card left join public.minted_versions v on v.cid = 'm' || c.id || 'r' || c.rev
  where r.maker = auth.uid() and r.status <> 'withdrawn'
$$;

-- send a card in. p_id: one of yours that is waiting or came back, to change it. p_price: what the screen said it costs, so nobody pays more than they saw.
create or replace function public.card_submit(p_draft jsonb, p_price int, p_id bigint default null, p_agreed text default null) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  pts numeric := public.mint_points(p_draft);
  cost int := public.mint_price(pts);
  r public.card_requests;
  diff int;
begin
  if me is null then raise exception 'Sign in to mint a card.'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Pick a username first.'; end if;
  if not public.feature_ok(me, 'card_minting') then raise exception 'Minting is not open yet.'; end if;
  if p_id is null and public.ranked_games(me) < public.mint_goal() then raise exception 'Play % ranked games to open the Mint. You have played %.', public.mint_goal(), public.ranked_games(me); end if;
  if cost is null then raise exception 'That card is not right. Reload the page and try again.'; end if;
  if cost is distinct from p_price then raise exception 'The price has changed. Reload the page and look again.'; end if;
  if exists (select 1 from (values (p_draft->>'name'), (p_draft->>'powerName'), (p_draft->'attacks'->0->>'name'), (p_draft->'attacks'->1->>'name'), (p_draft->>'art')) t(s) where s is not null and public.chat_filter(s) <> s) then
    raise exception 'Mind thy tongue: something you wrote won''t do.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0));   -- the same lock as every other purchase
  if p_id is not null then
    select * into r from public.card_requests where id = p_id and maker = me for update;
    if not found then raise exception 'That card is not yours.'; end if;
    if r.theme is not null then raise exception 'A random card stays as it is.'; end if;
    if r.status not in ('pending', 'returned') then raise exception 'That card can''t be changed any more.'; end if;
  elsif (select count(*) from public.card_requests where maker = me and theme is null and status in ('pending', 'returned')) >= 3 then
    raise exception 'You have 3 cards waiting already. Let one through first.';
  end if;
  if exists (select 1 from public.minted_cards c join public.minted_versions v on v.cid = 'm' || c.id || 'r' || c.rev where lower(v.def->>'name') = lower(p_draft->>'name'))
    or exists (select 1 from public.card_requests q where lower(q.draft->>'name') = lower(p_draft->>'name') and q.status in ('pending', 'returned', 'approved') and q.id is distinct from p_id) then
    raise exception 'There is already a card named %. Yours has to be one of a kind.', p_draft->>'name';
  end if;
  if r.agreed_at is null and coalesce(p_agreed, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Tick the box about printing first.'; end if;
  diff := cost - coalesce(r.paid, 0);
  if diff > 0 and public.coin_balance(me) < diff then raise exception 'Not enough coins. That takes % and you have %.', diff, public.coin_balance(me); end if;
  if p_id is null then
    insert into public.card_requests (maker, draft, points, paid, agreed_at, agreed_terms) values (me, p_draft, pts, cost, now(), p_agreed) returning * into r;
  else
    update public.card_requests set draft = p_draft, points = pts, paid = cost, status = 'pending', sends = sends + 1, ai = null, updated_at = now(),
      pic = case when pic->>'state' = 'done' and (select bool_and(draft->k is not distinct from p_draft->k) from unnest(array['icon', 'tint', 'hair', 'accent', 'art']) k) then pic || jsonb_build_object('sends', sends + 1) end,
      agreed_at = coalesce(agreed_at, now()), agreed_terms = coalesce(agreed_terms, p_agreed) where id = p_id returning * into r;
  end if;
  if diff <> 0 then
    insert into public.coins (user_id, amount, reason, ref) values (me, -diff, case when diff > 0 then 'mint' else 'mintback' end, r.id || ':' || r.sends);
  end if;
  return jsonb_build_object('id', r.id, 'paid', r.paid, 'coins', public.coin_balance(me));
exception when unique_violation then
  raise exception 'There is already a card named %. Yours has to be one of a kind.', p_draft->>'name';
end $$;

-- take a waiting card back, coins and all
create or replace function public.card_withdraw(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  r public.card_requests;
begin
  update public.card_requests set status = 'withdrawn', updated_at = now() where id = p_id and maker = me and theme is null and status in ('pending', 'returned') returning * into r;
  if not found then raise exception 'That card is not waiting any more.'; end if;
  perform public.coin_give(me, r.paid, 'mintback', r.id || ':back');
  return jsonb_build_object('coins', public.coin_balance(me));
end $$;

-- everything the approval page shows: what waits (oldest first), what was decided lately, and every live minted card
create or replace function public.mint_queue() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare w jsonb; d jsonb;
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'status', r.status, 'draft', r.draft, 'points', r.points, 'paid', r.paid, 'sends', r.sends, 'note', r.note, 'at', r.updated_at, 'by', p.username, 'maker', r.maker, 'ai', r.ai, 'pic', r.pic, 'theme', r.theme, 'agreed', r.agreed_at,
      'others', (select count(*) from public.card_requests x where x.maker = r.maker and x.status = 'approved')) order by r.updated_at), '[]'::jsonb)
    into w from public.card_requests r join public.profiles p on p.id = r.maker where r.status = 'pending';
  select coalesce(jsonb_agg(x.j order by x.at desc), '[]'::jsonb) into d from (
    select r.updated_at as at, jsonb_build_object('id', r.id, 'draft', r.draft, 'points', r.points, 'paid', r.paid, 'sends', r.sends, 'status', r.status, 'note', r.note, 'at', r.updated_at, 'by', p.username, 'maker', r.maker, 'pic', r.pic, 'theme', r.theme,
      'card', r.card, 'live', c.live, 'def', v.def) as j
    from public.card_requests r join public.profiles p on p.id = r.maker left join public.minted_cards c on c.id = r.card left join public.minted_versions v on v.cid = 'm' || c.id || 'r' || c.rev
    where r.status in ('approved', 'returned', 'rejected') order by r.updated_at desc limit 200) x;
  return jsonb_build_object('waiting', w, 'decided', d, 'cards', public.motley_cards());
end $$;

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
  ids := ids[1:public.mint_pic_room(cardinality(ids))];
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
-- ordered and come back by themselves if nothing came of it. The finished card waits in card_requests like any other.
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
declare me uuid := auth.uid(); cost int := (public.mint_parts()->>'luck')::int; x bigint;
begin
  if me is null then raise exception 'Sign in to mint a card.'; end if;
  if not exists (select 1 from public.profiles where id = me) then raise exception 'Pick a username first.'; end if;
  if not public.feature_ok(me, 'card_minting') then raise exception 'Minting is not open yet.'; end if;
  if public.ranked_games(me) < public.mint_goal() then raise exception 'Play % ranked games to open the Mint. You have played %.', public.mint_goal(), public.ranked_games(me); end if;
  if coalesce(p_theme, '') not in ('fantasy', 'scifi', 'abstract') then raise exception 'Pick what the card should be about.'; end if;
  if p_price is distinct from cost then raise exception 'The price has changed. Reload the page and look again.'; end if;
  if coalesce(p_terms, '') !~ '^random [0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Tick the box first.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0));
  perform public.random_fail(id, 'It never came back.') from public.card_rolls where maker = me and state = 'making' and created_at < now() - interval '4 minutes';
  if exists (select 1 from public.card_rolls where maker = me and state = 'making') then raise exception 'One card at a time. Yours is still being made.'; end if;
  if (select count(*) from public.mint_pics where at > now() - interval '1 day') >= 200 then raise exception 'The mint is all out of paint for today. Try again tomorrow.'; end if;
  if public.coin_balance(me) < cost then raise exception 'Not enough coins. A random card takes % and you have %.', cost, public.coin_balance(me); end if;
  insert into public.card_rolls (maker, theme, terms) values (me, p_theme, p_terms) returning id into x;
  insert into public.coins (user_id, amount, reason, ref) values (me, -cost, 'mint', 'roll' || x);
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
as $$ select coalesce(jsonb_agg(x.n), '[]'::jsonb) from (select draft->>'name' n from public.card_requests where theme is not null order by id desc limit 60) x $$;

revoke all on function public.random_names() from public, anon, authenticated;

grant execute on function public.random_names() to service_role;

create or replace function public.random_done(p_roll bigint, p_draft jsonb, p_pic jsonb) returns text
language plpgsql security definer set search_path = public
as $$
declare o public.card_rolls; x bigint; bad text := public.random_wrong(p_draft);
begin
  if bad is not null then return bad; end if;
  select * into o from public.card_rolls where id = p_roll and state = 'making' for update;
  if not found then return 'That order is closed.'; end if;
  insert into public.card_requests (maker, draft, points, paid, agreed_at, agreed_terms, theme, ai, pic, pic_tries)
    values (o.maker, p_draft, public.mint_points(p_draft), (public.mint_parts()->>'luck')::int, o.created_at, o.terms, o.theme,
      jsonb_build_object('state', 'clean', 'sends', 1, 'why', '[]'::jsonb, 'note', '', 'icon', true, 'at', now()),
      case when p_pic is not null then p_pic || jsonb_build_object('sends', 1, 'at', now()) end, 1) returning id into x;
  update public.card_rolls set state = 'done', request = x where id = o.id;
  return null;
exception when unique_violation then return 'There is already a card with that name.';
end $$;

revoke all on function public.random_done(bigint, jsonb, jsonb) from public, anon, authenticated;

grant execute on function public.random_done(bigint, jsonb, jsonb) to service_role;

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
