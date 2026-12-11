/* Motley Skirmish checks. Run: node tavern/motley-skirmish/tests.js */
'use strict';
var L = require('./logic.js');
var TUNE = L.TUNE, MAP = L.MAP, T = L.T, K = L.KINDS;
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
/* A match with nobody on the field, for staging things. */
function arena(a, b) {
  var s = L.newGame(a || 'good', b || 'evil');
  s.units.length = 0;
  return s;
}
function alive(s, side) { return s.units.filter(function (u) { return u.side === side; }).length; }
function kinds(s, side) { return s.units.filter(function (u) { return u.side === side; }).map(function (u) { return u.kind; }); }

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
    check(MAP.graves.some(function (o) { return o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h; }), 'graveyard has a twin');
  });
})();

/* 2. Each fort: 3 lots inside, 5 outside, a gate, a starting horde. */
(function forts() {
  var s = L.newGame('good', 'evil');
  for (var side = 0; side < 2; side++) {
    var mine = s.lots.filter(function (l) { return l.side === side; });
    check(mine.filter(function (l) { return l.inside; }).length === 3, '3 inside lots');
    check(mine.filter(function (l) { return !l.inside; }).length === 5, '5 outside lots');
    mine.forEach(function (l) {
      for (var y = l.rect.y; y < l.rect.y + l.rect.h; y++) for (var x = l.rect.x; x < l.rect.x + l.rect.w; x++) {
        var t = MAP.terrain[y * C + x];
        check(l.inside ? t === T.YARD : t === T.GRASS, 'lot ' + l.id + ' sits on the right ground');
      }
    });
    check(alive(s, side) === TUNE.startHorde, 'starts with ' + TUNE.startHorde + ' units');
    check(s.sides[side].money === TUNE.startMoney, 'starting money');
    s.units.filter(function (u) { return u.side === side; }).forEach(function (u) {
      check(MAP.terrain[Math.floor(u.y) * C + Math.floor(u.x)] === T.YARD && MAP.owner[Math.floor(u.y) * C + Math.floor(u.x)] === side, 'the horde starts inside its own walls');
    });
  }
  check(kinds(s, 0).every(function (k) { return k === 'peasant'; }), 'Good starts with Peasants');
  check(kinds(s, 1).every(function (k) { return k === 'zombie'; }), 'Evil starts with Zombies');
  check(s.gardens[0].exists && s.gardens[0].hp === TUNE.gardenHp, 'Good has its protected plot');
  check(!s.gardens[1].exists, 'Evil has no plot');
  check(MAP.terrain[MAP.forts[0].garden.y * C + MAP.forts[0].garden.x] === T.YARD, 'the plot is inside the walls');
  var rects = s.lots.map(function (l) { return l.rect; }).concat(s.homes.map(function (h) { return h.rect; }), s.graves.map(function (g) { return g.rect; }), s.gardens.map(function (g) { return g.rect; }));
  for (var i = 0; i < rects.length; i++) for (var j = i + 1; j < rects.length; j++) {
    var a = rects[i], b = rects[j];
    check(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'nothing overlaps ' + i + '/' + j);
  }
})();

/* 3. The gate opens for you and stays shut for the other side. */
(function gates() {
  var s = arena('good', 'evil');
  for (var side = 0; side < 2; side++) {
    var home = s.homes[side].rect, other = 1 - side, inX = home.x - 0.5, inY = home.y + 0.5;
    var outLot = s.lots.filter(function (l) { return l.side === side && !l.inside; })[0].rect;
    check(!!L.findPath(s, side, inX, inY, outLot.x + 1.5, outLot.y + 1.5), 'own side can leave its fort');
    var theirs = s.homes[other].rect;
    check(L.findPath(s, side, inX, inY, theirs.x - 0.5, theirs.y + 0.5) === null, 'cannot walk into the enemy fort');
    MAP.forts[side].gate.forEach(function (g) {
      check(L.staticOpen(g.x, g.y, side) === true, 'gate open for owner');
      check(L.staticOpen(g.x, g.y, other) === false, 'gate shut for enemy');
    });
    s.graves.forEach(function (g) { check(!!L.findPath(s, side, inX, inY, g.rect.x + 1.5, g.rect.y + 1.5), 'can reach graveyard ' + g.id); });
  }
})();

