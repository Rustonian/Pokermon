# Turning on accounts and the leaderboard

The game runs without accounts until `config.js` has a Supabase URL and key.

1. Create a free project at supabase.com.
2. Open **SQL Editor**, paste all of `schema.sql`, and run it.
3. Open **Authentication > Sign In / Providers > Email** and turn **Confirm email** off.
   Supabase's built-in email sender only delivers to project team members, so leave
   confirmation off until a custom email sender (SMTP) is set up.
4. Open **Project Settings > API**. Copy the **Project URL** and the **publishable (anon) key**
   into `config.js`. Both are safe to publish. Never put the secret (service role) key in this repo.

## How it works

- Sign-in is email and password. Each account picks one public username.
- Every online game gets an id and carries both players' account ids.
- When a game ends, each player's device reports the result. The game is written to
  `matches` only when both reports agree, so one player cannot award themselves a win.
- A game is ranked only when both players were signed in before it started. Games vs the
  computer and games on one device are never ranked.
- The leaderboard and game history are read from the `leaderboard` and `match_list` views.

## Saved games

- When a signed-in player creates a game, it is saved in the `games` table (section 7 of
  `schema.sql`) instead of living in the host's browser. Either player can close the page and
  come back, and a player can have several games going. The home screen lists them under
  "Your games".
- Both devices run the rules. Whoever moves writes the whole game back, and a version number
  stops a device that is behind from overwriting a newer save.
- Both players can read the whole saved game, hands included. This is the trust-your-friends
  version; running games on the server is what would hide hands properly.
- Joining a saved game needs an account. Signed-out players still get the older live rooms,
  where the host keeps the page open.

## Challenges

- Signed-in players get a **Challenge** button beside every other player on the leaderboard.
  They pick a game mode and send it.
- The challenged player sees it under "Your games" with **Accept** and **Decline**. Accepting
  turns it into an ordinary saved game. Declining removes it. The challenger can withdraw it.
- Limits (section 8 of `schema.sql`): one open challenge between any two players, 5 open
  challenges per challenger, and a challenge expires after 7 days.
- There is no notification yet. The challenged player sees it the next time they open the game.

## Crests

- Every account has a crest: shape, pattern, two field colors, a center (the first letter of the
  username, or an icon) and a center color (gold, silver, bone or black). It is saved in
  `profiles.crest` and checked by `profiles_crest_check`; the same lists live in `crest.js`.
- A player who has not picked one gets a crest worked out from their account id.
- A game that began as a challenge has `games.chal` set, and its deck wears the challenger's crest.
- Crests change nothing about how the game plays.

## Password reset ("Forgot your password?")

The screens are built. Two settings in Supabase make the emails work:

1. **Authentication > URL Configuration:** set **Site URL** to the game's address
   (for example `https://motley52.com/`), so the link in the email comes back
   to the game.
2. **Authentication > Emails > SMTP Settings:** add a custom email sender (for example Resend).
   Until then Supabase's built-in sender only delivers to project team members, and only a
   few emails an hour.

## Known limits (for now)

- Two people working together could still trade fake wins. Running games on the server
  (the next phase) closes that.

## Invite links

- **Share link** on the waiting screen sends "NAME hath challenged thee to a duel of Magic, Cunning
  and Brute. What say ye?" with a link like `?join=CODE&from=NAME`.
- That link opens on the challenge itself (`showInvite` in `app.js`) with one button to accept.
  A saved game needs an account, so a signed-out friend is offered Google (when it is on) or email.
- The picture and title a phone shows for the link come from the `og:` tags in `index.html` and
  `icons/share.png` (1200 x 630). Phones keep a copy for a while, so a changed picture can take
  days to show for links already sent.

## Sign in with Google

The buttons stay hidden until `googleSignIn` is `true` in `config.js`. To turn it on:

1. **Google Cloud Console** (console.cloud.google.com): create a project, then
   **Google Auth Platform > Branding**: app name Motley52, your email, and publish it (Audience: External, In production).
2. **Google Auth Platform > Clients > Create client**, type **Web application**.
   - Authorized JavaScript origins: `https://motley52.com` and `https://www.motley52.com`
   - Authorized redirect URIs: `https://motley52.com/`, `https://www.motley52.com/` and
     `https://pbjmprzfpukeofqjqpqp.supabase.co/auth/v1/callback`
3. Copy the **Client ID** and **Client secret** into **Supabase > Authentication > Sign In / Providers > Google**
   and switch it on.
4. **Supabase > Authentication > URL Configuration > Redirect URLs**: add `https://motley52.com/**`
   so a friend comes back to the invite link they opened, not just the home page.
5. Set `googleSignIn: true` and `googleClientId: '<the Client ID>'` in `config.js` and release.

