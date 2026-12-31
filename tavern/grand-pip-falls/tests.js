// Grand Pip Falls rules: node grand-pip-falls/tests.js
const G = require('./logic.js'), { W, H } = G; let n = 0;
const ok = (c, m) => { n++; if (!c) { console.error('FAILED: ' + m); process.exit(1); } };
const S = 'shdc', R = { T: 10, J: 11, Q: 12, K: 13, A: 14 }, C = t => t.split(' ').map((c, i) => c === 'JK' ? { joker: true, id: i } : c === 'BB' ? { barrel: true, id: i } : { r: R[c[0]] || +c[0], s: S.indexOf(c[1]), id: i });
for (const [t, h] of [['2s 5h 9d Jc Ks', 'high'], ['2s 2h 9d Jc Ks', 'pair'], ['2s 2h 9d 9c Ks', 'two'], ['2s 2h 2d Jc Ks', 'three'], ['As 2h 3d 4c 5s', 'straight'], ['Ts Jh Qd Kc As', 'straight'], ['Js Qh Kd Ac 2s', 'high'],
  ['2s 5s 9s Js Ks', 'flush'], ['2s 2h 9d 9c 9s', 'full'], ['9h 2h 9d 9c 9s', 'four'], ['9h 9h 9d 9c 9s', 'four'], ['5h 6h 7h 8h 9h', 'sflush'], ['As 2s 3s 4s 5s', 'sflush'], ['Ts Js Qs Ks As', 'royal'], ['2s 2s 9s 9s Ks', 'flush']]) ok(G.hand(C(t)) === h, t + ' is ' + h + ', got ' + G.hand(C(t)));
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// staged rows
function stage(rows, piece) { // rows from the bottom up; '#' is stone, '.' an empty place
  const s = G.newGame(rng(1)); rows.forEach((t, i) => { const y = H - 1 - i; if (t === '#') { s.grid[y] = C('2s 5h 9d Jc Ks'); s.grid[y].stone = true; s.stones++; } else s.grid[y] = t.split(' ').map((c, k) => c === '.' ? null : C(c)[0]); });
  s.piece = { kind: 'two', turn: 1, x: piece[0], y: 0, cards: C(piece[1]) }; s.events = []; return s;
}
let s = stage(['2s 5h 9d Jc .'], [4, '3h Kd']); G.drop(s); ok(s.stones === 1 && s.score === 0 && s.grid[H - 2][4].r === 3, 'nothing turns to stone, the other card sits on it');
s = stage(['2s 2h 9d Jc .'], [4, '3h Kd']); G.drop(s); ok(s.stones === 0 && s.score === 100 && s.grid[H - 1][4].r === 3, 'a pair clears and the rest comes down');
s = stage(['#', '#', '#', '2s 2h 9d 9c .'], [4, '3h Kd']); G.drop(s); ok(s.stones === 2 && s.score === 300, 'two pair breaks one stone');
s = stage(['#', '#', '#', '2s 2h 9d 9c .'], [4, '3h 9s']); G.drop(s); ok(s.stones === 0 && s.score === 1650, 'a full house breaks every stone');
s = stage(['#', '2s 2h 9d Jc .', '4s 4h 9d Jc .'], [4, '3h Kd']); G.drop(s); ok(s.score === 400 && s.stones === 1, 'two hands in one drop pay double');
s = stage(['2s 2h 9d Jc .'], [4, '3h Kd']); G.turn(s); ok(G.cells(s.piece).every(c => c.x < W), 'turning at the wall shifts over');
// the Joker: wild, but never a royal flush
for (const [t, h] of [['2s 5h 9d Jc JK', 'pair'], ['2s 2h 9d Jc JK', 'three'], ['2s 2h 9d 9c JK', 'full'], ['2s 2h 2d Jc JK', 'four'], ['Ts Js Qs Ks JK', 'sflush'], ['Ts Js Qs JK As', 'sflush'], ['2s 5s 9s Js JK', 'flush'], ['3s 4h 5d 6c JK', 'straight'], ['JK 5h 9d Jc JK', 'three']]) ok(G.hand(C(t)) === h, t + ' is ' + h + ', got ' + G.hand(C(t)));
const one = (s, x, c) => { s.piece = { kind: 'one', turn: 0, x, y: 0, free: true, cards: C(c) }; s.events = []; return s; };
s = one(stage(['2s 5h 9d Jc .'], [0, '3h Kd']), 4, 'JK'); G.drop(s); ok(s.stones === 0 && s.score === 100 && !s.grid[H - 1].some(Boolean), 'a Joker saves a row with nothing: a pair');
s = one(stage(['#', '#', '2s 5h 9d . .'], [0, '3h Kd']), 4, 'BB'); G.drop(s); ok(s.stones === 1 && s.score === 50 && s.broken === 1 && s.grid[H - 2][0].r === 2 && !s.grid[H - 2][4], 'a Barrel breaks the top stone, the cards come down, and it is gone');
s = one(stage(['2s 5h 9d . .'], [0, '3h Kd']), 1, 'BB'); G.drop(s); ok(s.score === 0 && !s.grid[H - 1][1] && s.grid[H - 1][0].r === 2 && s.grid[H - 1][2].r === 9, 'with no stone a Barrel knocks away the card it lands on');
s = one(stage(['2s 5h 9d . .'], [0, '3h Kd']), 4, 'BB'); G.drop(s); ok(s.score === 0 && s.grid[H - 1].filter(Boolean).length === 3, 'a Barrel down an empty column does nothing');
// bots: whatever happens, cards are never lost, never float, and the board never holds a full row
function play(seed, think, pace) {
  const r = rng(seed), s = G.newGame(r); let secs = 0, pieces = 0, was = false; s.jokers = 0;
  while (!s.over && pieces < 3000) {
    if (s.piece.cards[0].joker) s.jokers++; ok(s.piece.kind !== 'one' || !was, 'two extras in a row'); was = s.piece.kind === 'one';
    think(s, r); G.drop(s); pieces++; secs += Math.min(pace, G.TUNE.fall[Math.min(s.level, G.TUNE.fall.length) - 1] * 7 + 0.4);
    for (let x = 0; x < W; x++) { let seen = false; for (let y = 0; y < H; y++) { if (s.grid[y][x]) seen = true; else ok(!seen, 'a hole under a card'); } }
    for (const row of s.grid) ok(row.stone || !row.every(Boolean), 'a full row was left'); s.events = [];
  }
  return { score: s.score, secs, pieces, level: s.level, best: s.best, extras: (s.barrels || 0) + s.jokers };
}
const random = (s, r) => { for (let i = Math.floor(r() * 4); i--;) G.turn(s); const d = r() < 0.5 ? -1 : 1; for (let i = Math.floor(r() * 4); i--;) G.move(s, d); };
// looks at every place: clears are good, stone is bad, and rows on their way to a hand are worth keeping. slip = how often it doesn't bother
const worth = { 1: 0 }; const greedy = slip => (s, r) => {
  if (r() < slip + Math.max(0, s.level - 5) * 0.05) return random(s, r); let best = null;
  for (let t = 0; t < 4; t++) for (let x = -1; x < W; x++) {
    const p = Object.assign({}, s.piece, { turn: t, x }); if (!G.fits(s, p)) continue;
    const land = G.landing(s, p); if (land.some(c => c.y < 0)) { continue; }
    const rows = {}; for (const c of land) (rows[c.y] = rows[c.y] || s.grid[c.y].slice())[c.x] = c.card;
    let v = 0; for (const y in rows) { const cs = rows[y].filter(Boolean), k = {}; cs.forEach(c => { if (!c.joker) k[c.r] = (k[c.r] || 0) + 1; }); const m = Object.values(k).filter(q => q > 1).reduce((a, q) => a + (q - 1) * q, 0);
      if (cs.length === W) { const h = G.hand(cs); v += h === 'high' ? -60 : 30 + G.HANDS[h][2] * Math.min(s.stones, G.HANDS[h][2]) * 20 + G.HANDS[h][1] / 50; } else v += m * 8 + (cs.length > 2 && cs.every(c => c.s === cs[0].s) ? 6 : 0) - (cs.length === 4 && !m ? 12 : 0); v += y * 1.5; }
    if (!best || v > best.v) best = { v, p };
  }
  if (best) s.piece = best.p;
};
for (const [name, think, pace] of [['no idea', random, 2.5], ['beginner', greedy(0.4), 3.5], ['steady', greedy(0.12), 3], ['sharp', greedy(0), 2.5]]) {
  const g = Array.from({ length: 200 }, (_, i) => play(i + 7, think, pace)), avg = k => g.reduce((a, x) => a + x[k], 0) / g.length;
  const sc = g.map(x => x.score).sort((a, b) => a - b); console.log(`  ${name}: median ${sc[100]}, average ${avg('score').toFixed(0)}, top ${sc[199]}, ${avg('secs').toFixed(0)}s, level ${avg('level').toFixed(1)}, one piece in ${(avg('pieces') / avg('extras')).toFixed(0)} an extra, ${(avg('score') / avg('secs')).toFixed(0)} a second, fastest ${Math.max(...g.map(x => x.score / x.secs)).toFixed(0)}`);
}
console.log('ALL GOOD: ' + n + ' Grand Pip Falls checks passed');
