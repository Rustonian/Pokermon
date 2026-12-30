// The Motley Poker table. Online it shows the server's table; without a table id it is one person against the computer, for practice.
// EDIT table.src.js, not table.js: tools/poker-page.py makes table.js by filling in every //@duel line with the duel screen's own
// code from ../app.js (cards, pop-ups, the hand, drag and drop, retreat, draw, end turn), so the two always look and work the same.
(function () {
  const K = window.MOTLEY_POKER, E = window.POKERMON, D = E.DATA, SFX = window.POKERMON_SFX, $ = s => document.querySelector(s);
  const NET = window.POKER_NET || null; // online: the server runs the table (net.js) and S.T is only what this seat may see. Without it, a practice table played here
  let N = {}; // what came with the last look: who is waiting, the next deal, is it practice
  const ME = 0, TURN = 60, COIN = '🪙';
  const REGULARS = ['SirFlagon', 'OldMags', 'Turnip_Knight', 'ThimbleWitch', 'BrotherHops', 'goblinbreath', 'LadyPumpernickel', 'Mudfoot', 'BardOfBadLuck', 'Wobbly_Wat'];
  let S = { T: null, foes: 2, purse: 20, clock: true, fast: false, name: 'Ruston' }; // everything worth keeping
  const app = { mode: 'poker', fly: [], betN: 0, paidHand: 0, outs: {}, snap: null, strip: null, aim: false, says: {}, chatSeen: 0, view: null, seat: 0, sel: new Set(), fresh: new Set(), order: {}, prev: null, coin: null, pick: null, box: null, hits: null, ovKey: '', autoTm: null, logN: null, map: null };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const desk = () => false, arcadeOk = () => false, xs = t => t, DEAL_GAP = 230;
  // the duel screen's Sci-fi parts, switched off: a poker table deals Classic Players only
  let deckOnce = null; const plainOut = t => t, PWORDS = { m: {} }, mslFly = () => { };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // ---------- the duel screen's parts ----------
  let handlers = [], sheetH = [], sheetTok = 0, suppressClick = 0;
  const on = fn => { handlers.push(fn); return `data-h="${handlers.length - 1}"`; };
  const son = fn => { sheetH.push(fn); return `data-s="${sheetH.length - 1}"`; };
  const TIPS = '.abil, .sti, .aff[data-tip]';
  document.addEventListener('click', e => {
    if (Date.now() - suppressClick < 80) return;
    const ab = e.target.closest(TIPS); if (ab) { tipFor === ab && tipTap ? hideTip() : showTip(ab, true); return; }
    hideTip();
    const s = e.target.closest('[data-s]'); if (s) { if (!s.disabled) { const f = sheetH[+s.dataset.s]; if (f) f(e); } return; }
    const ov = e.target.closest('[data-ov]'); if (ov) return overlayClick(ov.dataset.ov);
    const el = e.target.closest('[data-h]'); if (el && !el.disabled) { const f = handlers[+el.dataset.h]; if (f) f(e); }
  });
  //@duel tips
  //@duel sheets
  //@duel helpers
  //@duel prompts
  //@duel moves
  //@duel hand
  //@duel turn
  const tom = { last: 0, live: [], raf: 0 }, armed = () => false;
  //@duel tomatoes

  // ---------- where a table differs from a duel ----------
  // The duel code looks at two sides. app.view is you against one opponent (`focus`, the one last tapped); app.all has the rest.
  const twinNote = () => ''; // Pick 3's note about two of the same Player: never at a table
  let focus = null;
  const see = () => NET ? JSON.parse(JSON.stringify(S.T)) : K.viewFor(S.T, ME), chairs = () => S.T.seats.map((x, i) => i).filter(i => i && S.T.seats[i]);
  const seat = i => S.T.seats[i], here = () => !!seat(ME) && !seat(ME).leaving, inHand = () => here() && K.active(S.T).includes(ME);
  const NOBODY = () => ({ name: S.name, hand: [], acts: [], chars: {}, arena: null, bench: [], ko: [], handCount: 0, actsCount: 0 });
  function makeView() {
    const T = see(), rv = app.fly.find(f => f.kind === 'reveal');
    if (rv) { for (const i of rv.out) if (i !== ME && !rv.shown.includes(i) && rv.snap) T.seats[i] = rv.snap.seats[i]; if (rv.snap) T.log = T.log.filter(l => l.n <= rv.snap.logN); } // no peeking at who folded
    for (const f of app.fly) if (f.kind === 'out' && !f.on && T.seats[f.seat]) T.seats[f.seat].out = false;
    const side = i => { const s = T.seats[i]; return s && s.P ? Object.assign(s.P, { name: s.name, handCount: s.P.handN, actsCount: s.P.actsN }) : Object.assign(NOBODY(), { name: s ? s.name : '' }); };
    const foes = chairs(), live = foes.filter(i => K.active(S.T).includes(i));
    if (!live.includes(focus)) focus = live[0] != null ? live[0] : foes[0];
    const mine = inHand() || (seat(ME) && seat(ME).P && seat(ME).out), P = mine ? side(ME) : NOBODY(), O = focus != null ? side(focus) : NOBODY();
    app.all = Object.fromEntries(foes.map(i => [i, side(i)])); app.live = live; app.T = T;
    app.view = { me: 0, players: [P, live.length > 1 && T.phase === 'arena' ? Object.assign({}, O, { name: 'the others' }) : O], phase: T.phase === 'arena' ? 'setup' : T.phase, turn: T.turn === ME ? 0 : 1, turnNo: T.turnNo, t: T.t || {}, seq: T.seq,
      pending: (T.pending || []).map(x => x.type === 'wait' ? { type: 'wait', player: 1 } : Object.assign({}, x, { player: 0 })), discard: T.discard, actDiscard: T.actDiscard, deckCount: T.deckN, actDeckCount: S.T.actDeck.length, log: T.log.map(l => l.m), winner: null };
    return app.view;
  }
  const against = i => Object.assign({}, app.view, { players: [app.view.players[0], app.all[i]] });
  const share = n => E.share({ tbl: { split: Math.max(1, app.live.length) } }, n);
  // Your attacks: what each opponent would take after the split ("15", or "15-20" when it differs). Theirs: what you would take.
  function liveDmg(v, owner, iid, a, where, boost) {
    if (a.effect === 'mimic') return { text: '?', cls: '', why: '' };
    const split = owner ? Math.max(1, app.live.length - (inHand() ? 0 : 1)) : app.live.length;
    const cut = n => E.share({ tbl: { split } }, n), ps = (owner ? [v] : app.live.map(against)).map(w => { let O = w.players[1 - owner], t = where === 'bench' ? O.bench[0] : null; const at = O.chars[t || O.arena];
      if (at && !at.cid) { O = Object.assign({}, O, { arena: null }); t = null; const ps2 = w.players.slice(); ps2[1 - owner] = O; w = Object.assign({}, w, { players: ps2 }); } // aimed at a face-down Player: only what is known counts
      return E.preview(w, owner, iid, a, t, boost && a.boost ? O.chars[O.arena] && O.chars[O.arena].dmg > 0 : boost); });
    if (!ps.length) return { text: plainDmg(a), cls: '', why: '' };
    if (ps[0].charging) return { text: '0', cls: 'down', why: '' };
    if (ps.every(p => !p.printed && !p.dmg)) return { text: '', cls: '', why: '' };
    const lo = Math.min(...ps.map(p => cut(p.flips ? Math.min(p.low, p.dmg) : p.dmg))), hi = Math.max(...ps.map(p => cut(p.dmg)));
    return { text: lo < hi ? lo + '-' + hi : String(hi), cls: '', why: '' };
  }
  const seatOf = iid => +iid.slice(1).split('_')[0];
  function showDetail(owner, iid) { if (owner) { focus = seatOf(iid); makeView(); } duelDetail(owner, iid); }
  const others = () => app.live.map(i => app.all[i]);
  function actUsable(v, card) {
    if (card.k === 'banish') return others().some(O => O.bench.length); if (card.k === 'glove') return v.turnNo > 1 && others().some(O => O.handCount); if (card.k === 'dispel') return others().some(O => alive(O).some(i => O.chars[i].energy.length));
    return duelUsable(v, card);
  }
  const EVERYONE = ['banish', 'dispel', 'glove']; // these land on every opponent, so they are played on the board, not on one Player
  function actTargets(v, card) { return EVERYONE.includes(card.k) ? { board: true } : duelTargets(v, card); }
  async function playActOn(card, iid) {
    const base = { type: 'activity', actId: card.id };
    if (card.k === 'glove') { const n = others().filter(O => O.handCount).length; if (!n) return toast('Nobody has a playing card in hand.');
      const slot = n === 1 ? 0 : await chooseFaceDown("Thieves' Glove: take a card", n, FAN); if (slot !== null) act({ ...base, slot }); return; }
    if (EVERYONE.includes(card.k)) return act(base);
    return duelPlayOn(card, iid);
  }
  const FAN = 'One card from each opponent, shuffled face down. Tap one to take it. The rest are discarded.';
  const TXT = { glove: 'Draws a random playing card from every opponent, face down. You take one and the rest are discarded', banish: "Every opponent's Arena Player swaps with their benched one", dispel: "Discards the highest attached card from every opponent's Arena Player",
    loaded: 'Every coin flip goes your way until your next turn comes round', mirror: 'Prevent all damage to your Arena Player until your next turn', trap: 'Secretly trap your Arena Player. Until your next turn, every Player that attacks it takes 30' };
  const actDef = (v, k) => Object.assign({}, E.ACT_BY_ID[k], TXT[k] ? { text: TXT[k] } : {});

  // The duel's attack steps, one pop-up at a time. The only change: no "hit which Player?", because everyone is hit.
  async function doAttack() {
    const v = app.view, P = v.players[0], c = P.chars[P.arena], d = E.def(c), n = app.live.length;
    const blocked = v.turnNo === 1 || v.t.sleepBlocked;
    const note = v.turnNo === 1 ? "The first player can't attack on turn 1." : v.t.sleepBlocked ? `${d.name} is ${v.t.blockWhy || 'asleep'} and can't attack this turn.` : `Attacking ends your turn.${n > 1 ? ` It hits all ${n} opponents: the number is what each one takes.` : ''}`;
    const foe = O => O.chars[O.arena], used = a => a.effect === 'possess' && others().every(O => foe(O).wasPossessed);
    const idx = await choose(`${d.icon} ${d.name} attacks`, d.attacks.map((a, i) => { const ld = liveDmg(v, 0, P.arena, a), off = E.attackOff(c, i), rest = E.resting(c, a); return {
      label: `${esc(a.name)}${affIcon(a, true)}<b class="admg r">${ld.text}</b>`,
      sub: rest ? "⏳ Can't be used two turns in a row. Ready again next turn" : off ? '👻 Switched off by Possession until it leaves the Arena' : used(a) ? '✖ Everyone has already been possessed once' : `${E.canPay(c, a) ? '✔ ' : '✖ '}${needText(c, a, d.cls)}${a.text ? ' · ' + esc(a.text) : ''}`,
      disabled: blocked || off || rest || used(a) || !E.canPay(c, a), value: String(i) }; }), note);
    if (idx === null) return;
    const action = { type: 'attack', idx: +idx }; let atk = d.attacks[+idx];
    if (atk.effect === 'mimic') {
      const list = app.live.flatMap(i => { const f = foe(app.all[i]), fd = E.def(f); return fd.attacks.map((a, k) => ({ a, i, k, fd })); });
      const m = await choose('Copy which attack?', list.map((x, j) => ({ label: `${esc(x.a.name)}${affIcon(x.a, true)}<b class="admg r">${liveDmg(v, 0, P.arena, x.a).text}</b>`, sub: `${x.fd.icon} ${esc(x.fd.name)}${x.a.text ? ' · ' + esc(x.a.text) : ''}`, disabled: x.a.effect === 'mimic' || used(x.a) || E.resting(c, x.a), value: String(j) })));
      if (m === null) return; action.mimicOf = list[+m].i; action.mimicIdx = list[+m].k; atk = list[+m].a;
    }
    if (atk.effect === 'possess') {
      const k = await choose('Switch off which attack, on every opponent?', [0, 1].map(j => ({ label: j ? 'Their second attack' : 'Their first attack', sub: others().map(O => (E.def(foe(O)).attacks[j] || { name: 'none' }).name).map(esc).join(', '), value: String(j) })));
      if (k === null) return; action.possessIdx = +k;
    }
    const benched = others().filter(O => O.bench.length);
    if (!E.uncharged(c, atk)) {
      if (atk.target === 'any' && benched.length) {
        const t = await choose('Hit which Players?', [{ label: `Arena Players<b class="admg r">${liveDmg(v, 0, P.arena, atk).text}</b>`, sub: 'Every opponent', value: 'arena' }, { label: `Benched Players<b class="admg r">${liveDmg(v, 0, P.arena, atk, 'bench').text}</b>`, sub: benched.length < n ? 'The Arena Player of anyone whose Bench is empty' : 'Every opponent', value: 'bench' }]);
        if (!t) return; action.where = t;
      }
      if (atk.effect === 'lure' && benched.length) {
        const t = await choose('Lure their benched Players into the Arena?', [{ label: 'Leave the Arena as it is', value: '-' }, { label: 'Swap every opponent', sub: 'Then the attack hits whoever comes in', value: 'y' }]);
        if (!t) return; if (t === 'y') action.pull = true;
      }
      const loot = atk.effect === 'plunder' ? others().filter(O => foe(O).energy.length).length : atk.effect === 'nightraid' ? others().filter(O => O.bench.some(i => O.chars[i].energy.length)).length : atk.effect === 'pickpocket' ? others().filter(O => O.handCount).length : 0;
      if (loot > 1) { const slot = await chooseFaceDown(`${atk.name}: take a card`, loot, FAN); if (slot === null) return; action.slot = slot; }
      if (atk.effect === 'smokebomb' && P.bench.length) {
        const t = await choose('Swap out after the attack?', [{ label: 'Stay in the Arena', value: '-' }, ...P.bench.map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), value: i }))]);
        if (!t) return; if (t !== '-') action.swapTo = t;
      }
      const pickCards = (k, text, pool) => chooseMulti(text, pool.map(x => ({ label: E.cardLabel(x), value: x.id })), s => ({ ok: s.length === k, note: `Selected ${s.length} of ${k}` }));
      if (atk.boostDiscard && others().some(O => foe(O).dmg > 0) && c.energy.length >= atk.boostDiscard) {
        const k = atk.boostDiscard, cards = plural(k, 'attached card');
        const p = await choose(`${atk.name}: pay for the extra damage?`, [{ label: `Discard ${cards}<b class="admg r">${liveDmg(v, 0, P.arena, atk, null, true).text}</b>`, sub: 'More against every Player that is already damaged', value: 'y' }, { label: `Keep your cards<b class="admg r">${liveDmg(v, 0, P.arena, atk).text}</b>`, value: 'n' }]);
        if (!p) return;
        if (p === 'y') { action.boost = true; if (c.energy.length > k) { const ids = await pickCards(k, `${atk.name}: discard ${cards}`, c.energy); if (!ids) return; action.payIds = ids; } }
      }
      if (atk.perDiscard && c.energy.length) {
        const p = await choose(`${atk.name}: how many attached cards to discard?`, [...Array(c.energy.length + 1).keys()].slice(E.leastDiscard(c, atk)).map(k => ({ label: `${k ? 'Discard ' + plural(k, 'card') : 'Keep your cards'}<b class="admg r">${liveDmg(v, 0, P.arena, atk, null, k).text}</b>`, value: String(k) })), `Each card you discard adds ${atk.perDiscard} damage, split between everyone.`);
        if (!p) return; const k = +p; action.extra = k;
        if (k && k < c.energy.length) { const ids = await pickCards(k, `${atk.name}: discard ${plural(k, 'attached card')}`, c.energy); if (!ids) return; action.payIds = ids; }
      }
      if (atk.discard) { const k = E.payCount(c, atk), pool = E.payable(c, atk); if (pool.length > k) { const ids = await pickCards(k, `${atk.name}: discard ${plural(k, 'attached card')}`, pool); if (!ids) return; action.payIds = ids; } }
    }
    act(action);
  }

  // ---------- moves ----------
  function go(p, a) {
    if (NET) { if (a.type === 'bet') a = Object.assign({ stage: S.T.bet && S.T.bet.stage }, a); const talk = a.type === 'say'; if (!talk && app.sent === N.ver) return null; if (!talk) app.sent = N.ver; // one move for each look at the table: a double tap is not a second move
      NET.move(a).then(e => { if (e) { if (!talk) app.sent = null; else unsaid(a.text); toast(e); } }); return null; }
    if (S.T.phase === 'bet') app.snap = see(); const r = K.apply(S.T, p, a); if (r.err) return r.err; S.T = r.T; news(); render(); return null; }
  function act(a) { held = false; app.sel.clear(); app.fresh.clear(); clearTimeout(app.autoTm); const e = go(ME, a.type === 'setupPick' ? { type: 'arena', iid: a.iid } : a); if (e) toast(e); }
  function fill() {
    const order = S.foes === 1 ? [2] : S.foes === 2 ? [1, 3] : [1, 2, 3];
    for (const i of order) if (!seat(i)) { const used = S.T.seats.filter(Boolean).map(s => s.name), free = REGULARS.filter(n => !used.includes(n)); S.T = K.apply(S.T, i, { type: 'sit', bot: true, coins: 20, name: free[Math.floor(Math.random() * free.length)] }).T; }
  }
  const sitting = () => ({ type: 'sit', name: S.name, coins: S.purse, start: S.start == null ? S.purse : S.start, wins: S.wins || 0 });
  function openTable() { if (S.purse < K.BUYIN) S.purse = 20; S.T = K.newTable(); app.fx = 0; app.logN = null; app.fly = []; app.betN = app.paidHand = app.sang = 0; S.start = S.purse; S.wins = 0; app.outs = {}; app.strip = null; app.aim = false; app.says = {}; app.chatSeen = 0; S.T = K.apply(S.T, ME, sitting()).T; fill(); go(ME, { type: 'deal' }); }
  function nextHand() {
    for (let i = 1; i < 4; i++) { const s = seat(i); if (s && (s.coins < K.BUYIN || Math.random() < 0.12)) S.T = K.apply(S.T, i, { type: 'stand' }).T; }
    fill(); app.seenLog = S.T.logN; go(S.T.seats.findIndex(Boolean), { type: 'deal' });
  }
  function getUp() { closeSheet(); if (NET) return void go(ME, { type: 'stand' }); S.purse = seat(ME).coins; S.start = seat(ME).start; S.wins = seat(ME).wins; go(ME, { type: 'stand' }); }
  function sitDown() { closeSheet(); if (NET) return void go(ME, { type: 'sit' }); if (S.purse < K.BUYIN) { S.start = (S.start || 0) + 20 - S.purse; S.purse = 20; } const e = go(ME, sitting()); if (e) toast(e); }
  function skip() {
    let T = S.T, n = 0; while (T.phase !== 'done' && n++ < 4000) { const p = T.phase === 'bet' ? T.bet.need.find(i => T.bet.pick[i] == null) : T.phase === 'arena' ? K.active(T).find(i => !T.seats[i].P.ready) : T.turn; let r = K.apply(T, p, K.bot(T, p)); if (r.err) r = K.apply(T, p, { type: 'endTurn' }); if (r.err) r = K.apply(T, p, { type: 'timeout' }); if (r.err) break; T = r.T; }
    S.T = T; app.fx = T.fx ? T.fx.id : 0; app.coin = app.pick = app.box = null; app.strip = null; app.betN = T.lastBet ? T.lastBet.n : 0; app.logN = T.logN; T.seats.forEach((s, i) => { app.outs[T.hand + ':' + i] = 1; }); app.fly = []; bank(); render();
  }

  // ---------- the clock and the computer players ----------
  let left = TURN, owner = '', thinkAt = 0;
  const pace = ms => S.fast ? ms * 0.35 : ms;
  setInterval(() => {
    const T = S.T; if (!T || document.hidden) return; const now = Date.now();
    if (NET) return online(now);
    const key = `${T.hand}:${T.phase}:${T.bet ? T.bet.stage : ''}:${T.turnNo}`;
    if (key !== owner) { owner = key; left = T.phase === 'done' ? 15 : TURN; thinkAt = now + pace(700); }
    if (app.coin || app.pick || app.box || app.strip || flying()) return; // everyone waits while a result is on screen
    const wait = inHand() && (T.phase === 'bet' ? T.bet.need.includes(ME) && T.bet.pick[ME] == null : T.phase === 'arena' ? !seat(ME).P.ready : T.phase === 'play' && T.turn === ME);
    if (wait && S.clock) { const was = Math.ceil(left); left -= 0.2; tick(); if (left < 10 && left > 0 && Math.ceil(left) !== was) SFX.play('tock', { n: was }); if (left <= 0) { if (sheetOpen()) closeSheet(); endDrag(); go(ME, { type: 'timeout' }); toast('Out of time.'); return; } }
    if (T.phase === 'done') { left -= 0.2; tick(); if (left <= 0 && !sheetOpen()) nextHand(); return; }
    if (T.phase === 'wait') { if (T.seats.filter(Boolean).length > 1) nextHand(); return; }
    if (now < thinkAt) return;
    let p = null;
    if (T.phase === 'bet') p = T.bet.need.find(i => seat(i).bot && T.bet.pick[i] == null); else if (T.phase === 'arena') p = K.active(T).find(i => seat(i).bot && !seat(i).P.ready); else if (T.turn !== ME) p = T.turn;
    if (p == null) return;
    thinkAt = now + pace(T.phase === 'play' ? 1000 : 450);
    if (go(p, K.bot(T, p)) && go(p, { type: 'endTurn' })) go(p, { type: 'timeout' });
  }, 200);
  function tick() { const all = S.T && ['done', 'wait'].includes(S.T.phase) ? (NET ? 12 : 15) : TURN; document.querySelectorAll('.clock').forEach(c => { c.firstChild.style.width = Math.max(0, left / all * 100) + '%'; c.classList.toggle('hot', left < 12 && all === TURN); }); }
  // ---------- online: what the server sends, shown one step at a time ----------
  const inbox = [], showing = () => app.coin || app.pick || app.box || app.strip || flying(); let shownAt = 0, askAt = 0;
  const myWait = T => inHand() && (T.phase === 'bet' ? T.bet.need.includes(ME) && T.bet.pick[ME] == null : T.phase === 'arena' ? !seat(ME).P.ready : T.phase === 'play' && T.turn === ME);
  function clockOf(v) { const gone = Date.now() - v.at, ms = v.left != null ? v.left : v.next; left = ms == null ? Infinity : (ms - gone) / 1000; }
  function arrived(v, fresh) { if (!fresh && S.T) { Object.assign(N, { regIn: v.regIn, at: v.at }); if (!inbox.length) clockOf(v); return; } inbox.push(v); pump(); }
  function pump() {
    if (!inbox.length || S.T && showing()) return;
    if (inbox.length > 3) inbox.splice(0, inbox.length - 1); // far behind (the phone was asleep, say): just show how things are now
    const v = inbox.shift(), T = v.T, was = S.T && myWait(S.T), first = !S.T || v.shift !== N.shift;
    if (!first && S.T.phase === 'bet') app.snap = see();
    N = v; S.T = T; S.name = NET.name; S.purse = v.wallet; clockOf(v);
    if (first) { quiet(); } else news();
    if (was && !myWait(T)) { app.sel.clear(); endDrag(); if (sheetOpen() && !$('.sheet .cpanel') && !$('.sheet .lb')) closeSheet(); } // too late for whatever was being chosen
    render(); if (inbox.length) setTimeout(pump, 60);
  }
  function online(now) {
    pump(); const T = S.T, was = Math.ceil(left); left -= 0.2; tick();
    if (myWait(T) && !showing()) { if (left < 10 && left > 0 && Math.ceil(left) !== was) SFX.play('tock', { n: was }); if (left <= 0 && left > -0.3) { if (sheetOpen()) closeSheet(); endDrag(); toast('Out of time.'); } }
    const e = $('[data-count]'); if (e) e.textContent = countdown(); talkPaint();
    // The server sends every change by itself. Ask only when the line is down, when it has been quiet for a while (a message may be lost), or when
    // a clock has run out: the player on the clock first, the others only if that didn't do it.
    const over = Math.max(-left, N.regIn != null ? (now - N.at - N.regIn) / 1000 : -1), late = myWait(T) || !here() && !chairs().length ? 1.6 : NET.me >= 0 ? 5 + 3 * NET.me : 20;
    const quiet = now - Math.max(NET.heard || 0, askAt); if (over > late && now - askAt > 4000 || !NET.live && now - askAt > 6000 || quiet > (T.phase === 'wait' || myWait(T) ? 50000 : 25000)) { askAt = now; NET.look(); }
  }
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function countdown() {
    if (isFinite(left)) return left > 0 ? `${S.T.hand ? 'Next hand' : 'First hand'} in ${Math.ceil(left)}` : 'Dealing…';
    if (N.regIn != null) return N.regIn - (Date.now() - N.at) > 0 ? `A Regular sits down in ${mmss(N.regIn - (Date.now() - N.at))}` : 'A Regular is on the way…';
    return 'Waiting for another player';
  }
  const COINLINE = () => N.practice ? 'Practice hand: no coins change hands. It counts when two or more players are in.' : '';
  function chairsHtml() {
    return `<div class="chairs">${Array.from({ length: N.size }, (_, k) => { const i = NET.me >= 0 ? (k - NET.me + 4) % 4 : k + 1, s = S.T.seats[i]; return `<div class="chair ${s ? '' : 'none'} ${s && i === ME ? 'me' : ''}">${s ? `${s.reg ? '🏮 ' : ''}${esc(s.name)}` : 'Empty chair'}</div>`; }).join('')}</div>${N.queue.length ? `<p class="muted">Waiting for a chair: ${N.queue.map(esc).join(', ')}</p>` : ''}`;
  }
  function waitBox() {
    if (!NET || app.T.phase !== 'wait') return '';
    return `<div class="box winner"><div class="logo">${here() ? 'Your table' : 'Motley Poker'}</div>${chairsHtml()}<p data-count>${countdown()}</p>
      <p class="muted">${N.regulars ? 'Tavern Regulars may sit here.' : 'No Regulars at this table.'} A hand costs ${N.buyin} coins at most.</p>${seatBtn()}</div>`;
  }
  const full = () => chairs().length + (seat(ME) ? 1 : 0) >= N.size;
  function seatBtn() {
    if (here()) return `<button class="btn ghost" ${on(getUp)}>Get up</button>`;
    if (N.queued) return `<p>You get a Regular's chair before the next hand.</p><button class="btn ghost" ${on(getUp)}>Never mind</button>`;
    if (full() && !S.T.seats.some(s => s && s.reg)) return `<p class="muted">Every chair is taken. You can watch.</p><button class="btn ghost" ${on(leave)}>Back to Games</button>`;
    return `<button class="btn" ${on(sitDown)}>${full() ? "Take a Regular's chair" : 'Sit down'}</button><button class="btn ghost" ${on(leave)}>Back to Games</button>`;
  }
  function leave() { closeSheet(); const go = () => { location.href = '../'; }; if (S.T && (here() || N.queued)) NET.move({ type: 'stand' }).then(go); else go(); }
  function gone(msg) { inbox.length = 0; S.T = null; app.view = null; app.fly = []; app.coin = app.pick = app.box = app.strip = null; closeSheet(); $('#overlay').className = 'overlay hidden'; app.ovKey = '';
    handlers = []; $('#app').innerHTML = `<div class="lobby"><h1 class="logo">Motley Poker</h1><div class="box"><p>${esc(msg)}</p><button class="btn" ${on(leave)}>Back to Games</button></div></div>`; }
  function quiet() { // the first look at a table, or from a different chair: nothing that already happened is news
    const T = S.T; Object.assign(app, { fx: T.fx ? T.fx.id : 0, logN: T.logN, seenLog: T.logN, betN: T.lastBet ? T.lastBet.n : 0, paidHand: T.phase === 'done' ? T.hand : 0, sang: T.phase === 'done' ? T.hand : 0, fly: [], coin: null, pick: null, box: null, strip: null, hits: null, prev: null, says: {}, aim: false, outs: {} });
    T.seats.forEach((s, i) => { if (s && s.out) app.outs[T.hand + ':' + i] = 1; }); heard(true);
  }
  const CLOCK = '<div class="clock"><i></i></div>';

  // ---------- what just happened: the duel's coin flips, face-down pick and attack box ----------
  function news() {
    const T = S.T, f = T.fx;
    const brief = f && f.id !== app.fx && f.seat !== ME && (f.kind === 'coins' || f.loot || f.kind === 'attack') && !(f.lines || []).some(l => /is knocked out!/.test(l));
    if (brief) { app.fx = f.id; // an opponent's turn goes by in a short strip over the log; a knockout still gets the full box
      const hit = {}; for (const h of f.hits || []) if (h.seat !== f.seat) hit[h.seat] = (hit[h.seat] || 0) + h.amt;
      const o = Object.keys(hit).filter(i => +i !== ME).map(i => hit[i]), span = a => Math.min(...a) === Math.max(...a) ? a[0] : Math.min(...a) + '-' + Math.max(...a), out = [];
      if (hit[ME]) out.push(`<b>You take ${hit[ME]}</b>`); if (o.length) out.push(`${hit[ME] ? (o.length > 1 ? 'the others' : 'the other') : inHand() ? 'the others' : 'everyone'} ${o.length > 1 || !hit[ME] ? 'take' : 'takes'} ${span(o)}`);
      const names = seat(ME) && seat(ME).P ? Object.values(seat(ME).P.chars).map(c => E.shortName(Object.assign({}, c, { hid: null }))) : [];
      const mark = (f.lines || []).find(l => names.some(n => l.startsWith(n + ' ')) && !/ takes \d| takes no| is dragged| steps/.test(l)); if (mark) out.push(esc(mark));
      if (f.loot) out.push(`keeps ${esc(E.cardLabel(f.loot.card))}`); if (f.coins && f.coins.length && !(f.kind === 'attack' && out.length > 2)) out.push(esc(f.coins[f.coins.length - 1].note || f.coins.map(c => c.h ? 'heads' : 'tails').join(', ')));
      if (!out.length && f.lines && f.lines[1]) out.push(esc(f.lines[1]));
      const st = app.strip = { icon: f.icon || COIN, who: seat(f.seat) ? seat(f.seat).name : '', title: f.kind === 'coins' ? f.coins[0].label : f.who ? `${f.who}: ${f.title}` : f.title, sub: out.join(' · '), full: f.kind === 'attack' ? { id: f.id, by: f.seat, icon: f.icon, lines: f.lines, src: f.src, up: 0 } : null };
      if (f.coins && f.coins.length && SFX) SFX.play('coin', { n: f.coins.length }); else if (f.loot && SFX) SFX.play('steal');
      if (f.hits) app.hits = f.hits.map(h => ({ owner: h.seat === ME ? 0 : 1, iid: h.iid, amt: h.amt }));
      setTimeout(() => { if (app.strip === st) { app.strip = null; render(); } }, pace(f.kind === 'attack' ? 2600 : 1900));
    } else if (f && f.id !== app.fx) { app.fx = f.id;
      if (f.coins && f.coins.length) { const sets = []; for (const c of f.coins) { const l = sets[sets.length - 1]; if (l && l.label === c.label && !l.note) { l.flips.push(c.h); l.note = c.note; } else sets.push({ label: c.label, flips: [c.h], note: c.note }); }
        const cn = app.coin = { id: f.id, sets }; if (SFX) SFX.play('coin', { n: f.coins.length }); setTimeout(() => { if (app.coin === cn) { app.coin = null; render(); } }, pace(3600)); }
      if (f.loot) { const pk = app.pick = { id: f.id, by: f.seat, n: f.loot.n, slot: f.loot.slot, card: f.loot.card }; if (SFX) SFX.play('deal'); setTimeout(() => { if (app.pick === pk) { app.pick = null; render(); } }, pace(4200) + (f.coins && f.coins.length ? pace(3600) : 0)); }
      if (f.kind === 'attack') { const b = app.box = { id: f.id, by: f.seat, icon: f.icon, lines: f.lines, src: f.src }; app.hits = f.hits.map(h => ({ owner: h.seat === ME ? 0 : 1, iid: h.iid, amt: h.amt })); b.up = 0; }
      if (f.kind === 'act' && f.seat !== ME) { const l = T.log.slice().reverse().find(x => / plays /.test(x.m)); if (l) toast(`${f.icon} ${l.m}`); }
    }
    bank();
    if (SFX) { const c = T.log.filter(l => app.logN != null && l.n > app.logN && (l.only == null || l.only === ME)).map(l => SFX.cueFor(l.m)).filter(Boolean); app.logN = T.logN; if (c.length) SFX.cues(c); }
  }
  // ---------- coins on the move ----------
  // Bets: everyone's coins meet in the middle of the table, then drop into the pot together. The payout: the pot spills back
  // out and runs to the winner's wallet, counting up as it lands. app.fly is the line of moves still to show; until one has
  // landed, the pot and the wallets show what they held before it.
  const flying = () => app.fly.length > 0;
  function bank() { // new bets and payouts since the last look
    const T = S.T, b = T.lastBet, res = T.phase === 'done' && T.result;
    T.seats.forEach((s, i) => { const k = T.hand + ':' + i; if (s && s.out && !app.outs[k]) { app.outs[k] = 1; app.fly.push({ kind: 'out', seat: i }); } });
    if (b && b.n !== app.betN) { app.betN = b.n;
      if (b.stage > 1 || b.out.length) app.fly.push({ kind: 'reveal', stage: b.stage, out: b.out, order: b.inn.concat(b.out).sort((x, y) => (x - T.dealer + 9) % T.seats.length - (y - T.dealer + 9) % T.seats.length), shown: [], snap: app.snap });
      if (b.inn.length) app.fly.push({ kind: 'bet', from: b.inn.slice(), each: K.COST[b.stage], total: K.COST[b.stage] * b.inn.length, got: 0 }); }
    if (res && app.paidHand !== T.hand) { app.paidHand = T.hand; if (res.win != null) app.fly.push({ kind: 'win', to: res.win, total: res.pot, got: 0 }); else app.over = false; }
  }
  // Online, a player's wallet is their own business: the others show how much they are up or down. In a practice hand everyone has the same practice coins.
  const isNet = i => NET && i !== ME && !N.practice, worth = i => { const s = S.T.seats[i]; return !s ? 0 : isNet(i) ? s.net || 0 : i === ME && NET && S.T.phase === 'wait' ? N.wallet : s.coins; };
  const money = i => { const n = purseNow(i, worth(i)); return isNet(i) ? (n > 0 ? '+' : '') + n : n; };
  const potNow = T => (T.pot || (T.phase === 'done' && T.carry) || 0) + app.fly.reduce((n, f) => n + (f.kind === 'win' ? f.total - f.got : f.kind === 'bet' ? f.got - f.total : 0), 0);
  const purseNow = (i, coins) => coins - app.fly.reduce((n, f) => n + (f.kind === 'win' && f.to === i ? f.total - f.got : 0), 0);
  function counts() { // the numbers, without redrawing the table
    const T = S.T; if (!T) return; const e = $('[data-pot]'); if (e) e.textContent = potNow(T);
    document.querySelectorAll('[data-purse]').forEach(x => { const i = +x.dataset.purse; if (T.seats[i]) x.textContent = money(i); });
  }
  const mid = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const walletOf = i => document.querySelector(`[data-wallet="${i}"]`) || $('.topbar .who');
  const bump = el => el && el.animate && el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 220 });
  function startFly() {
    const f = app.fly[0]; if (!f || f.on || app.coin || app.pick || app.box || app.strip || !$('[data-pot]')) return;
    f.on = true; const done = () => { f.got = f.total; app.fly.shift(); app.flyEnd = Date.now(); render(); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !document.body.animate) return done();
    const q = S.fast ? 0.55 : 1;
    if (f.kind === 'reveal') { // everyone's choice turns over, one seat at a time round the table
      const beat = (f.stage < 3 ? 260 : 620) * q; window.scrollTo({ top: 0 });
      f.order.forEach((i, k) => setTimeout(() => { f.shown.push(i); SFX.play(f.out.includes(i) ? 'fold' : 'chip'); render(); }, beat * (k + 1)));
      return void setTimeout(done, beat * f.order.length + (f.stage < 3 ? 550 : 950) * q);
    }
    if (f.kind === 'out') { // someone has lost both Players
      window.scrollTo({ top: 0 }); render(); SFX.play('boom');
      const st = document.querySelector(`[data-seat="${f.seat}"] .stamp`), bd = $('.board');
      if (st) st.animate([{ transform: 'scale(5) rotate(-24deg)', opacity: 0 }, { transform: 'scale(1.7) rotate(-9deg)', opacity: 1, offset: .22 }, { transform: 'scale(1.9) rotate(-9deg)', opacity: 1, offset: .3 }, { transform: 'scale(1.7) rotate(-9deg)', opacity: 1, offset: .85 }, { transform: 'none', opacity: 1 }], { duration: 1500 * q, easing: 'ease-in' });
      if (bd) bd.animate([0, -9, 8, -6, 5, -2, 0].map((x, n) => ({ transform: `translate(${x}px, ${n % 2 ? 4 : -3}px)` })).concat([{ transform: 'none' }]), { duration: 480, delay: 300 * q });
      return void setTimeout(done, 1550 * q);
    }
    window.scrollTo({ top: 0 });
    const pot = mid($('[data-pot]')), win = f.kind === 'win', me = innerWidth, hub = { x: me / 2, y: Math.min(innerHeight * 0.42, 330) };
    const n = win ? Math.min(f.total, 30) : f.total, box = document.createElement('div'); box.className = 'coinfly'; document.body.appendChild(box);
    const gather = 520 * q, hold = win ? 320 * q : 240 * q, run = win ? 520 * q : 420 * q, gap = (win ? Math.min(60, 900 / n) : Math.min(45, 500 / n)) * q, dest = win ? walletOf(f.to) : $('[data-pot]');
    const end = mid(dest); let landed = 0;
    if (win) SFX.play('heap'); // the pot tips over
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div'); c.className = 'flycoin'; c.textContent = COIN; box.appendChild(c);
      const from = win ? pot : mid(walletOf(f.from[Math.floor(i / f.each)]));
      const a = i * 2.4, rad = 7 + 6.5 * Math.sqrt(i), x = hub.x + Math.cos(a) * rad * 1.25, y = hub.y + Math.sin(a) * rad * 0.8; // a loose heap
      const t0 = win ? i * 14 * q : (i % f.each) * 90 * q, go = gather + n * (win ? 14 : 0) * q + hold + i * gap + (win ? 0 : (f.each - 1) * 90 * q), all = go + run;
      const at = p => `translate(${p.x - 15}px, ${p.y - 15}px)`;
      c.animate([
        { transform: at(from) + ' scale(.5)', opacity: 0, offset: 0 }, { transform: at(from) + ' scale(.8)', opacity: 1, offset: Math.min(.98, (t0 + 1) / all), easing: 'cubic-bezier(.2,.7,.3,1)' },
        { transform: `${at({ x, y })} scale(1.15) rotate(${(i % 2 ? -1 : 1) * 200}deg)`, opacity: 1, offset: Math.min(.985, (t0 + gather) / all) }, { transform: `${at({ x, y })} scale(1.15) rotate(${(i % 2 ? -1 : 1) * 200}deg)`, opacity: 1, offset: go / all, easing: 'cubic-bezier(.6,0,.8,.4)' },
        { transform: at(end) + ' scale(.7) rotate(0deg)', opacity: 1, offset: 1 }], { duration: all, fill: 'both' });
      if (!win || i % 2 === 0) SFX.play('chip', { delay: (t0 + gather) / 1000 });
      setTimeout(() => { c.remove(); landed++; f.got = Math.round(f.total * landed / n); SFX.play('chip', { pitch: 0.85 + 0.45 * landed / n }); counts(); bump(dest); if (landed === n) { SFX.play('heap'); setTimeout(() => { box.remove(); done(); }, 260 * q); } }, all);
    }
  }
  function overlayClick(k) {
    held = false;
    if (k === 'full') { app.box = app.strip && app.strip.full; app.strip = null; } else if (k === 'coin') app.coin = null; else if (k === 'pick') app.pick = null; else if (k === 'dismiss') app.box = null;
    else if (k === 'draw') { app.seenLog = S.T.logN; return act({ type: 'draw' }); } else if (k === 'pay') return act({ type: 'bet', stay: true }); else if (k === 'fold') return act({ type: 'bet', stay: false });
    render();
  }
  function renderOverlay(v) {
    let key = '', html = '', cls = 'overlay'; const T = app.T, b = T && T.bet, asked = b && inHand() && b.need.includes(ME) && !b.done.includes(ME);
    if (v && app.coin) { key = 'coin' + app.coin.id; cls += ' light';
      html = `<div class="coinbox" data-ov="coin">${app.coin.sets.map(s => { const h = s.flips.filter(Boolean).length; return `<div class="coinset"><div class="evwho">Coin flip · ${esc(s.label)}</div>
        <div class="coins${s.flips.length > 3 ? ' many' : ''}">${s.flips.map(f => `<div class="coin ${f ? 'h' : 't'}"><div class="cf ch">H</div><div class="cf ct">T</div></div>`).join('')}</div>
        <div class="coinres">${esc(s.note || (s.flips.length === 1 ? (h ? 'Heads' : 'Tails') : `${h} heads, ${s.flips.length - h} tails`))}</div></div>`; }).join('')}</div>`;
    } else if (v && app.pick) { const pk = app.pick; key = 'pick' + pk.id; cls += ' light';
      html = `<div class="coinbox pickbox" data-ov="pick"><div class="evwho">${pk.by === ME ? 'You take a card' : `${esc(seat(pk.by) ? seat(pk.by).name : '')} takes a card`}</div>
        <div class="fan">${Array.from({ length: pk.n }, (_, i) => `<div class="fcard ${i === pk.slot ? 'picked' : ''}" style="--i:${i};--mid:${(pk.n - 1) / 2}"><div class="ff fback"></div>${i === pk.slot ? `<div class="ff ffront">${cardFace(pk.card)}</div>` : ''}</div>`).join('')}</div>
        <div class="coinres">${esc(E.cardLabel(pk.card))}</div></div>`;
    } else if (v && app.box) { const ev = app.box; key = 'box' + ev.id; cls += ' light';
      if (!ev.up) { ev.up = 1; setTimeout(() => { if (app.box === ev) { app.box = null; render(); } }, pace(ev.by === ME ? 4500 : 7000)); }
      html = `<div class="evbox" data-ov="dismiss"><div class="evwho">${esc(seat(ev.by) ? seat(ev.by).name : '')} attacks</div><div class="evicon">${ev.icon || '⚔️'}</div><div class="evtitle">${esc(ev.lines[0] || '')}</div>
        ${ev.lines.slice(1).map(l => `<div class="evline">${esc(l)}</div>`).join('')}<button class="btn" data-ov="dismiss">OK</button></div>`;
    } else if (v && flying()) { key = '';
    } else if (asked && b.stage < 3) { const one = b.stage === 1, P = v.players[0]; key = `bet${T.hand}:${b.stage}`; cls += ' light';
      html = `<div class="turnbox"><div class="evwho">Hand ${T.hand}${T.pot ? ` · ${T.pot} in the pot` : ''}</div><div class="big">${one ? 'See your Players?' : 'See your hand?'}</div>
        ${one ? '<div class="evline">You are dealt 2 Players. Pay 1 coin to look at them.</div>' : `<div class="two">${Object.keys(P.chars).map(i => pcard(v, 0, i, 'big')).join('')}</div><div class="evline">Pay 1 more coin for 4 playing cards and 2 Activity cards.</div>`}
        <button class="btn bigbtn" data-ov="pay">Pay 1 ${COIN}</button><button class="btn ghost" data-ov="fold">${one ? 'Sit this hand out' : 'Fold'}</button>${CLOCK}</div>`;
    } else if (v && inHand() && needsDraw(v)) {
      const P = v.players[0], full = P.hand.length >= E.HAND_LIMIT, empty = !v.deckCount && !v.discard.length;
      const recap = T.log.filter(l => l.n > (app.seenLog || 0) && !l.m.startsWith(S.name + ' ') && !l.m.startsWith('===') && / uses .*!$| plays |knocked out|folds?\.$|out of the hand|retreats/.test(l.m)).slice(-8), notes = v.t.notes || [];
      key = 'turn' + T.hand + ':' + v.turnNo;
      html = `<div class="turnbox"><div class="big">It's your turn!</div>
        ${recap.length ? `<div class="recap"><div class="evwho">Since your last turn</div>${recap.map(l => `<div class="evline">${esc(l.m)}</div>`).join('')}</div>` : ''}
        ${notes.length ? `<div class="evwho" style="margin-top:10px">Start of your turn</div>${notes.map(l => `<div class="evline">${esc(l)}</div>`).join('')}` : ''}
        ${v.turnNo === 1 ? `<div class="evline">You go first, so you can't attack this turn. Attach a card, then end your turn.</div>` : ''}
        ${full ? `<div class="evline warn">Your hand is full (${E.HAND_LIMIT}/${E.HAND_LIMIT}), so you don't draw this turn. Play some cards!</div>` : empty ? '<div class="evline">There are no cards left to draw.</div>' : ''}
        <button class="btn bigbtn" data-ov="draw">${full || empty ? 'Start turn' : 'Draw'}</button>${CLOCK}</div>`;
    }
    const o = $('#overlay'); if (key === app.ovKey) return;
    if (key && app.aim) { app.aim = false; document.querySelectorAll('.aim, .aiming').forEach(x => x.classList.remove('aim', 'aiming')); } // a pop-up ends the aiming
    app.ovKey = key; o.className = key ? cls : 'overlay hidden'; o.innerHTML = html; tick();
    if (SFX) { if (key.startsWith('bet')) SFX.play('shuffle'); else if (key.startsWith('turn')) SFX.play('turn'); }
  }

  // ---------- drawing the table ----------
  function foeCard(i, iid, size) { const P = app.all[i], c = P.chars[iid]; return c.cid ? pcard(against(i), 1, iid, size) : `<div class="pc small fdown" data-drop="pc:1:${iid}" aria-label="Face-down Player">${benchChips(c)}</div>`; }
  function foesHtml() {
    const T = app.T, ids = chairs();
    const say = i => { const s = T.seats[i], P = app.all[i]; const rv = app.fly.find(f => f.kind === 'reveal'); if (rv && rv.order.includes(i)) return rv.shown.includes(i) ? '' : 'chosen ✓'; return !s.in ? 'waiting' : T.phase === 'bet' && T.bet.need.includes(i) ? (T.bet.done.includes(i) ? 'chosen ✓' : 'choosing…') : T.phase === 'arena' ? (P.ready ? 'ready ✓' : 'choosing…') : s.folded || s.out ? '' : null; };
    const extra = i => call(i) + bubble(i);
    const stamp = s => s.out ? '<div class="stamp">Out</div>' : s.folded ? '<div class="stamp">Folded</div>' : '';
    if (ids.length === 1) { // one opponent: exactly the duel
      const i = ids[0], s = T.seats[i], P = app.all[i], x = say(i);
      return `<div class="side opp ${s.folded || s.out ? 'gone' : ''} ${app.aim ? 'aim' : ''}" data-seat="${i}"><div class="sidehead slim"><span>${esc(s.name)}: ${x || `hand ${P.handCount} · activities ${P.actsCount}`}</span></div>${P.arena || P.ko.length ? `<div class="arena-row">${P.arena ? foeCard(i, P.arena, 'big') : ''}<div class="bench"><span class="bench-label">${esc(s.name)}'s bench</span>${P.bench.concat(P.ko).map(j => foeCard(i, j, 'small')).join('')}</div></div>` : `<div class="foes" style="--n:1"><div class="foe"><div class="fc two">${s.paid ? Object.keys(P.chars).map(j => foeCard(i, j, 'small')).join('') : ''}</div></div></div>`}${stamp(s)}${extra(i)}</div>`;
    }
    return `<div class="side opp"><div class="foes ${ids.length > 3 ? 'four' : ''}" style="--n:${ids.length || 1}">${ids.map(i => { const s = T.seats[i], P = app.all[i], x = say(i);
      return `<div class="foe ${T.phase === 'play' && T.turn === i || (T.phase === 'done' && !flying() && T.result.win === i) ? 'on' : ''} ${s.folded || s.out ? 'gone' : ''} ${app.aim && P.arena ? 'aim' : ''}" data-seat="${i}"><b class="fn">${s.reg ? '🏮 ' : ''}${esc(s.name)}</b><div class="fs"><span>${x == null ? `hand ${P.handCount} · act ${P.actsCount}` : x}</span><span data-wallet="${i}">${COIN}<span data-purse="${i}">${money(i)}</span></span></div><div class="fc ${P.arena ? '' : 'two'}">${!s.paid ? '' : (P.arena ? [P.arena, ...P.bench, ...P.ko] : Object.keys(P.chars)).map(j => foeCard(i, j, 'small')).join('')}</div>${stamp(s)}${extra(i)}</div>`; }).join('')}</div></div>`;
  }
  // the reveal's "In" and "Fold", and what somebody just said, over their seat
  function call(i) { const rv = app.fly.find(f => f.kind === 'reveal'); if (!rv || !rv.shown.includes(i)) return ''; const out = rv.out.includes(i); return `<div class="call ${out ? 'no' : ''} ${rv.shown[rv.shown.length - 1] === i ? 'new' : ''}">${out ? 'Fold' : 'In'}</div>`; }
  function bubble(i) { const b = app.says[i]; return b && b.until > Date.now() ? `<div class="bub ${i === ME ? 'me' : ''}">${esc(b.m)}</div>` : ''; }

  // ---------- table talk ----------
  function heard(quiet) { // new messages since the last look
    const l = (S.T.chat || []).filter(m => m.n > (app.chatN || 0)); app.chatN = S.T.chatN || 0; if (quiet) { app.chatSeen = app.chatN; return; }
    for (const m of l) { const b = app.says[m.seat] = { m: m.m, until: Date.now() + 4500 }; setTimeout(() => { if (app.says[m.seat] === b) { delete app.says[m.seat]; render(); } }, 4600); }
    const box = $('#chatlist'); if (l.length && box) { CK.patch(box, chatHtml()); CK.arrivals('poker', box, '[data-k]', 'data-k'); box.scrollTop = 1e6; app.chatSeen = app.chatN; }
  }
  const CK = window.MOTLEY_CHAT; // chat.js: the same message box and bubbles as the Tavern and a duel's chat
  const chatHtml = () => (S.T.chat || []).map((m, k, a) => `<div class="cmsg ${m.seat === ME ? 'mine' : 'theirs'}${k && a[k - 1].name === m.name ? ' cont' : ''}${a[k + 1] && a[k + 1].name === m.name ? '' : ' tail'}" data-k="${m.n}">${m.seat !== ME && (!k || a[k - 1].name !== m.name) ? `<span class="cwho">${esc(m.name)}</span>` : ''}<div class="cb">${esc(m.m)}</div></div>`).join('') || '<p class="muted cempty">No messages yet. Say something to the table.</p>';
  const QUICK = ['Well played!', 'Thou art bluffing', 'Have at thee!', 'The pot is mine', 'Make haste, friend', 'Alas!'];
  const REPLY = ['Bold words for one so short of coin.', 'Hush, I am thinking.', 'Say that again when thy Players are standing.', 'Ha! We shall see.', 'More ale, less talk.', 'I fold for no one. Mostly.', 'My hand is excellent. Or terrible.', 'A fair point, well made.'];
  function unsaid(text) { const i = $('#say'); if (i && !i.value) { i.value = text; CK.sync(i); } } // it didn't go out: the words go back in the box
  function talk(text) {
    const e = go(ME, { type: 'say', text }); if (e) { unsaid(text); return toast(e); }
    if (NET) return;
    const T = S.T, b = [1, 2, 3].filter(j => T.seats[j] && !T.seats[j].leaving); // the computer players answer now and then, so the talk can be tried out
    if (b.length && Math.random() < 0.6) { const j = b[Math.floor(Math.random() * b.length)], nm = T.seats[j].name; setTimeout(() => { if (S.T && S.T.seats[j] && S.T.seats[j].name === nm) go(j, { type: 'say', text: REPLY[Math.floor(Math.random() * REPLY.length)] }); }, 1300 + Math.random() * 1800); }
  }
  // Two tabs online (Ruston, Dec 29): what is said at this table, and the Tavern's own chat (tavern.js). The last one used opens first; watchers have only the Tavern
  const TAV = NET && window.POKER_TAVERN || null; let chatTab = 'table'; try { if (TAV && sessionStorage.getItem('pkm-poker-talk') === 'tavern') chatTab = 'tavern'; } catch (e) { }
  const tableNew = () => S.T && here() ? Math.max(0, (S.T.chatN || 0) - app.chatSeen) : 0, dot = n => n > 0 ? `<b class="cdot">${n > 9 ? '9+' : n}</b>` : '';
  function talkTabs() {
    const t = tableNew(), n = TAV.unread();
    return (here() ? [['table', 'Table', t]] : []).concat([['tavern', 'Tavern', n]]).map(([k, l, x]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${chatTab === k}" class="${chatTab === k ? 'on' : ''}">${l}${chatTab === k ? '' : dot(x)}</button>`).join('');
  }
  function turnNote() { const T = S.T; return T && myWait(T) ? `<b>${T.phase === 'bet' ? 'Your bet' : T.phase === 'arena' ? 'Pick your Player' : 'Your turn'}</b> ${isFinite(left) ? Math.max(0, Math.ceil(left)) + 's' : ''}` : ''; }
  function showChat() {
    if (TAV && !here()) chatTab = 'tavern';
    if (TAV) CK.setDraft('tav', { re: null }); // an answer begun in the Tavern: the words stay, but nothing can be answered from here
    const tav = TAV && chatTab === 'tavern', shut = () => { closeSheet(); render(); };
    if (TAV) TAV.open = !!tav; if (tav) TAV.read(); else app.chatSeen = S.T.chatN || 0;
    openSheet(`<div class="cpanel"><div class="cphead">${TAV ? `<div class="ptabs" role="tablist">${talkTabs()}</div>` : '<h3>Table talk</h3>'}<span class="pturn">${NET ? turnNote() : ''}</span><button class="cpx" aria-label="Close the chat" ${son(shut)}>✕</button></div>
      ${tav ? `<div class="tavern poktav"><div id="tavlist" class="chatlist">${TAV.html()}</div></div>` : `<div id="chatlist" class="chatlist">${chatHtml()}</div><div class="quick">${QUICK.map(q => `<button class="btn alt" ${son(() => talk(q))}>${esc(q)}</button>`).join('')}</div>`}
      <div class="chatin">${tav && TAV.banned ? '<p class="muted">You can read along, but not speak in the Tavern.</p>' : CK.box({ id: 'say', ph: tav ? 'Say something to the Tavern' : TAV ? 'Say something to the table' : 'Say something', max: tav ? 200 : 100, send: son(() => CK.send($('#say'))) })}</div></div>`, render);
    const p = $('#sheet .cpanel'); if (TAV) p.querySelector('.ptabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b || b.dataset.tab === chatTab) return; chatTab = b.dataset.tab; try { sessionStorage.setItem('pkm-poker-talk', chatTab); } catch (x) { } showChat(); };
    CK.fit(); const box = p.querySelector('.chatlist'); if (tav) { CK.gifs(box); box.addEventListener('load', e => { if (e.target.classList && e.target.classList.contains('cgif')) CK.gifLoaded(e.target, box); }, true); box.onclick = e => { const r = e.target.closest('[data-retry]'), x = e.target.closest('[data-toss]'); if (r) TAV.retry(r.dataset.retry); else if (x) TAV.toss(x.dataset.toss); }; }
    box.scrollTop = 1e6; CK.pin(box); CK.arrivals(tav ? 'poktav' : 'poker', box, '[data-k]', 'data-k');
    if ($('#say')) CK.wire($('#say'), { key: tav ? 'tav' : 'poker', send: tav ? t => { TAV.say(t); box.scrollTop = 1e6; } : talk }); // the draft is the Tavern's own: what you began to write there is still in the box
  }
  function talkPaint() { // the tabs, the clock and the Tavern's list, while the panel is open
    const p = $('#sheet:not(.hidden) .cpanel'); if (TAV && !p) TAV.open = false; if (!p || !NET) return;
    const put = (el, h) => { if (el && el._h !== h) { el._h = h; el.innerHTML = h; } }; put(p.querySelector('.pturn'), turnNote()); if (TAV) put(p.querySelector('.ptabs'), talkTabs());
  }
  if (TAV) {
    TAV.onChange = () => {
      const box = $('#sheet:not(.hidden) #tavlist'); if (box) { const end = box.scrollHeight - box.scrollTop - box.clientHeight < 60; CK.patch(box, TAV.html()); CK.gifs(box); CK.arrivals('poktav', box, '[data-k]', 'data-k'); if (end) box.scrollTop = box.scrollHeight; if (TAV.banned && $('#say')) return showChat(); }
      talkPaint(); const m = $('.midbtns'); if (m && !held) { const b = m.querySelector('.saybtn'), n = talkN(); if (b) { b.classList.toggle('unread', n > 0); b.classList.toggle('tavnew', !n && TAV.unread() > 0); const d = b.querySelector('.cdot'); if (d) d.remove(); if (n) b.insertAdjacentHTML('beforeend', dot(n)); } }
    };
    TAV.onCall = (r, me) => { if ($('#sheet:not(.hidden) #tavlist')) return SFX.play('say'); if (me) { SFX.play('say'); toast(`💬 ${r.name || 'Someone'} mentioned thee in the Tavern.`); } }; // ordinary Tavern talk makes no noise at the table
  }
  const talkN = () => tableNew() + (TAV ? TAV.calls() : 0); // the number on the button: said at the table, or to you by name. Other Tavern talk is only a small mark

  // ---------- tomatoes: tap the tomato, then whoever deserves it ----------
  function tomCard(side) { if (side === 'mine') return $('.side.mine .pc.big'); const s = document.querySelector(`[data-seat="${side}"]`); return s && (s.querySelector('.pc:not(.fdown):not(.ko)') || s.querySelector('.pc')); }
  const targetsUp = () => app.live.filter(i => app.all[i].arena && app.T.phase !== 'arena');
  function pelt(i) {
    const now = Date.now(); if (now - tom.last < 350) return; tom.last = now;
    const b = $('.tombtn'), r = b && b.getBoundingClientRect(); tomFly(String(i), r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
    const nm = S.T.seats[i] && S.T.seats[i].name; if (NET) NET.tom(i);
    if (nm && (!NET || S.T.seats[i].reg) && !tom.back && Math.random() < 0.45) { tom.back = true; setTimeout(() => { tom.back = false; const el = document.querySelector(`[data-seat="${i}"]`); if (!el || !tomCard('mine') || !S.T || !S.T.seats[i]) return; const q = mid(el); toast(`🍅 ${nm} hurled a tomato at thee!`); tomFly('mine', q); }, 900 + Math.random() * 1500); }
  }
  function pelted(f, t) { // online: somebody threw one
    const now = Date.now(), el = document.querySelector(`[data-seat="${f}"]`); if (!S.T || !el || !seat(f) || now - (tom['f' + f] || 0) < 300) return; tom['f' + f] = now;
    if (t === ME) { if (!tomCard('mine')) return; toast(`🍅 ${seat(f).name} hurled a tomato at thee!`); tomFly('mine', mid(el)); } else if (tomCard(String(t))) tomFly(String(t), mid(el));
  }
  function tomTap() { const up = targetsUp(); if (!up.length) return; if (up.length === 1) return pelt(up[0]); app.aim = !app.aim; render(); }
  document.addEventListener('click', e => { // while aiming, a tap on a seat throws instead of opening the card
    if (!app.aim || !e.target.closest) return; const s = e.target.closest('[data-seat]'), i = s && +s.dataset.seat;
    if (s && i !== ME && targetsUp().includes(i)) { e.stopImmediatePropagation(); e.preventDefault(); pelt(i); } else if (!e.target.closest('.tombtn')) { app.aim = false; render(); }
  }, true);
  function midBtns() {
    const T = S.T; if (!here() && !TAV) return ''; const n = talkN(), up = here() ? targetsUp().length : 0;
    return `<div class="midbtns"><button class="saybtn ${n > 0 ? 'unread' : TAV && TAV.unread() ? 'tavnew' : ''}" aria-label="${TAV ? 'Table and Tavern talk' : 'Table talk'}" ${on(showChat)}>${E.SAY}${dot(n)}</button>${up && T.phase === 'play' ? `<button class="tombtn ${app.aim ? 'aiming' : ''}" aria-label="Throw a tomato" ${on(tomTap)}>🍅</button>` : ''}</div>`;
  }

  // ---------- how the sitting is going ----------
  function tally() {
    if (NET && N.practice && !S.T.seats.some(s => s && s.net)) return '';
    const l = S.T.seats.map((s, i) => s && !s.leaving && { i, name: s.name, net: NET ? purseNow(i, s.net || 0) : purseNow(i, s.coins) - (s.start == null ? s.coins : s.start), wins: s.wins || 0 }).filter(Boolean).sort((a, b) => b.net - a.net || b.wins - a.wins);
    return `<table class="lb tally"><tr><th>Since sitting down</th><th>Pots won</th><th>Coins</th></tr>${l.map(x => `<tr class="${x.i === ME ? 'me' : ''}"><td>${esc(x.name)}</td><td>${x.wins}</td><td class="${x.net > 0 ? 'up' : x.net < 0 ? 'dn' : ''}">${x.net > 0 ? '+' : ''}${x.net}</td></tr>`).join('')}</table>`;
  }
  function showTally() { openSheet(`<h3>Tonight's tally</h3>${tally()}<p>Coins won or lost since each player sat down.${NET ? ' Practice hands are left out.' : ''}</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`); }
  function betPrompt() {
    const b = app.T.bet; if (!b || b.stage < 3 || !inHand() || flying()) return '';
    if (!b.need.includes(ME) || b.done.includes(ME)) return '<div class="prompt"><h4>Waiting for the others to choose…</h4></div>';
    return `<div class="prompt"><h4>${b.stage === 3 ? 'First knockout. Stay in?' : 'Someone is out. Stay in?'}</h4><div>${plural(b.cost, 'coin')} to stay, with ${app.T.pot} in the pot. Everyone chooses at once. If you fold, you lose what you have put in.</div>
      <div class="row"><button class="btn" ${on(() => act({ type: 'bet', stay: true }))}>Pay ${b.cost} ${COIN}</button><button class="btn alt" ${on(() => act({ type: 'bet', stay: false }))}>Fold</button></div></div>`;
  }
  function endBox() {
    const T = app.T; if (T.phase !== 'done' || app.box || app.coin || app.pick || flying()) return ''; const r = T.result, won = r.win === ME, broke = here() && seat(ME).coins < K.BUYIN;
    return `<div class="box winner"><div class="logo">${r.win == null ? 'All folded' : won ? 'Victory!' : seat(ME) && seat(ME).in ? 'Defeat' : 'Hand over'}</div><p>${r.win == null ? (NET ? 'Everyone gets their coins back.' : `${r.pot} coins stay in the pot for the next hand.`) : `${esc(T.seats[r.win] ? T.seats[r.win].name : '')} takes the pot: ${plural(r.pot, 'coin')}.`}</p>${NET && COINLINE() ? `<p class="muted">${COINLINE()}</p>` : ''}${tally()}
      ${NET ? `<p data-count>${countdown()}</p>${N.queue.length ? `<p class="muted">${N.queue.map(esc).join(', ')} sits down next.</p>` : ''}${here() && N.wallet < N.buyin ? `<p class="muted">You need ${N.buyin} coins for a hand that counts. Play ranked games to earn more.</p>` : ''}${seatBtn()}${isFinite(left) ? CLOCK : ''}</div>` : `${broke ? `<p class="muted">You need ${K.BUYIN} coins to be dealt in.</p><button class="btn" ${on(() => { S.T.seats[ME].coins += 20; S.T.seats[ME].start += 20; nextHand(); })}>Take 20 more practice coins</button>` : `<button class="btn" ${on(nextHand)}>Next hand</button>`}
      <button class="btn ghost" ${on(here() ? getUp : sitDown)}>${here() ? 'Get up' : 'Sit down'}</button>${CLOCK}</div>`}`;
  }
  function save() { if (NET) return; try { localStorage.setItem('motley-poker2', JSON.stringify(S)); } catch (e) { } }
  // Other players act while your finger is down. Redrawing then would swallow the tap or the drag, so the redraw waits until you let go.
  let held = false, stale = false;
  document.addEventListener('pointerdown', () => { held = true; }, true);
  for (const e of ['pointerup', 'pointercancel']) document.addEventListener(e, () => setTimeout(() => { held = false; if (stale) render(); }, 30), true);
  function render() {
    if (held && S.T && app.view) { stale = true; return; }
    stale = false;
    if (tipFor && !document.contains(tipFor)) hideTip();
    save(); handlers = []; clearTimeout(app.autoTm);
    if (S.T) heard();
    if (!S.T) { app.view = null; app.T = null; renderOverlay(null); return NET ? void ($('#app').innerHTML = '<div class="lobby"><h1 class="logo">Motley Poker</h1><p class="muted">Finding your table…</p></div>') : room(); }
    const v = makeView(), T = app.T, P = v.players[0], me = seat(ME), mine = inHand(), may = mine && mayActNow(v), t = v.t, first = v.turnNo === 1, playing = v.phase === 'play' && mine;
    const ids = [...P.hand, ...P.acts].map(c => c.id); let newIds = app.prev && app.prev.hand === T.hand ? ids.filter(i => !app.prev.ids.has(i)) : [], dealt = ids.length && (!app.prev || app.prev.hand !== T.hand || !app.prev.ids.size);
    app.prev = { hand: T.hand, ids: new Set(ids) }; if (!dealt) newIds.forEach(i => app.fresh.add(i));
    const hand = handOrder('0:h', P.hand), acts = handOrder('0:a', P.acts), act2 = T.phase === 'play' ? T.seats[T.turn] : null, one = chairs();
    const right = one.length === 1 ? T.seats[one[0]] : act2 && T.turn !== ME ? act2 : null;
    let html = `<div class="topbar"><div data-seat="0" ${on(showTally)} class="who ${playing && T.turn === ME ? 'on' : ''}"><b>${NET && !here() ? 'Watching' : esc(S.name)}</b><small data-wallet="0">${COIN} <span data-purse="0">${me ? money(ME) : S.purse}</span></small>${call(ME)}${bubble(ME)}</div><div class="vs">${N.practice ? 'practice' : 'pot'}<span class="potn" data-pot>${potNow(S.T)}</span></div>
      <div ${on(showTally)} class="who ${act2 && T.turn !== ME ? 'on' : ''}"><b>${right ? esc(right.name) : (NET && (!here() || T.phase === 'wait') ? one.length + (seat(ME) ? 1 : 0) + ' at the table' : plural(one.length, 'foe'))}</b><small ${right && one.length === 1 ? `data-wallet="${one[0]}"` : ''}>${right ? `${COIN} <span ${one.length === 1 ? `data-purse="${one[0]}"` : ''}>${money(T.seats.indexOf(right))}</span>` : T.hand ? `hand ${T.hand}` : 'not started'}</small></div><button class="link menu" aria-label="Menu" ${on(menu)}>☰</button></div>`;
    html += `${endBox()}${waitBox()}<div class="board ${NET && T.phase === 'wait' ? 'bare' : ''}" data-drop="board">${foesHtml()}<div class="mid"><div class="deckpile" id="deckpile" title="Draw pile"><b>${v.deckCount}</b><span>deck</span></div>${app.strip ? `<div class="logstrip strip" data-ov="${app.strip.full ? 'full' : 'x'}"><span class="si">${app.strip.icon}</span><div><small>${esc(app.strip.who)}</small><b>${esc(app.strip.title)}</b><em>${app.strip.sub}</em></div></div>` : app.aim ? '<div class="logstrip strip"><span class="si">🍅</span><div><b>Who gets the tomato?</b><em>Tap a player. Tap the tomato again to stop.</em></div></div>' : `<div class="logstrip" ${on(showLog)}>${T.log.slice(-4).map(l => logLine(l.m)).join('')}</div>`}${midBtns()}</div>`;
    html += betPrompt() + (mine && (v.phase === 'setup' || (v.pending[0] && v.pending[0].player === 0)) ? renderPrompt(v) : '');
    if (NET && ['wait', 'done'].includes(T.phase)) html += '';
    else if (NET && !here()) html += `<div class="prompt"><h4>You're watching.</h4>${seatBtn()}</div>`;
    else if (!here()) html += `<div class="prompt"><h4>You're watching.</h4><div>Sit down and you're dealt into the next hand.</div><button class="btn" style="margin-top:8px" ${on(sitDown)}>Sit down</button></div>`;
    else if (T.phase !== 'done' && !mine && !flying()) html += `<div class="prompt"><h4>${me.out ? 'Both your Players are out.' : me.folded ? 'You folded.' : "You're in from the next hand."}</h4><div class="row">${NET ? '' : `<button class="btn" ${on(skip)}>Skip to the end</button>`}<button class="btn alt" ${on(getUp)}>Get up</button></div></div>`;
    if (P.arena || P.ko.length) html += `<div class="side mine ${T.seats[ME] && T.seats[ME].out ? 'gone' : ''}" ${T.seats[ME] && T.seats[ME].out ? 'data-seat="0"' : ''}>${T.seats[ME] && T.seats[ME].out ? '<div class="stamp">Out</div>' : ''}<div class="arena-row">${P.arena ? pcard(v, 0, P.arena, 'big') : ''}<div class="bench"><span class="bench-label">Your bench</span>${P.bench.map(i => pcard(v, 0, i, 'small')).join('')}${P.ko.map(i => pcard(v, 0, i, 'small')).join('')}${P.bench.some(i => P.chars[i].hid) ? '<span class="benchnote">Face down to everyone else</span>' : ''}</div></div></div>`;
    html += `</div><div class="tray ${NET && (!here() || T.phase === 'wait') ? 'hidden' : ''}">`;
    if (playing && T.turn === ME && t.drawn !== false) html += CLOCK;
    const ready = may && attackReady(v), playLeft = (!t.playUsed || t.extraAttach > 0) && P.hand.length > 0, nudge = may && !ready && !playLeft, yours = playing && T.turn === ME;
    const info = !mine ? '' : v.phase === 'setup' ? (P.ready ? 'Waiting for the others…' : 'Choose your Arena Player above.') : v.phase !== 'play' ? '' : !yours ? `Waiting for ${esc(act2.name)}…` : !may ? '' : nudge ? (first ? "You go first, so there's no attack this turn. " : 'No attack ready. ') + 'End your turn when you are done.'
      : (t.playUsed ? (t.extraAttach ? `Extra card play available (${t.extraAttach})` : 'Card play used') : 'Drag a card onto one of your Players to attach it') + (t.rage ? ` · Rage +${t.rage}` : '') + (first ? ' · No attack on the first turn' : '');
    html += `<div class="actions"><button class="${ready ? 'primary' : ''}" ${may && !first && !t.sleepBlocked ? on(doAttack) : 'disabled'}>Attack${first && yours ? '<small>not on turn 1</small>' : t.sleepBlocked && yours ? `<small>${t.blockWhy || 'asleep'}</small>` : ''}</button>
      <button ${may && P.bench.length && !t.retreated ? on(doRetreat) : 'disabled'}>Retreat</button>${may ? teleporters(v).map(i => `<button ${on(() => doTeleportIn(i))}>Teleport<small>${esc(E.def(P.chars[i]).name)}</small></button>`).join('') : ''}
      <button ${may && E.hasDrawSet(P.hand) && !t.heartDraw ? on(doHeartDraw) : 'disabled'}>Draw</button><button class="${nudge ? 'go' : ''}" ${may ? on(() => confirmEnd()) : 'disabled'}>End turn</button></div><div class="playinfo">${info}</div>`;
    html += `<div class="hand"><div class="hgrp" style="flex:${hgrpFlex(hand)}"><h5>Cards ${hand.length}/${E.HAND_LIMIT}${sortBtn(hand)}</h5><div class="cards">${hand.map(c => cardFace(c, (app.sel.has(c.id) ? 'sel ' : '') + (app.fresh.has(c.id) ? 'fresh' : ''), `data-drag="card:${c.id}" ${on(() => clickCard(c))}`)).join('') || `<span class="muted">${['bet', 'arena'].includes(T.phase) && T.turnNo === 0 ? 'Dealt after the second coin' : 'Empty'}</span>`}</div></div>
      <div class="hgrp" style="flex:${hgrpFlex(acts)}"><h5>Activity ${acts.length}</h5><div class="cards">${acts.map(a => actFace(a, app.fresh.has(a.id) ? 'fresh' : '', `data-drag="act:${a.id}" ${on(() => tapAct(a, acts))}`)).join('') || '<span class="muted">None</span>'}</div></div></div></div>`;
    const y = window.scrollY; $('#app').innerHTML = html; window.scrollTo(0, y); tick();
    renderOverlay(v); if (dealt) flyIn(v, ids, true); else flyIn(v, newIds);
    if (app.hits && (app.box || app.strip) && !app.coin && !app.pick) { playHits(app.hits); app.hits = null; }
    if (drag && drag.active) markTargets();
    if (mine && !flying()) scheduleAutoEnd();
    startFly();
    if (T.phase === 'done' && !flying() && !app.box && app.sang !== T.hand) { app.sang = T.hand; if (me && me.in) SFX.play(T.result.win === ME ? 'win' : 'lose'); }
  }
  function showLog() { openSheet(`<h3>Table log</h3><div class="logfull">${app.T.log.map(l => logLine(l.m)).join('')}</div><button class="btn ghost" ${son(closeSheet)}>Close</button>`); const p = $('#sheet .sheet-panel'); p.scrollTop = p.scrollHeight; }
  function room() {
    $('#app').innerHTML = `<div class="lobby"><h1 class="logo">Motley Poker</h1><p class="tag" style="text-transform:none;letter-spacing:0;font-size:14px">Two Players each. The last one standing takes the pot.</p><div class="suits"><span>♠</span><span class="r">♥</span><span>♣</span><span class="r">♦</span></div>
      <div class="box"><h3>Your name</h3><input id="pname" maxlength="16" value="${esc(S.name)}"><h3 style="margin-top:16px">Opponents</h3><div class="seg">${[1, 2, 3].map(n => `<button class="btn ${S.foes === n ? '' : 'alt'}" ${on(() => { S.foes = n; render(); })}>${n}</button>`).join('')}</div>
      <button class="btn" ${on(openTable)}>Open a table</button><button class="btn ghost" ${on(rules)}>How it works</button></div><p class="muted">A test table against the computer. The coins are practice coins, not your real ones.</p></div>`;
    $('#pname').oninput = e => { S.name = e.target.value.trim() || 'Player'; save(); };
  }
  function rules() { openSheet(`<h3>How it works</h3><ul><li><b>1 coin</b> to see your two Players.</li><li><b>1 more</b> to see your hand: 4 playing cards and 2 Activity cards.</li><li><b>1 more</b> to stay in after the first knockout.</li><li><b>2 more</b> to stay in once somebody has lost both Players.</li><li>Everyone bets at the same time. The last one in takes the pot.</li><li><b>Poker hands hit harder:</b> a pair or a run of 3 attached to your Player adds 20 to its attack (before the split), three of a kind or a suited run 30, four of a kind 40.</li><li><b>Trade in a hand:</b> once a turn, tap Draw to swap a poker hand you are holding for new cards. A pair, straight or flush draws 1, three of a kind or a straight flush draws 2, four of a kind draws 3.</li></ul>
    <ul><li>Attacks hit everyone. The damage is split evenly, rounded up to the next 5.</li><li>Anything else an attack does hits everyone in full.</li><li>Steals pull a card from every opponent, face down. The thief takes one and the rest are discarded.</li><li>You have ${TURN} seconds. Miss a turn and it just ends. Miss a bet and you fold.</li><li>Benched Players stay face down until they enter the Arena.</li></ul><p>Everything else is a normal duel.</p><button class="btn ghost" ${son(closeSheet)}>Close</button>`); }
  function menu() {
    if (NET) return openSheet(`<h3>Table</h3>${S.T ? chairsHtml() : ''}<button class="opt" ${son(here() || N.queued ? getUp : sitDown)}>${here() ? 'Get up from the table' : N.queued ? 'Give up your place in line' : 'Sit down'}</button><button class="opt" ${son(leave)}>${here() ? 'Get up and go back to Games' : 'Back to Games'}</button><button class="opt" ${son(showTally)}>Tonight's tally</button><button class="opt" ${son(rules)}>How it works</button><button class="opt" ${son(() => { SFX.setMuted(!SFX.muted()); menu(); })}>Sound: ${SFX.muted() ? 'off' : 'on'}</button><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
    openSheet(`<h3>Table</h3><button class="opt" ${son(here() ? getUp : sitDown)}>${here() ? 'Get up from the table' : 'Sit down'}</button><button class="opt" ${son(showTally)}>Tonight's tally</button><button class="opt" ${son(rules)}>How it works</button><button class="opt" ${son(() => { S.clock = !S.clock; left = TURN; save(); tick(); menu(); })}>${TURN} second timer: ${S.clock ? 'on' : 'off'}</button><button class="opt" ${son(() => { S.fast = !S.fast; save(); menu(); })}>Computer players: ${S.fast ? 'fast' : 'normal speed'}</button><button class="opt" ${son(() => { SFX.setMuted(!SFX.muted()); menu(); })}>Sound: ${SFX.muted() ? 'off' : 'on'}</button><button class="opt" ${son(() => { if (seat(ME)) S.purse = seat(ME).coins; closeSheet(); S.T = null; app.strip = null; app.aim = false; app.fly = []; app.coin = app.pick = app.box = null; render(); })}>Close this table</button><button class="btn ghost" ${son(closeSheet)}>Back to the table</button>`); }

  const iconSrc = c => ICON_DATA[c] || '../emoji/' + c + '.webp';

  // ---------- icons: the same swap emoji.js does ----------
  const keys = Object.keys(ICON_MAP).sort((a, b) => b.length - a.length), RE = new RegExp(keys.map(k => Array.from(k).map(c => c + '\ufe0f?').join('')).join('|'), 'gu');
  function swap(n) { const t = n.nodeValue; if (!t || !n.parentNode || /^(SCRIPT|STYLE|INPUT|TITLE)$/.test(n.parentNode.nodeName)) return; RE.lastIndex = 0; if (!RE.test(t)) return; RE.lastIndex = 0;
    const f = document.createDocumentFragment(); let at = 0, m; while ((m = RE.exec(t))) { if (m.index > at) f.appendChild(document.createTextNode(t.slice(at, m.index))); const c = ICON_MAP[m[0].replace(/\ufe0f/g, '')], i = document.createElement('img'); i.className = 'emo'; i.alt = m[0]; i.draggable = false; i.src = ICON_DATA[c] || '../emoji/' + c + '.webp'; f.appendChild(i); at = m.index + m[0].length; }
    if (at < t.length) f.appendChild(document.createTextNode(t.slice(at))); n.parentNode.replaceChild(f, n); }
  function walk(r) { if (r.nodeType === 3) return swap(r); if (r.nodeType !== 1) return; const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT), l = []; let n; while ((n = w.nextNode())) l.push(n); l.forEach(swap); }
  new MutationObserver(ms => ms.forEach(m => m.type === 'characterData' ? swap(m.target) : m.addedNodes.forEach(walk))).observe(document.body, { childList: true, subtree: true, characterData: true });

  function boot(d) { let was = d && d.foes ? d : null; if (!was) try { was = JSON.parse(localStorage.getItem('motley-poker2')); } catch (e) { } if (was && was.foes) S = Object.assign(S, was); if (S.T && S.T.v !== 1) S.T = null; if (S.T) { app.fx = S.T.fx ? S.T.fx.id : 0; app.logN = S.T.logN; app.seenLog = S.T.logN; app.betN = S.T.lastBet ? S.T.lastBet.n : 0; app.paidHand = app.sang = S.T.phase === 'done' ? S.T.hand : 0; S.T.seats.forEach((s, i) => { if (s && s.out) app.outs[S.T.hand + ':' + i] = 1; if (s && s.start == null) s.start = s.coins; }); heard(true); } render(); }
  if (NET) { Object.assign(NET, { onView: arrived, onGone: gone, onTom: pelted, onLost: () => toast("Can't reach the server. Trying again…") }); render(); NET.start().then(() => { if (NET.sitError) toast(NET.sitError); }); window.__poker = { get S() { return S; }, get N() { return N; }, app, render, inbox }; return; }
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => S);
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
  window.__poker = { get S() { return S; }, app, render };
})();
