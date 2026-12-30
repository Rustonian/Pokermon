# The Motley52 Arcade (branch `arcade-site`)

The site at arcade.motley52.com. Free play, no account, best scores kept on each device. It shares nothing with the
card game: no sign-in, no coins, no database. **Never merge this branch into main**; Netlify serves it as it is.

The three games came from `tavern/` on main (build 438). Only their pages (`index.html`) and `arcade/cabinet.js`,
which stands in for coins and credits, differ; the labyrinth's `ROOT` path does too.
Tests: `for g in trebuchet pizza-tavern magic-labyrinth; do node $g/tests.js; done`
