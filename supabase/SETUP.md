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

## Known limits (for now)

- No password reset until a custom email sender is added.
- Two people working together could still trade fake wins. Running games on the server
  (the next phase) closes that.