With `googleClientId` set, the game sends the player to Google itself and Google sends them straight back
to motley52.com with an ID token, which Supabase checks. Google's screen then says "continue to motley52.com"
rather than the Supabase project address. Leave it blank and the Supabase redirect is used instead.

**Brand verification (optional, recommended).** In **Google Auth Platform > Branding** add the logo
(`icons/icon-512.png` or similar, 120 x 120 square), home page `https://motley52.com/`, privacy policy
`https://motley52.com/privacy.html`, terms `https://motley52.com/terms.html`, and `motley52.com` under
Authorized domains. Prove ownership of motley52.com in Google Search Console (a DNS TXT record), then
submit under **Verification Center**. Once approved, the Google screen shows the Motley52 name and logo.

A player who signs in with Google picks a username on the way in (their first name is offered).
An email that already has a password account is treated by Supabase as the same account.

## Challenge emails

`supabase/functions/challenge-email` emails the challenged player when a challenge is sent from the
leaderboard. The game calls it after every challenge and carries on whether or not it is there.

1. Create an API key in Resend that can send from `motley52.com`.
2. **Supabase > Edge Functions > Secrets**: add `RESEND_API_KEY`. Optional: `CHALLENGE_FROM`
   (default `Motley52 <duel@motley52.com>`) and `SITE_URL`.
3. Deploy the function (`supabase functions deploy challenge-email`), leaving JWT verification on.

## Tournament emails

`supabase/functions/tourney-email` writes to the players in a daily tournament (the Christmas Tournament): the bracket
and today's opponent at 8 AM on Day 1, the opponent each morning they have a match, a farewell the morning after their
second loss, and a trophy email for the top three. `mail.ts` holds the words. Who is due what, and that nobody gets one twice,
is section 27 of `schema.sql` (`tourney_mail_due`, `tourney_mails`). Only 8 AM to 9 PM Central, never with emails off.

1. Release the site first: the pictures are in `icons/mail/` on motley52.com.
2. Deploy with JWT verification **off**: `supabase functions deploy tourney-email --no-verify-jwt`. It takes no input.
3. Run section 27 of `schema.sql`: it schedules the job `tourney-email` every 10 minutes.
- **See who is due right now:** `select * from tourney_mail_due();`
- **Stop them:** `select cron.unschedule('tourney-email');`

## Hosted tournament notices

`supabase/functions/tourney-notice` sends the notices of player-hosted tournaments (section 36 of `schema.sql`, a hidden
feature: only testers get any until it is opened) by email (Emails on) and push (notifications on): invites to private ones,
the evening before it starts, the morning of each match, 2 hours before an unstarted match is decided, the host when it starts,
coins won, and refunds when one is called off. `mail.ts` holds the words; `tourney_notice_due()` and `tourney_notices` decide
who gets what, once. The Christmas Tournament keeps its own emails above (`tourney_mail_due` leaves hosted ones out).

1. Deploy with JWT verification **off**: `supabase functions deploy tourney-notice --no-verify-jwt`. It takes no input.
2. Run section 36 of `schema.sql` (in `after-christmas.sql`): it schedules the job `tourney-notice` every 10 minutes.
- **See who is due right now:** `select * from tourney_notice_due();`
- **Stop them:** `select cron.unschedule('tourney-notice');`

## The Emails switch

- `profiles.emails` is each player's own switch (Profile > Emails: on / off). When it is off, challenge
  and tournament emails are not sent to them.

## Turn notifications

- A player can switch on a "your turn" notification for each phone or computer they play on
  (Profile > Notifications, or the button on the home screen of the installed app). On iPhone and
  iPad it only works from the home screen app, iOS 16.4 or newer.
- `push.js` asks for permission and saves the device to `push_subs` (section 12 of `schema.sql`).
  `sw.js` is the background worker that shows the notification and opens the game when it is tapped.
  It never stores the game's files, so updates reach players exactly as before.
- `supabase/functions/turn-push` sends the notification. The game calls it after a saved move that
  hands the game to the other player. One notification per turn (table `turn_pushes`).
- No secrets to set. The function makes its signing keys the first time it runs and keeps them in
  `push_keys`, which only the function can read. Deploy it with JWT verification on
  (`supabase functions deploy turn-push`).
- If `push_keys` is ever emptied, every device has to switch notifications off and on again.
- `supabase/functions/tomato-push` sends "X hurled a tomato at thee!" when a player throws a tomato in a
  saved game. At most one an hour from one thrower to one target (table `tomato_pushes`, section 14 of
  `schema.sql`). Uses the same keys as turn-push. Deploy it with JWT verification on
  (`supabase functions deploy tomato-push`).
