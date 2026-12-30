// Pizza Tavern checks. Run before a merge:  node tavern/pizza-tavern/tests.js
// Checks moving, the five menu items (pour and cook times), right and wrong orders, wasted sends, angry guests, lives, pace, game over,
// the four places (two waves each, with their own guests) and the King.
// It does not open a browser. Nothing here is loaded by the site.
'use strict';
const L = require('./logic.js'), T = L.TUNE, F = L.FIELD;
let checks = 0; const problems = [];
const ok = (c, msg) => { checks++; if (!c) problems.push(msg); };
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const DT = 1 / 60;
// a quiet room: no one walks in unless the test puts them there
const quiet = () => { const s = L.newGame(); s.breakIn = 1e9; return s; };
const run = (s, secs, rnd) => { for (let t = 0; t < secs; t += DT) L.step(s, DT, rnd); return s; };
let gid = 1000;
const guest = (s, lane, y, order, type = 'goblin') => { const g = { id: gid++, lane, y, wants: [].concat(order), got: [], type, state: 'walk', wob: 0, t: 0, yell: '' }; s.guests.push(g); return g; };
const hits = s => s.events.filter(e => e.type === 'hit');

// 1. a new game
{ const s = L.newGame();
  ok(s.lives === 4 && T.lives === 4, 'a new game should start with 4 lives');
  ok(s.score === 0 && !s.over && s.guests.length === 0 && s.items.length === 0, 'a new game should start empty with no score');
  ok(s.beer.kind === null && s.pizza.kind === null && L.ORDERS.every(o => L.itemState(s, o) === 'idle'), 'a new game should start with nothing poured or fired');
  ok(T.pourTime === 1 && T.cookTime === 2 && T.supremeTime === 3, 'a beer should take 1 second, a pizza 2 and a supreme 3');
  ok(L.loadTime('cheese') === 2 && L.loadTime('pepperoni') === 2 && L.loadTime('supreme') === 3 && L.loadTime('light') === 1 && L.loadTime('dark') === 1, 'cheese and pepperoni fire in 2 seconds, supreme in 3');
  ok(F.lanes === 4 && F.laneW * F.lanes === F.w, 'four lanes should fill the room');
  ok(L.BEERS.join() === 'light,dark' && L.PIZZAS.join() === 'cheese,pepperoni,supreme' && L.ORDERS.length === 5, 'there should be two beers and three pizzas');
  ok(L.ORDERS.every(o => L.ORDER_NAMES[o]), 'every order needs a name');
}

// 2. the menu: tap to start, wait for it, tap again to send
for (const kind of L.ORDERS) { const s = quiet(), need = L.loadTime(kind); L.moveTo(s, 2); guest(s, 2, 60, kind);
  ok(need === (L.isBeer(kind) ? T.pourTime : kind === 'supreme' ? T.supremeTime : T.cookTime), kind + ' has the wrong load time');
  ok(L.tap(s, kind) === 'load' && L.itemState(s, kind) === 'loading' && L.progress(s, kind) === 0, kind + ': the first tap should start it');
  ok(s.items.length === 0, kind + ': nothing should be sent by the first tap');
  run(s, need / 2); ok(Math.abs(L.progress(s, kind) - 0.5) < 0.02, kind + ': the clock should be half way at half time');
  ok(L.tap(s, kind) === 'wait' && s.items.length === 0 && L.itemState(s, kind) === 'loading', kind + ': a tap while loading should do nothing');
  ok(Math.abs(L.progress(s, kind) - 0.5) < 0.02, kind + ': a tap while loading should not restart the clock');
  run(s, need / 2 - 0.1); ok(L.itemState(s, kind) === 'loading', kind + ': not ready just before its time');
  s.events.length = 0; run(s, 0.2); ok(L.itemState(s, kind) === 'ready' && L.progress(s, kind) === 1, kind + ': ready after its time');
  ok(s.events.filter(e => e.type === 'ready' && e.kind === kind).length === 1, kind + ': it should say once when it is ready');
  run(s, 3); ok(L.itemState(s, kind) === 'ready', kind + ': a ready item should wait for you');
  ok(L.tap(s, kind) === 'send' && s.items.length === 1 && s.items[0].kind === kind && s.items[0].lane === 2, kind + ': a tap when ready should send it up your lane');
  ok(L.itemState(s, kind) === 'idle', kind + ': after sending, it has to be made again');
  run(s, 1); ok(s.score === 1 && s.lives === 4, kind + ': the guest should be served');
}
// one beer and one pizza at a time
{ const s = quiet();
  L.tap(s, 'light'); L.tap(s, 'cheese'); run(s, T.pourTime / 2);
  ok(L.itemState(s, 'light') === 'loading' && L.itemState(s, 'cheese') === 'loading', 'a beer and a pizza should load side by side');
  run(s, T.pourTime / 2 + 0.1); ok(L.itemState(s, 'light') === 'ready' && L.itemState(s, 'cheese') === 'loading', 'the beer should be ready first');
  ok(L.tap(s, 'dark') === 'load' && L.itemState(s, 'light') === 'idle' && L.itemState(s, 'dark') === 'loading', 'starting the other beer should replace the one you had');
  ok(s.lives === 4 && s.items.length === 0, 'swapping costs time, not a life');
  ok(L.itemState(s, 'cheese') === 'loading', 'swapping beers should not touch the pizza');
  L.tap(s, 'supreme'); ok(L.itemState(s, 'cheese') === 'idle' && L.progress(s, 'supreme') === 0 && L.itemState(s, 'dark') === 'loading', 'starting another pizza should replace the one in the oven, from the start');
  L.tap(s, 'pepperoni'); run(s, T.supremeTime + 0.1);
  ok(L.ORDERS.filter(o => L.itemState(s, o) !== 'idle').join() === 'dark,pepperoni', 'only one beer and one pizza should ever be held');
  ok(L.tap(s, 'nonsense') === 'none', 'a tap on something not on the menu does nothing');
}