/* 4. Building and training. */
(function building() {
  var s = L.newGame('good', 'evil');
  var gOut = s.lots.filter(function (l) { return l.side === 0 && !l.inside; }), eIn = s.lots.filter(function (l) { return l.side === 1 && l.inside; })[0];
  check(L.buildOptions(s, gOut[0].id).length === 1 && L.buildOptions(s, gOut[0].id)[0].name === 'Tavern', 'Good builds a Tavern');
  check(L.buildOptions(s, eIn.id)[0].name === 'Crypt', 'Evil builds a Crypt');
  check(L.build(s, gOut[0].id, 'plot') === false, 'no crop plots to build any more');
  check(L.build(s, gOut[0].id, 'army') === true, 'build a Tavern');
  check(s.sides[0].money === TUNE.startMoney - TUNE.armyCost, 'it costs crops');
  check(L.build(s, gOut[1].id, 'army') === false, 'cannot overspend');
  check(L.trainList(s, { lot: gOut[0].id }).length === 0, 'nothing trains until it is built');
  run(s, TUNE.armyBuildTime + 0.5);
  check(s.lots[gOut[0].id].building.done === true, 'the Tavern finishes');
  check(L.trainList(s, { lot: gOut[0].id }).map(function (o) { return o.kind; }).join() === 'idiot,blacksmith,barbarian,elf,tank', 'the Tavern trains Good units');
  check(L.train(s, { lot: gOut[0].id }, 'troll') === false, 'the Tavern does not train Trolls');
  s.sides[1].money = 1000; L.build(s, eIn.id, 'army'); run(s, TUNE.armyBuildTime + 0.5);
  check(L.trainList(s, { lot: eIn.id }).map(function (o) { return o.kind; }).join() === 'alchemist,troll,cyclops,trebuchet', 'the Crypt trains Evil units');
  check(L.trainList(s, { home: 0 })[0].kind === 'peasant' && L.trainList(s, { home: 1 })[0].kind === 'zombie', 'the keeps make Peasants and Zombies');
  // the cap
  s.sides[0].money = 100000; s.sides[1].money = 100000;
  for (var i = 0; i < 60; i++) { L.train(s, { home: 0 }, 'peasant'); L.train(s, { lot: gOut[0].id }, 'elf'); L.train(s, { home: 1 }, 'zombie'); run(s, 3); }
  check(alive(s, 0) === TUNE.maxUnits && alive(s, 1) === TUNE.maxUnits, 'a side stops at ' + TUNE.maxUnits + ' units: ' + alive(s, 0) + ' and ' + alive(s, 1));
  check(L.train(s, { home: 0 }, 'peasant') === false, 'no more once full');
  check(L.tearDown(s, gOut[0].id) === true && s.lots[gOut[0].id].building === null, 'tear down');
})();

/* 5. Peasants and Zombies are equals, and the cheapest thing to make. */
(function equals() {
  ['cls', 'hp', 'speed', 'dmg', 'cd', 'range', 'cost', 'time'].forEach(function (f) { check(K.peasant[f] === K.zombie[f], 'Peasant and Zombie have the same ' + f); });
  Object.keys(K).forEach(function (k) { if (K[k].cost && k !== 'peasant' && k !== 'zombie') check(K[k].cost > K.peasant.cost, k + ' costs more than a Peasant'); });
  var s = L.newGame('good', 'evil');
  check(L.orderRepair(s, s.units.map(function (u) { return u.id; }), 1).length === s.units.length, 'Peasants and Zombies cannot repair');
  ['barbarian', 'troll', 'cyclops'].forEach(function (k) {
    check(K[k].speed < K.peasant.speed * 0.7 && K[k].speed < K.elf.speed * 0.6, 'the ' + k + ' is slow enough to see coming');
  });
})();

