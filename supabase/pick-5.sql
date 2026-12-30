-- Motley52: Pick 5 takes the place of Wild Hearts (Dec 30, 2026). Made by tools/schema-diff.py against main. Apply right before the merge; safe to run twice.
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
  if p_teams is null or p_teams not in ('random', 'pick3', 'pick') then raise exception 'Pick a game mode.'; end if;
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

alter table public.tourneys drop constraint if exists tourneys_teams_check;

alter table public.tourneys add constraint tourneys_teams_check check (teams in ('random', 'pick3', 'pick'));

-- before decks (section 34)
create or replace function public.duel_throw(p_teams text default 'random', p_deck text default 'classic')
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text;
  did bigint;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'You can''t throw down a gauntlet in the Tavern.'; end if;
  if p_teams is null or p_teams not in ('random', 'pick3', 'pick') then raise exception 'Pick a game mode.'; end if;
  perform public.deck_check(me, p_deck);
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  perform public.duel_sweep();
  if exists (select 1 from public.duels where host = me and game is null) then raise exception 'Your gauntlet is already down.'; end if;
  insert into public.duels (host, host_name, teams, deck) values (me, nm, p_teams, p_deck) returning id into did;
  -- (no Tavern line any more: the Tavern is messages only; the open gauntlet shows on the duel board)
  return did;
end $$;

-- with an entry fee
create or replace function public.tourney_host(p_name text, p_teams text, p_format text, p_start date, p_visibility text, p_enter boolean default true, p_deck text default 'classic')
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  today date := (now() at time zone 'America/Chicago')::date;
  sl text; tid uuid;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'Sign in to host a tournament.'; end if;
  if not public.feature_ok(me, 'hosted_tournaments') then raise exception 'Hosting tournaments is not open yet.'; end if;
  if public.ranked_games(me) < 1 then raise exception 'Play a ranked game first. Then thou mayest host.'; end if;
  if exists (select 1 from public.regulars r where r.id = me) then raise exception 'The Regulars do not host.'; end if;
  if char_length(nm) < 3 or char_length(nm) > 40 then raise exception 'Give it a name of 3 to 40 letters.'; end if;
  if public.chat_filter(nm) <> nm then raise exception 'Pick another name. A word in that one is on the word filter.'; end if;
  if p_teams not in ('random', 'pick3', 'pick') then raise exception 'Pick a game mode.'; end if;
  perform public.deck_check(me, p_deck); -- the host has to own the deck
  if p_format not in ('double', 'single') then raise exception 'Pick single or double elimination.'; end if;
  if p_visibility not in ('public', 'friends', 'foes', 'both') then raise exception 'Pick who may enter.'; end if;
  if p_start is null or p_start < today + 2 or p_start > today + 30 then raise exception 'The start date must be 2 to 30 days from today.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('host:' || me::text, 0));
  if exists (select 1 from public.tourneys where host = me and hosted and status in ('open', 'live')) then
    raise exception 'You are already hosting a tournament. One at a time.';
  end if;
  sl := 'h-' || substr(md5(gen_random_uuid()::text), 1, 8);
  insert into public.tourneys (slug, name, size, match_hours, daily, tz, open_hour, close_hour, start_day, host, hosted, format, teams, visibility, deck)
  values (sl, nm, 32, 24, true, 'America/Chicago', 8, 22, p_start, me, true, p_format, p_teams, p_visibility, p_deck)
  returning id into tid;
  insert into public.tourney_seen (user_id, tourney, seen_at) values (me, tid, now()) on conflict do nothing;
  if p_enter then perform public.tourney_join(sl); end if;
  return sl;
end $$;
