-- player_profile() is defined in section 10, after the trophies table it reads.

-- Hidden features (Dec 20, 2026; Motley Poker, section 38, is the first). A feature that is built but not rolled out is closed: only the
-- players in testers can see and use it. Opening it for everyone is one line in the SQL editor:
--   update public.features set open = true where name = 'motley_poker';
-- Add a tester (Table Editor, or): insert into public.testers (user_id) select id from public.profiles where username = 'NAME';
create table if not exists public.features (
  name text primary key,
  open boolean not null default false,
  note text
);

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

-- 38. Motley Poker tables (Dec 21, 2026) --------------------------------------------------------------------------
--   Open to everyone from the day it ships (Ruston, Dec 21). To close it to all but testers, in the SQL editor:
--     update public.features set open = false where name = 'motley_poker';
--   A table has 2 to 4 seats. The rules are poker/poker.js, and ONLY the server runs them: the Edge Function poker-table deals,
--   keeps the clock, plays the Regulars and moves the coins. The whole table, hidden cards and all, is in poker_tables.state,
--   which no player can read; the function sends each seat what that seat may see.
--   Whoever opens a table picks its size and whether Tavern Regulars may sit at it (poker_tables.regulars). They only fill empty
--   seats, once a player has waited 2 minutes, and give the seat up between hands when a player wants it.
--   Coins: a hand counts when 2 or more players with 5 coins are dealt in. Each stakes the most a hand can cost (5) as it is dealt,
--   'stake'; what they did not bet comes back when they are done, 'refund'; the winner gets the pot, 'pot'. So nobody can
--   spend the coins somewhere else half way through a hand. ref is 'poker:' and the hand's id, once each. A hand nobody wins gives
--   everything back. With fewer than 2 such players it is a practice hand and no coins move.
--   The table and its coins are saved together or not at all (poker_commit), and only on top of the version that was read.
insert into public.features (name, open, note) values ('motley_poker', true, 'Motley Poker tables (section 38): open a table, sit down, play for the pot') on conflict (name) do nothing;

alter table public.coins drop constraint if exists coins_reason_check;

alter table public.coins add constraint coins_reason_check check (reason in ('win', 'loss', 'host', 'place', 'buy', 'gift', 'beer', 'arcade', 'refund', 'stake', 'pot'));

create table if not exists public.poker_tables (
  id uuid primary key default gen_random_uuid(),
  creator uuid references public.profiles (id) on delete set null,
  size int not null check (size between 2 and 4),
  regulars boolean not null default true,       -- may Tavern Regulars sit here? The creator's choice
  open boolean not null default true,
  ver int not null default 1,
  state jsonb not null,                         -- everything, hidden cards included: never sent to a player as it is
  phase text not null default 'wait',
  hand int not null default 0,
  counts boolean not null default false,        -- is the hand on the table for real coins?
  due_at timestamptz,                           -- when the server has something to do by itself (time is up, a Regular's move, the next hand)
  driver uuid,                                  -- the run of the function that is looking after the table now, until driver_until
  driver_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists poker_tables_due on public.poker_tables (due_at) where open;

create table if not exists public.poker_seats (
  user_id uuid primary key references public.profiles (id) on delete cascade,   -- so a player is at one table at a time
  table_id uuid not null references public.poker_tables (id) on delete cascade,
  seat int check (seat between 0 and 3),        -- null: waiting for a Regular to give up a seat
  seen_at timestamptz not null default now()    -- when their device last asked about the table
);

create index if not exists poker_seats_table on public.poker_seats (table_id);

alter table public.poker_tables enable row level security;

-- no policies: players only see poker_list() and what the function sends
alter table public.poker_seats enable row level security;

revoke all on public.poker_tables, public.poker_seats from anon, authenticated;

-- the open tables, for the Tavern. No cards.
create or replace function public.poker_list() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.feature_ok(auth.uid(), 'motley_poker') then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'size', t.size, 'regulars', t.regulars, 'phase', t.phase, 'hand', t.hand, 'counts', t.counts,
      'by', (select username from public.profiles where id = t.creator),
      'mine', exists (select 1 from public.poker_seats m where m.table_id = t.id and m.user_id = auth.uid()),
      'seats', coalesce((select jsonb_agg(jsonb_build_object('seat', s.seat, 'user', s.user_id, 'name', p.username, 'regular', public.is_regular(s.user_id)) order by s.seat)
        from public.poker_seats s join public.profiles p on p.id = s.user_id where s.table_id = t.id), '[]'::jsonb)) order by t.created_at)
    from public.poker_tables t where t.open), '[]'::jsonb);
end $$;

revoke all on function public.poker_list() from public, anon;

grant execute on function public.poker_list() to authenticated;

-- ---- everything below is for the Edge Function only (service_role)
create or replace function public.poker_user(p_user uuid) returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('ok', public.feature_ok(p.id, 'motley_poker') and not public.is_regular(p.id), 'name', p.username, 'coins', public.coin_balance(p.id),
    'table', (select s.table_id from public.poker_seats s where s.user_id = p.id))
  from public.profiles p where p.id = p_user;
$$;

-- one table, with who is there: their coins, and how long ago each was last seen. p_user: the player asking, who is thereby seen.
create or replace function public.poker_load(p_table uuid, p_user uuid default null) returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if p_user is not null then
    update public.poker_seats set seen_at = now() where user_id = p_user and table_id = p_table and seen_at < now() - interval '10 seconds';
  end if;
  return (select jsonb_build_object('id', t.id, 'ver', t.ver, 'open', t.open, 'state', t.state, 'now', (extract(epoch from now()) * 1000)::bigint,
    'people', coalesce((select jsonb_object_agg(s.user_id, jsonb_build_object('coins', public.coin_balance(s.user_id), 'away', (extract(epoch from now() - s.seen_at) * 1000)::bigint))
      from public.poker_seats s where s.table_id = t.id), '{}'::jsonb))
    from public.poker_tables t where t.id = p_table);
