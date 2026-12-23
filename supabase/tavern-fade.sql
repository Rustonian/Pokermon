-- Upgrade for the Tavern fade (Dec 23): the changed tavern_prune (section 13) and section 53 of schema.sql.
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
