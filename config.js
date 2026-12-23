// Accounts and leaderboard settings.
// Paste your Supabase project URL and publishable (anon) key here to turn on
// sign-in, game history and the leaderboard. Both values are safe to publish:
// the database rules in supabase/schema.sql decide what anyone can read or write.
// Leave them blank and the game works exactly as before, with no accounts.
window.POKERMON_CONFIG = {
  supabaseUrl: 'https://iiyknssocwzytscaqtvp.supabase.co',
  supabaseKey: 'sb_publishable_vTz3EV_QG61SiuOm_HfwNA_RJlHJIKQ',
  // Set to true once Google is switched on in Supabase (Authentication > Sign In / Providers > Google).
  // See "Sign in with Google" in supabase/SETUP.md. While false, the Google buttons stay hidden.
  googleSignIn: false,
  // The Web application Client ID from Google Cloud (ends in .apps.googleusercontent.com). Safe to publish.
  // With it, Google's screen says "continue to motley52.com" instead of the Supabase address.
  // Blank: Google sign-in still works, through Supabase's redirect. See "Sign in with Google" in supabase/SETUP.md.
  googleClientId: '',
  // GIFs in a game's chat: a KLIPY API key (free, from klipy.com/developers). Safe to publish; it only searches GIFs.
  // Blank: the GIF button stays hidden and the chat works exactly as before.
  klipyKey: 'TTWMIEYxL32sE5291ysDC5d7XJod7s3HCCnWJ0C5Ik3Rj8jFwFP8XxnOiwOqLUkE',
};
