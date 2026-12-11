// Tavern trebuchet: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// The field is FIELD.w wide and FIELD.h tall, in "field units". (0, 0) is the top left, y grows downward.
// Enemies come in at the top and walk down (skeletons rise out of the ground instead).
// The trebuchet rolls left and right along FIELD.trebY near the bottom.
// An enemy that reaches FIELD.wallY gets to the trebuchet and costs a life.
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
    blast: 40,        // blast radius of a plain rock
    zombieR: 10,      // how big a zombie is (kept for older checks; see KINDS)
    lives: 3,
    firstWave: 5,     // enemies in wave 1
    perWave: 2,       // extra enemies each wave
    gap: 1.6,         // seconds between enemies coming in, wave 1
    minGap: 0.55,     // never closer than this
    gapShrink: 0.1,   // each wave brings them in this much faster
    speed: 20,        // zombie walking speed, wave 1. Other kinds walk at a multiple of this.
    speedPerWave: 2.2,
    maxSpeed: 48,
    breakTime: 3,     // seconds between waves
    startDelay: 1.5,  // seconds before wave 1

    // skeletons
    skeletonFirst: 6,     // seconds into wave 1 before the first skeleton
    skeletonMin: 9,       // then one every 9 to 15 seconds while a wave is on
    skeletonMax: 15,
    riseTime: 1.2,        // seconds to climb out of the ground
    riseTop: 90,          // skeletons rise somewhere between these two lines
    riseBottom: 310,

    // power-ups. Every special enemy (not plain zombies) drops one where it falls. Land a shot on it to take it.
    // One at a time; a new one replaces the old and restarts the clock.
    dropLife: 10,         // seconds a dropped power-up stays on the field
    dropR: 12,            // how big a dropped power-up is (counts toward a shot reaching it)
    powerTime: 15,        // seconds a power-up lasts
    fireR: 46,            // size of the burning patch a fire rock leaves
    fireLife: 10,         // seconds the patch burns
    burnEvery: 0.5,       // an enemy standing in fire loses 1 health this often
    iceReload: 0.35,      // snowballs fire on their own this often
    iceBlast: 24,         // snowball hit size
    freezeTime: 3.5,      // seconds an enemy stays frozen
    bombBlast: 95,        // bomb hit size
    bombDamage: 2,        // bombs hit twice as hard
    bombsPerWave: 3,      // bombs in hand at the start of every wave (unused ones are not carried over). Thrown with their own button.
    mudR: 52,             // size of the mud a water balloon leaves
    mudLife: 10,          // seconds the mud lasts
    mudSlow: 0.5,         // everything walking through mud moves at this much of its speed
  };

  // the enemies. speed is a multiple of the wave's zombie speed. points = health.
  const KINDS = {
    zombie:     { hp: 1, r: 10, speed: 1,    from: 1 },
    ghost:      { hp: 1, r: 9,  speed: 1.5,  from: 2, weight: 0.25, drops: true },
    troll:      { hp: 2, r: 15, speed: 0.55, from: 3, weight: 0.2,  drops: true },
    stoneTroll: { hp: 3, r: 17, speed: 0.45, from: 6, weight: 0.12, drops: true },
    skeleton:   { hp: 1, r: 9,  speed: 0.9, drops: true }, // never walks in from the top: rises on its own timer
  };
  const POWERS = ['fire', 'ice', 'water']; // bombs are no longer a power-up: you get 3 every wave (Dec 11)

  // where a rock thrown from the trebuchet lands, for each lever notch (1 to 5)
  function throwDistance(notch) { return TUNE.nearest + (notch - 1) * TUNE.step; }
  function landY(notch) { return FIELD.trebY - throwDistance(notch); }
  function flightTime(notch) { return TUNE.flightBase + TUNE.flightPer * throwDistance(notch); }

  // how each wave plays
  function waveSize(n) { return TUNE.firstWave + TUNE.perWave * (n - 1); }
  function waveSpeed(n) { return Math.min(TUNE.maxSpeed, TUNE.speed + TUNE.speedPerWave * (n - 1)); }
  function waveGap(n) { return Math.max(TUNE.minGap, TUNE.gap - TUNE.gapShrink * (n - 1)); }
  // which kind walks in next. Zombies always weigh 1; the others join from their wave.
  function pickKind(wave, rnd) {
    const opts = [['zombie', 1]];
    for (const k of ['ghost', 'troll', 'stoneTroll']) if (wave >= KINDS[k].from) opts.push([k, KINDS[k].weight]);
    let x = rnd() * opts.reduce((a, o) => a + o[1], 0);
    for (const [k, w] of opts) { if (x < w) return k; x -= w; }
    return 'zombie';
  }

  // what the trebuchet throws right now
  function ammo(s) { return s.power ? s.power.kind : 'rock'; }
  function reloadTime(s) { return ammo(s) === 'ice' ? TUNE.iceReload : TUNE.reload; }
  function blastSize(kind) { return kind === 'bomb' ? TUNE.bombBlast : kind === 'ice' ? TUNE.iceBlast : TUNE.blast; }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function newGame(opts) {
    opts = opts || {};
    const startWave = Math.max(1, Math.floor(opts.wave || 1));
    return {
      t: 0,
      x: FIELD.w / 2,        // trebuchet position
      moving: 0,             // -1 left, 0 still, 1 right (for the orcs' legs)
      notch: 3,
      reload: 0,             // seconds left until the next shot is ready
      reloadFull: TUNE.reload, // how long this reload is (for the bar)
      rocks: [],             // { x, fromY, toY, t, T, kind }
      zombies: [],           // every enemy: { id, kind, x, y, speed, hp, maxHp, r, wob, frozen, rise, burn }
      blasts: [],            // { x, y, t, kills, kind } for the screen
      fires: [],             // burning patches { x, y, r, t, life }
      muds: [],              // mud left by water balloons { x, y, r, t, life }
      bombs: TUNE.bombsPerWave, // bombs in hand; back to 3 when each wave starts
      drops: [],             // power-ups lying on the field { id, kind, x, y, t, life }
      power: null,           // { kind, left }
      lives: TUNE.lives,
      score: 0,              // points: 1 per health point of each enemy destroyed
      kills: 0,
      wave: startWave - 1,   // the wave now playing (0 before the first)
      wavesCleared: startWave - 1,
      toSpawn: 0,            // enemies of this wave still to walk in
      spawnIn: 0,            // seconds until the next one does
      skeletonIn: TUNE.skeletonFirst,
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
    const kind = ammo(s);
    s.rocks.push({ x: s.x, fromY: FIELD.trebY, toY: landY(s.notch), t: 0, T: flightTime(s.notch), notch: s.notch, kind });
    s.reload = s.reloadFull = reloadTime(s);
    s.events.push({ type: 'fire', kind });
    return true;
  }

  // throw one of the wave's bombs, from the bomb button. It goes where a rock would, and the trebuchet has to
  // be loaded, except while snowballs are firing on their own (they would never leave it a turn).
  function canBomb(s) { return !s.over && s.bombs > 0 && (s.reload <= 0 || ammo(s) === 'ice'); }
  function bomb(s) {
    if (!canBomb(s)) return false;
    s.bombs--;
    s.rocks.push({ x: s.x, fromY: FIELD.trebY, toY: landY(s.notch), t: 0, T: flightTime(s.notch), notch: s.notch, kind: 'bomb' });
    s.reload = s.reloadFull = reloadTime(s);
    s.events.push({ type: 'fire', kind: 'bomb', bombs: s.bombs });
    return true;
  }

  function makeEnemy(s, kind, x, y) {
    const k = KINDS[kind];
    return { id: s.nextId++, kind, x, y, speed: 0, hp: k.hp, maxHp: k.hp, r: k.r, wob: 0, frozen: 0, rise: 0, burn: 0 };
  }

  function randomPower(rnd) { return POWERS[Math.floor(rnd() * POWERS.length) % POWERS.length]; }
  function givePower(s, kind, x, y) {
    s.power = { kind, left: TUNE.powerTime };
    if (s.reload > reloadTime(s)) s.reload = s.reloadFull = reloadTime(s);
    s.events.push({ type: 'power', kind, x, y });
  }

  // take health off one enemy. Returns true if that finished it.
  function hurt(s, z, dmg, rnd) {
    z.hp -= dmg;
    if (z.hp > 0) return false;
    s.score += z.maxHp; s.kills++;
    s.events.push({ type: 'kill', kind: z.kind, x: z.x, y: z.y, points: z.maxHp });
    if (KINDS[z.kind] && KINDS[z.kind].drops) {
      const d = { id: s.nextId++, kind: randomPower(rnd || Math.random), x: z.x, y: z.y, t: 0, life: TUNE.dropLife };
      s.drops.push(d); s.events.push({ type: 'drop', kind: d.kind, x: d.x, y: d.y });
    }
    return true;
  }

  // a shot lands at (x, y). kind is 'rock', 'fire', 'ice', 'water' or 'bomb'. Returns how many enemies it finished.
  // A water balloon hits like a rock and leaves mud.
  function blast(s, x, y, kind, rnd) {
    kind = kind || 'rock';
    const size = blastSize(kind), dmg = kind === 'bomb' ? TUNE.bombDamage : 1;
    let kills = 0, hit = 0;
    const left = [];
    for (const z of s.zombies) {
      const r = z.r != null ? z.r : TUNE.zombieR;
      if (Math.hypot(z.x - x, z.y - y) > size + r) { left.push(z); continue; }
      hit++;
      if (z.hp == null) { z.hp = z.maxHp = 1; }
      if (hurt(s, z, dmg, rnd)) kills++;
      else { left.push(z); if (kind === 'ice') z.frozen = TUNE.freezeTime; }
    }
    s.zombies = left;
    // a power-up lying where it lands is picked up (one dropped by this very shot is not: it has t 0)
    let got = null;
    s.drops = s.drops.filter(d => { if (d.t > 0 && Math.hypot(d.x - x, d.y - y) <= size + TUNE.dropR) { got = d; return false; } return true; });
    if (got) givePower(s, got.kind, got.x, got.y);
    if (kind === 'fire') s.fires.push({ x, y, r: TUNE.fireR, t: 0, life: TUNE.fireLife });
    if (kind === 'water') s.muds.push({ x, y, r: TUNE.mudR, t: 0, life: TUNE.mudLife });
    s.blasts.push({ x, y, t: 0, kills, kind });
    s.events.push({ type: 'land', x, y, kind, kills, hits: kills, hit });
    return kills;
  }

  function spawnWalker(s, rnd) {
    const m = FIELD.edge, kind = pickKind(s.wave, rnd);
    const z = makeEnemy(s, kind, m + rnd() * (FIELD.w - 2 * m), -14);
    z.speed = waveSpeed(s.wave) * KINDS[kind].speed * (0.85 + rnd() * 0.3);
    z.wob = rnd() * 6.28;
    s.zombies.push(z);
  }

  function raiseSkeleton(s, rnd) {
    const m = FIELD.edge;
    const z = makeEnemy(s, 'skeleton', m + rnd() * (FIELD.w - 2 * m), TUNE.riseTop + rnd() * (TUNE.riseBottom - TUNE.riseTop));
    z.speed = waveSpeed(s.wave) * KINDS.skeleton.speed;
    z.rise = TUNE.riseTime; z.wob = rnd() * 6.28;
    s.zombies.push(z);
    s.events.push({ type: 'rise', x: z.x, y: z.y });
  }

  // move the game on by dt seconds. input: { left, right } held this frame.
  function step(s, dt, input, rnd) {
    if (s.over) return s;
    dt = Math.min(dt, 0.1); // a long pause (tab in the background) should not teleport anything
    input = input || {};
    rnd = rnd || Math.random;
    s.t += dt;

    // the orcs push
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    s.moving = dir;
    s.x = clamp(s.x + dir * TUNE.moveSpeed * dt, FIELD.edge, FIELD.w - FIELD.edge);

    // power-up clock
    if (s.power) { s.power.left -= dt; if (s.power.left <= 0) { s.events.push({ type: 'powerEnd', kind: s.power.kind }); s.power = null; } }

    // dropped power-ups wait, then fade away
    for (const d of s.drops) d.t += dt;
    s.drops = s.drops.filter(d => { if (d.t < d.life) return true; s.events.push({ type: 'dropGone', x: d.x, y: d.y }); return false; });

    // snowballs fire on their own
    if (s.power && s.power.kind === 'ice' && s.reload <= 0) fire(s);

    // reloading
    if (s.reload > 0) { s.reload = Math.max(0, s.reload - dt); if (s.reload === 0) s.events.push({ type: 'ready' }); }

    // shots in the air
    for (const r of s.rocks) r.t += dt;
    const landed = s.rocks.filter(r => r.t >= r.T);
    s.rocks = s.rocks.filter(r => r.t < r.T);
    for (const r of landed) blast(s, r.x, r.toY, r.kind, rnd);

    // blasts fade (screen only), fires burn out
    for (const b of s.blasts) b.t += dt;
    s.blasts = s.blasts.filter(b => b.t < 1.2);
    for (const f of s.fires) f.t += dt;
    s.fires = s.fires.filter(f => f.t < f.life);
    for (const m of s.muds) m.t += dt;
    s.muds = s.muds.filter(m => m.t < m.life);

    // waves
    if (s.breakIn > 0) {
      s.breakIn -= dt;
      if (s.breakIn <= 0) {
        s.breakIn = 0; s.wave++; s.toSpawn = waveSize(s.wave); s.spawnIn = 0;
        s.bombs = TUNE.bombsPerWave;
        s.events.push({ type: 'wave', wave: s.wave });
      }
    } else {
      s.spawnIn -= dt;
      while (s.toSpawn > 0 && s.spawnIn <= 0) { spawnWalker(s, rnd); s.toSpawn--; s.spawnIn += waveGap(s.wave); }
      // skeletons climb out while the wave is still coming in
      if (s.toSpawn > 0) {
        s.skeletonIn -= dt;
        if (s.skeletonIn <= 0) { raiseSkeleton(s, rnd); s.skeletonIn = TUNE.skeletonMin + rnd() * (TUNE.skeletonMax - TUNE.skeletonMin); }
      }
    }

    // enemies move, freeze, rise and burn
    const alive = [];
    for (const z of s.zombies) {
      if (z.rise > 0) { z.rise = Math.max(0, z.rise - dt); }
      else if (z.frozen > 0) { z.frozen = Math.max(0, z.frozen - dt); }
      else {
        const r = z.r || TUNE.zombieR;
        z.mud = s.muds.some(m => Math.hypot(z.x - m.x, z.y - m.y) <= m.r + r * 0.5); // everything slows in mud, ghosts too
        const slow = z.mud ? TUNE.mudSlow : 1;
        z.y += z.speed * slow * dt; z.wob += dt * (z.kind === 'ghost' ? 4 : 6) * slow;
      }
      const inFire = s.fires.some(f => Math.hypot(z.x - f.x, z.y - f.y) <= f.r + (z.r || TUNE.zombieR) * 0.5);
      if (inFire) {
        z.burn = (z.burn || 0) + dt;
        if (z.burn >= TUNE.burnEvery) { z.burn -= TUNE.burnEvery; z.frozen = 0; if (hurt(s, z, 1, rnd)) continue; }
      } else z.burn = 0;
      alive.push(z);
    }
    s.zombies = alive;

    const through = s.zombies.filter(z => z.y >= FIELD.wallY);
    if (through.length) {
      s.zombies = s.zombies.filter(z => z.y < FIELD.wallY);
      s.lives = Math.max(0, s.lives - through.length);
      for (const z of through) s.events.push({ type: 'hurt', x: z.x, kind: z.kind });
      if (s.lives === 0) { s.over = true; s.rocks = []; s.power = null; s.drops = []; s.events.push({ type: 'over', score: s.score, waves: s.wavesCleared }); return s; }
    }

    // wave cleared?
    if (s.wave > 0 && s.breakIn === 0 && s.toSpawn === 0 && s.zombies.length === 0) {
      s.wavesCleared = s.wave;
      s.breakIn = TUNE.breakTime;
      s.events.push({ type: 'cleared', wave: s.wave });
    }
    return s;
  }

  // where a shot in the air is, for drawing. p goes 0 to 1. lift is how high above the ground it is.
  function rockAt(r) {
    const p = clamp(r.t / r.T, 0, 1);
    const groundY = r.fromY + (r.toY - r.fromY) * p;
    const lift = 4 * (40 + (r.fromY - r.toY) * 0.35) * p * (1 - p);
    return { x: r.x, groundY, lift, p };
  }

  const api = { FIELD, TUNE, KINDS, POWERS, throwDistance, landY, flightTime, waveSize, waveSpeed, waveGap, pickKind, ammo, reloadTime, blastSize,
    newGame, ready, lever, fire, bomb, canBomb, blast, hurt, givePower, randomPower, makeEnemy, raiseSkeleton, step, rockAt };
  if (typeof window !== 'undefined') window.TAVERN_TREBUCHET = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
