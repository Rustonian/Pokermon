-- The free Arcade's high scores: three initials, no account. Safe to run twice.
-- Stands alone: it reads and writes nothing of the card game's (players, coins, trophies, arcade_plays).
-- Players can only reach it through the three functions at the bottom.
-- To take a score down: delete its row in the table arcade_free_scores.
create table if not exists public.arcade_free_runs (   -- one row for every game started; the server times it
  id uuid primary key default gen_random_uuid(),
  machine text not null,
  who text,                                            -- a scrambled network address, only to slow down floods
  started_at timestamptz not null default now(),
  used boolean not null default false
);
create index if not exists arcade_free_runs_who on public.arcade_free_runs (who, started_at);
create index if not exists arcade_free_runs_started on public.arcade_free_runs (started_at);
create table if not exists public.arcade_free_scores (
  id bigint generated always as identity primary key,
  machine text not null,
  initials text not null check (initials ~ '^[A-Z]{3}$'),
  score int not null check (score > 0),
  at timestamptz not null default now()
);
create index if not exists arcade_free_scores_top on public.arcade_free_scores (machine, score desc, id);
create index if not exists arcade_free_scores_week on public.arcade_free_scores (machine, at);
alter table public.arcade_free_runs enable row level security;
alter table public.arcade_free_scores enable row level security;
revoke all on public.arcade_free_runs, public.arcade_free_scores from public, anon, authenticated;

-- the most a machine can pay: some points at once, and so many a second. Well above any real game, so only fakes are refused
create or replace function public.arcade_free_most(p_machine text, p_secs numeric) returns numeric
language sql immutable set search_path = public as $$
  select case p_machine when 'trebuchet' then 60 + 12 * p_secs when 'pizza' then 10 + 2 * p_secs
    when 'labyrinth' then 5000 + 150 * p_secs when 'fullhouse' then 12000 + 150 * p_secs end
$$;
create or replace function public.arcade_free_week() returns timestamptz   -- Monday, midnight Central
language sql stable set search_path = public as $$
  select date_trunc('week', now() at time zone 'America/Chicago') at time zone 'America/Chicago'
$$;

-- every machine's top ten, this week's and all time. Ties go to whoever got there first
create or replace function public.arcade_free_boards() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_object_agg(m, jsonb_build_object(
    'week', (select coalesce(jsonb_agg(jsonb_build_object('i', t.initials, 's', t.score) order by t.score desc, t.id), '[]'::jsonb)
             from (select * from public.arcade_free_scores where machine = m and at >= public.arcade_free_week() order by score desc, id limit 10) t),
    'all',  (select coalesce(jsonb_agg(jsonb_build_object('i', t.initials, 's', t.score) order by t.score desc, t.id), '[]'::jsonb)
             from (select * from public.arcade_free_scores where machine = m order by score desc, id limit 10) t)))
  from unnest(array['trebuchet', 'pizza', 'labyrinth', 'fullhouse']) m
$$;

create or replace function public.arcade_free_start(p_machine text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  w text := md5(coalesce(split_part(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for', ',', 1), '?') || current_date::text);
  r uuid;
begin
  if public.arcade_free_most(p_machine, 0) is null then raise exception 'There is no such machine.'; end if;
  if (select count(*) from public.arcade_free_runs where who = w and started_at > now() - interval '1 hour') >= 200 then raise exception 'Too many games. Try again later.'; end if;
  delete from public.arcade_free_runs where started_at < now() - interval '1 day';
  insert into public.arcade_free_runs (machine, who) values (p_machine, w) returning id into r;
  return r;
end $$;

-- puts a finished game on the board. The answer is the boards plus the places it took (null when it is not in a top ten)
create or replace function public.arcade_free_enter(p_run uuid, p_initials text, p_score int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r public.arcade_free_runs;
  i text := upper(trim(coalesce(p_initials, '')));
  n bigint;
  wk int;
  al int;
begin
  if i !~ '^[A-Z]{3}$' then raise exception 'Three letters, please.'; end if;
  if i = any (array['ASS','FUK','FUC','FUX','FCK','FKU','FAG','FGT','NIG','NGR','NGA','KKK','CUM','CUN','CNT','DIK','DIC','DCK','COK','COC','TIT','JIZ','SEX','SLT','HOE','WTF','STD','KYS','RAP','GAS','JEW','JAP','GOK','SPC','SPK','KIK','NAZ','POO','PEE','PIS','SHT','TWT','VAG','PUS','HIV','ISI'])
    then raise exception 'Try other letters.'; end if;
  select * into r from public.arcade_free_runs where id = p_run for update;
  if not found or r.used then raise exception 'That game is already on the books.'; end if;
  if p_score is null or p_score < 1 or p_score > public.arcade_free_most(r.machine, extract(epoch from now() - r.started_at)::numeric) then raise exception 'That score does not add up.'; end if;
  update public.arcade_free_runs set used = true where id = r.id;
  insert into public.arcade_free_scores (machine, initials, score) values (r.machine, i, p_score) returning id into n;
  select 1 + count(*) into wk from public.arcade_free_scores where machine = r.machine and at >= public.arcade_free_week() and id <> n and score >= p_score;
  select 1 + count(*) into al from public.arcade_free_scores where machine = r.machine and id <> n and score >= p_score;
  return jsonb_build_object('boards', public.arcade_free_boards(), 'week', case when wk <= 10 then wk end, 'all', case when al <= 10 then al end);
end $$;

revoke all on function public.arcade_free_most(text, numeric), public.arcade_free_week(), public.arcade_free_boards(), public.arcade_free_start(text), public.arcade_free_enter(uuid, text, int) from public, anon, authenticated;
grant execute on function public.arcade_free_boards(), public.arcade_free_start(text), public.arcade_free_enter(uuid, text, int) to anon, authenticated;
