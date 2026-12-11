// Pizza Tavern checks. Run before a merge:  node tavern/pizza-tavern/tests.js
// Checks moving, the four buttons, right and wrong orders, wasted sends, angry guests, lives, pace and game over.
// It does not open a browser. Nothing here is loaded by the site.
'use strict';
const L = require('./logic.js'), T = L.TUNE, F = L.FIELD;
let checks = 0; const problems = [];
const ok = (c, msg) => { checks++; if (!c) problems.push(msg); };
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const DT = 1 / 60;
// a quiet room: no one walks in unless the test puts them there
const quiet = () => { const s = L.newGame(); s.spawnIn = 1e9; return s; };
const run = (s, secs, rnd) => { for (let t = 0; t < secs; t += DT) L.step(s, DT, rnd); return s; };
let gid = 1000;
const guest = (s, lane, y, order, type = 'goblin') => { const g = { id: gid++, lane, y, order, type, state: 'walk', wob: 0, t: 0, yell: '' }; s.guests.push(g); return g; };
const hits = s => s.events.filter(e => e.type === 'hit');

// 1. a new game
{ const s = L.newGame();
  ok(s.lives === 4 && T.lives === 4, 'a new game should start with 4 lives');
  ok(s.score === 0 && !s.over && s.guests.length === 0 && s.items.length === 0, 'a new game should start empty with no score');
  ok(s.beer === 'light' && s.pizza === 'cheese', 'a new game should start with light beer and cheese pizza loaded');
  ok(F.lanes === 4 && F.laneW * F.lanes === F.w, 'four lanes should fill the room');
  ok(L.BEERS.join() === 'light,dark' && L.PIZZAS.join() === 'cheese,pepperoni,supreme' && L.ORDERS.length === 5, 'there should be two beers and three pizzas');
  ok(L.ORDERS.every(o => L.ORDER_NAMES[o]), 'every order needs a name');
}

// 2. the two toggles
{ const s = quiet();
  L.toggleBeer(s); ok(s.beer === 'dark', 'beer toggle should switch light to dark');
  L.toggleBeer(s); ok(s.beer === 'light', 'beer toggle should switch back to light');
  const seen = [s.pizza]; for (let i = 0; i < 3; i++) { L.togglePizza(s); seen.push(s.pizza); }
  ok(seen.join() === 'cheese,pepperoni,supreme,cheese', 'pizza toggle should step cheese, pepperoni, supreme and back to cheese');
  ok(s.pizza === 'cheese' && s.beer === 'light', 'toggling one should not change the other');
}

// 3. moving: tap a lane to jump to it, arrows step, edges hold
{ const s = quiet();
  for (let l = 0; l < F.lanes; l++) { L.moveTo(s, l); ok(s.lane === l, 'tapping lane ' + l + ' should jump there'); }
  L.moveTo(s, 99); ok(s.lane === F.lanes - 1, 'a tap past the right edge should land in the last lane');
  L.moveTo(s, -5); ok(s.lane === 0, 'a tap past the left edge should land in the first lane');
  L.move(s, -1); ok(s.lane === 0, 'left arrow at the left edge should stay put');
  L.move(s, 1); L.move(s, 1); ok(s.lane === 2, 'right arrow should step one lane at a time');
}

// 4. the right order serves the guest: a point, no life lost, and the guest is pushed back out
for (const order of L.ORDERS) {
  const s = quiet(); L.moveTo(s, 2); const g = guest(s, 2, 120, order);
  L.send(s, order); run(s, 1);
  ok(s.score === 1 && s.lives === 4, order + ': a right order should score 1 and cost nothing');
  ok(g.state === 'happy', order + ': the served guest should be happy');
  ok(s.items.length === 0, order + ': the item should be used up');
  ok(s.events.some(e => e.type === 'served' && e.kind === order), order + ': serving should be announced');
  run(s, 3); ok(s.guests.length === 0 && s.lives === 4, order + ': a happy guest should leave without costing a life');
}

