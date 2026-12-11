/* Motley Skirmish checks. Run: node tavern/motley-skirmish/tests.js */
'use strict';
var L = require('./logic.js');
var TUNE = L.TUNE, MAP = L.MAP, T = L.T, K = L.KINDS;
var C = TUNE.cols, R = TUNE.rows;
var passed = 0, failed = 0;
var PLAY_SLOW = TUNE.slow;
TUNE.slow = 1;      // the checks run the game at full speed so they stay quick. Check 14 puts the slowdown back and tests it.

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
  check(MAP.graves.length === 4, 'four graveyards out in the open, the big middle one is gone');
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
  check(s.fields[0].exists && !s.fields[1].exists, 'Good has a second plot, Evil does not');
  check(MAP.terrain[MAP.forts[0].field.y * C + MAP.forts[0].field.x] === T.YARD && MAP.terrain[MAP.forts[1].field.y * C + MAP.forts[1].field.x] === T.YARD, 'the second plot is inside the walls too');
  check(L.haulerCount(s, 0) === 2 && L.haulerCount(s, 1) === 0, 'Good starts with two Peasants on its plots and eight free');
  check(MAP.terrain[MAP.forts[0].garden.y * C + MAP.forts[0].garden.x] === T.YARD, 'the plot is inside the walls');
  var rects = s.lots.map(function (l) { return l.rect; }).concat(s.homes.map(function (h) { return h.rect; }), s.graves.map(function (g) { return g.rect; }), s.gardens.filter(function (g) { return g.exists; }).map(function (g) { return g.rect; }), s.fields.filter(function (g) { return g.exists; }).map(function (g) { return g.rect; }));
  check(s.graves.length === 6 && L.newGame('good', 'good').graves.length === 4 && L.newGame('evil', 'evil').graves.length === 8, 'an Evil keep brings two graveyards of its own');
  var own = s.graves.filter(function (g) { return g.owner === 1; });
  check(own.length === 2 && own.filter(function (g) { return g.inside; }).length === 1, 'one close by and one inside its walls');
  check(own.every(function (g) { return g.inside ? MAP.terrain[g.rect.y * C + g.rect.x] === T.YARD && MAP.owner[g.rect.y * C + g.rect.x] === 1 : MAP.terrain[g.rect.y * C + g.rect.x] === T.GRASS; }), 'the inside one is in the yard, the near one is on open grass');
  var nearG = own.filter(function (g) { return !g.inside; })[0], wl = MAP.forts[1].wall;
  check(nearG.rect.y > wl.y + wl.h && nearG.rect.x >= wl.x && nearG.rect.x < wl.x + wl.w, 'the near one sits below the right-hand keep');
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
    s.graves.forEach(function (g) { if (!g.inside || g.owner === side) check(!!L.findPath(s, side, inX, inY, g.rect.x + 1.5, g.rect.y + 1.5), 'can reach graveyard ' + g.id); else check(!L.findPath(s, side, inX, inY, g.rect.x + 1.5, g.rect.y + 1.5), 'the enemy cannot walk to the graveyard inside the walls'); });
  }
})();

/* 4. Building and training. */
(function building() {
  var s = L.newGame('good', 'evil');
  var gOut = s.lots.filter(function (l) { return l.side === 0 && !l.inside; }), eIn = s.lots.filter(function (l) { return l.side === 1 && l.inside; })[0];
  check(L.buildOptions(s, gOut[0].id).length === 2 && L.buildOptions(s, gOut[0].id)[0].name === 'Tavern', 'Good builds a Tavern, or a tower');
  check(L.buildOptions(s, eIn.id)[0].name === 'Crypt', 'Evil builds a Crypt');
  check(L.build(s, gOut[0].id, 'plot') === false, 'no crop plots to build any more');
  check(L.build(s, gOut[0].id, 'army') === true, 'build a Tavern');
  check(s.sides[0].money === TUNE.startMoney - TUNE.armyCost, 'it costs crops');
  check(L.build(s, gOut[1].id, 'army') === false, 'cannot overspend');
  check(L.trainList(s, { lot: gOut[0].id }).length === 0, 'nothing trains until it is built');
  run(s, TUNE.armyBuildTime + 0.5);
  check(s.lots[gOut[0].id].building.done === true, 'the Tavern finishes');
  check(L.trainList(s, { lot: gOut[0].id }).map(function (o) { return o.kind; }).join() === 'idiot,barbarian,elf,tank', 'the Tavern trains Good units');
  check(L.train(s, { lot: gOut[0].id }, 'troll') === false, 'the Tavern does not train Trolls');
  s.sides[1].money = 1000; L.build(s, eIn.id, 'army'); run(s, TUNE.armyBuildTime + 0.5);
  check(L.trainList(s, { lot: eIn.id }).map(function (o) { return o.kind; }).join() === 'necromancer,troll,cyclops,trebuchet', 'the Crypt trains Evil units');
  check(L.trainList(s, { home: 0 })[0].kind === 'peasant' && L.trainList(s, { home: 1 })[0].kind === 'zombie', 'the keeps make Peasants and Zombies');
  // the cap
  s.sides[0].money = 100000; s.sides[1].money = 100000;
  for (var i = 0; i < 60; i++) { L.train(s, { home: 0 }, 'peasant'); L.train(s, { lot: gOut[0].id }, 'elf'); L.train(s, { home: 1 }, 'zombie'); run(s, 3); }
  check(alive(s, 0) === TUNE.maxUnits && alive(s, 1) === TUNE.maxUnits, 'a side stops at ' + TUNE.maxUnits + ' units: ' + alive(s, 0) + ' and ' + alive(s, 1));
  check(L.train(s, { home: 0 }, 'peasant') === false, 'no more once full');
  check(L.tearDown(s, gOut[0].id) === true && s.lots[gOut[0].id].building === null, 'tear down');
})();