/* 6. Income: automatic, and the same for both teams. */
(function income() {
  [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']].forEach(function (p) {
    var s = arena(p[0], p[1]);
    run(s, 120);
    check(s.sides[0].earned === s.sides[1].earned, p.join(' vs ') + ' earn the same: ' + s.sides[0].earned + ' and ' + s.sides[1].earned);
    check(Math.abs(s.sides[0].earned - 120 * TUNE.incomeRate) <= TUNE.incomeLoad, 'at the set rate: ' + s.sides[0].earned + ' in two minutes');
    check(s.sides[0].money === TUNE.startMoney + s.sides[0].earned, 'and it all lands in the purse');
  });
  // shut Evil off: knock down every graveyard
  var s = arena('good', 'evil');
  check(L.incomeShare(s, 1) === 1, 'Evil earns in full with every graveyard standing');
  s.graves[0].hp = 0; s.graves[1].hp = 0;
  check(Math.abs(L.incomeShare(s, 1) - 0.6) < 1e-9, 'two graveyards down, three fifths of the bones');
  check(L.incomeShare(s, 0) === 1, 'Good does not care about graveyards');
  s.graves.forEach(function (g) { g.hp = 0; });
  var e = s.sides[1].earned; run(s, 60);
  check(L.incomeShare(s, 1) === 0 && s.sides[1].earned === e, 'every graveyard down, no bones at all');
  // shut Good off: destroy the plot
  s.gardens[0].hp = 0;
  var g0 = s.sides[0].earned; run(s, 60);
  check(L.incomeShare(s, 0) === 0 && s.sides[0].earned === g0, 'the plot destroyed, no crops at all');
  var m = L.newGame('evil', 'evil');
  check(m.sides[1].alt === true && m.sides[0].alt === false, 'second player gets the alternate colors in a mirror match');
  check(L.newGame('good', 'evil').sides[1].alt === false, 'no alternate colors when the teams differ');
})();

/* 7. Graveyards and the plot can be attacked, by the right people. */
(function supply() {
  var s = arena('good', 'evil');
  var p = [0, 1, 2, 3].map(function (i) { return L.spawn(s, 0, 'peasant', 31 + i * 0.7, 21.5).id; });
  run(s, 20);
  check(s.graves[0].hp === TUNE.graveHp, 'nobody attacks a graveyard without being told');
  check(L.orderAttack(s, p, { k: 'grave', id: 0 }).length === 0, 'Good can be ordered to, when the enemy is Evil');
  run(s, 30);
  check(s.graves[0].hp < TUNE.graveHp && s.graves[0].hp > 0, 'and the headstones start to fall: ' + s.graves[0].hp.toFixed(0));
  run(s, 120);
  check(s.graves[0].hp === 0 && Math.abs(L.incomeShare(s, 1) - 0.8) < 1e-9, 'one graveyard destroyed, Evil down to four fifths');
  var z = L.spawn(s, 1, 'zombie', 40.5, 30.5);
  check(L.orderAttack(s, [z.id], { k: 'grave', id: 3 }).length === 1, 'Evil cannot hurt graveyards when its enemy is Good');
  check(L.orderAttack(s, [z.id], { k: 'garden', id: 1 }).length === 1, 'there is no plot in an Evil fort to attack');
  check(L.orderAttack(s, p, { k: 'garden', id: 0 }).length === 4, 'no attacking your own plot');
  // the plot is safe behind the walls
  check(L.orderAttack(s, [z.id], { k: 'garden', id: 0 }).length === 0, 'the enemy can be told to go for the plot');
  run(s, 40);
  check(s.gardens[0].hp === TUNE.gardenHp, 'but cannot reach it while the walls stand');
  s.sections[1].hp = 0; s.sections[1].broken = true;
  var gang = [0, 1, 2, 3, 4, 5].map(function (i) { return L.spawn(s, 1, 'zombie', 19.5, 24.5 + i * 0.6).id; });
  s.units = s.units.filter(function (u) { return u.side === 1; });
  L.orderAttack(s, gang, { k: 'garden', id: 0 });
  run(s, 120);
  check(s.gardens[0].hp === 0, 'through a broken wall, Zombies trample the plot');
  check(L.incomeShare(s, 0) === 0, 'and Good is cut off');
  // mirror matches
  var ee = arena('evil', 'evil');
  var a = L.spawn(ee, 0, 'zombie', 31.5, 21.5);
  run(ee, 30);
  check(ee.graves.every(function (g) { return g.hp === TUNE.graveHp; }), 'Evil does not wreck graveyards by accident in Evil vs Evil');
  check(L.orderAttack(ee, [a.id], { k: 'grave', id: 0 }).length === 0, 'but can be ordered to, since it starves the enemy too');
  var gg = arena('good', 'good');
  var b = L.spawn(gg, 0, 'peasant', 31.5, 21.5);
  check(L.orderAttack(gg, [b.id], { k: 'grave', id: 0 }).length === 1, 'in Good vs Good nobody needs the graveyards');
})();

