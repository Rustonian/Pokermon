// Motley Stumble checks. Run before a merge:  node tavern/motley-stumble/tests.js
// Checks the board, the items, the hands, the prizes and the rules of the eight mini games. It does not open a browser.
'use strict';
const L = require('./logic.js'), T = L.TUNE, M = require('../magic-labyrinth/logic.js');
const fs = require('fs'), path = require('path');
let checks = 0; const problems = [], note = [];
const ok = (c, m) => { checks++; if (!c && problems.length < 40) problems.push(m); };
const near = (a, b, e, m) => ok(Math.abs(a - b) <= e, `${m}: ${a.toFixed(3)}, expected about ${b}`);
const rnd = L.seeded(52);

// art: every icon named in the rules is in the repo
for (const x of [...L.CHARS, ...Object.values(L.ITEMS), ...Object.values(L.GAMES)]) ok(fs.existsSync(path.join(__dirname, '../../emoji', x.art + '.webp')), `no icon for ${x.name}`);
ok(L.CHARS.length === 12 && !L.CHARS.some(c => /Idiot/.test(c.name)), 'twelve characters, and the Village Idiot is not one');

// the board
for (let i = 0; i < 300; i++) {
  const st = L.newMatch(rnd);
  ok(st.suits.length === T.spaces + 2, 'board length');
  ok(st.links.length === 6 && new Set(st.links.flatMap(l => [l.from, l.to])).size === 12 && st.links.every(l => l.from > 0 && l.to > 0 && l.from <= T.spaces && l.to <= T.spaces && (l.to > l.from) === l.up && Math.abs(l.to - l.from) >= 4), 'three ladders up and three slides down, no shared spaces');
  L.SUITS.forEach(s => ok(st.suits.filter(x => x === s).length === T.spaces / 4, 'every suit should be on the board equally often'));
}
// the hands, all 256 of them
const seen = {};
for (const a of L.SUITS) for (const b of L.SUITS) for (const c of L.SUITS) for (const d of L.SUITS) { const h = L.readHand([a, b, c, d], rnd); seen[h.hand] = (seen[h.hand] || 0) + 1; }
ok(seen.pair === 144 && seen.three === 48 && seen.twopair === 36 && seen.none === 24 && seen.four === 4, 'hand odds ' + JSON.stringify(seen));

// who wins
{ const h = L.readHand(['H', 'H', 'C', 'S'], rnd);
  let j = L.judge(h, [9, 1, 5, 5], 'sum'); ok(j.win.join() === '0' && j.buddy.join() === '1', 'a buddy shares the prize');
  j = L.judge(h, [1, 2, 9, 5], 'sum'); ok(j.win.join() === '2' && !j.buddy.length, 'no buddy prize when neither buddy wins');
  const t = L.readHand(['H', 'H', 'H', 'S'], rnd);
  ok(t.loner === 3 && L.judge(t, [9, 5, 1, 6], 'sum').win.join() === '3', 'the loner beats the middle score');
  ok(L.judge(t, [9, 5, 1, 5], 'sum').win.length === 3, 'a tie with the middle goes to the three');
  const p = L.readHand(['H', 'S', 'H', 'S'], rnd);
  ok(L.judge(p, [5, 4, 1, 4], 'sum').win.join() === '1,3' && L.judge(p, [5, 4, 1, 4], 'best').win.join() === '0,2', 'teams: sum and best');
  ok(L.judge(L.readHand(['H', 'H', 'H', 'H'], rnd), [1, 2, 3, 4], 'sum').buddy.length === 4, 'jackpot: everyone gets an item'); }
{ let w = 0; const N = 40000, t = L.readHand(['H', 'H', 'H', 'S'], rnd); for (let i = 0; i < N; i++) if (L.judge(t, [rnd(), rnd(), rnd(), rnd()], 'sum').win.length === 1) w++; near(w / N, 0.5, 0.01, '1 against 3 should be even'); }