/* 5. Zombies are slow, weak and hard to kill: half a Peasant's speed and hit, twice the health and cost. */
(function equals() {
  ['cls', 'cd', 'range', 'time'].forEach(function (f) { check(K.peasant[f] === K.zombie[f], 'Peasant and Zombie have the same ' + f); });
  check(K.zombie.hp === K.peasant.hp * 2, 'a Zombie takes half damage: twice a Peasant\'s health');
  check(K.zombie.dmg * 2 === K.peasant.dmg, 'a Zombie gives half damage');
  check(K.zombie.speed * 2 === K.peasant.speed, 'a Zombie is half as fast as a Peasant');
  check(K.zombie.cost === K.peasant.cost * 2, 'a Zombie costs twice as much as a Peasant');
  Object.keys(K).forEach(function (k) { if (K[k].cost && k !== 'peasant') check(K[k].cost > K.peasant.cost, k + ' costs more than a Peasant'); });
  var s = L.newGame('good', 'evil');
  check(L.orderRepair(s, s.units.map(function (u) { return u.id; }), 1).length === s.units.length, 'Peasants and Zombies cannot repair');
  check(L.TRAIN.good.concat(L.TRAIN.evil).every(function (k) { return K[k].cls !== 'fixer'; }), 'no Blacksmith or Alchemist for now: nobody can be trained to mend a wall');
  check(K.mob.hp > K.peasant.hp && K.mob.dmg > K.peasant.dmg && K.mob.speed === K.peasant.speed, 'the mob is stronger than Peasants, not faster');
  check(K.skeleton.speed > K.zombie.speed && K.skeleton.hp === K.zombie.hp && K.skeleton.dmg === K.zombie.dmg && K.skeleton.cd === K.zombie.cd, 'black skeletons are faster than Zombies, not stronger');
  ['hp', 'speed', 'cost', 'time'].forEach(function (f) { check(K.idiot[f] === K.necromancer[f], 'the Village Idiot and the Necromancer have the same ' + f); });
  ['barbarian', 'troll', 'cyclops'].forEach(function (k) {
    check(K[k].speed < K.peasant.speed * 0.7 && K[k].speed < K.elf.speed * 0.6, 'the ' + k + ' is slow enough to see coming');
  });
})();

