// The Legend of Pip checks. Run before a merge:  node tavern/pip/tests.js
// Checks the room generator, chests and their odds, hearts, backstep-and-fire, enemies, the door, scoring and game over.
// It does not open a browser. Nothing here is loaded by the site.
'use strict';
const L = require('./logic.js'), T = L.TUNE, R = L.ROOM, K = L.KINDS;
// the older checks below count in game seconds with no power-up drops. Section 15 puts the real pace and drops back.
const PACE = T.pace, DROP = T.dropChance;
T.pace = 1; T.dropChance = 0;
const ghost = (x, y, extra = {}) => Object.assign(L.makeEnemy('ghost', x, y, () => 0.5), { stun: 0 }, extra);
let checks = 0; const problems = [];
const ok = (c, msg) => { checks++; if (!c) problems.push(msg); };
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const run = (s, secs, input = {}, rnd = Math.random, dt = 1 / 60) => { const ev = []; for (let t = 0; t < secs && !s.over; t += dt) { L.step(s, dt, input, rnd); ev.push(...s.events); } return ev; };
const clearRoom = s => { s.room.enemies = []; L.step(s, 1 / 60, {}); };
// stand Pip next to a chest, on whichever side is open, and walk her into it
function bump(s, ch) {
  for (const [dir, dc, dr] of [['up', 0, 1], ['down', 0, -1], ['left', 1, 0], ['right', -1, 0]]) {
    const c = ch.c + dc, r = ch.r + dr;
    if (s.room.grid[r] && s.room.grid[r][c] === L.FLOOR) { s.pip.x = c + 0.5; s.pip.y = r + 0.5; return run(s, 0.4, { dir }); }
  }
  throw new Error('chest with no open side');
}

// 1. the room generator, over many rooms
{ const rnd = seeded(7); let last = null; const layouts = new Set(), colors = new Set(), kinds = new Set(); let mixed = 0;
  for (let i = 0; i < 400; i++) {
    const room = L.newRoom(i, rnd, last), g = room.grid;
    layouts.add(room.layout); colors.add(room.palette.name);
    if (last) ok(room.palette.name !== last.name, `room ${i}: two rooms in a row should not share a color`);
    last = room.palette;
    ok(g.length === R.rows && g.every(row => row.length === R.cols), `room ${i}: grid should be ${R.cols} x ${R.rows}`);
    let ring = true;
    for (let r = 0; r < R.rows; r++) for (let c = 0; c < R.cols; c++)
      if ((r === 0 || c === 0 || r === R.rows - 1 || c === R.cols - 1) && !(c === L.DOOR.c && r === L.DOOR.r) && g[r][c] !== L.WALL) ring = false;
    ok(ring, `room ${i}: the outer ring should be wall`);
    ok(g[L.DOOR.r][L.DOOR.c] === L.DOORT && !room.door.open, `room ${i}: the door should be in the top wall and locked`);
    ok(g[L.START.r][L.START.c] === L.FLOOR, `room ${i}: Pip should start on floor`);
    const reach = L.distances(g, L.START.c, L.START.r);
    let floors = 0;
    for (let r = 0; r < R.rows; r++) for (let c = 0; c < R.cols; c++) if (g[r][c] === L.FLOOR) floors++;
    ok(reach.size === floors, `room ${i}: every floor tile should be walkable from the start`);
    ok(reach.has((L.DOOR.r + 1) * R.cols + L.DOOR.c), `room ${i}: Pip should be able to walk to the door`);
    ok(room.chests.length === 3, `room ${i}: there should be 3 chests`);
    ok(room.chests.every((ch, j) => ch.c === L.CHEST_SPOTS[j][0] && ch.r === L.CHEST_SPOTS[j][1]), `room ${i}: the chests should sit in a row in the middle of the room`);
    ok(room.chests.filter(ch => ch.item === 'key').length === 1, `room ${i}: exactly one chest should hold the key`);
    for (const ch of room.chests) {
      ok(g[ch.r][ch.c] === L.CHEST, `room ${i}: a chest should sit on its tile`);
      ok(Object.values(L.DIRS).some(d => reach.has((ch.r + d.y) * R.cols + ch.c + d.x)), `room ${i}: every chest should have a side Pip can reach`);
      ok(['key', 'heart', 'potion', 'poison', 'applause'].includes(ch.item), `room ${i}: unknown chest item ${ch.item}`);
    }
    ok(room.enemies.length === T.enemies, `room ${i}: there should be ${T.enemies} enemies`);
    for (const e of room.enemies) { kinds.add(e.kind); ok(e.hp === K[e.kind].hp, `room ${i}: a ${e.kind} should start with ${K[e.kind].hp} hp`); }
    if (new Set(room.enemies.map(e => e.kind)).size > 1) mixed++;
    for (const e of room.enemies) {
      const d = reach.get(Math.floor(e.y) * R.cols + Math.floor(e.x));
      ok(d !== undefined && d >= T.spawnDistance, `room ${i}: enemies should start on reachable floor, away from Pip`);
    }
  }
  ok(layouts.size === L.LAYOUTS.length, 'every layout should come up');
  ok(kinds.size === Object.keys(K).length, 'every enemy kind should come up');
  ok(mixed > 300, `most rooms should mix more than one kind of enemy (got ${mixed} of 400)`);
  ok(colors.size === L.PALETTES.length, 'every color should come up');
}

