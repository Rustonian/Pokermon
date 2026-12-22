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
- Decks: the Space Bar deck is `SPACE` in `data.js` (notes at the top of that file), its poker hands and powers are in `engine.js` (`handOf`, `handBonus`, `powerBonus`), and dealing it (it is free and comes with the game) is the decks section of `app.js` and section 34 of `supabase/schema.sql`. `supabase/after-christmas.sql` is the database update for this release: run it before the site update goes out (`tools/schema-diff.py` makes it)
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
- The Space Bar's badges and drinks: `space.js` (lists), the Space Bar's badges in `engine.js`, sections 17 and 35 of `supabase/schema.sql`; its glasses and drinks in `emoji/beer/` are built by `tools/make-space-drinks.py`. Its two table tops (Nebula felt, Space sky) are in `app.js` (`SPACE_FELTS`) and `style.css`.
- Hidden features (Dec 20): built but closed to players. `features` and `testers` in `supabase/schema.sql` (just before section 10); `featOk` in `app.js`. A tester sees every closed feature. Open one for everyone: `update public.features set open = true where name = 'hosted_tournaments';`. Add a tester: `insert into public.testers (user_id) select id from public.profiles where username = 'NAME';`
- Player-hosted tournaments (hidden, Dec 20): section 36 of `supabase/schema.sql`, the "player-hosted tournaments" section of `app.js` (Ranks, Tournaments; tiles on the Games tab; `renderHosted`), and `supabase/functions/tourney-notice` (email and push for invites, match days, reminders, winnings and refunds; deploy it and it runs every 10 minutes)
