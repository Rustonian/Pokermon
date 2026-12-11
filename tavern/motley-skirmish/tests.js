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
    check(L.workerCount(s, side) === (side === 0 ? TUNE.startWorkers : TUNE.ghostCount), 'starting workers');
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
  var s = L.newGame('good', 'evil');
  s.sides[0].money = 10000;
  var made = 0;
  for (var i = 0; i < 20; i++) { if (L.trainWorker(s, 0)) made++; run(s, TUNE.workerTrainTime + 0.2); }
  check(L.workerCount(s, 0) === TUNE.maxWorkers, 'worker cap holds');
  check(made === TUNE.maxWorkers - TUNE.startWorkers, 'paid only for the ones trained');
  check(s.sides[0].money === 10000 - made * TUNE.workerCost + s.sides[0].earned + s.sides[0].gardenEarned, 'training cost adds up');
  check(s.units.every(function (u) { return u.side !== 1 || u.kind === 'ghost'; }), 'Evil has Ghosts');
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
  check(s.sides[1].earned > 0, 'Ghosts bring bones home: ' + s.sides[1].earned);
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
  check(Math.abs(s4.sides[0].earned - s4.sides[1].earned) <= 2 * TUNE.graveLoad, 'a mirror match earns evenly, within a load or two: ' + s4.sides[0].earned + ' vs ' + s4.sides[1].earned);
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
  check(L.orderWork(s, goblins, 'plot', gOut[0].id).length === goblins.length, 'Ghosts will not farm');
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
    function lot2() { return Math.floor(rand() * s.lots.length); }
    run(s, 600, function (i) {
      if (i % 7 === 0) {
        var r = rand(), side = rand() < 0.5 ? 0 : 1;
        var ids = s.units.filter(function () { return rand() < 0.4; }).map(function (u) { return u.id; });
        if (i % 210 === 0) { for (var z = 0; z < 2; z++) s.sides[z].money += 300; }
        if (i % 14 === 0) {
          var r2 = rand(), any = s.units.length ? s.units[Math.floor(rand() * s.units.length)] : null;
          if (r2 < 0.3) L.trainUnit(s, lot2(), L.TRAIN[s.sides[side].team][Math.floor(rand() * 4)]);
          else if (r2 < 0.45 && any) L.orderAttack(s, ids, { k: 'unit', id: any.id });
          else if (r2 < 0.6) L.orderAttack(s, ids, { k: 'wall', id: Math.floor(rand() * 8) });
          else if (r2 < 0.7) L.orderAttack(s, ids, { k: 'home', id: side });
          else if (r2 < 0.8) L.orderAttack(s, ids, { k: 'lot', id: Math.floor(rand() * s.lots.length) });
          else if (r2 < 0.9) L.orderRepair(s, ids, Math.floor(rand() * 8));
          else s.units.forEach(function (u) { if (u.kind === 'idiot') L.incite(s, u.id); });
        }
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
        check(L.fighterCount(s, k) <= TUNE.maxFighters, 'never over the army cap');
        check(s.homes[k].hp >= 0 && s.homes[k].hp <= s.homes[k].maxHp, 'keep health in range');
      }
      s.units.forEach(function (u) {
        check(isFinite(u.x) && isFinite(u.y), 'worker position is a number');
        check(L.isOpen(s, Math.floor(u.x), Math.floor(u.y), u.side), 'worker ' + u.id + ' is never inside a wall, building or the bay (' + u.x.toFixed(1) + ',' + u.y.toFixed(1) + ' ' + u.state + ')');
        check(u.carrying === 0 || u.carrying === TUNE.plotLoad || u.carrying === TUNE.graveLoad, 'carries a whole load or nothing');
        check(u.hp > 0 && u.hp <= u.maxHp, 'the living have health');
        check(u.cls === L.KINDS[u.kind].cls, 'unit class matches its kind');
        var enemyYard = MAP.owner[Math.floor(u.y) * C + Math.floor(u.x)] === 1 - u.side && MAP.terrain[Math.floor(u.y) * C + Math.floor(u.x)] === T.YARD;
        var breached = s.sections.some(function (x) { return x.side === 1 - u.side && x.broken; });
        check(!enemyYard || breached, 'nobody is inside the enemy fort while its walls stand');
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
      s.sections.forEach(function (x) {
        check(x.hp >= 0 && x.hp <= x.maxHp, 'wall health in range');
        check(x.broken === (x.hp <= 0), 'a wall is broken exactly when its health is gone');
      });
      s.units.forEach(function (u) {
        if (!u.job || u.job.type === 'repair' || u.job.type === 'pile') return;
        var src = u.job.type === 'plot' ? (s.lots[u.job.id].building || {}) : s.graves[u.job.id];
        check(src.slots && src.slots[u.job.slot] === u.id, 'worker job matches a real slot');
      });
    });
    s.events.length = 0;
  });
})();


