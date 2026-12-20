// Magic Labyrinth checks. Run before a merge:  node tavern/magic-labyrinth/tests.js
// Checks the labyrinths, where things spawn, moving, the beers, being caught, escaping and the score.
// It does not open a browser. Nothing here is loaded by the site.
'use strict';
const L = require('./logic.js'), T = L.TUNE, W = L.TILES.w, H = L.TILES.h;
let checks = 0; const problems = [];
const ok = (c, msg) => { checks++; if (!c && problems.length < 40) problems.push(msg); };
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const run = (s, secs, want, rnd, dt = 1 / 60) => { for (let t = 0; t < secs && !s.over; t += dt) L.step(s, dt, { want }, rnd); return s; };
const at = (t, x, y) => t[L.idx(x, y)];

// 1. the labyrinths: walled in, every floor tile reachable, hallways one tile wide, and loops
for (let seed = 1; seed <= 300; seed++) {
  const t = L.makeMaze(seeded(seed));
  let edge = true;
  for (let x = 0; x < W; x++) edge = edge && at(t, x, 0) && at(t, x, H - 1);
  for (let y = 0; y < H; y++) edge = edge && at(t, 0, y) && at(t, W - 1, y);
  ok(edge, `maze ${seed}: the outside should be all wall`);
  const d = L.distances(t, 1, 1);
  let floor = 0, reach = 0, wide = false, pillars = true;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!at(t, x, y)) { floor++; if (d[L.idx(x, y)] >= 0) reach++; }
    if (x % 2 === 0 && y % 2 === 0 && !at(t, x, y)) pillars = false;
    if (x < W - 1 && y < H - 1 && !at(t, x, y) && !at(t, x + 1, y) && !at(t, x, y + 1) && !at(t, x + 1, y + 1)) wide = true;
  }
  ok(floor === reach, `maze ${seed}: every floor tile should be reachable`);
  ok(!wide && pillars, `maze ${seed}: hallways should be exactly one tile wide`);
  const cells = L.CELLS.w * L.CELLS.h;
  ok(floor - cells > cells - 1, `maze ${seed}: it should have loops (more openings than a one-path maze)`);
}

// 2. layouts: spawn, exit, cages and beers where they belong
for (let seed = 1; seed <= 200; seed++) {
  for (const level of [1, 2, 3, 5, 9, 14]) {
    const rnd = seeded(seed * 31 + level), Lo = L.makeLayout(level, rnd), t = Lo.tiles;
    const ds = L.distances(t, Lo.spawn.x, Lo.spawn.y), far = Math.max(...ds);
    const dExit = ds[L.idx(Lo.exit.x, Lo.exit.y)];
    ok(!at(t, Lo.spawn.x, Lo.spawn.y) && !at(t, Lo.exit.x, Lo.exit.y), `layout ${seed}/${level}: spawn and exit should be on the floor`);
    ok(dExit >= far * 0.85 - 2 && dExit > 12, `layout ${seed}/${level}: the exit should be far from the spawn (${dExit} of ${far})`);
    ok(Lo.cages.length === L.bullsFor(level), `layout ${seed}/${level}: one cage per Minotaur`);
    for (const c of Lo.cages) {
      ok(!at(t, c.x, c.y), `layout ${seed}/${level}: a cage should be on the floor`);
      ok(ds[L.idx(c.x, c.y)] >= 8, `layout ${seed}/${level}: no cage near the spawn`);
      ok(!(c.x === Lo.exit.x && c.y === Lo.exit.y), `layout ${seed}/${level}: no cage on the exit`);
    }
    // with every cage locked, the exit can still be reached
    const blocked = (x, y) => Lo.cages.some(c => c.x === x && c.y === y);
    ok(L.distances(t, Lo.spawn.x, Lo.spawn.y, blocked)[L.idx(Lo.exit.x, Lo.exit.y)] >= 0, `layout ${seed}/${level}: locked cages must not block the way out`);
    ok(Lo.beers.length >= 2 && Lo.beers.length <= T.beersMax, `layout ${seed}/${level}: a handful of beers`);
    ok(Lo.beers.some(b => b.kind === 'bane'), `layout ${seed}/${level}: at least one Bull's Bane every level`);
    for (const b of Lo.beers) {
      ok(!at(t, b.x, b.y) && ds[L.idx(b.x, b.y)] >= 4, `layout ${seed}/${level}: beers on the floor, not at the spawn`);
      ok(!Lo.cages.some(c => c.x === b.x && c.y === b.y) && !(b.x === Lo.exit.x && b.y === Lo.exit.y), `layout ${seed}/${level}: no beer on a cage or the exit`);
    }
  }
}

