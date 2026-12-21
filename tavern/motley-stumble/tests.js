// Motley Stumble checks. Run before a merge:  node tavern/motley-stumble/tests.js
// Checks the board, the items, the hands, the prizes and the rules of the eight mini games. It does not open a browser.
'use strict';
const L = require('./logic.js'), T = L.TUNE;
const fs = require('fs'), path = require('path');
let checks = 0; const problems = [], note = [];
const ok = (c, m) => { checks++; if (!c && problems.length < 40) problems.push(m); };
const near = (a, b, e, m) => ok(Math.abs(a - b) <= e, `${m}: ${a.toFixed(3)}, expected about ${b}`);
const rnd = L.seeded(52);

// art: every icon named in the rules is in the repo
for (const x of [...L.CHARS, ...Object.values(L.ITEMS), ...Object.values(L.GAMES)]) ok(fs.existsSync(path.join(__dirname, '../../emoji', x.art + '.webp')), `no icon for ${x.name}`);
ok(L.CHARS.length === 12 && !L.CHARS.some(c => /Idiot/.test(c.name)), 'twelve characters, and the Village Idiot is not one');

// the board: 52 different cards, two shops of each suit, special spaces clear of each other and of the shops
for (let i = 0; i < 300; i++) {
  const st = L.newMatch(rnd), cards = st.board.filter(b => b && b.card).map(b => b.card.r + b.card.s);
  ok(st.board.length === 61 && cards.length === 52 && new Set(cards).size === 52, 'every card of the deck once');
  L.SUITS.forEach(s => ok(st.board.filter(b => b && b.shop === s).length === 2, 'two shops of each suit'));
}
{ const at = L.LINKS.flatMap(l => [l.from, l.to]); ok(new Set(at).size === 12 && !at.some(x => L.SHOPS[x]), 'special spaces do not share a space with each other or a shop'); ok(L.LINKS.filter(l => l.to > l.from).length === 3, 'three up, three down');
  const sold = L.SUITS.flatMap(s => L.SUIT[s].sells); ok(sold.length === L.ITEM_IDS.length && new Set(sold).size === sold.length, 'every item is sold in exactly one shop'); }

// moving
const mk = (pos, hands) => { const st = L.newMatch(rnd); st.pos = pos.slice(); st.hands = [0, 1, 2, 3].map(i => ((hands || [])[i] || []).slice()); return st; };
{ let st = mk([5, 8, 7, 6]); let m = L.arrive(st, 0, 3); ok(st.pos.join() === '8,5,7,6' && m.bumped.who === 1 && m.bumped.to === 5, 'knocked back to the closest empty space, here the one just left: ' + st.pos);
  st = mk([4, 3, 2, 1]); L.arrive(st, 3, 1); ok(st.pos.join() === '4,3,1,2', 'knocked back past nobody'); st = mk([0, 1, 9, 9]); L.arrive(st, 0, 1); ok(st.pos[1] === 0, 'knocked all the way back to the tavern');
  st = mk([0, 10, 20, 30]); m = L.arrive(st, 0, 5); ok(m.link.kind === 'ladder' && L.follow(st, 0, m.link).moved && st.pos[0] === 16, 'the ladder');
  st = mk([0, 34, 1, 2]); m = L.arrive(st, 0, 21); ok(m.link.kind === 'woods', 'the woods'); let f = L.follow(st, 0, m.link, 6); ok(st.pos[0] === 34 && !st.skip[0] && f.bumped.who === 1 && st.pos[1] === 33, 'through the woods, knocking someone back at the other end');
  st = mk([21, 1, 2, 3]); L.follow(st, 0, L.LINKS[1], 4); ok(st.pos[0] === 34 && st.skip[0], 'worn out'); st = mk([21, 1, 2, 3]); L.follow(st, 0, L.LINKS[1], 2); ok(st.pos[0] === 21 && st.skip[0], 'wolves');
  st = mk([58, 1, 2, 3]); ok(L.arrive(st, 0, 5).home && L.winners(st).join() === '0', 'home without an exact roll');
  st = mk([2, 7, 5, 30]); st.traps = [{ at: 8, by: 3 }]; m = L.arrive(st, 0, 6); ok(m.trap && st.pos[0] === 4 && !st.traps.length && !m.link, 'Booby Trap: back 3, past anyone standing there: ' + st.pos); }