// 5. the buttons send what is loaded, up the lane you are in
{ const s = quiet(); L.moveTo(s, 3); guest(s, 3, 100, 'dark'); guest(s, 0, 100, 'supreme');
  L.toggleBeer(s); L.sendBeer(s); ok(s.items[0].kind === 'dark' && s.items[0].lane === 3, 'beer send should send the loaded beer up your lane');
  L.moveTo(s, 0); L.togglePizza(s); L.togglePizza(s); L.sendPizza(s); ok(s.items[1].kind === 'supreme' && s.items[1].lane === 0, 'pizza send should send the loaded pizza up your lane');
  run(s, 1); ok(s.score === 2 && s.lives === 4, 'both guests should be served');
}

// 6. a wrong order costs a life and the guest keeps coming
{ const s = quiet(); L.moveTo(s, 1); const g = guest(s, 1, 120, 'pepperoni');
  L.send(s, 'cheese'); run(s, 1);
  ok(s.lives === 3 && s.score === 0 && s.hits.wrong === 1, 'a wrong order should cost one life and score nothing');
  ok(g.state === 'walk' && s.items.length === 0, 'the guest should keep walking and the wrong item should be gone');
  ok(hits(s).length === 1 && hits(s)[0].why === 'wrong' && hits(s)[0].wanted === 'pepperoni', 'a wrong order should say what was wanted');
  L.send(s, 'pepperoni'); run(s, 1); ok(s.score === 1 && s.lives === 3, 'the same guest can still be served after a wrong order');
}
// every wrong pairing is wrong (a beer is never a pizza, light is never dark)
for (const want of L.ORDERS) for (const sent of L.ORDERS) if (want !== sent) {
  const s = quiet(); L.moveTo(s, 0); guest(s, 0, 150, want); L.send(s, sent); run(s, 1);
  ok(s.lives === 3 && s.score === 0, sent + ' sent to a guest who wanted ' + want + ' should be a hit');
}

// 7. anything sent down an empty lane is wasted
{ const s = quiet(); L.moveTo(s, 0); guest(s, 1, 120, 'light');
  L.send(s, 'light'); run(s, 0.3); ok(s.lives === 4, 'the life is lost when the item reaches the far end, not before');
  run(s, 1);
  ok(s.lives === 3 && s.hits.wasted === 1 && s.items.length === 0 && s.score === 0, 'an item sent down an empty lane should cost a life');
  ok(s.guests[0].state === 'walk', 'a guest in another lane should not be touched');
}
// a second item when the only guest is already being served is wasted too
{ const s = quiet(); L.moveTo(s, 2); guest(s, 2, 120, 'dark');
  L.send(s, 'dark'); L.send(s, 'dark'); run(s, 1.5);
  ok(s.score === 1 && s.lives === 3 && s.hits.wasted === 1, 'a second item for a guest who is already served should be wasted');
}
// two guests, two sends: the nearest is served first, then the one behind
{ const s = quiet(); L.moveTo(s, 2); const near = guest(s, 2, 200, 'light'), far = guest(s, 2, 90, 'cheese');
  L.send(s, 'light'); run(s, 0.25); ok(near.state === 'happy' && far.state === 'walk', 'the guest nearest the counter should get the first item');
  L.send(s, 'cheese'); run(s, 1); ok(s.score === 2 && s.lives === 4, 'the second item should pass the happy guest and serve the one behind');
}
// an item only serves guests in its own lane, and a guest who walks in while it slides can still catch it
{ const s = quiet(); L.moveTo(s, 0); L.send(s, 'supreme'); run(s, 0.2); guest(s, 0, F.doorY, 'supreme'); run(s, 1);
  ok(s.score === 1 && s.lives === 4, 'a guest who walks in while the item is sliding should catch it');
}

// 8. a guest who reaches the counter gets angry, yells and leaves, and it costs a life
for (const type of L.GUEST_TYPES) {
  const s = quiet(); const g = guest(s, 3, F.counterY - 1, 'cheese', type); run(s, 0.5, seeded(7));
  ok(g.state === 'angry' && s.lives === 3 && s.hits.angry === 1, type + ' at the counter should get angry and cost a life');
  ok(L.GUESTS[type].yells.includes(g.yell), type + ' should yell one of their own lines');
  ok(hits(s)[0].why === 'angry' && hits(s)[0].yell === g.yell, 'the hit should carry the yell');
  L.moveTo(s, 3); L.send(s, 'cheese'); run(s, 0.2); ok(g.state === 'angry' && s.score === 0, 'an angry guest cannot be served any more');
  run(s, T.angryTime + 1.5); ok(s.guests.length === 0, type + ' should leave after yelling');
  ok(s.lives === 2, 'the late pizza reached no one, so it is wasted');
}
// the yell lists: ours, short enough for the bubble, no long dashes
for (const type of L.GUEST_TYPES) { const G = L.GUESTS[type];
  ok(G.name && G.speed > 0.5 && G.speed < 1.5, type + ' needs a name and a sensible pace');
  ok(G.yells.length >= 3 && new Set(G.yells).size === G.yells.length, type + ' needs at least 3 different yells');
  for (const y of G.yells) ok(y.length <= 26 && !/[–—]/.test(y), 'yell too long or has a long dash: ' + y);
}

