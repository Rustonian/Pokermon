// Tavern darts checks. Run before a merge:  node tavern/darts/tests.js
// Checks the scoring, the luck circle and how strong the computer is. It does not open a browser.
// Nothing here is loaded by the site.
'use strict';
const L = require('./logic.js'), T = L.TUNE;
let checks = 0; const problems = [];
const ok = (c, msg) => { checks++; if (!c) problems.push(msg); };
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 1. scoring
ok(L.ORDER.length === 20 && new Set(L.ORDER).size === 20 && L.ORDER.reduce((a, b) => a + b, 0) === 210, 'the board should have the numbers 1 to 20 once each');
ok(L.score(0, 0).points === 50, 'dead center is 50');
ok(L.score(0.12, 0).points === 25, 'outer bull is 25');
ok(L.score(0, -0.3).points === 20, 'straight up is 20');
ok(L.score(0, 0.3).points === 3, 'straight down is 3');
ok(L.score(0.3, 0).points === 6, 'straight right is 6');
ok(L.score(-0.3, 0).points === 11, 'straight left is 11');
ok(L.score(0, -0.58).points === 60, 'triple 20 is 60');
ok(L.score(0, -0.95).points === 40, 'double 20 is 40');
ok(L.score(0, -1.01).points === 0 && L.score(2, 2).points === 0, 'outside the double ring is a miss');
for (const n of L.ORDER) for (const [r, m] of [[0.3, 1], [0.585, 3], [0.75, 1], [0.94, 2]]) { const p = L.spot(n, r), s = L.score(p.x, p.y); ok(s.num === n && s.points === n * m, `spot(${n}, ${r}) scored ${s.points}`); }
// just either side of the line between 20 and 1 (9 degrees clockwise from the top)
{ const a = 9 * Math.PI / 180, at = d => L.score(0.3 * Math.sin(a + d), -0.3 * Math.cos(a + d)).num; ok(at(-0.01) === 20 && at(0.01) === 1, 'the line between 20 and 1 is in the wrong place'); }

// 2. the timing line and the luck circle
for (let i = 0; i < 2000; i++) { const v = L.swing(i / 2000, i * 0.013, T.periodH); ok(v >= -1 && v <= 1, 'the line left its box'); }
ok(Math.abs(L.swing(0.25, 0, 1)) < 1e-9 && Math.abs(L.swing(0, 0, 1) - 1) < 1e-9 && Math.abs(L.swing(0.5, 0, 1) + 1) < 1e-9, 'swing is off');
{ const rnd = seeded(7); let far = 0, sum = 0; for (let i = 0; i < 20000; i++) { const p = L.land(0.2, -0.3, rnd), d = Math.hypot(p.x - 0.2, p.y + 0.3); if (d > T.luck + 1e-9) far++; sum += d; }
  ok(far === 0, 'a dart landed outside the luck circle'); ok(Math.abs(sum / 20000 - T.luck * 2 / 3) < 0.003, 'darts are not spread evenly inside the luck circle'); }
{ const rnd = seeded(3); for (let i = 0; i < 5000; i++) { const w = L.cpuTap(rnd(), T.periodH, rnd); ok(w >= 0.15 && w < 3, 'the computer waited ' + w + ' seconds'); } }

// 3. how good is the computer? and a stand-in for a person with steady hands (taps within about 1/25 of a second)
function game(rnd, sd) { let s = 0; for (let i = 0; i < T.darts * T.rounds; i++) s += L.cpuThrow(rnd, sd).points; return s; }
function avg(sd, seed) { const rnd = seeded(seed); let s = 0; const N = 20000; for (let i = 0; i < N; i++) s += game(rnd, sd); return s / N; }
const cpu = avg(T.cpuSd, 11), sharp = avg(0.04, 12), loose = avg(0.13, 13);
ok(cpu > 150 && cpu < 330, 'the computer averages ' + cpu.toFixed(0) + ' a game, outside the fair range');
ok(sharp > cpu && cpu > loose, 'better timing should score more');
{ const rnd = seeded(21); let w = 0, N = 20000; for (let i = 0; i < N; i++) { const a = game(rnd, 0.04), b = game(rnd, T.cpuSd); if (a > b) w++; } console.log('sharp player beats the computer ' + (100 * w / N).toFixed(0) + '% of games'); }
console.log(`average game (${T.darts * T.rounds} darts): computer ${cpu.toFixed(0)}, sharp player ${sharp.toFixed(0)}, loose player ${loose.toFixed(0)}`);

if (problems.length) { console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 30).join('\n')); process.exit(1); }
console.log('darts: all ' + checks + ' checks passed');