// 3. moving: the arrows step one lane and wrap round at the ends (moveTo is the direct jump the arrows are built on)
{ const s = quiet();
  for (let l = 0; l < F.lanes; l++) { L.moveTo(s, l); ok(s.lane === l, 'tapping lane ' + l + ' should jump there'); }
  L.moveTo(s, 99); ok(s.lane === F.lanes - 1, 'a tap past the right edge should land in the last lane');
  L.moveTo(s, -5); ok(s.lane === 0, 'a tap past the left edge should land in the first lane');
  L.move(s, 1); L.move(s, 1); ok(s.lane === 2, 'right arrow should step one lane at a time');
  L.move(s, -1); ok(s.lane === 1, 'left arrow should step one lane back');
  L.moveTo(s, F.lanes - 1); L.move(s, 1); ok(s.lane === 0, 'right arrow at the far right should bring you round to the far left');
  L.move(s, -1); ok(s.lane === F.lanes - 1, 'left arrow at the far left should bring you round to the far right');
  for (let i = 0; i < F.lanes; i++) L.move(s, 1); ok(s.lane === F.lanes - 1, 'four taps right should bring you back where you started');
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

// 6. a wrong order costs a life and the guest keeps coming
{ const s = quiet(); L.moveTo(s, 1); const g = guest(s, 1, 120, 'pepperoni');
  L.send(s, 'cheese'); run(s, 1);
  ok(s.lives === 3 && s.score === 0 && s.hits.wrong === 1, 'a wrong order should cost one life and score nothing');
  ok(g.state === 'walk' && s.items.length === 0, 'the guest should keep walking and the wrong item should be gone');
  ok(hits(s).length === 1 && hits(s)[0].why === 'wrong' && hits(s)[0].wanted.join() === 'pepperoni', 'a wrong order should say what was wanted');
  L.send(s, 'pepperoni'); run(s, 1); ok(s.score === 1 && s.lives === 3, 'the same guest can still be served after a wrong order');
}
// every wrong pairing is wrong (a beer is never a pizza, light is never dark)
for (const want of L.ORDERS) for (const sent of L.ORDERS) if (want !== sent) {
  const s = quiet(); L.moveTo(s, 0); guest(s, 0, 150, want); L.send(s, sent); run(s, 1);
  ok(s.lives === 3 && s.score === 0, sent + ' sent to a guest who wanted ' + want + ' should be a hit');
}

// a guest who wants a beer and a pizza: served only when they have both, in either order, for one point
for (const first of ['dark', 'supreme']) { const second = first === 'dark' ? 'supreme' : 'dark';
  const s = quiet(); L.moveTo(s, 1); const g = guest(s, 1, 120, ['dark', 'supreme']);
  L.send(s, first); run(s, 0.6);
  ok(g.state === 'walk' && s.score === 0 && s.lives === 4 && g.wants.join() === second && g.got.join() === first, 'after the ' + first + ' the guest should keep coming and still want the ' + second);
  ok(s.events.some(e => e.type === 'part' && e.kind === first), 'the first half of a double order should be announced');
  L.send(s, first); run(s, 0.6); ok(s.lives === 3 && s.hits.wrong === 1 && g.state === 'walk', 'a second ' + first + ' is a wrong order: they already have one');
  L.send(s, second); run(s, 0.6); ok(g.state === 'happy' && s.score === 1, 'the ' + second + ' should finish the double order for one point');
}
{ const s = quiet(); const g = guest(s, 2, F.counterY - 30, ['light', 'cheese']); L.moveTo(s, 2); L.send(s, 'light'); run(s, 0.3);
  run(s, 8); ok(s.lives === 3 && s.score === 0 && s.hits.angry === 1, 'a guest with half a double order still gets angry at the counter'); }
// what guests ask for: 2 beers for every pizza, and now and then both
{ const rnd = seeded(99); let beer = 0, pizza = 0, both = 0; const N = 60000, kinds = {};
  for (let i = 0; i < N; i++) { const w = L.pickOrder(rnd);
    ok(w.length === 1 || (w.length === 2 && L.isBeer(w[0]) && !L.isBeer(w[1])), 'an order should be one thing, or one beer and one pizza');
    for (const k of w) kinds[k] = (kinds[k] || 0) + 1;
    if (w.length === 2) both++; else if (L.isBeer(w[0])) beer++; else pizza++; }
  ok(Math.abs(beer / pizza - 2) < 0.08, 'beer orders should be twice as common as pizza orders (ratio ' + (beer / pizza).toFixed(2) + ')');
  ok(both / N > 0.05 && both / N < 0.2 && Math.abs(both / N - T.comboChance) < 0.01, 'a beer and a pizza together should be an occasional order (' + (100 * both / N).toFixed(1) + '%)');
  ok(L.ORDERS.every(k => kinds[k] > N / 20), 'all five items should be ordered');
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
for (const type of Object.keys(L.GUESTS)) { const G = L.GUESTS[type];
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
  L.moveTo(s, 3); ok(L.tap(s, 'dark') === 'none' && L.tap(s, 'cheese') === 'none' && L.send(s, 'light') === false, 'no pouring, firing or sending after the game ends');
  run(s, 2); ok(JSON.stringify([s.lane, s.beer, s.pizza, s.items.length, s.t]) === before, 'nothing should change after the game ends');
}

// 10. levels: each one a bigger wave, closer together, a little faster, within limits
{ ok(L.walkSpeed(1) === T.walkSpeed && L.waveGap(1) === T.waveGap && L.waveSize(1) === T.waveFirst, 'level 1 should play at the starting numbers');
  for (let n = 1; n < 80; n++) {
    ok(L.waveSize(n + 1) > L.waveSize(n), 'level ' + (n + 1) + ' should bring more guests than level ' + n);
    ok(L.walkSpeed(n + 1) >= L.walkSpeed(n) && L.waveGap(n + 1) <= L.waveGap(n), 'the pace should never ease off (level ' + n + ')');
    ok(L.walkSpeed(n) <= T.walkSpeedMax && L.waveGap(n) >= T.waveGapMin, 'the pace should stay inside its limits (level ' + n + ')');
    ok(L.placeName(n) && L.PLACES.includes(L.placeOf(n)), 'level ' + n + ' needs a place');
  }
  ok((F.counterY - F.doorY) / (T.walkSpeed * 1.15) > 5 * T.cookTime, 'the first guests should give you time for several pizzas before they reach the counter');
  ok(T.waveGap < 2.5, 'a wave should walk in close together, so the room fills up');
}
// a level: the whole wave walks in, the room is cleared, a break, then the next level
{ const s = L.newGame(), rnd = seeded(8); const log = []; let entered = 0, most = 0, kings = 0;
  const tick = secs => { for (let t = 0; t < secs; t += DT) { L.step(s, DT, rnd); for (const e of s.events) { if (e.type === 'level' || e.type === 'cleared') log.push(e.type + e.level); if (e.type === 'enter') { if (e.king) kings++; else entered++; } } s.events.length = 0;
    for (const g of s.guests) if (g.state === 'walk') { g.wants = []; } most = Math.max(most, s.guests.length); } };
  tick(T.startDelay - 0.1); ok(s.level === 0 && s.guests.length === 0, 'nothing before the start delay');
  tick(0.3); ok(s.level === 1 && log.join() === 'level1' && s.guests.length === 1, 'level 1 should start after the start delay, with a guest walking straight in');
  tick(L.waveSize(1) * L.waveGap(1) + 1); ok(entered === L.waveSize(1) && s.toSpawn === 0, 'the whole of wave 1 should walk in (' + entered + ' of ' + L.waveSize(1) + ')');
  ok(most >= 5, 'most of wave 1 should be in the room at once (most seen ' + most + ')');
  ok(s.cleared === 0 && s.breakIn === 0, 'the level is not cleared while guests are in the room');
  for (const g of s.guests) { g.state = 'happy'; } tick(3);
  ok(s.cleared === 1 && log.join() === 'level1,cleared1' && s.guests.length === 0, 'level 1 should be cleared once the room is empty');
  ok(s.breakIn > 0 && s.level === 1 && entered === L.waveSize(1), 'no one should walk in during the break');
  tick(T.breakTime); ok(s.level === 2 && log.join() === 'level1,cleared1,level2', 'level 2 should start after the break');
  tick(L.waveSize(2) * L.waveGap(2) + 2); ok(entered === L.waveSize(1) + L.waveSize(2), 'wave 2 should bring ' + L.waveSize(2) + ' more guests');
  ok(s.lives === 4, 'clearing levels should not cost or give lives');
  ok(kings <= 1, 'the King should come through once a wave at most');
}
// what you are holding carries over the break
{ const s = L.newGame(), rnd = seeded(4); L.tap(s, 'dark'); run(s, T.startDelay + T.pourTime + 0.5, rnd); ok(L.itemState(s, 'dark') === 'ready', 'you can pour before the first guest walks in'); }

// 11. guests coming in: all four lanes, all five orders, all guest types, never stacked on the door
{ const s = L.newGame(), rnd = seeded(11); const lanes = new Set(), orders = new Set(), types = new Set(), perLevel = {}, kingLevels = {}; let entered = 0;
  s.lives = 1e9; // let it run
  for (let t = 0; t < 900; t += DT) {
    L.step(s, DT, rnd);
    for (const e of s.events) if (e.type === 'enter') { entered++; lanes.add(e.lane); for (const k of e.wants) orders.add(k);
      if (e.king) kingLevels[s.level] = (kingLevels[s.level] || 0) + 1; else perLevel[s.level] = (perLevel[s.level] || 0) + 1; }
    s.events.length = 0;
    for (const g of s.guests) { types.add(g.type); if (g.type === 'king' && g.state === 'walk' && g.y > F.doorY + 30) g.state = 'happy'; // wave him through
      ok(g.type === 'king' || L.guestsAt(s.level).includes(g.type) || g.state !== 'walk', g.type + ' does not belong in the ' + L.placeName(s.level));
      ok(g.type !== 'king' || g.wants.length + g.got.length === 4, 'the King should want four things');
      ok(g.lane >= 0 && g.lane < F.lanes && g.wants.concat(g.got).every(k => L.ORDERS.includes(k)), 'a guest came in with a bad lane or order');
      ok(g.y <= F.counterY + 1e-9, 'a guest walked past the counter'); }
    for (let l = 0; l < F.lanes; l++) { const ys = s.guests.filter(g => g.lane === l && g.state === 'walk').map(g => g.y).sort((a, b) => a - b);
      for (let i = 1; i < ys.length; i++) ok(ys[i] - ys[i - 1] >= T.follow - 1e-6, 'two guests in lane ' + l + ' are on top of each other'); }
  }
  ok(lanes.size === 4 && orders.size === 5, 'a long game should bring guests to every lane, with every order');
  ok(L.GUEST_TYPES.every(t => types.has(t)) && types.has('king'), 'a long game should bring every guest type and the King (saw ' + [...types].join() + ')');
  ok(entered > 100, 'fifteen minutes should bring well over 100 guests (got ' + entered + ')');
  ok(s.level > 2 * L.PLACES.length, 'fifteen minutes with nobody serving should go round every place (reached level ' + s.level + ')');
  for (let n = 1; n < s.level; n++) {
    ok(perLevel[n] === L.waveSize(n), 'level ' + n + ' should bring ' + L.waveSize(n) + ' ordinary guests (got ' + perLevel[n] + ')');
    if (n < T.kingFromLevel) ok(!kingLevels[n], 'no King on level ' + n);
    if (L.waveInPlace(n) === 2) { const k = (kingLevels[n - 1] || 0) + (kingLevels[n] || 0); // one visit to a place: both its waves
      ok(k <= 1, 'only one King per place (' + L.placeName(n) + ', levels ' + (n - 1) + ' and ' + n + ', saw ' + k + ')');
      if (L.placeOf(n).kingAlways) ok(k === 1, 'the King should always come through the ' + L.placeName(n) + ' (levels ' + (n - 1) + ' and ' + n + ')'); }
  }
}
// the door stays clear
{ const rnd = seeded(5); const s2 = L.newGame(); for (let l = 0; l < F.lanes; l++) guest(s2, l, F.doorY + 5, 'light');
  ok(L.openLanes(s2).length === 0 && L.spawnGuest(s2, rnd) === null, 'no one should walk in while every doorway is busy');
}

// 12. nobody at the counter: exactly four angry guests and the tavern closes with no score
{ const s = L.newGame(), rnd = seeded(3); const yells = [];
  for (let t = 0; t < 300 && !s.over; t += DT) { L.step(s, DT, rnd); for (const e of s.events) if (e.type === 'hit') yells.push(e); s.events.length = 0; }
  ok(s.over && s.score === 0 && s.hits.angry === 4 && yells.length === 4, 'an empty counter should lose all 4 lives to angry guests');
  ok(yells.every(e => e.why === 'angry' && e.yell), 'every angry guest should yell something');
  ok(s.t > 20 && s.t < 60 && s.level === 1, 'an empty counter should lose on level 1 in 20 to 60 seconds (lasted ' + s.t.toFixed(1) + ')');
}

// 13. a long pause does not teleport guests
{ const s = quiet(); const g = guest(s, 0, 100, 'light'); L.step(s, 30); ok(g.y < 110, 'a 30 second gap between frames should move things 0.1 seconds at most'); }

// 14. a steady player (about three taps a second, always making the next thing the line needs) should have a
//     good long game, and the pace should beat them in the end
function bot(s) {
  // per lane: who still needs what, after everything already sliding up that lane has landed
  const need = [], front = [];
  for (let l = 0; l < F.lanes; l++) {
    const line = s.guests.filter(g => g.lane === l && g.state === 'walk').sort((a, b) => b.y - a.y).map(g => ({ lane: l, y: g.y, wants: g.wants.slice() }));
    for (const it of s.items.filter(i => i.lane === l).sort((a, b) => a.y - b.y)) { const g = line.find(g => g.wants.length); if (g && g.wants.includes(it.kind)) g.wants.splice(g.wants.indexOf(it.kind), 1); }
    const open = line.filter(g => g.wants.length); if (open.length) front.push(open[0]); need.push(...open);
  }
  need.sort((a, b) => b.y - a.y); front.sort((a, b) => b.y - a.y);
  // 1. something ready that a front guest wants: go there and send it
  for (const g of front) { const k = g.wants.find(k => L.itemState(s, k) === 'ready'); if (k) return s.lane !== g.lane ? L.move(s, (g.lane - s.lane + F.lanes) % F.lanes <= F.lanes / 2 ? 1 : -1) : L.tap(s, k); }
  // 2. otherwise start what the nearest guests need: one beer and one pizza
  const wanted = need.flatMap(g => g.wants);
  for (const beer of [true, false]) { const sl = beer ? s.beer : s.pizza; const k = wanted.find(k => L.isBeer(k) === beer);
    if (k && sl.kind !== k && !(sl.kind && wanted.includes(sl.kind))) return L.tap(s, k); }
}
{ const scores = [], times = [], levels = [], kingsServed = [];
  for (let seed = 1; seed <= 40; seed++) { const s = L.newGame(), rnd = seeded(seed * 31); let next = 0;
    let healed = 0; // lives the King had no need to give back (you were already full, or part full)
    for (let t = 0; t < 2400 && !s.over; t += DT) { if (t >= next) { bot(s); next = t + 0.33; } L.step(s, DT, rnd); for (const e of s.events) if (e.type === 'healed') healed += T.lives - e.back; s.events.length = 0; }
    ok(s.over, 'the pace should win in the end (seed ' + seed + ')');
    ok(s.lives === 0 && (s.executed ? s.hits.king === 1 : s.hits.wrong + s.hits.wasted + s.hits.angry === T.lives * (1 + s.kings) - healed), 'every lost life should be a wrong order, a wasted item or an angry guest (seed ' + seed + ')');
    if (s.executed) ok(s.guests.some(g => g.type === 'king' && g.state === 'angry'), 'a careful player is only put to death for keeping the King waiting, never for a wrong order (seed ' + seed + ')');
    scores.push(s.score); times.push(s.t); levels.push(s.level); kingsServed.push(s.kings); }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  ok(avg(scores) > 30, 'a steady player should serve more than 30 guests on average (bot served ' + avg(scores).toFixed(1) + ')');
  ok(avg(times) > 120 && avg(times) < 600, 'a steady player should last between 2 and 10 minutes (bot lasted ' + avg(times).toFixed(0) + 's)');
  ok(Math.min(...levels) >= 4, 'a steady player should always reach level 4 (worst was ' + Math.min(...levels) + ')');
  console.log('  steady player: ' + avg(scores).toFixed(1) + ' served on average, best ' + Math.max(...scores) + ', worst ' + Math.min(...scores) + ', lasting ' + avg(times).toFixed(0) + 's, reaching level ' + avg(levels).toFixed(1) + ' on average (' + Math.min(...levels) + ' to ' + Math.max(...levels) + '), serving the King ' + avg(kingsServed).toFixed(1) + ' times');
}

// 15. the places: two waves in each, four places, then round again
{ ok(T.wavesPerPlace === 2, 'you should stay two waves in each place');
  ok(L.PLACES.map(p => p.name).join() === 'Motley Tavern,Goblin Market,Wizard Tower,Castle Hall', 'the places should be the tavern, the market, the tower and the castle, in that order');
  ok(!L.PLACES.some(p => /harbor/i.test(p.name + p.key)), 'the Harbor Inn should be gone');
  ok(new Set(L.PLACES.map(p => p.key)).size === L.PLACES.length, 'every place needs its own room');
  for (let n = 1; n <= 40; n++) {
    const i = Math.floor((n - 1) / 2) % L.PLACES.length;
    ok(L.placeIndex(n) === i && L.placeName(n) === L.PLACES[i].name, 'level ' + n + ' should be in the ' + L.PLACES[i].name);
    ok(L.waveInPlace(n) === (n % 2 ? 1 : 2), 'level ' + n + ' should be wave ' + (n % 2 ? 1 : 2) + ' of its place');
  }
  ok(L.placeName(1) === L.placeName(2) && L.placeName(2) !== L.placeName(3), 'you should move on after the second wave, not the first');
  ok(L.placeName(2 * L.PLACES.length + 1) === L.placeName(1), 'after the last place they should come round again');
  const locals = [];
  for (const p of L.PLACES) { const who = L.guestsAt(1 + 2 * L.PLACES.indexOf(p));
    ok(who.length === 4 && new Set(who).size === 4, p.name + ' should have four different guests');
    ok(who.includes('goblin') && who.includes('rogue'), 'Goblins and Cloaked Strangers should visit the ' + p.name);
    ok(p.locals.length === 2 && p.locals.every(t => L.GUESTS[t] && !L.GUESTS[t].king && !L.EVERYWHERE.includes(t)), p.name + ' needs two guests of its own');
    locals.push(...p.locals); }
  ok(new Set(locals).size === locals.length, 'no local guest should belong to two places');
  ok(L.GUEST_TYPES.every(t => L.EVERYWHERE.includes(t) || locals.includes(t)) && !L.GUEST_TYPES.includes('king'), 'every ordinary guest should have somewhere to go, and the King is not an ordinary guest');
  // the banner events say where you are
  const s = L.newGame(), rnd = seeded(21); s.lives = 1e9; const seen = [];
  for (let t = 0; t < 400 && seen.length < 12; t += DT) { L.step(s, DT, rnd); for (const g of s.guests) if (g.type === 'king') g.state = 'happy'; for (const e of s.events) if (e.type === 'level' || e.type === 'cleared') seen.push(e); s.events.length = 0; }
  const lv = seen.filter(e => e.type === 'level'), cl = seen.filter(e => e.type === 'cleared');
  ok(lv[0].place === 'Motley Tavern' && lv[0].wave === 1 && lv[1].place === 'Motley Tavern' && lv[1].wave === 2 && lv[2].place === 'Goblin Market' && lv[2].wave === 1, 'the level banners should name the place and the wave');
  ok(cl[0].moving === false && cl[1].moving === true && cl[1].next === 'Goblin Market', 'clearing the second wave should send you on to the next place');
}

// 16. the King
const king = (s, lane, y, wants) => guest(s, lane, y, wants, 'king');
{ const rnd = seeded(77);
  for (let i = 0; i < 4000; i++) { const w = L.kingOrder(rnd); ok(w.length === 4 && w.filter(L.isBeer).length === 2 && w.every(k => L.ORDERS.includes(k)), 'the King should want two beers and two pizzas'); }
  let came = 0; const N = 20000;
  for (let i = 0; i < N; i++) { ok(L.kingSlot(1, rnd) === -1, 'the King should never come on level 1'); const k = L.kingSlot(3, rnd); if (k >= 0) came++; ok(k === -1 || (k >= 2 && k <= L.waveSize(3) - 2), 'the King should walk in mid wave, not first or last (slot ' + k + ')'); }
  ok(Math.abs(came / N - T.kingChance) < 0.02, 'the King should come through about ' + T.kingChance * 100 + '% of waves (' + (100 * came / N).toFixed(1) + '%)');
  let first = 0;
  for (let i = 0; i < 4000; i++) { const a = L.kingSlot(7, rnd), b = L.kingSlot(8, rnd, a >= 0); if (a >= 0) first++;
    ok((a >= 0) !== (b >= 0), 'the King should come through Castle Hall exactly once, on one of its two waves'); }
  ok(first > 1600 && first < 2400, 'he should pick either Castle Hall wave about evenly (first wave ' + first + ' of 4000)');
  for (let i = 0; i < 4000; i++) ok(L.kingSlot(3, rnd, true) === -1 && L.kingSlot(4, rnd, true) === -1, 'once the King has been through a place he should not come again on that visit');
  ok(L.GUESTS.king.speed < Math.min(...L.GUEST_TYPES.map(t => L.GUESTS[t].speed)), 'the King should be the slowest walker, to give you time for four things');
}
// all four right: one point, and your lives are refilled
for (const lives of [1, 2, 3, 4]) { const s = quiet(); s.lives = lives; L.moveTo(s, 1); const g = king(s, 1, 100, ['light', 'light', 'cheese', 'supreme']);
  for (const k of ['cheese', 'light', 'supreme']) { L.send(s, k); run(s, 0.6); }
  ok(g.state === 'walk' && s.lives === lives && s.score === 0 && g.wants.join() === 'light', 'three of four should change nothing yet (lives ' + lives + ')');
  s.events.length = 0; L.send(s, 'light'); run(s, 0.6);
  ok(g.state === 'happy' && s.score === 1 && s.kings === 1, 'the fourth thing should serve the King for one point');
  ok(s.lives === T.lives && !s.over, 'serving the King should refill your lives (had ' + lives + ', now ' + s.lives + ')');
  ok(s.events.some(e => e.type === 'healed' && e.back === T.lives - lives) && s.events.some(e => e.type === 'served' && e.king), 'the refill should be announced');
}
// anything he did not ask for: put to death, however many lives you had
for (const sent of ['dark', 'pepperoni']) { const s = quiet(); L.moveTo(s, 2); const g = king(s, 2, 100, ['light', 'light', 'cheese', 'supreme']);
  L.send(s, sent); run(s, 0.6);
  ok(s.over && s.executed && s.lives === 0 && s.hits.king === 1 && s.score === 0, 'a ' + sent + ' the King did not ask for should end the game at once');
  ok(hits(s).length === 1 && hits(s)[0].why === 'king' && s.events.filter(e => e.type === 'over' && e.by === 'king').length === 1, 'the execution should be announced once');
}
// one more of something than he asked for is wrong too
{ const s = quiet(); L.moveTo(s, 0); king(s, 0, 100, ['dark', 'light', 'cheese', 'cheese']);
  L.send(s, 'dark'); run(s, 0.6); ok(!s.over && s.lives === 4, 'the first dark beer is right');
  L.send(s, 'dark'); run(s, 0.6); ok(s.over && s.executed, 'a second dark beer, when he asked for one, should be the end of you');
}
{ const s = quiet(); L.moveTo(s, 0); king(s, 0, 100, ['dark', 'dark', 'cheese', 'cheese']);
  for (const k of ['dark', 'cheese', 'dark', 'cheese']) { L.send(s, k); run(s, 0.6); }
  ok(!s.over && s.score === 1 && s.kings === 1, 'two of the same, when he asked for two, is right');
}
// a guest in front of the King takes the item first, so a mistake there is an ordinary wrong order
{ const s = quiet(); L.moveTo(s, 3); guest(s, 3, 200, 'light'); king(s, 3, 100, ['dark', 'dark', 'cheese', 'cheese']);
  L.send(s, 'cheese'); run(s, 0.6); ok(!s.over && s.lives === 3 && s.hits.wrong === 1, 'a wrong order for the guest in front of the King costs one life, not your head');
}
// wasting something in another lane while the King watches is an ordinary waste
{ const s = quiet(); L.moveTo(s, 0); king(s, 1, 100, ['dark', 'dark', 'cheese', 'cheese']); L.send(s, 'light'); run(s, 1.2);
  ok(!s.over && s.lives === 3 && s.hits.wasted === 1, 'a waste in another lane should not anger the King'); }
// kept waiting all the way to the counter: that is death too, however many lives you had
for (const got of [[], ['dark', 'cheese', 'dark']]) { const s = quiet(); const want = ['dark', 'dark', 'cheese', 'cheese'].slice(got.length ? 3 : 0);
  const g = king(s, 2, F.counterY - 1, want); g.got = got.slice(); run(s, 0.5, seeded(2));
  ok(g.state === 'angry' && s.over && s.executed && s.lives === 0 && s.hits.king === 1 && s.hits.angry === 0, 'a King who reaches the counter still waiting (' + got.length + ' of 4 served) should have you put to death');
  ok(L.GUESTS.king.yells.includes(g.yell) && hits(s).length === 1 && hits(s)[0].why === 'king' && hits(s)[0].waited && s.events.filter(e => e.type === 'over' && e.by === 'king').length === 1, 'the King should say why, once');
}
// the guest behind the King hangs back a little more, so his big order can be read
{ const s = quiet(); const k = king(s, 0, 150, ['dark', 'dark', 'cheese', 'cheese']), g = guest(s, 0, 100, 'light', 'goblin'); run(s, 8);
  ok(k.y - g.y >= T.follow + T.kingRoom - 1e-6, 'the guest behind the King should keep ' + (T.follow + T.kingRoom) + ' back (was ' + (k.y - g.y).toFixed(1) + ')'); }
// in a real game he is an extra guest, in his own gold: the wave is not cleared until he has gone
{ const s = L.newGame(), rnd = seeded(5); s.level = 6; s.breakIn = 0.01; let sawKing = false, clearedWithKing = false;
  for (let t = 0; t < 200 && s.level < 8; t += DT) { L.step(s, DT, rnd);
    for (const g of s.guests) { if (g.type === 'king') sawKing = true; else if (g.state === 'walk') g.state = 'happy'; }
    for (const e of s.events) if (e.type === 'cleared' && s.guests.some(g => g.type === 'king')) clearedWithKing = true; s.events.length = 0; }
  ok(sawKing && !clearedWithKing, 'the King should come through Castle Hall, and the wave should wait for him');
}

if (problems.length) { console.log('PROBLEMS (' + problems.length + '):'); for (const p of [...new Set(problems)]) console.log('  - ' + p); process.exit(1); }
console.log('ALL GOOD: ' + checks + ' Pizza Tavern checks passed');
