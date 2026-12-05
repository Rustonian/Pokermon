// Accounts and leaderboard settings.
// Paste your Supabase project URL and publishable (anon) key here to turn on
// sign-in, game history and the leaderboard. Both values are safe to publish:
// the database rules in supabase/schema.sql decide what anyone can read or write.
// Leave them blank and the game works exactly as before, with no accounts.
window.POKERMON_CONFIG = {
  supabaseUrl: 'https://pbjmprzfpukeofqjqpqp.supabase.co',
  supabaseKey: 'sb_publishable_hml26WeaksG5p3zqdedWnA_YTutJe_R',
  // Set to true once Google is switched on in Supabase (Authentication > Sign In / Providers > Google).
  // See "Sign in with Google" in supabase/SETUP.md. While false, the Google buttons stay hidden.
  googleSignIn: false,
};