// 2. chest odds: heart 50%, potion 30%, poison 10%, applause 10%
{ const rnd = seeded(11), n = 200000, count = {};
  for (let i = 0; i < n; i++) { const it = L.rollChestItem(rnd); count[it] = (count[it] || 0) + 1; }
  for (const o of L.CHEST_ODDS) ok(Math.abs(count[o.item] / n - o.chance) < 0.01, `${o.item} should come up about ${o.chance * 100}% (got ${(count[o.item] / n * 100).toFixed(1)}%)`);
  ok(!count.key, 'the odds roll should never make a key');
  ok(Math.abs(L.CHEST_ODDS.reduce((a, o) => a + o.chance, 0) - 1) < 1e-9, 'the odds should add up to 100%');
}

// 3. backstep and fire
{ const s = L.newGame(seeded(3)); s.room.enemies = [];
  ok(s.pip.aim === 'up' && L.shotDirection(s.pip) === 'up', 'Pip should start aiming up, at the door');
  for (const [move, want] of [['down', 'up'], ['up', 'down'], ['left', 'right'], ['right', 'left']]) {
    s.pip.x = 7.5; s.pip.y = 5.5; s.room.grid[5][7] = L.FLOOR; s.arrows = []; s.pip.sinceShot = 99;
    L.step(s, 1 / 60, { dir: move, firePressed: true, fire: true });
    ok(s.arrows.length === 1 && s.arrows[0].dir === want, `walking ${move} should shoot ${want}`);
    s.arrows = []; s.pip.sinceShot = 99;
    L.step(s, 1 / 60, { firePressed: true, fire: true });
    ok(s.arrows.length === 1 && s.arrows[0].dir === want, `standing still after shooting ${want} should shoot ${want} again`);
  }
  // walking without firing does not change where she shoots when she stops
  s.arrows = []; s.pip.sinceShot = 99; s.pip.aim = 'left';
  L.step(s, 1 / 60, { dir: 'up' }); L.step(s, 1 / 60, {});
  L.step(s, 1 / 60, { firePressed: true });
  ok(s.arrows[0] && s.arrows[0].dir === 'left', 'standing still should shoot the way she last shot, not the way she last walked');
  ok(Object.keys(L.DIRS).length === 4, 'four directions only, no diagonals');
}

// 4. arrows are unlimited, holding fires steadily, tapping can fire faster
{ const s = L.newGame(seeded(4)); s.room.enemies = [];
  const held = run(s, 3, { fire: true }).filter(e => e.type === 'shoot').length;
  ok(Math.abs(held - 3 / T.holdGap) <= 1.5, `holding fire for 3 seconds should shoot about ${Math.round(3 / T.holdGap)} arrows (got ${held})`);
  const s2 = L.newGame(seeded(4)); s2.room.enemies = []; let taps = 0;
  for (let f = 0; f < 180; f++) { L.step(s2, 1 / 60, { fire: true, firePressed: f % 8 === 0 }); taps += s2.events.filter(e => e.type === 'shoot').length; }
  ok(taps > held, 'tapping should shoot faster than holding');
  const s3 = L.newGame(seeded(5)); s3.room.enemies = [];
  const lots = run(s3, 120, { fire: true }).filter(e => e.type === 'shoot').length;
  ok(lots > 350, 'arrows should never run out');
}

