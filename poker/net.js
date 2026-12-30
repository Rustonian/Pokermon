// Motley Poker online: the line between the table on screen (table.js) and the server (supabase/functions/poker-table).
// The page is /poker/?t=<table id>, with &sit=1 to take a chair on arriving. It signs in with the card game's own saved session, like
// the Arcade. Without ?t= this file does nothing and the page is the practice table against the computer.
//
// The server numbers the chairs 0 to 3. On screen you are always chair 0, so seat() turns what it sends: the chair to your left is 1,
// and so on. Someone watching has nobody in chair 0, and the others are 1 to 4. out() turns your moves back.
(function () {
  'use strict';
  const q = new URLSearchParams(location.search), id = (q.get('t') || '').toLowerCase(), cfg = window.POKERMON_CONFIG || {};
  if (!/^[0-9a-f-]{36}$/.test(id)) { // the practice table is for testing: on the real site, go to the game
    if (/(^|\.)motley52\.com$/.test(location.hostname) && q.get('practice') !== '1') location.replace('/');
    return;
  }
  try { const l = JSON.parse(sessionStorage.getItem('pkm-poker-look')); if (l) { document.documentElement.dataset.cards = l[0]; document.documentElement.dataset.felt = l[1]; } } catch (e) { } // the cards and felt chosen in the game
  const ua = navigator.userAgent, phone = /iPad|iPhone|iPod|Android/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  try { // phones play from the home screen, the same rule as the card game (?web=1 lets a tester through)
    const inst = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    if (q.get('web') === '1') localStorage.setItem('pkm-web', '1');
    if (phone && !inst && JSON.parse(localStorage.getItem('pkm-web')) !== 1 && !/^(localhost|127\.)/.test(location.hostname)) { location.replace('/'); return; }
  } catch (e) { }
  const N = window.POKER_NET = { id, uid: null, name: '', ver: 0, me: -1, busy: false, sit: q.get('sit') === '1', onView: () => { }, onGone: () => { }, onTom: () => { } };
  let sb = null, ch = null, mine = null, topic = '', asking = false, again = false, lost = 0;
  const turn = i => N.me >= 0 ? (i - N.me + 4) % 4 : i + 1, back = i => N.me >= 0 ? (i + N.me) % 4 : i - 1;
  function seat(v) {
    N.me = v.me; const k = N.me >= 0 ? 4 : 5, T0 = v.T, keep = T0.seats.map(s => s && [s.name, s.P && s.P.name]), chat = T0.chat, log = T0.log;
    const T = JSON.parse(JSON.stringify(Object.assign({}, T0, { chat: null, log: null })).replace(/"s([0-3])_([0-9])"/g, (m, a, b) => `"s${turn(+a)}_${b}"`)), S = Array(k).fill(null);
    T.seats.forEach((s, i) => { if (!s) return; s.name = keep[i][0]; if (s.P) s.P.name = keep[i][1]; if (v.real && T.phase !== 'done' && s.in) s.net -= s.paid; S[turn(i)] = s; });
    T.seats = S; T.log = log; T.chat = (chat || []).map(m => Object.assign({}, m, { seat: turn(m.seat) }));
    const all = a => a.map(turn), one = i => i == null || i < 0 ? i : turn(i);
    T.dealer = one(T.dealer); T.turn = one(T.turn); T.actDeck = { length: T.actDeckN || 0 }; T.deck = [];
    if (T.bet) { T.bet.need = all(T.bet.need); T.bet.done = all(T.bet.done); T.bet.pick = Object.fromEntries(Object.entries(T.bet.pick).map(([i, x]) => [turn(+i), x])); }
    if (T.lastBet) { T.lastBet.inn = all(T.lastBet.inn); T.lastBet.out = all(T.lastBet.out); }
    if (T.result) T.result.win = one(T.result.win);
    if (T.fx) { T.fx.seat = one(T.fx.seat); (T.fx.hits || []).forEach(h => { h.seat = turn(h.seat); }); }
    (T.pending || []).forEach(p => { if (p.player != null) p.player = turn(p.player); });
    return Object.assign({}, v, { T, at: Date.now(), shift: N.me });
  }
  function out(a) {
    const o = Object.assign({}, a); for (const k of ['iid', 'to', 'swapTo', 'target', 'target2', 'ally', 'healIid']) if (typeof o[k] === 'string') o[k] = o[k].replace(/^s(\d)_(\d)$/, (m, x, y) => `s${back(+x)}_${y}`);
    if (o.mimicOf != null) o.mimicOf = back(o.mimicOf); return o;
  }
  async function call(body) {
    let r; try { r = await sb.functions.invoke('poker-table', { body: Object.assign({ table: id }, body) }); } catch (e) { throw new Error("Can't reach the server. Check your connection."); }
    if (r.error) { let m = ''; try { m = (await r.error.context.json()).error; } catch (e) { } const e = new Error(m || "Can't reach the server. Check your connection."); e.status = r.error.context && r.error.context.status; throw e; }
    return r.data;
  }
  // the server sends every change straight to this player's own channel (or the watchers'), so there is nothing to ask
  function listen(key) {
    const t = 'pkm-poker-' + id + '-' + (key || 'w'); if (t === topic) return; if (mine) try { sb.removeChannel(mine); } catch (e) { }
    topic = t; N.live = false; const c = mine = sb.channel(t).on('broadcast', { event: 't' }, m => { if (c === mine && m.payload && m.payload.ver > N.ver) got(m.payload); });
    c.subscribe(s => { if (c !== mine) return; const was = N.live; N.live = s === 'SUBSCRIBED'; if (N.live && !was) N.look(); });
  }
  function got(v) { lost = 0; if (v.wallet == null) v.wallet = N.wallet; else N.wallet = v.wallet; // the watchers' channel doesn't know whose device this is
    N.heard = Date.now(); if (!v.closed) listen(v.key); if (v.closed) return N.onGone('This table has closed.'); if (v.ver < N.ver) return; const fresh = v.ver > N.ver; N.ver = v.ver; N.onView(seat(v), fresh); }
  // ask what the table looks like now. One question at a time; if something happened meanwhile, ask once more
  N.look = async function () {
    if (asking) { again = true; return; } asking = true;
    let v = null; try { v = await call({ act: 'look' }); }
    catch (e) { if (e.status === 404 || e.status === 403) N.onGone(e.message); else if (++lost === 3) N.onLost && N.onLost(); }
    asking = false; if (v) got(v); if (again) { again = false; N.look(); }
  };
  // resolves to what went wrong, or null
  N.move = async function (a) {
    if (N.busy && a.type !== 'say') return null; if (a.type !== 'say') N.busy = true; document.body.classList.toggle('sending', N.busy);
    let err = null, v = null; try { v = await call({ act: 'move', move: out(a) }); } catch (e) { err = e.message; N.look(); }
    if (a.type !== 'say') N.busy = false; document.body.classList.toggle('sending', N.busy); if (v) got(v); return err;
  };
  N.tom = i => { try { ch.send({ type: 'broadcast', event: 'tom', payload: { f: N.me, t: back(i) } }); } catch (e) { } };
  N.start = async function () {
    try { sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey); } catch (e) { return N.onGone('The table could not load. Reload and try again.'); }
    const r = await sb.auth.getSession().catch(() => null), u = r && r.data && r.data.session && r.data.session.user; if (!u) return N.onGone('Sign in at the card table first.');
    const p = await sb.from('profiles').select('username').eq('id', u.id).maybeSingle(); if (p.error || !p.data || !p.data.username) return N.onGone('Sign in at the card table first.');
    N.uid = u.id; N.name = p.data.username; if (window.POKER_TAVERN) try { window.POKER_TAVERN.start(sb, N.uid, N.name); } catch (e) { console.error(e); } // the Tavern's chat; the table works without it
    ch = sb.channel('pkm-poker-' + id, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'tom' }, m => { const d = m.payload || {}; if (N.ver && [0, 1, 2, 3].includes(d.f) && [0, 1, 2, 3].includes(d.t) && d.f !== N.me) N.onTom(turn(d.f), turn(d.t)); });
    ch.subscribe(() => { });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) N.look(); }); window.addEventListener('online', () => N.look());
    if (N.sit) { try { history.replaceState(null, '', location.pathname + '?t=' + id); } catch (e) { } const e = await N.move({ type: 'sit' }); if (e && e !== 'You are already at this table.') N.sitError = e; if (!N.ver) await N.look(); } else await N.look();
  };
})();