/* 6. Income: the same for both teams. */
(function income() {
  [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']].forEach(function (p) {
    var s = L.newGame(p[0], p[1]);
    run(s, 120);
    check(s.sides[0].earned === s.sides[1].earned, p.join(' vs ') + ' earn the same: ' + s.sides[0].earned + ' and ' + s.sides[1].earned);
    check(Math.abs(s.sides[0].earned - 120 * TUNE.incomeRate) <= TUNE.incomeLoad, 'at the set rate: ' + s.sides[0].earned + ' in two minutes');
    check(s.sides[0].money === TUNE.startMoney + s.sides[0].earned, 'and it all lands in the purse');
  });
  // Good: two plots inside the walls, each worth half, and half of that with nobody tending it
  var s = L.newGame('good', 'evil');
  var tenders = s.units.filter(function (u) { return u.haul; }), free = s.units.filter(function (u) { return u.side === 0 && !u.haul; });
  check(L.incomeShare(s, 0) === 1, 'a Peasant on each plot, full income');
  check(tenders.length === 2 && tenders[0].plot !== tenders[1].plot, 'one Peasant to a plot');
  check(tenders.every(function (u) { return L.inRect(u.plot === 'field' ? s.fields[0].rect : s.gardens[0].rect, u.x, u.y); }), 'and they start out standing on them');
  free.forEach(function (u) { u.hp = 0; }); run(s, 0.1);
  check(L.incomeShare(s, 0) === 1, 'losing the eight free Peasants costs no income');
  tenders[0].hp = 0; run(s, 0.1);
  check(L.incomeShare(s, 0) === 0.75, 'lose one tender: three quarters');
  tenders[1].hp = 0; run(s, 0.1);
  check(L.incomeShare(s, 0) === 0.5, 'no Peasants at all: half the rate of two tending');
  var e0 = s.sides[0].earned; run(s, 60);
  check(Math.abs((s.sides[0].earned - e0) - 60 * TUNE.incomeRate / 2) <= TUNE.incomeLoad, 'which is half the money: ' + (s.sides[0].earned - e0) + ' a minute');
  s.gardens[0].hp = 0;
  check(L.incomeShare(s, 0) === 0.25, 'one plot destroyed and nobody tending: a quarter');
  s.fields[0].hp = 0;
  check(L.incomeShare(s, 0) === 0, 'both plots destroyed: nothing');
  // pulling a tender off his plot costs income, and any Peasant can take his place
  var t = L.newGame('good', 'evil'), mine = t.units.filter(function (u) { return u.side === 0; });
  var on = mine.filter(function (u) { return u.haul; }), off = mine.filter(function (u) { return !u.haul; });
  L.orderMove(t, [on[0].id], 10, 24);
  check(L.incomeShare(t, 0) === 0.75 && L.haulerCount(t, 0) === 1, 'a tender marched off: his plot drops to half');
  check(L.orderHaul(t, [off[0].id, off[1].id]).length === 1, 'one free Peasant takes the empty plot, the second has nowhere to go');
  check(L.incomeShare(t, 0) === 0.75, 'the plot pays in full only once he gets there');
  run(t, 30);
  check(L.incomeShare(t, 0) === 1 && off[0].hstate === 1, 'and then it does');
  check(L.orderHaul(t, t.units.filter(function (u) { return u.side === 1; }).map(function (u) { return u.id; })).length === TUNE.startHorde, 'Zombies do not farm');
  check(mine.every(function (u) { return MAP.owner[Math.floor(u.y) * C + Math.floor(u.x)] !== 1; }), 'Peasants stay on their own side of the map');
  t.fields[0].hp = 0; run(t, 1);
  check(L.incomeShare(t, 0) === 0.5 && L.haulerCount(t, 0) === 1, 'a plot destroyed: its half is gone and its Peasant downs tools');
  // a new Peasant fills an empty plot
  var n = L.newGame('good', 'evil');
  n.units.filter(function (u) { return u.haul; })[0].hp = 0; run(n, 0.1);
  n.units.filter(function (u) { return u.side === 0 && !u.haul; }).forEach(function (u) { u.hp = 0; }); run(n, 0.1);
  L.train(n, { home: 0 }, 'peasant'); run(n, K.peasant.time + 1);
  check(L.haulerCount(n, 0) === 2, 'a newly trained Peasant goes to a plot that has nobody on it');
  // Evil: the graveyards
  var v = arena('good', 'evil');
  check(L.incomeShare(v, 1) === 1, 'Evil earns in full with every graveyard standing');
  v.graves[0].hp = 0; v.graves[1].hp = 0;
  check(Math.abs(L.incomeShare(v, 1) - 4 / 6) < 1e-9, 'two of six graveyards down, two thirds of the bones');
  v.graves.forEach(function (g) { g.hp = 0; });
  var e = v.sides[1].earned; run(v, 60);
  check(L.incomeShare(v, 1) === 0 && v.sides[1].earned === e, 'every graveyard down, no bones at all');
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
  check(s.graves[0].hp === 0 && Math.abs(L.incomeShare(s, 1) - 5 / 6) < 1e-9, 'one graveyard destroyed, Evil down to five sixths');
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
  check(L.incomeShare(s, 0) === 0.25, 'and with nobody tending the other one, Good is down to a quarter');
  var f2 = arena('good', 'evil');
  var raid = [0, 1, 2, 3].map(function (i) { return L.spawn(f2, 1, 'zombie', 20.5, 26.5 + i * 0.5).id; });
  run(f2, 120);
  check(f2.fields[0].hp === TUNE.fieldHp && f2.gardens[0].hp === TUNE.gardenHp, 'with the walls standing, Zombies outside cannot reach either plot');
  f2.sections[1].hp = 0; f2.sections[1].broken = true;
  L.orderMove(f2, raid, 11.5, 30.5);
  run(f2, 240);
  check(f2.fields[0].hp === 0 || f2.gardens[0].hp === 0, 'once inside, Zombies who find a plot trample it without being told');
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

/* Both little armies are ordered at each other, so slow units do not stand about out of sight. */
function clash(kindsA, kindsB) {
  var s = arena('good', 'good'), a = [], b = [];
  kindsA.forEach(function (k, i) { a.push(L.spawn(s, 0, k, 24.5, 2.5 + i * 0.9).id); });
  kindsB.forEach(function (k, i) { b.push(L.spawn(s, 1, k, 33.5, 2.5 + i * 0.9).id); });
  L.orderAttack(s, a, { k: 'unit', id: b[0] }); L.orderAttack(s, b, { k: 'unit', id: a[0] });
  run(s, 300, null);
  var x = alive(s, 0), y = alive(s, 1);
  return x && !y ? 0 : y && !x ? 1 : -1;
}
function many(k, n) { var out = []; for (var i = 0; i < n; i++) out.push(k); return out; }

/* 8a. The pairs Ruston set on Dec 11. */
(function pairs() {
  check(clash(many('peasant', 10), many('zombie', 10)) === 0, 'ten Peasants beat ten Zombies');
  check(K.cyclops.dmg === K.elf.dmg * 2 && K.cyclops.range === K.elf.range * 2, 'Cyclops: twice an Elf\'s hit and, since the swap, twice its range');
  check(K.cyclops.speed < K.elf.speed && K.cyclops.cd > K.elf.cd, 'but a slower walk and a slower hit rate');
  check(clash(many('elf', 4), many('cyclops', 3)) === 0, 'at the same cost, 4 Elves beat 3 Cyclopes');
  check(clash(['elf'], ['cyclops']) === 1, 'since the range swap, one Cyclops beats one Elf');
  check(K.trebuchet.cost === 150 && K.trebuchet.speed < K.tank.speed, 'the trebuchet costs one and a half times what it did and is the slower engine');
  check(K.trebuchet.dmg === K.tank.dmg * 4 && K.trebuchet.cd > K.tank.cd * 2, 'trebuchet: four times a tomato tank\'s hit, a little less than half as often');
  check(K.tank.speed > K.trebuchet.speed, 'the tomato tank is the faster of the two');
  check(K.troll.hp === K.barbarian.hp * 2 && K.troll.dmg === K.barbarian.dmg * 2 && Math.abs(K.troll.speed - K.barbarian.speed * 0.8) < 1e-9 && K.troll.cost === K.barbarian.cost * 2, 'Troll: twice a Barbarian\'s health, hit and cost, four fifths of its speed');
  check(clash(['barbarian'], ['troll']) === 1, 'a Troll beats a Barbarian');
  check(clash(['barbarian', 'barbarian'], ['troll']) === 1, 'a Troll beats two Barbarians');
})();

/* 8. The counter loop. */
(function counters() {
  check(duel(['elf'], ['peasant', 'peasant', 'peasant']) === 1, 'Swarm beats Shooter: 3 Peasants beat an Elf');
  check(duel(['elf'], ['skeleton', 'skeleton', 'skeleton']) === 1, 'Swarm beats Shooter: 3 black skeletons beat an Elf');
  check(clash(['elf'], ['zombie', 'zombie', 'zombie']) === 1, 'Swarm beats Shooter: 3 Zombies, sent at an Elf, beat it');
  check(duel(['peasant', 'peasant', 'peasant', 'peasant'], ['cyclops']) === 0, 'Swarm beats Shooter: 4 Peasants beat a Cyclops');
  check(clash(['elf', 'elf', 'elf'], ['troll']) === 0, 'Shooter beats Bruiser: 3 Elves beat a Troll');
  check(clash(['elf', 'elf'], ['troll']) === 1, 'known gap since the range swap: 2 Elves no longer beat a Troll');
  check(clash(['barbarian'], ['cyclops', 'cyclops']) === 1, 'Shooter beats Bruiser: two Cyclopes beat a Barbarian');
  check(clash(['barbarian'], ['cyclops']) === 1, 'Shooter beats Bruiser: with its extra damage on bruisers, one Cyclops beats one Barbarian');
  check(duel(['barbarian'], ['zombie', 'zombie', 'zombie', 'zombie']) === 0, 'Bruiser beats Swarm: a Barbarian beats 4 Zombies');
  check(duel(['peasant', 'peasant', 'peasant', 'peasant'], ['troll']) === 1, 'Bruiser beats Swarm: a Troll beats 4 Peasants');
  check(duel(['tank'], ['zombie']) === 1, 'Swarm beats Siege: a Zombie beats a tomato tank');
  check(duel(['peasant'], ['trebuchet']) === 0, 'Swarm beats Siege: a Peasant beats a trebuchet');
  check(K.cyclops.dmg > K.elf.dmg && K.cyclops.cd > K.elf.cd && K.cyclops.range > K.elf.range, 'Cyclops: more powerful, less rapid, more range than Elf');
})();

/* 9. Walls: only siege hurts them, they block shots, nobody can mend them for now, and once broken they are gone. */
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
  var tank = L.spawn(s, 0, 'tank', 41.5, 9.5);
  L.orderAttack(s, [tank.id], { k: 'wall', id: gateSec });
  run(s, 10);
  check(s.sections[gateSec].hp < TUNE.wallHp && !s.sections[gateSec].broken, 'tomatoes crack the wall');
  tank.hp = 0; run(s, 0.1);
  var hurt = s.sections[gateSec].hp;
  check(L.orderRepair(s, [zed.id], gateSec).length === 1, 'a Zombie cannot repair');
  run(s, 60);
  check(s.sections[gateSec].hp === hurt, 'and with no Blacksmith or Alchemist, a cracked wall stays cracked');
  var tanks = [L.spawn(s, 0, 'tank', 41.5, 9.5).id, L.spawn(s, 0, 'tank', 41.5, 8.5).id, L.spawn(s, 0, 'tank', 41.5, 7.5).id];
  L.orderAttack(s, tanks, { k: 'wall', id: gateSec });
  check(L.findPath(s, 0, 44.5, 9.5, 52.5, 8.5) === null, 'no way in while the walls stand');
  run(s, 40);
  check(s.sections[gateSec].broken === true, 'three tanks break the wall');
  check(!!L.findPath(s, 0, 44.5, 9.5, 52.5, 8.5), 'the enemy can walk in through the gap');
  check(L.shotClear(s, 44.5, 8.5, 49.5, 8.5) === true, 'and shots fly through it');
  check(L.orderAttack(s, tanks, { k: 'home', id: 1 }).length === 0, 'now the tanks can be aimed at the keep');
  run(s, 200);
  check(s.sections[gateSec].broken === true && s.sections[gateSec].hp === 0, 'gone for the match');
  check(s.winner === 0, 'the tanks roll in and level the keep: the left fort wins');
  var before = s.time; L.step(s, 0.05);
  check(s.time === before, 'the match stops when a keep falls');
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
  check(L.incomeShare(s, 0) <= 1 && s.units.filter(function (u) { return u.kind === 'mob' && u.haul; }).length === 0, 'nobody in the mob is still tending a plot');
  check(L.incite(s, idiot.id) === 0, 'he needs a breather before the next one');
  check(K.mob.hp > K.peasant.hp && K.mob.dmg > K.peasant.dmg, 'the mob is tougher and angrier than Peasants');
  run(s, 60);
  check(s.units.filter(function (u) { return u.kind === 'mob'; }).length === 6, 'the mob never calms down');
  idiot.hp = 0; run(s, 0.1);
  check(L.train(s, { lot: out[3].id }, 'idiot') === true, 'if he dies, Good can train another');
  // Evil's equal: the Necromancer and the black skeletons
  var v = L.newGame('good', 'evil');
  v.sides[1].money = 1000;
  var lot = v.lots.filter(function (l) { return l.side === 1 && l.inside; })[0];
  L.build(v, lot.id, 'army'); run(v, 13);
  check(L.train(v, { lot: lot.id }, 'necromancer') === true, 'train a Necromancer at the Crypt');
  run(v, 6);
  var necro = v.units.filter(function (u) { return u.kind === 'necromancer'; })[0];
  check(!!necro, 'the Necromancer steps out');
  var zombies = v.units.filter(function (u) { return u.kind === 'zombie'; });
  zombies.slice(0, 7).forEach(function (z, i) { z.x = necro.x + 0.4 + i * 0.35; z.y = necro.y; z.path = []; });
  zombies.slice(7).forEach(function (z) { z.x = necro.x; z.y = necro.y - 5; z.path = []; });
  check(L.incite(v, necro.id) === 7, 'he strengthens every Zombie near him');
  check(v.units.filter(function (u) { return u.kind === 'skeleton'; }).length === 7, 'into black skeletons');
  check(v.units.filter(function (u) { return u.kind === 'peasant'; }).length === 10, 'and Peasants are not his to command');
  check(L.incite(v, necro.id) === 0, 'he needs a breather too');
  run(v, 60);
  check(v.units.filter(function (u) { return u.kind === 'skeleton'; }).length === 7, 'a black skeleton stays a black skeleton');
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
        var all = L.TRAIN.good.concat(L.TRAIN.evil, ['peasant', 'zombie', 'blacksmith', 'alchemist']);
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
        else if (r < 0.9) L.orderAttack(s, ids, { k: 'grave', id: Math.floor(rand() * s.graves.length) });
        else if (r < 0.92) L.orderAttack(s, ids, { k: 'field', id: side });
        else if (r < 0.94) L.orderHaul(s, ids);
        else if (r < 0.96) L.orderRepair(s, ids, Math.floor(rand() * 8));
        else s.units.forEach(function (u) { if (K[u.kind].turns) L.incite(s, u.id); });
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
        check(u.cls !== 'fixer', 'no Blacksmith or Alchemist ever appears');
        check(!u.haul || u.kind === 'peasant', 'only Peasants work the plot');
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
      s.fields.forEach(function (g) { check(g.hp >= 0 && g.hp <= g.maxHp, 'outside plot health in range'); });
      s.sections.forEach(function (x) {
        check(x.hp >= 0 && x.hp <= x.maxHp, 'wall health in range');
        check(x.broken === (x.hp <= 0), 'a wall is broken exactly when its health is gone');
      });
    });
    s.events.length = 0;
  });
})();

