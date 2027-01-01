
-- 62. Step counts: how newcomers get from the front page to a duel (Ruston, Dec 31, 2026) ----------------------------------
-- One row per day, step, way in and kind of device, holding only a number. Nothing says who: no account, no device id, no address.
-- The site sends each step once per device, and only from devices that came in through the front page, a dare or a friend's invite
-- (app.js, "step counts"). Anyone can call step_count, so treat the numbers as a guide, not as accounts.
create table if not exists public.step_days (
  day date not null, step text not null, src text not null, phone boolean not null, n int not null default 0,
  primary key (day, step, src, phone)
);
alter table public.step_days enable row level security;
revoke all on public.step_days from public, anon, authenticated;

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

-- admins only: the totals for the last p_days days, today included, and the first day anything was counted
create or replace function public.admin_steps(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare v_from date := (now() at time zone 'America/Chicago')::date - (greatest(1, least(coalesce(p_days, 7), 366)) - 1);
begin
  if not public.is_admin() then raise exception 'Only an admin can do that.'; end if;
  return jsonb_build_object(
    'since', (select min(day) from public.step_days),
    'rows', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select step, src, phone, sum(n)::int as n from public.step_days where day >= v_from group by step, src, phone) x), '[]'::jsonb));
end $$;
revoke all on function public.admin_steps(int) from public, anon;
grant execute on function public.admin_steps(int) to authenticated;
