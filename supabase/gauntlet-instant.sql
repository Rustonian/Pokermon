-- Taking up a gauntlet starts the game at once (Dec 29, 2026). Section 15 of schema.sql, only what changed. Safe to run twice.
-- Run it after day-gauntlets.sql, just before the site goes live.
-- anyone still waiting on a yes is let go, so the gauntlet is free to be taken up the new way
update public.duels set taker = null, taker_name = null, asked_at = null where taker is not null and game is null;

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
                    when me = any (d.refused) or exists (select 1 from public.chat_mutes c where c.user_id = d.host and c.other = me) then 'refused'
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
  gid uuid;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  perform public.duel_sweep();
  select * into d from public.duels where id = p_id and game is null for update;
  if not found then raise exception 'That gauntlet is no longer down.'; end if;
  if d.host = me then raise exception 'That is your own gauntlet.'; end if;
  if me = any (d.refused) or exists (select 1 from public.chat_mutes where user_id = d.host and other = me) then
    raise exception 'You can''t take up this one.';
  end if;
  perform public.games_pair_lock(me, d.host);
  if public.duel_block(d.host, me) = 'busy' then raise exception 'You and % already have a game going. Finish that one first.', d.host_name; end if;
  insert into public.games (code, host, guest, host_name, guest_name, teams, status, chal, deck)
  values ((select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ', 1 + floor(random() * 24)::int, 1), '') from generate_series(1, 4)),
          d.host, me, d.host_name, nm, d.teams, 'active', true, d.deck)
  returning id into gid;
  update public.duels set taker = me, taker_name = nm, asked_at = now(), answered_at = now(), game = gid where id = p_id;
end $$;
