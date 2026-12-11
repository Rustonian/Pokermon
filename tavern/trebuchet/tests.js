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
  s.zombies = [{ x: 100, y: 200 }, { x: 100 + reach - 1, y: 200 }, { x: 100, y: 200 + reach + 1 }, { x: 300, y: 50 }];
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
{ const scores = [];
  for (let seed = 1; seed <= 30; seed++) { const s = L.newGame(), rnd = seeded(seed * 17);
    for (let t = 0; t < 900 && !s.over; t += 1 / 30) { L.step(s, 1 / 30, bot(s), rnd); s.events.length = 0; }
    ok(s.over, 'the horde should win in the end'); ok(s.zombies.every(z => z.x >= F.edge && z.x <= F.w - F.edge), 'a zombie came in off the field');
    scores.push(s.score); }
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  ok(avg > 15, 'a decent player should take out more than 15 zombies on average (bot got ' + avg.toFixed(1) + ')');
  console.log('  bot average: ' + avg.toFixed(1) + ' points, best ' + Math.max(...scores));
}

// 8. enemy kinds by wave
{ const rnd = seeded(8), count = w => { const c = {}; for (let i = 0; i < 4000; i++) { const k = L.pickKind(w, rnd); c[k] = (c[k] || 0) + 1; } return c; };
  const w1 = count(1), w2 = count(2), w3 = count(3), w6 = count(6);
  ok(Object.keys(w1).join() === 'zombie', 'wave 1 should be zombies only');
  ok(w2.ghost > 400 && !w2.troll && !w2.stoneTroll, 'ghosts join in wave 2, trolls not yet');
  ok(w3.troll > 300 && !w3.stoneTroll, 'trolls join in wave 3, stone trolls not yet');
  ok(w6.stoneTroll > 200 && w6.zombie > w6.ghost && w6.zombie > w6.troll, 'stone trolls join in wave 6, zombies still the most');
  ok(!Object.keys(count(20)).includes('skeleton'), 'skeletons never walk in from the top');
}
ok(L.KINDS.ghost.speed === 1.5 * L.KINDS.zombie.speed, 'a ghost should be 1.5 times as fast as a zombie');
ok(L.KINDS.troll.hp === 2 && L.KINDS.stoneTroll.hp === 3 && L.KINDS.troll.speed < 1 && L.KINDS.troll.r > L.KINDS.zombie.r, 'trolls are big and slow: 2 hits, stone trolls 3');
// ghosts really do walk 1.5 times as fast once spawned
{ const s = L.newGame({ wave: 4 }), rnd = seeded(9); let z = 0, g = 0, nz = 0, ng = 0;
  for (let t = 0; t < 400; t += 1 / 30) { L.step(s, 1 / 30, {}, rnd); for (const e of s.zombies) if (!e.seen) { e.seen = 1; if (e.kind === 'zombie') { z += e.speed; nz++; } if (e.kind === 'ghost') { g += e.speed; ng++; } } s.events.length = 0; if (s.over) { s.lives = 3; s.over = false; } }
  ok(nz > 20 && ng > 5 && Math.abs((g / ng) / (z / nz) - 1.5) < 0.12, 'ghost speed came out ' + ((g / ng) / (z / nz)).toFixed(2) + ' times a zombie'); }

// 9. trolls take more than one hit
{ const s = L.newGame(), rnd = seeded(10);
  const tr = L.makeEnemy(s, 'troll', 100, 200), st = L.makeEnemy(s, 'stoneTroll', 250, 200); s.zombies = [tr, st];
  ok(L.blast(s, 100, 200, 'rock', rnd) === 0 && tr.hp === 1 && s.zombies.length === 2, 'one rock should only crack a troll');
  ok(L.blast(s, 100, 200, 'rock', rnd) === 1 && s.score === 2, 'the second rock finishes the troll for 2 points');
  L.blast(s, 250, 200, 'rock', rnd); L.blast(s, 250, 200, 'rock', rnd); ok(s.zombies.length === 1 && st.hp === 1, 'a stone troll survives 2 rocks');
  L.blast(s, 250, 200, 'rock', rnd); ok(s.zombies.length === 0 && s.score === 5, 'the third rock finishes it for 3 points'); }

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
{ const seen = new Set(); for (let i = 0; i < 300; i++) seen.add(L.randomPower(seeded(i))); ok(seen.size === 3 && seen.has('water') && !seen.has('bomb'), 'the three power-ups are fire, snowballs and water balloons; bombs are not one'); }
// the stronger power-ups
ok(T.powerTime >= 15 && T.fireLife >= 10 && T.bombBlast >= 2 * T.blast && T.iceReload <= 0.4, 'power-ups should be the stronger v3 versions');
{ const s = withPower('ice'), rnd = seeded(19); let shots = 0;
  for (let t = 0; t < 3; t += 1 / 60) { L.step(s, 1 / 60, {}, rnd); shots += s.events.filter(e => e.type === 'fire' && e.kind === 'ice').length; s.events.length = 0; }
  ok(shots >= 7, 'snowballs should fire on their own (' + shots + ' in 3 seconds)'); }
{ const s = withPower('fire'), rnd = seeded(20); L.blast(s, 100, 200, 'fire', rnd); run(s, T.fireLife - 0.5, {}, rnd); ok(s.fires.length === 1, 'the fire should still burn near the end of its life'); }
{ const s = withPower('ice'), rnd = seeded(13);
  ok(L.fire(s) && s.rocks[0].kind === 'ice' && s.reload === T.iceReload, 'ice throws snowballs that reload fast');
  const tr = L.makeEnemy(s, 'troll', 100, 200); tr.speed = 30; s.zombies = [tr, L.makeEnemy(s, 'zombie', 100 + T.iceBlast + 5, 200), L.makeEnemy(s, 'zombie', 100 + T.iceBlast + 20, 200)];
  L.blast(s, 100, 200, 'ice', rnd);
  ok(tr.hp === 1 && tr.frozen === T.freezeTime, 'a snowball should hurt and freeze a troll');
  ok(s.zombies.length === 2, 'a snowball is small: it should get the zombie at its edge but not the one past it');
  run(s, T.freezeTime - 0.2, {}, rnd); ok(tr.y === 200, 'a frozen troll should not move'); run(s, 0.5, {}, rnd); ok(tr.y > 200, 'it thaws and walks again'); }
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
{ const s = withPower('ice'), rnd = seeded(33); run(s, 1, {}, rnd); ok(L.bomb(s) && s.bombs === 2, 'a bomb can be thrown between snowballs'); }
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
{ const s = L.newGame({ wave: 6 }), rnd = seeded(17); run(s, T.startDelay + 0.1, {}, rnd); ok(s.wave === 6 && s.wavesCleared === 5, 'the playtest start at a later wave should work'); }

if (problems.length) { console.log('PROBLEMS (' + problems.length + '):'); for (const p of [...new Set(problems)]) console.log('  - ' + p); process.exit(1); }
console.log('ALL GOOD: ' + checks + ' trebuchet checks passed');
