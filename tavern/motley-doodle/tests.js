// Motley Doodle checks. Run before a merge:  node tavern/motley-doodle/tests.js
// Checks the board, the dice, the items, the clues and how guesses are judged. It does not open a browser.
'use strict';
const L = require('./logic.js'), W = require('./words.js'), A = require('./doodles.js'), T = L.TUNE;
const fs = require('fs'), path = require('path');
let checks = 0; const problems = [], note = [];
const ok = (c, m) => { checks++; if (!c && problems.length < 40) problems.push(m); };
const rnd = L.seeded(52), seats = L.seats;

for (const x of [...L.CHARS, ...Object.values(L.ITEMS)]) ok(fs.existsSync(path.join(__dirname, '../../emoji', x.art + '.webp')), `no icon for ${x.name}`);
for (const c of L.CHARS) ok(fs.existsSync(path.join(__dirname, 'art', c.art + '.webp')), `no stand-up for ${c.name}`);

// the board
{ const at = L.LINKS.flatMap(l => [l.from, l.to]); ok(new Set(at).size === 12 && !at.some(x => L.SHOPS[x]), 'special spaces are clear of each other and the shops');
  ok(Object.keys(L.SHOPS).length === 8 && L.SUITS.every(s => Object.values(L.SHOPS).filter(x => x === s).length === 2), 'eight shops, two of each');
  const sold = L.SUITS.flatMap(s => L.SUIT[s].sells); ok(sold.length === L.ITEM_IDS.length && new Set(sold).size === sold.length && sold.every(x => L.ITEMS[x]), 'every item is in exactly one shop'); }

// dice: 1 to 3, each twice
ok(T.faces.join() === '1,1,2,2,3,3', 'the faces');
for (let k = 0; k < 20000; k++) { const n = L.int(rnd, 7), r = L.roll({}, rnd, n); ok(r.dice.length === n && r.dice.every(d => d >= 1 && d <= 3) && r.total === L.sum(r.dice) && r.total <= 18, 'a plain roll'); }
{ const all = [0, 0, 0]; for (let k = 0; k < 60000; k++) all[L.roll({}, rnd, 1).total - 1]++; all.forEach(n => ok(Math.abs(n / 60000 - 1 / 3) < .01, 'each number a third of the time')); }
ok(L.roll({ power: 'auto' }, rnd, 0).total === 12 && L.roll({ power: 'auto', swamp: true }, rnd, 0).total === 6, 'Auto 12');
ok(L.roll({ power: 'double' }, rnd, 6).dice.length === 12, 'Double Dice'); ok(L.roll({ power: 'custom', n: 3 }, rnd, 4).total === 12, 'Custom Dice');
ok(L.roll({ power: 'rage' }, rnd, 0).total === 4, 'Rage Draught with no dice'); for (let k = 0; k < 500; k++) { const r = L.roll({ power: 'mulligan' }, rnd, 5); ok(r.total === Math.max(...r.tries.map(L.sum)), 'Mulligan keeps the better roll'); ok(L.roll({ jdice: true }, rnd, 6).dice.every(d => d === 1 || d === 3), "Jester's Dice"); }

// doodles to dice
{ const all = seats.map(i => seats.map(j => i !== j)), none = seats.map(() => seats.map(() => false)); ok(L.earn(all).join() === '6,6,6,6' && L.earn(none).join() === '0,0,0,0', 'six dice at most, none at least');
  const one = seats.map(() => seats.map(() => false)); one[2][0] = true; ok(L.earn(one).join() === '1,0,1,0', 'one right guess: a dice for the guesser and one for the artist'); }

// turn order
for (let k = 0; k < 3000; k++) { const r = L.rollOrder(rnd), f = r.rounds[0]; ok(r.order.slice().sort().join() === '0,1,2,3', 'everyone is in the order once'); ok(f.dice[f.who.indexOf(r.order[0])] === Math.max(...f.dice), 'the highest goes first'); for (let i = 1; i < 4; i++) ok(f.dice[r.order[i - 1]] >= f.dice[r.order[i]], 'highest to lowest'); }

