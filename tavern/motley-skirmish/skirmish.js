/* Motley Skirmish: the screen. Everything is drawn in code on a plain canvas.
   Rules and numbers live in logic.js. */
(function () {
  'use strict';
  var L = window.SkirmishLogic, AI = window.SkirmishAI, TUNE = L.TUNE, TEAMS = L.TEAMS, KINDS = L.KINDS, MAP = L.MAP, T = L.T;
  var CELL = TUNE.cell, COLS = TUNE.cols, ROWS = TUNE.rows, W = COLS * CELL, H = ROWS * CELL;

  var canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  var panel = document.getElementById('panel');
  var hudEls = [document.getElementById('hud0'), document.getElementById('hud1')];
  var setupEl = document.getElementById('setup'), smallEl = document.getElementById('small');
  var btnPause = document.getElementById('btnPause'), btnSpeed = document.getElementById('btnSpeed');

  var state = null, ground = null;
  var pick = ['good', 'evil'];
  var heroPick = [0, 0];          // which of its team's heroes each fort takes into the match
  var dayNightOn = true;          // day and night take turns every three minutes
  var wasNight = false;
  var creaturesOn = true;         // the plague rat, the wandering zombie and the crow (Dec 12)
  var rainDrops = null, bolt = null, nextBolt = 4;      // rain and lightning at night: for the eye and ear only
  var pirateMode = 'on';          // 'on' (a visit at a random moment in every ten minutes) or 'never'
  var guardPick = false;          // true while waiting for a click on the unit to guard
  var aiming = null;              // the id of a hero whose fireball is waiting for a click on the map
  var banner = null;              // a line across the top for big news: { text, age }
  var cpu = [false, true];        // which forts the computer plays. The left fort is always yours.
  var brains = [null, null];
  var NET = window.SkirmishNet;   // playing someone on another computer (net.js)
  var REMOTE = { remote: true };  // stands in brains[] for the fort the other person runs
  var live = null;                // the live match in progress: { ses, room, role }
  var lobby = null;               // before a live match: { role, code, room, peer, timer }
  /* Every order goes through here. On one computer it happens at once. In a live match it is sent to both computers. */
  function cmd(name, args) { if (live) live.ses.queue([name, args]); else L.exec(state, null, [name, args]); }
  function whoIs(side) { return brains[side] ? (brains[side].remote ? 'Friend' : 'Computer') : brains[1 - side] ? 'You' : FORT_NAME[side]; }
  var sel = null;                 // {kind:'garden', side} | {kind:'units', ids} | {kind:'home', side} | {kind:'lot', id} | {kind:'grave', id} | {kind:'wall', id}
  var paused = false, speed = 1, clock = 0;
  var mouse = { x: 0, y: 0, down: false, sx: 0, sy: 0, drag: false, inside: false };
  var floaters = [], pings = [], fx = [], decals = [], flash = 0;
  var lastPanel = '', lastHud = ['', ''];
  var FORT_NAME = ['Left fort', 'Right fort'];
  var popEl = document.getElementById('pop'), tipEl = document.getElementById('tip'), overEl = document.getElementById('over'), overCard = document.getElementById('overCard');
  var btnSound = document.getElementById('btnSound');
  var pop = null;                 // the menu beside what you clicked: { type:'sel', kind, id } or { type:'order', x, y, title, choices, burst }
  var popTower = false;           // the mouse is on the tower line of a lot's menu
  var lastPop = '', lastTip = '';
  var rest = { id: null, t: 0 };  // which unit the mouse is resting on, and for how long
  var alerts = [];                // news for the forts you run: { text, age, color }
  var watch = {};                 // what things looked like a moment ago, to notice trouble
  var tally = null;               // what each fort trained, built and lost, for the card at the end
  var overShown = false;
  var soundOn = true, audio = null;
  var WALL_NAME = ['top wall', 'right wall', 'bottom wall', 'left wall'];
  var IN = window.SkirmishIntro;  // the title screen and the face-off (intro.js)
  var intro = null;               // the one running, if any: it takes over the canvas
  var gestured = false;           // the page may only make sound after the player has clicked once

  /* ---------- colors: every character has a main set [0] and an alternate set [1] ---------- */
  var SKIN = '#f0c49a', INK = '#3a2a1c';
  var PAL = {
    peasant: [
      { h: '#d9b45a', s: SKIN, d: INK, t: '#3f7fbf', p: '#6b4a2b', b: INK },
      { h: '#a9b0ba', s: SKIN, d: INK, t: '#c0504d', p: '#4a4a55', b: '#2a2a30' }
    ],
    mob: [
      { h: '#6b4a2b', s: '#f0b48a', d: '#c01818', t: '#3f7fbf', p: '#6b4a2b', b: INK },
      { h: '#55555f', s: '#f0b48a', d: '#c01818', t: '#c0504d', p: '#4a4a55', b: '#2a2a30' }
    ],
    idiot: [
      { k: '#9aa0aa', s: SKIN, d: INK, r: '#d0405a', t: '#e8c030', p: '#6b4a2b', b: INK },
      { k: '#b08a5a', s: SKIN, d: INK, r: '#d0405a', t: '#40c0a0', p: '#4a4a55', b: '#2a2a30' }
    ],
    barbarian: [
      { h: '#8a4a1c', s: '#e0a878', d: INK, b: '#6b4a2b', f: '#3f7fbf', o: INK },
      { h: '#2a2a30', s: '#e0a878', d: INK, b: '#4a4a55', f: '#c0504d', o: '#2a2a30' }
    ],
    elf: [
      { g: '#2f8f4f', s: '#f4d0a8', d: INK, b: '#5a3d24' },
      { g: '#b0508a', s: '#f4d0a8', d: INK, b: '#3a2a40' }
    ],
    blacksmith: [
      { s: '#e0a878', d: INK, b: '#5a3d24', t: '#3f7fbf', a: '#7c5229', p: '#4a4a55', o: INK },
      { s: '#e0a878', d: INK, b: '#2a2a30', t: '#c0504d', a: '#5a4a3a', p: '#4a4a55', o: '#2a2a30' }
    ],
    alchemist: [
      { h: '#8a4fbf', s: '#c8d8a8', d: '#1c2a14', r: '#3a3446', b: '#1c1c22' },
      { h: '#c9742a', s: '#c8d8a8', d: '#1c2a14', r: '#4a3a2a', b: '#1c1c22' }
    ],
    necromancer: [
      { h: '#2a2438', w: '#efeadc', d: '#1c1c22', r: '#5a3a8a', b: '#1c1c22' },
      { h: '#33261a', w: '#efeadc', d: '#1c1c22', r: '#a85a1a', b: '#1c1c22' }
    ],
    skeleton: [                                     // raised by the Necromancer (Dec 12, 9:17pm): the same bare bones, red eyes, and a red glow drawn round them
      { w: '#f2e2d8', d: '#ff2a1a', r: '#f2e2d8', l: '#f2e2d8' },
      { w: '#e6d2b8', d: '#ff2a1a', r: '#e6d2b8', l: '#e6d2b8' }
    ],
    deadpeasant: [                                  // Evil's horde (Dec 12, 9:17pm): bare bones. Skull w, eyes d, body r, legs l (armor paints r and l black)
      { w: '#ece6d2', d: '#2a1c1c', r: '#ece6d2', l: '#ece6d2' },
      { w: '#ddd0b0', d: '#2a1c1c', r: '#ddd0b0', l: '#ddd0b0' }      // a mirror match's other side: older, yellower bones
    ],
    zombie: [                                       // the wandering zombie: nobody's, a sickly green
      { z: '#8fae7a', d: '#2a1c1c', m: '#4a2a2a', r: '#6a5a48' }
    ],
    troll: [
      { t: '#6f8fa8', d: '#1c1c2a', w: '#efeadc', l: '#7a46a0' },
      { t: '#a8906f', d: '#1c1c2a', w: '#efeadc', l: '#c9742a' }
    ],
    cyclops: [
      { c: '#d9a066', w: '#ffffff', d: '#1c1c2a', m: '#6a3020', v: '#7a46a0' },
      { c: '#c98aa8', w: '#ffffff', d: '#1c1c2a', m: '#6a3020', v: '#c9742a' }
    ]
  };
  var TRIM = { good: ['#3f7fbf', '#c0504d'], evil: ['#8a4fbf', '#c9742a'] };
  var STONE = {
    good: { base: '#b9b4a6', dark: '#8d887b', light: '#d6d2c6', yard: '#8f7a55', yard2: '#86714e' },
    evil: { base: '#5d566a', dark: '#3f3a4b', light: '#7d768c', yard: '#5f5665', yard2: '#574e5d' }
  };

  var PEASANT = ['..hhhh..', '.hhhhhh.', '..ssss..', '..dssd..', '..ssss..', '.tttttt.', 'stttttts', 'stttttts', '.tttttt.', '..pppp..'];
  var SPRITE = {
    peasant: PEASANT,
    mob: PEASANT,
    idiot: ['..kkkk..', '.kkkkkk.', '..ssss..', '..dssd..', '..srrs..', '.tttttt.', 'stttttts', 'stttttts', '.tttttt.', '..pppp..'],
    barbarian: ['...hhhh...', '..hhhhhh..', '..hssssh..', '..sdssds..', '..ssssss..', '.ssbbbbss.', 'sssbbbbsss', 'ss.bbbb.ss', 'ss.ffff.ss', '...ffff...'],
    elf: ['..gggg..', '.gggggg.', '.gssssg.', '..dssd..', '..ssss..', '.gggggg.', 'sggggggs', '.gggggg.', '..gggg..'],
    blacksmith: [
      { s: '#e0a878', d: INK, b: '#5a3d24', t: '#3f7fbf', a: '#7c5229', p: '#4a4a55', o: INK },
      { s: '#e0a878', d: INK, b: '#2a2a30', t: '#c0504d', a: '#5a4a3a', p: '#4a4a55', o: '#2a2a30' }
    ],
    alchemist: [
      { h: '#8a4fbf', s: '#c8d8a8', d: '#1c2a14', r: '#3a3446', b: '#1c1c22' },
      { h: '#c9742a', s: '#c8d8a8', d: '#1c2a14', r: '#4a3a2a', b: '#1c1c22' }
    ],
    blacksmith: ['..ssss..', '.ssssss.', '..dssd..', '..bbbb..', '.taaaat.', 'staaaats', 'staaaats', '.taaaat.', '..pppp..'],
    alchemist: ['...hh...', '..hhhh..', '.hhhhhh.', '..sdds..', '..ssss..', '.rrrrrr.', 'srrrrrrs', '.rrrrrr.', '.rrrrrr.'],
    necromancer: ['..hhhh..', '.hhhhhh.', '.hwwwwh.', '.hdwwdh.', '..wwww..', '.rrrrrr.', 'wrrrrrrw', '.rrrrrr.', '.rrrrrr.'],
    skeleton: ['..wwww..', '.wwwwww.', '.wdwwdw.', '..wwww..', '..w.ww..', '...rr...', 'r.rrrr.r', '.r.rr.r.', '..rrrr..'],
    deadpeasant: ['..wwww..', '.wwwwww.', '.wdwwdw.', '..wwww..', '..w.ww..', '...rr...', 'r.rrrr.r', '.r.rr.r.', '..rrrr..'],
    zombie: ['..zzzz..', '.zzzzzz.', '.zdzzdz.', '..zmmz..', '..rrrr..', 'zzrrrrzz', '..rrrr..', '..rrrr..'],
    troll: ['...tttt...', '..tttttt..', '..tdttdt..', '..twttwt..', '.tttttttt.', 'tttllllttt', 'tt.llll.tt', 'tt.llll.tt', 'tt.llll.tt', '...llll...'],
    cyclops: ['...cccc...', '..cccccc..', '..cwwwwc..', '..cwddwc..', '..cccccc..', '.cccmmccc.', 'cccvvvvccc', 'cc.vvvv.cc', 'cc.vvvv.cc', '...vvvv...']
  };
  var LEGS = {
    peasant: [['..p..p..', '..b..b..'], ['...pp...', '..b..b..']],
    mob: [['..p..p..', '..b..b..'], ['...pp...', '..b..b..']],
    idiot: [['..p..p..', '..b..b..'], ['...pp...', '..b..b..']],
    barbarian: [['...s..s...', '...o..o...'], ['....ss....', '...o..o...']],
    elf: [['..g..g..', '..b..b..'], ['...gg...', '..b..b..']],
    blacksmith: [
      { s: '#e0a878', d: INK, b: '#5a3d24', t: '#3f7fbf', a: '#7c5229', p: '#4a4a55', o: INK },
      { s: '#e0a878', d: INK, b: '#2a2a30', t: '#c0504d', a: '#5a4a3a', p: '#4a4a55', o: '#2a2a30' }
    ],
    alchemist: [
      { h: '#8a4fbf', s: '#c8d8a8', d: '#1c2a14', r: '#3a3446', b: '#1c1c22' },
      { h: '#c9742a', s: '#c8d8a8', d: '#1c2a14', r: '#4a3a2a', b: '#1c1c22' }
    ],
    blacksmith: [['..p..p..', '..o..o..'], ['...pp...', '..o..o..']],
    alchemist: [['.rrrrrr.', '..b..b..'], ['.rrrrrr.', '...bb...']],
    necromancer: [['.rrrrrr.', '..b..b..'], ['.rrrrrr.', '...bb...']],
    skeleton: [['..l..l..', '..l..l..'], ['...ll...', '..l..l..']],
    deadpeasant: [['..l..l..', '..l..l..'], ['...ll...', '..l..l..']],
    zombie: [['..z..z..', '..z..z..'], ['...zz...', '..z..z..']],
    troll: [['...t..t...', '..tt..tt..'], ['....tt....', '..tt..tt..']],
    cyclops: [['...c..c...', '..cc..cc..'], ['....cc....', '..cc..cc..']]
  };

  function hash(x, y) {
    var n = (x * 374761393 + y * 668265263) | 0;
    n = (n ^ (n >>> 13)) * 1274126177 | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function px(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); }
  function teamOf(side) { return state.sides[side].team; }
  function altOf(side) { return state.sides[side].alt ? 1 : 0; }
  function trimOf(side) { return TRIM[teamOf(side)][altOf(side)]; }

  /* ---------- ground: drawn once per match ---------- */
  function terrainAt(x, y) { return (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? -1 : MAP.terrain[y * COLS + x]; }
  function nearTerrain(x, y, t) {
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) if (terrainAt(x + dx, y + dy) === t) return true;
    return false;
  }

  function makeGround() {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'), x, y, i;
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {
      var t = terrainAt(x, y), X = x * CELL, Y = y * CELL, r = hash(x, y);
      if (t === T.WATER) {
        px(g, nearTerrain(x, y, T.GRASS) ? '#3a82b8' : '#2f6fa8', X, Y, CELL, CELL);
      } else if (t === T.YARD || t === T.WALL || t === T.GATE) {
        var st = STONE[teamOf(MAP.owner[y * COLS + x])];
        px(g, r < 0.5 ? st.yard : st.yard2, X, Y, CELL, CELL);
        if (r > 0.8) px(g, '#0002', X + 6 + (r * 40 | 0) % 8, Y + 8, 3, 2);
      } else {
        var sand = t === T.GRASS && nearTerrain(x, y, T.WATER);
        var base = sand ? (r < 0.5 ? '#d8c48a' : '#d2bd82') : (r < 0.34 ? '#4a8537' : r < 0.67 ? '#4f8c3b' : '#548f3f');
        if (t === T.ROCK) base = r < 0.5 ? '#3c6a33' : '#41703a';
        px(g, base, X, Y, CELL, CELL);
        if (!sand && t === T.GRASS) {
          for (i = 0; i < 3; i++) {
            var hx = hash(x * 7 + i, y * 13), hy = hash(x * 11, y * 5 + i);
            px(g, hx < 0.5 ? '#43792f' : '#63a04a', X + (hx * 18 | 0), Y + (hy * 18 | 0), 2, 2);
          }
          if (r > 0.94) { px(g, '#f2e6a0', X + 8, Y + 9, 2, 2); px(g, '#ffffff', X + 10, Y + 11, 2, 2); }
        }
      }
    }
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {      // the rocky wood, twin of the bay
      if (terrainAt(x, y) !== T.ROCK) continue;
      var X2 = x * CELL, Y2 = y * CELL, k = hash(x * 3 + 1, y * 9 + 2);
      if (k < 0.45) {
        px(g, '#5a3d24', X2 + 9, Y2 + 14, 2, 5);
        px(g, '#24502a', X2 + 4, Y2 + 10, 12, 5);
        px(g, '#2b5e31', X2 + 6, Y2 + 5, 8, 6);
        px(g, '#33703a', X2 + 8, Y2 + 1, 4, 5);
      } else if (k < 0.7) {
        px(g, '#7d8088', X2 + 4, Y2 + 8, 12, 8);
        px(g, '#999ca6', X2 + 6, Y2 + 6, 8, 4);
        px(g, '#5f626a', X2 + 4, Y2 + 14, 12, 2);
      }
    }
    return c;
  }

  /* ---------- drawing pieces ---------- */
  function drawSprite(rows, pal, x, y, s) {
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      for (var c = 0; c < row.length; c++) {
        var ch = row.charAt(c);
        if (ch === '.') continue;
        ctx.fillStyle = pal[ch];
        ctx.fillRect(x + c * s, y + r * s, s, s);
      }
    }
  }

  function bar(x, y, w, ratio, color) {
    px(ctx, '#14110f', x - 1, y - 1, w + 2, 5);
    px(ctx, color || (ratio > 0.5 ? '#6fd24a' : ratio > 0.25 ? '#ffd76a' : '#e0503a'), x, y, Math.max(0, w * ratio), 3);
  }

  function drawWater() {
    for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) {
      if (terrainAt(x, y) !== T.WATER) continue;
      var r = hash(x, y);
      if (r > 0.6) continue;
      var ph = Math.sin(clock * 1.4 + r * 20 + x * 0.6);
      if (ph > 0.2) px(ctx, '#7fb8dc', x * CELL + 3 + ((clock * 4 + r * 30) % 8 | 0), y * CELL + 6 + (r * 20 | 0) % 8, 6, 2);
    }
  }

  function gateOpen(side) {
    var g = MAP.forts[side].gate, cx = g[0].x + 0.5, cy = (g[0].y + g[1].y) / 2 + 0.5;
    for (var i = 0; i < state.units.length; i++) {
      var u = state.units[i];
      if (u.side === side && Math.abs(u.x - cx) < 2.3 && Math.abs(u.y - cy) < 2.3) return true;
    }
    return false;
  }

  function drawWalls(hov) {
    for (var side = 0; side < 2; side++) {
      var st = STONE[teamOf(side)], w = MAP.forts[side].wall, open = gateOpen(side);
      for (var y = w.y; y < w.y + w.h; y++) for (var x = w.x; x < w.x + w.w; x++) {
        var t = terrainAt(x, y), X = x * CELL, Y = y * CELL;
        if (t !== T.WALL && t !== T.GATE) continue;
        var secId = MAP.section[y * COLS + x], sec = secId >= 0 ? state.sections[secId] : null, r = hash(x * 5 + 3, y * 7 + 1);
        if (sec && sec.broken) {                        // rubble
          px(ctx, st.dark, X + 2 + (r * 8 | 0), Y + 10, 7, 5); px(ctx, st.base, X + 3 + (r * 8 | 0), Y + 9, 5, 3);
          px(ctx, st.dark, X + 11, Y + 3 + (r * 6 | 0), 5, 4); px(ctx, st.base, X + 5, Y + 15, 4, 3);
          continue;
        }
        if (t === T.WALL) {
          px(ctx, st.base, X, Y, CELL, CELL);
          px(ctx, st.light, X, Y, CELL, 3);
          px(ctx, st.dark, X, Y + CELL - 3, CELL, 3);
          px(ctx, st.dark, X, Y + 9, CELL, 1);
          px(ctx, st.dark, X + ((x + y) % 2 ? 5 : 13), Y + 3, 1, 6);
          px(ctx, st.dark, X + ((x + y) % 2 ? 13 : 5), Y + 10, 1, 7);
          if ((x + y) % 2 === 0) px(ctx, st.light, X + 6, Y - 3, 8, 3);
        } else if (open) {
          px(ctx, '#2a2019', X, Y, CELL, CELL);
          var top = terrainAt(x, y - 1) !== T.GATE;
          px(ctx, '#8a5a2b', X, top ? Y : Y + CELL - 4, CELL, 4);
        } else {
          px(ctx, '#8a5a2b', X, Y, CELL, CELL);
          px(ctx, '#6b4420', X + 4, Y, 1, CELL); px(ctx, '#6b4420', X + 10, Y, 1, CELL); px(ctx, '#6b4420', X + 16, Y, 1, CELL);
          px(ctx, '#3a3a40', X, Y + 8, CELL, 3);
          px(ctx, trimOf(side), X + 8, Y + 3, 4, 4);
        }
        if (sec && sec.hp < sec.maxHp) {                // cracks get worse as the wall weakens
          var hurt = 1 - sec.hp / sec.maxHp;
          if (r < hurt * 1.6) { px(ctx, '#1a1512', X + 4 + (r * 30 | 0) % 8, Y + 2, 2, 7); px(ctx, '#1a1512', X + 6 + (r * 30 | 0) % 8, Y + 8, 2, 6); }
          if (hurt > 1 - TUNE.crackAt && r > 0.45) { px(ctx, '#1a1512', X + 12, Y + 5, 2, 9); px(ctx, '#1a1512', X + 9, Y + 12, 5, 2); }
        }
      }
    }
    for (var i = 0; i < state.sections.length; i++) {
      var s2 = state.sections[i];
      var show = !s2.broken && (s2.hp < s2.maxHp || (hov && hov.kind === 'wall' && hov.id === i) || (sel && sel.kind === 'wall' && sel.id === i));
      if (!show) continue;
      var cells = MAP.sectionCells[i], mid = cells[cells.length >> 1];
      bar(mid.x * CELL - 14, mid.y * CELL - 10, 48, s2.hp / s2.maxHp);
      if (sel && sel.kind === 'wall' && sel.id === i) {
        var a = cells[0], b = cells[cells.length - 1];
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.strokeRect(a.x * CELL + 1, a.y * CELL + 1, (b.x - a.x + 1) * CELL - 2, (b.y - a.y + 1) * CELL - 2);
      }
    }
  }

  function drawFlag(x, y, color) {
    px(ctx, INK, x, y, 2, 14);
    var wv = Math.sin(clock * 5) > 0 ? 1 : 0;
    px(ctx, color, x + 2, y + wv, 8, 5);
    px(ctx, color, x + 10, y + 1 - wv, 3, 3);
  }

  function drawKeep(side, r) {
    var X = r.x * CELL, Y = r.y * CELL, team = teamOf(side), trim = trimOf(side);
    px(ctx, '#0003', X + 6, Y + 52, 50, 6);
    if (team === 'good') {
      px(ctx, '#c9c3b2', X + 6, Y + 20, 48, 36);
      px(ctx, '#aaa493', X + 6, Y + 52, 48, 4);
      for (var i = 0; i < 6; i++) px(ctx, '#d8d3c4', X + 6 + i * 9, Y + 15, 5, 5);
      px(ctx, '#d8d3c4', X + 21, Y + 6, 18, 16);
      px(ctx, trim, X + 19, Y + 3, 22, 4); px(ctx, trim, X + 23, Y, 14, 3);
      px(ctx, '#6b4a2b', X + 25, Y + 38, 10, 18); px(ctx, '#553a20', X + 29, Y + 38, 1, 18);
      px(ctx, '#3a4a66', X + 12, Y + 28, 5, 7); px(ctx, '#3a4a66', X + 43, Y + 28, 5, 7);
      px(ctx, '#ffd76a', X + 28, Y + 11, 4, 5);
      drawFlag(X + 29, Y - 14, trim);
    } else {
      px(ctx, '#4b4458', X + 6, Y + 20, 48, 36);
      px(ctx, '#39334a', X + 6, Y + 52, 48, 4);
      px(ctx, '#39334a', X + 6, Y + 10, 8, 12); px(ctx, '#39334a', X + 8, Y + 4, 4, 6);
      px(ctx, '#39334a', X + 46, Y + 10, 8, 12); px(ctx, '#39334a', X + 48, Y + 4, 4, 6);
      px(ctx, '#544c63', X + 21, Y + 8, 18, 14);
      px(ctx, trim, X + 19, Y + 5, 22, 4);
      px(ctx, '#7dff6a', X + 13, Y + 28, 6, 5); px(ctx, '#7dff6a', X + 41, Y + 28, 6, 5);
      px(ctx, '#14101a', X + 15, Y + 29, 2, 3); px(ctx, '#14101a', X + 43, Y + 29, 2, 3);
      px(ctx, '#14101a', X + 23, Y + 40, 14, 16);
      for (var k = 0; k < 4; k++) px(ctx, '#efeadc', X + 24 + k * 3, Y + 40, 2, 3);
      px(ctx, '#efeadc', X + 27, Y + 12, 6, 6); px(ctx, '#14101a', X + 28, Y + 14, 1, 2); px(ctx, '#14101a', X + 31, Y + 14, 1, 2);
      drawFlag(X + 29, Y - 10, trim);
    }
  }

  function drawTavern(X, Y, trim) {
    px(ctx, '#0003', X + 4, Y + 53, 54, 5);
    px(ctx, '#a8733f', X + 6, Y + 24, 48, 32);
    px(ctx, '#7c5229', X + 6, Y + 24, 48, 2); px(ctx, '#7c5229', X + 6, Y + 52, 48, 4);
    px(ctx, '#7c5229', X + 6, Y + 24, 2, 32); px(ctx, '#7c5229', X + 52, Y + 24, 2, 32); px(ctx, '#7c5229', X + 29, Y + 24, 2, 14);
    px(ctx, '#7a3b2e', X + 2, Y + 18, 56, 7); px(ctx, '#8a4636', X + 7, Y + 12, 46, 6); px(ctx, '#9a5140', X + 13, Y + 6, 34, 6);
    px(ctx, '#5a3a20', X + 24, Y + 40, 12, 16); px(ctx, '#ffd76a', X + 33, Y + 47, 2, 2);
    px(ctx, '#ffd76a', X + 11, Y + 31, 8, 8); px(ctx, '#ffd76a', X + 41, Y + 31, 8, 8);
    px(ctx, '#7c5229', X + 14, Y + 31, 1, 8); px(ctx, '#7c5229', X + 44, Y + 31, 1, 8);
    px(ctx, INK, X + 50, Y + 2, 2, 12); px(ctx, trim, X + 40, Y, 12, 10);
    px(ctx, '#f6f1e0', X + 43, Y + 2, 6, 2); px(ctx, '#e0a030', X + 43, Y + 4, 6, 4);
  }

  function drawCrypt(X, Y, trim) {
    px(ctx, '#0003', X + 6, Y + 53, 50, 5);
    px(ctx, '#8a8c98', X + 8, Y + 24, 44, 32);
    px(ctx, '#6c6e79', X + 8, Y + 52, 44, 4);
    px(ctx, '#9c9eab', X + 4, Y + 19, 52, 6); px(ctx, '#a8aab6', X + 10, Y + 14, 40, 5); px(ctx, '#b3b5c0', X + 18, Y + 9, 24, 5); px(ctx, '#bdbfca', X + 25, Y + 5, 10, 4);
    px(ctx, '#a8aab6', X + 11, Y + 25, 5, 27); px(ctx, '#a8aab6', X + 44, Y + 25, 5, 27);
    px(ctx, '#1b1b22', X + 22, Y + 32, 16, 24);
    px(ctx, '#7dff6a', X + 28, Y + 38, 4, 12);
    px(ctx, '#efeadc', X + 26, Y + 22, 8, 7); px(ctx, '#1b1b22', X + 27, Y + 24, 2, 2); px(ctx, '#1b1b22', X + 31, Y + 24, 2, 2);
    px(ctx, trim, X + 8, Y + 30, 3, 10); px(ctx, trim, X + 49, Y + 30, 3, 10);
  }

  /* An Evil keep's two plots are boneyards: the same thing as Good's crops, dug not grown. */
  function drawBoneyard(gd, X, Y, side, name) {
    var dead = gd.hp <= 0, i, seed = name === 'field' ? 61 : 67;
    px(ctx, dead ? '#2e2a26' : '#3d3a36', X + 6, Y + 8, 48, 46);
    for (i = 0; i < 5; i++) px(ctx, '#2b2826', X + 9 + (hash(i, seed + side) * 38 | 0), Y + 12 + (hash(seed + side, i) * 34 | 0), 8, 5);
    if (!dead) {
      for (i = 0; i < 4; i++) { var sx = X + 10 + i * 11, sy = Y + 11 + (i % 2) * 16; px(ctx, '#a9adb6', sx, sy, 6, 9); px(ctx, '#8a8f98', sx, sy + 7, 6, 2); px(ctx, '#c8ccd2', sx + 1, sy + 1, 2, 2); }
      var bones = Math.round(7 * gd.hp / gd.maxHp);
      for (i = 0; i < bones; i++) drawBone(X + 9 + (hash(i, seed + 9) * 36 | 0), Y + 30 + (hash(seed + 5, i) * 18 | 0));
    } else for (i = 0; i < 3; i++) px(ctx, '#5f626a', X + 12 + i * 13, Y + 40 - (i % 2) * 14, 7, 3);
    px(ctx, '#5f626a', X + 4, Y + 5, 52, 2); px(ctx, '#5f626a', X + 4, Y + 54, 52, 2); px(ctx, '#5f626a', X + 4, Y + 5, 2, 50); px(ctx, '#5f626a', X + 54, Y + 5, 2, 50);
    if (!dead && gd.hp < gd.maxHp) bar(X + 8, Y - 6, 44, gd.hp / gd.maxHp);
    if (sel && sel.kind === (name || 'garden') && sel.side === side) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, 58, 58); }
  }

  /* A Good keep's two plots, inside the walls. A Peasant on each brings in the full crop. */
  function drawGarden(side, name) {
    var gd = name === 'field' ? state.fields[side] : state.gardens[side], r = gd.rect, X = r.x * CELL, Y = r.y * CELL, i, j;
    if (teamOf(side) === 'evil') { drawBoneyard(gd, X, Y, side, name); return; }
    if (gd.hp <= 0) {                               // trampled
      px(ctx, '#4d3a24', X + 6, Y + 8, 48, 46);
      for (i = 0; i < 9; i++) px(ctx, '#33261a', X + 9 + (hash(i, 31 + side) * 38 | 0), Y + 11 + (hash(37 + side, i) * 36 | 0), 6, 4);
      px(ctx, '#a8814f', X + 4, Y + 50, 14, 3); px(ctx, '#a8814f', X + 40, Y + 6, 3, 10); px(ctx, '#c9a06a', X + 28, Y + 52, 16, 3);
      return;
    }
    px(ctx, '#6f5230', X + 6, Y + 8, 48, 46);
    for (i = 0; i < 4; i++) px(ctx, '#5e4426', X + 6, Y + 17 + i * 10, 48, 2);
    for (i = 0; i < 4; i++) for (j = 0; j < 5; j++) {
      var gx = X + 10 + j * 9, gy = Y + 10 + i * 10, sway = Math.sin(clock * 2 + i + j) > 0.6 ? 1 : 0;
      if ((i + j) % 3 === 0) { px(ctx, '#e8862a', gx + 1, gy + 3, 3, 3); px(ctx, '#4f9a3a', gx + 1 + sway, gy, 3, 3); }
      else if ((i + j) % 3 === 1) { px(ctx, '#c9a52e', gx + 1, gy + 2, 2, 5); px(ctx, '#f0d04e', gx + sway, gy - 1, 4, 4); }
      else { px(ctx, '#4f9a3a', gx, gy + 1, 5, 5); px(ctx, '#7fc45a', gx + 1 + sway, gy + 2, 2, 2); }
    }
    px(ctx, '#c9a06a', X + 4, Y + 5, 52, 3); px(ctx, '#c9a06a', X + 4, Y + 53, 52, 3);
    for (i = 0; i < 6; i++) { px(ctx, '#a8814f', X + 4 + i * 10, Y + 2, 3, 8); px(ctx, '#a8814f', X + 4 + i * 10, Y + 50, 3, 8); }
    px(ctx, '#c9a06a', X + 4, Y + 5, 3, 50); px(ctx, '#c9a06a', X + 53, Y + 5, 3, 50);
    if (gd.hp < gd.maxHp) bar(X + 8, Y - 6, 44, gd.hp / gd.maxHp);
    if (sel && sel.kind === (name || 'garden') && sel.side === side) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, 58, 58); }
  }

  /* Good's Workshop: an open timber shed with a big cog on the roof and a wheel leaning by the door. */
  function drawWorkshop(X, Y, trim) {
    px(ctx, '#0003', X + 4, Y + 53, 54, 5);
    px(ctx, '#8a6a45', X + 6, Y + 26, 48, 30); px(ctx, '#6b4a2b', X + 6, Y + 52, 48, 4);
    px(ctx, '#6b4a2b', X + 6, Y + 26, 3, 30); px(ctx, '#6b4a2b', X + 51, Y + 26, 3, 30);
    px(ctx, '#2a211b', X + 14, Y + 34, 24, 22); px(ctx, '#e8622a', X + 18, Y + 46, 8, 6); px(ctx, '#ffd76a', X + 20, Y + 48, 4, 3);
    px(ctx, '#5f626a', X + 2, Y + 20, 56, 7); px(ctx, '#72757e', X + 6, Y + 15, 48, 5);
    var turn = Math.floor(clock * 3) % 2;
    px(ctx, '#a9adb6', X + 22, Y + 2, 16, 16); px(ctx, '#5f626a', X + 27, Y + 7, 6, 6);
    if (turn) { px(ctx, '#a9adb6', X + 28, Y - 2, 4, 4); px(ctx, '#a9adb6', X + 28, Y + 18, 4, 2); px(ctx, '#a9adb6', X + 18, Y + 8, 4, 4); px(ctx, '#a9adb6', X + 38, Y + 8, 4, 4); }
    else { px(ctx, '#a9adb6', X + 19, Y - 1, 4, 4); px(ctx, '#a9adb6', X + 37, Y - 1, 4, 4); px(ctx, '#a9adb6', X + 19, Y + 16, 4, 3); px(ctx, '#a9adb6', X + 37, Y + 16, 4, 3); }
    px(ctx, '#5a3d24', X + 40, Y + 42, 12, 12); px(ctx, '#8a6a45', X + 43, Y + 45, 6, 6); px(ctx, '#5a3d24', X + 45, Y + 42, 2, 12); px(ctx, '#5a3d24', X + 40, Y + 47, 12, 2);
    px(ctx, trim, X + 8, Y + 28, 4, 10);
  }
  /* Evil's Forge: a squat dark furnace with a glowing mouth and a smoking chimney. */
  function drawForge(X, Y, trim) {
    px(ctx, '#0003', X + 6, Y + 53, 50, 5);
    px(ctx, '#4a4258', X + 8, Y + 24, 44, 32); px(ctx, '#3a3446', X + 8, Y + 52, 44, 4); px(ctx, '#5a516b', X + 8, Y + 24, 44, 3);
    px(ctx, '#3a3446', X + 38, Y + 4, 10, 22); px(ctx, '#5a516b', X + 36, Y + 2, 14, 4);
    var puff = (clock * 0.8) % 1;
    ctx.globalAlpha = 0.6 * (1 - puff); px(ctx, '#9a927f', X + 39 + puff * 6, Y - 6 - puff * 14, 8, 8); ctx.globalAlpha = 1;
    var hot = Math.floor(clock * 6) % 2;
    px(ctx, '#14110f', X + 16, Y + 34, 22, 20); px(ctx, '#e8622a', X + 18, Y + 40 - hot, 18, 14 + hot); px(ctx, '#ffd76a', X + 22, Y + 45, 10, 8); px(ctx, '#7dff6a', X + 25, Y + 48, 4, 4);
    px(ctx, '#2a2533', X + 42, Y + 44, 8, 4); px(ctx, '#2a2533', X + 44, Y + 48, 4, 6);
    px(ctx, trim, X + 10, Y + 28, 3, 10); px(ctx, trim, X + 47, Y + 30, 3, 8);
  }
  /* Good's tower: a small stone tower fort with an Elf archer on top. */
  function drawElfTower(X, Y, trim, b, lot) {
    px(ctx, '#0003', X + 12, Y + 53, 38, 5);
    px(ctx, '#b9b4a6', X + 16, Y + 10, 28, 46); px(ctx, '#8d887b', X + 16, Y + 10, 5, 46); px(ctx, '#d6d2c6', X + 38, Y + 10, 3, 46);
    px(ctx, '#8d887b', X + 16, Y + 26, 28, 2); px(ctx, '#8d887b', X + 16, Y + 40, 28, 2);
    px(ctx, '#3c2817', X + 26, Y + 44, 8, 12); px(ctx, '#14110f', X + 28, Y + 30, 4, 8); px(ctx, '#14110f', X + 28, Y + 16, 4, 7);
    px(ctx, '#b9b4a6', X + 12, Y + 4, 36, 8); px(ctx, '#8d887b', X + 12, Y + 10, 36, 2);
    for (var m = 0; m < 4; m++) px(ctx, '#d6d2c6', X + 12 + m * 10, Y - 2, 6, 6);
    px(ctx, INK, X + 44, Y - 16, 2, 16); px(ctx, trim, X + 46, Y - 16, 9, 6);
    var pal = PAL.elf[altOf(lot.side)], f = b.aim && b.aim.x * CELL < X + 30 ? -1 : 1, ex = X + 22, ey = Y - 20;
    drawSprite(SPRITE.elf, pal, ex, ey, 2);
    var bx = f > 0 ? ex + 17 : ex - 3, pull = b.cd > 0.75 ? 0 : 1;
    px(ctx, '#7c5229', bx, ey + 4, 2, 14); px(ctx, '#7c5229', bx - f, ey + 3, 2, 2); px(ctx, '#7c5229', bx - f, ey + 17, 2, 2);
    px(ctx, '#efeadc', bx - f * (2 + pull * 2), ey + 5, 1, 12);
    for (m = 0; m < 4; m++) px(ctx, '#d6d2c6', X + 12 + m * 10, Y - 2, 6, 3);
  }
  /* The old Oracle's spire, kept in case it comes back. Not used. */
  function drawSpire(X, Y, trim, b) {
    px(ctx, '#8f8a80', X + 18, Y + 44, 24, 12); px(ctx, '#a8a297', X + 20, Y + 44, 20, 3);
    px(ctx, '#c9c3b6', X + 23, Y + 6, 14, 40); px(ctx, '#a8a297', X + 23, Y + 6, 4, 40); px(ctx, '#8f8a80', X + 23, Y + 20, 14, 2); px(ctx, '#8f8a80', X + 23, Y + 32, 14, 2);
    px(ctx, trim, X + 21, Y + 2, 18, 5);
    var glow = b.cd > 0 && b.aim ? 1 : 0.5 + 0.3 * Math.sin(clock * 3);
    ctx.globalAlpha = 0.35 * glow; px(ctx, '#bfe9ff', X + 20, Y - 16, 20, 20); ctx.globalAlpha = 1;
    px(ctx, '#7fd0ff', X + 24, Y - 12, 12, 12); px(ctx, '#d8f4ff', X + 26, Y - 10, 4, 4); px(ctx, '#4f9fd8', X + 24, Y - 2, 12, 2);
  }
  /* Evil's tower: a crooked stack with one big green monster eyeball that looks where it shoots. Our own silly design. */
  function drawEyeTower(X, Y, trim, b, lot) {
    px(ctx, '#3a3446', X + 16, Y + 42, 28, 14);
    px(ctx, '#4a4258', X + 20, Y + 28, 18, 16); px(ctx, '#544a66', X + 24, Y + 14, 16, 16); px(ctx, '#4a4258', X + 21, Y + 2, 16, 14);
    px(ctx, '#2a2533', X + 20, Y + 28, 3, 16); px(ctx, '#2a2533', X + 24, Y + 14, 3, 16); px(ctx, trim, X + 20, Y + 40, 20, 2);
    var blink = Math.floor(clock * 0.7 + lot.id) % 6 === 0 && (clock * 0.7 + lot.id) % 1 < 0.15;
    px(ctx, '#2f6a2a', X + 16, Y - 16, 26, 20); px(ctx, '#4f9a3a', X + 18, Y - 14, 22, 16);
    if (blink) px(ctx, '#2f6a2a', X + 18, Y - 7, 22, 3);
    else {
      px(ctx, '#f2ecd8', X + 20, Y - 12, 18, 12);
      var ax = 0, ay = 0;
      if (b.aim) { var dx = b.aim.x * CELL - (X + 29), dy = b.aim.y * CELL - (Y - 6), d = Math.sqrt(dx * dx + dy * dy) || 1; ax = Math.round(dx / d * 4); ay = Math.round(dy / d * 2); }
      px(ctx, '#c0302a', X + 26 + ax, Y - 9 + ay, 6, 6); px(ctx, '#14110f', X + 28 + ax, Y - 7 + ay, 2, 2);
    }
  }

  function drawLot(lot, hover) {
    var r = lot.rect, X = r.x * CELL, Y = r.y * CELL, b = lot.building, trim = trimOf(lot.side);
    var chosen = sel && sel.kind === 'lot' && sel.id === lot.id;
    if (!b) {
      px(ctx, hover || chosen ? '#ffffff26' : '#00000022', X + 2, Y + 2, 56, 56);
      ctx.strokeStyle = lot.inside ? '#ffd76a' : '#efe6d2';
      ctx.globalAlpha = hover || chosen ? 1 : 0.55;
      ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
      ctx.strokeRect(X + 3, Y + 3, 54, 54);
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      var lined = (state.sides[lot.side].wishes || []).filter(function (w) { return w.t === 'build' && w.lot === lot.id; })[0];
      if (lined && !brains[lot.side]) {
        ctx.font = 'bold 11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd76a';
        ctx.fillText(L.wishName(state, lined), X + 30, Y + 28); ctx.fillStyle = '#efe6d2'; ctx.fillText('in line', X + 30, Y + 42);
      } else if (hover) { px(ctx, '#efe6d2', X + 28, Y + 22, 4, 16); px(ctx, '#efe6d2', X + 22, Y + 28, 16, 4); }
      return;
    }
    {
      px(ctx, '#00000030', X + 2, Y + 2, 56, 56);
      ctx.save(); ctx.beginPath(); ctx.rect(X - 4, Y + 60 * (1 - b.progress) - 16, 68, 60 * b.progress + 20); ctx.clip();
      if (b.type === 'plot') drawPlotLot(X, Y, lot);
      else if (b.type === 'tower') { if (teamOf(lot.side) === 'good') drawElfTower(X, Y, trim, b, lot); else drawEyeTower(X, Y, trim, b, lot); }
      else if (b.type === 'shop') { if (teamOf(lot.side) === 'good') drawWorkshop(X, Y, trim); else drawForge(X, Y, trim); }
      else if (teamOf(lot.side) === 'good') drawTavern(X, Y, trim); else drawCrypt(X, Y, trim);
      ctx.restore();
    }
    if (!b.done) {
      px(ctx, '#c9a06a', X + 4, Y + 8, 2, 50); px(ctx, '#c9a06a', X + 54, Y + 8, 2, 50); px(ctx, '#c9a06a', X + 4, Y + 30, 52, 2);
      px(ctx, '#14110f', X + 8, Y - 8, 44, 6); px(ctx, '#ffd76a', X + 9, Y - 7, 42 * b.progress, 4);
    } else if (b.queue && b.queue.length) {
      px(ctx, '#14110f', X + 8, Y - 8, 44, 6); px(ctx, '#ffd76a', X + 9, Y - 7, 42 * (1 - Math.max(0, b.queue[0].timer) / KINDS[b.queue[0].kind].time), 4);
    }
    if (b.hp < b.maxHp) bar(X + 8, Y + 60, 44, b.hp / b.maxHp);
    if (chosen) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, 58, 58); }
  }

  /* A plot you built on a lot: furrows until one of your horde tends it, then crops for Good and bones for Evil. */
  function drawPlotLot(X, Y, lot) {
    var t = L.tenderOf(state, lot.side, 'lot' + lot.id), on = t && t.hstate === 1, evil = teamOf(lot.side) === 'evil', i;
    px(ctx, evil ? '#3d3a36' : '#6f5230', X + 6, Y + 8, 48, 46);
    for (i = 0; i < 4; i++) px(ctx, evil ? '#2b2826' : '#5e4426', X + 6, Y + 17 + i * 10, 48, 2);
    if (on && !evil) for (i = 0; i < 20; i++) { var gx = X + 10 + (i % 5) * 9, gy = Y + 10 + Math.floor(i / 5) * 10, sw = Math.sin(clock * 2 + i) > 0.6 ? 1 : 0; px(ctx, '#4f9a3a', gx + 1, gy + 2, 2, 6); px(ctx, '#f0d04e', gx + sw, gy - 1, 4, 4); }
    else if (on) { for (i = 0; i < 3; i++) { px(ctx, '#a9adb6', X + 11 + i * 15, Y + 11 + (i % 2) * 8, 6, 9); px(ctx, '#c8ccd2', X + 12 + i * 15, Y + 12 + (i % 2) * 8, 2, 2); } for (i = 0; i < 6; i++) drawBone(X + 9 + (hash(i, lot.id + 9) * 36 | 0), Y + 32 + (hash(lot.id + 5, i) * 16 | 0)); }
    var rail = evil ? '#5f626a' : '#c9a06a';
    px(ctx, rail, X + 4, Y + 5, 52, 3); px(ctx, rail, X + 4, Y + 53, 52, 3); px(ctx, rail, X + 4, Y + 5, 3, 50); px(ctx, rail, X + 53, Y + 5, 3, 50);
    px(ctx, trimOf(lot.side), X + 4, Y + 5, 6, 3);
  }

  /* A plot out in the open. Bare soil until one of the horde tends it: then crops for Good, bones for Evil. */
  function drawGrave(g, hover) {
    var r = g.rect, X = r.x * CELL, Y = r.y * CELL, w = r.w * CELL, h = r.h * CELL, i, t = L.openTender(state, g.id), on = t && t.hstate === 1;
    px(ctx, '#6b4f33', X + 2, Y + 2, w - 4, h - 4);
    for (i = 0; i < 5; i++) px(ctx, '#584029', X + 4, Y + 7 + i * 11, w - 8, 3);
    if (on && teamOf(t.side) === 'good') {
      for (i = 0; i < 18; i++) {
        var gx = X + 6 + (i % 6) * 8 + (i % 2), gy = Y + 5 + Math.floor(i / 6) * 16 + (hash(i, g.id + 3) * 5 | 0);
        px(ctx, '#4f9a3a', gx, gy + 3, 2, 8); px(ctx, '#6fbf4a', gx - 2, gy + 4, 2, 3); px(ctx, '#e8c040', gx - 1, gy, 4, 4);
      }
    } else if (on) {
      for (i = 0; i < 3; i++) { var sx = X + 8 + i * 16, sy = Y + 5 + (hash(i, g.id * 7 + 1) * 10 | 0); px(ctx, '#a9a9b0', sx, sy + 2, 8, 9); px(ctx, '#bdbdc4', sx + 1, sy, 6, 3); px(ctx, '#7d7d86', sx + 3, sy + 4, 2, 4); }
      for (i = 0; i < 9; i++) drawBone(X + 5 + (hash(i * 3 + 2, g.id + 11) * (w - 16) | 0), Y + 22 + (hash(g.id + 4, i * 9 + 5) * (h - 32) | 0));
    } else {                                        // nobody here: a signpost
      px(ctx, '#7c5229', X + w / 2 - 1, Y + 14, 3, 22); px(ctx, '#d8c9a3', X + w / 2 - 11, Y + 10, 22, 12); px(ctx, '#7c5229', X + w / 2 - 7, Y + 14, 14, 2); px(ctx, '#7c5229', X + w / 2 - 7, Y + 18, 9, 2);
    }
    ctx.strokeStyle = t ? trimOf(t.side) : '#8a6a45'; ctx.lineWidth = 2; ctx.strokeRect(X + 2, Y + 2, w - 4, h - 4);
    if (hover || (sel && sel.kind === 'grave' && sel.id === g.id)) { ctx.strokeStyle = '#efe6d2'; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, w - 2, h - 2); }
  }
  function drawBone(bx, by) { px(ctx, '#efeadc', bx, by + 1, 7, 2); px(ctx, '#efeadc', bx - 1, by, 2, 4); px(ctx, '#efeadc', bx + 6, by, 2, 4); }

  /* ---------- units ---------- */
  PAL.goblin = [
    { g: '#6fbf4a', s: '#6fbf4a', d: '#1c2a14', j: '#6b4a2b', b: '#2a2118' },
    { g: '#c9a52e', s: '#c9a52e', d: '#1c2a14', j: '#5a2a2a', b: '#2a2118' }
  ];
  SPRITE.goblin = ['........', 'g.gggg.g', 'gggggggg', '.gdggdg.', '..gggg..', '.jjjjjj.', 'gjjjjjjg', '.jjjjjj.', '..jjjj..'];
  LEGS.goblin = [['..g..g..', '..b..b..'], ['...gg...', '..b..b..']];
  PAL.demigod = [
    { h: '#f2d25a', s: '#f4d2a8', d: INK, b: '#f5f1e4', f: '#e8c040', o: '#b8892a' },
    { h: '#f5f1e4', s: '#f4d2a8', d: INK, b: '#e8c040', f: '#c0504d', o: '#8a3a30' }
  ];
  PAL.undead = [
    { h: '#3a3446', s: '#b9c7a4', d: '#7dff6a', b: '#4a3f5c', f: '#2a2533', o: '#1c1c22' },
    { h: '#4a3a2a', s: '#b9c7a4', d: '#ffb14a', b: '#6a4a2a', f: '#2f2418', o: '#1c1c22' }
  ];
  SPRITE.demigod = SPRITE.barbarian; SPRITE.undead = SPRITE.barbarian;
  LEGS.demigod = LEGS.barbarian; LEGS.undead = LEGS.barbarian;
  /* The second pair of heroes and the two healers. All our own designs, drawn in code. */
  PAL.wizard = [
    { h: '#dfe8f4', s: '#f4d2a8', d: INK, w: '#ffffff', r: '#c9d6ea', b: '#6b4a2b' },
    { h: '#f2e6b8', s: '#f4d2a8', d: INK, w: '#ffffff', r: '#e8d69a', b: '#6b4a2b' }
  ];
  SPRITE.wizard = ['....hh....', '...hhhh...', '..hhhhhh..', '.hhhhhhhh.', '..sdssds..', '..swwwws..', '.rrwwwwrr.', 'srrrwwrrrs', '.rrrrrrrr.', '.rrrrrrrr.'];
  LEGS.wizard = [['.rrrrrrrr.', '...b..b...'], ['.rrrrrrrr.', '....bb....']];
  PAL.ratking = [
    { c: '#e8c040', g: '#8a8f98', e: '#e8a0a8', d: '#ff3a3a', n: '#e8a0a8', v: '#6a2a7a' },
    { c: '#e8c040', g: '#a08a6a', e: '#e8a0a8', d: '#ff3a3a', n: '#e8a0a8', v: '#a85a1a' }
  ];
  SPRITE.ratking = ['..c.cc.c..', '..cccccc..', 'ee.gggg.ee', 'e.gggggg.e', '..gdggdg..', '..ggnngg..', '.vvggggvv.', 'gvvvggvvvg', '.vvvvvvvv.', '.vvvvvvvv.'];
  LEGS.ratking = [['..gg..gg..', '..g....g..'], ['...gggg...', '..g....g..']];
  PAL.pixie = [
    { w: '#cfeaff', h: '#f2d25a', s: '#f4d2a8', d: INK, t: '#7fd0a0' },
    { w: '#ffe6b0', h: '#b07a3a', s: '#f4d2a8', d: INK, t: '#f0a0c0' }
  ];
  SPRITE.pixie = ['w.hhhh.w', 'wwhhhhww', 'wwssssww', 'w.dssd.w', '..ssss..', '..tttt..', '.tttttt.', '..tttt..'];
  LEGS.pixie = [['..s..s..', '........'], ['...ss...', '........']];
  PAL.redmage = [
    { h: '#a82828', s: '#e8d8c0', d: INK, r: '#c83a3a', b: '#1c1c22' },
    { h: '#b8651e', s: '#e8d8c0', d: INK, r: '#d98a3a', b: '#1c1c22' }
  ];
  SPRITE.redmage = ['..hhhh..', '.hhhhhh.', '.hssssh.', '.hdssdh.', '..ssss..', '.rrrrrr.', 'srrrrrrs', '.rrrrrr.', '.rrrrrr.'];
  LEGS.redmage = [['.rrrrrr.', '..b..b..'], ['.rrrrrr.', '...bb...']];
  /* The third pair of heroes. The Dragon is our own stubby green dragon. The Dark Wizard wears the Wizard's shape in night colors. */
  PAL.dragon = [
    { h: '#f2efe6', g: '#3f9a4a', d: '#ffd76a', n: '#2a6a32', w: '#c85a2a', y: '#e8d48a', c: '#f2efe6' },
    { h: '#f2efe6', g: '#3a7ab0', d: '#ffd76a', n: '#27557a', w: '#8a5ad0', y: '#e8d48a', c: '#f2efe6' }
  ];
  SPRITE.dragon = ['.hh....hh.', '..gggggg..', '.gdggggdg.', '.gggggggg.', '..gnnnng..', 'w.gggggg.w', 'wwgyyyygww', 'wwgyyyygww', '.wgyyyygw.', '..gggggg..'];
  LEGS.dragon = [['..gg..gg..', '..c....c..'], ['...gggg...', '..c....c..']];
  PAL.darkwizard = [
    { h: '#2a2040', s: '#c8d8a8', d: '#ff3a3a', w: '#8a8f98', r: '#3a2a5a', b: '#14110f' },
    { h: '#4a1a1a', s: '#c8d8a8', d: '#ff3a3a', w: '#8a8f98', r: '#6a2020', b: '#14110f' }
  ];
  SPRITE.darkwizard = SPRITE.wizard; LEGS.darkwizard = LEGS.wizard;

  /* Knights are the horde in new kit, so they share its drawing. Armor recolors them, a weapon swaps what they hold. */
  SPRITE.knight = PEASANT; LEGS.knight = LEGS.peasant; PAL.knight = PAL.peasant;
  SPRITE.graveknight = SPRITE.deadpeasant; LEGS.graveknight = LEGS.deadpeasant; PAL.graveknight = PAL.deadpeasant;
  var ARMOR = { knight: { h: '#c8ccd2', t: '#8a8f98', p: '#5f626a' }, graveknight: { w: '#1c1c22', d: '#4a4a56', r: '#1c1c22', l: '#14141a' }, skeleton: { w: '#1c1c22', r: '#1c1c22', l: '#14141a' } };     // Evil's armor is black, face and all (Dec 12, 9:20pm): a grey visor slit on a Grave Knight, the red eyes still burn through on a raised one
  function kitPal(u, pal) {
    if (!u.armor || !ARMOR[u.kind]) return pal;
    var o = {}, a = ARMOR[u.kind], k; for (k in pal) o[k] = pal[k]; for (k in a) o[k] = a[k];
    return o;
  }
  var BIG = { barbarian: 3, troll: 3, cyclops: 3, demigod: 4, undead: 4, wizard: 4, ratking: 4, dragon: 4, darkwizard: 4 };      // drawn half as big again as everyone else
  /* Fired up: a Peasant takes on the mob's red, angry face. A Skeleton's eyes burn red (a Grave Knight's visor slit too). */
  var FIRED = {};
  function firedPal(u, pal) {
    var key = u.kind + JSON.stringify(pal);
    if (FIRED[key]) return FIRED[key];
    var o = {}, k; for (k in pal) o[k] = pal[k];
    if (u.kind === 'peasant') { var m = PAL.mob[altOf(u.side)]; o.d = m.d; o.s = m.s; }
    else if (u.kind === 'knight') o.d = '#c01818';
    else o.d = '#ff2a1a';
    return (FIRED[key] = o);
  }
  /* The sick turn green: every color is pulled halfway to a sickly green. */
  var SICK = {};
  function sickPal(pal) {
    var key = JSON.stringify(pal);
    if (SICK[key]) return SICK[key];
    var o = {}, k;
    for (k in pal) {
      var c = pal[k], r = parseInt(c.substr(1, 2), 16), g = parseInt(c.substr(3, 2), 16), b = parseInt(c.substr(5, 2), 16);
      o[k] = 'rgb(' + Math.round(r * 0.45 + 90 * 0.55) + ',' + Math.round(g * 0.45 + 190 * 0.55) + ',' + Math.round(b * 0.45 + 70 * 0.55) + ')';
    }
    return (SICK[key] = o);
  }
  function scaleOf(kind) { return BIG[kind] || 2; }
  function unitSize(u) {
    if (u.kind === 'tank') return { w: 30, h: 26 };
    if (u.kind === 'trebuchet' || u.kind === 'firebuchet') return { w: 40, h: 34 };
    var rows = SPRITE[u.kind], sc = scaleOf(u.kind);
    return { w: rows[0].length * sc + 2, h: (rows.length + 2) * sc + 2 };
  }
  function unitBox(u) {
    var z = unitSize(u);
    return { x: u.x * CELL - z.w / 2, y: u.y * CELL - z.h + 3, w: z.w, h: z.h };
  }

  function drawTank(u, pal, cx, cy) {
    var f = u.face, kick = u.anim > 0 ? -f * 2 : 0, X = cx + kick, trim = trimOf(u.side);
    px(ctx, '#0000003a', cx - 14, cy, 28, 4);
    px(ctx, '#7c5229', X + f * 3 - 2, cy - 24, 5, 12);                       // the spout
    px(ctx, '#5a3a20', X + f * 3 - 3, cy - 26, 7, 3);
    px(ctx, '#9b6a3c', X - 13, cy - 14, 26, 12);
    px(ctx, '#7c5229', X - 13, cy - 14, 26, 2); px(ctx, '#7c5229', X - 5, cy - 14, 1, 12); px(ctx, '#7c5229', X + 4, cy - 14, 1, 12);
    px(ctx, trim, X - 13, cy - 8, 26, 3);
    px(ctx, '#d83a2a', X - f * 8 - 3, cy - 19, 6, 6); px(ctx, '#e85a48', X - f * 8 - 2, cy - 18, 2, 2); px(ctx, '#3f8f3a', X - f * 8 - 1, cy - 21, 3, 2);   // a tomato waiting its turn
    px(ctx, INK, X - 12, cy - 4, 7, 6); px(ctx, INK, X + 5, cy - 4, 7, 6);
    px(ctx, '#8a8f98', X - 10, cy - 2, 3, 2); px(ctx, '#8a8f98', X + 7, cy - 2, 3, 2);
  }

  function drawCrew(x, y, trim) {                              // Good's trebuchet is worked by two soldiers in tin hats
    px(ctx, '#a9adb6', x, y - 13, 6, 3); px(ctx, SKIN, x + 1, y - 10, 4, 3); px(ctx, INK, x + 1, y - 9, 1, 1); px(ctx, INK, x + 4, y - 9, 1, 1);
    px(ctx, trim, x, y - 7, 6, 5); px(ctx, INK, x + 1, y - 2, 1, 2); px(ctx, INK, x + 4, y - 2, 1, 2);
  }
  function drawOrc(x, y, trim) {
    px(ctx, '#6fbf4a', x, y - 12, 6, 5); px(ctx, '#1c2a14', x + 1, y - 10, 1, 1); px(ctx, '#1c2a14', x + 4, y - 10, 1, 1);
    px(ctx, '#efeadc', x + 1, y - 8, 1, 2); px(ctx, '#efeadc', x + 4, y - 8, 1, 2);
    px(ctx, trim, x, y - 7, 6, 5); px(ctx, INK, x + 1, y - 2, 1, 2); px(ctx, INK, x + 4, y - 2, 1, 2);
  }

  function drawTrebuchet(u, pal, cx, cy) {
    var f = u.face, trim = trimOf(u.side), k = KINDS[u.kind];
    var loaded = u.cd <= 0.6, swing = u.anim > 0 ? 1 : (loaded ? 0 : Math.max(0, 1 - (k.cd - Math.max(0, u.cd)) / 1.2));
    px(ctx, '#0000003a', cx - 18, cy, 36, 4);
    px(ctx, '#7c5229', cx - 16, cy - 5, 32, 4);
    px(ctx, INK, cx - 15, cy - 3, 6, 6); px(ctx, INK, cx + 9, cy - 3, 6, 6);
    px(ctx, '#9b6a3c', cx - 5, cy - 20, 3, 16); px(ctx, '#9b6a3c', cx + 2, cy - 20, 3, 16);
    px(ctx, trim, cx - 6, cy - 22, 12, 3);
    var ang = (loaded ? -0.5 : -0.5 + 2.1 * swing) * f;                      // the arm rests back, whips forward when it fires
    var px0 = cx, py0 = cy - 20, ax = Math.sin(ang) * -18 * 1, ay = Math.cos(ang) * 18;
    ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px0 - ax * 0.35, py0 - ay * 0.35 + 6); ctx.lineTo(px0 + ax, py0 + ay * -0.9); ctx.stroke();
    px(ctx, '#3a3a40', px0 - ax * 0.35 - 3, py0 - ay * 0.35 + 4, 6, 6);        // counterweight
    var fire = u.kind === 'firebuchet';
    if (loaded) { px(ctx, fire ? '#e8622a' : '#8a8f98', px0 + ax - 3, py0 - ay * 0.9 - 3, 6, 6); if (fire) px(ctx, '#ffd76a', px0 + ax - 1, py0 - ay * 0.9 - 6 - Math.floor(clock * 8) % 2, 3, 4); }
    if (fire) { drawOrc(cx - 22, cy + 2, trim); drawOrc(cx + 16, cy + 2, trim); }
    else { drawCrew(cx - 22, cy + 2, trim); drawCrew(cx + 16, cy + 2, trim); }
  }

  function drawUnit(u, chosen) {
    var cx = Math.round(u.x * CELL), cy = Math.round(u.y * CELL), z = unitSize(u);
    var pal = PAL[u.kind] ? kitPal(u, PAL[u.kind][altOf(u.side)]) : null;
    if (u.boost && pal) pal = firedPal(u, pal);             // fired up by a leader nearby (Dec 12, 9:22pm)
    if (u.sick && pal) pal = sickPal(pal);
    if (chosen) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(cx - z.w / 2 - 1, cy - 2, z.w + 2, 6); }
    if (u.kind === 'tank') drawTank(u, pal, cx, cy);
    else if (u.kind === 'trebuchet' || u.kind === 'firebuchet') drawTrebuchet(u, pal, cx, cy);
    else if (u.charge && u.kind === 'skeleton' && wallNear(u, 1)) {       // burrowing under the wall: only a moving mound shows
      var wob = Math.floor(clock * 8 + u.id) % 2;
      px(ctx, '#5a4632', cx - 9, cy - 5 - wob, 18, 7 + wob); px(ctx, '#7a6146', cx - 6, cy - 8 - wob, 12, 4); px(ctx, '#3c2f22', cx - 9, cy + 1, 18, 2);
      px(ctx, '#7a6146', cx - 12 + wob * 3, cy - 2, 3, 3); px(ctx, '#7a6146', cx + 9 - wob * 3, cy - 4, 3, 3);
      return;
    }
    else {
      if (u.charge && u.kind === 'mob' && wallNear(u, 0)) {              // over the wall on a ladder
        px(ctx, '#7c5229', cx - 7, cy - 30, 2, 36); px(ctx, '#7c5229', cx + 5, cy - 30, 2, 36);
        for (var rung = 0; rung < 6; rung++) px(ctx, '#a57a45', cx - 7, cy - 28 + rung * 6, 14, 2);
        cy -= 8;
      }
      var rows = SPRITE[u.kind], sc = scaleOf(u.kind), walking = u.path.length > 0;
      if (u.kind === 'pixie') cy -= 4 + Math.round(Math.sin(clock * 5 + u.id) * 2);     // she hovers
      var frame = walking ? (Math.floor(clock * (sc === 3 ? 4 : 7) + u.id) % 2) : 0;
      var up = u.fixing ? (Math.floor(clock * 5 + u.id) % 2) : 0;
      var wdt = rows[0].length * sc, hgt = (rows.length + 2) * sc, X = cx - wdt / 2, Y = cy - hgt + 3, f = u.face, hit = u.anim > 0 ? (sc === 3 ? 5 : 3) * f : 0;
      ctx.fillStyle = '#0000003a'; ctx.fillRect(X + 2, cy + 1, wdt - 4, sc + 1);
      if (KINDS[u.kind].hero && !u.portrait) { ctx.strokeStyle = teamOf(u.side) === 'good' ? '#ffd76a' : '#7dff6a'; ctx.lineWidth = 2; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(clock * 4); ctx.strokeRect(X - 2, cy - 1, wdt + 4, 6); ctx.globalAlpha = 1; }
      if (u.kind === 'skeleton' || (u.boost && (u.kind === 'deadpeasant' || u.kind === 'graveknight'))) {      // fired up: a pulsing red glow round the bones
        var gl = 0.45 + 0.25 * Math.sin(clock * 6 + u.id), red = { w: '#ff2a1a', d: '#ff2a1a', r: '#ff2a1a', l: '#ff2a1a' }, o = sc;
        ctx.globalAlpha = gl;                                                // the outline of the bones, drawn in red a step out each way
        [[-o, 0], [o, 0], [0, -o], [0, o]].forEach(function (dd) { drawSprite(rows, red, X + dd[0], Y + dd[1], sc); drawSprite(LEGS[u.kind][frame], red, X + dd[0], Y + rows.length * sc + dd[1], sc); });
        ctx.globalAlpha = gl * 0.35; px(ctx, '#ff4a2a', X - o * 2, Y - o * 2, wdt + o * 4, hgt + o * 2);      // and a faint haze
        ctx.globalAlpha = 1;
      }
      drawSprite(rows, pal, X, Y, sc);
      drawSprite(LEGS[u.kind][frame], pal, X, Y + rows.length * sc, sc);
      var hx = f > 0 ? X + wdt - 1 : X - 1;                                  // the hand on the side it faces
      if (u.haul) {                                                          // at work: a hoe, or a shovel, on the plot
        if (u.hstate === 1) { var hoe = Math.floor(clock * 4 + u.id) % 2; px(ctx, '#7c5229', hx, Y + 6 + hoe * 4, 2, 12); px(ctx, '#c8ccd2', hx - 2, Y + 5 + hoe * 4, 6, 2); }
      } else if (KINDS[u.kind].base) {                                       // a Knight or Grave Knight
        if (u.armor) { px(ctx, trimOf(u.side), X + 3, Y + 11, wdt - 6, 2); if (u.kind === 'graveknight') blackHelm(X, Y, wdt); }
        if (u.weapon) { px(ctx, '#d8dce2', hx + hit, Y - 2, 2, 14); px(ctx, '#e8c040', hx - 2 + hit, Y + 11, 6, 2); px(ctx, '#5a3d24', hx + hit, Y + 13, 2, 4); }
        else if (u.kind === 'knight') { px(ctx, '#7c5229', hx + hit, Y + 3, 2, 16); px(ctx, '#c8ccd2', hx - 2 + hit, Y + 2, 6, 2); }
        if (u.boost && u.kind === 'knight') { var kf = Math.floor(clock * 10 + u.id) % 2; px(ctx, '#e8622a', X + wdt / 2 - 2, Y - 8 - kf, 4, 5); px(ctx, '#ffd76a', X + wdt / 2 - 1, Y - 6 - kf, 2, 2); }      // fired up: a flame of anger over his head
        if (u.armor) { var sx = f > 0 ? X - 3 : X + wdt - 3; px(ctx, u.kind === 'graveknight' ? '#1c1c22' : '#8a8f98', sx, Y + 10, 6, 8); px(ctx, trimOf(u.side), sx + 2, Y + 12, 2, 4); }
      } else if (u.kind === 'peasant' && u.boost) {                          // fired up: a torch in place of the pitchfork
        px(ctx, '#7c5229', hx + hit, Y + 4, 2, 12);
        var tf = Math.floor(clock * 10 + u.id) % 2;
        px(ctx, '#e8622a', hx - 1 + hit, Y - 2 - tf, 4, 6); px(ctx, '#ffd76a', hx + hit, Y - tf, 2, 3);
      } else if (u.kind === 'peasant') {                                     // a pitchfork
        px(ctx, '#7c5229', hx + hit, Y + 3, 2, 16);
        px(ctx, '#c8ccd2', hx - 2 + hit, Y + 2, 6, 2);
        px(ctx, '#c8ccd2', hx - 2 + hit, Y - 2, 1, 4); px(ctx, '#c8ccd2', hx + hit, Y - 2, 1, 4); px(ctx, '#c8ccd2', hx + 3 + hit, Y - 2, 1, 4);
      } else if (u.kind === 'mob') {                                         // a torch
        px(ctx, '#7c5229', hx + hit, Y + 4, 2, 12);
        var fl = Math.floor(clock * 10 + u.id) % 2;
        px(ctx, '#e8622a', hx - 1 + hit, Y - 2 - fl, 4, 6); px(ctx, '#ffd76a', hx + hit, Y - fl, 2, 3);
      } else if (u.kind === 'dragon') {                                      // smoke from the nose, more of it when the fireball is ready
        var dp = (clock * (u.inciteCd <= 0 ? 2 : 0.7) + u.id) % 1;
        ctx.globalAlpha = 0.7 * (1 - dp); px(ctx, u.inciteCd <= 0 ? '#ff8a3a' : '#cfc7b4', cx + f * 14 - 3, Y + 12 - dp * 14, 6, 6); ctx.globalAlpha = 1;
      } else if (u.kind === 'wizard' || u.kind === 'darkwizard') {           // a tall staff with a light on it
        px(ctx, u.kind === 'wizard' ? '#7c5229' : '#2a2040', hx + hit, Y + 2, 3, 44);
        var wg = u.kind === 'darkwizard' ? (u.inciteCd <= 0 ? 2 + Math.floor(clock * 6) % 2 : 0) : u.inciteCd > TUNE.heroPowerCooldown - 1 ? 3 : Math.floor(clock * 3 + u.id) % 2;
        px(ctx, u.kind === 'wizard' ? '#bfe9ff' : '#ff5a2a', hx - 3 - wg + hit, Y - 8 - wg, 9 + wg * 2, 9 + wg * 2); px(ctx, '#ffffff', hx - 1 + hit, Y - 6, 4, 4);
      } else if (u.kind === 'ratking') {                                     // a crooked sceptre, and a tail
        px(ctx, '#5a3d24', hx + hit, Y + 8, 3, 30); px(ctx, '#e8c040', hx - 2 + hit, Y + 2, 7, 7); px(ctx, '#7dff6a', hx + hit, Y + 4, 3, 3);
        var tx0 = f > 0 ? X - 6 : X + wdt + 2;
        px(ctx, '#e8a0a8', tx0, cy - 6, 6, 3); px(ctx, '#e8a0a8', tx0 + (f > 0 ? -4 : 6), cy - 9 - Math.floor(clock * 4) % 2 * 2, 4, 3);
      } else if (u.kind === 'pixie') {                                       // a little wand
        px(ctx, '#f2efe6', hx + f, Y + 8, 2, 7); px(ctx, '#bfe9ff', hx + f - 1, Y + 5, 4, 4);
      } else if (u.kind === 'redmage') {                                     // a flame in the hand
        var rf = Math.floor(clock * 9 + u.id) % 2;
        px(ctx, '#e8622a', hx - 1, Y + 6 - rf, 5, 7 + rf); px(ctx, '#ffd76a', hx, Y + 9, 3, 3);
      } else if (u.kind === 'barbarian' || KINDS[u.kind].hero) {            // a big axe
        px(ctx, '#7c5229', hx + hit, Y + 4, 3, 26);
        px(ctx, '#c8ccd2', hx - 5 + hit, Y, 12, 9); px(ctx, '#8a8f98', hx - 5 + hit, Y + 6, 12, 3);
      } else if (u.kind === 'goblin') {                                      // a knife, drawn back to throw
        px(ctx, '#c8ccd2', hx + f * 2 + hit, Y + 7, 2, 7); px(ctx, '#5a3d24', hx + f * 2 + hit, Y + 13, 2, 3);
      } else if (u.kind === 'elf') {                                         // a bow
        px(ctx, '#7c5229', hx + f * 2, Y + 4, 2, 14); px(ctx, '#7c5229', hx + f, Y + 3, 2, 2); px(ctx, '#7c5229', hx + f, Y + 17, 2, 2);
        px(ctx, '#efeadc', hx, Y + 5, 1, 12);
      } else if (u.kind === 'troll') {                                       // a spiked club
        px(ctx, '#5a3d24', hx + hit, Y + 10, 4, 24); px(ctx, '#6b4a2b', hx - 3 + hit, Y, 10, 14);
        px(ctx, '#efeadc', hx - 5 + hit, Y + 3, 3, 3); px(ctx, '#efeadc', hx + 6 + hit, Y + 8, 3, 3); px(ctx, '#efeadc', hx + 1 + hit, Y - 2, 3, 3);
      } else if (u.kind === 'cyclops') {                                     // a rock, when he has one ready
        if (u.cd <= 0.8) { px(ctx, '#8a8f98', hx - 3, Y + 6, 10, 9); px(ctx, '#a9adb6', hx - 2, Y + 6, 6, 3); px(ctx, '#5f626a', hx - 3, Y + 13, 10, 2); }
      } else if (u.kind === 'skeleton') {                                    // a rusty blade, and black armor if it kept it when raised
        if (u.armor) { blackHelm(X, Y, wdt); var ss = f > 0 ? X - 3 : X + wdt - 3; px(ctx, '#1c1c22', ss, Y + 10, 6, 8); px(ctx, trimOf(u.side), ss + 2, Y + 12, 2, 4); }
        px(ctx, '#8a8f98', hx + hit, Y - 1, 2, 13); px(ctx, '#a0522d', hx - 1 + hit, Y + 11, 4, 2); px(ctx, '#5a3d24', hx + hit, Y + 13, 2, 4);
      } else if (u.kind === 'necromancer') {                                 // a staff with a green light
        px(ctx, '#5a3d24', hx, Y + 2, 2, 20);
        var glow = L.inciteTargets(state, u).length ? 2 + Math.floor(clock * 6 + u.id) % 2 : Math.floor(clock * 3 + u.id) % 2;
        px(ctx, '#7dff6a', hx - 2 - glow, Y - 4 - glow, 6 + glow * 2, 6 + glow * 2); px(ctx, '#e6ffe0', hx, Y - 2, 2, 2);
      } else if (u.kind === 'idiot') {
        if (u.inciteCd > TUNE.inciteCooldown - 1 || (state.units && L.inciteTargets(state, u).length && Math.floor(clock * 2 + u.id) % 2)) { px(ctx, '#ffd76a', X + 4, Y - 9, 2, 6); px(ctx, '#ffd76a', X + 10, Y - 9, 2, 6); px(ctx, '#ffd76a', X + 7, Y - 11, 2, 6); }
      } else if (u.kind === 'blacksmith') {                                  // a hammer
        px(ctx, '#7c5229', hx, Y + 7 + up * 4, 2, 10); px(ctx, '#8a8f98', hx - 2, Y + 4 + up * 4, 6, 4);
        if (u.fixing && up) { px(ctx, '#ffd76a', hx + f * 4, Y + 14, 2, 2); px(ctx, '#ffffff', hx + f * 6, Y + 11, 2, 2); }
      } else if (u.kind === 'alchemist') {                                   // a bubbling flask
        px(ctx, '#cfe8f0', hx, Y + 8, 2, 3); px(ctx, '#7dff6a', hx - 2, Y + 11, 6, 5); px(ctx, '#cfe8f0', hx - 2, Y + 11, 6, 1);
        if (u.fixing) px(ctx, '#7dff6a', hx + (up ? 1 : -1), Y + 4 - ((clock * 12 + u.id) % 5 | 0), 2, 2);
      }
    }
    if (u.mended !== undefined && state.time - u.mended < 0.3) {          // being mended by a healer: little plus signs drift up
      var mt = (clock * 1.6 + u.id * 0.37) % 1, mc = teamOf(u.side) === 'good' ? '#bfffd0' : '#ffb0a0';
      ctx.globalAlpha = 1 - mt; px(ctx, mc, cx + 6, cy - z.h + 4 - mt * 12, 2, 6); px(ctx, mc, cx + 4, cy - z.h + 6 - mt * 12, 6, 2); ctx.globalAlpha = 1;
    }
    if (u.sick) {                                                            // little green bubbles rise off the sick
      var bt = (clock * 0.9 + u.id * 0.31) % 1;
      ctx.globalAlpha = 1 - bt; px(ctx, '#9cff6a', cx - 6 + (u.id % 3) * 4, cy - z.h + 2 - bt * 14, 3, 3); ctx.globalAlpha = 1;
    }
    if (u.hp < u.maxHp || chosen) bar(cx - 9, cy - z.h - 3, 18, u.hp / u.maxHp);
    if (u.stance && chosen) px(ctx, u.stance === 'hold' ? '#d8dce2' : '#6ab0ff', cx - 2, cy - z.h - 10, 5, 5);      // a small mark for a unit on hold (grey) or on guard (blue)
  }
  /* One character drawn anywhere at any size, for the title and the face-off. It borrows drawUnit with a stand-in unit. */
  function drawFigure(kind, team, alt, x, y, zoom, o) {
    o = o || {};
    var keep = state;
    state = { sides: [{ team: team, alt: !!alt }], time: -99, sections: [], units: [] };
    var u = { id: o.id || 0, kind: kind, side: 0, x: 0, y: 0, face: o.face || 1, path: o.walk ? [1] : [], anim: o.hit ? 1 : 0,
      hp: 1, maxHp: 1, cd: 0, inciteCd: o.cheer ? 1e9 : 0, charge: false, portrait: !!o.portrait, armor: !!o.armor, weapon: !!o.weapon };
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(zoom, zoom);
    try { drawUnit(u, false); } finally { ctx.restore(); state = keep; }
  }
  /* ---------- small pictures for the menus: each drawn once, off screen, then kept ---------- */
  var ICONS = {};
  function paintTo(w, h, fn) {                             // draw with the usual drawing code onto a spare canvas
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var keepCtx = ctx, keepState = state, keepClock = clock;
    ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; clock = 0.3;
    try { fn(); } finally { ctx = keepCtx; state = keepState; clock = keepClock; }
    var d = c.getContext('2d').getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;   // trim to what was drawn
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return c.toDataURL();
    var t = document.createElement('canvas'); t.width = x1 - x0 + 1; t.height = y1 - y0 + 1;
    t.getContext('2d').drawImage(c, -x0, -y0);
    return t.toDataURL();
  }
  function fakeSide(team, alt) { state = { sides: [{ team: team, alt: !!alt }], time: -99, sections: [], units: [] }; }
  function buildingIcon(team, alt, type) {
    var key = 'b:' + team + alt + type;
    if (ICONS[key]) return ICONS[key];
    return (ICONS[key] = paintTo(72, 96, function () {
      fakeSide(team, alt);
      var trim = TRIM[team][alt ? 1 : 0], X = 6, Y = 28, lot = { side: 0, id: 1 }, b = { aim: null, cd: 1 }, i;
      if (type === 'tower') { if (team === 'good') drawElfTower(X, Y, trim, b, lot); else drawEyeTower(X, Y, trim, b, lot); }
      else if (type === 'shop') { if (team === 'good') drawWorkshop(X, Y, trim); else drawForge(X, Y, trim); }
      else if (type === 'army') { if (team === 'good') drawTavern(X, Y, trim); else drawCrypt(X, Y, trim); }
      else {                                               // a plot, tended: crops for Good, bones for Evil
        var evil = team === 'evil';
        px(ctx, evil ? '#3d3a36' : '#6f5230', X + 6, Y + 8, 48, 46);
        for (i = 0; i < 4; i++) px(ctx, evil ? '#2b2826' : '#5e4426', X + 6, Y + 17 + i * 10, 48, 2);
        if (!evil) for (i = 0; i < 20; i++) { var gx = X + 10 + (i % 5) * 9, gy = Y + 10 + Math.floor(i / 5) * 10; px(ctx, '#4f9a3a', gx + 1, gy + 2, 2, 6); px(ctx, '#f0d04e', gx, gy - 1, 4, 4); }
        else { for (i = 0; i < 3; i++) { px(ctx, '#a9adb6', X + 11 + i * 15, Y + 11 + (i % 2) * 8, 6, 9); px(ctx, '#c8ccd2', X + 12 + i * 15, Y + 12 + (i % 2) * 8, 2, 2); } for (i = 0; i < 6; i++) drawBone(X + 9 + (hash(i, 9) * 36 | 0), Y + 32 + (hash(5, i) * 16 | 0)); }
        var rail = evil ? '#5f626a' : '#c9a06a';
        px(ctx, rail, X + 4, Y + 5, 52, 3); px(ctx, rail, X + 4, Y + 53, 52, 3); px(ctx, rail, X + 4, Y + 5, 3, 50); px(ctx, rail, X + 53, Y + 5, 3, 50);
        px(ctx, trim, X + 4, Y + 5, 6, 3);
      }
    }));
  }
  function unitIcon(team, alt, kind, kit) {
    var key = 'u:' + team + alt + kind + (kit || '');
    if (ICONS[key]) return ICONS[key];
    return (ICONS[key] = paintTo(96, 80, function () {
      drawFigure(kind, team, alt, 48, 70, 1, { face: 1, portrait: true, armor: kit === 'armor' || kit === 'both', weapon: kit === 'weapon' || kit === 'both' });
    }));
  }
  function moneyIcon(team) {
    var key = 'm:' + team;
    if (ICONS[key]) return ICONS[key];
    return (ICONS[key] = paintTo(24, 24, function () {
      if (team === 'evil') { drawBone(4, 6); drawBone(9, 13); }
      else { px(ctx, '#4f9a3a', 6, 8, 2, 12); px(ctx, '#4f9a3a', 12, 6, 2, 14); px(ctx, '#f0d04e', 4, 3, 6, 6); px(ctx, '#f0d04e', 10, 1, 6, 6); px(ctx, '#e8862a', 15, 12, 6, 6); }
    }));
  }
  function picHtml(src, cls, title) { return '<img class="' + cls + '" src="' + src + '" alt=""' + (title ? ' title="' + esc(title) + '"' : '') + '>'; }
  /* What a building makes, as a row of small pictures. */
  function makesHtml(side, type) {
    var team = teamOf(side), alt = altOf(side), tm = TEAMS[team], h = '';
    if (type === 'plot') h = picHtml(moneyIcon(team), 'mk', tm.Money) + '<span class="mkt">+' + (TUNE.incomeRate * TUNE.openShare) + ' ' + tm.money + ' a second</span>';
    else {
      var kinds = (type === 'shop' ? L.SHOP : type === 'tower' ? L.TOWER_TRAIN : L.TRAIN)[team];
      kinds.forEach(function (k) { h += picHtml(unitIcon(team, alt, k), 'mk', KINDS[k].name); });
      if (type === 'shop') { var kn = team === 'good' ? 'knight' : 'graveknight'; h += picHtml(unitIcon(team, alt, kn, 'both'), 'mk', KINDS[kn].name + 's, from weapon and armor packs'); }
    }
    return '<span class="makes">' + h + '</span>';
  }

  var ART = { ctx: ctx, W: W, H: H, fig: drawFigure, sound: function (tone) { if (gestured) beep(tone); } };

  function blackHelm(X, Y, wdt) { px(ctx, '#1c1c22', X + 2, Y - 2, wdt - 4, 4); px(ctx, '#3a3a44', X + 4, Y - 4, wdt - 8, 2); px(ctx, '#3a3a44', X + 3, Y - 2, wdt - 6, 1); }
  /* Is this unit on (pad 0) or right beside (pad 1) a wall or gate that is still standing? */
  function wallNear(u, pad) {
    var ux = Math.floor(u.x), uy = Math.floor(u.y);
    for (var dy = -pad; dy <= pad; dy++) for (var dx = -pad; dx <= pad; dx++) {
      var t = terrainAt(ux + dx, uy + dy);
      if (t !== T.WALL && t !== T.GATE) continue;
      var sec = MAP.section[(uy + dy) * COLS + ux + dx];
      if (sec < 0 || !state.sections[sec].broken) return true;
    }
    return false;
  }
  /* The ring that shows how far a selected unit's move or healing reaches. */
  function drawReach(u) {
    var r = L.reachOf(u.kind);
    if (!r) return;
    var k = KINDS[u.kind], col = k.power && k.power.type === 'plague' ? '#b6ff6a' : k.power && k.power.type === 'bomb' ? '#ff8a3a' : k.turns ? '#ffd76a' : '#bfe9ff';
    if (k.power && k.power.type === 'bomb' && aiming !== u.id) return;            // the fireball's reach shows only while aiming
    ctx.save();
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -clock * 10;
    ctx.globalAlpha = 0.1; ctx.beginPath(); ctx.arc(u.x * CELL, u.y * CELL, r * CELL, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.85; ctx.stroke();
    ctx.restore();
  }
  /* ---------- the creatures nobody owns (Dec 12) ---------- */
  var RAT = ['.........pp.', '...gggggppg.', '..gggggggggg', 'pggggggggeg.', 'p.ggggggggggp', '....d...d...'];
  var RAT_PAL = { g: '#8a8f98', p: '#e8a0a8', e: '#ff3a3a', d: '#3a3a40' };
  var CROW_UP = ['k.....k', '.k...k.', '..kkk..', '...k...'], CROW_FLAT = ['.......', 'kkkkkkk', '..kkk..', '...k...'];
  var CROW_SIT = ['..kk...', '.kkky..', 'kkkkk..', '.kkk...', '.y.y...'], CROW_PAL = { k: '#14110f', y: '#e8b84a' };
  function drawFlip(rows, pal, x, y, sc, flip) {
    var w = rows[0].length;
    for (var r = 0; r < rows.length; r++) for (var c = 0; c < rows[r].length; c++) {
      var ch = rows[r].charAt(c); if (ch === '.') continue;
      ctx.fillStyle = pal[ch]; ctx.fillRect(Math.round(x + (flip ? w - 1 - c : c) * sc), Math.round(y + r * sc), sc, sc);
    }
  }
  function drawCritter(c) {
    var cx = Math.round(c.x * CELL), cy = Math.round(c.y * CELL);
    if (c.type === 'rat') {
      var hop = Math.floor(clock * 12 + c.id) % 2;
      px(ctx, '#0000003a', cx - 10, cy + 1, 20, 3);
      drawFlip(RAT, RAT_PAL, cx - 12, cy - 12 - hop, 2, c.face < 0);
      if (c.hp < c.maxHp) bar(cx - 9, cy - 18, 18, c.hp / c.maxHp);
    } else if (c.type === 'zombie') {
      var pal = PAL.zombie[0], sc = 2, w = 16, top = cy - 20 + 3, X = cx - 8, frame = c.path.length ? Math.floor(clock * 4 + c.id) % 2 : 0;
      px(ctx, '#0000003a', cx - 7, cy + 1, 14, 3);
      drawFlip(SPRITE.zombie, pal, X, top, sc, false);
      drawFlip(LEGS.zombie[frame], pal, X, top + 16, sc, false);
      var arm = c.face > 0 ? X + w : X - 6;                                  // arms out in front, reaching
      px(ctx, pal.z, arm, top + 10 + (frame ? 1 : 0), 6, 2); px(ctx, pal.z, arm, top + 13 - (frame ? 1 : 0), 6, 2);
      if (c.hp < c.maxHp) bar(cx - 9, top - 6, 18, c.hp / c.maxHp);
    } else {
      if (c.state === 'sit') { var bob = Math.floor(clock * 3 + c.id) % 3 === 0 ? 1 : 0; drawFlip(CROW_SIT, CROW_PAL, cx - 7, cy - 10 + bob, 2, c.face < 0); }
      else {
        var wing = Math.floor(clock * 8) % 2 ? CROW_UP : CROW_FLAT;
        px(ctx, '#00000028', cx - 6, cy + 14, 12, 3);                       // its shadow on the ground
        drawFlip(wing, CROW_PAL, cx - 10, cy - 14, 3, c.face < 0);
      }
    }
  }

  /* Rain and lightning at night (Dec 12). Only for the eye and the ear: nothing in the match changes. */
  function drawStorm(real) {
    var dark = nightness();
    if (dark <= 0.02) { bolt = null; return; }
    if (!rainDrops) { rainDrops = []; for (var i = 0; i < 260; i++) rainDrops.push({ x: Math.random() * W, y: Math.random() * H, v: 520 + Math.random() * 260, l: 8 + Math.random() * 10 }); }
    ctx.save(); ctx.globalAlpha = 0.35 * dark; ctx.strokeStyle = '#b8c8f0'; ctx.lineWidth = 1; ctx.beginPath();
    for (i = 0; i < rainDrops.length; i++) {
      var d = rainDrops[i];
      if (!paused || live) { d.y += d.v * real; d.x -= d.v * 0.18 * real; }
      if (d.y > H) { d.y -= H + 20; d.x = Math.random() * (W + 80); }
      if (d.x < -20) d.x += W + 40;
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.18, d.y + d.l);
    }
    ctx.stroke(); ctx.restore();
    if (!paused || live) nextBolt -= real;
    if (nextBolt <= 0 && dark > 0.8) {
      nextBolt = 7 + Math.random() * 12;
      var bx = 80 + Math.random() * (W - 160), pts = [{ x: bx, y: 0 }], by = 0;
      while (by < H * (0.45 + Math.random() * 0.4)) { by += 24 + Math.random() * 30; bx += (Math.random() - 0.5) * 50; pts.push({ x: bx, y: by }); }
      bolt = { pts: pts, age: 0, thunder: 0.35 + Math.random() * 0.5, rumbled: false };
    }
    if (bolt) {
      bolt.age += real;
      if (bolt.age < 0.22) {
        ctx.fillStyle = 'rgba(230,236,255,' + (0.28 * (1 - bolt.age / 0.22)).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#fbfbff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bolt.pts[0].x, bolt.pts[0].y);
        for (i = 1; i < bolt.pts.length; i++) ctx.lineTo(bolt.pts[i].x, bolt.pts[i].y);
        ctx.stroke();
      }
      if (!bolt.rumbled && bolt.age > bolt.thunder) { bolt.rumbled = true; beep('thunder'); }
      if (bolt.age > 2) bolt = null;
    }
  }

  /* The pirate ship: our own tubby little boat with patched sails. */
  function drawShip() {
    var sp = L.pirateShip(state);
    if (!sp) return;
    var X = Math.round(sp.x * CELL), Y = Math.round(sp.y * CELL + Math.sin(clock * 2) * 2), fl = Math.floor(clock * 5) % 2;
    px(ctx, '#ffffff55', X - 46, Y + 20, 92, 3);
    px(ctx, '#5a3d24', X - 40, Y, 80, 14); px(ctx, '#3c2817', X - 34, Y + 14, 68, 6); px(ctx, '#7c5229', X - 40, Y, 80, 4);
    px(ctx, '#5a3d24', X + 40, Y - 6, 10, 10); px(ctx, '#5a3d24', X - 50, Y - 8, 10, 12);
    for (var pt = 0; pt < 4; pt++) px(ctx, '#14110f', X - 26 + pt * 16, Y + 6, 5, 5);
    px(ctx, '#3c2817', X - 14, Y - 52, 4, 52); px(ctx, '#3c2817', X + 16, Y - 40, 4, 40);
    px(ctx, '#2a2a30', X - 30, Y - 46, 36, 30); px(ctx, '#3d3d46', X - 30, Y - 46, 36, 4); px(ctx, '#8a3a30', X - 22, Y - 34, 10, 8);
    px(ctx, '#2a2a30', X + 6, Y - 36, 26, 24); px(ctx, '#3d3d46', X + 6, Y - 36, 26, 4); px(ctx, '#c9a52e', X + 18, Y - 26, 8, 6);
    px(ctx, '#14110f', X - 10, Y - 62, 16 - fl * 2, 10); px(ctx, '#efeadc', X - 6, Y - 60, 5, 5); px(ctx, '#14110f', X - 5, Y - 58, 1, 1); px(ctx, '#14110f', X - 3, Y - 58, 1, 1);
  }


  function drawShots() {
    for (var i = 0; i < state.shots.length; i++) {
      var sh = state.shots[i], t = Math.min(1, sh.t / sh.dur);
      var x = (sh.x0 + (sh.x1 - sh.x0) * t) * CELL, y = (sh.y0 + (sh.y1 - sh.y0) * t) * CELL - 12;
      var arc = sh.kind === 'cannonball' ? 70 : sh.kind === 'bomb' ? 60 : sh.kind === 'tomato' ? 34 : sh.kind === 'boulder' || sh.kind === 'fireball' ? 44 : sh.kind === 'rock' ? 30 : 0;
      var lift = Math.sin(t * Math.PI) * arc;
      if (arc > 10) { ctx.fillStyle = '#00000030'; ctx.fillRect(x - 3, y + 12, 6, 3); }
      if (sh.kind === 'beam' || sh.kind === 'laser') {
        ctx.strokeStyle = sh.kind === 'beam' ? '#bfe9ff' : '#ff4a3a'; ctx.lineWidth = sh.kind === 'beam' ? 2 : 3; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.moveTo(sh.x0 * CELL, sh.y0 * CELL); ctx.lineTo(x, y + 6); ctx.stroke(); ctx.globalAlpha = 1;
        px(ctx, '#ffffff', x - 2, y + 4, 4, 4);
      } else if (sh.kind === 'bomb') {
        var fb = Math.floor(clock * 12) % 2;
        px(ctx, '#c83a1a', x - 8, y - lift - 8, 16, 16); px(ctx, '#ff8a3a', x - 6 - fb, y - lift - 6 - fb, 12 + fb * 2, 12 + fb * 2); px(ctx, '#ffe08a', x - 3, y - lift - 3, 6, 6);
        ctx.globalAlpha = 0.5; px(ctx, '#ff8a3a', x - 4 - (sh.x1 > sh.x0 ? 12 : -12), y - lift - 3, 8, 7); ctx.globalAlpha = 1;
      } else if (sh.kind === 'cannonball') {
        px(ctx, '#14110f', x - 5, y - lift - 5, 10, 10); px(ctx, '#4a4a55', x - 3, y - lift - 4, 4, 3);
        ctx.globalAlpha = 0.35; px(ctx, '#cfc7b4', x - 3 - (sh.x1 > sh.x0 ? 9 : -9), y - lift - 2, 6, 5); ctx.globalAlpha = 1;
      } else if (sh.kind === 'spark' || sh.kind === 'ember') {
        px(ctx, sh.kind === 'spark' ? '#bfe9ff' : '#e8622a', x - 3, y - 3, 6, 6); px(ctx, sh.kind === 'spark' ? '#ffffff' : '#ffd76a', x - 1, y - 1, 3, 3);
      } else if (sh.kind === 'knife') {
        var spin = Math.floor(clock * 20) % 2;
        px(ctx, '#c8ccd2', x - (spin ? 3 : 1), y - (spin ? 1 : 3), spin ? 6 : 2, spin ? 2 : 6);
      } else if (sh.kind === 'fireball') {
        px(ctx, '#ffb14a', x - 7, y - lift - 7, 14, 14); px(ctx, '#e8622a', x - 5, y - lift - 5, 10, 10); px(ctx, '#ffd76a', x - 2, y - lift - 3, 4, 4);
        ctx.globalAlpha = 0.5; px(ctx, '#e8622a', x - 3 - (sh.x1 > sh.x0 ? 8 : -8), y - lift - 2, 6, 5); ctx.globalAlpha = 1;
      } else if (sh.kind === 'arrow') {
        var dx = sh.x1 - sh.x0, dy = sh.y1 - sh.y0, d = Math.sqrt(dx * dx + dy * dy) || 1;
        ctx.strokeStyle = '#f2ecd8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - dx / d * 7, y - dy / d * 7); ctx.lineTo(x, y); ctx.stroke();
      } else if (sh.kind === 'tomato') { px(ctx, '#d83a2a', x - 4, y - lift - 4, 8, 8); px(ctx, '#f07060', x - 3, y - lift - 3, 3, 3); px(ctx, '#3f8f3a', x - 1, y - lift - 6, 3, 2); }
      else if (sh.kind === 'boulder') { px(ctx, '#8a8f98', x - 5, y - lift - 5, 10, 10); px(ctx, '#a9adb6', x - 4, y - lift - 4, 5, 4); px(ctx, '#5f626a', x - 5, y - lift + 3, 10, 2); }
      else { px(ctx, '#8a8f98', x - 3, y - lift - 3, 6, 6); px(ctx, '#a9adb6', x - 2, y - lift - 2, 3, 2); }
    }
  }

  function drawFx() {
    for (var i = 0; i < fx.length; i++) {
      var e = fx[i], t = e.age / e.life, X = e.x * CELL, Y = e.y * CELL, k;
      ctx.globalAlpha = Math.max(0, 1 - t);
      if (e.type === 'spark') { px(ctx, '#ffffff', X - 2 - t * 6, Y - 14, 3, 3); px(ctx, '#ffd76a', X + 2 + t * 6, Y - 10 - t * 4, 3, 3); px(ctx, '#ffffff', X, Y - 16 - t * 6, 2, 2); }
      else if (e.type === 'splat') { for (k = 0; k < 7; k++) { var a = k * 0.9 + e.seed; px(ctx, k % 2 ? '#d83a2a' : '#b82a1e', X + Math.cos(a) * (4 + t * 14) - 3, Y + Math.sin(a) * (3 + t * 9) - 3, 6 - t * 3, 6 - t * 3); } px(ctx, '#d83a2a', X - 5, Y - 4, 10, 8); }
      else if (e.type === 'dust') { for (k = 0; k < 6; k++) { var b = k * 1.05 + e.seed; px(ctx, k % 2 ? '#cfc7b4' : '#9a927f', X + Math.cos(b) * (3 + t * 12 * e.size) - 3, Y + Math.sin(b) * (2 + t * 7 * e.size) - 6 - t * 8, 6, 6); } }
      else if (e.type === 'puff') { for (k = 0; k < 5; k++) px(ctx, '#f2efe6', X + Math.cos(k * 1.3 + e.seed) * (2 + t * 9) - 3, Y - 10 - t * 12 + Math.sin(k * 2) * 4, 6, 6); }
      else if (e.type === 'reach') { ctx.strokeStyle = e.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(X, Y, t * e.size * CELL, 0, Math.PI * 2); ctx.stroke(); }
      else if (e.type === 'ring') { ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y, t * TUNE.inciteRadius * CELL, 0, Math.PI * 2); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- one frame ---------- */
  function thingAt(mx, my) {
    if (!state) return null;
    var cx = mx / CELL, cy = my / CELL, i;
    for (i = state.units.length - 1; i >= 0; i--) {
      var b = unitBox(state.units[i]);
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return { kind: 'unit', id: state.units[i].id };
    }
    for (i = 0; i < state.homes.length; i++) if (L.inRect(state.homes[i].rect, cx, cy)) return { kind: 'home', side: i };
    for (i = 0; i < state.lots.length; i++) if (L.inRect(state.lots[i].rect, cx, cy)) return { kind: 'lot', id: i };
    for (i = 0; i < state.graves.length; i++) if (L.inRect(state.graves[i].rect, cx, cy)) return { kind: 'grave', id: i };
    for (i = 0; i < 2; i++) if (state.gardens[i].exists && L.inRect(state.gardens[i].rect, cx, cy)) return { kind: 'garden', side: i };
    for (i = 0; i < 2; i++) if (state.fields[i].exists && L.inRect(state.fields[i].rect, cx, cy)) return { kind: 'field', side: i };
    var gx = Math.floor(cx), gy = Math.floor(cy);
    if (gx >= 0 && gy >= 0 && gx < COLS && gy < ROWS) {
      var sec = MAP.section[gy * COLS + gx];
      if (sec >= 0 && !state.sections[sec].broken) return { kind: 'wall', id: sec };
    }
    return null;
  }
  function hoverThing() { return mouse.inside ? thingAt(mouse.x, mouse.y) : null; }

  function draw() {
    ctx.imageSmoothingEnabled = false;
    if (intro) { intro.draw(); return; }
    if (!state) { px(ctx, '#2c4a2a', 0, 0, W, H); return; }
    var hov = hoverThing(), i;
    ctx.drawImage(ground, 0, 0);
    drawWater();
    drawShip();
    for (i = 0; i < state.graves.length; i++) drawGrave(state.graves[i], hov && hov.kind === 'grave' && hov.id === i);
    for (i = 0; i < decals.length; i++) { ctx.globalAlpha = Math.min(1, (25 - decals[i].age) / 5); drawBone(decals[i].x * CELL - 4, decals[i].y * CELL - 2); }
    ctx.globalAlpha = 1;
    for (i = 0; i < state.lots.length; i++) drawLot(state.lots[i], hov && hov.kind === 'lot' && hov.id === i && !state.lots[i].building);
    for (i = 0; i < 2; i++) if (state.gardens[i].exists) { drawGarden(i, 'garden'); drawGarden(i, 'field'); }
    drawWalls(hov);

    var things = [];
    state.homes.forEach(function (h) { things.push({ y: h.rect.y + h.rect.h, home: h }); });
    state.units.forEach(function (u) { things.push({ y: u.y, unit: u }); });
    (state.critters || []).forEach(function (c) { if (c.type !== 'crow' || c.state === 'sit') things.push({ y: c.y, critter: c }); });
    things.sort(function (a, b) { return a.y - b.y; });
    var ids = sel && sel.kind === 'units' ? sel.ids : [];
    state.units.forEach(function (u) { if (ids.indexOf(u.id) >= 0) drawReach(u); });
    drawTowerReach();
    if (pop && pop.type === 'order' && pop.burst) {        // where the fireball would burst, while its menu is open
      ctx.save(); ctx.strokeStyle = ctx.fillStyle = '#ff8a3a'; ctx.lineWidth = 2;
      ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(pop.burst.x * CELL, pop.burst.y * CELL, TUNE.bombRadius * CELL, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1; ctx.stroke(); ctx.restore();
    }
    if (aiming !== null) {                                 // where the fireball would burst
      var au = null; state.units.forEach(function (u) { if (u.id === aiming && u.hp > 0) au = u; });
      if (!au || !L.bombReady(state, au)) aiming = null;
      else if (mouse.inside) {
        var okAim = Math.sqrt(Math.pow(mouse.x / CELL - au.x, 2) + Math.pow(mouse.y / CELL - au.y, 2)) <= TUNE.bombRange;
        ctx.save(); ctx.strokeStyle = ctx.fillStyle = okAim ? '#ff8a3a' : '#8d887b'; ctx.lineWidth = 2;
        ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(mouse.x, mouse.y, TUNE.bombRadius * CELL, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1; ctx.stroke(); ctx.restore();
      }
    }
    things.forEach(function (t) {
      if (t.home) {
        var X = t.home.rect.x * CELL, Y = t.home.rect.y * CELL;
        drawKeep(t.home.side, t.home.rect);
        if (sel && sel.kind === 'home' && sel.side === t.home.side) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, 58, 58); }
        if (t.home.queue.length) { px(ctx, '#14110f', X + 8, Y + 58, 44, 6); px(ctx, '#ffd76a', X + 9, Y + 59, 42 * (1 - Math.max(0, t.home.queue[0].timer) / KINDS[t.home.queue[0].kind].time), 4); }
        if (t.home.hp < t.home.maxHp) bar(X + 8, Y - 22, 44, t.home.hp / t.home.maxHp);
      } else if (t.critter) drawCritter(t.critter);
      else drawUnit(t.unit, ids.indexOf(t.unit.id) >= 0);
    });
    (state.critters || []).forEach(function (c) { if (c.type === 'crow' && c.state !== 'sit') drawCritter(c); });   // a crow in the air flies over everything
    drawShots();
    drawFx();
    var dark = nightness();                                  // night: a blue dusk over the field, under the words
    if (dark > 0) { ctx.fillStyle = 'rgba(14,20,58,' + (0.46 * dark).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
    drawStorm(frameReal);

    for (i = 0; i < pings.length; i++) {
      var pg = pings[i], a = 1 - pg.age / (pg.big ? 1.2 : 0.5);
      ctx.strokeStyle = (pg.red ? 'rgba(255,90,70,' : 'rgba(255,255,255,') + a.toFixed(2) + ')'; ctx.lineWidth = 2;
      var grow = pg.big ? 70 : 20;
      ctx.strokeRect(pg.x - 4 - pg.age * grow, pg.y - 4 - pg.age * grow, 8 + pg.age * grow * 2, 8 + pg.age * grow * 2);
    }
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    for (i = 0; i < floaters.length; i++) {
      var f = floaters[i];
      ctx.globalAlpha = Math.max(0, 1 - f.age / f.life);
      ctx.fillStyle = '#14110f'; ctx.fillText(f.text, f.x + 1, f.y - f.age * 26 + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.age * 26);
    }
    ctx.globalAlpha = 1;
    if (mouse.drag) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.fillStyle = '#ffffff22';
      var bx = Math.min(mouse.sx, mouse.x), by = Math.min(mouse.sy, mouse.y), bw = Math.abs(mouse.x - mouse.sx), bh = Math.abs(mouse.y - mouse.sy);
      ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
    }
    var names = brains[0] || brains[1] ? [whoIs(0), whoIs(1)] : ['Left', 'Right'];
    if (state.winner === null) {                              // the match clock
      var dn = state.dayNight, cw = dn ? 250 : 100;
      ctx.fillStyle = '#0d0b0aaa'; ctx.fillRect(W / 2 - cw / 2, H - 34, cw, 26);
      ctx.font = 'bold 14px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd76a';
      ctx.fillText(Math.floor(state.time / 60) + ':' + ('0' + Math.floor(state.time % 60)).slice(-2), dn ? W / 2 - 92 : W / 2, H - 16);
      if (dn) {                                               // a sun or a moon, and how long until it changes
        var ngt = L.isNight(state), ix = W / 2 - 58, iy = H - 21, left = TUNE.dayLength - state.time % TUNE.dayLength;
        if (ngt) { ctx.fillStyle = '#dfe6f4'; ctx.beginPath(); ctx.arc(ix, iy, 7, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#1b1814'; ctx.beginPath(); ctx.arc(ix + 4, iy - 2, 6, 0, Math.PI * 2); ctx.fill(); }
        else { px(ctx, '#ffd76a', ix - 5, iy - 5, 10, 10); px(ctx, '#ffd76a', ix - 1, iy - 9, 2, 18); px(ctx, '#ffd76a', ix - 9, iy - 1, 18, 2); }
        ctx.font = '13px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#efe6d2';
        ctx.fillText((ngt ? 'Night. Day in ' : 'Day. Night in ') + mmss(left), W / 2 - 42, H - 16);
        ctx.textAlign = 'center';
      }
    }
    if (banner && state.winner === null) {
      ctx.globalAlpha = Math.min(1, (5 - banner.age) * 1.5);
      ctx.font = 'bold 17px "Trebuchet MS", sans-serif'; var bw = Math.max(460, ctx.measureText(banner.text).width + 40); ctx.fillStyle = '#0d0b0acc'; ctx.fillRect(W / 2 - bw / 2, 52, bw, 34);
      ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 17px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(banner.text, W / 2, 75);
      ctx.globalAlpha = 1;
    }
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif'; ctx.textAlign = 'left';
    for (i = 0; i < alerts.length; i++) {                     // news for your fort, stacked down the left edge
      var al = alerts[i], aw = ctx.measureText(al.text).width + 20, ay = 14 + i * 28;
      ctx.globalAlpha = Math.min(1, (7 - al.age) * 1.5);
      ctx.fillStyle = '#0d0b0acc'; ctx.fillRect(12, ay, aw, 23);
      ctx.fillStyle = al.color; ctx.fillRect(12, ay, 4, 23); ctx.fillText(al.text, 24, ay + 16);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'center';
    if (flash > 0) { ctx.fillStyle = 'rgba(255,244,214,' + flash.toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
    if (state.winner !== null) {
      ctx.fillStyle = '#0d0b0acc'; ctx.fillRect(0, H / 2 - 60, W, 120);
      ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 40px "Trebuchet MS", sans-serif';
      var w = state.winner, head = w < 0 ? 'A draw' : brains[0] || brains[1] ? (!brains[w] ? 'You win' : brains[w].remote ? 'Your friend wins' : 'The computer wins') : FORT_NAME[w] + ' wins';
      ctx.fillText(head, W / 2, H / 2 + 2);
      ctx.fillStyle = '#efe6d2'; ctx.font = '16px "Trebuchet MS", sans-serif';
      ctx.fillText('The ' + TEAMS[teamOf(1 - w)].home.toLowerCase() + ' of the ' + FORT_NAME[1 - w].toLowerCase() + ' has fallen. Press New match to play again.', W / 2, H / 2 + 34);
    } else if (paused) {
      ctx.fillStyle = '#0d0b0a99'; ctx.fillRect(W / 2 - 80, 14, 160, 30);
      ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 16px "Trebuchet MS", sans-serif'; ctx.fillText('Paused', W / 2, 35);
    }
    canvas.style.cursor = hov ? 'pointer' : 'default';
  }

  /* ---------- the bars above and below the map ---------- */
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function drawHud() {
    for (var side = 0; side < 2; side++) {
      var sd = state.sides[side], tm = TEAMS[sd.team], rate = TUNE.incomeRate * L.incomeShare(state, side);
      var html = '<span class="swatch" style="background:' + trimOf(side) + '"></span>' +
        '<span class="fort">' + whoIs(side) + ': ' + tm.name + '</span>' +
        '<span class="chip"><span class="money">' + tm.Money + ' ' + Math.floor(sd.money) + '</span> <span class="rate' + (rate <= 0 ? ' cut' : '') + '">' + (rate > 0 ? '+' + rate.toFixed(1) + '/s' : 'cut off') + '</span></span>' +
        '<span class="chip">Army ' + L.unitCount(state, side) + '</span>' +
        (L.sickCount(state, side) ? '<span class="chip sick" title="Losing health. Any healing cures it.">Sick ' + L.sickCount(state, side) + '</span>' : '');
      if (!brains[side]) {
        var hc = L.hordeCount(state, side), tc = L.towerCount(state, side), idle = idleOf(side).length;
        html += '<span class="chip small' + (hc >= TUNE.hordeMax ? ' full' : '') + '">Horde ' + hc + '/' + TUNE.hordeMax + '</span>' +
          '<span class="chip small' + (tc >= TUNE.towerMax ? ' full' : '') + '">Towers ' + tc + '/' + TUNE.towerMax + '</span>' + roomChips(side) +
          '<span class="chip small">' + heroChip(side) + '</span>' + nextChip(side) +
          '<button type="button" class="buy" data-idle="' + side + '"' + (idle ? '' : ' disabled') + ' title="Select everyone with nothing to do">Idle ' + idle + '</button>';
        var basic = L.trainList(state, { home: side })[0], q = state.homes[side].queue.length;
        html += '<button type="button" class="buy" data-buy="' + side + '"' + (basic.ok || L.onlyShort(basic) ? '' : ' disabled') + ' title="' + esc(basic.ok ? '' : L.onlyShort(basic) ? 'Not enough yet: click to line one up' : basic.why || '') + '">+ ' + esc(basic.name) + ' (' + basic.cost + ')' + (q ? ' x' + q : '') + '</button>';
      }
      if (html !== lastHud[side]) { hudEls[side].innerHTML = html; hudEls[side].className = 'sidebox ' + sd.team + (side ? ' right' : ''); lastHud[side] = html; }
    }
  }

  /* How dark it is, 0 to 1. The dusk and the dawn each take a few seconds, for the eye only: the rules switch on the dot. */
  function nightness() {
    if (!state || !state.dayNight) return 0;
    var d = TUNE.dayLength, t = state.time % (2 * d), fade = 6;
    if (t < d) return t > d - fade ? (t - (d - fade)) / fade * 0.5 : t < fade && state.time > fade ? 0.5 - t / fade * 0.5 : 0;
    return t - d < fade ? 0.5 + (t - d) / fade * 0.5 : t > 2 * d - fade ? 1 - (t - (2 * d - fade)) / fade * 0.5 : 1;
  }
  /* What day and night do to this kind of unit, in a line, or nothing. */
  function dayLine(kind) {
    if (!state.dayNight) return '';
    var sp = L.DAY_SPEED[kind], ht = L.DAY_HIT[kind], ngt = L.isNight(state);
    if (sp) return 'Quick by ' + sp + ', slow by ' + (sp === 'day' ? 'night' : 'day') + '. ' + ((sp === 'night') === ngt ? 'Quick now.' : 'Slow now.');
    if (ht) return 'Hits harder by ' + ht + '. ' + ((ht === 'night') === ngt ? 'Stronger now.' : 'As usual now.');
    return '';
  }
  function bName(tm, type) { return type === 'tower' ? tm.tower : type === 'shop' ? tm.shop : type === 'plot' ? tm.plot : tm.army; }
  function mmss(t) { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
  function mine(side) { return side >= 0 && !brains[side]; }
  /* Fighters and spare hands with nothing to do. Tenders, repairers, guards and anyone told to hold are busy. */
  function idleOf(side) {
    return state.units.filter(function (u) {
      return u.side === side && u.hp > 0 && !u.charge && !u.haul && u.cls !== 'fixer' && !u.stance && !u.dest && !u.target && !u.path.length;
    });
  }
  /* The first thing waiting in line, and how far the money has got toward it. */
  function nextChip(side) {
    var list = state.sides[side].wishes || [];
    if (!list.length) return '';
    var o = L.wishOption(state, list[0]);
    if (!o) return '';
    return '<span class="chip small line" title="Lined up to buy when the money comes in. Click the keep, lot or building to cancel.">Next: ' + esc(o.name) + ' ' + Math.min(o.cost, Math.floor(state.sides[side].money)) + '/' + o.cost + (list.length > 1 ? ', +' + (list.length - 1) + ' more' : '') + '</span>';
  }
  /* How full each kind of building is: "Tavern units 3/4". Only for kinds you have built. */
  function roomChips(side) {
    var tm = TEAMS[teamOf(side)], h = '';
    [['army', tm.army + ' units'], ['shop', tm.shop + ' engines'], ['tower', 'Shooters']].forEach(function (r) {
      var hr = L.houseRoom(state, side, r[0]);
      if (hr.room || hr.have) h += '<span class="chip small' + (hr.have >= hr.room ? ' full' : '') + '" title="Each one you build supports more">' + r[1] + ' ' + hr.have + '/' + hr.room + '</span>';
    });
    return h;
  }
  function heroOf(side) { var h = null; state.units.forEach(function (u) { if (u.side === side && u.hp > 0 && KINDS[u.kind].hero) h = u; }); return h; }
  function heroChip(side) {
    var sd = state.sides[side], k = KINDS[sd.hero], hu = heroOf(side);
    if (hu) {
      if (k.power && k.power.type === 'bomb') return hu.inciteCd > 0 ? 'Fireball in ' + mmss(hu.inciteCd * TUNE.slow) : '<b class="go">Fireball ready</b>';
      return esc(k.name) + ' ' + Math.ceil(100 * hu.hp / hu.maxHp) + '%';
    }
    if (sd.heroUsed) return state.homes[side].queue.some(function (q) { return KINDS[q.kind].hero; }) ? 'Hero in training' : 'Hero fallen';
    if (state.time < TUNE.heroAt) return 'Hero in ' + mmss(TUNE.heroAt - state.time);
    return '<b class="go">Hero ready</b>';
  }

  function unitStatus(u) {
    if (u.run) return 'running';
    if (u.cls === 'fixer') {
      if (u.fixing) return 'mending the wall';
      if (u.job !== null) return 'walking to the wall';
      if (u.dest) return 'walking';
      return u.hold ? 'waiting where you sent him' : 'no wall needs mending';
    }
    if (u.haul) return u.hstate === 1 ? 'tending' : 'walking to work';
    if (u.stance === 'guard') { var wd = L.unitById(state, u.ward); return 'guarding the ' + (wd ? KINDS[wd.kind].name : 'fallen'); }
    if (u.stance === 'hold' && !u.dest) return u.target ? 'holding, and fighting' : 'holding';
    if (u.charge) return u.path.length ? 'charging the enemy keep' : 'at the enemy keep';
    if (KINDS[u.kind].turns) { var fu = L.inciteTargets(state, u).length; return fu ? 'firing up ' + fu : 'nobody near to fire up'; }
    if (u.target) return u.path.length ? 'closing in' : 'fighting';
    return u.dest ? 'marching' : 'standing guard';
  }

  function trainButtons(list, attrs) {
    var h = '', why = '';
    list.forEach(function (o) {
      h += '<button data-act="train" ' + attrs + ' data-kind="' + o.kind + '"' + (o.ok ? '' : ' disabled') + '>' + esc(o.name) + ' (' + o.cost + ')</button>';
      if (!o.ok && o.why && (list.length === 1 || o.why === 'Army is full' || o.why === 'Three at a time')) why = o.why;
      if (!o.ok && KINDS[o.kind].hero && o.why && !why) why = o.name + ': ' + o.why;
    });
    return h + (why ? '<span class="why">' + esc(why) + '</span>' : '');
  }
  function queueText(q) { return q.length ? '<span class="info">Training ' + esc(KINDS[q[0].kind].name) + (q.length > 1 ? ' +' + (q.length - 1) : '') + '</span>' : ''; }

  function panelHtml() {
    if (!state) return '';
    if (!sel) return '<span class="hint">Click your keep, a lot or a building and a menu opens beside it. Drag a box around units, or double-click one to take all of its kind, then right-click: the ground to march, an enemy to attack, a plot to tend, one of your own to guard. Rest the mouse on a unit to see what it is good at. The game runs slow on purpose: use the Speed button to hurry a test.</span>';
    var h = '', side, tm, sd;
    if (sel.kind === 'home') {
      side = sel.side; sd = state.sides[side]; tm = TEAMS[sd.team];
      var home = state.homes[side];
      h += '<span class="name">' + FORT_NAME[side] + ': ' + tm.home + '</span>';
      h += trainButtons(L.trainList(state, { home: side }), 'data-home="' + side + '"');
      h += queueText(home.queue);
      h += '<span class="info">Health ' + Math.ceil(home.hp) + '/' + home.maxHp + '</span>';
      h += '<span class="hint">Lose this and you lose the match.</span>';
    } else if (sel.kind === 'lot') {
      var lot = state.lots[sel.id]; side = lot.side; sd = state.sides[side]; tm = TEAMS[sd.team];
      var where = lot.inside ? 'inside the walls' : 'outside the walls';
      if (!lot.building) {
        h += '<span class="name">Empty lot, ' + where + '</span>';
        L.buildOptions(state, lot.id).forEach(function (o) {
          h += '<button data-act="build" data-lot="' + lot.id + '" data-type="' + o.type + '"' + (o.ok ? '' : ' disabled') + '>' + esc(o.name) + ' (' + o.cost + ' ' + tm.money + ')</button>';
          if (!o.ok && o.why) h += '<span class="why">' + esc(o.why) + '</span>';
        });
        h += '<span class="hint">' + (lot.inside ? 'Safe until a wall falls.' : 'Out in the open: anyone can attack it.') + '</span>';
      } else {
        var b = lot.building;
        h += '<span class="name">' + bName(tm, b.type) + '</span>';
        if (!b.done) h += '<span class="info">Building <span class="bar"><i style="width:' + Math.round(b.progress * 100) + '%"></i></span></span>';
        else if (b.type === 'tower') h += trainButtons(L.trainList(state, { lot: lot.id }), 'data-lot="' + lot.id + '"') + queueText(b.queue) + '<span class="info">Health ' + Math.ceil(b.hp) + '/' + b.maxHp + '</span><span class="hint">Shoots the nearest enemy within ' + TUNE.towerRange + ' squares, and is best against a horde. It cannot shoot over a standing wall. Siege outranges it.</span>';
        else if (b.type === 'plot') h += '<span class="info">Health ' + Math.ceil(b.hp) + '/' + b.maxHp + '</span><span class="hint">Select a ' + KINDS[tm.basic].name + ' and right-click here to tend it: +' + (TUNE.incomeRate * TUNE.openShare) + ' a second while he works. A tender does not fight.</span>';
        else {
          h += trainButtons(L.trainList(state, { lot: lot.id }), 'data-lot="' + lot.id + '"'); h += queueText(b.queue);
          if (b.type === 'shop') {
            var eq = L.equipOptions(state, lot.id), unit = KINDS[tm.basic].name, kn = KINDS[tm.key === 'good' ? 'knight' : 'graveknight'].name;
            eq.forEach(function (o) { h += '<button data-act="equip" data-lot="' + lot.id + '" data-what="' + o.what + '"' + (o.ok ? '' : ' disabled title="' + esc(o.why) + '"') + '>' + esc(o.name) + ' (' + o.cost + ')</button>'; });
            h += '<span class="hint">Each pack kits out ' + TUNE.packSize + ' random ' + unit + 's and makes them ' + kn + 's. Weapons: +' + TUNE.weaponDmg + ' to every hit. Armor: +' + TUNE.armorHp + ' health. One can have both.</span>';
          }
        }
        h += '<button data-act="tear" data-lot="' + lot.id + '">Tear down</button>';
      }
    } else if (sel.kind === 'grave') {
      var ot = L.openTender(state, sel.id), per = (TUNE.incomeRate * TUNE.openShare);
      h += '<span class="name">Open plot</span>';
      h += '<span class="info">' + (ot ? (ot.hstate === 1 ? 'Tended by ' : 'On the way: ') + whoIs(ot.side) + "'s " + KINDS[ot.kind].name + '. +' + per + ' a second for them.' : 'Nobody is tending it.') + '</span>';
      h += '<span class="hint">Select a Peasant or Skeleton and right-click here to tend it: +' + per + ' a second while they work. One tender at a time, from either fort. A tender does not fight, so guard them, and kill the other side\'s to take the plot.</span>';
    } else if (sel.kind === 'garden' || sel.kind === 'field') {
      var gd = sel.kind === 'field' ? state.fields[sel.side] : state.gardens[sel.side], tender = L.tenderOf(state, sel.side, sel.kind);
      var ptm = TEAMS[teamOf(sel.side)], evilPlot = ptm.key === 'evil', worker = KINDS[ptm.basic].name, crop = evilPlot ? 'bones' : 'crop';
      h += '<span class="name">' + FORT_NAME[sel.side] + ': ' + (evilPlot ? 'a boneyard' : 'a plot') + '</span>';
      if (gd.hp <= 0) h += '<span class="why">Ruined. Nothing more from here this match.</span>';
      else h += '<span class="info">Health ' + Math.ceil(gd.hp) + '/' + gd.maxHp + '. ' + (tender ? (tender.hstate === 1 ? 'A ' + worker + ' is tending it: full ' + crop + '.' : 'A ' + worker + ' is on the way.') : 'Nobody is tending it: half ' + crop + '.') + '</span>';
      h += '<span class="hint">Each keep has two of these. Each brings in half the income with a ' + worker + ' on it, and half of that with nobody. Select a ' + worker + ' and right-click one to put him to work. An enemy who breaks in can destroy it.</span>';
    } else if (sel.kind === 'wall') {
      var sec = state.sections[sel.id], hasGate = MAP.sectionCells[sel.id].some(function (c) { return MAP.terrain[c.y * COLS + c.x] === T.GATE; });
      h += '<span class="name">' + FORT_NAME[sec.side] + ': ' + WALL_NAME[sec.k] + (hasGate ? ' and gate' : '') + '</span>';
      if (sec.broken) h += '<span class="why">Broken. Gone for the match.</span>';
      else {
        h += '<span class="info">Health ' + Math.ceil(sec.hp) + '/' + sec.maxHp + (sec.hp < sec.maxHp * TUNE.crackAt ? '. Cracked' : '') + '</span>';
        h += '<span class="hint">Only the tomato tank and the trebuchet can hurt a wall. Nobody can mend one for now. Standing walls stop shots.</span>';
      }
    } else if (sel.kind === 'units') {
      var us = sel.ids.map(function (id) { return L.unitById(state, id); }).filter(Boolean);
      if (!us.length) return '';
      var kinds = {}; us.forEach(function (u) { kinds[u.kind] = (kinds[u.kind] || 0) + 1; });
      var label = Object.keys(kinds).map(function (k) { return kinds[k] + ' ' + KINDS[k].name + (kinds[k] > 1 && k !== 'mob' ? 's' : ''); }).join(', ');
      h += '<span class="name">' + esc(label) + '</span>';
      if (us.length === 1) h += '<span class="info">' + unitStatus(us[0]) + '. Health ' + Math.ceil(us[0].hp) + '/' + us[0].maxHp + '</span>';
      var standers = us.filter(function (u) { return !u.charge && !u.haul && u.cls !== 'fixer'; });
      if (standers.length) {
        var st = standers[0].stance || 'push';
        h += '<button data-act="stance" data-st="hold"' + (st === 'hold' ? ' class="on"' : '') + ' title="Stay put. Fight only what comes within reach.">Hold</button>';
        h += '<button data-act="guardpick"' + (st === 'guard' ? ' class="on"' : '') + ' title="Stay beside one of your own units and fight what comes near it.">' + (guardPick ? 'Click who to guard...' : 'Guard') + '</button>';
        h += '<button data-act="stance" data-st="push"' + (st === 'push' ? ' class="on"' : '') + ' title="Go for any enemy in sight.">Push</button>';
        h += '<button data-act="retreat" title="Run home without stopping to fight.">Retreat!</button>';
      }
      var movers = us.filter(function (u) { return KINDS[u.kind].power; });
      if (movers.length) {
        var mv = movers[0], mk = KINDS[mv.kind], inReach = L.powerTargets(state, mv), wait = Math.ceil(mv.inciteCd * TUNE.slow);
        if (mk.power.type === 'bomb') {
          h += '<button data-act="aim"' + (mv.inciteCd <= 0 ? '' : ' disabled') + '>' + (aiming === mv.id ? 'Click a spot on the map...' : 'Fireball') + '</button>';
          if (mv.inciteCd > 0) h += '<span class="why">Charging: ready in ' + Math.floor(wait / 60) + ':' + ('0' + wait % 60).slice(-2) + '</span>';
          h += '<span class="hint">Press Fireball, then click a spot inside the ring. It bursts for ' + TUNE.bombDmg + ' on every enemy unit and building there, flies over walls, and takes ' + Math.round(TUNE.bombCharge / 60) + ' minutes to charge. Right-click to cancel. He also fights up close like the other heroes.</span>';
          return h;
        }
        h += '<button data-act="power"' + (inReach && mv.inciteCd <= 0 ? '' : ' disabled') + '>' + esc(mk.power.move) + ' (' + inReach + ' in reach)</button>';
        if (mv.inciteCd > 0) h += '<span class="why">Ready in ' + wait + 's</span>';
        h += '<span class="hint">' + (mk.power.type === 'heal' ? 'Gives ' + TUNE.heroPowerAmount + ' health to everyone on his side inside the ring, himself included.' : 'Takes ' + TUNE.heroPowerAmount + ' health off every enemy inside the ring.') + ' He also fights up close like the other heroes, with half their health.</span>';
        return h;
      }
      if (us.every(function (u) { return u.charge; })) return h + '<span class="hint">On the charge. They go straight for the enemy keep, ' + (us[0].kind === 'mob' ? 'over the walls on ladders' : 'under the walls through burrows') + ', without stopping to fight. Nobody can call them back.</span>';
      if (us.every(function (u) { return KINDS[u.kind].heal; })) h += '<span class="info">Steadily mends everyone on your side inside the ring.</span>';
      var leaders = us.filter(function (u) { return KINDS[u.kind].turns; }), peasants = us.filter(function (u) { return u.kind === 'peasant' || u.kind === 'deadpeasant'; });
      if (leaders.length) {
        var near = 0, lk = KINDS[leaders[0].kind], who = KINDS[lk.turns].name;
        leaders.forEach(function (u) { near += L.inciteTargets(state, u).length; });
        h += '<span class="info"><b>' + near + '</b> ' + who + (near === 1 ? '' : 's') + ' fired up</span>';
        h += '<span class="hint">Every ' + who + ' (and ' + (lk.turns === 'peasant' ? 'Knight' : 'Grave Knight') + ') inside his ring hits ' + TUNE.leaderHit + ' times as hard, for as long as they stay near him. March him with your horde.</span>';
      } else if (peasants.length) {
        var sd0 = us[0].side, idle = peasants.some(function (u) { return !u.haul; });
        var vacant = ['garden', 'field'].some(function (nm) { var pl = nm === 'field' ? state.fields[sd0] : state.gardens[sd0]; return pl.exists && pl.hp > 0 && !L.tenderOf(state, sd0, nm); });
        h += '<button data-act="haul"' + (idle && vacant ? '' : ' disabled') + '>Tend ' + (teamOf(sd0) === 'evil' ? 'a boneyard' : 'a plot') + '</button>';
        h += '<span class="hint">One on each of the two plots at home brings in full income and does not fight. Right-click an open plot in the field to send one there for more.</span>';
      } else h += '<span class="hint">Right-click the ground to march: they fight what they meet. Hold Shift to run without stopping. Right-click an enemy, a building or a plot to attack it, or one of your own to guard it.</span>';
    }
    return h;
  }

  function selSide() {
    if (!sel || !state) return -1;
    if (sel.kind === 'units') { var u = L.unitById(state, sel.ids[0]); return u ? u.side : -1; }
    if (sel.kind === 'lot') return state.lots[sel.id].side;
    if (sel.kind === 'wall') return state.sections[sel.id].side;
    return sel.side === undefined ? -1 : sel.side;
  }
  function drawPanel() {
    var h = panelHtml(), ss = selSide();
    if (ss >= 0 && brains[ss]) h = h.replace(/<button /g, '<button disabled ') + '<span class="hint">' + (brains[ss].remote ? 'Your friend runs this fort.' : 'The computer runs this fort.') + '</span>';
    else if (sel && (sel.kind === 'home' || sel.kind === 'lot')) h = h.replace(/<button [^>]*>[^<]*<\/button>/g, '').replace(/<span class="why">[^<]*<\/span>/g, '') + (pop ? '' : '<span class="hint">Click it again for its menu.</span>');
    if (h !== lastPanel) { panel.innerHTML = h; lastPanel = h; }
  }

  /* ---------- the menu beside what you clicked ---------- */
  function secs(t) { return Math.round(t * TUNE.slow) + 's'; }
  var JOB = {
    swarm: { job: 'Horde', beats: 'Shooters, artillery', loses: 'Bruisers, towers', note: 'Horde. Beats shooters and artillery.' },
    knight: { job: 'Kitted horde', even: 'Even against everyone' },
    shooter: { job: 'Shooter', beats: 'Bruisers, tanks and Cyclops', loses: 'The horde, anything armored', note: 'Shooter. Beats bruisers and the light artillery. Useless against armor.' },
    bruiser: { job: 'Bruiser', beats: 'The horde', loses: 'Shooters', note: 'Bruiser. Beats the horde.' },
    siege: { job: 'Artillery', beats: 'Walls and buildings', loses: 'The horde', note: 'Artillery. The only thing that cracks a wall.' },
    healer: { job: 'Healer', does: 'Mends everyone close by', beats: 'Armor, tanks and Cyclops', loses: 'Almost everyone else', note: 'Healer. Mends those close by. Burns through armor, tanks and Cyclops, but easily cut down.' },
    light: { job: 'Light artillery', beats: 'Armored horde and mob, walls', loses: 'Shooters, healers, a horde up close', note: 'Light artillery. Lobs at the end of a short reach. Crushes armor, loses to shooters.' },
    idiot: { job: 'Horde leader', does: 'The horde near him hits harder', note: 'Horde leader. The horde near him hits harder.' },
    fixer: { job: 'Repairer', does: 'Mends cracked walls. Does not fight', note: 'Mends cracked walls. Does not fight.' },
    hero: { job: 'Hero', beats: 'Everyone in reach of each swing', loses: 'Nothing counters a hero' }
  };
  function kindNote(kind) {
    var k = KINDS[kind];
    if (k.hero) return k.power ? (k.power.type === 'heal' ? 'Hero. Heals everyone near him.' : k.power.type === 'bomb' ? 'Hero. Throws a long-range fireball.' : 'Hero. Hurts every enemy near him.') : 'Hero. Double the health.';
    if (k.cls === 'siege') return k.dmg >= 100 ? 'Heavy artillery. Cracks walls from far off.' : JOB.light.note;
    return (JOB[k.cls] || {}).note || '';
  }
  function hitWord(u) {
    var k = KINDS[u.kind];
    if (!k.dmg) return 'None';
    if (k.hero) return 'Crushing';
    if (k.cls === 'siege') return k.dmg >= 100 ? 'Crushing' : 'Heavy';
    var each = (k.dmg + (u.weapon ? TUNE.weaponDmg : 0)) / k.cd;
    return each < 7 ? 'Weak' : each < 14 ? 'Light' : 'Solid';
  }
  function reachWord(r) { return !r ? 'None' : r <= 1.2 ? 'Touch' : r <= 3 ? 'Short' : r <= 5 ? 'Medium' : r <= 8 ? 'Long' : 'Far'; }

  function optBtn(attrs, name, cost, time, note, ok, why, side, pic, extra, big) {
    var sd = state.sides[side], tm = TEAMS[sd.team], need = cost - Math.floor(sd.money);
    var later = !ok && /^Not enough/.test(why || '');        // short of money only: it can wait in line
    if (later) why = (need > 0 ? 'Need ' + need + ' more ' + tm.money + '. ' : '') + 'Click to line it up.';
    var body = '<span class="on1"><b>' + esc(name) + '</b><span class="cost">' + cost + ' ' + tm.money + (time ? ', ' + secs(time) : '') + '</span></span>' +
      (note ? '<span class="note">' + esc(note) + '</span>' : '') + (!ok && why ? '<span class="why">' + esc(why) + '</span>' : '') + (extra || '');
    return '<button type="button" class="opt' + (later ? ' later' : '') + (pic ? ' pic' + (big ? ' big' : '') : '') + '" ' + attrs + (ok || later ? '' : ' disabled') + '>' +
      (pic ? '<span class="ppic"><img src="' + pic + '" alt=""></span><span class="pbody">' + body + '</span>' : body) + '</button>';
  }
  function queueLine(q) {
    if (!q.length) return '';
    var done = 1 - Math.max(0, q[0].timer) / KINDS[q[0].kind].time;
    return '<div class="q">Training ' + esc(KINDS[q[0].kind].name) + (q.length > 1 ? ', and ' + (q.length - 1) + ' waiting' : '') + '<span class="bar"><i style="width:' + Math.round(done * 20) * 5 + '%"></i></span></div>';
  }
  function trainOpts(where, attrs, side) {
    return L.trainList(state, where).map(function (o) { return optBtn('data-act="train" ' + attrs + ' data-kind="' + o.kind + '"', o.name, o.cost, KINDS[o.kind].time, kindNote(o.kind), o.ok, o.why, side, unitIcon(teamOf(side), altOf(side), o.kind)); }).join('');
  }
  /* What this fort has lined up to buy at one place (a keep or a lot), each with a way to cancel it. */
  function lineHtml(side, match) {
    var list = state.sides[side].wishes || [], h = '';
    list.forEach(function (w, n) {
      if (!match(w)) return;
      h += '<button type="button" class="opt wish" data-act="unwish" data-side="' + side + '" data-n="' + n + '"><span class="on1"><b>' + esc(L.wishName(state, w)) + '</b><span class="cost">' + (n === 0 ? 'next in line' : 'number ' + (n + 1) + ' in line') + '</span></span><span class="note">Bought when the ' + TEAMS[teamOf(side)].money + ' come in. Click to cancel.</span></button>';
    });
    return h ? '<div class="q">In line</div>' + h : '';
  }
  function popHtml() {
    if (!pop || !state) return '';
    var h = '', side, tm;
    if (pop.type === 'order') {
      h += '<div class="ptitle">' + esc(pop.title) + '</div>';
      pop.choices.forEach(function (c, n) { h += '<button type="button" class="opt" data-act="choice" data-n="' + n + '"><span class="on1"><b>' + esc(c.label) + '</b></span>' + (c.note ? '<span class="note">' + esc(c.note) + '</span>' : '') + '</button>'; });
      return h;
    }
    if (!sel) return '';
    if (sel.kind === 'home') {
      side = sel.side; tm = TEAMS[teamOf(side)];
      h += '<div class="ptitle">' + esc(tm.home) + '</div>';
      h += trainOpts({ home: side }, 'data-home="' + side + '"', side) + queueLine(state.homes[side].queue);
      h += lineHtml(side, function (w) { return w.t === 'train' && w.home === side; });
    } else if (sel.kind === 'lot') {
      var lot = state.lots[sel.id], b = lot.building; side = lot.side; tm = TEAMS[teamOf(side)];
      if (!b) {
        var basic = KINDS[tm.basic].name, notes = { plot: 'Earns +' + (TUNE.incomeRate * TUNE.openShare) + ' a second while one of your ' + KINDS[tm.basic].name + 's tends it.', army: 'Trains the leader, bruiser, healer and repairer. Each one supports ' + TUNE.armyRoom + ' of them.', shop: 'Makes the artillery, ' + TUNE.shopRoom + ' engines each. Sells weapons and armor for your ' + basic + 's.', tower: 'Shoots what comes near, and trains your shooters, ' + TUNE.towerRoom + ' each. The ring shows its reach.' };
        h += '<div class="ptitle">Build here</div><div class="psub">' + (lot.inside ? 'Inside the walls: safe until a wall falls.' : 'Outside the walls: anyone can attack it.') + '</div>';
        L.buildOptions(state, lot.id).forEach(function (o) { h += optBtn('data-act="build" data-lot="' + lot.id + '" data-type="' + o.type + '"', o.name, o.cost, o.type === 'tower' ? TUNE.towerBuildTime : o.type === 'plot' ? TUNE.plotBuildTime : TUNE.armyBuildTime, notes[o.type], o.ok, o.why, side, buildingIcon(teamOf(side), altOf(side), o.type), makesHtml(side, o.type), true); });
        h += lineHtml(side, function (w) { return w.lot === lot.id; });
      } else {
        h += '<div class="ptitle">' + esc(bName(tm, b.type)) + '</div>';
        if (!b.done) h += '<div class="q">Being built<span class="bar"><i style="width:' + Math.round(b.progress * 20) * 5 + '%"></i></span></div>';
        else if (b.type === 'plot') {
          var pt = L.tenderOf(state, side, 'lot' + lot.id), per = TUNE.incomeRate * TUNE.openShare, hand = KINDS[tm.basic].name;
          h += '<div class="psub">' + (pt ? (pt.hstate === 1 ? 'A ' + hand + ' is tending it: +' + per + ' a second.' : 'A ' + hand + ' is on the way.') : 'Nobody is tending it, so it earns nothing.') + '</div>';
          if (!pt) { var free = state.units.some(function (u) { return u.side === side && u.kind === tm.basic && u.hp > 0 && !u.haul && !u.charge; }); h += '<button type="button" class="opt" data-act="tendlot" data-lot="' + lot.id + '"' + (free ? '' : ' disabled') + '><span class="on1"><b>Send a ' + hand + '</b></span><span class="note">The nearest one with nothing to tend walks over.</span>' + (free ? '' : '<span class="why">No ' + hand + ' is free</span>') + '</button>'; }
        } else {
          var hr = L.houseRoom(state, side, b.type);
          h += '<div class="psub">Room: ' + hr.have + ' of ' + hr.room + ' used. Each ' + esc(bName(tm, b.type)) + ' adds ' + TUNE[b.type === 'tower' ? 'towerRoom' : b.type === 'shop' ? 'shopRoom' : 'armyRoom'] + '.</div>';
          h += trainOpts({ lot: lot.id }, 'data-lot="' + lot.id + '"', side);
          if (b.type === 'shop') L.equipOptions(state, lot.id).forEach(function (o) {
            h += optBtn('data-act="equip" data-lot="' + lot.id + '" data-what="' + o.what + '"', o.name, o.cost, 0, o.what === 'weapon' ? 'Three random ' + KINDS[tm.basic].name + 's hit harder.' : 'Three random ' + KINDS[tm.basic].name + 's get more health.', o.ok, o.why, side, unitIcon(teamOf(side), altOf(side), teamOf(side) === 'good' ? 'knight' : 'graveknight', o.what));
          });
          h += queueLine(b.queue);
          h += lineHtml(side, function (w) { return w.lot === lot.id; });
        }
        h += '<button type="button" class="opt minor" data-act="tear" data-lot="' + lot.id + '">Tear down</button>';
      }
    }
    return h;
  }
  /* Where a spot on the map is inside the stage, so a menu or card can sit beside it. */
  function placeBy(el, x0, x1, y) {
    var r = canvas.getBoundingClientRect(), st = canvas.parentNode.getBoundingClientRect(), k = r.width / W;
    var right = r.left - st.left + x1 * k, left = r.left - st.left + x0 * k, top = r.top - st.top + y * k, w = el.offsetWidth, hh = el.offsetHeight;
    var X = right + 8; if (X + w > st.width - 4) X = left - 8 - w; if (X < 4) X = 4;
    el.style.left = Math.round(X) + 'px'; el.style.top = Math.round(Math.max(4, Math.min(top, st.height - hh - 4))) + 'px';
  }
  function drawPop() {
    if (pop && pop.type === 'sel' && !(sel && sel.kind === pop.kind && (sel.kind === 'home' ? sel.side : sel.id) === pop.id && mine(selSide()))) pop = null;
    if (pop && state.winner !== null) pop = null;
    var h = popHtml();
    if (!h) { pop = null; popTower = false; }
    if (h !== lastPop) { popEl.innerHTML = h; lastPop = h; popEl.classList.toggle('hidden', !h); }
    if (!h) return;
    if (pop.type === 'order') placeBy(popEl, pop.x, pop.x, pop.y);
    else { var rc = sel.kind === 'home' ? state.homes[sel.side].rect : state.lots[sel.id].rect; placeBy(popEl, rc.x * CELL, (rc.x + rc.w) * CELL, rc.y * CELL - 8); }
  }
  function openPop() { pop = sel && (sel.kind === 'home' || sel.kind === 'lot') && mine(selSide()) ? { type: 'sel', kind: sel.kind, id: sel.kind === 'home' ? sel.side : sel.id } : null; }
  /* A tower's reach: on a tower you have selected, and on an empty lot while its menu is open. */
  function drawTowerReach() {
    if (!sel || sel.kind !== 'lot') return;
    var lot = state.lots[sel.id], b = lot.building, strong = !!b || popTower;
    if (b ? b.type !== 'tower' : !(pop && pop.type === 'sel')) return;
    var cx = (lot.rect.x + 1.5) * CELL, cy = (lot.rect.y + 1.5) * CELL;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = '#bfe9ff'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -clock * 10;
    ctx.globalAlpha = strong ? 0.1 : 0.04; ctx.beginPath(); ctx.arc(cx, cy, TUNE.towerRange * CELL, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = strong ? 0.85 : 0.4; ctx.stroke(); ctx.setLineDash([]);
    if (!b) { ctx.globalAlpha = strong ? 1 : 0.6; ctx.font = 'bold 12px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillText("A tower's reach", cx, cy - TUNE.towerRange * CELL + 16 < 12 ? cy + TUNE.towerRange * CELL - 8 : cy - TUNE.towerRange * CELL + 16); }
    ctx.restore();
  }
  popEl.addEventListener('mouseover', function (e) { var b = e.target.closest ? e.target.closest('button') : null; popTower = !!b && b.getAttribute('data-type') === 'tower'; });
  popEl.addEventListener('mouseleave', function () { popTower = false; });
  popEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  popEl.addEventListener('pointerdown', function (e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b || b.disabled || !state || !pop) return;
    if (b.getAttribute('data-act') === 'choice') { var c = pop.choices[+b.getAttribute('data-n')]; pop = null; if (c) c.run(); return; }
    if (!mine(selSide())) return;
    doAct(b);
    if (b.getAttribute('data-act') === 'build' || b.getAttribute('data-act') === 'tear') pop = null;
    lastPop = null; drawPop();
  });

  /* ---------- the card for the unit under the mouse ---------- */
  function tipHtml(u) {
    var k = KINDS[u.kind], j = (k.light ? JOB.light : JOB[k.cls]) || { job: '' }, h = '';
    function row(a, b) { return '<div class="row"><span>' + a + '</span><span>' + esc(b) + '</span></div>'; }
    h += '<div class="tname">' + esc(k.name) + '</div><div class="tjob">' + esc(k.cls === 'siege' ? (k.dmg >= 100 ? 'Heavy artillery' : 'Light artillery') : k.cls === 'swarm' && !k.cost ? 'Turned horde' : j.job) + ', ' + esc(whoIs(u.side) === 'You' ? 'yours' : brains[0] || brains[1] ? "the enemy's" : FORT_NAME[u.side].toLowerCase()) + '</div>';
    h += row('Health', Math.ceil(u.hp) + ' of ' + u.maxHp) + '<div class="bar"><i style="width:' + Math.round(100 * u.hp / u.maxHp) + '%"></i></div>';
    if (k.dmg) h += row('Hit', hitWord(u)) + row('Reach', reachWord(k.range));
    if (u.haul) h += '<div class="does">Tending a plot. Does not fight while at it.</div>';
    else if (k.power) h += '<div class="does">' + (k.power.type === 'heal' ? 'Heals everyone near him.' : k.power.type === 'bomb' ? 'Throws a fireball a long way.' : 'Hurts every enemy near him.') + '</div>';
    if (j.does) h += '<div class="does">' + esc(j.does) + '.</div>';
    if (j.even) h += '<div class="does">' + esc(j.even) + '.</div>';
    if (j.beats) h += row('Beats', j.beats) + row('Loses to', j.loses);
    if (dayLine(u.kind)) h += '<div class="does">' + dayLine(u.kind) + '</div>';
    if (u.boost) h += '<div class="does fired">Fired up by the ' + (teamOf(u.side) === 'good' ? 'Village Idiot' : 'Necromancer') + ': hits ' + TUNE.leaderHit + ' times as hard.</div>';
    if (u.armor) h += '<div class="does">Armor and shield: arrows and knives barely scratch it. Tanks, Cyclops and healers crush it.</div>';
    if (u.sick) h += '<div class="does sick">Sick: losing health. Any healing cures it.</div>';
    else if (L.UNDEAD[u.kind]) h += '<div class="does">Already dead: cannot catch the plague.</div>';
    if (u.weapon || u.armor) h += '<div class="does">Carries ' + (u.weapon && u.armor ? 'a weapon and armor' : u.weapon ? 'a weapon' : 'armor') + '.</div>';
    return h;
  }
  function drawTip(real) {
    var hv = !mouse.down && state.winner === null ? hoverThing() : null, u = hv && hv.kind === 'unit' ? L.unitById(state, hv.id) : null;
    if (!u) { rest.id = null; rest.t = 0; }
    else if (rest.id !== u.id) { rest.id = u.id; rest.t = 0; }
    else rest.t += real;
    var h = u && rest.t >= 0.3 ? tipHtml(u) : '';
    if (h !== lastTip) { tipEl.innerHTML = h; lastTip = h; tipEl.classList.toggle('hidden', !h); }
    if (h) { var bx = unitBox(u); placeBy(tipEl, bx.x - 2, bx.x + bx.w + 2, bx.y - 30); }
  }

  /* ---------- news for the forts you run ---------- */
  function beep(tone) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var t0 = audio.currentTime, notes = tone === 'good' ? [660, 880] : tone === 'pirate' ? [220, 196, 165] : tone === 'night' ? [392, 330, 262] : tone === 'day' ? [262, 330, 392] : tone === 'thud' ? [130, 98] : tone === 'boom' ? [110, 82, 65] : tone === 'squeak' ? [1320, 1760] : tone === 'vs' ? [196, 262, 392, 523] : tone === 'thunder' ? [62, 55, 49, 44] : tone === 'plague' ? [330, 311, 294, 277] : [330, 262];
      notes.forEach(function (f, n) {
        var o = audio.createOscillator(), g = audio.createGain(), at = t0 + n * 0.14;
        o.type = 'square'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.04, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
        o.connect(g); g.connect(audio.destination); o.start(at); o.stop(at + 0.15);
      });
    } catch (err) { /* no sound on this browser: the words still show */ }
  }
  btnSound.addEventListener('click', function () { soundOn = !soundOn; btnSound.textContent = soundOn ? 'Sound on' : 'Sound off'; if (soundOn) beep('good'); });
  /* text finishes the sentence "Your ...". With both forts yours, it names the fort instead. */
  function alertMe(side, text, x, y, tone) {
    if (!mine(side)) return;
    alerts.push({ text: (!brains[0] && !brains[1] ? FORT_NAME[side] + ': ' : 'Your ') + text, age: 0, color: tone === 'good' ? '#9fd08a' : '#ff9a7a' });
    if (alerts.length > 5) alerts.shift();
    if (x !== undefined) pings.push({ x: x * CELL, y: y * CELL, age: 0, red: tone !== 'good', big: true });
    beep(tone);
  }
  /* Look for trouble since the last frame: something of yours losing health, a tender gone, a hero or a fireball ready. */
  function watchFor() {
    var t = state.time, i, seen = {};
    function hurt(key, hp, side, text, x, y, gone) {
      var w = watch[key];
      seen[key] = true;
      if (w && hp < w.hp - 0.01) {
        if (hp <= 0) { if (gone) alertMe(side, gone, x, y); }
        else if (t - w.at > 20) { alertMe(side, text, x, y); w.at = t; }
      }
      watch[key] = { hp: hp, at: w ? w.at : -99 };
    }
    for (i = 0; i < state.sections.length; i++) {
      var sec = state.sections[i], cells = MAP.sectionCells[i], mid = cells[cells.length >> 1];
      if (!sec.broken) hurt('s' + i, sec.hp, sec.side, WALL_NAME[sec.k] + ' is under attack', mid.x + 0.5, mid.y + 0.5);
    }
    for (i = 0; i < 2; i++) {
      var hr = state.homes[i].rect, tm = TEAMS[teamOf(i)];
      hurt('h' + i, state.homes[i].hp, i, tm.home.toLowerCase() + ' is under attack', hr.x + 1.5, hr.y + 1.5);
      [['garden', state.gardens[i]], ['field', state.fields[i]]].forEach(function (pl) {
        if (pl[1].exists) hurt(pl[0] + i, pl[1].hp, i, 'plot is being trampled', pl[1].rect.x + 1.5, pl[1].rect.y + 1.5, 'plot is ruined');
      });
      if (!watch['hero' + i] && t >= TUNE.heroAt && !state.sides[i].heroUsed) { watch['hero' + i] = { hp: 0, at: t }; alertMe(i, 'hero can be trained at the ' + tm.home.toLowerCase(), hr.x + 1.5, hr.y + 1.5, 'good'); }
      seen['hero' + i] = true;
    }
    for (i = 0; i < state.lots.length; i++) {
      var lot = state.lots[i], b = lot.building;
      if (b) { var ltm = TEAMS[teamOf(lot.side)]; hurt('l' + i, b.hp, lot.side, bName(ltm, b.type) + ' is under attack', lot.rect.x + 1.5, lot.rect.y + 1.5); }
    }
    var tend = {};
    state.units.forEach(function (u) {
      if (u.hp <= 0) return;
      if (u.haul) tend[u.id] = { side: u.side, x: u.x, y: u.y };
      if (KINDS[u.kind].power && KINDS[u.kind].power.type === 'bomb') {
        var key = 'b' + u.id, was = watch[key]; seen[key] = true;
        if (was && was.hp > 0 && u.inciteCd <= 0) alertMe(u.side, 'fireball is ready', u.x, u.y, 'good');
        watch[key] = { hp: u.inciteCd, at: t };
      }
    });
    if (watch.tend) Object.keys(watch.tend).forEach(function (id) { if (!tend[id] && !L.unitById(state, +id)) { var o = watch.tend[id]; alertMe(o.side, 'tender was killed', o.x, o.y); } });
    Object.keys(watch).forEach(function (k) { if (k !== 'tend' && !seen[k]) delete watch[k]; });
    watch.tend = tend;
  }

  /* ---------- the card at the end of a match ---------- */
  function newTally() { return { trained: {}, lost: {}, built: {}, razed: 0, walls: 0 }; }
  function countList(o) {
    var keys = Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }), n = 0;
    keys.forEach(function (k) { n += o[k]; });
    return n ? n + ' <span class="small">(' + keys.map(function (k) { return o[k] + ' ' + esc(k) + (o[k] > 1 && !/mob$|s$/.test(k) ? 's' : ''); }).join(', ') + ')</span>' : 'None';
  }
  function showOver() {
    var w = state.winner, names = brains[0] || brains[1] ? [whoIs(0), whoIs(1)] : FORT_NAME;
    var head = w < 0 ? 'A draw' : brains[0] || brains[1] ? (!brains[w] ? 'You win' : brains[w].remote ? 'Your friend wins' : 'The computer wins') : FORT_NAME[w] + ' wins';
    function cells(fn) { return '<td>' + fn(0) + '</td><td>' + fn(1) + '</td>'; }
    var h = '<h1>' + head + '</h1><p class="sub">' + (w < 0 ? '' : 'The ' + TEAMS[teamOf(1 - w)].home.toLowerCase() + ' of the ' + FORT_NAME[1 - w].toLowerCase() + ' fell at ' + mmss(state.time) + '.') + '</p>';
    h += '<table><tr><th></th><th>' + esc(names[0]) + ': ' + TEAMS[teamOf(0)].name + '</th><th>' + esc(names[1]) + ': ' + TEAMS[teamOf(1)].name + '</th></tr>';
    h += '<tr><td>Trained</td>' + cells(function (i) { return countList(tally[i].trained); }) + '</tr>';
    h += '<tr><td>Built</td>' + cells(function (i) { return countList(tally[i].built); }) + '</tr>';
    h += '<tr><td>Units lost</td>' + cells(function (i) { return countList(tally[i].lost); }) + '</tr>';
    h += '<tr><td>Buildings lost</td>' + cells(function (i) { return tally[i].razed || 'None'; }) + '</tr>';
    h += '<tr><td>Walls lost</td>' + cells(function (i) { return tally[i].walls ? tally[i].walls + ' of 4' : 'None'; }) + '</tr>';
    h += '<tr><td>Earned</td>' + cells(function (i) { return Math.round(state.sides[i].earned) + ' ' + TEAMS[teamOf(i)].money; }) + '</tr>';
    h += '<tr><td>Lost to pirates</td>' + cells(function (i) { return state.sides[i].plundered ? state.sides[i].plundered + ' ' + TEAMS[teamOf(i)].money : 'None'; }) + '</tr></table>';
    h += '<div class="btns"><button type="button" class="big" data-over="new">New match</button><button type="button" data-over="look">Look at the field</button></div>';
    overCard.innerHTML = h; overEl.classList.remove('hidden'); overShown = true;
  }
  overEl.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    overEl.classList.add('hidden');
    if (b.getAttribute('data-over') === 'new') { endLive(); setupEl.classList.remove('hidden'); }
  });

  function doAct(b) {
    var act = b.getAttribute('data-act');
    if (act === 'tendlot') {                                 // the nearest free hand goes to the plot you built
      var tl = state.lots[+b.getAttribute('data-lot')], tb = TEAMS[teamOf(tl.side)].basic, cx0 = tl.rect.x + 1.5, cy0 = tl.rect.y + 1.5, best = null, bd = 1e9;
      state.units.forEach(function (u) { if (u.side !== tl.side || u.kind !== tb || u.hp <= 0 || u.haul || u.charge) return; var d = Math.pow(u.x - cx0, 2) + Math.pow(u.y - cy0, 2); if (d < bd) { bd = d; best = u; } });
      if (best) cmd('order', [[best.id], 'lot' + tl.id, null, null, cx0, cy0, false]);
      return;
    }
    if (act === 'unwish') { cmd('unwish', [+b.getAttribute('data-side'), +b.getAttribute('data-n')]); return; }
    if (act === 'train') {
      var where = b.hasAttribute('data-home') ? { home: +b.getAttribute('data-home') } : { lot: +b.getAttribute('data-lot') };
      cmd('train', [where, b.getAttribute('data-kind')]);
    }
    else if (act === 'build') cmd('build', [+b.getAttribute('data-lot'), b.getAttribute('data-type')]);
    else if (act === 'tear') cmd('tear', [+b.getAttribute('data-lot')]);
    else if (act === 'aim' && sel && sel.kind === 'units') { var ah = null; state.units.forEach(function (u) { if (sel.ids.indexOf(u.id) >= 0 && L.bombReady(state, u)) ah = u; }); aiming = ah ? ah.id : null; }
    else if (act === 'stance' && sel && sel.kind === 'units') { guardPick = false; cmd('stance', [sel.ids.slice(), b.getAttribute('data-st')]); }
    else if (act === 'guardpick' && sel && sel.kind === 'units') guardPick = !guardPick;
    else if (act === 'retreat' && sel && sel.kind === 'units') { guardPick = false; cmd('retreat', [sel.ids.slice()]); }
    else if (act === 'equip') cmd('equip', [+b.getAttribute('data-lot'), b.getAttribute('data-what')]);
    else if (act === 'incite' && sel && sel.kind === 'units') sel.ids.forEach(function (id) { cmd('incite', [id]); });
    else if (act === 'power' && sel && sel.kind === 'units') sel.ids.forEach(function (id) { cmd('power', [id]); });
    else if (act === 'haul' && sel && sel.kind === 'units') cmd('haul', [sel.ids.slice()]);
  }
  panel.addEventListener('pointerdown', function (e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b || b.disabled || !state) return;
    if (selSide() >= 0 && brains[selSide()]) return;
    doAct(b);
    drawPanel();
  });

  hudEls.forEach(function (el) {
    el.addEventListener('pointerdown', function (e) {
      var b = e.target.closest ? e.target.closest('button.buy') : null;
      if (!b || b.disabled || !state) return;
      if (b.hasAttribute('data-idle')) { var il = idleOf(+b.getAttribute('data-idle')); if (il.length) { sel = { kind: 'units', ids: il.map(function (u) { return u.id; }) }; pop = null; } return; }
      var side = +b.getAttribute('data-buy');
      if (!brains[side]) cmd('train', [{ home: side }, L.trainList(state, { home: side })[0].kind]);
    });
  });

  /* ---------- mouse and keys ---------- */
  function toCanvas(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }

  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  canvas.addEventListener('mouseenter', function () { mouse.inside = true; });
  canvas.addEventListener('mouseleave', function () { mouse.inside = false; });

  canvas.addEventListener('mousedown', function (e) {
    if (!state) return;
    var p = toCanvas(e); mouse.x = p.x; mouse.y = p.y;
    if (e.button === 0) { mouse.down = true; mouse.sx = p.x; mouse.sy = p.y; mouse.drag = false; if (pop && pop.type === 'order') pop = null; }
    else if (e.button === 2) { e.preventDefault(); if (pop && pop.type === 'order') pop = null; if (aiming !== null) aiming = null; else order(p.x, p.y, e.shiftKey); }
  });

  window.addEventListener('mousemove', function (e) {
    var p = toCanvas(e); mouse.x = p.x; mouse.y = p.y;
    if (mouse.down && !mouse.drag && (Math.abs(p.x - mouse.sx) > 6 || Math.abs(p.y - mouse.sy) > 6)) mouse.drag = true;
  });

  window.addEventListener('mouseup', function (e) {
    if (e.button !== 0 || !mouse.down || !state) return;
    mouse.down = false;
    if (guardPick && !mouse.drag) {                        // the click that picks who to guard
      var gh = hoverThing(), gw = gh && gh.kind === 'unit' ? L.unitById(state, gh.id) : null, g0 = sel && sel.kind === 'units' ? L.unitById(state, sel.ids[0]) : null;
      guardPick = false;
      if (gw && g0 && gw.side === g0.side) cmd('guard', [sel.ids.filter(function (id) { return id !== gw.id; }), gw.id]);
      else say(mouse.x / CELL, mouse.y / CELL, 'Pick one of your own', '#ff7a4a', 1.2);
      return;
    }
    if (aiming !== null && !mouse.drag) {                  // the click that throws the fireball
      var thrower = null; state.units.forEach(function (u) { if (u.id === aiming) thrower = u; });
      if (thrower) {
        var bx = mouse.x / CELL, by = mouse.y / CELL;
        if (Math.sqrt(Math.pow(bx - thrower.x, 2) + Math.pow(by - thrower.y, 2)) > TUNE.bombRange) { say(bx, by, 'Too far', '#ff7a4a', 1.2); return; }
        cmd('bomb', [aiming, bx, by]);
      }
      aiming = null;
      return;
    }
    if (mouse.drag) {
      var x0 = Math.min(mouse.sx, mouse.x), x1 = Math.max(mouse.sx, mouse.x), y0 = Math.min(mouse.sy, mouse.y), y1 = Math.max(mouse.sy, mouse.y);
      var got = state.units.filter(function (u) { var X = u.x * CELL, Y = u.y * CELL - 8; return X >= x0 && X <= x1 && Y >= y0 && Y <= y1; });
      if (got.some(function (u) { return u.cls !== 'worker'; })) got = got.filter(function (u) { return u.cls !== 'worker'; });   // fighters first
      if (got.some(function (u) { return !brains[u.side]; })) got = got.filter(function (u) { return !brains[u.side]; });        // your own first
      if (got.length) { var s0 = got[0].side; got = got.filter(function (u) { return u.side === s0; }); }                         // one fort at a time
      sel = got.length ? { kind: 'units', ids: got.map(function (u) { return u.id; }) } : null;
      mouse.drag = false;
      return;
    }
    var h = hoverThing();
    if (!h) sel = null;
    else if (h.kind === 'unit') {
      var first = sel && sel.kind === 'units' ? L.unitById(state, sel.ids[0]) : null, me = L.unitById(state, h.id);
      if (e.shiftKey && first && me && first.side === me.side) { if (sel.ids.indexOf(h.id) < 0) sel.ids.push(h.id); }
      else sel = { kind: 'units', ids: [h.id] };
    } else { sel = h; openPop(); }
  });
  /* Double-click one of your units to take every one of that kind. Tenders and the charging horde stay out unless you clicked one. */
  canvas.addEventListener('dblclick', function (e) {
    if (!state) return;
    var p = toCanvas(e), h = thingAt(p.x, p.y), u = h && h.kind === 'unit' ? L.unitById(state, h.id) : null;
    if (!u || brains[u.side]) return;
    sel = { kind: 'units', ids: state.units.filter(function (o) { return o.side === u.side && o.kind === u.kind && o.hp > 0 && !o.haul === !u.haul && !o.charge === !u.charge; }).map(function (o) { return o.id; }) };
  });

  function order(mx, my, run) {
    if (!sel || sel.kind !== 'units' || !sel.ids.length) return;
    var first = L.unitById(state, sel.ids[0]);
    if (!first) return;
    if (brains[first.side]) return;                      // no ordering the computer's units about
    var side = first.side, cx = mx / CELL, cy = my / CELL, h = thingAt(mx, my), ref = null, tend = null, mend = null;
    if (h) {
      if (h.kind === 'unit') { var tgt = L.unitById(state, h.id); if (tgt && tgt.side !== side) ref = { k: 'unit', id: h.id }; }
      else if (h.kind === 'home' && h.side !== side) ref = { k: 'home', id: h.side };
      else if (h.kind === 'lot' && state.lots[h.id].building && state.lots[h.id].side !== side) ref = { k: 'lot', id: h.id };
      else if (h.kind === 'lot' && L.builtPlot(state, h.id, side)) tend = 'lot' + h.id;
      else if (h.kind === 'grave') tend = 'open' + h.id;
      else if (h.kind === 'garden') { if (h.side !== side) ref = { k: 'garden', id: h.side }; else tend = 'garden'; }
      else if (h.kind === 'field') { if (h.side !== side) ref = { k: 'field', id: h.side }; else tend = 'field'; }
      else if (h.kind === 'wall') {
        if (state.sections[h.id].side !== side) ref = { k: 'wall', id: h.id };
        else mend = h.id;
      }
    }
    var ids = sel.ids.slice(), us = ids.map(function (id) { return L.unitById(state, id); }).filter(Boolean);
    function go(who, plot) { cmd('order', [who, plot, mend, ref, cx, cy, !!run]); pings.push({ x: mx, y: my, age: 0, red: !!ref }); }
    var usual = function () { go(ids, tend); };
    /* One of your own, not in the group: guard it. */
    if (h && h.kind === 'unit' && !ref && ids.indexOf(h.id) < 0) {
      var ward = L.unitById(state, h.id), guards = us.filter(function (u) { return !u.charge && !u.haul && u.cls !== 'fixer'; });
      if (ward && ward.side === side && !ward.charge && guards.length) {
        cmd('guard', [guards.map(function (u) { return u.id; }), ward.id]);
        say(ward.x, ward.y, 'Guarding the ' + KINDS[ward.kind].name, '#6ab0ff', 1.4); pings.push({ x: mx, y: my, age: 0 });
        return;
      }
    }
    /* Only ask when there is a real choice to make. */
    var choices = [], title = '', burst = null;
    var thrower = us.filter(function (u) { return L.bombReady(state, u); })[0];
    if (thrower && Math.sqrt(Math.pow(cx - thrower.x, 2) + Math.pow(cy - thrower.y, 2)) <= TUNE.bombRange) {
      title = 'The ' + KINDS[thrower.kind].name + "'s fireball is ready"; burst = { x: cx, y: cy };
      choices.push({ label: 'Throw the fireball here', note: 'It bursts on every enemy unit and building in the circle.', run: function () { cmd('bomb', [thrower.id, cx, cy]); } });
      choices.push({ label: ref ? 'Attack, and keep the fireball' : 'March here, and keep the fireball', run: usual });
    } else if (tend) {
      var basic = TEAMS[teamOf(side)].basic, hands = us.filter(function (u) { return u.kind === basic && !u.charge; }), rest0 = us.filter(function (u) { return !(u.kind === basic) && !u.charge; });
      var oi = tend.indexOf('open') === 0 ? +tend.slice(4) : -1, taken = oi >= 0 ? L.openTender(state, oi) : L.tenderOf(state, side, tend);
      if (hands.length && !taken && (rest0.length || hands.length > 1)) {
        var one = KINDS[basic].name, spare = hands.filter(function (u) { return !u.haul; })[0] || hands[0];
        title = 'Who tends this plot?';
        choices.push({ label: 'Send one ' + one, note: 'One goes to tend it. Everyone else stays where they are.', run: function () { go([spare.id], tend); } });
        choices.push({ label: 'One tends, the rest go along', note: 'A tender does not fight, so this sends him with a guard.', run: usual });
        choices.push({ label: 'March here, nobody tends', run: function () { go(ids, null); } });
      }
    }
    if (choices.length) pop = { type: 'order', x: mx, y: my, title: title, choices: choices, burst: burst };
    else usual();
  }

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (pop) pop = null; else sel = null; }
    else if (e.key === ' ') { e.preventDefault(); togglePause(); }
  });

  function togglePause() { if (live) return; paused = !paused; btnPause.textContent = paused ? 'Resume' : 'Pause'; }
  btnPause.addEventListener('click', togglePause);
  btnSpeed.addEventListener('click', function () { if (live) return; speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; btnSpeed.textContent = 'Speed x' + speed; });
  document.getElementById('btnNew').addEventListener('click', function () { endLive(); setupEl.classList.remove('hidden'); });

  /* ---------- starting a match ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('.team'), function (b) {
    b.addEventListener('click', function () {
      var side = +b.getAttribute('data-side');
      pick[side] = b.getAttribute('data-team');
      Array.prototype.forEach.call(document.querySelectorAll('.team[data-side="' + side + '"]'), function (o) { o.classList.toggle('on', o === b); });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.who'), function (b) {
    b.addEventListener('click', function () {
      cpu[1] = b.getAttribute('data-who') === 'cpu';
      Array.prototype.forEach.call(document.querySelectorAll('.who'), function (o) { o.classList.toggle('on', o === b); });
    });
  });

  function refreshHeroes() {
    Array.prototype.forEach.call(document.querySelectorAll('.hero'), function (o) {
      var side = +o.getAttribute('data-side'), n = +o.getAttribute('data-n'), kind = TEAMS[pick[side]].heroes[n], k = KINDS[kind];
      o.textContent = k.name;
      o.title = k.power ? (k.power.type === 'heal' ? 'Half the health. Heals everyone near him.' : k.power.type === 'bomb' ? 'Half the health. A long-range fireball that takes 2 minutes to charge.' : 'Half the health. Hurts every enemy near him.') : 'Double the health. No special move.';
      o.classList.toggle('on', heroPick[side] === n);
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.hero'), function (b) {
    b.addEventListener('click', function () { heroPick[+b.getAttribute('data-side')] = +b.getAttribute('data-n'); refreshHeroes(); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.team'), function (b) { b.addEventListener('click', refreshHeroes); });
  Array.prototype.forEach.call(document.querySelectorAll('.pir'), function (b) {
    b.addEventListener('click', function () {
      pirateMode = b.getAttribute('data-p');
      Array.prototype.forEach.call(document.querySelectorAll('.pir'), function (o) { o.classList.toggle('on', o === b); });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.cr'), function (b) {
    b.addEventListener('click', function () {
      creaturesOn = b.getAttribute('data-c') === 'on';
      Array.prototype.forEach.call(document.querySelectorAll('.cr'), function (o) { o.classList.toggle('on', o === b); });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.dn'), function (b) {
    b.addEventListener('click', function () {
      dayNightOn = b.getAttribute('data-d') === 'on';
      Array.prototype.forEach.call(document.querySelectorAll('.dn'), function (o) { o.classList.toggle('on', o === b); });
    });
  });
  refreshHeroes();

  function start(opts) {
    state = L.newGame(pick[0], pick[1], opts && opts.heroes ? opts : {
      heroes: [TEAMS[pick[0]].heroes[heroPick[0]], TEAMS[pick[1]].heroes[heroPick[1]]],
      pirates: pirateMode, dayNight: dayNightOn, creatures: creaturesOn, seed: 1 + Math.floor(Math.random() * 1e9) });
    wasNight = false;
    banner = null; aiming = null; guardPick = false;
    pop = null; alerts = []; watch = {}; tally = [newTally(), newTally()]; overShown = false; overEl.classList.add('hidden');
    brains = [null, cpu[1] ? AI.newBrain(1) : null];
    ground = makeGround();
    sel = null; floaters = []; pings = []; fx = []; decals = []; lastPanel = ''; lastHud = ['', ''];
    paused = false; btnPause.textContent = 'Pause';
    setupEl.classList.add('hidden');
  }
  document.getElementById('btnStart').addEventListener('click', function () { endLive(); start(); faceOff(false); });

  /* ---------- the title screen and the face-off ---------- */
  var titleMenu = document.getElementById('titleMenu');
  function faceOff(isLive) {
    if (!IN || !state) return;
    var sides = [0, 1].map(function (k) {
      var hero = state.sides[k].hero || (state.heroes && state.heroes[k]) || TEAMS[teamOf(k)].hero;
      return { team: teamOf(k), alt: altOf(k), hero: hero, heroName: KINDS[hero].name, teamName: TEAMS[teamOf(k)].name, who: whoIs(k) };
    });
    intro = IN.versus(ART, sides, { live: isLive });
    document.body.classList.add('intro');
  }
  function showTitle() {
    if (!IN) return;
    endLive(); state = null; sel = null; pop = null;
    setupEl.classList.add('hidden'); overEl.classList.add('hidden'); titleMenu.classList.add('hidden');
    intro = IN.title(ART, { menu: function () { titleMenu.classList.remove('hidden'); } });
    document.body.classList.add('intro');
  }
  function leaveTitle(where) {
    intro = null; titleMenu.classList.add('hidden'); document.body.classList.remove('intro');
    setupEl.classList.remove('hidden');
    var how = setupEl.querySelector('.howto');
    if (how) how.open = where === 'how';
    var to = where === 'friend' ? setupEl.querySelector('.friend') : where === 'how' ? how : null;
    var card = setupEl.querySelector('.card');
    if (to) setTimeout(function () { to.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 30); else if (card) card.scrollTop = 0;
  }
  document.getElementById('tPlay').addEventListener('click', function () { leaveTitle('play'); });
  document.getElementById('tFriend').addEventListener('click', function () { leaveTitle('friend'); });
  document.getElementById('tHow').addEventListener('click', function () { leaveTitle('how'); });
  document.getElementById('btnTitle').addEventListener('click', showTitle);
  /* While the title or face-off runs, a click or key moves it along and never reaches the game. */
  document.addEventListener('pointerdown', function () { gestured = true; }, true);
  document.getElementById('stage').addEventListener('mousedown', function (e) {
    if (!intro || e.target !== canvas) return;
    e.stopPropagation(); e.preventDefault(); intro.click();
  }, true);
  window.addEventListener('keydown', function (e) {
    if (!intro) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); intro.click(); }
  }, true);

  /* ---------- playing a friend on another computer ---------- */
  var netTeam = 'good', netHero = 0;
  var netEl = { status: document.getElementById('netStatus'), go: document.getElementById('btnGo'), code: document.getElementById('joinCode'), form: document.getElementById('netForm'), off: document.getElementById('netOff') };
  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }
  function refreshNet() {
    each('.nteam', function (o) { o.classList.toggle('on', o.getAttribute('data-team') === netTeam); });
    each('.nhero', function (o) { var n = +o.getAttribute('data-n'); o.textContent = KINDS[TEAMS[netTeam].heroes[n]].name; o.classList.toggle('on', n === netHero); });
  }
  function netSay(text) { netEl.status.textContent = text; }
  function hello() { return { t: 'hi', role: lobby.role, team: netTeam, hero: TEAMS[netTeam].heroes[netHero] }; }
  function endLive() {
    if (lobby) { clearInterval(lobby.timer); if (lobby.room) lobby.room.close(); lobby = null; }
    if (live) { live.room.close(); live = null; }
    btnPause.disabled = false; btnSpeed.disabled = false;
    netEl.go.classList.add('hidden');
  }
  function describe(p) { return TEAMS[p.team].name + ' with the ' + KINDS[p.hero].name; }
  function openLobby(role, code) {
    endLive();
    lobby = { role: role, code: code, peer: null, room: null, timer: null, going: null };
    netSay('Connecting...');
    lobby.room = NET.open(code, {
      open: function () {
        if (!lobby) return;
        if (role === 'host') netSay('Your code is ' + code + '. Give it to your friend, or send them this link: ' + location.origin + location.pathname + '?join=' + code + (NET.local ? '&net=local' : '') + '  Waiting for them to join...');
        else netSay('Looking for the match ' + code + '...');
        lobby.timer = setInterval(function () { if (lobby) lobby.room.send(lobby.going || hello()); }, 700);
        lobby.room.send(hello());
      },
      fail: function (why) { netSay(why === 'off' ? 'Playing a friend only works on motley52.com.' : 'Could not connect. Check your internet and try again.'); },
      msg: function (m) {
        if (live) { live.ses.onMsg(m); return; }
        if (!lobby || !m) return;
        if (m.t === 'hi' && m.role !== lobby.role && TEAMS[m.team] && TEAMS[m.team].heroes.indexOf(m.hero) >= 0) {
          lobby.peer = m;
          if (lobby.role === 'host') { netSay('Your friend has joined as ' + describe(m) + '. You are the left fort.'); netEl.go.classList.remove('hidden'); }
          else netSay('Connected. The host is ' + describe(m) + '. You are the right fort. Waiting for the host to start...');
        } else if (m.t === 'go' && lobby.role === 'guest' && m.cfg) beginLive(m.cfg);
        else if (m.t === 't' && lobby.role === 'host' && lobby.going) { beginLiveHost(); live.ses.onMsg(m); }
      }
    });
  }
  /* The host presses Start: tell the guest, and keep telling them until their first turn arrives. */
  netEl.go.addEventListener('click', function () {
    if (!lobby || lobby.role !== 'host' || !lobby.peer) return;
    var cfg = { teams: [netTeam, lobby.peer.team], heroes: [TEAMS[netTeam].heroes[netHero], lobby.peer.hero], pirates: pirateMode, dayNight: dayNightOn, creatures: creaturesOn, seed: 1 + Math.floor(Math.random() * 1e9) };
    lobby.going = { t: 'go', cfg: cfg };
    lobby.room.send(lobby.going);
    netSay('Starting...');
    beginLive(cfg);
  });
  function beginLiveHost() { /* the guest has started: stop repeating the start message */ if (lobby) { clearInterval(lobby.timer); lobby.going = null; } }
  function beginLive(cfg) {
    if (live || !lobby) return;
    var role = lobby.role, room = lobby.room;
    pick = cfg.teams.slice();
    start({ heroes: cfg.heroes, pirates: cfg.pirates, dayNight: !!cfg.dayNight, creatures: !!cfg.creatures, seed: cfg.seed });
    brains = role === 'host' ? [null, REMOTE] : [REMOTE, null];
    speed = 1; btnSpeed.textContent = 'Speed x1'; btnPause.disabled = true; btnSpeed.disabled = true;
    live = { role: role, room: room, ses: NET.session({ role: role, L: L, send: function (m) { room.send(m); }, state: function () { return state; }, setState: function (s) { state = s; sel = null; } }) };
    faceOff(true);
    if (role === 'guest') { clearInterval(lobby.timer); lobby = null; }
    else { var lb = lobby; lobby = null; clearInterval(lb.timer); lb.timer = setInterval(function () { if (live && lb.going && live.ses.lastHeard > 0.5 && live.ses.turn < 4) room.send(lb.going); else clearInterval(lb.timer); }, 700); }
  }
  each('.nteam', function (b) { b.addEventListener('click', function () { netTeam = b.getAttribute('data-team'); refreshNet(); }); });
  each('.nhero', function (b) { b.addEventListener('click', function () { netHero = +b.getAttribute('data-n'); refreshNet(); }); });
  document.getElementById('btnHost').addEventListener('click', function () { openLobby('host', NET.newCode()); });
  document.getElementById('btnJoin').addEventListener('click', function () {
    var code = netEl.code.value.toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length !== 4) { netSay('Type the four-letter code your friend gave you.'); return; }
    openLobby('guest', code);
  });
  refreshNet();
  if (!NET || !NET.available()) { netEl.form.classList.add('hidden'); netEl.off.classList.remove('hidden'); }
  else { var jm = /[?&]join=([A-Za-z]{4})/.exec(location.search); if (jm) { netEl.code.value = jm[1].toUpperCase(); netSay('Pick your team and hero, then press Join.'); } }
  if (!/[?&](join|notitle)=/.test(location.search)) showTitle();
  document.getElementById('btnAnyway').addEventListener('click', function () { smallEl.classList.add('hidden'); });
  if (window.innerWidth < 900 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches)) smallEl.classList.remove('hidden');

  /* ---------- the loop ---------- */
  function say(x, y, text, color, life) { floaters.push({ x: x * CELL, y: y * CELL - 26, text: text, color: color || '#ffd76a', age: 0, life: life || 1.2 }); }
  function effect(type, x, y, life, size) { fx.push({ type: type, x: x, y: y, age: 0, life: life, size: size || 1, seed: (x * 13 + y * 7) % 6 }); }

  function drain() {
    for (var i = 0; i < state.events.length; i++) {
      var ev = state.events[i], k;
      if (ev.type === 'deposit') { var hr = state.homes[ev.side].rect; say(hr.x + 1.5, hr.y - 0.2, '+' + ev.amount, teamOf(ev.side) === 'good' ? '#ffd76a' : '#efeadc'); }
      else if (ev.type === 'hit') effect('spark', ev.x, ev.y, 0.18);
      else if (ev.type === 'land') { if (ev.kind === 'tomato') effect('splat', ev.x, ev.y, 0.6); else if (ev.kind === 'cannonball') effect('dust', ev.x, ev.y, 0.8, 2.4); else if (ev.kind === 'bomb') { fx.push({ type: 'reach', x: ev.x, y: ev.y, age: 0, life: 0.5, size: TUNE.bombRadius, color: '#ff8a3a', seed: 0 }); effect('splat', ev.x, ev.y, 0.7); effect('dust', ev.x, ev.y, 0.9, 2.6); flash = Math.max(flash, 0.15); } else if (ev.kind === 'beam' || ev.kind === 'laser' || ev.kind === 'spark' || ev.kind === 'ember') effect('spark', ev.x, ev.y, 0.2); else if (ev.kind !== 'arrow' && ev.kind !== 'knife') effect('dust', ev.x, ev.y, 0.4, ev.kind === 'boulder' ? 1.6 : 0.7); }
      else if (ev.type === 'death') { effect('puff', ev.x, ev.y, 0.5); decals.push({ x: ev.x, y: ev.y, age: 0 }); var dn = KINDS[ev.kind].name; tally[ev.side].lost[dn] = (tally[ev.side].lost[dn] || 0) + 1; }
      else if (ev.type === 'trained') { var tu = L.unitById(state, ev.id); if (tu) { var tn = KINDS[tu.kind].name; tally[ev.side].trained[tn] = (tally[ev.side].trained[tn] || 0) + 1; } }
      else if (ev.type === 'build') { var bl = state.lots[ev.lot], btm = TEAMS[teamOf(ev.side)]; if (bl && bl.building) { var bn = bName(btm, bl.building.type); tally[ev.side].built[bn] = (tally[ev.side].built[bn] || 0) + 1; } }
      else if (ev.type === 'destroyed') {
        effect('dust', ev.x, ev.y, 0.8, 2.2);
        if (ev.what === 'building' && ev.side !== undefined) { tally[ev.side].razed++; alertMe(ev.side, 'building was destroyed', ev.x, ev.y); }
        say(ev.x, ev.y, ev.what === 'grave' ? 'Graveyard destroyed' : ev.what === 'garden' || ev.what === 'field' ? 'A plot is ruined' : 'Destroyed', '#e0503a', 2);
        if (sel && ((sel.kind === 'grave' && ev.what === 'grave') || (sel.kind === 'garden' && ev.what === 'garden'))) lastPanel = '';
      }
      else if (ev.type === 'incite') { effect('ring', ev.x, ev.y, 0.5); say(ev.x, ev.y - 0.6, ev.kind === 'necromancer' ? 'Rise!' : 'Incite the mob!', ev.kind === 'necromancer' ? '#7dff6a' : '#ffd76a', 1.8); }
      else if (ev.type === 'power') {
        fx.push({ type: 'reach', x: ev.x, y: ev.y, age: 0, life: 0.6, size: TUNE.heroPowerRadius, color: ev.power === 'heal' ? '#bfe9ff' : '#b6ff6a', seed: 0 });
        say(ev.x, ev.y - 1.4, ev.power === 'heal' ? 'Heal!' : 'Plague!', ev.power === 'heal' ? '#bfe9ff' : '#b6ff6a', 1.8);
      }
      else if (ev.type === 'bomb') say(ev.x, ev.y - 1.6, 'Fireball!', '#ff8a3a', 1.6);
      else if (ev.type === 'pirates') { banner = { text: 'Pirates in the bay! Nothing can drive them off.', age: 0 }; beep('pirate'); }
      else if (ev.type === 'piratesGone') banner = { text: 'The pirates sail away.', age: 0 };
      else if (ev.type === 'cannon') { var shp = L.pirateShip(state); if (shp) { effect('puff', shp.x + 1.5, shp.y + 0.4, 0.6); say(shp.x, shp.y - 2.4, 'Boom!', '#efe6d2', 1); } }
      else if (ev.type === 'plunder') {
        var pr = state.homes[ev.side].rect, pm = TEAMS[teamOf(ev.side)].money;
        say(pr.x + 1.5, pr.y - 1.2, ev.amount ? 'Plundered! -' + ev.amount + ' ' + pm : 'Pirates found nothing to take', '#ff7a4a', 3);
      }
      else if (ev.type === 'rat') { banner = { text: 'A rat scurries off the pirate ship toward the ' + FORT_NAME[ev.side].toLowerCase() + '! Only swords and fists can stop it.', age: 0 }; beep('squeak'); }
      else if (ev.type === 'plague') {
        say(ev.x, ev.y - 0.8, 'Plague!', '#9cff6a', 2.4); effect('ring', ev.x, ev.y, 0.8);
        banner = { text: 'The rat got into the ' + FORT_NAME[ev.side].toLowerCase() + '. Its army has the plague: any healing cures it.', age: 0 };
        if (mine(ev.side)) alertMe(ev.side, 'army has the plague', ev.x, ev.y, 'plague'); else beep('plague');
      }
      else if (ev.type === 'ratDead') { say(ev.x, ev.y, 'Squeak!', '#efe6d2', 1.4); effect('puff', ev.x, ev.y, 0.4); }
      else if (ev.type === 'zombie') { banner = { text: 'A zombie claws its way out of the boneyard. It is after Peasants.', age: 0 }; effect('dust', ev.x, ev.y, 0.9, 1.6); beep('night'); }
      else if (ev.type === 'bite') { say(ev.x, ev.y, 'Bitten!', '#9cff6a', 1.6); effect('spark', ev.x, ev.y, 0.3); }
      else if (ev.type === 'zombieDead' || ev.type === 'zombieGone') { say(ev.x, ev.y, ev.type === 'zombieDead' ? 'Down for good' : 'It falls apart', '#cfc7b4', 1.6); effect('puff', ev.x, ev.y, 0.6); decals.push({ x: ev.x, y: ev.y, age: 0 }); }
      else if (ev.type === 'crowLand') say(ev.x, ev.y - 0.6, 'Caw!', '#efe6d2', 1.4);
      else if (ev.type === 'crowHunt') { say(ev.x, ev.y - 0.6, 'CAW!', '#ffd76a', 1.6); beep('squeak'); }
      else if (ev.type === 'peck') { say(ev.x, ev.y, 'Peck!', '#e0503a', 1.2); effect('spark', ev.x, ev.y, 0.3); }
      else if (ev.type === 'sick') { effect('spark', ev.x, ev.y, 0.4); if (mine(ev.side)) say(ev.x, ev.y - 0.4, 'Sick', '#9cff6a', 1.2); }
      else if (ev.type === 'cured') say(ev.x, ev.y, 'Cured', '#bfffd0', 1.2);
      else if (ev.type === 'equip') { effect('spark', ev.x, ev.y, 0.4); say(ev.x, ev.y, ev.what === 'weapon' ? 'Armed!' : 'Armored!', '#d8dce2', 1.4); }
      else if (ev.type === 'breach') {
        var cells = MAP.sectionCells[ev.sec], mid = cells[cells.length >> 1];
        for (k = 0; k < cells.length; k += 2) effect('dust', cells[k].x + 0.5, cells[k].y + 0.5, 0.9, 1.8);
        say(mid.x + 0.5, mid.y, 'The wall is down!', '#e0503a', 2.4);
        tally[ev.side].walls++; alertMe(ev.side, WALL_NAME[state.sections[ev.sec].k] + ' is down', mid.x + 0.5, mid.y + 0.5);
        if (sel && sel.kind === 'wall' && sel.id === ev.sec) sel = null;
      }
    }
    state.events.length = 0;
  }

  function think(d) { for (var k = 0; k < 2; k++) if (brains[k] && !brains[k].remote) AI.step(state, brains[k], d); }

  function advance(real) {
    clock += real;
    var i;
    for (i = floaters.length - 1; i >= 0; i--) { floaters[i].age += real; if (floaters[i].age > floaters[i].life) floaters.splice(i, 1); }
    for (i = pings.length - 1; i >= 0; i--) { pings[i].age += real; if (pings[i].age > (pings[i].big ? 1.2 : 0.5)) pings.splice(i, 1); }
    for (i = alerts.length - 1; i >= 0; i--) { alerts[i].age += real; if (alerts[i].age > 7) alerts.splice(i, 1); }
    for (i = fx.length - 1; i >= 0; i--) { fx[i].age += real; if (fx[i].age > fx[i].life) fx.splice(i, 1); }
    for (i = decals.length - 1; i >= 0; i--) { decals[i].age += real; if (decals[i].age > 25) decals.splice(i, 1); }
    if (flash > 0) flash = Math.max(0, flash - real * 0.8);
    if (banner) { banner.age += real; if (banner.age > 5) banner = null; }
    if (intro) {                                           // the title or the face-off: the match waits underneath
      intro.step(real);
      if (intro.done) { intro = null; document.body.classList.remove('intro'); }
      return;
    }
    if (!state || (paused && !live)) return;
    if (live) {                                            // a live match: only whole turns, in step with the other computer
      var waited = live.ses.run(real);
      if (waited > 1.5 && state.winner === null) banner = { text: waited > 15 ? 'Your friend seems to have gone. New match to leave.' : 'Waiting for your friend...', age: 0 };
      else if (banner && /friend/.test(banner.text)) banner = null;
    } else {
      var left = real * speed;
      while (left > 0) { var d = Math.min(0.05, left); L.step(state, d); think(d); left -= d; }
    }
    drain();
    if (state.winner === null) watchFor(); else if (!overShown) showOver();
    var nowNight = L.isNight(state);
    if (nowNight !== wasNight && state.winner === null) {
      wasNight = nowNight;
      banner = { text: nowNight ? 'Night falls. Skeletons quicken, Peasants slow, Trolls hit harder.' : 'Day breaks. Peasants quicken, Skeletons slow, Barbarians hit harder.', age: 0 };
      beep(nowNight ? 'night' : 'day');
    }
    if (sel && sel.kind === 'units') { sel.ids = sel.ids.filter(function (id) { return L.unitById(state, id); }); if (!sel.ids.length) sel = null; }
    if (sel && sel.kind === 'lot' && false) sel = null;
  }

  var last = 0, frameReal = 0;
  function frame(t) {
    var real = Math.min(0.1, (t - last) / 1000 || 0); last = t; frameReal = real;
    advance(real);
    draw();
    if (state) { drawHud(); drawPanel(); drawPop(); drawTip(real); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // for checks and screenshots
  window.__skirmish = {
    start: function (a, b, computer, opts) { pick = [a || 'good', b || 'evil']; cpu[1] = !!computer; start(opts || { heroes: [0, 0].map(function (z, i) { return TEAMS[pick[i]].hero; }), pirates: 'never' }); },
    brain: function (side) { return brains[side]; },
    live: function () { return live; },
    state: function () { return state; },
    tick: function (seconds) { var n = Math.round(seconds / 0.05); for (var i = 0; i < n; i++) { L.step(state, 0.05); think(0.05); } drain(); },
    select: function (s) { sel = s; },
    pause: function (p) { paused = p; }
  };
})();
