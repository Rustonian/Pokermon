-- The New Year's Eve open bar, as an upgrade to a running database. The same as section 17, the round section and section 63 of schema.sql.
-- New Year's Eve 2026 (Ruston, Dec 31): the open bar. One night only, 5 PM to 3 AM Central. Every drink is free, and these twelve are on the
-- menu. The same names and hours are in beers.js (NYE, NYE_DRINKS). They stay listed here afterwards, so a drink already poured still shows.
create or replace function public.nye_drinks() returns jsonb
language sql immutable set search_path = public
as $$
  select '{
    "ny_grendel": "Grendel’s Bubbly",
    "ny_royal": "Royal Fizz",
    "ny_peasant": "Peasant’s Prosecco",
    "ny_witching": "Witching Hour Martini",
    "ny_appletini": "Poison Appletini",
    "ny_slipper": "Glass Slipper",
    "ny_smokedorc": "Smoked Orc Bourbon",
    "ny_minotaur": "Maple Minotaur",
    "ny_nightcap": "Father Time’s Nightcap",
    "ny_idiot": "Village Idiot Punch",
    "ny_glitter": "Goblin Glitter Bomb",
    "ny_colada": "Zombie Cat Colada"
  }'::jsonb
$$;
grant execute on function public.nye_drinks() to anon, authenticated;
create or replace function public.nye_time(p_at timestamptz default now()) returns boolean
language sql stable set search_path = public
as $$ select p_at >= '2026-12-31T23:00:00Z'::timestamptz and p_at < '2027-01-01T09:00:00Z'::timestamptz $$;
grant execute on function public.nye_time(timestamptz) to anon, authenticated;
-- what a drink costs right now, in coins
create or replace function public.bar_price() returns int
language sql stable set search_path = public
as $$ select case when public.nye_time() then 0 else 1 end $$;
grant execute on function public.bar_price() to anon, authenticated;
alter table public.beers drop constraint if exists beers_beer_check;
alter table public.beers add constraint beers_beer_check check (public.beer_names() ? beer or public.space_drinks() ? beer or public.cocoa_names() ? beer or public.nye_drinks() ? beer);
-- the four functions that pour, changed in place: each piece must be found exactly once, or nothing is changed at all
do $do$
declare e record; src text;
begin
  for e in select * from (values
    (1, 'public.buy_beer(uuid,text)', $q$names jsonb := public.beer_names() || public.space_drinks();$q$, $q$names jsonb := public.beer_names() || public.space_drinks() || public.nye_drinks();$q$),
    (2, 'public.buy_beer(uuid,text)', $q$  if public.space_drinks() ? p_beer and not 'table:space'$q$, $q$  if public.nye_drinks() ? p_beer and not public.nye_time() then raise exception 'The open bar is for New Year''s Eve only. Reload for the draughts.'; end if;
  if public.space_drinks() ? p_beer and not 'table:space'$q$),
    (3, 'public.buy_beer(uuid,text)', $q$mug := case when hot then '🎄' else '🍺' end;$q$, $q$mug := case when hot then '🎄' when public.nye_drinks() ? p_beer then '🥂' else '🍺' end;$q$),
    (4, 'public.buy_beer(uuid,text)', $q$if public.coin_balance(me) < 1 then raise$q$, $q$if public.coin_balance(me) < public.bar_price() then raise$q$),
    (5, 'public.buy_beer(uuid,text)', $q$insert into public.coins (user_id, amount, reason, ref) values (me, -1, 'beer', bid::text);$q$, $q$insert into public.coins (user_id, amount, reason, ref) select me, -public.bar_price(), 'beer', bid::text where public.bar_price() > 0;$q$),
    (6, 'public.round_pour(uuid,uuid,text)', $q$if public.coin_balance(p_buyer) < 1 then return null;$q$, $q$if public.coin_balance(p_buyer) < public.bar_price() then return null;$q$),
    (7, 'public.round_pour(uuid,uuid,text)', $q$insert into public.coins (user_id, amount, reason, ref) values (p_buyer, -1, 'beer', bid::text);$q$, $q$insert into public.coins (user_id, amount, reason, ref) select p_buyer, -public.bar_price(), 'beer', bid::text where public.bar_price() > 0;$q$),
    (8, 'public.round_drink(text)', $q$public.beer_names() end || public.space_drinks() as names$q$, $q$public.beer_names() end || public.space_drinks() || case when public.nye_time() then public.nye_drinks() else '{}'::jsonb end as names$q$),
    (9, 'public.buy_round(text,integer,integer)', $q$public.cocoa_names() ? p_beer or public.space_drinks() ? p_beer) then raise$q$, $q$public.cocoa_names() ? p_beer or public.space_drinks() ? p_beer or (public.nye_drinks() ? p_beer and public.nye_time())) then raise$q$),
    (10, 'public.buy_round(text,integer,integer)', $q$  if have < most then raise$q$, $q$  if have < most and (coalesce(p_tab, 0) > 0 or public.bar_price() > 0) then raise$q$)
  ) v(n, fn, was, new) order by n loop
    src := pg_get_functiondef(e.fn::regprocedure);
    if position(e.new in src) > 0 then continue; end if;   -- already done
    if (length(src) - length(replace(src, e.was, ''))) / length(e.was) <> 1 then raise exception 'step % (%): the piece to change was not found once', e.n, e.fn; end if;
    execute replace(src, e.was, e.new);
  end loop;
end $do$;

-- 63. New Year's Eve: "there's an open tab at the Tavern" (Ruston, Dec 31, 2026) -------------------------------------------
-- One notification to every player with notifications on, from 5 PM Central on December 31, 2026 (it was 6 PM until Ruston moved it up). Until 9 PM anyone it missed is tried again.
-- The Edge Function bar-push takes no input: open_bar_due() says who, and each one is claimed in open_bar_calls before it goes out.
create table if not exists public.open_bar_calls (user_id uuid primary key references auth.users on delete cascade, sent_at timestamptz not null default now());
alter table public.open_bar_calls enable row level security;
revoke all on public.open_bar_calls from public, anon, authenticated;
grant select, insert, delete on public.open_bar_calls to service_role;
create or replace function public.open_bar_due(p_now timestamptz default now()) returns table (user_id uuid)
language sql stable security definer set search_path = public
as $$
  select distinct s.user_id from public.push_subs s
  where p_now >= '2026-12-31T23:00:00Z'::timestamptz and p_now < '2027-01-01T03:00:00Z'::timestamptz
    and not exists (select 1 from public.open_bar_calls c where c.user_id = s.user_id)
$$;
revoke all on function public.open_bar_due(timestamptz) from public, anon, authenticated;
grant execute on function public.open_bar_due(timestamptz) to service_role;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'open-bar';
    perform cron.schedule('open-bar', '* * 31,1 12,1 *', $job$   -- any minute of those days; open_bar_due() keeps it to 5 PM to 9 PM Central on Dec 31
      select net.http_post(url := 'https://pbjmprzfpukeofqjqpqp.supabase.co/functions/v1/bar-push', body := '{}'::jsonb)
      where exists (select 1 from public.open_bar_due()) $job$);
  end if;
end $$;