// 9. lives run out, the game ends, and nothing works after that
{ const s = quiet(); L.moveTo(s, 0);
  for (let i = 0; i < 3; i++) { L.send(s, 'light'); run(s, 1); ok(!s.over && s.lives === 3 - i, 'life ' + (i + 1) + ' lost, game still on'); }
  L.send(s, 'light'); L.send(s, 'light'); run(s, 1);
  ok(s.over && s.lives === 0, 'the fourth hit should end the game, and lives should not go below zero');
  ok(s.events.filter(e => e.type === 'over').length === 1, 'the game should end exactly once');
  const before = JSON.stringify([s.lane, s.beer, s.pizza, s.items.length, s.t]);
  L.moveTo(s, 3); L.toggleBeer(s); L.togglePizza(s); ok(L.sendBeer(s) === false && L.sendPizza(s) === false, 'no sending after the game ends');
  run(s, 2); ok(JSON.stringify([s.lane, s.beer, s.pizza, s.items.length, s.t]) === before, 'nothing should change after the game ends');
}

// 10. pace: a steady stream that keeps speeding up, within limits
{ ok(L.walkSpeed(0) === T.walkSpeed && L.spawnGap(0) === T.gap, 'the game should start at the starting pace');
  for (let t = 0; t < 600; t += 5) {
    ok(L.walkSpeed(t + 5) >= L.walkSpeed(t) && L.spawnGap(t + 5) <= L.spawnGap(t), 'pace should never ease off (t ' + t + ')');
    ok(L.walkSpeed(t) <= T.walkSpeedMax && L.spawnGap(t) >= T.gapMin, 'pace should stay inside its limits (t ' + t + ')');
  }
  ok(L.walkSpeed(60) > L.walkSpeed(0) && L.spawnGap(60) < L.spawnGap(0), 'a minute in, guests should walk faster and arrive closer together');
  ok(L.walkSpeed(600) === T.walkSpeedMax && L.spawnGap(600) === T.gapMin, 'the pace should top out in the end');
  ok((F.counterY - F.doorY) / (T.walkSpeed * 1.15) > 9, 'the first guests should take more than 9 seconds to reach the counter');
}

// 11. guests coming in: all four lanes, all five orders, all guest types, never stacked on the door
{ const s = L.newGame(), rnd = seeded(11); const lanes = new Set(), orders = new Set(), types = new Set(); let entered = 0;
  s.lives = 1e9; // let it run
  for (let t = 0; t < 240; t += DT) {
    L.step(s, DT, rnd);
    for (const e of s.events) if (e.type === 'enter') { entered++; lanes.add(e.lane); orders.add(e.order); }
    s.events.length = 0;
    for (const g of s.guests) { types.add(g.type);
      ok(g.lane >= 0 && g.lane < F.lanes && L.ORDERS.includes(g.order), 'a guest came in with a bad lane or order');
      ok(g.y <= F.counterY + 1e-9, 'a guest walked past the counter'); }
    for (let l = 0; l < F.lanes; l++) { const ys = s.guests.filter(g => g.lane === l && g.state === 'walk').map(g => g.y).sort((a, b) => a - b);
      for (let i = 1; i < ys.length; i++) ok(ys[i] - ys[i - 1] >= T.follow - 1e-6, 'two guests in lane ' + l + ' are on top of each other'); }
  }
  ok(lanes.size === 4 && orders.size === 5 && types.size === L.GUEST_TYPES.length, 'four minutes should bring guests to every lane, with every order, of every type');
  ok(entered > 100, 'four minutes should bring well over 100 guests (got ' + entered + ')');
}
// the first guest comes in after the start delay, and the door stays busy
{ const s = L.newGame(), rnd = seeded(5);
  run(s, T.startDelay - 0.1, rnd); ok(s.guests.length === 0, 'no guest before the start delay');
  run(s, 0.3, rnd); ok(s.guests.length === 1 && s.guests[0].y < F.doorY + 5, 'the first guest should walk in at the door after the start delay');
  const s2 = L.newGame(); for (let l = 0; l < F.lanes; l++) guest(s2, l, F.doorY + 5, 'light');
  ok(L.openLanes(s2).length === 0 && L.spawnGuest(s2, rnd) === null, 'no one should walk in while every doorway is busy');
}

