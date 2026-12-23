# Motley52

A 2-player online card battle: fantasy creatures powered by a standard deck of playing cards.

- `data.js` — the character roster and Activity cards (edit this to change cards)
- `engine.js` — the rules
- `app.js`, `index.html`, `style.css` — the game page and online play
- `chat.js` — the message box, sending, typing, replies and gestures shared by the Tavern and a game's chat
- `update.js`, `version.json` — keeps open copies of the game on the newest build (bump `?v=` in `index.html`, `V` in `emoji.js` and `version.json` together)
- `emoji/icons.pack` — every icon in one file that devices keep until the artwork changes. After adding or changing an icon run `tools/emoji-png.py`, then `tools/icon-pack.py`
- `tests/run.js` — safety checks to run before every merge: `node tests/run.js` (quick) or `node tests/run.js full`
- `push.js`, `sw.js`, `supabase/functions/turn-push` — "your turn" notifications for players who switch them on (see `supabase/SETUP.md`)
- Tomatoes (looks only): the tomatoes section of `app.js`; `supabase/functions/tomato-push` sends the once-an-hour notification
- `crest.js` — player crests: the picks and how a crest is drawn (looks only). Coins: the coins section of `app.js` (locked pieces are bought on the crest page; there is no separate merchant), section 16 of `supabase/schema.sql` (prices are in the `shop_items` table)
- Live chat in games and the Tavern chat room: the chat sections of `app.js`, section 13 of `supabase/schema.sql` (see `supabase/SETUP.md`)
- Tavern beers (looks only, 1 coin each): the beers section of `app.js`, section 17 of `supabase/schema.sql`; the mugs in `emoji/beer/` are built from the game's 🍺 by `tools/make-beers.py`
- The Tavern Keeper's nightly word on a daily tournament: `tourney_recap()` (section 31 of `supabase/schema.sql`, pg_cron job `tourney-recap`) posts the day's facts in the Tavern when its matches end (`tourneys.close_hour`), and `recap.js` writes what she says from them.
- The Tavern Regulars (ten house players who keep the Tavern lively; friendlies only): section 19 of `supabase/schema.sql`, `supabase/functions/tavern-keeper` (who they are: `regulars.ts`). After changing `data.js`, `engine.js` or `ai.js`, run `node tools/sync-keeper.js` and redeploy tavern-keeper (see `supabase/SETUP.md`)
- Phones play from the home screen only: in a phone or tablet browser every page shows the lock screen (`renderLock` in `app.js`, styles at the end of `style.css`); computers play in the browser. `?web=1` lets a tester through on that device
- Navigation (signed in): a tab bar on every page outside a game, Games, Tavern, Ranks and You (`navHtml` in `app.js`). Games is the home screen (`renderGamesTab`), Play is the one sheet for starting any game (`showNewDuel`), Ranks holds the leaderboard, cards and rules (`renderLibrary`), You is your profile (`renderYou`), and every setting lives in one sheet (`showSettings`)
- Accounts only: every game (friends, computer, one device) needs a signed-in player (`needAcct` in `app.js`)
- The Arcade (not linked from the app yet; the page is `/arcade/`): `arcade/` is the room with the machines, `tavern/trebuchet/` is Trebuchet of the Dead, `tavern/pizza-tavern/` is Pizza Tavern and `tavern/magic-labyrinth/` is Magic Labyrinth. A coin buys 3 credits on one machine and each game uses 1 (`arcade/cabinet.js`, section 26 of `supabase/schema.sql`). High scores: every game's score is saved when it ends, and the three best players on a machine hold its gold, silver and bronze trophy (zombie, beer or Minotaur) in their Trophy Cabinet for as long as they stay in the top three (`arcade_plays`, `arcade_top` and `arcade_trophies` in section 10, `TROPHIES` in `app.js`, art made by `tools/make-trophies.py`). The card game loads none of the arcade's own files. Each machine has its own checks: `node tavern/trebuchet/tests.js`, `node tavern/pizza-tavern/tests.js`, `node tavern/magic-labyrinth/tests.js`
- `account.js`, `config.js`, `supabase/schema.sql` — optional accounts, game history and leaderboard (see `supabase/SETUP.md`)

Play: open the site, tap **Create game**, and send your friend the link, or tap **Play vs computer** to try it alone. Add `?local=1` to practice on one device.
- Motley Poker (the poker room in the Tavern; server in `supabase/functions/poker-table`, section 38 of `supabase/schema.sql`): `poker/poker.js` is the table rules (seats, bets, pot, turns; `node poker/tests.js` checks them). `poker/index.html`, `table.src.js` and `table.css` are a table against the computer with practice coins. It uses the duel screen's own code and `style.css`: after changing `app.js`, `emoji.js` or `table.src.js`, run `tools/poker-page.py` to remake `poker/table.js` (add a file name to pack the page into one file). It runs every card through `engine.js`, whose `st.tbl` hooks do nothing in a normal game.
