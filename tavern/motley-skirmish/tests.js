/* Motley Skirmish checks. Run: node tavern/motley-skirmish/tests.js */
'use strict';
var L = require('./logic.js');
var TUNE = L.TUNE, MAP = L.MAP, T = L.T, K = L.KINDS;
var C = TUNE.cols, R = TUNE.rows;
var passed = 0, failed = 0;
var PLAY_SLOW = TUNE.slow;
TUNE.slow = 1;      // the checks run the game at full speed so they stay quick. Check 14 puts the slowdown back and tests it.

var seenFail = {};
function check(ok, what) {
  if (ok) passed++;
  else { failed++; if (!seenFail[what] && (seenFail[what] = 1) && Object.keys(seenFail).length <= 40) console.log('FAIL: ' + what); }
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
  check(kinds(s, 1).every(function (k) { return k === 'deadpeasant'; }), 'Evil starts with Skeletons');
  check(s.gardens[0].exists && s.gardens[0].hp === TUNE.gardenHp, 'Good has its protected plot');
  check(s.gardens[1].exists && s.fields[1].exists, 'Evil has the same two plots, as boneyards');
  check(s.fields[0].exists, 'Good has a second plot');
  check(MAP.terrain[MAP.forts[0].field.y * C + MAP.forts[0].field.x] === T.YARD && MAP.terrain[MAP.forts[1].field.y * C + MAP.forts[1].field.x] === T.YARD, 'the second plot is inside the walls too');
  check(L.haulerCount(s, 0) === 2 && L.haulerCount(s, 1) === 2, 'each side starts with two of its horde on the plots and eight free');
  check(MAP.terrain[MAP.forts[0].garden.y * C + MAP.forts[0].garden.x] === T.YARD, 'the plot is inside the walls');
  var rects = s.lots.map(function (l) { return l.rect; }).concat(s.homes.map(function (h) { return h.rect; }), s.graves.map(function (g) { return g.rect; }), s.gardens.filter(function (g) { return g.exists; }).map(function (g) { return g.rect; }), s.fields.filter(function (g) { return g.exists; }).map(function (g) { return g.rect; }));
  check(s.graves.length === 4 && L.newGame('evil', 'evil').graves.length === 4, 'four graveyards, the same in every match: scenery now');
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
  check(L.buildOptions(s, gOut[0].id).length === 4 && L.buildOptions(s, gOut[0].id)[1].name === 'Tavern', 'Good builds a plot, a Tavern, a Workshop or a tower');
  check(L.buildOptions(s, eIn.id)[1].name === 'Crypt', 'Evil builds a Crypt');
  check(L.build(s, gOut[0].id, 'army') === true, 'build a Tavern');
  check(s.sides[0].money === TUNE.startMoney - TUNE.armyCost, 'it costs crops');
  check(L.build(s, gOut[1].id, 'army') === false, 'cannot overspend');
  check(L.trainList(s, { lot: gOut[0].id }).length === 0, 'nothing trains until it is built');
  run(s, TUNE.armyBuildTime + 0.5);
  check(s.lots[gOut[0].id].building.done === true, 'the Tavern finishes');
  check(L.trainList(s, { lot: gOut[0].id }).map(function (o) { return o.kind; }).join() === 'idiot,barbarian,pixie,blacksmith', 'the Tavern trains Good units');
  check(L.train(s, { lot: gOut[0].id }, 'troll') === false, 'the Tavern does not train Trolls');
  s.sides[1].money = 1000; L.build(s, eIn.id, 'army'); run(s, TUNE.armyBuildTime + 0.5);
  check(L.trainList(s, { lot: eIn.id }).map(function (o) { return o.kind; }).join() === 'necromancer,troll,redmage,alchemist', 'the Crypt trains Evil units');
  check(L.trainList(s, { home: 0 })[0].kind === 'peasant' && L.trainList(s, { home: 1 })[0].kind === 'deadpeasant', 'the keeps make Peasants and Skeletons');
  // the cap
  s.sides[0].money = 100000; s.sides[1].money = 100000;
  for (var i = 0; i < 60; i++) { L.train(s, { home: 0 }, 'peasant'); L.train(s, { lot: gOut[0].id }, 'barbarian'); L.train(s, { home: 1 }, 'deadpeasant'); L.train(s, { lot: eIn.id }, 'troll'); run(s, 5); }
  var cap = TUNE.hordeMax + TUNE.armyRoom;
  check(alive(s, 0) === cap && alive(s, 1) === cap, 'a side with one Tavern stops at the horde and one Tavern full: ' + alive(s, 0) + ' and ' + alive(s, 1));
  check(L.train(s, { home: 0 }, 'peasant') === false, 'no more once full');
  check(L.tearDown(s, gOut[0].id) === true && s.lots[gOut[0].id].building === null, 'tear down');
})();

