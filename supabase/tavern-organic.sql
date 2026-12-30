-- The Tavern back to the people (Dec 30, 2026): section 60 of schema.sql. Three new functions, nothing changed. Safe to run twice.
-- Run it just before the site goes live.
-- 60. The Tavern back to the people (Ruston, Dec 30, 2026) -----------------------------------------------------------------
-- A parting shot: one thing each player of a finished game can say to the Tavern from its game over screen. It is an ordinary message
-- (tavern_say, with all its checks) that carries the result and tags the opponent. The result comes from game_log, never from the
-- caller, and stays right even after a rematch has been dealt on the same row. data.shot: { gid, w, wn, l, ln, turns, quit, t }
create or replace function public.tavern_shot(p_gid uuid, p_text text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid(); g public.game_log; opp uuid; hn text; gn text; at jsonb; nid bigint;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into g from public.game_log where gid = p_gid;
  if not found then raise exception 'That game is still being saved.'; end if;
  if (me is distinct from g.host and me is distinct from g.guest) or g.winner is null or g.host is null or g.guest is null then raise exception 'That is not a game of yours.'; end if;
  if g.ended_at < now() - interval '1 day' then raise exception 'That game is old news by now.'; end if;
  perform pg_advisory_xact_lock(hashtext('shot' || me || p_gid));
  if exists (select 1 from public.tavern where user_id = me and kind = 'say' and data->'shot'->>'gid' = p_gid::text) then
    raise exception 'You already said your piece about that game.';
  end if;
  opp := case when me = g.host then g.guest else g.host end;
  hn := coalesce((select username from public.profiles where id = g.host), g.host_name);
  gn := coalesce((select username from public.profiles where id = g.guest), g.guest_name);
  -- the opponent first, then whoever else the words mention: five at most, like any message
  select jsonb_agg(x order by n) into at from (
    select x, n from (select jsonb_build_object('id', opp, 'name', case when opp = g.host then hn else gn end) as x, 0::bigint as n
      union all select v, i from jsonb_array_elements(coalesce(public.tavern_mentions(public.chat_tidy(p_text, 200), me), '[]'::jsonb)) with ordinality t(v, i) where v->>'id' <> opp::text) a
    order by n limit 5) b;
  perform set_config('motley.re', jsonb_strip_nulls(jsonb_build_object('at', at, 'shot', jsonb_build_object('gid', g.gid,
    'w', case g.winner when 0 then g.host else g.guest end, 'wn', case g.winner when 0 then hn else gn end,
    'l', case g.winner when 0 then g.guest else g.host end, 'ln', case g.winner when 0 then gn else hn end,
    'turns', g.turns, 'quit', case when g.forfeit then true end, 't', case when g.tourney is not null then true end)))::text, true);
  nid := public.tavern_say(p_text);
  perform set_config('motley.re', '', true);
  return nid;
end $$;
revoke all on function public.tavern_shot(uuid, text) from public, anon;
grant execute on function public.tavern_shot(uuid, text) to authenticated;

-- News from an admin. A line of kind 'keeper' like the Tavern Keeper's own words, all of which the game shows as notice boxes on the
-- Games tab and never in the chat. tavern_delete() takes one down.
create or replace function public.post_notice(p_title text, p_text text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare t text := btrim(coalesce(p_title, '')); x text := btrim(coalesce(p_text, '')); nid bigint;
begin
  if not exists (select 1 from public.chat_admins where user_id = auth.uid()) then raise exception 'Only an admin can do that.'; end if;
  if char_length(t) not between 1 and 40 or char_length(x) not between 1 and 600 then raise exception 'It needs a title and a few words.'; end if;
  insert into public.tavern (kind, name, data) values ('keeper', 'Tavern Keeper', jsonb_build_object('type', 'notice', 'title', t, 'text', x)) returning id into nid;
  return nid;
end $$;
revoke all on function public.post_notice(text, text) from public, anon;
grant execute on function public.post_notice(text, text) to authenticated;

-- Who a minted card is, in its maker's own words (what they typed under the name when they ordered it), for the card shown from the Tavern.
create or replace function public.card_about(p_card bigint) returns text
language sql stable security definer set search_path = public
as $$
  select public.chat_filter(btrim(o.brief->>'about')) from public.card_requests r join public.card_orders o on o.request = r.id
  where auth.uid() is not null and r.card = p_card and r.status = 'approved' and btrim(coalesce(o.brief->>'about', '')) <> ''
    and exists (select 1 from public.minted_cards c where c.id = p_card and c.live)
  order by o.id desc limit 1;
$$;
revoke all on function public.card_about(bigint) from public, anon;
grant execute on function public.card_about(bigint) to authenticated;
