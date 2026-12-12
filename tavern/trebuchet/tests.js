// Tavern trebuchet checks. Run before a merge:  node tavern/trebuchet/tests.js
// Checks the lever, firing, reloading, the blast, waves, lives and game over. It does not open a browser.
// Nothing here is loaded by the site.
'use strict';
const L = require('./logic.js'), T = L.TUNE, F = L.FIELD;
let checks = 0; const problems = [];
const ok = (c, msg) => { checks++; if (!c) problems.push(msg); };
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const run = (s, secs, input, rnd, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) L.step(s, dt, input, rnd); return s; };

// 1. the lever
{ const s = L.newGame();
  ok(s.notch === 3 && s.lives === 3 && s.score === 0 && !s.over, 'a new game should start on notch 3 with 3 lives and no score');
  for (let i = 0; i < 10; i++) L.lever(s, 1); ok(s.notch === T.notches, 'the lever should stop at the top notch');
  for (let i = 0; i < 10; i++) L.lever(s, -1); ok(s.notch === 1, 'the lever should stop at notch 1');
  for (let n = 1; n < T.notches; n++) ok(L.landY(n + 1) < L.landY(n) && L.flightTime(n + 1) > L.flightTime(n), `notch ${n + 1} should throw further and fly longer than notch ${n}`);
  ok(L.landY(T.notches) > 20 && L.landY(1) < F.wallY - T.blast, 'every notch should land on the field, above the wall');
}

// 2. firing and reloading
{ const s = L.newGame(), rnd = seeded(1);
  ok(L.fire(s) && s.rocks.length === 1, 'a fresh trebuchet should fire');
  ok(!L.fire(s) && s.rocks.length === 1, 'it should not fire again while reloading');
  run(s, T.reload - 0.1, {}, rnd); ok(!L.ready(s), 'still reloading just before the reload time');
  run(s, 0.2, {}, rnd); ok(L.ready(s), 'ready once the reload time has passed');
  ok(s.events.some(e => e.type === 'ready'), 'reloading should say when it is ready');
}

// 3. the rock lands where the lever says, after its flight time
for (let n = 1; n <= T.notches; n++) {
  const s = L.newGame(), rnd = seeded(n); s.breakIn = 999; s.notch = n; s.x = 100;
  L.fire(s); const r = s.rocks[0];
  ok(r.toY === L.landY(n) && r.x === 100, `notch ${n} rock aimed at the wrong place`);
  run(s, L.flightTime(n) - 0.05, { right: true }, rnd); ok(s.rocks.length === 1, `notch ${n} rock landed too soon`);
  ok(s.x > 100, 'the trebuchet should still move while a rock is in the air');
  run(s, 0.1, {}, rnd); ok(s.rocks.length === 0 && s.blasts.length === 1 && s.blasts[0].y === L.landY(n) && s.blasts[0].x === 100, `notch ${n} rock should land at x 100, y ${L.landY(n)}, even after moving`);
}
// the arc goes up and comes back down
{ const r = { x: 0, fromY: 500, toY: 200, t: 0, T: 1 };
  const at = p => (r.t = p, L.rockAt(r));
  ok(at(0).lift === 0 && Math.abs(at(1).lift) < 1e-9 && at(0.5).lift > at(0.25).lift && at(1).groundY === 200, 'the rock should arc up and land on its spot'); }

// 4. the blast
{ const s = L.newGame(); const reach = T.blast + T.zombieR;
  s.zombies = [{ x: 100, y: 200 - reach + 1 }, { x: 100 + reach - 1, y: 200 }, { x: 100, y: 200 + reach + 1 }, { x: 300, y: 50 }];
  const hits = L.blast(s, 100, 200);
  ok(hits === 2 && s.score === 2 && s.zombies.length === 2, 'the blast should take out the two zombies inside it and leave the two outside');
  ok(L.blast(s, 10, 10) === 0 && s.score === 2, 'a miss scores nothing');
}

// 5. moving stays on the field
{ const s = L.newGame(), rnd = seeded(2); s.breakIn = 999;
  run(s, 5, { left: true }, rnd); ok(s.x === F.edge, 'the trebuchet should stop at the left edge');
  run(s, 5, { right: true }, rnd); ok(s.x === F.w - F.edge, 'the trebuchet should stop at the right edge');
  run(s, 1, { left: true, right: true }, rnd); ok(s.x === F.w - F.edge && s.moving === 0, 'both keys at once should not move it');
}

// 6. waves, lives and game over when nobody fires
{ const s = L.newGame(), rnd = seeded(3); let waves = new Set();
  for (let t = 0; t < 600 && !s.over; t += 1 / 30) { L.step(s, 1 / 30, {}, rnd); for (const e of s.events) if (e.type === 'wave') waves.add(e.wave); s.events.length = 0; }
  ok(s.over && s.lives === 0, 'a player who never fires should lose');
  ok(waves.has(1) && s.score === 0, 'wave 1 should start and nobody should be hit');
  ok(s.t > 15 && s.t < 120, 'losing with no defence took ' + s.t.toFixed(1) + ' seconds (expected 15 to 120)');
  const t = s.t; L.step(s, 1, {}, rnd); ok(s.t === t && !L.fire(s), 'nothing moves after game over');
}
{ for (let n = 1; n < 30; n++) ok(L.waveSize(n + 1) > L.waveSize(n) && L.waveSpeed(n + 1) >= L.waveSpeed(n) && L.waveGap(n + 1) <= L.waveGap(n), 'each wave should be at least as hard as the last');
  ok(L.waveSpeed(99) === T.maxSpeed && L.waveGap(99) === T.minGap, 'speed and gap should top out'); }
// a zombie at the wall costs exactly one life and is gone
{ const s = L.newGame(), rnd = seeded(4); s.breakIn = 999; s.zombies = [{ x: 50, y: F.wallY - 0.1, speed: 30, wob: 0 }];
  L.step(s, 0.05, {}, rnd); ok(s.lives === 2 && s.zombies.length === 0 && !s.over, 'a zombie reaching the trebuchet should cost one life'); }
// clearing a wave starts a break and then the next wave
{ const s = L.newGame(), rnd = seeded(5); run(s, T.startDelay + 0.05, {}, rnd);
  ok(s.wave === 1 && s.zombies.length >= 1, 'wave 1 should start after the start delay');
  s.toSpawn = 0; s.zombies = []; L.step(s, 0.01, {}, rnd);
  ok(s.wavesCleared === 1 && s.breakIn === T.breakTime, 'an empty field should end the wave');
  run(s, T.breakTime + 0.05, {}, rnd); ok(s.wave === 2, 'wave 2 should follow the break'); }

