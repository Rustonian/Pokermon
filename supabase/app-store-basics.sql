-- before decks (section 34)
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
  if exists (select 1 from public.chat_mutes where user_id = p_opponent and other = me) then raise exception '% isn''t taking challenges from you.', them; end if;   -- blocked (section 67)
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

-- ask p_other to be connected, labelling them p_kind ('friend' or 'foe'). If they had already asked you, this accepts.
-- Returns 'out' (sent) or 'friend' (connected).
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
  if exists (select 1 from public.chat_mutes where user_id = p_other and other = me) then raise exception 'That player isn''t taking requests from you.'; end if;   -- blocked (section 67)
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

-- 67. Report, Block and Delete my account (Ruston, Jan 2 2027: the first step toward the App Store) ------------------------
--   Block: the Mute from Dec 16 under a new name (chat_mutes, chat_mute). It already hid a player's messages and kept them off your
--   gauntlets and mentions; now they also can't challenge you or send you a friend request (challenge in section 8, friend_request above).
--   Report: report_send() writes a line into feedback, so it lands in the admin's Feedback list with the rest. The words reported are read
--   here from the message itself, so nobody can report words that were never said. 20 reports a day each.
--   Delete my account: delete_account() removes the sign-in, and everything tied to the account goes with it (every table hangs off
--   profiles with on delete cascade): profile, crest, coins, chat, friends, games and results. Minted cards stay in the Motley Deck
--   without a maker, and tournament brackets keep an empty place. Refused while the player is in a tournament that has started and
--   not ended, so a bracket is never left with a hole mid-round; the Regulars and the last admin can't be deleted.
create or replace function public.report_send(p_user uuid, p_kind text, p_ref text, p_why text, p_note text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  mine text; them text; said text; what text;
begin
  select username into mine from public.profiles where id = me;
  if me is null or mine is null then raise exception 'Sign in first.'; end if;
  if p_kind is null or p_kind not in ('player', 'tavern', 'chat', 'card') then raise exception 'Report what?'; end if;
  if p_why is null or p_why not in ('abuse', 'hate', 'sexual', 'spam', 'cheat', 'other') then raise exception 'Pick a reason.'; end if;
  if (select count(*) from public.feedback where user_id = me and context ? 'report' and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That''s a lot of reports for one day. Send feedback from Settings if there is more to tell.';
  end if;
  if p_kind = 'tavern' then
    select t.user_id, coalesce(t.body, t.data ->> 'gif', '(no words)') into p_user, said from public.tavern t where t.id = p_ref::bigint and t.kind = 'say';
    if p_user is null then raise exception 'That message is gone already.'; end if;
  elsif p_kind = 'chat' then
    select c.user_id, c.body into p_user, said from public.game_chat c where c.id = p_ref::bigint and me in (c.p1, c.p2);
    if p_user is null then raise exception 'That message is gone already.'; end if;
  elsif p_kind = 'card' then
    select m.maker into p_user from public.minted_cards m where m.id = p_ref::bigint;
    if not found then raise exception 'That card is gone already.'; end if;
  end if;
  if p_user = me then raise exception 'That one is yours.'; end if;
  select username into them from public.profiles where id = p_user;
  if them is null and p_kind <> 'card' then raise exception 'That player is no longer here.'; end if;
  what := case p_kind when 'tavern' then 'a Tavern message' when 'chat' then 'a game chat message' when 'card' then 'minted card ' || p_ref else 'the player' end;
  insert into public.feedback (user_id, name, message, context)
  values (me, mine,
    left('REPORT of ' || coalesce(them, 'a player who left') || ' (' || what || '): ' || p_why
      || case when said is not null then '. They wrote: "' || said || '"' else '' end
      || case when nullif(btrim(coalesce(p_note, '')), '') is not null then '. Note: ' || btrim(p_note) else '' end, 2000),
    jsonb_build_object('report', jsonb_build_object('user', p_user, 'name', them, 'kind', p_kind, 'ref', p_ref, 'why', p_why)));
end $$;

revoke all on function public.report_send(uuid, text, text, text, text) from public, anon;

grant execute on function public.report_send(uuid, text, text, text, text) to authenticated;

create or replace function public.delete_account(p_name text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  mine text;
begin
  select username into mine from public.profiles where id = me;
  if me is null then raise exception 'Sign in first.'; end if;
  if mine is not null and lower(btrim(coalesce(p_name, ''))) <> lower(mine) then raise exception 'Type your username exactly to delete the account.'; end if;
  if public.is_regular(me) then raise exception 'The Regulars stay.'; end if;
  if exists (select 1 from public.chat_admins where user_id = me) and (select count(*) from public.chat_admins) = 1 then
    raise exception 'You are the only admin. Make someone else an admin first.';
  end if;
  if exists (select 1 from public.tourney_entries e join public.tourneys t on t.id = e.tourney where e.user_id = me and t.status = 'live') then
    raise exception 'You are in a tournament that is under way. Delete your account once it has ended.';
  end if;
  delete from auth.users where id = me;
end $$;

revoke all on function public.delete_account(text) from public, anon;

grant execute on function public.delete_account(text) to authenticated;
