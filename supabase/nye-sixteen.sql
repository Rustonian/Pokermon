-- Room for 16 in the New Year's Eve Tournament (Ruston, Dec 31, 2026, 5:57pm: the 8 places filled in under an hour).
-- The upgrade for a database on build 473. The same as schema.sql: tourney_start picks a one-night tournament's format by head count
-- (up to 8 the consolation bracket, 9 to 16 single elimination with a match for third), the notices know how much room there is,
-- and nye-2026 holds 16. Running it twice is safe.
set check_function_bodies = off;

create or replace function public.tourney_start(p_t uuid, p_force boolean default false)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  t public.tourneys;
  n int;
  ord int[] := array[1];
  nxt int[];
  s int;
  d1 date;
begin
  select * into t from public.tourneys where id = p_t for update;
  if not found or t.status <> 'open' then return; end if;
  n := (select count(*) from public.tourney_entries where tourney = p_t);
  -- a yearly one that hardly anyone joined is called off; the Tavern Keeper says so (section 53)
  if t.annual is not null and n < 4 and p_force then
    update public.tourneys set status = 'off', ended_at = now() where id = p_t;
    perform public.tourney_say(p_t, 'off');
    return;
  end if;
  if t.hosted and n < 4 and p_force then update public.tourneys set status = 'off', ended_at = now() where id = p_t; return; end if;  -- a player's needs 4 too (section 61)
  if n < 2 or (n < t.size and not p_force) then return; end if;
  if t.hosted then                                      -- up to 32, in the smallest bracket that fits everyone who joined
    t.size := case when n <= 4 then 4 when n <= 8 then 8 when n <= 16 then 16 else 32 end;
    -- a one-night one keeps the prizes it was posted with, and its format follows the head count (section 64): up to 8, the consolation
    -- bracket; 9 to 16, single elimination with a match for third, so that either way it is over in four rounds
    update public.tourneys set size = t.size, prizes = case when t.hourly_from is null then public.tourney_host_prizes(n) else prizes end,
        format = case when t.hourly_from is null then format when n > 8 then 'single' else 'third' end where id = p_t;
  end if;
  if t.fit then
    t.size := case when n <= 16 then 16 when n <= 32 then 32 when n <= 64 then 64 else 128 end;
    update public.tourneys set size = t.size, fit = false where id = p_t;
  end if;
  -- seeds follow the leaderboard (most wins, then fewest losses); players with no ranked games come after, in random order
  update public.tourney_entries e set seed = s.rn
    from (select x.user_id, row_number() over (
            order by (coalesce(lb.wins, 0) + coalesce(lb.losses, 0) = 0), lb.wins desc nulls last, lb.losses asc nulls last, random()) as rn
          from public.tourney_entries x left join public.board_all lb on lb.id = x.user_id where x.tourney = p_t) s
    where e.tourney = p_t and e.user_id = s.user_id;
  perform public.tourney_build(p_t, t.size);
  -- the usual bracket order (1 v 16, 8 v 9, ...), so the empty places sit against the top seeds
  while array_length(ord, 1) < t.size loop
    nxt := '{}';
    foreach s in array ord loop nxt := nxt || s || (2 * array_length(ord, 1) + 1 - s); end loop;
    ord := nxt;
  end loop;
  update public.tourney_matches x set
      p1 = (select user_id from public.tourney_entries where tourney = p_t and seed = ord[2 * x.slot - 1]),
      p2 = (select user_id from public.tourney_entries where tourney = p_t and seed = ord[2 * x.slot])
    where x.tourney = p_t and x.bracket = 'W' and x.round = 1;
  d1 := case when t.daily then coalesce(t.start_day, (now() at time zone t.tz)::date + 1) end;
  update public.tourneys set status = 'live', started_at = now(), day1 = d1 where id = p_t;
  if t.daily then
    update public.tourney_matches x set
        opens_at = ((d1 + x.day - 1)::timestamp + make_interval(hours => t.open_hour)) at time zone t.tz,
        due_at = ((d1 + x.day - 1)::timestamp + make_interval(hours => t.close_hour)) at time zone t.tz
      where x.tourney = p_t;
  end if;
  if t.hourly_from is not null then                     -- a one-night one (section 64): a round an hour
    update public.tourney_matches x set
        opens_at = t.hourly_from + make_interval(hours => x.day - 1),
        due_at = t.hourly_from + make_interval(hours => x.day)
      where x.tourney = p_t;
  end if;
  if t.host is not null and (not t.hosted or n >= 8) then   -- 5 coins to the host (section 16); a player's own tournament needs 8 players for it
    begin perform public.coin_give(t.host, 5, 'host', p_t::text); exception when others then null; end;
  end if;
  for s in select slot from public.tourney_matches where tourney = p_t and bracket = 'W' and round = 1 order by slot loop
    perform public.tourney_ready(p_t, 'W1-' || s);
  end loop;
  perform public.tourney_settle(p_t);                   -- byes go through
end $$;
revoke all on function public.tourney_start(uuid, boolean) from public, anon, authenticated;