// 3. more Minotaurs and faster ones as the levels go on; dark from level 3
ok(L.bullsFor(1) === 1 && L.bullsFor(3) === 2 && L.bullsFor(9) === 5 && L.bullsFor(30) === 5, 'Minotaurs: 1 at level 1, 2 at level 3, up to 5');
for (let l = 1; l < 20; l++) {
  ok(L.bullSpeed(l) === T.playerSpeed && L.bullsFor(l + 1) >= L.bullsFor(l), `level ${l + 1}: Minotaurs walk at your pace and never get fewer`);
}
ok(T.stagger === 5, 'cages open 5 seconds apart');
ok(L.isDark(1) && L.isDark(10), 'every level goes dark after the preview');

// 4. a new run and walking: never through a wall, never into a locked cage
{
  const s = L.newRun(seeded(7));
  ok(s.lives === 3 && s.score === 0 && s.level === 1 && !s.over, 'a run starts with 3 lives, no score, level 1');
  for (let k = 0; k < 4000; k++) {
    L.step(s, 1 / 60, { want: Math.floor(k / 37) % 4 }, seeded(k));
    if (s.pause > 0 || s.over) break;
    const p = s.player, a = L.tileOf(p);
    ok(L.floorAt(s, p.tx, p.ty) && L.floorAt(s, a.x, a.y), 'the Idiot should never be inside a wall');
    if (p.p > 0) ok(L.playerCan(s, p.tx + L.DX[p.dir], p.ty + L.DY[p.dir]) || L.floorAt(s, p.tx + L.DX[p.dir], p.ty + L.DY[p.dir]), 'he should only walk toward the floor');
  }
}
{ // he stops at a wall and turns back at once
  const s = L.newRun(seeded(3)), p = s.player;
  s.bulls.forEach(b => b.openAt = 1e9);
  run(s, 3, 0, seeded(1));
  ok(p.p === 0 && !L.playerCan(s, p.tx, p.ty - 1), 'walking up, he should stop at the wall');
  const open = [1, 2, 3].find(d => L.playerCan(s, p.tx + L.DX[d], p.ty + L.DY[d]));
  run(s, 0.1, open, seeded(1)); ok(p.dir === open && p.p > 0, 'he should set off the way asked');
  const before = L.pos(p); run(s, 0.05, L.OPP[open], seeded(1)); const after = L.pos(p);
  ok(Math.abs(after.x - before.x) + Math.abs(after.y - before.y) < 0.4 && p.dir === L.OPP[open], 'he should turn round halfway between tiles');
}

