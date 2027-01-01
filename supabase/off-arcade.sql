-- Jan 1 2027 (Ruston): build 478. Safe to run twice; deletes nothing.
--   A player who is off the board (board_out) is not on any arcade machine's top three, for anyone: no arcade trophy,
--   no Tavern line for their scores. Their scores stay in arcade_plays and they still see their own best.
--   arcade_state says 'off' so the game over card can say so. To put someone back: delete their board_out row.
-- The same text as in schema.sql (sections 10 and 26).

create or replace function public.arcade_top(p_machine text)
returns table (place int, user_id uuid, username text, score int, at timestamptz)
language sql stable security definer set search_path = public
as $$
  with best as (
    select distinct on (a.user_id) a.user_id, a.score, a.ended_at
    from public.arcade_plays a where a.machine = p_machine and a.score > 0
      and not public.board_off(a.user_id)   -- off the board (board_out): never on a machine's top three, so no arcade trophy and no Tavern line
    order by a.user_id, a.score desc, a.ended_at asc, a.id asc
  )
  select (row_number() over (order by b.score desc, b.ended_at asc, b.user_id))::int, b.user_id, p.username, b.score, b.ended_at
  from best b join public.profiles p on p.id = b.user_id
  order by 1 limit 3
$$;
revoke all on function public.arcade_top(text) from public, anon, authenticated;

create or replace function public.arcade_state() returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'coins', public.coin_balance(auth.uid()),
    'per_coin', 1,
    'off', public.board_off(auth.uid()),   -- off the board: this player's scores are kept but never shown on a machine's top three
    'credits', (select jsonb_object_agg(m, coalesce((select c.credits from public.arcade_credits c where c.user_id = auth.uid() and c.machine = m), 0))
                from unnest(public.arcade_machines()) m),
    'best', (select jsonb_object_agg(m, coalesce((select max(a.score) from public.arcade_plays a where a.user_id = auth.uid() and a.machine = m), 0))
             from unnest(public.arcade_machines()) m),
    'top', (select jsonb_object_agg(m, coalesce((select jsonb_agg(jsonb_build_object('place', t.place, 'id', t.user_id, 'name', t.username, 'score', t.score) order by t.place)
                                                  from public.arcade_top(m) t), '[]'::jsonb))
            from unnest(public.arcade_machines()) m)) end
$$;
revoke all on function public.arcade_state() from public, anon;
grant execute on function public.arcade_state() to authenticated;