// 7. a simple bot that aims at the lowest zombie should score, and a fresh game is fully reset
function bot(s) {
  const z = s.zombies.slice().sort((a, b) => b.y - a.y)[0]; const input = {};
  if (z) {
    if (z.x < s.x - 4) input.left = true; else if (z.x > s.x + 4) input.right = true;
    let best = 1, bd = 1e9; for (let n = 1; n <= T.notches; n++) { const lead = z.y + z.speed * L.flightTime(n), d = Math.abs(L.landY(n) - lead); if (d < bd) { bd = d; best = n; } }
    if (s.notch !== best) L.lever(s, best > s.notch ? 1 : -1);
    if (Math.abs(z.x - s.x) < T.blast * 0.6 && bd < T.blast * 0.7) L.fire(s);
  }
  return input;
}
{ const scores = []; let heads = 0, kills = 0, wavesHeld = 0;
  for (let seed = 1; seed <= 30; seed++) { const s = L.newGame(), rnd = seeded(seed * 17);
    for (let t = 0; t < 900 && !s.over; t += 1 / 30) { L.step(s, 1 / 30, bot(s), rnd); s.events.length = 0; }
    ok(s.over, 'the horde should win in the end'); ok(s.zombies.every(z => z.x >= F.edge && z.x <= F.w - F.edge), 'a zombie came in off the field');
    scores.push(s.score); heads += s.headshots; kills += s.kills; wavesHeld += s.wavesCleared; }
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  ok(avg > 15, 'a decent player should take out more than 15 zombies on average (bot got ' + avg.toFixed(1) + ')');
  console.log('  bot average: ' + avg.toFixed(1) + ' points, best ' + Math.max(...scores) + '; headshots ' + heads + ' of ' + kills + ' smashed; waves held on average ' + (wavesHeld / 30).toFixed(1));
}

// 8. enemy kinds by wave
{ const rnd = seeded(8), count = w => { const c = {}; for (let i = 0; i < 4000; i++) { const k = L.pickKind(w, rnd); c[k] = (c[k] || 0) + 1; } return c; };
  const w1 = count(1), w2 = count(2), w3 = count(3), w6 = count(6);
  ok(Object.keys(w1).join() === 'zombie', 'wave 1 should be zombies only');
  ok(w2.ghost > 400 && !w2.troll && !w2.stoneTroll, 'ghosts join in wave 2, trolls not yet');
  ok(w3.troll > 300 && !w3.stoneTroll && !w3.goblin, 'trolls join in wave 3, goblins and stone trolls not yet');
  const w4 = count(4); ok(w4.goblin > 300 && !w4.stoneTroll && w4.zombie > w4.goblin, 'goblins join in wave 4, zombies still the most');
  ok(w6.stoneTroll > 200 && w6.zombie > w6.ghost && w6.zombie > w6.troll, 'stone trolls join in wave 6, zombies still the most');
  ok(!Object.keys(count(20)).includes('skeleton'), 'skeletons never walk in from the top');
}
ok(L.KINDS.ghost.speed === 1.5 * L.KINDS.zombie.speed, 'a ghost should be 1.5 times as fast as a zombie');
ok(L.KINDS.troll.hp === 2 && L.KINDS.stoneTroll.hp === 3 && L.KINDS.troll.speed < 1 && L.KINDS.troll.r > L.KINDS.zombie.r, 'trolls are big and slow: 2 hits, stone trolls 3');
// ghosts really do walk 1.5 times as fast once spawned
{ const s = L.newGame({ wave: 4 }), rnd = seeded(9); let z = 0, g = 0, nz = 0, ng = 0;
  for (let t = 0; t < 400; t += 1 / 30) { L.step(s, 1 / 30, {}, rnd); for (const e of s.zombies) if (!e.seen) { e.seen = 1; const v = e.speed / L.waveSpeed(s.wave); if (e.kind === 'zombie') { z += v; nz++; } if (e.kind === 'ghost') { g += v; ng++; } } s.events.length = 0; if (s.over) { s.lives = 3; s.over = false; } }
  ok(nz > 20 && ng > 5 && Math.abs((g / ng) / (z / nz) - 1.5) < 0.12, 'ghost speed came out ' + ((g / ng) / (z / nz)).toFixed(2) + ' times a zombie'); }

// goblins: walk, stop, sidestep, carry on. No sidesteps close to the stakes. Never off the field.
ok(L.KINDS.goblin.from === 4 && L.KINDS.goblin.hp === 1 && L.KINDS.goblin.drops && T.gobStep > T.blast + L.KINDS.goblin.r, 'a goblin: wave 4, one hit, drops a power-up, and steps further than a blast reaches');
{ const s = L.newGame({ wave: 4 }), rnd = seeded(60); s.breakIn = 0; s.wave = 4; s.toSpawn = 0;
  const g = L.makeEnemy(s, 'goblin', 180, 60); g.speed = 24; g.walk = 1; g.pause = 0; g.side = 0; g.dir = 0; s.zombies = [g];
  run(s, 0.9, {}, rnd); ok(g.x === 180 && g.y > 60 && g.pause === 0, 'a goblin walks straight down at first');
  run(s, 0.2, {}, rnd); const y = g.y; ok(g.pause > 0 && Math.abs(g.dir) === 1 && g.x === 180, 'then it stops and picks a side');
  const dir = g.dir; run(s, T.gobPause - 0.15, {}, rnd); ok(g.y === y && g.x === 180, 'it stands still for the pause (the tell)');
  run(s, T.gobStepTime + 0.2, {}, rnd); ok(Math.abs(g.x - (180 + dir * T.gobStep)) < 0.01 && Math.abs(g.y - y) < 24 * 0.2, 'then it sidesteps ' + T.gobStep + ' to that side without coming closer (now at ' + g.x.toFixed(1) + ')');
  ok(s.events.some(e => e.type === 'sidestep'), 'the sidestep says so (for the sound)');
  run(s, 1, {}, rnd); ok(g.y > y + 10, 'and carries on down the field'); }
{ const s = L.newGame(), rnd = seeded(61); s.breakIn = 999; let stepped = false;
  const g = L.makeEnemy(s, 'goblin', 180, F.wallY - T.gobNoStep + 1); g.speed = 20; g.walk = 0.1; g.pause = 0; g.side = 0; g.dir = 0; s.zombies = [g];
  for (let t = 0; t < 8 && s.zombies.length; t += 1 / 60) { L.step(s, 1 / 60, {}, rnd); if (g.pause > 0 || g.side > 0) stepped = true; }
  ok(!stepped && g.x === 180 && s.lives === 2, 'close to the stakes a goblin stops sidestepping and runs straight in'); }
{ for (const x of [F.edge, F.edge + 10, F.w - F.edge, F.w - F.edge - 10]) { const s = L.newGame(), rnd = seeded(62 + x); s.breakIn = 999; let bad = false, steps = 0;
    const g = L.makeEnemy(s, 'goblin', x, 30); g.speed = 10; g.walk = 0.2; g.pause = 0; g.side = 0; g.dir = 0; s.zombies = [g];
    for (let t = 0; t < 20; t += 1 / 60) { L.step(s, 1 / 60, {}, rnd); if (g.x < F.edge || g.x > F.w - F.edge) bad = true; steps += s.events.filter(e => e.type === 'sidestep').length; s.events.length = 0; }
    ok(!bad && steps >= 4, 'a goblin starting at x ' + x + ' should sidestep (' + steps + ') and stay on the field'); } }
{ const s = L.newGame(), rnd = seeded(63); s.breakIn = 999; L.blast(s, 180, 200, 'water', rnd);
  const g = L.makeEnemy(s, 'goblin', 180, 200); g.speed = 20; g.walk = 99; g.pause = 0; g.side = 0; g.dir = 0; s.zombies = [g];
  run(s, 1, {}, rnd); ok(Math.abs((g.y - 200) - 20 * T.mudSlow) < 0.5, 'mud slows a goblin too');
  L.blast(s, 180, g.y, 'rock', rnd); ok(s.zombies.length === 0 && s.score === 2 && s.drops.length === 1, 'one rock finishes a goblin (a headshot here: 2 points) and it drops a power-up'); }
