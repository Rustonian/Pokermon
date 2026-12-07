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

// 3. how good are the rivals? Each one should clearly out-score the one below, and the Goblin must stay as he was on Dec 6.
function game(rnd, who) { let s = 0; for (let i = 0; i < T.darts * T.rounds; i++) s += L.cpuThrow(rnd, who).points; return s; }
function avg(who, seed) { const rnd = seeded(seed); let s = 0; const N = 20000; for (let i = 0; i < N; i++) s += game(rnd, who); return s / N; }
function beats(a, b, seed) { const rnd = seeded(seed); let w = 0, d = 0; const N = 20000; for (let i = 0; i < N; i++) { const x = game(rnd, a), y = game(rnd, b); if (x > y) w++; else if (x === y) d++; } return 100 * (w + d / 2) / N; }
const [idiot, goblin, stranger] = L.RIVALS, sharp = { sd: 0.04, wild: 0 };
ok(goblin.id === 'goblin' && goblin.sd === 0.1 && !goblin.wild, 'the Goblin is the yardstick: his numbers should not change');
ok(L.RIVALS.every((r, i) => r.level === i + 1 && r.name && r.says && /^#[0-9a-f]{6}$/.test(r.color)), 'a rival is missing a name, a line, a level or a color');
const av = L.RIVALS.map((r, i) => avg(r, 11 + i));
ok(av[0] < av[1] - 60, 'the Village Idiot should be much easier than the Goblin');
ok(av[2] > av[1] + 8 && av[2] < av[1] + 40, 'the Cloaked Stranger should be slightly better than the Goblin, not far better');
ok(av[1] > 270 && av[1] < 300, 'the Goblin averages ' + av[1].toFixed(0) + ', he has drifted');
L.RIVALS.forEach((r, i) => console.log(`${r.name}: averages ${av[i].toFixed(0)} over ${T.darts * T.rounds} darts; a sharp player beats them ${beats(sharp, r, 30 + i).toFixed(0)}% of games`));
console.log(`Cloaked Stranger beats Goblin ${beats(stranger, goblin, 40).toFixed(0)}%; Goblin beats Village Idiot ${beats(goblin, idiot, 41).toFixed(0)}%`);

// 4. the pixel art: every picture is 16 x 16, uses only its own colors, and every rival has one
{ const A = require('./art.js');
  L.RIVALS.forEach(r => ok(!!A.SPRITES[r.id], r.name + ' has no picture'));
  for (const [n, s] of Object.entries(A.SPRITES)) { ok(s.rows.length === 16 && s.rows.every(r => r.length === 16), n + ' is not 16 x 16'); ok(s.rows.every(r => [...r].every(ch => ch === '.' || s.pal[ch])), n + ' uses a color it does not have'); } }

if (problems.length) { console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 30).join('\n')); process.exit(1); }
console.log('darts: all ' + checks + ' checks passed');