/* ---------- round 2: the fighting ---------- */

function arena(a, b) {
  var s = L.newGame(a || 'good', b || 'evil');
  s.units.length = 0;
  return s;
}
function alive(s, side) { return s.units.filter(function (u) { return u.side === side; }).length; }
/* Line up two little armies in the open field and let them at it. Returns the side left standing. */
function duel(kindsA, kindsB) {
  var s = arena('good', 'evil');
  kindsA.forEach(function (k, i) { L.spawn(s, 0, k, 28.5, 3.5 + i * 0.9); });
  kindsB.forEach(function (k, i) { L.spawn(s, 1, k, 34.5, 3.5 + i * 0.9); });
  run(s, 90, null);
  var a = alive(s, 0), b = alive(s, 1);
  return a && !b ? 0 : b && !a ? 1 : -1;
}

/* 10. The counter loop, at roughly even cost. */
(function counters() {
  check(duel(['elf'], ['zombie', 'zombie', 'zombie']) === 1, 'Swarm beats Shooter: 3 Zombies beat an Elf');
  check(duel(['mob', 'mob', 'mob'], ['cyclops']) === 0, 'Swarm beats Shooter: 3 of the mob beat a Cyclops');
  check(duel(['elf', 'elf'], ['troll']) === 0, 'Shooter beats Bruiser: 2 Elves beat a Troll');
  check(duel(['barbarian'], ['cyclops']) === 1, 'Shooter beats Bruiser: a Cyclops beats a Barbarian');
  check(duel(['barbarian'], ['zombie', 'zombie', 'zombie', 'zombie']) === 0, 'Bruiser beats Swarm: a Barbarian beats 4 Zombies');
  check(duel(['mob', 'mob', 'mob'], ['troll']) === 1, 'Bruiser beats Swarm: a Troll beats 3 of the mob');
  check(duel(['tank'], ['zombie']) === 1, 'Swarm beats Siege: a Zombie beats a tomato tank');
  check(duel(['mob'], ['trebuchet']) === 0, 'Swarm beats Siege: one of the mob beats a trebuchet');
  var K = L.KINDS;
  check(K.cyclops.dmg > K.elf.dmg && K.cyclops.cd > K.elf.cd && K.cyclops.range < K.elf.range, 'Cyclops: more powerful, less rapid, less range than Elf');
  check(K.tank.cls === 'siege' && K.trebuchet.cls === 'siege', 'tomato tank and trebuchet are the siege units');
})();