/* 14. The whole game runs one and a half times slower than the numbers say, except the money. */
(function slow() {
  check(PLAY_SLOW === 1.5, 'the game ships at twice the pace it had: one and a half times slower, down from three');
  check(TUNE.incomeRate === 4, 'and money comes in twice as fast: 4 a second');
  check(TUNE.cometAt === 600 && TUNE.heroAt === 240, 'the comet still lands at ten minutes and the hero still arrives at four');
  function trip(slowBy) {
    TUNE.slow = slowBy;
    var s = arena('good', 'evil'), u = L.spawn(s, 0, 'peasant', 20.5, 5.5);
    L.orderMove(s, [u.id], 60.5, 5.5, true);
    run(s, 6);
    var z = L.newGame('evil', 'evil'); z.sides[0].money = 500;
    L.train(z, { home: 0 }, 'zombie'); run(z, K.zombie.time + 0.2);
    var out = { walked: u.x - 20.5, earned: s.sides[1].earned, trained: L.unitCount(z, 0) - TUNE.startHorde };
    TUNE.slow = 1;
    return out;
  }
  var fast = trip(1), slowed = trip(3);
  check(Math.abs(slowed.walked * 3 - fast.walked) < 0.2, 'a Peasant covers a third of the ground: ' + fast.walked.toFixed(1) + ' against ' + slowed.walked.toFixed(1));
  check(fast.trained === 1 && slowed.trained === 0, 'training takes longer by the same amount');
  check(slowed.earned === fast.earned, 'money comes in at the same pace either way');
})();

