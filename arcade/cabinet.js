// The Arcade: coins, credits and the door check, shared by the Arcade page and every machine.
//
// A coin buys 3 credits on one machine. Starting a game there uses 1 credit. Coins and credits live in the
// database (section 26 of supabase/schema.sql); this file only asks for them. It signs in with the same
// saved session as the card game (same site, same Supabase project), so there is no second sign-in.
//
// The card game does not load this file, and nothing here changes the card game.
//
//   ARCADE.insertCoin(machine)   spend 1 coin for 3 credits there
//   ARCADE.play(machine)         use 1 credit; resolves when the game may start
//   ARCADE.cabinet(machine, go)  for a machine's own page: draws its Start / Insert coin buttons and
//                                returns the function to call when the player asks to start
(function () {
  'use strict';
  var cfg = window.POKERMON_CONFIG || {};
  var MACHINES = { trebuchet: 'Trebuchet of the Dead', pizza: 'Pizza Tavern' };
  var A = {
    machines: MACHINES, perCoin: 3,
    ready: false,        // the first answer from the server is in
    signedIn: false, name: '', coins: 0, credits: { trebuchet: 0, pizza: 0 },
    closed: '',          // why nobody can play right now (server unreachable, arcade not set up), or ''
    busy: '',            // 'coin:trebuchet', 'play:pizza' while a request is out
    listeners: [],
  };
  window.ARCADE = A;

  // ---------- phones play from the home screen, the same rule as the card game ----------
  // In a phone or tablet browser, go to the home page (which explains how to add the app). ?web=1 lets a tester
  // through on this device, the same switch the card game uses.
  try {
    var ua = navigator.userAgent;
    var phone = /iPad|iPhone|iPod|Android/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var installed = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    if (new URLSearchParams(location.search).get('web') === '1') localStorage.setItem('pkm-web', '1');
    var webOk = JSON.parse(localStorage.getItem('pkm-web')) === 1;
    if (phone && !installed && !webOk) { location.replace('/'); return; }
  } catch (e) { }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  A.esc = esc;
  function changed() { for (var i = 0; i < A.listeners.length; i++) try { A.listeners[i](A); } catch (e) { } }
  A.onChange = function (fn) { A.listeners.push(fn); fn(A); };

  function friendly(e) {
    var m = (e && (e.message || e.error_description)) || String(e || 'Something went wrong.');
    if (/could not find the function|arcade_(state|coin|play)|schema cache/i.test(m)) return 'The arcade is not open yet.';
    if (/failed to fetch|networkerror|load failed/i.test(m)) return "Can't reach the server. Check your connection.";
    if (/jwt|not authenticated|session/i.test(m)) return 'Sign in at the card table first.';
    return m;
  }
  function take(d) {
    if (!d) return;
    A.coins = +d.coins || 0;
    A.perCoin = +d.per_coin || 3;
    var c = d.credits || {};
    for (var k in MACHINES) A.credits[k] = +c[k] || 0;
  }

  var sb = null;
  function rpc(fn, args) {
    return sb.rpc(fn, args || {}).then(function (r) { if (r.error) throw new Error(friendly(r.error)); return r.data; });
  }
  A.refresh = function () {
    if (!sb || !A.signedIn) return Promise.resolve();
    return rpc('arcade_state').then(function (d) { take(d); A.closed = ''; }, function (e) { A.closed = e.message; })
      .then(function () { A.ready = true; changed(); });
  };
  function spend(kind, fn, machine) {
    if (!MACHINES[machine]) return Promise.reject(new Error('There is no such machine.'));
    if (!A.ready) return Promise.reject(new Error('One moment.'));
    if (!A.signedIn) return Promise.reject(new Error('Sign in at the card table first.'));
    if (A.busy) return Promise.reject(new Error('One moment.'));
    A.busy = kind + ':' + machine; changed();
    return rpc(fn, { p_machine: machine }).then(
      function (d) { take(d); A.busy = ''; changed(); return A; },
      function (e) { A.busy = ''; changed(); A.refresh(); throw e; });
  }
  A.insertCoin = function (machine) { return spend('coin', 'arcade_coin', machine); };
  A.play = function (machine) { return spend('play', 'arcade_play', machine); };

  function boot() {
    try { sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey); }
    catch (e) { A.closed = 'The arcade could not load. Reload and try again.'; A.ready = true; changed(); return; }
    sb.auth.getSession().then(function (r) {
      var u = r && r.data && r.data.session && r.data.session.user;
      if (!u) { A.ready = true; changed(); return; }
      // an account only counts once it has a username, the same as at the card table
      return sb.from('profiles').select('username').eq('id', u.id).maybeSingle().then(function (p) {
        if (p.error) { A.closed = friendly(p.error); A.ready = true; changed(); return; }
        if (!p.data || !p.data.username) { A.ready = true; changed(); return; }
        A.signedIn = true; A.name = p.data.username;
        return A.refresh();
      });
    }).catch(function (e) { A.closed = friendly(e); A.ready = true; changed(); });
    // coins change at the card table too: ask again whenever this page comes back to the front
    document.addEventListener('visibilitychange', function () { if (!document.hidden && A.ready && !A.busy) A.refresh(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted && A.ready && !A.busy) A.refresh(); });
  }
  if (cfg.supabaseUrl && cfg.supabaseKey) {
    var s = document.createElement('script');
    s.src = cfg.supabaseLib || 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    s.onload = boot;
    s.onerror = function () { A.closed = "Can't reach the server. Check your connection."; A.ready = true; changed(); };
    document.head.appendChild(s);
  } else { A.closed = 'The arcade is not open yet.'; A.ready = true; }

  // ---------- words and a coin picture both pages use ----------
  A.coinSvg = '<svg class="arc-coin" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#e29a2d" stroke="#8a5a12" stroke-width="1.5"/><circle cx="10" cy="10" r="6" fill="#ffe08a"/><path d="M10 6.2v7.6M8 8.2h3.2a1.4 1.4 0 010 2.8H8.8a1.4 1.4 0 000 2.8H12" fill="none" stroke="#8a5a12" stroke-width="1.3" stroke-linecap="round"/></svg>';
  A.plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };

  // ---------- a machine's own page ----------
  // The page has one <div data-arc="Start"> in its start card and one <div data-arc="Play again"> in its game
  // over card (the words are the button's label), and may have a <span data-arc-credits> in its header.
  // go() starts the game; it is only ever called after a credit was used.
  A.cabinet = function (machine, go) {
    var spots = [].slice.call(document.querySelectorAll('[data-arc]'));
    var chip = document.querySelector('[data-arc-credits]');
    var note = '';       // the last thing that went wrong, shown until the next try
    function asked() {
      if (!A.ready || A.busy || A.closed || !A.signedIn) return;
      if (A.credits[machine] < 1) { note = 'No credits. Insert a coin first.'; draw(); return; }
      note = '';
      A.play(machine).then(function () { go(); }, function (e) { note = e.message; draw(); });
    }
    function coin() {
      note = '';
      A.insertCoin(machine).then(function () { blip(); }, function (e) { note = e.message; draw(); });
    }
    function draw() {
      var n = A.credits[machine] || 0, html;
      if (chip) chip.textContent = !A.ready || !A.signedIn || A.closed ? 'Credits -' : 'Credits ' + n;
      spots.forEach(function (el) {
        var label = el.getAttribute('data-arc') || 'Start';
        if (!A.ready) html = '<p class="arc-note">Checking your credits…</p>';
        else if (A.closed) html = '<p class="arc-note bad">' + esc(A.closed) + '</p><a class="arc-link" href="/arcade/">Back to the Arcade</a>';
        else if (!A.signedIn) html = '<p class="arc-note">Sign in at the card table to play this machine.</p><a class="big arc-a" href="/">To the card table</a>';
        else if (n > 0) html = '<button class="big" type="button" data-do="play"' + (A.busy ? ' disabled' : '') + '>' + label + '</button>'
          + '<p class="arc-note">Uses 1 credit. You have ' + n + '.</p>';
        else if (A.coins > 0) html = '<button class="big" type="button" data-do="coin"' + (A.busy ? ' disabled' : '') + '>' + A.coinSvg + ' Insert coin</button>'
          + '<p class="arc-note">1 coin buys ' + A.plural(A.perCoin, 'credit', 'credits') + ' here. You have ' + A.plural(A.coins, 'coin', 'coins') + '.</p>';
        else html = '<p class="arc-note">Out of credits, and your wallet is empty. Win a few games at the card table to earn coins.</p><a class="big arc-a" href="/">To the card table</a>';
        if (note && A.ready && !A.closed) html += '<p class="arc-note bad">' + esc(note) + '</p>';
        el.innerHTML = html;
      });
    }
    spots.forEach(function (el) {
      el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-do]') : null; if (!b || b.disabled) return;
        if (b.getAttribute('data-do') === 'play') asked(); else coin();
      });
    });
    A.onChange(draw);
    return asked;
  };

  // the coin drop sound, made on the spot (no sound files)
  var ac = null;
  function blip() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      [[988, 0], [1319, 0.08]].forEach(function (n) {
        var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + n[1];
        o.type = 'square'; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.27);
      });
    } catch (e) { }
  }
  A.blip = blip;
})();