/* Line up two little armies in the open field and let them at it. Returns the side left standing. */
function duel(kindsA, kindsB) {
  var s = arena('good', 'good');
  kindsA.forEach(function (k, i) { L.spawn(s, 0, k, 26.5, 2.5 + i * 0.9); });
  kindsB.forEach(function (k, i) { L.spawn(s, 1, k, 32.5, 2.5 + i * 0.9); });
  run(s, 120, null);
  var a = alive(s, 0), b = alive(s, 1);
  return a && !b ? 0 : b && !a ? 1 : -1;
}

/* 8. The counter loop, at roughly even cost. */
(function counters() {
  check(duel(['elf'], ['zombie', 'zombie', 'zombie']) === 1, 'Swarm beats Shooter: 3 Zombies beat an Elf');
  check(duel(['peasant', 'peasant', 'peasant', 'peasant'], ['cyclops']) === 0, 'Swarm beats Shooter: 4 Peasants beat a Cyclops');
  check(duel(['elf', 'elf'], ['troll']) === 0, 'Shooter beats Bruiser: 2 Elves beat a Troll');
  check(duel(['barbarian'], ['cyclops']) === 1, 'Shooter beats Bruiser: a Cyclops beats a Barbarian');
  check(duel(['barbarian'], ['zombie', 'zombie', 'zombie', 'zombie']) === 0, 'Bruiser beats Swarm: a Barbarian beats 4 Zombies');
  check(duel(['peasant', 'peasant', 'peasant', 'peasant'], ['troll']) === 1, 'Bruiser beats Swarm: a Troll beats 4 Peasants');
  check(duel(['tank'], ['zombie']) === 1, 'Swarm beats Siege: a Zombie beats a tomato tank');
  check(duel(['peasant'], ['trebuchet']) === 0, 'Swarm beats Siege: a Peasant beats a trebuchet');
  check(K.cyclops.dmg > K.elf.dmg && K.cyclops.cd > K.elf.cd && K.cyclops.range < K.elf.range, 'Cyclops: more powerful, less rapid, less range than Elf');
})();