// moving and items
const mk = (pos, hands) => { const st = L.newMatch(rnd); st.pos = pos.slice(); st.hands = seats.map(i => ((hands || [])[i] || []).slice()); return st; };
ok(L.newMatch(rnd).hands.every(h => h.length === 1 && L.ITEMS[h[0]]), 'everyone starts with one item');
{ let st = mk([7, 10, 9, 8]), m = L.arrive(st, 0, 3); ok(st.pos.join() === '10,7,9,8' && m.bumped.who === 1, 'knocked back to the closest empty space');
  st = mk([3, 10, 20, 30]); m = L.arrive(st, 0, 3); ok(m.shop === 'S', 'landing on a shop'); m = L.arrive(st, 0, 10); ok(st.pos[0] === 16 && !m.shop, 'passing a shop gives nothing');
  st = mk([0, 10, 20, 30]); m = L.arrive(st, 0, 5); ok(m.link.kind === 'ladder', 'the ladder'); L.follow(st, 0, m.link); ok(st.pos[0] === 16, 'up it');
  st = mk([5, 1, 2, 3]); m = L.arrive(st, 0, 0); ok(!m.link && !m.shop && !m.bumped, 'no move sets nothing off');
  st = mk([58, 1, 2, 3]); m = L.arrive(st, 0, 18); ok(m.home && st.pos[0] === 61 && L.winner(st) === 0, 'home without an exact roll');
  st = mk([2, 7, 4, 30]); st.traps = [{ at: 8, by: 3 }]; m = L.arrive(st, 0, 6); ok(m.trap && st.pos[0] === 3 && !st.traps.length, 'Booby Trap: back 4, past anyone standing there: ' + st.pos);
  st = mk([5, 9, 12, 20], [['cut'], ['siren'], ['shield'], []]); let r = L.playItems(st, [{ id: 'cut', order: [3, 0, 2, 1] }, { id: 'siren', target: 2 }, { id: 'shield' }, null], rnd); ok(st.order.join() === '3,0,2,1', 'Cut in Line'); ok(st.pos[1] === 3 && st.pos[2] === 12, 'the shield bounces the song: ' + st.pos); ok(st.hands.every(h => !h.length), 'played items are gone'); ok(r.events.length === 3, 'three things happen');
  st = mk([5, 9, 12, 20], [['trap', 'trap', 'trap']]); ok(!L.give(st, 0, 'rage') && L.keep(st, 0, 'rage', 'trap') && st.hands[0].length === 3, 'three items at most'); }

// the clues
ok(W.CLUES.length > 200, 'plenty of clues'); { const first = W.CLUES.map(c => c[0]); ok(new Set(first).size === first.length, 'no clue twice'); }
for (const n of A.names) ok(W.find(n) >= 0 && A.D[n].every(d => /^M/.test(d)), `the ready made doodle "${n}" is a clue`);
W.CLUES.forEach((c, k) => { for (const a of c) { ok(W.match(k, a) && W.match(k, a.toUpperCase() + '!') && W.match(k, 'the ' + a) && W.match(k, a.replace(/ /g, '')), `"${a}" is right for ${c[0]}`); }
  if (!/s$/.test(c[0])) ok(W.match(k, c[0] + 's'), `the plural of ${c[0]}`);
  W.CLUES.forEach((d, j) => { if (j !== k) d.forEach(a => ok(c.includes(a) || !W.match(k, a), `"${a}" should not be right for ${c[0]}`)); });
  // any one letter left out of a longer word still passes
  if (c[0].length > 6) for (let i = 1; i < c[0].length; i++) { const g = c[0].slice(0, i) + c[0].slice(i + 1); ok(W.match(k, g) || W.OTHERS.has(g.replace(/ /g, '')), `"${g}" for ${c[0]}`); } });
