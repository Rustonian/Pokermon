-- Gauntlets lie in the Tavern for a full day and the Tavern Regulars are gone (Dec 29, 2026). Sections 7, 15 and 20 of
-- schema.sql, only what changed. Safe to run twice. Run it just before the site goes live.
alter table public.duels add column if not exists answered_at timestamptz;

create or replace function public.duel_sweep() returns void
language sql security definer set search_path = public
as $$
  delete from public.duels where (game is null and created_at < now() - interval '24 hours')
    or (game is not null and coalesce(answered_at, created_at) < now() - interval '1 hour');
$$;

create or replace function public.duel_board()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then return '[]'::jsonb; end if;
  perform public.duel_sweep();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', d.id, 'host', d.host, 'host_name', d.host_name, 'teams', d.teams, 'deck', d.deck, 'created_at', d.created_at,
      'taker', d.taker, 'taker_name', d.taker_name, 'asked_at', d.asked_at, 'answered_at', d.answered_at,
      'game', case when me in (d.host, d.taker) then d.game end,
      'block', case when d.game is not null or d.host = me then null
                    when me = any (d.refused) then 'refused'
                    else public.duel_block(d.host, me) end)
    order by d.id desc)
    from public.duels d where d.game is null or me in (d.host, d.taker)), '[]'::jsonb);
end $$;

create or replace function public.duel_ask(p_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text;
  d public.duels;
  why text;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  perform public.duel_sweep();
  select * into d from public.duels where id = p_id and game is null for update;
  if not found then raise exception 'That gauntlet has been picked back up.'; end if;
  if d.host = me then raise exception 'That is your own gauntlet.'; end if;
  if d.taker = me then return; end if;                   -- already waiting: nothing changes
  if me = any (d.refused) then raise exception '% turned you down for this one.', d.host_name; end if;
  if d.taker is not null and d.taker <> me then
    raise exception '% has already taken it up and waits on an answer.', d.taker_name;
  end if;
  why := public.duel_block(d.host, me);
  if why = 'busy' then raise exception 'You and % already have a game going. Finish that one first.', d.host_name; end if;
  update public.duels set taker = null, taker_name = null, asked_at = null where taker = me and id <> p_id and game is null;
  update public.duels set taker = me, taker_name = nm, asked_at = now() where id = p_id;
end $$;

create or replace function public.duel_answer(p_id bigint, p_yes boolean)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  d public.duels;
  why text;
  gid uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into d from public.duels where id = p_id and host = me and game is null for update;
  if not found then raise exception 'That gauntlet is no longer down.'; end if;
  if d.taker is null then raise exception 'Nobody is waiting on you for this one any more.'; end if;
  if not p_yes then
    update public.duels set refused = array_append(refused, d.taker), taker = null, taker_name = null, asked_at = null where id = p_id;
    return null;
  end if;
  if d.created_at < now() - interval '24 hours' then raise exception 'Your gauntlet came down before you answered.'; end if;
  perform public.games_pair_lock(me, d.taker);
  why := public.duel_block(me, d.taker);
  if why = 'busy' then                                  -- they became busy after asking: the challenger can still say no
    raise exception 'You and % already have a game going.', d.taker_name;
  end if;
  insert into public.games (code, host, guest, host_name, guest_name, teams, status, chal, deck)
  values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
          me, d.taker, d.host_name, d.taker_name, d.teams, 'active', true, d.deck)
  returning id into gid;
  update public.duels set game = gid, answered_at = now() where id = p_id;
  -- both players are seated now: any other gauntlet either of them was waiting on is let go
  update public.duels set taker = null, taker_name = null, asked_at = null where taker in (me, d.taker) and game is null;
  return gid;
end $$;

create or replace function public.challenge(p_opponent uuid, p_teams text default 'random', p_deck text default 'classic')
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text;
  them text;
  gid uuid;
begin
  if me is null then raise exception 'Sign in to challenge a player.'; end if;
  select username into nm from public.profiles where id = me;
  if nm is null then raise exception 'Pick a username first.'; end if;
  if p_opponent is null or p_opponent = me then raise exception 'Pick another player to challenge.'; end if;
  select username into them from public.profiles where id = p_opponent;
  if them is null then raise exception 'That player is no longer here.'; end if;
  if public.is_regular(p_opponent) then raise exception 'The Tavern Regulars have left and take no new duels.'; end if;
  if p_teams is null or p_teams not in ('random', 'pick3', 'wild') then raise exception 'Pick a game mode.'; end if;
  perform public.deck_check(me, p_deck);

  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));  -- one challenge at a time per challenger
  delete from public.games where status = 'challenge' and created_at < now() - interval '7 days';
  if exists (select 1 from public.games where status = 'challenge' and host = me and guest = p_opponent) then
    raise exception 'You already have an open challenge to %.', them;
  end if;
  if exists (select 1 from public.games where status = 'challenge' and host = p_opponent and guest = me) then
    raise exception '% has already challenged you. Answer it under Your games.', them;
  end if;
  perform public.games_pair_lock(me, p_opponent);
  if public.games_pair_busy(me, p_opponent) then
    raise exception 'You and % already have a game going. Finish it before you start another.', them;
  end if;
  if (select count(*) from public.games where status = 'challenge' and host = me) >= 20 then
    raise exception 'You have 20 open challenges. Wait for an answer or withdraw one first.';
  end if;

  begin
    insert into public.games (code, host, guest, host_name, guest_name, teams, status, chal, deck)
    values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
            me, p_opponent, nm, them, p_teams, 'challenge', true, p_deck)
    returning id into gid;
  exception when unique_violation then
    raise exception 'You and % already have an open challenge.', them;
  end;
  return gid;
end $$;

create or replace function public.friend_request(p_other uuid, p_kind text default 'friend') returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  lo uuid := least(me, p_other); hi uuid := greatest(me, p_other);
  f public.friends;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'Sign in first.'; end if;
  if p_other is null or p_other = me then raise exception 'Pick another player.'; end if;
  if not exists (select 1 from public.profiles where id = p_other) or public.is_regular(p_other) then raise exception 'That player is no longer here.'; end if;
  if p_kind is null or p_kind not in ('friend', 'foe') then raise exception 'Friend or foe?'; end if;
  perform pg_advisory_xact_lock(hashtextextended('friends:' || lo::text || hi::text, 0));
  select * into f from public.friends where a = lo and b = hi;
  if found and f.accepted then return 'friend'; end if;
  if found and f.asked_by = p_other then
    update public.friends set accepted = true, accepted_at = now(),
      a_kind = case when a = me then p_kind else a_kind end, b_kind = case when b = me then p_kind else b_kind end
    where a = lo and b = hi;
    return 'friend';
  end if;
  if found then return 'out'; end if;
  if (select count(*) from public.friends where asked_by = me and not accepted) >= 30 then
    raise exception 'You have 30 requests waiting. Wait for some answers, or cancel a few.';
  end if;
  insert into public.friends (a, b, asked_by, a_kind, b_kind)
  values (lo, hi, me, case when lo = me then p_kind end, case when hi = me then p_kind end);
  return 'out';
end $$;