// items
const mk = (pos, hands) => { const st = L.newMatch(rnd); st.pos = pos.slice(); st.hands = [[], [], [], []].map((_, i) => (hands[i] || []).slice()); return st; };
{ let st = mk([5, 10, 15, 20], [['siren']]); L.playItems(st, [{ id: 'siren', target: 3 }, null, null, null], rnd); ok(st.pos[3] === 16 && !st.hands[0].length, 'Siren pulls back 4 and is used up');
  st = mk([5, 10, 15, 20], [['shape']]); L.playItems(st, [{ id: 'shape', target: 2 }, null, null, null], rnd); ok(st.pos.join() === '15,10,5,20', 'Shapeshifter swaps');
  ok(!L.aims(st = mk([5, 10, 15, 20], []), 0, 'shape').includes(3), 'Shapeshifter reaches 10 at most');
  st = mk([5, 10, 15, 20], [['siren'], ['shield']]); L.playItems(st, [{ id: 'siren', target: 1 }, { id: 'shield' }, null, null], rnd); ok(st.pos[0] === 1 && st.pos[1] === 10 && !st.shield[1], 'Mirror Shield sends it back and is gone');
  st = mk([5, 10, 11, 20], [['treb']]); L.playItems(st, [{ id: 'treb', target: 1 }, null, null, null], rnd); ok(st.pos.join() === '5,7,8,20', 'Trebuchet hits the space and the ones beside it');
  st = mk([5, 6, 11, 20], [['treb']]); L.playItems(st, [{ id: 'treb', target: 1 }, null, null, null], rnd); ok(st.pos.join() === '2,3,11,20', 'Trebuchet aimed too close hits you too');
  st = mk([5, 6, 11, 20], [['pick'], ['auto8']]); L.playItems(st, [{ id: 'pick', target: 1 }, null, null, null], rnd); ok(st.hands[0].join() === 'auto8' && !st.hands[1].length, 'Pickpocket steals');
  st = mk([5, 6, 11, 20], [['siren'], ['siren']]); L.playItems(st, [{ id: 'siren', target: 3 }, { id: 'siren', target: 3 }, null, null], rnd); ok(st.pos[3] === 16, 'nobody is hit twice in a round');
  st = mk([5, 6, 11, 20], [['trap']]); L.playItems(st, [{ id: 'trap' }, null, null, null], rnd); st.links = [{ from: 8, to: 17, up: true }, { from: 20, to: 11 }]; st.pos = [9, 3, 11, 19]; const m = L.turn(st, 1, 2); ok(st.pos[1] === 2 && m.trap && !st.traps.length, 'Booby Trap springs once and sends you back 3');
  st.pos[1] = 3; ok(L.turn(st, 1, 2).end === 5, 'a sprung trap is gone'); ok(L.turn(st, 1, 3).end === 17 && L.turn(st, 3, 1).end === 11, 'up a ladder, down a slide'); st.pos[0] = 39; ok(L.turn(st, 0, 6).end === 45 && L.winners(st).join() === '0', 'home');
  ok(L.roll({ power: 'auto8' }, rnd).total === 8 && L.roll({ power: 'auto8', swamp: true, jdice: true }, rnd).total === 4 && L.roll({ power: 'custom', n: 4 }, rnd).total === 4, 'fixed rolls'); }
const avg = f => { let t = 0; for (let i = 0; i < 40000; i++) t += L.roll(f, rnd).total; return t / 40000; };
near(avg({}), 3.5, 0.05, 'a plain roll'); near(avg({ power: 'double' }), 7, 0.06, 'Double Dice'); near(avg({ power: 'mulligan' }), 4.47, 0.05, 'Mulligan'); near(avg({ power: 'rage' }), 6.5, 0.05, 'Rage'); near(avg({ jdice: true }), 13 / 6, 0.05, "Jester's Dice"); near(avg({ swamp: true }), 2, 0.05, 'Swamp Ale');

