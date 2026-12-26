-- TARPIT ONLY (iiyknssocwzytscaqtvp): the pictures of the icon style test. Only the function icon-test reads or writes it.
create table if not exists public.icon_tests (
  id bigint generated always as identity primary key,
  n int not null check (n between 1 and 20),
  note text not null check (char_length(note) between 1 and 140),
  state text not null default 'busy' check (state in ('busy', 'done', 'error')),
  error text, pic text, verdict jsonb, good boolean, tokens int, ms int,
  made timestamptz not null default now()
);
alter table public.icon_tests enable row level security;
revoke all on public.icon_tests from anon, authenticated;
