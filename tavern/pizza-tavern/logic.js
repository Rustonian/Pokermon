// Pizza Tavern: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// The room is FIELD.w wide and FIELD.h tall, in "room units". (0, 0) is the top left, y grows downward.
// Four lanes run top to bottom. Guests come in at the top (FIELD.doorY) and walk down to the counter
// (FIELD.counterY). You stand behind the counter and send beers and pizzas sliding up your lane.
//
// Nothing in this file is loaded by the card game.
(function () {
  const FIELD = { w: 200, h: 300, lanes: 4, laneW: 50, doorY: 40, topY: 34, counterY: 246, cookY: 280 };

  const BEERS = ['light', 'dark'];
  const PIZZAS = ['cheese', 'pepperoni', 'supreme'];
  const ORDERS = BEERS.concat(PIZZAS);
  const ORDER_NAMES = { light: 'Light beer', dark: 'Dark beer', cheese: 'Cheese', pepperoni: 'Pepperoni', supreme: 'Supreme' };

  // the knobs to tune in playtesting
  const TUNE = {
    lives: 4,
    startLane: 1,       // 0 is the left lane
    startDelay: 1.2,    // seconds before the first guest walks in
    walkSpeed: 13,      // how fast guests walk at the start (room units a second)
    walkRamp: 0.11,     // how much faster they get every second
    walkSpeedMax: 44,
    gap: 2.7,           // seconds between guests at the start
    gapShrink: 0.013,   // each second brings them in this much closer together
    gapMin: 0.7,        // never closer than this
    spacing: 30,        // a new guest waits until the last one in that lane is this far from the door
    follow: 18,         // guests in one lane keep this far apart and do not pass each other
    itemSpeed: 300,     // how fast a beer or pizza slides up the lane
    reach: 8,           // how close an item gets to a guest before they grab it
    happySpeed: 150,    // how fast a served guest is pushed back out
    angryTime: 1.7,     // seconds an angry guest stands and yells before leaving
  };

  // Who comes in. Motley52 Players, each with their own pace and their own things to yell.
  const GUESTS = {
    goblin: { name: 'Goblin', speed: 1.15, yells: ['Too slow, pie man!', 'Goblin starve!', 'Me eat the menu then!', 'Bad tavern! Bad!'] },
    village_idiot: { name: 'Village Idiot', speed: 0.9, yells: ['I forgot what I wanted!', 'Is this the bakery?', 'My bucket is empty!', 'I will tell my goat!'] },
    rogue: { name: 'Cloaked Stranger', speed: 1, yells: ['I was never here.', 'You will regret this.', 'The shadows tip better.', 'No pie. No mercy.'] },
    hunchback: { name: 'Hunchback', speed: 0.85, yells: ['I climbed down for this?', 'The bells serve faster!', 'My back aches for nothing!', 'Sanctuary has snacks!'] },
  };
  const GUEST_TYPES = Object.keys(GUESTS);

  // how the pace builds: both of these depend only on how long the game has run
  function walkSpeed(t) { return Math.min(TUNE.walkSpeedMax, TUNE.walkSpeed + TUNE.walkRamp * t); }
  function spawnGap(t) { return Math.max(TUNE.gapMin, TUNE.gap - TUNE.gapShrink * t); }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = (list, rnd) => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];

  function newGame() {
    return {
      t: 0,
      lane: TUNE.startLane,
      beer: BEERS[0],       // what the beer button sends
      pizza: PIZZAS[0],     // what the pizza button sends
      guests: [],           // { id, lane, y, order, type, state: walk | happy | angry, wob, t, yell }
      items: [],            // { id, lane, kind, y } sliding up
      lives: TUNE.lives,
      score: 0,             // guests served
      hits: { wrong: 0, wasted: 0, angry: 0 },
      spawnIn: TUNE.startDelay,
      nextId: 1,
      over: false,
      events: [],           // things that just happened, for sounds and pop-ups. The screen empties it.
    };
  }

  // ---------- the four buttons and moving ----------
  function moveTo(s, lane) {
    if (s.over) return;
    lane = clamp(Math.round(lane), 0, FIELD.lanes - 1);
    if (lane !== s.lane) { s.lane = lane; s.events.push({ type: 'move', lane }); }
  }
  function move(s, d) { moveTo(s, s.lane + d); }
  function toggleBeer(s) { if (s.over) return; s.beer = BEERS[(BEERS.indexOf(s.beer) + 1) % BEERS.length]; s.events.push({ type: 'toggle', kind: s.beer }); }
  function togglePizza(s) { if (s.over) return; s.pizza = PIZZAS[(PIZZAS.indexOf(s.pizza) + 1) % PIZZAS.length]; s.events.push({ type: 'toggle', kind: s.pizza }); }
  function send(s, kind) {
    if (s.over) return false;
    s.items.push({ id: s.nextId++, lane: s.lane, kind, y: FIELD.counterY });
    s.events.push({ type: 'send', kind, lane: s.lane });
    return true;
  }
  function sendBeer(s) { return send(s, s.beer); }
  function sendPizza(s) { return send(s, s.pizza); }

  // ---------- lives ----------
  // why: wrong (wrong order), wasted (reached no one), angry (a guest got to the counter)
  function loseLife(s, why, info) {
    if (s.over) return;
    s.lives--; s.hits[why]++;
    s.events.push(Object.assign({ type: 'hit', why }, info));
    if (s.lives <= 0) { s.lives = 0; s.over = true; s.events.push({ type: 'over', score: s.score }); }
  }

  // ---------- guests coming in ----------
  function openLanes(s) {
    const open = [];
    for (let l = 0; l < FIELD.lanes; l++)
      if (!s.guests.some(g => g.lane === l && g.state === 'walk' && g.y < FIELD.doorY + TUNE.spacing)) open.push(l);
    return open;
  }
  function spawnGuest(s, rnd) {
    const open = openLanes(s);
    if (!open.length) return null;
    const g = { id: s.nextId++, lane: pick(open, rnd), y: FIELD.doorY, order: pick(ORDERS, rnd), type: pick(GUEST_TYPES, rnd), state: 'walk', wob: rnd() * 6.28, t: 0, yell: '' };
    s.guests.push(g);
    s.events.push({ type: 'enter', id: g.id, lane: g.lane, order: g.order });
    return g;
  }

  // move the game on by dt seconds
  function step(s, dt, rnd) {
    if (s.over) return s;
    dt = Math.min(dt, 0.1); // a long pause (tab in the background) should not teleport anything
    rnd = rnd || Math.random;
    s.t += dt;

    // the steady stream
    s.spawnIn -= dt;
    if (s.spawnIn <= 0) s.spawnIn = spawnGuest(s, rnd) ? spawnGap(s.t) : 0.2;

    // guests: walkers come down (nearest the counter first, so the ones behind can keep their distance)
    const v = walkSpeed(s.t);
    const ahead = {}; // lane -> y of the walker in front
    const walkers = s.guests.filter(g => g.state === 'walk').sort((a, b) => b.y - a.y);
    for (const g of walkers) {
      let y = g.y + v * GUESTS[g.type].speed * dt;
      if (ahead[g.lane] !== undefined) y = Math.max(g.y, Math.min(y, ahead[g.lane] - TUNE.follow));
      g.y = y; g.wob += dt * (6 + v * 0.25); ahead[g.lane] = g.y;
      if (g.y >= FIELD.counterY) {
        g.y = FIELD.counterY; g.state = 'angry'; g.t = 0; g.yell = pick(GUESTS[g.type].yells, rnd);
        loseLife(s, 'angry', { lane: g.lane, id: g.id, yell: g.yell });
        if (s.over) return s;
      }
    }
    for (const g of s.guests) {
      if (g.state === 'happy') g.y -= TUNE.happySpeed * dt;
      else if (g.state === 'angry') g.t += dt;
    }
    s.guests = s.guests.filter(g => !(g.state === 'happy' && g.y <= FIELD.doorY - 8) && !(g.state === 'angry' && g.t >= TUNE.angryTime));

    // beers and pizzas slide up. Each one goes to the first walking guest it meets in its lane.
    const gone = new Set();
    for (const it of s.items) {
      it.y -= TUNE.itemSpeed * dt;
      let g = null;
      for (const c of s.guests) if (c.lane === it.lane && c.state === 'walk' && c.y >= it.y - TUNE.reach && (!g || c.y > g.y)) g = c;
      if (g) {
        gone.add(it.id);
        if (g.order === it.kind) {
          g.state = 'happy'; g.t = 0; s.score++;
          s.events.push({ type: 'served', lane: g.lane, id: g.id, kind: it.kind, y: g.y });
        } else loseLife(s, 'wrong', { lane: it.lane, kind: it.kind, wanted: g.order, y: g.y });
      } else if (it.y <= FIELD.topY) {
        gone.add(it.id);
        loseLife(s, 'wasted', { lane: it.lane, kind: it.kind, y: FIELD.topY });
      }
      if (s.over) break;
    }
    s.items = s.items.filter(it => !gone.has(it.id));
    return s;
  }

  const api = { FIELD, TUNE, BEERS, PIZZAS, ORDERS, ORDER_NAMES, GUESTS, GUEST_TYPES, walkSpeed, spawnGap, newGame, moveTo, move, toggleBeer, togglePizza, send, sendBeer, sendPizza, openLanes, spawnGuest, step };
  if (typeof window !== 'undefined') window.TAVERN_PIZZA = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
