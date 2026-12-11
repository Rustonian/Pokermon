/* Motley Skirmish: rules and numbers. No drawing in here.
   Round 1: the map, two forts, lots, workers and money.
   Round 2: fighting units, the Village Idiot and the mob, walls that crack, repairs.
   Knobs live in TUNE and KINDS. Positions are in cells (one cell = TUNE.cell pixels). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SkirmishLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TUNE = {
    cell: 20, cols: 64, rows: 36,

    startMoney: 100,
    startWorkers: 3,           // Peasants a Good fort starts with
    ghostCount: 4,             // an Evil fort always has exactly this many Ghosts: they cannot be made or destroyed
    gardenRate: 0.5,           // crops per second from a Good keep's garden, with nobody working it
    gardenLoad: 5,             // the garden pays out in lumps of this size
    maxWorkers: 8,
    maxFighters: 12,           // 8 workers + 12 fighters = 20 a side
    trainQueueMax: 3,
    workerCost: 25,
    workerTrainTime: 6,
    workerSpeed: 3.2,          // cells per second

    plotCost: 40,
    plotBuildTime: 8,
    plotSlots: 2,              // Peasants per crop plot
    plotMaxStock: 30,
    plotStartStock: 10,
    plotRegrow: 2,             // crops per second
    plotLoad: 10,              // crops per trip
    plotWorkTime: 4,           // seconds to harvest a load

    graveSlots: 3,             // Ghosts per graveyard
    graveMaxStock: 60,
    graveStartStock: 40,
    graveRefill: 0.8,          // bones per second
    graveLoad: 12,             // bones per trip
    graveWorkTime: 5,          // seconds to dig a load
    bigGraveSlots: 4,
    bigGraveMaxStock: 100,
    bigGraveStartStock: 60,
    bigGraveRefill: 1.2,

    armyCost: 80,
    armyBuildTime: 12,

    wallHp: 900,               // each of a fort's four walls (the gate is part of its wall)
    crackAt: 0.66,             // a wall shows cracks below this share of its health
    repairRate: 10,            // health per second, per worker
    keepHp: 1200,
    plotHp: 150,
    armyHp: 450,
    structureMult: 0.5,        // swords and arrows are poor at knocking down buildings
    sight: 6.5,                // how far a fighter notices an enemy
    pileTime: 45,              // seconds a pile of bones lies on the field
    pileWorkTime: 1.5,
    inciteRadius: 3.5,
    inciteCooldown: 8
  };

  var TEAMS = {
    good: { key: 'good', name: 'Good', money: 'crops', Money: 'Crops', worker: 'peasant', workerName: 'Peasant', home: 'Keep', army: 'Tavern' },
    evil: { key: 'evil', name: 'Evil', money: 'bones', Money: 'Bones', worker: 'ghost', workerName: 'Ghost', home: 'Dark keep', army: 'Crypt' }
  };

  /* Every unit. cls is the job it does: worker, swarm, bruiser, shooter, siege, idiot. */
  var KINDS = {
    peasant:   { name: 'Peasant',       cls: 'worker',  hp: 30,  speed: 3.2 },
    ghost:     { name: 'Ghost',         cls: 'worker',  hp: 30,  speed: 3.2, immortal: true },   // Evil's collectors cannot be hurt
    idiot:     { name: 'Village Idiot', cls: 'idiot',   hp: 50,  speed: 3.0, cost: 30, time: 5 },
    mob:       { name: 'Angry mob',     cls: 'swarm',   hp: 45,  speed: 3.6, dmg: 6,  cd: 0.8, range: 0.9 },
    barbarian: { name: 'Barbarian',     cls: 'bruiser', hp: 200, speed: 2.4, dmg: 20, cd: 1.2, range: 1.0, cost: 60, time: 9 },
    elf:       { name: 'Elf',           cls: 'shooter', hp: 60,  speed: 3.0, dmg: 14, cd: 0.9, range: 6,   cost: 45, time: 7, shot: 'arrow' },
    tank:      { name: 'Tomato tank',   cls: 'siege',   hp: 160, speed: 1.6, dmg: 40, cd: 3,   range: 8,   cost: 90, time: 12, shot: 'tomato' },
    zombie:    { name: 'Zombie',        cls: 'swarm',   hp: 40,  speed: 2.6, dmg: 5,  cd: 0.9, range: 0.9, cost: 15, time: 3 },
    troll:     { name: 'Troll',         cls: 'bruiser', hp: 280, speed: 2.0, dmg: 26, cd: 1.5, range: 1.0, cost: 70, time: 10 },
    cyclops:   { name: 'Cyclops',       cls: 'shooter', hp: 130, speed: 2.2, dmg: 30, cd: 2.4, range: 4.5, cost: 60, time: 9, shot: 'rock' },
    trebuchet: { name: 'Trebuchet',     cls: 'siege',   hp: 200, speed: 1.3, dmg: 70, cd: 5,   range: 10,  cost: 100, time: 14, shot: 'boulder' }
  };
  var TRAIN = { good: ['idiot', 'barbarian', 'elf', 'tank'], evil: ['zombie', 'troll', 'cyclops', 'trebuchet'] };

  /* Who is strong against whom. Swarm beats Shooter, Shooter beats Bruiser, Bruiser beats Swarm, Swarm beats Siege. */
  var MULT = {
    swarm: { shooter: 1.6, siege: 1.5 },
    shooter: { bruiser: 2.2 },
    bruiser: { swarm: 1.6 }
  };
  var SHOT_SPEED = { arrow: 16, rock: 9, tomato: 7, boulder: 7 };   // cells per second

  var C = TUNE.cols, R = TUNE.rows;
  var T = { GRASS: 0, WATER: 1, ROCK: 2, WALL: 3, GATE: 4, YARD: 5 };

  /* The left fort. The right fort is the same thing turned half a circle,
     so both corners are identical and either team can sit in either one. */
  var FORT0 = {
    wall: { x: 2, y: 21, w: 15, h: 13 },
    gate: [{ x: 16, y: 26 }, { x: 16, y: 27 }],
    home: { x: 8, y: 26, w: 3, h: 3 },
    garden: { x: 12, y: 29, w: 3, h: 3 },      // the fourth corner of the yard: a Good keep's own little plot
    inside: [
      { x: 4, y: 23, w: 3, h: 3 },
      { x: 12, y: 23, w: 3, h: 3 },
      { x: 4, y: 29, w: 3, h: 3 }
    ],
    outside: [
      { x: 3, y: 16, w: 3, h: 3 },
      { x: 8, y: 16, w: 3, h: 3 },
      { x: 13, y: 16, w: 3, h: 3 },
      { x: 19, y: 22, w: 3, h: 3 },
      { x: 19, y: 30, w: 3, h: 3 }
    ]
  };

  var GRAVES0 = [
    { x: 30, y: 16, w: 4, h: 4, big: true },
    { x: 27, y: 25, w: 3, h: 3 },
    { x: 22, y: 9, w: 3, h: 3 }
  ];

  function rotRect(r) { return { x: C - r.x - r.w, y: R - r.y - r.h, w: r.w, h: r.h }; }
  function rotCell(c) { return { x: C - 1 - c.x, y: R - 1 - c.y }; }
  function idx(x, y) { return y * C + x; }
  function inRect(r, x, y) { return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; }
  function rectCenter(r) { return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function nearestOnRect(r, x, y) {
    return { x: Math.max(r.x + 0.01, Math.min(r.x + r.w - 0.01, x)), y: Math.max(r.y + 0.01, Math.min(r.y + r.h - 0.01, y)) };
  }

  function inBay(x, y) {
    var ex = (x + 0.5) / 15, ey = (y + 0.5) / 10;
    return ex * ex + ey * ey < 1;
  }

  var MAP = (function buildMap() {
    var terrain = new Uint8Array(C * R);
    var owner = new Int8Array(C * R);
    var section = new Int8Array(C * R);     // which wall a wall cell belongs to: side * 4 + (0 top, 1 right, 2 bottom, 3 left). Corners are -1.
    var sectionCells = [[], [], [], [], [], [], [], []];
    var x, y, s;
    for (y = 0; y < R; y++) for (x = 0; x < C; x++) {
      owner[idx(x, y)] = -1; section[idx(x, y)] = -1;
      if (inBay(x, y)) terrain[idx(x, y)] = T.WATER;
      else if (inBay(C - 1 - x, R - 1 - y)) terrain[idx(x, y)] = T.ROCK;
    }
    var forts = [
      FORT0,
      {
        wall: rotRect(FORT0.wall),
        gate: FORT0.gate.map(rotCell),
        home: rotRect(FORT0.home),
        garden: rotRect(FORT0.garden),
        inside: FORT0.inside.map(rotRect),
        outside: FORT0.outside.map(rotRect)
      }
    ];
    for (s = 0; s < 2; s++) {
      var w = forts[s].wall, x1 = w.x + w.w - 1, y1 = w.y + w.h - 1;
      for (y = w.y; y <= y1; y++) for (x = w.x; x <= x1; x++) {
        var edge = (x === w.x || y === w.y || x === x1 || y === y1);
        terrain[idx(x, y)] = edge ? T.WALL : T.YARD;
        owner[idx(x, y)] = s;
        if (!edge) continue;
        var corner = (x === w.x || x === x1) && (y === w.y || y === y1);
        if (corner) continue;
        var k = y === w.y ? 0 : x === x1 ? 1 : y === y1 ? 2 : 3;
        section[idx(x, y)] = s * 4 + k;
        sectionCells[s * 4 + k].push({ x: x, y: y });
      }
      forts[s].gate.forEach(function (g) { terrain[idx(g.x, g.y)] = T.GATE; });
    }
    var graves = [GRAVES0[0], GRAVES0[1], rotRect(GRAVES0[1]), GRAVES0[2], rotRect(GRAVES0[2])];
    graves[2].big = false; graves[4].big = false;
    return { terrain: terrain, owner: owner, section: section, sectionCells: sectionCells, forts: forts, graves: graves };
  })();

  /* The map with every wall standing. */
  function staticOpen(x, y, side) {
    if (x < 0 || y < 0 || x >= C || y >= R) return false;
    var t = MAP.terrain[idx(x, y)];
    if (t === T.WATER || t === T.ROCK || t === T.WALL) return false;
    if (t === T.GATE) return MAP.owner[idx(x, y)] === side;   // the gate opens only for its own side
    return true;
  }

  /* The map as it is right now: a broken wall is rubble anyone can cross. */
  function isOpen(s, x, y, side) {
    if (x < 0 || y < 0 || x >= C || y >= R) return false;
    var i = idx(x, y), t = MAP.terrain[i];
    if (t === T.WATER || t === T.ROCK) return false;
    if (t === T.WALL || t === T.GATE) {
      var sec = MAP.section[i];
      if (sec >= 0 && s.sections[sec].broken) return !s.blocked[i];
      if (t === T.WALL) return false;
      if (MAP.owner[i] !== side) return false;
    }
    return !s.blocked[i];
  }

  /* ---------- new game ---------- */

  function newGame(teamA, teamB) {
    teamA = TEAMS[teamA] ? teamA : 'good';
    teamB = TEAMS[teamB] ? teamB : 'evil';
    var s = {
      time: 0,
      nextId: 1,
      winner: null,
      sides: [
        { team: teamA, money: TUNE.startMoney, alt: false, earned: 0, garden: 0, gardenEarned: 0 },
        { team: teamB, money: TUNE.startMoney, alt: teamA === teamB, earned: 0, garden: 0, gardenEarned: 0 }   // alternate colors in a mirror match
      ],
      homes: [],
      lots: [],
      graves: [],
      sections: [],
      units: [],
      shots: [],
      piles: [],
      events: [],
      blocked: new Uint8Array(C * R)
    };
    var side, i;
    for (side = 0; side < 2; side++) {
      var f = MAP.forts[side];
      s.homes.push({ side: side, rect: f.home, queue: 0, timer: 0, hp: TUNE.keepHp, maxHp: TUNE.keepHp });
      for (i = 0; i < f.inside.length; i++) s.lots.push({ id: s.lots.length, side: side, inside: true, rect: f.inside[i], building: null });
      for (i = 0; i < f.outside.length; i++) s.lots.push({ id: s.lots.length, side: side, inside: false, rect: f.outside[i], building: null });
      for (i = 0; i < 4; i++) s.sections.push({ id: side * 4 + i, side: side, k: i, hp: TUNE.wallHp, maxHp: TUNE.wallHp, broken: false });
    }
    MAP.graves.forEach(function (g, n) {
      var big = !!g.big;
      s.graves.push({
        id: n, rect: g, big: big,
        stock: big ? TUNE.bigGraveStartStock : TUNE.graveStartStock,
        maxStock: big ? TUNE.bigGraveMaxStock : TUNE.graveMaxStock,
        refill: big ? TUNE.bigGraveRefill : TUNE.graveRefill,
        slots: newSlots(big ? TUNE.bigGraveSlots : TUNE.graveSlots)
      });
    });
    rebuildBlocked(s);
    for (side = 0; side < 2; side++) {
      var n0 = s.sides[side].team === 'evil' ? TUNE.ghostCount : TUNE.startWorkers;
      for (i = 0; i < n0; i++) spawnWorker(s, side);
    }
    s.events.length = 0;
    return s;
  }

  function newSlots(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }

  function rebuildBlocked(s) {
    var b = s.blocked, i, x, y;
    for (i = 0; i < b.length; i++) b[i] = 0;
    function fill(r) { for (y = r.y; y < r.y + r.h; y++) for (x = r.x; x < r.x + r.w; x++) b[idx(x, y)] = 1; }
    s.homes.forEach(function (h) { fill(h.rect); });
    s.lots.forEach(function (l) { if (l.building && l.building.type === 'army') fill(l.rect); });
  }

  function workerCount(s, side) {
    var n = 0;
    for (var i = 0; i < s.units.length; i++) if (s.units[i].side === side && s.units[i].cls === 'worker') n++;
    return n;
  }
  function fighterCount(s, side) {
    var n = 0;
    for (var i = 0; i < s.units.length; i++) if (s.units[i].side === side && s.units[i].cls !== 'worker') n++;
    return n;
  }
  function queuedFighters(s, side) {
    var n = 0;
    s.lots.forEach(function (l) { if (l.side === side && l.building && l.building.queue) n += l.building.queue.length; });
    return n;
  }

  /* The open cells in a ring around a rectangle. */
  function ringCells(s, r, side) {
    var out = [], x, y;
    for (y = r.y - 1; y <= r.y + r.h; y++) for (x = r.x - 1; x <= r.x + r.w; x++) {
      if (inRect(r, x, y)) continue;
      if (isOpen(s, x, y, side)) out.push({ x: x, y: y });
    }
    return out;
  }

  function cellTaken(s, x, y) {
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (Math.floor(u.x) === x && Math.floor(u.y) === y && !u.path.length) return true;
    }
    return false;
  }

  function makeUnit(s, side, kind, x, y) {
    var k = KINDS[kind];
    var u = {
      id: s.nextId++, side: side, kind: kind, cls: k.cls, hp: k.hp, maxHp: k.hp,
      x: x, y: y, path: [], state: 'idle', job: null, carrying: 0, timer: 0, retry: 0, face: side === 0 ? 1 : -1,
      cd: 0, think: 0, repath: 0, target: null, forced: false, dest: null, run: false, anim: 0, inciteCd: 0, skip: {}
    };
    s.units.push(u);
    return u;
  }

  function spawnNear(s, side, rect, tx, ty, kind) {
    var ring = ringCells(s, rect, side);
    if (!ring.length) return null;
    ring.sort(function (a, b) { return dist(a.x, a.y, tx, ty) - dist(b.x, b.y, tx, ty); });
    var spot = ring[0];
    for (var i = 0; i < ring.length; i++) if (!cellTaken(s, ring[i].x, ring[i].y)) { spot = ring[i]; break; }
    return makeUnit(s, side, kind, spot.x + 0.5, spot.y + 0.5);
  }

  function spawnWorker(s, side) {
    var gate = MAP.forts[side].gate[0];
    var u = spawnNear(s, side, s.homes[side].rect, gate.x, gate.y, TEAMS[s.sides[side].team].worker);
    s.events.push({ type: 'trained', side: side, id: u.id });
    return u;
  }

  /* ---------- finding a way ---------- */

  function Heap() { this.a = []; }
  Heap.prototype.push = function (n) {
    var a = this.a; a.push(n);
    var i = a.length - 1;
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      var t = a[p]; a[p] = a[i]; a[i] = t; i = p;
    }
  };
  Heap.prototype.pop = function () {
    var a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      var i = 0, n = a.length;
      for (;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < n && a[l].f < a[m].f) m = l;
        if (r < n && a[r].f < a[m].f) m = r;
        if (m === i) break;
        var t = a[m]; a[m] = a[i]; a[i] = t; i = m;
      }
    }
    return top;
  };

  function nearestOpen(s, side, tx, ty, fromX, fromY) {
    var cx = Math.floor(tx), cy = Math.floor(ty);
    if (isOpen(s, cx, cy, side)) return { x: cx, y: cy };
    var best = null, bestD = 1e9;
    for (var rad = 1; rad <= 8 && !best; rad++) {
      for (var y = cy - rad; y <= cy + rad; y++) for (var x = cx - rad; x <= cx + rad; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== rad) continue;
        if (!isOpen(s, x, y, side)) continue;
        var d = dist(x + 0.5, y + 0.5, tx, ty) + 0.01 * dist(x + 0.5, y + 0.5, fromX, fromY);
        if (d < bestD) { bestD = d; best = { x: x, y: y }; }
      }
    }
    return best;
  }

  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  function lineOpen(s, side, ax, ay, bx, by) {
    var d = dist(ax, ay, bx, by);
    if (d < 0.001) return true;
    var steps = Math.ceil(d / 0.2);
    var nx = -(by - ay) / d * 0.3, ny = (bx - ax) / d * 0.3;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps, px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
      if (!isOpen(s, Math.floor(px), Math.floor(py), side)) return false;
      if (!isOpen(s, Math.floor(px + nx), Math.floor(py + ny), side)) return false;
      if (!isOpen(s, Math.floor(px - nx), Math.floor(py - ny), side)) return false;
    }
    return true;
  }

  /* Returns a list of points to walk through, or null when there is no way. */
  function findPath(s, side, sx, sy, tx, ty) {
    var start = nearestOpen(s, side, sx, sy, sx, sy);
    var goal = nearestOpen(s, side, tx, ty, sx, sy);
    if (!start || !goal) return null;
    var exact = (goal.x === Math.floor(tx) && goal.y === Math.floor(ty));
    var endX = exact ? tx : goal.x + 0.5, endY = exact ? ty : goal.y + 0.5;
    if (start.x === goal.x && start.y === goal.y) return [{ x: endX, y: endY }];

    var g = new Float32Array(C * R), from = new Int32Array(C * R), closed = new Uint8Array(C * R);
    for (var i = 0; i < g.length; i++) { g[i] = 1e9; from[i] = -1; }
    var heap = new Heap();
    var si = idx(start.x, start.y), gi = idx(goal.x, goal.y);
    g[si] = 0;
    heap.push({ i: si, f: 0 });
    var found = false;
    while (heap.a.length) {
      var cur = heap.pop().i;
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === gi) { found = true; break; }
      var cx = cur % C, cy = (cur - cx) / C;
      for (var d = 0; d < 8; d++) {
        var nx = cx + DIRS[d][0], ny = cy + DIRS[d][1];
        if (!isOpen(s, nx, ny, side)) continue;
        if (d >= 4 && (!isOpen(s, cx + DIRS[d][0], cy, side) || !isOpen(s, cx, cy + DIRS[d][1], side))) continue;
        var ni = idx(nx, ny);
        if (closed[ni]) continue;
        var ng = g[cur] + (d >= 4 ? 1.4142 : 1);
        if (ng < g[ni]) {
          g[ni] = ng; from[ni] = cur;
          var hx = Math.abs(nx - goal.x), hy = Math.abs(ny - goal.y);
          heap.push({ i: ni, f: ng + Math.max(hx, hy) + 0.4142 * Math.min(hx, hy) });
        }
      }
    }
    if (!found) return null;
    var cells = [];
    for (var c = gi; c !== -1; c = from[c]) cells.push({ x: (c % C) + 0.5, y: Math.floor(c / C) + 0.5 });
    cells.reverse();
    cells[cells.length - 1] = { x: endX, y: endY };
    cells[0] = { x: sx, y: sy };
    // pull the string tight so units do not walk in staircases
    var out = [], at = 0;
    while (at < cells.length - 1) {
      var next = at + 1;
      for (var j = cells.length - 1; j > at + 1; j--) {
        if (lineOpen(s, side, cells[at].x, cells[at].y, cells[j].x, cells[j].y)) { next = j; break; }
      }
      out.push(cells[next]);
      at = next;
    }
    return out;
  }

  /* ---------- worker jobs ---------- */

  function plotSlotPos(lot, k) { return { x: lot.rect.x + 0.8 + k * 1.4, y: lot.rect.y + 1.6 }; }
  function graveSlotPos(g, k) {
    var n = g.slots.length;
    return { x: g.rect.x + 0.6 + k * ((g.rect.w - 1.2) / Math.max(1, n - 1)), y: g.rect.y + (k % 2 ? 1.1 : g.rect.h - 0.9) };
  }
  function pileById(s, id) {
    for (var i = 0; i < s.piles.length; i++) if (s.piles[i].id === id) return s.piles[i];
    return null;
  }

  /* Where a worker's load comes from: a crop plot, a graveyard, or a pile of bones left by the fallen. */
  function jobSource(s, u) {
    if (!u.job) return null;
    if (u.job.type === 'plot') {
      var lot = s.lots[u.job.id];
      return (lot && lot.building && lot.building.type === 'plot' && lot.building.done) ? lot.building : null;
    }
    if (u.job.type === 'grave') return s.graves[u.job.id] || null;
    if (u.job.type === 'pile') { var p = pileById(s, u.job.id); return p && p.stock > 0 ? p : null; }
    return null;
  }
  function jobPos(s, u) {
    if (u.job.type === 'plot') return plotSlotPos(s.lots[u.job.id], u.job.slot);
    if (u.job.type === 'pile') { var p = pileById(s, u.job.id); return { x: p.x, y: p.y }; }
    return graveSlotPos(s.graves[u.job.id], u.job.slot);
  }
  function jobLoad(u) { return u.job.type === 'plot' ? TUNE.plotLoad : TUNE.graveLoad; }
  function jobTime(u) { return u.job.type === 'plot' ? TUNE.plotWorkTime : u.job.type === 'pile' ? TUNE.pileWorkTime : TUNE.graveWorkTime; }

  function releaseJob(s, u) {
    if (!u.job) return;
    var src = null;
    if (u.job.type === 'plot') src = s.lots[u.job.id] && s.lots[u.job.id].building;
    else if (u.job.type === 'grave') src = s.graves[u.job.id];
    else if (u.job.type === 'pile') src = pileById(s, u.job.id);
    if (src && src.slots && src.slots[u.job.slot] === u.id) src.slots[u.job.slot] = 0;
    u.job = null;
  }

  function freeSlot(slots) { for (var i = 0; i < slots.length; i++) if (!slots[i]) return i; return -1; }

  function canWorkPlot(s, u, lot) {
    return u.kind === 'peasant' && lot && lot.side === u.side && lot.building &&
      lot.building.type === 'plot' && lot.building.done;
  }

  function takeJob(s, u, type, id) {
    var src, k;
    if (u.cls !== 'worker') return false;
    if (type === 'plot') {
      var lot = s.lots[id];
      if (!canWorkPlot(s, u, lot)) return false;
      src = lot.building;
    } else if (type === 'grave') {
      if (u.kind !== 'ghost' || !s.graves[id]) return false;
      src = s.graves[id];
    } else if (type === 'pile') {
      src = pileById(s, id);
      if (u.kind !== 'ghost' || !src || src.stock <= 0) return false;
    } else return false;
    if (u.job && u.job.type === type && u.job.id === id) return true;
    k = freeSlot(src.slots);
    if (k < 0) return false;
    releaseJob(s, u);
    src.slots[k] = u.id;
    u.job = { type: type, id: id, slot: k };
    return true;
  }

  function pickJob(s, u) {
    var best = -1, bestType = '', bestScore = 1e9, i, c, sc;
    if (u.kind === 'peasant') {
      for (i = 0; i < s.lots.length; i++) {
        var lot = s.lots[i];
        if (!canWorkPlot(s, u, lot) || freeSlot(lot.building.slots) < 0) continue;
        c = rectCenter(lot.rect); sc = dist(u.x, u.y, c.x, c.y);
        if (sc < bestScore) { bestScore = sc; best = i; }
      }
      return best >= 0 && takeJob(s, u, 'plot', best);
    }
    for (i = 0; i < s.graves.length; i++) {
      var g = s.graves[i];
      if (freeSlot(g.slots) < 0) continue;
      c = rectCenter(g.rect);
      sc = dist(u.x, u.y, c.x, c.y) + (g.stock >= TUNE.graveLoad ? 0 : 40);
      if (sc < bestScore) { bestScore = sc; best = i; bestType = 'grave'; }
    }
    for (i = 0; i < s.piles.length; i++) {
      var p = s.piles[i];
      if (p.stock <= 0 || p.slots[0]) continue;
      sc = dist(u.x, u.y, p.x, p.y) - 3;           // fresh bones are worth a short detour
      if (sc < bestScore) { bestScore = sc; best = p.id; bestType = 'pile'; }
    }
    return best >= 0 && takeJob(s, u, bestType, best);
  }

  function goTo(s, u, x, y) {
    var p = findPath(s, u.side, u.x, u.y, x, y);
    if (!p) return false;
    u.path = p;
    return true;
  }

  function goWork(s, u) {
    var p = jobPos(s, u);
    if (!goTo(s, u, p.x, p.y)) { releaseJob(s, u); u.state = 'idle'; u.retry = 1; return false; }
    u.state = 'toWork';
    return true;
  }

  function goHome(s, u) {
    var home = s.homes[u.side], ring = ringCells(s, home.rect, u.side), best = null, bd = 1e9;
    for (var i = 0; i < ring.length; i++) {
      var d = dist(ring[i].x + 0.5, ring[i].y + 0.5, u.x, u.y);
      if (d < bd) { bd = d; best = ring[i]; }
    }
    if (!best || !goTo(s, u, best.x + 0.5, best.y + 0.5)) { u.state = 'held'; return false; }
    u.state = 'toHome';
    return true;
  }

  /* Walk to the nearest spot beside a wall that this worker can reach. */
  function goRepair(s, u, secId) {
    var cells = MAP.sectionCells[secId], spots = [], seen = {}, i, d;
    for (i = 0; i < cells.length; i++) for (d = 0; d < 4; d++) {
      var x = cells[i].x + DIRS[d][0], y = cells[i].y + DIRS[d][1], key = x + ',' + y;
      if (seen[key] || !isOpen(s, x, y, u.side)) continue;
      seen[key] = 1;
      spots.push({ x: x + 0.5, y: y + 0.5, d: dist(x + 0.5, y + 0.5, u.x, u.y) });
    }
    spots.sort(function (a, b) { return a.d - b.d; });
    for (i = 0; i < spots.length && i < 4; i++) {
      if (goTo(s, u, spots[i].x, spots[i].y)) { u.state = 'toRepair'; return true; }
    }
    return false;
  }

  /* ---------- what the player can do ---------- */

  function buildOptions(s, lotId) {
    var lot = s.lots[lotId];
    if (!lot || lot.building) return [];
    var side = s.sides[lot.side], team = TEAMS[side.team], out = [];
    if (side.team === 'good') {
      out.push({
        type: 'plot', name: 'Crop plot', cost: TUNE.plotCost,
        ok: !lot.inside && side.money >= TUNE.plotCost,
        why: lot.inside ? 'Crops only grow outside the walls' : (side.money < TUNE.plotCost ? 'Not enough ' + team.money : '')
      });
    }
    out.push({
      type: 'army', name: team.army, cost: TUNE.armyCost,
      ok: side.money >= TUNE.armyCost,
      why: side.money < TUNE.armyCost ? 'Not enough ' + team.money : ''
    });
    return out;
  }

  function build(s, lotId, type) {
    var opts = buildOptions(s, lotId), opt = null;
    for (var i = 0; i < opts.length; i++) if (opts[i].type === type) opt = opts[i];
    if (!opt || !opt.ok) return false;
    var lot = s.lots[lotId];
    s.sides[lot.side].money -= opt.cost;
    var hp = type === 'plot' ? TUNE.plotHp : TUNE.armyHp;
    lot.building = { type: type, progress: 0, done: false, time: type === 'plot' ? TUNE.plotBuildTime : TUNE.armyBuildTime, hp: hp, maxHp: hp };
    if (type === 'plot') { lot.building.stock = TUNE.plotStartStock; lot.building.slots = newSlots(TUNE.plotSlots); }
    if (type === 'army') { lot.building.queue = []; rebuildBlocked(s); nudgeOut(s); repathAll(s); }
    s.events.push({ type: 'build', side: lot.side, lot: lotId });
    return true;
  }

  function tearDown(s, lotId) {
    var lot = s.lots[lotId];
    if (!lot || !lot.building) return false;
    var wasArmy = lot.building.type === 'army';
    if (lot.building.type === 'plot') {
      s.units.forEach(function (u) {
        if (u.job && u.job.type === 'plot' && u.job.id === lotId) {
          u.job = null;
          if (u.state === 'toWork' || u.state === 'working') { u.state = 'idle'; u.path = []; }
        }
      });
    }
    lot.building = null;
    if (wasArmy) { rebuildBlocked(s); repathAll(s); }
    return true;
  }

  function maxWorkersFor(s, side) { return s.sides[side].team === 'evil' ? TUNE.ghostCount : TUNE.maxWorkers; }

  function canTrain(s, side) {
    var home = s.homes[side];
    if (s.sides[side].team === 'evil') return false;       // Ghosts cannot be made
    return s.sides[side].money >= TUNE.workerCost &&
      workerCount(s, side) + home.queue < TUNE.maxWorkers &&
      home.queue < TUNE.trainQueueMax;
  }

  function trainWorker(s, side) {
    if (!canTrain(s, side)) return false;
    var home = s.homes[side];
    s.sides[side].money -= TUNE.workerCost;
    if (home.queue === 0) home.timer = TUNE.workerTrainTime;
    home.queue++;
    return true;
  }

  /* What a Tavern or Crypt can train, and whether it can right now. */
  function trainOptions(s, lotId) {
    var lot = s.lots[lotId];
    if (!lot || !lot.building || lot.building.type !== 'army' || !lot.building.done) return [];
    var side = s.sides[lot.side], team = TEAMS[side.team];
    var full = fighterCount(s, lot.side) + queuedFighters(s, lot.side) >= TUNE.maxFighters;
    var busy = lot.building.queue.length >= TUNE.trainQueueMax;
    return TRAIN[side.team].map(function (kind) {
      var k = KINDS[kind], poor = side.money < k.cost;
      return { kind: kind, name: k.name, cost: k.cost, ok: !full && !busy && !poor,
        why: full ? 'Army is full' : busy ? 'Three at a time' : poor ? 'Not enough ' + team.money : '' };
    });
  }

  function trainUnit(s, lotId, kind) {
    var opts = trainOptions(s, lotId), opt = null;
    for (var i = 0; i < opts.length; i++) if (opts[i].kind === kind) opt = opts[i];
    if (!opt || !opt.ok) return false;
    var lot = s.lots[lotId];
    s.sides[lot.side].money -= opt.cost;
    lot.building.queue.push({ kind: kind, timer: KINDS[kind].time });
    return true;
  }

  function unitById(s, id) {
    for (var i = 0; i < s.units.length; i++) if (s.units[i].id === id) return s.units[i];
    return null;
  }

  /* Walk somewhere. Workers stand there until told to work again.
     Fighters fight anything they meet on the way, unless run is true. */
  function orderMove(s, ids, x, y, run) {
    var n = 0;
    ids.forEach(function (id, k) {
      var u = unitById(s, id);
      if (!u) return;
      var many = ids.length > 1;
      var tx = x + (many ? (k % 3 - 1) * 0.9 : 0), ty = y + (many ? (Math.floor(k / 3) % 4) * 0.9 : 0);
      if (u.cls === 'worker') {
        releaseJob(s, u);
        if (goTo(s, u, tx, ty)) { u.state = 'moving'; n++; }
        return;
      }
      u.target = null; u.forced = false; u.path = []; u.repath = 0;
      u.dest = { x: tx, y: ty }; u.run = !!run;
      if (u.run) { var p = findPath(s, u.side, u.x, u.y, tx, ty); u.path = p || []; if (!p) { u.dest = null; u.run = false; } }
      n++;
    });
    return n;
  }

  /* Send workers to a crop plot, a graveyard or a pile of bones. Returns the ids that could not take the job. */
  function orderWork(s, ids, type, id) {
    var refused = [];
    ids.forEach(function (uid) {
      var u = unitById(s, uid);
      if (!u) return;
      if (!takeJob(s, u, type, id)) { refused.push(uid); return; }
      u.path = [];
      if (u.carrying > 0) goHome(s, u); else goWork(s, u);
    });
    return refused;
  }

  /* Send workers to mend one of their own cracked walls. Returns the ids that could not. */
  function orderRepair(s, ids, secId) {
    var sec = s.sections[secId], refused = [];
    ids.forEach(function (uid) {
      var u = unitById(s, uid);
      if (!u) return;
      if (!sec || u.cls !== 'worker' || sec.side !== u.side || sec.broken || sec.hp >= sec.maxHp) { refused.push(uid); return; }
      releaseJob(s, u);
      u.path = [];
      u.job = { type: 'repair', id: secId };
      if (!goRepair(s, u, secId)) { u.job = null; u.state = 'idle'; refused.push(uid); }
    });
    return refused;
  }

  /* Tell fighters to attack one thing: {k:'unit'|'lot'|'home'|'wall', id}. Returns the ids that cannot hurt it. */
  function orderAttack(s, ids, ref) {
    var refused = [];
    ids.forEach(function (uid) {
      var u = unitById(s, uid);
      if (!u) return;
      var info = targetInfo(s, ref, u.x, u.y);
      if (!info || info.side === u.side || !canHit(u, info)) { refused.push(uid); return; }
      u.target = { k: ref.k, id: ref.id }; u.forced = true; u.dest = null; u.run = false; u.path = []; u.repath = 0; u.skip = {};
    });
    return refused;
  }

  function resumeWork(s, ids) {
    ids.forEach(function (uid) {
      var u = unitById(s, uid);
      if (!u || u.cls !== 'worker' || (u.state !== 'held' && u.state !== 'moving')) return;
      u.path = [];
      u.state = 'idle'; u.retry = 0;
      if (u.carrying > 0) goHome(s, u);
    });
  }

  /* The Village Idiot's one move: every Peasant near him picks up a torch. There is no going back. */
  function inciteTargets(s, idiot) {
    return s.units.filter(function (p) {
      return p.side === idiot.side && p.kind === 'peasant' && dist(p.x, p.y, idiot.x, idiot.y) <= TUNE.inciteRadius;
    });
  }
  function incite(s, idiotId) {
    var u = unitById(s, idiotId);
    if (!u || u.kind !== 'idiot' || u.inciteCd > 0) return 0;
    var near = inciteTargets(s, u), n = 0;
    for (var i = 0; i < near.length; i++) {
      if (fighterCount(s, u.side) + queuedFighters(s, u.side) >= TUNE.maxFighters) break;
      var p = near[i];
      releaseJob(s, p);
      p.kind = 'mob'; p.cls = 'swarm'; p.hp = p.maxHp = KINDS.mob.hp;
      p.carrying = 0; p.path = []; p.state = 'idle'; p.target = null; p.dest = null; p.run = false; p.cd = 0; p.think = 0;
      n++;
    }
    if (n) { u.inciteCd = TUNE.inciteCooldown; s.events.push({ type: 'incite', side: u.side, x: u.x, y: u.y, n: n }); }
    return n;
  }

  function nudgeOut(s) {
    s.units.forEach(function (u) {
      if (isOpen(s, Math.floor(u.x), Math.floor(u.y), u.side)) return;
      var c = nearestOpen(s, u.side, u.x, u.y, u.x, u.y);
      if (c) { u.x = c.x + 0.5; u.y = c.y + 0.5; }
    });
  }

  function repathAll(s) {
    s.units.forEach(function (u) {
      if (!u.path.length) return;
      if (u.cls !== 'worker') { u.path = []; u.repath = 0; if (u.run) { u.run = false; } return; }
      var end = u.path[u.path.length - 1];
      var p = findPath(s, u.side, u.x, u.y, end.x, end.y);
      u.path = p || [];
      if (!p && (u.state === 'toWork' || u.state === 'toHome' || u.state === 'toRepair')) { releaseJob(s, u); u.state = 'idle'; u.retry = 1; }
    });
  }

  /* ---------- fighting ---------- */

  /* Where a target is and what it is, seen from one spot. Null when it is gone. */
  function targetInfo(s, ref, fx, fy) {
    var o, p;
    if (!ref) return null;
    if (ref.k === 'unit') {
      o = unitById(s, ref.id);
      if (!o || o.hp <= 0) return null;
      return { x: o.x, y: o.y, cls: o.cls, side: o.side, structure: false, immortal: !!KINDS[o.kind].immortal, d: dist(fx, fy, o.x, o.y) };
    }
    if (ref.k === 'lot') {
      o = s.lots[ref.id];
      if (!o || !o.building) return null;
      p = nearestOnRect(o.rect, fx, fy);
      return { x: p.x, y: p.y, cls: 'building', side: o.side, structure: true, d: dist(fx, fy, p.x, p.y) };
    }
    if (ref.k === 'home') {
      o = s.homes[ref.id];
      if (!o || o.hp <= 0) return null;
      p = nearestOnRect(o.rect, fx, fy);
      return { x: p.x, y: p.y, cls: 'building', side: o.side, structure: true, d: dist(fx, fy, p.x, p.y) };
    }
    if (ref.k === 'wall') {
      o = s.sections[ref.id];
      if (!o || o.broken) return null;
      var cells = MAP.sectionCells[ref.id], best = null, bd = 1e9;
      for (var i = 0; i < cells.length; i++) {
        var d = dist(fx, fy, cells[i].x + 0.5, cells[i].y + 0.5);
        if (d < bd) { bd = d; best = cells[i]; }
      }
      return { x: best.x + 0.5, y: best.y + 0.5, cls: 'wall', side: o.side, structure: true, d: bd };
    }
    return null;
  }

  /* Siege only hurts walls and buildings. Nothing else can hurt a wall. */
  function canHit(u, info) {
    var k = KINDS[u.kind];
    if (!k.dmg || info.immortal) return false;
    if (k.cls === 'siege') return info.structure;
    return info.cls !== 'wall';
  }

  function damageFor(u, info) {
    var k = KINDS[u.kind], m = (MULT[k.cls] && MULT[k.cls][info.cls]) || 1;
    if (info.structure && k.cls !== 'siege') m *= TUNE.structureMult;
    return k.dmg * m;
  }

  function acquire(s, u) {
    var k = KINDS[u.kind], sight = Math.max(TUNE.sight, k.range + 1.5), best = null, bs = 1e9, i, d, o, info;
    function skipped(key) { return u.skip[key] > s.time; }
    if (k.cls !== 'siege') {
      for (i = 0; i < s.units.length; i++) {
        o = s.units[i];
        if (o.side === u.side || o.hp <= 0 || KINDS[o.kind].immortal) continue;
        d = dist(u.x, u.y, o.x, o.y);
        if (d <= sight && d < bs && !skipped('unit:' + o.id)) { bs = d; best = { k: 'unit', id: o.id }; }
      }
    }
    var pen = k.cls === 'siege' ? 0 : 100;          // fighters deal with enemy units before buildings
    for (i = 0; i < s.lots.length; i++) {
      o = s.lots[i];
      if (o.side === u.side || !o.building || skipped('lot:' + i)) continue;
      info = targetInfo(s, { k: 'lot', id: i }, u.x, u.y);
      if (info.d <= sight && info.d + pen < bs) { bs = info.d + pen; best = { k: 'lot', id: i }; }
    }
    for (i = 0; i < 2; i++) {
      if (i === u.side || s.homes[i].hp <= 0 || skipped('home:' + i)) continue;
      info = targetInfo(s, { k: 'home', id: i }, u.x, u.y);
      if (info.d <= sight && info.d + pen < bs) { bs = info.d + pen; best = { k: 'home', id: i }; }
    }
    if (k.cls === 'siege') {
      for (i = 0; i < s.sections.length; i++) {
        o = s.sections[i];
        if (o.side === u.side || o.broken || skipped('wall:' + i)) continue;
        info = targetInfo(s, { k: 'wall', id: i }, u.x, u.y);
        if (info.d <= sight && info.d < bs) { bs = info.d; best = { k: 'wall', id: i }; }
      }
    }
    return best;
  }

  function destroyBuilding(s, lotId) {
    var lot = s.lots[lotId];
    s.events.push({ type: 'destroyed', side: lot.side, lot: lotId, x: lot.rect.x + 1.5, y: lot.rect.y + 1.5 });
    tearDown(s, lotId);
  }

  function applyDamage(s, ref, dmg) {
    var o;
    if (ref.k === 'unit') {
      o = unitById(s, ref.id);
      if (!o || o.hp <= 0 || KINDS[o.kind].immortal) return;
      o.hp -= dmg;
      s.events.push({ type: 'hit', x: o.x, y: o.y });
    } else if (ref.k === 'lot') {
      o = s.lots[ref.id];
      if (!o || !o.building) return;
      o.building.hp -= dmg;
      s.events.push({ type: 'hit', x: o.rect.x + 1.5, y: o.rect.y + 1.5 });
      if (o.building.hp <= 0) destroyBuilding(s, ref.id);
    } else if (ref.k === 'home') {
      o = s.homes[ref.id];
      if (!o || o.hp <= 0) return;
      o.hp -= dmg;
      s.events.push({ type: 'hit', x: o.rect.x + 1.5, y: o.rect.y + 1.5 });
      if (o.hp <= 0) { o.hp = 0; s.winner = 1 - ref.id; s.events.push({ type: 'win', side: 1 - ref.id }); }
    } else if (ref.k === 'wall') {
      o = s.sections[ref.id];
      if (!o || o.broken) return;
      o.hp -= dmg;
      if (o.hp <= 0) {
        o.hp = 0; o.broken = true;                     // gone for the match
        s.events.push({ type: 'breach', side: o.side, sec: o.id });
        repathAll(s);
      }
    }
  }

  /* Standing walls and gates stop arrows, rocks and tomatoes. Break a wall and shots fly through the gap. */
  function shotClear(s, ax, ay, bx, by) {
    var d = dist(ax, ay, bx, by), steps = Math.ceil(d / 0.25);
    for (var i = 1; i < steps; i++) {
      var t = i / steps, x = Math.floor(ax + (bx - ax) * t), y = Math.floor(ay + (by - ay) * t);
      if (x < 0 || y < 0 || x >= C || y >= R) continue;
      var ter = MAP.terrain[idx(x, y)];
      if (ter !== T.WALL && ter !== T.GATE) continue;
      var sec = MAP.section[idx(x, y)];
      if (sec < 0 || !s.sections[sec].broken) return false;
    }
    return true;
  }

  /* When a fighter cannot walk straight to its target, find a spot it can shoot from. */
  function standoff(s, u, info, range) {
    var best = null, bd = 1e9;
    for (var a = 0; a < 12; a++) {
      var ang = a * Math.PI / 6;
      var x = info.x + Math.cos(ang) * range * 0.85, y = info.y + Math.sin(ang) * range * 0.85;
      if (!isOpen(s, Math.floor(x), Math.floor(y), u.side)) continue;
      if (info.cls !== 'wall' && !shotClear(s, x, y, info.x, info.y)) continue;
      var d = dist(u.x, u.y, x, y);
      if (d < bd) { var p = findPath(s, u.side, u.x, u.y, x, y); if (p) { bd = d; best = p; } }
    }
    return best;
  }

  function stepFighter(s, u, dt) {
    var k = KINDS[u.kind];
    u.cd -= dt; u.think -= dt; u.repath -= dt;
    if (u.anim > 0) u.anim -= dt;
    if (u.inciteCd > 0) u.inciteCd -= dt;

    if (u.run) {                                        // running: no stopping to fight
      moveAlong(u, dt, k.speed);
      if (!u.path.length) { u.run = false; u.dest = null; }
      return;
    }

    var info = u.target ? targetInfo(s, u.target, u.x, u.y) : null;
    if (u.target && (!info || (!u.forced && info.d > TUNE.sight * 1.8))) { u.target = null; u.forced = false; info = null; u.path = []; }
    if (!u.target && k.dmg && u.think <= 0) {
      u.think = 0.35;
      u.target = acquire(s, u);
      if (u.target) { info = targetInfo(s, u.target, u.x, u.y); u.path = []; u.repath = 0; }
    }

    if (u.target && info) {
      var reach = k.range + (info.structure ? 0.4 : 0.15);
      if (info.d <= reach && (!k.shot || info.cls === 'wall' || shotClear(s, u.x, u.y, info.x, info.y))) {
        u.path = [];
        if (Math.abs(info.x - u.x) > 0.05) u.face = info.x > u.x ? 1 : -1;
        if (u.cd <= 0) {
          u.cd = k.cd; u.anim = 0.25;
          var dmg = damageFor(u, info);
          if (k.shot) {
            s.shots.push({ kind: k.shot, side: u.side, x0: u.x, y0: u.y, x1: info.x, y1: info.y, t: 0,
              dur: Math.max(0.12, info.d / SHOT_SPEED[k.shot]), ref: { k: u.target.k, id: u.target.id }, dmg: dmg });
          } else applyDamage(s, u.target, dmg);
        }
        return;
      }
      if (u.repath <= 0 || !u.path.length) {
        u.repath = info.structure ? 2 : 0.5;
        var p = findPath(s, u.side, u.x, u.y, info.x, info.y);
        if (!p && k.range > 2) p = standoff(s, u, info, k.range);
        if (!p) {                                       // cannot get there: leave it alone for a few seconds
          u.skip[u.target.k + ':' + u.target.id] = s.time + 3;
          u.target = null; u.forced = false; u.path = [];
          return;
        }
        u.path = p;
      }
      moveAlong(u, dt, k.speed);
      return;
    }

    if (u.dest) {
      if (!u.path.length) {
        if (dist(u.x, u.y, u.dest.x, u.dest.y) < 0.7) { u.dest = null; return; }
        if (u.repath > 0) return;
        u.repath = 0.5;
        var q = findPath(s, u.side, u.x, u.y, u.dest.x, u.dest.y);
        if (!q) { u.dest = null; return; }
        u.path = q;
        var end = q[q.length - 1];
        u.dest = { x: end.x, y: end.y };
      }
      moveAlong(u, dt, k.speed);
    }
  }

  function stepShots(s, dt) {
    for (var i = s.shots.length - 1; i >= 0; i--) {
      var sh = s.shots[i];
      sh.t += dt;
      if (sh.t < sh.dur) continue;
      s.events.push({ type: 'land', kind: sh.kind, x: sh.x1, y: sh.y1 });
      applyDamage(s, sh.ref, sh.dmg);
      s.shots.splice(i, 1);
    }
  }

  /* Fighters standing on top of each other shuffle apart. */
  function spread(s, dt) {
    for (var i = 0; i < s.units.length; i++) {
      var a = s.units[i];
      if (a.cls === 'worker' || a.path.length) continue;
      for (var j = i + 1; j < s.units.length; j++) {
        var b = s.units[j];
        if (b.cls === 'worker' || b.path.length) continue;
        var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d >= 0.6) continue;
        if (d < 0.001) { dx = ((a.id * 7 + b.id) % 5) - 2 || 1; dy = ((a.id + b.id * 3) % 5) - 2; d = Math.sqrt(dx * dx + dy * dy); }
        var push = 1.2 * dt, px = dx / d * push, py = dy / d * push;
        if (isOpen(s, Math.floor(b.x + px), Math.floor(b.y + py), b.side)) { b.x += px; b.y += py; }
        if (isOpen(s, Math.floor(a.x - px), Math.floor(a.y - py), a.side)) { a.x -= px; a.y -= py; }
      }
    }
  }

  /* The fallen leave bones. Only Ghosts care. */
  function bury(s) {
    for (var i = s.units.length - 1; i >= 0; i--) {
      var u = s.units[i];
      if (u.hp > 0) continue;
      releaseJob(s, u);
      s.piles.push({ id: s.nextId++, x: u.x, y: u.y, stock: TUNE.graveLoad, slots: [0], ttl: TUNE.pileTime });
      s.events.push({ type: 'death', side: u.side, kind: u.kind, x: u.x, y: u.y });
      s.units.splice(i, 1);
    }
  }

  /* ---------- the clock ---------- */

  function moveAlong(u, dt, speed) {
    var left = (speed || TUNE.workerSpeed) * dt;
    while (left > 0 && u.path.length) {
      var p = u.path[0], d = dist(u.x, u.y, p.x, p.y);
      if (Math.abs(p.x - u.x) > 0.01) u.face = p.x > u.x ? 1 : -1;
      if (d <= left) { u.x = p.x; u.y = p.y; u.path.shift(); left -= d; }
      else { u.x += (p.x - u.x) / d * left; u.y += (p.y - u.y) / d * left; left = 0; }
    }
  }

  function stepWorker(s, u, dt) {
    if (u.path.length) { moveAlong(u, dt); if (u.path.length) return; }
    switch (u.state) {
      case 'idle':
        if (u.carrying > 0) { goHome(s, u); break; }
        u.retry -= dt;
        if (u.retry > 0) break;
        u.retry = 1;
        if (pickJob(s, u)) goWork(s, u);
        break;
      case 'moving':
        u.state = 'held';
        break;
      case 'held':
        break;
      case 'toRepair':
        u.state = 'repairing';
        break;
      case 'repairing':
        var sec = u.job && u.job.type === 'repair' ? s.sections[u.job.id] : null;
        if (!sec || sec.broken || sec.hp >= sec.maxHp) { u.job = null; u.state = 'idle'; u.retry = 0; break; }
        sec.hp = Math.min(sec.maxHp, sec.hp + TUNE.repairRate * dt);
        break;
      case 'toWork':
        if (!jobSource(s, u)) { releaseJob(s, u); u.state = 'idle'; break; }
        u.state = 'working'; u.timer = jobTime(u);
        break;
      case 'working':
        var src = jobSource(s, u);
        if (!src) { releaseJob(s, u); u.state = 'idle'; break; }
        if (src.stock < jobLoad(u)) break;                 // wait for it to grow back
        u.timer -= dt;
        if (u.timer <= 0) { src.stock -= jobLoad(u); u.carrying = jobLoad(u); goHome(s, u); }
        break;
      case 'toHome':
        if (u.carrying > 0) {
          s.sides[u.side].money += u.carrying;
          s.sides[u.side].earned += u.carrying;
          s.events.push({ type: 'deposit', side: u.side, x: u.x, y: u.y, amount: u.carrying });
          u.carrying = 0;
        }
        var again = jobSource(s, u);
        if (again && u.job.type === 'plot') goWork(s, u);
        else { releaseJob(s, u); u.state = 'idle'; u.retry = 0; }   // Ghosts look again each trip: the nearest bones, fresh piles first
        break;
    }
  }

  function step(s, dt) {
    if (!(dt > 0) || s.winner !== null) return;
    if (dt > 0.1) dt = 0.1;
    s.time += dt;
    var i;
    for (i = 0; i < s.lots.length; i++) {
      var lot = s.lots[i], b = lot.building;
      if (!b) continue;
      if (!b.done) {
        b.progress += dt / b.time;
        if (b.progress >= 1) { b.progress = 1; b.done = true; s.events.push({ type: 'built', side: lot.side, lot: i }); }
      } else if (b.type === 'plot') {
        b.stock = Math.min(TUNE.plotMaxStock, b.stock + TUNE.plotRegrow * dt);
      } else if (b.queue.length) {
        b.queue[0].timer -= dt;
        if (b.queue[0].timer <= 0) {
          var made = spawnNear(s, lot.side, lot.rect, C / 2, R / 2, b.queue[0].kind);
          if (made) { b.queue.shift(); s.events.push({ type: 'trained', side: lot.side, id: made.id }); }
          else b.queue[0].timer = 0.5;
        }
      }
    }
    for (i = 0; i < s.graves.length; i++) {
      var g = s.graves[i];
      g.stock = Math.min(g.maxStock, g.stock + g.refill * dt);
    }
    for (i = 0; i < 2; i++) {                             // a Good keep's garden pays a little, all by itself
      var sd = s.sides[i];
      if (sd.team !== 'good') continue;
      sd.garden += TUNE.gardenRate * dt;
      if (sd.garden >= TUNE.gardenLoad) {
        sd.garden -= TUNE.gardenLoad; sd.money += TUNE.gardenLoad; sd.gardenEarned += TUNE.gardenLoad;
        var gr = MAP.forts[i].garden;
        s.events.push({ type: 'deposit', side: i, x: gr.x + 1.5, y: gr.y + 1.2, amount: TUNE.gardenLoad });
      }
    }
    for (i = 0; i < s.homes.length; i++) {
      var h = s.homes[i];
      if (h.queue > 0) {
        h.timer -= dt;
        if (h.timer <= 0) { spawnWorker(s, h.side); h.queue--; h.timer = h.queue > 0 ? TUNE.workerTrainTime : 0; }
      }
    }
    for (i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (u.hp <= 0) continue;
      if (u.cls === 'worker') stepWorker(s, u, dt); else stepFighter(s, u, dt);
    }
    stepShots(s, dt);
    spread(s, dt);
    bury(s);
    for (i = s.piles.length - 1; i >= 0; i--) {
      var p = s.piles[i];
      p.ttl -= dt;
      if (p.stock <= 0 || (p.ttl <= 0 && !p.slots[0])) s.piles.splice(i, 1);
    }
  }

  return {
    TUNE: TUNE, TEAMS: TEAMS, KINDS: KINDS, TRAIN: TRAIN, MULT: MULT, T: T, MAP: MAP,
    newGame: newGame, step: step,
    buildOptions: buildOptions, build: build, tearDown: tearDown,
    canTrain: canTrain, trainWorker: trainWorker, workerCount: workerCount, maxWorkersFor: maxWorkersFor, fighterCount: fighterCount,
    trainOptions: trainOptions, trainUnit: trainUnit,
    orderMove: orderMove, orderWork: orderWork, orderRepair: orderRepair, orderAttack: orderAttack, resumeWork: resumeWork,
    incite: incite, inciteTargets: inciteTargets,
    findPath: findPath, isOpen: isOpen, staticOpen: staticOpen, unitById: unitById, targetInfo: targetInfo,
    spawn: makeUnit, shotClear: shotClear,
    plotSlotPos: plotSlotPos, graveSlotPos: graveSlotPos, inRect: inRect, rotRect: rotRect
  };
});