// goblins really do come in from wave 4 in a game, and spawn ready to sidestep
{ const s = L.newGame({ wave: 4 }), rnd = seeded(64); let gobs = 0, steps = 0;
  for (let t = 0; t < 500; t += 1 / 30) { L.step(s, 1 / 30, {}, rnd); for (const z of s.zombies) if (z.kind === 'goblin' && !z.seen) { z.seen = 1; gobs++; if (z.walk == null) gobs = -99; } steps += s.events.filter(e => e.type === 'sidestep').length; s.events.length = 0; if (s.over) { s.lives = 3; s.over = false; } }
  ok(gobs > 3 && steps > gobs, 'in play from wave 4 there were ' + gobs + ' goblins and ' + steps + ' sidesteps'); }
// the slower climb (Dec 12): half the old rate, same start
ok(L.waveSize(1) === 5 && L.waveSpeed(1) === 20 && L.waveGap(1) === 1.6, 'wave 1 is unchanged: 5 enemies, speed 20, 1.6 seconds apart');
ok(L.waveSize(11) === 15 && Math.abs(L.waveSpeed(11) - 31) < 1e-9 && Math.abs(L.waveGap(11) - 1.1) < 1e-9, 'by wave 11 the climb is half what it was: 15 enemies (was 25), speed 31 (was 42), 1.1 seconds apart (was 0.6)');
ok(T.reload === 2.2, 'the reload is a little faster: 2.2 seconds');

// the boss: a giant with every 4th wave
ok([4, 8, 12, 16].every(L.isBossWave) && ![0, 1, 2, 3, 5, 6, 7, 9].some(L.isBossWave), 'a boss comes with every 4th wave and no other');
ok(L.bossHp(4) === 8 && L.bossHp(8) === 11 && L.bossHp(12) === 14, 'the giant takes 8 hits in wave 4 and 3 more each time');
{ const count = w => { const rnd = seeded(70), c = {}; for (let i = 0; i < 4000; i++) { const k = L.pickKind(w, rnd); c[k] = (c[k] || 0) + 1; } return c; };
  ok(!count(4).giant && !count(20).giant, 'a giant is never part of the ordinary mix'); }
for (const w of [3, 4, 8]) { const s = L.newGame({ wave: w }), rnd = seeded(71); let boss = null, said = false;
  for (let t = 0; t < T.startDelay + 0.2; t += 1 / 60) { L.step(s, 1 / 60, {}, rnd); if (s.events.some(e => e.type === 'boss')) said = true; s.events.length = 0; }
  boss = s.zombies.filter(z => z.kind === 'giant');
  if (w === 3) ok(boss.length === 0 && !said, 'no giant in wave 3');
  else ok(boss.length === 1 && said && boss[0].hp === L.bossHp(w) && boss[0].maxHp === boss[0].hp && boss[0].x >= F.edge && boss[0].x <= F.w - F.edge, 'one giant walks in at the start of wave ' + w + ' with ' + L.bossHp(w) + ' health'); }
{ const s = L.newGame(), rnd = seeded(72); s.breakIn = 0; s.wave = 4; s.toSpawn = 0; s.combo = -99; const g = L.spawnBoss(s, rnd); g.x = 180; g.y = 200; const sp = g.speed;
  ok(sp < L.waveSpeed(4) * 0.5, 'a giant is slow');
  for (let i = 0; i < 7; i++) L.blast(s, 180, 240, 'rock', rnd); ok(s.zombies.length === 1 && g.hp === 1 && s.score === 0, 'seven rocks leave it standing');
  L.blast(s, 180, 240, 'rock', rnd); ok(s.zombies.length === 0 && s.score === 8 && s.drops.length === 1 && s.drops[0].kind !== 'draught', 'the eighth finishes it for 8 points and it drops a power-up (hearts are full)');
  L.step(s, 0.01, {}, rnd); ok(s.wavesCleared === 4, 'with the giant down and nobody left the wave is cleared'); }
{ const s = L.newGame(), rnd = seeded(73); s.breakIn = 999; s.wave = 4; s.lives = 2; s.combo = -99; const g = L.spawnBoss(s, rnd); g.x = 180; g.y = 200; g.hp = 1;
  L.blast(s, 180 + 15, 200, 'rock', rnd); ok(s.score === 8 && s.headshots === 0, 'a hit on a giant away from its middle is not a headshot, big as it is');
  ok(s.drops.length === 1 && s.drops[0].kind === 'draught', 'a giant always leaves a draught when a heart is missing'); }
{ const s = L.newGame(), rnd = seeded(74); s.breakIn = 999; s.wave = 4; s.combo = -99; const g = L.spawnBoss(s, rnd); g.x = 180; g.y = 200; g.hp = 2;
  L.blast(s, 180, 200, 'bomb', rnd); ok(s.score === 16 && s.headshots === 1, 'a bomb does 2 to a giant, and finishing it dead center doubles its 8 points'); }
{ const s = L.newGame(), rnd = seeded(75); s.breakIn = 999; s.wave = 4; const g = L.spawnBoss(s, rnd); g.y = F.wallY - 0.05; g.speed = 10;
  L.step(s, 0.05, {}, rnd); ok(s.lives === 1 && !s.over && s.zombies.length === 0, 'a giant reaching the stakes costs 2 hearts');
  const g2 = L.spawnBoss(s, rnd); g2.y = F.wallY - 0.05; g2.speed = 10; L.step(s, 0.05, {}, rnd); ok(s.lives === 0 && s.over, 'and hearts never go below none'); }
{ const s = L.newGame(), rnd = seeded(76); s.breakIn = 999; s.wave = 4; L.blast(s, 180, 200, 'fire', rnd); s.combo = 0;
  const g = L.spawnBoss(s, rnd); g.x = 180; g.y = 200; g.speed = 0; const tr = L.makeEnemy(s, 'stoneTroll', 180, 205); tr.speed = 0; s.zombies = [g, tr];
  run(s, 2.1, {}, rnd); ok(!s.zombies.includes(tr) && g.hp === 7, 'fire burns a giant four times more slowly than anything else (it lost ' + (8 - g.hp) + ' in 2 seconds; the stone troll burned up)'); }

