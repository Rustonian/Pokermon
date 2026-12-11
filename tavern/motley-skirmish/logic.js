/* Motley Skirmish: rules and numbers. No drawing in here.
   Round 1: the map, two forts, lots, workers and money. No fighting yet.
   Knobs live in TUNE. Positions are in cells (one cell = TUNE.cell pixels). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SkirmishLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TUNE = {
    cell: 20, cols: 64, rows: 36,

    startMoney: 100,
    startWorkers: 3,
    maxWorkers: 8,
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

    graveSlots: 3,             // Goblins per graveyard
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
    armyBuildTime: 12
  };

  var TEAMS = {
    good: { key: 'good', name: 'Good', money: 'crops', Money: 'Crops', worker: 'peasant', workerName: 'Peasant', home: 'Keep', army: 'Tavern' },
    evil: { key: 'evil', name: 'Evil', money: 'bones', Money: 'Bones', worker: 'goblin', workerName: 'Goblin', home: 'Dark keep', army: 'Crypt' }
  };

  var C = TUNE.cols, R = TUNE.rows;
  var T = { GRASS: 0, WATER: 1, ROCK: 2, WALL: 3, GATE: 4, YARD: 5 };

  /* The left fort. The right fort is the same thing turned half a circle,
     so both corners are identical and either team can sit in either one. */
  var FORT0 = {
    wall: { x: 2, y: 21, w: 15, h: 13 },
    gate: [{ x: 16, y: 26 }, { x: 16, y: 27 }],
    home: { x: 8, y: 26, w: 3, h: 3 },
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

  function inBay(x, y) {
    var ex = (x + 0.5) / 15, ey = (y + 0.5) / 10;
    return ex * ex + ey * ey < 1;
  }

  var MAP = (function buildMap() {
    var terrain = new Uint8Array(C * R);
    var owner = new Int8Array(C * R);
    var x, y, s;
    for (y = 0; y < R; y++) for (x = 0; x < C; x++) {
      owner[idx(x, y)] = -1;
      if (inBay(x, y)) terrain[idx(x, y)] = T.WATER;
      else if (inBay(C - 1 - x, R - 1 - y)) terrain[idx(x, y)] = T.ROCK;
    }
    var forts = [
      FORT0,
      {
        wall: rotRect(FORT0.wall),
        gate: FORT0.gate.map(rotCell),
        home: rotRect(FORT0.home),
        inside: FORT0.inside.map(rotRect),
        outside: FORT0.outside.map(rotRect)
      }
    ];
    for (s = 0; s < 2; s++) {
      var w = forts[s].wall;
      for (y = w.y; y < w.y + w.h; y++) for (x = w.x; x < w.x + w.w; x++) {
        var edge = (x === w.x || y === w.y || x === w.x + w.w - 1 || y === w.y + w.h - 1);
        terrain[idx(x, y)] = edge ? T.WALL : T.YARD;
        owner[idx(x, y)] = s;
      }
      forts[s].gate.forEach(function (g) { terrain[idx(g.x, g.y)] = T.GATE; });
    }
    var graves = [GRAVES0[0], GRAVES0[1], rotRect(GRAVES0[1]), GRAVES0[2], rotRect(GRAVES0[2])];
    graves[2].big = false; graves[4].big = false;
    return { terrain: terrain, owner: owner, forts: forts, graves: graves };
  })();

  function staticOpen(x, y, side) {
    if (x < 0 || y < 0 || x >= C || y >= R) return false;
    var t = MAP.terrain[idx(x, y)];
    if (t === T.WATER || t === T.ROCK || t === T.WALL) return false;
    if (t === T.GATE) return MAP.owner[idx(x, y)] === side;   // the gate opens only for its own side
    return true;
  }

  function isOpen(s, x, y, side) {
    return staticOpen(x, y, side) && !s.blocked[idx(x, y)];
  }

  /* ---------- new game ---------- */

  function newGame(teamA, teamB) {
    teamA = TEAMS[teamA] ? teamA : 'good';
    teamB = TEAMS[teamB] ? teamB : 'evil';
    var s = {
      time: 0,
      nextId: 1,
      sides: [
        { team: teamA, money: TUNE.startMoney, alt: false, earned: 0 },
        { team: teamB, money: TUNE.startMoney, alt: teamA === teamB, earned: 0 }   // alternate colors in a mirror match
      ],
      homes: [],
      lots: [],
      graves: [],
      units: [],
      events: [],
      blocked: new Uint8Array(C * R)
    };
    var side, i;
    for (side = 0; side < 2; side++) {
      var f = MAP.forts[side];
      s.homes.push({ side: side, rect: f.home, queue: 0, timer: 0 });
      for (i = 0; i < f.inside.length; i++) s.lots.push({ id: s.lots.length, side: side, inside: true, rect: f.inside[i], building: null });
      for (i = 0; i < f.outside.length; i++) s.lots.push({ id: s.lots.length, side: side, inside: false, rect: f.outside[i], building: null });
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
    for (side = 0; side < 2; side++) for (i = 0; i < TUNE.startWorkers; i++) spawnWorker(s, side);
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
    for (var i = 0; i < s.units.length; i++) if (s.units[i].side === side) n++;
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

  function spawnWorker(s, side) {
    var home = s.homes[side], gate = MAP.forts[side].gate[0];
    var ring = ringCells(s, home.rect, side);
    ring.sort(function (a, b) {
      return dist(a.x, a.y, gate.x, gate.y) - dist(b.x, b.y, gate.x, gate.y);
    });
    var spot = ring[0];
    for (var i = 0; i < ring.length; i++) if (!cellTaken(s, ring[i].x, ring[i].y)) { spot = ring[i]; break; }
    var u = {
      id: s.nextId++, side: side, kind: TEAMS[s.sides[side].team].worker,
      x: spot.x + 0.5, y: spot.y + 0.5,
      path: [], state: 'idle', job: null, carrying: 0, timer: 0, retry: 0, face: side === 0 ? 1 : -1
    };
    s.units.push(u);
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
    // pull the string tight so workers do not walk in staircases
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

  /* ---------- jobs ---------- */

  function plotSlotPos(lot, k) { return { x: lot.rect.x + 0.8 + k * 1.4, y: lot.rect.y + 1.6 }; }
  function graveSlotPos(g, k) {
    var n = g.slots.length;
    return { x: g.rect.x + 0.6 + k * ((g.rect.w - 1.2) / Math.max(1, n - 1)), y: g.rect.y + (k % 2 ? 1.1 : g.rect.h - 0.9) };
  }

  function jobSource(s, u) {
    if (!u.job) return null;
    if (u.job.type === 'plot') {
      var lot = s.lots[u.job.id];
      return (lot && lot.building && lot.building.type === 'plot' && lot.building.done) ? lot.building : null;
    }
    return s.graves[u.job.id] || null;
  }
  function jobPos(s, u) {
    if (u.job.type === 'plot') return plotSlotPos(s.lots[u.job.id], u.job.slot);
    return graveSlotPos(s.graves[u.job.id], u.job.slot);
  }
  function jobLoad(u) { return u.job.type === 'plot' ? TUNE.plotLoad : TUNE.graveLoad; }
  function jobTime(u) { return u.job.type === 'plot' ? TUNE.plotWorkTime : TUNE.graveWorkTime; }

  function releaseJob(s, u) {
    if (!u.job) return;
    var src = u.job.type === 'plot'
      ? (s.lots[u.job.id] && s.lots[u.job.id].building)
      : s.graves[u.job.id];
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
    if (type === 'plot') {
      var lot = s.lots[id];
      if (!canWorkPlot(s, u, lot)) return false;
      src = lot.building;
    } else {
      if (u.kind !== 'goblin' || !s.graves[id]) return false;
      src = s.graves[id];
    }
    if (u.job && u.job.type === type && u.job.id === id) return true;
    k = freeSlot(src.slots);
    if (k < 0) return false;
    releaseJob(s, u);
    src.slots[k] = u.id;
    u.job = { type: type, id: id, slot: k };
    return true;
  }

  function pickJob(s, u) {
    var best = -1, bestScore = 1e9, i, c, sc;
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
      if (sc < bestScore) { bestScore = sc; best = i; }
    }
    return best >= 0 && takeJob(s, u, 'grave', best);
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
    lot.building = { type: type, progress: 0, done: false, time: type === 'plot' ? TUNE.plotBuildTime : TUNE.armyBuildTime };
    if (type === 'plot') { lot.building.stock = TUNE.plotStartStock; lot.building.slots = newSlots(TUNE.plotSlots); }
    if (type === 'army') { rebuildBlocked(s); nudgeOut(s); repathAll(s); }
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

  function canTrain(s, side) {
    var home = s.homes[side];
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

  function unitById(s, id) {
    for (var i = 0; i < s.units.length; i++) if (s.units[i].id === id) return s.units[i];
    return null;
  }

  /* Walk somewhere and stand there until told to work again. */
  function orderMove(s, ids, x, y) {
    var n = 0;
    ids.forEach(function (id, k) {
      var u = unitById(s, id);
      if (!u) return;
      var ox = (k % 3 - 1) * 0.8, oy = (Math.floor(k / 3) % 3) * 0.8;
      releaseJob(s, u);
      if (goTo(s, u, x + (ids.length > 1 ? ox : 0), y + (ids.length > 1 ? oy : 0))) { u.state = 'moving'; n++; }
    });
    return n;
  }

  /* Send workers to a crop plot or a graveyard. Returns the ids that could not take the job. */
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

  function resumeWork(s, ids) {
    ids.forEach(function (uid) {
      var u = unitById(s, uid);
      if (!u || (u.state !== 'held' && u.state !== 'moving')) return;
      u.path = [];
      u.state = 'idle'; u.retry = 0;
      if (u.carrying > 0) goHome(s, u);
    });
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
      var end = u.path[u.path.length - 1];
      var p = findPath(s, u.side, u.x, u.y, end.x, end.y);
      u.path = p || [];
      if (!p && (u.state === 'toWork' || u.state === 'toHome')) { releaseJob(s, u); u.state = 'idle'; u.retry = 1; }
    });
  }

  /* ---------- the clock ---------- */

  function moveAlong(u, dt) {
    var left = TUNE.workerSpeed * dt;
    while (left > 0 && u.path.length) {
      var p = u.path[0], d = dist(u.x, u.y, p.x, p.y);
      if (Math.abs(p.x - u.x) > 0.01) u.face = p.x > u.x ? 1 : -1;
      if (d <= left) { u.x = p.x; u.y = p.y; u.path.shift(); left -= d; }
      else { u.x += (p.x - u.x) / d * left; u.y += (p.y - u.y) / d * left; left = 0; }
    }
  }

  function stepUnit(s, u, dt) {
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
        if (again && (u.job.type === 'plot' || again.stock >= TUNE.graveLoad)) goWork(s, u);
        else { releaseJob(s, u); u.state = 'idle'; u.retry = 0; }   // Goblins look for a fuller graveyard
        break;
    }
  }

  function step(s, dt) {
    if (!(dt > 0)) return;
    if (dt > 0.1) dt = 0.1;
    s.time += dt;
    var i;
    for (i = 0; i < s.lots.length; i++) {
      var b = s.lots[i].building;
      if (!b) continue;
      if (!b.done) {
        b.progress += dt / b.time;
        if (b.progress >= 1) { b.progress = 1; b.done = true; s.events.push({ type: 'built', side: s.lots[i].side, lot: i }); }
      } else if (b.type === 'plot') {
        b.stock = Math.min(TUNE.plotMaxStock, b.stock + TUNE.plotRegrow * dt);
      }
    }
    for (i = 0; i < s.graves.length; i++) {
      var g = s.graves[i];
      g.stock = Math.min(g.maxStock, g.stock + g.refill * dt);
    }
    for (i = 0; i < s.homes.length; i++) {
      var h = s.homes[i];
      if (h.queue > 0) {
        h.timer -= dt;
        if (h.timer <= 0) { spawnWorker(s, h.side); h.queue--; h.timer = h.queue > 0 ? TUNE.workerTrainTime : 0; }
      }
    }
    for (i = 0; i < s.units.length; i++) stepUnit(s, s.units[i], dt);
  }

  return {
    TUNE: TUNE, TEAMS: TEAMS, T: T, MAP: MAP,
    newGame: newGame, step: step,
    buildOptions: buildOptions, build: build, tearDown: tearDown,
    canTrain: canTrain, trainWorker: trainWorker, workerCount: workerCount,
    orderMove: orderMove, orderWork: orderWork, resumeWork: resumeWork,
    findPath: findPath, isOpen: isOpen, staticOpen: staticOpen, unitById: unitById,
    plotSlotPos: plotSlotPos, graveSlotPos: graveSlotPos, inRect: inRect, rotRect: rotRect
  };
});
