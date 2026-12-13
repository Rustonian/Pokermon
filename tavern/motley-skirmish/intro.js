/* Motley Skirmish: the title screen and the face-off before a match.
   Both are drawn on the game's own canvas. skirmish.js hands over a few drawing helpers (art) and runs them.
   All characters, words and pictures are our own. */
(function () {
  'use strict';

  /* ---------- big block letters, 5 wide and 7 tall ---------- */
  var GLYPH = {
    M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
    O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
    E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
    Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
    S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
    I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
    R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    V: ['#...#', '#...#', '#...#', '.#.#.', '.#.#.', '.#.#.', '..#..']
  };
  var GOLD = { face: '#ffd76a', lite: '#fff1b8', side: '#b07a2a', edge: '#2a1a0e' };

  function drawGlyph(g, ch, cx, cy, b, rot, col) {
    var rows = GLYPH[ch], w = 5 * b, h = 7 * b, r, c, x, y, d = Math.max(2, Math.round(b / 4));
    col = col || GOLD;
    g.save(); g.translate(Math.round(cx), Math.round(cy)); if (rot) g.rotate(rot);
    var pass = [[col.edge, -3, -3, 6 + d], [col.side, d, d, 0], [col.face, 0, 0, 0]];
    for (var p = 0; p < pass.length; p++) {
      g.fillStyle = pass[p][0];
      for (r = 0; r < 7; r++) for (c = 0; c < 5; c++) {
        if (rows[r].charAt(c) !== '#') continue;
        x = -w / 2 + c * b + pass[p][1]; y = -h / 2 + r * b + pass[p][2];
        g.fillRect(x, y, b + pass[p][3], b + pass[p][3]);
      }
    }
    g.fillStyle = col.lite;                                  // a shine on the top of each block
    for (r = 0; r < 7; r++) for (c = 0; c < 5; c++) if (rows[r].charAt(c) === '#' && (r === 0 || rows[r - 1].charAt(c) !== '#')) g.fillRect(-w / 2 + c * b, -h / 2 + r * b, b, Math.max(2, b / 5));
    g.restore();
  }

  /* ---------- our own small creatures ---------- */
  var RAT = ['.........pp.', '...gggggppg.', '..gggggggggg', 'pggggggggeg.', 'p.ggggggggggp', '....d...d...'];
  var RAT_PAL = { g: '#8a8f98', p: '#e8a0a8', e: '#14110f', d: '#3a3a40' };
  var CROW = [['k.....k', '.k...k.', '..kkk..', '...k...'], ['.......', 'kkkkkkk', '..kkk..', '...k...']];

  function sprite(g, rows, pal, x, y, s, flip) {
    var w = 0, r, c;
    for (r = 0; r < rows.length; r++) w = Math.max(w, rows[r].length);
    for (r = 0; r < rows.length; r++) for (c = 0; c < rows[r].length; c++) {
      var ch = rows[r].charAt(c);
      if (ch === '.') continue;
      g.fillStyle = pal[ch];
      g.fillRect(Math.round(x + (flip ? (w - 1 - c) : c) * s), Math.round(y + r * s), s, s);
    }
  }

  function bubble(g, x, y, text, up) {
    g.font = 'bold 15px "Trebuchet MS", sans-serif';
    var w = Math.ceil(g.measureText(text).width) + 22, h = 30, bx = Math.round(x - w / 2), by = Math.round(y - h);
    g.fillStyle = '#14110f'; g.fillRect(bx - 2, by - 2, w + 4, h + 4);
    g.fillStyle = '#fbf6e8'; g.fillRect(bx, by, w, h);
    g.fillStyle = '#14110f'; g.fillRect(x - 6, by + h + 2, 10, 4); g.fillRect(x - 3, by + h + 6, 5, 4);
    g.fillStyle = '#fbf6e8'; g.fillRect(x - 4, by + h, 6, 4);
    g.fillStyle = '#2a1a0e'; g.textAlign = 'center'; g.fillText(text, x, by + 20);
  }

  function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function backOut(t) { t = Math.max(0, Math.min(1, t)); var s = 1.6; t -= 1; return t * t * ((s + 1) * t + s) + 1; }
  function pickOne(list) { return list[Math.floor(Math.random() * list.length)]; }

  var BRAG = [
    ['Your keep looks like a shed.', 'It is a shed. A very scary shed.'],
    ['I have an axe.', 'I have a club. And no plan.'],
    ['Surrender now and I go easy.', 'I do not know that word.'],
    ['I ate a horse for breakfast.', 'I ate the stable.'],
    ['Nice horns.', 'They are ears.']
  ];

  /* ============ the title screen ============ */
  function title(art, hooks) {
    var g = art.ctx, W = art.W, H = art.H, GROUND = Math.round(H * 0.84), HORIZON = Math.round(H * 0.6), SEA = Math.round(H * 0.89);
    var B = 13, ADV = 6 * B;
    var me = { kind: 'title', t: 0, menu: false };
    var letters = [], fx = [], shake = 0, sky = null;

    function row(word, cy, first) {
      var w = word.length * ADV - B, x0 = (W - w) / 2;
      for (var i = 0; i < word.length; i++) {
        var hx = x0 + i * ADV + 2.5 * B;
        letters.push({ ch: word.charAt(i), hx: hx, hy: cy, x: hx, y: -80 - (first + i) * 6, vx: 0, vy: 0, rot: 0, vr: 0, endRot: 0, mode: 'wait', t0: 0.15 + (first + i) * 0.11, hit: false });
      }
    }
    row('MOTLEY', Math.round(H * 0.2), 0);
    row('SKIRMISH', Math.round(H * 0.2) + 7 * B + 34, 6);
    var Y = letters[5], S = letters[6];
    Y.endRot = Math.PI; S.endRot = 0.22;
    function lieY(l) { return GROUND - 2.5 * B - 4; }
    function sitY(l) { return GROUND - 3.5 * B - 2; }

    var ship = { x: -260 }, ball = null;
    var idiot = { x: W + 50, face: -1, walk: false, cheer: false, on: false };
    var rat = { x: -80, face: 1, on: false, carry: false };
    var barb = { x: -90, walk: false, hit: 0, on: false }, troll = { x: W + 90, walk: false, hit: 0, on: false };
    var talk = { start: 13.9, pair: pickOne(BRAG) };
    var crow = { x: -40, t: 6 };
    var done = {};
    function once(key, at) { if (me.t >= at && !done[key]) { done[key] = true; return true; } return false; }

    function makeSky() {
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var s = c.getContext('2d'), i, x;
      var bands = ['#1d1830', '#271f3d', '#36264a', '#4e2c52', '#6e3552', '#934049', '#bb563f', '#de7c3d'];
      var bh = HORIZON / bands.length;
      for (i = 0; i < bands.length; i++) {
        s.fillStyle = bands[i]; s.fillRect(0, Math.floor(i * bh), W, Math.ceil(bh) + 1);
        if (i) { s.fillStyle = bands[i - 1]; for (x = (i * 7) % 8; x < W; x += 8) s.fillRect(x, Math.floor(i * bh), 4, 4); }
      }
      s.fillStyle = '#fbe9b6';
      for (i = 0; i < 46; i++) { var sx = (i * 977) % W, sy = (i * 571) % Math.floor(HORIZON * 0.45); s.fillRect(sx, sy, i % 5 ? 2 : 3, i % 5 ? 2 : 3); }
      s.fillStyle = '#ffcf6a'; s.fillRect(W * 0.62 - 50, HORIZON - 64, 100, 64); s.fillRect(W * 0.62 - 64, HORIZON - 48, 128, 48);   // the sun going down
      s.fillStyle = '#ffe9a8'; s.fillRect(W * 0.62 - 40, HORIZON - 56, 80, 10);
      function hills(color, base, amp, step, seed) {
        s.fillStyle = color;
        for (x = 0; x < W; x += step) {
          var hgt = Math.round(amp * (0.55 + 0.45 * Math.sin(x / 140 + seed) * Math.cos(x / 61 + seed * 2)));
          s.fillRect(x, base - hgt, step, H - base + hgt);
        }
      }
      hills('#3a2a48', HORIZON, 60, 8, 1.3);
      hills('#2f3b36', HORIZON + 14, 34, 6, 4.1);
      s.fillStyle = '#4f7a3a'; s.fillRect(0, HORIZON + 14, W, SEA - HORIZON - 14);
      for (i = 0; i < 900; i++) {
        var gx = (i * 733) % W, gy = HORIZON + 16 + (i * 389) % (SEA - HORIZON - 18);
        s.fillStyle = i % 3 ? '#466e33' : '#5c8a44'; s.fillRect(gx, gy, 4, 2);
      }
      fort(s, Math.round(W * 0.08), HORIZON + 20, '#b9b4a6', '#8d887b', '#3f7fbf');
      fort(s, Math.round(W * 0.92), HORIZON + 20, '#5d566a', '#3f3a4b', '#8a4fbf');
      s.fillStyle = '#d8c48a'; s.fillRect(0, SEA - 6, W, 6);                      // a strip of sand
      return c;
    }
    function fort(s, cx, base, stone, dark, flag) {
      var w = 150, h = 92, x = cx - w / 2, y = base - h, i;
      s.fillStyle = dark; s.fillRect(x - 4, y - 4, w + 8, h + 4);
      s.fillStyle = stone; s.fillRect(x, y, w, h);
      for (i = 0; i < w; i += 20) { s.fillStyle = stone; s.fillRect(x + i, y - 14, 12, 14); s.fillStyle = dark; s.fillRect(x + i, y - 14, 12, 2); }
      s.fillStyle = stone; s.fillRect(x + w / 2 - 24, y - 50, 48, 50);
      for (i = 0; i < 48; i += 16) s.fillRect(x + w / 2 - 24 + i, y - 62, 10, 12);
      s.fillStyle = dark; s.fillRect(x + w / 2 - 14, base - 40, 28, 40); s.fillRect(x + w / 2 - 6, y - 38, 12, 14);
      for (i = 0; i < 6; i++) { s.fillStyle = dark; s.fillRect(x + 10 + (i * 23) % (w - 20), y + 14 + (i * 17) % (h - 50), 16, 3); }
      s.fillStyle = '#3c2817'; s.fillRect(cx - 1, y - 96, 3, 36);
      s.fillStyle = flag; s.fillRect(cx + 2, y - 96, 26, 16);
    }

    function drawShip(x, y) {
      g.save(); g.translate(Math.round(x), Math.round(y)); g.scale(1.5, 1.5);
      var fl = Math.floor(me.t * 5) % 2;
      g.fillStyle = '#5a3d24'; g.fillRect(-40, 0, 80, 14); g.fillStyle = '#3c2817'; g.fillRect(-34, 14, 68, 6); g.fillStyle = '#7c5229'; g.fillRect(-40, 0, 80, 4);
      g.fillStyle = '#5a3d24'; g.fillRect(40, -6, 10, 10); g.fillRect(-50, -8, 10, 12);
      g.fillStyle = '#14110f'; for (var p = 0; p < 4; p++) g.fillRect(-26 + p * 16, 6, 5, 5);
      g.fillStyle = '#3c2817'; g.fillRect(-14, -52, 4, 52); g.fillRect(16, -40, 4, 40);
      g.fillStyle = '#2a2a30'; g.fillRect(-30, -46, 36, 30); g.fillStyle = '#3d3d46'; g.fillRect(-30, -46, 36, 4); g.fillStyle = '#8a3a30'; g.fillRect(-22, -34, 10, 8);
      g.fillStyle = '#2a2a30'; g.fillRect(6, -36, 26, 24); g.fillStyle = '#3d3d46'; g.fillRect(6, -36, 26, 4); g.fillStyle = '#c9a52e'; g.fillRect(18, -26, 8, 6);
      g.fillStyle = '#14110f'; g.fillRect(-10, -62, 16 - fl * 2, 10); g.fillStyle = '#efeadc'; g.fillRect(-6, -60, 5, 5);
      g.restore();
    }

    function puff(x, y, n, color) { for (var i = 0; i < n; i++) fx.push({ x: x, y: y, vx: (Math.random() - 0.5) * 220, vy: -Math.random() * 160, age: 0, life: 0.5 + Math.random() * 0.4, c: color || '#cfc7b4' }); }

    function walkTo(o, target, speed, d) {
      var dx = target - o.x;
      if (Math.abs(dx) <= speed * d) { o.x = target; o.walk = false; return true; }
      o.x += (dx > 0 ? 1 : -1) * speed * d; o.walk = true; o.face = dx > 0 ? 1 : -1; return false;
    }

    function stepLetter(l, d) {
      if (l.mode === 'wait') { if (me.t >= l.t0) l.mode = 'fall'; else return; }
      if (l.mode === 'fall') {
        l.vy += 2600 * d; l.y += l.vy * d;
        if (l.y >= l.hy && l.vy > 0) {
          l.y = l.hy; if (!l.hit) { l.hit = true; art.sound('thud'); }
          l.vy = -l.vy * 0.32; if (Math.abs(l.vy) < 70) { l.vy = 0; l.mode = 'home'; }
        }
      } else if (l.mode === 'wobble') {
        l.rot = Math.sin(me.t * 17) * 0.16;
      } else if (l.mode === 'loose') {
        l.vy += 2200 * d; l.x += l.vx * d; l.y += l.vy * d; l.rot += l.vr * d;
        var floor = l === Y ? lieY(l) : sitY(l);
        if (l.y >= floor && l.vy > 0) {
          l.y = floor; l.vy = -l.vy * 0.3; l.vx *= 0.5; l.vr *= 0.4;
          if (Math.abs(l.vy) < 90) { l.mode = 'ground'; l.vx = l.vy = 0; art.sound('thud'); puff(l.x, GROUND, 6); }
        }
      } else if (l.mode === 'ground') {
        var want = l === Y ? Math.PI / 2 : 0.3;
        l.rot += (want - l.rot) * Math.min(1, d * 10);
      } else if (l.mode === 'fly') {
        var u = Math.min(1, (me.t - l.f0) / l.fd);
        l.x = l.fx + (l.hx - l.fx) * u; l.y = l.fy + (l.hy - l.fy) * u - Math.sin(u * Math.PI) * 120;
        l.rot = l.fr + (l.endRot + (l === Y ? 2 * Math.PI : 0) - l.fr) * u;
        if (u >= 1) { l.mode = 'home'; l.x = l.hx; l.y = l.hy; l.rot = l.endRot; art.sound('thud'); puff(l.x, l.y + 3 * B, 5, '#ffe9a8'); }
      }
    }
    function fly(l, dur) { l.mode = 'fly'; l.f0 = me.t; l.fd = dur; l.fx = l.x; l.fy = l.y; l.fr = l.rot; }

    me.step = function (d) {
      me.t += d;
      var t = me.t, i;
      for (i = 0; i < letters.length; i++) stepLetter(letters[i], d);
      // the pirate ship sails in and fires at the Y
      ship.x = t < 2.4 ? -260 : -260 + (W * 0.12 + 260) * ease((t - 2.4) / 2);
      if (once('fire', 4.6)) { ball = { x0: ship.x + 75, y0: SEA + 8, t0: t }; art.sound('boom'); puff(ship.x + 75, SEA + 8, 8, '#efeadc'); }
      if (ball) {
        var u = (t - ball.t0) / 0.85;
        ball.x = ball.x0 + (Y.hx - ball.x0) * u; ball.y = ball.y0 + (Y.hy - ball.y0) * u - Math.sin(Math.min(1, u) * Math.PI) * 260;
        if (u >= 1) {
          ball = null; shake = 0.35; art.sound('boom'); puff(Y.hx, Y.hy, 14, '#efeadc');
          Y.mode = 'loose'; Y.vx = 160; Y.vy = -640; Y.vr = 9;
          S.mode = 'wobble';
        }
      }
      // the Village Idiot puts the Y back, upside down
      if (once('idiot', 6.4)) idiot.on = true;
      if (idiot.on) {
        if (!done.gotY) { if (Y.mode === 'ground' && walkTo(idiot, Y.x + 36, 280, d)) { done.gotY = t; idiot.face = -1; } }
        else if (!done.threw) {
          if (t - done.gotY > 0.25) { Y.mode = 'carried'; Y.x = idiot.x - 6; Y.y = GROUND - 96 - 3.5 * B - 6; Y.rot *= Math.max(0, 1 - d * 6); }
          if (t - done.gotY > 1.0) { done.threw = t; fly(Y, 0.75); art.sound('squeak'); }
        } else {
          idiot.cheer = t - done.threw > 0.8;
          if (t - done.threw > 1.2) walkTo(idiot, W * 0.86, 160, d); else idiot.walk = false;
          if (!idiot.walk) idiot.face = -1;
        }
      }
      // the loose S drops, and a rat runs off with it
      if (once('sfall', 9.6)) { S.mode = 'loose'; S.vx = 0; S.vy = 0; S.vr = 1.2; }
      if (once('rat', 10.3)) { rat.on = true; rat.x = -80; }
      if (rat.on && !done.gotS) { if (walkTo(rat, S.x - 30, 480, d) && S.mode === 'ground') { done.gotS = t; art.sound('squeak'); rat.carry = true; } }
      if (done.gotS && !done.ratBack) {
        if (walkTo(rat, -140, 380, d)) { rat.on = false; rat.carry = false; }
        if (rat.carry) { S.mode = 'carried'; S.x = rat.x + 4; S.y = GROUND - 26 - 3.5 * B + Math.sin(t * 20) * 3; S.rot = 0.4 + Math.sin(t * 9) * 0.15; }
      }
      // and brings it back, a little crooked
      if (once('ratBack', 15)) { rat.on = true; rat.carry = true; rat.x = -100; }
      if (done.ratBack && !done.sHome) {
        if (rat.carry) {
          S.mode = 'carried'; S.x = rat.x + 4; S.y = GROUND - 26 - 3.5 * B + Math.sin(t * 20) * 3; S.rot = 0.4;
          if (walkTo(rat, S.hx - 10, 380, d)) { rat.carry = false; fly(S, 0.6); art.sound('squeak'); done.sHome = t; }
        }
      }
      if (done.sHome) { if (walkTo(rat, -140, 460, d)) rat.on = false; }
      // a Barbarian and a Troll come to stare each other down
      if (once('fighters', 11.6)) { barb.on = troll.on = true; }
      if (barb.on) { walkTo(barb, W * 0.42, 300, d); walkTo(troll, W * 0.59, 300, d); }
      if (t > 15 && !barb.walk && !troll.walk) {
        var beat = (t - 15) % 3.2;
        barb.hit = beat < 0.2 ? 1 : 0; troll.hit = beat > 1.6 && beat < 1.8 ? 1 : 0;
      }
      if (once('menu', 13.6)) { me.menu = true; if (hooks && hooks.menu) hooks.menu(); }
      if (t - talk.start > 6.5) { talk.start = t + 3; talk.pair = pickOne(BRAG); }
      // now and then a crow flies over
      crow.x -= 170 * d;
      if (t > crow.t) { crow.t = t + 11 + Math.random() * 6; crow.x = W + 40; crow.y = 50 + Math.random() * 90; }
      for (i = fx.length - 1; i >= 0; i--) { var f = fx[i]; f.age += d; f.vy += 300 * d; f.x += f.vx * d; f.y += f.vy * d; if (f.age > f.life) fx.splice(i, 1); }
      if (shake > 0) shake = Math.max(0, shake - d);
    };

    /* Skip straight to the end: everything in its final place and the menu up. */
    me.click = function () {
      if (me.t > 17) return;
      me.t = 17.2;
      letters.forEach(function (l) { l.mode = 'home'; l.x = l.hx; l.y = l.hy; l.rot = l.endRot; l.vy = 0; l.hit = true; });
      ball = null; shake = 0; fx.length = 0;
      ship.x = W * 0.12;
      idiot.on = true; idiot.x = W * 0.86; idiot.face = -1; idiot.walk = false; idiot.cheer = true;
      rat.on = false; rat.carry = false;
      barb.on = troll.on = true; barb.x = W * 0.42; troll.x = W * 0.59; barb.walk = troll.walk = false;
      talk.start = 17.6;
      'fire idiot gotY threw sfall rat gotS ratBack sHome fighters menu'.split(' ').forEach(function (k) { done[k] = done[k] || 1; });
      if (!me.menu) { me.menu = true; if (hooks && hooks.menu) hooks.menu(); }
    };

    me.draw = function () {
      if (!sky) sky = makeSky();
      var t = me.t, i;
      g.save();
      if (shake > 0) g.translate(Math.round((Math.random() - 0.5) * 14 * shake / 0.35), Math.round((Math.random() - 0.5) * 10 * shake / 0.35));
      g.drawImage(sky, 0, 0);
      // clouds drifting
      for (i = 0; i < 4; i++) {
        var cx = ((i * 337 + t * (12 + i * 4)) % (W + 300)) - 150, cy = 70 + i * 48;
        g.fillStyle = i % 2 ? '#5a3a5c' : '#6e4560'; g.fillRect(cx, cy, 120, 14); g.fillRect(cx + 22, cy - 10, 70, 12); g.fillRect(cx + 40, cy + 12, 60, 8);
      }
      // the sea
      g.fillStyle = '#2a5a8a'; g.fillRect(0, SEA, W, H - SEA);
      g.fillStyle = '#3f7ab0'; for (i = 0; i < 40; i++) { var wx = ((i * 131 + t * 30 * (i % 2 ? 1 : -1)) % W + W) % W, wy = SEA + 10 + (i * 37) % (H - SEA - 14); g.fillRect(wx, wy, 18, 3); }
      drawShip(ship.x, SEA + 2 + Math.sin(t * 2) * 2);
      if (ball) { g.fillStyle = '#14110f'; g.fillRect(ball.x - 6, ball.y - 6, 12, 12); g.fillStyle = '#5f626a'; g.fillRect(ball.x - 4, ball.y - 4, 4, 4); }
      // the letters
      for (i = 0; i < letters.length; i++) { var l = letters[i]; if (l.mode !== 'wait' && l.mode !== 'carried') drawGlyph(g, l.ch, l.x, l.y, B, l.rot); }
      // the crowd on the ground
      if (idiot.on) art.fig('idiot', 'good', 0, idiot.x, GROUND, 4, { face: idiot.face, walk: idiot.walk, cheer: idiot.cheer, id: 3 });
      if (Y.mode === 'carried') drawGlyph(g, 'Y', Y.x, Y.y, B, Y.rot);
      if (barb.on) art.fig('barbarian', 'good', 0, barb.x, GROUND, 3, { face: 1, walk: barb.walk, hit: barb.hit, id: 1 });
      if (troll.on) art.fig('troll', 'evil', 0, troll.x, GROUND, 3, { face: -1, walk: troll.walk, hit: troll.hit, id: 2 });
      if (rat.on) {
        var hop = rat.on ? Math.floor(t * 14) % 2 * 3 : 0;
        sprite(g, RAT, RAT_PAL, rat.x - 24, GROUND - 24 - hop, 4, rat.face < 0);
      }
      if (S.mode === 'carried') drawGlyph(g, 'S', S.x, S.y, B, S.rot);
      for (i = 0; i < fx.length; i++) { var f = fx[i]; g.globalAlpha = Math.max(0, 1 - f.age / f.life); g.fillStyle = f.c; var fs = 6 + f.age * 18; g.fillRect(f.x - fs / 2, f.y - fs / 2, fs, fs); }
      g.globalAlpha = 1;
      // the stare-down
      if (barb.on && !barb.walk && !troll.walk && t > talk.start) {
        var tt = t - talk.start, headY = GROUND - 114;
        if (tt < 2.6) bubble(g, barb.x + 10, headY, talk.pair[0]);
        else if (tt > 2.4 && tt < 5.2) bubble(g, troll.x - 10, headY, talk.pair[1]);
      }
      sprite(g, CROW[Math.floor(t * 6) % 2], { k: '#14110f' }, crow.x, crow.y, 4, false);
      g.restore();
      if (!me.menu) {
        g.font = '13px "Trebuchet MS", sans-serif'; g.textAlign = 'right'; g.fillStyle = 'rgba(239,230,210,0.7)';
        g.fillText('Click to skip', W - 16, H - 14);
      }
    };
    return me;
  }

  /* ============ the face-off before a match ============ */
  var TAUNT = {
    demigod: ['Kneel. Or do not. I win either way.', 'Half god. All muscle. No patience.'],
    undead: ['I died once. Did not care for it. Your turn.', 'Bones mend. Your keep will not.'],
    wizard: ['I heal my friends. You, I will just watch.', 'Old, wise, and very hard to kill.'],
    ratking: ['The Rat King has never bathed. Neither will you.', 'Squeak all you like. My rats are listening.'],
    dragon: ['Two minutes to charge. A lifetime to regret it.', 'Small dragon. Big fireball.'],
    darkwizard: ['I throw fire over walls. Bring a bucket.', 'Dark arts. Darker sense of humor.']
  };
  var BACK = { good: ['#1f3a5c', '#5a2626'], evil: ['#33204a', '#5a3a1a'] };

  /* sides: [{ team, alt, hero, heroName, teamName, who }] for the left and right forts. */
  function versus(art, sides, opts) {
    var g = art.ctx, W = art.W, H = art.H, live = !!(opts && opts.live);
    var me = { kind: 'versus', t: 0, done: false, dur: live ? 3.6 : 4.2, blocks: true };
    var lines = sides.map(function (s) { return pickOne(TAUNT[s.hero] || ['Let us begin.']); });
    var slammed = false;
    me.step = function (d) {
      me.t += d;
      if (!slammed && me.t >= 0.45) { slammed = true; art.sound('vs'); }
      if (me.t >= me.dur) me.done = true;
    };
    me.click = function () { if (!live && me.t > 0.35) me.done = true; };
    me.draw = function () {
      var t = me.t, i;
      var c0 = BACK[sides[0].team][sides[0].alt ? 1 : 0], c1 = BACK[sides[1].team][sides[1].alt ? 1 : 0];
      g.save();
      var sk = t > 0.45 && t < 0.7 ? (0.7 - t) / 0.25 : 0;
      if (sk) g.translate(Math.round((Math.random() - 0.5) * 16 * sk), Math.round((Math.random() - 0.5) * 12 * sk));
      g.fillStyle = c1; g.fillRect(-20, -20, W + 40, H + 40);
      g.fillStyle = c0; g.beginPath(); g.moveTo(-20, -20); g.lineTo(W * 0.56, -20); g.lineTo(W * 0.44, H + 20); g.lineTo(-20, H + 20); g.closePath(); g.fill();
      // speed lines
      g.fillStyle = 'rgba(255,255,255,0.06)';
      for (i = 0; i < 18; i++) { var ly = (i * 53) % H, lx = ((i * 211 + t * (i % 2 ? 900 : -900)) % (W + 400) + W + 400) % (W + 400) - 200; g.fillRect(lx, ly, 160 + (i % 3) * 60, 4); }
      g.fillStyle = '#14110f'; g.beginPath(); g.moveTo(W * 0.56 - 6, -20); g.lineTo(W * 0.56 + 6, -20); g.lineTo(W * 0.44 + 6, H + 20); g.lineTo(W * 0.44 - 6, H + 20); g.closePath(); g.fill();
      // the two heroes slide in
      var e = backOut(t / 0.45), feet = Math.round(H * 0.68);
      var lx0 = -220 + (W * 0.25 + 220) * e, rx0 = W + 220 - (W + 220 - W * 0.75) * e;
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(lx0 - 110, feet + 4, 220, 14); g.fillRect(rx0 - 110, feet + 4, 220, 14);
      art.fig(sides[0].hero, sides[0].team, sides[0].alt, Math.round(lx0), feet, 5, { face: 1, id: 1, portrait: true, hit: t > 0.9 && t < 1.05 ? 1 : 0 });
      art.fig(sides[1].hero, sides[1].team, sides[1].alt, Math.round(rx0), feet, 5, { face: -1, id: 2, portrait: true, hit: t > 1.6 && t < 1.75 ? 1 : 0 });
      // VS slams down
      if (t >= 0.45) {
        var sc = Math.max(1, 3.2 - (t - 0.45) * 12), b = Math.round(18 * sc);
        drawGlyph(g, 'V', W / 2 - 3.2 * b, H * 0.42, b, -0.08);
        drawGlyph(g, 'S', W / 2 + 3.2 * b, H * 0.42, b, 0.08);
      }
      // names, then the trash talk typed out
      g.textAlign = 'center';
      [0, 1].forEach(function (k) {
        var cx = k ? W * 0.75 : W * 0.25, show = Math.max(0, Math.min(1, (t - 0.7 - k * 0.15) * 4));
        if (!show) return;
        g.globalAlpha = show;
        g.font = 'bold 34px "Trebuchet MS", sans-serif'; g.fillStyle = '#14110f'; g.fillText(sides[k].heroName.toUpperCase(), cx + 2, feet + 58);
        g.fillStyle = '#ffd76a'; g.fillText(sides[k].heroName.toUpperCase(), cx, feet + 56);
        g.font = '16px "Trebuchet MS", sans-serif'; g.fillStyle = '#efe6d2'; g.fillText(sides[k].teamName + '  ·  ' + sides[k].who, cx, feet + 82);
        var n = Math.floor(Math.max(0, t - 1.0 - k * 0.8) * 42), say = lines[k].slice(0, n);
        if (say) { g.font = 'italic bold 18px "Trebuchet MS", sans-serif'; g.fillStyle = '#fbf6e8'; g.fillText('"' + say + (n < lines[k].length ? '' : '"'), cx, feet + 116); }
        g.globalAlpha = 1;
      });
      g.font = '13px "Trebuchet MS", sans-serif'; g.fillStyle = 'rgba(239,230,210,' + (0.5 + 0.3 * Math.sin(t * 6)).toFixed(2) + ')';
      g.fillText(live ? 'Get ready...' : 'Click to begin', W / 2, H - 18);
      g.restore();
      var fade = Math.max(0, (t - (me.dur - 0.25)) / 0.25);
      if (fade > 0) { g.fillStyle = 'rgba(13,11,10,' + Math.min(1, fade).toFixed(2) + ')'; g.fillRect(0, 0, W, H); }
    };
    return me;
  }

  window.SkirmishIntro = { title: title, versus: versus, TAUNT: TAUNT, BRAG: BRAG, GLYPH: GLYPH };
})();
