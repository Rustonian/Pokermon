-- Jan 1 2027 (Ruston): build 480, the Tavern Keeper minds the talk. Safe to run twice; deletes nothing.
-- The same text as in schema.sql (section 13).

-- The Tavern Keeper minds the talk (Jan 1 2027, Ruston). A word list only, nobody reads the chat.
-- Every word on chat_words has a level (edit the table in the Table Editor; lower case letters only):
--   1  a watch word: the message stays as written, and the Keeper may tell the player to mind their tongue
--   2  a swear: posted as typed in the Tavern (no stars since Jan 1 2027, Ruston: don't ban cuss words), and the Keeper may say
--      something. Still refused in usernames and on minted cards (chat_filter)
--   3  a slur: the whole message is wiped before anyone sees it, and the Keeper says so
-- She speaks as an ordinary chat line (kind 'say', no user_id, name 'Tavern Keeper'), naming the player. For levels 1 and 2
-- about one time in three, and never within 3 minutes of her last word. Her lines are in keeper_says ({name} is the player).
-- Wiped messages are kept in chat_wipes, for admins only, so a ban can be judged later.
alter table public.chat_words add column if not exists level smallint not null default 2;
do $$ begin
  alter table public.chat_words add constraint chat_words_level_check check (level between 1 and 3);
exception when duplicate_object then null; end $$;
update public.chat_words set level = 3
  where word in ('nigger', 'nigga', 'faggot', 'fag', 'retard', 'spic', 'chink', 'kike', 'wetback', 'tranny', 'dyke') and level <> 3;
insert into public.chat_words (word, level) values
  ('damn', 1), ('goddamn', 1), ('hell', 1), ('crap', 1), ('piss', 1), ('ass', 1), ('arse', 1), ('jackass', 1), ('dumbass', 1),
  ('boob', 1), ('tit', 1), ('penis', 1), ('vagina', 1), ('horny', 1), ('sexy', 1), ('porn', 1), ('nude', 1), ('wanker', 1),
  ('douche', 1), ('turd', 1), ('skank', 1), ('hooker', 1), ('stfu', 1), ('wtf', 1)
on conflict do nothing;

-- levels 2 and 3 starred out: used to refuse usernames and words on minted cards, no longer on what is said in the Tavern
create or replace function public.chat_filter(s text) returns text
language plpgsql stable set search_path = public
as $$
declare w text;
begin
  for w in select word from public.chat_words where level >= 2 loop
    s := regexp_replace(s, '\m' || w || '(s|es|ed|ing|er|ers|y|ty)?\M', '****', 'gi');
  end loop;
  return s;
end $$;
revoke all on function public.chat_filter(text) from public, anon, authenticated;

-- the highest level of any listed word in a message, 0 when it is clean
create or replace function public.chat_level(s text) returns int
language sql stable set search_path = public
as $$
  select coalesce(max(w.level), 0)::int from public.chat_words w
  where coalesce(s, '') ~* ('\m' || w.word || '(s|es|ed|ing|er|ers|y|ty)?\M');
$$;
revoke all on function public.chat_level(text) from public, anon, authenticated;

create table if not exists public.chat_wipes (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  name text,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists chat_wipes_user on public.chat_wipes (user_id);
alter table public.chat_wipes enable row level security;
revoke all on public.chat_wipes from anon, authenticated;

create table if not exists public.keeper_says (
  id int generated always as identity primary key,
  kind text not null check (kind in ('hush', 'wipe')),
  line text not null unique check (char_length(line) between 5 and 150)
);
alter table public.keeper_says enable row level security;
revoke all on public.keeper_says from anon, authenticated;
insert into public.keeper_says (kind, line) values
  ('hush', 'Watch your tongue, {name}. I run a tavern, not a pirate ship.'),
  ('hush', 'Easy, {name}. There are ladies and goblins present.'),
  ('hush', '{name}, keep it up and you are drinking from the mop bucket.'),
  ('hush', 'Quiet down, {name}. The orc in the corner is trying to read.'),
  ('hush', 'Mind your manners, {name}. I have thrown out bigger than you.'),
  ('hush', '{name}, my grandmother drinks here. She would box your ears.'),
  ('hush', 'That mouth, {name}. Did a troll raise you?'),
  ('hush', 'Simmer down, {name}, or the next round is dishwater.'),
  ('hush', '{name}, say that again and I water down your ale for a month.'),
  ('hush', 'Language, {name}. This is a respectable hole in the wall.'),
  ('hush', 'I heard that, {name}. I hear everything back here.'),
  ('hush', '{name}, the swear jar is nearly full, and most of it is yours.'),
  ('hush', 'Hush now, {name}. You are scaring the new folk.'),
  ('hush', '{name}, one more like that and you are on mop duty.'),
  ('hush', 'Behave, {name}. I keep a ladle back here and I know how to use it.'),
  ('wipe', 'I wiped that one off the board, {name}. None of that talk in my tavern.'),
  ('wipe', 'Not in here, {name}. That one went out with the slop.'),
  ('wipe', '{name}, that is not welcome under this roof. Gone. Mind yourself.'),
  ('wipe', 'Scrubbed it, {name}. Say it again and you can find another tavern.'),
  ('wipe', 'That kind of talk gets the rag, {name}. Consider this your warning.')
on conflict do nothing;

-- the Keeper's word to a player, if she has one. Never stops a message: any failure here is swallowed.
create or replace function public.keeper_hush(p_user uuid, p_name text, p_level int) returns void
language plpgsql security definer set search_path = public
as $$
declare
  last_at timestamptz; last_line text; ln text;
begin
  if coalesce(p_level, 0) < 1 or p_user is null or p_name is null or public.is_regular(p_user) then return; end if;
  select t.created_at, t.body into last_at, last_line from public.tavern t
    where t.kind = 'say' and t.user_id is null and t.name = 'Tavern Keeper' order by t.id desc limit 1;
  if p_level >= 3 then
    if last_at > now() - interval '20 seconds' then return; end if;
  elsif last_at > now() - interval '3 minutes' or random() >= 0.34 then return;
  end if;
  select k.line into ln from public.keeper_says k where k.kind = case when p_level >= 3 then 'wipe' else 'hush' end
    order by (replace(k.line, '{name}', '@' || p_name) is not distinct from last_line), random() limit 1;
  if ln is null then return; end if;
  insert into public.tavern (kind, user_id, name, body, data)
  values ('say', null, 'Tavern Keeper', left(replace(ln, '{name}', '@' || p_name), 200),
    jsonb_build_object('keeper', true, 'at', jsonb_build_array(jsonb_build_object('id', p_user, 'name', p_name))));
exception when others then null;
end $$;
revoke all on function public.keeper_hush(uuid, text, int) from public, anon, authenticated;

-- say something in the Tavern; returns the new line's id (null when the Keeper wiped it: a word of the worst kind)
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
  lvl int;
begin
  select username into nm from public.profiles where id = me;
  if me is null or nm is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from public.chat_bans where user_id = me) then raise exception 'You can''t post in the Tavern.'; end if;
  if t = '' then raise exception 'Type a message first.'; end if;
  if exists (select 1 from public.tavern where user_id = me and kind = 'say' and created_at > now() - interval '3 seconds') then
    raise exception 'Easy there. One message every few seconds.';
  end if;
  lvl := public.chat_level(t);
  if lvl >= 3 then   -- the worst: never posted. Kept for admins, and the Keeper says why it is gone
    insert into public.chat_wipes (user_id, name, body) values (me, nm, t);
    perform public.keeper_hush(me, nm, lvl);
    return null;
  end if;
  at := public.tavern_mentions(t, me);   -- swears are posted as typed (Ruston, Jan 1 2027): chat_filter no longer runs here
  insert into public.tavern (kind, user_id, name, body, data)
  values ('say', me, nm, t, nullif(jsonb_strip_nulls(jsonb_build_object('at', at))
    || coalesce(nullif(current_setting('motley.re', true), '')::jsonb, '{}'::jsonb), '{}'::jsonb)) returning id into nid;   -- motley.re: set by tavern_reply
  perform public.tavern_prune();
  perform public.keeper_hush(me, nm, lvl);
  return nid;
end $$;
revoke all on function public.tavern_say(text) from public, anon;
grant execute on function public.tavern_say(text) to authenticated;
