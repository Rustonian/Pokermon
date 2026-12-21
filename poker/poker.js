// Motley Poker: the table rules. Pure logic, no UI or network, like engine.js, which it runs every card through.
// 2 to 4 seats, 2 Players each, coins in a pot. An attack is run once against every opponent (the hooks marked st.tbl
// in engine.js): the damage is split between them, side effects land on all of them, and the attacker pays its costs once.
// apply(T, seat, action, rng) returns { T, err } and never changes the table it was given.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.POKERMON;
  const AI = node ? require('../ai.js') : root.POKERMON_AI;
  const SEATS = 4, TEAM = 2, CARDS = 4, ACTS = 2;
  const COST = { 1: 1, 2: 1, 3: 1, 4: 2 };   // what each bet costs
  const BUYIN = COST[1] + COST[2] + COST[3] + COST[4];                           // the most one hand can cost, so nobody runs short half way
  const TURN_CAP = 80;                       // a hand can't go on forever: then the best team left takes the pot
  const BET_SAY = { 1: 'to see your Players', 2: 'to see your hand', 3: 'to stay in: first knockout', 4: 'to stay in: first player out' };
  const { cardLabel, cardValue } = E;
  const copy = x => JSON.parse(JSON.stringify(x));
  const def = E.def, short = E.shortName;

  function newTable() {
    return { v: 1, seats: [null, null, null, null], phase: 'wait', hand: 0, dealer: -1, pot: 0, carry: 0, bet: null, turn: null, t: {}, turnNo: 0,
      deck: [], discard: [], actDeck: [], actDiscard: [], pending: [], log: [], logN: 0, seq: 0, fx: null, ko1: false, out1: false, resume: null, result: null };
  }
  function say(T, msg, only) { msg = msg.replace(/^everyone wins! All of (.*)'s Players are knocked out\.$/, '$1 is out of the hand.'); T.log.push(only == null ? { n: ++T.logN, m: msg } : { n: ++T.logN, m: msg, only }); if (T.log.length > 120) T.log.shift(); }
  const each = (T, f) => T.seats.map((s, i) => [s, i]).filter(([s, i]) => s && f(s, i)).map(x => x[1]);
  const active = T => each(T, s => s.in && !s.folded && !s.out);           // still playing this hand
  const standing = P => [P.arena, ...P.bench].filter(Boolean);
  const nm = (T, i) => T.seats[i].name;
  function after(T, i, ok) { for (let k = 1; k <= SEATS; k++) { const j = (i + k + SEATS) % SEATS; if (ok.includes(j)) return j; } return null; }

  // ---------- sitting down and getting up ----------
  function sit(T, i, who) {
    const s0 = T.seats[i]; if (s0 && s0.leaving && s0.name === who.name) { s0.leaving = false; s0.missed = 0; say(T, `${who.name} sits back down.`); return null; } // back before the hand was over
    if (s0) return 'That seat is taken.';
    T.seats[i] = { name: who.name, bot: !!who.bot, coins: who.coins, in: false, folded: false, out: false, paid: 0, missed: 0, P: null, start: who.start == null ? who.coins : who.start, wins: who.wins || 0 }; // start and wins: how the sitting is going
    say(T, `${who.name} sits down.`); return null;
  }
  function stand(T, i, rng) {
    const s = T.seats[i]; if (!s) return 'Nobody is sitting there.';
    if (s.in && !s.folded && !s.out && T.phase !== 'done') {
      if (T.phase === 'bet') T.bet.pick[i] = false; else fold(T, i);
    }
    s.leaving = true; say(T, `${s.name} gets up from the table.`);
    settle(T, rng); clear(T); return null;
  }
  // seats of people who got up are freed as soon as nothing in the hand needs them
  function clear(T) { T.seats.forEach((s, i) => { if (s && s.leaving && (T.phase === 'wait' || T.phase === 'done' || !s.in)) T.seats[i] = null; }); }

  // ---------- a hand ----------
  const ready = T => each(T, s => !s.leaving && s.coins >= BUYIN);
  function deal(T, rng) {
    clear(T);
    for (const s of T.seats) if (s) Object.assign(s, { in: false, folded: false, out: false, paid: 0, P: null });
    const on = ready(T);
    Object.assign(T, { bet: null, turn: null, t: {}, turnNo: 0, pending: [], ko1: false, out1: false, resume: null, result: null, fx: null });
    if (on.length < 2) { T.phase = 'wait'; return; }
    T.hand++; T.pot = T.carry; T.carry = 0;
    T.dealer = after(T, T.dealer, on);
    let n = 0; T.deck = []; T.discard = []; T.actDeck = []; T.actDiscard = [];
    for (const s of ['D', 'C', 'H', 'S']) for (const r of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']) T.deck.push({ id: 'c' + (n++), r, s });
    T.deck.push({ id: 'c' + (n++), r: 'JK', s: 'J' }, { id: 'c' + (n++), r: 'JK', s: 'J' });
    E.shuffle(T.deck, rng); n = 0;
    for (const a of E.DATA.ACTIVITIES) for (let i = 0; i < a.copies; i++) T.actDeck.push({ id: 'a' + (n++), k: a.id });
    E.shuffle(T.actDeck, rng);
    const pool = E.shuffle(E.REGULAR.map(p => p.id), rng);
    for (const i of on) {
      const s = T.seats[i], chars = {}; s.in = true;
      for (let k = 0; k < TEAM; k++) { const iid = 's' + i + '_' + k; chars[iid] = { iid, cid: pool.pop(), owner: 0, dmg: 0, energy: [], status: {}, nineUsed: false, hid: s.name }; }
      s.P = { name: s.name, hand: [], acts: [], chars, arena: null, bench: Object.keys(chars), ko: [], ready: false };
    }
    say(T, `=== Hand ${T.hand}${T.pot ? `, ${T.pot} coins carried over` : ''} ===`);
    openBet(T, 1);
  }
  function openBet(T, stage) {
    const on = active(T); T.phase = 'bet';
    T.bet = { stage, cost: COST[stage], why: BET_SAY[stage], need: on, pick: {} };
    say(T, `Bet: ${COST[stage]} coin${COST[stage] > 1 ? 's' : ''} ${BET_SAY[stage]}.`);
  }
  function fold(T, i) {
    const s = T.seats[i], P = s.P; s.folded = true;
    if (P) { T.discard.push(...P.hand); T.actDiscard.push(...P.acts, ...(P.traps || [])); for (const c of Object.values(P.chars)) { T.discard.push(...c.energy); c.energy = []; } P.hand = []; P.acts = []; delete P.traps; }
  }
  function closeBet(T, rng) { // everyone has chosen: the choices are turned over together
    const b = T.bet, inn = b.need.filter(i => b.pick[i]), out = b.need.filter(i => !b.pick[i]);
    for (const i of inn) { const s = T.seats[i]; s.coins -= b.cost; s.paid += b.cost; T.pot += b.cost; }
    for (const i of out) fold(T, i);
    if (inn.length) say(T, `${inn.map(i => nm(T, i)).join(', ')} pay${inn.length === 1 ? 's' : ''} ${b.cost}. The pot is ${T.pot}.`);
    if (out.length) say(T, `${out.map(i => nm(T, i)).join(', ')} fold${out.length === 1 ? 's' : ''}.`);
    T.lastBet = { stage: b.stage, inn, out, n: (T.lastBet ? T.lastBet.n : 0) + 1 };
    T.bet = null;
    if (over(T)) return;
    if (b.stage === 1) return openBet(T, 2);
    if (b.stage === 2) {
      for (const i of inn) { const st = duel(T, i); E.draw(st, 0, CARDS); for (let k = 0; k < ACTS; k++) E.drawAct(st, 0); land(T, st, i, true); }
      T.phase = 'arena'; return;
    }
    T.phase = 'play';
    if (T.resume === 'stay' && active(T).includes(T.turn)) { T.resume = null; return; }
    T.resume = null; nextTurn(T, rng);
  }
  // the hand is decided: one player left, or none
  function over(T) {
    const on = active(T); if (on.length > 1) return false;
    if (on.length) win(T, on[0], T.seats.some(s => s && s.out) ? 'last' : 'folds');
    else { T.carry = T.pot; T.result = { win: null, pot: T.pot }; T.phase = 'done'; T.bet = null; T.pending = []; say(T, `Everyone folded. The ${T.pot} coins stay on the table for the next hand.`); }
    return true;
  }
  function win(T, i, how) {
    const s = T.seats[i]; s.coins += T.pot; s.wins = (s.wins || 0) + 1; T.result = { win: i, pot: T.pot, how }; T.phase = 'done'; T.bet = null; T.pending = [];
    say(T, `${s.name} wins the pot: ${T.pot} coins.`); T.pot = 0;
  }
  function nextTurn(T, rng) {
    const on = active(T);
    if (T.turnNo >= TURN_CAP) {
      const rank = i => { const P = T.seats[i].P, up = standing(P).map(x => P.chars[x]); return up.length * 10000 + up.reduce((n, c) => n + def(c).hp - c.dmg, 0); };
      say(T, `Turn ${TURN_CAP} is over, so the best team left takes it.`);
      return win(T, on.reduce((b, i) => rank(i) > rank(b) ? i : b), 'cap');
    }
    T.turn = T.turnNo ? after(T, T.turn, on) : T.first;
    const st = duel(T, T.turn); E.startTurn(st, 0, rng); T.turnNo++; land(T, st, T.turn, true);
    T.t.recap = []; coinFx(T, st, T.turn);
    settle(T, rng, 'stay');
  }
  // After anything that can knock Players out: who is out, is it over, is a bet due? True when the turn can't simply go on.
  function settle(T, rng, resume) {
    if (T.phase === 'bet') { if (T.bet.need.every(i => T.bet.pick[i] != null)) closeBet(T, rng); return true; }
    if (T.phase === 'arena') { if (over(T)) return true; const on = active(T); if (on.every(i => T.seats[i].P.ready)) begin(T, rng); return true; }
    if (T.phase !== 'play') return true;
    for (const i of active(T)) { const P = T.seats[i].P; if (P.ko.length) T.anyKo = true; if (!standing(P).length) { T.seats[i].out = true; T.discard.push(...P.hand); P.hand = []; T.actDiscard.push(...P.acts); P.acts = []; } }
    const kos = T.seats.some(s => s && s.in && s.P && s.P.ko.length), outs = T.seats.some(s => s && s.out);
    if (over(T)) return true;
    if (outs && !T.out1) { T.ko1 = T.out1 = true; T.resume = resume || 'next'; openBet(T, 4); return true; } // one bet at a time, even when both land at once
    if (kos && !T.ko1) { T.ko1 = true; T.resume = resume || 'next'; openBet(T, 3); return true; }
    if (!active(T).includes(T.turn)) { nextTurn(T, rng); return true; }
    return false;
  }
  function begin(T, rng) {
    const on = active(T); T.phase = 'play'; T.first = after(T, T.dealer, on);
    for (const i of on) delete T.seats[i].P.chars[T.seats[i].P.arena].hid;
    say(T, `Arena Players revealed: ${on.map(i => `${nm(T, i)}'s ${short(T.seats[i].P.chars[T.seats[i].P.arena])}`).join(', ')}.`);
    say(T, `${nm(T, T.first)} goes first, so they can't attack on their first turn.`);
    nextTurn(T, rng);
  }

  // ---------- running the card rules ----------
  // A two-sided state for engine.js: seat p against seat q, or against nobody (q left out).
  const nobody = () => ({ name: 'everyone', hand: [], acts: [], chars: {}, arena: null, bench: [], ko: [], ready: true });
  function duel(T, p, q, meP) {
    const me = meP || T.seats[p].P, foe = q == null ? nobody() : T.seats[q].P;
    for (const c of Object.values(me.chars)) c.owner = 0;
    for (const c of Object.values(foe.chars)) c.owner = 1;
    return { phase: 'play', teams: 'poker', players: [me, foe], deck: T.deck, discard: T.discard, actDeck: T.actDeck, actDiscard: T.actDiscard, turn: 0, first: 0, turnNo: T.turnNo,
      t: T.t, pending: T.pending.map(x => Object.assign({}, x, { player: 0 })), winner: null, log: [], seq: 0, fl: [], tally: [{ ko: 0 }, { ko: 0 }], clock: { ms: [0, 0], who: null, at: 0 } };
  }
  const clean = l => l.replace(/\u0002\d*$/, '');
  function land(T, st, p, quiet) { // take the shared piles, the turn and the log lines back
    T.deck = st.deck; T.discard = st.discard; T.actDeck = st.actDeck; T.actDiscard = st.actDiscard; T.t = st.t;
    T.pending = st.pending.map(x => Object.assign({}, x, { player: p }));
    if (st.players[1].name === 'everyone') T.seats[p].P = st.players[0];
    for (const l of st.log) { const m = clean(l); if (quiet && /draws? an Activity/.test(m) && !T.turnNo) continue; if (m[0] === '\u0001') say(T, m.slice(2).replace('hidden from everyone', 'hidden from the table'), p); else say(T, m); }
  }
  function fx(T, o) { T.fx = Object.assign({ id: (T.fxN = (T.fxN || 0) + 1) }, o); }
  function coinFx(T, st, i) { if (st.fl && st.fl.length) fx(T, { kind: 'coins', seat: i, coins: st.fl.map(f => ({ label: f.label, h: f.h, note: f.note || '' })) }); }
  function solo(T, p, a, rng) { // an action nobody else is part of
    const st = duel(T, p), err = E.apply(st, 0, a, rng); if (err) return err;
    land(T, st, p); return null;
  }
  const foesOf = (T, p) => active(T).filter(i => i !== p);
  // stolen cards: shuffled face down, the thief takes one, the rest are discarded
  function take(T, loot, slot, rng) {
    const pool = E.shuffle(loot.slice(), rng), i = Number.isInteger(slot) && slot >= 0 && slot < pool.length ? slot : Math.floor(rng() * pool.length);
    const got = pool.splice(i, 1)[0]; T.discard.push(...pool);
    return { got, rest: pool, n: loot.length, slot: i };
  }
  const lootSay = (r, who) => `${who} turns over ${cardLabel(r.got)} and keeps it.${r.rest.length ? ` ${r.rest.map(cardLabel).join(' and ')} ${r.rest.length > 1 ? 'are' : 'is'} discarded.` : ''}`;

  function activity(T, p, a, rng) {
    const P = T.seats[p].P, card = P.acts.find(x => x.id === a.actId); if (!card) return 'Activity card not in hand.';
    const foes = foesOf(T, p), name = E.ACT_BY_ID[card.k].name, icon = E.ACT_BY_ID[card.k].icon;
    const spend = () => { P.acts = P.acts.filter(x => x !== card); T.actDiscard.push(card); T.t.actUsed = true; };
    if (card.k === 'glove') {
      if (T.turnNo === 1) return `${name} can't be played on the first turn of the hand.`;
      if (P.hand.length >= E.HAND_LIMIT) return `Your hand is full (${E.HAND_LIMIT}).`;
      const loot = []; for (const q of foes) { const H = T.seats[q].P.hand; if (H.length) loot.push(H.splice(Math.floor(rng() * H.length), 1)[0]); }
      if (!loot.length) return 'Nobody has a playing card in hand.';
      const r = take(T, loot, a.slot, rng); P.hand.push(r.got); spend();
      say(T, `${P.name} plays ${name}: a card is drawn from every opponent. ${lootSay(r, P.name)}`);
      fx(T, { kind: 'loot', seat: p, icon, title: name, loot: { card: r.got, n: r.n, slot: r.slot, rest: r.rest } }); return null;
    }
    if (card.k === 'banish') {
      let k = 0;
      for (const q of foes) { const O = T.seats[q].P, up = O.bench[0], old = O.chars[O.arena]; if (!up || !E.pullable(O, up)) continue;
        k++; delete O.chars[up].hid; for (const s of ['poison', 'burn', 'sleep', 'noRetreat', 'dazzle', 'tired', 'possessed', 'charge']) delete old.status[s];
        O.bench = [old.iid]; O.arena = up; if (k === 1) say(T, `${P.name} plays ${name}: every opponent's Arena Player swaps with their benched one.`);
        say(T, `${short(O.chars[up])} is dragged into the Arena.`); const st = duel(T, p, q); E.pestSpread(st, O, old); land(T, st, p); }
      if (!k) return 'Nobody has a Player on the Bench.';
      spend(); fx(T, { kind: 'act', seat: p, icon, title: name }); return null;
    }
    if (card.k === 'dispel') {
      const gone = [];
      for (const q of foes) { const O = T.seats[q].P, c = [O.arena, ...O.bench].map(i => O.chars[i]).find(x => x && x.energy.length); if (!c) continue;
        const best = c.energy.reduce((b, x) => cardValue(x) > cardValue(b) ? x : b); c.energy = c.energy.filter(x => x !== best); T.discard.push(best); gone.push(`${cardLabel(best)} from ${short(c)}`); }
      if (!gone.length) return 'Nobody has an attached card.';
      spend(); say(T, `${P.name} plays ${name}: it discards ${gone.join(', ')}.`); fx(T, { kind: 'act', seat: p, icon, title: name }); return null;
    }
    if (card.k === 'teleport' && P.chars[a.to] && P.bench.includes(a.to)) delete P.chars[a.to].hid;
    const err = solo(T, p, a, rng); if (err) return err;
    if (card.k === 'loaded') T.seats[p].P.loaded = active(T).length; // a full trip round the table
    if (card.k !== 'trap') fx(T, { kind: 'act', seat: p, icon, title: name });
    return null;
  }

  // a: { idx, where: 'bench' (attacks that can reach the Bench), pull (lure everyone's benched Player), possessIdx, mimicOf, mimicIdx, boost, extra, payIds, swapTo, slot }
  function attack(T, p, a, rng) {
    const s = T.seats[p], P = s.P, me = P.arena && P.chars[P.arena]; if (!me) return 'No Arena Player.';
    if (T.turnNo === 1) return "The first player can't attack on turn 1.";
    const own = def(me).attacks[a.idx]; if (!own) return 'Choose an attack.';
    let atk = own, foes = foesOf(T, p);
    if (own.effect === 'mimic') {
      const O = T.seats[a.mimicOf], f = O && foes.includes(a.mimicOf) && O.P.chars[O.P.arena]; atk = f && def(f).attacks[a.mimicIdx];
      if (!atk || atk.effect === 'mimic') return 'Choose an attack to copy.';
    }
    if (atk.effect === 'possess') { foes = foes.filter(q => { const O = T.seats[q].P, f = O.chars[O.arena]; return !f.wasPossessed && def(f).attacks[a.possessIdx || 0]; }); if (!foes.length) return 'Every opposing Arena Player has already been possessed.'; }
    const aim = q => { const O = T.seats[q].P; return a.where === 'bench' && atk.target === 'any' && O.bench[0] ? O.bench[0] : O.arena; };
    if (a.boost && !foes.some(q => { const O = T.seats[q].P; return O.chars[aim(q)].dmg > 0; })) return 'The extra damage only works on a damaged target.';
    const n = foes.length, coins = [], loot = [], bounce = [], flips = [], hits = [], runs = [], seen = new Set(), before = copy(P), t0 = copy(T.t), lines = [];
    let ctx = null, charged = false;
    for (const q of foes) {
      const O = T.seats[q].P, mine = copy(before); T.t = copy(t0);
      const st = duel(T, p, q, mine); st.tbl = { split: n, coins, loot, bounce, copy: atk, atk: '', at: 0 };
      const x = { type: 'attack', idx: a.idx, mimicIdx: a.mimicIdx, possessIdx: a.possessIdx || 0, extra: a.extra, payIds: a.payIds, swapTo: a.swapTo };
      const tg = aim(q);
      if (tg !== O.arena) { x.target = tg; delete O.chars[tg].hid; }
      if (atk.effect === 'twinbite' && O.bench[0]) x.target2 = O.bench[0];
      if (atk.effect === 'lure' && a.pull && O.bench[0] && E.pullable(O, O.bench[0])) x.pull = O.bench[0];
      if (a.boost && O.chars[tg].dmg > 0) x.boost = true; else if (a.boost) delete x.payIds;
      const err = E.apply(st, 0, x, rng); if (err) return err;
      T.deck = st.deck; T.discard = st.discard; T.actDeck = st.actDeck; T.actDiscard = st.actDiscard;
      for (const l of st.log.map(clean)) if (!seen.has(l)) { seen.add(l); lines.push(l); } // the attacker's own lines read the same against everyone
      for (const c of (st.coins ? st.coins.sets : [])) { const k = JSON.stringify([c.label, c.flips]); if (!flips.some(y => y.k === k)) c.flips.forEach((h, i) => flips.push({ k, label: c.label, h, note: i === c.flips.length - 1 ? c.note : '' })); }
      for (const h of (st.event && st.event.hits) || []) hits.push({ seat: h.owner ? q : p, iid: h.iid, amt: h.amt });
      runs.push({ me: st.players[0], missed: !!st.tbl.missed });
      const cx = st.tbl.ctx; if (cx && (!ctx || cx.payIds.length > ctx.payIds.length)) ctx = cx;
      if (!cx && !st.tbl.missed) { charged = true; break; } // Backdraft drawing breath
    }
    // the attacker comes out of its best run (Black Magic Beam heals once if it hurt anybody), scared once of each Player that scares it
    const went = runs.filter(r => !r.missed), best = (went.length ? went : runs).reduce((b, r) => r.me.chars[r.me.arena].dmg < b.me.chars[b.me.arena].dmg ? r : b);
    s.P = best.me; const M = s.P.chars[s.P.arena]; if (runs.some(r => r.me.chars[r.me.arena].faced)) M.faced = true;
    for (const c of Object.values(s.P.chars)) c.owner = 0;
    lines.forEach(l => say(T, l));
    T.pending = [];
    const ev = { kind: 'attack', seat: p, icon: def(me).icon, title: own.effect === 'mimic' ? `${own.name}: ${atk.name}` : atk.name, who: short(M), src: M.iid, coins: flips, hits, lines };
    const alive = foesOf(T, p).filter(q => standing(T.seats[q].P).length);
    if (alive.length && ctx && !charged) {
      const n0 = T.logN;
      if (loot.length) {
        const r = take(T, loot, a.slot, rng); ev.loot = { card: r.got, n: r.n, slot: r.slot, rest: r.rest };
        if (atk.effect !== 'pickpocket') M.energy.push(r.got); else if (s.P.hand.length < E.HAND_LIMIT) s.P.hand.push(r.got); else T.discard.push(r.got);
        say(T, `A card is taken from every opponent. ${lootSay(r, P.name)}`);
      }
      if (atk.effect === 'smokebomb' && a.swapTo && s.P.chars[a.swapTo]) delete s.P.chars[a.swapTo].hid;
      const st = duel(T, p); st.hits = [];
      if (atk.effect === 'tarot' && E.draw(st, 0, 1)) st.log.push(`${P.name} draws a card.`);
      st.by = M.iid; E.selfEffects(st, 0, M, atk, a.swapTo ? { swapTo: a.swapTo } : {}, ctx.payIds, ctx.heartSafe, rng); delete st.by;
      for (const b of bounce) if (st.phase === 'play' && !s.P.ko.includes(M.iid)) { st.log.push(`${b.why}: ${short(M)} takes ${b.n}.`); E.damage(st, 0, M.iid, b.n, rng); }
      if (st.phase === 'play' && atk.selfKO && !s.P.ko.includes(M.iid)) { st.log.push(`${atk.name} takes ${short(M)} with it.`); E.damage(st, 0, M.iid, def(M).hp, rng); }
      for (const h of st.hits) hits.push({ seat: p, iid: h.iid, amt: h.amt });
      land(T, st, p); T.pending = [];
      ev.lines = lines.concat(T.log.filter(l => l.n > n0).map(l => l.m));
    } else if (loot.length) T.discard.push(...loot);
    if (M && s.P.arena) delete s.P.chars[s.P.arena].hid;
    fx(T, ev);
    endTurn(T, p, rng); return null;
  }
  function endTurn(T, p, rng) {
    E.turnSweep(T.seats[p].P);
    for (const s of T.seats) if (s && s.P && s.P.loaded > 0 && --s.P.loaded === 0) { delete s.P.loaded; say(T, `${s.name}'s ${E.ACT_BY_ID.loaded.name} wears off.`); }
    if (!settle(T, rng, 'next')) nextTurn(T, rng);
  }

  // ---------- actions ----------
  function apply(T0, p, a, rng = Math.random) { const T = copy(T0), err = inner(T, p, a, rng); if (err) return { T: T0, err }; T.seq++; return { T, err: null }; }
  function inner(T, p, a, rng) {
    if (a.type === 'sit') return sit(T, p, a);
    const s = T.seats[p]; if (!s && a.type !== 'deal') return 'Take a seat first.';
    if (a.type === 'stand') return stand(T, p, rng);
    if (a.type === 'deal') { if (T.phase !== 'wait' && T.phase !== 'done') return 'A hand is being played.'; deal(T, rng); return null; }
    if (a.type === 'say') { // table talk: anyone sitting down, at any time
      const m = Array.from(String(a.text == null ? '' : a.text).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, E.SAY_MAX).join('');
      if (!m) return 'Type a message first.';
      T.chatN = (T.chatN || 0) + 1; (T.chat = T.chat || []).push({ n: T.chatN, seat: p, name: s.name, m }); if (T.chat.length > 60) T.chat.shift();
      say(T, `${E.SAY} ${s.name}: ${m}`); return null;
    }
    if (a.type === 'timeout') return timeout(T, p, rng);
    if (T.phase === 'bet') {
      if (a.type !== 'bet') return 'Stay or fold first.';
      if (!T.bet.need.includes(p)) return 'You are not in this hand.'; if (T.bet.pick[p] != null) return 'You have already chosen.';
      T.bet.pick[p] = !!a.stay; settle(T, rng); return null;
    }
    if (!active(T).includes(p)) return 'You are not in this hand.';
    if (T.phase === 'arena') {
      if (a.type !== 'arena' || !s.P.chars[a.iid]) return 'Choose who starts in the Arena.';
      s.P.arena = a.iid; s.P.bench = Object.keys(s.P.chars).filter(x => x !== a.iid); s.P.ready = true; settle(T, rng); return null;
    }
    if (T.phase !== 'play') return 'Wait for the next hand.';
    if (T.turn !== p) return `It's ${nm(T, T.turn)}'s turn.`;
    if (!T.pending.length) {
      if (T.t.drawn === false && a.type !== 'draw') return 'Draw your card first.';
      if (a.type === 'attack') return attack(T, p, a, rng);
      if (a.type === 'activity') return activity(T, p, a, rng);
      if (a.type === 'endTurn') { say(T, `${s.name} ends the turn.`); endTurn(T, p, rng); return null; }
      const up = a.type === 'retreat' ? a.to : a.type === 'teleportIn' ? a.iid : null; if (up && s.P.bench.includes(up) && s.P.chars[up].hid) { // turned over on the way in, too late for its Bench power to make the retreat cheaper
        const c = s.P.chars[up]; delete c.hid; c.up = true; const e = solo(T, p, a, rng); if (!e) delete s.P.chars[up].up; return e; }
    }
    if (!['draw', 'attach', 'heal', 'heartDraw', 'retreat', 'teleportIn', 'crystalPick', 'mapPick'].includes(a.type)) return 'Not now.';
    return solo(T, p, a, rng);
  }
  // Out of time. A bet folds; a turn just ends (Ruston, Dec 20: nobody forfeits by missing a turn).
  function timeout(T, p, rng) {
    const s = T.seats[p];
    if (T.phase === 'bet') { if (T.bet.need.includes(p) && T.bet.pick[p] == null) { T.bet.pick[p] = false; say(T, `${s.name} runs out of time.`); if (T.bet.stage === 1 && ++s.missed >= 2) { say(T, `${s.name}'s seat is open again.`); s.leaving = true; } settle(T, rng); } return null; }
    if (T.phase === 'arena') return s.P && !s.P.ready && active(T).includes(p) ? inner(T, p, { type: 'arena', iid: Object.keys(s.P.chars)[0] }, rng) : null;
    if (T.phase !== 'play' || T.turn !== p) return null;
    if (T.pending.length) { const e = inner(T, p, AI.next(duel(T, p), 0), rng); if (e) return e; }
    say(T, `${s.name} runs out of time.`); endTurn(T, p, rng); return null;
  }

  // ---------- what a seat may see ----------
  function viewFor(T, p) {
    const v = copy(T); v.me = p; v.deckN = v.deck.length; delete v.deck; delete v.actDeck;
    v.log = v.log.filter(l => l.only == null || l.only === p);
    if (v.bet) { v.bet.done = Object.keys(v.bet.pick).map(Number); v.bet.pick = p in v.bet.pick ? { [p]: v.bet.pick[p] } : {}; }
    v.seats.forEach((s, i) => { if (!s || !s.P) return; const P = s.P;
      P.handN = P.hand.length; P.actsN = P.acts.length + (P.traps || []).length;
      const seesOwn = i === p && s.paid >= 1; // one coin to see your Players
      for (const c of Object.values(P.chars)) if (c.hid && !seesOwn && !(v.phase === 'done')) { c.cid = null; }
      if (i !== p) { P.hand = []; P.acts = []; delete P.traps; for (const c of Object.values(P.chars)) delete c.status.trap; } });
    if (v.pending[0] && v.pending[0].player !== p) v.pending = [{ type: 'wait' }];
    return v;
  }

  // ---------- computer players ----------
  // How a seat's team looks, for betting: what is standing, how hurt it is and how much it has attached.
  function strength(T, i) { const P = T.seats[i].P; return standing(P).map(x => P.chars[x]).reduce((n, c) => n + 25 + (def(c).hp - c.dmg) + 1.5 * E.energyTotals(c).total, 0); }
  function chance(T, i) { const all = active(T).map(j => strength(T, j) ** 1.5); return strength(T, i) ** 1.5 / all.reduce((a, b) => a + b, 0); }
  function bot(T, p, rng = Math.random) {
    const s = T.seats[p], P = s.P;
    if (T.phase === 'bet') {
      const b = T.bet; if (b.stage === 1) return { type: 'bet', stay: true };
      if (b.stage === 2) { const q = Object.values(P.chars).reduce((n, c) => n + def(c).paper, 0); return { type: 'bet', stay: q > 82 || T.pot > 5 || rng() < 0.35 }; }
      return { type: 'bet', stay: chance(T, p) * (T.pot + b.cost * b.need.length) > b.cost * 0.9 };
    }
    if (T.phase === 'arena') { const f = duel(copy(T), p); f.phase = 'setup'; const a = AI.next(f, 0); return { type: 'arena', iid: a.iid }; }
    const c = copy(T), foes = foesOf(c, p), me = c.seats[p].P;
    const mine = me.chars[me.arena], beats = mine && E.DATA.CLASSES[def(mine).cls].beats;
    const q = foes.map(i => { const O = c.seats[i].P, f = O.chars[O.arena]; return { i, k: (def(f).cls === beats ? 40 : 0) - (def(f).hp - f.dmg) }; }).sort((x, y) => y.k - x.k)[0].i;
    const st = duel(c, p, q); st.tbl = { split: foes.length };
    const a = AI.next(st, 0);
    if (a.type === 'attack') { if (a.target && a.target !== st.players[1].arena) a.where = 'bench'; delete a.target; delete a.target2; if (a.mimicIdx != null) a.mimicOf = q; }
    return a;
  }

  // what an attack would do to each opponent right now, after the split: [{ seat, dmg, flips }]
  function preview(T, p, atk, where) {
    const P = T.seats[p].P, foes = foesOf(T, p);
    return foes.map(q => { const st = duel(T, p, q), O = st.players[1], t = where === 'bench' && O.bench[0] ? O.bench[0] : null, x = E.preview(st, 0, P.arena, atk, t);
      st.tbl = { split: foes.length }; return { seat: q, dmg: E.share(st, x.dmg), flips: x.flips }; });
  }

  const api = { preview, SEATS, TEAM, BUYIN, COST, BET_SAY, TURN_CAP, newTable, apply, viewFor, bot, active, standing, ready, chance, foesOf };
  if (node) module.exports = api; else root.MOTLEY_POKER = api;
})(typeof window !== 'undefined' ? window : globalThis);
