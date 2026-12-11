// The Legend of Pip: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// A room is a grid of ROOM.cols x ROOM.rows tiles. Positions are in tile units: (0, 0) is the top left corner
// of the room, x grows right, y grows down, and a thing at (x, y) has its center there.
// The outer ring of tiles is wall. The door is in the top wall at DOOR. Pip walks in at START, bottom middle.
//
// The screen (game.js) calls newGame() once, then step(state, dt, input, rnd) every frame and draws what it finds.
// step() leaves a list of what just happened in state.events, for sounds and pop-ups.
//
// Nothing in this file is loaded by the card game.
(function () {
  const ROOM = { cols: 15, rows: 11 };
  const DOOR = { c: 7, r: 0 };
  const START = { c: 7, r: 9 };

  // tile kinds in room.grid
  const FLOOR = 0, WALL = 1, CHEST = 2, DOORT = 3;

  // the knobs to tune in playtesting
  const TUNE = {
    pace: 0.7,         // the whole game runs at this speed (Dec 10: everything 30% slower)
    hearts: 4,         // Pip's hearts, and the most she can ever have
    pipR: 0.34,        // Pip's size (radius, in tiles)
    pipSpeed: 4.6,     // tiles a second
    hurtTime: 1.0,     // seconds Pip cannot be hit again after a hit
    arrowSpeed: 12,    // tiles a second
    arrowLife: 2,      // seconds before a stray arrow is gone
    holdGap: 0.30,     // seconds between arrows while fire is held down
    tapGap: 0.12,      // tapping can shoot this fast
    enemies: 4,        // enemies in every room (no ramp yet)
    enemyStun: 0.45,   // seconds an enemy stops after it hits Pip or is hit
    knockback: 0.9,    // tiles an enemy is pushed back after it hits Pip
    spawnDistance: 5,  // enemies start at least this many steps from the door Pip came in by
    rocksExtra: 5,     // most extra loose rocks added to a layout
    dropChance: 0.25,  // chance a beaten enemy leaves a power-up behind
    pickupLife: 10,    // seconds a power-up waits on the floor (it blinks for the last 3)
    magicTime: 12,     // seconds of magic a power-up gives. When it runs out, Pip is back to plain arrows.
    blastR: 1.3,       // explosive arrows: blast radius in tiles
    blastDamage: 2,    // explosive arrows: damage to everything in the blast
    forkAngle: 0.38,   // triple shot: how far the two side arrows spread (radians, about 22 degrees)
    beamTick: 0.15,    // magic staff: an enemy in the beam takes a hit this often
    beamWidth: 0.2,    // magic staff: half the beam's thickness, in tiles (arrows are about 0.05)
    beamMin: 0.18,     // magic staff: a quick tap still beams for this long
  };

  // power-ups (Dec 10). One at a time. Picking one up replaces the last and fills the magic bar.
  const POWERS = {
    explosive: { name: 'Explosive arrows', weight: 1 },
    beam: { name: 'Magic staff', weight: 1 },
    triple: { name: 'Triple shot', weight: 1 },
  };

  // the enemy kinds (Dec 10). hp is arrows to beat one, r is size, speed is tiles a second,
  // weight is how often each kind turns up when a room picks its enemies.
  const KINDS = {
    // follows Pip along the shortest way round the walls
    ghost: { hp: 2, r: 0.33, speed: 1.7, weight: 1 },
    // drifts one way and bounces off walls and rocks. Every so often it turns roughly toward Pip:
    // somewhere within spread (radians, about 63 degrees) either side of straight at her, so it wanders in, never beelines.
    blob: { hp: 2, r: 0.33, speed: 2.3, turnMin: 0.7, turnMax: 1.8, spread: 1.1, weight: 1 },
    // sits still, then hops 2 tiles in a straight line. aim is the chance a hop leans toward Pip.
    frog: { hp: 2, r: 0.32, sitMin: 0.6, sitMax: 1.3, hop: 2, hopTime: 0.35, aim: 0.5, weight: 1 },
    // flies in a straight line to the outer wall, over rocks and chests, rests a moment, then turns
    bat: { hp: 1, r: 0.28, speed: 3.6, rest: 0.35, weight: 1 },
  };

  // what is in the chests that do not hold the key (decided Dec 9)
  const CHEST_ODDS = [
    { item: 'heart', chance: 0.5 },
    { item: 'potion', chance: 0.3 },
    { item: 'poison', chance: 0.1 },
    { item: 'applause', chance: 0.1 },
  ];

  // room colors. The next room never uses the same one as the last.
  const PALETTES = [
    { name: 'Moss', hue: 110 }, { name: 'Ember', hue: 14 }, { name: 'Tide', hue: 205 }, { name: 'Plum', hue: 285 },
    { name: 'Sand', hue: 40 }, { name: 'Frost', hue: 180 }, { name: 'Rose', hue: 338 }, { name: 'Slate', hue: 228 },
  ];

  const LAYOUTS = ['open', 'pillars', 'blocks', 'halls', 'ring', 'scatter'];

  const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];
  const key = (c, r) => r * ROOM.cols + c;

  // ---------- chests ----------

  function pickKind(rnd) {
    const names = Object.keys(KINDS), total = names.reduce((a, n) => a + KINDS[n].weight, 0);
    let roll = rnd() * total;
    for (const n of names) { if (roll < KINDS[n].weight) return n; roll -= KINDS[n].weight; }
    return names[names.length - 1];
  }

  function makeEnemy(kind, x, y, rnd = Math.random, id = 0) {
    const K = KINDS[kind];
    const e = { kind, x, y, hp: K.hp, stun: 0.6 + rnd() * 0.6, flash: 0, id, t: 0 };
    if (kind === 'blob') { const a = rnd() * Math.PI * 2; e.vx = Math.cos(a); e.vy = Math.sin(a); e.turn = K.turnMin + rnd() * (K.turnMax - K.turnMin); e.bounce = 0; }

    if (kind === 'frog') { e.sit = K.sitMin + rnd() * (K.sitMax - K.sitMin); e.hop = null; e.face = 'down'; }
    if (kind === 'bat') { e.dir = pick(Object.keys(DIRS), rnd); e.rest = 0; }
    return e;
  }

  function rollChestItem(rnd) {
    let roll = rnd();
    for (const o of CHEST_ODDS) { if (roll < o.chance) return o.item; roll -= o.chance; }
    return CHEST_ODDS[CHEST_ODDS.length - 1].item;
  }

  // ---------- the room generator ----------

  function emptyGrid() {
    const g = [];
    for (let r = 0; r < ROOM.rows; r++) {
      const row = [];
      for (let c = 0; c < ROOM.cols; c++) row.push(r === 0 || c === 0 || r === ROOM.rows - 1 || c === ROOM.cols - 1 ? WALL : FLOOR);
      g.push(row);
    }
    g[DOOR.r][DOOR.c] = DOORT;
    return g;
  }

  // tiles that always stay open: where Pip walks in, and the way to the door
  function keepClear(c, r) {
    if (r >= START.r - 1 && Math.abs(c - START.c) <= 1) return true;
    if (c === DOOR.c && r <= 2) return true;
    return false;
  }

  function setWall(g, c, r) {
    if (c < 1 || r < 1 || c > ROOM.cols - 2 || r > ROOM.rows - 2) return;
    if (keepClear(c, r)) return;
    g[r][c] = WALL;
  }

  function drawLayout(g, name, rnd) {
    const W = (c, r) => setWall(g, c, r);
    if (name === 'pillars') {
      for (const [c, r] of [[3, 3], [3, 7], [11, 3], [11, 7], [7, 5], [5, 5], [9, 5]]) W(c, r);
    } else if (name === 'blocks') {
      for (const [c, r] of [[3, 2], [10, 2], [3, 6], [10, 6]]) { W(c, r); W(c + 1, r); W(c, r + 1); W(c + 1, r + 1); }
    } else if (name === 'halls') {
      for (let c = 2; c <= 12; c++) if (c !== 7 && c !== 2 && c !== 12) { W(c, 3); W(c, 7); }
    } else if (name === 'ring') {
      for (let c = 4; c <= 10; c++) { if (c !== 7) { W(c, 3); W(c, 7); } }
      for (let r = 3; r <= 7; r++) { if (r !== 5) { W(4, r); W(10, r); } }
    } else if (name === 'scatter') {
      const n = 10 + Math.floor(rnd() * 7);
      for (let i = 0; i < n; i++) W(1 + Math.floor(rnd() * (ROOM.cols - 2)), 1 + Math.floor(rnd() * (ROOM.rows - 2)));
    }
    if (name !== 'scatter') {
      const extra = Math.floor(rnd() * (TUNE.rocksExtra + 1));
      for (let i = 0; i < extra; i++) W(1 + Math.floor(rnd() * (ROOM.cols - 2)), 1 + Math.floor(rnd() * (ROOM.rows - 2)));
    }
  }

  function passable(g, c, r) {
    return c >= 0 && r >= 0 && c < ROOM.cols && r < ROOM.rows && g[r][c] === FLOOR;
  }

  // steps from (c, r) to every floor tile it can walk to. Unreached tiles are missing from the map.
  function distances(g, c, r) {
    const d = new Map();
    if (!passable(g, c, r)) return d;
    d.set(key(c, r), 0);
    const q = [[c, r]];
    for (let i = 0; i < q.length; i++) {
      const [qc, qr] = q[i], dist = d.get(key(qc, qr));
      for (const dir of Object.values(DIRS)) {
        const nc = qc + dir.x, nr = qr + dir.y;
        if (passable(g, nc, nr) && !d.has(key(nc, nr))) { d.set(key(nc, nr), dist + 1); q.push([nc, nr]); }
      }
    }
    return d;
  }

  function floorCount(g) {
    let n = 0;
    for (let r = 0; r < ROOM.rows; r++) for (let c = 0; c < ROOM.cols; c++) if (g[r][c] === FLOOR) n++;
    return n;
  }

  function hasOpenSide(g, c, r) {
    return Object.values(DIRS).some(d => passable(g, c + d.x, r + d.y));
  }

  function tryRoom(depth, rnd, layout, palette) {
    const g = emptyGrid();
    drawLayout(g, layout, rnd);

    // fill pockets Pip could never reach, so every floor tile is part of the room
    let reach = distances(g, START.c, START.r);
    for (let r = 1; r < ROOM.rows - 1; r++) for (let c = 1; c < ROOM.cols - 1; c++)
      if (g[r][c] === FLOOR && !reach.has(key(c, r))) g[r][c] = WALL;
    if (!reach.has(key(DOOR.c, DOOR.r + 1))) return null;

    // three chests, each one leaving the rest of the room walkable
    const chests = [];
    const spots = [];
    for (let r = 1; r < ROOM.rows - 1; r++) for (let c = 1; c < ROOM.cols - 1; c++)
      if (g[r][c] === FLOOR && !keepClear(c, r) && !(c === DOOR.c && r <= 3)) spots.push([c, r]);
    for (let tries = 0; chests.length < 3 && tries < 60 && spots.length; tries++) {
      const i = Math.floor(rnd() * spots.length);
      const [c, r] = spots[i];
      spots.splice(i, 1);
      if (chests.some(ch => Math.abs(ch.c - c) + Math.abs(ch.r - r) < 3)) continue;
      const before = floorCount(g);
      g[r][c] = CHEST;
      const after = distances(g, START.c, START.r);
      if (after.size !== before - 1 || !hasOpenSide(g, c, r)) { g[r][c] = FLOOR; continue; }
      chests.push({ c, r, item: null, opened: false, lost: false });
    }
    if (chests.length < 3) return null;
    const keyAt = Math.floor(rnd() * 3);
    chests.forEach((ch, i) => { ch.item = i === keyAt ? 'key' : rollChestItem(rnd); });

    // enemies, away from where Pip comes in
    reach = distances(g, START.c, START.r);
    const far = [];
    for (let r = 1; r < ROOM.rows - 1; r++) for (let c = 1; c < ROOM.cols - 1; c++) {
      const d = reach.get(key(c, r));
      if (d !== undefined && d >= TUNE.spawnDistance) far.push([c, r]);
    }
    if (far.length < TUNE.enemies) return null;
    const enemies = [];
    for (let i = 0; i < TUNE.enemies; i++) {
      const j = Math.floor(rnd() * far.length);
      const [c, r] = far.splice(j, 1)[0];
      enemies.push(makeEnemy(pickKind(rnd), c + 0.5, r + 0.5, rnd, i));
    }

    return { grid: g, layout, palette, chests, enemies, pickups: [], door: { c: DOOR.c, r: DOOR.r, open: false }, safe: false, hasKey: false, depth };
  }

  // depth is how many rooms came before this one. lastPalette keeps two rooms in a row from matching.
  function newRoom(depth, rnd, lastPalette) {
    const colors = PALETTES.filter(p => !lastPalette || p.name !== lastPalette.name);
    for (let attempt = 0; attempt < 50; attempt++) {
      const room = tryRoom(depth, rnd, pick(LAYOUTS, rnd), pick(colors, rnd));
      if (room) return room;
    }
    return tryRoom(depth, rnd, 'open', pick(colors, rnd)); // 'open' always works
  }

  // ---------- a game ----------

  function newGame(rnd = Math.random) {
    return {
      room: newRoom(0, rnd, null),
      pip: { x: START.c + 0.5, y: START.r + 0.5, hearts: TUNE.hearts, hurt: 0, aim: 'up', moving: null, sinceShot: 99, power: null, magic: 0, beamHold: 0 },
      beam: null,
      arrows: [],
      roomsCleared: 0,
      over: false,
      time: 0,
      lockedNote: 0,
      events: [],
    };
  }

  function solid(s, c, r, isPip) {
    if (c < 0 || r < 0 || c >= ROOM.cols || r >= ROOM.rows) return true;
    const t = s.room.grid[r][c];
    if (t === DOORT) return !(isPip && s.room.door.open);
    return t === WALL || t === CHEST;
  }

  function blocked(s, x, y, rad, isPip) {
    const e = 1e-6;
    for (let r = Math.floor(y - rad); r <= Math.floor(y + rad - e); r++)
      for (let c = Math.floor(x - rad); c <= Math.floor(x + rad - e); c++)
        if (solid(s, c, r, isPip)) return true;
    return false;
  }

  // move a round thing, stopping at walls one axis at a time.
  // Returns 0 if nothing stopped it, 1 if it was stopped going sideways, 2 going up or down, 3 both.
  function slide(s, e, dx, dy, rad, isPip) {
    let stopped = 0;
    if (dx) {
      const nx = e.x + dx;
      if (!blocked(s, nx, e.y, rad, isPip)) e.x = nx;
      else { e.x = dx > 0 ? Math.ceil(e.x + rad) - rad - 1e-4 : Math.floor(e.x - rad) + rad + 1e-4; if (blocked(s, e.x, e.y, rad, isPip)) e.x -= dx; stopped |= 1; }
    }
    if (dy) {
      const ny = e.y + dy;
      if (!blocked(s, e.x, ny, rad, isPip)) e.y = ny;
      else { e.y = dy > 0 ? Math.ceil(e.y + rad) - rad - 1e-4 : Math.floor(e.y - rad) + rad + 1e-4; if (blocked(s, e.x, e.y, rad, isPip)) e.y -= dy; stopped |= 2; }
    }
    return stopped;
  }

  // Pip has no diagonals, so 1-tile gaps are hard to line up with. When she is stopped,
  // nudge her toward the middle of the lane she is mostly in, if that lane is open ahead.
  function laneAssist(s, p, dir, amount) {
    const d = DIRS[dir];
    if (d.y) {
      const c = Math.floor(p.x), aheadR = Math.floor(p.y + d.y * (TUNE.pipR + 0.5));
      if (solid(s, c, aheadR, true)) return;
      const mid = c + 0.5, off = mid - p.x;
      if (Math.abs(off) > 1e-3) slide(s, p, Math.sign(off) * Math.min(Math.abs(off), amount), 0, TUNE.pipR, true);
    } else {
      const r = Math.floor(p.y), aheadC = Math.floor(p.x + d.x * (TUNE.pipR + 0.5));
      if (solid(s, aheadC, r, true)) return;
      const mid = r + 0.5, off = mid - p.y;
      if (Math.abs(off) > 1e-3) slide(s, p, 0, Math.sign(off) * Math.min(Math.abs(off), amount), TUNE.pipR, true);
    }
  }

  // which way an arrow goes if Pip fires now: away from the way she is walking, or her last shot if she stands still
  function shotDirection(p) {
    return p.moving ? OPPOSITE[p.moving] : p.aim;
  }

  function shoot(s) {
    const p = s.pip, dir = shotDirection(p), d = DIRS[dir];
    p.aim = dir;
    p.sinceShot = 0;
    const base = Math.atan2(d.y, d.x), explosive = p.power === 'explosive';
    const angles = p.power === 'triple' ? [0, -TUNE.forkAngle, TUNE.forkAngle] : [0];
    for (const off of angles) {
      const a = base + off;
      s.arrows.push({ x: p.x + d.x * 0.3, y: p.y + d.y * 0.3, vx: Math.cos(a), vy: Math.sin(a), dir, age: 0, explosive });
    }
    s.events.push({ type: 'shoot', dir, power: p.power });
  }

  function pickPower(rnd) {
    const names = Object.keys(POWERS), total = names.reduce((a, n) => a + POWERS[n].weight, 0);
    let roll = rnd() * total;
    for (const n of names) { if (roll < POWERS[n].weight) return n; roll -= POWERS[n].weight; }
    return names[names.length - 1];
  }

  // hurt an enemy. A beaten one may leave a power-up on the nearest open floor.
  function damage(s, e, n, rnd) {
    if (e.hp <= 0) return;
    e.hp -= n; e.flash = 0.15; e.stun = Math.max(e.stun, 0.12);
    s.events.push({ type: 'hit', x: e.x, y: e.y, kind: e.kind || 'ghost' });
    if (e.hp > 0) return;
    s.events.push({ type: 'enemyDown', x: e.x, y: e.y, kind: e.kind || 'ghost' });
    if (rnd() >= TUNE.dropChance) return;
    const c0 = Math.floor(e.x), r0 = Math.floor(e.y), g = s.room.grid;
    const spots = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [dc, dr] of spots) {
      if (passable(g, c0 + dc, r0 + dr)) {
        const power = pickPower(rnd), x = dc || dr ? c0 + dc + 0.5 : e.x, y = dc || dr ? r0 + dr + 0.5 : e.y;
        s.room.pickups.push({ x, y, power, life: TUNE.pickupLife });
        s.events.push({ type: 'drop', x, y, power });
        return;
      }
    }
  }

  function explode(s, x, y, rnd) {
    s.events.push({ type: 'boom', x, y });
    for (const e of s.room.enemies) if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) < TUNE.blastR + kindOf(e).r) damage(s, e, TUNE.blastDamage, rnd);
  }

  // the magic staff beam runs from Pip to the first wall or rock in the way
  function beamLine(s) {
    const p = s.pip, dir = shotDirection(p), d = DIRS[dir];
    let x = p.x, y = p.y;
    for (let i = 0; i < 200; i++) {
      const nx = x + d.x * 0.1, ny = y + d.y * 0.1;
      if (solid(s, Math.floor(nx), Math.floor(ny), false)) break;
      x = nx; y = ny;
    }
    return { dir, x0: p.x + d.x * 0.35, y0: p.y + d.y * 0.35, x1: x, y1: y };
  }

  function inBeam(b, e) {
    const r = kindOf(e).r + TUNE.beamWidth, minX = Math.min(b.x0, b.x1), maxX = Math.max(b.x0, b.x1), minY = Math.min(b.y0, b.y1), maxY = Math.max(b.y0, b.y1);
    return e.x > minX - r && e.x < maxX + r && e.y > minY - r && e.y < maxY + r;
  }

  function changeHearts(s, n) {
    const p = s.pip;
    p.hearts = clamp(p.hearts + n, 0, TUNE.hearts);
    if (p.hearts <= 0 && !s.over) { s.over = true; s.events.push({ type: 'gameOver', rooms: s.roomsCleared }); }
  }

  function openChest(s, ch) {
    ch.opened = true;
    const it = ch.item;
    s.events.push({ type: 'chest', item: it, c: ch.c, r: ch.r });
    if (it === 'key') {
      s.room.hasKey = true;
      s.room.door.open = true;
      for (const other of s.room.chests) if (!other.opened) other.lost = true;
      s.events.push({ type: 'doorOpen' });
    } else if (it === 'heart') changeHearts(s, 1);
    else if (it === 'potion') changeHearts(s, TUNE.hearts);
    else if (it === 'poison') changeHearts(s, -1);
    // applause does nothing
  }

  // Pip opens a chest by walking into its side
  function touchingChest(p, ch) {
    const dx = p.x - (ch.c + 0.5), dy = p.y - (ch.r + 0.5), reach = 0.5 + TUNE.pipR + 0.06;
    return Math.abs(dx) < reach && Math.abs(dy) < reach && (Math.abs(dx) < 0.5 || Math.abs(dy) < 0.5);
  }

  function nextRoom(s, rnd) {
    s.roomsCleared++;
    s.room = newRoom(s.roomsCleared, rnd, s.room.palette);
    s.arrows = [];
    s.beam = null;
    s.pip.x = START.c + 0.5; s.pip.y = START.r + 0.5; s.pip.aim = 'up'; s.pip.hurt = 0;
    s.events.push({ type: 'roomClear', rooms: s.roomsCleared, palette: s.room.palette.name });
  }

  const kindOf = e => KINDS[e.kind] || KINDS.ghost;

  function moveEnemy(s, e, dt, field, rnd) {
    const K = kindOf(e), p = s.pip;

    if (e.kind === 'blob') {
      e.bounce = Math.max(0, (e.bounce || 0) - dt);
      e.turn -= dt;
      if (e.turn <= 0) {
        const a = Math.atan2(p.y - e.y, p.x - e.x) + (rnd() * 2 - 1) * K.spread;
        e.vx = Math.cos(a); e.vy = Math.sin(a); e.turn = K.turnMin + rnd() * (K.turnMax - K.turnMin);
      }
      const sp = K.speed * dt, hit = slide(s, e, e.vx * sp, e.vy * sp, K.r, false);
      if (hit & 1) e.vx = -e.vx;
      if (hit & 2) e.vy = -e.vy;
      if (hit) e.bounce = 0.15;
      return;
    }

    if (e.kind === 'frog') {
      if (e.hop) {
        e.hop.t += dt;
        const d = DIRS[e.hop.dir], sp = K.hop / K.hopTime * dt;
        const hit = slide(s, e, d.x * sp, d.y * sp, K.r, false);
        if (hit || e.hop.t >= K.hopTime) { e.hop = null; e.sit = K.sitMin + rnd() * (K.sitMax - K.sitMin); }
        return;
      }
      e.sit -= dt;
      if (e.sit > 0) return;
      const c = Math.floor(e.x), r = Math.floor(e.y);
      const open = Object.keys(DIRS).filter(n => passable(s.room.grid, c + DIRS[n].x, r + DIRS[n].y));
      if (!open.length) { e.sit = K.sitMin; return; }
      const dx = p.x - e.x, dy = p.y - e.y;
      const toward = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      const dir = rnd() < K.aim && open.includes(toward) ? toward : pick(open, rnd);
      e.face = dir;
      e.hop = { dir, t: 0 };
      s.events.push({ type: 'hop', x: e.x, y: e.y });
      return;
    }

    if (e.kind === 'bat') {
      const lo = 1 + K.r, hiX = ROOM.cols - 1 - K.r, hiY = ROOM.rows - 1 - K.r;
      if (e.rest > 0) {
        e.rest -= dt;
        if (e.rest <= 0) {
          // turn: any other way with at least a tile of room to fly
          const room = { up: e.y - lo, down: hiY - e.y, left: e.x - lo, right: hiX - e.x };
          const ways = Object.keys(DIRS).filter(n => n !== e.dir && room[n] > 1);
          e.dir = ways.length ? pick(ways, rnd) : OPPOSITE[e.dir];
        }
        return;
      }
      const d = DIRS[e.dir], sp = K.speed * dt;
      let nx = e.x + d.x * sp, ny = e.y + d.y * sp;
      if (nx < lo || nx > hiX || ny < lo || ny > hiY) { nx = clamp(nx, lo, hiX); ny = clamp(ny, lo, hiY); e.rest = K.rest; }
      e.x = nx; e.y = ny;
      return;
    }

    // ghost: next step on the shortest path to Pip
    let tx = p.x, ty = p.y;
    const here = field && field.get(key(Math.floor(e.x), Math.floor(e.y)));
    if (here !== undefined && here > 0) {
      let best = here;
      for (const d of Object.values(DIRS)) {
        const nc = Math.floor(e.x) + d.x, nr = Math.floor(e.y) + d.y, nd = field.get(key(nc, nr));
        if (nd !== undefined && nd < best) { best = nd; tx = nc + 0.5; ty = nr + 0.5; }
      }
    }
    const dx = tx - e.x, dy = ty - e.y, len = Math.hypot(dx, dy) || 1, sp = K.speed * dt;
    slide(s, e, dx / len * sp, dy / len * sp, K.r, false);
  }

  // input: { dir: 'up'|'down'|'left'|'right'|null, fire: true while held, firePressed: true on the frame it was pressed }
  function step(s, dt, input = {}, rnd = Math.random) {
    s.events = [];
    if (s.over) return s;
    dt = Math.min(dt, 0.05) * TUNE.pace;
    s.time += dt;
    const p = s.pip, room = s.room;
    p.hurt = Math.max(0, p.hurt - dt);
    p.sinceShot += dt;
    s.lockedNote = Math.max(0, s.lockedNote - dt);

    // walking
    p.moving = DIRS[input.dir] ? input.dir : null;
    if (p.moving) {
      const d = DIRS[p.moving], dist = TUNE.pipSpeed * dt;
      const stopped = slide(s, p, d.x * dist, d.y * dist, TUNE.pipR, true);
      if (stopped) laneAssist(s, p, p.moving, dist);
    }

    // magic drains while Pip holds a power-up
    if (p.power) {
      p.magic -= dt;
      if (p.magic <= 0) { s.events.push({ type: 'powerOut', power: p.power }); p.power = null; p.magic = 0; p.beamHold = 0; }
    }

    // picking up a power-up replaces the one she has and fills the magic bar
    for (const u of room.pickups) {
      u.life -= dt;
      if (!u.taken && Math.hypot(u.x - p.x, u.y - p.y) < 0.6) {
        u.taken = true; p.power = u.power; p.magic = TUNE.magicTime; p.beamHold = 0;
        s.events.push({ type: 'power', power: u.power, x: u.x, y: u.y });
      }
    }
    room.pickups = room.pickups.filter(u => !u.taken && u.life > 0);

    // firing. The magic staff beams while fire is held. Everything else shoots arrows: tapping can shoot faster than holding.
    s.beam = null;
    if (p.power === 'beam') {
      if (input.firePressed) p.beamHold = TUNE.beamMin;
      p.beamHold = Math.max(0, p.beamHold - dt);
      if (input.fire || input.firePressed || p.beamHold > 0) {
        s.beam = beamLine(s);
        p.aim = s.beam.dir;
        for (const e of room.enemies) {
          e.beamCd = Math.max(0, (e.beamCd || 0) - dt);
          if (e.hp > 0 && e.beamCd <= 0 && inBeam(s.beam, e)) { e.beamCd = TUNE.beamTick; damage(s, e, 1, rnd); }
        }
      }
    } else if ((input.firePressed && p.sinceShot >= TUNE.tapGap) || (input.fire && p.sinceShot >= TUNE.holdGap)) shoot(s);

    // arrows fly in small steps so they never skip through a thin wall or an enemy
    for (const a of s.arrows) {
      a.age += dt;
      const total = TUNE.arrowSpeed * dt, n = Math.ceil(total / 0.2);
      for (let i = 0; i < n && !a.gone; i++) {
        const px = a.x, py = a.y;
        a.x += a.vx * total / n; a.y += a.vy * total / n;
        if (solid(s, Math.floor(a.x), Math.floor(a.y), false)) {
          a.gone = true;
          if (a.explosive) explode(s, px, py, rnd); else s.events.push({ type: 'thunk', x: a.x, y: a.y });
          break;
        }
        for (const e of room.enemies) {
          if (e.hp > 0 && Math.hypot(e.x - a.x, e.y - a.y) < kindOf(e).r + 0.12) {
            a.gone = true;
            if (a.explosive) explode(s, a.x, a.y, rnd); else damage(s, e, 1, rnd);
            break;
          }
        }
      }
      if (a.age > TUNE.arrowLife) a.gone = true;
    }
    s.arrows = s.arrows.filter(a => !a.gone);
    room.enemies = room.enemies.filter(e => e.hp > 0);

    // enemies move, each kind its own way
    if (room.enemies.length) {
      const field = room.enemies.some(e => (e.kind || 'ghost') === 'ghost') ? distances(room.grid, Math.floor(p.x), Math.floor(p.y)) : null;
      for (const e of room.enemies) {
        e.flash = Math.max(0, e.flash - dt);
        e.t = (e.t || 0) + dt;
        if (e.stun > 0) { e.stun -= dt; continue; }
        moveEnemy(s, e, dt, field, rnd);
      }
      // keep them from stacking on one spot
      for (let i = 0; i < room.enemies.length; i++) for (let j = i + 1; j < room.enemies.length; j++) {
        const a = room.enemies[i], b = room.enemies[j];
        if (a.kind === 'bat' || b.kind === 'bat') continue; // bats fly over the others
        const ra = kindOf(a).r, rb = kindOf(b).r, dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), min = ra + rb;
        if (dist > 0 && dist < min) {
          const push = (min - dist) / 2, ux = dx / dist, uy = dy / dist;
          slide(s, a, -ux * push, -uy * push, ra, false);
          slide(s, b, ux * push, uy * push, rb, false);
        }
      }
      // touching Pip costs a heart
      for (const e of room.enemies) {
        const K = kindOf(e), dx = e.x - p.x, dy = e.y - p.y, dist = Math.hypot(dx, dy);
        if (dist < TUNE.pipR + K.r) {
          if (p.hurt <= 0) {
            p.hurt = TUNE.hurtTime;
            s.events.push({ type: 'hurt' });
            changeHearts(s, -1);
          }
          const ux = dist ? dx / dist : 0, uy = dist ? dy / dist : -1;
          if (e.kind === 'bat') e.dir = OPPOSITE[e.dir];
          else {
            for (let k = 0; k < 6; k++) slide(s, e, ux * TUNE.knockback / 6, uy * TUNE.knockback / 6, K.r, false);
            if (e.kind === 'blob') { e.vx = ux || e.vx; e.vy = uy || e.vy; }
            if (e.kind === 'frog') e.hop = null;
          }
          e.stun = TUNE.enemyStun;
        }
      }
      if (s.over) return s;
    }

    if (!room.safe && room.enemies.length === 0) { room.safe = true; s.events.push({ type: 'roomSafe' }); }

    // chests
    for (const ch of room.chests) {
      if (ch.opened || ch.lost || !touchingChest(p, ch)) continue;
      if (!room.safe) {
        if (s.lockedNote <= 0) { s.lockedNote = 1.5; s.events.push({ type: 'chestLocked', c: ch.c, r: ch.r }); }
        continue;
      }
      openChest(s, ch);
      if (s.over) return s;
    }

    // through the open door
    if (room.door.open && p.y < DOOR.r + 0.6 && Math.floor(p.x) === DOOR.c) nextRoom(s, rnd);
    return s;
  }

  const api = {
    ROOM, DOOR, START, TUNE, KINDS, POWERS, CHEST_ODDS, PALETTES, LAYOUTS, DIRS, OPPOSITE,
    FLOOR, WALL, CHEST, DOORT,
    rollChestItem, pickKind, pickPower, makeEnemy, newRoom, newGame, step, shotDirection, distances, solid, touchingChest,
  };
  if (typeof window !== 'undefined') window.TAVERN_PIP = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