// sets for items
const C = t => t.split(' ').map(x => x === '*' ? { r: 0, s: 'J' } : ({ r: '23456789TJQKA'.indexOf(x[0]) + 2, s: x[1] }));
for (const [t, name] of [['5C 5H', 'Pair'], ['5C 6H 7D', 'Straight'], ['AC 2H 3D', 'Straight'], ['QC KH AD', 'Straight'], ['KC AH 2D', null], ['5C 9C JC', 'Flush'], ['5C 6C 7C', 'Straight flush'], ['5C 6H 5D 7S', 'Straight'], ['5C 9H', null]]) { const f = L.findSet(C(t)); ok((f && f.name) === name || (!f && !name), `${t} should be ${name}, got ${f && f.name}`); }
{ const st = mk([1, 2, 3, 4]); st.cards[0] = C('5C 9H'); const s = L.collect(st, 0, C('5D'), rnd); ok(s.length === 1 && L.ITEMS[s[0].item] && st.cards[0].length === 1, 'a pair is traded at once for an item');
  ok(L.give(st, 0, 'double') && st.hands[0].join() === 'double', 'an item goes in'); st.hands[0] = ['trap', 'trap', 'swamp']; ok(!L.give(st, 0, 'auto8') && st.hands[0].length === 3, 'three items at most');
  ok(L.keep(st, 0, 'auto8', 'trap') && st.hands[0].join() === 'trap,swamp,auto8', 'drop one to keep the new one'); ok(!L.keep(st, 0, 'jdice', 'jdice') && st.hands[0].length === 3, 'or let the new one go'); ok(L.botDrop(st, 0, 'treb') === 'trap', 'computers drop the weakest');
  ok(L.SUIT.C.sells.includes(L.botShop(st, 0, 'C', rnd)), 'a shop gives its own items'); }

// teams and prizes
{ const st = mk([1, 2, 3, 4]), set = s => { [...s].forEach((x, i) => { st.board[i + 1] = { card: { r: 5, s: x } }; }); return L.teams(st); };
  ok(JSON.stringify(set('DCHS')) === '[[0,2],[1,3]]' && !set('DDHS') && !set('CCSS'), 'two red and two black make teams'); let n = 0; for (const a of 'CSDH') for (const b of 'CSDH') for (const c of 'CSDH') for (const d of 'CSDH') if (set(a + b + c + d)) n++; ok(n === 96, 'team rounds are 3 in 8');
  ok(L.judge(null, [9, 4, 4, 1], 'sum').bonus.join() === '4,2,2,0' && L.judge(null, [1, 2, 3, 4], 'sum').bonus.join() === '0,1,2,4' && L.judge(null, [5, 5, 1, 0], 'sum').bonus.join() === '4,4,1,0', 'everyone for themselves: 4, 2, 1, 0 and ties share');
  ok(L.judge([[0, 1], [2, 3]], [5, 1, 4, 4], 'sum').bonus.join() === '0,0,3,3' && L.judge([[0, 1], [2, 3]], [5, 1, 4, 4], 'best').bonus.join() === '3,3,0,0', 'both winners get 3'); }