// 5. arrows stop at walls and hurt enemies
{ const s = L.newGame(seeded(6)); s.room.enemies = [];
  run(s, 0.1, { firePressed: true, fire: true });
  run(s, 2.5, {});
  ok(s.arrows.length === 0, 'an arrow should be gone after it hits a wall');
  const s2 = L.newGame(seeded(6)); const g = s2.room.grid;
  for (let r = 1; r < 9; r++) g[r][7] = L.FLOOR;
  s2.room.enemies = [ghost(7.5, 4.5, { stun: 99 })];
  const ev = [];
  for (let i = 0; i < K.ghost.hp; i++) { s2.pip.sinceShot = 99; ev.push(...run(s2, 0.8, { firePressed: true })); }
  ok(ev.filter(e => e.type === 'hit').length === K.ghost.hp, `a ghost should take ${K.ghost.hp} arrows`);
  ok(ev.some(e => e.type === 'enemyDown') && s2.room.enemies.length === 0, 'the enemy should be gone after its last arrow');
  ok(ev.some(e => e.type === 'roomSafe') && s2.room.safe, 'beating the last enemy should make the room safe');
}

// 6. enemies cost a heart on touch, with a short safe time after
{ const s = L.newGame(seeded(8));
  s.room.enemies = [ghost(s.pip.x, s.pip.y - 0.5)];
  const ev = run(s, 0.1, {});
  ok(s.pip.hearts === T.hearts - 1 && ev.filter(e => e.type === 'hurt').length === 1, 'touching an enemy should cost one heart');
  s.room.enemies[0].x = s.pip.x; s.room.enemies[0].y = s.pip.y - 0.4; s.room.enemies[0].stun = 0;
  run(s, 0.1, {});
  ok(s.pip.hearts === T.hearts - 1, 'Pip should not lose another heart right after a hit');
  ok(s.room.enemies[0].stun > 0 || Math.hypot(s.room.enemies[0].x - s.pip.x, s.room.enemies[0].y - s.pip.y) > T.pipR + K.ghost.r, 'an enemy should back off after a hit');
}

// 7. enemies find their way to Pip
{ let reached = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s = L.newGame(seeded(seed)); const e0 = s.room.enemies[0]; s.room.enemies = [ghost(e0.x, e0.y)];
    const ev = run(s, 20, {}, seeded(seed));
    if (ev.some(e => e.type === 'hurt')) reached++;
  }
  ok(reached >= 28, `a ghost should find its way to Pip in nearly every room (got ${reached} of 30)`);
}

// 8. chests: locked until the room is clear, key opens the door and the rest are lost
{ const s = L.newGame(seeded(9)), ch = s.room.chests.find(c => c.item !== 'key');
  for (const e of s.room.enemies) e.stun = 999;
  const ev = bump(s, ch);
  ok(!ch.opened && ev.some(e => e.type === 'chestLocked'), 'chests should stay shut while enemies are left');
  clearRoom(s);
  bump(s, ch);
  ok(ch.opened, 'walking into a chest should open it once the room is clear');
  const keyChest = s.room.chests.find(c => c.item === 'key'), third = s.room.chests.find(c => !c.opened && c.item !== 'key');
  ok(!s.room.door.open, 'the door should stay locked before the key');
  const ev2 = bump(s, keyChest);
  ok(s.room.hasKey && s.room.door.open && ev2.some(e => e.type === 'doorOpen'), 'the key should unlock the door');
  ok(third.lost && !third.opened, 'unopened chests should be lost once the key is found');
  bump(s, third);
  ok(!third.opened, 'a lost chest should not open');
}

// 9. what each chest item does
{ const make = (item, hearts) => {
    const s = L.newGame(seeded(12)); clearRoom(s); s.pip.hearts = hearts;
    const ch = s.room.chests.find(c => c.item !== 'key'); ch.item = item; bump(s, ch); return s;
  };
  ok(make('heart', 2).pip.hearts === 3, 'a heart should add one heart');
  ok(make('heart', 4).pip.hearts === 4, 'a heart should never go above 4');
  ok(make('potion', 1).pip.hearts === 4, 'a potion should heal to full');
  ok(make('poison', 3).pip.hearts === 2, 'poison should cost a heart');
  const a = make('applause', 3);
  ok(a.pip.hearts === 3 && !a.over, 'applause should do nothing');
  const p = make('poison', 1);
  ok(p.over && p.pip.hearts === 0, 'poison on the last heart should end the run');
}