/* 15. The computer opponent, played at the real pace. */
(function computer() {
  var A = require('./ai.js');
  TUNE.slow = PLAY_SLOW;
  function match(a, b, ai0, ai1, minutes, each) {
    var s = L.newGame(a, b), brains = [ai0 ? A.newBrain(0) : null, ai1 ? A.newBrain(1) : null];
    var n = minutes * 60 / 0.05;
    for (var i = 0; i < n && s.winner === null; i++) {
      L.step(s, 0.05);
      if (brains[0]) A.step(s, brains[0], 0.05);
      if (brains[1]) A.step(s, brains[1], 0.05);
      if (each && i % 20 === 0) each(s, brains);
    }
    return { s: s, brains: brains };
  }
  // against a fort that does nothing, it wins, and not before the player has had time to settle in
  [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']].forEach(function (m) {
    var idleMoney = true, cap = true, broke = true, marched = 1e9, sieged = 1e9;
    var r = match(m[0], m[1], false, true, 40, function (s, brains) {
      if (s.homes[0].queue.length || s.lots.some(function (l) { return l.side === 0 && l.building; })) idleMoney = false;
      if (L.unitCount(s, 1) > TUNE.maxUnits) cap = false;
      if (s.sides[1].money < 0) broke = false;
      if (brains[1].mode === 'raid' && s.time < marched) marched = s.time;
      if (brains[1].mode === 'siege' && s.time < sieged) sieged = s.time;
    });
    var name = m[1] + ' computer against an idle ' + m[0] + ' fort: ';
    check(r.s.winner === 1, name + 'it wins');
    check(r.s.time > 6 * 60 && r.s.time < 20 * 60, name + 'in a sensible time (' + (r.s.time / 60).toFixed(1) + ' minutes)');
    check(idleMoney, name + 'it never touches the other fort\'s buildings or training');
    check(cap, name + 'it stays inside the unit cap');
    check(broke, name + 'it never spends money it does not have');
    check(marched >= A.PLAN.firstRaid && sieged >= A.PLAN.firstSiege, name + 'no raid before ' + A.PLAN.firstRaid + 's and no siege before ' + A.PLAN.firstSiege + 's');
    check(r.s.sections.some(function (sec) { return sec.side === 0 && sec.broken; }), name + 'it got in through a wall it broke');
  });
  // against itself, every matchup ends
  [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']].forEach(function (m) {
    var r = match(m[0], m[1], true, true, 45);
    check(r.s.winner !== null, 'computer ' + m[0] + ' against computer ' + m[1] + ' finishes (' + (r.s.time / 60).toFixed(1) + ' minutes)');
  });
  // the same match twice plays out the same way
  var one = match('good', 'evil', true, true, 6).s, two = match('good', 'evil', true, true, 6).s;
  check(one.units.length === two.units.length && one.sides[0].money === two.sides[0].money && one.sides[1].money === two.sides[1].money, 'the computer plays the same match the same way twice');
  // a Good computer keeps its plot staffed, an Evil one raises its dead
  var g = match('evil', 'good', false, true, 3).s;
  check(L.haulerCount(g, 1) === TUNE.haulers, 'a Good computer leaves its ten Peasants on the plot');
  check(g.lots.some(function (l) { return l.side === 1 && l.building && l.inside; }), 'it builds inside its walls first');
  var e = match('good', 'evil', false, true, 4).s;
  check(e.units.some(function (u) { return u.side === 1 && u.kind === 'skeleton'; }), 'an Evil computer has its Necromancer raise black skeletons');
  // in Evil against Evil the graveyards feed both forts, so it leaves them alone
  var ee = match('evil', 'evil', true, true, 10).s;
  check(ee.graves.every(function (gr) { return gr.hp === gr.maxHp; }), 'Evil against Evil: the computer never knocks down the shared graveyards');
  // it defends: a lone raider at its gate gets chased off
  var d = L.newGame('good', 'evil'), brain = A.newBrain(1);
  var raider = L.spawn(d, 0, 'barbarian', 44.5, 9.5); L.orderMove(d, [raider.id], 44.5, 9.5, false);
  for (var i = 0; i < 90 / 0.05; i++) { L.step(d, 0.05); A.step(d, brain, 0.05); }
  check(!L.unitById(d, raider.id) || raider.hp < raider.maxHp, 'a raider at its gate gets attacked');
  TUNE.slow = 1;
})();

