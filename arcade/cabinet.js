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
//   ARCADE.score(machine, n)     the game just ended with n points: save it and learn where it stands
//   ARCADE.cabinet(machine, go)  for a machine's own page: draws its Start / Insert coin buttons and
//                                returns the function to call when the player asks to start. Call its
//                                .over(score) when the game ends.
//
// High scores: the three best players on a machine hold its gold, silver and bronze trophy (a zombie for
// Trebuchet of the Dead, a beer for Pizza Tavern, a Minotaur for Magic Labyrinth) in their Trophy Cabinet for as long as they stay in the top three.
(function () {
  'use strict';
  var cfg = window.POKERMON_CONFIG || {};
  var MACHINES = { trebuchet: 'Trebuchet of the Dead', pizza: 'Pizza Tavern', labyrinth: 'Magic Labyrinth' };
  var TROPHY = { trebuchet: 'zombie', pizza: 'beer', labyrinth: 'minotaur' }, METAL = ['gold', 'silver', 'bronze'];
  var TROPHY_NAME = { zombie: 'Zombie', beer: 'Beer', minotaur: 'Minotaur' };
  var A = {
    machines: MACHINES, perCoin: 3,
    ready: false,        // the first answer from the server is in
    signedIn: false, name: '', uid: '', coins: 0, credits: { trebuchet: 0, pizza: 0, labyrinth: 0 },
    best: { trebuchet: 0, pizza: 0, labyrinth: 0 },   // your own best score on each machine
    top: { trebuchet: [], pizza: [], labyrinth: [] },  // each machine's top three: [{ place, id, name, score }]
    last: {},            // machine -> how your last game there landed: { score, place, was, new_best } or { error }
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
    var b = d.best || {}, t = d.top || {};
    for (var k in MACHINES) { A.credits[k] = +c[k] || 0; A.best[k] = +b[k] || 0; A.top[k] = t[k] || []; }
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
  var plays = {};      // machine -> the number of the game being played there (from arcade_play)
  A.play = function (machine) {
    if (!A.ready || !A.signedIn || A.busy || !MACHINES[machine]) return spend('play', 'arcade_play', machine);
    A.busy = 'play:' + machine; changed();
    return rpc('arcade_play', { p_machine: machine }).then(
      function (d) { take(d); plays[machine] = d && d.play; delete A.last[machine]; A.busy = ''; changed(); return A; },
      function (e) { A.busy = ''; changed(); A.refresh(); throw e; });
  };
  // the game on this machine just ended: save its score (one more try if the first send fails)
  A.score = function (machine, n) {
    var id = plays[machine]; if (!id) return Promise.resolve(null);
    delete plays[machine];
    n = Math.max(0, Math.round(+n || 0));
    var send = function () { return rpc('arcade_score', { p_play: id, p_score: n }); };
    return send().catch(function () { return new Promise(function (r) { setTimeout(r, 1500); }).then(send); }).then(
      function (d) { take(d); A.last[machine] = { score: n, place: d.place || 0, was: d.was || 0, new_best: !!d.new_best }; changed(); return A.last[machine]; },
      function (e) { A.last[machine] = { score: n, error: e.message }; changed(); return A.last[machine]; });
  };
  // ---------- trophies ----------
  A.trophyName = function (machine, place) { var m = METAL[place - 1]; return m ? m + ' ' + TROPHY_NAME[TROPHY[machine]] + ' trophy' : ''; };
  A.trophyImg = function (machine, place) {
    var m = METAL[place - 1]; if (!m) return '';
    return '<img class="arc-tro" alt="' + m + '" draggable="false" src="/emoji/trophy-' + TROPHY[machine] + '-' + m + '.svg">';
  };
  // a machine's top three as rows; an empty place shows as open
  A.boardHtml = function (machine) {
    var rows = A.top[machine] || [], html = '';
    for (var i = 1; i <= 3; i++) {
      var r = null; for (var j = 0; j < rows.length; j++) if (rows[j].place === i) r = rows[j];
      html += '<li class="' + (r && r.id === A.uid ? 'me' : '') + (r ? '' : ' open') + '">' + A.trophyImg(machine, i)
        + '<span>' + (r ? esc(r.name) : 'Open') + '</span><b>' + (r ? r.score : '') + '</b></li>';
    }
    return '<ol class="arc-board">' + html + '</ol>';
  };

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
        A.signedIn = true; A.name = p.data.username; A.uid = u.id;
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
  // over card (the words are the button's label), and may have a <span data-arc-credits> in its header and a
  // <button data-arc-coin> ("Add a coin": 1 coin for 3 more credits here, any time).
  // go() starts the game; it is only ever called after a credit was used.
  A.cabinet = function (machine, go) {
    var spots = [].slice.call(document.querySelectorAll('[data-arc]'));
    var chip = document.querySelector('[data-arc-credits]');
    var coinBtn = document.querySelector('[data-arc-coin]');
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
    // how the game that just ended landed, for the game over card
    function landed() {
      var l = A.last[machine]; if (!l) return '';
      if (l.error) return '<p class="arc-note bad">Your score could not be saved: ' + esc(l.error) + '</p>';
      var line;
      if (l.place && l.place !== l.was) line = 'You take the ' + A.trophyName(machine, l.place) + '!';
      else if (l.place && l.new_best) line = 'A new best. You keep the ' + A.trophyName(machine, l.place) + '.';
      else if (l.place) line = 'You still hold the ' + A.trophyName(machine, l.place) + '.';
      else { var third = (A.top[machine] || [])[2]; line = third ? 'Beat ' + third.score + ' to win a trophy.' : ''; }
      return (line ? '<p class="arc-note' + (l.place ? ' win' : '') + '">' + line + '</p>' : '') + A.boardHtml(machine);
    }
    function draw() {
      var n = A.credits[machine] || 0, html;
      if (chip) {
        var none = !A.ready || !A.signedIn || A.closed;
        if (chip.getAttribute('data-arc-credits') === 'n') chip.textContent = none ? '--' : (n < 10 ? '0' : '') + n; // just the number, for a machine that shows it as a lit readout
        else chip.textContent = none ? 'Credits -' : 'Credits ' + n;
      }
      if (coinBtn) {
        var can = A.ready && A.signedIn && !A.closed;
        coinBtn.disabled = !can || !!A.busy || A.coins < 1;
        coinBtn.innerHTML = A.coinSvg + ' Add a coin';
        coinBtn.title = !can ? '' : A.coins < 1 ? 'Your wallet is empty' : '1 coin buys ' + A.perCoin + ' credits here. You have ' + A.plural(A.coins, 'coin', 'coins') + '.';
      }
      spots.forEach(function (el) {
        var label = el.getAttribute('data-arc') || 'Start';
        if (!A.ready) html = '<p class="arc-note">Checking your credits…</p>';
        else if (A.closed) html = '<p class="arc-note bad">' + esc(A.closed) + '</p><a class="arc-link" href="/arcade/">Back to the Arcade</a>';
        else if (!A.signedIn) html = '<p class="arc-note">Sign in at the card table to play this machine.</p><a class="big arc-a" href="/">To the card table</a>';
        else if (n > 0) html = '<button class="big" type="button" data-do="play"' + (A.busy ? ' disabled' : '') + '>' + label + '</button>'
          + '<p class="arc-note">Uses 1 credit. You have ' + n + '.</p>';
        else if (A.coins > 0) html = '<button class="big" type="button" data-do="coin"' + (A.busy ? ' disabled' : '') + '>' + A.coinSvg + ' Insert coin</button>'
          + '<p class="arc-note">1 coin buys ' + A.plural(A.perCoin, 'credit', 'credits') + ' here. You have ' + A.plural(A.coins, 'coin', 'coins') + '.</p>';
        else html = '<p class="arc-note">Out of credits and coins. Win at the card table to earn more.</p><a class="big arc-a" href="/">To the card table</a>';
        if (note && A.ready && !A.closed) html += '<p class="arc-note bad">' + esc(note) + '</p>';
        if (label !== 'Start' && A.ready && A.signedIn && !A.closed) html += landed();
        el.innerHTML = html;
      });
    }
    spots.forEach(function (el) {
      el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-do]') : null; if (!b || b.disabled) return;
        if (b.getAttribute('data-do') === 'play') asked(); else coin();
      });
    });
    if (coinBtn) coinBtn.addEventListener('click', function () { if (!coinBtn.disabled) coin(); });
    A.onChange(draw);
    asked.over = function (score) { return A.score(machine, score); };
    asked.best = function () { return A.best[machine] || 0; };
    return asked;
  };

  // ---------- your move at the card table ----------
  // A card game can come back to you while you are in the Arcade. Every half minute, and when the page comes
  // back to the front, this asks which of your saved games wait on you. The count sits on the link back to the
  // cards, and a game that turns to you while you are here says so once in a small note at the top (tap it to
  // open that game). Nothing stops or pauses the machine. Reads only; the card game does not load this.
  var mv = { known: null, note: null, tm: 0 };
  function cardLinks() { return [].slice.call(document.querySelectorAll('a[href="../"], a[href="../../"]')); }
  function mvStyle() {
    if (document.getElementById('arc-mv-css')) return;
    var st = document.createElement('style'); st.id = 'arc-mv-css';
    st.textContent = '.arc-mvh{position:relative}.arc-mv{position:absolute;top:-7px;right:-7px;min-width:18px;height:18px;padding:0 5px;font-style:normal;box-shadow:0 0 0 2px #0d0906;border-radius:9px;background:#f2c14e;color:#1a1206;font:800 12px/18px Inter,sans-serif;text-align:center;box-sizing:border-box}'
      + '.arc-nudge{position:fixed;z-index:60;left:50%;top:calc(8px + env(safe-area-inset-top));transform:translate(-50%,-140%);max-width:min(320px,92vw);padding:9px 14px;border-radius:999px;background:#0d0906f2;border:1px solid #f2c14e;color:#ffe9b0;font:700 14px/1.2 Inter,sans-serif;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 6px 18px #000a;transition:transform .35s ease}'
      + '.arc-nudge.in{transform:translate(-50%,0)}@media (prefers-reduced-motion:reduce){.arc-nudge{transition:none}}';
    document.head.appendChild(st);
  }
  function mvDraw(n) {
    mvStyle();
    cardLinks().forEach(function (a) {
      var b = a.querySelector('.arc-mv');
      if (!n) { if (b) b.remove(); a.removeAttribute('title'); return; }
      if (!b) { b = document.createElement('i'); b.className = 'arc-mv'; a.classList.add('arc-mvh'); a.appendChild(b); } // a corner badge: it takes no room in the row
      b.textContent = n; a.title = 'Your move in ' + A.plural(n, 'game', 'games');
    });
  }
  function mvSay(g, more) {
    mvStyle();
    var el = mv.note;
    if (!el) { el = mv.note = document.createElement('a'); el.className = 'arc-nudge'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    var opp = g.host === A.uid ? g.guest_name : g.host_name;
    el.href = '/?game=' + encodeURIComponent(g.id);
    el.textContent = more ? 'Your move in ' + (more + 1) + ' card games ▸' : 'Your move' + (opp ? ' against ' + opp : ' at the card table') + ' ▸';
    void el.offsetWidth; el.classList.add('in');
    clearTimeout(mv.tm); mv.tm = setTimeout(function () { el.classList.remove('in'); }, 7000);
  }
  A.checkMoves = function () {
    if (!sb || !A.signedIn || document.hidden) return Promise.resolve();
    return sb.from('games').select('id, host, guest, host_name, guest_name, waiting_on, turn_no, tourney').eq('status', 'active')
      .or('host.eq.' + A.uid + ',guest.eq.' + A.uid).then(function (r) {
        if (!r || r.error || !r.data) return;
        // a tournament match nobody has dealt yet may not open until its day: those don't count as my move
        var un = r.data.filter(function (g) { return g.tourney && g.turn_no == null; }).map(function (g) { return g.id; });
        if (!un.length) return mvTake(r.data, {});
        return sb.from('tourney_matches').select('game, opens_at').in('game', un).then(function (o) {
          var soon = {};
          ((o && o.data) || []).forEach(function (m) { if (m.opens_at && new Date(m.opens_at).getTime() > Date.now()) soon[m.game] = 1; });
          mvTake(r.data, soon);
        });
      }, function () { });
  };
  function mvTake(list, soon) {
    var mine = list.filter(function (g) { if (soon[g.id]) return false; var seat = g.host === A.uid ? 0 : 1; return g.waiting_on === seat || g.waiting_on === 2; });
    var fresh = mv.known ? mine.filter(function (g) { return !mv.known[g.id]; }) : []; // games already waiting when you walked in are not news
    mv.known = {}; mine.forEach(function (g) { mv.known[g.id] = 1; });
    mvDraw(mine.length);
    if (fresh.length) mvSay(fresh[0], fresh.length - 1);
  }
  // online for the list in the Tavern, as someone in the Arcade (account.js, tavernRoom)
  var room = null;
  A.onChange(function () {
    if (!A.signedIn || !A.uid || room || !sb || !sb.channel) return;
    try {
      room = sb.channel('motley-tavern', { config: { presence: { key: A.uid } } });
      room.on('presence', { event: 'sync' }, function () { });
      room.subscribe(function (st) { if (st === 'SUBSCRIBED') room.track({ id: A.uid, name: A.name, at: 'arcade' }); });
    } catch (e) { }
  });
  A.onChange(function () { if (A.signedIn && !mv.started) { mv.started = true; A.checkMoves(); setInterval(A.checkMoves, 30000); } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && mv.started) A.checkMoves(); });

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