// 10. through the door: score, new room, new color, hearts carried over
{ const s = L.newGame(seeded(13)); clearRoom(s);
  const keyChest = s.room.chests.find(c => c.item === 'key'); bump(s, keyChest);
  const oldRoom = s.room; s.pip.hearts = 3;
  s.pip.x = L.DOOR.c + 0.5; s.pip.y = L.DOOR.r + 1.5;
  const ev = [];
  for (let f = 0; f < 60 && !s.roomsCleared; f++) { L.step(s, 1 / 60, { dir: 'up' }); ev.push(...s.events); }
  ok(s.roomsCleared === 1 && ev.some(e => e.type === 'roomClear'), 'walking through the open door should clear the room');
  ok(s.room !== oldRoom && s.room.palette.name !== oldRoom.palette.name, 'the next room should be new, in a new color');
  ok(s.pip.hearts === 3, 'hearts should carry into the next room');
  ok(Math.floor(s.pip.y) === L.START.r && !s.room.door.open && s.room.enemies.length === T.enemies, 'Pip should start the new room at the bottom with the door locked');
  // a locked door is a wall
  const s2 = L.newGame(seeded(14)); clearRoom(s2);
  s2.pip.x = L.DOOR.c + 0.5; s2.pip.y = L.DOOR.r + 1.5; run(s2, 1, { dir: 'up' });
  ok(s2.roomsCleared === 0 && s2.pip.y > 1, 'Pip should not pass a locked door');
}

// 11. Pip can line up with a one-tile gap without diagonals
{ const s = L.newGame(seeded(15)); clearRoom(s); s.room.door.open = true;
  const g = s.room.grid; for (let r = 1; r < 10; r++) for (let c = 1; c < 14; c++) g[r][c] = L.FLOOR;
  s.pip.x = L.DOOR.c + 0.5 + 0.35; s.pip.y = 2.5;
  run(s, 1, { dir: 'up' });
  ok(s.roomsCleared === 1, 'walking up slightly off center should still slip through the door');
}

// 12. game over and a fresh game
{ const s = L.newGame(seeded(16)); s.pip.hearts = 1; s.roomsCleared = 5;
  s.room.enemies = [ghost(s.pip.x, s.pip.y - 0.3)];
  const ev = run(s, 0.2, {});
  ok(s.over && ev.some(e => e.type === 'gameOver' && e.rooms === 5), 'losing the last heart should end the run with the score');
  L.step(s, 1 / 60, { dir: 'left', fire: true, firePressed: true });
  ok(s.events.length === 0, 'nothing should happen after game over');
  const fresh = L.newGame(seeded(17));
  ok(fresh.pip.hearts === 4 && fresh.roomsCleared === 0 && !fresh.over, 'play again should start with 4 hearts and no rooms');
}

// 13. Pip never ends up inside a wall
{ const rnd = seeded(18); let inside = 0;
  for (let seed = 0; seed < 20; seed++) {
    const s = L.newGame(seeded(100 + seed)); s.room.enemies = [];
    for (let f = 0; f < 900; f++) {
      if (f % 20 === 0) s._dir = ['up', 'down', 'left', 'right', null][Math.floor(rnd() * 5)];
      L.step(s, 1 / 60, { dir: s._dir });
      const p = s.pip;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
        if (L.solid(s, Math.floor(p.x + dx * T.pipR * 0.98), Math.floor(p.y + dy * T.pipR * 0.98), true)) inside++;
    }
  }
  ok(inside === 0, `Pip should never overlap a wall (found ${inside} times)`);
}

// 14. the enemy kinds move their own ways
// an open room with one enemy and Pip parked in a corner, nothing else moving
function arena(seed, kind, x, y, rocks = []) {
  const s = L.newGame(seeded(seed)), g = s.room.grid;
  for (let r = 1; r < R.rows - 1; r++) for (let c = 1; c < R.cols - 1; c++) g[r][c] = L.FLOOR;
  for (const [c, r] of rocks) g[r][c] = L.WALL;
  s.room.chests = [];
  s.pip.x = 1.5; s.pip.y = 9.5; s.pip.hurt = 9999;
  const e = L.makeEnemy(kind, x, y, seeded(seed + 1)); e.stun = 0;
  s.room.enemies = [e];
  return s;
}
const inWall = (s, e) => { const r = K[e.kind].r * 0.98; return [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([dx, dy]) => L.solid(s, Math.floor(e.x + dx * r), Math.floor(e.y + dy * r), false)); };

