/* Motley Skirmish: playing someone on another computer.

   How it works. Both computers run the whole match themselves, from the same starting seed, and send each other
   only their orders. Time is cut into short turns. An order given now is carried out by both computers at the
   same turn a moment later, so the two matches stay exactly the same. Neither can move on to a turn until it has
   the other's orders for it, so if one falls behind, the other waits.

   Every turn each side also sends a short fingerprint of its match. If the two ever differ, the host sends its
   whole match across and the guest carries on from that.

   Messages travel through a Supabase Realtime room, the same way the card game's online rooms do. Nothing is
   stored in the database. With ?net=local in the address the room is a BroadcastChannel between two tabs of one
   browser instead, which is what the checks use. */
(function () {
  'use strict';
  var TICKS = 3;        // game ticks in a turn (a tick is 0.05s)
  var DELAY = 2;        // an order is carried out this many turns after it is given
  var DT = 0.05;
  var KEEP = 60;        // turns of orders kept in case the other side asks for them again

  var inPage = typeof window !== 'undefined';
  var localMode = inPage && /[?&]net=local\b/.test(location.search);
  var client = null;

  function available() {
    if (localMode) return typeof BroadcastChannel !== 'undefined';
    var cfg = window.POKERMON_CONFIG || {};
    return !!(cfg.supabaseUrl && cfg.supabaseKey);
  }

  /* Open a room. on.open() when it is ready, on.msg(m) for each message from the other side, on.fail(why). */
  function open(code, on) {
    var room = { send: function () {}, close: function () {}, ready: false };
    if (localMode) {
      var bc = new BroadcastChannel('skirmish-' + code);
      bc.onmessage = function (e) { on.msg(e.data); };
      room.send = function (m) { bc.postMessage(m); };
      room.close = function () { bc.close(); };
      setTimeout(function () { room.ready = true; on.open(); }, 0);
      return room;
    }
    var cfg = window.POKERMON_CONFIG || {};
    if (!cfg.supabaseUrl || !cfg.supabaseKey) { setTimeout(function () { on.fail('off'); }, 0); return room; }
    function go() {
      try {
        // its own client, signed in as nobody, so it never touches a card game sign-in on the same site
        client = client || window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'skirmish-net' },
          realtime: { params: { eventsPerSecond: 40 } }
        });
        var ch = client.channel('skirmish-' + code, { config: { broadcast: { self: false } } });
        ch.on('broadcast', { event: 'm' }, function (p) { if (p && p.payload) on.msg(p.payload); });
        ch.subscribe(function (status) {
          if (status === 'SUBSCRIBED') { room.ready = true; on.open(); }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') on.fail('lost');
        });
        room.send = function (m) { try { ch.send({ type: 'broadcast', event: 'm', payload: m }); } catch (e) { /* the next resend covers it */ } };
        room.close = function () { try { client.removeChannel(ch); } catch (e) { /* already gone */ } };
      } catch (e) { on.fail('error'); }
    }
    if (window.supabase && window.supabase.createClient) go();
    else {
      var s = document.createElement('script');
      s.src = cfg.supabaseLib || 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      s.onload = go;
      s.onerror = function () { on.fail('offline'); };
      document.head.appendChild(s);
    }
    return room;
  }

  /* A room code: four letters, leaving out the ones that are easy to mix up. */
  function newCode() {
    var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ', out = '';
    for (var i = 0; i < 4; i++) out += abc.charAt(Math.floor(Math.random() * abc.length));
    return out;
  }

  /* One live match. o: role ('host' runs the left fort, 'guest' the right), send(m), L (the rules),
     state() and setState(s). Call step() for every tick that is due: it returns false while waiting for the other side. */
  function session(o) {
    var mySide = o.role === 'host' ? 0 : 1;
    var S = { turn: 0, tick: 0, mine: {}, theirs: {}, out: [], sent: DELAY - 1, myHash: {}, peerHash: {}, okFrom: 0,
      wantSend: false, lastRs: -1, desyncs: 0, resyncs: 0, waited: 0, lastNk: 0, lastHeard: 0, side: mySide };
    for (var t = 0; t < DELAY; t++) { S.mine[t] = []; S.theirs[t] = []; }

    S.queue = function (c) { S.out.push(c); };

    function compare(n) {
      if (n < S.okFrom || S.myHash[n] === undefined || S.peerHash[n] === undefined || S.myHash[n] === S.peerHash[n]) return;
      S.desyncs++; S.okFrom = n + 1;
      if (o.role === 'host') S.wantSend = true; else o.send({ t: 'rq' });
    }
    function turnMsg(n) { return { t: 't', n: n, c: S.mine[n], p: S.mine[n - 1] || [], hn: S.turn, hv: S.myHash[S.turn] }; }

    S.onMsg = function (m) {
      if (!m) return;
      S.lastHeard = 0;
      if (m.t === 't') {
        if (S.theirs[m.n] === undefined) S.theirs[m.n] = m.c || [];
        if (m.n > 0 && S.theirs[m.n - 1] === undefined) S.theirs[m.n - 1] = m.p || [];      // each message carries the turn before it too, in case one is lost
        if (m.hn !== undefined && m.hv !== undefined) { S.peerHash[m.hn] = m.hv; compare(m.hn); }
      } else if (m.t === 'nk') {                           // the other side is missing some of my turns: send them again
        for (var n = m.n; n <= S.sent; n++) if (S.mine[n]) o.send(turnMsg(n));
      } else if (m.t === 'rq' && o.role === 'host') S.wantSend = true;
      else if (m.t === 'rs' && o.role === 'guest') {       // the host's whole match: carry on from there
        if (m.n <= S.lastRs) return;
        S.lastRs = m.n; S.resyncs++;
        o.setState(o.L.load(m.s));
        S.turn = m.n; S.tick = 0; S.okFrom = m.n; S.myHash = {}; S.peerHash = {};
      }
    };

    S.step = function () {
      var st = o.state();
      if (st.winner !== null) return true;
      if (S.tick === 0) {
        if (S.theirs[S.turn] === undefined) return false;
        S.myHash[S.turn] = o.L.hash(st);
        compare(S.turn);
        if (o.role === 'host' && S.wantSend) { S.wantSend = false; S.resyncs++; S.okFrom = S.turn; o.send({ t: 'rs', n: S.turn, s: o.L.save(st) }); }
        while (S.sent < S.turn + DELAY) {
          S.sent++;
          if (S.sent === S.turn + DELAY) { S.mine[S.sent] = S.out; S.out = []; } else if (!S.mine[S.sent]) S.mine[S.sent] = [];
          o.send(turnMsg(S.sent));
        }
        var both = o.role === 'host' ? [S.mine[S.turn], S.theirs[S.turn]] : [S.theirs[S.turn], S.mine[S.turn]];
        for (var side = 0; side < 2; side++) for (var i = 0; i < both[side].length; i++) o.L.exec(st, side, both[side][i]);
        delete S.mine[S.turn - KEEP]; delete S.theirs[S.turn - KEEP]; delete S.myHash[S.turn - KEEP]; delete S.peerHash[S.turn - KEEP];
      }
      o.L.step(st, DT);
      S.tick++;
      if (S.tick === TICKS) { S.tick = 0; S.turn++; }
      return true;
    };

    /* Call once a frame with the real seconds gone by. Runs the ticks that are due and returns how long it has been waiting. */
    S.acc = 0;
    S.run = function (real) {
      S.lastHeard += real;
      S.acc = Math.min(S.acc + real, 0.6);
      if (S.theirs[S.turn + DELAY + 1] !== undefined) S.acc += DT;        // I am behind: catch up
      var n = 0, moved = false;
      while (S.acc >= DT && n < 12) {
        if (!S.step()) break;
        S.acc -= DT; n++; moved = true;
      }
      if (moved || o.state().winner !== null) S.waited = 0;
      else if (S.acc >= DT) {
        S.waited += real; S.lastNk += real;
        if (S.waited > 0.7 && S.lastNk > 0.7) { S.lastNk = 0; o.send({ t: 'nk', n: S.turn }); }
      }
      return S.waited;
    };
    return S;
  }

  var api = { available: available, open: open, newCode: newCode, session: session, local: localMode, TICKS: TICKS, DELAY: DELAY };
  if (inPage) window.SkirmishNet = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;      // for the checks
})();