/* 11. Walls: only siege hurts them, they block shots, they can be repaired until they break, and then they are gone. */
(function walls() {
  var s = arena('good', 'evil');
  check(s.sections.length === 8, 'four walls a fort');
  s.sections.forEach(function (x) { check(MAP.sectionCells[x.id].length > 5, 'wall ' + x.id + ' has cells'); });
  var gateSec = MAP.section[MAP.forts[1].gate[0].y * C + MAP.forts[1].gate[0].x];
  check(gateSec >= 4, 'the gate is part of a wall, with the same health');
  var barb = L.spawn(s, 0, 'barbarian', 44.5, 9.5), elf = L.spawn(s, 0, 'elf', 44.5, 10.5);
  check(L.orderAttack(s, [barb.id, elf.id], { k: 'wall', id: gateSec }).length === 2, 'swords and arrows cannot hurt a wall');
  // shots do not pass a standing wall
  var gob = L.spawn(s, 1, 'zombie', 50.5, 4.5);
  L.orderAttack(s, [elf.id], { k: 'unit', id: gob.id });
  check(L.shotClear(s, 44.5, 9.5, 49.5, 9.5) === false, 'a standing wall blocks shots');
  run(s, 20);
  check(L.unitById(s, gob.id) && L.unitById(s, gob.id).hp === 40, 'an Elf outside cannot shoot a Zombie inside');
  check(s.homes[1].hp === s.homes[1].maxHp, 'the keep is safe behind its walls');
  // the tomato tank cracks it
  var tank = L.spawn(s, 0, 'tank', 41.5, 9.5);
  run(s, 12);
  check(s.sections[gateSec].hp < TUNE.wallHp && !s.sections[gateSec].broken, 'tomatoes crack the wall');
  // repair
  var hurt = s.sections[gateSec].hp;
  tank.hp = 0; run(s, 0.1);
  var fixer = L.spawn(s, 1, 'ghost', 50.5, 8.5);
  check(L.orderRepair(s, [fixer.id], gateSec).length === 0, 'a Ghost takes the repair job');
  check(L.orderRepair(s, [elf.id], gateSec).length === 1, 'fighters do not repair');
  barb.hp = 0; elf.hp = 0;
  run(s, 12);
  check(s.sections[gateSec].hp > hurt, 'a worker mends a cracked wall: ' + hurt + ' to ' + s.sections[gateSec].hp.toFixed(0));
  run(s, 80);
  check(s.sections[gateSec].hp === TUNE.wallHp, 'all the way back to full');
  check(L.unitById(s, fixer.id).state !== 'repairing', 'and then the worker stops');
  check(L.orderRepair(s, [fixer.id], gateSec).length === 1, 'nothing to repair on a whole wall');
  // break it for good
  L.orderMove(s, [fixer.id], 52.5, 5.5);
  var tanks = [L.spawn(s, 0, 'tank', 41.5, 9.5).id, L.spawn(s, 0, 'tank', 41.5, 8.5).id, L.spawn(s, 0, 'tank', 41.5, 7.5).id];
  L.orderAttack(s, tanks, { k: 'wall', id: gateSec });
  check(L.findPath(s, 0, 44.5, 9.5, 52.5, 8.5) === null, 'no way in while the walls stand');
  run(s, 40);
  check(s.sections[gateSec].broken === true, 'enough tomatoes break the wall');
  check(L.orderRepair(s, [fixer.id], gateSec).length === 1, 'a broken wall cannot be repaired');
  check(!!L.findPath(s, 0, 44.5, 9.5, 52.5, 8.5), 'the enemy can walk in through the gap');
  check(L.shotClear(s, 44.5, 8.5, 49.5, 8.5) === true, 'and shots fly through it');
  check(L.orderAttack(s, tanks, { k: 'home', id: 1 }).length === 0, 'now the tanks can be aimed at the keep');
  run(s, 200);
  check(s.sections[gateSec].broken === true && s.sections[gateSec].hp === 0, 'gone for the match');
  check(s.winner === 0, 'with the wall down the tanks roll on and level the keep: the left fort wins');
  var before = s.time; L.step(s, 0.05);
  check(s.time === before, 'the match stops when a keep falls');
})();