// ghosts close in on Pip; blobs drift her way too, but at an angle, never straight at her
{ let ghostCloser = 0, blobCloser = 0, offLine = 0, samples = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const g = arena(seed, 'ghost', 12.5, 2.5), b = arena(seed, 'blob', 12.5, 2.5), be = b.room.enemies[0];
    const d0 = Math.hypot(12.5 - 1.5, 2.5 - 9.5);
    run(g, 5, {}, seeded(seed));
    const rnd = seeded(seed);
    for (let f = 0; f < 480; f++) {
      L.step(b, 1 / 60, {}, rnd);
      const toPip = Math.atan2(b.pip.y - be.y, b.pip.x - be.x), heading = Math.atan2(be.vy, be.vx);
      let diff = Math.abs(toPip - heading); if (diff > Math.PI) diff = 2 * Math.PI - diff;
      offLine += diff; samples++;
    }
    if (Math.hypot(g.room.enemies[0].x - 1.5, g.room.enemies[0].y - 9.5) < d0 - 3) ghostCloser++;
    if (Math.hypot(be.x - 1.5, be.y - 9.5) < d0 - 3) blobCloser++;
  }
  ok(ghostCloser === 20, `ghosts should head for Pip (${ghostCloser} of 20)`);
  ok(blobCloser >= 14, `blobs should drift toward Pip (${blobCloser} of 20 got closer)`);
  ok(offLine / samples > 0.35, `blobs should come at an angle, not straight like a ghost (average ${(offLine / samples).toFixed(2)} radians off)`);
}

// blobs bounce off walls and change direction on their own
{ let bounces = 0, turns = 0, stuck = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const s = arena(seed, 'blob', 7.5, 5.5, [[4, 4], [10, 6], [7, 3]]), e = s.room.enemies[0], rnd = seeded(seed);
    let last = [e.vx, e.vy];
    for (let f = 0; f < 1200; f++) {
      L.step(s, 1 / 60, {}, rnd);
      if (e.vx !== last[0] || e.vy !== last[1]) { if (e.bounce > 0.14) bounces++; else turns++; }
      last = [e.vx, e.vy];
      if (inWall(s, e)) stuck++;
    }
  }
  ok(bounces > 30, `blobs should bounce off walls (${bounces})`);
  ok(turns > 30, `blobs should pick new random directions (${turns})`);
  ok(stuck === 0, `a blob should never end up inside a wall (${stuck})`);
}

// frogs sit, then hop about 2 tiles in a straight line
{ let hops = 0, straight = 0, sitting = 0, frames = 0, stuck = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const s = arena(seed, 'frog', 7.5, 5.5), e = s.room.enemies[0], rnd = seeded(seed);
    let from = null;
    for (let f = 0; f < 1200; f++) {
      const wasHopping = !!e.hop, x = e.x, y = e.y;
      L.step(s, 1 / 60, {}, rnd);
      frames++;
      if (!wasHopping && !e.hop && x === e.x && y === e.y) sitting++;
      if (!wasHopping && e.hop) from = [e.x, e.y];
      if (wasHopping && !e.hop && from) {
        hops++;
        const dx = Math.abs(e.x - from[0]), dy = Math.abs(e.y - from[1]);
        if (Math.min(dx, dy) < 0.05 && Math.max(dx, dy) > 1.3 && Math.max(dx, dy) < 2.2) straight++;
        from = null;
      }
      if (inWall(s, e)) stuck++;
    }
  }
  ok(hops > 60, `frogs should hop often (${hops})`);
  ok(straight / hops > 0.8, `most hops should go about 2 tiles in a straight line (${straight} of ${hops})`);
  ok(sitting / frames > 0.5, 'frogs should spend most of their time sitting still');
  ok(stuck === 0, `a frog should never end up inside a wall (${stuck})`);
}

// bats fly straight lines to the outer wall, over rocks, and only turn at the wall
{ let flights = 0, wallTurns = 0, badMoves = 0, overRock = 0, outside = 0;
  const rocks = []; for (let c = 3; c <= 11; c++) rocks.push([c, 5]);
  for (let seed = 1; seed <= 10; seed++) {
    const s = arena(seed, 'bat', 7.5, 3.5, rocks), e = s.room.enemies[0], rnd = seeded(seed), lo = 1 + K.bat.r;
    let dir = e.dir;
    for (let f = 0; f < 1200; f++) {
      const x = e.x, y = e.y;
      L.step(s, 1 / 60, {}, rnd);
      if (e.x !== x && e.y !== y) badMoves++;  // never diagonal
      if (e.dir !== dir) {
        flights++;
        if (x <= lo + 0.01 || y <= lo + 0.01 || x >= R.cols - 1 - K.bat.r - 0.01 || y >= R.rows - 1 - K.bat.r - 0.01) wallTurns++;
        dir = e.dir;
      }
      if (s.room.grid[Math.floor(e.y)][Math.floor(e.x)] === L.WALL && Math.floor(e.y) === 5) overRock++;
      if (e.x < lo - 1e-6 || e.y < lo - 1e-6 || e.x > R.cols - 1 - K.bat.r + 1e-6 || e.y > R.rows - 1 - K.bat.r + 1e-6) outside++;
    }
  }
  ok(flights > 40, `bats should keep flying wall to wall (${flights} turns)`);
  ok(wallTurns === flights, `bats should only turn at the outer wall (${wallTurns} of ${flights})`);
  ok(badMoves === 0, `bats should fly in straight lines (${badMoves} diagonal moves)`);
  ok(overRock > 0, 'bats should fly over rocks');
  ok(outside === 0, 'bats should never leave the room');
  ok(K.bat.hp === 1, 'one arrow should beat a bat');
}