/* 16. Towers. */
(function towers() {
  var TW = L.TOWERS;
  check(TW.evil.hp < TW.good.hp && TW.evil.hp >= TW.good.hp * 0.8, 'the dark tower takes a little less to kill');
  check(TW.evil.dmg > TW.good.dmg && TW.evil.cd > TW.good.cd, 'it hits harder, less often');
  check(TW.good.dmg / TW.good.cd > TW.evil.dmg / TW.evil.cd, 'and the Good tower does more damage over time: Good tower beats dark');
  check(TUNE.towerRange < K.tank.range && TUNE.towerRange < K.trebuchet.range, 'both siege engines outrange a tower');
  var s = arena('good', 'evil'); s.sides[0].money = 1000; s.sides[1].money = 1000;
  var out0 = s.lots.filter(function (l) { return l.side === 0 && !l.inside; }), in0 = s.lots.filter(function (l) { return l.side === 0 && l.inside; });
  var opts = L.buildOptions(s, out0[3].id);
  check(opts[1].type === 'tower' && opts[1].name === "Oracle's spire" && L.buildOptions(s, s.lots.filter(function (l) { return l.side === 1; })[0].id)[1].name === 'Eye tower', 'each team has its own tower');
  check(L.build(s, out0[3].id, 'tower') && s.sides[0].money === 1000 - TUNE.towerCost, 'a tower goes on a lot and costs ' + TUNE.towerCost);
  check(L.trainList(s, { lot: out0[3].id }).length === 0, 'a tower trains nobody');
  var z = L.spawn(s, 1, 'zombie', 24.5, 23.5);
  run(s, 5);
  check(z.hp === K.zombie.hp, 'a tower still being built does not shoot');
  run(s, TUNE.towerBuildTime);
  check(z.hp < K.zombie.hp, 'once built it shoots enemies in reach');
  var far = L.spawn(s, 1, 'zombie', 34.5, 23.5); L.orderMove(s, [far.id], 34.5, 23.5, false);
  var friend = L.spawn(s, 0, 'peasant', 22.5, 26.5);
  run(s, 10);
  check(far.hp === K.zombie.hp, 'but not ones out of reach');
  check(friend.hp === K.peasant.hp, 'and never its own side');
  // horde: a tower does more to a swarm
  var t2 = arena('good', 'evil'); t2.sides[0].money = 500; L.build(t2, out0[3].id, 'tower'); run(t2, TUNE.towerBuildTime + 0.5);
  var zed = L.spawn(t2, 1, 'zombie', 24.5, 23.5), troll = L.spawn(t2, 1, 'troll', 18.5, 26.5);
  L.orderMove(t2, [zed.id], 24.5, 23.5, false); L.orderMove(t2, [troll.id], 18.5, 26.5, false);
  zed.target = null; run(t2, 0.6);
  var lostZ = K.zombie.hp - zed.hp, lostT = K.troll.hp - troll.hp;
  check(lostZ + lostT > 0, 'the tower picked a target');
  // walls block it
  var t3 = arena('good', 'evil'); t3.sides[0].money = 500; L.build(t3, in0[1].id, 'tower'); run(t3, TUNE.towerBuildTime + 0.5);
  var outside = L.spawn(t3, 1, 'zombie', 18.5, 24.5); L.orderMove(t3, [outside.id], 18.5, 24.5, false);
  run(t3, 10);
  check(outside.hp === K.zombie.hp, 'a tower inside the walls cannot shoot over them');
  t3.sections[1].hp = 0; t3.sections[1].broken = true;
  L.orderMove(t3, [outside.id], 18.5, 24.5, false); run(t3, 6);
  check(outside.hp < K.zombie.hp, 'until the wall between is down');
  // two a side
  var t4 = arena('good', 'evil'); t4.sides[0].money = 1000;
  check(L.build(t4, out0[0].id, 'tower') && L.build(t4, out0[1].id, 'tower') && !L.build(t4, out0[2].id, 'tower'), 'two towers a side at most');
  check(L.build(t4, out0[2].id, 'army'), 'the third lot can still take a Tavern');
  // siege beats it from outside its reach
  var t5 = arena('evil', 'good'); t5.sides[0].money = 500; L.build(t5, out0[3].id, 'tower'); run(t5, TUNE.towerBuildTime + 0.5);
  var tank = L.spawn(t5, 1, 'tank', 34.5, 23.5);
  L.orderAttack(t5, [tank.id], { k: 'lot', id: out0[3].id });
  run(t5, 120);
  check(!t5.lots[out0[3].id].building && tank.hp === K.tank.hp, 'a tomato tank knocks a tower down without being touched');
  check(t5.sides[1].kills === TUNE.towerCost, 'and gets the credit for it');
})();