end $$;

-- Regulars who are not at a poker table
create or replace function public.poker_regulars() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', p.username)), '[]'::jsonb) from public.regulars r join public.profiles p on p.id = r.id
  where not exists (select 1 from public.poker_seats s where s.user_id = r.id);
$$;

create or replace function public.poker_new(p_user uuid, p_size int, p_regulars boolean, p_state jsonb, p_due timestamptz) returns uuid
language plpgsql security definer set search_path = public
as $$
declare tid uuid;
begin
  if not public.feature_ok(p_user, 'motley_poker') then raise exception 'Poker tables are not open yet.'; end if;
  if exists (select 1 from public.poker_seats where user_id = p_user) then raise exception 'You are already at a table.'; end if;
  insert into public.poker_tables (creator, size, regulars, state, due_at) values (p_user, p_size, p_regulars, p_state, p_due) returning id into tid;
  insert into public.poker_seats (user_id, table_id, seat) values (p_user, tid, 0);
  return tid;
end $$;

-- Save a table, who is at it, and the coins that moved, together. Returns the new version, or null when somebody else saved first (read
-- it again). p_coins: [{ user, amount, reason, ref }]. Raises 'short <user>' when a player can't cover a stake.
create or replace function public.poker_commit(p_table uuid, p_ver int, p_state jsonb, p_due timestamptz, p_phase text, p_hand int, p_counts boolean, p_open boolean, p_seats jsonb, p_coins jsonb)
returns int
language plpgsql security definer set search_path = public
as $$
declare t public.poker_tables; c record; s record;
begin
  select * into t from public.poker_tables where id = p_table for update;
  if not found or not t.open or t.ver <> p_ver then return null; end if;
  for c in select (x->>'user')::uuid as u, (x->>'amount')::int as n, x->>'reason' as why, x->>'ref' as ref from jsonb_array_elements(p_coins) x order by 1 loop
    if c.why not in ('stake', 'refund', 'pot') or c.ref not like 'poker:%' or (c.why = 'stake') <> (c.n < 0) then raise exception 'bad coin line'; end if;
    if c.n < 0 then
      perform 1 from public.profiles where id = c.u for update;   -- one stake at a time for each player
      if public.coin_balance(c.u) < -c.n then
        if public.is_regular(c.u) then insert into public.coins (user_id, amount, reason, ref) values (c.u, 20, 'gift', 'regular:' || gen_random_uuid()); -- Regulars play on the house
        else raise exception 'short %', c.u; end if;
      end if;
    end if;
    insert into public.coins (user_id, amount, reason, ref) values (c.u, c.n, c.why, c.ref);   -- a second line for the same thing is an error, and nothing is saved
  end loop;
  delete from public.poker_seats where table_id = p_table and (not p_open or user_id not in (select (x->>'user')::uuid from jsonb_array_elements(p_seats) x));
  if p_open then
    for s in select (x->>'user')::uuid as u, (x->>'seat')::int as seat from jsonb_array_elements(p_seats) x order by 1 loop
      if exists (select 1 from public.poker_seats where user_id = s.u and table_id <> p_table) then raise exception 'You are already at a table.'; end if;
      insert into public.poker_seats (user_id, table_id, seat) values (s.u, p_table, s.seat) on conflict (user_id) do update set seat = excluded.seat;
    end loop;
  end if;
  update public.poker_tables set state = p_state, ver = ver + 1, due_at = case when p_open then p_due end, phase = p_phase, hand = p_hand, counts = p_counts, open = p_open, updated_at = now()
    where id = p_table;
  return p_ver + 1;
end $$;

-- one run of the function looks after a table at a time. True: it's yours for the next p_secs seconds. p_secs 0 lets go of it.
create or replace function public.poker_drive(p_table uuid, p_driver uuid, p_secs int) returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  update public.poker_tables set driver = case when p_secs > 0 then p_driver end, driver_until = case when p_secs > 0 then now() + make_interval(secs => p_secs) end
    where id = p_table and open and (driver is null or driver = p_driver or driver_until < now());
  return found;
end $$;

-- tables left with something to do (everybody closed the game, say): the minute knock below has the function see to them
create or replace function public.poker_due() returns jsonb
language sql stable security definer set search_path = public
as $$ select coalesce(jsonb_agg(id), '[]'::jsonb) from (select id from public.poker_tables where open and due_at < now() - interval '3 seconds' order by due_at limit 20) x $$;

do $$ declare f text; begin
  foreach f in array array['poker_user(uuid)', 'poker_load(uuid, uuid)', 'poker_regulars()', 'poker_new(uuid, int, boolean, jsonb, timestamptz)',
    'poker_commit(uuid, int, jsonb, timestamptz, text, int, boolean, boolean, jsonb, jsonb)', 'poker_drive(uuid, uuid, int)', 'poker_due()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'poker-table';
    perform cron.schedule('poker-table', '* * * * *', $job$
      select net.http_post(url := 'https://pbjmprzfpukeofqjqpqp.supabase.co/functions/v1/poker-table', body := '{"tick":true}'::jsonb,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-keeper-key', (select decrypted_secret from vault.decrypted_secrets where name = 'keeper_key')))
      where public.poker_due() <> '[]'::jsonb
    $job$);
    -- closed tables are kept two days, in case a hand needs looking into
    perform cron.unschedule(jobid) from cron.job where jobname = 'poker-tidy';
    perform cron.schedule('poker-tidy', '17 9 * * *', $job$delete from public.poker_tables where not open and updated_at < now() - interval '2 days'$job$);
  end if;
end $$;
