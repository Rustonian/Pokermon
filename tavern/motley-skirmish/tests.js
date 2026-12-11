/* Motley Skirmish checks. Run: node tavern/motley-skirmish/tests.js */
'use strict';
var L = require('./logic.js');
var TUNE = L.TUNE, MAP = L.MAP, T = L.T;
var C = TUNE.cols, R = TUNE.rows;
var passed = 0, failed = 0;

function check(ok, what) {
  if (ok) passed++;
  else { failed++; if (failed <= 25) console.log('FAIL: ' + what); }
}
function run(s, seconds, each) {
  var n = Math.round(seconds / 0.05);
  for (var i = 0; i < n; i++) { L.step(s, 0.05); if (each) each(i); }
}
function rng(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* 1. The two corners are the same thing turned half a circle. */
(function mapIsFair() {
  for (var y = 0; y < R; y++) for (var x = 0; x < C; x++) {
    var a = MAP.terrain[y * C + x], b = MAP.terrain[(R - 1 - y) * C + (C - 1 - x)];
    var same = (a === b) || (a === T.WATER && b === T.ROCK) || (a === T.ROCK && b === T.WATER);
    check(same, 'terrain mirrors at ' + x + ',' + y);
    var oa = MAP.owner[y * C + x], ob = MAP.owner[(R - 1 - y) * C + (C - 1 - x)];
    check((oa === -1 && ob === -1) || (oa >= 0 && ob === 1 - oa), 'owner mirrors at ' + x + ',' + y);
  }
  check(MAP.graves.length === 5, 'five graveyards');
  MAP.graves.forEach(function (g) {
    var r = L.rotRect(g);
    var has = MAP.graves.some(function (o) { return o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h; });
    check(has, 'graveyard has a twin');
  });
})();

/* 2. Each fort: 3 lots inside the walls, 5 outside, one gate. */
(function forts() {
  var s = L.newGame('good', 'evil');
  for (var side = 0; side < 2; side++) {
    var mine = s.lots.filter(function (l) { return l.side === side; });
    check(mine.filter(function (l) { return l.inside; }).length === 3, '3 inside lots');
    check(mine.filter(function (l) { return !l.inside; }).length === 5, '5 outside lots');
    check(MAP.forts[side].gate.length === 2, 'gate is two cells wide');
    mine.forEach(function (l) {
      for (var y = l.rect.y; y < l.rect.y + l.rect.h; y++) for (var x = l.rect.x; x < l.rect.x + l.rect.w; x++) {
        var t = MAP.terrain[y * C + x];
        check(l.inside ? t === T.YARD : t === T.GRASS, 'lot ' + l.id + ' sits on the right ground');
        check(l.inside ? MAP.owner[y * C + x] === side : true, 'inside lot is inside its own walls');
      }
    });
    check(L.workerCount(s, side) === TUNE.startWorkers, 'starting workers');
    check(s.sides[side].money === TUNE.startMoney, 'starting money');
  }
  // lots do not overlap anything
  var rects = s.lots.map(function (l) { return l.rect; }).concat(s.homes.map(function (h) { return h.rect; })).concat(s.graves.map(function (g) { return g.rect; }));
  for (var i = 0; i < rects.length; i++) for (var j = i + 1; j < rects.length; j++) {
    var a = rects[i], b = rects[j];
    check(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'nothing overlaps ' + i + '/' + j);
  }
})();

/* 3. The gate opens for you and stays shut for the other side. */
(function gates() {
  var s = L.newGame('good', 'evil');
  for (var side = 0; side < 2; side++) {
    var home = s.homes[side].rect, other = 1 - side;
    var inX = home.x - 1 + 0.5, inY = home.y + 0.5;
    var outLot = s.lots.filter(function (l) { return l.side === side && !l.inside; })[0].rect;
    check(!!L.findPath(s, side, inX, inY, outLot.x + 1.5, outLot.y + 1.5), 'own side can leave its fort');
    var theirHome = s.homes[other].rect;
    check(L.findPath(s, side, inX, inY, theirHome.x - 0.5, theirHome.y + 0.5) === null, 'cannot walk into the enemy fort');
    MAP.forts[side].gate.forEach(function (g) {
      check(L.staticOpen(g.x, g.y, side) === true, 'gate open for owner');
      check(L.staticOpen(g.x, g.y, other) === false, 'gate shut for enemy');
    });
    s.graves.forEach(function (g) {
      check(!!L.findPath(s, side, inX, inY, g.rect.x + 1.5, g.rect.y + 1.5), 'can reach graveyard ' + g.id);
    });
    s.lots.filter(function (l) { return l.side === side; }).forEach(function (l) {
      check(!!L.findPath(s, side, inX, inY, l.rect.x + 1.5, l.rect.y + 1.5), 'can reach own lot ' + l.id);
    });
  }
})();

/* 4. Building rules. */
(function building() {
  var s = L.newGame('good', 'evil');
  var gIn = s.lots.filter(function (l) { return l.side === 0 && l.inside; })[0];
  var gOut = s.lots.filter(function (l) { return l.side === 0 && !l.inside; });
  var eOut = s.lots.filter(function (l) { return l.side === 1 && !l.inside; })[0];
  check(L.build(s, gIn.id, 'plot') === false, 'no crops inside the walls');
  check(s.sides[0].money === TUNE.startMoney, 'a refused build costs nothing');
  check(L.build(s, eOut.id, 'plot') === false, 'Evil cannot plant crops');
  check(L.buildOptions(s, eOut.id).length === 1 && L.buildOptions(s, eOut.id)[0].name === 'Crypt', 'Evil builds a Crypt');
  check(L.buildOptions(s, gOut[0].id).some(function (o) { return o.name === 'Tavern'; }), 'Good builds a Tavern');
  check(L.build(s, gOut[0].id, 'plot') === true, 'crop plot outside');
  check(s.sides[0].money === TUNE.startMoney - TUNE.plotCost, 'plot costs crops');
  check(L.build(s, gOut[0].id, 'plot') === false, 'lot already used');
  check(L.build(s, gOut[1].id, 'plot') === true, 'second plot');
  check(L.build(s, gOut[2].id, 'plot') === false, 'cannot overspend');
  check(s.sides[0].money >= 0, 'money never negative');
  check(s.lots[gOut[0].id].building.done === false, 'building takes time');
  run(s, TUNE.plotBuildTime + 0.5);
  check(s.lots[gOut[0].id].building.done === true, 'plot finishes');
  check(L.tearDown(s, gOut[0].id) === true, 'tear down');
  check(s.lots[gOut[0].id].building === null, 'lot is empty again');
  check(s.sides[0].money < TUNE.startMoney, 'no refund');
})();

/* 5. Training workers. */
(function training() {
  var s = L.newGame('evil', 'good');
  s.sides[0].money = 10000;
  var made = 0;
  for (var i = 0; i < 20; i++) { if (L.trainWorker(s, 0)) made++; run(s, TUNE.workerTrainTime + 0.2); }
  check(L.workerCount(s, 0) === TUNE.maxWorkers, 'worker cap holds');
  check(made === TUNE.maxWorkers - TUNE.startWorkers, 'paid only for the ones trained');
  check(s.sides[0].money === 10000 - made * TUNE.workerCost + s.sides[0].earned, 'training cost adds up');
  check(s.units.every(function (u) { return u.side !== 0 || u.kind === 'goblin'; }), 'Evil trains Goblins');
  var s2 = L.newGame('good', 'good');
  check(s2.units.every(function (u) { return u.kind === 'peasant'; }), 'Good trains Peasants');
  s2.sides[0].money = 0;
  check(L.trainWorker(s2, 0) === false, 'cannot train with no money');
})();

/* 6. Money comes in: Good from crops, Evil from bones. */
(function income() {
  var s = L.newGame('good', 'evil');
  var gOut = s.lots.filter(function (l) { return l.side === 0 && !l.inside; });
  L.build(s, gOut[0].id, 'plot'); L.build(s, gOut[1].id, 'plot');
  run(s, 120);
  check(s.sides[0].earned > 0, 'Peasants bring crops home: ' + s.sides[0].earned);
  check(s.sides[1].earned > 0, 'Goblins bring bones home: ' + s.sides[1].earned);
  check(s.sides[0].earned % TUNE.plotLoad === 0, 'crops arrive in whole loads');
  check(s.sides[1].earned % TUNE.graveLoad === 0, 'bones arrive in whole loads');
  var ratio = s.sides[0].earned / s.sides[1].earned;
  check(ratio > 0.4 && ratio < 2.5, 'early income is in the same ballpark, ratio ' + ratio.toFixed(2));
  // Peasants with no plot stand idle, they do not dig graves
  var s3 = L.newGame('good', 'good');
  run(s3, 60);
  check(s3.sides[0].earned === 0 && s3.sides[1].earned === 0, 'no plots, no crops');
  check(s3.graves.every(function (g) { return g.stock >= (g.big ? TUNE.bigGraveStartStock : TUNE.graveStartStock); }), 'Good leaves graveyards alone');
  // Evil vs Evil both dig
  var s4 = L.newGame('evil', 'evil');
  run(s4, 90);
  check(s4.sides[0].earned > 0 && s4.sides[1].earned > 0, 'Evil vs Evil both earn');
  check(s4.sides[0].earned === s4.sides[1].earned, 'a mirror match earns evenly: ' + s4.sides[0].earned + ' vs ' + s4.sides[1].earned);
  check(s4.sides[1].alt === true && s4.sides[0].alt === false, 'second player gets the alternate colors in a mirror match');
  check(L.newGame('good', 'evil').sides[1].alt === false, 'no alternate colors when the teams differ');
})();

/* 7. Orders. */
(function orders() {
  var s = L.newGame('good', 'evil');
  var gOut = s.lots.filter(function (l) { return l.side === 0 && !l.inside; });
  L.build(s, gOut[0].id, 'plot');
  run(s, TUNE.plotBuildTime + 1);
  var peasants = s.units.filter(function (u) { return u.side === 0; }).map(function (u) { return u.id; });
  var goblins = s.units.filter(function (u) { return u.side === 1; }).map(function (u) { return u.id; });
  check(L.orderWork(s, peasants, 'grave', 0).length === peasants.length, 'Peasants will not dig graves');
  check(L.orderWork(s, goblins, 'plot', gOut[0].id).length === goblins.length, 'Goblins will not farm');
  var refused = L.orderWork(s, peasants, 'plot', gOut[0].id);
  check(refused.length === peasants.length - TUNE.plotSlots, 'a plot holds ' + TUNE.plotSlots + ' Peasants');
  L.orderMove(s, [peasants[0]], 30, 30);
  run(s, 30);
  var u = L.unitById(s, peasants[0]);
  check(u.state === 'held', 'a moved worker waits where it was sent');
  check(Math.abs(u.x - 30) < 1 && Math.abs(u.y - 30) < 1, 'and it got there');
  L.resumeWork(s, [peasants[0]]);
  run(s, 2);
  check(u.state !== 'held', 'back to work');
  // sending a worker into water puts it on the shore, not in the bay
  L.orderMove(s, [goblins[0]], 2, 2);
  run(s, 60);
  var g = L.unitById(s, goblins[0]);
  check(L.isOpen(s, Math.floor(g.x), Math.floor(g.y), 1), 'worker stops on dry land');
})();

/* 8. Same moves, same result. */
(function repeatable() {
  function play() {
    var s = L.newGame('good', 'evil');
    L.build(s, 3, 'plot'); L.trainWorker(s, 1);
    run(s, 60);
    return JSON.stringify([s.sides[0].money, s.sides[1].money, s.units.map(function (u) { return [u.x, u.y, u.state]; })]);
  }
  check(play() === play(), 'the game is repeatable');
})();

/* 9. Mash every button for ten minutes in all four matchups and make sure nothing breaks. */
(function mash() {
  var pairs = [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']];
  pairs.forEach(function (p, pi) {
    var s = L.newGame(p[0], p[1]), rand = rng(1234 + pi);
    run(s, 600, function (i) {
      if (i % 7 === 0) {
        var r = rand(), side = rand() < 0.5 ? 0 : 1;
        var ids = s.units.filter(function () { return rand() < 0.4; }).map(function (u) { return u.id; });
        var lot = Math.floor(rand() * s.lots.length);
        if (r < 0.2) L.build(s, lot, rand() < 0.6 ? 'plot' : 'army');
        else if (r < 0.27) L.tearDown(s, lot);
        else if (r < 0.45) L.trainWorker(s, side);
        else if (r < 0.6) L.orderMove(s, ids, rand() * C, rand() * R);
        else if (r < 0.75) L.orderWork(s, ids, 'grave', Math.floor(rand() * s.graves.length));
        else if (r < 0.9) L.orderWork(s, ids, 'plot', lot);
        else L.resumeWork(s, ids);
      }
      if (i % 20 !== 0) return;
      for (var k = 0; k < 2; k++) {
        check(s.sides[k].money >= 0, 'money never negative');
        check(L.workerCount(s, k) + s.homes[k].queue <= TUNE.maxWorkers, 'never over the worker cap');
      }
      s.units.forEach(function (u) {
        check(isFinite(u.x) && isFinite(u.y), 'worker position is a number');
        check(L.isOpen(s, Math.floor(u.x), Math.floor(u.y), u.side), 'worker ' + u.id + ' is never inside a wall, building or the bay (' + u.x.toFixed(1) + ',' + u.y.toFixed(1) + ' ' + u.state + ')');
        check(u.carrying === 0 || u.carrying === TUNE.plotLoad || u.carrying === TUNE.graveLoad, 'carries a whole load or nothing');
        var enemyYard = MAP.owner[Math.floor(u.y) * C + Math.floor(u.x)] === 1 - u.side;
        check(!enemyYard, 'worker never ends up inside the enemy fort');
      });
      s.lots.forEach(function (l) {
        var b = l.building;
        if (!b) return;
        check(b.progress >= 0 && b.progress <= 1, 'build progress in range');
        if (b.type === 'plot') {
          check(!l.inside && s.sides[l.side].team === 'good', 'plots only outside, only Good');
          check(b.stock >= 0 && b.stock <= TUNE.plotMaxStock, 'plot stock in range');
          b.slots.forEach(function (id, n) {
            if (!id) return;
            var u = L.unitById(s, id);
            check(!!u && u.job && u.job.type === 'plot' && u.job.id === l.id && u.job.slot === n, 'plot slot matches its Peasant');
          });
        }
      });
      s.graves.forEach(function (g) {
        check(g.stock >= 0 && g.stock <= g.maxStock, 'graveyard stock in range');
        g.slots.forEach(function (id, n) {
          if (!id) return;
          var u = L.unitById(s, id);
          check(!!u && u.job && u.job.type === 'grave' && u.job.id === g.id && u.job.slot === n, 'grave slot matches its Goblin');
        });
      });
      s.units.forEach(function (u) {
        if (!u.job) return;
        var src = u.job.type === 'plot' ? (s.lots[u.job.id].building || {}) : s.graves[u.job.id];
        check(src.slots && src.slots[u.job.slot] === u.id, 'worker job matches a real slot');
      });
    });
    s.events.length = 0;
  });
})();

console.log(passed + ' checks passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