// 12. nobody at the counter: exactly four angry guests and the tavern closes with no score
{ const s = L.newGame(), rnd = seeded(3); const yells = [];
  for (let t = 0; t < 300 && !s.over; t += DT) { L.step(s, DT, rnd); for (const e of s.events) if (e.type === 'hit') yells.push(e); s.events.length = 0; }
  ok(s.over && s.score === 0 && s.hits.angry === 4 && yells.length === 4, 'an empty counter should lose all 4 lives to angry guests');
  ok(yells.every(e => e.why === 'angry' && e.yell), 'every angry guest should yell something');
  ok(s.t > 12 && s.t < 60, 'an empty counter should last between 12 and 60 seconds (lasted ' + s.t.toFixed(1) + ')');
}

// 13. a long pause does not teleport guests
{ const s = quiet(); const g = guest(s, 0, 100, 'light'); L.step(s, 30); ok(g.y < 110, 'a 30 second gap between frames should move things 0.1 seconds at most'); }

// 14. a player who taps about three times a second and never makes a mistake should have a good long game,
//     and the pace should beat them in the end
function bot(s, state) {
  // one action at a time: go to the guest nearest the counter that has nothing on its way, load the order, send it
  const coming = g => s.items.filter(i => i.lane === g.lane && i.kind === g.order).length;
  const byLane = {}; for (const g of s.guests.filter(g => g.state === 'walk').sort((a, b) => b.y - a.y)) (byLane[g.lane] = byLane[g.lane] || []).push(g);
  let target = null;
  for (const l in byLane) { const list = byLane[l]; const sentHere = s.items.filter(i => i.lane === +l).length; const g = list[sentHere]; // items in flight are for the ones in front
    if (g && (!target || g.y > target.y)) target = g; }
  if (!target) return;
  if (s.lane !== target.lane) return L.moveTo(s, target.lane);
  const beer = L.BEERS.includes(target.order);
  if (beer && s.beer !== target.order) return L.toggleBeer(s);
  if (!beer && s.pizza !== target.order) return L.togglePizza(s);
  return beer ? L.sendBeer(s) : L.sendPizza(s);
}
{ const scores = [], times = [];
  for (let seed = 1; seed <= 40; seed++) { const s = L.newGame(), rnd = seeded(seed * 31); let next = 0;
    for (let t = 0; t < 1200 && !s.over; t += DT) { if (t >= next) { bot(s); next = t + 0.33; } L.step(s, DT, rnd); s.events.length = 0; }
    ok(s.over, 'the pace should win in the end (seed ' + seed + ')');
    ok(s.lives === 0 && s.hits.wrong + s.hits.wasted + s.hits.angry === T.lives, 'every lost life should be a wrong order, a wasted item or an angry guest (seed ' + seed + ')');
    scores.push(s.score); times.push(s.t); }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  ok(avg(scores) > 40, 'a steady player should serve more than 40 guests on average (bot served ' + avg(scores).toFixed(1) + ')');
  ok(avg(times) > 60 && avg(times) < 400, 'a steady player should last between 1 and about 6 minutes (bot lasted ' + avg(times).toFixed(0) + 's)');
  console.log('  steady player (3 taps a second): ' + avg(scores).toFixed(1) + ' served on average, best ' + Math.max(...scores) + ', lasting ' + avg(times).toFixed(0) + 's');
}

if (problems.length) { console.log('PROBLEMS (' + problems.length + '):'); for (const p of [...new Set(problems)]) console.log('  - ' + p); process.exit(1); }
console.log('ALL GOOD: ' + checks + ' Pizza Tavern checks passed');