/* 9. Walls: only siege hurts them, they block shots, only the Blacksmith and Alchemist mend them, and once broken they are gone. */
(function walls() {
  var s = arena('good', 'evil');
  check(s.sections.length === 8, 'four walls a fort');
  var gateSec = MAP.section[MAP.forts[1].gate[0].y * C + MAP.forts[1].gate[0].x];
  check(gateSec >= 4, 'the gate is part of a wall, with the same health');
  var barb = L.spawn(s, 0, 'barbarian', 44.5, 9.5), elf = L.spawn(s, 0, 'elf', 44.5, 10.5);
  check(L.orderAttack(s, [barb.id, elf.id], { k: 'wall', id: gateSec }).length === 2, 'swords and arrows cannot hurt a wall');
  var zed = L.spawn(s, 1, 'zombie', 50.5, 4.5);
  L.orderAttack(s, [elf.id], { k: 'unit', id: zed.id });
  check(L.shotClear(s, 44.5, 9.5, 49.5, 9.5) === false, 'a standing wall blocks shots');
  run(s, 20);
  check(L.unitById(s, zed.id) && L.unitById(s, zed.id).hp === K.zombie.hp, 'an Elf outside cannot shoot a Zombie inside');
  check(s.homes[1].hp === s.homes[1].maxHp, 'the keep is safe behind its walls');
  barb.hp = 0; elf.hp = 0; run(s, 0.1);
  // the tomato tank cracks it, and the Alchemist goes to mend it without being told
  var fixer = L.spawn(s, 1, 'alchemist', 56.5, 11.5);
  var tank = L.spawn(s, 0, 'tank', 41.5, 9.5);
  L.orderAttack(s, [tank.id], { k: 'wall', id: gateSec });
  run(s, 10);
  check(s.sections[gateSec].hp < TUNE.wallHp && !s.sections[gateSec].broken, 'tomatoes crack the wall');
  check(L.unitById(s, fixer.id).job === gateSec, 'the Alchemist heads for the damaged wall on his own');
  tank.hp = 0; run(s, 0.1);
  var hurt = s.sections[gateSec].hp;
  run(s, 15);
  check(s.sections[gateSec].hp > hurt, 'and mends it: ' + hurt.toFixed(0) + ' to ' + s.sections[gateSec].hp.toFixed(0));
  run(s, 90);
  check(s.sections[gateSec].hp === TUNE.wallHp, 'all the way back to full');
  check(L.unitById(s, fixer.id).fixing === false && L.unitById(s, fixer.id).job === null, 'and then he stops');
  check(L.orderRepair(s, [fixer.id], gateSec).length === 1, 'nothing to repair on a whole wall');
  check(L.orderRepair(s, [zed.id], gateSec).length === 1, 'a Zombie cannot repair');
  // one Alchemist cannot hold off three tanks
  var tanks = [L.spawn(s, 0, 'tank', 41.5, 9.5).id, L.spawn(s, 0, 'tank', 41.5, 8.5).id, L.spawn(s, 0, 'tank', 41.5, 7.5).id];
  L.orderAttack(s, tanks, { k: 'wall', id: gateSec });
  check(L.findPath(s, 0, 44.5, 9.5, 52.5, 8.5) === null, 'no way in while the walls stand');
  run(s, 60);
  check(s.sections[gateSec].broken === true, 'three tanks out-hit one Alchemist and the wall breaks');
  check(L.orderRepair(s, [fixer.id], gateSec).length === 1, 'a broken wall cannot be repaired');
  check(!!L.findPath(s, 0, 44.5, 9.5, 52.5, 8.5), 'the enemy can walk in through the gap');
  check(L.shotClear(s, 44.5, 8.5, 49.5, 8.5) === true, 'and shots fly through it');
  check(L.orderAttack(s, tanks, { k: 'home', id: 1 }).length === 0, 'now the tanks can be aimed at the keep');
  run(s, 200);
  check(s.sections[gateSec].broken === true && s.sections[gateSec].hp === 0, 'gone for the match');
  check(s.winner === 0, 'the tanks roll in and level the keep: the left fort wins');
  var before = s.time; L.step(s, 0.05);
  check(s.time === before, 'the match stops when a keep falls');
  // Good's Blacksmith does the same job
  var g = arena('good', 'evil');
  var smith = L.spawn(g, 0, 'blacksmith', 9.5, 24.5);
  g.sections[1].hp = 300;
  run(g, 30);
  check(g.sections[1].hp > 300, 'the Blacksmith mends Good walls');
  L.orderMove(g, [smith.id], 5.5, 31.5);
  run(g, 10); var held = g.sections[1].hp; run(g, 10);
  check(g.sections[1].hp === held, 'a Blacksmith told to move stays put');
  check(L.orderRepair(g, [smith.id], 1).length === 0, 'until sent back to a wall');
  run(g, 20);
  check(g.sections[1].hp > held, 'and then he gets on with it');
  check(K.blacksmith.dmg === undefined && K.alchemist.dmg === undefined, 'neither of them fights');
})();

