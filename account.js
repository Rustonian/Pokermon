// Pokermon accounts: sign-in, usernames, game history and the leaderboard (Supabase).
// Everything here is optional. With no settings in config.js, `enabled` is false
// and the game runs without accounts.
(function () {
  const cfg = window.POKERMON_CONFIG || {};
  const enabled = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const A = { enabled, ready: false, user: null, profile: null, onChange: null };
  let sb = null, loadSeq = 0;
  const changed = () => { if (A.onChange) A.onChange(); };
  const fail = e => { throw new Error(friendly(e)); };
  function friendly(e) {
    const m = (e && (e.message || e.error_description)) || String(e || 'Something went wrong.');
    if (/profiles_username_lower|duplicate key/i.test(m)) return 'That username is taken.';
    if (/profiles_username_check|check constraint/i.test(m)) return 'Usernames are 3 to 16 letters, numbers, spaces or underscores.';
    if (/invalid login credentials/i.test(m)) return 'Wrong email or password.';
    if (/already registered|already been registered/i.test(m)) return 'That email already has an account. Sign in instead.';
    if (/failed to fetch|networkerror|load failed/i.test(m)) return "Can't reach the server. Check your connection.";
    return m;
  }
  A.validName = n => /^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$/.test(n) && n.length >= 3 && n.length <= 16;
  A.uid = () => (A.user && A.profile ? A.user.id : null); // only counts once a username exists

  async function loadProfile() {
    const seq = ++loadSeq, u = A.user;
    if (!u) { A.profile = null; return; }
    const { data, error } = await sb.from('profiles').select('id, username').eq('id', u.id).maybeSingle();
    if (seq !== loadSeq) return;
    A.profile = error ? A.profile : (data || null);
  }
  async function setUser(u) {
    const before = (A.user && A.user.id) + '|' + (A.profile && A.profile.username);
    const same = (A.user && A.user.id) === (u && u.id);
    A.user = u || null;
    if (!same) A.profile = null;
    if (!same || !A.profile) await loadProfile();
    if (before !== (A.user && A.user.id) + '|' + (A.profile && A.profile.username)) changed();
  }

  A.signUp = async (email, password, username) => {
    username = username.trim();
    if (!A.validName(username)) fail('Usernames are 3 to 16 letters, numbers, spaces or underscores.');
    const taken = await sb.from('profiles').select('id').ilike('username', username.replace(/[\\%_]/g, '\\$&')).maybeSingle();
    if (taken.data) fail('That username is taken.');
    const { data, error } = await sb.auth.signUp({ email: email.trim(), password });
    if (error) fail(error);
    if (!data.session) fail('Check your email to confirm your account, then sign in.');
    A.user = data.user;
    await A.setUsername(username);
  };
  A.signIn = async (email, password) => {
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) fail(error);
    await setUser(data.user);
  };
  A.signOut = async () => { try { await sb.auth.signOut(); } catch (e) { } A.user = null; A.profile = null; changed(); };
  A.setUsername = async username => {
    username = username.trim();
    if (!A.user) fail('Sign in first.');
    if (!A.validName(username)) fail('Usernames are 3 to 16 letters, numbers, spaces or underscores.');
    const { data, error } = await sb.from('profiles').upsert({ id: A.user.id, username }).select('id, username').single();
    if (error) fail(error);
    loadSeq++; A.profile = data; changed();
  };

  // Each player reports the result from their own device; it counts once both agree.
  A.report = async (gameId, opponentId, won, turns) => {
    const { data, error } = await sb.rpc('report_match', { p_game: gameId, p_opponent: opponentId, p_won: !!won, p_turns: turns || null });
    if (error) fail(error);
    return data; // 'recorded' | 'pending' | 'disputed' | 'unranked'
  };
  A.leaderboard = async () => {
    const { data, error } = await sb.from('leaderboard').select('id, username, wins, losses')
      .order('wins', { ascending: false }).order('losses', { ascending: true }).order('username', { ascending: true }).limit(100);
    if (error) fail(error);
    return data || [];
  };
  A.record = async id => {
    const { data, error } = await sb.from('leaderboard').select('wins, losses').eq('id', id).maybeSingle();
    if (error) fail(error);
    return data || { wins: 0, losses: 0 };
  };
  A.history = async id => {
    const { data, error } = await sb.from('match_list').select('game_id, played_at, turns, winner, loser, winner_name, loser_name')
      .or(`winner.eq.${id},loser.eq.${id}`).order('played_at', { ascending: false }).limit(50);
    if (error) fail(error);
    return data || [];
  };

  // Playtest feedback: anyone can send a note, signed in or not. Nobody can read them from the game.
  A.feedback = async (message, name, context) => {
    if (!sb) fail('Feedback is not set up.');
    const { error } = await sb.from('feedback').insert({ message: String(message).slice(0, 2000), name: String(name || '').slice(0, 40) || null,
      context: context || null, user_id: A.user ? A.user.id : null });
    if (error) fail(error);
  };

  // Realtime room used as the backup route for online play (see the relay section in app.js).
  A.channel = name => (sb ? sb.channel(name, { config: { broadcast: { self: false } } }) : null);
  A.dropChannel = ch => { if (sb && ch) sb.removeChannel(ch); };

  function boot() {
    try {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
    } catch (e) { A.enabled = false; changed(); return; }
    sb.auth.getSession().then(async ({ data }) => {
      A.user = (data && data.session && data.session.user) || null;
      await loadProfile().catch(() => { });
      A.ready = true; changed();
      // defer: Supabase calls made inside this callback can deadlock
      sb.auth.onAuthStateChange((ev, session) => { setTimeout(() => setUser(session && session.user), 0); });
    }).catch(() => { A.ready = true; changed(); });
  }
  window.POKERMON_ACCT = A;
  if (enabled) {
    const s = document.createElement('script');
    s.src = cfg.supabaseLib || 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    s.onload = boot;
    s.onerror = () => { A.ready = true; A.offline = true; changed(); };
    document.head.appendChild(s);
  }
})();