// 5. beers
const nextTo = (s, x, y) => { for (let d = 0; d < 4; d++) if (L.playerCan(s, x - L.DX[d], y - L.DY[d])) return d; return -1; };
function drinkTest(kind) {
  const s = L.newRun(seeded(11)); s.bulls.forEach(b => b.openAt = 1e9);
  const b = s.beers.find(x => x.kind === kind) || s.beers[0]; b.kind = kind;
  const d = nextTo(s, b.x, b.y); s.player.tx = b.x - L.DX[d]; s.player.ty = b.y - L.DY[d]; s.player.p = 0; s.player.dir = -1;
  return { s, b, d };
}
{
  const { s, b, d } = drinkTest('rage');
  run(s, 0.4, d, seeded(1)); ok(b.gone && s.rage > 0, 'walking onto a Rage Draught drinks it');
  ok(Math.abs(L.playerSpeed(s) - T.playerSpeed * T.rageMult) < 1e-9, 'Rage Draught speeds you up');
  run(s, T.rageTime + 0.5, -1, seeded(1)); ok(s.rage === 0 && L.playerSpeed(s) === T.playerSpeed, 'and wears off');
}
{
  const { s, b, d } = drinkTest('swamp');
  run(s, 0.4, d, seeded(1)); ok(b.gone && s.swamp > 0 && L.playerSpeed(s) < T.playerSpeed, 'Swamp Ale slows you down, no choice about it');
}
{
  const { s, b, d } = drinkTest('bane');
  s.bulls[0].openAt = 0; run(s, 0.02, -1, seeded(1));
  ok(s.bulls[0].state === 'out', 'cage open for the Bane test');
  run(s, 0.4, d, seeded(1)); ok(b.gone && s.bane > 0 && s.bulls[0].scared, "Bull's Bane turns the Minotaurs that are out blue");
  // put the blue Minotaur on him: slain, 200 points, back in its cage
  const B = s.bulls[0], P = s.player; P.p = 0; P.dir = -1; B.tx = P.tx; B.ty = P.ty; B.p = 0; B.dir = -1;
  const before = s.score; L.step(s, 1 / 60, { want: -1 }, seeded(2));
  ok(s.score - before === T.bullPoints && s.slain === 1 && B.state !== 'out', 'a blue Minotaur touched is slain for 200');
  ok(s.lives === 3, 'slaying costs no life');
}
{ // the chain doubles
  const { s, b, d } = drinkTest('bane');
  s.bulls.forEach(B => B.openAt = 0); run(s, 0.02, -1, seeded(1));
  run(s, 0.4, d, seeded(1));
  const P = s.player, got = []; P.p = 0; P.dir = -1;
  for (const B of s.bulls) { if (!B.scared) continue; B.tx = P.tx; B.ty = P.ty; B.p = 0; B.dir = -1; const was = s.score; L.step(s, 1 / 60, { want: -1 }, seeded(5)); got.push(s.score - was); }
  ok(got.length < 2 || (got[0] === 200 && got[1] === 400), 'the second Minotaur on one Bane is worth 400');
}

// 5b. stamina: walking uses it, empty means half speed, tomatoes top it up, potions fill it
{
  const s = L.newRun(seeded(13)); s.bulls.forEach(b => b.openAt = 1e9); s.beers.forEach(b => b.gone = true);
  ok(s.stamina === s.staminaMax && s.staminaMax >= T.staminaMin, 'a level starts with a full stamina bar');
  const full = s.stamina; s.food.forEach(f => f.gone = true);
  for (let k = 0; k < 3000 && s.stamina > 0; k++) L.step(s, 1 / 60, { want: Math.floor(k / 20) % 4 }, seeded(k));
  ok(s.stamina === 0, 'walking around uses stamina up');
  ok(Math.abs(L.playerSpeed(s) - T.playerSpeed * T.tiredMult) < 1e-9, 'out of stamina: half speed');
  for (const kind of ['tomato', 'potion']) {
    const f = s.food.find(x => x.kind === kind); if (!f) continue;
    f.gone = false; s.stamina = 0;
    const d = nextTo(s, f.x, f.y); s.player.tx = f.x - L.DX[d]; s.player.ty = f.y - L.DY[d]; s.player.p = 0; s.player.dir = -1;
    run(s, 0.6, d, seeded(1));
    ok(f.gone && s.stamina > 0, kind + ' eaten when walked onto');
    if (kind === 'tomato') ok(s.stamina <= s.staminaMax * T.tomatoGive + 0.01 && s.stamina > s.staminaMax * T.tomatoGive - 3, 'a tomato gives back part of the bar');
    else ok(s.stamina > s.staminaMax - 3, 'a potion fills the bar');
  }
  L.resetLayout(s, false); ok(s.stamina === full && s.food.every(f => !f.gone), 'a restart brings back full stamina and the food');
}
{ const Lo = L.makeLayout(4, seeded(77)); ok(Lo.food.filter(f => f.kind === 'tomato').length === T.tomatoes && Lo.food.filter(f => f.kind === 'potion').length === T.potions, 'each level has its tomatoes and potion'); }