- `supabase/functions/mention-push` sends "X mentions thee in the Tavern" when a Tavern message @mentions a
  player. At most one a minute from one player to another, and none from someone they muted (tables
  `mention_pushes` and `chat_mutes`, section 30 of `schema.sql`). Uses the same keys as turn-push. Deploy it
  with JWT verification on (`supabase functions deploy mention-push`).

## Chat and the Tavern
- Section 13 of `schema.sql`. Nothing else to set up: the Tavern's live updates are switched on by the
  same section (it adds the `tavern` table to the `supabase_realtime` publication).
- **Game chat:** in a saved game, messages go in `game_chat` through `game_say()`; only the two players
  can read them, and the newest 200 per game are kept. Live rooms (not saved) send chat straight between
  the two devices. Chat never goes inside the saved game.
- **The Tavern:** one room for every signed-in player, in `tavern`, written only by `tavern_say()` and by
  two triggers that post ranked wins (`matches`) and new badges (`badges`). The newest 500 lines are kept.
- **Admins** can delete a Tavern message and ban or unban a player (a ban also takes their messages down).
  Make someone an admin in the SQL Editor:
  `insert into public.chat_admins (user_id) select id from public.profiles where username = 'NAME';`
- **Word filter:** `chat_words` (Table Editor). Lower case letters only; the word and its -s, -ed, -ing,
  -er, -y and -ty forms are starred out of Tavern messages. Game chat between two players is not filtered.
- Mute is per device and per account, kept in the browser.

## Duels in the Tavern
- Section 15 of `schema.sql`. Nothing else to set up: it adds `duels` to the `supabase_realtime` publication.
- A player throws down the gauntlet (`duel_throw`), another takes it up (`duel_ask`), the challenger answers
  (`duel_answer`). Yes makes a saved game already seated, like an accepted challenge. Players never write
  `duels` directly; `duel_board()` is what the Tavern shows.
- A duel is ranked when it is the pair's first game together today, and a friendly otherwise. Two players
  with a game or challenge going can't duel. One open gauntlet per player; it comes down after 15 minutes. An unanswered ask can be
  taken over by someone else after 60 seconds. A refused player can't ask for that gauntlet again.
- The Tavern posts a `duel` line when a gauntlet goes down. Banned players can't throw one down.

## The Tavern Regulars
- Section 19 of `schema.sql` (the `regulars` table itself is in section 1) and `supabase/functions/tavern-keeper`.
  Ten house players, listed in `tavern-keeper/regulars.ts`, made automatically on the keeper's first run
  (accounts `regular-<key>@motley52.com`, emails switched off). They come and go, order beers, buy newcomers a
  drink, take up gauntlets that have sat for 2 minutes, accept challenges and play, always as friendlies (report_match refuses their games). Their
  profiles say "Tavern Regular" and the Tavern's ⓘ explains them.
- **Setup, once:**
  1. Make a long random key (32 characters or more) and keep it in the Vault:
     `select vault.create_secret(encode(gen_random_bytes(32), 'hex'), 'keeper_key');`
  2. Deploy with JWT verification **off** (it checks the key and the player's sign-in itself):
     `supabase functions deploy tavern-keeper --no-verify-jwt`
  3. Switch on the `pg_cron` extension (`pg_net` is already on), then run section 19 of `schema.sql` again:
     it schedules the job `tavern-keeper` every minute.
- **Whenever data.js, engine.js or ai.js change:** merge and push, then run `node tools/sync-keeper.js` (it points
  `rules.ts` at that commit's files on GitHub, through cdn.jsdelivr.net) and redeploy tavern-keeper; the deploy bakes
  the rules in. `node tests/run.js` fails until `rules.ts` is updated. If the live site's rules differ from the
  deployed ones, the Regulars stop moving in games (everything else carries on) until the redeploy.
- **Pause them:** `select cron.unschedule('tavern-keeper');` (run section 19 again to restart).
- **Retire one:** delete its row from `regulars` and its line from `regulars.ts`; its account can stay.

## Motley Poker tables (section 38, function poker-table), NOT live yet

Open to everyone once these are done (Ruston, Dec 21). In this order:
1. Run `motley-poker.sql` (what section 38 adds on top of the after-Christmas release; made by `tools/schema-diff.py`).
2. The screens (`/poker/` and the Tavern row) come with the site files. `node tools/sync-poker.js` after the rules are pushed, then deploy `poker-table` with JWT verification off. No secrets to set: the
   minute knock uses the same Vault secret `keeper_key` as tavern-keeper.
3. Merge the branch: the screens show as soon as the site updates. To close it again to all but testers: `update public.features set open = false where name = 'motley_poker';`
- Redeploy it whenever data.js, engine.js, ai.js or poker/poker.js changes.
- Tests: `sh tools/poker-server-test.sh` (needs deno) and `supabase/functions/poker-table/dbtest.ts` (needs a scratch Postgres).