// shields: now and then a zombie carries one, from wave 5. The shield takes the first hit.
{ const tally = w => { const s = L.newGame(), rnd = seeded(80); s.wave = w; let z = 0, sh = 0; for (let i = 0; i < 3000; i++) { L.spawnWalker(s, rnd); const e = s.zombies.pop(); if (e.kind === 'zombie') { z++; if (e.shield) { sh++; if (e.worth !== 2) sh = -1e9; } } else if (e.shield) sh = -1e9; } return sh / z; };
  ok(tally(4) === 0, 'no shields before wave 5');
  const f = tally(5); ok(Math.abs(f - T.shieldChance) < 0.03 && T.shieldChance <= 0.25, 'from wave 5 about ' + (T.shieldChance * 100) + '% of zombies carry a shield (got ' + (f * 100).toFixed(1) + '%), and only zombies'); }
{ const s = L.newGame(), rnd = seeded(81); s.combo = -99; const z = L.makeEnemy(s, 'zombie', 100, 200); z.shield = 1; z.worth = 2; const plain = L.makeEnemy(s, 'zombie', 100, 230); s.zombies = [z, plain];
  L.blast(s, 100, 245, 'rock', rnd); ok(s.zombies.length === 1 && s.zombies[0] === z && z.shield === 0 && z.hp === 1 && s.score === 1 && s.events.some(e => e.type === 'shield'), 'the first rock breaks the shield and takes the plain zombie beside it');
  L.blast(s, 100, 245, 'rock', rnd); ok(s.zombies.length === 0 && s.score === 3, 'the second rock finishes it: two hits, two points'); }
{ const s = L.newGame(), rnd = seeded(82); s.combo = -99; const z = L.makeEnemy(s, 'zombie', 100, 200); z.shield = 1; z.worth = 2; s.zombies = [z];
  L.blast(s, 100, 240, 'bomb', rnd); ok(s.zombies.length === 0 && s.score === 2, 'a bomb goes through shield and zombie in one'); }
{ const s = L.newGame(), rnd = seeded(83); s.combo = -99; const z = L.makeEnemy(s, 'zombie', 100, 200); z.shield = 1; z.worth = 2; s.zombies = [z];
  L.blast(s, 100, 200, 'rock', rnd); ok(s.zombies.length === 1 && s.headshots === 0, 'a direct hit on a shield still only breaks the shield');
  L.blast(s, 100, 200, 'rock', rnd); ok(s.score === 4 && s.headshots === 1, 'a headshot on the zombie behind it doubles its 2 points'); }

// bats: from wave 8. Down on a diagonal, hang still, then the other way. They fly over mud.
{ const count = w => { const rnd = seeded(85), c = {}; for (let i = 0; i < 4000; i++) { const k = L.pickKind(w, rnd); c[k] = (c[k] || 0) + 1; } return c; };
  ok(!count(7).bat && count(8).bat > 200 && count(8).zombie > count(8).bat, 'bats join in wave 8, zombies still the most'); }
{ const s = L.newGame(), rnd = seeded(86); s.breakIn = 999; s.wave = 8;
  const b = L.makeEnemy(s, 'bat', 100, 60); b.speed = 30; b.leg = T.batLeg; b.hover = 0; b.dir = 1; s.zombies = [b];
  run(s, 1, {}, rnd); ok(Math.abs(b.x - 130) < 0.5 && Math.abs(b.y - 90) < 0.5, 'a bat flies down and across at the same rate (a diagonal)');
  run(s, T.batLeg - 1 + 0.1, {}, rnd); const x = b.x, y = b.y; ok(b.hover > 0 && s.events.some(e => e.type === 'hover'), 'after its leg it stops');
  run(s, T.batHover - 0.3, {}, rnd); ok(b.x === x && b.y === y && T.batHover >= 2, 'and hangs still for a few seconds');
  run(s, 0.4 + 1, {}, rnd); ok(b.x < x - 20 && b.y > y + 20 && b.dir === -1, 'then it flies down the other way'); }
{ for (const [x, dir] of [[F.edge + 5, -1], [F.w - F.edge - 5, 1]]) { const s = L.newGame(), rnd = seeded(87); s.breakIn = 999; let bad = false;
    const b = L.makeEnemy(s, 'bat', x, 60); b.speed = 30; b.leg = T.batLeg; b.hover = 0; b.dir = dir; s.zombies = [b];
    for (let t = 0; t < 60 && s.zombies.length; t += 1 / 60) { L.step(s, 1 / 60, {}, rnd); if (b.x < F.edge || b.x > F.w - F.edge) bad = true; }
    ok(!bad && s.zombies.length === 0 && s.lives === 2, 'a bat turns at the edge of the field, and still gets to the stakes in the end'); } }
{ const s = L.newGame(), rnd = seeded(88); s.breakIn = 999; L.blast(s, 100, 200, 'water', rnd); s.combo = 0;
  const b = L.makeEnemy(s, 'bat', 100, 190); b.speed = 20; b.leg = 99; b.hover = 0; b.dir = 0; s.zombies = [b];
  run(s, 1, {}, rnd); ok(Math.abs(b.y - 210) < 0.5 && !b.mud, 'a bat flies over mud at full speed');
  L.blast(s, 100, b.y + 30, 'rock', rnd); ok(s.zombies.length === 0 && s.drops.length === 1, 'one rock brings a bat down and it drops a power-up'); }
{ const s = L.newGame({ wave: 8 }), rnd = seeded(89); let bats = 0, hovers = 0;
  for (let t = 0; t < 500; t += 1 / 30) { L.step(s, 1 / 30, {}, rnd); for (const z of s.zombies) if (z.kind === 'bat' && !z.seen) { z.seen = 1; bats++; if (z.leg == null) bats = -99; } hovers += s.events.filter(e => e.type === 'hover').length; s.events.length = 0; if (s.over) { s.lives = 3; s.over = false; } }
  ok(bats > 3 && hovers > bats, 'in play from wave 8 there were ' + bats + ' bats and ' + hovers + ' stops in the air'); }