// items
{ let st = mk([5, 10, 15, 20], [['siren']]); L.playItems(st, [{ id: 'siren', target: 3 }, null, null, null], rnd); ok(st.pos[3] === 16 && !st.hands[0].length, 'Siren pulls back 4 and is used up');
  st = mk([5, 10, 15, 19], [['siren']]); L.playItems(st, [{ id: 'siren', target: 3 }, null, null, null], rnd); ok(st.pos[3] === 14, 'pulled onto someone: the next empty space');
  st = mk([5, 10, 15, 20], [['shape']]); L.playItems(st, [{ id: 'shape', target: 2 }, null, null, null], rnd); ok(st.pos.join() === '15,10,5,20', 'Shapeshifter swaps');
  st = mk([5, 10, 15, 20], [['siren'], ['shield']]); L.playItems(st, [{ id: 'siren', target: 1 }, { id: 'shield' }, null, null], rnd); ok(st.pos[0] === 1 && st.pos[1] === 10 && !st.shield[1], 'Mirror Shield sends it back and is gone');
  st = mk([5, 10, 11, 20], [['treb']]); L.playItems(st, [{ id: 'treb', target: 1 }, null, null, null], rnd); ok(st.pos.join() === '5,7,8,20', 'Trebuchet hits the space and the ones beside it');
  st = mk([5, 6, 11, 20], [['pick'], ['auto8']]); L.playItems(st, [{ id: 'pick', target: 1 }, null, null, null], rnd); ok(st.hands[0].join() === 'auto8' && !st.hands[1].length, 'Pickpocket steals');
  st = mk([5, 6, 11, 20], [['siren'], ['siren']]); L.playItems(st, [{ id: 'siren', target: 3 }, { id: 'siren', target: 3 }, null, null], rnd); ok(st.pos[3] === 16, 'nobody is hit twice in a round');
  ok(L.roll({ power: 'auto8' }, rnd).total === 8 && L.roll({ power: 'auto8' }, rnd, 4).total === 12 && L.roll({ power: 'custom', n: 4, swamp: true }, rnd, 3).total === 5, 'fixed rolls and the bonus'); }
const avg = f => { let t = 0; for (let i = 0; i < 40000; i++) t += L.roll(f, rnd).total; return t / 40000; };
near(avg({}), 3.5, 0.05, 'a plain roll'); near(avg({ power: 'double' }), 7, 0.06, 'Double Dice'); near(avg({ power: 'mulligan' }), 4.47, 0.05, 'Mulligan'); near(avg({ power: 'rage' }), 6.5, 0.05, 'Rage'); near(avg({ jdice: true }), 13 / 6, 0.05, "Jester's Dice"); near(avg({ swamp: true }), 2, 0.05, 'Swamp Ale');

// cards
for (const [t, name] of [['AC KC QC JC TC', 'Straight flush'], ['AC AS AD AH 2C', 'Four of a kind'], ['AC AS AD AH *', 'Five of a kind'], ['2C 2S 3D 3H *', 'Full house'], ['2C 5C 9C KC *', 'Flush'], ['AC 2S 3D 4H 5C', 'Straight'], ['9C TS JD * KC', 'Straight'], ['9C 9S JD 2H KC', 'A pair'], ['9C 9S JD JH KC', 'Two pair'], ['2C 5S 9D KH *', 'A pair'], ['2C 5S 9D KH JC', 'High card'], ['2C 3C 4C 5C 6C KH', 'Straight flush']]) ok(L.HANDS[L.bestHand(C(t)).cat] === name, `${t} should be ${name}, got ${L.bestHand(C(t)).name}`);
ok(L.bestHand(C('AC AS 2D 3H 4C')).v > L.bestHand(C('KC KS QD JH TC')).v, 'Aces beat Kings');
for (let i = 0; i < 3000; i++) {
  const d = L.shuffle(rnd, L.deck(true)), h = L.seats.map(() => d.splice(0, 5)), who = L.seats.map(k => rnd() < .3 ? null : (k + 1 + L.int(rnd, 3)) % 4);
  const s = L.stealAll(h, who, d, rnd), all = s.hands.flat().concat(d).map(c => c.r + c.s);
  ok(all.length === 53 && new Set(all).size === 53, 'no card lost or doubled in the steal'); ok(s.hands.every(x => x.length === 5 || x.length === 6), 'five or six cards after the steal');
  who.forEach((w, k) => { if (w === null) ok(!s.took[k], 'keeping takes nothing'); }); ok(s.hands.every(x => x.length >= 5), 'everyone ends with five or more');
}
ok(L.best7(C('AC AS 2D 3H 4C AD AH')).name === 'Four Aces' && L.best7(C('2C 5C 9C KC 3D 4H TC')).name === 'Flush, King high' && L.botThrow(C('AC 2D AS')) === 1, "Potluck Hold'em hands");
{ const C2 = x => x.split(' ').map(y => ({ r: '23456789TJQKA'.indexOf(y[0]) + 2, s: y[1] })), b = (h, p) => L.best7(C2(h).concat(C2(p)));
  ok(b('9D 3H', '5C 6D 7H 8S 2C').v > b('4D 3H', '5C 6D 7H 8S 2C').v && b('9D 3H', '5C 6D 7H 8S 2C').name === 'Straight, 9 high', 'a higher straight beats a lower one');
  ok(b('TC 9C', '5C 6D 7H 8S 2C').v > b('9D 3H', '5C 6D 7H 8S 2C').v, 'a ten high straight beats a nine high');
  ok(b('AH 4H', '2H 7H 9H JD 3C').v > b('KH 5H', '2H 7H 9H JD 3C').v && b('AH 4H', '2H 7H 9H JD 3C').name === 'Flush, Ace high', 'a higher flush beats a lower one');
  ok(b('5H 4C', '2H 7H 9H JH 3H').v > b('QC QS', '2H 7H 9H JH 3H').v, 'a flush in your hand beats the flush on the table');
  ok(b('AC AD', '6S 6H 2C 9D JS').name === 'Two pair, Aces and Sixes' && b('AS 2D', '3C 4D 5H KS QS').name === 'Straight, 5 high', 'hand names'); }