// cards
const C = t => t.split(' ').map(x => x === '*' ? { r: 0, s: 'J' } : ({ r: '23456789TJQKA'.indexOf(x[0]) + 2, s: x[1] }));
for (const [t, name] of [['AC KC QC JC TC', 'Straight flush'], ['AC AS AD AH 2C', 'Four of a kind'], ['AC AS AD AH *', 'Five of a kind'], ['2C 2S 3D 3H *', 'Full house'], ['2C 5C 9C KC *', 'Flush'], ['AC 2S 3D 4H 5C', 'Straight'], ['9C TS JD * KC', 'Straight'], ['9C 9S JD 2H KC', 'A pair'], ['9C 9S JD JH KC', 'Two pair'], ['2C 5S 9D KH *', 'A pair'], ['2C 5S 9D KH JC', 'High card'], ['2C 3C 4C 5C 6C KH', 'Straight flush']]) ok(L.bestHand(C(t)).name === name, `${t} should be ${name}, got ${L.bestHand(C(t)).name}`);
ok(L.bestHand(C('AC AS 2D 3H 4C')).v > L.bestHand(C('KC KS QD JH TC')).v, 'Aces beat Kings');
for (let i = 0; i < 3000; i++) {
  const d = L.shuffle(rnd, L.deck(true)), h = L.seats.map(() => d.splice(0, 5));
  const s = L.stealAll(h, L.seats.map(k => (k + 1 + L.int(rnd, 3)) % 4), d, rnd), all = s.hands.flat().concat(d).map(c => c.r + c.s);
  ok(all.length === 53 && new Set(all).size === 53, 'no card lost or doubled in the steal');
  ok(s.hands.every(x => x.length === 5 || x.length === 6), 'five or six cards after the steal');
}
ok(L.count21(C('AC AS 9D')) === 21 && L.count21(C('KC QS 5D')) === 25 && L.pay21(4, C('AC KS'), C('9C 9S')) === 10 && L.pay21(4, C('KC QS'), C('TC QD')) === 4, 'Twenty-One counts and pays');

// Three Rolls: what each spot gives back
{ L.BETS.forEach(b => { let n = 0; for (let x = 1; x < 7; x++) for (let y = 1; y < 7; y++) if (L.hits(b, [x, y])) n++; const back = 3 * n / 36 * b.pays; ok(back >= 1.24 && back <= 1.34, `${b.id} gives back ${back}`); });
  const b = L.BETS.map(x => x.id === 'n6' ? 4 : x.id === 'h6' ? 6 : 0); ok(L.settle(b, [[3, 3], [2, 4], [3, 4]]) === 12 + 90 + 12, 'a hard 6 pays the 6 and the hard way, an easy 6 only the 6, a 7 nothing');
  const s = []; for (let i = 0; i < 20000; i++) { const x = L.botDice(rnd); ok(L.sum(x) === T.chips, 'computers bet all ten'); s.push(L.settle(x, [0, 1, 2].map(() => [1 + L.int(rnd, 6), 1 + L.int(rnd, 6)]))); } s.sort((a, b) => a - b); note.push(`  dice: a computer ends with ${s[2000]} / ${s[10000]} / ${s[18000]} chips`); }
