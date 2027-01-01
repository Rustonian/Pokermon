-- Jan 1 2027 (Ruston): build 476. Safe to run twice; deletes nothing.
--   1. The Arcade: a coin buys 1 credit on a machine, not 3. Credits already on a machine stay.
--   2. A finished hosted tournament's box on the Games tab has an X: tourney_list says 'away' once it was put away after it ended.
-- The same text as in schema.sql (sections 26 and 61).

create or replace function public.arcade_state() returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'coins', public.coin_balance(auth.uid()),
    'per_coin', 1,
    'credits', (select jsonb_object_agg(m, coalesce((select c.credits from public.arcade_credits c where c.user_id = auth.uid() and c.machine = m), 0))
                from unnest(public.arcade_machines()) m),
    'best', (select jsonb_object_agg(m, coalesce((select max(a.score) from public.arcade_plays a where a.user_id = auth.uid() and a.machine = m), 0))
             from unnest(public.arcade_machines()) m),
    'top', (select jsonb_object_agg(m, coalesce((select jsonb_agg(jsonb_build_object('place', t.place, 'id', t.user_id, 'name', t.username, 'score', t.score) order by t.place)
                                                  from public.arcade_top(m) t), '[]'::jsonb))
            from unnest(public.arcade_machines()) m)) end
$$;

create or replace function public.arcade_coin(p_machine text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  have int;
begin
  if not public.feature_open('arcade') then raise exception 'The Arcade has closed.'; end if;
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'Sign in first.'; end if;
  if p_machine is null or not (p_machine = any (public.arcade_machines())) then raise exception 'There is no such machine.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coins:' || me::text, 0)); -- one purchase at a time per player
  select credits into have from public.arcade_credits where user_id = me and machine = p_machine;
  if coalesce(have, 0) + 1 > 99 then raise exception 'That machine is full of credits. Play a few first.'; end if;
  if public.coin_balance(me) < 1 then raise exception 'Not enough coins. Play at the card table to earn more.'; end if;
  insert into public.coins (user_id, amount, reason, ref) values (me, -1, 'arcade', p_machine || ':' || gen_random_uuid());
  insert into public.arcade_credits (user_id, machine, credits) values (me, p_machine, 1)
    on conflict (user_id, machine) do update set credits = public.arcade_credits.credits + 1, updated_at = now();
  return public.arcade_state();
end $$;

create or replace function public.tourney_list() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(x.j order by x.ord, x.start_day, x.created_at desc), '[]'::jsonb) from (
    select t.start_day, t.created_at,
      case t.status when 'live' then 0 when 'open' then 1 else 2 end as ord,
      jsonb_build_object('id', t.id, 'slug', t.slug, 'name', t.name, 'status', t.status, 'format', t.format, 'teams', t.teams, 'deck', t.deck,
        'visibility', case when t.visibility = 'public' or t.host = auth.uid() then t.visibility else 'private' end, 'start_day', t.start_day, 'day1', t.day1, 'size', t.size, 'cap', case when t.hourly_from is null then 32 else t.size end, 'hourly', t.hourly_from,
        'host', t.host, 'host_name', h.username, 'host_crest', h.crest, 'created_at', t.created_at, 'ended_at', t.ended_at,
        'players', (select count(*) from public.tourney_entries e where e.tourney = t.id),
        'champion_name', (select username from public.profiles where id = t.champion),
        'joined', exists (select 1 from public.tourney_entries e where e.tourney = t.id and e.user_id = auth.uid()),
        'mine', t.host = auth.uid(),
        'invited', t.visibility <> 'public' and t.host <> auth.uid(),
        'can', t.status = 'open' and public.tourney_allowed(t, auth.uid()),
        'seen', s.seen_at is not null, 'dismissed', s.dismissed_at is not null,
        'away', s.dismissed_at is not null and t.ended_at is not null and s.dismissed_at >= t.ended_at,
        'next', (select jsonb_build_object('id', m.id, 'game', m.game, 'opens', m.opens_at, 'due', m.due_at, 'day', m.day) from public.tourney_matches m
                 where m.tourney = t.id and m.winner is null and m.done_at is null and auth.uid() in (m.p1, m.p2) order by m.day limit 1)) as j
    from public.tourneys t
    left join public.profiles h on h.id = t.host
    left join public.tourney_seen s on s.tourney = t.id and s.user_id = auth.uid()
    where t.hosted and auth.uid() is not null and public.feature_ok(auth.uid(), 'hosted_tournaments')
      and (t.status in ('open', 'live') or t.ended_at > now() - interval '30 days')
      and (t.visibility = 'public' or t.host = auth.uid() or public.tourney_allowed(t, auth.uid())
           or exists (select 1 from public.tourney_entries e where e.tourney = t.id and e.user_id = auth.uid()))
  ) x
$$;

create or replace function public.tourney_mark(p_ids uuid[], p_dismiss boolean default false) returns void
language sql security definer set search_path = public
as $$
  insert into public.tourney_seen (user_id, tourney, seen_at, dismissed_at)
  select auth.uid(), t.id, now(), case when p_dismiss then now() end from public.tourneys t where t.id = any (p_ids[1:200]) and auth.uid() is not null
  on conflict (user_id, tourney) do update set seen_at = coalesce(tourney_seen.seen_at, now()),
    dismissed_at = case when p_dismiss then now() else tourney_seen.dismissed_at end;
$$;