/* 10. The Village Idiot and the mob. */
(function mob() {
  var s = L.newGame('good', 'evil');
  s.sides[0].money = 1000;
  var out = s.lots.filter(function (l) { return l.side === 0 && !l.inside; });
  L.build(s, out[3].id, 'army'); run(s, 13);
  check(L.train(s, { lot: out[3].id }, 'idiot') === true, 'train a Village Idiot');
  run(s, 6);
  var idiot = s.units.filter(function (u) { return u.kind === 'idiot'; })[0];
  check(!!idiot, 'the Village Idiot walks out of the Tavern');
  check(L.incite(s, idiot.id) === 0, 'nobody near him yet');
  var peasants = s.units.filter(function (u) { return u.kind === 'peasant'; });
  peasants.slice(0, 6).forEach(function (p, i) { p.x = idiot.x + 0.5 + i * 0.4; p.y = idiot.y; p.path = []; });
  check(L.incite(s, idiot.id) === 6, 'Incite the mob turns every Peasant near him');
  check(s.units.filter(function (u) { return u.kind === 'mob'; }).length === 6, 'they are the mob now');
  check(s.units.filter(function (u) { return u.kind === 'peasant'; }).length === 4, 'the ones out of earshot are still Peasants');
  check(L.incite(s, idiot.id) === 0, 'he needs a breather before the next one');
  check(K.mob.speed > K.peasant.speed && K.mob.dmg > K.peasant.dmg, 'the mob is quicker and angrier than Peasants');
  run(s, 60);
  check(s.units.filter(function (u) { return u.kind === 'mob'; }).length === 6, 'the mob never calms down');
  idiot.hp = 0; run(s, 0.1);
  check(L.train(s, { lot: out[3].id }, 'idiot') === true, 'if he dies, Good can train another');
})();

/* 11. Orders. */
(function orders() {
  var s = arena('good', 'evil');
  var b = L.spawn(s, 0, 'barbarian', 25.5, 5.5), z = L.spawn(s, 1, 'zombie', 40.5, 5.5);
  run(s, 3);
  check(Math.abs(b.x - 25.5) < 0.01, 'fighters stand their ground when nothing is near');
  L.orderMove(s, [b.id], 38.5, 5.5);
  run(s, 40);
  check(L.unitById(s, z.id) === null, 'marching fighters deal with what they meet');
  var t = L.spawn(s, 1, 'troll', 44.5, 5.5);
  L.orderMove(s, [b.id], 25.5, 5.5, true);
  run(s, 2);
  check(b.run === true && b.target === null, 'a running fighter does not stop to fight');
  var tank = L.spawn(s, 0, 'tank', 20.5, 5.5);
  check(L.orderAttack(s, [tank.id], { k: 'unit', id: t.id }).length === 1, 'siege cannot be aimed at a unit');
  check(L.orderAttack(s, [b.id], { k: 'unit', id: tank.id }).length === 1, 'no attacking your own side');
  L.orderMove(s, [tank.id], 2, 2);
  run(s, 60);
  check(L.isOpen(s, Math.floor(tank.x), Math.floor(tank.y), 0), 'a unit sent into the bay stops on dry land');
})();

/* 12. Same moves, same result. */
(function repeatable() {
  function play() {
    var s = L.newGame('good', 'evil');
    L.build(s, 3, 'army'); L.train(s, { home: 1 }, 'zombie');
    L.orderMove(s, s.units.filter(function (u) { return u.side === 0; }).map(function (u) { return u.id; }), 45, 12);
    run(s, 90);
    return JSON.stringify([s.sides[0].money, s.sides[1].money, s.units.map(function (u) { return [u.x, u.y, u.hp]; })]);
  }
  check(play() === play(), 'the game is repeatable');
})();