// combo: shots in a row that hit something multiply the points
{ const s = L.newGame(), rnd = seeded(90); const hitOne = () => { s.zombies = [L.makeEnemy(s, 'zombie', 100, 200)]; return L.blast(s, 100, 240, 'rock', rnd); };
  ok(L.comboMult(s) === 1 && String(T.comboAt) === '3,6,10', 'a game starts at x1; the steps are 3, 6 and 10 in a row');
  hitOne(); hitOne(); ok(s.score === 2 && s.combo === 2 && L.comboMult(s) === 1, 'two hits in a row: still x1');
  hitOne(); ok(s.score === 4 && L.comboMult(s) === 2 && s.events.some(e => e.type === 'combo' && e.mult === 2), 'the third hit in a row scores double');
  hitOne(); hitOne(); ok(s.score === 8, 'x2 holds through the fourth and fifth');
  hitOne(); ok(s.score === 11 && L.comboMult(s) === 3, 'the sixth is x3');
  hitOne(); hitOne(); hitOne(); hitOne(); ok(s.score === 11 + 9 + 4 && L.comboMult(s) === 4, 'the tenth is x4');
  for (let i = 0; i < 10; i++) hitOne(); ok(L.comboMult(s) === 4 && s.score === 24 + 40, 'and it tops out at x4');
  s.events.length = 0; L.blast(s, 300, 60, 'rock', rnd); ok(s.combo === 0 && L.comboMult(s) === 1 && s.bestCombo === 20 && s.events.some(e => e.type === 'comboLost'), 'a miss ends the combo, and the best one is remembered');
  hitOne(); ok(s.score === 65, 'back to x1 after the miss'); }
{ const s = L.newGame(), rnd = seeded(91); s.combo = 5;
  s.drops = [{ id: 1, kind: 'fire', x: 100, y: 200, t: 1, life: 10 }]; L.blast(s, 100, 200, 'rock', rnd); ok(s.combo === 5, 'a shot that only picks up a drop does not break the combo (and does not add to it)');
  const tr = L.makeEnemy(s, 'troll', 100, 200); s.zombies = [tr]; L.blast(s, 100, 240, 'rock', rnd); ok(s.combo === 6 && tr.hp === 1, 'a hit that only cracks a troll still counts toward the combo');
  s.zombies = [L.makeEnemy(s, 'zombie', 100, 200), L.makeEnemy(s, 'zombie', 110, 200), L.makeEnemy(s, 'zombie', 120, 200)]; const before = s.score; L.blast(s, 110, 240, 'rock', rnd);
  ok(s.combo === 7 && s.score === before + 9, 'three zombies in one shot count as one for the combo and each scores x3'); }
{ const s = L.newGame(), rnd = seeded(92); s.breakIn = 999; s.combo = 3; L.blast(s, 100, 200, 'fire', rnd); ok(s.combo === 0, '(a fire rock that hits nothing is a miss too)');
  s.combo = 6; const z = L.makeEnemy(s, 'zombie', 100, 200); z.speed = 0; s.zombies = [z]; run(s, 1, {}, rnd);
  ok(s.zombies.length === 0 && s.combo === 6 && s.score === 3, 'a zombie burning up leaves the combo alone and scores at its multiplier'); }
{ const s = L.newGame(), rnd = seeded(93); s.combo = 2; s.zombies = [L.makeEnemy(s, 'troll', 100, 200)]; s.zombies[0].hp = 1; L.blast(s, 100, 200, 'rock', rnd);
  ok(s.score === 2 * 2 * 2, 'a headshot and a combo multiply together: a troll at x2 with a headshot is 8'); }

// 9. trolls take more than one hit
{ const s = L.newGame(), rnd = seeded(10); s.combo = -99; // (no combo here: this one is about hits and points)
  const tr = L.makeEnemy(s, 'troll', 100, 200), st = L.makeEnemy(s, 'stoneTroll', 250, 200); s.zombies = [tr, st];
  ok(L.blast(s, 100, 230, 'rock', rnd) === 0 && tr.hp === 1 && s.zombies.length === 2, 'one rock should only crack a troll');
  ok(L.blast(s, 100, 230, 'rock', rnd) === 1 && s.score === 2, 'the second rock finishes the troll for 2 points');
  L.blast(s, 250, 230, 'rock', rnd); L.blast(s, 250, 230, 'rock', rnd); ok(s.zombies.length === 1 && st.hp === 1, 'a stone troll survives 2 rocks');
  L.blast(s, 250, 230, 'rock', rnd); ok(s.zombies.length === 0 && s.score === 5, 'the third rock finishes it for 3 points'); }

// 10. skeletons rise out of the ground and stand still while they do
{ const s = L.newGame(), rnd = seeded(11); let rose = null;
  for (let t = 0; t < T.startDelay + T.skeletonFirst + 0.5 && !rose; t += 1 / 60) { L.step(s, 1 / 60, {}, rnd); rose = s.zombies.find(z => z.kind === 'skeleton'); }
  ok(rose && rose.rise > 0 && rose.y >= T.riseTop && rose.y <= T.riseBottom, 'a skeleton should rise in the middle of the field early in wave 1');
  if (rose) { const y = rose.y; run(s, T.riseTime * 0.8, {}, rnd); ok(rose.y === y, 'a rising skeleton should not walk yet'); run(s, 1, {}, rnd); ok(rose.y > y, 'once up, it walks'); } }