/* 12. The Village Idiot and the mob. */
(function mob() {
  var s = L.newGame('good', 'evil');
  s.sides[0].money = 1000;
  var out = s.lots.filter(function (l) { return l.side === 0 && !l.inside; });
  L.build(s, out[0].id, 'plot'); L.build(s, out[3].id, 'army');
  run(s, 14);
  check(L.trainOptions(s, out[3].id).map(function (o) { return o.kind; }).join() === 'idiot,barbarian,elf,tank', 'the Tavern trains Good units');
  check(L.trainUnit(s, out[3].id, 'troll') === false, 'the Tavern does not train Trolls');
  check(L.trainUnit(s, out[3].id, 'idiot') === true, 'train a Village Idiot');
  run(s, 6);
  var idiot = s.units.filter(function (u) { return u.kind === 'idiot'; })[0];
  check(!!idiot, 'the Village Idiot walks out of the Tavern');
  check(L.incite(s, idiot.id) === 0, 'nobody near him yet');
  var peasants = s.units.filter(function (u) { return u.kind === 'peasant'; });
  peasants.forEach(function (p, i) { p.x = idiot.x + 0.5 + i * 0.5; p.y = idiot.y; p.path = []; });
  var earned = s.sides[0].earned;
  check(L.incite(s, idiot.id) === peasants.length, 'Incite the mob turns every Peasant near him');
  check(s.units.filter(function (u) { return u.kind === 'mob'; }).length === peasants.length, 'they are the mob now');
  check(L.workerCount(s, 0) === 0, 'and they are not workers any more');
  check(L.incite(s, idiot.id) === 0, 'he needs a breather before the next one');
  run(s, 60);
  check(s.sides[0].earned <= earned + TUNE.plotLoad * peasants.length, 'the fields stop paying');
  check(s.units.filter(function (u) { return u.kind === 'peasant'; }).length === 0, 'a Peasant who joins the mob never goes back');
  check(L.orderWork(s, s.units.map(function (u) { return u.id; }), 'plot', out[0].id).length === s.units.length, 'the mob will not farm');
  // he can be replaced
  idiot.hp = 0; run(s, 0.1);
  check(L.trainUnit(s, out[3].id, 'idiot') === true, 'if he dies, Good can train another');
  // army cap
  s.sides[0].money = 100000;
  for (var i = 0; i < 40; i++) { L.trainUnit(s, out[3].id, 'elf'); run(s, 8); }
  check(L.fighterCount(s, 0) === TUNE.maxFighters, 'the army stops at ' + TUNE.maxFighters);
  // Evil
  var s2 = L.newGame('evil', 'good');
  s2.sides[0].money = 1000;
  L.build(s2, 0, 'army'); run(s2, 14);
  check(L.trainOptions(s2, 0).map(function (o) { return o.kind; }).join() === 'zombie,troll,cyclops,trebuchet', 'the Crypt trains Evil units');
  var m = s2.sides[0].money;
  L.trainUnit(s2, 0, 'zombie'); run(s2, 4);
  check(s2.units.some(function (u) { return u.kind === 'zombie'; }), 'a Zombie shambles out');
  check(s2.sides[0].money <= m - L.KINDS.zombie.cost + 200, 'and it cost bones');
})();

/* 13. The fallen leave bones, and Goblins collect them. */
(function bones() {
  var s = arena('evil', 'good');
  var g = L.spawn(s, 0, 'ghost', 30.5, 5.5); g.state = 'held';
  var victim = L.spawn(s, 1, 'peasant', 32.5, 5.5); victim.state = 'held';
  victim.hp = 0;
  run(s, 0.1);
  check(s.piles.length === 1, 'a pile of bones where it fell');
  L.resumeWork(s, [g.id]);
  run(s, 3);
  check(g.job && g.job.type === 'pile', 'the Ghost goes for the fresh bones');
  var e = s.sides[0].earned;
  run(s, 40);
  check(s.piles.length === 0, 'the pile is picked up');
  check(s.sides[0].earned >= e + TUNE.graveLoad, 'and carried home');
  var s2 = arena('good', 'good');
  var v2 = L.spawn(s2, 1, 'peasant', 32.5, 5.5); v2.hp = 0;
  run(s2, TUNE.pileTime + 2);
  check(s2.piles.length === 0, 'bones nobody wants fade away');
})();

