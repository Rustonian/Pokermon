// Motley52 accounts: sign-in, usernames, game history and the leaderboard (Supabase).
// Everything here is optional. With no settings in config.js, `enabled` is false
// and the game runs without accounts.
(function () {
  const cfg = window.POKERMON_CONFIG || {};
  const enabled = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const A = { enabled, ready: false, user: null, profile: null, onChange: null, recovery: false, linkError: '' };
  // A password reset email brings the player back here with a token in the address. Note it now,
  // before the Supabase library reads the address and tidies it away.
  const hash = new URLSearchParams((location.hash || '').replace(/^#/, ''));
  if (enabled && hash.get('type') === 'recovery') A.recovery = true;
  // Coming back from Google (direct sign-in, see signInGoogle): take the ID token out of the address
  // before anything else reads it, and put back the address the player left from.
  const GKEY = 'pkm-google';
  let gBack = null;
  if (enabled && hash.get('state') && (hash.get('id_token') || hash.get('error'))) {
    let g = null; try { g = JSON.parse(localStorage.getItem(GKEY) || 'null'); localStorage.removeItem(GKEY); } catch (e) { }
    if (g && g.state === hash.get('state') && Date.now() - (g.at || 0) < 15 * 60e3) {
      if (hash.get('id_token')) { gBack = { token: hash.get('id_token'), nonce: g.nonce }; A.returning = true; }
      else if (hash.get('error') !== 'access_denied') A.linkError = 'Google sign-in did not finish. Try again.';
      try { history.replaceState(null, '', g.back || '/'); } catch (e) { }
    } else { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { } }
  }
  else if (enabled && hash.get('error_description')) A.linkError = /expired|invalid/i.test(hash.get('error_description')) ? 'That link has expired or was already used. Ask for a new one.' : hash.get('error_description');
  let sb = null, loadSeq = 0;
  const changed = () => { if (A.onChange) A.onChange(); };
  const fail = e => { throw new Error(friendly(e)); };
  function friendly(e) {
    const m = (e && (e.message || e.error_description)) || String(e || 'Something went wrong.');
    if (/profiles_username_lower|duplicate key/i.test(m)) return 'That username is taken.';
    if (/profiles_crest_check/i.test(m)) return 'That crest can not be saved. Pick again.';
    if (/profiles_username_check|check constraint/i.test(m)) return 'Usernames are 3 to 16 letters, numbers, spaces or underscores.';
    if (/invalid login credentials/i.test(m)) return 'Wrong email or password.';
    if (/already registered|already been registered/i.test(m)) return 'That email already has an account. Sign in instead.';
    if (/failed to fetch|networkerror|load failed/i.test(m)) return "Can't reach the server. Check your connection.";
    if (/rate limit|only request this after/i.test(m)) return 'Too many emails requested. Wait a few minutes and try again.';
    if (/should be different from the old password/i.test(m)) return 'Pick a password you have not used here before.';
    if (/session missing|not authenticated/i.test(m)) return 'That link has expired. Ask for a new one.';
    return m;
  }
  A.validName = n => /^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$/.test(n) && n.length >= 3 && n.length <= 16;
  A.uid = () => (A.user && A.profile ? A.user.id : null); // only counts once a username exists

  async function loadProfile() {
    const seq = ++loadSeq, u = A.user;
    if (!u) { A.profile = null; return; }
    // every column, so a database that has no crest column yet still gives back the username
    const { data, error } = await sb.from('profiles').select().eq('id', u.id).maybeSingle();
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
  // Google sign-in (switched on with googleSignIn in config.js, once the provider is set up in Supabase).
  // With googleClientId set, the player goes to Google and Google sends them straight back to
  // motley52.com with an ID token, which Supabase checks (signInWithIdToken). Google's screen then
  // says "continue to motley52.com", not the Supabase project address. Without it, Supabase's own
  // redirect is used. Either way the player lands back on the same address, signed in.
  A.google = enabled && !!cfg.googleSignIn;
  const rand = n => { const b = crypto.getRandomValues(new Uint8Array(n)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const sha256hex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  A.signInGoogle = async () => {
    if (!sb) fail("Can't reach the server. Check your connection.");
    if (!cfg.googleClientId || !(window.crypto && crypto.subtle)) {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname + location.search } });
      if (error) fail(error);
      return;
    }
    const nonce = rand(32), state = rand(16);
    try { localStorage.setItem(GKEY, JSON.stringify({ state, nonce, back: location.pathname + location.search, at: Date.now() })); }
    catch (e) { fail('Your browser is blocking storage, so Google sign-in can not finish here. Use email instead.'); }
    const q = new URLSearchParams({
      client_id: cfg.googleClientId, redirect_uri: location.origin + '/', response_type: 'id_token',
      scope: 'openid email profile', nonce: await sha256hex(nonce), state, prompt: 'select_account',
    });
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
  };
  // a username to offer a player who signed in with Google: their first name, if it fits the rules
  A.suggestName = () => {
    const m = (A.user && A.user.user_metadata) || {};
    const n = String(m.given_name || m.full_name || m.name || '').split(/\s+/)[0].replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
    return A.validName(n) ? n : '';
  };
  A.signOut = async () => { try { await sb.auth.signOut(); } catch (e) { } A.user = null; A.profile = null; changed(); };
  A.setUsername = async username => {
    username = username.trim();
    if (!A.user) fail('Sign in first.');
    if (!A.validName(username)) fail('Usernames are 3 to 16 letters, numbers, spaces or underscores.');
    const { data, error } = await sb.from('profiles').upsert({ id: A.user.id, username }).select().single();
    if (error) fail(error);
    loadSeq++; A.profile = data; changed();
  };
  // the player's crest (crest.js): looks only. The database checks the picks (profiles_crest_check) and that
  // the player owns every piece (set_crest, section 16 of schema.sql).
  const CRX = () => window.POKERMON_CREST;
  const itemNames = m => m.replace(/\b(paint|shape|pattern|symbol):[a-z]+\b/g, id => (CRX() ? CRX().itemName(id) : id));
  A.setCrest = async crest => {
    if (!A.uid()) fail('Sign in first.');
    const { data, error } = await sb.rpc('set_crest', { p_crest: crest });
    if (error) fail(/set_crest/i.test(error.message || '') ? 'The merchant is not open yet. Try again later.' : itemNames(error.message || ''));
    loadSeq++; A.profile = Object.assign({}, A.profile, { crest: data }); changed();
  };
  // coins and the merchant: { coins, owned: [item ids], items: [{ id, price, badge }], log: [...] }
  A.wallet = async () => {
    const { data, error } = await sb.rpc('my_wallet');
    if (error) fail(/my_wallet/i.test(error.message || '') ? 'The merchant is not open yet. Try again later.' : error);
    return data;
  };
  // the 10 coin gift for everyone from before new accounts started with 10 (section 28 of schema.sql): the amount the one time it is given, then null
  A.giftClaim = async () => { const { data, error } = await sb.rpc('gift_claim'); if (error) fail(error); return data || null; };
  A.buy = async item => {
    const { data, error } = await sb.rpc('shop_buy', { p_item: item });
    if (error) fail(error);
    return data;
  };

  // Forgot password: email a link that brings the player back here to choose a new one.
  A.resetRequest = async email => {
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
    if (error) fail(error);
  };
  A.setPassword = async password => {
    const { error } = await sb.auth.updateUser({ password });
    if (error) fail(error);
    A.recovery = false;
  };

  // Each player reports the result from their own device; it counts once both agree.
  // `stats` is the game summary badges are worked out from (section 9 of schema.sql).
  A.report = async (gameId, opponentId, won, turns, stats) => {
    const args = { p_game: gameId, p_opponent: opponentId, p_won: !!won, p_turns: turns || null };
    if (stats) args.p_stats = stats;
    const { data, error } = await sb.rpc('report_match', args);
    if (error) fail(error);
    return data; // 'recorded' | 'repeat' (saved, not the first game they started that day) | 'pending' | 'disputed' | 'unranked'
  };
  // this year's board ('year', the leaderboard view) or this month's ('month', leaderboard_month). Ties: fewer losses, then
  // whoever reached their win total first (reached), then the name. Before the database has the monthly boards (Dec 18),
  // the month fails and the year falls back to the old order.
  A.leaderboard = async scope => {
    const q = full => {
      let r = sb.from(scope === 'month' ? 'leaderboard_month' : 'leaderboard').select() // every column: crest is there once the database has it
        .order('wins', { ascending: false }).order('losses', { ascending: true });
      if (full) r = r.order('reached', { ascending: true, nullsFirst: false });
      return r.order('username', { ascending: true }).limit(100);
    };
    let { data, error } = await q(true);
    if (error && scope !== 'month') ({ data, error } = await q(false));
    if (error) fail(error);
    return data || [];
  };
  // every player's trophies at once, for the leaderboard: { "<user id>": [trophies] }, the same shape and order as
  // player_profile's Trophy Cabinet. Tournament trophies are read from the public trophies table; the Arcade's are
  // the top three on each machine from arcade_state (signed-in players only). Either part failing just leaves it out.
  // each machine's trophy and name, as in arcade_trophies() (a machine not listed here shows no trophy, never another's)
  const ARC_TROPHY = { trebuchet: ['zombie', 'Trebuchet of the Dead'], pizza: ['beer', 'Pizza Tavern'], labyrinth: ['minotaur', 'Magic Labyrinth'], fullhouse: ['ace', 'Grand Pip Falls'] };
  A.boardTrophies = async () => {
    const out = {}, add = (id, y) => (out[id] = out[id] || []).push(y);
    const [t, a, b, k] = await Promise.all([
      sb.from('trophies').select('user_id, kind, place, earned_at, tourneys(name)').order('earned_at', { ascending: false }).order('place', { ascending: true }),
      A.uid && A.uid() ? sb.rpc('arcade_state') : Promise.resolve({ data: null }),
      sb.from('board_trophies').select('user_id, kind, place, period, earned_at').order('period', { ascending: false }).order('place', { ascending: true }),
      sb.from('keepsakes').select('user_id, kind, earned_at, tourneys(name)').order('earned_at', { ascending: false })]);
    if (!b.error) for (const y of b.data || []) add(y.user_id, { kind: y.kind, place: y.place, board: y.period, at: y.earned_at }); // the leaderboard's (Dec 18)
    if (!t.error) for (const y of t.data || []) add(y.user_id, { kind: y.kind, place: y.place, name: y.tourneys && y.tourneys.name, at: y.earned_at });
    if (!k.error) for (const y of k.data || []) add(y.user_id, { kind: y.kind, place: 1, thanks: true, name: y.tourneys && y.tourneys.name, at: y.earned_at }); // the lump of coal
    const top = !a.error && a.data && a.data.top;
    if (top) {
      const held = [];
      for (const m of Object.keys(top)) if (ARC_TROPHY[m]) for (const x of top[m] || [])
        held.push({ id: x.id, m, y: { kind: ARC_TROPHY[m][0], place: x.place, name: ARC_TROPHY[m][1], score: x.score, held: true } });
      held.sort((p, q) => p.y.place - q.y.place || (p.m < q.m ? -1 : p.m > q.m ? 1 : 0)).forEach(h => add(h.id, h.y));
    }
    return out;
  };
  // every Player card's ranked record (games and team wins), for the rankings on the character list
  A.cardRankings = async () => { const { data, error } = await sb.rpc('card_rankings'); if (error) fail(error); return data || []; };
  // every minted card in the Motley Deck, as the engine wants them (section 54 of schema.sql)
  A.motleyCards = async () => { const { data, error } = await sb.rpc('motley_cards'); if (error) fail(error); return data || []; };
  // the ids of the live cards these players minted, for Pick 3
  A.motleyOwn = async ids => { const { data, error } = await sb.rpc('motley_own', { p_users: ids }); if (error) fail(error); return data || []; };
  // asks the AI to read the waiting cards it has not read yet: { read, off }. It only sorts them for the admins, so nobody waits for it.
  A.cardCheck = async () => { const { data, error } = await sb.functions.invoke('card-check', { body: {} }); if (error) throw new Error('The AI check did not answer.'); return data || {}; };
  // minting (section 54): your own cards, and giving one up that was sent back
  A.myCards = async () => { const { data, error } = await sb.rpc('my_cards'); if (error) fail(error); return data || []; };
  // Has a card made: { brief, extra, price, terms }, or a change to one: { order, text, name }. Answers { order } once the coins are taken; my_orders says how it is going:
  // [{ id, brief, state: making | ready | sent | failed, versions: [{ draft, marks, say }], left, request, broke, secs }]. card_send hands the version picked to the admins.
  A.cardMake = async body => { const { data, error } = await sb.functions.invoke('card-make', { body }); if (error || !data) throw new Error('The mint did not answer. Look in the Mint again in a moment.'); if (data.error) throw new Error(data.error); return data; };
  A.myOrders = async () => { const { data, error } = await sb.rpc('my_orders'); if (error) fail(error); return data || []; };
  A.cardSend = async (order, pick) => { const { data, error } = await sb.rpc('card_send', { p_order: order, p_pick: pick }); if (error) fail(error); return data; };
  // an admin changes a waiting card before approving it
  A.cardEdit = async (id, sends, draft) => { const { error } = await sb.rpc('card_edit', { p_id: id, p_sends: sends, p_draft: draft }); if (error) fail(error); };
  // an admin has the icon maker try a card's icon again, in their own words
  A.cardPicAgain = async (id, sends, note) => { const { error } = await sb.rpc('card_pic_again', { p_id: id, p_sends: sends, p_note: note }); if (error) fail(error); };
  A.cardWithdraw = async id => { const { data, error } = await sb.rpc('card_withdraw', { p_id: id }); if (error) fail(error); return data; };
  // the minted cards in the deck, newest first, 30 at a time: { cards: [{ id, def, at, maker, by, crest }], total }
  A.mintFeed = async before => { const { data, error } = await sb.rpc('mint_feed', { p_before: before || null }); if (error) fail(error); return data; };
  // the red dots of the mint, and the admins' side of it: what waits, approve (or change a card in the deck), send back or turn down, in or out of the deck
  A.mintState = async () => { const { data, error } = await sb.rpc('mint_state'); if (error) fail(error); return data; };
  A.mintBudget = async () => { const { data, error } = await sb.rpc('mint_budget'); if (error) fail(error); return data; };
  A.mintBudgetSet = async (usd, days) => { const { error } = await sb.rpc('mint_budget_set', { p_usd: usd, p_days: days }); if (error) fail(error); };
  A.mintDots = async () => { const { data, error } = await sb.rpc('mint_dots'); if (error) fail(error); return data || {}; };
  A.mintSeen = () => Promise.resolve(sb.rpc('mint_seen')).catch(() => { });
  A.mintQueue = async () => { const { data, error } = await sb.rpc('mint_queue'); if (error) fail(error); return data; };
  A.cardApprove = async (id, sends, def) => { const { data, error } = await sb.rpc('card_approve', { p_id: id, p_sends: sends, p_def: def }); if (error) fail(error); return data; };
  A.cardDecline = async (id, sends, back, note) => { const { error } = await sb.rpc('card_decline', { p_id: id, p_sends: sends, p_back: back, p_note: note || null }); if (error) fail(error); };
  A.cardLive = async (id, live) => { const { error } = await sb.rpc('card_live', { p_id: id, p_live: live }); if (error) fail(error); };
  // one player's profile card: record, rank, streak, knockouts, badges, and the viewer's record against them
  A.playerProfile = async id => {
    const { data, error } = await sb.rpc('player_profile', { p_user: id });
    if (error) fail(error);
    return data || null;
  };
  // what this account has unwrapped and read, { key: place } (gifts_seen, section 50 of schema.sql)
  // shop items this player was given (not bought): each one is a gift to unwrap (showFeltGift)
  A.itemsGiven = async () => { const { data, error } = await sb.from('crest_items').select('item, got_at').eq('user_id', A.uid()).eq('how', 'gift').order('got_at'); if (error) fail(error); return (data || []).map(r => ({ item: r.item, at: r.got_at })); };
  A.tarpitReplay = async () => { const { error } = await sb.rpc('tarpit_replay'); if (error) fail(error); };
  A.tarpitScifi = async () => { const { data, error } = await sb.rpc('tarpit_scifi'); if (error) fail(error); return data; };
  A.tarpitSeason = async to => { const { data, error } = await sb.rpc('tarpit_season', { p_to: to }); if (error) fail(error); return data; };
  A.tarpitMint = async () => { const { data, error } = await sb.rpc('tarpit_mint'); if (error) fail(error); return data; };
  A.giftsSeen = async () => { const { data, error } = await sb.from('gifts_seen').select('gift, place').eq('user_id', A.uid()); if (error) fail(error); return Object.fromEntries((data || []).map(r => [r.gift, r.place])); };
  A.giftSeen = async (gift, place) => { const { error } = await sb.from('gifts_seen').upsert({ user_id: A.uid(), gift, place }); if (error) fail(error); };
  A.history = async id => {
    const { data, error } = await sb.from('match_list').select('game_id, played_at, turns, winner, loser, winner_name, loser_name')
      .or(`winner.eq.${id},loser.eq.${id}`).order('played_at', { ascending: false }).limit(50);
    if (error) fail(error);
    return data || [];
  };

  // my saved games from the last 60 days (when each ended and whether it was ranked), newest first: enough to tell
  // whether a game in progress, or one started now, is a pair's ranked game
  A.recentMatches = async id => {
    const since = new Date(Date.now() - 60 * 864e5).toISOString();
    const { data, error } = await sb.from('matches').select('game_id, ended_at, ranked, winner, loser')
      .or(`winner.eq.${id},loser.eq.${id}`).gte('played_at', since).order('played_at', { ascending: false }).limit(1000);
    if (error) fail(error);
    return data || [];
  };

  // Saved games: a game between two signed-in players lives in the database (see section 7 of schema.sql).
  const GAME_LIST = 'id, code, host, guest, host_name, guest_name, teams, deck, status, waiting_on, turn_no, winner, created_at, updated_at, tourney, tmatch, tskin';
  A.gameCreate = async (code, name, teams) => {
    const { data, error } = await sb.from('games').insert({ code, host_name: name, teams }).select().single();
    if (error) { const e = new Error(friendly(error)); e.dup = error.code === '23505'; throw e; }
    return data;
  };
  A.gameJoin = async code => { const { data, error } = await sb.rpc('join_game', { p_code: code }); if (error) fail(error); return data || null; };
  A.gameOpen = async code => { const { data, error } = await sb.rpc('game_open', { p_code: code }); if (error) fail(error); return !!data; };
  // A game keeps a copy of both names from the day it was dealt, and rematches pass that copy on. Someone who has since
  // been renamed would keep showing the old name there, so every game fetched gets today's names from the profiles.
  const nameOf = new Map(); // account id -> { n: username, at: when it was read }
  const NAME_MS = 5 * 60000;
  async function freshNames(rows) {
    try {
      const ids = [...new Set(rows.flatMap(g => [g.host, g.guest]).filter(Boolean))], now = Date.now();
      const ask = ids.filter(id => !nameOf.has(id) || now - nameOf.get(id).at > NAME_MS);
      if (ask.length) {
        const { data } = await sb.from('profiles').select('id, username').in('id', ask);
        for (const p of data || []) nameOf.set(p.id, { n: p.username, at: now });
      }
    } catch (e) { } // names only: the game still opens with the saved ones
    for (const g of rows) {
      const h = nameOf.get(g.host), o = g.guest && nameOf.get(g.guest), pl = g.state && g.state.players;
      if (h) { g.host_name = h.n; if (pl && pl[0]) pl[0].name = h.n; }
      if (o) { g.guest_name = o.n; if (pl && pl[1]) pl[1].name = o.n; }
    }
    return rows;
  }
  A.gameGet = async id => { const { data, error } = await sb.from('games').select().eq('id', id).maybeSingle(); if (error) fail(error); return data ? (await freshNames([data]))[0] : null; };
  A.gameVer = async id => { const { data, error } = await sb.from('games').select('ver').eq('id', id).maybeSingle(); if (error) fail(error); return data ? data.ver : null; };
  // save only if nobody else saved first: true when it went in, false when the game has moved on
  A.gameSave = async (id, ver, patch) => {
    const { data, error } = await sb.from('games').update(Object.assign({}, patch, { ver: ver + 1 })).eq('id', id).eq('ver', ver).select('ver');
    if (error) fail(error);
    return !!(data && data.length);
  };
  // my games: everything still going, plus games that finished in the last few days
  A.gameList = async () => {
    const since = new Date(Date.now() - 3 * 864e5).toISOString();
    const { data, error } = await sb.from('games').select(GAME_LIST + ', meta:state->meta, sum:state->sum')
      .or(`status.neq.over,updated_at.gt.${since}`).order('updated_at', { ascending: false }).limit(40);
    if (error) fail(error);
    return withOpens(await freshNames(data || []));
  };
  // A daily tournament match gets its game as soon as both players are known, often the day before it can be played.
  // Each one nobody has dealt yet carries when it opens, so it isn't counted as waiting on anyone before that.
  const opensOf = new Map(); // game id -> opens_at
  async function withOpens(list) {
    const un = list.filter(g => g.tourney && g.status === 'active' && g.turn_no == null), ask = un.filter(g => !opensOf.has(g.id)).map(g => g.id);
    try {
      if (ask.length) { const { data } = await sb.from('tourney_matches').select('game, opens_at').in('game', ask); (data || []).forEach(m => opensOf.set(m.game, m.opens_at)); }
    } catch (e) { } // the list still shows without it
    un.forEach(g => { if (opensOf.get(g.id)) g.opens = opensOf.get(g.id); });
    return list;
  }
  A.gameDelete = async id => { const { error } = await sb.from('games').delete().eq('id', id); if (error) fail(error); };
  // Challenges (section 8 of schema.sql): challenge another player to a game; they accept or decline.
  // Declining or withdrawing a challenge is gameDelete.
  A.challenge = async (opponentId, teams, deck) => { const { data, error } = await sb.rpc('challenge', { p_opponent: opponentId, p_teams: teams, p_deck: deck || 'classic' }); if (error) fail(error); return data; };
  // tell the challenged player by email (supabase/functions/challenge-email). Best effort: a challenge still works without it.
  A.challengeEmail = id => { try { if (sb && id) sb.functions.invoke('challenge-email', { body: { game: id } }).catch(() => { }); } catch (e) { } };
  // the player's own switch for emails from the game (challenges)
  A.setEmails = async on => {
    if (!A.uid()) fail('Sign in first.');
    const { data, error } = await sb.from('profiles').update({ emails: !!on }).eq('id', A.user.id).select().single();
    if (error) fail(error);
    loadSeq++; A.profile = data; changed();
  };
  // the player's favorite beer (section 21 of schema.sql): one of the 52 on tap, shown on their profile
  A.setFavBeer = async beer => {
    if (!A.uid()) fail('Sign in first.');
    const { data, error } = await sb.from('profiles').update({ fav_beer: beer }).eq('id', A.user.id).select().single();
    if (error) fail(/fav_beer/i.test(error.message || '') ? 'Favorites are not open yet. Try again later.' : error);
    loadSeq++; A.profile = data; changed();
  };
  // the trophies a player shows on the leaderboard once they have more than fit: up to TRO_MAX keys (troKey in app.js); the database allows nine
  A.setLbTrophies = async keys => {
    if (!A.uid()) fail('Sign in first.');
    const { data, error } = await sb.from('profiles').update({ lb_trophies: keys }).eq('id', A.user.id).select().single();
    if (error) fail(error);
    loadSeq++; A.profile = data;
  };
  A.lbPicks = async () => { const { data, error } = await sb.from('profiles').select('id, lb_trophies').not('lb_trophies', 'is', null); if (error) fail(error); return Object.fromEntries((data || []).map(r => [r.id, r.lb_trophies])); };
  // Notifications (push.js, section 12 of schema.sql, supabase/functions/turn-push).
  // the public half of the key this game signs its notifications with; asked for once per device
  A.pushKey = async () => {
    let k = ''; try { k = localStorage.getItem('pkm-push-key') || ''; } catch (e) { }
    if (k) return k;
    const { data, error } = await sb.functions.invoke('turn-push', { body: { key: true } });
    if (error || !data || !data.key) fail('Notifications are not switched on for the game yet. Try again later.');
    try { localStorage.setItem('pkm-push-key', data.key); } catch (e) { }
    return data.key;
  };
  A.pushSave = async sub => {
    const k = (sub && sub.keys) || {};
    const { error } = await sb.rpc('push_subscribe', { p_endpoint: sub.endpoint, p_p256dh: k.p256dh, p_auth: k.auth, p_ua: navigator.userAgent });
    if (error) { try { localStorage.removeItem('pkm-push-key'); } catch (e) { } fail(error); }
  };
  A.pushDrop = async endpoint => { const { error } = await sb.rpc('push_unsubscribe', { p_endpoint: endpoint }); if (error) fail(error); };
  // tell the other player's devices it is their turn. Best effort: the game never waits on it.
  A.turnPush = id => { try { if (sb && id && A.uid()) sb.functions.invoke('turn-push', { body: { game: id } }).catch(() => { }); } catch (e) { } };
  // a tomato thrown in a saved game: notify the other player, at most once an hour (supabase/functions/tomato-push).
  // Resolves to { sent, why }; never throws.
  A.tomatoPush = id => { try { if (sb && id && A.uid()) return sb.functions.invoke('tomato-push', { body: { game: id } }).then(r => (r && r.data) || {}, () => ({})); } catch (e) { } return Promise.resolve({}); };
  A.challengeAccept = async id => { const { data, error } = await sb.rpc('accept_challenge', { p_game: id }); if (error) fail(error); return data; };

  // Tournaments (section 10 of schema.sql). Anyone can look at the bracket; joining needs an account.
  // The sweep ends matches that ran past their deadline; any visitor's device may call it.
  A.tourney = async slug => { const { data, error } = await sb.rpc('tourney_state', { p_slug: slug || null }); if (error) fail(error); return data || null; }; // no slug: the current one
  // one match as a watcher sees it: the board and the log, never a hand (section 29 of schema.sql). null: no game yet
  A.tourneyWatch = async (slug, match) => { const { data, error } = await sb.rpc('tourney_watch', { p_slug: slug, p_match: match }); if (error) fail(/tourney_watch/i.test(error.message || '') ? 'Watching matches is not open yet. Try again later.' : error); return data || null; };
  A.tourneyJoin = async slug => { const { data, error } = await sb.rpc('tourney_join', { p_slug: slug }); if (error) fail(error); return data; };
  A.tourneyLeave = async slug => { const { error } = await sb.rpc('tourney_leave', { p_slug: slug }); if (error) fail(error); };
  // Motley Poker (section 38 of schema.sql, a hidden feature): the open tables, and opening one. The table itself is the page /poker/
  A.pokerList = async () => { const { data, error } = await sb.rpc('poker_list'); if (error) fail(error); return data || []; };
  A.pokerOpen = async (size, regulars) => {
    const { data, error } = await sb.functions.invoke('poker-table', { body: { act: 'open', size, regulars } });
    if (error) { let m = ''; try { m = (await error.context.json()).error; } catch (e) { } throw new Error(m || "Can't reach the server. Check your connection."); }
    return data;
  };
  // player-hosted tournaments (section 61 of schema.sql; a hidden feature until it is opened)
  A.tourneyList = async () => { const { data, error } = await sb.rpc('tourney_list'); if (error) fail(error); return data || []; };
  A.tourneyMark = async (ids, dismiss) => { const { error } = await sb.rpc('tourney_mark', { p_ids: ids, p_dismiss: !!dismiss }); if (error) fail(error); };
  A.tourneyHost = async o => { const { data, error } = await sb.rpc('tourney_host', { p_name: o.name, p_teams: o.teams, p_format: o.format, p_start: o.start, p_visibility: o.visibility, p_enter: !!o.enter, p_deck: o.deck || 'classic' }); if (error) fail(error); return data; };
  A.tourneyHostCancel = async slug => { const { error } = await sb.rpc('tourney_host_cancel', { p_slug: slug }); if (error) fail(error); };
  A.tourneySweep = async () => { const { data, error } = await sb.rpc('tourney_sweep'); if (error) fail(error); return data || 0; };

  // Playtest feedback: anyone can send a note, signed in or not. Only admins can read them (A.adminFeedback).
  A.feedback = async (message, name, context) => {
    if (!sb) fail('Feedback is not set up.');
    const { error } = await sb.from('feedback').insert({ message: String(message).slice(0, 2000), name: String(name || '').slice(0, 40) || null,
      context: context || null, user_id: A.user ? A.user.id : null });
    if (error) fail(error);
  };

  // Chat (section 13 of schema.sql). Game chat: the two players of a saved game. The Tavern: every signed-in player.
  // a game's chat is the two players' chat: it runs through every game between them
  A.gameChat = async (a, b) => {
    const [p1, p2] = [a, b].sort(); // lowercase ids: the same order the database's least() and greatest() use
    const { data, error } = await sb.from('game_chat').select().eq('p1', p1).eq('p2', p2).order('id', { ascending: false }).limit(100);
    if (error) fail(error);
    return (data || []).reverse();
  };
  // re: the id of the message this one answers, if any (game_reply, section 40)
  A.gameSay = async (id, text, re) => { const { data, error } = await (re ? sb.rpc('game_reply', { p_game: id, p_text: text, p_re: re }) : sb.rpc('game_say', { p_game: id, p_text: text })); if (error) fail(error); return data; };
  // how far each player has read their chat (section 40): say how far I am; ask how far they are
  A.gameSeen = async (id, line) => { const { error } = await sb.rpc('game_seen', { p_game: id, p_line: line }); if (error) fail(error); };
  A.gameSeenBy = async other => { const { data, error } = await sb.from('game_chat_seen').select('line').eq('user_id', other).eq('other', A.uid()).maybeSingle(); if (error) fail(error); return data ? data.line : 0; };
  // reactions on a saved game's chat (section 25 of schema.sql): the Tavern's six, between the two players
  A.gameReacts = async ids => {
    if (!ids.length) return [];
    const { data, error } = await sb.from('game_chat_reacts').select('line_id, user_id, kind').in('line_id', ids);
    if (error) fail(error);
    return data || [];
  };
  A.gameReact = async (id, kind) => { const { data, error } = await sb.rpc('game_react', { p_id: id, p_kind: kind }); if (error) fail(error); return !!data; };
  A.tavern = async () => {
    // messages, beer orders and minted cards; high scores, wins, badges and gauntlets are left out, and the Tavern Keeper's word is a notice (keeperSaid).
    // Messages are asked for on their own, so a run of drink orders can't crowd them out
    const all = () => sb.from('tavern').select('id, kind, user_id, name, body, data, created_at').order('id', { ascending: false }), get = (kinds, n) => all().in('kind', kinds).limit(n);
    const [a, b, c, d] = await Promise.all([get(['say'], 200), get(['mint'], 100), get(['beer'], 60), all().eq('kind', 'say').eq('data->>pin', 'true').limit(20)]); // the last: pinned messages, however old
    if (a.error || b.error || c.error || d.error) fail(a.error || b.error || c.error || d.error);
    const rows = (a.data || []).concat(b.data || [], c.data || []), have = new Set(rows.map(r => r.id));
    return rows.concat((d.data || []).filter(r => !have.has(r.id))).sort((x, y) => x.id - y.id);
  };
  // the Tavern Keeper's words and admin notices (section 60 of schema.sql) after the last one this device has, for the notice boxes
  A.keeperSaid = async (last, from) => {
    const { data, error } = await sb.from('tavern').select('id, data, created_at').eq('kind', 'keeper').gt('id', last || 0).gte('created_at', from).order('id', { ascending: false }).limit(30);
    if (error) fail(error);
    return data || [];
  };
  // who a minted card is, as its maker described it (section 60); '' when they never said
  A.cardAbout = async card => { const { data, error } = await sb.rpc('card_about', { p_card: card }); if (error) fail(error); return data || ''; };
  A.postNotice = async (title, text) => { const { data, error } = await sb.rpc('post_notice', { p_title: title, p_text: text }); if (error) fail(error); return data; };
  // one thing said to the Tavern about a game that just ended, with its result (section 60). Returns the line's id
  A.tavernShot = async (gid, text) => { const { data, error } = await sb.rpc('tavern_shot', { p_gid: gid, p_text: text }); if (error) fail(error); return data; };
  // messages that @mention me, newer than one this device has seen, for the red bubble on the Tavern tab (newest first,
  // at most 30). With no id: just the newest message of all, to start counting from
  A.tavernSince = async (id, me) => {
    let q = sb.from('tavern').select('id, user_id, name, data').eq('kind', 'say');
    if (id != null) q = q.gt('id', id).contains('data', { at: [{ id: me }] });
    const { data, error } = await q.order('id', { ascending: false }).limit(id != null ? 30 : 1);
    if (error) fail(error);
    return data || [];
  };
  // my message @mentioned someone: let them know (supabase/functions/mention-push). Best effort
  A.mentionPush = line => { try { if (sb && line && A.uid()) sb.functions.invoke('mention-push', { body: { line } }).catch(() => { }); } catch (e) { } };
  // a muted player can't send me mention notifications either. Best effort: muting itself lives on the device
  A.chatMute = async (ids, on) => { const { error } = await sb.rpc('chat_mute', { p_ids: ids, p_on: !!on }); if (error) fail(error); };
  // Report and Delete my account (section 67 of schema.sql). A report lands in the admin's Feedback list.
  A.reportSend = async (user, kind, ref, why, note) => { const { error } = await sb.rpc('report_send', { p_user: user || null, p_kind: kind, p_ref: ref == null ? null : String(ref), p_why: why, p_note: note || null }); if (error) fail(/report_send/i.test(error.message || '') ? 'Reports are not open yet. Use Send feedback in Settings.' : error); };
  // the account and everything tied to it is gone once this answers; the sign-in kept on this device is dropped too
  A.deleteAccount = async name => {
    const { error } = await sb.rpc('delete_account', { p_name: name }); if (error) fail(/delete_account\(/i.test(error.message || '') ? 'Deleting an account is not open yet. Write to hello@motley52.com.' : error);
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) { }
    A.user = null; A.profile = null; changed();
  };
  // beers (section 17 of schema.sql): every beer poured in the last 30 minutes, with the buyer's name
  A.beers = async () => {
    const { data, error } = await sb.from('beers').select('id, holder, beer, bought_by, created_at, buyer:profiles!beers_bought_by_fkey(username)')
      .gt('created_at', new Date(Date.now() - 30 * 60000).toISOString()).order('id');
    if (error) fail(error);
    return (data || []).map(b => ({ id: b.id, holder: b.holder, beer: b.beer, bought_by: b.bought_by, by_name: b.buyer && b.buyer.username, created_at: b.created_at }));
  };
  // the beers the two players of a game poured for themselves or each other since the game began (for its log)
  A.gameBeers = async (uids, since) => {
    const { data, error } = await sb.from('beers').select('id, holder, beer, bought_by, created_at')
      .in('holder', uids).in('bought_by', uids).gte('created_at', new Date(since).toISOString()).order('id');
    if (error) fail(error);
    return data || [];
  };
  // buy a beer for a player (yourself included): 1 coin. Returns { coins, beer }
  A.buyBeer = async (holder, beer) => {
    const { data, error } = await sb.rpc('buy_beer', { p_for: holder, p_beer: beer });
    if (error) fail(/buy_beer/i.test(error.message || '') ? 'The bar is not open yet. Try again later.' : error);
    return data || {};
  };
  // a round for the whole Tavern (section 33): what it would cost now, buying it (tab: the limit of an open tab, or 0), closing a tab
  const roundErr = e => fail(/could not find the function|schema cache/i.test(e.message || '') ? 'The bar is not ready for rounds yet. Try again later.' : e);
  A.roundLook = async () => { const { data, error } = await sb.rpc('round_look'); if (error) roundErr(error); return data || {}; };
  A.buyHouse = async (beer, max, tab) => { const { data, error } = await sb.rpc('buy_round', { p_beer: beer, p_max: max, p_tab: tab || 0 }); if (error) roundErr(error); return data || {}; };
  A.closeTab = async () => { const { error } = await sb.rpc('close_tab'); if (error) roundErr(error); };
  A.tavernSay = async (text, re) => { const { data, error } = await (re ? sb.rpc('tavern_reply', { p_text: text, p_re: re }) : sb.rpc('tavern_say', { p_text: text })); if (error) fail(error); return data; };
  // admins only (chat_admins): every game on the site, in progress and finished (schema section 24)
  A.adminGames = async (limit, before) => {
    const { data, error } = await sb.rpc('admin_games', { p_limit: limit || 100, p_before: before || null });
    if (error) fail(error);
    return data || { live: [], done: [], more: false, stats: {} };
  };
  // step counts (section 62): a number for the day, nothing about who. It never gets in the way of the game if it fails
  // A visitor's first step comes before the connection has loaded, so it waits for it (up to a minute).
  A.step = (k, src, phone, tries) => {
    if (sb) sb.rpc('step_count', { p_step: k, p_src: src, p_phone: !!phone }).then(() => { }, () => { });
    else if (enabled && (tries | 0) < 120) setTimeout(() => A.step(k, src, phone, (tries | 0) + 1), 500);
  };
  A.adminSteps = async days => { const { data, error } = await sb.rpc('admin_steps', { p_days: days || 7 }); if (error) fail(error); return data || { rows: [] }; };
  // the notes players sent with "Send feedback" (section 42): admins only
  A.adminFeedback = async (limit, before) => {
    const { data, error } = await sb.rpc('admin_feedback', { p_limit: limit || 50, p_before: before || null });
    if (error) fail(error);
    return data || { rows: [], more: false, total: 0, unread: 0 };
  };
  A.adminFeedbackRead = async (upto, first) => { const { error } = await sb.rpc('admin_feedback_read', { p_upto: upto, p_first: first }); if (error) fail(error); };
  // the three questions after a player's first game (section 42)
  A.surveyStart = async () => { const { data, error } = await sb.rpc('survey_start'); if (error) fail(error); return data || null; };
  A.surveySend = async (stars, learn, note, game) => {
    const { error } = await sb.rpc('survey_send', { p_stars: stars || null, p_learn: learn || null, p_note: note || null, p_game: game || null });
    if (error) fail(error);
  };
  A.tavernMe = async () => { const { data, error } = await sb.rpc('tavern_me'); if (error) fail(error); return data || {}; };
  A.tavernPin = async (id, on) => { const { error } = await sb.rpc('tavern_pin', { p_id: id, p_on: !!on }); if (error) fail(error); };
  A.tavernDelete = async id => { const { error } = await sb.rpc('tavern_delete', { p_id: id }); if (error) fail(error); };
  // reactions (sections 22 and 23 of schema.sql): the reactions on Tavern messages (react_kinds, section 22)
  A.tavernReacts = async ids => {
    if (!ids.length) return [];
    const { data, error } = await sb.from('tavern_reacts').select('line_id, user_id, kind').in('line_id', ids);
    if (error) fail(error);
    return data || [];
  };
  A.tavernReact = async (id, kind) => { const { data, error } = await sb.rpc('tavern_react', { p_id: id, p_kind: kind }); if (error) fail(error); return !!data; };
  A.tavernBan = async (id, on) => { const { error } = await sb.rpc('tavern_ban', { p_user: id, p_on: !!on }); if (error) fail(error); };
  // Tavern duels (section 15 of schema.sql): throw down a gauntlet, take one up
  A.duels = async () => { const { data, error } = await sb.rpc('duel_board'); if (error) fail(error); return data || []; };
  A.duelThrow = async (teams, deck) => { const { data, error } = await sb.rpc('duel_throw', { p_teams: teams, p_deck: deck || 'classic' }); if (error) fail(error); return data; };
  A.duelWithdraw = async id => { const { error } = await sb.rpc('duel_withdraw', { p_id: id }); if (error) fail(error); };
  A.duelAsk = async id => { const { error } = await sb.rpc('duel_ask', { p_id: id }); if (error) fail(error); };
  // tell the challenger, wherever they are, that I took up their gauntlet. Best effort (mention-push)
  A.duelPush = id => { try { if (sb && id && A.uid()) sb.functions.invoke('mention-push', { body: { duel: id } }).catch(() => { }); } catch (e) { } };
  // The Tavern Regulars (section 19 of schema.sql): who they are. They left the Tavern on Dec 29
  A.regulars = async () => { const { data, error } = await sb.rpc('regulars_list'); if (error) fail(error); return data || []; };
  // on the Tavern page: say so every minute, so an open tab knows who to pour for. Best effort.
  // Resolves to { from, beer } when someone's open tab just poured you a drink (section 33), else null.
  A.tavernSeen = () => (sb && A.uid() ? Promise.resolve(sb.rpc('tavern_seen')).then(r => (r && r.data) || null, () => null) : Promise.resolve(null));
  // after a move in a game a Regular is still in: wake the tavern keeper so they answer now
  A.keeperPoke = body => { try { if (sb && A.uid()) sb.functions.invoke('tavern-keeper', { body }).catch(() => { }); } catch (e) { } };
  // friends and foes (section 20 of schema.sql): requests, connections, and each player's own private label
  A.friends = async () => { const { data, error } = await sb.rpc('my_friends'); if (error) fail(error); return data || []; };
  A.friendRequest = async (id, kind) => { const { data, error } = await sb.rpc('friend_request', { p_other: id, p_kind: kind }); if (error) fail(error); return data; };
  A.friendAnswer = async (id, yes, kind) => { const { data, error } = await sb.rpc('friend_answer', { p_other: id, p_yes: !!yes, p_kind: kind || 'friend' }); if (error) fail(error); return data; };
  A.friendLabel = async (id, kind) => { const { data, error } = await sb.rpc('friend_label', { p_other: id, p_kind: kind }); if (error) fail(error); return data; };
  A.friendRemove = async id => { const { error } = await sb.rpc('friend_remove', { p_other: id }); if (error) fail(error); };
  // any change to the duels, as it happens (the board is fetched again on each one)
  A.duelFeed = onChange => {
    if (!sb) return null;
    const ch = sb.channel('duel-feed-' + Math.random().toString(36).slice(2, 8))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'duels' }, () => onChange());
    ch.subscribe();
    return ch;
  };
  // Find a player: accounts whose name holds what was typed, names that start with it first (at most 20 of each).
  // Usernames are only letters, numbers, spaces and underscores, so anything else matches nobody.
  A.findPlayers = async q => {
    q = String(q || '').trim();
    if (!/^[A-Za-z0-9_ ]{1,16}$/.test(q)) return [];
    const pat = q.replace(/_/g, '\\_'), get = like => sb.from('profiles').select('id, username, crest').ilike('username', like).order('username').limit(20);
    const [a, b] = await Promise.all([get(pat + '%'), get('%' + pat + '%')]);
    if (a.error || b.error) fail(a.error || b.error);
    const ids = new Set((a.data || []).map(r => r.id));
    return (a.data || []).concat((b.data || []).filter(r => !ids.has(r.id)));
  };
  // crests for the names in the Tavern
  A.crests = async ids => {
    if (!ids.length) return [];
    const { data, error } = await sb.from('profiles').select().in('id', ids); // every column: crest is there once the database has it
    if (error) fail(error);
    return data || [];
  };
  // new and removed Tavern lines, as they happen
  // onReact(added, row): a reaction put on (added true) or taken back; row is { line_id, user_id, kind }
  A.tavernFeed = (onAdd, onDrop, onReact) => {
    if (!sb) return null;
    const ch = sb.channel('tavern-feed-' + Math.random().toString(36).slice(2, 8))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tavern' }, p => onAdd(p.new, true))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tavern' }, p => onAdd(p.new)) // an answer: the line, then what it answers. Or a pin going in or out
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'tavern' }, p => onDrop(p.old && p.old.id));
    if (onReact) ch
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tavern_reacts' }, p => onReact(true, p.new))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'tavern_reacts' }, p => onReact(false, p.old));
    ch.subscribe();
    return ch;
  };
  // who is online right now: everyone signed in joins, from any page, and says where they are (Dec 16; before, only
  // players on the Tavern page were counted). onSync gets the list of { id, name, at }; onReady runs once the room is
  // joined (only then can a player be counted in). The Arcade's pages join it too (arcade/cabinet.js).
  A.tavernRoom = (onSync, onReady) => {
    if (!sb) return null;
    const ch = sb.channel('motley-tavern', { config: { presence: { key: (A.user && A.user.id) || 'x' + Math.random() } } });
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState(), list = [];
      for (const k of Object.keys(st)) { // open on two devices: the one that is playing counts
        const ms = (st[k] || []).filter(m => m && m.id), m = ['game', 'tavern', 'arcade'].map(at => ms.find(x => (x.at || 'tavern') === at)).find(Boolean) || ms[0];
        if (m) list.push({ id: m.id, name: m.name, at: m.at || 'tavern' });
      }
      onSync(list);
    });
    ch.subscribe(st => { if (st === 'SUBSCRIBED' && onReady) onReady(); });
    return ch;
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
      if (gBack) { // just back from Google: trade the ID token for a Supabase session
        const r = await sb.auth.signInWithIdToken({ provider: 'google', token: gBack.token, nonce: gBack.nonce }).catch(e => ({ error: e }));
        gBack = null;
        if (r.error) A.linkError = 'Google sign-in failed: ' + friendly(r.error);
        else A.user = (r.data && r.data.user) || A.user;
      }
      await loadProfile().catch(() => { });
      A.ready = true; changed();
      // defer: Supabase calls made inside this callback can deadlock
      sb.auth.onAuthStateChange((ev, session) => { setTimeout(() => { if (ev === 'PASSWORD_RECOVERY' && !A.recovery) { A.recovery = true; changed(); } setUser(session && session.user); }, 0); });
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
