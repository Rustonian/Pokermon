-- The New Year's Eve Tournament takes anyone with an account, ranked game or not (Ruston, Dec 31, 2026, 6:35pm).
-- The upgrade for a database on build 474: tourney_entry_check as in schema.sql. Other hosted tournaments still need a ranked game.
create or replace function public.tourney_entry_check(t public.tourneys, p_user uuid) returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.feature_ok(p_user, 'hosted_tournaments') then raise exception 'That tournament is not here.'; end if;
  if not public.tourney_allowed(t, p_user) then raise exception 'This tournament is invite only.'; end if;   -- never says which list: foes are a secret
  -- a one-night tournament (section 64) takes anyone with an account, ranked game or not (Ruston, Dec 31, 6:35pm)
  if public.ranked_games(p_user) < 1 and t.hourly_from is null then raise exception 'Play a ranked game first. Then thou art ready for a tournament.'; end if;
  if (select count(*) from public.tourney_entries e join public.tourneys x on x.id = e.tourney
      where e.user_id = p_user and x.hosted and x.status in ('open', 'live') and x.id <> t.id) >= 2 then
    raise exception 'You are already in 2 tournaments. Finish one first.';
  end if;
end $$;
revoke all on function public.tourney_entry_check(public.tourneys, uuid) from public, anon, authenticated;