create or replace function public.tourney_notice_due(p_now timestamptz default now())
returns table (tourney uuid, user_id uuid, kind text, ref text, email boolean, push boolean, data jsonb)
language sql stable security definer set search_path = public
as $$
  with t as (
    select x.*, (p_now at time zone x.tz)::date as today, extract(hour from p_now at time zone x.tz)::int as hr
    from public.tourneys x where x.hosted and (x.status in ('open', 'live') or p_now - x.ended_at < interval '2 days')
  ), due as (
    -- invite: a private one, to everyone the host's list lets in who hasn't joined or put it away
    select t.id as tourney, p.id as user_id, 'invite'::text as kind, ''::text as ref, true as push, jsonb_build_object('host', (select username from public.profiles where id = t.host)) as data
    from t join public.profiles p on p.id <> t.host
    where t.status = 'open' and (t.visibility <> 'public' or t.hourly_from is not null) and t.hr between 8 and 20 and p_now - t.created_at < interval '3 days'   -- a one-night one calls everyone who may enter
      and (t.hourly_from is null or (p_now < t.hourly_from and p_now >= t.hourly_from - interval '3 hours' and public.ranked_games(p.id) >= 1))   -- no sooner than 3 hours before: 5 PM for an 8 PM start
      and public.tourney_allowed((select y from public.tourneys y where y.id = t.id), p.id)
      and not exists (select 1 from public.tourney_entries e where e.tourney = t.id and e.user_id = p.id)
      and not exists (select 1 from public.tourney_seen s where s.tourney = t.id and s.user_id = p.id and s.dismissed_at is not null)
    union all
    -- eve: the evening before the start date, to everyone in it
    select t.id, e.user_id, 'eve', '', false, jsonb_build_object('players', (select count(*) from public.tourney_entries c where c.tourney = t.id))
    from t join public.tourney_entries e on e.tourney = t.id
    where t.status = 'open' and t.today = t.start_day - 1 and t.hr between 17 and 20
    union all
    -- match: the morning of each match day, once the match is ready
    select t.id, u.id, 'match', m.id, true, jsonb_build_object('foe', (select username from public.profiles where id = case when u.id = m.p1 then m.p2 else m.p1 end), 'game', m.game, 'match', m.id, 'close', t.close_hour, 'until', public.tourney_hour(m.due_at, t.tz))
    from t join public.tourney_matches m on m.tourney = t.id cross join lateral (values (m.p1), (m.p2)) u(id)
    where t.status = 'live' and (t.hr between 8 and 20 or t.hourly_from is not null) and m.p1 is not null and m.p2 is not null and m.winner is null and m.game is not null
      and m.opens_at <= p_now and m.due_at > p_now
    union all
    -- remind: 2 hours to go and the match has not started (nobody has made a move)
    select t.id, u.id, 'remind', m.id, true, jsonb_build_object('foe', (select username from public.profiles where id = case when u.id = m.p1 then m.p2 else m.p1 end), 'game', m.game, 'match', m.id, 'close', t.close_hour)
    from t join public.tourney_matches m on m.tourney = t.id join public.games g on g.id = m.game cross join lateral (values (m.p1), (m.p2)) u(id)
    where t.status = 'live' and t.hourly_from is null and m.winner is null and g.status = 'active' and g.state is null
      and m.due_at > p_now and m.due_at - p_now <= interval '2 hours' and m.opens_at <= p_now
    union all
    -- host: it has started
    select t.id, t.host, 'host', '', true, jsonb_build_object('players', (select count(*) from public.tourney_entries c where c.tourney = t.id), 'size', t.size)
    from t where t.status in ('live', 'done') and t.host is not null and t.hr between 8 and 20 and p_now - t.started_at < interval '1 day'
    union all
    -- won: the champion
    select t.id, t.champion, 'won', '', true, jsonb_build_object('coins', coalesce((t.prizes->>'1')::int, 0))
    from t where t.status = 'done' and t.champion is not null and (t.hr between 8 and 20 or t.hourly_from is not null)
    union all
    -- off: called off, to everyone who was in it
    select t.id, e.user_id, 'off', '', true, jsonb_build_object('players', (select count(*) from public.tourney_entries c where c.tourney = t.id))
    from t join public.tourney_entries e on e.tourney = t.id
    where t.status = 'off' and t.hr between 8 and 20
  )
  select d.tourney, d.user_id, d.kind, d.ref, p.emails, d.push,
    d.data || jsonb_build_object('name', p.username, 'title', x.name, 'slug', x.slug, 'start', x.start_day, 'teams', x.teams, 'deck', x.deck, 'format', x.format, 'hourly', x.hourly_from is not null, 'room', x.size,
      'from', case when x.hourly_from is not null then public.tourney_hour(x.hourly_from, x.tz) end)
  from due d join public.profiles p on p.id = d.user_id join public.tourneys x on x.id = d.tourney
  where public.feature_ok(d.user_id, 'hosted_tournaments') and not exists (select 1 from public.regulars r where r.id = d.user_id)
    and not exists (select 1 from public.tourney_notices s where s.tourney = d.tourney and s.user_id = d.user_id and s.kind = d.kind and s.ref = d.ref)
  order by d.kind, p.username
$$;
revoke all on function public.tourney_notice_due(timestamptz) from public, anon, authenticated;
grant execute on function public.tourney_notice_due(timestamptz) to service_role;

set check_function_bodies = on;
update public.tourneys set size = 16 where slug = 'nye-2026' and status = 'open' and size = 8;