// every kind can hurt Pip and be beaten by arrows
for (const kind of Object.keys(K)) {
  const s = arena(30, kind, 1.5, 8.5); s.pip.hurt = 0; s.room.enemies[0].stun = 0;
  if (kind === 'bat') s.room.enemies[0].dir = 'down';
  if (kind === 'frog') { s.room.enemies[0].x = 1.5; s.room.enemies[0].y = 9.5 - 0.5; }
  if (kind === 'blob') { s.room.enemies[0].vx = 0; s.room.enemies[0].vy = 1; }
  const ev = run(s, 2, {});
  ok(ev.some(e => e.type === 'hurt'), `a ${kind} should cost Pip a heart on touch`);
  const s2 = arena(31, kind, 7.5, 3.5); s2.room.enemies[0].stun = 999;
  s2.pip.x = 7.5; s2.pip.y = 8.5; s2.pip.aim = 'up';
  const ev2 = []; for (let i = 0; i < K[kind].hp; i++) { s2.pip.sinceShot = 99; ev2.push(...run(s2, 0.8, { firePressed: true })); }
  ok(ev2.some(e => e.type === 'enemyDown' && e.kind === kind) && s2.room.enemies.length === 0, `a ${kind} should go down after ${K[kind].hp} arrow(s)`);
}

// 15. pace, power-up drops, magic and the three power-ups
T.pace = PACE; T.dropChance = DROP;

// everything runs 30% slower
{ ok(Math.abs(T.pace - 0.7) < 1e-9, 'the game should run at 70% speed');
  const s = arena(40, 'ghost', 12.5, 1.5); s.room.enemies = []; s.pip.x = 1.5; s.pip.y = 5.5;
  run(s, 1, { dir: 'right' });
  ok(Math.abs((s.pip.x - 1.5) - T.pipSpeed * T.pace) < 0.1, `Pip should walk ${(T.pipSpeed * T.pace).toFixed(2)} tiles a second (walked ${(s.pip.x - 1.5).toFixed(2)})`);
  const s2 = arena(41, 'ghost', 12.5, 1.5); s2.room.enemies = [];
  const shots = run(s2, 6, { fire: true }).filter(e => e.type === 'shoot').length;
  ok(Math.abs(shots - 6 * T.pace / T.holdGap) <= 1.5, `holding fire should shoot 30% fewer arrows a second (got ${shots} in 6 s)`);
  const g = arena(42, 'ghost', 12.5, 2.5), e = g.room.enemies[0], x0 = e.x, y0 = e.y;
  run(g, 1, {});
  ok(Math.hypot(e.x - x0, e.y - y0) < K.ghost.speed * T.pace + 0.05, 'enemies should move 30% slower too');
}

// about 1 in 4 beaten enemies leaves a power-up, always on open floor
{ let drops = 0; const kinds = new Set(); const n = 2000;
  for (let i = 0; i < n; i++) {
    const s = arena(1000 + i, 'ghost', 7.5, 5.5), rnd = seeded(5000 + i);
    s.room.enemies[0].hp = 1;
    s.events = [];
    // beat it directly, the way an arrow does
    const e = s.room.enemies[0];
    L.step(s, 1 / 60, {}, rnd); // settle
    s.pip.x = e.x; s.pip.y = Math.min(9.5, e.y + 3); s.pip.aim = 'up'; s.pip.sinceShot = 99; e.stun = 99;
    run(s, 1.5, { firePressed: true }, rnd);
    if (s.room.pickups.length) { drops++; const u = s.room.pickups[0]; kinds.add(u.power); ok(s.room.grid[Math.floor(u.y)][Math.floor(u.x)] === L.FLOOR, 'a power-up should land on open floor'); }
  }
  ok(Math.abs(drops / n - T.dropChance) < 0.04, `about ${T.dropChance * 100}% of enemies should drop a power-up (got ${(drops / n * 100).toFixed(1)}%)`);
  ok(kinds.size === Object.keys(L.POWERS).length, 'every power-up should turn up');
  // a bat beaten over a rock drops on the floor next to it
  const s = arena(77, 'bat', 7.5, 5.5, [[7, 5]]), e = s.room.enemies[0];
  T.dropChance = 1; e.hp = 1; e.stun = 99; e.x = 7.5; e.y = 5.05;
  s.arrows.push({ x: 7.5, y: 4.6, vx: 0, vy: 1, dir: 'down', age: 0 });
  L.step(s, 1 / 60, {}, seeded(1));
  T.dropChance = DROP;
  ok(s.room.pickups.length === 1 && s.room.grid[Math.floor(s.room.pickups[0].y)][Math.floor(s.room.pickups[0].x)] === L.FLOOR, 'a bat beaten over a rock should drop on the floor beside it');
}

