// Tavern trebuchet: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// The field is FIELD.w wide and FIELD.h tall, in "field units". (0, 0) is the top left, y grows downward.
// Zombies come in at the top and walk down. The trebuchet rolls left and right along FIELD.trebY near the bottom.
// A zombie that reaches FIELD.wallY gets to the trebuchet and costs a life.
//
// Nothing in this file is loaded by the card game.
(function () {
  const FIELD = { w: 360, h: 560, trebY: 505, wallY: 470, edge: 34 };

  // the knobs to tune in playtesting
  const TUNE = {
    moveSpeed: 150,   // how fast the orcs push the trebuchet (field units a second)
    reload: 2.5,      // seconds between rocks
    notches: 5,       // lever steps
    nearest: 95,      // how far notch 1 throws (field units up the field from the trebuchet)
    step: 88,         // how much further each notch throws
    flightBase: 0.55, // seconds in the air for the shortest throw
    flightPer: 0.0012,// extra seconds per field unit of distance
    blast: 40,        // blast radius of a landing rock
    zombieR: 10,      // how big a zombie is (counts toward being caught in the blast)
    lives: 3,
    firstWave: 5,     // zombies in wave 1
    perWave: 2,       // extra zombies each wave
    gap: 1.6,         // seconds between zombies coming in, wave 1
    minGap: 0.55,     // never closer than this
    gapShrink: 0.1,   // each wave brings them in this much faster
    speed: 20,        // zombie walking speed, wave 1
    speedPerWave: 2.2,
    maxSpeed: 48,
    breakTime: 3,     // seconds between waves
    startDelay: 1.5,  // seconds before wave 1
  };

  // where a rock thrown from the trebuchet lands, for each lever notch (1 to 5)
  function throwDistance(notch) { return TUNE.nearest + (notch - 1) * TUNE.step; }
  function landY(notch) { return FIELD.trebY - throwDistance(notch); }
  function flightTime(notch) { return TUNE.flightBase + TUNE.flightPer * throwDistance(notch); }

  // how each wave plays
  function waveSize(n) { return TUNE.firstWave + TUNE.perWave * (n - 1); }
  function waveSpeed(n) { return Math.min(TUNE.maxSpeed, TUNE.speed + TUNE.speedPerWave * (n - 1)); }
  function waveGap(n) { return Math.max(TUNE.minGap, TUNE.gap - TUNE.gapShrink * (n - 1)); }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function newGame() {
    return {
      t: 0,
      x: FIELD.w / 2,        // trebuchet position
      moving: 0,             // -1 left, 0 still, 1 right (for the orcs' legs)
      notch: 3,
      reload: 0,             // seconds left until the next rock is ready
      rocks: [],             // { x, fromY, toY, t, T }
      zombies: [],           // { id, x, y, speed, wob }
      blasts: [],            // { x, y, t, hits } for the screen
      lives: TUNE.lives,
      score: 0,              // zombies destroyed
      wave: 0,               // the wave now playing (0 before the first)
      wavesCleared: 0,
      toSpawn: 0,            // zombies of this wave still to come in
      spawnIn: 0,            // seconds until the next one does
      breakIn: TUNE.startDelay, // seconds until the next wave starts (when > 0, we are between waves)
      nextId: 1,
      over: false,
      events: [],            // things that just happened, for sounds and banners. The screen empties it.
    };
  }

  function ready(s) { return !s.over && s.reload <= 0; }

  function lever(s, d) {
    if (s.over) return;
    const n = clamp(s.notch + d, 1, TUNE.notches);
    if (n !== s.notch) { s.notch = n; s.events.push({ type: 'lever', notch: n }); }
  }

  function fire(s) {
    if (!ready(s)) return false;
    s.rocks.push({ x: s.x, fromY: FIELD.trebY, toY: landY(s.notch), t: 0, T: flightTime(s.notch), notch: s.notch });
    s.reload = TUNE.reload;
    s.events.push({ type: 'fire' });
    return true;
  }

  // a rock lands at (x, y): every zombie inside the blast is gone
  function blast(s, x, y) {
    const reach = TUNE.blast + TUNE.zombieR;
    const before = s.zombies.length;
    s.zombies = s.zombies.filter(z => Math.hypot(z.x - x, z.y - y) > reach);
    const hits = before - s.zombies.length;
    s.score += hits;
    s.blasts.push({ x, y, t: 0, hits });
    s.events.push({ type: 'land', x, y, hits });
    return hits;
  }

  function spawnZombie(s, rnd) {
    const m = FIELD.edge;
    s.zombies.push({ id: s.nextId++, x: m + rnd() * (FIELD.w - 2 * m), y: -14, speed: waveSpeed(s.wave) * (0.85 + rnd() * 0.3), wob: rnd() * 6.28 });
  }

  // move the game on by dt seconds. input: { left, right } held this frame.
  function step(s, dt, input, rnd) {
    if (s.over) return s;
    dt = Math.min(dt, 0.1); // a long pause (tab in the background) should not teleport anything
    input = input || {};
    s.t += dt;

    // the orcs push
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    s.moving = dir;
    s.x = clamp(s.x + dir * TUNE.moveSpeed * dt, FIELD.edge, FIELD.w - FIELD.edge);

    // reloading
    if (s.reload > 0) { s.reload = Math.max(0, s.reload - dt); if (s.reload === 0) s.events.push({ type: 'ready' }); }

    // rocks in the air
    for (const r of s.rocks) r.t += dt;
    const landed = s.rocks.filter(r => r.t >= r.T);
    s.rocks = s.rocks.filter(r => r.t < r.T);
    for (const r of landed) blast(s, r.x, r.toY);

    // blasts fade (screen only)
    for (const b of s.blasts) b.t += dt;
    s.blasts = s.blasts.filter(b => b.t < 1.2);

    // waves
    if (s.breakIn > 0) {
      s.breakIn -= dt;
      if (s.breakIn <= 0) {
        s.breakIn = 0; s.wave++; s.toSpawn = waveSize(s.wave); s.spawnIn = 0;
        s.events.push({ type: 'wave', wave: s.wave });
      }
    } else {
      s.spawnIn -= dt;
      while (s.toSpawn > 0 && s.spawnIn <= 0) { spawnZombie(s, rnd); s.toSpawn--; s.spawnIn += waveGap(s.wave); }
    }

    // zombies walk
    for (const z of s.zombies) { z.y += z.speed * dt; z.wob += dt * 6; }
    const through = s.zombies.filter(z => z.y >= FIELD.wallY);
    if (through.length) {
      s.zombies = s.zombies.filter(z => z.y < FIELD.wallY);
      s.lives = Math.max(0, s.lives - through.length);
      for (const z of through) s.events.push({ type: 'hurt', x: z.x });
      if (s.lives === 0) { s.over = true; s.rocks = []; s.events.push({ type: 'over', score: s.score, waves: s.wavesCleared }); return s; }
    }

    // wave cleared?
    if (s.wave > 0 && s.breakIn === 0 && s.toSpawn === 0 && s.zombies.length === 0) {
      s.wavesCleared = s.wave;
      s.breakIn = TUNE.breakTime;
      s.events.push({ type: 'cleared', wave: s.wave });
    }
    return s;
  }

  // where a rock in the air is, for drawing. p goes 0 to 1. lift is how high above the ground it is.
  function rockAt(r) {
    const p = clamp(r.t / r.T, 0, 1);
    const groundY = r.fromY + (r.toY - r.fromY) * p;
    const lift = 4 * (40 + (r.fromY - r.toY) * 0.35) * p * (1 - p);
    return { x: r.x, groundY, lift, p };
  }

  const api = { FIELD, TUNE, throwDistance, landY, flightTime, waveSize, waveSpeed, waveGap, newGame, ready, lever, fire, blast, step, rockAt };
  if (typeof window !== 'undefined') window.TAVERN_TREBUCHET = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