/* 5. Equal sides: every job is one set of numbers in two costumes. */
(function equals() {
  var PAIRS = [['peasant', 'deadpeasant'], ['mob', 'skeleton'], ['idiot', 'necromancer'], ['barbarian', 'troll'], ['elf', 'goblin'], ['tank', 'cyclops'], ['trebuchet', 'firebuchet'], ['demigod', 'undead'], ['pixie', 'redmage'], ['knight', 'graveknight'], ['blacksmith', 'alchemist']];
  var FIELDS = ['cls', 'hp', 'speed', 'dmg', 'cd', 'range', 'cost', 'time', 'cleave', 'extra'];
  PAIRS.forEach(function (p) {
    FIELDS.forEach(function (f) { check(K[p[0]][f] === K[p[1]][f], p[0] + ' and ' + p[1] + ' have the same ' + f); });
    check(K[p[0]].name !== K[p[1]].name || p[0] === 'trebuchet', p[0] + ' and ' + p[1] + ' are different characters');
  });
  check(K.elf.shot === 'arrow' && K.goblin.shot === 'knife', 'Elves shoot arrows, Goblins throw knives');
  check(K.trebuchet.shot === 'boulder' && K.firebuchet.shot === 'fireball', 'Good\'s trebuchet throws rocks, Evil\'s throws flaming balls');
  check(K.cyclops.cls === 'siege' && K.tank.cls === 'siege', 'the tomato tank and the Cyclops are the light artillery');
  check(K.tank.cost < K.trebuchet.cost && K.tank.speed > K.trebuchet.speed && K.tank.range < K.trebuchet.range && K.tank.dmg < K.trebuchet.dmg, 'light artillery is cheaper and faster, heavy reaches further and hits harder');
  ['hp', 'dmg', 'cd'].forEach(function (f) { check(L.TOWERS.good[f] === L.TOWERS.evil[f], 'both towers have the same ' + f); });
  check(L.TRAIN.good.length === L.TRAIN.evil.length && L.TRAIN.good.every(function (k, i) { return PAIRS.some(function (p) { return p[0] === k && p[1] === L.TRAIN.evil[i]; }); }), 'the Tavern and the Crypt train the same line-up');
  Object.keys(K).forEach(function (k) { if (K[k].cost && k !== 'peasant' && k !== 'deadpeasant') check(K[k].cost > K.peasant.cost, k + ' costs more than the horde'); });
  var s = L.newGame('good', 'evil');
  check(L.orderRepair(s, s.units.map(function (u) { return u.id; }), 1).length === s.units.length, 'Peasants and Skeletons cannot repair');
  check(L.TRAIN.good.indexOf('blacksmith') >= 0 && L.TRAIN.evil.indexOf('alchemist') >= 0, 'the Blacksmith and the Alchemist can be trained again');
  check(K.mob.hp > K.peasant.hp && K.mob.dmg > K.peasant.dmg && K.mob.speed === K.peasant.speed, 'the stronger horde is tougher and hits harder, not faster');
  // the same army on both sides plays out the same whichever costume it wears
  function mirror(a, b) { return clash(a, b) === clash(b.map(twinOf), a.map(twinOf)); }
  function twinOf(k) { for (var i = 0; i < PAIRS.length; i++) { if (PAIRS[i][0] === k) return PAIRS[i][1]; if (PAIRS[i][1] === k) return PAIRS[i][0]; } return k; }
  check(clash(['barbarian'], ['troll']) === -1, 'a Barbarian and a Troll kill each other: a dead heat');
  check(clash(['peasant'], ['deadpeasant']) === -1 && clash(['mob'], ['skeleton']) === -1 && clash(['demigod'], ['undead']) === -1, 'so do Peasant and Skeleton, mob and skeleton, and the two heroes');
  check(clash(['elf'], ['goblin']) === -1, 'and an Elf and a Goblin');
  [[['elf', 'elf', 'elf', 'elf'], ['troll', 'troll', 'troll']], [['barbarian'], ['deadpeasant', 'deadpeasant', 'deadpeasant', 'deadpeasant']], [['peasant', 'peasant', 'peasant'], ['goblin']]].forEach(function (m) {
    var twinned = [m[0].map(twinOf), m[1].map(twinOf)];
    check(clash(m[0], m[1]) === clash(twinned[0], twinned[1]), 'the same fight in the other costumes ends the same way: ' + m[0][0] + ' against ' + m[1][0]);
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
  var tenders = s.units.filter(function (u) { return u.haul && u.side === 0; }), free = s.units.filter(function (u) { return u.side === 0 && !u.haul; });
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
  var zs = t.units.filter(function (u) { return u.side === 1 && !u.haul; }).map(function (u) { return u.id; });
  check(L.orderHaul(t, zs).length === zs.length, 'spare Skeletons have nowhere to go while both boneyards are tended');
  check(mine.every(function (u) { return MAP.owner[Math.floor(u.y) * C + Math.floor(u.x)] !== 1; }), 'Peasants stay on their own side of the map');
  t.fields[0].hp = 0; run(t, 1);
  check(L.incomeShare(t, 0) === 0.5 && L.haulerCount(t, 0) === 1, 'a plot destroyed: its half is gone and its Peasant downs tools');
  // a new Peasant fills an empty plot
  var n = L.newGame('good', 'evil');
  n.units.filter(function (u) { return u.haul && u.side === 0; })[0].hp = 0; run(n, 0.1);
  n.units.filter(function (u) { return u.side === 0 && !u.haul; }).forEach(function (u) { u.hp = 0; }); run(n, 0.1);
  L.train(n, { home: 0 }, 'peasant'); run(n, K.peasant.time + 1);
  check(L.haulerCount(n, 0) === 2, 'a newly trained Peasant goes to a plot that has nobody on it');
  // Evil earns exactly the same way, from two boneyards
  var v = L.newGame('good', 'evil'), vt = v.units.filter(function (u) { return u.side === 1 && u.haul; });
  check(L.incomeShare(v, 1) === 1 && vt.length === 2 && vt.every(function (u) { return u.kind === 'deadpeasant'; }), 'two Skeletons tending two boneyards: full income');
  vt[0].hp = 0; run(v, 0.1);
  check(L.incomeShare(v, 1) === 0.75, 'one Skeleton tender lost: three quarters, the same as Good');
  v.gardens[1].hp = 0; v.fields[1].hp = 0;
  var e = v.sides[1].earned; run(v, 30);
  check(L.incomeShare(v, 1) === 0 && v.sides[1].earned === e, 'both boneyards destroyed: no bones at all');
  v.graves.forEach(function (g) { g.hp = 0; });
  check(L.incomeShare(L.newGame('evil', 'good'), 0) === 1, 'the graveyards in the open no longer matter to anyone\'s income');
  var m = L.newGame('evil', 'evil');
  check(m.sides[1].alt === true && m.sides[0].alt === false, 'second player gets the alternate colors in a mirror match');
  check(L.newGame('good', 'evil').sides[1].alt === false, 'no alternate colors when the teams differ');
})();

/* 7. The plots can be attacked once the walls are down. The graveyards are scenery. */
(function supply() {
  var s = arena('good', 'evil');
  var p = [0, 1, 2, 3].map(function (i) { return L.spawn(s, 0, 'peasant', 28 + i * 0.7, 23.5).id; });
  run(s, 20);
  check(s.graves.every(function (g) { return g.hp === TUNE.graveHp; }), 'nobody attacks a graveyard');
  check(L.orderAttack(s, p, { k: 'grave', id: 0 }).length === 4, 'not even on an order: they are scenery now');
  var z = L.spawn(s, 1, 'deadpeasant', 40.5, 30.5);
  check(L.orderAttack(s, p, { k: 'garden', id: 0 }).length === 4, 'no attacking your own plot');
  check(L.orderAttack(s, [z.id], { k: 'garden', id: 0 }).length === 0, 'the enemy can be told to go for the plot');
  run(s, 40);
  check(s.gardens[0].hp === TUNE.gardenHp, 'but cannot reach it while the walls stand');
  s.sections[1].hp = 0; s.sections[1].broken = true;
  var gang = [0, 1, 2, 3, 4, 5].map(function (i) { return L.spawn(s, 1, 'deadpeasant', 19.5, 24.5 + i * 0.6).id; });
  s.units = s.units.filter(function (u) { return u.side === 1; });
  L.orderAttack(s, gang, { k: 'garden', id: 0 });
  run(s, 240);
  check(s.gardens[0].hp === 0, 'through a broken wall, Skeletons trample the plot');
  check(L.incomeShare(s, 0) === 0.25, 'and with nobody tending the other one, Good is down to a quarter');
  // the same the other way round: Peasants wreck a boneyard
  var e = arena('good', 'evil');
  e.sections[7].hp = 0; e.sections[7].broken = true;
  var mobs = [0, 1, 2, 3, 4, 5].map(function (i) { return L.spawn(e, 0, 'peasant', 44.5, 8.5 + i * 0.6).id; });
  check(L.orderAttack(e, mobs, { k: 'garden', id: 1 }).length === 0, 'Peasants can be sent at a boneyard');
  run(e, 240);
  check(e.gardens[1].hp === 0 && L.incomeShare(e, 1) === 0.25, 'and Evil loses the same share Good would');
  var f2 = arena('good', 'evil');
  var raid = [0, 1, 2, 3].map(function (i) { return L.spawn(f2, 1, 'deadpeasant', 20.5, 26.5 + i * 0.5).id; });
  run(f2, 120);
  check(f2.fields[0].hp === TUNE.fieldHp && f2.gardens[0].hp === TUNE.gardenHp, 'with the walls standing, Skeletons outside cannot reach either plot');
  f2.sections[1].hp = 0; f2.sections[1].broken = true;
  L.orderMove(f2, raid, 11.5, 30.5);
  run(f2, 240);
  check(f2.fields[0].hp === 0 || f2.gardens[0].hp === 0, 'once inside, Skeletons who find a plot trample it without being told');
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

/* 8. The counter loop, the same for both teams. */
(function counters() {
  [['good', ['peasant', 'barbarian', 'elf', 'tank', 'trebuchet', 'mob']], ['evil', ['deadpeasant', 'troll', 'goblin', 'cyclops', 'firebuchet', 'skeleton']]].forEach(function (t) {
    var h = t[1][0], b = t[1][1], sh = t[1][2], light = t[1][3], heavy = t[1][4], name = t[0] + ': ';
    check(clash(many(h, 9), many(sh, 3)) === 0, name + 'horde beats shooter at the same cost (9 against 3)');
    check(clash(many(sh, 4), many(b, 3)) === 0, name + 'shooter beats bruiser at the same cost (4 against 3)');
    check(clash(many(b, 1), many(h, 4)) === 0, name + 'bruiser beats horde at the same cost (1 against 4)');
    check(clash([h], [light]) === 0 && clash([h], [heavy]) === 0, name + 'the horde beats artillery, which cannot hit back');
  });
})();

/* 9. Walls: only siege hurts them, they block shots, nobody can mend them for now, and once broken they are gone. */
(function walls() {
  var s = arena('good', 'evil');
  check(s.sections.length === 8, 'four walls a fort');
  var gateSec = MAP.section[MAP.forts[1].gate[0].y * C + MAP.forts[1].gate[0].x];
  check(gateSec >= 4, 'the gate is part of a wall, with the same health');
  var barb = L.spawn(s, 0, 'barbarian', 44.5, 9.5), elf = L.spawn(s, 0, 'elf', 44.5, 10.5);
  check(L.orderAttack(s, [barb.id, elf.id], { k: 'wall', id: gateSec }).length === 2, 'swords and arrows cannot hurt a wall');
  var zed = L.spawn(s, 1, 'deadpeasant', 50.5, 4.5);
  L.orderAttack(s, [elf.id], { k: 'unit', id: zed.id });
  check(L.shotClear(s, 44.5, 9.5, 49.5, 9.5) === false, 'a standing wall blocks shots');
  run(s, 20);
  check(L.unitById(s, zed.id) && L.unitById(s, zed.id).hp === K.deadpeasant.hp, 'an Elf outside cannot shoot a Skeleton inside');
  check(s.homes[1].hp === s.homes[1].maxHp, 'the keep is safe behind its walls');
  barb.hp = 0; elf.hp = 0; run(s, 0.1);
  var tank = L.spawn(s, 0, 'tank', 41.5, 9.5);
  L.orderAttack(s, [tank.id], { k: 'wall', id: gateSec });
  run(s, 10);
  check(s.sections[gateSec].hp < TUNE.wallHp && !s.sections[gateSec].broken, 'tomatoes crack the wall');
  tank.hp = 0; run(s, 3);                                  // let a tomato still in the air land
  var hurt = s.sections[gateSec].hp;
  check(L.orderRepair(s, [zed.id], gateSec).length === 1, 'a Skeleton cannot repair');
  run(s, 60);
  check(s.sections[gateSec].hp === hurt, 'and with no Blacksmith or Alchemist, a cracked wall stays cracked');
  zed.hp = 0; run(s, 0.1);                                 // tanks now lob from close by (Dec 12), so clear the Skeleton that would catch them
  var tanks = [L.spawn(s, 0, 'tank', 41.5, 9.5).id, L.spawn(s, 0, 'tank', 41.5, 8.5).id, L.spawn(s, 0, 'tank', 41.5, 7.5).id];
  L.orderAttack(s, tanks, { k: 'wall', id: gateSec });
  check(L.findPath(s, 0, 44.5, 9.5, 52.5, 8.5) === null, 'no way in while the walls stand');
  run(s, 80);
  check(s.sections[gateSec].broken === true, 'three tanks break the wall');
  check(!!L.findPath(s, 0, 44.5, 9.5, 52.5, 8.5), 'the enemy can walk in through the gap');
  check(L.shotClear(s, 44.5, 8.5, 49.5, 8.5) === true, 'and shots fly through it');
  check(L.orderAttack(s, tanks, { k: 'home', id: 1 }).length === 0, 'now the tanks can be aimed at the keep');
  run(s, 400);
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
  run(s, 3);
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
  var skels = v.units.filter(function (u) { return u.kind === 'deadpeasant'; });
  skels.slice(0, 7).forEach(function (z, i) { z.x = necro.x + 0.4 + i * 0.35; z.y = necro.y; z.path = []; });
  skels.slice(7).forEach(function (z) { z.x = necro.x; z.y = necro.y - 5; z.path = []; });
  check(L.incite(v, necro.id) === 7, 'he strengthens every Skeleton near him');
  check(v.units.filter(function (u) { return u.kind === 'skeleton'; }).length === 7, 'into black skeletons');
  check(v.units.filter(function (u) { return u.kind === 'peasant'; }).length === 10, 'and Peasants are not his to command');
  var sk = v.units.filter(function (u) { return u.kind === 'skeleton'; })[0];
  check(sk.maxHp === K.mob.hp && K.skeleton.dmg === K.mob.dmg, 'a black skeleton is exactly as strong as one of the mob');
  check(L.incite(v, necro.id) === 0, 'he needs a breather too');
  run(v, 3);
  check(v.units.filter(function (u) { return u.kind === 'skeleton'; }).length === 7, 'a black skeleton stays a black skeleton');
})();

/* 11. Orders. */
(function orders() {
  var s = arena('good', 'evil');
  var b = L.spawn(s, 0, 'barbarian', 25.5, 5.5), z = L.spawn(s, 1, 'deadpeasant', 40.5, 5.5);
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
  check(L.orderAttack(s, [tank.id], { k: 'unit', id: t.id }).length === 0, 'the light artillery can be aimed at a unit (Dec 12)');
  var tre = L.spawn(s, 0, 'trebuchet', 20.5, 6.5);
  check(L.orderAttack(s, [tre.id], { k: 'unit', id: t.id }).length === 1, 'a trebuchet cannot');
  check(L.orderAttack(s, [b.id], { k: 'unit', id: tank.id }).length === 1, 'no attacking your own side');
  L.orderMove(s, [tank.id], 2, 2);
  run(s, 60);
  check(L.isOpen(s, Math.floor(tank.x), Math.floor(tank.y), 0), 'a unit sent into the bay stops on dry land');
})();

/* 12. Same moves, same result. */
(function repeatable() {
  function play() {
    var s = L.newGame('good', 'evil');
    L.build(s, 3, 'army'); L.train(s, { home: 1 }, 'deadpeasant');
    L.orderMove(s, s.units.filter(function (u) { return u.side === 0; }).map(function (u) { return u.id; }), 45, 12);
    run(s, 90);
    return JSON.stringify([s.sides[0].money, s.sides[1].money, s.units.map(function (u) { return [u.x, u.y, u.hp]; })]);
  }
  check(play() === play(), 'the game is repeatable');
})();

/* 13. Mash every button for ten minutes in all four matchups and make sure nothing breaks. */
(function mash() {
  [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']].forEach(function (p, pi) {
    var s = L.newGame(p[0], p[1], { pirates: 'on', seed: 77 + pi, heroes: [L.TEAMS[p[0]].heroes[pi % 2], L.TEAMS[p[1]].heroes[1 - pi % 2]] }), rand = rng(4321 + pi);
    s.sides[0].money = s.sides[1].money = 400; s.time = 200;      // far enough in for heroes and the ship
    run(s, 600, function (i) {
      if (i % 7 === 0) {
        var r = rand(), side = rand() < 0.5 ? 0 : 1, lot = Math.floor(rand() * s.lots.length);
        var ids = s.units.filter(function () { return rand() < 0.4; }).map(function (u) { return u.id; });
        var any = s.units.length ? s.units[Math.floor(rand() * s.units.length)] : null;
        var all = L.TRAIN.good.concat(L.TRAIN.evil, L.SHOP.good, L.SHOP.evil, ['elf', 'goblin'], ['peasant', 'deadpeasant', 'blacksmith', 'alchemist', 'demigod', 'undead', 'wizard', 'ratking']);
        if (r < 0.12) L.build(s, lot, ['army', 'shop', 'tower'][Math.floor(rand() * 3)]);
        else if (r < 0.15) L.tearDown(s, lot);
        else if (r < 0.2) L.equip(s, lot, rand() < 0.5 ? 'weapon' : 'armor');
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
        else s.units.forEach(function (u) { if (K[u.kind].turns) L.incite(s, u.id); if (K[u.kind].power) L.power(s, u.id); });
      }
      if (i % 20 !== 0) return;
      for (var k = 0; k < 2; k++) {
        check(s.sides[k].money >= 0, 'money never negative');
        check(L.unitCount(s, k) <= 60, 'never a silly number of units');
        check(L.hordeCount(s, k) <= TUNE.hordeMax, 'never more than 15 of the horde');
        check(s.homes[k].hp >= 0 && s.homes[k].hp <= s.homes[k].maxHp, 'keep health in range');
        check(L.incomeShare(s, k) >= 0 && L.incomeShare(s, k) <= 1, 'income share in range');
      }
      s.units.forEach(function (u) {
        check(isFinite(u.x) && isFinite(u.y), 'unit position is a number');
        check(u.charge || L.isOpen(s, Math.floor(u.x), Math.floor(u.y), u.side), 'unit ' + u.id + ' is never inside a wall, building or the bay (' + u.x.toFixed(1) + ',' + u.y.toFixed(1) + ' ' + u.kind + ')');
        check(u.hp > 0 && u.hp <= u.maxHp, 'the living have health');
        check(u.cls === K[u.kind].cls, 'unit class matches its kind');
        check(!u.haul || u.kind === 'peasant' || u.kind === 'deadpeasant', 'only the horde works a plot');
        var cell = Math.floor(u.y) * C + Math.floor(u.x);
        var inEnemyYard = MAP.owner[cell] === 1 - u.side && MAP.terrain[cell] === T.YARD;
        var breached = s.sections.some(function (x) { return x.side === 1 - u.side && x.broken; });
        check(!inEnemyYard || breached || u.charge, 'nobody but the mob and the black skeletons is inside the enemy fort while its walls stand');
        check(!u.charge || u.kind === 'mob' || u.kind === 'skeleton', 'only the turned horde charges');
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
  check(TUNE.cometAt === undefined && TUNE.heroAt === 240, 'no comet any more, and the hero still arrives at four');
  function trip(slowBy) {
    TUNE.slow = slowBy;
    var s = arena('good', 'evil'), u = L.spawn(s, 0, 'peasant', 20.5, 5.5);
    L.orderMove(s, [u.id], 60.5, 5.5, true);
    run(s, 6);
    var z = L.newGame('evil', 'evil'); z.sides[0].money = 500;
    L.train(z, { home: 0 }, 'deadpeasant'); run(z, K.deadpeasant.time + 0.2);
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
      if (L.unitCount(s, 1) > 60) cap = false;
      if (s.sides[1].money < 0) broke = false;
      if (brains[1].mode === 'raid' && s.time < marched) marched = s.time;
      if (brains[1].mode === 'siege' && s.time < sieged) sieged = s.time;
    });
    var name = m[1] + ' computer against an idle ' + m[0] + ' fort: ';
    check(r.s.winner === 1, name + 'it wins');
    check(r.s.time > 4 * 60 && r.s.time < 20 * 60, name + 'in a sensible time (' + (r.s.time / 60).toFixed(1) + ' minutes)');
    check(idleMoney, name + 'it never touches the other fort\'s buildings or training');
    check(cap, name + 'it stays inside the unit cap');
    check(broke, name + 'it never spends money it does not have');
    check(marched >= A.PLAN.firstRaid && sieged >= A.PLAN.firstSiege, name + 'no raid before ' + A.PLAN.firstRaid + 's and no siege before ' + A.PLAN.firstSiege + 's');
  });
  // against itself, every matchup ends
  [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']].forEach(function (m) {
    var r = match(m[0], m[1], true, true, 45);
    check(r.s.winner !== null, 'computer ' + m[0] + ' against computer ' + m[1] + ' finishes (' + (r.s.time / 60).toFixed(1) + ' minutes)');
  });
  // equal sides: the costumes change nothing. Every matchup of computer against computer plays out the same.
  var outcomes = [['good', 'evil'], ['evil', 'good'], ['good', 'good'], ['evil', 'evil']].map(function (m) {
    var r = match(m[0], m[1], true, true, 45).s;
    return r.winner + ':' + L.score(r, 0) + '-' + L.score(r, 1) + ':' + Math.round(r.time);
  });
  check(outcomes.every(function (o) { return o === outcomes[0]; }), 'all four matchups end identically: ' + outcomes[0]);
  // the same match twice plays out the same way
  var one = match('good', 'evil', true, true, 6).s, two = match('good', 'evil', true, true, 6).s;
  check(one.units.length === two.units.length && one.sides[0].money === two.sides[0].money && one.sides[1].money === two.sides[1].money, 'the computer plays the same match the same way twice');
  // a Good computer keeps its plot staffed, an Evil one raises its dead
  var g = match('evil', 'good', false, true, 3).s;
  check(L.tenderOf(g, 1, 'garden') && L.tenderOf(g, 1, 'field'), 'a Good computer keeps a Peasant on each plot at home');
  check(g.lots.some(function (l) { return l.side === 1 && l.building && l.inside; }), 'it builds inside its walls first');
  var raised = false, early = false;
  var e = match('good', 'evil', false, true, 5, function (st) { if (st.units.some(function (u) { return u.side === 1 && u.kind === 'skeleton'; })) { raised = true; if (st.time < A.PLAN.chargeAt) early = true; } }).s;
  check(raised && !early, 'an Evil computer has its Necromancer raise black skeletons, and not before it has a crowd to send');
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
  check(TW.evil.hp === TW.good.hp && TW.evil.dmg === TW.good.dmg && TW.evil.cd === TW.good.cd && TW.evil.shot !== TW.good.shot, 'the two towers are the same tower with different shots');
  check(TUNE.towerRange < K.trebuchet.range, 'the trebuchet outranges a tower');
  check(K.tank.range < TUNE.towerRange && K.cyclops.range < TUNE.towerRange, 'the lobbing tomato tank and Cyclops do not (Dec 12)');
  var s = arena('good', 'evil'); s.sides[0].money = 1000; s.sides[1].money = 1000;
  var out0 = s.lots.filter(function (l) { return l.side === 0 && !l.inside; }), in0 = s.lots.filter(function (l) { return l.side === 0 && l.inside; });
  var opts = L.buildOptions(s, out0[3].id);
  check(opts[3].type === 'tower' && opts[3].name === 'Elf tower' && L.buildOptions(s, s.lots.filter(function (l) { return l.side === 1; })[0].id)[3].name === 'Eye tower', 'each team has its own tower');
  check(L.build(s, out0[3].id, 'tower') && s.sides[0].money === 1000 - TUNE.towerCost, 'a tower goes on a lot and costs ' + TUNE.towerCost);
  check(L.trainList(s, { lot: out0[3].id }).length === 0, 'a tower trains nobody');
  var z = L.spawn(s, 1, 'deadpeasant', 24.5, 23.5);
  run(s, 5);
  check(z.hp === K.deadpeasant.hp, 'a tower still being built does not shoot');
  run(s, TUNE.towerBuildTime);
  check(z.hp < K.deadpeasant.hp, 'once built it shoots enemies in reach');
  var far = L.spawn(s, 1, 'deadpeasant', 34.5, 23.5); L.orderMove(s, [far.id], 34.5, 23.5, false);
  var friend = L.spawn(s, 0, 'peasant', 22.5, 26.5);
  run(s, 10);
  check(far.hp === K.deadpeasant.hp, 'but not ones out of reach');
  check(friend.hp === K.peasant.hp, 'and never its own side');
  // horde: a tower does more to a swarm
  var t2 = arena('good', 'evil'); t2.sides[0].money = 500; L.build(t2, out0[3].id, 'tower'); run(t2, TUNE.towerBuildTime + 0.5);
  var zed = L.spawn(t2, 1, 'deadpeasant', 24.5, 23.5), troll = L.spawn(t2, 1, 'troll', 18.5, 26.5);
  L.orderMove(t2, [zed.id], 24.5, 23.5, false); L.orderMove(t2, [troll.id], 18.5, 26.5, false);
  zed.target = null; run(t2, 0.6);
  var lostZ = K.deadpeasant.hp - zed.hp, lostT = K.troll.hp - troll.hp;
  check(lostZ + lostT > 0, 'the tower picked a target');
  // walls block it
  var t3 = arena('good', 'evil'); t3.sides[0].money = 500; L.build(t3, in0[1].id, 'tower'); run(t3, TUNE.towerBuildTime + 0.5);
  var outside = L.spawn(t3, 1, 'deadpeasant', 18.5, 24.5); L.orderMove(t3, [outside.id], 18.5, 24.5, false);
  run(t3, 10);
  check(outside.hp === K.deadpeasant.hp, 'a tower inside the walls cannot shoot over them');
  t3.sections[1].hp = 0; t3.sections[1].broken = true;
  L.orderMove(t3, [outside.id], 18.5, 24.5, false); run(t3, 6);
  check(outside.hp < K.deadpeasant.hp, 'until the wall between is down');
  // two a side
  var t4 = arena('good', 'evil'); t4.sides[0].money = 1000;
  check(L.build(t4, out0[0].id, 'tower') && L.build(t4, out0[1].id, 'tower') && !L.build(t4, out0[2].id, 'tower'), 'two towers a side at most');
  check(L.build(t4, out0[2].id, 'army'), 'the third lot can still take a Tavern');
  // siege beats it from outside its reach
  var t5 = arena('evil', 'good'); t5.sides[0].money = 500; L.build(t5, out0[3].id, 'tower'); run(t5, TUNE.towerBuildTime + 0.5);
  var tank = L.spawn(t5, 1, 'trebuchet', 34.5, 23.5);
  L.orderAttack(t5, [tank.id], { k: 'lot', id: out0[3].id });
  run(t5, 160);
  check(!t5.lots[out0[3].id].building && tank.hp === K.trebuchet.hp, 'a trebuchet knocks a tower down without being touched');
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
  var pack = [0, 1, 2, 3].map(function (i) { return L.spawn(a, 1, 'deadpeasant', 31.3, 9.9 + i * 0.4); });
  var away = L.spawn(a, 1, 'deadpeasant', 36.5, 10.5); L.orderMove(a, [away.id], 36.5, 10.5, false);
  pack.forEach(function (z) { L.orderMove(a, [z.id], z.x, z.y, false); });
  L.orderAttack(a, [h.id], { k: 'unit', id: pack[0].id });
  run(a, 0.3);
  check(pack.every(function (z) { return z.hp === K.deadpeasant.hp - K.demigod.dmg; }), 'one swing hits all four Skeletons in reach');
  check(away.hp === K.deadpeasant.hp, 'and nobody out of reach');
  // and he is very hard to kill
  check(clash(['demigod'], many('deadpeasant', 10)) === 0, 'a hero beats ten Skeletons');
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
  check(s.sides[0].kills === K.deadpeasant.cost && L.scoreParts(s, 0).kills === K.deadpeasant.cost / 10, 'a dead Skeleton is worth a tenth of its price to the other side');
  // no comet (Dec 12): only a fallen keep ends a match
  var c = L.newGame('good', 'evil'); c.homes[1].hp = 900;
  c.time = 599; run(c, 5);
  check(c.winner === null && c.units.length === 20 && c.comet === null, 'ten minutes pass and nothing lands');
  c.time = 3000; run(c, 5);
  check(c.winner === null && c.units.length === 20, 'nor at fifty minutes');
  var k = L.newGame('good', 'evil'); k.homes[1].hp = 1; var b = L.spawn(k, 0, 'barbarian', 52.5, 9.5); k.sections[7].broken = true; k.sections[7].hp = 0;
  L.orderAttack(k, [b.id], { k: 'home', id: 1 }); run(k, 30);
  check(k.winner === 0, 'knocking the keep down wins');
})();

/* 27. Dec 12: open plots, stances, retreat, repairers back, doubled health. */
(function strategy() {
  // health
  check(TUNE.health === 2 && K.peasant.hp === 80 && K.barbarian.hp === 400 && K.elf.hp === 120 && K.demigod.hp === 3000 && K.wizard.hp === 1500, 'every unit and hero has twice the health');
  check(K.peasant.dmg === 5 && K.barbarian.dmg === 20 && L.TOWERS.good.dmg === 12 && K.trebuchet.dmg === 160, 'hits are as they were');
  check(L.TOWERS.good.hp === 1000 && L.TOWERS.evil.hp === 1000 && TUNE.keepHp === 2400 && TUNE.wallHp === 1800 && TUNE.armyHp === 900 && TUNE.gardenHp === 1000, 'towers, keeps, walls, buildings and plots have twice the health too');
  check(TUNE.heroPowerAmount === 100 && TUNE.bombDmg === 400 && TUNE.armorHp === 120 && TUNE.healRate === 8 && TUNE.pirateSplash === 80, 'heal, plague, fireball, armor, healers and cannonball splash doubled to match');
  check(TUNE.pirateBall === 160, 'and so did a cannonball on a wall');
  // open plots
  var s = L.newGame('good', 'evil');
  check(s.graves.length === 4, 'four open plots');
  var mirror = s.graves.every(function (g) { return s.graves.some(function (o) { return o.rect.x === C - g.rect.x - g.rect.w && o.rect.y === R - g.rect.y - g.rect.h; }); });
  var kx = [s.homes[0].rect.x + 1.5, s.homes[1].rect.x + 1.5], ky = [s.homes[0].rect.y + 1.5, s.homes[1].rect.y + 1.5];
  var d0 = s.graves.map(function (g) { return Math.hypot(g.rect.x + g.rect.w / 2 - kx[0], g.rect.y + g.rect.h / 2 - ky[0]); }).sort(function (a, b) { return a - b; });
  var d1 = s.graves.map(function (g) { return Math.hypot(g.rect.x + g.rect.w / 2 - kx[1], g.rect.y + g.rect.h / 2 - ky[1]); }).sort(function (a, b) { return a - b; });
  check(mirror && d0.every(function (d, i) { return Math.abs(d - d1[i]) < 1e-9; }), 'laid out the same for both forts: each is as far from them as its twin is from the other fort');
  var base = L.incomeShare(s, 0);
  var p = s.units.filter(function (u) { return u.side === 0 && !u.haul; }), z = s.units.filter(function (u) { return u.side === 1 && !u.haul; });
  check(L.orderHaul(s, [p[0].id], 'open0').length === 0 && p[0].haul && p[0].plot === 'open0', 'a Peasant can be sent to an open plot');
  check(L.incomeShare(s, 0) === base, 'nothing extra until he gets there');
  run(s, 40);
  check(p[0].hstate === 1 && L.inRect(s.graves[0].rect, Math.floor(p[0].x), Math.floor(p[0].y)), 'he walks out and stands on it');
  check(Math.abs(L.incomeShare(s, 0) - (base + TUNE.openShare)) < 1e-9 && L.incomeShare(s, 1) === base, 'and his side earns a quarter more, the other side nothing');
  check(L.haulerCount(s, 0) === TUNE.haulers + 1 && L.tenderOf(s, 0, 'garden') && L.tenderOf(s, 0, 'field'), 'the plots at home keep their tenders');
  check(L.orderHaul(s, [z[0].id], 'open0').length === 1 && !z[0].haul, 'one tender to a plot: the other side cannot take it while he lives');
  check(L.orderHaul(s, [p[1].id], 'open0').length === 1, 'nor can a second of your own');
  var m0 = s.sides[0].money; run(s, 10);
  check(Math.abs((s.sides[0].money - m0) - 10 * TUNE.incomeRate * (base + TUNE.openShare)) <= 10, 'the money really comes in');
  p[0].hp = 0; run(s, 0.2);
  check(L.incomeShare(s, 0) === base && L.orderHaul(s, [z[0].id], 'open0').length === 0, 'kill the tender and the plot is free for the other side');
  check(L.orderHaul(s, [L.spawn(s, 0, 'barbarian', 20, 20).id], 'open1').length === 1, 'only the horde can tend');
  for (var g = 1; g < 4; g++) L.orderHaul(s, [p[g].id], 'open' + g);
  run(s, 60);
  check(Math.abs(L.incomeShare(s, 0) - (base + 3 * TUNE.openShare)) < 1e-9, 'each open plot adds its own share');
  var tender = p[1], foe = L.spawn(s, 1, 'goblin', tender.x + 3, tender.y); run(s, 8);
  check(tender.hp < tender.maxHp, 'a tender in the open can be attacked');

  // stances
  var a = arena('good', 'evil');
  var hold = L.spawn(a, 0, 'barbarian', 30.5, 18.5), push = L.spawn(a, 0, 'barbarian', 30.5, 12.5), bait = L.spawn(a, 1, 'goblin', 35.5, 18.5), bait2 = L.spawn(a, 1, 'goblin', 35.5, 12.5);
  bait.dmgOff = bait2.dmgOff = true; bait.stance = bait2.stance = 'hold'; bait.hp = bait.maxHp = bait2.hp = bait2.maxHp = 1e6;
  L.setStance(a, [bait.id, bait2.id], 'hold');
  check(L.setStance(a, [hold.id], 'hold') === 1 && hold.stance === 'hold', 'a unit can be told to hold');
  run(a, 6);
  check(Math.abs(hold.x - 30.5) < 0.3 && Math.abs(hold.y - 18.5) < 0.3, 'on hold he stays put with an enemy in sight');
  check(push.x > 32, 'while one on push goes after his');
  var close = L.spawn(a, 1, 'deadpeasant', 31.3, 18.5); close.hp = close.maxHp = 1e6; var c0 = close.hp; run(a, 4);
  check(close.hp < c0 && Math.abs(hold.x - 30.5) < 0.3, 'on hold he still fights whoever comes within reach, without leaving his spot');
  L.exec(a, 0, ['stance', [[hold.id], 'push']]); close.hp = 0; run(a, 6);
  check(!hold.stance && hold.x > 31.5, 'back on push he goes after the enemy');
  var hs = L.spawn(a, 0, 'elf', 20.5, 25.5), far = L.spawn(a, 1, 'troll', 26.5, 25.5), near = L.spawn(a, 1, 'troll', 24.5, 25.5); far.stance = near.stance = 'hold'; far.hp = far.maxHp = near.hp = near.maxHp = 1e6;
  L.setStance(a, [hs.id], 'hold'); run(a, 4);
  check(near.hp < 1e6 && far.hp === 1e6 && Math.abs(hs.x - 20.5) < 0.3, 'a shooter on hold shoots what is in range and ignores what is not');
  near.hp = 0; far.hp = 0; run(a, 0.2);
  L.exec(a, 0, ['order', [[hs.id], null, null, null, 20.5, 30.5, false]]); run(a, 12);
  check(hs.stance === 'hold' && Math.abs(hs.y - 30.5) < 1, 'a unit on hold still marches when told to, and holds there');
  // guard
  var gq = arena('good', 'evil');
  var ward = L.spawn(gq, 0, 'trebuchet', 28.5, 18.5), guard = L.spawn(gq, 0, 'barbarian', 22.5, 18.5), lurk = L.spawn(gq, 1, 'goblin', 22.5, 12.5); lurk.stance = 'hold'; lurk.dmgOff = true; lurk.hp = lurk.maxHp = 1e6;
  check(L.setGuard(gq, [guard.id, ward.id], ward.id) === 1 && guard.stance === 'guard' && guard.ward === ward.id && !ward.stance, 'a unit can be set to guard another, and nobody guards himself');
  check(L.setGuard(gq, [guard.id], lurk.id) === 0, 'you cannot guard an enemy');
  run(gq, 10);
  check(Math.hypot(guard.x - ward.x, guard.y - ward.y) <= 2.2 && lurk.hp === 1e6, 'the guard walks to his ward and stays there, ignoring an enemy who is nowhere near the ward');
  L.orderMove(gq, [ward.id], 28.5, 26.5, true); run(gq, 20);
  check(Math.hypot(guard.x - ward.x, guard.y - ward.y) <= 2.6, 'he follows when the ward moves');
  var raider = L.spawn(gq, 1, 'deadpeasant', ward.x + 3, ward.y); raider.hp = raider.maxHp = 1e6; run(gq, 6);
  check(raider.hp < 1e6, 'and attacks whoever comes near the ward');
  raider.x = ward.x + 12; raider.path = []; raider.stance = 'hold'; raider.target = null; run(gq, 8);
  check(Math.hypot(guard.x - ward.x, guard.y - ward.y) <= 3, 'but does not chase far from the ward');
  ward.hp = 0; run(gq, 1);
  check(!guard.stance && guard.ward === null, 'when the ward dies the guard is back on push');
  L.setGuard(gq, [guard.id], L.spawn(gq, 0, 'elf', 30, 20).id); L.orderMove(gq, [guard.id], 20, 20, false);
  check(!guard.stance, 'marching orders end a guard duty');
  // retreat
  var r = L.newGame('good', 'evil'), out = [L.spawn(r, 0, 'barbarian', 34.5, 16.5), L.spawn(r, 0, 'elf', 35.5, 16.5)], chaser = L.spawn(r, 1, 'deadpeasant', 36.5, 16.5), spot = L.retreatSpot(0), spot1 = L.retreatSpot(1);
  check(Math.abs(spot.x - (C - spot1.x)) < 1e-9 && Math.abs(spot.y - (R - spot1.y)) < 1e-9 && L.inRect({ x: 2, y: 20, w: 16, h: 14 }, Math.floor(spot.x), Math.floor(spot.y)), 'the retreat spot is inside your own fort, mirrored for the other');
  L.exec(r, 0, ['retreat', [out.map(function (u) { return u.id; }).concat([chaser.id])]]);
  check(out.every(function (u) { return u.run; }) && !chaser.run, 'Retreat! sets your units running, and nobody else\'s');
  var zh = chaser.hp, home = [null, null], clean = true;
  run(r, 45, function () { out.forEach(function (u, i) { if (home[i] === null && !u.run) home[i] = Math.hypot(u.x - spot.x, u.y - spot.y); }); if (out.some(function (u) { return u.run; }) && home[0] === null && home[1] === null && chaser.hp !== zh) clean = false; });
  check(home[0] !== null && home[1] !== null && home[0] < 3 && home[1] < 3 && clean, 'they run home without stopping to fight (' + home.map(function (d) { return d === null ? '?' : d.toFixed(1); }).join(', ') + ' from the spot)');
  var tend = r.units.filter(function (u) { return u.side === 0 && u.haul; })[0], mobbed = L.spawn(r, 0, 'mob', 30, 18); mobbed.charge = true;
  check(L.retreat(r, [tend.id, mobbed.id]) === 0 && tend.haul, 'tenders and the charging horde do not retreat');
  // repairers
  var w = L.newGame('good', 'evil'); w.sides[0].money = w.sides[1].money = 500;
  [0, 1].forEach(function (k) {
    var lot = w.lots.filter(function (l) { return l.side === k && l.inside; })[0]; L.build(w, lot.id, 'army'); });
  run(w, 13);
  [0, 1].forEach(function (k) { var lot = w.lots.filter(function (l) { return l.side === k && l.building; })[0]; check(L.train(w, { lot: lot.id }, k ? 'alchemist' : 'blacksmith') === true, (k ? 'the Crypt trains an Alchemist' : 'the Tavern trains a Blacksmith')); });
  w.sections[1].hp = 900; w.sections[5].hp = 900; run(w, 110);
  check(w.sections[1].hp === w.sections[1].maxHp && w.sections[5].hp === w.sections[5].maxHp, 'left alone, each walks to the cracked wall and mends it whole');
  w.sections[2].hp = 0; w.sections[2].broken = true; run(w, 20);
  check(w.sections[2].hp === 0, 'a wall that has fallen stays down');
  ['hp', 'speed', 'cost', 'time'].forEach(function (k) { check(K.blacksmith[k] === K.alchemist[k], 'Blacksmith and Alchemist have the same ' + k); });
  // the computer uses them
  var A0 = require('./ai.js'), c = L.newGame('good', 'evil'), br = A0.newBrain(1), sawFixer = false, sawOpen = false;
  for (var i = 0; i < 420 / 0.05; i++) {
    L.step(c, 0.05); A0.step(c, br, 0.05); c.events.length = 0;
    if (i === 2400) c.sections[5].hp = 500;
    if (c.units.some(function (u) { return u.side === 1 && u.cls === 'fixer'; })) sawFixer = true;
    if (c.graves.some(function (g, gi) { var t = L.openTender(c, gi); return t && t.side === 1; })) sawOpen = true;
  }
  check(sawFixer, 'the computer trains a repairer when one of its walls is cracked');
  check(sawOpen, 'and sends a spare hand out to an open plot');
})();

/* 26. Dec 12: playing someone on another computer. Orders through exec, fingerprints, saving, and two matches kept in step. */
(function liveMatch() {
  var NET = require('./net.js'), A0 = require('./ai.js');
  // exec: your own things only
  var s = L.newGame('good', 'evil'); s.sides[0].money = s.sides[1].money = 500;
  var mine = s.units.filter(function (u) { return u.side === 0 && !u.haul; }), theirs = s.units.filter(function (u) { return u.side === 1 && !u.haul; });
  var lot0 = s.lots.filter(function (l) { return l.side === 0; })[0], lot1 = s.lots.filter(function (l) { return l.side === 1; })[0];
  L.exec(s, 0, ['build', [lot1.id, 'army']]); L.exec(s, 0, ['train', [{ home: 1 }, 'deadpeasant']]); L.exec(s, 0, ['order', [theirs.map(function (u) { return u.id; }), null, null, null, 30, 18, true]]);
  check(!lot1.building && s.homes[1].queue.length === 0 && theirs.every(function (u) { return !u.dest; }), "an order for the other fort's things is dropped");
  L.exec(s, 0, ['build', [lot0.id, 'army']]); L.exec(s, 0, ['train', [{ home: 0 }, 'peasant']]); L.exec(s, 0, ['order', [mine.map(function (u) { return u.id; }).concat([theirs[0].id]), null, null, null, 30, 18, false]]);
  check(lot0.building && s.homes[0].queue.length === 1 && mine.every(function (u) { return u.dest; }) && !theirs[0].dest, 'your own orders go through, and a stranger slipped into the list is left out');
  L.exec(s, null, ['train', [{ home: 1 }, 'deadpeasant']]);
  check(s.homes[1].queue.length === 1, 'on one computer you may order either fort');
  L.exec(s, 0, ['nonsense', [1, 2]]); L.exec(s, 0, null); L.exec(s, 1, ['bomb', [mine[0].id, 3, 3]]);
  check(true, 'a garbled order does no harm');
  // save and load
  var a = L.newGame('good', 'evil', { pirates: 'on', seed: 5 }), ba = [A0.newBrain(0), A0.newBrain(1)];
  for (var i = 0; i < 4000; i++) { L.step(a, 0.05); A0.step(a, ba[0], 0.05); A0.step(a, ba[1], 0.05); a.events.length = 0; }
  var b = L.load(L.save(a));
  check(L.hash(a) === L.hash(b), 'a saved match loads back the same');
  for (i = 0; i < 2000; i++) { L.step(a, 0.05); L.step(b, 0.05); }
  check(L.hash(a) === L.hash(b) && a.units.length === b.units.length, 'and plays on exactly the same');
  b.units[0].x += 0.01;
  check(L.hash(a) !== L.hash(b), 'the fingerprint notices a unit a hair out of place');

  // two computers, a bad connection between them
  function pair(lossy, script) {
    var rand = rng(99), wire = [], now = 0;
    var st = [L.newGame('good', 'evil', { heroes: ['wizard', 'darkwizard'], pirates: 'on', seed: 31 }), L.newGame('good', 'evil', { heroes: ['wizard', 'darkwizard'], pirates: 'on', seed: 31 })];
    var ses = [0, 1].map(function (k) {
      return NET.session({ role: k ? 'guest' : 'host', L: L, state: function () { return st[k]; }, setState: function (x) { st[k] = x; },
        send: function (m) { if (lossy && rand() < 0.3) return; wire.push({ to: 1 - k, at: now + (lossy ? 0.02 + rand() * 0.25 : 0.03), m: JSON.parse(JSON.stringify(m)) }); } });
    });
    for (var f = 0; f < script.frames; f++) {
      now += 1 / 30;
      for (var w = wire.length - 1; w >= 0; w--) if (wire[w].at <= now) { var d = wire.splice(w, 1)[0]; ses[d.to].onMsg(d.m); }
      if (script.each) script.each(f, st, ses);
      ses[0].run(1 / 30); ses[1].run(1 / 30);
      st[0].events.length = 0; st[1].events.length = 0;
    }
    return { st: st, ses: ses };
  }
  function orders(f, st, ses) {
    if (f === 30) { ses[0].queue(['train', [{ home: 0 }, 'peasant']]); ses[1].queue(['train', [{ home: 1 }, 'deadpeasant']]); ses[1].queue(['train', [{ home: 0 }, 'peasant']]); }
    if (f === 60) [0, 1].forEach(function (k) { var lot = st[k].lots.filter(function (l) { return l.side === k && l.inside; })[0]; ses[k].queue(['build', [lot.id, 'army']]); });
    if (f === 200) [0, 1].forEach(function (k) { ses[k].queue(['order', [st[k].units.filter(function (u) { return u.side === k && !u.haul; }).map(function (u) { return u.id; }), null, null, null, 32, 18, false]]); });
    if (f === 700) [0, 1].forEach(function (k) { var lot = st[k].lots.filter(function (l) { return l.side === k && l.building; })[0]; if (lot) ses[k].queue(['train', [{ lot: lot.id }, k ? 'troll' : 'barbarian']]); });
  }
  var clean = pair(false, { frames: 1800, each: orders });
  check(clean.ses[0].turn > 350 && Math.abs(clean.ses[0].turn - clean.ses[1].turn) <= 3, 'two computers keep pace with each other (' + clean.ses[0].turn + ' and ' + clean.ses[1].turn + ' turns in a minute)');
  check(clean.ses[0].desyncs === 0 && clean.ses[1].desyncs === 0, 'and never drift apart');
  check(clean.st[0].units.length !== 20 && clean.st[0].units.filter(function (u) { return u.side === 0 && u.kind === 'peasant'; }).length < 12, "both players' orders happen, and the guest cannot buy for the host");
  function agree(r) { var t = Math.min(r.ses[0].turn, r.ses[1].turn) - 1; return r.ses[0].myHash[t] !== undefined && r.ses[0].myHash[t] === r.ses[1].myHash[t]; }
  check(agree(clean), 'both hold the same match at the same turn');
  var rough = pair(true, { frames: 2400, each: orders });
  check(rough.ses[0].turn > 250 && rough.ses[0].desyncs === 0 && agree(rough), 'with 3 in 10 messages lost and the rest late, the match still runs and stays the same (' + rough.ses[0].turn + ' turns)');
  var hit = pair(false, { frames: 1800, each: function (f, st, ses) { orders(f, st, ses); if (f === 900) { st[1].units[2].x += 2; st[1].sides[1].money += 300; } } });
  check(hit.ses[1].resyncs >= 1 && agree(hit) && hit.st[0].sides[1].money === hit.st[1].sides[1].money, 'a guest knocked out of step is handed the host\'s match and carries on in step');
})();

/* 25. Dec 12: the two forts start as each other turned half a circle. */
(function mirrored() {
  [['good', 'good'], ['evil', 'evil'], ['good', 'evil']].forEach(function (m) {
    var s = L.newGame(m[0], m[1]);
    var a = s.units.filter(function (u) { return u.side === 0; }), b = s.units.filter(function (u) { return u.side === 1; });
    check(a.length === b.length && a.every(function (u, i) { return Math.abs(u.x - (C - b[i].x)) < 1e-9 && Math.abs(u.y - (R - b[i].y)) < 1e-9 && u.haul === b[i].haul; }), m.join(' v ') + ': every starting unit has a twin in the mirror spot');
    run(s, 3);
    check(a.every(function (u, i) { return Math.abs(u.x - (C - b[i].x)) < 1e-6 && Math.abs(u.y - (R - b[i].y)) < 1e-6; }), m.join(' v ') + ': and they are still mirrored after standing about');
    L.orderMove(s, a.filter(function (u) { return !u.haul; }).map(function (u) { return u.id; }), 30, 20, true);
    L.orderMove(s, b.filter(function (u) { return !u.haul; }).map(function (u) { return u.id; }), C - 30, R - 20, true);
    run(s, 2);
    check(a.every(function (u, i) { return Math.abs(u.x - (C - b[i].x)) < 1e-6 && Math.abs(u.y - (R - b[i].y)) < 1e-6; }), m.join(' v ') + ': a mirrored march order sends them down mirrored paths');
  });
})();

/* 24. Dec 12: the Dragon and the Dark Wizard, and their fireball. */
(function fireball() {
  ['hp', 'dmg', 'cd', 'range', 'speed', 'cost', 'time', 'cleave'].forEach(function (k) { check(K.dragon[k] === K.darkwizard[k] && K.dragon[k] === K.wizard[k], 'Dragon, Dark Wizard and White Wizard have the same ' + k); });
  check(L.TEAMS.good.heroes.join() === 'demigod,wizard,dragon' && L.TEAMS.evil.heroes.join() === 'undead,ratking,darkwizard', 'three heroes to pick from on each team');
  var g = L.newGame('good', 'evil', { heroes: ['dragon', 'darkwizard'] });
  check(g.sides[0].hero === 'dragon' && g.sides[1].hero === 'darkwizard', 'both can be picked');
  var a = arena('good', 'evil');
  var d = L.spawn(a, 0, 'dragon', 30.5, 18.5), wait = TUNE.bombCharge / TUNE.slow;
  var pack = [L.spawn(a, 1, 'troll', 38.5, 18.5), L.spawn(a, 1, 'goblin', 39.5, 19.5), L.spawn(a, 1, 'deadpeasant', 37.5, 17.5)], out = L.spawn(a, 1, 'troll', 44.5, 18.5), mine = L.spawn(a, 0, 'elf', 38.5, 19.5);
  pack.concat([out, mine]).forEach(function (u) { u.hold = true; u.dmgOff = true; });
  check(!L.bombReady(a, d) && L.bomb(a, d.id, 38.5, 18.5) === false, 'the fireball is not ready when the hero is trained');
  check(L.reachOf('dragon') === TUNE.bombRange, 'the ring for a fireball hero shows how far it flies');
  a.units.forEach(function (u) { if (u !== d) { u.hp = u.maxHp = u.maxHp + 5000; } });      // nobody dies while we wait
  d.hp = d.maxHp = 100000;
  var t0 = a.time; while (!L.bombReady(a, d) && a.time < 300) L.step(a, 0.05);
  check(Math.abs((a.time - t0) - TUNE.bombCharge) < 1, 'it charges over two minutes of play (' + (a.time - t0).toFixed(0) + 's)');
  a.units.forEach(function (u) { u.x = Math.round(u.x - 0.5) + 0.5; });
  d.x = 30.5; d.y = 18.5; pack[0].x = 38.5; pack[0].y = 18.5; pack[1].x = 39.5; pack[1].y = 19.5; pack[2].x = 37.5; pack[2].y = 17.5; out.x = 44.5; out.y = 18.5; mine.x = 38.5; mine.y = 19.5;
  var hp = a.units.map(function (u) { return u.hp; });
  check(L.bomb(a, d.id, 30.5 + TUNE.bombRange + 1, 18.5) === false, 'it cannot be thrown past its reach');
  check(L.power(a, d.id) === 0, 'and it is not a move that goes off around the hero');
  check(L.bomb(a, d.id, 38.5, 18.5) === true && !L.bombReady(a, d), 'thrown at a spot, and then it has to charge again');
  var before = pack.map(function (u) { return u.hp; }), ob = out.hp, mb = mine.hp;
  for (var i = 0; i < 40; i++) L.step(a, 0.05);
  check(pack.every(function (u, j) { return before[j] - u.hp >= TUNE.bombDmg; }), 'every enemy in the burst takes the full hit');
  check(ob - out.hp < TUNE.bombDmg && mb - mine.hp < 1, 'nobody outside the burst, and nobody on the thrower\'s own side');
  // buildings burn, walls and keeps do not
  var b = L.newGame('good', 'evil'); b.sides[1].money = 1000;
  var lot = b.lots.filter(function (l) { return l.side === 1 && !l.inside; })[0]; L.build(b, lot.id, 'army'); run(b, 13);
  var dr = L.spawn(b, 0, 'dragon', lot.rect.x + 1.5, lot.rect.y + 9.5); dr.inciteCd = 0; dr.hold = true;
  var keep = b.homes[1].hp, walls = b.sections.map(function (x) { return x.hp; }).join();
  L.bomb(b, dr.id, lot.rect.x + 1.5, lot.rect.y + 1.5); run(b, 3);
  check(lot.building.hp === lot.building.maxHp - TUNE.bombDmg, 'a fireball burns an enemy building it lands on');
  check(b.homes[1].hp === keep && b.sections.map(function (x) { return x.hp; }).join() === walls, 'but not a keep or a wall');
  // score for kills
  var c = arena('good', 'evil'), dw = L.spawn(c, 1, 'darkwizard', 30.5, 18.5); dw.inciteCd = 0;
  L.spawn(c, 0, 'peasant', 36.5, 18.5).hold = true; L.spawn(c, 0, 'peasant', 37, 18.5).hold = true;
  L.bomb(c, dw.id, 36.7, 18.5); run(c, 3);
  check(c.units.filter(function (u) { return u.kind === 'peasant'; }).length === 0 && c.sides[1].kills > 0, 'the Dark Wizard throws the same fireball, and its kills count');
  // the computer uses it
  var A = require('./ai.js'), m = L.newGame('good', 'evil', { heroes: ['dragon', 'darkwizard'] }), br = [A.newBrain(0), A.newBrain(1)], thrown = 0;
  for (var k = 0; k < 600 / 0.05 && m.winner === null; k++) { L.step(m, 0.05); A.step(m, br[0], 0.05); A.step(m, br[1], 0.05); m.events.forEach(function (e) { if (e.type === 'bomb') thrown++; }); m.events.length = 0; }
  check(thrown >= 1, 'the computer throws its fireball (' + thrown + ' in a match)');
})();

/* 23. Dec 11, 5:45pm: weapons and armor in packs of three make Knights and Grave Knights. 15 of the horde at most. */
(function knights() {
  [['good', 'peasant', 'knight', 'idiot', 'mob'], ['evil', 'deadpeasant', 'graveknight', 'necromancer', 'skeleton']].forEach(function (t) {
    var s = L.newGame(t[0], t[0] === 'good' ? 'evil' : 'good');
    s.sides[0].money = 1000;
    var lot = s.lots.filter(function (l) { return l.side === 0 && l.inside; })[0];
    check(L.equipOptions(s, lot.id).length === 0, t[0] + ': nothing to buy on an empty lot');
    L.build(s, lot.id, 'shop'); run(s, 13);
    var opts = L.equipOptions(s, lot.id);
    check(opts.map(function (o) { return o.what; }).join() === 'weapon,armor' && opts[0].cost === TUNE.packCost, t[0] + ': the shop sells weapons and armor as two separate packs');
    var money = s.sides[0].money;
    check(L.equip(s, lot.id, 'weapon') === 3 && s.sides[0].money === money - TUNE.packCost, t[0] + ': one pack kits out three');
    var kn = s.units.filter(function (u) { return u.kind === t[2]; });
    check(kn.length === 3 && kn.every(function (u) { return u.weapon && !u.armor && !u.haul && u.cls === 'knight' && u.maxHp === K[t[1]].hp; }), t[0] + ': three of the horde who were not tending a plot are now ' + t[2] + 's with a weapon');
    check(L.haulerCount(s, 0) === TUNE.haulers, t[0] + ': the tenders stay at work');
    for (var i = 0; i < 6; i++) L.equip(s, lot.id, 'armor');
    var free = s.units.filter(function (u) { return u.side === 0 && !u.haul; });
    check(free.every(function (u) { return u.armor && u.kind === t[2] && u.maxHp === K[t[1]].hp + TUNE.armorHp && u.hp === u.maxHp; }), t[0] + ': armor adds health, and everyone free ends up with it');
    check(L.equipOptions(s, lot.id)[1].ok === false && L.equip(s, lot.id, 'armor') === 0, t[0] + ': no armor to sell once everyone has it');
    check(free.filter(function (u) { return u.weapon; }).length === 3, t[0] + ': a unit can hold both, and the weapon pack went to three only');
    // a weapon hits harder
    var a = arena(t[0], t[0] === 'good' ? 'evil' : 'good');
    var plain = L.spawn(a, 0, t[1], 30.5, 18.5), dummy = L.spawn(a, 1, 'barbarian', 31.3, 18.5); dummy.hp = dummy.maxHp = 100000; plain.hp = plain.maxHp = 100000;
    L.orderAttack(a, [plain.id], { k: 'unit', id: dummy.id }); run(a, 9); var d1 = 100000 - dummy.hp;
    var b = arena(t[0], t[0] === 'good' ? 'evil' : 'good');
    var armed = L.spawn(b, 0, t[2], 30.5, 18.5), dummy2 = L.spawn(b, 1, 'barbarian', 31.3, 18.5); dummy2.hp = dummy2.maxHp = 100000; armed.hp = armed.maxHp = 100000; armed.weapon = true;
    L.orderAttack(b, [armed.id], { k: 'unit', id: dummy2.id }); run(b, 9); var d2 = 100000 - dummy2.hp;
    check(Math.abs(d2 / d1 - (K[t[1]].dmg + TUNE.weaponDmg) / K[t[1]].dmg) < 0.05, t[0] + ': a weapon adds ' + TUNE.weaponDmg + ' to every hit (' + d1 + ' against ' + d2 + ')');
    // still one of the leader's
    var ld = L.spawn(s, 0, t[3], 30.5, 18.5);
    free.forEach(function (u) { u.x = ld.x + 0.3; u.y = ld.y; u.path = []; });
    check(L.incite(s, ld.id) === free.length && free.every(function (u) { return u.kind === t[4] && u.charge && u.maxHp === K[t[4]].hp + TUNE.armorHp && u.armor; }), t[0] + ': a ' + t[2] + ' can still be turned, and keeps his kit');
    // fifteen at most
    var c = L.newGame(t[0], t[0] === 'good' ? 'evil' : 'good'); c.sides[0].money = 1000;
    for (var n = 0; n < 12; n++) { L.train(c, { home: 0 }, t[1]); run(c, 4); }
    check(L.hordeCount(c, 0) === TUNE.hordeMax && L.trainList(c, { home: 0 })[0].ok === false, t[0] + ': the keep stops at 15 of the horde');
    var sh = c.lots.filter(function (l) { return l.side === 0 && l.inside; })[0]; L.build(c, sh.id, 'shop'); run(c, 13); L.equip(c, sh.id, 'weapon');
    check(L.hordeCount(c, 0) === TUNE.hordeMax && L.train(c, { home: 0 }, t[1]) === false, t[0] + ': Knights still count toward the 15');
  });
  check(TUNE.hordeMax === 15 && TUNE.packSize === 3, '15 of the horde, packs of three');
})();

/* 22. Dec 11, 5:30pm: the towers train the shooters. */
(function towerTrains() {
  var s = L.newGame('good', 'evil');
  s.sides[0].money = s.sides[1].money = 2000;
  var g = s.lots.filter(function (l) { return l.side === 0 && !l.inside; }), e = s.lots.filter(function (l) { return l.side === 1 && !l.inside; });
  L.build(s, g[0].id, 'tower'); L.build(s, g[1].id, 'army'); L.build(s, e[0].id, 'tower'); L.build(s, e[1].id, 'army');
  check(L.trainList(s, { lot: g[0].id }).length === 0, 'a tower trains nobody until it is built');
  run(s, 13);
  check(L.trainList(s, { lot: g[0].id }).map(function (o) { return o.kind; }).join() === 'elf', 'the elf tower trains Elves');
  check(L.trainList(s, { lot: e[0].id }).map(function (o) { return o.kind; }).join() === 'goblin', 'the eye tower trains Goblins');
  check(L.train(s, { lot: g[1].id }, 'elf') === false && L.train(s, { lot: e[1].id }, 'goblin') === false, 'the Tavern and the Crypt no longer train shooters');
  check(L.train(s, { lot: g[0].id }, 'barbarian') === false && L.train(s, { lot: g[0].id }, 'elf') === true && L.train(s, { lot: e[0].id }, 'goblin') === true, 'a tower trains its shooter and nothing else');
  run(s, 10);
  check(s.units.some(function (u) { return u.kind === 'elf'; }) && s.units.some(function (u) { return u.kind === 'goblin'; }), 'an Elf and a Goblin walk out of their towers');
  var z = L.spawn(s, 1, 'deadpeasant', g[0].rect.x + 1.5, g[0].rect.y + 4.5), hp = z.hp; z.hold = true;
  L.train(s, { lot: g[0].id }, 'elf'); run(s, 1.5);
  check(z.hp < hp, 'a tower still shoots while it trains');
  check(K.elf.cost === K.goblin.cost && K.elf.time === K.goblin.time, 'both shooters cost and take the same');
  var A = require('./ai.js'), c = L.newGame('good', 'evil'), brain = A.newBrain(1), saw = false;
  for (var i = 0; i < 300 / 0.05; i++) { L.step(c, 0.05); A.step(c, brain, 0.05); if (c.units.some(function (u) { return u.side === 1 && u.kind === 'goblin'; })) saw = true; }
  check(saw, 'the computer builds a tower and trains shooters from it');
})();

/* 21. Dec 11, 5:20pm: vehicles come from a Workshop or Forge, and Good's tower is an elf tower fort. */
(function workshop() {
  var s = L.newGame('good', 'evil');
  s.sides[0].money = s.sides[1].money = 2000;
  var g = s.lots.filter(function (l) { return l.side === 0; }), e = s.lots.filter(function (l) { return l.side === 1; });
  var names = L.buildOptions(s, g[0].id).map(function (o) { return o.type + ':' + o.name; }).join();
  check(names === 'plot:Crop plot,army:Tavern,shop:Workshop,tower:Elf tower', 'Good can build a Crop plot, a Tavern, a Workshop or an Elf tower (' + names + ')');
  check(L.buildOptions(s, e[0].id).map(function (o) { return o.name; }).join() === 'Boneyard,Crypt,Forge,Eye tower', 'Evil can build a Boneyard, a Crypt, a Forge or an Eye tower');
  L.build(s, g[0].id, 'army'); L.build(s, g[1].id, 'shop'); L.build(s, e[0].id, 'army'); L.build(s, e[1].id, 'shop');
  check(L.trainList(s, { lot: g[1].id }).length === 0, 'a Workshop trains nothing until it is built');
  run(s, TUNE.armyBuildTime + 0.5);
  check(L.trainList(s, { lot: g[1].id }).map(function (o) { return o.kind; }).join() === 'tank,trebuchet', 'the Workshop makes the tomato tank and the trebuchet');
  check(L.trainList(s, { lot: e[1].id }).map(function (o) { return o.kind; }).join() === 'cyclops,firebuchet', 'the Forge makes the Cyclops and the flaming trebuchet');
  check(L.train(s, { lot: g[0].id }, 'tank') === false && L.train(s, { lot: e[0].id }, 'firebuchet') === false, 'the Tavern and the Crypt no longer make artillery');
  check(L.train(s, { lot: g[1].id }, 'elf') === false && L.train(s, { lot: g[1].id }, 'tank') === true, 'and the Workshop makes nothing else');
  run(s, 20);
  check(s.units.some(function (u) { return u.kind === 'tank'; }), 'a tomato tank rolls out of the Workshop');
  check(L.SHOP.good.every(function (k, i) { return K[k].cls === 'siege' && K[L.SHOP.evil[i]].cls === 'siege' && K[k].cost === K[L.SHOP.evil[i]].cost; }), 'both shops make the same two engines');
  check(L.TOWERS.good.shot === 'arrow' && L.TOWERS.evil.shot === 'laser', 'the elf tower shoots arrows, the eye tower a laser');
  var A = require('./ai.js'), c = L.newGame('good', 'evil'), brain = A.newBrain(1), shopAt = null, engine = false;
  for (var i = 0; i < 480 / 0.05; i++) {
    L.step(c, 0.05); A.step(c, brain, 0.05);
    if (shopAt === null && c.lots.some(function (l) { return l.side === 1 && l.building && l.building.type === 'shop'; })) shopAt = c.time;
    if (c.units.some(function (u) { return u.side === 1 && K[u.kind].cls === 'siege'; })) engine = true;
  }
  check(shopAt !== null && shopAt >= A.PLAN.workshopAt && engine, 'the computer builds a Forge and gets an engine out of it');
})();

/* 20. Dec 11, 5pm: a bigger army, the charge over and under the walls, healers, the second pair of heroes, pirates. */
(function fivePm() {
  check(TUNE.maxUnits === undefined, 'there is no overall army limit any more: buildings set the limit');
  // the charge
  var s = arena('good', 'evil');
  var idiot = L.spawn(s, 0, 'idiot', 12.5, 27.5), mob = [];
  for (var i = 0; i < 6; i++) mob.push(L.spawn(s, 0, 'peasant', 13 + i * 0.3, 27.5));
  check(L.incite(s, idiot.id) === 6 && mob.every(function (u) { return u.charge && u.kind === 'mob'; }), 'the incited mob is on the charge');
  var before = mob.map(function (u) { return u.x; });
  check(L.orderMove(s, mob.map(function (u) { return u.id; }), 5, 25) === 0, 'the mob takes no marching orders');
  check(L.orderAttack(s, [mob[0].id], { k: 'home', id: 1 }).length === 1 && L.orderHaul(s, [mob[0].id]).length === 1, 'nor any other order');
  var crossed = false, foeWalls = true;
  run(s, 60, function () {
    mob.forEach(function (u) { var c = Math.floor(u.y) * C + Math.floor(u.x); if (u.hp > 0 && MAP.owner[c] === 1 && MAP.terrain[c] === T.YARD) crossed = true; });
    if (s.sections.some(function (x) { return x.side === 1 && x.broken; })) foeWalls = false;
  });
  check(crossed && foeWalls, 'they get inside the enemy fort with every wall still standing');
  check(s.homes[1].hp < s.homes[1].maxHp, 'and those who get there hit the keep');
  check(s.sections.every(function (x) { return x.hp === x.maxHp; }), 'they do not hurt the walls on the way');
  // they fight back when an enemy closes with them (Dec 12), and carry on afterwards
  var f = arena('good', 'evil');
  var id2 = L.spawn(f, 0, 'idiot', 24.5, 20.5), m2 = L.spawn(f, 0, 'peasant', 25, 20.5), z = L.spawn(f, 1, 'deadpeasant', 30.5, 17.5);
  L.incite(f, id2.id); run(f, 4);
  check(z.hp < z.maxHp && m2.hp < m2.maxHp, 'the mob swings back at an enemy who attacks it');
  var far = arena('good', 'evil');
  var id3 = L.spawn(far, 0, 'idiot', 24.5, 20.5), m3 = L.spawn(far, 0, 'peasant', 25, 20.5), elf = L.spawn(far, 1, 'goblin', 27.5, 26.5); elf.hold = true;
  L.incite(far, id3.id); var x0 = m3.x; run(far, 4);
  check(m3.x > x0 + 4 && elf.hp === elf.maxHp, 'but does not leave its line to chase one who is not in its face');
  z.hp = 0; run(f, 6);
  check(m2.hp <= 0 || m2.x > 27, 'and carries on to the keep once the enemy is dead');
  // Evil's is the same thing
  var e = arena('evil', 'good');
  var nec = L.spawn(e, 0, 'necromancer', 12.5, 27.5), sk = L.spawn(e, 0, 'deadpeasant', 13, 27.5);
  L.incite(e, nec.id); run(e, 60);
  check(sk.charge && e.homes[1].hp < e.homes[1].maxHp, 'black skeletons burrow under and reach the keep too');

  // healers
  ['hp', 'dmg', 'cd', 'range', 'speed', 'cost', 'time'].forEach(function (k) { check(K.pixie[k] === K.redmage[k], 'Pixie and Red Mage have the same ' + k); });
  check(K.pixie.dmg === 2 * K.peasant.dmg && K.pixie.cd === 2 * K.elf.cd && K.pixie.range < K.elf.range, 'a healer hits like two Peasants, half as often as an Elf, at shorter range');
  check(TUNE.healRadius < TUNE.heroPowerRadius / 2, "the healer's reach is much smaller than the Wizard's");
  var h = arena('good', 'evil');
  var px = L.spawn(h, 0, 'pixie', 30.5, 18.5), near = L.spawn(h, 0, 'barbarian', 31.2, 18.5), far = L.spawn(h, 0, 'barbarian', 35.5, 18.5), px2 = L.spawn(h, 0, 'pixie', 31.6, 18.5);
  near.hp = 100; far.hp = 100; px.hp = 30; px2.hp = 60; px.dest = px2.dest = null;
  run(h, 5);
  check(Math.abs(near.hp - (100 + TUNE.healRate * 5)) < 0.5, 'a healer steadily mends a unit beside it, and two healers do not add up (' + near.hp.toFixed(1) + ')');
  check(far.hp === 100, 'but not one out of reach');
  check(px.hp > 30, 'healers mend each other');
  run(h, 60);
  check(near.hp === near.maxHp, 'healing stops at full health');
  var hz = L.spawn(h, 1, 'deadpeasant', 32.5, 18.5); run(h, 6);
  check(hz.hp <= 0 || hz.hp < hz.maxHp, 'a healer throws sparks at an enemy in reach');

  // the second pair of heroes
  check(K.wizard.hp === K.ratking.hp && K.demigod.hp === 2 * K.wizard.hp && K.undead.hp === K.demigod.hp, 'Demi God and Undead Barbarian have twice the health of the other heroes');
  ['demigod', 'undead', 'wizard', 'ratking'].forEach(function (k) { check(K[k].dmg === 40 && K[k].range < 2 && K[k].cleave > 0 && !K[k].shot, k + ' hits hard up close and has nothing at range'); });
  var g = L.newGame('good', 'evil', { heroes: ['wizard', 'ratking'] });
  check(g.sides[0].hero === 'wizard' && g.sides[1].hero === 'ratking', 'each side gets the hero it picked');
  check(L.newGame('good', 'evil', { heroes: ['ratking', 'wizard'] }).sides[0].hero === 'demigod', "a side cannot pick the other team's hero");
  g.time = TUNE.heroAt; g.sides[0].money = g.sides[1].money = 500;
  check(L.trainList(g, { home: 0 })[1].kind === 'wizard' && L.train(g, { home: 0 }, 'demigod') === false && L.train(g, { home: 0 }, 'wizard') === true, 'the keep trains the picked hero and no other');
  var a = arena('good', 'evil');
  var wiz = L.spawn(a, 0, 'wizard', 30.5, 18.5), hurt = L.spawn(a, 0, 'elf', 32.5, 18.5), fine = L.spawn(a, 0, 'elf', 29.5, 18.5), away = L.spawn(a, 0, 'elf', 40.5, 18.5);
  hurt.hp = 5; away.hp = 5; wiz.hp = wiz.maxHp - 50;
  check(L.power(a, wiz.id) === 2, 'the Wizard heals everyone hurt near him, himself included');
  check(hurt.hp === 5 + TUNE.heroPowerAmount && wiz.hp === wiz.maxHp && away.hp === 5 && fine.hp === fine.maxHp, 'by a set amount, never past full, and nobody out of reach');
  check(L.power(a, wiz.id) === 0, 'then he has to wait');
  run(a, TUNE.heroPowerCooldown + 0.5); hurt.hp = 5;
  check(L.power(a, wiz.id) === 1, 'and can do it again');
  var r = arena('good', 'evil');
  var rat = L.spawn(r, 1, 'ratking', 30.5, 18.5), p1 = L.spawn(r, 0, 'peasant', 31.5, 18.5), b1 = L.spawn(r, 0, 'barbarian', 32.5, 19.5), b2 = L.spawn(r, 0, 'barbarian', 40.5, 18.5), own = L.spawn(r, 1, 'deadpeasant', 30.5, 19.5);
  check(L.power(r, rat.id) === 2, 'the Rat King hits every enemy near him');
  check(p1.hp <= 0 && b1.hp === K.barbarian.hp - TUNE.heroPowerAmount && b2.hp === K.barbarian.hp && own.hp === own.maxHp, 'for a set amount, and not his own side or anyone out of reach');
  check(L.power(r, own.id) === 0 && L.power(r, b1.id) === 0, 'nobody else has a move like that');
  check(L.reachOf('wizard') === TUNE.heroPowerRadius && L.reachOf('idiot') === TUNE.inciteRadius && L.reachOf('pixie') === TUNE.healRadius && L.reachOf('elf') === 0, 'the ring drawn for a selected unit matches its reach');

  // pirates
  check(L.newGame('good', 'evil').pirates === null, 'no pirates unless the match asks for them');
  var come = 0, both = 0, one = 0, none = 0;
  for (var sd = 1; sd <= 600; sd++) {
    var q = L.newGame('good', 'evil', { pirates: 'on', seed: sd });
    if (!q.pirates) continue;
    come++;
    var n = (q.pirates.victims[0] ? 1 : 0) + (q.pirates.victims[1] ? 1 : 0);
    if (n === 2) both++; else if (n === 1) one++; else none++;
    check(q.pirates.arrive >= TUNE.pirateFrom && q.pirates.gone < TUNE.pirateCycle, 'the first visit comes and goes inside the first ten minutes, and not too early');
  }
  check(come === 600, 'with pirates on, they come in every match');
  check(both > 100 && one > 250 && none > 100, 'they pick on one fort, both or neither (' + one + ', ' + both + ', ' + none + ' of 600)');
  function visit(seed) {
    var w = L.newGame('good', 'evil', { pirates: 'on', seed: seed }), first = w.pirates, log = { balls: 0, plunder: [0, 0], units0: w.units.length, first: first };
    w.sides[0].money = w.sides[1].money = 300;
    while (w.time < first.gone - 0.1 && w.winner === null) {
      L.step(w, 0.05);
      w.events.forEach(function (ev) { if (ev.type === 'cannon') log.balls++; if (ev.type === 'plunder') { log.plunder[ev.side] += ev.amount; check(ev.amount >= 0 && ev.amount <= TUNE.plunderMax, 'a plunder takes no more than the most it can'); } });
      w.events.length = 0;
      check(w.sides[0].money >= 0 && w.sides[1].money >= 0, 'plunder never leaves a fort owing money');
      var ship = L.pirateShip(w);
      check(!!ship === (w.time >= first.arrive && w.time < first.gone), 'the ship is in the bay exactly while the pirates are here');
    }
    log.w = w; return log;
  }
  var sawNone = false, sawOne = false, sawBall = false, sawPlunder = false;
  for (var v = 1; v <= 40; v++) {
    var lg = visit(v), w = lg.w, vic = lg.first.victims;
    check(lg.balls + (lg.plunder[0] + lg.plunder[1] > 0 ? 1 : 0) > 0, 'a visit always brings some mischief');
    check(w.homes[0].hp === w.homes[0].maxHp && w.homes[1].hp === w.homes[1].maxHp && w.gardens[0].hp === w.gardens[0].maxHp, 'pirates never hurt a keep or a plot');
    check(w.sides[0].kills === 0 && w.sides[1].kills === 0, 'nobody scores for what the pirates destroy');
    [0, 1].forEach(function (k) {
      var wallsHurt = w.sections.some(function (x) { return x.side === k && x.hp < x.maxHp; }), lost = w.units.filter(function (u) { return u.side === k; }).length < 10;
      if (!vic[k]) check(!wallsHurt && !lost && lg.plunder[k] === 0 && w.sides[k].plundered === 0, 'a fort the pirates are not picking on is left alone');
      else { if (wallsHurt || lost) sawBall = true; if (lg.plunder[k] > 0) sawPlunder = true; }
    });
    if (!vic[0] && !vic[1]) sawNone = true; else sawOne = true;
  }
  check(sawNone && sawOne && sawBall && sawPlunder, 'across many visits: cannonballs land, coins go missing, and sometimes they only scare you');
  // they come back: one visit in every ten minutes, each with its own roll
  var long = L.newGame('good', 'evil', { pirates: 'on', seed: 11 }), seen = [], cur = long.pirates, kinds = {};
  while (long.time < 3605) { L.step(long, 0.05); long.events.length = 0; if (long.pirates !== cur) { seen.push(cur); cur = long.pirates; } }
  check(seen.length === 6, 'six visits in an hour (' + seen.length + ')');
  check(seen.every(function (p, i) { return p.arrive >= i * TUNE.pirateCycle && p.gone < (i + 1) * TUNE.pirateCycle; }), 'one in each ten minutes, come and gone inside it');
  var gaps = seen.map(function (p, i) { return Math.round(p.arrive - i * TUNE.pirateCycle); });
  check(gaps.some(function (g) { return g !== gaps[0]; }), 'at a different moment each time (' + gaps.join(', ') + ' seconds in)');
  for (var sd2 = 1; sd2 <= 60; sd2++) { var lp = L.newGame('good', 'evil', { pirates: 'on', seed: sd2 }); lp.time = lp.pirates.gone; L.step(lp, 0.05); kinds[(lp.pirates.victims[0] ? 'L' : '') + (lp.pirates.victims[1] ? 'R' : '')] = 1; check(lp.pirates.k === 1, 'the next visit is planned as the ship leaves'); }
  check(Object.keys(kinds).length === 4, 'later visits also pick on neither, either one or both');
  var x1 = visit(5).w, x2 = visit(5).w;
  check(JSON.stringify([x1.sides[0].money, x1.sections.map(function (x) { return x.hp; })]) === JSON.stringify([x2.sides[0].money, x2.sections.map(function (x) { return x.hp; })]), 'the same seed gives the same visit');
})();

/* Day and night (Dec 12): three minutes of each. Skeletons quick by night and slow by day, Peasants the other way.
   Trolls hit harder by night, Barbarians by day. Nothing else changes. */
(function dayAndNight() {
  var off = L.newGame('good', 'evil'), on = L.newGame('good', 'evil', { dayNight: true });
  function at(s, t) { s.time = t; return s; }
  check(!L.isNight(at(off, 200)), 'with day and night off it is never night');
  check(!L.isNight(at(on, 0)) && !L.isNight(at(on, 179.9)), 'a match starts in the day, and stays there for three minutes');
  check(L.isNight(at(on, 180)) && L.isNight(at(on, 359.9)), 'then three minutes of night');
  check(!L.isNight(at(on, 360)) && L.isNight(at(on, 540)), 'and round again');
  function u(kind) { return { kind: kind, weapon: false }; }
  var foe = { cls: 'bruiser', structure: false };
  [['peasant', 'day'], ['knight', 'day'], ['deadpeasant', 'night'], ['graveknight', 'night']].forEach(function (p) {
    var base = K[p[0]].speed, d = L.speedOf(at(on, 10), u(p[0])), n = L.speedOf(at(on, 190), u(p[0]));
    var fast = p[1] === 'day' ? d : n, slow = p[1] === 'day' ? n : d;
    check(Math.abs(fast - base * TUNE.dayFast) < 1e-9 && Math.abs(slow - base * TUNE.daySlow) < 1e-9, p[0] + ' is quick by ' + p[1] + ' and slow in the other half');
    check(L.speedOf(at(off, 10), u(p[0])) === base && L.speedOf(at(off, 190), u(p[0])) === base, p[0] + ' keeps its usual speed with day and night off');
  });
  check(Math.abs(L.speedOf(at(on, 10), u('peasant')) - L.speedOf(at(on, 190), u('deadpeasant'))) < 1e-9 && Math.abs(L.speedOf(at(on, 190), u('peasant')) - L.speedOf(at(on, 10), u('deadpeasant'))) < 1e-9, 'the Peasant by day is the Skeleton by night, and the other way round');
  ['mob', 'skeleton', 'elf', 'goblin', 'barbarian', 'troll', 'idiot', 'trebuchet', 'demigod', 'undead'].forEach(function (k) {
    check(L.speedOf(at(on, 10), u(k)) === K[k].speed && L.speedOf(at(on, 190), u(k)) === K[k].speed, k + ' walks the same day and night');
  });
  [['barbarian', 'day'], ['troll', 'night']].forEach(function (p) {
    var d = L.damageFor(u(p[0]), foe, at(on, 10)), n = L.damageFor(u(p[0]), foe, at(on, 190)), plain = L.damageFor(u(p[0]), foe, at(off, 10));
    var strong = p[1] === 'day' ? d : n, usual = p[1] === 'day' ? n : d;
    check(Math.abs(strong - plain * TUNE.dayHit) < 1e-9 && usual === plain, p[0] + ' hits harder by ' + p[1] + ' and as usual in the other half');
  });
  check(Math.abs(L.damageFor(u('barbarian'), foe, at(on, 10)) - L.damageFor(u('troll'), foe, at(on, 190))) < 1e-9, 'the Barbarian by day hits like the Troll by night');
  ['peasant', 'deadpeasant', 'elf', 'goblin', 'demigod', 'undead', 'tank'].forEach(function (k) {
    check(L.damageFor(u(k), foe, at(on, 10)) === L.damageFor(u(k), foe, at(on, 190)), k + ' hits the same day and night');
  });
  // on the field: a Skeleton covers more ground in a minute of night than in a minute of day
  function walk(kind, team, t0) {
    var s = L.newGame(team, team, { dayNight: true }); s.units.length = 0; s.time = t0;
    var w = L.spawn(s, 0, kind, 20, 18); L.orderMove(s, [w.id], 44, 18, true);
    run(s, 8); return w.x - 20;
  }
  check(walk('deadpeasant', 'evil', 190) > walk('deadpeasant', 'evil', 10) * 1.4, 'a Skeleton gets further by night than by day');
  check(walk('peasant', 'good', 10) > walk('peasant', 'good', 190) * 1.4, 'a Peasant gets further by day than by night');
  // a mirror match is still even: both forts feel the same day and night
  var m = L.newGame('evil', 'evil', { dayNight: true });
  run(m, 200);
  var a = m.units.filter(function (x) { return x.side === 0; }), b = m.units.filter(function (x) { return x.side === 1; });
  check(a.length === b.length && a.every(function (x, i) { return Math.abs(x.x - (C - b[i].x)) < 1e-6 && Math.abs(x.y - (R - b[i].y)) < 1e-6; }), 'a mirror match stays mirrored through nightfall');
  // two computers running the same match stay in step
  var p1 = L.newGame('good', 'evil', { dayNight: true, seed: 5 }), p2 = L.newGame('good', 'evil', { dayNight: true, seed: 5 });
  [p1, p2].forEach(function (s) { L.exec(s, 0, ['order', [s.units.filter(function (x) { return x.side === 0 && !x.haul; }).map(function (x) { return x.id; }), null, null, null, 40, 14, false]]); run(s, 200); });
  check(L.hash(p1) === L.hash(p2), 'the same match with day and night on gives the same fingerprint twice');
  var back = L.load(L.save(p1));
  check(back.dayNight === true, 'day and night survives being sent to the other computer');
})();

/* Lining things up (Dec 12): order what you cannot afford yet and it is bought, in order, when the money comes in. */
(function liningUp() {
  function lotOf(s, side) { return s.lots.filter(function (l) { return l.side === side && !l.building; })[0].id; }
  var s = L.newGame('good', 'evil'), sd = s.sides[0], lot = lotOf(s, 0);
  sd.money = 30;
  L.exec(s, 0, ['build', [lot, 'army']]);
  check(!s.lots[lot].building && sd.wishes.length === 1 && sd.money === 30, 'a building you cannot afford waits in line and costs nothing yet');
  L.exec(s, 0, ['build', [lot, 'tower']]);
  check(sd.wishes.length === 1 && sd.wishes[0].type === 'tower', 'a second choice for the same lot replaces the first');
  L.exec(s, 0, ['build', [lot, 'army']]);
  L.exec(s, 0, ['train', [{ home: 0 }, 'peasant']]);
  check(sd.wishes.length === 1 && s.homes[0].queue.length === 1 && sd.money === 15, 'what you can afford is still bought at once');
  sd.money = 0;
  L.exec(s, 0, ['train', [{ home: 0 }, 'peasant']]);
  check(sd.wishes.length === 2 && s.homes[0].queue.length === 1, 'a unit you cannot afford waits behind the building');
  sd.money = 40; run(s, 0.05);
  check(sd.wishes.length === 2 && !s.lots[lot].building && s.homes[0].queue.length === 1, 'the line is served in order: the money saves up for the first, and the cheaper thing behind it waits');
  sd.money = 80; run(s, 0.05);
  check(!!s.lots[lot].building && s.lots[lot].building.type === 'army' && sd.wishes.length === 1 && sd.money < 15, 'when the money is there the first in line is bought');
  sd.money = 15; run(s, 0.05);
  check(sd.wishes.length === 0 && s.homes[0].queue.length === 2, 'and then the next');
  // only money can be waited for
  var e = L.newGame('good', 'evil'); e.sides[0].money = 500;
  L.exec(e, 0, ['train', [{ home: 0 }, e.sides[0].hero]]);
  check(e.sides[0].wishes.length === 0, 'a hero before 4:00 does not go in line: that is not a matter of money');
  for (var k = 0; k < 6; k++) L.exec(e, 0, ['train', [{ home: 0 }, 'peasant']]);
  check(e.sides[0].wishes.length === 0, 'nor does a unit past the horde limit or a full training queue');
  // not yours
  var o = L.newGame('good', 'evil'); o.sides[1].money = 0;
  L.exec(o, 0, ['build', [lotOf(o, 1), 'army']]); L.exec(o, 0, ['train', [{ home: 1 }, 'deadpeasant']]);
  check(o.sides[1].wishes.length === 0 && o.sides[0].wishes.length === 0, 'you cannot line things up for the other fort');
  L.exec(o, 1, ['train', [{ home: 1 }, 'deadpeasant']]);
  L.exec(o, 0, ['unwish', [1, 0]]);
  check(o.sides[1].wishes.length === 1, 'or cancel what they lined up');
  L.exec(o, 1, ['unwish', [1, 0]]);
  check(o.sides[1].wishes.length === 0, 'you can cancel your own');
  // the limit, and things that stop making sense
  var m = L.newGame('good', 'evil'); m.sides[0].money = 0;
  for (k = 0; k < 12; k++) L.exec(m, 0, ['train', [{ home: 0 }, 'peasant']]);
  check(m.sides[0].wishes.length === TUNE.wishMax, 'at most ' + TUNE.wishMax + ' things in line');
  var d = L.newGame('good', 'evil'), dl = lotOf(d, 0); d.sides[0].money = 200;
  L.build(d, dl, 'army'); d.lots[dl].building.done = true; d.lots[dl].building.progress = 1; d.sides[0].money = 0;
  L.exec(d, 0, ['train', [{ lot: dl }, 'barbarian']]);
  L.exec(d, 0, ['train', [{ home: 0 }, 'peasant']]);
  check(d.sides[0].wishes.length === 2, 'a Barbarian waits at the Tavern');
  L.tearDown(d, dl); d.sides[0].money = 15; run(d, 0.05);
  check(d.sides[0].wishes.length === 0 && d.homes[0].queue.length === 1, 'when its building is gone a wish drops out, and the next in line goes ahead');
  // held up by something other than money: the next goes ahead
  var q = L.newGame('good', 'evil'), ql = lotOf(q, 0); q.sides[0].money = 0;
  L.exec(q, 0, ['train', [{ home: 0 }, 'peasant']]);
  L.exec(q, 0, ['build', [ql, 'army']]);
  q.homes[0].queue.push({ kind: 'peasant', timer: 99 }, { kind: 'peasant', timer: 99 }, { kind: 'peasant', timer: 99 });
  q.sides[0].money = 80; run(q, 0.05);
  check(!!q.lots[ql].building && q.sides[0].wishes.length === 1, 'a wish held up by a full training queue does not hold up the building behind it');
  // weapons and armor
  var w = L.newGame('good', 'evil'), wl = lotOf(w, 0); w.sides[0].money = 200;
  L.build(w, wl, 'shop'); w.lots[wl].building.done = true; w.sides[0].money = 10;
  L.exec(w, 0, ['equip', [wl, 'weapon']]);
  check(w.sides[0].wishes.length === 1, 'a pack of weapons can wait in line');
  w.sides[0].money = 45; run(w, 0.05);
  check(w.sides[0].wishes.length === 0 && w.units.filter(function (u) { return u.weapon; }).length === 3, 'and is handed out when the money comes');
  // two computers stay in step
  function play() {
    var g = L.newGame('good', 'evil', { seed: 9 }), gl = lotOf(g, 0);
    L.exec(g, 0, ['build', [gl, 'army']]); L.exec(g, 0, ['build', [lotOf(g, 0), 'tower']]); L.exec(g, 0, ['build', [gl, 'shop']]);
    for (var z = 0; z < 4; z++) L.exec(g, 0, ['train', [{ home: 0 }, 'peasant']]);
    run(g, 90); return g;
  }
  var g1 = play(), g2 = play();
  check(L.hash(g1) === L.hash(g2) && g1.lots.filter(function (l) { return l.side === 0 && l.building; }).length >= 2, 'the same lined-up orders play out the same way twice');
  var back = L.load(L.save(q));
  check(back.sides[0].wishes.length === 1, 'the line survives being sent to the other computer');
})();

/* Room and plots (Dec 12): each building supports so many of its units, and you can build plots of your own. */
(function roomAndPlots() {
  function free(s, side) { return s.lots.filter(function (l) { return l.side === side && !l.building; }); }
  function put(s, side, type) { var l = free(s, side)[0]; s.sides[side].money += 500; L.build(s, l.id, type); l.building.done = true; l.building.progress = 1; return l.id; }
  var s = L.newGame('good', 'evil'); s.sides[0].money = 100000;
  var t1 = put(s, 0, 'army');
  for (var i = 0; i < 12; i++) { L.train(s, { lot: t1 }, i % 2 ? 'barbarian' : 'pixie'); run(s, 12); }
  var mine = function (kinds) { return s.units.filter(function (u) { return u.side === 0 && kinds.indexOf(u.kind) >= 0; }).length; };
  check(mine(['barbarian', 'pixie', 'idiot', 'blacksmith']) === TUNE.armyRoom, 'one Tavern supports ' + TUNE.armyRoom + ' of its units in any mix');
  var opt = L.trainList(s, { lot: t1 })[1];
  check(!opt.ok && /^Full: 4 of 4/.test(opt.why) && /another Tavern/.test(opt.why), 'and says it is full: ' + opt.why);
  check(L.houseRoom(s, 0, 'army').have === 4 && L.houseRoom(s, 0, 'army').room === 4, 'the count is 4 of 4');
  var t2 = put(s, 0, 'army');
  check(L.trainList(s, { lot: t1 })[1].ok && L.trainList(s, { lot: t2 })[1].ok, 'a second Tavern makes room, at either Tavern');
  for (i = 0; i < 12; i++) { L.train(s, { lot: t2 }, 'barbarian'); run(s, 12); }
  check(mine(['barbarian', 'pixie', 'idiot', 'blacksmith']) === 2 * TUNE.armyRoom, 'two Taverns support twice as many');
  check(L.trainList(s, { home: 0 })[0].ok === false && /at most/.test(L.trainList(s, { home: 0 })[0].why) || s.units.filter(function (u) { return u.side === 0 && u.kind === 'peasant'; }).length < TUNE.hordeMax, 'the horde keeps its own limit');
  // a building half way up gives no room yet, and units in training take room
  var h = L.newGame('good', 'evil'); h.sides[0].money = 100000;
  var hl = free(h, 0)[0].id; L.build(h, hl, 'army');
  check(L.houseRoom(h, 0, 'army').room === 0, 'a Tavern still going up supports nobody yet');
  h.lots[hl].building.done = true;
  L.train(h, { lot: hl }, 'barbarian'); L.train(h, { lot: hl }, 'barbarian'); L.train(h, { lot: hl }, 'barbarian');
  check(L.houseRoom(h, 0, 'army').have === 3, 'units in training take up room');
  // lose a building: nobody is lost, nothing more trains
  var before = mine(['barbarian', 'pixie', 'idiot', 'blacksmith']);
  L.tearDown(s, t2);
  check(mine(['barbarian', 'pixie', 'idiot', 'blacksmith']) === before, 'losing a Tavern loses nobody');
  check(!L.trainList(s, { lot: t1 })[1].ok && /^Full: 8 of 4/.test(L.trainList(s, { lot: t1 })[1].why), 'but nothing more trains until there is room again');
  // workshops and towers
  var w = L.newGame('evil', 'good'); w.sides[0].money = 100000;
  var f1 = put(w, 0, 'shop'), tw = put(w, 0, 'tower');
  for (i = 0; i < 8; i++) { L.train(w, { lot: f1 }, 'cyclops'); L.train(w, { lot: tw }, 'goblin'); run(w, 16); }
  check(w.units.filter(function (u) { return u.side === 0 && (u.kind === 'cyclops' || u.kind === 'firebuchet'); }).length === TUNE.shopRoom, 'one Forge supports ' + TUNE.shopRoom + ' engines');
  check(w.units.filter(function (u) { return u.side === 0 && u.kind === 'goblin'; }).length === TUNE.towerRoom, 'one tower supports ' + TUNE.towerRoom + ' shooters');
  check(L.houseRoom(w, 0, 'army').have === 0, 'engines and shooters do not take room at the Crypt');
  // equal sides
  check(L.houseRoom(L.newGame('good', 'evil'), 0, 'army').room === L.houseRoom(L.newGame('good', 'evil'), 1, 'army').room, 'the same room for both teams');

  // plots you build
  var p = L.newGame('good', 'evil'), pl = free(p, 0)[0].id, base = L.incomeShare(p, 0);
  check(L.buildOptions(p, pl)[0].type === 'plot' && L.buildOptions(p, pl)[0].name === 'Crop plot' && L.buildOptions(p, free(p, 1)[0].id)[0].name === 'Boneyard', 'Good can build a Crop plot and Evil a Boneyard');
  check(L.build(p, pl, 'plot') === true && p.sides[0].money === TUNE.startMoney - TUNE.plotCost, 'a plot costs ' + TUNE.plotCost);
  var spare = p.units.filter(function (u) { return u.side === 0 && !u.haul; })[0];
  check(L.orderHaul(p, [spare.id], 'lot' + pl).length === 1, 'nobody can tend it while it is going up');
  run(p, TUNE.plotBuildTime + 0.5);
  check(p.lots[pl].building.done && L.incomeShare(p, 0) === base, 'built, and it pays nothing with nobody on it');
  check(L.trainList(p, { lot: pl }).length === 0, 'a plot trains nobody');
  check(L.orderHaul(p, [spare.id], 'lot' + pl).length === 0 && spare.haul && spare.plot === 'lot' + pl, 'one of the horde can be sent to tend it');
  run(p, 20);
  check(spare.hstate === 1 && Math.abs(L.incomeShare(p, 0) - base - TUNE.openShare) < 1e-9, 'tended, it adds a quarter of full income, like an open plot');
  var second = p.units.filter(function (u) { return u.side === 0 && !u.haul; })[0];
  L.orderHaul(p, [second.id], 'lot' + pl);
  check(second.plot !== 'lot' + pl, 'one tender to a plot');
  var foe = p.units.filter(function (u) { return u.side === 1 && !u.haul; })[0];
  check(L.orderHaul(p, [foe.id], 'lot' + pl).length === 1 || foe.plot !== 'lot' + pl, 'the other fort cannot tend your plot');
  check(L.findPath(p, 0, 9, 25, p.lots[pl].rect.x + 1.5, p.lots[pl].rect.y + 1.5) !== null, 'a plot can be walked on, like the ones at home');
  p.lots[pl].building.hp = 1; L.exec(p, null, ['order', [[foe.id], null, null, { k: 'lot', id: pl }, 0, 0, false]]);
  L.tearDown(p, pl); run(p, 0.2);
  check(!spare.haul && Math.abs(L.incomeShare(p, 0) - base) < 1e-9, 'when the plot is gone its tender is freed and the extra income stops');
  // a hand with no plot named goes to the two at home first, then to one you built
  var q = L.newGame('good', 'evil'), ql = put(q, 0, 'plot');
  var hands = q.units.filter(function (u) { return u.side === 0 && !u.haul; });
  L.orderHaul(q, [hands[0].id]);
  check(hands[0].plot === 'lot' + ql, 'with both home plots staffed, a spare hand takes the plot you built');
  // the computer builds one and staffs it
  var A = require('./ai.js'), g = L.newGame('good', 'evil'), br = A.newBrain(1), seen = false;
  for (i = 0; i < 400 * 20 && g.winner === null; i++) { L.step(g, 0.05); A.step(g, br, 0.05); if (i % 40 === 0 && g.lots.some(function (l) { return l.side === 1 && L.builtPlot(g, l.id, 1) && L.tenderOf(g, 1, 'lot' + l.id); })) seen = true; }
  check(seen, 'the computer builds a plot of its own and puts a hand on it');
})();


/* 30. Creatures and the plague (Dec 12). */
(function creatures() {
  // Evil's horde is skeletons now, and they still quicken at night
  check(K.deadpeasant.name === 'Skeleton' && L.TEAMS.evil.basic === 'deadpeasant', "Evil's horde is the Skeleton");
  check(K.necromancer.into === 'skeleton' && K.skeleton.name === 'Black skeleton', 'the Necromancer still raises black skeletons');
  check(L.DAY_SPEED.deadpeasant === 'night', 'Skeletons keep the night speed');

  // the plague: drains, never kills, spreads by touch on the same side, cured by any healing
  var s = arena('good', 'evil');
  var a = L.spawn(s, 0, 'peasant', 30.5, 18.5), b = L.spawn(s, 0, 'barbarian', 31.0, 18.5), far = L.spawn(s, 0, 'peasant', 40.5, 18.5);
  var foe = L.spawn(s, 1, 'deadpeasant', 30.5, 19.0), eng = L.spawn(s, 0, 'tank', 30.5, 18.0);
  [a, b, far, foe, eng].forEach(function (u) { u.hold = true; u.stance = 'hold'; });
  foe.hp = 0; run(s, 0.1);
  check(L.infect(s, a) && a.sick, 'a Peasant can catch the plague');
  check(!L.infect(s, L.spawn(s, 1, 'deadpeasant', 50.5, 30.5)) && !L.infect(s, L.spawn(s, 1, 'graveknight', 50.5, 31.5)) && !L.infect(s, L.spawn(s, 1, 'skeleton', 51.5, 31.5)), 'the dead cannot catch it');
  check(!L.canCatch(eng), 'nor can an engine');
  run(s, 1);
  check(b.sick, 'it passes to anyone on its side who touches the sick');
  check(!far.sick && !eng.sick, 'but not to someone far off, or an engine');
  var hp0 = b.hp; run(s, 2);
  check(b.hp < hp0, 'the sick lose health');
  a.hp = 2; run(s, 10);
  check(a.hp === 1, 'but the plague never takes the last point');
  var pix = L.spawn(s, 0, 'pixie', a.x, a.y - 0.5); pix.stance = 'hold';
  run(s, 0.2);
  check(!a.sick, 'any healing cures it');
  // the Wizard's heal cures too, even someone at full health
  var w = arena('good', 'evil'), wiz = L.spawn(w, 0, 'wizard', 30.5, 18.5), pz = L.spawn(w, 0, 'peasant', 32.5, 18.5);
  L.infect(w, pz); pz.hp = pz.maxHp;
  check(L.powerTargets(w, wiz) === 1 && L.power(w, wiz.id) === 1 && !pz.sick, "the White Wizard's heal cures the sick");

  // the rat: comes ashore, creeps to a keep, plagues that fort's army. Shots miss it, swords do not.
  var r = L.newGame('good', 'evil', { creatures: true, pirates: 'on' });
  r.pirates = { k: 0, arrive: 0, anchor: 0, leave: 999, gone: 1000, victims: [true, false], next: 999, seen: true, left: false, ratRolled: true };
  L.ratAshore(r, r.pirates);
  var rat = r.critters[0];
  check(rat && rat.type === 'rat' && rat.side === 0, 'a rat comes ashore and heads for the fort the pirates picked on');
  var t0 = 0; while (r.critters.length && t0 < 400) { L.step(r, 0.05); t0 += 0.05; }
  check(!r.critters.length && L.sickCount(r, 0) > 0, 'left alone, it gets into the castle and the army there catches the plague');
  check(L.sickCount(r, 1) === 0, 'the other fort is fine');
  var r2 = arena('good', 'evil'), rt = L.critter(r2, 'rat', 30.5, 18.5, TUNE.ratHp); rt.side = 0;
  var elf = L.spawn(r2, 0, 'elf', 33.5, 18.5); elf.stance = 'hold';
  for (var i = 0; i < 20; i++) { rt.x = 30.5; rt.y = 18.5; rt.path = []; L.step(r2, 0.05); }
  check(r2.critters.length === 1 && rt.hp === TUNE.ratHp, 'arrows miss the rat');
  var club = L.spawn(r2, 0, 'barbarian', 30.9, 18.5); club.stance = 'hold';
  for (i = 0; i < 200 && r2.critters.length; i++) { rt.x = 30.5; rt.y = 18.5; rt.path = []; L.step(r2, 0.05); }
  check(r2.critters.length === 0, 'a Barbarian kills it');

  // the wandering zombie: goes for Peasants, infects them, ignores skeletons, can be killed
  var z = arena('good', 'evil'), zp = L.spawn(z, 0, 'peasant', 34.5, 18.5), zs = L.spawn(z, 1, 'deadpeasant', 31.5, 18.5);
  zp.stance = 'hold'; zs.stance = 'hold';
  var zm = L.critter(z, 'zombie', 30.5, 18.5, TUNE.zombieHp);
  run(z, 8);
  check(zp.sick, 'the zombie hunts down a Peasant and infects it');
  check(!zs.sick, 'it leaves the Skeletons alone');
  var z2 = arena('good', 'evil'), zz = L.critter(z2, 'zombie', 30.5, 18.5, TUNE.zombieHp);
  [0, 1, 2].forEach(function (k) { var bb = L.spawn(z2, 0, 'barbarian', 31 + k * 0.2, 18.6); bb.stance = 'hold'; });
  for (var zi = 0; zi < 400 && z2.critters.length; zi++) { zz.x = 30.5; zz.y = 18.5; zz.path = []; L.step(z2, 0.05); }
  check(z2.critters.length === 0, 'Barbarians can kill a zombie');
  var z3 = arena('good', 'evil'), zl = L.critter(z3, 'zombie', 30.5, 18.5, TUNE.zombieHp);
  run(z3, TUNE.zombieLife + 2);
  check(z3.critters.length === 0, 'left alone it falls apart after a while');

  // the crow: lands in Good's crops, and when it attacks, halves Evil's skeletons. Nothing can hit it.
  var c = L.newGame('good', 'evil', { creatures: true });
  c.wild.crowAt = 1e9; c.wild.zombieAt = 1e9; c.seed = 4;
  var marks = c.units.filter(function (u) { return u.side === 1; }), before = marks.map(function (u) { return u.hp; });
  L.crowIn(c);
  var crow = c.critters[0];
  check(crow && crow.type === 'crow' && crow.state === 'in', 'a crow flies in');
  var attacked = false, landed = false;
  for (i = 0; i < 2000 && c.critters.length; i++) { L.step(c, 0.05); if (crow.state === 'sit') landed = true; if (crow.state === 'hunt') attacked = true; }
  check(landed, "it lands in Good's crops");
  check(!c.critters.length, 'and flies off again');
  var pecked = marks.filter(function (u, n) { return Math.abs(u.hp - before[n] / 2) < 1; }).length;
  check(attacked ? pecked >= 1 && pecked <= TUNE.crowPecks : pecked === 0, 'when it attacks, each skeleton it pecks loses half its health, at most ' + TUNE.crowPecks);
  check(c.units.filter(function (u) { return u.side === 0; }).every(function (u) { return u.hp === u.maxHp; }), 'it leaves Good alone');
  // over many crows, some attack and some do not
  var att = 0, tries = 0;
  for (var seed = 1; seed <= 30; seed++) {
    var cc = L.newGame('good', 'evil', { creatures: true, seed: seed }); cc.wild.crowAt = cc.wild.zombieAt = 1e9;
    L.crowIn(cc); var cr = cc.critters[0], did = false;
    for (i = 0; i < 1500 && cc.critters.length; i++) { L.step(cc, 0.05); if (cr.state === 'hunt') did = true; }
    tries++; if (did) att++;
  }
  check(att > 0 && att < tries, 'some crows attack, some just fly off (' + att + ' of ' + tries + ')');

  // with creatures on, a long match brings zombies and crows on their own; off, none
  var on = L.newGame('good', 'evil', { creatures: true, seed: 9 }), types = {};
  for (i = 0; i < 700 * 20; i++) { L.step(on, 0.05); on.critters.forEach(function (k) { types[k.type] = 1; }); on.events.length = 0; }
  check(types.zombie && types.crow, 'zombies and crows turn up on their own');
  var off = L.newGame('good', 'evil', { seed: 9 }), seenAny = false;
  for (i = 0; i < 400 * 20; i++) { L.step(off, 0.05); if (off.critters.length) seenAny = true; }
  check(!seenAny, 'with creatures off, nothing turns up');
  // two copies of one match with creatures stay identical
  var m1 = L.newGame('good', 'evil', { creatures: true, pirates: 'on', dayNight: true, seed: 77 }), m2 = L.newGame('good', 'evil', { creatures: true, pirates: 'on', dayNight: true, seed: 77 });
  var same = true;
  for (i = 0; i < 500 * 20; i++) { L.step(m1, 0.05); L.step(m2, 0.05); if (i % 100 === 0 && L.hash(m1) !== L.hash(m2)) same = false; }
  check(same, 'creatures play out the same on two computers');
  var back = L.load(L.save(m1));
  check(L.hash(back) === L.hash(m1) && back.critters.length === m1.critters.length, 'a match with creatures saves and loads');

  // the lob: short reach, nothing up close, and walls still stop it
  check(K.tank.range < 5 && K.tank.minRange > 2 && K.cyclops.minRange === K.tank.minRange, 'tomato tanks and Cyclops lob a short way, and not up close');
  check(K.tank.speed > 1.9, 'and they are a little faster');
  var lb = arena('good', 'evil'), tk = L.spawn(lb, 0, 'tank', 30.5, 18.5), lotL = lb.lots.filter(function (l) { return l.side === 1 && !l.inside; })[0];
  lb.sides[1].money = 500; L.build(lb, lotL.id, 'army'); run(lb, TUNE.armyBuildTime + 0.5);
  var tg = L.targetInfo(lb, { k: 'lot', id: lotL.id }, 0, 0);
  tk.x = tg.x - 1.2; tk.y = tg.y; tk.path = [];
  L.orderAttack(lb, [tk.id], { k: 'lot', id: lotL.id });
  var minD = 1e9, hpB = lotL.building.hp, firedClose = false;
  for (i = 0; i < 400 && lotL.building; i++) {
    L.step(lb, 0.05);
    var inf = L.targetInfo(lb, { k: 'lot', id: lotL.id }, tk.x, tk.y);
    if (inf && lb.shots.length && inf.d < K.tank.minRange - 0.05 && lb.shots.some(function (sh) { return sh.t < 0.06; })) firedClose = true;
  }
  check(!firedClose, 'too close, it backs off before it fires');
  check(!lotL.building || lotL.building.hp < hpB, 'and then it lobs from the end of its reach');
})();

/* 31. Armor counters (Dec 12, 9:12pm). */
(function armorCounters() {
  function kit(o) { return o; }
  function clashKit(A, B) {
    var s = arena('good', 'good'), a = [], b = [];
    function put(side, k, i) { var u = L.spawn(s, side, k.k || k, side ? 33.5 : 24.5, 2.5 + i * 0.9); if (k.armor) { u.armor = true; u.hp = u.maxHp = u.maxHp + TUNE.armorHp; } if (k.weapon) u.weapon = true; return u.id; }
    A.forEach(function (k, i) { a.push(put(0, k, i)); }); B.forEach(function (k, i) { b.push(put(1, k, i)); });
    L.orderAttack(s, a, { k: 'unit', id: b[0] }); L.orderAttack(s, b, { k: 'unit', id: a[0] });
    run(s, 300);
    var x = alive(s, 0), y = alive(s, 1);
    return x && !y ? 0 : y && !x ? 1 : -1;
  }
  [['good', 'knight', 'mob', 'tank', 'elf', 'pixie'], ['evil', 'graveknight', 'skeleton', 'cyclops', 'goblin', 'redmage']].forEach(function (t) {
    var AK = { k: t[1], armor: true }, AM = { k: t[2], armor: true }, light = t[3], sh = t[4], heal = t[5], name = t[0] + ': ';
    var s = arena('good', 'evil'), side = t[0] === 'good' ? 0 : 1, foe = 1 - side;
    var tgt = L.spawn(s, foe, t[1], 30, 20); tgt.armor = true;
    var plain = L.spawn(s, foe, t[1], 31, 20);
    var dShot = L.damageFor(L.spawn(s, side, sh, 25, 20), L.targetInfo(s, { k: 'unit', id: tgt.id }, 25, 20), s);
    check(dShot < K[sh].dmg * 0.2, name + 'arrows and knives barely scratch an armored, shielded one');
    check(L.damageFor(L.spawn(s, side, sh, 25, 21), L.targetInfo(s, { k: 'unit', id: plain.id }, 25, 21), s) >= K[sh].dmg, name + 'but still hurt one with no armor');
    check(clashKit([AK, AK, AK, AK, AK, AK], [sh, sh, sh, sh]) === 0, name + 'armored horde beats shooters at the same cost (6 against 4)');
    check(clashKit([light, light], [AK, AK, AK, AK, AK, AK]) === 0, name + 'tanks and Cyclops beat an armored horde at the same cost (2 against 6)');
    check(clashKit([light, light], [AM, AM, AM, AM, AM, AM]) === 0, name + 'and an armored mob (2 against 6)');
    check(clashKit([light, light], [sh, sh, sh, sh]) === 1, name + 'but lose to shooters (2 against 4)');
    check(clashKit([light, light], ['peasant', 'peasant', 'peasant', 'peasant', 'peasant', 'peasant']) === 1, name + 'and still lose to a plain horde');
    check(clashKit([heal, heal], [AK, AK, AK]) === 0, name + 'healers beat an armored horde');
    check(clashKit([heal, heal], [light]) === 0, name + 'and a tank or Cyclops');
    check(clashKit([heal, heal], ['peasant', 'peasant', 'peasant']) === 1 && clashKit([heal, heal], [sh, sh]) === 1 && clashKit([heal, heal], ['barbarian']) === 1, name + 'but are easily cut down by anyone else');
  });
  check(K.trebuchet.light !== true && K.tank.light === true && K.cyclops.light === true, 'only the tomato tank and Cyclops are light artillery');
})();

console.log(passed + ' checks passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