// the others
for (let i = 0; i < 2000; i++) { const d = L.slapDeck(rnd); ok(d.filter(c => c.kind === 'jester').length === T.jesters && !d.some((c, k) => k && c.kind === 'jester' && d[k - 1].kind === 'jester'), 'five Jesters, never two in a row'); }
ok(L.chugLeft(0, 0.5) === 1 && L.mugScore(-0.1) === T.spill && L.mugScore(0.05) === 5, 'Chug scores');
// a player who reacts a fifth of a second late: how long do they last on the barrel?
{ const last = []; for (let i = 0; i < 400; i++) { const b = { a: 0, w: 0, t: 0 }, q = []; while (!b.down) { q.push(b.a + b.w * 0.35); const s = q.length > 13 ? q[q.length - 13] : 0; L.barrelStep(b, s > 0.09 ? -1 : s < -0.09 ? 1 : 0, 1 / 60, rnd); } last.push(b.t); } last.sort((a, b) => a - b); note.push(`  barrel: a so-so player lasts ${last[40].toFixed(0)} / ${last[200].toFixed(0)} / ${last[360].toFixed(0)} s; computers ` + [...Array(400)].map(() => L.botBarrel(rnd)).sort((a, b) => a - b).filter((_, i) => i % 180 === 40).map(x => x.toFixed(0)).join(' / '));
  ok(last[200] > 8 && last[200] < 40, 'barrel: a so-so player lasts ' + last[200].toFixed(1)); }
{ const t = [], best = []; for (let i = 0; i < 300; i++) { const y = M.makeLayout(1, rnd), d = M.distances(y.tiles, y.exit.x, y.exit.y), b = L.botRun(rnd, y.tiles, M.TILES.w, y.spawn, y.exit, d, M.TUNE.playerSpeed), e = b.steps[b.steps.length - 1]; ok((e[0] === y.exit.x && e[1] === y.exit.y) || b.secs === T.runMax, 'a computer runner reaches the exit'); t.push(b.secs); best.push(y.toExit / M.TUNE.playerSpeed); } t.sort((a, b) => a - b); best.sort((a, b) => a - b); note.push(`  labyrinth: perfect walk ${best[150].toFixed(0)} s, computers ${t[30].toFixed(0)} / ${t[150].toFixed(0)} / ${t[270].toFixed(0)} s`); }

// whole matches: they end, and last place still has a chance
{ const rounds = [], N = 6000; let back = 0, ups = 0, downs = 0; for (let g = 0; g < N; g++) {
    const st = L.newMatch(rnd); let half = null;
    while (!L.winners(st).length && st.round < 60) {
      st.round++;
      const it = L.playItems(st, L.seats.map(i => L.botPlay(st, i, rnd)), rnd);
      L.seats.forEach(i => { const m = L.turn(st, i, L.roll(it.fx[i], rnd).total); if (m.link) m.link.up ? ups++ : downs++; });
      ok(st.pos.every(p => p >= 0) && st.hands.every(h => h.length <= T.hold), 'positions and hands stay legal');
      if (L.winners(st).length) break;
      const h = L.readHand(st.pos.map(p => st.suits[p] || 'H'), rnd), game = L.nextGame(st, h.suit || L.pick(rnd, L.SUITS), rnd);
      const j = L.judge(h, L.seats.map(() => rnd()), L.GAMES[game].how);
      j.win.forEach(i => L.give(st, i, L.botChoose(rnd, [0, 1, 2].map(() => L.pick(rnd, L.ITEM_IDS))))); j.buddy.forEach(i => L.give(st, i, L.pick(rnd, L.ITEM_IDS)));
      L.give(st, L.lastPlace(st, rnd), L.pick(rnd, L.ATTACKS));
      if (st.round === 5) half = L.standing(st)[3];
    }
    ok(L.winners(st).length > 0, 'a match must end'); rounds.push(st.round); if (L.winners(st).includes(half)) back++; }
  rounds.sort((a, b) => a - b); note.push(`  match: ${rounds[N * .1]} / ${rounds[N / 2]} / ${rounds[N * .9]} rounds; last after round 5 still wins ${(back / N * 100).toFixed(0)}%; ${(ups / N).toFixed(1)} ladders and ${(downs / N).toFixed(1)} slides a match`); }

console.log(note.join('\n'));
if (problems.length) { console.log(problems.map(p => '  PROBLEM ' + p).join('\n')); console.log(`Motley Stumble: ${problems.length} problems in ${checks} checks`); process.exit(1); }
console.log(`Motley Stumble: all ${checks} checks passed`);