/* 14. Orders for fighters. */
(function fighterOrders() {
  var s = arena('good', 'evil');
  var b = L.spawn(s, 0, 'barbarian', 25.5, 5.5), z = L.spawn(s, 1, 'zombie', 40.5, 5.5);
  run(s, 3);
  check(Math.abs(b.x - 25.5) < 0.01, 'fighters stand their ground when nothing is near');
  L.orderMove(s, [b.id], 38.5, 5.5);
  run(s, 30);
  check(L.unitById(s, z.id) === null, 'marching fighters deal with what they meet');
  var t = L.spawn(s, 1, 'troll', 44.5, 5.5);
  L.orderMove(s, [b.id], 25.5, 5.5, true);
  run(s, 2);
  check(L.unitById(s, t.id).hp === L.KINDS.troll.hp || b.x < 37, 'a running fighter does not stop to fight');
  var tank = L.spawn(s, 0, 'tank', 20.5, 5.5);
  check(L.orderAttack(s, [tank.id], { k: 'unit', id: t.id }).length === 1, 'siege cannot be aimed at a unit');
  check(L.orderAttack(s, [b.id], { k: 'unit', id: b.id }).length === 1, 'no attacking your own side');
})();


/* 15. Collectors that cannot be raided: Evil's Ghosts, and the Good keep's garden. */
(function safeIncome() {
  var s = L.newGame('good', 'evil');
  check(L.workerCount(s, 1) === TUNE.ghostCount, 'Evil starts with its Ghosts');
  s.sides[1].money = 5000;
  check(L.canTrain(s, 1) === false && L.trainWorker(s, 1) === false, 'Ghosts cannot be made');
  check(s.sides[1].money === 5000, 'and trying costs nothing');
  var ghost = s.units.filter(function (u) { return u.kind === 'ghost'; })[0];
  var b = L.spawn(s, 0, 'barbarian', ghost.x + 0.6, ghost.y), e = L.spawn(s, 0, 'elf', ghost.x - 3, ghost.y);
  check(L.orderAttack(s, [b.id, e.id], { k: 'unit', id: ghost.id }).length === 2, 'a Ghost cannot be attacked');
  run(s, 30);
  check(s.units.filter(function (u) { return u.kind === 'ghost'; }).length === TUNE.ghostCount, 'every Ghost is still there after 30 seconds beside a Barbarian');
  check(s.units.every(function (u) { return u.kind !== 'ghost' || u.hp === u.maxHp; }), 'and none of them is scratched');
  check(s.sides[1].earned > 0, 'they keep bringing bones home the whole time');
  // the garden
  var g = L.newGame('good', 'evil');
  g.units = g.units.filter(function (u) { return u.side !== 0; });
  var m = g.sides[0].money;
  run(g, 60);
  check(g.sides[0].money === m + Math.floor(60 * TUNE.gardenRate / TUNE.gardenLoad) * TUNE.gardenLoad, 'the garden pays with no Peasants at all: ' + (g.sides[0].money - m) + ' crops a minute');
  check(g.sides[0].gardenEarned < 60 * TUNE.plotLoad * TUNE.plotSlots / 18, 'and it is a small amount next to a worked crop plot');
  var ev = L.newGame('evil', 'evil');
  ev.units.length = 0;
  run(ev, 60);
  check(ev.sides[0].money === TUNE.startMoney && ev.sides[1].money === TUNE.startMoney, 'no garden for Evil');
  check(!!MAP.forts[0].garden && MAP.terrain[MAP.forts[0].garden.y * C + MAP.forts[0].garden.x] === T.YARD, 'the garden is inside the walls');
  var o = L.newGame('good', 'good');
  o.lots.forEach(function (l) { var gr = MAP.forts[l.side].garden, a = l.rect; check(a.x + a.w <= gr.x || gr.x + gr.w <= a.x || a.y + a.h <= gr.y || gr.y + gr.h <= a.y, 'the garden is not on a lot'); });
})();

console.log(passed + ' checks passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
