-- Upgrade for the Tavern fade and threads (Dec 23): the changed tavern_prune (section 13) and section 53 of schema.sql.
create or replace function public.tavern_prune() returns void
language sql security definer set search_path = public
as $$
  delete from public.tavern where id in (
    select id from (select id, kind = 'say' as said, row_number() over (partition by kind = 'say' order by id desc) as n from public.tavern
      where data->>'pin' is distinct from 'true') x   -- a pinned message stays until it is unpinned (section 53)
    where n > case when said then 500 else 200 end)
    or (kind = 'beer' and created_at < now() - interval '15 minutes');
$$;
revoke all on function public.tavern_prune() from public, anon, authenticated;

-- 53. Pinned Tavern messages (Ruston, Dec 23, 2026) ---------------------------------------------------------------------
-- Tavern talk fades from the screen after a few minutes (app.js, "talk fades"). An admin can pin a message so it stays on top:
-- data.pin is true. On the Tavern Keeper's word, which is pinned by itself while it is her latest, data.pin = false takes it down.
create or replace function public.tavern_pin(p_id bigint, p_on boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.chat_admins where user_id = auth.uid()) then raise exception 'Only an admin can do that.'; end if;
  update public.tavern set data = coalesce(data, '{}'::jsonb) || jsonb_build_object('pin', coalesce(p_on, false)) where id = p_id and kind in ('say', 'keeper');
  if not found then raise exception 'That message is gone.'; end if;
end $$;
revoke all on function public.tavern_pin(bigint, boolean) from public, anon;
grant execute on function public.tavern_pin(bigint, boolean) to authenticated;

-- Threads: what a reply answers is written with the message (sections 13 and 50)
create or replace function public.tavern_say(p_text text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  t text := public.chat_tidy(p_text, 200);
  nm text;
  nid bigint;
  at jsonb;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'You can''t post in the Tavern.'; end if;
  if t = '' then raise exception 'Type a message first.'; end if;
  if exists (select 1 from public.tavern where user_id = me and kind = 'say' and created_at > now() - interval '3 seconds') then
    raise exception 'Easy there. One message every few seconds.';
  end if;
  t := public.chat_filter(t);
  at := public.tavern_mentions(t, me);
  insert into public.tavern (kind, user_id, name, body, data)
  values ('say', me, nm, t, nullif(jsonb_strip_nulls(jsonb_build_object('at', at))
    || coalesce(nullif(current_setting('motley.re', true), '')::jsonb, '{}'::jsonb), '{}'::jsonb)) returning id into nid;   -- motley.re: set by tavern_reply
  perform public.tavern_prune();
  return nid;
end $$;
create or replace function public.tavern_reply(p_text text, p_re bigint)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare nid bigint; re jsonb;
begin
  select jsonb_build_object('re', jsonb_build_object('id', o.id, 'uid', o.user_id, 'name', o.name)) into re from public.tavern o where o.id = p_re and o.kind = 'say';
  if re is null then raise exception 'That message is gone.'; end if;
  perform set_config('motley.re', re::text, true);
  nid := public.tavern_say(p_text);
  perform set_config('motley.re', '', true);
  return nid;
end $$;
