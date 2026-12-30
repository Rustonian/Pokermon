// Magic Labyrinth: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// The labyrinth is a grid of tiles, TILES.w wide and TILES.h tall. A tile is a wall (1) or floor (0). Hallways are
// exactly one tile wide, the same width as the Village Idiot, so he can never step around anything in his way.
// Positions are in tiles: the middle of tile (x, y) is at (x, y).
//
// Each level: a new random labyrinth, the Idiot's spawn, an exit and one caged Minotaur per bull. Reach the exit
// without being caught. Caught: lose a life and start the same labyrinth again. Three lives, never more.
//
// Nothing in this file is loaded by the card game.
(function () {
  const CELLS = { w: 8, h: 13 };                              // maze cells; walls sit between them (one more column, two more rows, Dec 20)
  const TILES = { w: CELLS.w * 2 + 1, h: CELLS.h * 2 + 1 };  // 17 x 27 tiles

  // the knobs to tune in playtesting
  const TUNE = {
    lives: 3,
    playerSpeed: 4.2,      // tiles a second
    // Minotaurs walk at your normal pace on every level (Dec 20): what grows is how many there are
    chase: 0.55,           // how often a Minotaur takes the turn toward you at a junction (the same every level)
    loops: 0.14,           // share of the leftover inner walls knocked out so the labyrinth has loops
    preview: 3,            // every level and every restart: the whole labyrinth lit for this long, then the first cage opens
    darkFrom: 1,           // every level goes dark after the preview (Dec 20)
    stagger: 5,            // seconds between one cage opening and the next
    torch: 15,             // the torch's reach (tiles) when it is lit, right after the preview (3x bigger, Dec 20)
    torchBurn: 67.5,       // seconds for it to burn down from that to nothing (50% longer, Dec 20)
    bolts: 1,              // lightning bolts each level: walk onto one and the whole labyrinth is lit for boltTime
    boltTime: 6,
    beersFirst: 3,         // beers on level 1
    beersPerLevel: 0.5,    // one more every two levels
    beersMax: 7,
    // stamina: walking uses it up. Run out and you walk at half speed until you eat or drink something.
    staminaPerPath: 2.4,   // a full bar lasts 2.4 times the shortest walk from spawn to exit (20% more than before, Dec 20)
    staminaMin: 48,        // but never fewer tiles than this
    tiredMult: 0.5,
    sprintMult: 1.2,       // holding Sprint: 20% faster, and stamina goes twice as fast
    sprintDrain: 2,
    traps: 1,              // Booby Traps each level: pick one up, lay it behind you with the Item button
    stun: 3,               // a Minotaur that walks onto a laid trap stands stunned this long, then the trap is gone
    tomatoes: 3,           // each level: tomatoes (+tomatoGive of a full bar) and potions (fill it up)
    tomatoGive: 0.3,
    potions: 1,
    mix: { rage: 0.4, bane: 0.3, swamp: 0.3 }, // the odds of each beer (at least one Bull's Bane every level)
    rageTime: 6, rageMult: 1.55,   // Rage Draught: faster
    swampTime: 5, swampMult: 0.8,  // Swamp Ale: a little slower (Sprint evens it out) and as much stamina as a tomato
    baneTime: 7, baneFlash: 2,     // Bull's Bane: every Minotaur out of its cage turns blue and runs
    scaredMult: 0.6,               // a blue Minotaur's speed
    reform: 5,             // seconds a slain Minotaur sits back in its cage before it breaks out again
    levelPoints: 1000,     // each level escaped
    bullPoints: 200,       // a Minotaur slain; it doubles for each more slain on the same Bull's Bane
    touch: 0.62,           // how close (tiles) a Minotaur must be to catch you or be slain
    caughtPause: 1.6,
    escapePause: 2.2,
  };
  const BEERS = {
    rage: { name: 'Rage Draught', short: 'Rage' },
    bane: { name: "Bull's Bane", short: 'Bane' },
    swamp: { name: 'Swamp Ale', short: 'Swamp' },
  };

  // directions: 0 up, 1 right, 2 down, 3 left
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], OPP = [2, 3, 0, 1];

  const bullsFor = level => Math.min(1 + Math.floor((level - 1) / 2), 5);              // 1, 1, 2, 2, 3, 3, 4, 4, 5
  const bullSpeed = level => TUNE.playerSpeed;
  const chaseOdds = level => TUNE.chase;
  const beersFor = level => Math.min(TUNE.beersFirst + Math.floor(TUNE.beersPerLevel * (level - 1)), TUNE.beersMax);
  const isDark = level => level >= TUNE.darkFrom;

  const idx = (x, y) => y * TILES.w + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < TILES.w && y < TILES.h;

  // ---------- the labyrinth ----------
  // A maze with one path between any two cells, then some inner walls knocked out so it has loops. The corner
  // pillars (even x, even y) are never removed, so a hallway is always exactly one tile wide.
  function makeMaze(rnd) {
    const t = new Uint8Array(TILES.w * TILES.h).fill(1);
    const seen = new Uint8Array(CELLS.w * CELLS.h);
    const open = (cx, cy) => { t[idx(cx * 2 + 1, cy * 2 + 1)] = 0; };
    let cx = Math.floor(rnd() * CELLS.w), cy = Math.floor(rnd() * CELLS.h);
    const stack = [[cx, cy]]; seen[cy * CELLS.w + cx] = 1; open(cx, cy);
    while (stack.length) {
      [cx, cy] = stack[stack.length - 1];
      const next = [];
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d], ny = cy + DY[d];
        if (nx >= 0 && ny >= 0 && nx < CELLS.w && ny < CELLS.h && !seen[ny * CELLS.w + nx]) next.push(d);
      }
      if (!next.length) { stack.pop(); continue; }
      const d = next[Math.floor(rnd() * next.length)], nx = cx + DX[d], ny = cy + DY[d];
      t[idx(cx * 2 + 1 + DX[d], cy * 2 + 1 + DY[d])] = 0; open(nx, ny);
      seen[ny * CELLS.w + nx] = 1; stack.push([nx, ny]);
    }
    // the inner walls still standing between two cells
    const walls = [];
    for (let y = 1; y < TILES.h - 1; y++) for (let x = 1; x < TILES.w - 1; x++) {
      if (t[idx(x, y)] && ((x % 2 === 0 && y % 2 === 1) || (x % 2 === 1 && y % 2 === 0))) walls.push([x, y]);
    }
    for (let i = walls.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [walls[i], walls[j]] = [walls[j], walls[i]]; }
    const knock = Math.round(walls.length * TUNE.loops);
    for (let i = 0; i < knock; i++) t[idx(walls[i][0], walls[i][1])] = 0;
    return t;
  }

  // walking distance (in tiles) from (sx, sy) to every tile; -1 where it cannot be reached
  function distances(t, sx, sy, blocked) {
    const d = new Int16Array(TILES.w * TILES.h).fill(-1), q = [idx(sx, sy)];
    d[q[0]] = 0;
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % TILES.w, y = (i - x) / TILES.w;
      for (let k = 0; k < 4; k++) {
        const nx = x + DX[k], ny = y + DY[k];
        if (!inside(nx, ny)) continue;
        const j = idx(nx, ny);
        if (t[j] || d[j] >= 0 || (blocked && blocked(nx, ny))) continue;
        d[j] = d[i] + 1; q.push(j);
      }
    }
    return d;
  }
  const exitsOf = (t, x, y) => { let n = 0; for (let k = 0; k < 4; k++) if (inside(x + DX[k], y + DY[k]) && !t[idx(x + DX[k], y + DY[k])]) n++; return n; };

  // A level's layout: the labyrinth and where everything starts. Kept as it is when you are caught, so the
  // restart is the same labyrinth.
  function makeLayout(level, rnd) {
    for (let tries = 0; ; tries++) {
      const t = makeMaze(rnd);
      const cells = [];
      for (let cy = 0; cy < CELLS.h; cy++) for (let cx = 0; cx < CELLS.w; cx++) cells.push([cx * 2 + 1, cy * 2 + 1]);
      const pick = list => list[Math.floor(rnd() * list.length)];
      const spawn = pick(cells);
      const fromSpawn = distances(t, spawn[0], spawn[1]);
      const far = Math.max(...cells.map(c => fromSpawn[idx(c[0], c[1])]));
      // the exit: one of the furthest cells by walking distance, and of those, one far away across the screen too
      const across = c => Math.hypot(c[0] - spawn[0], c[1] - spawn[1]);
      const farCells = cells.filter(c => fromSpawn[idx(c[0], c[1])] >= far * 0.85).sort((a, b) => across(b) - across(a));
      const exit = pick(farCells.slice(0, Math.max(1, Math.ceil(farCells.length / 3))));
      const toExit = fromSpawn[idx(exit[0], exit[1])];
      const fromExit = distances(t, exit[0], exit[1]);
      // the tiles on a shortest way from spawn to exit; no cage goes on them
      const onPath = i => fromSpawn[i] >= 0 && fromSpawn[i] + fromExit[i] === toExit;
      // cages: in a dead end if possible, somewhere between a third and most of the way, never near the spawn
      const n = bullsFor(level), cages = [];
      const ok = (c, loose) => {
        const i = idx(c[0], c[1]), ds = fromSpawn[i];
        if (onPath(i) || ds < 8 || (c[0] === exit[0] && c[1] === exit[1])) return false;
        if (cages.some(g => Math.abs(g[0] - c[0]) + Math.abs(g[1] - c[1]) < 4)) return false;
        if (loose) return ds >= toExit * 0.25;
        return ds >= toExit * 0.35 && ds <= toExit * 0.85 && exitsOf(t, c[0], c[1]) === 1;
      };
      for (let k = 0; k < n; k++) {
        let list = cells.filter(c => ok(c, false));
        if (!list.length) list = cells.filter(c => ok(c, true));
        if (!list.length) break;
        cages.push(pick(list));
      }
      if (cages.length < n && tries < 30) continue;
      // beers: on floor tiles away from the spawn, the exit and the cages, spread out
      const floor = [];
      for (let y = 1; y < TILES.h - 1; y++) for (let x = 1; x < TILES.w - 1; x++) if (!t[idx(x, y)]) floor.push([x, y]);
      const kinds = [], m = beersFor(level);
      for (let k = 0; k < m; k++) {
        const r = rnd(); kinds.push(r < TUNE.mix.rage ? 'rage' : r < TUNE.mix.rage + TUNE.mix.bane ? 'bane' : 'swamp');
      }
      if (!kinds.includes('bane')) kinds[Math.floor(rnd() * kinds.length)] = 'bane';
      const beers = [];
      for (const kind of kinds) {
        const list = floor.filter(f => {
          const i = idx(f[0], f[1]);
          if (fromSpawn[i] < 4 || (f[0] === exit[0] && f[1] === exit[1])) return false;
          if (cages.some(g => g[0] === f[0] && g[1] === f[1])) return false;
          return !beers.some(b => Math.abs(b.x - f[0]) + Math.abs(b.y - f[1]) < 5);
        });
        if (!list.length) break;
        const f = pick(list); beers.push({ x: f[0], y: f[1], kind });
      }
      // food: tomatoes and potions, spread out like the beers and never on one
      const food = [];
      const foodKinds = [].concat(Array(TUNE.potions).fill('potion'), Array(TUNE.tomatoes).fill('tomato'));
      for (const kind of foodKinds) {
        const list = floor.filter(f => {
          const i = idx(f[0], f[1]);
          if (fromSpawn[i] < 6 || (f[0] === exit[0] && f[1] === exit[1])) return false;
          if (cages.some(g => g[0] === f[0] && g[1] === f[1])) return false;
          if (beers.some(b => b.x === f[0] && b.y === f[1])) return false;
          return !food.some(b => Math.abs(b.x - f[0]) + Math.abs(b.y - f[1]) < 6);
        });
        if (!list.length) break;
        const f = pick(list); food.push({ x: f[0], y: f[1], kind });
      }
      // pick-ups: the Booby Trap and the lightning bolt, on the floor away from the spawn, clear of everything else
      const items = [];
      const itemKinds = [].concat(Array(TUNE.traps).fill('trap'), Array(TUNE.bolts).fill('bolt'));
      for (const kind of itemKinds) {
        const list = floor.filter(f => {
          const i = idx(f[0], f[1]);
          if (fromSpawn[i] < 6 || (f[0] === exit[0] && f[1] === exit[1])) return false;
          if (cages.some(g => g[0] === f[0] && g[1] === f[1])) return false;
          return ![].concat(beers, food, items).some(b => Math.abs(b.x - f[0]) + Math.abs(b.y - f[1]) < 3);
        });
        if (!list.length) break;
        const f = pick(list); items.push({ x: f[0], y: f[1], kind });
      }
      // torches: a few wall faces next to a hallway, just for looks and landmarks
      const torches = [];
      for (let k = 0; k < 40 && torches.length < 5; k++) {
        const f = pick(floor);
        if (f[1] < 2 || !t[idx(f[0], f[1] - 1)]) continue;
        if (torches.some(o => Math.abs(o.x - f[0]) + Math.abs(o.y - f[1]) < 7)) continue;
        torches.push({ x: f[0], y: f[1] - 1 });
      }
      return { level, tiles: t, spawn: { x: spawn[0], y: spawn[1] }, exit: { x: exit[0], y: exit[1] }, cages: cages.map(c => ({ x: c[0], y: c[1] })), beers, food, items, torches, toExit,
        stamina: Math.max(TUNE.staminaMin, Math.round(toExit * TUNE.staminaPerPath)) };
    }
  }

  // ---------- the game ----------
  function newRun(rnd) {
    const s = { level: 1, score: 0, lives: TUNE.lives, over: false, escaped: 0, slain: 0, events: [] };
    startLevel(s, rnd);
    return s;
  }
  function startLevel(s, rnd) {
    s.layout = makeLayout(s.level, rnd);
    resetLayout(s, true);
  }
  // put everything back where the layout starts it. fresh: the first try at this labyrinth (it gets the full light preview)
  function resetLayout(s, fresh) {
    const L = s.layout;
    s.t = 0; s.pause = 0; s.pending = ''; s.fresh = fresh;
    s.dark = isDark(s.level);
    s.lightsAt = s.dark ? TUNE.preview : Infinity; // when the lights go out and the torch is lit
    const first = TUNE.preview;
    s.player = { tx: L.spawn.x, ty: L.spawn.y, p: 0, dir: -1, want: -1, moving: false, queue: -1 };
    s.beers = L.beers.map(b => ({ x: b.x, y: b.y, kind: b.kind, gone: false }));
    s.food = L.food.map(b => ({ x: b.x, y: b.y, kind: b.kind, gone: false }));
    s.staminaMax = L.stamina; s.stamina = L.stamina; // a full bar at the start of every level and every restart
    s.bulls = L.cages.map((c, i) => ({ id: i, cage: c, tx: c.x, ty: c.y, p: 0, dir: -1, state: 'caged', openAt: first + i * TUNE.stagger, scared: false, stun: 0 }));
    s.items = L.items.map(b => ({ x: b.x, y: b.y, kind: b.kind, gone: false }));
    s.held = '';        // the item waiting on the Item button ('trap' or '')
    s.laid = [];        // Booby Traps laid on the floor: { x, y }
    s.bolt = 0;         // seconds of lightning light left
    s.sprinting = false;
    s.rage = 0; s.swamp = 0; s.bane = 0; s.chain = 0;
    s.field = null; s.fieldAt = -1;
  }

  const pos = e => ({ x: e.tx + (e.dir >= 0 ? DX[e.dir] * e.p : 0), y: e.ty + (e.dir >= 0 ? DY[e.dir] * e.p : 0) });
  const tileOf = e => e.p < 0.5 || e.dir < 0 ? { x: e.tx, y: e.ty } : { x: e.tx + DX[e.dir], y: e.ty + DY[e.dir] };
  const floorAt = (s, x, y) => inside(x, y) && !s.layout.tiles[idx(x, y)];
  // a cage with a Minotaur behind its bars is closed to the Idiot
  const lockedCage = (s, x, y) => s.bulls.some(b => (b.state === 'caged') && b.cage.x === x && b.cage.y === y);
  const playerCan = (s, x, y) => floorAt(s, x, y) && !lockedCage(s, x, y);

  // Moves e along the hallways by dist tiles. choose(e) picks a direction at each tile's middle (-1: stand still).
  // reverse: may it turn round halfway between two tiles (the Idiot can; Minotaurs only turn at a tile).
  function advance(e, dist, choose, reverse) {
    let guard = 0;
    while (dist > 1e-9 && guard++ < 40) {
      if (e.p === 0) {
        const d = choose(e);
        if (d < 0) { e.moving = false; return; }
        e.dir = d;
      } else if (reverse && e.want >= 0 && e.want === OPP[e.dir]) {
        e.tx += DX[e.dir]; e.ty += DY[e.dir]; e.p = 1 - e.p; e.dir = e.want;
      }
      const take = Math.min(dist, 1 - e.p);
      e.p += take; dist -= take; e.moving = true;
      if (e.p >= 1 - 1e-9) { e.tx += DX[e.dir]; e.ty += DY[e.dir]; e.p = 0; }
    }
  }

  function playerSpeed(s) {
    let m = 1;
    if (s.rage > 0) m = TUNE.rageMult; else if (s.swamp > 0) m = TUNE.swampMult;
    if (s.stamina <= 0) m *= TUNE.tiredMult;
    else if (s.sprinting) m *= TUNE.sprintMult;
    return TUNE.playerSpeed * m;
  }

  function drink(s, beer) {
    beer.gone = true;
    if (beer.kind === 'rage') { s.rage = TUNE.rageTime; s.swamp = 0; }
    else if (beer.kind === 'swamp') { s.swamp = TUNE.swampTime; s.rage = 0; s.stamina = Math.min(s.staminaMax, s.stamina + s.staminaMax * TUNE.tomatoGive); }
    else {
      s.bane = TUNE.baneTime; s.chain = 0;
      for (const b of s.bulls) if (b.state === 'out') {
        b.scared = true;
        if (b.p > 0) { b.tx += DX[b.dir]; b.ty += DY[b.dir]; b.p = 1 - b.p; } // turn round on the spot
        if (b.dir >= 0) b.dir = OPP[b.dir];
      }
    }
    s.events.push({ type: 'drink', kind: beer.kind, x: beer.x, y: beer.y });
  }

  // the Minotaurs' map of how far every tile is from the Idiot, made again when he reaches a new tile
  function field(s) {
    const at = tileOf(s.player), key = idx(at.x, at.y);
    if (s.fieldAt !== key) { s.field = distances(s.layout.tiles, at.x, at.y); s.fieldAt = key; }
    return s.field;
  }

  function bullChoose(s, b, rnd) {
    const opts = [];
    for (let d = 0; d < 4; d++) if (floorAt(s, b.tx + DX[d], b.ty + DY[d])) opts.push(d);
    let list = b.dir >= 0 && opts.length > 1 ? opts.filter(d => d !== OPP[b.dir]) : opts;
    if (!list.length) return -1;
    if (list.length === 1) return list[0];
    const f = field(s), far = d => f[idx(b.tx + DX[d], b.ty + DY[d])];
    if (b.scared) {
      if (rnd() < 0.8) return list.reduce((a, d) => far(d) > far(a) ? d : a);
    } else if (rnd() < chaseOdds(s.level)) {
      return list.reduce((a, d) => (far(d) >= 0 && (far(a) < 0 || far(d) < far(a))) ? d : a);
    }
    return list[Math.floor(rnd() * list.length)];
  }

  // One tick. input.want: the direction the player last asked for (0 up, 1 right, 2 down, 3 left, -1 none).
  function step(s, dt, input, rnd) {
    if (s.over) return s;
    if (s.pause > 0) {
      s.pause -= dt;
      if (s.pause <= 0) {
        if (s.pending === 'next') { s.level++; startLevel(s, rnd); s.events.push({ type: 'level', level: s.level }); }
        else if (s.pending === 'restart') { resetLayout(s, false); s.events.push({ type: 'restart' }); }
        else if (s.pending === 'over') { s.over = true; s.events.push({ type: 'over' }); }
      }
      return s;
    }
    const wasLit = s.t < s.lightsAt;
    s.t += dt;
    if (wasLit && s.t >= s.lightsAt && s.dark) s.events.push({ type: 'dark' });
    s.rage = Math.max(0, s.rage - dt); s.swamp = Math.max(0, s.swamp - dt);
    if (s.bane > 0) { s.bane = Math.max(0, s.bane - dt); if (s.bane === 0) { for (const b of s.bulls) b.scared = false; s.chain = 0; } }

    s.bolt = Math.max(0, s.bolt - dt);
    // the Idiot. Arrows (input.want, 0 up 1 right 2 down 3 left): he keeps going and turns at the next opening, like the
    // classic maze games. A stick (input.x, input.y) is also understood: he goes the open way nearest where it points.
    const P = s.player, swiping = !!input && 'swipe' in input, arrows = !swiping && !!input && input.want >= 0;
    // Swipes (Dec 20): input.swipe is a new swipe this tick (0 up 1 right 2 down 3 left, -1 none).
    //  - the opposite way to where he is going: he turns round at once
    //  - standing still: he sets off that way at once, if it is open
    //  - otherwise it is stored, and he takes it at the first opening that way, then the store is cleared (Dec 20).
    //    Until then he keeps going straight. Hitting a wall with no opening the stored way: he stops, the store clears.
    //    Nothing stored when he hits a wall: he stops and waits.
    if (swiping && input.swipe >= 0) {
      const d = input.swipe;
      if (P.dir >= 0 && P.moving && d === OPP[P.dir]) {
        if (P.p > 0) { P.tx += DX[P.dir]; P.ty += DY[P.dir]; P.p = 1 - P.p; }
        P.dir = d; P.queue = -1;
      } else if (!P.moving || P.dir < 0) {
        if (playerCan(s, P.tx + DX[d], P.ty + DY[d])) { P.dir = d; P.moving = true; }
        P.queue = -1;
      } else P.queue = d === P.dir ? -1 : d;
    }
    let jx = 0, jy = 0;
    if (arrows) { jx = DX[input.want]; jy = DY[input.want]; }
    else if (input && (input.x || input.y)) { const m = Math.hypot(input.x, input.y); jx = input.x / m; jy = input.y / m; }
    // the Item button: lay the Booby Trap on the tile he is on, so it is behind him as he walks on
    if (input && input.item && s.held === 'trap') {
      const t = tileOf(P); s.held = ''; s.laid.push({ x: t.x, y: t.y });
      s.events.push({ type: 'lay', x: t.x, y: t.y });
    }
    s.sprinting = !!(input && input.sprint) && s.stamina > 0;
    // the way the stick points most, of the ways open from here (a wall in front: the nearest open way to the stick)
    const lean = d => jx * DX[d] + jy * DY[d];
    P.want = P.dir >= 0 && P.p > 0 && lean(OPP[P.dir]) > 0.5 ? OPP[P.dir] : -1; // turn round halfway between tiles
    const fromX = P.tx + (P.dir >= 0 ? DX[P.dir] * P.p : 0), fromY = P.ty + (P.dir >= 0 ? DY[P.dir] * P.p : 0);
    if (swiping) P.want = -1;
    advance(P, playerSpeed(s) * dt, e => {
      if (swiping) {
        const q = e.queue;
        if (q >= 0 && playerCan(s, e.tx + DX[q], e.ty + DY[q])) { e.queue = -1; return q; } // the first opening the stored way
        if (e.dir >= 0 && e.moving !== false && playerCan(s, e.tx + DX[e.dir], e.ty + DY[e.dir])) return e.dir;
        e.queue = -1; // a wall ahead and no way the stored swipe can go: stop and forget it
        return -1;
      }
      if (arrows) {
        if (playerCan(s, e.tx + DX[input.want], e.ty + DY[input.want])) return input.want;
        if (e.dir >= 0 && playerCan(s, e.tx + DX[e.dir], e.ty + DY[e.dir])) return e.dir;
        return -1;
      }
      let best = -1, score = 0.15; // let go of the stick, or push straight into a wall: he stands still
      for (let d = 0; d < 4; d++) if (playerCan(s, e.tx + DX[d], e.ty + DY[d]) && lean(d) > score) { score = lean(d); best = d; }
      return best;
    }, true);
    const moved = pos(P), walked = Math.abs(moved.x - fromX) + Math.abs(moved.y - fromY);
    if (s.stamina > 0) { s.stamina = Math.max(0, s.stamina - walked * (s.sprinting ? TUNE.sprintDrain : 1)); if (s.stamina === 0) s.events.push({ type: 'tired' }); }
    const at = tileOf(P);
    for (const f of s.food) if (!f.gone && f.x === at.x && f.y === at.y) {
      f.gone = true;
      s.stamina = f.kind === 'potion' ? s.staminaMax : Math.min(s.staminaMax, s.stamina + s.staminaMax * TUNE.tomatoGive);
      s.events.push({ type: 'eat', kind: f.kind, x: f.x, y: f.y });
    }
    for (const b of s.beers) if (!b.gone && b.x === at.x && b.y === at.y) drink(s, b);
    for (const m of s.items) if (!m.gone && m.x === at.x && m.y === at.y) {
      if (m.kind === 'bolt') { m.gone = true; s.bolt = TUNE.boltTime; s.events.push({ type: 'bolt', x: m.x, y: m.y }); }
      else if (!s.held) { m.gone = true; s.held = 'trap'; s.events.push({ type: 'trap', x: m.x, y: m.y }); } // hands full: it stays on the floor
    }
    if (at.x === s.layout.exit.x && at.y === s.layout.exit.y) {
      s.score += TUNE.levelPoints; s.escaped++;
      s.events.push({ type: 'escape', points: TUNE.levelPoints, level: s.level });
      s.pause = TUNE.escapePause; s.pending = 'next';
      return s;
    }

    // the Minotaurs
    const me = pos(P);
    for (const b of s.bulls) {
      if (b.state === 'caged') {
        if (s.t >= b.openAt) { b.state = 'out'; b.scared = false; s.events.push({ type: 'open', id: b.id, x: b.cage.x, y: b.cage.y }); }
        else continue;
      }
      if (b.state === 'reform') { // slain: waits for the Idiot to be off its cage tile, then is caged again
        const t = tileOf(P);
        if (t.x !== b.cage.x || t.y !== b.cage.y) { b.state = 'caged'; b.openAt = s.t + TUNE.reform; }
        continue;
      }
      if (b.stun > 0) { b.stun = Math.max(0, b.stun - dt); continue; } // caught in a Booby Trap: stands there, harmless
      const speed = bullSpeed(s.level) * (b.scared ? TUNE.scaredMult : 1);
      advance(b, speed * dt, e => bullChoose(s, e, rnd), false);
      const bt = tileOf(b), trap = s.laid.findIndex(t => t.x === bt.x && t.y === bt.y);
      if (trap >= 0) { // it walked onto a Booby Trap: snapped, stunned, and the trap is used up
        s.laid.splice(trap, 1); b.stun = TUNE.stun;
        s.events.push({ type: 'snap', x: bt.x, y: bt.y, id: b.id });
        continue;
      }
      const q = pos(b);
      if (Math.abs(q.x - me.x) + Math.abs(q.y - me.y) < TUNE.touch) {
        if (b.scared) {
          s.chain++; const pts = TUNE.bullPoints * Math.pow(2, s.chain - 1);
          s.score += pts; s.slain++;
          s.events.push({ type: 'slay', points: pts, x: q.x, y: q.y, id: b.id });
          b.state = 'reform'; b.scared = false; b.tx = b.cage.x; b.ty = b.cage.y; b.p = 0; b.dir = -1;
        } else {
          s.lives--;
          s.events.push({ type: 'caught', x: me.x, y: me.y, lives: s.lives });
          s.pause = TUNE.caughtPause; s.pending = s.lives > 0 ? 'restart' : 'over';
          return s;
        }
      }
    }
    return s;
  }

  // how far the torch reaches right now (tiles): everything lit during the preview, then it burns down to nothing
  function torchReach(s) {
    if (!s.dark || s.t < s.lightsAt || s.bolt > 0) return Infinity;
    return Math.max(0, TUNE.torch * (1 - (s.t - s.lightsAt) / TUNE.torchBurn));
  }

  const api = { torchReach, CELLS, TILES, TUNE, BEERS, DX, DY, OPP, idx, bullsFor, bullSpeed, chaseOdds, beersFor, isDark,
    makeMaze, distances, makeLayout, newRun, startLevel, resetLayout, step, pos, tileOf, playerCan, floorAt, lockedCage, advance, playerSpeed };
  if (typeof window !== 'undefined') window.MAGIC_LABYRINTH = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
