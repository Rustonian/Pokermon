/* Motley Skirmish: the screen. Everything is drawn in code on a plain canvas.
   Rules and numbers live in logic.js. */
(function () {
  'use strict';
  var L = window.SkirmishLogic, TUNE = L.TUNE, TEAMS = L.TEAMS, MAP = L.MAP, T = L.T;
  var CELL = TUNE.cell, COLS = TUNE.cols, ROWS = TUNE.rows, W = COLS * CELL, H = ROWS * CELL;

  var canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  var panel = document.getElementById('panel');
  var hudEls = [document.getElementById('hud0'), document.getElementById('hud1')];
  var setupEl = document.getElementById('setup'), smallEl = document.getElementById('small');
  var btnPause = document.getElementById('btnPause'), btnSpeed = document.getElementById('btnSpeed');

  var state = null, ground = null;
  var pick = ['good', 'evil'];
  var sel = null;                 // {kind:'units', ids} | {kind:'home', side} | {kind:'lot', id} | {kind:'grave', id}
  var paused = false, speed = 1, clock = 0;
  var mouse = { x: 0, y: 0, down: false, sx: 0, sy: 0, drag: false, inside: false };
  var floaters = [], pings = [];
  var lastPanel = '', lastHud = ['', ''];
  var FORT_NAME = ['Left fort', 'Right fort'];

  /* ---------- colors: every character has a main set and an alternate set ---------- */
  var PAL = {
    peasant: [
      { h: '#d9b45a', s: '#f0c49a', d: '#3a2a1c', t: '#3f7fbf', p: '#6b4a2b', b: '#3a2a1c' },
      { h: '#a9b0ba', s: '#f0c49a', d: '#3a2a1c', t: '#c0504d', p: '#4a4a55', b: '#2a2a30' }
    ],
    goblin: [
      { g: '#6fbf4a', e: '#58a338', d: '#1c2a14', r: '#7a46a0', b: '#3a2a1c' },
      { g: '#4fb5a5', e: '#3b9989', d: '#14262a', r: '#c9742a', b: '#2a2a30' }
    ]
  };
  var TRIM = { good: ['#3f7fbf', '#c0504d'], evil: ['#8a4fbf', '#c9742a'] };
  var STONE = {
    good: { base: '#b9b4a6', dark: '#8d887b', light: '#d6d2c6', yard: '#8f7a55', yard2: '#86714e' },
    evil: { base: '#5d566a', dark: '#3f3a4b', light: '#7d768c', yard: '#5f5665', yard2: '#574e5d' }
  };

  var SPRITE = {
    peasant: [
      '..hhhh..',
      '.hhhhhh.',
      '..ssss..',
      '..dssd..',
      '..ssss..',
      '.tttttt.',
      'stttttts',
      'stttttts',
      '.tttttt.',
      '..pppp..'
    ],
    goblin: [
      'e.gggg.e',
      'eeggggee',
      '.gdggdg.',
      '..gggg..',
      '..rrrr..',
      '.grrrrg.',
      '.grrrrg.',
      '..rrrr..'
    ]
  };
  var LEGS = {
    peasant: [['..p..p..', '..b..b..'], ['...pp...', '..b..b..']],
    goblin: [['..g..g..', '..b..b..'], ['...gg...', '..b..b..']]
  };

  function hash(x, y) {
    var n = (x * 374761393 + y * 668265263) | 0;
    n = (n ^ (n >>> 13)) * 1274126177 | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function px(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); }
  function teamOf(side) { return state.sides[side].team; }
  function trimOf(side) { return TRIM[teamOf(side)][state.sides[side].alt ? 1 : 0]; }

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
    // the rocky wood in the far corner, twin of the bay
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {
      if (terrainAt(x, y) !== T.ROCK) continue;
      var X2 = x * CELL, Y2 = y * CELL, k = hash(x * 3 + 1, y * 9 + 2);
      if (k < 0.45) {            // pine
        px(g, '#5a3d24', X2 + 9, Y2 + 14, 2, 5);
        px(g, '#24502a', X2 + 4, Y2 + 10, 12, 5);
        px(g, '#2b5e31', X2 + 6, Y2 + 5, 8, 6);
        px(g, '#33703a', X2 + 8, Y2 + 1, 4, 5);
      } else if (k < 0.7) {      // rock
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

  function drawWalls() {
    for (var side = 0; side < 2; side++) {
      var st = STONE[teamOf(side)], w = MAP.forts[side].wall, open = gateOpen(side);
      for (var y = w.y; y < w.y + w.h; y++) for (var x = w.x; x < w.x + w.w; x++) {
        var t = terrainAt(x, y), X = x * CELL, Y = y * CELL;
        if (t === T.WALL) {
          px(ctx, st.base, X, Y, CELL, CELL);
          px(ctx, st.light, X, Y, CELL, 3);
          px(ctx, st.dark, X, Y + CELL - 3, CELL, 3);
          px(ctx, st.dark, X, Y + 9, CELL, 1);
          px(ctx, st.dark, X + ((x + y) % 2 ? 5 : 13), Y + 3, 1, 6);
          px(ctx, st.dark, X + ((x + y) % 2 ? 13 : 5), Y + 10, 1, 7);
          if ((x + y) % 2 === 0) px(ctx, st.light, X + 6, Y - 3, 8, 3);       // battlements
        } else if (t === T.GATE) {
          if (open) {
            px(ctx, '#2a2019', X, Y, CELL, CELL);
            var top = terrainAt(x, y - 1) !== T.GATE;
            px(ctx, '#8a5a2b', X, top ? Y : Y + CELL - 4, CELL, 4);
          } else {
            px(ctx, '#8a5a2b', X, Y, CELL, CELL);
            px(ctx, '#6b4420', X + 4, Y, 1, CELL); px(ctx, '#6b4420', X + 10, Y, 1, CELL); px(ctx, '#6b4420', X + 16, Y, 1, CELL);
            px(ctx, '#3a3a40', X, Y + 8, CELL, 3);
            px(ctx, trimOf(side), X + 8, Y + 3, 4, 4);
          }
        }
      }
    }
  }

  function drawFlag(x, y, color) {
    px(ctx, '#3a2a1c', x, y, 2, 14);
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
    px(ctx, '#3a2a1c', X + 50, Y + 2, 2, 12); px(ctx, trim, X + 40, Y, 12, 10);            // sign in team color
    px(ctx, '#f6f1e0', X + 43, Y + 2, 6, 2); px(ctx, '#e0a030', X + 43, Y + 4, 6, 4);      // a mug of ale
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

  function drawPlot(X, Y, b) {
    px(ctx, '#7a5a36', X + 2, Y + 2, 56, 56);
    for (var r = 0; r < 5; r++) px(ctx, '#684a2b', X + 2, Y + 11 + r * 11, 56, 2);
    if (!b.done) return;
    var grown = Math.round(30 * b.stock / TUNE.plotMaxStock), n = 0;
    for (var row = 0; row < 5; row++) for (var col = 0; col < 6; col++, n++) {
      var gx = X + 6 + col * 9, gy = Y + 3 + row * 11;
      if (n < grown) {
        var sw = Math.sin(clock * 2 + col + row) > 0.5 ? 1 : 0;
        px(ctx, '#c9a52e', gx + 1, gy + 3, 2, 5); px(ctx, '#f0d04e', gx + sw, gy, 4, 4);
      } else px(ctx, '#7fb04a', gx + 1, gy + 5, 2, 3);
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
      if (hover) { px(ctx, '#efe6d2', X + 28, Y + 22, 4, 16); px(ctx, '#efe6d2', X + 22, Y + 28, 16, 4); }
      return;
    }
    if (b.type === 'plot') drawPlot(X, Y, b);
    else {
      px(ctx, '#00000030', X + 2, Y + 2, 56, 56);
      ctx.save(); ctx.beginPath(); ctx.rect(X - 4, Y + 60 * (1 - b.progress) - 16, 68, 60 * b.progress + 20); ctx.clip();
      if (teamOf(lot.side) === 'good') drawTavern(X, Y, trim); else drawCrypt(X, Y, trim);
      ctx.restore();
    }
    if (!b.done) {
      px(ctx, '#c9a06a', X + 4, Y + 8, 2, 50); px(ctx, '#c9a06a', X + 54, Y + 8, 2, 50); px(ctx, '#c9a06a', X + 4, Y + 30, 52, 2);
      px(ctx, '#14110f', X + 8, Y - 8, 44, 6); px(ctx, '#ffd76a', X + 9, Y - 7, 42 * b.progress, 4);
    }
    if (chosen) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, 58, 58); }
  }

  function drawGrave(g, hover) {
    var r = g.rect, X = r.x * CELL, Y = r.y * CELL, w = r.w * CELL, h = r.h * CELL, i;
    px(ctx, '#55604a', X + 2, Y + 2, w - 4, h - 4);
    px(ctx, '#4a5440', X + 2, Y + h - 6, w - 4, 4);
    var stones = g.big ? 7 : 4;
    for (i = 0; i < stones; i++) {
      var sx = X + 6 + (hash(g.id * 5 + i, 3) * (w - 20) | 0), sy = Y + 5 + (hash(i, g.id * 7 + 1) * (h - 24) | 0);
      px(ctx, '#3c4534', sx - 1, sy + 10, 10, 3);
      px(ctx, '#a9a9b0', sx, sy + 2, 8, 9); px(ctx, '#bdbdc4', sx + 1, sy, 6, 3); px(ctx, '#7d7d86', sx + 3, sy + 4, 2, 4); px(ctx, '#7d7d86', sx + 2, sy + 5, 4, 1);
    }
    var bones = Math.round((g.big ? 14 : 9) * g.stock / g.maxStock);
    for (i = 0; i < bones; i++) {
      var bx = X + 5 + (hash(i * 3 + 2, g.id + 11) * (w - 16) | 0), by = Y + 8 + (hash(g.id + 4, i * 9 + 5) * (h - 16) | 0);
      px(ctx, '#efeadc', bx, by + 1, 7, 2); px(ctx, '#efeadc', bx - 1, by, 2, 4); px(ctx, '#efeadc', bx + 6, by, 2, 4);
    }
    if (hover || (sel && sel.kind === 'grave' && sel.id === g.id)) { ctx.strokeStyle = '#efe6d2'; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, w - 2, h - 2); }
  }

  function unitBox(u) {
    var hgt = u.kind === 'peasant' ? 24 : 20;
    return { x: u.x * CELL - 9, y: u.y * CELL - hgt + 2, w: 18, h: hgt + 2 };
  }

  function drawUnit(u, chosen) {
    var pal = PAL[u.kind][state.sides[u.side].alt ? 1 : 0];
    var rows = SPRITE[u.kind], walking = u.path.length > 0, working = u.state === 'working';
    var frame = walking ? (Math.floor(clock * 7 + u.id) % 2) : 0;
    var bob = working ? (Math.floor(clock * 4 + u.id) % 2) : 0;
    var hgt = (rows.length + 2) * 2, X = Math.round(u.x * CELL) - 8, Y = Math.round(u.y * CELL) - hgt + 3 + bob;
    ctx.fillStyle = '#0000003a'; ctx.fillRect(X + 2, Math.round(u.y * CELL) + 1, 12, 3);
    if (chosen) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(X - 2, Math.round(u.y * CELL) - 1, 20, 6); }
    drawSprite(rows, pal, X, Y, 2);
    drawSprite(LEGS[u.kind][frame], pal, X, Y + rows.length * 2, 2);
    var f = u.face;
    if (u.carrying > 0) {
      if (u.kind === 'peasant') { px(ctx, '#c9a52e', X + (f > 0 ? -4 : 14), Y + 10, 6, 7); px(ctx, '#f0d04e', X + (f > 0 ? -4 : 14), Y + 7, 6, 4); px(ctx, '#7c5229', X + (f > 0 ? -4 : 14), Y + 12, 6, 1); }
      else { px(ctx, '#efeadc', X + 3, Y - 5, 10, 2); px(ctx, '#efeadc', X + 2, Y - 6, 2, 4); px(ctx, '#efeadc', X + 12, Y - 6, 2, 4); }
    } else if (working) {
      var up = Math.floor(clock * 4 + u.id) % 2;
      if (u.kind === 'peasant') { px(ctx, '#7c5229', X + (f > 0 ? 15 : -1), Y + 6 + up * 4, 2, 12); px(ctx, '#c8ccd2', X + (f > 0 ? 13 : -3), Y + 5 + up * 4, 6, 2); }
      else { px(ctx, '#7c5229', X + (f > 0 ? 14 : 0), Y + 4 + up * 4, 2, 10); px(ctx, '#9aa0aa', X + (f > 0 ? 13 : -1), Y + 13 + up * 4, 4, 4); }
    }
    if (u.state === 'held') { px(ctx, '#efe6d2', X + 5, Y - 7, 2, 5); px(ctx, '#efe6d2', X + 9, Y - 7, 2, 5); }
    else if (u.state === 'idle' && !u.job && u.carrying === 0) { px(ctx, '#ffd76a', X + 6, Y - 9, 4, 2); px(ctx, '#ffd76a', X + 9, Y - 7, 2, 2); px(ctx, '#ffd76a', X + 7, Y - 5, 2, 2); px(ctx, '#ffd76a', X + 7, Y - 2, 2, 1); }
  }

  /* ---------- one frame ---------- */
  function hoverThing() {
    if (!mouse.inside || !state) return null;
    var cx = mouse.x / CELL, cy = mouse.y / CELL, i;
    for (i = state.units.length - 1; i >= 0; i--) {
      var b = unitBox(state.units[i]);
      if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) return { kind: 'unit', id: state.units[i].id };
    }
    for (i = 0; i < state.homes.length; i++) if (L.inRect(state.homes[i].rect, cx, cy)) return { kind: 'home', side: i };
    for (i = 0; i < state.lots.length; i++) if (L.inRect(state.lots[i].rect, cx, cy)) return { kind: 'lot', id: i };
    for (i = 0; i < state.graves.length; i++) if (L.inRect(state.graves[i].rect, cx, cy)) return { kind: 'grave', id: i };
    return null;
  }

  function draw() {
    ctx.imageSmoothingEnabled = false;
    if (!state) { px(ctx, '#2c4a2a', 0, 0, W, H); return; }
    var hov = hoverThing(), i;
    ctx.drawImage(ground, 0, 0);
    drawWater();
    for (i = 0; i < state.graves.length; i++) drawGrave(state.graves[i], hov && hov.kind === 'grave' && hov.id === i);
    for (i = 0; i < state.lots.length; i++) drawLot(state.lots[i], hov && hov.kind === 'lot' && hov.id === i && !state.lots[i].building);
    drawWalls();

    var things = [];
    state.homes.forEach(function (h) { things.push({ y: h.rect.y + h.rect.h, home: h }); });
    state.units.forEach(function (u) { things.push({ y: u.y, unit: u }); });
    things.sort(function (a, b) { return a.y - b.y; });
    var ids = sel && sel.kind === 'units' ? sel.ids : [];
    things.forEach(function (t) {
      if (t.home) {
        drawKeep(t.home.side, t.home.rect);
        if (sel && sel.kind === 'home' && sel.side === t.home.side) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(t.home.rect.x * CELL + 1, t.home.rect.y * CELL + 1, 58, 58); }
        if (t.home.queue > 0) {
          var X = t.home.rect.x * CELL, Y = t.home.rect.y * CELL;
          px(ctx, '#14110f', X + 8, Y + 58, 44, 6); px(ctx, '#ffd76a', X + 9, Y + 59, 42 * (1 - t.home.timer / TUNE.workerTrainTime), 4);
        }
      } else drawUnit(t.unit, ids.indexOf(t.unit.id) >= 0);
    });

    for (i = 0; i < pings.length; i++) {
      var p = pings[i], a = 1 - p.age / 0.5;
      ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')'; ctx.lineWidth = 2;
      ctx.strokeRect(p.x - 4 - p.age * 20, p.y - 4 - p.age * 20, 8 + p.age * 40, 8 + p.age * 40);
    }
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    for (i = 0; i < floaters.length; i++) {
      var f = floaters[i];
      ctx.globalAlpha = Math.max(0, 1 - f.age / 1.2);
      ctx.fillStyle = '#14110f'; ctx.fillText(f.text, f.x + 1, f.y - f.age * 26 + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.age * 26);
    }
    ctx.globalAlpha = 1;
    if (mouse.drag) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.fillStyle = '#ffffff22';
      var bx = Math.min(mouse.sx, mouse.x), by = Math.min(mouse.sy, mouse.y), bw = Math.abs(mouse.x - mouse.sx), bh = Math.abs(mouse.y - mouse.sy);
      ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
    }
    if (paused) {
      ctx.fillStyle = '#0d0b0a99'; ctx.fillRect(W / 2 - 80, 14, 160, 30);
      ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 16px "Trebuchet MS", sans-serif'; ctx.fillText('Paused', W / 2, 35);
    }
    canvas.style.cursor = hov && (hov.kind !== 'lot' || !state.lots[hov.id].building || true) ? 'pointer' : 'default';
  }

  /* ---------- the bars above and below the map ---------- */
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function drawHud() {
    for (var side = 0; side < 2; side++) {
      var sd = state.sides[side], tm = TEAMS[sd.team];
      var html = '<span class="swatch" style="background:' + trimOf(side) + '"></span>' +
        '<span class="fort">' + FORT_NAME[side] + ': ' + tm.name + '</span>' +
        '<span class="chip"><span class="money">' + tm.Money + ' ' + Math.floor(sd.money) + '</span></span>' +
        '<span class="chip">' + tm.workerName + 's ' + L.workerCount(state, side) + '/' + TUNE.maxWorkers + '</span>';
      if (html !== lastHud[side]) { hudEls[side].innerHTML = html; hudEls[side].className = 'sidebox ' + sd.team + (side ? ' right' : ''); lastHud[side] = html; }
    }
  }

  function unitStatus(u) {
    if (u.state === 'held' || u.state === 'moving') return 'waiting for orders';
    if (u.carrying > 0) return 'carrying ' + u.carrying + ' home';
    if (u.state === 'working') return u.kind === 'peasant' ? 'farming' : 'digging';
    if (u.state === 'toWork') return 'walking to work';
    return u.kind === 'peasant' ? 'idle: needs a crop plot' : 'idle: looking for bones';
  }

  function panelHtml() {
    if (!state) return '';
    if (!sel) return '<span class="hint">Click a lot to build. Click a keep to train workers. Drag a box around workers, then right-click to send them. Gold dashed lots are safe inside the walls.</span>';
    var h = '', side, tm, sd;
    if (sel.kind === 'home') {
      side = sel.side; sd = state.sides[side]; tm = TEAMS[sd.team];
      var home = state.homes[side], n = L.workerCount(state, side), can = L.canTrain(state, side);
      h += '<span class="name">' + FORT_NAME[side] + ': ' + tm.home + '</span>';
      h += '<button data-act="train" data-side="' + side + '"' + (can ? '' : ' disabled') + '>Train ' + tm.workerName + ' (' + TUNE.workerCost + ' ' + tm.money + ')</button>';
      h += '<span class="info">' + tm.workerName + 's ' + n + '/' + TUNE.maxWorkers + (home.queue ? ', ' + home.queue + ' on the way' : '') + '</span>';
      if (!can) h += '<span class="why">' + (n + home.queue >= TUNE.maxWorkers ? 'That is the most you can have' : home.queue >= TUNE.trainQueueMax ? 'Three at a time' : 'Not enough ' + tm.money) + '</span>';
      h += '<span class="hint">Lose this and you lose the match (from round 3).</span>';
    } else if (sel.kind === 'lot') {
      var lot = state.lots[sel.id]; side = lot.side; sd = state.sides[side]; tm = TEAMS[sd.team];
      var where = lot.inside ? 'inside the walls' : 'outside the walls';
      if (!lot.building) {
        h += '<span class="name">Empty lot, ' + where + '</span>';
        L.buildOptions(state, lot.id).forEach(function (o) {
          h += '<button data-act="build" data-lot="' + lot.id + '" data-type="' + o.type + '"' + (o.ok ? '' : ' disabled') + '>' + esc(o.name) + ' (' + o.cost + ' ' + tm.money + ')</button>';
          if (!o.ok && o.why) h += '<span class="why">' + esc(o.why) + '</span>';
        });
        if (sd.team === 'evil') h += '<span class="hint">Evil needs no lots for money: Goblins dig the graveyards.</span>';
      } else {
        var b = lot.building, nm = b.type === 'plot' ? 'Crop plot' : tm.army;
        h += '<span class="name">' + nm + ', ' + where + '</span>';
        if (!b.done) h += '<span class="info">Building <span class="bar"><i style="width:' + Math.round(b.progress * 100) + '%"></i></span></span>';
        else if (b.type === 'plot') {
          var working = b.slots.filter(function (x) { return x; }).length;
          h += '<span class="info">Crops ready: ' + Math.floor(b.stock) + '/' + TUNE.plotMaxStock + '. Peasants here: ' + working + '/' + TUNE.plotSlots + '</span>';
        } else h += '<span class="info">Fighters are trained here from round 2.</span>';
        h += '<button data-act="tear" data-lot="' + lot.id + '">Tear down (no refund)</button>';
      }
    } else if (sel.kind === 'grave') {
      var g = state.graves[sel.id];
      h += '<span class="name">' + (g.big ? 'Big graveyard' : 'Graveyard') + '</span>';
      h += '<span class="info">Bones: ' + Math.floor(g.stock) + '/' + g.maxStock + '. Goblins here: ' + g.slots.filter(function (x) { return x; }).length + '/' + g.slots.length + '. Refills slowly.</span>';
      h += '<span class="hint">Select Goblins and right-click here to send them.</span>';
    } else if (sel.kind === 'units') {
      var us = sel.ids.map(function (id) { return L.unitById(state, id); }).filter(Boolean);
      if (!us.length) return '';
      var kinds = {}; us.forEach(function (u) { kinds[u.kind] = (kinds[u.kind] || 0) + 1; });
      var label = Object.keys(kinds).map(function (k) { return kinds[k] + ' ' + (k === 'peasant' ? 'Peasant' : 'Goblin') + (kinds[k] > 1 ? 's' : ''); }).join(', ');
      h += '<span class="name">' + label + '</span>';
      if (us.length === 1) h += '<span class="info">' + unitStatus(us[0]) + '</span>';
      var held = us.some(function (u) { return u.state === 'held' || u.state === 'moving'; });
      h += '<button data-act="resume"' + (held ? '' : ' disabled') + '>Back to work</button>';
      h += '<span class="hint">Right-click the ground to move. Right-click a crop plot or graveyard to work there.</span>';
    }
    return h;
  }

  function drawPanel() {
    var h = panelHtml();
    if (h !== lastPanel) { panel.innerHTML = h; lastPanel = h; }
  }

  panel.addEventListener('pointerdown', function (e) {
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b || b.disabled || !state) return;
    var act = b.getAttribute('data-act');
    if (act === 'train') L.trainWorker(state, +b.getAttribute('data-side'));
    else if (act === 'build') L.build(state, +b.getAttribute('data-lot'), b.getAttribute('data-type'));
    else if (act === 'tear') L.tearDown(state, +b.getAttribute('data-lot'));
    else if (act === 'resume' && sel && sel.kind === 'units') L.resumeWork(state, sel.ids);
    drawPanel();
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
    if (e.button === 0) { mouse.down = true; mouse.sx = p.x; mouse.sy = p.y; mouse.drag = false; }
    else if (e.button === 2) { e.preventDefault(); order(p.x, p.y); }
  });

  window.addEventListener('mousemove', function (e) {
    var p = toCanvas(e); mouse.x = p.x; mouse.y = p.y;
    if (mouse.down && !mouse.drag && (Math.abs(p.x - mouse.sx) > 6 || Math.abs(p.y - mouse.sy) > 6)) mouse.drag = true;
  });

  window.addEventListener('mouseup', function (e) {
    if (e.button !== 0 || !mouse.down || !state) return;
    mouse.down = false;
    if (mouse.drag) {
      var x0 = Math.min(mouse.sx, mouse.x), x1 = Math.max(mouse.sx, mouse.x), y0 = Math.min(mouse.sy, mouse.y), y1 = Math.max(mouse.sy, mouse.y);
      var ids = state.units.filter(function (u) { var X = u.x * CELL, Y = u.y * CELL - 8; return X >= x0 && X <= x1 && Y >= y0 && Y <= y1; }).map(function (u) { return u.id; });
      sel = ids.length ? { kind: 'units', ids: ids } : null;
      mouse.drag = false;
      return;
    }
    var h = hoverThing();
    if (!h) sel = null;
    else if (h.kind === 'unit') {
      if (e.shiftKey && sel && sel.kind === 'units') { if (sel.ids.indexOf(h.id) < 0) sel.ids.push(h.id); }
      else sel = { kind: 'units', ids: [h.id] };
    } else sel = h;
  });

  function order(mx, my) {
    if (!sel || sel.kind !== 'units' || !sel.ids.length) return;
    var cx = mx / CELL, cy = my / CELL, i, left = sel.ids.slice();
    for (i = 0; i < state.lots.length; i++) {
      var lot = state.lots[i];
      if (L.inRect(lot.rect, cx, cy) && lot.building && lot.building.type === 'plot' && lot.building.done) { left = L.orderWork(state, left, 'plot', i); break; }
    }
    for (i = 0; i < state.graves.length; i++) {
      if (L.inRect(state.graves[i].rect, cx, cy)) { left = L.orderWork(state, left, 'grave', i); break; }
    }
    if (left.length) L.orderMove(state, left, cx, cy);
    pings.push({ x: mx, y: my, age: 0 });
  }

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') sel = null;
    else if (e.key === ' ') { e.preventDefault(); togglePause(); }
  });

  function togglePause() { paused = !paused; btnPause.textContent = paused ? 'Resume' : 'Pause'; }
  btnPause.addEventListener('click', togglePause);
  btnSpeed.addEventListener('click', function () { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; btnSpeed.textContent = 'Speed x' + speed; });
  document.getElementById('btnNew').addEventListener('click', function () { setupEl.classList.remove('hidden'); });

  /* ---------- starting a match ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('.team'), function (b) {
    b.addEventListener('click', function () {
      var side = +b.getAttribute('data-side');
      pick[side] = b.getAttribute('data-team');
      Array.prototype.forEach.call(document.querySelectorAll('.team[data-side="' + side + '"]'), function (o) { o.classList.toggle('on', o === b); });
    });
  });

  function start() {
    state = L.newGame(pick[0], pick[1]);
    ground = makeGround();
    sel = null; floaters = []; pings = []; lastPanel = ''; lastHud = ['', ''];
    paused = false; btnPause.textContent = 'Pause';
    setupEl.classList.add('hidden');
  }
  document.getElementById('btnStart').addEventListener('click', start);
  document.getElementById('btnAnyway').addEventListener('click', function () { smallEl.classList.add('hidden'); });
  if (window.innerWidth < 900 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches)) smallEl.classList.remove('hidden');

  /* ---------- the loop ---------- */
  function drain() {
    for (var i = 0; i < state.events.length; i++) {
      var ev = state.events[i];
      if (ev.type === 'deposit') floaters.push({ x: ev.x * CELL, y: ev.y * CELL - 26, text: '+' + ev.amount, color: teamOf(ev.side) === 'good' ? '#ffd76a' : '#efeadc', age: 0 });
    }
    state.events.length = 0;
  }

  function advance(real) {
    clock += real;
    var i;
    for (i = floaters.length - 1; i >= 0; i--) { floaters[i].age += real; if (floaters[i].age > 1.2) floaters.splice(i, 1); }
    for (i = pings.length - 1; i >= 0; i--) { pings[i].age += real; if (pings[i].age > 0.5) pings.splice(i, 1); }
    if (!state || paused) return;
    var left = real * speed;
    while (left > 0) { var d = Math.min(0.05, left); L.step(state, d); left -= d; }
    drain();
    if (sel && sel.kind === 'units') { sel.ids = sel.ids.filter(function (id) { return L.unitById(state, id); }); if (!sel.ids.length) sel = null; }
  }

  var last = 0;
  function frame(t) {
    var real = Math.min(0.1, (t - last) / 1000 || 0); last = t;
    advance(real);
    draw();
    if (state) { drawHud(); drawPanel(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // for checks and screenshots
  window.__skirmish = {
    start: function (a, b) { pick = [a || 'good', b || 'evil']; start(); },
    state: function () { return state; },
    tick: function (seconds) { var n = Math.round(seconds / 0.05); for (var i = 0; i < n; i++) L.step(state, 0.05); drain(); },
    select: function (s) { sel = s; }
  };
})();
