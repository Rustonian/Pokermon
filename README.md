# The Motley52 Arcade (branch `arcade-site`)

The site at arcade.motley52.com. Free play, no account. Your own best stays on your device; the top tens
(this week and all time) take three initials and live in two tables of their own (`supabase/free-scores.sql`, run it
on the live database before this goes live). It shares nothing with the card game: no sign-in, no coins. **Never merge this branch into main**; Netlify serves it as it is.

The three games came from `tavern/` on main (build 438). Only their pages (`index.html`) and `arcade/cabinet.js`,
which stands in for coins and credits, differ; the labyrinth's `ROOT` path does too. Grand Pip Falls (called Full House until Dec 31; its machine id in the code and the database is still `fullhouse`) was made here. On the Tarpit's copy, `arcade/config.js`
holds the Tarpit's database address instead of the live one.
Tests: `for g in trebuchet pizza-tavern magic-labyrinth grand-pip-falls; do node $g/tests.js; done`