// picking up: replaces the last power-up, fills magic, magic runs out, unclaimed ones fade away
{ const s = arena(50, 'ghost', 12.5, 1.5); s.room.enemies = []; s.pip.x = 3.5; s.pip.y = 5.5;
  s.room.pickups.push({ x: 4.5, y: 5.5, power: 'triple', life: T.pickupLife });
  const ev = run(s, 0.5, { dir: 'right' });
  ok(s.pip.power === 'triple' && ev.some(e => e.type === 'power'), 'walking over a power-up should pick it up');
  ok(s.room.pickups.length === 0, 'a picked-up power-up should be gone from the floor');
  s.pip.magic = 3;
  s.room.pickups.push({ x: s.pip.x + 1, y: 5.5, power: 'explosive', life: T.pickupLife });
  run(s, 0.4, { dir: 'right' });
  ok(s.pip.power === 'explosive' && s.pip.magic > T.magicTime - 0.5, 'a new power-up should replace the old one and fill the magic bar');
  const ev2 = run(s, T.magicTime / T.pace + 0.5, {});
  ok(s.pip.power === null && ev2.some(e => e.type === 'powerOut'), 'when magic runs out Pip should be back to plain arrows');
  s.room.pickups.push({ x: 12.5, y: 8.5, power: 'beam', life: T.pickupLife });
  run(s, T.pickupLife / T.pace + 0.5, {});
  ok(s.room.pickups.length === 0, 'a power-up left on the floor should fade away');
  const s2 = arena(51, 'ghost', 12.5, 1.5); s2.room.enemies = []; s2.room.pickups.push({ x: 9.5, y: 9.5, power: 'beam', life: 9 });
  s2.room.door.open = true; s2.pip.x = L.DOOR.c + 0.5; s2.pip.y = 1.5; s2.pip.power = 'beam'; s2.pip.magic = 5;
  for (let f = 0; f < 60 && !s2.roomsCleared; f++) L.step(s2, 1 / 60, { dir: 'up' });
  ok(s2.roomsCleared === 1 && s2.room.pickups.length === 0 && s2.pip.power === 'beam', 'power-ups on the floor stay behind, but the one Pip holds comes with her');
}

// triple shot: three arrows in a fork, the middle one straight
{ const s = arena(60, 'ghost', 12.5, 1.5); s.room.enemies = []; s.pip.power = 'triple'; s.pip.magic = 99; s.pip.x = 7.5; s.pip.y = 9.5;
  L.step(s, 1 / 60, { firePressed: true, fire: true });
  ok(s.arrows.length === 3, 'triple shot should fire 3 arrows');
  const angles = s.arrows.map(a => Math.atan2(a.vy, a.vx) - Math.atan2(-1, 0)).sort((a, b) => a - b);
  ok(Math.abs(angles[0] + T.forkAngle) < 1e-6 && Math.abs(angles[1]) < 1e-6 && Math.abs(angles[2] - T.forkAngle) < 1e-6, 'the arrows should fork: one straight, one to each side');
  run(s, 0.3, {});
  const xs = s.arrows.map(a => a.x).sort((a, b) => a - b);
  ok(xs[0] < 7.3 && xs[2] > 7.7, 'the side arrows should spread apart as they fly');
  const plain = arena(61, 'ghost', 12.5, 1.5); plain.room.enemies = [];
  L.step(plain, 1 / 60, { firePressed: true });
  ok(plain.arrows.length === 1, 'without a power-up she fires one arrow');
}

