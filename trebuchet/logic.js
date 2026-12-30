// Tavern trebuchet: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// The field is FIELD.w wide and FIELD.h tall, in "field units". (0, 0) is the top left, y grows downward.
// Enemies come in at the top and walk down (skeletons rise out of the ground instead).
// Everything walks straight down except goblins, which sidestep, and bats, which fly a zigzag.
  // The trebuchet rolls left and right along FIELD.trebY near the bottom.
// An enemy that reaches FIELD.wallY gets to the trebuchet and costs a life.
//
// Nothing in this file is loaded by the card game.
(function () {
  const FIELD = { w: 360, h: 504, trebY: 449, wallY: 414, edge: 34 }; // 10% shorter than the first 560 (Dec 20): room for bigger controls

  // the knobs to tune in playtesting
  const TUNE = {
    moveSpeed: 150,   // how fast the orcs push the trebuchet (field units a second)
    reload: 2.2,      // seconds between rocks (was 2.5 until Dec 12)
    notches: 4,       // lever steps (was 5 until Dec 20)
    nearest: 95,      // how far notch 1 throws (field units up the field from the trebuchet)
    step: 99,         // how much further each notch throws (was 88 with 5 notches; 4 now reach the same top line)
    flightBase: 0.55, // seconds in the air for the shortest throw
    flightPer: 0.0012,// extra seconds per field unit of distance
    blast: 40,        // blast radius of a plain rock
    zombieR: 10,      // how big a zombie is (kept for older checks; see KINDS)
    lives: 3,
    firstWave: 5,     // enemies in wave 1
    perWave: 1,       // extra enemies each wave. The three per-wave climbs (this, gapShrink, speedPerWave) were halved Dec 12 so games reach more waves.
    gap: 1.6,         // seconds between enemies coming in, wave 1
    minGap: 0.55,     // never closer than this
    gapShrink: 0.05,  // each wave brings them in this much faster
    speed: 20,        // zombie walking speed, wave 1. Other kinds walk at a multiple of this.
    speedPerWave: 1.1,
    maxSpeed: 48,
    breakTime: 3,     // seconds between waves
    startDelay: 1.5,  // seconds before wave 1

    // skeletons
    skeletonFirst: 6,     // seconds into wave 1 before the first skeleton
    skeletonMin: 9,       // then one every 9 to 15 seconds while a wave is on
    skeletonMax: 15,
    riseTime: 1.2,        // seconds to climb out of the ground
    riseTop: 90,          // skeletons rise somewhere between these two lines
    riseBottom: 260,      // (was 310 on the taller field; keeps them as far from the stakes)

    // goblins: walk a bit, stop and look, hop sideways, carry on. Close to the stakes they stop hopping and just run.
    gobWalkMin: 1.2,      // seconds of walking between sidesteps
    gobWalkMax: 2,
    gobPause: 0.35,       // the stop before the sidestep (the tell: it looks the way it is about to go)
    gobStep: 55,          // how far sideways (a rock's blast is 40, so a centered shot at where it stood misses)
    gobStepTime: 0.3,     // seconds the sidestep takes
    gobNoStep: 110,       // no sidesteps this close to the stakes

    // bats (wave 8): fly down on a diagonal, hang in the air for a few seconds, then go the other way
    batLeg: 1.5,          // seconds of flying on each diagonal
    batHover: 2,          // seconds hanging still between legs

    // shields: from this wave on, now and then a plain zombie carries a shield. The shield takes the first hit.
    shieldFrom: 5,
    shieldChance: 0.15,

    // the boss: a giant walks in at the start of every 4th wave, along with the wave itself
    bossEvery: 4,
    bossHp: 8,            // hits the first one takes
    bossHpPer: 3,         // more for each one after that (wave 8: 11, wave 12: 14 ...)

    // combo: shots in a row that hit something. At these counts the points go x2, x3, x4. A shot that hits
    // nothing (and picks nothing up) ends it. Fire and mud do not count either way.
    comboAt: [3, 6, 10],

    // power-ups. Every special enemy (not plain zombies) drops one where it falls. Land a shot on it to take it.
    // One at a time; a new one replaces the old and restarts the clock.
    dropLife: 10,         // seconds a dropped power-up stays on the field
    dropR: 12,            // how big a dropped power-up is (counts toward a shot reaching it)
    powerTime: 15,        // seconds a power-up lasts
    fireR: 46,            // size of the burning patch a fire rock leaves
    fireLife: 10,         // seconds the patch burns
    burnEvery: 0.5,       // an enemy standing in fire loses 1 health this often
    boltReload: 0.25,     // lightning: no reloading. Hold Fire and an electrified rock flies this often
    boltMove: 1.6,        // lightning: the orcs push this many times as fast
    bombBlast: 95,        // bomb hit size
    bombDamage: 2,        // bombs hit twice as hard
    bombsPerWave: 3,      // bombs in hand at the start of every wave (unused ones are not carried over). Thrown with their own button.
    mudR: 52,             // size of the mud a water balloon leaves
    mudLife: 10,          // seconds the mud lasts
    mudSlow: 0.5,         // everything walking through mud moves at this much of its speed

    // headshots: a shot that lands right on an enemy (within its own size plus this) and finishes it scores double
    headGrace: 2,
    headMult: 2,

    // draughts: now and then, when a heart is missing, a fallen special enemy leaves a draught instead of a power-up.
    // Land a shot on it and one heart comes back. Never more than one on the field, never when all hearts are full.
    draughtChance: 0.15,
  };

  // the enemies. speed is a multiple of the wave's zombie speed. points = health.
  const KINDS = {
    zombie:     { hp: 1, r: 10, speed: 1,    from: 1 },
    ghost:      { hp: 1, r: 9,  speed: 1.5,  from: 2, weight: 0.25, drops: true },
    troll:      { hp: 2, r: 15, speed: 0.55, from: 3, weight: 0.2,  drops: true },
    goblin:     { hp: 1, r: 8,  speed: 1.2,  from: 4, weight: 0.2,  drops: true }, // the only one that does not walk straight: it sidesteps
    stoneTroll: { hp: 3, r: 17, speed: 0.45, from: 6, weight: 0.12, drops: true },
    bat:        { hp: 1, r: 8,  speed: 1.3,  from: 8, weight: 0.15, drops: true, flies: true }, // zigzags; flies over mud
    // the boss. Never part of the random mix: one walks in with every 4th wave. Its health grows (see bossHp).
    // head: a headshot has to land this close to its middle (it is too big for "anywhere on it" to count).
    // costs: hearts lost if it reaches the stakes. burnSlow: fire hurts it this many times more slowly.
    giant:      { hp: 8, r: 24, speed: 0.3, drops: true, boss: true, head: 10, costs: 2, burnSlow: 4 },
    skeleton:   { hp: 1, r: 9,  speed: 0.9, drops: true }, // never walks in from the top: rises on its own timer
  };
  const POWERS = ['fire', 'bolt', 'water']; // bolt is lightning (it replaced snowballs, Dec 12). Bombs are not a power-up: you get 3 every wave.
  // A draught is dropped the same way but is not one of these: it is drunk on the spot and gives a heart back.

  // where a rock thrown from the trebuchet lands, for each lever notch (1 to TUNE.notches)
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
    for (const k of ['ghost', 'troll', 'goblin', 'stoneTroll', 'bat']) if (wave >= KINDS[k].from) opts.push([k, KINDS[k].weight]);
    let x = rnd() * opts.reduce((a, o) => a + o[1], 0);
    for (const [k, w] of opts) { if (x < w) return k; x -= w; }
    return 'zombie';
  }

  // what the trebuchet throws right now
  function ammo(s) { return s.power ? s.power.kind : 'rock'; }
  function reloadTime(s) { return ammo(s) === 'bolt' ? TUNE.boltReload : TUNE.reload; }
  function blastSize(kind) { return kind === 'bomb' ? TUNE.bombBlast : TUNE.blast; }
  function moveSpeed(s) { return TUNE.moveSpeed * (ammo(s) === 'bolt' ? TUNE.boltMove : 1); }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function isBossWave(n) { return n > 0 && n % TUNE.bossEvery === 0; }
  function bossHp(n) { return TUNE.bossHp + TUNE.bossHpPer * (Math.max(1, Math.round(n / TUNE.bossEvery)) - 1); }
  // what the points are multiplied by right now, from the shots landed in a row
  function comboMult(s) { return 1 + TUNE.comboAt.filter(n => (s.combo || 0) >= n).length; }

  function newGame(opts) {
    opts = opts || {};
    const startWave = Math.max(1, Math.floor(opts.wave || 1));
    return {
      t: 0,
      x: FIELD.w / 2,        // trebuchet position
      moving: 0,             // -1 left, 0 still, 1 right (for the orcs' legs)
      notch: 2,
      reload: 0,             // seconds left until the next shot is ready
      reloadFull: TUNE.reload, // how long this reload is (for the bar)
      rocks: [],             // { x, fromY, toY, t, T, kind }
      zombies: [],           // every enemy: { id, kind, x, y, speed, hp, maxHp, r, wob, rise, burn }
      blasts: [],            // { x, y, t, kills, kind } for the screen
      fires: [],             // burning patches { x, y, r, t, life }
      muds: [],              // mud left by water balloons { x, y, r, t, life }
      bombs: TUNE.bombsPerWave, // bombs in hand; back to 3 when each wave starts
      drops: [],             // power-ups lying on the field { id, kind, x, y, t, life }
      power: null,           // { kind, left }
      lives: TUNE.lives,
      score: 0,              // points: 1 per health point of each enemy destroyed, doubled for a headshot
      kills: 0,
      headshots: 0,
      combo: 0,              // shots in a row that hit something
      bestCombo: 0,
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
  // be loaded, except during lightning (rapid fire would hardly ever leave it a turn).
  function canBomb(s) { return !s.over && s.bombs > 0 && (s.reload <= 0 || ammo(s) === 'bolt'); }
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
    return { id: s.nextId++, kind, x, y, speed: 0, hp: k.hp, maxHp: k.hp, r: k.r, wob: 0, rise: 0, burn: 0 };
  }

  function randomPower(rnd) { return POWERS[Math.floor(rnd() * POWERS.length) % POWERS.length]; }
  function givePower(s, kind, x, y) {
    s.power = { kind, left: TUNE.powerTime };
    if (s.reload > reloadTime(s)) s.reload = s.reloadFull = reloadTime(s);
    s.events.push({ type: 'power', kind, x, y });
  }

  // what a fallen special enemy leaves behind: a power-up, or now and then a draught when a heart is missing
  function dropKind(s, rnd, kind) {
    if (KINDS[kind] && KINDS[kind].boss && s.lives < TUNE.lives && !s.drops.some(d => d.kind === 'draught')) return 'draught'; // a giant always leaves a draught if a heart is missing
    if (s.lives < TUNE.lives && !s.drops.some(d => d.kind === 'draught') && rnd() < TUNE.draughtChance) return 'draught';
    return randomPower(rnd);
  }
  // drink a draught: one heart back, never more than a full set
  function heal(s, x, y) {
    if (s.lives < TUNE.lives) s.lives++;
    s.events.push({ type: 'heal', x, y, lives: s.lives });
  }

  // take health off one enemy. Returns true if that finished it. head: the shot landed right on it (a headshot),
  // so finishing it scores double. A shield takes the first hit. Points are multiplied by the combo.
  function hurt(s, z, dmg, rnd, head) {
    if (z.shield > 0) { const a = Math.min(z.shield, dmg); z.shield -= a; dmg -= a; s.events.push({ type: 'shield', x: z.x, y: z.y }); if (dmg <= 0) return false; }
    z.hp -= dmg;
    if (z.hp > 0) return false;
    const points = (z.worth || z.maxHp) * (head ? TUNE.headMult : 1) * comboMult(s);
    s.score += points; s.kills++; if (head) s.headshots++;
    s.events.push({ type: 'kill', kind: z.kind, x: z.x, y: z.y, points, head: !!head });
    if (KINDS[z.kind] && KINDS[z.kind].drops) {
      const d = { id: s.nextId++, kind: dropKind(s, rnd || Math.random, z.kind), x: z.x, y: z.y, t: 0, life: TUNE.dropLife };
      s.drops.push(d); s.events.push({ type: 'drop', kind: d.kind, x: d.x, y: d.y });
    }
    return true;
  }

  // a shot lands at (x, y). kind is 'rock', 'fire', 'bolt', 'water' or 'bomb'. Returns how many enemies it finished.
  // A water balloon hits like a rock and leaves mud. An electrified rock (lightning) hits like a rock.
  // A shot that lands right on an enemy is a headshot: if it finishes that enemy, the points are doubled.
  function blast(s, x, y, kind, rnd) {
    kind = kind || 'rock';
    const size = blastSize(kind), dmg = kind === 'bomb' ? TUNE.bombDamage : 1;
    let kills = 0, hit = 0, heads = 0;
    const left = [], caught = [];
    for (const z of s.zombies) {
      const r = z.r != null ? z.r : TUNE.zombieR, d = Math.hypot(z.x - x, z.y - y);
      if (d > size + r) left.push(z); else caught.push([z, d, r]);
    }
    hit = caught.length;
    // the combo: this shot counts before its points do, so the third hit in a row already scores double
    if (hit) { const was = comboMult(s); s.combo++; s.bestCombo = Math.max(s.bestCombo || 0, s.combo); const now = comboMult(s); if (now > was) s.events.push({ type: 'combo', mult: now, x, y }); }
    for (const [z, d, r] of caught) {
      if (z.hp == null) { z.hp = z.maxHp = 1; }
      const K = KINDS[z.kind], head = d <= (K && K.head != null ? K.head : r) + TUNE.headGrace;
      if (hurt(s, z, dmg, rnd, head)) { kills++; if (head) heads++; }
      else left.push(z);
    }
    s.zombies = left;
    // whatever is lying where it lands is picked up (something dropped by this very shot is not: it has t 0).
    // A draught is drunk at once and leaves any power-up running; a power-up replaces the one in hand.
    let got = null, took = 0;
    s.drops = s.drops.filter(d => {
      if (!(d.t > 0 && Math.hypot(d.x - x, d.y - y) <= size + TUNE.dropR)) return true;
      took++; if (d.kind === 'draught') heal(s, d.x, d.y); else got = d;
      return false;
    });
    // a shot that hits nothing ends the combo (one that only picks something up leaves it alone)
    if (!hit && !took && s.combo > 0) { if (comboMult(s) > 1) s.events.push({ type: 'comboLost', x, y, combo: s.combo }); s.combo = 0; }
    if (got) givePower(s, got.kind, got.x, got.y);
    if (kind === 'fire') s.fires.push({ x, y, r: TUNE.fireR, t: 0, life: TUNE.fireLife });
    if (kind === 'water') s.muds.push({ x, y, r: TUNE.mudR, t: 0, life: TUNE.mudLife });
    s.blasts.push({ x, y, t: 0, kills, kind });
    s.events.push({ type: 'land', x, y, kind, kills, hits: kills, hit, heads });
    return kills;
  }

  function spawnWalker(s, rnd) {
    const m = FIELD.edge, kind = pickKind(s.wave, rnd);
    const z = makeEnemy(s, kind, m + rnd() * (FIELD.w - 2 * m), -14);
    z.speed = waveSpeed(s.wave) * KINDS[kind].speed * (0.85 + rnd() * 0.3);
    z.wob = rnd() * 6.28;
    if (kind === 'goblin') { z.walk = gobWalk(rnd); z.pause = 0; z.side = 0; z.dir = 0; }
    if (kind === 'bat') { z.leg = TUNE.batLeg * (0.5 + rnd() * 0.5); z.hover = 0; z.dir = z.x < FIELD.w / 2 ? 1 : -1; }
    if (kind === 'zombie' && s.wave >= TUNE.shieldFrom && rnd() < TUNE.shieldChance) { z.shield = 1; z.worth = 2; } // two hits, two points
    s.zombies.push(z);
  }
  // the giant walks in near the middle, slowly
  function spawnBoss(s, rnd) {
    const z = makeEnemy(s, 'giant', FIELD.w * (0.3 + rnd() * 0.4), -30);
    z.hp = z.maxHp = bossHp(s.wave); z.speed = waveSpeed(s.wave) * KINDS.giant.speed; z.wob = rnd() * 6.28;
    s.zombies.push(z);
    s.events.push({ type: 'boss', hp: z.hp, x: z.x });
    return z;
  }
  // a bat's turn to move: down and across for a leg, hang still, then down and across the other way.
  // It turns early at the edge of the field.
  function moveBat(s, z, dt) {
    z.wob += dt * 16;
    if (z.hover > 0) { z.hover = Math.max(0, z.hover - dt); if (z.hover === 0) { z.dir = -z.dir; z.leg = TUNE.batLeg; } return; }
    z.y += z.speed * dt; z.x += z.dir * z.speed * dt;
    if (z.x <= FIELD.edge || z.x >= FIELD.w - FIELD.edge) { z.x = clamp(z.x, FIELD.edge, FIELD.w - FIELD.edge); z.leg = 0; }
    z.leg -= dt;
    if (z.leg <= 0) { z.leg = 0; z.hover = TUNE.batHover; s.events.push({ type: 'hover', x: z.x, y: z.y }); }
  }
  function gobWalk(rnd) { return TUNE.gobWalkMin + rnd() * (TUNE.gobWalkMax - TUNE.gobWalkMin); }
  // a goblin's turn to move: walk, then stop (pause > 0), then sidestep (side > 0 is how far it still has to go), then walk again
  function moveGoblin(s, z, dt, slow, rnd) {
    if (z.pause > 0) { z.pause = Math.max(0, z.pause - dt); if (z.pause === 0) { z.side = TUNE.gobStep; s.events.push({ type: 'sidestep', x: z.x, y: z.y, dir: z.dir }); } return; }
    if (z.side > 0) {
      const d = Math.min(z.side, TUNE.gobStep / TUNE.gobStepTime * slow * dt);
      z.x = clamp(z.x + z.dir * d, FIELD.edge, FIELD.w - FIELD.edge); z.side -= d; z.wob += dt * 14;
      if (z.side <= 0) { z.side = 0; z.dir = 0; z.walk = gobWalk(rnd); }
      return;
    }
    z.y += z.speed * slow * dt; z.wob += dt * 9 * slow;
    z.walk -= dt;
    if (z.walk <= 0) {
      if (z.y >= FIELD.wallY - TUNE.gobNoStep || z.y < 20) { z.walk = 0; return; } // too close to the stakes (or not on the field yet): no more sidesteps
      // pick a side; never one that would carry it off the field
      let dir = rnd() < 0.5 ? -1 : 1;
      if (z.x + dir * TUNE.gobStep < FIELD.edge || z.x + dir * TUNE.gobStep > FIELD.w - FIELD.edge) dir = -dir;
      z.dir = dir; z.pause = TUNE.gobPause;
    }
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
    s.x = clamp(s.x + dir * moveSpeed(s) * dt, FIELD.edge, FIELD.w - FIELD.edge); // lightning makes the orcs quick

    // power-up clock
    if (s.power) { s.power.left -= dt; if (s.power.left <= 0) { s.events.push({ type: 'powerEnd', kind: s.power.kind }); s.power = null; } }

    // dropped power-ups wait, then fade away
    for (const d of s.drops) d.t += dt;
    s.drops = s.drops.filter(d => { if (d.t < d.life) return true; s.events.push({ type: 'dropGone', x: d.x, y: d.y }); return false; });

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
        s.events.push({ type: 'wave', wave: s.wave, boss: isBossWave(s.wave) });
        if (isBossWave(s.wave)) spawnBoss(s, rnd);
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

    // enemies move, rise and burn
    const alive = [];
    for (const z of s.zombies) {
      if (z.rise > 0) { z.rise = Math.max(0, z.rise - dt); }
      else {
        const r = z.r || TUNE.zombieR;
        const flies = KINDS[z.kind] && KINDS[z.kind].flies;
        z.mud = !flies && s.muds.some(m => Math.hypot(z.x - m.x, z.y - m.y) <= m.r + r * 0.5); // everything on foot slows in mud, ghosts too
        const slow = z.mud ? TUNE.mudSlow : 1;
        if (z.kind === 'bat' && z.leg != null) moveBat(s, z, dt);
        else if (z.kind === 'goblin' && z.walk != null) moveGoblin(s, z, dt, slow, rnd);
        else { z.y += z.speed * slow * dt; z.wob += dt * (z.kind === 'ghost' ? 4 : 6) * slow; }
      }
      const inFire = s.fires.some(f => Math.hypot(z.x - f.x, z.y - f.y) <= f.r + (z.r || TUNE.zombieR) * 0.5);
      if (inFire) {
        z.burn = (z.burn || 0) + dt;
        const every = TUNE.burnEvery * ((KINDS[z.kind] && KINDS[z.kind].burnSlow) || 1);
        if (z.burn >= every) { z.burn -= every; if (hurt(s, z, 1, rnd)) continue; }
      } else z.burn = 0;
      alive.push(z);
    }
    s.zombies = alive;

    const through = s.zombies.filter(z => z.y >= FIELD.wallY);
    if (through.length) {
      s.zombies = s.zombies.filter(z => z.y < FIELD.wallY);
      s.lives = Math.max(0, s.lives - through.reduce((a, z) => a + ((KINDS[z.kind] && KINDS[z.kind].costs) || 1), 0)); // a giant costs 2 hearts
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

  const api = { FIELD, TUNE, KINDS, POWERS, throwDistance, landY, flightTime, waveSize, waveSpeed, waveGap, pickKind, ammo, reloadTime, blastSize, moveSpeed, isBossWave, bossHp, comboMult, spawnBoss, spawnWalker,
    newGame, ready, lever, fire, bomb, canBomb, blast, hurt, heal, dropKind, givePower, randomPower, makeEnemy, raiseSkeleton, step, rockAt };
  if (typeof window !== 'undefined') window.TAVERN_TREBUCHET = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