ok(L.golfScore([9, 9, 0, 0]) === -4 && L.golfScore([9, 9, 9, 2]) === 8 && L.golfScore([5, 5, 7, 7]) === 0, 'Tavern Golf scores');
{ const sc = []; for (let g = 0; g < 4000; g++) { const d = L.golfDeck(rnd), h = d.splice(0, 4), k = [true, true, false, false]; for (let t = 0; t < T.golfTurns; t++) { const c = d.pop(), i = L.botGolf(h, k, c, rnd); if (i >= 0) { h[i] = c; k[i] = true; } } sc.push(L.golfScore(h)); } sc.sort((a, b) => a - b); note.push(`  golf: computers score ${sc[400]} / ${sc[2000]} / ${sc[3600]}`); }
{ const sc = []; for (let g = 0; g < 4000; g++) { const nerve = 8 + rnd() * 11; let p = 0; for (let r = 0; r < T.goblinMax && L.botGreed(rnd, p, nerve, 0); r++) { const d = 1 + L.int(rnd, 6); if (d === 1) { p = 0; break; } p += d; } sc.push(p); } note.push(`  goblin: computers bust ${(sc.filter(x => !x).length / 40).toFixed(0)}%, average ${(L.sum(sc) / 4000).toFixed(1)}`); }
ok(L.count21(C('AC AS 9D')) === 21 && L.count21(C('KC QS 5D')) === 25 && L.pay21(4, C('AC KS'), C('9C 9S')) === 10 && L.pay21(4, C('KC QS'), C('TC QD')) === 4, 'Twenty-One counts and pays');

// Three Rolls: what each spot gives back
{ L.BETS.forEach(b => { let n = 0; for (let x = 1; x < 7; x++) for (let y = 1; y < 7; y++) if (L.hits(b, [x, y])) n++; const back = 3 * n / 36 * b.pays; ok(back >= 1.24 && back <= 1.34, `${b.id} gives back ${back}`); });
  const b = L.BETS.map(x => x.id === 'n6' ? 4 : x.id === 'h6' ? 6 : 0); ok(L.settle(b, [[3, 3], [2, 4], [3, 4]]) === 12 + 90 + 12, 'a hard 6 pays the 6 and the hard way, an easy 6 only the 6, a 7 nothing');
  const s = []; for (let i = 0; i < 20000; i++) { const x = L.botDice(rnd); ok(L.sum(x) === T.chips, 'computers bet all ten'); s.push(L.settle(x, [0, 1, 2].map(() => [1 + L.int(rnd, 6), 1 + L.int(rnd, 6)]))); } s.sort((a, b) => a - b); note.push(`  dice: a computer ends with ${s[2000]} / ${s[10000]} / ${s[18000]} chips`); }