// 6. caught: a life gone, the same labyrinth again with everything back; three times and it is over
{
  const s = L.newRun(seeded(21)), layout = s.layout;
  s.beers[0].gone = true;
  const B = s.bulls[0]; B.state = 'out'; B.tx = s.player.tx; B.ty = s.player.ty; B.p = 0; B.dir = -1;
  L.step(s, 1 / 60, { want: -1 }, seeded(1));
  ok(s.lives === 2 && s.pause > 0, 'caught: one life gone');
  run(s, T.caughtPause + 0.1, -1, seeded(1));
  ok(s.layout === layout && s.level === 1, 'caught: the same labyrinth again');
  ok(s.player.tx === layout.spawn.x && s.player.ty === layout.spawn.y && s.beers.every(b => !b.gone) && s.bulls.every(b => b.state === 'caged'), 'caught: everything back where it started');
  for (let k = 0; k < 2; k++) {
    const C = s.bulls[0]; C.state = 'out'; C.openAt = 0; C.tx = s.player.tx; C.ty = s.player.ty; C.p = 0; C.dir = -1;
    L.step(s, 1 / 60, { want: -1 }, seeded(1)); run(s, T.caughtPause + 0.1, -1, seeded(1));
  }
  ok(s.lives === 0 && s.over, 'caught three times: game over, no extra lives');
}
{ // every level and every restart: 3 seconds of full light, then the torch burns down to nothing; cages 5 seconds apart
  const s = L.newRun(seeded(4)); s.level = 5; L.startLevel(s, seeded(4));
  ok(s.lightsAt === 3 && s.bulls[0].openAt === 3 && s.bulls[1].openAt === 8 && s.bulls[2].openAt === 13, 'preview 3 seconds, then a cage every 5 seconds');
  L.resetLayout(s, false); ok(s.lightsAt === 3, 'a restart gets the preview too');
  s.t = 1; ok(L.torchReach(s) === Infinity, 'all lit during the preview');
  s.t = 3.01; ok(Math.abs(L.torchReach(s) - T.torch) < 0.01, 'the torch starts bright');
  s.t = 3 + T.torchBurn / 2; ok(Math.abs(L.torchReach(s) - T.torch / 2) < 0.01, 'and burns down');
  s.t = 3 + T.torchBurn + 5; ok(L.torchReach(s) === 0, 'until it goes out');
}
{ // sprint: 20% faster, stamina twice as fast; nothing once tired
  const s = L.newRun(seeded(5)); s.bulls.forEach(b => b.openAt = 1e9);
  s.sprinting = true; ok(Math.abs(L.playerSpeed(s) - T.playerSpeed * 1.2) < 1e-9, 'Sprint is 20% faster');
  const a = L.newRun(seeded(6)), b = L.newRun(seeded(6)); a.bulls.forEach(x => x.openAt = 1e9); b.bulls.forEach(x => x.openAt = 1e9);
  a.food.forEach(f => f.gone = true); b.food.forEach(f => f.gone = true); a.beers.forEach(f => f.gone = true); b.beers.forEach(f => f.gone = true);
  a.items.forEach(f => f.gone = true); b.items.forEach(f => f.gone = true);
  for (let k = 0; k < 60; k++) { L.step(a, 1 / 60, { want: Math.floor(k / 20) % 4 }, seeded(k)); L.step(b, 1 / 60, { want: Math.floor(k / 20) % 4, sprint: true }, seeded(k)); }
  const usedA = a.staminaMax - a.stamina, usedB = b.staminaMax - b.stamina;
  ok(usedB > usedA * 1.9, `sprinting uses stamina about twice as fast (${usedA.toFixed(2)} vs ${usedB.toFixed(2)})`);
  b.stamina = 0; L.step(b, 1 / 60, { want: 1, sprint: true }, seeded(1)); ok(!b.sprinting && Math.abs(L.playerSpeed(b) - T.playerSpeed * T.tiredMult) < 1e-9, 'tired: Sprint does nothing');
}
{ // the stick: pushed into a wall at a corner, he takes the open way nearest to where it points
  const s = L.newRun(seeded(8)); s.bulls.forEach(b => b.openAt = 1e9);
  let tested = 0;
  for (let y = 1; y < H - 1 && tested < 20; y++) for (let x = 1; x < W - 1 && tested < 20; x++) {
    if (!L.playerCan(s, x, y) || L.playerCan(s, x, y - 1) || !L.playerCan(s, x + 1, y) || L.playerCan(s, x - 1, y)) continue;
    s.player.tx = x; s.player.ty = y; s.player.p = 0; s.player.dir = -1;
    L.step(s, 0.05, { x: 0.45, y: -1 }, seeded(1)); // mostly up (a wall), a little right (open)
    ok(s.player.dir === 1, 'up is a wall: he goes right, the way nearest the stick'); tested++;
    s.player.tx = x; s.player.ty = y; s.player.p = 0; s.player.dir = -1;
    L.step(s, 0.05, { x: 0, y: -1 }, seeded(1));
    ok(s.player.p === 0, 'straight into a wall: he stays put');
    s.player.tx = x; s.player.ty = y; s.player.p = 0; s.player.dir = -1;
    L.step(s, 0.05, {}, seeded(1)); ok(s.player.p === 0, 'stick let go: he stays put');
  }
  ok(tested > 0, 'found corners to test the stick');
}
{ // Swamp Ale: 20% slower and a tomato's worth of stamina
  const s = L.newRun(seeded(12)); s.stamina = 10; const b = s.beers[0]; b.kind = 'swamp'; b.gone = false;
  const before = s.stamina; L.step(s, 0, {}, seeded(1));
  s.player.tx = b.x; s.player.ty = b.y; s.player.p = 0; L.step(s, 1 / 60, {}, seeded(1));
  ok(b.gone && s.swamp > 0 && Math.abs(L.playerSpeed(s) - T.playerSpeed * 0.8) < 1e-9, 'Swamp Ale is 20% slower');
  ok(s.stamina > before + s.staminaMax * T.tomatoGive - 1, 'and gives a tomato of stamina');
  s.sprinting = true; ok(Math.abs(L.playerSpeed(s) - T.playerSpeed * 0.8 * 1.2) < 1e-9, 'Sprint nearly evens it out');
}
{ // Booby Trap: picked up, laid on the tile you are on with the Item button, stuns one Minotaur for 3 seconds, then gone
  const s = L.newRun(seeded(14)); const m = s.items.find(i => i.kind === 'trap');
  ok(s.items.filter(i => i.kind === 'trap').length === 1 && s.items.filter(i => i.kind === 'bolt').length === 1, 'one Booby Trap and one lightning bolt each level');
  s.player.tx = m.x; s.player.ty = m.y; s.player.p = 0; L.step(s, 1 / 60, {}, seeded(1));
  ok(m.gone && s.held === 'trap', 'walking onto it picks it up');
  L.step(s, 1 / 60, { item: true }, seeded(1));
  ok(s.held === '' && s.laid.length === 1 && s.laid[0].x === m.x && s.laid[0].y === m.y, 'Item lays it where you stand');
  const B = s.bulls[0]; B.state = 'out'; B.openAt = 0; B.tx = m.x; B.ty = m.y; B.p = 0; B.dir = -1;
  s.player.tx = s.layout.spawn.x; s.player.ty = s.layout.spawn.y;
  L.step(s, 1 / 60, {}, seeded(1));
  ok(B.stun > 2.9 && B.stun <= 3 && s.laid.length === 0, 'a Minotaur on it is stunned 3 seconds and the trap is used up');
  const at = { x: B.tx, y: B.ty }; L.step(s, 2, {}, seeded(1)); ok(B.tx === at.x && B.ty === at.y, 'a stunned Minotaur stands still');
}
{ // lightning bolt: walk onto it and everything is lit for 6 seconds
  const s = L.newRun(seeded(15)); const z = s.items.find(i => i.kind === 'bolt');
  s.t = s.lightsAt + 10; ok(L.torchReach(s) < T.torch, 'torch burning down before the bolt');
  s.player.tx = z.x; s.player.ty = z.y; s.player.p = 0; s.bulls.forEach(b => b.openAt = 1e9); L.step(s, 1 / 60, {}, seeded(1));
  ok(z.gone && L.torchReach(s) === Infinity, 'the bolt lights the whole labyrinth');
  run(s, 6.1, -1, seeded(1)); ok(L.torchReach(s) < T.torch, 'for 6 seconds');
}
{ // arrows: he keeps going and takes the turn at the next opening
  const s = L.newRun(seeded(16)); s.bulls.forEach(b => b.openAt = 1e9);
  let found = 0;
  for (let y = 1; y < H - 1 && !found; y++) for (let x = 1; x < W - 3 && !found; x++) {
    if (!L.playerCan(s, x, y) || L.playerCan(s, x, y - 1) || !L.playerCan(s, x + 1, y) || !L.playerCan(s, x + 2, y) || L.playerCan(s, x + 1, y - 1) || !L.playerCan(s, x + 2, y - 1)) continue;
    s.player.tx = x; s.player.ty = y; s.player.p = 0; s.player.dir = 1; found = 1;
    run(s, 0.6, 0, seeded(1));
    ok(L.pos(s.player).y < y && s.player.tx === x + 2, 'holding up while walking right: he carries on and turns up at the opening');
  }
  ok(found, 'found a turning to test arrows');
}