for (const [a, g, want] of [['cat', 'car', 0], ['cat', 'kat', 1], ['cat', 'hat', 0], ['cat', '', 0], ['cat', '  ', 0], ['cat', '???', 0], ['tree', 'three', 0], ['crown', 'clown', 0], ['mouse', 'moose', 0], ['house', 'horse', 0], ['dog', 'hot dog', 0], ['fish', 'jellyfish', 0], ['sun', 'sun flower', 0], ['king', 'ring', 0], ['boat', 'boot', 0], ['castle', 'big old castle', 1], ['castle', 'casel', 1], ['castle', 'cat dog house castle car tree', 0],
  ['giraffe', 'jiraf', 1], ['elephant', 'elefant', 1], ['octopus', 'octapuss', 1], ['trebuchet', 'trebushay', 1], ['trebuchet', 'catipult', 1], ['bicycle', 'bycicle', 1], ['umbrella', 'umbrela', 1], ['treasure chest', 'tresure chst', 1], ['cherry', 'cherries', 1], ['computer', 'labtop', 1]]) ok(W.match(W.find(a), g) === !!want, `"${g}" for ${a} should be ${want ? 'right' : 'wrong'}`);

// whole matches by computer players
{ const N = 12000, won = [0, 0, 0, 0], turns = [], shops = []; let zero = 0, moves = 0;
  for (let g = 0; g < N; g++) {
    const st = L.newMatch(rnd); st.order = L.rollOrder(rnd).order; const first = st.order.slice(); let got = 0, done = null;
    while (done === null && st.turn < 80) {
      st.turn++; const right = seats.map(i => seats.map(j => i !== j && rnd() < T.botGuess)), dice = L.earn(right), { fx } = L.playItems(st, seats.map(i => L.botPlay(st, i, rnd)), rnd); ok(st.order.slice().sort().join() === '0,1,2,3', 'the order stays whole');
      for (const i of st.order.slice()) { if (st.skip[i]) { st.skip[i] = false; continue; } if (fx[i].power === 'custom') fx[i].n = L.botCustom(st, i, dice[i]); const r = L.roll(fx[i], rnd, dice[i]); moves++; if (!r.total) { zero++; continue; } const m = L.arrive(st, i, r.total); if (m.home) { done = i; break; }
        if (m.link && (m.link.kind !== 'woods' || L.botWoods(st, i, rnd))) L.follow(st, i, m.link, 1 + L.int(rnd, 6)); if (m.shop) { got++; const id = L.botShop(m.shop, rnd); if (!L.give(st, i, id)) L.keep(st, i, id, L.botDrop(st, i, id)); }
        const on = st.pos.filter(p => p > 0); ok(new Set(on).size === on.length && st.pos.every(p => p >= 0 && p < st.home), 'one player to a space: ' + st.pos); ok(st.hands.every(h => h.length <= T.hold), 'pockets'); }
    }
    ok(done !== null, 'every match ends'); won[first.indexOf(done)]++; turns.push(st.turn); shops.push(got / 4);
  }
  turns.sort((a, b) => a - b); const q = p => turns[Math.floor(N * p)]; ok(q(.5) >= 5 && q(.5) <= 11, 'a match is a sensible length: ' + q(.5));
  note.push(`turns: ${q(.1)} to ${q(.9)}, ${q(.5)} in the middle`, `wins by starting place: ${won.map(w => Math.round(w / N * 100) + '%').join(', ')}`, `shop visits a player: ${(L.sum(shops) / N).toFixed(1)}`, `no dice: ${(zero / moves * 100).toFixed(1)}% of moves`); }

console.log(note.join('\n')); console.log(problems.length ? 'PROBLEMS\n' + problems.join('\n') : `All ${checks.toLocaleString()} checks passed`); process.exit(problems.length ? 1 : 0);
