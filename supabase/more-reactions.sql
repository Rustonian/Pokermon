-- Jan 1 2027 (Ruston): build 483. More reactions. Safe to run twice; deletes nothing.
--   Nine on a message's bar now: the six from before, then ❗ (bang), 🔥 (fire) and 💯 (hundred). A + at the end of the bar opens the rest,
--   33 more, in the Tavern and in a game's chat alike. The list lives in one place, public.react_kinds() (section 22), and the two
--   functions check against it; the checks on the tables are gone, since players can only get in through the functions.
--   New: six of your own on one message at most, so nobody buries a message in icons. Nothing already given is changed or deleted.
-- The same text as in schema.sql (sections 22, 25 and 66).

-- every reaction there is (Jan 1 2027, section 66): the nine on a message's bar, then the ones behind its +. The same list as RX and RX_MORE in app.js
create or replace function public.react_kinds() returns text[] language sql immutable as $$
  select array['like', 'dislike', 'heart', 'beer', 'laugh', 'smh', 'bang', 'fire', 'hundred', 'clap', 'hooray', 'pray', 'flex', 'shake', 'fist', 'rofl', 'phew', 'cool', 'loveeyes', 'party', 'smirk', 'hmm', 'yikes', 'blush', 'scream', 'mindblown', 'cry', 'huff', 'rage', 'sleepy', 'clown', 'skull', 'poop', 'eyes', 'crown', 'trophy', 'goat', 'bullseye', 'joker', 'clover', 'zap', 'heartbreak']::text[]
$$;

alter table public.tavern_reacts drop constraint if exists tavern_reacts_kind_check;
alter table public.game_chat_reacts drop constraint if exists game_chat_reacts_kind_check;

create or replace function public.tavern_react(p_id bigint, p_kind text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not (p_kind = any (public.react_kinds())) then raise exception 'Unknown reaction.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'You can''t react in the Tavern.'; end if;
  if not exists (select 1 from public.tavern where id = p_id and kind in ('say', 'keeper')) then raise exception 'That message is gone.'; end if;
  if exists (select 1 from public.tavern_reacts where line_id = p_id and user_id = me and kind = p_kind) then
    delete from public.tavern_reacts where line_id = p_id and user_id = me and kind = p_kind;
    return false;
  end if;
  if p_kind in ('like', 'dislike') then
    delete from public.tavern_reacts where line_id = p_id and user_id = me and kind = case p_kind when 'like' then 'dislike' else 'like' end;
  end if;
  if (select count(*) from public.tavern_reacts where line_id = p_id and user_id = me) >= 6 then raise exception 'Six reactions on one message is plenty. Take one back first.'; end if;
  insert into public.tavern_reacts (line_id, user_id, kind) values (p_id, me, p_kind);
  return true;
end $$;
revoke all on function public.tavern_react(bigint, text) from public, anon;
grant execute on function public.tavern_react(bigint, text) to authenticated;

create or replace function public.game_react(p_id bigint, p_kind text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if not (p_kind = any (public.react_kinds())) then raise exception 'Unknown reaction.'; end if;
  if not exists (select 1 from public.game_chat c
                 where c.id = p_id and me in (c.p1, c.p2)) then raise exception 'That message is gone.'; end if;
  if exists (select 1 from public.game_chat_reacts where line_id = p_id and user_id = me and kind = p_kind) then
    delete from public.game_chat_reacts where line_id = p_id and user_id = me and kind = p_kind;
    return false;
  end if;
  if p_kind in ('like', 'dislike') then
    delete from public.game_chat_reacts where line_id = p_id and user_id = me and kind = case p_kind when 'like' then 'dislike' else 'like' end;
  end if;
  if (select count(*) from public.game_chat_reacts where line_id = p_id and user_id = me) >= 6 then raise exception 'Six reactions on one message is plenty. Take one back first.'; end if;
  insert into public.game_chat_reacts (line_id, user_id, kind) values (p_id, me, p_kind);
  return true;
end $$;
revoke all on function public.game_react(bigint, text) from public, anon;
grant execute on function public.game_react(bigint, text) to authenticated;
