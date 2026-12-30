// Pizza Tavern: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// The room is FIELD.w wide and FIELD.h tall, in "room units". (0, 0) is the top left, y grows downward.
// Four lanes run top to bottom. Guests come in at the top (FIELD.doorY) and walk down to the counter
// (FIELD.counterY). You stand behind the counter and send beers and pizzas sliding up your lane.
//
// The menu has five items. Tap one to start it: a beer takes TUNE.pourTime to pour, a pizza TUNE.cookTime to
// fire (a supreme takes TUNE.supremeTime). When it is ready, tap it again to send it. You hold one beer and one pizza at a time.
//
// Guests come in waves. Each wave is a level: the room fills, you clear it, and after a short break the next,
// bigger wave walks in. You stay in each place for TUNE.wavesPerPlace waves, then move on to the next place.
// Goblins and Cloaked Strangers turn up everywhere. The other two guests belong to the place.
//
// Now and then the King comes through, once per place at most. He wants four things. Serve him all four and your
// lives are refilled. Send him anything he did not ask for, or let him reach the counter still waiting, and you
// are put to death: the game ends on the spot.
//
// Most guests want one thing. Now and then one wants a beer and a pizza, and is only served once they have both.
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
    startDelay: 1.5,    // seconds before level 1 starts
    pourTime: 1,        // seconds to pour a beer
    cookTime: 2,        // seconds to fire a cheese or pepperoni pizza
    supremeTime: 3,     // seconds to fire a supreme pizza
    walkSpeed: 8.125,   // how fast guests walk on level 1 (room units a second)
    walkPerLevel: 0.4,  // how much faster they walk each level
    walkSpeedMax: 25,
    beerShare: 2 / 3,   // of guests who want one thing, this share want a beer (2 beer orders for every pizza order)
    comboChance: 0.12,  // this share of guests want a beer and a pizza
    // guests come in waves. One wave is one level: clear the room and you move on to the next place.
    waveFirst: 7,       // guests in level 1
    wavePerLevel: 3,    // extra guests each level
    waveGap: 1.7,       // seconds between guests walking in, level 1
    waveGapShrink: 0.1, // each level brings them in this much closer together
    waveGapMin: 0.8,    // never closer than this
    breakTime: 3.5,     // seconds of quiet between levels
    wavesPerPlace: 2,   // waves you play in each place before moving on
    kingFromLevel: 2,   // the King never comes on a level before this one
    kingChance: 0.4,    // the chance the King comes through on a wave. Only one King per visit to a place.
                        // (places marked kingAlways: he always comes, on one of the waves there)
    kingBeers: 2,       // the King wants this many beers...
    kingPizzas: 2,      // ...and this many pizzas
    kingRoom: 10,       // the guest behind the King hangs back this much further, so his big order can be read
    spacing: 44,        // a new guest waits until the last one in that lane is this far from the door
    follow: 44,         // guests in one lane keep this far apart and do not pass each other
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
    war_orc: { name: 'War Orc', speed: 0.95, yells: ['Orc smash menu!', 'War waits for no pie!', 'Weak service. Weak!', 'I raid the kitchen next!'] },
    barbarian: { name: 'Barbarian', speed: 1.05, yells: ['Barbarian hungry!', 'I crush your oven!', 'No meat? No mercy!', 'I eat the table then!'] },
    dark_wizard: { name: 'Dark Wizard', speed: 0.9, yells: ['A curse on your oven!', 'I foresaw this failure.', 'May your dough never rise!', 'Darkness take this shop!'] },
    red_mage: { name: 'Red Mage', speed: 1, yells: ['I could conjure it faster!', 'My mana for a mug!', 'Fireball the kitchen!', 'No tip. Only flames.'] },
    jester: { name: 'Jester', speed: 1.1, yells: ['The joke is on me!', 'No pie? What a jest!', 'Even I am not laughing!', 'Slowest act at court!'] },
    castle_guard: { name: 'Castle Guard', speed: 0.85, yells: ['My watch is nearly over!', 'To the stocks with you!', 'I guard on an empty belly!', 'Halt! Where is my order?'] },
    // the King is not a regular: he is never picked as an ordinary guest. See TUNE.king*.
    king: { name: 'The King', speed: 0.6, king: true, yells: ['Guards! Seize the cook!', 'You starve your King?', 'To the dungeon with you!', 'The crown is not amused.'] },
  };
  const GUEST_TYPES = Object.keys(GUESTS).filter(t => !GUESTS[t].king);
  const EVERYWHERE = ['goblin', 'rogue']; // these two visit every place

  // how each level plays: more guests, closer together, walking a little faster
  function waveSize(n) { return TUNE.waveFirst + TUNE.wavePerLevel * (n - 1); }
  function waveGap(n) { return Math.max(TUNE.waveGapMin, TUNE.waveGap - TUNE.waveGapShrink * (n - 1)); }
  function walkSpeed(n) { return Math.min(TUNE.walkSpeedMax, TUNE.walkSpeed + TUNE.walkPerLevel * (Math.max(1, n) - 1)); }

  // The places you work through, TUNE.wavesPerPlace waves in each. After the last one they come round again, busier.
  // key picks the room the screen draws. locals are the two guests who only come to this place.
  const PLACES = [
    { key: 'tavern', name: 'Motley Tavern', locals: ['village_idiot', 'hunchback'] },
    { key: 'market', name: 'Goblin Market', locals: ['war_orc', 'barbarian'] },
    { key: 'tower', name: 'Wizard Tower', locals: ['dark_wizard', 'red_mage'] },
    { key: 'castle', name: 'Castle Hall', locals: ['jester', 'castle_guard'], kingAlways: true },
  ];
  function placeIndex(n) { return Math.floor((Math.max(1, n) - 1) / TUNE.wavesPerPlace) % PLACES.length; }
  function placeOf(n) { return PLACES[placeIndex(n)]; }
  function placeName(n) { return placeOf(n).name; }
  function waveInPlace(n) { return (Math.max(1, n) - 1) % TUNE.wavesPerPlace + 1; } // 1 = first wave here
  function guestsAt(n) { return EVERYWHERE.concat(placeOf(n).locals); }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = (list, rnd) => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];

  function newGame() {
    return {
      t: 0,
      lane: TUNE.startLane,
      beer: { kind: null, left: 0 },   // the one beer you hold: which kind, and seconds left to pour (0 = ready)
      pizza: { kind: null, left: 0 },  // the one pizza you hold: which kind, and seconds left to fire (0 = ready)
      guests: [],           // { id, lane, y, wants: [what they still want], got: [what they have], type, state: walk | happy | angry, wob, t, yell }
      items: [],            // { id, lane, kind, y } sliding up
      lives: TUNE.lives,
      score: 0,             // guests served
      hits: { wrong: 0, wasted: 0, angry: 0, king: 0 },
      level: 0,             // the level now playing (0 before the first)
      cleared: 0,           // levels cleared
      toSpawn: 0,           // guests of this wave still to walk in
      spawnIn: 0,           // seconds until the next one does
      kingIn: -1,           // ordinary guests still to walk in before the King does (-1 = no King this wave)
      kingHere: false,      // true once the King has come through on this visit to this place
      kings: 0,             // times you have served the King
      executed: false,      // true if the King had you put to death
      breakIn: TUNE.startDelay, // seconds until the next level starts (above 0 means we are between levels)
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
  // the two arrow buttons: one lane left or right. Going off one end brings you round to the other.
  function move(s, d) { moveTo(s, ((s.lane + d) % FIELD.lanes + FIELD.lanes) % FIELD.lanes); }
  const isBeer = kind => BEERS.includes(kind);
  const slotOf = (s, kind) => isBeer(kind) ? s.beer : s.pizza;
  const loadTime = kind => isBeer(kind) ? TUNE.pourTime : kind === 'supreme' ? TUNE.supremeTime : TUNE.cookTime;
  // what a menu item is doing right now: idle | loading | ready
  function itemState(s, kind) { const sl = slotOf(s, kind); return sl.kind !== kind ? 'idle' : sl.left > 0 ? 'loading' : 'ready'; }
  // how far along it is, 0 to 1 (for the clock on the button)
  function progress(s, kind) { const sl = slotOf(s, kind); return sl.kind !== kind ? 0 : 1 - sl.left / loadTime(kind); }
  // Tap a menu item. Idle: start pouring or firing it (this replaces the other beer, or the other pizza, if you
  // had one going or ready). Loading: nothing, it is not ready yet. Ready: send it up your lane.
  function tap(s, kind) {
    if (s.over || !ORDERS.includes(kind)) return 'none';
    const sl = slotOf(s, kind), st = itemState(s, kind);
    if (st === 'loading') { s.events.push({ type: 'wait', kind }); return 'wait'; }
    if (st === 'ready') { sl.kind = null; sl.left = 0; send(s, kind); return 'send'; }
    const dropped = sl.kind;
    sl.kind = kind; sl.left = loadTime(kind);
    s.events.push({ type: 'load', kind, dropped });
    return 'load';
  }
  function send(s, kind) {
    if (s.over) return false;
    s.items.push({ id: s.nextId++, lane: s.lane, kind, y: FIELD.counterY });
    s.events.push({ type: 'send', kind, lane: s.lane });
    return true;
  }

  // ---------- lives ----------
  // why: wrong (wrong order), wasted (reached no one), angry (a guest got to the counter)
  function loseLife(s, why, info) {
    if (s.over) return;
    s.lives--; s.hits[why]++;
    s.events.push(Object.assign({ type: 'hit', why }, info));
    if (s.lives <= 0) { s.lives = 0; s.over = true; s.events.push({ type: 'over', score: s.score }); }
  }

  // the King got something he did not ask for: no lives left, whatever you had
  function execute(s, info) {
    if (s.over) return;
    s.lives = 0; s.hits.king++; s.executed = true; s.over = true;
    s.events.push(Object.assign({ type: 'hit', why: 'king' }, info));
    s.events.push({ type: 'over', score: s.score, by: 'king' });
  }

  // ---------- guests coming in ----------
  function openLanes(s) {
    const open = [];
    for (let l = 0; l < FIELD.lanes; l++)
      if (!s.guests.some(g => g.lane === l && g.state === 'walk' && g.y < FIELD.doorY + TUNE.spacing)) open.push(l);
    return open;
  }
  // what a new guest wants: usually one thing (a beer twice as often as a pizza), now and then a beer and a pizza
  function pickOrder(rnd) {
    if (rnd() < TUNE.comboChance) return [pick(BEERS, rnd), pick(PIZZAS, rnd)];
    return [rnd() < TUNE.beerShare ? pick(BEERS, rnd) : pick(PIZZAS, rnd)];
  }
  // the King's order: beers first, then pizzas. He may ask for two of the same.
  function kingOrder(rnd) {
    const w = [];
    for (let i = 0; i < TUNE.kingBeers; i++) w.push(pick(BEERS, rnd));
    for (let i = 0; i < TUNE.kingPizzas; i++) w.push(pick(PIZZAS, rnd));
    return w;
  }
  function spawnGuest(s, rnd, king) {
    const open = openLanes(s);
    if (!open.length) return null;
    const g = { id: s.nextId++, lane: pick(open, rnd), y: FIELD.doorY, wants: king ? kingOrder(rnd) : pickOrder(rnd), got: [], type: king ? 'king' : pick(guestsAt(s.level), rnd), state: 'walk', wob: rnd() * 6.28, t: 0, yell: '' };
    s.guests.push(g);
    s.events.push({ type: 'enter', id: g.id, lane: g.lane, wants: g.wants.slice(), king: !!king });
    return g;
  }
  // does the King come through on this wave, and after how many ordinary guests? -1 = not this wave
  // had: he has already come through on this visit to this place, so not again
  function kingSlot(level, rnd, had) {
    if (level < TUNE.kingFromLevel || had) return -1;
    if (placeOf(level).kingAlways) { if (waveInPlace(level) < TUNE.wavesPerPlace && rnd() < 0.5) return -1; } // one of the waves here, and the last if not before
    else if (rnd() >= TUNE.kingChance) return -1;
    const n = waveSize(level);
    return 2 + Math.min(n - 4, Math.floor(rnd() * (n - 3))); // never the first two in, never the last
  }

  // move the game on by dt seconds
  function step(s, dt, rnd) {
    if (s.over) return s;
    dt = Math.min(dt, 0.1); // a long pause (tab in the background) should not teleport anything
    rnd = rnd || Math.random;
    s.t += dt;

    // pouring and firing
    for (const sl of [s.beer, s.pizza]) if (sl.kind && sl.left > 0) { sl.left = Math.max(0, sl.left - dt); if (sl.left === 0) s.events.push({ type: 'ready', kind: sl.kind }); }

    // the waves
    if (s.breakIn > 0) {
      s.breakIn -= dt;
      if (s.breakIn <= 0) {
        s.breakIn = 0; s.level++; s.toSpawn = waveSize(s.level); s.spawnIn = 0;
        if (waveInPlace(s.level) === 1) s.kingHere = false; // a new place
        s.kingIn = kingSlot(s.level, rnd, s.kingHere); if (s.kingIn >= 0) s.kingHere = true;
        s.events.push({ type: 'level', level: s.level, place: placeName(s.level), wave: waveInPlace(s.level), guests: s.toSpawn });
      }
    } else if (s.toSpawn > 0 || s.kingIn >= 0) {
      s.spawnIn -= dt;
      if (s.spawnIn <= 0) {
        const king = s.kingIn === 0 || s.toSpawn === 0; // the King is extra: he is not counted in the wave
        if (spawnGuest(s, rnd, king)) { if (king) s.kingIn = -1; else { s.toSpawn--; if (s.kingIn > 0) s.kingIn--; } s.spawnIn = waveGap(s.level); }
        else s.spawnIn = 0.15;
      }
    } else if (s.guests.length === 0) { // the wave is in and the room is empty: level cleared
      s.cleared++; s.breakIn = TUNE.breakTime;
      s.events.push({ type: 'cleared', level: s.level, next: placeName(s.level + 1), moving: placeIndex(s.level + 1) !== placeIndex(s.level) });
    }

    // guests: walkers come down (nearest the counter first, so the ones behind can keep their distance)
    const v = walkSpeed(s.level);
    const ahead = {}; // lane -> y of the walker in front
    const walkers = s.guests.filter(g => g.state === 'walk').sort((a, b) => b.y - a.y);
    for (const g of walkers) {
      let y = g.y + v * GUESTS[g.type].speed * dt;
      if (ahead[g.lane] !== undefined) y = Math.max(g.y, Math.min(y, ahead[g.lane] - TUNE.follow));
      g.y = y; g.wob += dt * (6 + v * 0.25); ahead[g.lane] = g.y - (g.type === 'king' ? TUNE.kingRoom : 0);
      if (g.y >= FIELD.counterY) {
        g.y = FIELD.counterY; g.state = 'angry'; g.t = 0; g.yell = pick(GUESTS[g.type].yells, rnd);
        if (g.type === 'king') execute(s, { lane: g.lane, id: g.id, yell: g.yell, waited: true, y: g.y }); // you kept the King waiting
        else loseLife(s, 'angry', { lane: g.lane, id: g.id, yell: g.yell });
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
        if (g.wants.includes(it.kind)) {
          g.wants.splice(g.wants.indexOf(it.kind), 1); g.got.push(it.kind);
          if (g.wants.length) s.events.push({ type: 'part', lane: g.lane, id: g.id, kind: it.kind, y: g.y }); // one down, one to go
          else {
            g.state = 'happy'; g.t = 0; s.score++; s.events.push({ type: 'served', lane: g.lane, id: g.id, kind: it.kind, y: g.y, king: g.type === 'king' });
            if (g.type === 'king') { const back = TUNE.lives - s.lives; s.lives = TUNE.lives; s.kings++; s.events.push({ type: 'healed', lane: g.lane, y: g.y, back }); } // the King is pleased
          }
        } else if (g.type === 'king') execute(s, { lane: it.lane, kind: it.kind, wanted: g.wants.slice(), y: g.y });
        else loseLife(s, 'wrong', { lane: it.lane, kind: it.kind, wanted: g.wants.slice(), y: g.y });
      } else if (it.y <= FIELD.topY) {
        gone.add(it.id);
        loseLife(s, 'wasted', { lane: it.lane, kind: it.kind, y: FIELD.topY });
      }
      if (s.over) break;
    }
    s.items = s.items.filter(it => !gone.has(it.id));
    return s;
  }

  const api = { FIELD, TUNE, BEERS, PIZZAS, ORDERS, ORDER_NAMES, GUESTS, GUEST_TYPES, EVERYWHERE, walkSpeed, waveSize, waveGap, PLACES, placeName, placeIndex, placeOf, waveInPlace, guestsAt, kingOrder, kingSlot, newGame, moveTo, move, isBeer, loadTime, itemState, progress, tap, send, openLanes, pickOrder, spawnGuest, step };
  if (typeof window !== 'undefined') window.TAVERN_PIZZA = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