/* 13. Mash every button for ten minutes in all four matchups and make sure nothing breaks. */
(function mash() {
  [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']].forEach(function (p, pi) {
    var s = L.newGame(p[0], p[1]), rand = rng(4321 + pi);
    run(s, 600, function (i) {
      if (i % 7 === 0) {
        var r = rand(), side = rand() < 0.5 ? 0 : 1, lot = Math.floor(rand() * s.lots.length);
        var ids = s.units.filter(function () { return rand() < 0.4; }).map(function (u) { return u.id; });
        var any = s.units.length ? s.units[Math.floor(rand() * s.units.length)] : null;
        var all = L.TRAIN.good.concat(L.TRAIN.evil, ['peasant', 'zombie']);
        if (r < 0.12) L.build(s, lot, 'army');
        else if (r < 0.15) L.tearDown(s, lot);
        else if (r < 0.3) L.train(s, { home: side }, all[Math.floor(rand() * all.length)]);
        else if (r < 0.45) L.train(s, { lot: lot }, all[Math.floor(rand() * all.length)]);
        else if (r < 0.6) L.orderMove(s, ids, rand() * C, rand() * R, rand() < 0.2);
        else if (r < 0.68 && any) L.orderAttack(s, ids, { k: 'unit', id: any.id });
        else if (r < 0.76) L.orderAttack(s, ids, { k: 'wall', id: Math.floor(rand() * 8) });
        else if (r < 0.8) L.orderAttack(s, ids, { k: 'home', id: side });
        else if (r < 0.84) L.orderAttack(s, ids, { k: 'lot', id: lot });
        else if (r < 0.88) L.orderAttack(s, ids, { k: 'garden', id: side });
        else if (r < 0.92) L.orderAttack(s, ids, { k: 'grave', id: Math.floor(rand() * 5) });
        else if (r < 0.96) L.orderRepair(s, ids, Math.floor(rand() * 8));
        else s.units.forEach(function (u) { if (u.kind === 'idiot') L.incite(s, u.id); });
      }
      if (i % 20 !== 0) return;
      for (var k = 0; k < 2; k++) {
        check(s.sides[k].money >= 0, 'money never negative');
        check(L.unitCount(s, k) <= TUNE.maxUnits, 'never over the unit cap');
        check(s.homes[k].hp >= 0 && s.homes[k].hp <= s.homes[k].maxHp, 'keep health in range');
        check(L.incomeShare(s, k) >= 0 && L.incomeShare(s, k) <= 1, 'income share in range');
      }
      s.units.forEach(function (u) {
        check(isFinite(u.x) && isFinite(u.y), 'unit position is a number');
        check(L.isOpen(s, Math.floor(u.x), Math.floor(u.y), u.side), 'unit ' + u.id + ' is never inside a wall, building or the bay (' + u.x.toFixed(1) + ',' + u.y.toFixed(1) + ' ' + u.kind + ')');
        check(u.hp > 0 && u.hp <= u.maxHp, 'the living have health');
        check(u.cls === K[u.kind].cls, 'unit class matches its kind');
        var cell = Math.floor(u.y) * C + Math.floor(u.x);
        var inEnemyYard = MAP.owner[cell] === 1 - u.side && MAP.terrain[cell] === T.YARD;
        var breached = s.sections.some(function (x) { return x.side === 1 - u.side && x.broken; });
        check(!inEnemyYard || breached, 'nobody is inside the enemy fort while its walls stand');
      });
      s.lots.forEach(function (l) {
        if (!l.building) return;
        check(l.building.progress >= 0 && l.building.progress <= 1, 'build progress in range');
        check(l.building.hp > 0 && l.building.hp <= l.building.maxHp, 'building health in range');
      });
      s.graves.forEach(function (g) { check(g.hp >= 0 && g.hp <= g.maxHp, 'graveyard health in range'); });
      s.gardens.forEach(function (g) { check(g.hp >= 0 && g.hp <= g.maxHp, 'plot health in range'); });
      s.sections.forEach(function (x) {
        check(x.hp >= 0 && x.hp <= x.maxHp, 'wall health in range');
        check(x.broken === (x.hp <= 0), 'a wall is broken exactly when its health is gone');
      });
    });
    s.events.length = 0;
  });
})();

console.log(passed + ' checks passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