/* 17. Heroes. */
(function heroes() {
  ['hp', 'speed', 'dmg', 'cd', 'range', 'cleave', 'cost', 'time', 'cls'].forEach(function (f) { check(K.demigod[f] === K.undead[f], 'both heroes have the same ' + f); });
  check(K.demigod.hp >= 3 * K.troll.hp, 'a whole lot of health');
  check(Object.keys(L.MULT).every(function (c) { return !L.MULT[c].hero; }) && !L.MULT.hero && !(K.cyclops.extra || {}).hero, 'no counters: nobody gets a bonus against a hero and it gets none back');
  var s = L.newGame('good', 'evil'); s.sides[0].money = 1000; s.sides[1].money = 1000;
  var list = L.trainList(s, { home: 0 });
  check(list.length === 2 && list[1].kind === 'demigod' && L.trainList(s, { home: 1 })[1].kind === 'undead', 'each keep can make its own hero');
  check(!list[1].ok && L.train(s, { home: 0 }, 'demigod') === false, 'not in the first four minutes');
  check(L.trainList(s, { lot: 3 }).every(function (o) { return !K[o.kind].hero; }), 'and never at a Tavern');
  s.time = TUNE.heroAt;
  check(L.train(s, { home: 0 }, 'demigod') === true && s.sides[0].money === 1000 - K.demigod.cost, 'at four minutes the keep can train him');
  check(L.train(s, { home: 0 }, 'demigod') === false, 'only one');
  run(s, K.demigod.time + 1);
  var hero = s.units.filter(function (u) { return u.kind === 'demigod'; })[0];
  check(!!hero, 'he walks out of the keep');
  hero.hp = 0; run(s, 0.2);
  check(L.train(s, { home: 0 }, 'demigod') === false && L.trainList(s, { home: 0 })[1].why === 'One hero a match', 'once dead he is gone for the match');
  // he hits several at once
  var a = arena('good', 'evil'), h = L.spawn(a, 0, 'demigod', 30.5, 10.5);
  var pack = [0, 1, 2, 3].map(function (i) { return L.spawn(a, 1, 'zombie', 31.3, 9.9 + i * 0.4); });
  var away = L.spawn(a, 1, 'zombie', 36.5, 10.5); L.orderMove(a, [away.id], 36.5, 10.5, false);
  pack.forEach(function (z) { L.orderMove(a, [z.id], z.x, z.y, false); });
  L.orderAttack(a, [h.id], { k: 'unit', id: pack[0].id });
  run(a, 0.3);
  check(pack.every(function (z) { return z.hp === K.zombie.hp - K.demigod.dmg; }), 'one swing hits all four Zombies in reach');
  check(away.hp === K.zombie.hp, 'and nobody out of reach');
  // and he is very hard to kill
  check(clash(['demigod'], many('zombie', 10)) === 0, 'a hero beats ten Zombies');
  check(clash(['demigod'], ['troll', 'troll']) === 0, 'and two Trolls');
  check(clash(['demigod'], ['undead']) === clash(['undead'], ['demigod']), 'hero against hero comes out the same whichever hero stands where');
  var w = arena('good', 'evil'), hw = L.spawn(w, 0, 'demigod', 44.5, 9.5);
  check(L.orderAttack(w, [hw.id], { k: 'wall', id: 7 }).length === 1, 'a hero cannot hurt a wall');
})();