// 11. a skeleton gives a power-up, and each one works
function withPower(kind) { const s = L.newGame(); s.breakIn = 999; s.power = { kind, left: T.powerTime }; return s; }
// every special enemy drops a power-up where it falls; plain zombies don't
for (const k of ['skeleton', 'ghost', 'troll', 'stoneTroll', 'zombie']) {
  const s = L.newGame(), rnd = seeded(12); s.breakIn = 999; const z = L.makeEnemy(s, k, 100, 200); z.hp = 1; s.zombies = [z];
  L.blast(s, 100, 200, 'rock', rnd);
  if (k === 'zombie') ok(s.drops.length === 0, 'a plain zombie should not drop a power-up');
  else ok(s.drops.length === 1 && L.POWERS.includes(s.drops[0].kind) && !s.power, `a ${k} should drop a power-up, not hand it over`);
}
// you have to hit the drop to get it
{ const s = L.newGame(), rnd = seeded(12); s.breakIn = 999; s.zombies = [L.makeEnemy(s, 'skeleton', 100, 200)];
  L.blast(s, 100, 200, 'rock', rnd); const d = s.drops[0];
  ok(!s.power && s.drops.length === 1, 'the shot that smashes a skeleton should not also pick up its own drop');
  L.step(s, 0.1, {}, rnd);
  L.blast(s, 100 + T.blast + T.dropR + 3, 200, 'rock', rnd); ok(!s.power && s.drops.length === 1, 'a near miss should not pick it up');
  L.blast(s, 100 + T.blast + T.dropR - 2, 200, 'rock', rnd);
  ok(s.power && s.power.kind === d.kind && s.power.left === T.powerTime && s.drops.length === 0 && s.events.some(e => e.type === 'power'), 'a shot landing on the drop should give its power-up');
  run(s, T.powerTime + 0.1, {}, rnd); ok(!s.power && L.ammo(s) === 'rock', 'the power-up should run out'); }
{ const s = L.newGame(), rnd = seeded(18); s.breakIn = 999; s.zombies = [L.makeEnemy(s, 'ghost', 100, 200)];
  L.blast(s, 100, 200, 'rock', rnd); run(s, T.dropLife - 0.2, {}, rnd); ok(s.drops.length === 1, 'a drop should wait on the field');
  run(s, 0.4, {}, rnd); ok(s.drops.length === 0 && !s.power, 'an untouched drop should fade away'); }
{ const seen = new Set(); for (let i = 0; i < 300; i++) seen.add(L.randomPower(seeded(i))); ok(seen.size === 3 && seen.has('water') && !seen.has('bomb'), 'the three power-ups are fire, lightning and water balloons; bombs are not one'); ok(seen.has('bolt') && !seen.has('ice') && !seen.has('draught'), 'lightning replaced snowballs, and a draught is not a power-up'); }
// the stronger power-ups
ok(T.powerTime >= 15 && T.fireLife >= 10 && T.bombBlast >= 2 * T.blast && T.boltReload <= 0.4, 'power-ups should be the stronger v3 versions');
// lightning: rapid fire with no reloading while Fire is held, and the orcs push faster. It does not fire on its own.
{ const s = withPower('bolt'), rnd = seeded(19); let shots = 0;
  for (let t = 0; t < 3; t += 1 / 60) { L.step(s, 1 / 60, {}, rnd); shots += s.events.filter(e => e.type === 'fire').length; s.events.length = 0; }
  ok(shots === 0, 'lightning should not fire on its own');
  for (let t = 0; t < 3; t += 1 / 60) { L.fire(s); L.step(s, 1 / 60, {}, rnd); shots += s.events.filter(e => e.type === 'fire' && e.kind === 'bolt').length; s.events.length = 0; }
  ok(shots >= 10, 'holding Fire during lightning should rapid fire (' + shots + ' in 3 seconds)');
  const plain = L.newGame(); plain.breakIn = 999; let rocks = 0;
  for (let t = 0; t < 3; t += 1 / 60) { if (L.fire(plain)) rocks++; L.step(plain, 1 / 60, {}, rnd); }
  ok(rocks === 2, 'without it, 3 seconds is 2 rocks'); }
{ const s = withPower('fire'), rnd = seeded(20); L.blast(s, 100, 200, 'fire', rnd); run(s, T.fireLife - 0.5, {}, rnd); ok(s.fires.length === 1, 'the fire should still burn near the end of its life'); }
{ const s = withPower('bolt'), rnd = seeded(13);
  ok(L.fire(s) && s.rocks[0].kind === 'bolt' && s.reload === T.boltReload && T.boltReload < T.reload / 5, 'lightning throws electrified rocks with next to no reload');
  ok(L.blastSize('bolt') === T.blast, 'an electrified rock hits as wide as a rock');
  const tr = L.makeEnemy(s, 'troll', 100, 230); tr.speed = 30; const near = L.makeEnemy(s, 'zombie', 100 + T.blast, 200); s.zombies = [tr, near];
  L.blast(s, 100, 200, 'bolt', rnd);
  ok(tr.hp === 1 && !s.zombies.includes(near), 'an electrified rock hurts exactly as much as a rock');
  run(s, 0.5, {}, rnd); ok(tr.y > 230, 'and nothing is frozen any more: the troll keeps walking'); }
{ const a = L.newGame(), b = withPower('bolt'), rnd = seeded(40); a.breakIn = 999; a.x = b.x = 60;
  run(a, 1, { right: true }, rnd); run(b, 1, { right: true }, rnd);
  ok(Math.abs((a.x - 60) - T.moveSpeed) < 3 && Math.abs((b.x - 60) - T.moveSpeed * T.boltMove) < 4 && T.boltMove >= 1.4, 'lightning should make the trebuchet move faster (' + (b.x - 60).toFixed(0) + ' against ' + (a.x - 60).toFixed(0) + ' in a second)');
  b.power.left = 0.01; run(b, 0.1, {}, rnd); const x = b.x; run(b, 1, { left: true }, rnd);
  ok(Math.abs((x - b.x) - T.moveSpeed) < 3 && L.reloadTime(b) === T.reload, 'when the lightning runs out, the speed and the reload go back to normal'); }
{ const s = L.newGame(), rnd = seeded(41); s.breakIn = 999; L.fire(s); ok(s.reload === T.reload, 'a rock starts a full reload');
  L.givePower(s, 'bolt'); ok(s.reload <= T.boltReload, 'picking up lightning cuts the reload short at once'); }
{ const s = L.newGame(), rnd = seeded(14);
  const far = L.makeEnemy(s, 'zombie', 100 + T.blast + 20, 200), st = L.makeEnemy(s, 'stoneTroll', 100, 200); s.zombies = [far, st];
  L.blast(s, 100, 200, 'bomb', rnd);
  ok(!s.zombies.includes(far), 'a bomb reaches further than a rock');
  ok(st.hp === 1, 'a bomb hits twice as hard'); }
{ const s = withPower('fire'), rnd = seeded(15);
  L.blast(s, 100, 200, 'fire', rnd); ok(s.fires.length === 1, 'a fire rock leaves a burning patch');
  const z = L.makeEnemy(s, 'zombie', 100, 150); z.speed = 20; const tr = L.makeEnemy(s, 'troll', 100, 200); tr.speed = 0; s.zombies = [z, tr];
  run(s, 3, {}, rnd); ok(!s.zombies.includes(z), 'a zombie that walks into the fire should burn up');
  ok(!s.zombies.includes(tr), 'a troll standing in the fire should burn up too');
  run(s, T.fireLife, {}, rnd); ok(s.fires.length === 0, 'the fire should burn out'); }
{ const s = withPower('fire'), rnd = seeded(16); s.power.left = 2; L.givePower(s, 'water'); ok(s.power.kind === 'water' && s.power.left === T.powerTime, 'a new power-up replaces the old one and restarts the clock'); }
// 3 bombs every wave, thrown with their own button
{ const s = L.newGame(), rnd = seeded(31);
  ok(s.bombs === T.bombsPerWave && T.bombsPerWave === 3, 'a game starts with 3 bombs');
  run(s, T.startDelay + 0.1, {}, rnd); s.toSpawn = 0; s.zombies = []; s.breakIn = 99; // wave 1 is on, with nothing walking in, so no new wave refills the bombs
  ok(L.bomb(s) && s.bombs === 2 && s.rocks.length === 1 && s.rocks[0].kind === 'bomb' && s.rocks[0].toY === L.landY(s.notch), 'the bomb button throws a bomb where the lever points');
  ok(s.reload === T.reload && !L.canBomb(s) && !L.bomb(s) && !L.fire(s) && s.bombs === 2, 'a bomb uses the trebuchet: nothing else flies until it reloads');
  run(s, T.reload + 0.1, {}, rnd); ok(L.fire(s) && s.rocks[s.rocks.length - 1].kind === 'rock', 'the fire button still throws rocks while bombs are in hand');
  run(s, T.reload + 0.1, {}, rnd); L.bomb(s); run(s, T.reload + 0.1, {}, rnd); L.bomb(s);
  ok(s.bombs === 0, 'three bombs and they are gone'); run(s, T.reload + 0.1, {}, rnd); ok(!L.bomb(s) && s.reload === 0, 'no bombs left: the button does nothing'); }
{ const s = L.newGame(), rnd = seeded(32); run(s, T.startDelay + 0.1, {}, rnd); L.bomb(s); run(s, T.reload + 0.1, {}, rnd); L.bomb(s);
  ok(s.wave === 1 && s.bombs === 1, 'two bombs used in wave 1');
  s.toSpawn = 0; s.zombies = []; run(s, T.breakTime + 0.3, {}, rnd);
  ok(s.wave === 2 && s.bombs === 3, 'the next wave starts with 3 bombs again, not 4'); }
{ const s = withPower('bolt'), rnd = seeded(33); L.fire(s); ok(s.reload > 0 && L.bomb(s) && s.bombs === 2, 'a bomb can be thrown in the middle of rapid fire'); }
{ const s = withPower('fire'), rnd = seeded(34); ok(L.bomb(s) && s.rocks[0].kind === 'bomb' && s.power.kind === 'fire', 'a bomb during a power-up is still a bomb and the power-up carries on'); }
// water balloons: hit like a rock, leave mud, mud slows everything
{ const s = withPower('water'), rnd = seeded(35);
  ok(L.fire(s) && s.rocks[0].kind === 'water' && s.reload === T.reload, 'with the water power-up the trebuchet throws water balloons at the usual pace');
  ok(L.blastSize('water') === T.blast, 'a water balloon hits as wide as a rock');
  const s2 = L.newGame(); const near = L.makeEnemy(s2, 'zombie', 100 + T.blast, 200), tr = L.makeEnemy(s2, 'troll', 100, 200), far = L.makeEnemy(s2, 'zombie', 100 + T.blast + 25, 200); s2.zombies = [near, tr, far];
  L.blast(s2, 100, 200, 'water', rnd);
  ok(!s2.zombies.includes(near) && tr.hp === 1 && s2.zombies.includes(far), 'a water balloon hurts exactly as much as a rock');
  ok(s2.muds.length === 1 && s2.muds[0].r === T.mudR && s2.fires.length === 0, 'and it leaves a patch of mud'); }
{ const s = L.newGame(), rnd = seeded(36); L.blast(s, 100, 200, 'water', rnd);
  const kinds = ['zombie', 'ghost', 'troll', 'stoneTroll', 'skeleton'];
  const inMud = kinds.map((k, i) => { const z = L.makeEnemy(s, k, 100, 190 + i); z.speed = 20; return z; }), out = L.makeEnemy(s, 'zombie', 300, 190); out.speed = 20;
  s.zombies = inMud.concat([out]); const y0 = inMud.map(z => z.y);
  run(s, 1, {}, rnd);
  ok(Math.abs((out.y - 190) - 20) < 0.5, 'outside the mud a zombie walks at full speed');
  ok(inMud.every((z, i) => Math.abs((z.y - y0[i]) - 20 * T.mudSlow) < 0.5), 'in the mud everything is slowed, ghosts and trolls too');
  ok(inMud.every(z => z.hp === z.maxHp), 'mud does not hurt');
  run(s, T.mudLife, {}, rnd); ok(s.muds.length === 0, 'the mud dries up'); }
{ const s = L.newGame(), rnd = seeded(37); L.blast(s, 100, 200, 'water', rnd); const z = L.makeEnemy(s, 'zombie', 100, 100); z.speed = 40; s.zombies = [z];
  run(s, 1, {}, rnd); ok(Math.abs(z.y - 140) < 1, 'a zombie above the mud is not slowed yet'); run(s, 3, {}, rnd); ok(z.y < 260 && z.y > 200, 'then it wades through slowly'); }
