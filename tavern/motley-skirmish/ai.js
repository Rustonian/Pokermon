/* Motley Skirmish: the computer opponent.
   It plays one fort through the same moves a person has: build, train, march, attack, incite.
   It reads the board, never changes it directly, and never rolls dice, so a match replays the same way. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./logic.js'));
  else root.SkirmishAI = factory(root.SkirmishLogic);
})(typeof self !== 'undefined' ? self : this, function (L) {
  'use strict';
  var TUNE = L.TUNE, KINDS = L.KINDS, TEAMS = L.TEAMS, MAP = L.MAP;

  var PLAN = {
    thinkEvery: 1,        // seconds between looks at the board
    firstRaid: 150,       // no marching before this
    firstSiege: 300,      // no engines at the wall before this
    raidWith: 8,          // fighters needed to go after the other side's supply
    siegeWith: 5,         // fighters needed to walk the siege out
    giveUpBelow: 3,       // fighters left when a raid turns for home
    guard: 9,             // how close a foe comes to the fort before the garrison reacts
    secondBuilding: 300,  // when a second Tavern or Crypt is worth it
    workshopAt: 150,      // when the Workshop or Forge goes up, so the first engine is ready for the first siege
    firstTower: 60,       // a tower on an outside lot. Early, because the shooters come from it
    secondTower: 420,
    kitAt: 172,           // when the first pack of weapons is bought. Armor follows 30 seconds later, before the horde is sent
    plotAt: 200,          // when it builds a plot of its own
    openSpare: 5,         // free hands it wants before it sends one out to an open plot
    chargeAt: 240,        // no sending the horde at the other keep before this
    chargeWith: 6,        // and not with fewer of them than this
    want: { bruiser: 3, shooter: 3, siege: 2, healer: 1 }
  };

  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function mid(r) { return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }
  function nearRect(r, x, y) { return dist(Math.max(r.x, Math.min(r.x + r.w, x)), Math.max(r.y, Math.min(r.y + r.h, y)), x, y); }

  function newBrain(side) {
    return { side: side, clock: 0, mode: 'gather', orders: {}, target: null, log: [] };
  }

  function rally(side) {
    var g = MAP.forts[0].gate[0], x = g.x + 0.5 + 4, y = g.y + 1;      // worked out for the left fort, then turned for the right
    return side === 0 ? { x: x, y: y } : { x: TUNE.cols - x, y: TUNE.rows - y };
  }

  /* Give an order once, and again only if the unit has gone idle or the plan has changed. */
  function tell(s, b, u, key, fn) {
    var idle = !u.target && !u.dest;
    if (b.orders[u.id] === key && !idle) return;
    b.orders[u.id] = key;
    fn();
  }

  function think(s, b) {
    var me = b.side, foe = 1 - me, sd = s.sides[me], team = sd.team, foeTeam = s.sides[foe].team;
    var mine = s.units.filter(function (u) { return u.side === me && u.hp > 0; });
    var theirs = s.units.filter(function (u) { return u.side === foe && u.hp > 0; });
    var fighters = [], siege = [], leaders = [], basics = [], heroes = [], i;
    mine.forEach(function (u) {
      var k = KINDS[u.kind];
      if (u.haul || u.charge) return;                       // tenders are at work, and the turned horde takes no orders
      if (k.power) heroes.push(u);
      if (k.power && k.power.type === 'bomb' && u.inciteCd > 0 && !b.thrown) return;      // a fireball hero waits at home until his first fireball is ready
      if (k.turns) leaders.push(u);
      else if (k.cls === 'siege') siege.push(u);
      else if (k.dmg) { fighters.push(u); if (u.kind === TEAMS[team].basic) basics.push(u); }
    });
    Object.keys(b.orders).forEach(function (id) { if (!L.unitById(s, +id)) delete b.orders[id]; });

    /* ----- spending ----- */
    var lots = s.lots.filter(function (l) { return l.side === me; });
    var built = lots.filter(function (l) { return l.building; });
    var ready = built.filter(function (l) { return l.building.done; });
    var armies = built.filter(function (l) { return l.building.type === 'army'; }), shops = built.filter(function (l) { return l.building.type === 'shop'; }), towers = built.filter(function (l) { return l.building.type === 'tower'; }).length;
    var due = !sd.heroUsed && s.time >= TUNE.heroAt - 30;                  // the hero comes before a second building or a tower
    var armyHouse = L.houseRoom(s, me, 'army');
    var wantBuildings = (s.time > PLAN.secondBuilding || (armies.length === 1 && armyHouse.room > 0 && armyHouse.have >= armyHouse.room && s.time > PLAN.workshopAt + 30)) && !due ? 2 : 1;
    if (armies.length < wantBuildings && sd.money >= TUNE.armyCost) {
      var free = lots.filter(function (l) { return !l.building; }).sort(function (a, c) { return (c.inside ? 1 : 0) - (a.inside ? 1 : 0); });
      if (free.length) L.build(s, free[0].id, 'army');
    }
    if (armies.length && !shops.length && !due && s.time >= PLAN.workshopAt && sd.money >= TUNE.armyCost) {      // one Workshop or Forge, inside the walls if there is room
      var room = lots.filter(function (l) { return !l.building; }).sort(function (a, c) { return (c.inside ? 1 : 0) - (a.inside ? 1 : 0); });
      if (room.length) L.build(s, room[0].id, 'shop');
    }
    // a tower on an outside lot once the first building is up, and a second one later
    var wantTowers = s.time > PLAN.secondTower ? 2 : s.time > PLAN.firstTower ? 1 : 0;
    if (armies.length && !due && towers < Math.min(wantTowers, TUNE.towerMax) && sd.money >= TUNE.towerCost) {
      var spot = rally(me);
      var open = lots.filter(function (l) { return !l.building && !l.inside; }).sort(function (a, c) { var ma = mid(a.rect), mc = mid(c.rect); return dist(ma.x, ma.y, spot.x, spot.y) - dist(mc.x, mc.y, spot.x, spot.y); });
      if (open.length) L.build(s, open[0].id, 'tower');
    }
    // the hero, as soon as the keep can make one. Hold other spending for him once he is due.
    var saving = false, booked = mine.length + s.homes[me].queue.length;
    built.forEach(function (l) { booked += l.building.queue.length; });
    if (due) saving = true;
    if (!sd.heroUsed && s.time >= TUNE.heroAt) { if (!L.train(s, { home: me }, sd.hero)) saving = true; }
    {                                                      // keep one of the horde on each plot that is still standing
      var plots = (s.gardens[me].hp > 0 ? 1 : 0) + (s.fields[me].hp > 0 ? 1 : 0);
      var tended = (L.tenderOf(s, me, 'garden') ? 1 : 0) + (L.tenderOf(s, me, 'field') ? 1 : 0);
      lots.forEach(function (l) { if (L.builtPlot(s, l.id, me)) { plots++; if (L.tenderOf(s, me, 'lot' + l.id)) tended++; } });      // and on any plot it has built
      // one plot of its own, inside the walls, once the first buildings are paid for
      if (!due && s.time >= PLAN.plotAt && armies.length && shops.length && sd.money >= TUNE.plotCost && !built.some(function (l) { return l.building.type === 'plot'; })) {
        var soil = lots.filter(function (l) { return !l.building; }).sort(function (a, c) { return (c.inside ? 1 : 0) - (a.inside ? 1 : 0); });
        if (soil.length) L.build(s, soil[0].id, 'plot');
      }
      var spare = mine.filter(function (u) { return u.kind === TEAMS[team].basic && !u.haul && !u.charge; });
      if (tended < plots) {
        if (spare.length) L.orderHaul(s, [spare[0].id]);
        else if (!s.homes[me].queue.length) L.train(s, { home: me }, TEAMS[team].basic);
      } else if (spare.length >= PLAN.openSpare) {          // with the home plots staffed and hands to spare: the two open plots on its own side of the map
        var hr = s.homes[me].rect, near = s.graves.map(function (g, gi) { return { i: gi, d: dist(g.rect.x, g.rect.y, hr.x, hr.y), g: g }; }).sort(function (a, c) { return a.d - c.d; }).slice(0, 2);
        for (var oi = 0; oi < near.length; oi++) {
          var og = near[oi].g;
          if (L.openTender(s, near[oi].i)) continue;
          if (theirs.some(function (t) { return dist(t.x, t.y, og.rect.x + 1.5, og.rect.y + 1.5) < 7; })) continue;
          L.orderHaul(s, [spare[spare.length - 1].id], 'open' + near[oi].i);
          break;
        }
      }
    }
    // one pack of weapons for the horde once the shop is up, and one of armor 30 seconds later
    b.kit = b.kit || 0;
    if (!saving && b.kit < 2 && s.time >= PLAN.kitAt + 30 * b.kit && sd.money >= TUNE.packCost) ready.forEach(function (l) {
      if (l.building.type !== 'shop' || b.kit >= 2 || sd.money < TUNE.packCost) return;
      var pack = L.equipOptions(s, l.id)[b.kit];
      if (pack.ok && pack.ready >= TUNE.packSize && L.equip(s, l.id, pack.what)) b.kit++;
    });
    var have = { bruiser: 0, shooter: 0, siege: 0, healer: 0, leader: 0, fixer: 0 };
    var cracked = s.sections.some(function (x) { return x.side === me && !x.broken && x.hp < x.maxHp * 0.85; });
    function count(kind) { var k = KINDS[kind]; if (k.turns) have.leader++; else if (have[k.cls] !== undefined && kind !== TEAMS[team].basic && !KINDS[kind].turns && kind !== 'mob' && kind !== 'skeleton') have[k.cls]++; }
    mine.forEach(function (u) { count(u.kind); });
    built.forEach(function (l) { l.building.queue.forEach(function (q) { count(q.kind); }); });
    s.homes[me].queue.forEach(function (q) { count(q.kind); });
    var byCls = {};
    L.TRAIN[team].concat(L.SHOP[team], L.TOWER_TRAIN[team]).forEach(function (kind) { var c = KINDS[kind].turns ? 'leader' : KINDS[kind].cls; if (c === 'siege') c = byCls.light ? 'heavy' : 'light'; byCls[c] = kind; });
    var wantLeader = 1;
    ready.forEach(function (l) {
      if (saving || l.building.queue.length) return;
      var pickKind = null, shop = l.building.type === 'shop';
      if (l.building.type === 'tower') { if (have.shooter < PLAN.want.shooter) pickKind = byCls.shooter; }
      else if (shop) { if (have.siege < PLAN.want.siege && have.bruiser + have.shooter >= 2) pickKind = have.siege ? byCls.heavy : byCls.light; }
      else if (cracked && have.fixer < 1 && byCls.fixer) pickKind = byCls.fixer;      // a wall is cracked: someone to mend it
      else if (have.leader < wantLeader && (have.bruiser + have.shooter) >= 1) pickKind = byCls.leader;
      else {
        var order = ['bruiser', 'healer'], best = -1;
        order.forEach(function (c) {
          var need = (PLAN.want[c] - have[c]) / PLAN.want[c];
          if ((c === 'siege' || c === 'healer') && have.bruiser + have.shooter < 2) need -= 1;      // some muscle before the first siege engine or healer
          if (need > 0 && need > best) { best = need; pickKind = c === 'siege' ? (have.siege ? byCls.heavy : byCls.light) : byCls[c]; }   // the light engine first, then the heavy one
        });
      }
      if (pickKind && L.train(s, { lot: l.id }, pickKind)) count(pickKind);
    });
    if (!saving && ready.length && sd.money >= 200 && !s.homes[me].queue.length) L.train(s, { home: me }, TEAMS[team].basic);

    /* ----- the leader strengthens the horde ----- */
    leaders.forEach(function (ld) {
      var turns = KINDS[ld.kind].turns;
      var pool = mine.filter(function (u) { return (u.kind === turns || KINDS[u.kind].base === turns) && !u.haul; });
      if (pool.length < 2) { tell(s, b, ld, 'home', function () { var r = rally(me); L.orderMove(s, [ld.id], r.x, r.y, false); }); return; }
      // turning the horde sends it at the other keep for good, so wait until there is a crowd worth sending
      if (s.time < PLAN.chargeAt || pool.length < PLAN.chargeWith) { tell(s, b, ld, 'home', function () { var r = rally(me); L.orderMove(s, [ld.id], r.x, r.y, false); }); return; }
      if (L.inciteTargets(s, ld).length >= Math.min(PLAN.chargeWith, pool.length)) { L.incite(s, ld.id); return; }
      var cx = 0, cy = 0; pool.forEach(function (u) { cx += u.x; cy += u.y; }); cx /= pool.length; cy /= pool.length;
      if (dist(ld.x, ld.y, cx, cy) > 2) { b.orders[ld.id] = 'join'; if (!ld.dest || dist(ld.dest.x, ld.dest.y, cx, cy) > 2) L.orderMove(s, [ld.id], cx, cy, false); }
    });

    /* ----- the hero's move: heal when two or more are hurt nearby, plague when two or more enemies are close ----- */
    heroes.forEach(function (h) {
      if (h.inciteCd > 0) return;
      if (KINDS[h.kind].power.type !== 'bomb') { if (L.powerTargets(s, h) >= 2) L.power(s, h.id); return; }
      var best = null, most = 2;                            // the fireball: at the thickest knot of three or more enemies in reach
      theirs.forEach(function (t) {
        if (dist(t.x, t.y, h.x, h.y) > TUNE.bombRange) return;
        var n = theirs.filter(function (o) { return dist(o.x, o.y, t.x, t.y) <= TUNE.bombRadius; }).length;
        if (n > most) { most = n; best = t; }
      });
      if (best && L.bomb(s, h.id, best.x, best.y)) b.thrown = true;
    });

    /* ----- what is out there ----- */
    var fort = MAP.forts[me].wall, watch = [fort];
    lots.forEach(function (l) { if (l.building && !l.inside) watch.push(l.rect); });
    var threats = theirs.filter(function (u) {
      if (!KINDS[u.kind].dmg) return false;
      for (var w = 0; w < watch.length; w++) if (nearRect(watch[w], u.x, u.y) <= PLAN.guard) return true;
      return false;
    });
    var breach = s.sections.some(function (sec) { return sec.side === foe && sec.broken; });
    var supply = [];                                       // the other side's money, where it can be reached
    var home = rally(me);
    supply.sort(function (a, c) { return dist(a.at.x, a.at.y, home.x, home.y) - dist(c.at.x, c.at.y, home.x, home.y); });

    /* ----- choosing a plan ----- */
    var quick = fighters.length;
    function power(list) { var p = 0; list.forEach(function (u) { var k = KINDS[u.kind]; if (k.dmg && k.cls !== 'siege' && !u.haul) p += u.hp * k.dmg / k.cd; }); return p; }
    var edge = Math.max(0.6, 1.3 - Math.max(0, s.time - 300) / 900);      // it gets bolder as the match goes on
    var stronger = power(mine) >= edge * power(theirs);
    var was = b.mode;
    if (breach && fighters.length + siege.length >= PLAN.giveUpBelow) b.mode = 'storm';
    else if (siege.length && fighters.length >= PLAN.siegeWith && s.time >= PLAN.firstSiege) b.mode = 'siege';
    else if (b.mode === 'siege' && siege.length && fighters.length >= PLAN.giveUpBelow) b.mode = 'siege';
    else if (b.mode === 'raid' && fighters.length >= PLAN.giveUpBelow && supply.length) b.mode = 'raid';
    else if (quick >= PLAN.raidWith && stronger && supply.length && s.time >= PLAN.firstRaid) b.mode = 'raid';
    else b.mode = 'gather';
    if (b.mode !== was) b.log.push({ t: Math.round(s.time), mode: b.mode });

    /* ----- orders ----- */
    function defend(u) {
      var best = null, bd = 1e9;
      threats.forEach(function (t) { var d = dist(u.x, u.y, t.x, t.y); if (d < bd) { bd = d; best = t; } });
      if (!best) return false;
      tell(s, b, u, 'guard:' + best.id, function () { L.orderAttack(s, [u.id], { k: 'unit', id: best.id }); });
      return true;
    }
    function goHome(u) {
      if (dist(u.x, u.y, home.x, home.y) < 4) { b.orders[u.id] = 'home'; return; }
      tell(s, b, u, 'home', function () { L.orderMove(s, [u.id], home.x, home.y, false); });
    }

    if (b.mode === 'gather') {
      fighters.forEach(function (u) { if (!defend(u)) goHome(u); });
      siege.forEach(goHome);
    }
    else if (b.mode === 'raid') {
      var t0 = supply[0];
      fighters.forEach(function (u) {
        if (threats.length && nearRect(fort, u.x, u.y) < PLAN.guard && defend(u)) return;
        tell(s, b, u, 'raid:' + t0.ref.k + t0.ref.id, function () { if (L.orderAttack(s, [u.id], t0.ref).length) L.orderMove(s, [u.id], t0.at.x, t0.at.y, false); });
      });
      siege.forEach(goHome);
    }
    else if (b.mode === 'siege') {
      var cx = 0, cy = 0; siege.forEach(function (u) { cx += u.x; cy += u.y; }); cx /= siege.length; cy /= siege.length;
      var secs = s.sections.filter(function (sec) { return sec.side === foe && !sec.broken; }), pickSec = null, bd = 1e9;
      secs.forEach(function (sec) {
        var cells = MAP.sectionCells[sec.id], c = cells[cells.length >> 1], d = dist(c.x, c.y, home.x, home.y) - (sec.maxHp - sec.hp) / 60;
        if (d < bd) { bd = d; pickSec = sec; }
      });
      if (b.target === null || !secs.some(function (sec) { return sec.id === b.target; })) b.target = pickSec ? pickSec.id : null;
      siege.forEach(function (u) { if (b.target !== null) tell(s, b, u, 'wall:' + b.target, function () { L.orderAttack(s, [u.id], { k: 'wall', id: b.target }); }); });
      fighters.forEach(function (u) {                      // the escort walks with the engines and fights whatever comes close
        if (u.target) return;
        if (dist(u.x, u.y, cx, cy) > 3.5) { b.orders[u.id] = 'escort'; if (!u.dest || dist(u.dest.x, u.dest.y, cx, cy) > 3) L.orderMove(s, [u.id], cx, cy, false); }
      });
    }
    else if (b.mode === 'storm') {
      var prize = [];
      if (s.gardens[foe].hp > 0) prize.push({ k: 'garden', id: foe });
      prize.push({ k: 'home', id: foe });
      fighters.forEach(function (u) {
        tell(s, b, u, 'storm', function () { if (L.orderAttack(s, [u.id], { k: 'home', id: foe }).length) goHome(u); });
      });
      siege.forEach(function (u) {
        tell(s, b, u, 'storm', function () { if (L.orderAttack(s, [u.id], { k: 'home', id: foe }).length) goHome(u); });
      });
    }
  }

  /* Call this after every step of the game. dt is the same real time the game was stepped by. */
  function step(s, b, dt) {
    if (s.winner !== null) return;
    b.clock += dt;
    if (b.clock < PLAN.thinkEvery) return;
    b.clock -= PLAN.thinkEvery;
    think(s, b);
  }

  return { PLAN: PLAN, newBrain: newBrain, step: step, think: think };
});