/* 18. The score and the comet. */
(function cometAndScore() {
  var s = L.newGame('good', 'evil');
  check(L.score(s, 0) === 100 && L.score(s, 1) === 100, 'both forts start on 100');
  s.homes[0].hp = s.homes[0].maxHp / 2;
  check(L.score(s, 0) === 75, 'half the keep gone is 25 off');
  s.sections[0].hp = 0; s.sections[0].broken = true;
  check(L.score(s, 0) === 69, 'a wall down is about 6 more');
  s.gardens[0].hp = 0;
  check(L.scoreParts(s, 0).supply < 25, 'lost income costs points too');
  var z = s.units.filter(function (u) { return u.side === 1; })[0]; z.hp = 0; run(s, 0.1);
  check(s.sides[0].kills === K.zombie.cost && L.scoreParts(s, 0).kills === 3, 'a dead Zombie is worth 3 to the other side');
  // the comet
  var c = L.newGame('good', 'evil');
  c.homes[1].hp = 900;
  c.time = TUNE.cometAt - 1; run(c, 0.5);
  check(c.winner === null && c.units.length > 0, 'nothing happens before ten minutes');
  run(c, 1);
  check(c.units.length === 0, 'at ten minutes the comet kills everyone');
  check(c.comet && c.comet.scores[0] === 100 && c.comet.scores[1] < 100, 'the scores are worked out from what is left');
  check(c.winner === 0, 'and the higher score wins');
  check(c.sides[0].kills === 0 && c.sides[1].kills === 0, 'nobody gets credit for the comet\'s kills');
  var d = L.newGame('good', 'evil'); d.time = TUNE.cometAt; run(d, 0.1);
  check(d.winner === -1, 'level scores are a draw');
  var k = L.newGame('good', 'evil'); k.homes[1].hp = 1; var b = L.spawn(k, 0, 'barbarian', 52.5, 9.5); k.sections[7].broken = true; k.sections[7].hp = 0;
  L.orderAttack(k, [b.id], { k: 'home', id: 1 }); run(k, 30);
  check(k.winner === 0 && !k.comet, 'knocking the keep down before the comet still wins outright');
  [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']].forEach(function (m) {
    var g = L.newGame(m[0], m[1]); run(g, TUNE.cometAt + 5);
    check(g.winner !== null, m.join(' vs ') + ': every match is over by ten minutes');
  });
})();

console.log(passed + ' checks passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