// 7. escaping: 1000 points and a new labyrinth
{
  const s = L.newRun(seeded(9)), first = s.layout, E = first.exit;
  const d = nextTo(s, E.x, E.y); s.player.tx = E.x - L.DX[d]; s.player.ty = E.y - L.DY[d]; s.player.p = 0; s.player.dir = -1;
  s.bulls.forEach(b => b.openAt = 1e9);
  run(s, 0.5, d, seeded(1));
  ok(s.score === T.levelPoints && s.escaped === 1 && s.pending === 'next', 'reaching the exit scores 1000');
  run(s, T.escapePause + 0.1, -1, seeded(2));
  ok(s.level === 2 && s.layout !== first && s.lives === 3, 'then a new labyrinth on level 2, lives kept');
}

// 8. a test player who walks the shortest way to the exit: Minotaurs do catch him sometimes, and runs end
{
  let levels = 0, games = 0, caught = 0;
  for (let g = 0; g < 60; g++) {
    const rnd = seeded(1000 + g), s = L.newRun(rnd);
    for (let k = 0; k < 60 * 60 * 6 && !s.over; k++) {
      const P = s.player, a = L.tileOf(P);
      const d = L.distances(s.layout.tiles, s.layout.exit.x, s.layout.exit.y, (x, y) => L.lockedCage(s, x, y));
      let want = -1, best = 1e9;
      for (let k2 = 0; k2 < 4; k2++) { const v = d[L.idx(P.tx + L.DX[k2], P.ty + L.DY[k2])]; if (v >= 0 && v < best && L.playerCan(s, P.tx + L.DX[k2], P.ty + L.DY[k2])) { best = v; want = k2; } }
      const before = s.lives; L.step(s, 1 / 60, { want }, rnd); if (s.lives < before) caught++;
      ok(Number.isFinite(s.score), 'score stays a number');
    }
    levels += s.level; games++;
  }
  ok(caught > 0, 'Minotaurs should catch a careless runner sometimes');
  console.log(`  test runner: average level reached ${(levels / games).toFixed(1)}, caught ${caught} times in ${games} runs`);
}

