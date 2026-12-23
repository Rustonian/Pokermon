// Motley Poker checks: node poker/tests.js [hands]
const K = require('./poker.js'), E = require('../engine.js');
const N = +process.argv[2] || 1500; let checks = 0;
const seeded = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function ok(c, m) { checks++; if (!c) throw new Error(m); }
const sum = a => a.reduce((x, y) => x + y, 0);
function sound(T, coins) { // nothing is ever lost, doubled or out of range
  ok(sum(T.seats.map(s => s ? s.coins : 0)) + (T.phase === 'done' ? T.carry : T.pot + 0) === coins, `coins leak: ${JSON.stringify([T.seats.map(s => s && s.coins), T.pot, T.carry, T.phase, coins])}`);
  if (T.phase === 'wait') return;
  const cs = [], as = [];
  for (const s of T.seats) if (s && s.P) { cs.push(...s.P.hand); as.push(...s.P.acts, ...(s.P.traps || [])); ok(s.P.hand.length <= 9, 'hand over 9');
    for (const c of Object.values(s.P.chars)) { cs.push(...c.energy); ok(c.dmg >= 0 && c.dmg <= E.def(c).hp && c.dmg % 5 === 0, 'odd damage ' + c.dmg); }
    if (T.phase === 'play' && s.in && !s.folded && !s.out) { ok(s.P.arena && !s.P.chars[s.P.arena].hid, 'Arena Player face down'); ok(K.standing(s.P).length + s.P.ko.length === 2, 'team count'); } }
  for (const x of T.pending) cs.push(...(x.type === 'crystal' ? x.cards : []));
  cs.push(...T.deck, ...T.discard); as.push(...T.actDeck, ...T.actDiscard);
  ok(cs.length === 52 && !cs.some(c => c.r === 'JK') && new Set(cs.map(c => c.id)).size === 52, `playing cards: ${cs.length}, ${new Set(cs.map(c => c.id)).size} different`);
  ok(as.length === sum(E.DATA.ACTIVITIES.map(a => a.copies)) && new Set(as.map(c => c.id)).size === as.length, 'Activity cards: ' + as.length);
}
function hidden(T) { for (let p = 0; p < 4; p++) { if (!T.seats[p]) continue; const v = K.viewFor(T, p); v.seats.forEach((s, i) => { if (!s || !s.P || i === p) return; ok(!s.P.hand.length && !s.P.acts.length && !s.P.traps, 'hand leaked'); if (T.phase !== 'done') for (const c of Object.values(s.P.chars)) ok(!c.hid || c.cid === null, 'bench leaked'); }); if (T.phase !== 'done') { const names = T.seats.flatMap((s, i) => s && s.P && i !== p ? Object.values(s.P.chars).filter(c => c.hid).map(c => E.BY_ID[c.cid].name) : []); const cur = v.log.slice(v.log.map(l => l.m.startsWith('===')).lastIndexOf(true)); for (const l of cur) for (const nm of names) if (l.m.replace(/Undead Barbarian/g, nm === 'Undead Barbarian' ? '$&' : '').includes(nm + ' ') && !/revealed/.test(l.m)) { throw new Error('log names a face-down Player: ' + l.m + ' / ' + nm); } } } }
const stat = { 2: [], 3: [], 4: [] }, first = {}, folds = { 2: [0, 0], 3: [0, 0], 4: [0, 0] }, cardW = {}, atkN = {}; let refused = {}, dry = 0, steps = 0, carried = 0, caps = 0;
for (let g = 0; g < N; g++) {
  const n = 2 + g % 3, rng = seeded(g * 31 + 7); const R = Math.random; Math.random = rng;
  let T = K.newTable(); const go = (p, a) => { const r = K.apply(T, p, a, rng); if (!r.err) T = r.T; return r.err; };
  for (let i = 0; i < n; i++) go(i, { type: 'sit', name: 'P' + i, coins: 200, bot: true });
  const coins = 200 * n; let hands = 0; go(0, { type: 'deal' });
  let guard = 0, tries = 0, pots = [], fold2 = 0;
  while (hands < 2 && guard++ < 6000) {
    if (T.phase === 'done') { hands++; if (T.result.how === 'cap') caps++; if (T.result.win == null) carried++; const w = T.result.win;
      if (T.turnNo) { stat[n].push({ turns: T.turnNo, pot: T.result.pot, how: T.result.how });
        const o = (w - T.first + n) % n; if (w != null) { first[n] = first[n] || Array(n).fill(0); first[n][o]++; T.seats.forEach((s, i) => { if (s && s.P && s.P.ready) for (const c of Object.values(s.P.chars)) { const k = cardW[c.cid] = cardW[c.cid] || [0, 0, 0]; k[0]++; k[2] += 1 / n; if (i === w) k[1]++; } }); } }
      sound(T, coins); if (hands < 2) go(0, { type: 'deal' }); continue; }
    let p = T.phase === 'bet' ? T.bet.need.find(i => T.bet.pick[i] == null) : T.phase === 'arena' ? K.active(T).find(i => !T.seats[i].P.ready) : T.turn;
    if (T.phase === 'play' && !T.deck.length) dry++; steps++;
    let a = rng() < 0.01 ? { type: 'timeout' } : K.bot(T, p, rng);
    if (T.phase === 'bet' && T.bet.stage > 2) { folds[n][T.bet.stage - 3] += a.stay ? 0 : 1; }
    if (a.type === 'attack') { const P = T.seats[p].P, x = E.def(P.chars[P.arena]).attacks[a.idx].name; atkN[x] = (atkN[x] || 0) + 1; if (rng() < 0.4) a.where = 'bench'; if (rng() < 0.5) a.pull = true; if (P.bench[0] && rng() < 0.5) a.swapTo = P.bench[0]; }
    let e = go(p, a); if (e) { const k = a.type + ': ' + e.replace(/^[A-Z][a-z]+( [A-Z][a-z]+)* /, 'X '); refused[k] = (refused[k] || 0) + 1; e = go(p, { type: 'endTurn' }); if (e) { ok(!go(p, { type: 'timeout' }), 'stuck: ' + e); } }
    sound(T, coins); if (steps % 5 === 0) hidden(T);
  }
  ok(guard < 6000, 'hand never ended'); Math.random = R;
}
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
console.log(`${N * 2} hands, ${steps} moves, ${checks} checks. Hands stopped by the turn cap: ${caps}. Everyone folded: ${carried}. Moves made with an empty draw pile: ${dry}`);
for (const n of [2, 3, 4]) console.log(`${n} players: turns median ${med(stat[n].map(x => x.turns))}, longest ${Math.max(...stat[n].map(x => x.turns))}; average pot ${(sum(stat[n].map(x => x.pot)) / stat[n].length).toFixed(1)}; wins by seat from first: ${first[n].map(x => (100 * x / sum(first[n])).toFixed(0) + '%').join(' ')}; folds at first knockout ${folds[n][0]}, at first player out ${folds[n][1]}`);
const cw = Object.entries(cardW).map(([id, k]) => [E.BY_ID[id].name, +(k[1] / k[2]).toFixed(2), k[0]]).sort((a, b) => b[1] - a[1]);
console.log('win rate against an even share, best:', cw.slice(0, 8).map(x => x[0] + ' ' + x[1]).join(', ')); console.log('worst:', cw.slice(-8).map(x => x[0] + ' ' + x[1]).join(', '));
console.log('refused moves:', refused);
console.log('attacks never used:', E.REGULAR.flatMap(d => d.attacks.map(a => a.name)).filter(x => !atkN[x]).join(', ') || 'none');
if (require.main === module) rules();
// ---------- single rules ----------
function rules() {
  const rng = seeded(5); let T;
  const set = (teams, o = {}) => { T = K.newTable(); teams.forEach((t, i) => { T = K.apply(T, i, { type: 'sit', name: 'P' + i, coins: 20 }, rng).T; }); T = K.apply(T, 0, { type: 'deal' }, rng).T;
    for (let b = 0; b < 2; b++) teams.forEach((t, i) => { T = K.apply(T, i, { type: 'bet', stay: true }, rng).T; });
    teams.forEach((t, i) => t.forEach((cid, k) => { T.seats[i].P.chars['s' + i + '_' + k].cid = cid; }));
    teams.forEach((t, i) => { T = K.apply(T, i, { type: 'arena', iid: 's' + i + '_0' }, rng).T; });
    T.turn = 0; T.turnNo = 5; T.t.drawn = true; const P = T.seats[0].P, suit = E.DATA.CLASSES[E.BY_ID[teams[0][0]].cls].suit; P.chars.s0_0.energy = [];
    const want = o.cards || ['K', '10', '7']; for (const r of want) { for (const pile of [T.deck, ...T.seats.filter(Boolean).map(s => s.P.hand)]) { const i = pile.findIndex(c => c.r === r && c.s === suit); if (i >= 0) { P.chars.s0_0.energy.push(pile.splice(i, 1)[0]); break; } } } };
  const act = (p, a) => { const r = K.apply(T, p, a, rng); if (r.err) return r.err; T = r.T; return null; };
  const dmg = (i, k) => T.seats[i].P.chars['s' + i + '_' + k].dmg;
  set([['barbarian', 'elf'], ['zeus', 'x'], ['x', 'x'], ['x', 'x']].map((t, i) => [['barbarian', 'elf'], ['minotaur', 'cyclops'], ['demi_god', 'orc'], ['frogzilla', 'poison_oak']][i]));
  ok(!act(0, { type: 'attack', idx: 0 }), 'Axe Swing'); ok([1, 2, 3].every(i => dmg(i, 0) === 15), '40 split three ways is 15 each');
  set([['barbarian', 'elf'], ['minotaur', 'cyclops'], ['demi_god', 'orc']]); act(0, { type: 'attack', idx: 0 }); ok(dmg(1, 0) === 20 && dmg(2, 0) === 20, '40 split two ways is 20');
  ok(T.turn === 1, 'clockwise');
  set([['barbarian', 'elf'], ['minotaur', 'cyclops']]); act(0, { type: 'attack', idx: 1 }); ok(dmg(1, 0) === 70 && dmg(0, 0) === 20, 'heads-up is the full 70, and the 20 recoil once');
  set([['barbarian', 'elf'], ['minotaur', 'cyclops'], ['demi_god', 'orc'], ['frogzilla', 'reptilian']]); act(0, { type: 'attack', idx: 1 }); ok(dmg(0, 0) === 20, 'recoil is paid once with three opponents');
  set([['street_rat', 'elf'], ['minotaur', 'cyclops'], ['demi_god', 'orc'], ['frogzilla', 'volcanic_rock']]); act(0, { type: 'attack', idx: 1 }); ok([1, 2, 3].every(i => T.seats[i].P.chars['s' + i + '_0'].status.infect && T.seats[i].P.chars['s' + i + '_1'].status.infect), 'The Plague infects everyone'); ok(T.seats[0].P.ko.length === 1 && T.phase === 'bet' && T.bet.stage === 3, 'its own knockout opens the 2 coin bet');
  set([['pirate_gang', 'elf'], ['minotaur', 'cyclops'], ['demi_god', 'orc'], ['frogzilla', 'reptilian']]); for (const i of [1, 2, 3]) T.seats[i].P.chars['s' + i + '_0'].energy.push(T.deck.pop());
  { const d = T.discard.length; act(0, { type: 'attack', idx: 0, slot: 1 }); ok([1, 2, 3].every(i => !T.seats[i].P.chars['s' + i + '_0'].energy.length), 'Plunder takes one from each'); ok(T.seats[0].P.chars.s0_0.energy.length === 4 && T.discard.length === d + 2, 'keeps one, two discarded'); }
  set([['barbarian', 'elf'], ['minotaur', 'cyclops'], ['demi_god', 'orc'], ['frogzilla', 'reptilian']]);
  { const g = [T.actDeck, T.actDiscard, ...T.seats.map(s => s.P.acts)].flatMap(p => p.filter(x => x.k === 'glove').map(x => [p, x]))[0]; g[0].splice(g[0].indexOf(g[1]), 1); T.seats[0].P.acts.push(g[1]); const h = T.seats.map(s => s.P.hand.length), d = T.discard.length;
    ok(!act(0, { type: 'activity', actId: g[1].id, slot: 0 }), 'Glove'); ok(T.seats[0].P.hand.length === h[0] + 1 && [1, 2, 3].every(i => T.seats[i].P.hand.length === h[i] - 1) && T.discard.length === d + 2, 'Glove: each loses 1, thief gains 1, 2 discarded'); }
  set([['barbarian', 'elf'], ['minotaur', 'cyclops'], ['demi_god', 'orc']]); act(0, { type: 'timeout' }); ok(T.turn === 1 && !T.seats[0].folded, 'a missed turn only ends the turn');
  T.seats[1].P.chars.s1_0.dmg = 130 - 5; T.turn = 0; T.t.drawn = true; act(0, { type: 'attack', idx: 0 }); ok(T.phase === 'bet' && T.bet.stage === 3 && T.bet.cost === 1, 'first knockout: 1 coin');
  act(1, { type: 'timeout' }); ok(T.phase === 'bet', 'the others still choose'); const c0 = T.seats[0].coins; act(0, { type: 'bet', stay: true }); act(2, { type: 'bet', stay: true }); ok(T.seats[1].folded && T.seats[0].coins === c0 - 1 && T.phase === 'play' && T.turn === 2, 'missing a bet folds, play goes on with the next player');
  act(2, { type: 'stand' }); ok(T.phase === 'done' && T.result.win === 0 && !T.seats[2], 'getting up is a fold, and the last one in takes the pot');
  act(2, { type: 'sit', name: 'New', coins: 20 }); act(0, { type: 'deal' }); ok(T.hand === 2 && T.bet.need.length === 3, 'a newcomer is dealt into the next hand');
  for (const i of [0, 1, 2]) act(i, { type: 'bet', stay: true }); for (const i of [0, 1, 2]) act(i, { type: 'bet', stay: false }); ok(T.phase === 'done' && T.carry === 3, 'everyone folds: the pot waits'); act(0, { type: 'deal' }); ok(T.pot === 3, 'and starts the next hand');
  // the draw trade: a poker hand from your hand for new cards, once a turn, nothing wild
  for (const [want, n] of [['5S 5D', 1], ['5S 6D 7C', 1], ['2H 9H KH', 1], ['5S 5D 5C', 2], ['5S 6S 7S', 2], ['5S 5D 5C 5H', 3], ['2S 9S KH', 0], ['5S 6D', 0]]) {
    set([['barbarian', 'elf'], ['minotaur', 'cyclops'], ['demi_god', 'orc']]); const P = T.seats[0].P;
    T.deck.push(...P.hand.splice(0));
    for (const w of want.split(' ')) for (const pile of [T.deck, ...T.seats.filter(Boolean).flatMap(s => [s.P.hand, ...Object.values(s.P.chars).map(c => c.energy)])]) { const i = pile.findIndex(c => c.r + c.s === w); if (i >= 0) { P.hand.push(pile.splice(i, 1)[0]); break; } }
    const ids = P.hand.map(c => c.id), deck = T.deck.length, gone = T.discard.length, err = act(0, { type: 'heartDraw', cardIds: ids }), H = T.seats[0].P.hand;
    if (!n) { ok(!!err && H.length === ids.length, `${want} makes no hand but was taken`); continue; }
    ok(!err && H.length === n && T.deck.length === deck - n && T.discard.length === gone + ids.length, `trading ${want}: ${err || H.length + ' drawn, not ' + n}`);
    H.push(T.deck.pop(), T.deck.pop()); ok(!!act(0, { type: 'heartDraw', cardIds: H.slice(-2).map(c => c.id) }), 'a second trade in one turn was allowed');
  }
  console.log('Single rules: all good.');
}