// whole matches
{ const N = 5000, rounds = [], k = { knocks: 0, shops: 0, got: 0, lost: 0, sets: 0, links: 0, wolves: 0, teams: 0, games: 0, late: 0 }, take = (st, i, id) => { k.got++; if (!L.give(st, i, id)) { k.lost++; L.keep(st, i, id, L.botDrop(st, i, id)); } };
  for (let g = 0; g < N; g++) { const st = L.newMatch(rnd); let half = null;
    while (!L.winners(st).length && st.round < 80) { st.round++;
      const it = L.playItems(st, L.seats.map(i => L.botPlay(st, i, rnd)), rnd);
      for (const i of L.seats) { if (st.skip[i]) { st.skip[i] = false; continue; }
        const a = L.arrive(st, i, L.roll(it.fx[i], rnd, st.bonus[i]).total); st.bonus[i] = 0; if (a.home) continue; if (a.bumped) k.knocks++;
        if (a.link && (a.link.kind !== 'woods' || L.botWoods(st, i, rnd))) { const f = L.follow(st, i, a.link, 1 + L.int(rnd, 6)); k.links++; if (!f.moved) k.wolves++; if (f.bumped) k.knocks++; }
        const h = L.here(st, i); if (!a.trap && h && h.card) { const s = L.collect(st, i, [h.card], rnd); k.sets += s.length; s.forEach(x => take(st, i, x.item)); } if (it.fx[i].power === 'sleeve') L.collect(st, i, [0, 1].map(() => L.pick(rnd, L.deck())), rnd).forEach(x => take(st, i, x.item));
        if (!a.trap && h && h.shop) { k.shops++; take(st, i, L.botShop(st, i, h.shop, rnd)); }
        const on = st.pos.filter(p => p > 0 && p < st.home); ok(new Set(on).size === on.length, 'one player to a space: ' + st.pos); ok(st.pos.every(p => p >= 0) && st.hands.every(h => h.length <= T.hold), 'legal state'); }
      if (L.winners(st).length) break; const t = L.teams(st); k.games++; if (t) k.teams++; const p = L.spin(st, rnd); L.judge(t, L.seats.map(() => rnd()), L.GAMES[p].how).bonus.forEach((b, i) => { st.bonus[i] += b; }); if (st.round === 6) half = L.standing(st)[3]; }
    ok(L.winners(st).length > 0, 'a match must end'); rounds.push(st.round); if (L.winners(st).includes(half)) k.late++; }
  rounds.sort((a, b) => a - b); const per = x => (x / N / 4).toFixed(1); note.push(`  match: ${rounds[N * .1]} / ${rounds[N / 2]} / ${rounds[N * .9]} rounds. A player: ${per(k.sets)} sets, ${per(k.shops)} shop visits, ${per(k.got)} items won, ${per(k.lost)} dropped for full pockets`);
  note.push(`  a match: ${(k.knocks / N).toFixed(1)} knock-backs, ${(k.links / N).toFixed(1)} special spaces, ${(k.wolves / N).toFixed(2)} wolf attacks; teams in ${(k.teams / k.games * 100).toFixed(0)}% of games; last after round 6 still wins ${(k.late / N * 100).toFixed(0)}%`); }

console.log(note.join('\n'));
if (problems.length) { console.log(problems.map(p => '  PROBLEM ' + p).join('\n')); console.log(`Motley Stumble: ${problems.length} problems in ${checks} checks`); process.exit(1); }
console.log(`Motley Stumble: all ${checks} checks passed`);