// headshots: a shot that lands right on an enemy and finishes it scores double
{ const s = L.newGame(), rnd = seeded(50); s.breakIn = 999;
  const on = L.makeEnemy(s, 'zombie', 100, 200), beside = L.makeEnemy(s, 'zombie', 100 + 30, 200); s.zombies = [on, beside];
  const k = L.blast(s, 100, 200, 'rock', rnd), kills = s.events.filter(e => e.type === 'kill'), land = s.events.find(e => e.type === 'land');
  ok(k === 2 && s.score === 3 && s.kills === 2 && s.headshots === 1, 'a direct hit scores 2 for the zombie it lands on and 1 for the one beside it (got ' + s.score + ')');
  ok(kills.find(e => e.x === 100).head === true && kills.find(e => e.x === 100).points === 2 && kills.find(e => e.x === 130).head === false && kills.find(e => e.x === 130).points === 1 && land.heads === 1, 'the kill says which one was the headshot'); }
{ const z = L.KINDS.zombie.r, edge = z + T.headGrace;
  const a = L.newGame(); a.zombies = [L.makeEnemy(a, 'zombie', 100 + edge - 0.5, 200)]; L.blast(a, 100, 200);
  const b = L.newGame(); b.zombies = [L.makeEnemy(b, 'zombie', 100 + edge + 0.5, 200)]; L.blast(b, 100, 200);
  ok(a.score === 2 && a.headshots === 1 && b.score === 1 && b.headshots === 0, 'a headshot has to land on the enemy itself, not just near it');
  ok(edge < T.blast / 2, 'a headshot should be a much smaller target than the blast'); }
{ const s = L.newGame(), rnd = seeded(51); s.combo = -99; const tr = L.makeEnemy(s, 'troll', 100, 200), st = L.makeEnemy(s, 'stoneTroll', 250, 200); s.zombies = [tr, st];
  L.blast(s, 100, 200, 'rock', rnd); ok(s.score === 0 && s.headshots === 0 && tr.hp === 1, 'a direct hit that only cracks a troll scores nothing yet and does no extra damage');
  L.blast(s, 100, 200, 'rock', rnd); ok(s.score === 4 && s.headshots === 1, 'finishing a troll with a direct hit scores 4');
  L.blast(s, 250, 200, 'bomb', rnd); L.blast(s, 250, 200 + 40, 'rock', rnd); ok(s.score === 4 + 3 && s.headshots === 1, 'a stone troll finished by a shot that is not direct scores the usual 3');
  const g = L.makeEnemy(s, 'ghost', 50, 300); s.zombies = [g]; L.blast(s, 50, 300, 'bolt', rnd); ok(s.score === 9 && s.headshots === 2, 'electrified rocks can headshot too'); }
{ const s = L.newGame(), rnd = seeded(52); s.breakIn = 999; L.blast(s, 100, 200, 'fire', rnd); const z = L.makeEnemy(s, 'zombie', 100, 200); z.speed = 0; s.zombies = [z];
  run(s, 1, {}, rnd); ok(s.zombies.length === 0 && s.score === 1 && s.headshots === 0, 'burning up in a fire is never a headshot'); }
