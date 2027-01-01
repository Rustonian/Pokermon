-- Upgrade for the Show me button in the first battle (Ruston, Jan 1 2027). Safe to run more than once.
-- One more step is counted: 'help', the first push of Show me on a newcomer's device. Nothing else changes (section 62 of schema.sql).
create or replace function public.step_count(p_step text, p_src text, p_phone boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_step is null or p_step not in ('visit', 'fight', 'help', 'fight_done', 'signup', 'duel', 'duel_done', 'home') then return; end if;
  if p_src is null or p_src not in ('page', 'dare', 'invite', 'home') then return; end if;
  insert into public.step_days as d (day, step, src, phone, n)
  values ((now() at time zone 'America/Chicago')::date, p_step, p_src, coalesce(p_phone, false), 1)
  on conflict (day, step, src, phone) do update set n = d.n + 1;
end $$;
revoke all on function public.step_count(text, text, boolean) from public;
grant execute on function public.step_count(text, text, boolean) to anon, authenticated;
