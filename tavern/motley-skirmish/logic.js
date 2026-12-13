/* Motley Skirmish: rules and numbers. No drawing in here.
   The map, two forts, lots, automatic income, units, fighting, walls and repairs.
   Knobs live in TUNE and KINDS. Positions are in cells (one cell = TUNE.cell pixels). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SkirmishLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TUNE = {
    cell: 20, cols: 64, rows: 36,

    slow: 1.5,                   // the whole game runs this many times slower than the numbers below say, so players can watch and think. Money is not slowed.

    startMoney: 100,
    startHorde: 10,            // Peasants or Skeletons each fort starts with
    hordeMax: 15,              // Peasants or Skeletons a side, counting the Knights, mob and skeletons they have become
    packSize: 3,               // weapons and armor come in threes
    packCost: 45,              // one pack of either
    weaponDmg: 7,              // a weapon adds this to every hit
    armorHp: 120,              // armor adds this much health
    armyRoom: 4,               // units one Tavern or Crypt supports, in any mix (Dec 12). Two Taverns, twice as many.
    shopRoom: 3,               // engines one Workshop or Forge supports
    towerRoom: 4,              // shooters one tower supports
    plotCost: 50,              // a plot of your own on a lot (Dec 12)
    plotBuildTime: 8,
    plotHp: 600,
    trainQueueMax: 3,
    wishMax: 8,                // things a side can have lined up to buy when the money comes in (Dec 12)

    incomeRate: 4,             // money per second, the same for both teams
    incomeLoad: 10,            // it arrives in lumps of this size
    gardenHp: 1000,             // Good has two plots inside its walls. Each pays half of Good's income when a Peasant tends it,
    fieldHp: 1000,              // and half of that when nobody does. (The second one is called the field in the code.)
    haulers: 2,                // one Peasant to a plot
    health: 2,                 // every unit and hero has this many times the health in the tables (Dec 12): longer fights, more time to react
    openShare: 0.25,           // what one plot out in the open adds while one of your horde tends it: a quarter of the full income
    guardRadius: 4,            // a guard goes for enemies this close to whoever it is guarding
    guardLeash: 7,             // and gives up on one that gets this far from them
    untended: 0.5,             // what a plot with nobody on it pays, next to a tended one
    graveHp: 900,              // each graveyard. Evil's income is shared out across the ones still standing.

    heroAt: 240,               // seconds before a keep can train its hero
    towerCost: 100,
    towerBuildTime: 12,
    towerMax: 2,               // towers a side
    towerRange: 6,             // shorter than both siege engines, so siege always beats a tower

    armyCost: 80,
    armyBuildTime: 12,

    wallHp: 1800,               // each of a fort's four walls (the gate is part of its wall)
    crackAt: 0.66,             // a wall shows cracks below this share of its health
    repairRate: 12,            // health per second, per Blacksmith or Alchemist
    keepHp: 2400,
    armyHp: 900,
    structureMult: 0.5,        // swords and arrows are poor at knocking down buildings
    sight: 6.5,                // how far a fighter notices an enemy
    inciteRadius: 3.5,         // how far the Village Idiot's and the Necromancer's pull reaches
    leaderHit: 1.6,            // the horde near its leader hits this much harder (Dec 12, 9:22pm): the old mob's hit next to a Peasant's
    inciteCooldown: 8,

    heroPowerRadius: 4,        // the White Wizard's heal and the Rat King's plague reach this far
    heroPowerAmount: 100,      // health given or taken, to everyone in reach
    heroPowerCooldown: 10,
    bombCharge: 120,           // seconds in play before the Dragon or the Dark Wizard can throw, and between throws
    bombRange: 10,             // how far the fireball flies
    bombRadius: 2.5,           // how wide it bursts
    bombDmg: 400,              // to every enemy unit and enemy building in the burst
    chargeFight: 0.6,          // the charging horde swings back at an enemy this close beyond its own reach
    healRadius: 1.5,           // the Pixie and the Red Mage: much smaller than the Wizard's
    healRate: 8,               // health a second, to everyone in reach. Two healers on one unit do not add up.

    pirateCycle: 600,          // the pirates come once in every stretch this long, at a random moment in it (Dec 12)
    pirateFrom: 120,           // but never this early in a match
    pirateSail: 8,             // seconds to sail in, and to sail out again
    pirateStay: 60,            // seconds at anchor
    pirateEvery: 6,            // seconds between one bit of mischief and the next
    pirateBallShare: 0.6,      // how much of the mischief is cannonballs. The rest is plunder.
    pirateBall: 160,            // what a cannonball does to a wall or a building
    pirateSplash: 80,          // and to every unit of that fort near where it lands
    pirateSplashRadius: 1.5,
    plunderMin: 20,
    plunderMax: 60,

    dayLength: 180,            // seconds of day, then as many of night, by the match clock (Dec 12). A match starts in the day.
    dayFast: 1.25,             // Peasants by day and Skeletons by night walk this much faster
    daySlow: 0.8,              // and this much slower in the other half
    dayHit: 1.25,              // Barbarians by day and Trolls by night hit this much harder

    /* Creatures (Dec 12): the plague rat, the wandering zombie and the crow. Nobody owns them. */
    sickDrain: 2,              // health a second the plague takes. It never takes the last point: it weakens, it does not kill.
    sickTouch: 0.8,            // the sick pass it to anyone on their side standing this close
    ratChance: 0.5,            // the share of pirate visits that put a rat ashore
    ratDelay: 6,               // seconds after the ship drops anchor
    ratHp: 40,
    ratSpeed: 1.1,             // it creeps
    zombieFrom: 150,           // the first wandering zombie comes no sooner than this
    zombieGapMin: 150, zombieGapMax: 270,     // and then one every so often, at a random moment between these
    zombieHp: 160,
    zombieSpeed: 1.5,
    zombieLife: 120,           // seconds in play before it falls apart on its own
    zombieRest: 1.5,           // it stops to chew after each bite
    crowFrom: 120,
    crowGapMin: 120, crowGapMax: 240,
    crowSit: 8,                // seconds in the crops before it decides
    crowAttack: 0.5,           // the share of visits it goes for Evil's skeletons. The rest it just flies off.
    crowPecks: 5,              // skeletons it pecks at most, each one losing half the health it has
    crowSpeed: 6,

    /* Armor counters (Dec 12, 9:12pm). Armor here means a Knight or Grave Knight wearing it, or the mob or black skeletons who kept it. */
    armorVsShot: 0.1,          // arrows and knives barely scratch armor and a shield
    lightVsArmor: 3,           // a lobbed tomato or boulder crushes armor
    armorVsLight: 0.25,        // and armor does little to a tomato tank or a Cyclops
    shotVsLight: 2.2,          // but Elves and Goblins pick the light artillery apart
    healerVsArmor: 3,          // the Pixie's spark and the Red Mage's ember burn through armor
    healerVsLight: 3,          // and through tanks and Cyclops
    lobSplash: 1.0             // a lob that lands on units also hits the enemies right around it
  };
  /* Day and night (Dec 12). Whose half of the clock it is. Knights and Grave Knights are the same Peasants and Skeletons in kit. */
  var DAY_SPEED = { peasant: 'day', knight: 'day', deadpeasant: 'night', graveknight: 'night' };
  var DAY_HIT = { barbarian: 'day', troll: 'night' };
  /* Who cannot catch the plague or the zombie's bite: the dead (Evil's skeletons, Grave Knights, black skeletons) and the engines. */
  var UNDEAD = { deadpeasant: 1, graveknight: 1, skeleton: 1 }, ENGINE = { tank: 1, trebuchet: 1, firebuchet: 1 };
  function canCatch(u) { return !UNDEAD[u.kind] && !ENGINE[u.kind]; }
  /* What the wandering zombie hunts: Peasants, and the Knights and mob they become. */
  var BITEABLE = { peasant: 1, knight: 1, mob: 1 };

  var TEAMS = {
    good: { key: 'good', name: 'Good', money: 'crops', Money: 'Crops', basic: 'peasant', fixer: 'blacksmith', home: 'Keep', army: 'Tavern', shop: 'Workshop', plot: 'Crop plot', hero: 'demigod', heroes: ['demigod', 'wizard', 'dragon'], tower: 'Elf tower' },
    evil: { key: 'evil', name: 'Evil', money: 'bones', Money: 'Bones', basic: 'deadpeasant', fixer: 'alchemist', home: 'Dark keep', army: 'Crypt', shop: 'Forge', plot: 'Boneyard', hero: 'undead', heroes: ['undead', 'ratking', 'darkwizard'], tower: 'Eye tower' }
  };

  /* Every unit. cls is the job it does: swarm, bruiser, shooter, siege, fixer, idiot.
     Peasant and Skeleton are the same unit in different clothes. */
  /* Equal sides (Dec 11): every job has one set of numbers and two costumes, one Good and one Evil. */
  function twin(a, b) { var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k]; }); Object.keys(b).forEach(function (k) { o[k] = b[k]; }); return o; }
  var HORDE = { cls: 'swarm', hp: 40, speed: 2.6, dmg: 5, cd: 0.9, range: 0.9, cost: 15, time: 3 };
  var HORDE2 = { cls: 'swarm', hp: 60, speed: 2.6, dmg: 8, cd: 0.9, range: 0.9 };
  var LEADER = { cls: 'idiot', hp: 50, speed: 3.0, cost: 30, time: 5 };
  var BRUISER = { cls: 'bruiser', hp: 200, speed: 1.6, dmg: 20, cd: 1.2, range: 1.1, cost: 60, time: 9 };
  var SHOOTER = { cls: 'shooter', hp: 60, speed: 3.0, dmg: 14, cd: 0.9, range: 5, cost: 45, time: 7 };
  /* Light artillery lobs (Dec 12): a little faster, a short reach, and it cannot hit anything closer than minRange.
     The shot lands only between minRange and range, so it has to put its target right at the end of its reach. Walls still stop it. */
  var LIGHT = { cls: 'siege', light: true, hp: 160, speed: 2.3, dmg: 40, cd: 3, range: 4, minRange: 3, cost: 90, time: 12 };
  var HEAVY = { cls: 'siege', hp: 200, speed: 1.0, dmg: 160, cd: 7, range: 10, cost: 150, time: 14 };
  /* The healers are back (Dec 11, 5pm): they mend whoever stands close, all the time, and throw a small spark:
     twice a Peasant's hit, half as often as the shooter, at short range. */
  var HEALER = { cls: 'healer', hp: 40, speed: 3.0, dmg: 10, cd: 1.8, range: 3, cost: 50, time: 7, heal: true };
  var KINDS = {
    pixie:      twin(HEALER, { name: 'Pixie', shot: 'spark' }),
    redmage:    twin(HEALER, { name: 'Red Mage', shot: 'ember' }),
    peasant:    twin(HORDE, { name: 'Peasant' }),
    deadpeasant:     twin(HORDE, { name: 'Skeleton' }),
    knight:     twin(HORDE, { name: 'Knight', cls: 'knight', base: 'peasant', cost: 30 }),             // a Peasant given a weapon or armor at the Workshop
    graveknight: twin(HORDE, { name: 'Grave Knight', cls: 'knight', base: 'deadpeasant', cost: 30 }),     // a Skeleton given the same at the Forge
    mob:        twin(HORDE2, { name: 'Angry mob' }),
    skeleton:   twin(HORDE2, { name: 'Black skeleton' }),
    idiot:      twin(LEADER, { name: 'Village Idiot', turns: 'peasant', into: 'mob', move: 'Incite the mob' }),
    necromancer: twin(LEADER, { name: 'Necromancer', turns: 'deadpeasant', into: 'skeleton', move: 'Raise the black skeletons' }),
    blacksmith: { name: 'Blacksmith',    cls: 'fixer',   hp: 60,  speed: 2.6, cost: 50, time: 8 },
    alchemist:  { name: 'Alchemist',     cls: 'fixer',   hp: 60,  speed: 2.6, cost: 50, time: 8 },
    barbarian:  twin(BRUISER, { name: 'Barbarian' }),
    troll:      twin(BRUISER, { name: 'Troll' }),
    elf:        twin(SHOOTER, { name: 'Elf', shot: 'arrow' }),
    goblin:     twin(SHOOTER, { name: 'Goblin', shot: 'knife' }),
    tank:       twin(LIGHT, { name: 'Tomato tank', shot: 'tomato' }),
    cyclops:    twin(LIGHT, { name: 'Cyclops', shot: 'rock' }),
    trebuchet:  twin(HEAVY, { name: 'Trebuchet', shot: 'boulder' }),
    firebuchet: twin(HEAVY, { name: 'Trebuchet', shot: 'fireball' })
  };
  /* The heroes. One a side a match, trained at the keep, gone for good once dead. Same numbers for both.
     A class of their own: nobody gets a bonus against them and they get none back. Every swing hits everyone in reach. */
  KINDS.demigod = { name: 'Demi God', cls: 'hero', hero: true, hp: 1500, speed: 1.6, dmg: 40, cd: 1.2, range: 1.1, cleave: 1.8, cost: 200, time: 15 };
  KINDS.undead = { name: 'Undead Barbarian', cls: 'hero', hero: true, hp: 1500, speed: 1.6, dmg: 40, cd: 1.2, range: 1.1, cleave: 1.8, cost: 200, time: 15 };

  /* The second pair of heroes (Dec 11, 5pm). Same up-close swing as the first pair and half the health,
     plus one move each: the White Wizard heals everyone on his side near him, the Rat King hurts every enemy near him. */
  KINDS.wizard = { name: 'White Wizard', cls: 'hero', hero: true, hp: 750, speed: 1.6, dmg: 40, cd: 1.2, range: 1.1, cleave: 1.8, cost: 200, time: 15, power: { type: 'heal', move: 'Heal everyone near' } };
  KINDS.ratking = { name: 'Rat King', cls: 'hero', hero: true, hp: 750, speed: 1.6, dmg: 40, cd: 1.2, range: 1.1, cleave: 1.8, cost: 200, time: 15, power: { type: 'plague', move: 'Plague everyone near' } };

  /* The third pair of heroes (Dec 12): the usual up-close swing, plus a fireball thrown at a spot a long way off.
     It takes two minutes to charge, from the moment the hero is trained and again after every throw. */
  KINDS.dragon = { name: 'Dragon', cls: 'hero', hero: true, hp: 750, speed: 1.6, dmg: 40, cd: 1.2, range: 1.1, cleave: 1.8, cost: 200, time: 15, power: { type: 'bomb', move: 'Fireball' } };
  KINDS.darkwizard = { name: 'Dark Wizard', cls: 'hero', hero: true, hp: 750, speed: 1.6, dmg: 40, cd: 1.2, range: 1.1, cleave: 1.8, cost: 200, time: 15, power: { type: 'bomb', move: 'Fireball' } };

  Object.keys(KINDS).forEach(function (k) { KINDS[k].hp *= TUNE.health; });

  /* The towers: the same tower in two costumes. */
  var TOWERS = {
    good: { hp: 1000, dmg: 12, cd: 1.0, shot: 'arrow' },      // an elf tower fort (Dec 11, 5:20pm): it was the Oracle's spire
    evil: { hp: 1000, dmg: 12, cd: 1.0, shot: 'laser' }
  };
  var TOWER_MULT = { swarm: 1.6 };       // towers are best against a horde

  /* The Blacksmith and the Alchemist are switched off for now: nobody can mend a wall. */
  var TRAIN = { good: ['idiot', 'barbarian', 'pixie', 'blacksmith'], evil: ['necromancer', 'troll', 'redmage', 'alchemist'] };      // the repairers are back (Dec 12)
  /* The shooters come from the towers (Dec 11, 5:30pm): Elves from the elf tower, Goblins from the eye tower. */
  var TOWER_TRAIN = { good: ['elf'], evil: ['goblin'] };
  /* Vehicles and artillery come from a second building (Dec 11, 5:20pm): the Workshop for Good, the Forge for Evil. */
  var SHOP = { good: ['tank', 'trebuchet'], evil: ['cyclops', 'firebuchet'] };

  /* Who is strong against whom. Swarm beats Shooter, Shooter beats Bruiser, Bruiser beats Swarm, Swarm beats Siege. */
  var MULT = {
    swarm: { shooter: 1.6, siege: 1.5 },
    shooter: { bruiser: 2.2 },
    bruiser: { swarm: 1.6 }
  };
  var SHOT_SPEED = { arrow: 16, knife: 16, rock: 7, tomato: 7, boulder: 7, fireball: 7, beam: 30, laser: 30, spark: 14, ember: 14, cannonball: 9, bomb: 11 };   // cells per second

  var C = TUNE.cols, R = TUNE.rows;
  var T = { GRASS: 0, WATER: 1, ROCK: 2, WALL: 3, GATE: 4, YARD: 5 };

  /* The left fort. The right fort is the same thing turned half a circle,
     so both corners are identical and either team can sit in either one. */
  var FORT0 = {
    wall: { x: 2, y: 21, w: 15, h: 13 },
    gate: [{ x: 16, y: 26 }, { x: 16, y: 27 }],
    home: { x: 8, y: 26, w: 3, h: 3 },
    garden: { x: 12, y: 29, w: 3, h: 3 },      // the fourth corner of the yard: a Good keep's protected plot
    field: { x: 8, y: 30, w: 3, h: 3 },        // a Good keep's second plot, also inside the walls
    graveNear: { x: 9, y: 12, w: 3, h: 3 },    // an Evil keep gets a graveyard of its own close by, outside the walls,
                                               // and another inside them, in the corner where a Good keep has its first plot
    inside: [
      { x: 4, y: 23, w: 3, h: 3 },
      { x: 12, y: 23, w: 3, h: 3 },
      { x: 4, y: 29, w: 3, h: 3 }
    ],
    outside: [
      { x: 3, y: 16, w: 3, h: 3 },
      { x: 8, y: 16, w: 3, h: 3 },
      { x: 13, y: 16, w: 3, h: 3 },
      { x: 19, y: 22, w: 3, h: 3 },
      { x: 19, y: 30, w: 3, h: 3 }
    ]
  };

  var GRAVES0 = [
    { x: 27, y: 25, w: 3, h: 3 },
    { x: 22, y: 9, w: 3, h: 3 }
  ];

  function rotRect(r) { return { x: C - r.x - r.w, y: R - r.y - r.h, w: r.w, h: r.h }; }
  function rotCell(c) { return { x: C - 1 - c.x, y: R - 1 - c.y }; }
  function idx(x, y) { return y * C + x; }
  function inRect(r, x, y) { return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function rectGap(r, x, y) { return dist(Math.max(r.x, Math.min(r.x + r.w, x)), Math.max(r.y, Math.min(r.y + r.h, y)), x, y); }
  function nearestOnRect(r, x, y) {
    return { x: Math.max(r.x + 0.01, Math.min(r.x + r.w - 0.01, x)), y: Math.max(r.y + 0.01, Math.min(r.y + r.h - 0.01, y)) };
  }

  function inBay(x, y) {
    var ex = (x + 0.5) / 15, ey = (y + 0.5) / 10;
    return ex * ex + ey * ey < 1;
  }

  var MAP = (function buildMap() {
    var terrain = new Uint8Array(C * R);
    var owner = new Int8Array(C * R);
    var section = new Int8Array(C * R);     // which wall a wall cell belongs to: side * 4 + (0 top, 1 right, 2 bottom, 3 left). Corners are -1.
    var sectionCells = [[], [], [], [], [], [], [], []];
    var x, y, s;
    for (y = 0; y < R; y++) for (x = 0; x < C; x++) {
      owner[idx(x, y)] = -1; section[idx(x, y)] = -1;
      if (inBay(x, y)) terrain[idx(x, y)] = T.WATER;
      else if (inBay(C - 1 - x, R - 1 - y)) terrain[idx(x, y)] = T.ROCK;
    }
    var forts = [
      FORT0,
      {
        wall: rotRect(FORT0.wall),
        gate: FORT0.gate.map(rotCell),
        home: rotRect(FORT0.home),
        garden: rotRect(FORT0.garden),
        field: rotRect(FORT0.field),
        graveNear: rotRect(FORT0.graveNear),
        inside: FORT0.inside.map(rotRect),
        outside: FORT0.outside.map(rotRect)
      }
    ];
    for (s = 0; s < 2; s++) {
      var w = forts[s].wall, x1 = w.x + w.w - 1, y1 = w.y + w.h - 1;
      for (y = w.y; y <= y1; y++) for (x = w.x; x <= x1; x++) {
        var edge = (x === w.x || y === w.y || x === x1 || y === y1);
        terrain[idx(x, y)] = edge ? T.WALL : T.YARD;
        owner[idx(x, y)] = s;
        if (!edge) continue;
        var corner = (x === w.x || x === x1) && (y === w.y || y === y1);
        if (corner) continue;
        var k = y === w.y ? 0 : x === x1 ? 1 : y === y1 ? 2 : 3;
        section[idx(x, y)] = s * 4 + k;
        sectionCells[s * 4 + k].push({ x: x, y: y });
      }
      forts[s].gate.forEach(function (g) { terrain[idx(g.x, g.y)] = T.GATE; });
    }
    var graves = [GRAVES0[0], rotRect(GRAVES0[0]), GRAVES0[1], rotRect(GRAVES0[1])];   // the four out in the open, there in every match
    return { terrain: terrain, owner: owner, section: section, sectionCells: sectionCells, forts: forts, graves: graves };
  })();

  /* The map with every wall standing. */
  function staticOpen(x, y, side) {
    if (x < 0 || y < 0 || x >= C || y >= R) return false;
    var t = MAP.terrain[idx(x, y)];
    if (t === T.WATER || t === T.ROCK || t === T.WALL) return false;
    if (t === T.GATE) return MAP.owner[idx(x, y)] === side;   // the gate opens only for its own side
    return true;
  }

  /* The map as it is right now: a broken wall is rubble anyone can cross. */
  var overWalls = false;       // true only while a way is being found for the mob or the black skeletons, who go over or under any wall
  function isOpen(s, x, y, side) {
    if (x < 0 || y < 0 || x >= C || y >= R) return false;
    var i = idx(x, y), t = MAP.terrain[i];
    if (t === T.WATER || t === T.ROCK) return false;
    if (overWalls) return !s.blocked[i];
    if (t === T.WALL || t === T.GATE) {
      var sec = MAP.section[i];
      if (sec >= 0 && s.sections[sec].broken) return !s.blocked[i];
      if (t === T.WALL) return false;
      if (MAP.owner[i] !== side) return false;
    }
    return !s.blocked[i];
  }

  /* ---------- new game ---------- */

  /* A small dice roller with a seed, used only by the pirates, so a match with the same seed replays the same way. */
  function rnd(s) {
    s.seed = (s.seed + 0x6D2B79F5) >>> 0;
    var t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /* The pirates' next visit. There is one in every ten-minute stretch of a match, at a random moment in that stretch,
     and each time they roll afresh who to pick on: the left fort, the right fort, both or neither. */
  function planVisit(s, k) {
    var whole = 2 * TUNE.pirateSail + TUNE.pirateStay, from = k * TUNE.pirateCycle + (k === 0 ? TUNE.pirateFrom : 0), to = (k + 1) * TUNE.pirateCycle - whole - 5;
    var at = from + rnd(s) * (to - from), who = Math.floor(rnd(s) * 4);
    return { k: k, arrive: at, anchor: at + TUNE.pirateSail, leave: at + TUNE.pirateSail + TUNE.pirateStay, gone: at + whole,
      victims: [!!(who & 1), !!(who & 2)], next: at + TUNE.pirateSail + 2, seen: false, left: false };
  }

  /* opts (all optional): dayNight: true to switch day and night on, heroes: [kind, kind], pirates: 'never' (the default) or 'on', seed: a number. */
  function isNight(s) { return !!s.dayNight && Math.floor(s.time / TUNE.dayLength) % 2 === 1; }
  function inItsHalf(s, when) { return (when === 'night') === isNight(s); }
  function speedOf(s, u) {
    var k = KINDS[u.kind], when = s.dayNight ? DAY_SPEED[u.kind] : null;
    return when ? k.speed * (inItsHalf(s, when) ? TUNE.dayFast : TUNE.daySlow) : k.speed;
  }
  function newGame(teamA, teamB, opts) {
    opts = opts || {};
    teamA = TEAMS[teamA] ? teamA : 'good';
    teamB = TEAMS[teamB] ? teamB : 'evil';
    var s = {
      time: 0,
      nextId: 1,
      winner: null,          // 0 or 1, or -1 for a draw
      comet: null,           // set when the comet has landed: { scores: [a, b] }
      dayNight: !!opts.dayNight,   // day and night take turns, and tilt a few units
      sides: [
        { team: teamA, money: TUNE.startMoney, alt: false, earned: 0, purse: 0, kills: 0, heroUsed: false, hero: TEAMS[teamA].hero, plundered: 0, wishes: [] },
        { team: teamB, money: TUNE.startMoney, alt: teamA === teamB, earned: 0, purse: 0, kills: 0, heroUsed: false, hero: TEAMS[teamB].hero, plundered: 0, wishes: [] }   // alternate colors in a mirror match
      ],
      seed: (opts.seed >>> 0) || 1,
      pirates: null,         // set when a ship is due this match
      homes: [],
      lots: [],
      graves: [],
      gardens: [],
      fields: [],
      sections: [],
      units: [],
      shots: [],
      blows: [],             // melee hits struck this tick, applied together
      critters: [],          // the rat, the zombie and the crow: nobody's (Dec 12)
      wild: null,            // when the next zombie and crow are due, when creatures are on
      events: [],
      blocked: new Uint8Array(C * R)
    };
    var side, i;
    for (side = 0; side < 2; side++) {
      var f = MAP.forts[side], good = true;                 // both teams have two plots now: crops for Good, boneyards for Evil
      s.homes.push({ side: side, rect: f.home, queue: [], hp: TUNE.keepHp, maxHp: TUNE.keepHp });
      s.gardens.push({ side: side, rect: f.garden, exists: good, hp: good ? TUNE.gardenHp : 0, maxHp: TUNE.gardenHp });
      s.fields.push({ side: side, rect: f.field, exists: good, hp: good ? TUNE.fieldHp : 0, maxHp: TUNE.fieldHp });
      for (i = 0; i < f.inside.length; i++) s.lots.push({ id: s.lots.length, side: side, inside: true, rect: f.inside[i], building: null });
      for (i = 0; i < f.outside.length; i++) s.lots.push({ id: s.lots.length, side: side, inside: false, rect: f.outside[i], building: null });
      for (i = 0; i < 4; i++) s.sections.push({ id: side * 4 + i, side: side, k: i, hp: TUNE.wallHp, maxHp: TUNE.wallHp, broken: false });
    }
    function grave(rect, owner, inside) { s.graves.push({ id: s.graves.length, rect: rect, big: false, owner: owner, inside: inside, hp: TUNE.graveHp, maxHp: TUNE.graveHp, exists: true }); }
    MAP.graves.forEach(function (g) { grave(g, -1, false); });
    rebuildBlocked(s);
    for (side = 0; side < 2; side++) {
      var gate = MAP.forts[side].gate[0];
      for (i = 0; i < TUNE.startHorde; i++) {
        var made = spawnNear(s, side, s.homes[side].rect, gate.x, gate.y, TEAMS[s.sides[side].team].basic, 2);
      }
      {                                                    // two of the horde start out on the plots, already at work
        s.units.filter(function (u) { return u.side === side; }).slice(0, TUNE.haulers).forEach(function (u) {
          if (!takePlot(s, u)) return;
          var sp = plotSpot(plotOf(s, u).rect, side); u.x = sp.x; u.y = sp.y; u.hstate = 1;
        });
      }
    }
    for (side = 0; side < 2; side++) {                       // the hero each side picked before the match
      var pick = opts.heroes && opts.heroes[side];
      if (pick && TEAMS[s.sides[side].team].heroes.indexOf(pick) >= 0) s.sides[side].hero = pick;
    }
    if (opts.pirates && opts.pirates !== 'never') s.pirates = planVisit(s, 0);
    if (opts.creatures) s.wild = { zombieAt: TUNE.zombieFrom + rnd(s) * (TUNE.zombieGapMax - TUNE.zombieGapMin), crowAt: TUNE.crowFrom + rnd(s) * (TUNE.crowGapMax - TUNE.crowGapMin), nextId: 1 };
    s.events.length = 0;
    return s;
  }

  function rebuildBlocked(s) {
    var b = s.blocked, i, x, y;
    for (i = 0; i < b.length; i++) b[i] = 0;
    function fill(r) { for (y = r.y; y < r.y + r.h; y++) for (x = r.x; x < r.x + r.w; x++) b[idx(x, y)] = 1; }
    s.homes.forEach(function (h) { fill(h.rect); });
    s.lots.forEach(function (l) { if (l.building && l.building.type !== 'plot') fill(l.rect); });      // a plot is walked on, like the ones at home
  }

  function unitCount(s, side) {
    var n = 0;
    for (var i = 0; i < s.units.length; i++) if (s.units[i].side === side) n++;
    return n;
  }
  function queued(s, side) {
    var n = s.homes[side].queue.length;
    s.lots.forEach(function (l) { if (l.side === side && l.building) n += l.building.queue.length; });
    return n;
  }

  function haulerCount(s, side) {
    var n = 0;
    for (var i = 0; i < s.units.length; i++) if (s.units[i].side === side && s.units[i].haul && s.units[i].hp > 0) n++;
    return n;
  }

  /* Good's two plots, and who is on them. */
  var PLOTS = ['garden', 'field'];
  /* Plots out in the open (Dec 12): the four old graveyards. Anyone's Peasant or Skeleton can tend one, one at a time,
     and while they do their side earns more. They are named 'open0' to 'open3'. */
  function openIndex(name) { return typeof name === 'string' && name.indexOf('open') === 0 ? +name.slice(4) : -1; }
  function openTender(s, i) {
    for (var j = 0; j < s.units.length; j++) { var u = s.units[j]; if (u.haul && u.plot === 'open' + i && u.hp > 0) return u; }
    return null;
  }
  /* A plot you built on one of your lots (Dec 12) is named 'lot' and the lot's number. It pays like an open plot while one of your horde tends it. */
  function lotIndex(name) { return typeof name === 'string' && name.indexOf('lot') === 0 ? +name.slice(3) : -1; }
  function builtPlot(s, i, side) { var l = s.lots[i]; return l && l.side === side && l.building && l.building.type === 'plot' && l.building.done ? l : null; }
  function plotOf(s, u) {
    var li = lotIndex(u.plot);
    if (li >= 0) { var bl = builtPlot(s, li, u.side); return bl ? { exists: true, hp: bl.building.hp, rect: bl.rect } : { exists: false, hp: 0 }; }
    return homePlotOf(s, u);
  }
  function homePlotOf(s, u) { var oi = openIndex(u.plot); return oi >= 0 ? s.graves[oi] : u.plot === 'field' ? s.fields[u.side] : s.gardens[u.side]; }
  function plotByName(s, side, name) { return name === 'field' ? s.fields[side] : s.gardens[side]; }
  function tenderOf(s, side, name) {
    for (var i = 0; i < s.units.length; i++) { var u = s.units[i]; if (u.side === side && u.haul && u.plot === name && u.hp > 0) return u; }
    return null;
  }
  function takePlot(s, u, want) {
    var oi = openIndex(want);
    if (oi >= 0) {
      if (!s.graves[oi] || openTender(s, oi)) return false;
      u.haul = true; u.plot = want; u.carry = false; u.hstate = 0;
      u.target = null; u.forced = false; u.dest = null; u.run = false; u.path = []; u.repath = 0; u.stance = null; u.ward = null;
      return true;
    }
    var names = want ? [want].concat(PLOTS) : PLOTS.slice();
    s.lots.forEach(function (l, li) { if (builtPlot(s, li, u.side)) names.push('lot' + li); });      // the two at home first, then any you built
    for (var i = 0; i < names.length; i++) {
      var li2 = lotIndex(names[i]), pl = li2 >= 0 ? (builtPlot(s, li2, u.side) ? { exists: true, hp: 1 } : { exists: false, hp: 0 }) : plotByName(s, u.side, names[i]);
      if (pl.exists && pl.hp > 0 && !tenderOf(s, u.side, names[i])) {
        u.haul = true; u.plot = names[i]; u.carry = false; u.hstate = 0;
        u.target = null; u.forced = false; u.dest = null; u.run = false; u.path = []; u.repath = 0;
        return true;
      }
    }
    return false;
  }

  /* How much of the full income a side is getting, from 0 to 1.
     Good: half from each of its two plots when a Peasant is tending it, and half of that when nobody is.
     Evil: an equal share for every graveyard still standing. */
  function incomeShare(s, side) {
    {
      var share = 0;
      PLOTS.forEach(function (name) {
        var pl = plotByName(s, side, name), t;
        if (!pl.exists || pl.hp <= 0) return;
        t = tenderOf(s, side, name);
        share += 0.5 * (t && t.hstate === 1 ? 1 : TUNE.untended);
      });
      for (var g = 0; g < s.graves.length; g++) { var ot = openTender(s, g); if (ot && ot.side === side && ot.hstate === 1) share += TUNE.openShare; }
      for (var bl = 0; bl < s.lots.length; bl++) { if (!builtPlot(s, bl, side)) continue; var bt = tenderOf(s, side, 'lot' + bl); if (bt && bt.hstate === 1) share += TUNE.openShare; }
      return share;
    }
  }

  /* The open cells in rings around a rectangle, out to a given depth. */
  function ringCells(s, r, side, depth) {
    var out = [], x, y, d = depth || 1;
    for (y = r.y - d; y < r.y + r.h + d; y++) for (x = r.x - d; x < r.x + r.w + d; x++) {
      if (inRect(r, x, y)) continue;
      if (isOpen(s, x, y, side)) out.push({ x: x, y: y });
    }
    return out;
  }

  function cellTaken(s, x, y) {
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (Math.floor(u.x) === x && Math.floor(u.y) === y && !u.path.length) return true;
    }
    return false;
  }

  function makeUnit(s, side, kind, x, y) {
    var k = KINDS[kind];
    var u = {
      id: s.nextId++, n: (s.sides[side].made = (s.sides[side].made || 0) + 1), side: side, kind: kind, cls: k.cls, hp: k.hp, maxHp: k.hp,
      x: x, y: y, path: [], face: side === 0 ? 1 : -1,
      cd: 0, think: 0, repath: 0, target: null, forced: false, dest: null, run: false, anim: 0, inciteCd: k.power && k.power.type === 'bomb' ? TUNE.bombCharge / TUNE.slow : 0, skip: {},
      job: null, hold: false, fixing: false,
      haul: false, plot: null, carry: false, hstate: 0, htimer: 0
    };
    s.units.push(u);
    return u;
  }

  /* The map is the same turned half a circle, so the right fort must break every tie the way the left fort would
     if the map were turned. cellKey orders cells for the left fort, and in the turned order for the right. */
  /* Where a tender stands on a plot: the same spot for both forts once the map is turned. */
  function plotSpot(r, side) { return side === 1 ? { x: r.x + r.w - 0.7, y: r.y + r.h - 1.0 } : { x: r.x + 0.7, y: r.y + 1.0 }; }
  /* Which cell a point is in. A point exactly on a line between two cells goes to the mirror cell for the right fort. */
  function fl(side, v) { return side === 1 ? Math.ceil(v) - 1 : Math.floor(v); }
  function cellKey(side, x, y) { return side === 1 ? (R - 1 - y) * C + (C - 1 - x) : y * C + x; }
  function spawnNear(s, side, rect, tx, ty, kind, depth) {
    var ring = ringCells(s, rect, side, depth);
    if (!ring.length) return null;
    ring.sort(function (a, b) { var d = dist(a.x, a.y, tx, ty) - dist(b.x, b.y, tx, ty); return Math.abs(d) > 1e-9 ? d : cellKey(side, a.x, a.y) - cellKey(side, b.x, b.y); });
    var spot = ring[0];
    for (var i = 0; i < ring.length; i++) if (!cellTaken(s, ring[i].x, ring[i].y)) { spot = ring[i]; break; }
    return makeUnit(s, side, kind, spot.x + 0.5, spot.y + 0.5);
  }

  /* ---------- finding a way ---------- */

  function Heap() { this.a = []; }
  Heap.prototype.push = function (n) {
    var a = this.a; a.push(n);
    var i = a.length - 1;
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      var t = a[p]; a[p] = a[i]; a[i] = t; i = p;
    }
  };
  Heap.prototype.pop = function () {
    var a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      var i = 0, n = a.length;
      for (;;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < n && a[l].f < a[m].f) m = l;
        if (r < n && a[r].f < a[m].f) m = r;
        if (m === i) break;
        var t = a[m]; a[m] = a[i]; a[i] = t; i = m;
      }
    }
    return top;
  };

  function nearestOpen(s, side, tx, ty, fromX, fromY) {
    var cx = fl(side, tx), cy = fl(side, ty);
    if (isOpen(s, cx, cy, side)) return { x: cx, y: cy };
    var best = null, bestD = 1e9;
    for (var rad = 1; rad <= 8 && !best; rad++) {
      for (var y = cy - rad; y <= cy + rad; y++) for (var x = cx - rad; x <= cx + rad; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== rad) continue;
        if (!isOpen(s, x, y, side)) continue;
        var d = dist(x + 0.5, y + 0.5, tx, ty) + 0.01 * dist(x + 0.5, y + 0.5, fromX, fromY);
        if (d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && best && cellKey(side, x, y) < cellKey(side, best.x, best.y))) { bestD = d; best = { x: x, y: y }; }
      }
    }
    return best;
  }

  var H3 = 0.8660254037844386;
  var RING12 = [[1, 0], [H3, 0.5], [0.5, H3], [0, 1], [-0.5, H3], [-H3, 0.5], [-1, 0], [-H3, -0.5], [-0.5, -H3], [0, -1], [0.5, -H3], [H3, -0.5]];
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  var DIRS_TURNED = DIRS.map(function (d) { return [-d[0], -d[1]]; });      // the same order as the right fort sees it

  function lineOpen(s, side, ax, ay, bx, by) {
    var d = dist(ax, ay, bx, by);
    if (d < 0.001) return true;
    var steps = Math.ceil(d / 0.2);
    var nx = -(by - ay) / d * 0.3, ny = (bx - ax) / d * 0.3;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps, px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
      if (!isOpen(s, fl(side, px), fl(side, py), side)) return false;
      if (!isOpen(s, fl(side, px + nx), fl(side, py + ny), side)) return false;
      if (!isOpen(s, fl(side, px - nx), fl(side, py - ny), side)) return false;
    }
    return true;
  }

  /* Returns a list of points to walk through, or null when there is no way. */
  function findPath(s, side, sx, sy, tx, ty) {
    var start = nearestOpen(s, side, sx, sy, sx, sy);
    var goal = nearestOpen(s, side, tx, ty, sx, sy);
    if (!start || !goal) return null;
    var exact = (goal.x === fl(side, tx) && goal.y === fl(side, ty));
    var endX = exact ? tx : goal.x + 0.5, endY = exact ? ty : goal.y + 0.5;
    if (start.x === goal.x && start.y === goal.y) return [{ x: endX, y: endY }];

    var g = new Float32Array(C * R), from = new Int32Array(C * R), closed = new Uint8Array(C * R);
    for (var i = 0; i < g.length; i++) { g[i] = 1e9; from[i] = -1; }
    var heap = new Heap(), dirs = side === 1 ? DIRS_TURNED : DIRS;
    var si = idx(start.x, start.y), gi = idx(goal.x, goal.y);
    g[si] = 0;
    heap.push({ i: si, f: 0 });
    var found = false;
    while (heap.a.length) {
      var cur = heap.pop().i;
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === gi) { found = true; break; }
      var cx = cur % C, cy = (cur - cx) / C;
      for (var d = 0; d < 8; d++) {
        var nx = cx + dirs[d][0], ny = cy + dirs[d][1];
        if (!isOpen(s, nx, ny, side)) continue;
        if (d >= 4 && (!isOpen(s, cx + dirs[d][0], cy, side) || !isOpen(s, cx, cy + dirs[d][1], side))) continue;
        var ni = idx(nx, ny);
        if (closed[ni]) continue;
        var ng = g[cur] + (d >= 4 ? 1.4142 : 1);
        if (ng < g[ni]) {
          g[ni] = ng; from[ni] = cur;
          var hx = Math.abs(nx - goal.x), hy = Math.abs(ny - goal.y);
          heap.push({ i: ni, f: ng + Math.max(hx, hy) + 0.4142 * Math.min(hx, hy) });
        }
      }
    }
    if (!found) return null;
    var cells = [];
    for (var c = gi; c !== -1; c = from[c]) cells.push({ x: (c % C) + 0.5, y: Math.floor(c / C) + 0.5 });
    cells.reverse();
    cells[cells.length - 1] = { x: endX, y: endY };
    cells[0] = { x: sx, y: sy };
    // pull the string tight so units do not walk in staircases
    var out = [], at = 0;
    while (at < cells.length - 1) {
      var next = at + 1;
      for (var j = cells.length - 1; j > at + 1; j--) {
        if (lineOpen(s, side, cells[at].x, cells[at].y, cells[j].x, cells[j].y)) { next = j; break; }
      }
      out.push(cells[next]);
      at = next;
    }
    return out;
  }

  /* ---------- what the player can do ---------- */

  function towerCount(s, side) {
    var n = 0;
    s.lots.forEach(function (l) { if (l.side === side && l.building && l.building.type === 'tower') n++; });
    return n;
  }
  function buildOptions(s, lotId) {
    var lot = s.lots[lotId];
    if (!lot || lot.building) return [];
    var side = s.sides[lot.side], team = TEAMS[side.team], maxed = towerCount(s, lot.side) >= TUNE.towerMax;
    return [{
      type: 'plot', name: team.plot, cost: TUNE.plotCost,
      ok: side.money >= TUNE.plotCost,
      why: side.money < TUNE.plotCost ? 'Not enough ' + team.money : ''
    }, {
      type: 'army', name: team.army, cost: TUNE.armyCost,
      ok: side.money >= TUNE.armyCost,
      why: side.money < TUNE.armyCost ? 'Not enough ' + team.money : ''
    }, {
      type: 'shop', name: team.shop, cost: TUNE.armyCost,
      ok: side.money >= TUNE.armyCost,
      why: side.money < TUNE.armyCost ? 'Not enough ' + team.money : ''
    }, {
      type: 'tower', name: team.tower, cost: TUNE.towerCost,
      ok: !maxed && side.money >= TUNE.towerCost,
      why: maxed ? 'Two towers at most' : side.money < TUNE.towerCost ? 'Not enough ' + team.money : ''
    }];
  }

  function build(s, lotId, type) {
    var opts = buildOptions(s, lotId), opt = null;
    for (var i = 0; i < opts.length; i++) if (opts[i].type === type) opt = opts[i];
    if (!opt || !opt.ok) return false;
    var lot = s.lots[lotId], tower = type === 'tower', hp = tower ? TOWERS[s.sides[lot.side].team].hp : type === 'plot' ? TUNE.plotHp : TUNE.armyHp;
    s.sides[lot.side].money -= opt.cost;
    lot.building = { type: type, progress: 0, done: false, time: tower ? TUNE.towerBuildTime : type === 'plot' ? TUNE.plotBuildTime : TUNE.armyBuildTime, hp: hp, maxHp: hp, queue: [], cd: 0, aim: null, cost: opt.cost };
    rebuildBlocked(s); nudgeOut(s); repathAll(s);
    s.events.push({ type: 'build', side: lot.side, lot: lotId });
    return true;
  }

  function tearDown(s, lotId) {
    var lot = s.lots[lotId];
    if (!lot || !lot.building) return false;
    lot.building = null;
    rebuildBlocked(s); repathAll(s);
    return true;
  }

  /* Room (Dec 12): each Tavern, Workshop or tower supports so many of the units it makes, in any mix. More buildings, more units.
     Units in training count. Lose a building and nobody is lost, but nothing more of that kind trains until there is room again. */
  var HOUSE = { army: TRAIN, shop: SHOP, tower: TOWER_TRAIN }, ROOM = { army: 'armyRoom', shop: 'shopRoom', tower: 'towerRoom' };
  function houseRoom(s, side, type) {
    if (!HOUSE[type]) return { have: 0, room: 0 };
    var kinds = HOUSE[type][s.sides[side].team], n = 0, have = 0;
    s.lots.forEach(function (l) {
      if (l.side !== side || !l.building || l.building.type !== type) return;
      if (l.building.done) n++;
      l.building.queue.forEach(function (q) { if (kinds.indexOf(q.kind) >= 0) have++; });
    });
    s.units.forEach(function (u) { if (u.side === side && u.hp > 0 && kinds.indexOf(u.kind) >= 0) have++; });
    return { have: have, room: n * TUNE[ROOM[type]] };
  }
  /* What a building can train right now. where is {home: side} or {lot: id}. */
  function trainList(s, where) {
    var side, kinds, queue;
    if (where.home !== undefined) {
      side = where.home; queue = s.homes[side].queue;
      kinds = [TEAMS[s.sides[side].team].basic, s.sides[side].hero];   // the keep makes the horde, and the one hero
    } else {
      var lot = s.lots[where.lot];
      if (!lot || !lot.building || !lot.building.done || lot.building.type === 'plot') return [];
      side = lot.side; queue = lot.building.queue;
      var house = houseRoom(s, side, lot.building.type), houseType = lot.building.type;
      kinds = (lot.building.type === 'shop' ? SHOP : lot.building.type === 'tower' ? TOWER_TRAIN : TRAIN)[s.sides[side].team];
    }
    var sd = s.sides[side], team = TEAMS[sd.team];
    var full = !!house && house.have >= house.room, busy = queue.length >= TUNE.trainQueueMax;
    var fullWhy = full ? 'Full: ' + house.have + ' of ' + house.room + (houseType === 'tower' && towerCount(s, side) >= TUNE.towerMax ? '' : '. Build another ' + team[houseType] + ' for more') : '';
    var crowd = hordeCount(s, side) >= TUNE.hordeMax;
    return kinds.map(function (kind) {
      var k = KINDS[kind], poor = sd.money < k.cost;
      if (kind === team.basic && crowd) return { kind: kind, name: k.name, cost: k.cost, ok: false, why: TUNE.hordeMax + ' ' + k.name + 's at most' };
      var early = !!k.hero && s.time < TUNE.heroAt, used = !!k.hero && sd.heroUsed;
      return { kind: kind, name: k.name, cost: k.cost, ok: !full && !busy && !poor && !early && !used,
        why: used ? 'One hero a match' : early ? 'Not before ' + Math.floor(TUNE.heroAt / 60) + ':' + ('0' + TUNE.heroAt % 60).slice(-2) : full ? fullWhy : busy ? 'Three at a time' : poor ? 'Not enough ' + team.money : '' };
    });
  }

  function train(s, where, kind) {
    var opts = trainList(s, where), opt = null;
    for (var i = 0; i < opts.length; i++) if (opts[i].kind === kind) opt = opts[i];
    if (!opt || !opt.ok) return false;
    var side = where.home !== undefined ? where.home : s.lots[where.lot].side;
    var queue = where.home !== undefined ? s.homes[side].queue : s.lots[where.lot].building.queue;
    s.sides[side].money -= opt.cost;
    if (KINDS[kind].hero) s.sides[side].heroUsed = true;
    queue.push({ kind: kind, timer: KINDS[kind].time });
    return true;
  }

  /* How many of the horde a side has: Peasants or Skeletons, the Knights, mob and skeletons they became, and any still in training. */
  function hordeCount(s, side) {
    var basic = TEAMS[s.sides[side].team].basic, n = 0;
    s.units.forEach(function (u) { if (u.side === side && u.hp > 0 && (u.kind === basic || KINDS[u.kind].base === basic || u.cls === 'swarm')) n++; });
    s.homes[side].queue.forEach(function (q) { if (q.kind === basic) n++; });
    return n;
  }

  /* Weapons and armor, sold at the Workshop or Forge in packs of three. Each one goes to a random Peasant (or Skeleton)
     who is not tending a plot and does not have it yet, and makes him a Knight (or Grave Knight).
     A weapon makes him hit harder, armor gives him more health. He can have both. */
  function equipWho(s, side, what) {
    var basic = TEAMS[s.sides[side].team].basic;
    return s.units.filter(function (u) { return u.side === side && u.hp > 0 && !u.haul && !u.charge && (u.kind === basic || KINDS[u.kind].base === basic) && !u[what]; });
  }
  function equipOptions(s, lotId) {
    var lot = s.lots[lotId];
    if (!lot || !lot.building || !lot.building.done || lot.building.type !== 'shop') return [];
    var sd = s.sides[lot.side], team = TEAMS[sd.team];
    return [['weapon', 'Weapons'], ['armor', 'Armor']].map(function (w) {
      var n = equipWho(s, lot.side, w[0]).length, poor = sd.money < TUNE.packCost;
      return { what: w[0], name: w[1] + ' for ' + TUNE.packSize, cost: TUNE.packCost, ready: n, ok: n > 0 && !poor,
        why: !n ? 'Nobody free to take ' + (w[0] === 'weapon' ? 'a weapon' : 'armor') : poor ? 'Not enough ' + team.money : '' };
    });
  }
  function equip(s, lotId, what) {
    var opts = equipOptions(s, lotId), opt = null;
    for (var i = 0; i < opts.length; i++) if (opts[i].what === what) opt = opts[i];
    if (!opt || !opt.ok) return 0;
    var lot = s.lots[lotId], side = lot.side, pool = equipWho(s, side, what), got = [], team = TEAMS[s.sides[side].team];
    s.sides[side].money -= opt.cost;
    while (pool.length && got.length < TUNE.packSize) {
      var u = pool.splice(Math.floor(rnd(s) * pool.length), 1)[0];
      u[what] = true;
      if (u.kind === team.basic) { u.kind = team.key === 'good' ? 'knight' : 'graveknight'; u.cls = KINDS[u.kind].cls; }
      if (what === 'armor') { u.maxHp += TUNE.armorHp; u.hp += TUNE.armorHp; }
      got.push(u.id);
      s.events.push({ type: 'equip', side: side, what: what, x: u.x, y: u.y });
    }
    return got.length;
  }

  /* Lining things up (Dec 12): order a building, a unit or a pack you cannot afford yet and it waits in line.
     The line is served in order, so the money saves up for whatever is first. Anything held up by something
     other than money (a full training queue, a full army) lets the next in line go ahead. Whatever can no longer
     be bought at all (the lot was built on, the building fell) drops out.
     A wish is { t: 'train', home: side } or { t: 'train', lot: id }, with kind; { t: 'build', lot, type }; or { t: 'equip', lot, what }. */
  function wishSide(s, w) { return w.t === 'train' && w.home !== undefined ? w.home : s.lots[w.lot] ? s.lots[w.lot].side : -1; }
  function wishOption(s, w) {
    var list, key, want;
    if (w.t === 'train') { list = trainList(s, w.home !== undefined ? { home: w.home } : { lot: w.lot }); key = 'kind'; want = w.kind; }
    else if (w.t === 'build') { list = buildOptions(s, w.lot); key = 'type'; want = w.type; }
    else if (w.t === 'equip') { list = equipOptions(s, w.lot); key = 'what'; want = w.what; }
    else return null;
    for (var i = 0; i < list.length; i++) if (list[i][key] === want) return list[i];
    return null;
  }
  function onlyShort(o) { return !!o && !o.ok && /^Not enough/.test(o.why || ''); }
  function wishName(s, w) { var o = wishOption(s, w); return o ? o.name : ''; }
  function grant(s, w) {
    if (w.t === 'train') return train(s, w.home !== undefined ? { home: w.home } : { lot: w.lot }, w.kind);
    if (w.t === 'build') return build(s, w.lot, w.type);
    return equip(s, w.lot, w.what) > 0;
  }
  /* Put something in line. Only for what money alone is holding up. One building to a lot: a new choice replaces the old. */
  function wish(s, w) {
    var side = wishSide(s, w), o = wishOption(s, w);
    if (side < 0 || !onlyShort(o)) return false;
    var list = s.sides[side].wishes || (s.sides[side].wishes = []), clean = w.t === 'train' ? (w.home !== undefined ? { t: 'train', home: w.home, kind: w.kind } : { t: 'train', lot: w.lot, kind: w.kind }) : w.t === 'build' ? { t: 'build', lot: w.lot, type: w.type } : { t: 'equip', lot: w.lot, what: w.what };
    if (w.t === 'build') for (var i = 0; i < list.length; i++) if (list[i].t === 'build' && list[i].lot === w.lot) { list[i] = clean; return true; }
    if (list.length >= TUNE.wishMax) return false;
    list.push(clean);
    return true;
  }
  function unwish(s, side, n) {
    var list = s.sides[side] && s.sides[side].wishes;
    if (!list || !(n >= 0 && n < list.length)) return false;
    list.splice(n, 1);
    return true;
  }
  function stepWishes(s) {
    for (var side = 0; side < 2; side++) {
      var list = s.sides[side].wishes, i = 0;
      if (!list || !list.length) continue;
      while (i < list.length) {
        var o = wishOption(s, list[i]);
        if (!o || wishSide(s, list[i]) !== side) { list.splice(i, 1); continue; }
        if (o.ok) { grant(s, list[i]); list.splice(i, 1); continue; }
        if (onlyShort(o)) break;                             // the money saves up for this one
        i++;                                                 // held up by something else: let the next go ahead
      }
    }
  }
  function unitById(s, id) {
    for (var i = 0; i < s.units.length; i++) if (s.units[i].id === id) return s.units[i];
    return null;
  }

  /* March somewhere. Units fight anything they meet on the way, unless run is true. */
  function orderMove(s, ids, x, y, run) {
    var n = 0;
    ids.forEach(function (id, k) {
      var u = unitById(s, id);
      if (!u || u.charge) return;                           // the mob and the black skeletons take no orders
      var many = ids.length > 1;
      if (u.stance === 'guard') { u.stance = null; u.ward = null; }      // new marching orders end a guard duty
      var turn = u.side === 1 ? -1 : 1;                      // the right fort forms up the same way, turned half a circle
      var tx = x + (many ? turn * (k % 4 - 1.5) * 0.9 : 0), ty = y + (many ? turn * (Math.floor(k / 4) % 5) * 0.9 : 0);
      u.target = null; u.forced = false; u.path = []; u.repath = 0; u.job = null; u.fixing = false;
      u.haul = false; u.plot = null; u.carry = false; u.hstate = 0;       // a Peasant given marching orders leaves the field
      u.hold = true;                                       // a Blacksmith told to move stays put until given a wall
      u.dest = { x: tx, y: ty }; u.run = !!run;
      if (u.run) { var p = findPath(s, u.side, u.x, u.y, tx, ty); u.path = p || []; if (!p) { u.dest = null; u.run = false; } }
      n++;
    });
    return n;
  }

  /* Send a Blacksmith or Alchemist to mend one of their own cracked walls. Returns the ids that could not. */
  function orderRepair(s, ids, secId) {
    var sec = s.sections[secId], refused = [];
    ids.forEach(function (uid) {
      var u = unitById(s, uid);
      if (!u) return;
      if (!sec || u.cls !== 'fixer' || sec.side !== u.side || sec.broken || sec.hp >= sec.maxHp) { refused.push(uid); return; }
      u.hold = false; u.dest = null; u.run = false; u.path = []; u.fixing = false;
      u.job = secId;
      if (!goRepair(s, u, secId)) { u.job = null; refused.push(uid); }
    });
    return refused;
  }

  /* Tell fighters to attack one thing: {k:'unit'|'lot'|'home'|'wall'|'garden'|'grave', id}. Returns the ids that cannot hurt it. */
  function orderAttack(s, ids, ref) {
    var refused = [];
    ids.forEach(function (uid) {
      var u = unitById(s, uid);
      if (!u) return;
      var info = targetInfo(s, ref, u.x, u.y);
      if (u.charge || !info || !canHit(s, u, info)) { refused.push(uid); return; }
      u.target = { k: ref.k, id: ref.id }; u.forced = true; u.dest = null; u.run = false; u.path = []; u.repath = 0; u.skip = {};
      if (u.stance === 'guard') { u.stance = null; u.ward = null; }
      u.haul = false; u.plot = null; u.carry = false; u.hstate = 0;
    });
    return refused;
  }

  /* Stances (Dec 12). Push is the usual: go for any enemy in sight. Hold: stay put and fight only what comes within reach.
     Guard: stay beside one of your own units and fight whatever comes near it. */
  function canStand(u) { return u && u.hp > 0 && !u.charge && !u.haul && u.cls !== 'fixer'; }
  function setStance(s, ids, st) {
    var n = 0;
    ids.forEach(function (id) {
      var u = unitById(s, id);
      if (!canStand(u)) return;
      u.ward = null; u.stance = st === 'hold' ? 'hold' : null;
      if (st === 'hold') { u.dest = null; u.run = false; u.path = []; if (!u.forced) u.target = null; }
      n++;
    });
    return n;
  }
  function setGuard(s, ids, wardId) {
    var w = unitById(s, wardId), n = 0;
    if (!w || w.hp <= 0) return 0;
    ids.forEach(function (id) {
      var u = unitById(s, id);
      if (!canStand(u) || u === w || u.side !== w.side) return;
      u.stance = 'guard'; u.ward = wardId; u.target = null; u.forced = false; u.dest = null; u.run = false; u.path = []; u.repath = 0;
      n++;
    });
    return n;
  }
  /* Retreat: run home without stopping to fight, to a spot between your keep and your gate. */
  function retreatSpot(side) {
    var f = MAP.forts[0], hx = f.home.x + f.home.w / 2, hy = f.home.y + f.home.h / 2, g = f.gate[0], d = dist(hx, hy, g.x + 0.5, g.y + 0.5) || 1;
    var x = hx + (g.x + 0.5 - hx) / d * 3, y = hy + (g.y + 0.5 - hy) / d * 3;
    return side === 1 ? { x: C - x, y: R - y } : { x: x, y: y };
  }
  function retreat(s, ids) {
    var by = [[], []];
    ids.forEach(function (id) { var u = unitById(s, id); if (u && u.hp > 0 && !u.charge && !u.haul) by[u.side].push(id); });
    for (var side = 0; side < 2; side++) if (by[side].length) { var p = retreatSpot(side); orderMove(s, by[side], p.x, p.y, true); }
    return by[0].length + by[1].length;
  }
  function nearestFoe(s, u, cx, cy, r) {
    var best = null, bd = r;
    for (var i = 0; i < s.units.length; i++) {
      var o = s.units[i];
      if (o.side === u.side || o.hp <= 0 || u.skip['unit:' + o.id] > s.time) continue;
      var d = dist(cx, cy, o.x, o.y);
      if (d <= bd) { bd = d; best = { k: 'unit', id: o.id }; }
    }
    return best;
  }

  /* Send Peasants to tend a plot, one to a plot. want names the plot clicked, if any. Returns the ids that cannot. */
  function orderHaul(s, ids, want) {
    var refused = [];
    ids.forEach(function (uid) {
      var u = unitById(s, uid);
      if (!u) return;
      var basic = TEAMS[s.sides[u.side].team].basic;
      if (u.kind !== basic || (u.haul && u.hstate === 1 && (!want || u.plot === want))) { if (u.kind !== basic) refused.push(uid); return; }
      if (!takePlot(s, u, want)) refused.push(uid);
    });
    return refused;
  }

  /* The Village Idiot's one move: every Peasant near him picks up a torch and joins the mob.
     The Necromancer's is the same thing for Evil: every Skeleton near him rises as a black skeleton.
     There is no going back from either. */
  function inciteTargets(s, leader) {
    var k = KINDS[leader.kind];
    if (!k.turns) return [];
    return s.units.filter(function (p) {
      return p.side === leader.side && p.hp > 0 && (p.kind === k.turns || KINDS[p.kind].base === k.turns) && dist(p.x, p.y, leader.x, leader.y) <= TUNE.inciteRadius;
    });
  }
  /* The leaders (Dec 12, 9:22pm): no more turning the horde and sending it at the keep. Any of the horde near the Village Idiot
     or the Necromancer simply hits harder while it stays near him, and is back to normal when it walks away. Still under your orders,
     and the walls stop it like everyone else. incite is kept only so an old order does nothing. */
  function stepLeaders(s) {
    var i, j, leaders = [];
    for (i = 0; i < s.units.length; i++) { s.units[i].boost = false; if (KINDS[s.units[i].kind].turns && s.units[i].hp > 0) leaders.push(s.units[i]); }
    for (j = 0; j < leaders.length; j++) inciteTargets(s, leaders[j]).forEach(function (p) { p.boost = true; });
  }
  function incite(s, leaderId) { return 0; }
  function turnForGood(s, leaderId) {                      // the old move, not used by the game any more
    var u = unitById(s, leaderId);
    if (!u || !KINDS[u.kind].turns || u.inciteCd > 0) return 0;
    var near = inciteTargets(s, u), into = KINDS[u.kind].into;
    near.forEach(function (p) {
      p.kind = into; p.cls = KINDS[into].cls; p.hp = p.maxHp = KINDS[into].hp + (p.armor ? TUNE.armorHp : 0);      // a Knight keeps his armor and weapon in the mob
      p.path = []; p.target = null; p.dest = null; p.run = false; p.cd = 0; p.think = 0;
      p.haul = false; p.plot = null; p.carry = false; p.hstate = 0;
      p.charge = true; p.forced = false; p.repath = 0;       // from here on they make straight for the enemy keep, and nobody can call them back
    });
    if (near.length) { u.inciteCd = TUNE.inciteCooldown; s.events.push({ type: 'incite', side: u.side, x: u.x, y: u.y, n: near.length, kind: u.kind }); }
    return near.length;
  }

  /* A hero's move. The White Wizard heals everyone on his side within reach (himself too).
     The Rat King hurts every enemy unit within reach. Returns how many it touched. */
  function power(s, id) {
    var u = unitById(s, id);
    if (!u || u.hp <= 0 || !KINDS[u.kind].power || KINDS[u.kind].power.type === 'bomb' || u.inciteCd > 0) return 0;
    var p = KINDS[u.kind].power, n = 0;
    s.units.forEach(function (o) {
      if (o.hp <= 0 || dist(o.x, o.y, u.x, u.y) > TUNE.heroPowerRadius) return;
      if (p.type === 'heal' && o.side === u.side && (o.hp < o.maxHp || o.sick)) { o.hp = Math.min(o.maxHp, o.hp + TUNE.heroPowerAmount); if (o.sick) cure(s, o); n++; }
      if (p.type === 'plague' && o.side !== u.side) { o.hp -= TUNE.heroPowerAmount; n++; }
    });
    if (n) { u.inciteCd = TUNE.heroPowerCooldown; s.events.push({ type: 'power', side: u.side, kind: u.kind, power: p.type, x: u.x, y: u.y, n: n }); }
    return n;
  }
  /* The Dragon's and the Dark Wizard's fireball: thrown at a spot within reach once it has charged.
     It flies over walls and bursts, hurting every enemy unit and enemy building on a lot in the burst. Not walls, keeps or plots. */
  function bombReady(s, u) { return !!u && u.hp > 0 && !!KINDS[u.kind].power && KINDS[u.kind].power.type === 'bomb' && u.inciteCd <= 0; }
  function bomb(s, id, x, y) {
    var u = unitById(s, id);
    if (!bombReady(s, u) || x < 0 || y < 0 || x >= C || y >= R) return false;
    var d = dist(u.x, u.y, x, y);
    if (d > TUNE.bombRange) return false;
    u.inciteCd = TUNE.bombCharge / TUNE.slow; u.anim = 0.3;
    if (Math.abs(x - u.x) > 0.05) u.face = x > u.x ? 1 : -1;
    s.shots.push({ kind: 'bomb', side: u.side, x0: u.x, y0: u.y - 0.6, x1: x, y1: y, t: 0, dur: Math.max(0.3, d / SHOT_SPEED.bomb), ref: null, dmg: 0,
      blast: { side: enemyOf(u.side), r: TUNE.bombRadius, dmg: TUNE.bombDmg, credit: true, lots: true } });
    s.events.push({ type: 'bomb', side: u.side, x: u.x, y: u.y });
    return true;
  }
  function powerTargets(s, u) {
    var p = KINDS[u.kind].power;
    if (!p || p.type === 'bomb') return 0;
    return s.units.filter(function (o) {
      if (o.hp <= 0 || dist(o.x, o.y, u.x, u.y) > TUNE.heroPowerRadius) return false;
      return p.type === 'heal' ? (o.side === u.side && (o.hp < o.maxHp || o.sick)) : o.side !== u.side;
    }).length;
  }
  /* How far a unit's move or healing reaches, for drawing the ring. 0 when it has none. */
  function reachOf(kind) {
    var k = KINDS[kind];
    return k.turns ? TUNE.inciteRadius : k.power ? (k.power.type === 'bomb' ? TUNE.bombRange : TUNE.heroPowerRadius) : k.heal ? TUNE.healRadius : 0;
  }

  function nudgeOut(s) {
    s.units.forEach(function (u) {
      if (isOpen(s, Math.floor(u.x), Math.floor(u.y), u.side)) return;
      var c = nearestOpen(s, u.side, u.x, u.y, u.x, u.y);
      if (c) { u.x = c.x + 0.5; u.y = c.y + 0.5; }
    });
  }

  function repathAll(s) {
    s.units.forEach(function (u) {
      if (!u.path.length) return;
      u.path = []; u.repath = 0; u.run = false; u.fixing = false;
      if (u.haul) u.hstate = 0;
    });
  }

  /* ---------- fighting ---------- */

  function enemyOf(side) { return 1 - side; }

  /* Where a target is and what it is, seen from one spot. Null when it is gone.
     owner is the side it belongs to, or -1 for a graveyard, which belongs to nobody. */
  function targetInfo(s, ref, fx, fy) {
    var o, p;
    if (!ref) return null;
    if (ref.k === 'unit') {
      o = unitById(s, ref.id);
      if (!o || o.hp <= 0) return null;
      return { x: o.x, y: o.y, cls: o.cls, owner: o.side, structure: false, d: dist(fx, fy, o.x, o.y), armor: !!o.armor, light: !!KINDS[o.kind].light };
    }
    if (ref.k === 'wall') {
      o = s.sections[ref.id];
      if (!o || o.broken) return null;
      var cells = MAP.sectionCells[ref.id], best = null, bd = 1e9;
      for (var i = 0; i < cells.length; i++) {
        var d = dist(fx, fy, cells[i].x + 0.5, cells[i].y + 0.5);
        if (d < bd) { bd = d; best = cells[i]; }
      }
      return { x: best.x + 0.5, y: best.y + 0.5, cls: 'wall', owner: o.side, structure: true, d: bd };
    }
    var owner;
    if (ref.k === 'lot') { o = s.lots[ref.id]; if (!o || !o.building) return null; owner = o.side; }
    else if (ref.k === 'home') { o = s.homes[ref.id]; if (!o || o.hp <= 0) return null; owner = o.side; }
    else if (ref.k === 'garden') { o = s.gardens[ref.id]; if (!o || !o.exists || o.hp <= 0) return null; owner = o.side; }
    else if (ref.k === 'field') { o = s.fields[ref.id]; if (!o || !o.exists || o.hp <= 0) return null; owner = o.side; }
    else if (ref.k === 'grave') { o = s.graves[ref.id]; if (!o || o.hp <= 0) return null; owner = -1; }
    else return null;
    p = nearestOnRect(o.rect, fx, fy);
    return { x: p.x, y: p.y, cls: 'building', owner: owner, structure: true, d: dist(fx, fy, p.x, p.y), grave: ref.k === 'grave' };
  }

  /* Siege only hurts walls and buildings. Nothing else can hurt a wall.
     A graveyard can be attacked by anyone whose enemy is Evil, because that is where Evil's bones come from. */
  function canHit(s, u, info) {
    var k = KINDS[u.kind];
    if (!k.dmg) return false;
    if (info.grave) return false;                          // the graveyards are scenery now
    else if (info.owner === u.side) return false;
    if (k.cls === 'siege') return info.structure || !!k.light;      // the tomato tank and the Cyclops lob at units too (Dec 12). The trebuchets do not.
    return info.cls !== 'wall';
  }

  function damageFor(u, info, s) {
    var k = KINDS[u.kind], m = (MULT[k.cls] && MULT[k.cls][info.cls]) || 1;
    if (k.extra && k.extra[info.cls]) m *= k.extra[info.cls];           // a unit's own edge on top of its class
    if (info.structure && k.cls !== 'siege') m *= TUNE.structureMult;
    if (s && s.dayNight && DAY_HIT[u.kind] && inItsHalf(s, DAY_HIT[u.kind])) m *= TUNE.dayHit;      // Barbarians by day, Trolls by night
    if (!info.structure) {                                   // armor and the light artillery (Dec 12)
      if (info.armor) m *= k.cls === 'shooter' ? TUNE.armorVsShot : k.light ? TUNE.lightVsArmor : k.cls === 'healer' ? TUNE.healerVsArmor : 1;
      if (info.light) m *= k.cls === 'shooter' ? TUNE.shotVsLight : k.cls === 'healer' ? TUNE.healerVsLight : u.armor ? TUNE.armorVsLight : 1;
    }
    if (u.boost) m *= TUNE.leaderHit;                       // near the Village Idiot or the Necromancer
    return (k.dmg + (u.weapon ? TUNE.weaponDmg : 0)) * m;        // a weapon from the Workshop or Forge stays with its owner
  }

  function acquire(s, u) {
    var k = KINDS[u.kind], sight = Math.max(TUNE.sight, k.range + 1.5), best = null, bs = 1e9, i, d, o, info, foe = enemyOf(u.side);
    function skipped(key) { return u.skip[key] > s.time; }
    function consider(ref, pen) {
      if (skipped(ref.k + ':' + ref.id)) return;
      info = targetInfo(s, ref, u.x, u.y);
      if (info && info.d <= sight && info.d + pen < bs) { bs = info.d + pen; best = ref; }
    }
    if (k.cls !== 'siege' || k.light) {
      for (i = 0; i < s.units.length; i++) {
        o = s.units[i];
        if (o.side === u.side || o.hp <= 0) continue;
        d = dist(u.x, u.y, o.x, o.y);
        if (d <= sight && d < bs && !skipped('unit:' + o.id)) { bs = d; best = { k: 'unit', id: o.id }; }
      }
    }
    var pen = k.cls === 'siege' && !k.light ? 0 : 100;          // fighters, and the light artillery, deal with enemy units before buildings
    for (i = 0; i < s.lots.length; i++) if (s.lots[i].side === foe && s.lots[i].building) consider({ k: 'lot', id: i }, pen);
    consider({ k: 'home', id: foe }, pen);
    consider({ k: 'garden', id: foe }, pen);
    consider({ k: 'field', id: foe }, pen);
    // nobody goes for a graveyard on their own: that takes an order, so armies do not stop at every headstone they pass
    if (k.cls === 'siege') for (i = 0; i < 4; i++) consider({ k: 'wall', id: foe * 4 + i }, 0);
    return best;
  }

  function applyDamage(s, ref, dmg, free) {
    var o;
    if (ref.k === 'unit') {
      o = unitById(s, ref.id);
      if (!o || o.hp <= 0) return;
      o.hp -= dmg;
      s.events.push({ type: 'hit', x: o.x, y: o.y });
    } else if (ref.k === 'lot') {
      o = s.lots[ref.id];
      if (!o || !o.building) return;
      o.building.hp -= dmg;
      s.events.push({ type: 'hit', x: o.rect.x + 1.5, y: o.rect.y + 1.5 });
      if (o.building.hp <= 0) {
        if (!free) s.sides[1 - o.side].kills += o.building.cost || TUNE.armyCost;      // what the pirates knock down scores for nobody
        s.events.push({ type: 'destroyed', side: o.side, x: o.rect.x + 1.5, y: o.rect.y + 1.5, what: 'building' });
        tearDown(s, ref.id);
      }
    } else if (ref.k === 'home') {
      o = s.homes[ref.id];
      if (!o || o.hp <= 0) return;
      o.hp -= dmg;
      s.events.push({ type: 'hit', x: o.rect.x + 1.5, y: o.rect.y + 1.5 });
      if (o.hp <= 0) { o.hp = 0; s.winner = 1 - ref.id; s.events.push({ type: 'win', side: 1 - ref.id }); }
    } else if (ref.k === 'garden' || ref.k === 'grave' || ref.k === 'field') {
      o = ref.k === 'garden' ? s.gardens[ref.id] : ref.k === 'field' ? s.fields[ref.id] : s.graves[ref.id];
      if (!o || o.hp <= 0) return;
      o.hp -= dmg;
      s.events.push({ type: 'hit', x: o.rect.x + o.rect.w / 2, y: o.rect.y + o.rect.h / 2 });
      if (o.hp <= 0) {                                 // gone for the match, and the income goes with it
        o.hp = 0;
        s.events.push({ type: 'destroyed', x: o.rect.x + o.rect.w / 2, y: o.rect.y + o.rect.h / 2, what: ref.k });
      }
    } else if (ref.k === 'wall') {
      o = s.sections[ref.id];
      if (!o || o.broken) return;
      o.hp -= dmg;
      if (o.hp <= 0) {
        o.hp = 0; o.broken = true;                     // gone for the match
        s.events.push({ type: 'breach', side: o.side, sec: o.id });
        repathAll(s);
      }
    }
  }

  /* Standing walls and gates stop arrows, rocks and tomatoes. Break a wall and shots fly through the gap. */
  function shotClear(s, ax, ay, bx, by) {
    var d = dist(ax, ay, bx, by), steps = Math.ceil(d / 0.25);
    for (var i = 1; i < steps; i++) {
      var t = i / steps, x = Math.floor(ax + (bx - ax) * t), y = Math.floor(ay + (by - ay) * t);
      if (x < 0 || y < 0 || x >= C || y >= R) continue;
      var ter = MAP.terrain[idx(x, y)];
      if (ter !== T.WALL && ter !== T.GATE) continue;
      var sec = MAP.section[idx(x, y)];
      if (sec < 0 || !s.sections[sec].broken) return false;
    }
    return true;
  }

  /* When a fighter cannot walk straight to its target, find a spot it can shoot from. */
  function standoff(s, u, info, range) {
    var best = null, bd = 1e9;
    for (var a = 0; a < 12; a++) {
      var x = info.x + RING12[a][0] * range * 0.85, y = info.y + RING12[a][1] * range * 0.85;      // typed-out numbers, so every browser gets the same answer
      if (!isOpen(s, Math.floor(x), Math.floor(y), u.side)) continue;
      if (info.cls !== 'wall' && !shotClear(s, x, y, info.x, info.y)) continue;
      var d = dist(u.x, u.y, x, y);
      if (d < bd) { var p = findPath(s, u.side, u.x, u.y, x, y); if (p) { bd = d; best = p; } }
    }
    return best;
  }

  function moveAlong(u, dt, speed) {
    var left = speed * dt;
    while (left > 0 && u.path.length) {
      var p = u.path[0], d = dist(u.x, u.y, p.x, p.y);
      if (Math.abs(p.x - u.x) > 0.01) u.face = p.x > u.x ? 1 : -1;
      if (d <= left) { u.x = p.x; u.y = p.y; u.path.shift(); left -= d; }
      else { u.x += (p.x - u.x) / d * left; u.y += (p.y - u.y) / d * left; left = 0; }
    }
  }

  /* Walk to where the player pointed. Returns true while still on the way. */
  function march(s, u, dt, speed) {
    if (!u.dest) return false;
    if (!u.path.length) {
      if (dist(u.x, u.y, u.dest.x, u.dest.y) < 0.7) { u.dest = null; return false; }
      if (u.repath > 0) return true;
      u.repath = 0.5;
      var q = findPath(s, u.side, u.x, u.y, u.dest.x, u.dest.y);
      if (!q) { u.dest = null; return false; }
      u.path = q;
      var end = q[q.length - 1];
      u.dest = { x: end.x, y: end.y };
    }
    moveAlong(u, dt, speed);
    return true;
  }

  /* A Peasant tending a plot: walk there and stay. They do not fight while they work. */
  function stepHauler(s, u, dt) {
    var k = KINDS[u.kind], f = plotOf(s, u);
    if (!f.exists || f.hp <= 0) { u.haul = false; u.plot = null; u.hstate = 0; u.path = []; return; }
    u.repath -= dt;
    if (u.path.length) { moveAlong(u, dt, speedOf(s, u)); return; }
    if (u.hstate === 3) { u.hstate = 1; return; }                                           // reached the plot
    if (u.hstate === 1) return;                                                             // tending
    if (u.repath > 0) return;
    u.repath = 1;
    var ps = plotSpot(f.rect, u.side), p = findPath(s, u.side, u.x, u.y, ps.x, ps.y);
    if (p) { u.path = p; u.hstate = 3; }
  }

  /* The mob and the black skeletons. Once turned they make straight for the enemy keep: over the walls on ladders,
     or under them through a burrow. They do not stop to fight on the way. Whoever gets there hits the keep. */
  function stepCharger(s, u, dt, strike) {
    var k = KINDS[u.kind], ref = { k: 'home', id: enemyOf(u.side) }, info = targetInfo(s, ref, u.x, u.y);
    if (!info) return;
    u.dest = null;
    var foe = null, fd = k.range + TUNE.chargeFight;        // fight back (Dec 12): swing at an enemy who has closed with them, then carry on
    for (var i = 0; i < s.units.length; i++) {
      var o = s.units[i];
      if (o.side === u.side || o.hp <= 0) continue;
      var od = dist(o.x, o.y, u.x, u.y);
      if (od < fd) { fd = od; foe = o; }
    }
    if (foe && info.d > k.range + 0.4) {
      u.target = { k: 'unit', id: foe.id }; u.path = [];
      if (Math.abs(foe.x - u.x) > 0.05) u.face = foe.x > u.x ? 1 : -1;
      if (strike && u.cd <= 0) { u.cd = k.cd; u.anim = 0.25; s.blows.push({ ref: u.target, dmg: damageFor(u, { cls: foe.cls, structure: false, armor: !!foe.armor, light: !!KINDS[foe.kind].light }, s) }); }
      return;
    }
    u.target = ref;
    if (info.d <= k.range + 0.4) {
      u.path = [];
      if (Math.abs(info.x - u.x) > 0.05) u.face = info.x > u.x ? 1 : -1;
      if (strike && u.cd <= 0) { u.cd = k.cd; u.anim = 0.25; s.blows.push({ ref: ref, dmg: damageFor(u, info, s) }); }
      return;
    }
    if (strike) return;
    if (!u.path.length && u.repath <= 0) {
      u.repath = 1;
      overWalls = true;
      var p = findPath(s, u.side, u.x, u.y, info.x, info.y);
      overWalls = false;
      if (p) u.path = p;
    }
    moveAlong(u, dt, speedOf(s, u));
  }

  /* Every tick has two passes so neither fort gets the first blow: first everyone who can strike does, all at once,
     then everyone else thinks and walks. strike says which pass this is. */
  function stepFighter(s, u, dt, strike) {
    var k = KINDS[u.kind];
    if (u.haul) { if (!strike) stepHauler(s, u, dt); return; }
    if (strike) {
      u.cd -= dt; u.think -= dt; u.repath -= dt;
      if (u.anim > 0) u.anim -= dt;
      if (u.inciteCd > 0) u.inciteCd -= dt;
    }

    if (u.charge) { stepCharger(s, u, dt, strike); return; }
    if (u.run) {                                        // running: no stopping to fight
      if (strike) return;
      moveAlong(u, dt, speedOf(s, u));
      if (!u.path.length) { u.run = false; u.dest = null; }
      return;
    }

    if (u.stance === 'guard' && !u.forced) {            // on guard: stay by the ward, and go only for what threatens it
      var w = unitById(s, u.ward);
      if (!w || w.hp <= 0) { u.stance = null; u.ward = null; }
      else {
        var ti = u.target ? targetInfo(s, u.target, w.x, w.y) : null;
        if (u.target && (!ti || ti.d > TUNE.guardLeash)) { u.target = null; u.path = []; }
        if (!u.target && k.dmg && k.cls !== 'siege' && u.think <= 0) { u.think = 0.35; u.target = nearestFoe(s, u, w.x, w.y, TUNE.guardRadius); if (u.target) { u.path = []; u.repath = 0; } }
        if (!u.target) {
          if (strike) return;
          if (dist(u.x, u.y, w.x, w.y) > 2) {
            if (u.repath <= 0 || !u.path.length) { u.repath = 0.5; u.path = findPath(s, u.side, u.x, u.y, w.x, w.y) || []; }
            moveAlong(u, dt, speedOf(s, u));
            if (dist(u.x, u.y, w.x, w.y) <= 1.5) u.path = [];
          } else u.path = [];
          return;
        }
      }
    }
    var info = u.target ? targetInfo(s, u.target, u.x, u.y) : null;
    if (u.target && (!info || (!u.forced && info.d > TUNE.sight * 1.8))) { u.target = null; u.forced = false; info = null; u.path = []; }
    if (!u.target && k.dmg && u.think <= 0) {
      u.think = 0.35;
      u.target = u.stance === 'hold' ? nearestFoe(s, u, u.x, u.y, k.range + 0.6) : u.stance === 'guard' ? null : acquire(s, u);
      if (u.target) { info = targetInfo(s, u.target, u.x, u.y); if (u.stance !== 'hold') { u.path = []; u.repath = 0; } }
    }

    if (u.target && info && k.minRange && info.d < k.minRange) {      // too close for a lob: back off to the end of the reach first
      if (strike) return;
      if (u.repath <= 0 || !u.path.length) {
        u.repath = 0.5;
        var mid = (k.minRange + k.range) / 2, away = info.d > 0.01 ? info.d : 1;
        var bx = info.x + (u.x - info.x) / away * mid, by = info.y + (u.y - info.y) / away * mid;
        u.path = (isOpen(s, Math.floor(bx), Math.floor(by), u.side) && findPath(s, u.side, u.x, u.y, bx, by)) || standoff(s, u, info, mid / 0.85) || [];
      }
      moveAlong(u, dt, speedOf(s, u));
      return;
    }
    if (u.target && info) {
      var reach = k.range + (info.structure ? 0.4 : 0.15);
      if (info.d <= reach && (!k.shot || info.cls === 'wall' || shotClear(s, u.x, u.y, info.x, info.y))) {
        u.path = [];
        if (Math.abs(info.x - u.x) > 0.05) u.face = info.x > u.x ? 1 : -1;
        if (strike && u.cd <= 0) {
          u.cd = k.cd; u.anim = 0.25;
          var dmg = damageFor(u, info, s);
          if (k.shot) {
            s.shots.push({ kind: k.shot, side: u.side, x0: u.x, y0: u.y, x1: info.x, y1: info.y, t: 0,
              dur: Math.max(0.12, info.d / SHOT_SPEED[k.shot]), ref: { k: u.target.k, id: u.target.id }, dmg: dmg,
              splash: k.light && u.target.k === 'unit' ? { kind: u.kind, weapon: !!u.weapon, side: u.side } : null });
          } else if (k.cleave && u.target.k === 'unit') {      // a hero's swing hits every enemy in reach
            for (var ci = 0; ci < s.units.length; ci++) {
              var o2 = s.units[ci];
              if (o2.side !== u.side && o2.hp > 0 && dist(u.x, u.y, o2.x, o2.y) <= k.cleave) s.blows.push({ ref: { k: 'unit', id: o2.id }, dmg: k.dmg });
            }
          } else s.blows.push({ ref: { k: u.target.k, id: u.target.id }, dmg: dmg });
        }
        return;
      }
      if (u.stance === 'hold' && !u.forced) { u.target = null; if (strike) return; march(s, u, dt, speedOf(s, u)); return; }      // holding: no chasing
      if (strike) return;
      if (u.repath <= 0 || !u.path.length) {
        u.repath = info.structure ? 2 : 0.5;
        var p = findPath(s, u.side, u.x, u.y, info.x, info.y);
        if (!p && k.range > 2) p = standoff(s, u, info, k.range);
        if (!p) {                                       // cannot get there: leave it alone for a few seconds
          u.skip[u.target.k + ':' + u.target.id] = s.time + 3 * TUNE.slow;
          u.target = null; u.forced = false; u.path = [];
          return;
        }
        u.path = p;
      }
      moveAlong(u, dt, speedOf(s, u));
      return;
    }
    if (strike) return;
    march(s, u, dt, speedOf(s, u));
  }

  /* ---------- repairs: the Blacksmith and the Alchemist ---------- */

  /* Walk to the nearest spot beside a wall that this unit can reach. */
  function goRepair(s, u, secId) {
    var cells = MAP.sectionCells[secId], spots = [], seen = {}, i, d;
    var dirs = u.side === 1 ? DIRS_TURNED : DIRS;
    for (i = 0; i < cells.length; i++) for (d = 0; d < 4; d++) {
      var x = cells[i].x + dirs[d][0], y = cells[i].y + dirs[d][1], key = x + ',' + y;
      if (seen[key] || !isOpen(s, x, y, u.side)) continue;
      seen[key] = 1;
      spots.push({ x: x + 0.5, y: y + 0.5, d: dist(x + 0.5, y + 0.5, u.x, u.y) });
    }
    spots.sort(function (a, b) { return Math.abs(a.d - b.d) > 1e-9 ? a.d - b.d : cellKey(u.side, Math.floor(a.x), Math.floor(a.y)) - cellKey(u.side, Math.floor(b.x), Math.floor(b.y)); });
    for (i = 0; i < spots.length && i < 4; i++) {
      var p = findPath(s, u.side, u.x, u.y, spots[i].x, spots[i].y);
      if (p) { u.path = p; u.fixing = false; return true; }
    }
    return false;
  }

  function besideWall(u, secId) {
    var cells = MAP.sectionCells[secId];
    for (var i = 0; i < cells.length; i++) if (dist(u.x, u.y, cells[i].x + 0.5, cells[i].y + 0.5) < 1.6) return true;
    return false;
  }

  /* Left alone, a Blacksmith or Alchemist walks to their side's most damaged wall and mends it. */
  function stepFixer(s, u, dt) {
    var k = KINDS[u.kind];
    u.think -= dt; u.repath -= dt;
    if (u.run) { moveAlong(u, dt, speedOf(s, u)); if (!u.path.length) { u.run = false; u.dest = null; } return; }
    if (u.dest) { u.fixing = false; if (march(s, u, dt, speedOf(s, u))) return; }
    var sec = u.job !== null ? s.sections[u.job] : null;
    if (sec && (sec.broken || sec.hp >= sec.maxHp)) { u.job = null; u.fixing = false; u.path = []; sec = null; }
    if (!sec) {
      if (u.hold || u.think > 0) return;
      u.think = 1;
      var best = -1, worst = 1;
      for (var i = 0; i < 4; i++) {
        var c = s.sections[u.side * 4 + i];
        if (!c.broken && c.hp / c.maxHp < worst) { worst = c.hp / c.maxHp; best = c.id; }
      }
      if (best < 0) return;
      u.job = best;
      if (!goRepair(s, u, best)) u.job = null;
      return;
    }
    if (u.path.length) { moveAlong(u, dt, speedOf(s, u)); return; }
    if (!besideWall(u, u.job)) {
      if (u.repath > 0) return;
      u.repath = 1;
      if (!goRepair(s, u, u.job)) u.job = null;
      return;
    }
    u.fixing = true;
    sec.hp = Math.min(sec.maxHp, sec.hp + TUNE.repairRate * dt);
  }

  function stepShots(s, dt) {
    for (var i = s.shots.length - 1; i >= 0; i--) {
      var sh = s.shots[i];
      sh.t += dt;
      if (sh.t < sh.dur) continue;
      s.events.push({ type: 'land', kind: sh.kind, x: sh.x1, y: sh.y1 });
      if (sh.ref) applyDamage(s, sh.ref, sh.dmg, sh.pirate);
      if (sh.splash) {                                     // a lob on units also hits the enemies right around where it lands
        var by = { kind: sh.splash.kind, weapon: sh.splash.weapon };
        for (var q = 0; q < s.units.length; q++) {
          var v = s.units[q];
          if (v.side === sh.splash.side || v.hp <= 0 || (sh.ref && sh.ref.id === v.id) || dist(v.x, v.y, sh.x1, sh.y1) > TUNE.lobSplash) continue;
          v.hp -= damageFor(by, { cls: v.cls, structure: false, armor: !!v.armor, light: !!KINDS[v.kind].light }, s);
        }
      }
      if (sh.blast) {                                      // a cannonball also hurts that fort's units near where it lands
        for (var j = 0; j < s.units.length; j++) {
          var o = s.units[j];
          if (o.side !== sh.blast.side || o.hp <= 0 || dist(o.x, o.y, sh.x1, sh.y1) > sh.blast.r) continue;
          o.hp -= sh.blast.dmg;
          if (o.hp <= 0 && !sh.blast.credit) o.unpaid = true;   // nobody scores for what the pirates kill
        }
        if (sh.blast.lots) s.lots.forEach(function (l) {      // a fireball also burns that fort's buildings in the burst
          if (l.side === sh.blast.side && l.building && rectGap(l.rect, sh.x1, sh.y1) <= sh.blast.r * 0.5) applyDamage(s, { k: 'lot', id: l.id }, sh.blast.dmg);
        });
      }
      s.shots.splice(i, 1);
    }
  }

  /* Units standing on top of each other shuffle apart. */
  function spread(s, dt) {
    for (var i = 0; i < s.units.length; i++) {
      var a = s.units[i];
      if (a.path.length) continue;
      for (var j = i + 1; j < s.units.length; j++) {
        var b = s.units[j];
        if (b.path.length) continue;
        var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d >= 0.6) continue;
        if (d < 0.001) { dx = ((a.n * 7 + b.n) % 5) - 2 || 1; dy = ((a.n + b.n * 3) % 5) - 2; if (a.side === 1) { dx = -dx; dy = -dy; } d = Math.sqrt(dx * dx + dy * dy); }
        var push = 1.2 * dt, px = dx / d * push, py = dy / d * push;
        if (isOpen(s, Math.floor(b.x + px), Math.floor(b.y + py), b.side)) { b.x += px; b.y += py; }
        if (isOpen(s, Math.floor(a.x - px), Math.floor(a.y - py), a.side)) { a.x -= px; a.y -= py; }
      }
    }
  }

  /* ---------- the score, the towers and the comet ---------- */

  function worth(kind) { return kind === 'mob' ? KINDS.peasant.cost : kind === 'skeleton' ? KINDS.deadpeasant.cost : (KINDS[kind].cost || 0); }

  /* What the comet counts. The fort is worth up to 100: half for the keep's health, a quarter for the walls,
     a quarter for the income still coming in. On top of that, a point for every 10 of enemy units and buildings destroyed. */
  function scoreParts(s, side) {
    var walls = 0;
    for (var i = 0; i < 4; i++) { var sec = s.sections[side * 4 + i]; if (!sec.broken) walls += sec.hp / sec.maxHp; }
    var keep = 50 * s.homes[side].hp / s.homes[side].maxHp, wall = 25 * walls / 4, supply = 25 * incomeShare(s, side);
    var kills = s.sides[side].kills / 10;
    return { keep: keep, walls: wall, supply: supply, kills: kills, total: Math.round(keep + wall + supply + kills) };
  }
  function score(s, side) { return scoreParts(s, side).total; }

  function stepTowers(s, dt) {
    for (var i = 0; i < s.lots.length; i++) {
      var lot = s.lots[i], b = lot.building;
      if (!b || b.type !== 'tower' || !b.done) continue;
      b.cd -= dt;
      if (b.cd > 0) continue;
      var t = TOWERS[s.sides[lot.side].team], cx = lot.rect.x + 1.5, cy = lot.rect.y + 1.5, best = null, bd = TUNE.towerRange;
      for (var j = 0; j < s.units.length; j++) {
        var u = s.units[j];
        if (u.side === lot.side || u.hp <= 0) continue;
        var d = dist(cx, cy, u.x, u.y);
        if (d <= bd && shotClear(s, cx, cy, u.x, u.y)) { bd = d; best = u; }
      }
      if (!best) { b.cd = 0.2; continue; }                   // nothing in reach: look again shortly
      b.cd = t.cd; b.aim = { x: best.x, y: best.y };      // both towers' shots fly at the same speed, whatever they look like
      s.shots.push({ kind: t.shot, side: lot.side, x0: cx, y0: cy - 1.6, x1: best.x, y1: best.y, t: 0,
        dur: Math.max(0.08, bd / 30), ref: { k: 'unit', id: best.id }, dmg: t.dmg * (TOWER_MULT[best.cls] || 1) });
    }
  }

  function bury(s) {
    for (var i = s.units.length - 1; i >= 0; i--) {
      var u = s.units[i];
      if (u.hp > 0) continue;
      if (!u.unpaid) s.sides[1 - u.side].kills += worth(u.kind);
      s.events.push({ type: 'death', side: u.side, kind: u.kind, x: u.x, y: u.y });
      s.units.splice(i, 1);
    }
  }

  /* ---------- healers ---------- */

  /* The Pixie and the Red Mage steadily mend every unit of their side standing close to them (not themselves).
     A unit near two healers is mended at the rate of one. */
  function stepHealers(s, dt) {
    var done = {}, i, j;
    for (i = 0; i < s.units.length; i++) {
      var h = s.units[i];
      if (h.hp <= 0 || !KINDS[h.kind].heal) continue;
      for (j = 0; j < s.units.length; j++) {
        var o = s.units[j];
        if (o === h || o.side !== h.side || o.hp <= 0 || (o.hp >= o.maxHp && !o.sick) || done[o.id]) continue;
        if (dist(o.x, o.y, h.x, h.y) > TUNE.healRadius) continue;
        o.hp = Math.min(o.maxHp, o.hp + TUNE.healRate * dt);
        if (o.sick) cure(s, o);                         // any amount of healing cures the plague
        o.mended = s.time; done[o.id] = 1;
      }
    }
  }

  /* ---------- the pirates ---------- */

  var SHIP_OUT = { x: -5, y: 2.5 }, SHIP_IN = { x: 6, y: 4 };
  /* Where the ship is right now, or null when there is none to see. */
  function pirateShip(s) {
    var p = s.pirates;
    if (!p || s.time < p.arrive || s.time >= p.gone) return null;
    var a = s.time < p.anchor ? (s.time - p.arrive) / TUNE.pirateSail : s.time < p.leave ? 1 : 1 - (s.time - p.leave) / TUNE.pirateSail;
    return { x: SHIP_OUT.x + (SHIP_IN.x - SHIP_OUT.x) * a, y: SHIP_OUT.y + (SHIP_IN.y - SHIP_OUT.y) * a, anchored: s.time >= p.anchor && s.time < p.leave, leaving: s.time >= p.leave };
  }
  function fireCannon(s, x, y, ref, side) {
    var d = dist(SHIP_IN.x, SHIP_IN.y, x, y);
    s.shots.push({ kind: 'cannonball', side: -1, x0: SHIP_IN.x, y0: SHIP_IN.y, x1: x, y1: y, t: 0, dur: Math.max(0.3, d / SHOT_SPEED.cannonball),
      ref: ref, dmg: TUNE.pirateBall, pirate: true, blast: side < 0 ? null : { side: side, r: TUNE.pirateSplashRadius, dmg: TUNE.pirateSplash } });
    s.events.push({ type: 'cannon', side: side, x: x, y: y });
  }
  function stepPirates(s) {
    var p = s.pirates;
    if (!p) return;
    if (!p.seen && s.time >= p.arrive) { p.seen = true; s.events.push({ type: 'pirates' }); }
    if (!p.left && s.time >= p.leave) { p.left = true; s.events.push({ type: 'piratesGone' }); }
    if (s.time >= p.gone) { s.pirates = planVisit(s, p.k + 1); return; }      // off they go, and they will be back
    if (s.time < p.anchor || s.time >= p.leave || s.time < p.next) return;
    p.next = s.time + TUNE.pirateEvery;
    var marks = [0, 1].filter(function (v) { return p.victims[v]; });
    if (!marks.length) {                                   // nobody is the target this visit: a shot into the open field, to scare you
      for (var tries = 0; tries < 8; tries++) {
        var wx = 18 + rnd(s) * 28, wy = 4 + rnd(s) * 28;
        if (MAP.terrain[idx(Math.floor(wx), Math.floor(wy))] === T.GRASS) { fireCannon(s, wx, wy, null, -1); break; }
      }
      return;
    }
    var v = marks[Math.floor(rnd(s) * marks.length)], sd = s.sides[v];
    if (rnd(s) >= TUNE.pirateBallShare) {                  // plunder: they make off with some of that fort's money
      var want = TUNE.plunderMin + Math.floor(rnd(s) * (TUNE.plunderMax - TUNE.plunderMin + 1)), got = Math.min(sd.money, want);
      sd.money -= got; sd.plundered += got;
      s.events.push({ type: 'plunder', side: v, amount: got });
      return;
    }
    var aims = [];                                         // a cannonball: at a wall, a building or the fort's units. Never the keep or the plots.
    for (var i = 0; i < 4; i++) if (!s.sections[v * 4 + i].broken) aims.push({ k: 'wall', id: v * 4 + i });
    s.lots.forEach(function (l) { if (l.side === v && l.building) aims.push({ k: 'lot', id: l.id }); });
    var crew = s.units.filter(function (u) { return u.side === v && u.hp > 0; });
    if (crew.length) aims.push({ k: 'units' });
    if (!aims.length) return;
    var aim = aims[Math.floor(rnd(s) * aims.length)];
    if (aim.k === 'wall') { var cells = MAP.sectionCells[aim.id], c = cells[Math.floor(rnd(s) * cells.length)]; fireCannon(s, c.x + 0.5, c.y + 0.5, aim, v); }
    else if (aim.k === 'lot') { var r = s.lots[aim.id].rect; fireCannon(s, r.x + 1.5, r.y + 1.5, aim, v); }
    else { var u = crew[Math.floor(rnd(s) * crew.length)]; fireCannon(s, u.x, u.y, null, v); }
  }

  /* ---------- the plague, and the creatures nobody owns (Dec 12) ---------- */

  /* Catching it. The sick lose health slowly (never the last point), show green, and pass it to anyone on their side who touches them.
     Any healing at all cures it. */
  function infect(s, u, quiet) {
    if (!u || u.hp <= 0 || u.sick || !canCatch(u)) return false;
    u.sick = true;
    if (!quiet) s.events.push({ type: 'sick', side: u.side, id: u.id, x: u.x, y: u.y });
    return true;
  }
  function cure(s, u) { if (u.sick) { u.sick = false; s.events.push({ type: 'cured', side: u.side, x: u.x, y: u.y }); } }
  function stepSick(s, dt) {
    var i, j, sick = [];
    for (i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (!u.sick || u.hp <= 0) continue;
      if (!canCatch(u)) { u.sick = false; continue; }        // a Peasant raised as something that cannot be sick is clear of it
      if (u.hp > 1) u.hp = Math.max(1, u.hp - TUNE.sickDrain * dt);
      sick.push(u);
    }
    for (i = 0; i < sick.length; i++) for (j = 0; j < s.units.length; j++) {
      var o = s.units[j];
      if (o.side === sick[i].side && !o.sick && dist(o.x, o.y, sick[i].x, sick[i].y) <= TUNE.sickTouch) infect(s, o, true);
    }
  }
  function sickCount(s, side) { var n = 0; s.units.forEach(function (u) { if (u.side === side && u.sick && u.hp > 0) n++; }); return n; }

  function critter(s, type, x, y, hp) {
    var c = { id: s.wild ? s.wild.nextId++ : 0, type: type, x: x, y: y, hp: hp || 1, maxHp: hp || 1, path: [], repath: 0, face: 1, t: 0, state: 'go' };
    s.critters.push(c);
    return c;
  }
  function moveCritter(c, dt, speed) { moveAlong(c, dt, speed); }
  /* Rats and zombies get hit by whoever is close. A rat is too small to shoot: only swords, clubs, fists and heroes reach it.
     A zombie can be hit by anyone who fights. */
  function hitCritter(s, c, dt, shots) {
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i], k = KINDS[u.kind];
      if (u.hp <= 0 || !k.dmg || k.cls === 'siege' || u.haul) continue;
      var melee = !k.shot, d = dist(u.x, u.y, c.x, c.y);
      if (melee ? d > k.range + 0.3 : (!shots || d > k.range || !shotClear(s, u.x, u.y, c.x, c.y))) continue;
      c.hp -= (k.dmg + (u.weapon ? TUNE.weaponDmg : 0)) / k.cd * dt;
      if (melee && Math.abs(c.x - u.x) > 0.05 && !u.path.length) u.face = c.x > u.x ? 1 : -1;
    }
  }

  /* The plague rat comes ashore from the pirate ship and creeps through the gate of one fort to its keep. */
  function ratAshore(s, p) {
    var marks = [0, 1].filter(function (v) { return p.victims[v]; });
    var side = marks.length ? marks[Math.floor(rnd(s) * marks.length)] : Math.floor(rnd(s) * 2);
    var land = nearestOpen(s, side, SHIP_IN.x + 3, SHIP_IN.y + 2.5, SHIP_IN.x, SHIP_IN.y);
    if (!land) return;
    var c = critter(s, 'rat', land.x + 0.5, land.y + 0.5, TUNE.ratHp);
    c.side = side;
    s.events.push({ type: 'rat', side: side, x: c.x, y: c.y });
  }
  function stepRat(s, c, dt) {
    var home = s.homes[c.side];
    if (rectGap(home.rect, c.x, c.y) <= 1.0) {             // in the castle: the whole army there catches the plague
      var n = 0;
      s.units.forEach(function (u) { if (u.side === c.side && infect(s, u, true)) n++; });
      s.events.push({ type: 'plague', side: c.side, x: c.x, y: c.y, n: n });
      c.hp = 0; c.gone = true;
      return;
    }
    c.repath -= dt;
    if (!c.path.length && c.repath <= 0) {
      c.repath = 1;
      var g = nearestOnRect(home.rect, c.x, c.y);
      c.path = findPath(s, c.side, c.x, c.y, g.x, g.y) || [];
    }
    moveCritter(c, dt, TUNE.ratSpeed);
    hitCritter(s, c, dt, false);
  }

  /* The wandering zombie crawls out of a boneyard, climbs any wall, and goes after Peasants. */
  function zombieUp(s) {
    var spots = [];
    for (var side = 0; side < 2; side++) {
      if (s.sides[side].team !== 'evil') continue;
      [s.gardens[side], s.fields[side]].forEach(function (g) { if (g.exists && g.hp > 0) spots.push(g.rect); });
    }
    if (!spots.length) s.graves.forEach(function (g) { spots.push(g.rect); });       // no Evil fort: it comes out of an open plot
    if (!spots.length) return;
    var r = spots[Math.floor(rnd(s) * spots.length)];
    var c = critter(s, 'zombie', r.x + r.w / 2, r.y + r.h / 2, TUNE.zombieHp);
    s.events.push({ type: 'zombie', x: c.x, y: c.y });
  }
  function stepZombie(s, c, dt) {
    c.t += dt;
    if (c.t > TUNE.zombieLife) { c.hp = 0; c.gone = true; s.events.push({ type: 'zombieGone', x: c.x, y: c.y }); return; }
    hitCritter(s, c, dt, true);
    if (c.rest > 0) { c.rest -= dt; return; }
    var prey = null, pd = 1e9;
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (!BITEABLE[u.kind] || u.hp <= 0 || u.sick) continue;
      var d = dist(u.x, u.y, c.x, c.y);
      if (d < pd - 1e-9 || (Math.abs(d - pd) <= 1e-9 && prey && u.id < prey.id)) { pd = d; prey = u; }
    }
    if (prey && pd <= 0.7) {                                // a bite
      infect(s, prey);
      s.events.push({ type: 'bite', x: prey.x, y: prey.y });
      c.rest = TUNE.zombieRest; c.path = []; c.prey = null;
      return;
    }
    c.repath -= dt;
    if (prey && (c.prey !== prey.id || c.repath <= 0 || !c.path.length)) {
      c.prey = prey.id; c.repath = 1;
      overWalls = true;
      c.path = findPath(s, 0, c.x, c.y, prey.x, prey.y) || [];
      overWalls = false;
    } else if (!prey && !c.path.length && c.repath <= 0) {   // nobody to bite: shamble about the middle of the field
      c.repath = 3;
      c.path = findPath(s, 0, c.x, c.y, C / 2 - 6 + rnd(s) * 12, R / 2 - 4 + rnd(s) * 8) || [];
    }
    moveCritter(c, dt, TUNE.zombieSpeed);
  }

  /* The crow lands in Good's crops. Sometimes it then goes for Evil's skeletons and pecks each one down to half. Nothing can stop it. */
  function cropSpots(s) {
    var spots = [];
    for (var side = 0; side < 2; side++) {
      if (s.sides[side].team !== 'good') continue;
      [s.gardens[side], s.fields[side]].forEach(function (g) { if (g.exists && g.hp > 0) spots.push(g.rect); });
      s.lots.forEach(function (l, li) { if (builtPlot(s, li, side)) spots.push(l.rect); });
    }
    return spots;
  }
  function crowIn(s) {
    var spots = cropSpots(s);
    if (!spots.length) return;
    var r = spots[Math.floor(rnd(s) * spots.length)];
    var c = critter(s, 'crow', C / 2, -2, 1);
    c.to = { x: r.x + r.w / 2, y: r.y + r.h / 2 }; c.state = 'in';
    s.events.push({ type: 'crow', x: c.to.x, y: c.to.y });
  }
  function flyTo(c, x, y, dt) {
    var d = dist(c.x, c.y, x, y), step = TUNE.crowSpeed * dt;
    if (Math.abs(x - c.x) > 0.05) c.face = x > c.x ? 1 : -1;
    if (d <= step) { c.x = x; c.y = y; return true; }
    c.x += (x - c.x) / d * step; c.y += (y - c.y) / d * step; return false;
  }
  function stepCrow(s, c, dt) {
    c.t += dt;
    if (c.state === 'in') { if (flyTo(c, c.to.x, c.to.y, dt)) { c.state = 'sit'; c.t = 0; s.events.push({ type: 'crowLand', x: c.x, y: c.y }); } return; }
    if (c.state === 'sit') {
      if (c.t < TUNE.crowSit) return;
      var marks = s.units.filter(function (u) { return UNDEAD[u.kind] && u.hp > 0; });
      if (marks.length && rnd(s) < TUNE.crowAttack) {
        marks.sort(function (a, b) { var d = dist(a.x, a.y, c.x, c.y) - dist(b.x, b.y, c.x, c.y); return Math.abs(d) > 1e-9 ? d : a.id - b.id; });
        c.marks = marks.slice(0, TUNE.crowPecks).map(function (u) { return u.id; });
        c.state = 'hunt'; s.events.push({ type: 'crowHunt', x: c.x, y: c.y });
      } else c.state = 'out';
      return;
    }
    if (c.state === 'hunt') {
      var m = null;
      while (c.marks.length && !(m = unitById(s, c.marks[0]))) c.marks.shift();
      if (!m || m.hp <= 0) { c.marks.shift(); if (!c.marks.length) c.state = 'out'; return; }
      if (flyTo(c, m.x, m.y - 0.3, dt)) {
        m.hp = m.hp / 2;                                   // half of what it has left
        s.events.push({ type: 'peck', side: m.side, x: m.x, y: m.y });
        c.marks.shift(); if (!c.marks.length) c.state = 'out';
      }
      return;
    }
    if (flyTo(c, c.x < C / 2 ? -3 : C + 3, -3, dt)) { c.hp = 0; c.gone = true; }
  }

  function stepCritters(s, dt) {
    if (!s.critters) s.critters = [];
    var p = s.pirates, ship = pirateShip(s);
    if (s.wild && p && ship && ship.anchored && !p.ratRolled && s.time >= p.anchor + TUNE.ratDelay) { p.ratRolled = true; if (rnd(s) < TUNE.ratChance) ratAshore(s, p); }
    if (s.wild && s.time >= s.wild.zombieAt) { s.wild.zombieAt = s.time + TUNE.zombieGapMin + rnd(s) * (TUNE.zombieGapMax - TUNE.zombieGapMin); zombieUp(s); }
    if (s.wild && s.time >= s.wild.crowAt) { s.wild.crowAt = s.time + TUNE.crowGapMin + rnd(s) * (TUNE.crowGapMax - TUNE.crowGapMin); crowIn(s); }
    for (var i = 0; i < s.critters.length; i++) {
      var c = s.critters[i];
      if (c.hp <= 0) continue;
      if (c.type === 'rat') stepRat(s, c, dt); else if (c.type === 'zombie') stepZombie(s, c, dt); else stepCrow(s, c, dt);
    }
    for (i = s.critters.length - 1; i >= 0; i--) {
      c = s.critters[i];
      if (c.hp > 0) continue;
      if (!c.gone) s.events.push({ type: c.type === 'rat' ? 'ratDead' : 'zombieDead', x: c.x, y: c.y });
      s.critters.splice(i, 1);
    }
  }

  /* ---------- playing someone on another computer ---------- */

  /* In a live match both computers run the same match and send each other only their orders, so every order
     goes through exec, the same way on both. side is whose order it is: 0, 1, or null for a match on one computer,
     where you may order either fort. An order for something that is not yours is dropped. */
  function exec(s, side, c) {
    if (!c || s.winner !== null) return;
    var n = c[0], a = c[1] || [];
    function mine(ids) { return (ids || []).filter(function (id) { var u = unitById(s, id); return u && (side === null || u.side === side); }); }
    function myLot(id) { var l = s.lots[id]; return !!l && (side === null || l.side === side); }
    function one(id) { return mine([id]).length === 1; }
    if (n === 'train') { var w = a[0] || {}; if (w.home !== undefined ? (side === null || w.home === side) : myLot(w.lot)) { var tw = w.home !== undefined ? { t: 'train', home: w.home, kind: a[1] } : { t: 'train', lot: w.lot, kind: a[1] }; if (!grant(s, tw)) wish(s, tw); } }
    else if (n === 'build') { if (myLot(a[0]) && !build(s, a[0], a[1])) wish(s, { t: 'build', lot: a[0], type: a[1] }); }
    else if (n === 'unwish') { if ((a[0] === 0 || a[0] === 1) && (side === null || a[0] === side)) unwish(s, a[0], a[1]); }
    else if (n === 'tear') { if (myLot(a[0])) tearDown(s, a[0]); }
    else if (n === 'equip') { if (myLot(a[0]) && !equip(s, a[0], a[1])) wish(s, { t: 'equip', lot: a[0], what: a[1] }); }
    else if (n === 'incite') { if (one(a[0])) incite(s, a[0]); }
    else if (n === 'power') { if (one(a[0])) power(s, a[0]); }
    else if (n === 'bomb') { if (one(a[0])) bomb(s, a[0], +a[1], +a[2]); }
    else if (n === 'haul') orderHaul(s, mine(a[0]));
    else if (n === 'stance') setStance(s, mine(a[0]), a[1]);
    else if (n === 'guard') { if (one(a[1])) setGuard(s, mine(a[0]), a[1]); }
    else if (n === 'retreat') retreat(s, mine(a[0]));
    else if (n === 'order') {                              // a right-click: tend, repair or attack what was clicked, and whoever cannot, walks there
      var left = mine(a[0]);
      if (a[1]) left = orderHaul(s, left, a[1]);
      if (a[2] !== null && a[2] !== undefined) left = orderRepair(s, left, a[2]);
      if (a[3]) left = orderAttack(s, left, a[3]);
      if (left.length) orderMove(s, left, +a[4], +a[5], !!a[6]);
    }
  }
  /* A short fingerprint of a match. Two computers running the same match must get the same one. */
  function hash(s) {
    var h = Math.round(s.time * 20) | 0;
    function mix(v) { h = (Math.imul(h, 31) + (Math.round(v) | 0)) | 0; }
    s.units.forEach(function (u) { mix(u.id); mix(u.x * 1000); mix(u.y * 1000); mix(u.hp * 10); mix(u.sick ? 7 : 0); });
    (s.critters || []).forEach(function (c) { mix(c.id); mix(c.x * 1000); mix(c.y * 1000); mix(c.hp * 10); });
    s.sides.forEach(function (d) { mix(d.money); mix(d.kills); mix(d.wishes ? d.wishes.length : 0); });
    s.homes.forEach(function (o) { mix(o.hp * 10); });
    s.sections.forEach(function (o) { mix(o.hp); });
    s.lots.forEach(function (l) { mix(l.building ? l.building.hp + 1 : 0); });
    return h;
  }
  /* A whole match as text, and back again. Used to put two computers back in step if they ever drift. */
  function save(s) { s.events.length = 0; return JSON.stringify(s, function (k, v) { return k === 'blocked' ? undefined : v; }); }
  function load(text) { var s = JSON.parse(text); s.events = s.events || []; s.critters = s.critters || []; s.blocked = new Uint8Array(C * R); rebuildBlocked(s); return s; }

  /* ---------- the clock ---------- */

  function stepQueue(s, queue, side, rect, dt, depth) {
    if (!queue.length) return;
    queue[0].timer -= dt;
    if (queue[0].timer > 0) return;
    var made = spawnNear(s, side, rect, C / 2, R / 2, queue[0].kind, depth);
    if (made) {
      queue.shift(); s.events.push({ type: 'trained', side: side, id: made.id });
      if (made.kind === TEAMS[s.sides[side].team].basic) takePlot(s, made);      // a new Peasant or Skeleton goes to a plot if one has nobody on it
    }
    else queue[0].timer = 0.5;
  }

  function step(s, dt) {
    if (!(dt > 0) || s.winner !== null) return;
    if (dt > 0.1) dt = 0.1;
    s.time += dt;
    var real = dt, i;
    dt = dt / TUNE.slow;                                     // building, training, walking and fighting all run slow
    for (i = 0; i < s.lots.length; i++) {
      var lot = s.lots[i], b = lot.building;
      if (!b) continue;
      if (!b.done) {
        b.progress += dt / b.time;
        if (b.progress >= 1) { b.progress = 1; b.done = true; s.events.push({ type: 'built', side: lot.side, lot: i }); }
      } else stepQueue(s, b.queue, lot.side, lot.rect, dt, 1);
    }
    for (i = 0; i < 2; i++) {
      stepQueue(s, s.homes[i].queue, i, s.homes[i].rect, dt, 2);
      var sd = s.sides[i];                                  // income: automatic, and the same for both teams
      sd.purse += TUNE.incomeRate * incomeShare(s, i) * real;   // money keeps its own pace
      if (sd.purse >= TUNE.incomeLoad) {
        sd.purse -= TUNE.incomeLoad; sd.money += TUNE.incomeLoad; sd.earned += TUNE.incomeLoad;
        s.events.push({ type: 'deposit', side: i, amount: TUNE.incomeLoad });
      }
    }
    stepWishes(s);
    stepLeaders(s);
    for (i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (u.hp <= 0) continue;
      if (u.cls !== 'fixer') stepFighter(s, u, dt, true);
    }
    for (i = 0; i < s.blows.length; i++) applyDamage(s, s.blows[i].ref, s.blows[i].dmg);     // every blow of this tick lands together
    s.blows.length = 0;
    for (i = 0; i < s.units.length; i++) {
      u = s.units[i];
      if (u.hp <= 0) continue;
      if (u.cls === 'fixer') stepFixer(s, u, dt); else stepFighter(s, u, dt, false);
    }
    stepHealers(s, dt);
    stepSick(s, dt);
    stepTowers(s, dt);
    stepPirates(s);
    stepCritters(s, dt);
    stepShots(s, dt);
    spread(s, dt);
    bury(s);
  }

  return {
    TUNE: TUNE, TEAMS: TEAMS, KINDS: KINDS, TRAIN: TRAIN, SHOP: SHOP, TOWER_TRAIN: TOWER_TRAIN, MULT: MULT, TOWERS: TOWERS, T: T, MAP: MAP,
    score: score, scoreParts: scoreParts, towerCount: towerCount, houseRoom: houseRoom, builtPlot: builtPlot, wish: wish, unwish: unwish, wishOption: wishOption, wishName: wishName, onlyShort: onlyShort, isNight: isNight, speedOf: speedOf, damageFor: damageFor, DAY_SPEED: DAY_SPEED, DAY_HIT: DAY_HIT,
    newGame: newGame, step: step, exec: exec, hash: hash, save: save, load: load,
    buildOptions: buildOptions, build: build, tearDown: tearDown,
    trainList: trainList, train: train, unitCount: unitCount, incomeShare: incomeShare, haulerCount: haulerCount, orderHaul: orderHaul, tenderOf: tenderOf,
    orderMove: orderMove, orderRepair: orderRepair, orderAttack: orderAttack,
    equipOptions: equipOptions, equip: equip, hordeCount: hordeCount,
    bomb: bomb, bombReady: bombReady, setStance: setStance, setGuard: setGuard, retreat: retreat, retreatSpot: retreatSpot, openTender: openTender,
    incite: incite, inciteTargets: inciteTargets, power: power, powerTargets: powerTargets, reachOf: reachOf, pirateShip: pirateShip,
    findPath: findPath, isOpen: isOpen, staticOpen: staticOpen, unitById: unitById, targetInfo: targetInfo,
    spawn: makeUnit, shotClear: shotClear,
    infect: infect, canCatch: canCatch, sickCount: sickCount, UNDEAD: UNDEAD, BITEABLE: BITEABLE, critter: critter, ratAshore: ratAshore, zombieUp: zombieUp, crowIn: crowIn,
    inRect: inRect, rotRect: rotRect
  };
});
