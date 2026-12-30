-- Win and loss streaks go by when each game ended, not when its result was saved (Dec 29, 2026). Section 4 of schema.sql.
-- Safe to run twice. Same columns as before, so nothing that reads the leaderboard changes.
create or replace view public.leaderboard with (security_invoker = true) as
select p.id, p.username,
       count(*) filter (where m.winner = p.id and m.ranked)::int as wins,   -- first game per pair per day only, this year
       count(*) filter (where m.loser = p.id and m.ranked)::int as losses,
       max(m.played_at) as last_played,
       (select (case when bool_or(q.won) filter (where q.rn = 1) then 1 else -1 end
                * (coalesce(min(q.rn) filter (where q.won <> q.first_won), count(*) + 1) - 1))::int
        from (select (m2.winner = p.id) as won,
                     row_number() over (order by coalesce(m2.ended_at, m2.played_at) desc, m2.played_at desc, m2.game_id) as rn,
                     first_value(m2.winner = p.id) over (order by coalesce(m2.ended_at, m2.played_at) desc, m2.played_at desc, m2.game_id) as first_won
              from public.matches m2 where p.id in (m2.winner, m2.loser)) q) as streak,
       (select round((percentile_cont(0.5) within group (order by (m3.stats->'p'->(p.id::text)->>'ms')::numeric / 1000 / (m3.turns / 2.0)))::numeric, 1)
        from public.matches m3
        where p.id in (m3.winner, m3.loser) and m3.turns >= 4 and (m3.stats->'p'->(p.id::text)->>'ms') is not null) as pace,
       p.crest,
       max(coalesce(m.ended_at, m.played_at)) filter (where m.winner = p.id and m.ranked) as reached  -- for ties
from public.profiles p
join public.matches m on p.id in (m.winner, m.loser)
where coalesce(m.ended_at, m.played_at) >= public.board_from('year')
group by p.id, p.username, p.crest;