// draughts: a drop that gives a heart back
{ const always = () => 0, never = () => 0.99;
  const s = L.newGame(); ok(L.dropKind(s, always) !== 'draught', 'no draught drops while every heart is full');
  s.lives = 2; ok(L.dropKind(s, always) === 'draught' && L.dropKind(s, never) !== 'draught', 'with a heart missing, a draught drops some of the time');
  s.drops.push({ id: 1, kind: 'draught', x: 5, y: 5, t: 1, life: 10 }); ok(L.dropKind(s, always) !== 'draught', 'never two draughts on the field at once');
  ok(T.draughtChance > 0 && T.draughtChance <= 0.25, 'draughts should stay rare');
  let n = 0; const rnd = seeded(53), t = L.newGame(); t.lives = 1; for (let i = 0; i < 4000; i++) if (L.dropKind(t, rnd) === 'draught') n++;
  ok(Math.abs(n / 4000 - T.draughtChance) < 0.03, 'draughts came up ' + (n / 40).toFixed(1) + '% of the time'); }
{ const s = L.newGame(), rnd = seeded(54); s.breakIn = 999; s.lives = 1; s.power = { kind: 'fire', left: 9 };
  s.drops = [{ id: 1, kind: 'draught', x: 100, y: 200, t: 1, life: T.dropLife }];
  L.blast(s, 100 + T.blast + T.dropR + 3, 200, 'rock', rnd); ok(s.lives === 1 && s.drops.length === 1, 'a near miss does not drink the draught');
  L.blast(s, 100, 200, 'rock', rnd);
  ok(s.lives === 2 && s.drops.length === 0 && s.events.some(e => e.type === 'heal' && e.lives === 2), 'a shot landing on a draught gives one heart back');
  ok(s.power && s.power.kind === 'fire' && s.power.left === 9, 'and it leaves the power-up in hand alone'); }
{ const s = L.newGame(), rnd = seeded(55); s.breakIn = 999; s.lives = 2;
  s.drops = [{ id: 1, kind: 'draught', x: 100, y: 200, t: 1, life: T.dropLife }, { id: 2, kind: 'bolt', x: 110, y: 200, t: 1, life: T.dropLife }];
  L.blast(s, 100, 200, 'rock', rnd); ok(s.lives === 3 && s.power && s.power.kind === 'bolt' && s.drops.length === 0, 'one shot can take a draught and a power-up together');
  s.drops = [{ id: 3, kind: 'draught', x: 100, y: 200, t: 1, life: T.dropLife }]; L.blast(s, 100, 200, 'rock', rnd); ok(s.lives === T.lives, 'hearts never go past full'); }
{ const s = L.newGame(), rnd = seeded(56); s.breakIn = 999; s.lives = 2; s.drops = [{ id: 1, kind: 'draught', x: 100, y: 200, t: 0, life: T.dropLife }];
  run(s, T.dropLife + 0.2, {}, rnd); ok(s.drops.length === 0 && s.lives === 2, 'an untouched draught fades away like any drop'); }
// a whole game: draughts turn up only when a heart is missing, and lives stay between 0 and 3
{ let seenDraught = 0, healed = 0, bad = 0;
  for (let seed = 1; seed <= 30; seed++) { const s = L.newGame(), rnd = seeded(seed * 91);
    for (let t = 0; t < 900 && !s.over; t += 1 / 30) { const before = s.lives; L.step(s, 1 / 30, bot(s), rnd);
      for (const e of s.events) { if (e.type === 'drop' && e.kind === 'draught') { seenDraught++; if (before >= T.lives) bad++; } if (e.type === 'heal') healed++; }
      if (s.lives < 0 || s.lives > T.lives || s.drops.filter(d => d.kind === 'draught').length > 1) bad++; s.events.length = 0; } }
  ok(seenDraught > 0 && healed > 0 && bad === 0, 'over 30 games draughts should drop (' + seenDraught + ') and be drunk (' + healed + ') without breaking the hearts');
  console.log('  30 bot games: ' + seenDraught + ' draughts dropped, ' + healed + ' drunk'); }

{ const s = L.newGame({ wave: 6 }), rnd = seeded(17); run(s, T.startDelay + 0.1, {}, rnd); ok(s.wave === 6 && s.wavesCleared === 5, 'the playtest start at a later wave should work'); }

if (problems.length) { console.log('PROBLEMS (' + problems.length + '):'); for (const p of [...new Set(problems)]) console.log('  - ' + p); process.exit(1); }
console.log('ALL GOOD: ' + checks + ' trebuchet checks passed');