// explosive arrows: blow up on a wall or an enemy, hurting everything close by
{ const s = arena(70, 'ghost', 7.5, 2.5); const e = s.room.enemies;
  e.push(L.makeEnemy('ghost', 8.4, 2.5, seeded(2), 1), L.makeEnemy('blob', 7.5, 6.5, seeded(3), 2));
  for (const x of e) x.stun = 999;
  s.pip.power = 'explosive'; s.pip.magic = 99; s.pip.x = 7.5; s.pip.y = 9.5; s.pip.aim = 'up';
  L.step(s, 1 / 60, { firePressed: true }); const ev = [...s.events, ...run(s, 1.2, {})];
  // the blob at row 6.5 is in the way first: it takes the blast and is beaten
  ok(ev.filter(x => x.type === 'boom').length === 1, 'an explosive arrow should explode once');
  ok(!s.room.enemies.some(x => x.kind === 'blob'), 'an explosive arrow should beat a 2-hit enemy in one shot');
  ok(s.room.enemies.length === 2, 'enemies far from the blast should be unhurt');
  s.pip.sinceShot = 99;
  L.step(s, 1 / 60, { firePressed: true }); const ev2 = run(s, 1.2, {});
  ok(ev2.some(x => x.type === 'boom') && s.room.enemies.length === 0, 'one blast should catch both enemies standing close together');
  const w = arena(71, 'ghost', 12.5, 1.5); w.room.enemies = []; w.pip.power = 'explosive'; w.pip.magic = 99; w.pip.x = 7.5; w.pip.y = 5.5; w.pip.aim = 'left';
  L.step(w, 1 / 60, { firePressed: true }); const ev3 = run(w, 1, {});
  ok(ev3.some(x => x.type === 'boom' && x.x > 1 && x.x < 1.5), 'an explosive arrow should explode at the wall it hits');
  ok(s.pip.hearts === T.hearts, 'Pip is not hurt by her own blasts');
}

// magic staff: a thick beam to the first wall, hitting fast while fire is held
{ const s = arena(80, 'ghost', 7.5, 3.5, [[7, 1]]), e = s.room.enemies[0]; e.stun = 999; e.hp = 99;
  s.pip.power = 'beam'; s.pip.magic = 99; s.pip.x = 7.5; s.pip.y = 9.5; s.pip.aim = 'up';
  L.step(s, 1 / 60, { fire: true, firePressed: true });
  ok(s.beam && s.beam.dir === 'up', 'holding fire with the staff should beam');
  ok(Math.abs(s.beam.y1 - 2) < 0.15, 'the beam should stop at the first rock in its way');
  ok(s.arrows.length === 0, 'the staff should not fire arrows');
  const ev = run(s, 2, { fire: true });
  const hits = ev.filter(x => x.type === 'hit').length + 1;
  ok(Math.abs(hits - 2 * T.pace / T.beamTick) <= 2, `an enemy in the beam should be hit about ${Math.round(2 * T.pace / T.beamTick)} times in 2 s (got ${hits})`);
  ok(hits > 2 * T.pace / T.holdGap * 1.5, 'the beam should hit much faster than held arrows');
  ok(T.beamWidth > 0.1, 'the beam is thicker than an arrow');
  e.x = 7.5 + T.beamWidth + K.ghost.r - 0.05; const before = e.hp; run(s, 0.5, { fire: true });
  ok(e.hp < before, 'an enemy just off center is still caught by the thick beam');
  e.x = 9.5; const before2 = e.hp; run(s, 0.5, { fire: true });
  ok(e.hp === before2, 'an enemy beside the beam should not be hit');
  run(s, 0.2, {});
  ok(!s.beam, 'letting go of fire should stop the beam');
  L.step(s, 1 / 60, { firePressed: true });
  run(s, T.beamMin / T.pace * 0.5, {});
  ok(!!s.beam, 'a quick tap should still beam for a moment');
  run(s, T.beamMin / T.pace, {});
  ok(!s.beam, 'and then stop');
  L.step(s, 1 / 60, { dir: 'down', fire: true });
  ok(s.beam && s.beam.dir === 'up', 'walking down beams up: the staff backsteps like the bow');
  L.step(s, 1 / 60, { dir: 'left', fire: true });
  ok(s.beam && s.beam.dir === 'right' && Math.abs(s.beam.x1 - (R.cols - 1)) < 0.15, 'the beam should turn with her and reach the wall');
}

if (problems.length) { console.log(`FAILED ${problems.length} of ${checks} checks:`); for (const p of problems.slice(0, 30)) console.log(' - ' + p); process.exit(1); }
console.log(`Pip: all ${checks} checks passed.`);