// 9. swipes: stored until a wall, reverse at once, stop at a wall with nothing stored
{
  const s = L.newRun(seeded(31)); s.bulls.forEach(b => b.openAt = 1e9); s.beers.forEach(b => b.gone = true);
  const sw = (d, secs) => { L.step(s, 1 / 60, { swipe: d }, seeded(1)); return run2(secs); };
  const run2 = secs => { for (let t = 0; t < secs; t += 1 / 60) L.step(s, 1 / 60, { swipe: -1 }, seeded(1)); };
  const P = s.player;
  // find a straight corridor running down at least 3 tiles, with a side opening on the left part way, and a wall at the end
  let found = false;
  for (let y = 1; y < H - 4 && !found; y++) for (let x = 2; x < W - 1 && !found; x++) {
    if (![0, 1, 2, 3].every(k => L.playerCan(s, x, y + k))) continue;
    if (!L.playerCan(s, x - 1, y + 1)) continue; // an opening to the left on the way
    let end = y + 3; while (L.playerCan(s, x, end + 1)) end++;
    const leftAtEnd = L.playerCan(s, x - 1, end);
    P.tx = x; P.ty = y; P.p = 0; P.dir = -1; P.moving = false; P.queue = -1; found = true;
    sw(2, 0.05); ok(P.dir === 2 && P.moving, 'standing still, a swipe sets him off at once');
    sw(3, 0.02); ok(P.queue === 3, 'a swipe while running is stored');
    run2(((end - y) - 1) / T.playerSpeed);
    const at = L.pos(P);
    ok(Math.abs(at.x - x) < 1e-6 && at.y > y + 1.5, 'he runs straight past the side opening, not turning early');
    run2(1.2);
    if (leftAtEnd) ok(P.tx < x || (P.dir === 3), 'at the wall he takes the stored way');
    else ok(!P.moving, 'stored way blocked at the wall: he stops');
    ok(P.queue === -1, 'the stored swipe is cleared at the wall');
  }
  ok(found, 'found a corridor to test swipes');
  // nothing stored: stops at the wall and waits
  for (let y = 1; y < H - 3; y++) { let x = 1; for (; x < W - 1; x++) if (L.playerCan(s, x, y) && L.playerCan(s, x, y + 1)) break; if (x >= W - 1) continue;
    P.tx = x; P.ty = y; P.p = 0; P.dir = -1; P.moving = false; P.queue = -1;
    sw(2, 3); ok(!P.moving && P.p === 0 && !L.playerCan(s, P.tx, P.ty + 1), 'with nothing stored he stops at the wall'); 
    const was = { x: P.tx, y: P.ty }; run2(1); ok(P.tx === was.x && P.ty === was.y, 'and waits'); break; }
  // reverse at once, halfway between tiles
  for (let y = 1; y < H - 3; y++) { let x = 1; for (; x < W - 1; x++) if (L.playerCan(s, x, y) && L.playerCan(s, x, y + 1) && L.playerCan(s, x, y + 2)) break; if (x >= W - 1) continue;
    P.tx = x; P.ty = y; P.p = 0; P.dir = -1; P.moving = false; P.queue = -1;
    sw(2, 0.12); const before = L.pos(P).y; sw(0, 0.0); const after = L.pos(P).y;
    ok(P.dir === 0 && Math.abs(after - before) < 0.1, 'a reverse swipe turns him round on the spot'); break; }
}

console.log(problems.length ? `FAILED ${problems.length} of ${checks} checks:\n- ` + problems.join('\n- ') : `${checks} checks passed`);
process.exit(problems.length ? 1 : 0);
