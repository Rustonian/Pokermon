-- A one-night tournament's call goes to everyone who may enter, ranked game or not (Ruston, Dec 31, 2026, 6:42pm).
-- The upgrade for a database on build 475: one piece of tourney_notice_due changed in place, as in schema.sql. Safe to run twice.
do $do$
declare src text := pg_get_functiondef('public.tourney_notice_due(timestamptz)'::regprocedure); was text := ' and public.ranked_games(p.id) >= 1))';
begin
  if position(was in src) = 0 then return; end if;   -- already done
  execute replace(src, was, '))');
end $do$;
