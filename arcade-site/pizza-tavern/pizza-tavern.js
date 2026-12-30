// Pizza Tavern: the screen. Draws the room, reads taps, keys and the five menu buttons, plays the sounds.
// The rules are in logic.js. Every shape here is drawn in code (no art files), and all of it is our own.
(function () {
  'use strict';
  const G = window.TAVERN_PIZZA, F = G.FIELD, T = G.TUNE;
  const $ = id => document.getElementById(id);
  const canvas = $('room'), ctx = canvas.getContext('2d');
  const BEST = 'tavern-pizza-tavern-best';
  const K = '#120904'; // the outline color

  let s = G.newGame();
  let mode = 'start';            // start | play | over
  let overAt = 0, cookX = 0, lastSend = -9, sendKind = '', bestBefore = 0; // bestBefore: your best when this game ended, before its score was saved
  let floats = [], splats = [], hurtFlash = 0, healFlash = 0, shake = 0, clock = 0, banner = null;
  let poured = 0, fired = 0;         // beers and pizzas sent this game, for the tab at the end
  let cookSay = null, cookCool = 0, lastCook = ''; // what the cook is saying, and when he may speak again
  let says = [], bells = [];         // what served guests say on their way out, and the bells the Hunchback tips with

  // where things sit in a lane: the guest walks down the left side, their table runs down the right
  const laneX = l => l * F.laneW;
  const guestX = l => laneX(l) + 17;
  const tableX = l => laneX(l) + 37;
  const cookAt = l => laneX(l) + 25;

  // ---------- best score: your own best on record at the Arcade (it follows your account, not the device) ----------
  function best() { return tryStart.best(); }
  function saveBest() { } // the Arcade saves every score when the game ends (tryStart.over)

  // ---------- sounds: a few short beeps, made in code ----------
  let audio = null, soundOn = true;
  function tone(freq, dur, type, vol, slide) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || 0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + dur);
    } catch (e) { }
  }

  // ---------- sizing ----------
  let sx = 1, sy = 1;
  function fit() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr));
    sx = canvas.width / F.w; sy = canvas.height / F.h;
  }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas); else window.addEventListener('resize', fit);
  fit();

  // ---------- small drawing helpers (c is whichever canvas we are drawing on) ----------
  function circle(c, x, y, r, fill, stroke, lw) { c.beginPath(); c.arc(x, y, r, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); } }
  function ellipse(c, x, y, rx, ry, fill) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); }
  function rect(c, x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
  function poly(c, pts, fill, stroke, lw) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); } }
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  // ---------- the five orders. Each one has its own shape and colors so they read at a glance. ----------
  // (x, y) is the middle, k is the size (k = 1 is about 16 room units across)
  function drawMug(c, x, y, k, dark) {
    const body = dark ? '#3b1d0c' : '#f6cf3e', shine = dark ? '#6a3a1a' : '#fff1a8', foam = dark ? '#e3c48e' : '#ffffff', glass = dark ? '#8a5a30' : '#f1ead6';
    c.lineJoin = 'round';
    c.strokeStyle = K; c.lineWidth = 3.2 * k; c.beginPath(); c.arc(x + 4.2 * k, y + 1.5 * k, 3.4 * k, -1.3, 1.3); c.stroke();
    c.strokeStyle = glass; c.lineWidth = 1.6 * k; c.beginPath(); c.arc(x + 4.2 * k, y + 1.5 * k, 3.4 * k, -1.3, 1.3); c.stroke();
    c.fillStyle = body; c.strokeStyle = K; c.lineWidth = 0.9 * k;
    c.beginPath(); c.rect(x - 6 * k, y - 4.5 * k, 10.5 * k, 11.5 * k); c.fill(); c.stroke();
    rect(c, x - 4.6 * k, y - 2.5 * k, 1.8 * k, 8 * k, shine);
    if (dark) { rect(c, x - 6 * k, y - 1 * k, 10.5 * k, 1.2 * k, '#1c0c04'); rect(c, x - 6 * k, y + 4 * k, 10.5 * k, 1.2 * k, '#1c0c04'); } // tankard bands
    c.fillStyle = foam; c.strokeStyle = K; c.lineWidth = 0.9 * k;
    c.beginPath(); c.arc(x - 4.4 * k, y - 4.8 * k, 2.3 * k, 0, 7); c.arc(x - 0.8 * k, y - 5.6 * k, 2.7 * k, 0, 7); c.arc(x + 2.9 * k, y - 4.8 * k, 2.3 * k, 0, 7); c.stroke(); c.fill();
    rect(c, x - 6 * k, y - 4.6 * k, 10.5 * k, 1.4 * k, foam);
  }
  function drawPie(c, x, y, k, kind) {
    circle(c, x, y, 8 * k, '#c4812f', K, 0.9 * k);
    circle(c, x, y, 6.5 * k, kind === 'cheese' ? '#ffdc5e' : '#ffd24a');
    if (kind === 'cheese') {
      // plain pie: only the cut lines and a little shine
      c.strokeStyle = '#e0a52c'; c.lineWidth = 0.7 * k; c.beginPath();
      for (let i = 0; i < 3; i++) { const a = i * 1.047 + 0.3; c.moveTo(x - Math.cos(a) * 6.3 * k, y - Math.sin(a) * 6.3 * k); c.lineTo(x + Math.cos(a) * 6.3 * k, y + Math.sin(a) * 6.3 * k); }
      c.stroke();
      circle(c, x - 2.4 * k, y - 2.6 * k, 1.1 * k, '#fff3b8'); circle(c, x + 2.8 * k, y + 1.6 * k, 0.8 * k, '#fff3b8');
    } else if (kind === 'pepperoni') {
      // five big red rounds
      const at = [[0, 0], [-3.3, -3], [3.4, -2.6], [-2.8, 3.4], [3.2, 3.3]];
      for (const p of at) circle(c, x + p[0] * k, y + p[1] * k, 2 * k, '#c81e1e', '#7a0f0f', 0.5 * k);
    } else {
      // supreme: green pepper strips, black olive rings and red bits, all mixed up
      c.lineCap = 'round'; c.strokeStyle = '#2f9e3a'; c.lineWidth = 1.5 * k; c.beginPath();
      c.moveTo(x - 4.6 * k, y - 2.2 * k); c.lineTo(x - 1.6 * k, y - 4.2 * k); c.moveTo(x + 1.2 * k, y + 4.6 * k); c.lineTo(x + 4.4 * k, y + 2.4 * k); c.moveTo(x - 4.4 * k, y + 2.6 * k); c.lineTo(x - 1.4 * k, y + 3.6 * k); c.moveTo(x + 1.6 * k, y - 4.6 * k); c.lineTo(x + 4.6 * k, y - 2.4 * k); c.stroke();
      for (const p of [[-0.6, -0.8], [3.6, 0.2], [-3.4, 0.6]]) circle(c, x + p[0] * k, y + p[1] * k, 1.3 * k, null, '#141414', 1 * k);
      for (const p of [[1.2, -2.2], [-1.6, 1.8], [1.6, 1.8], [-2.6, -4.6]]) circle(c, x + p[0] * k, y + p[1] * k, 0.9 * k, '#c81e1e');
    }
  }
  function drawOrder(c, kind, x, y, k) { if (kind === 'light' || kind === 'dark') drawMug(c, x, y, k, kind === 'dark'); else drawPie(c, x, y, k, kind); }

  // ---------- the rooms: one for each place, each drawn once ----------
  const BG = 3;
  function paintRoom(key) {
    const cv = document.createElement('canvas'); cv.width = F.w * BG; cv.height = F.h * BG;
    const b = cv.getContext('2d'); b.scale(BG, BG);
    let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const top = F.topY, bot = F.counterY, len = bot - top;
    // a doorway for one lane: an arch in the back wall
    const door = (x, frame, from, to, w) => {
      b.fillStyle = frame; b.beginPath(); b.moveTo(x - w, top); b.lineTo(x - w, 14); b.arc(x, 14, w, Math.PI, 0); b.lineTo(x + w, top); b.fill();
      const glow = b.createLinearGradient(0, 4, 0, top); glow.addColorStop(0, from); glow.addColorStop(1, to);
      b.fillStyle = glow; b.beginPath(); b.moveTo(x - w + 2.5, top); b.lineTo(x - w + 2.5, 14); b.arc(x, 14, w - 2.5, Math.PI, 0); b.lineTo(x + w - 2.5, top); b.fill();
    };
    // one long table: top, light edge, dark edge
    const table = (l, face, lite, dark) => {
      const x = tableX(l) - 8;
      rect(b, x + 2, top + 6, 16, len - 2, '#00000040');
      rect(b, x, top + 4, 16, len - 2, face); rect(b, x, top + 4, 2, len - 2, lite); rect(b, x + 14, top + 4, 2, len - 2, dark);
      return x;
    };
    const laneLines = col => { for (let l = 1; l < F.lanes; l++) rect(b, laneX(l), top, 1, len, col); };

    if (key === 'market') {
      // Goblin Market: an open-air night market. Trodden dirt, crate tables, striped tents, green lanterns.
      rect(b, 0, 0, F.w, F.h, '#4f4127');
      for (let i = 0; i < 260; i++) rect(b, r() * F.w, top + r() * len, 1 + r() * 3, 1, r() < 0.5 ? '#ffffff10' : '#00000026');
      for (let i = 0; i < 46; i++) { const x = r() * F.w, y = top + 8 + r() * (len - 10); rect(b, x, y, 1, 3, '#4f8a2e'); rect(b, x + 1.5, y + 1, 1, 2, '#6aa83a'); rect(b, x - 1.5, y + 1, 1, 2, '#3f6f24'); }
      for (let i = 0; i < 26; i++) ellipse(b, r() * F.w, top + 8 + r() * (len - 10), 1.6, 1, r() < 0.5 ? '#8a8272' : '#6b6456');
      for (let l = 0; l < F.lanes; l++) { // tables made of crates pushed together
        const x = table(l, '#a8813f', '#c9a25a', '#6e5024');
        for (let y = top + 4; y < bot; y += 18) { rect(b, x, y, 16, 1, '#5a3f1a'); rect(b, x + 5, y + 1, 1, 17, '#5a3f1a66'); rect(b, x + 10, y + 1, 1, 17, '#5a3f1a66'); rect(b, x + 1, y + 2, 1.5, 1.5, '#3a2a12'); rect(b, x + 13.5, y + 2, 1.5, 1.5, '#3a2a12'); }
      }
      laneLines('#00000026');
      // the back: a night sky over a row of stalls
      const sky = b.createLinearGradient(0, 0, 0, top); sky.addColorStop(0, '#101a2e'); sky.addColorStop(1, '#24304a');
      b.fillStyle = sky; b.fillRect(0, 0, F.w, top);
      for (let i = 0; i < 26; i++) rect(b, r() * F.w, r() * 12, 1, 1, '#ffffff99');
      rect(b, 0, 20, F.w, top - 20, '#5a3d1e'); for (let x = 0; x < F.w; x += 7) { rect(b, x, 20, 1, top - 20, '#00000045'); poly(b, [x, 20, x + 3.5, 16, x + 7, 20], '#5a3d1e'); }
      for (let l = 0; l < F.lanes; l++) {
        const x = guestX(l);
        rect(b, x - 11, 12, 22, top - 12, '#2a1c0e'); const glow = b.createLinearGradient(0, 12, 0, top); glow.addColorStop(0, '#0a0d08'); glow.addColorStop(1, '#3a3a16'); b.fillStyle = glow; b.fillRect(x - 9, 14, 18, top - 14);
        // striped awning
        for (let i = 0; i < 6; i++) poly(b, [x - 14 + i * 4.7, 6, x - 14 + (i + 1) * 4.7, 6, x - 16 + (i + 1) * 5.4, 15, x - 16 + i * 5.4, 15], i % 2 ? '#efe6cf' : '#3f8f3a');
        for (let i = 0; i < 6; i++) { b.fillStyle = i % 2 ? '#efe6cf' : '#3f8f3a'; b.beginPath(); b.arc(x - 16 + i * 5.4 + 2.7, 15, 2.7, 0, Math.PI); b.fill(); }
        // a green lantern on a pole
        const tx = tableX(l); rect(b, tx - 0.75, 8, 1.5, 22, '#2a1c0e'); circle(b, tx, 15, 7, '#8dff6a1c'); rrect(b, tx - 3, 11, 6, 8, 2); b.fillStyle = '#5fd24a'; b.fill(); rect(b, tx - 1.2, 13, 2.4, 4, '#e6ffb0'); rect(b, tx - 3.5, 10, 7, 1.5, '#2a1c0e'); rect(b, tx - 3.5, 18.5, 7, 1.5, '#2a1c0e');
      }
      rect(b, 0, top, F.w, 3, '#00000055');
      // your stall: a plank counter with a striped cloth front
      rect(b, 0, bot + 18, F.w, F.h - bot - 18, '#3a2e1a'); for (let i = 0; i < 60; i++) rect(b, r() * F.w, bot + 19 + r() * 34, 2, 1, '#00000030');
      rect(b, 0, bot + 3, F.w, 15, '#a8813f'); rect(b, 0, bot + 3, F.w, 3, '#c9a25a');
      for (let x = 0; x < F.w; x += 10) rect(b, x, bot + 9, 10, 9, (x / 10) % 2 ? '#efe6cf' : '#3f8f3a');
      rect(b, 0, bot + 8, F.w, 1, '#00000050'); rect(b, 0, bot + 1, F.w, 2, '#00000050');
    } else if (key === 'tower') {
      // Wizard Tower: cold blue flagstones, a rune circle, starry windows, crystal lamps.
      rect(b, 0, 0, F.w, F.h, '#2a2b4e');
      for (let y = top, row = 0; y < bot; y += 15, row++) { rect(b, 0, y, F.w, 1, '#00000045'); for (let x = (row % 2) * 12.5; x < F.w; x += 25) rect(b, x, y, 1, 15, '#00000045'); for (let i = 0; i < 5; i++) rect(b, r() * F.w, y + 2 + r() * 11, 3 + r() * 5, 1, r() < 0.5 ? '#ffffff0d' : '#00000024'); }
      b.strokeStyle = '#7fe8ff30'; b.lineWidth = 1.2; for (const R of [58, 50, 30]) { b.beginPath(); b.arc(F.w / 2, top + len / 2, R, 0, 7); b.stroke(); }
      b.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2.513, x = F.w / 2 + Math.cos(a) * 50, y = top + len / 2 + Math.sin(a) * 50; if (i) b.lineTo(x, y); else b.moveTo(x, y); } b.closePath(); b.stroke();
      for (let i = 0; i < 10; i++) { const a = i * 0.628, x = F.w / 2 + Math.cos(a) * 54, y = top + len / 2 + Math.sin(a) * 54; rect(b, x - 1, y - 1.5, 2, 3, '#7fe8ff40'); rect(b, x - 1.5, y - 0.5, 3, 1, '#7fe8ff40'); }
      for (let l = 0; l < F.lanes; l++) { // dark tables with a glowing edge
        const x = table(l, '#3b2a5c', '#7fe8ffaa', '#1e1436');
        for (let y = top + 20; y < bot; y += 22) { rect(b, x + 2, y, 12, 1, '#1e143688'); poly(b, [x + 8, y - 9, x + 10, y - 6, x + 8, y - 3, x + 6, y - 6], '#7fe8ff38'); }
      }
      laneLines('#00000030');
      // the back wall: dark brick, stars through tall windows
      rect(b, 0, 0, F.w, top, '#1c1a3a');
      for (let y = 0; y < top; y += 7) { rect(b, 0, y, F.w, 1, '#00000050'); for (let x = (y / 7 % 2) * 9; x < F.w; x += 18) rect(b, x, y, 1, 7, '#00000050'); }
      for (let l = 0; l < F.lanes; l++) {
        door(guestX(l), '#0e0c22', '#0a0618', '#5a2f9a', 12);
        const tx = tableX(l);
        b.fillStyle = '#070a1c'; b.beginPath(); b.moveTo(tx - 5, 27); b.lineTo(tx - 5, 10); b.arc(tx, 10, 5, Math.PI, 0); b.lineTo(tx + 5, 27); b.fill();
        for (let i = 0; i < 5; i++) rect(b, tx - 4 + r() * 7, 7 + r() * 18, 1, 1, i % 2 ? '#ffffffcc' : '#7fe8ff');
        rect(b, tx - 0.4, 5, 0.8, 22, '#1c1a3a'); rect(b, tx - 5, 17, 10, 0.8, '#1c1a3a');
        // a floating crystal lamp
        circle(b, tx, 30, 6, '#7fe8ff22'); poly(b, [tx, 25.5, tx + 2.6, 30, tx, 34, tx - 2.6, 30], '#7fe8ff', '#e8fbff', 0.5);
      }
      rect(b, 0, top, F.w, 3, '#00000066');
      // the counter: dark stone with a glowing trim, and a kitchen of blue tiles
      rect(b, 0, bot + 18, F.w, F.h - bot - 18, '#1a1936');
      for (let x = 0; x < F.w; x += 12) rect(b, x, bot + 18, 1, F.h, '#00000040'); for (let y = bot + 18; y < F.h; y += 12) rect(b, 0, y, F.w, 1, '#00000040');
      rect(b, 0, bot + 3, F.w, 15, '#3b2a5c'); rect(b, 0, bot + 3, F.w, 3, '#7fe8ff'); rect(b, 0, bot + 14, F.w, 4, '#1e1436');
      for (let x = 12; x < F.w; x += 25) poly(b, [x, bot + 8, x + 2, bot + 10.5, x, bot + 13, x - 2, bot + 10.5], '#7fe8ff66');
      rect(b, 0, bot + 1, F.w, 2, '#00000050');
    } else if (key === 'castle') {
      // Castle Hall: a checkered marble floor, banquet tables with white cloths, banners and gold everywhere.
      const sq = F.laneW / 4;
      for (let y = top, row = 0; y < bot; y += sq, row++) for (let x = 0, col = 0; x < F.w; x += sq, col++) rect(b, x, y, sq, Math.min(sq, bot - y), (row + col) % 2 ? '#3c3a48' : '#cfc7b6');
      for (let i = 0; i < 90; i++) rect(b, r() * F.w, top + r() * len, 2 + r() * 4, 1, '#ffffff12');
      rect(b, 0, top, F.w, len, '#1a102a2e'); // a little shade so guests and orders stand out
      for (let l = 0; l < F.lanes; l++) { // long tables under white cloths with a gold hem
        const x = table(l, '#f1ece0', '#fffdf6', '#c9c1ae');
        rect(b, x + 0.8, top + 4, 1, len - 2, '#d9a92e'); rect(b, x + 14.2, top + 4, 1, len - 2, '#d9a92e');
        for (let y = top + 24; y < bot; y += 30) { rect(b, x + 3, y, 10, 0.8, '#c9c1ae'); circle(b, x + 8, y - 12, 1.6, '#d9a92e'); circle(b, x + 8, y - 12, 0.7, '#fff3b8'); }
      }
      // the back wall: big grey blocks, a gold-framed arch for each lane, a red banner beside it
      rect(b, 0, 0, F.w, top, '#7a7c86');
      for (let y = 0; y < top; y += 9) { rect(b, 0, y, F.w, 1, '#00000038'); for (let x = (y / 9 % 2) * 12; x < F.w; x += 24) rect(b, x, y, 1, 9, '#00000038'); }
      for (let x = 0; x < F.w; x += 10) rect(b, x, 0, 5, 3, '#00000030'); // battlements
      for (let l = 0; l < F.lanes; l++) {
        door(guestX(l), '#d9a92e', '#1a0a0a', '#7a1f24', 12);
        const tx = tableX(l);
        rect(b, tx - 6, 5, 12, 1.5, '#d9a92e'); poly(b, [tx - 5, 6.5, tx + 5, 6.5, tx + 5, 26, tx, 30, tx - 5, 26], '#a81e28', '#5e0f15', 0.6);
        rect(b, tx - 5, 9, 10, 1.2, '#d9a92e'); poly(b, [tx - 3, 19, tx - 3, 14, tx - 1.5, 16, tx, 13.5, tx + 1.5, 16, tx + 3, 14, tx + 3, 19], '#f2c14e'); // a little crown on the banner
      }
      rect(b, 0, top, F.w, 3, '#00000055');
      // the counter: white marble with gold trim, and a small checkered kitchen floor
      for (let y = bot + 18, row = 0; y < F.h; y += 6, row++) for (let x = 0, col = 0; x < F.w; x += 6, col++) rect(b, x, y, 6, 6, (row + col) % 2 ? '#2c2a36' : '#8f897c');
      rect(b, 0, bot + 18, F.w, F.h - bot - 18, '#0000004d');
      rect(b, 0, bot + 3, F.w, 15, '#e9e3d6'); rect(b, 0, bot + 3, F.w, 3, '#f2c14e'); rect(b, 0, bot + 14, F.w, 4, '#b9b1a0'); rect(b, 0, bot + 13, F.w, 1, '#d9a92e');
      for (let i = 0; i < 18; i++) rect(b, r() * F.w, bot + 7 + r() * 5, 4 + r() * 8, 0.6, '#b9b1a0');
      rect(b, 0, bot + 1, F.w, 2, '#00000050');
    } else {
      // Motley Tavern: floorboards, four long tables, a stone back wall with torches.
      rect(b, 0, 0, F.w, F.h, '#3a2414');
      for (let y = top; y < bot; y += 11) { rect(b, 0, y, F.w, 1, '#00000035'); for (let i = 0; i < 4; i++) rect(b, r() * F.w, y + 1, 1, 10, '#00000028'); }
      for (let i = 0; i < 160; i++) rect(b, r() * F.w, top + r() * len, 2 + r() * 5, 1, r() < 0.5 ? '#ffffff0a' : '#00000020');
      for (let l = 0; l < F.lanes; l++) { const x = table(l, '#8f5e31', '#b07a44', '#5e3a1a'); for (let y = top + 20; y < bot; y += 22) rect(b, x + 2, y, 12, 1, '#5e3a1a88'); }
      laneLines('#00000030');
      rect(b, 0, 0, F.w, top, '#51463c');
      for (let y = 0; y < top; y += 7) { rect(b, 0, y, F.w, 1, '#00000040'); for (let x = (y / 7 % 2) * 9; x < F.w; x += 18) rect(b, x, y, 1, 7, '#00000040'); }
      for (let l = 0; l < F.lanes; l++) {
        door(guestX(l), '#2a2019', '#0a0604', '#4a2a10', 12);
        const tx = tableX(l); // a torch beside each door
        rect(b, tx - 1, 16, 2, 9, '#3d2a14'); circle(b, tx, 13, 6, '#ffb03a22'); circle(b, tx, 14, 3, '#ff8a1e'); circle(b, tx, 14.8, 1.6, '#ffe08a');
      }
      rect(b, 0, top, F.w, 3, '#00000055');
      rect(b, 0, bot + 18, F.w, F.h - bot - 18, '#2a1a0e');
      for (let x = 0; x < F.w; x += 12) rect(b, x, bot + 18, 1, F.h, '#00000030');
      for (let y = bot + 18; y < F.h; y += 12) rect(b, 0, y, F.w, 1, '#00000030');
      rect(b, 0, bot + 3, F.w, 15, '#6b4423'); rect(b, 0, bot + 3, F.w, 3, '#b07a44'); rect(b, 0, bot + 14, F.w, 4, '#4a2c16');
      for (let x = 12; x < F.w; x += 25) rect(b, x, bot + 6, 1, 8, '#4a2c1688');
      rect(b, 0, bot + 1, F.w, 2, '#00000050');
    }
    return cv;
  }
  const ROOMS = G.PLACES.map(p => paintRoom(p.key));

  // ---------- the guests ----------
  function drawGuest(g) {
    const walking = g.state === 'walk', angry = g.state === 'angry';
    let x = guestX(g.lane), y = g.y;
    if (angry) x += Math.sin(clock * 45) * 1.2;
    const sw = walking ? Math.sin(g.wob) * 1.6 : 0, bob = walking ? Math.abs(Math.cos(g.wob)) * 1 : 0;
    const c = ctx;
    if (g.type !== 'king') ellipse(c, x, y, 8, 2.6, '#00000055');
    const legs = col => { rect(c, x - 4, y - 6 - Math.max(0, sw), 3, 6, col); rect(c, x + 1, y - 6 - Math.max(0, -sw), 3, 6, col); };
    if (g.type === 'goblin') {
      legs('#3d2a14');
      c.fillStyle = '#8a5a2b'; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.rect(x - 6, y - 16 - bob, 12, 11); c.fill(); c.stroke();
      rect(c, x - 6, y - 9 - bob, 12, 2, '#3d2a14');
      const hy = y - 21 - bob;
      poly(c, [x - 5, hy - 3, x - 13, hy - 5, x - 5, hy + 2], '#5c9a3a', K, 0.8); poly(c, [x + 5, hy - 3, x + 13, hy - 5, x + 5, hy + 2], '#5c9a3a', K, 0.8);
      circle(c, x, hy, 6, '#5c9a3a', K, 0.8);
      rect(c, x - 4.5, hy - 2.5, 3.2, 3, '#f2d14e'); rect(c, x + 1.3, hy - 2.5, 3.2, 3, '#f2d14e'); rect(c, x - 3, hy - 1.6, 1.3, 1.8, K); rect(c, x + 2.5, hy - 1.6, 1.3, 1.8, K);
      rect(c, x - 3, hy + 2.4, 6, 1.6, '#3a0d12'); rect(c, x - 3, hy + 2.4, 1.2, 2.2, '#fff8e8'); rect(c, x + 1.8, hy + 2.4, 1.2, 2.2, '#fff8e8');
    } else if (g.type === 'village_idiot') {
      legs('#5a4630');
      c.fillStyle = '#7a8f4a'; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.rect(x - 6, y - 16 - bob, 12, 11); c.fill(); c.stroke();
      const hy = y - 21 - bob;
      circle(c, x, hy, 6, '#f0b890', K, 0.8);
      poly(c, [x - 4.5, hy - 10, x + 4.5, hy - 10, x + 6, hy - 3.5, x - 6, hy - 3.5], '#9aa3ad', K, 0.8); rect(c, x - 7.5, hy - 4.2, 15, 2, '#6b737c'); // the bucket
      circle(c, x - 2.6, hy - 0.2, 1.9, '#fff'); circle(c, x + 2.6, hy - 0.2, 1.9, '#fff'); circle(c, x - 3.3, hy + 0.3, 0.9, K); circle(c, x + 3.2, hy - 0.8, 0.9, K);
      c.fillStyle = '#8a1f2b'; c.beginPath(); c.arc(x, hy + 2.4, 3, 0, Math.PI); c.fill(); rect(c, x - 1.5, hy + 2.4, 3, 1, '#fff8e8');
    } else if (g.type === 'rogue') {
      const hy = y - 21 - bob;
      poly(c, [x - 5, hy + 3, x + 5, hy + 3, x + 8.5, y - 1, x - 8.5, y - 1], '#4a3570', K, 0.8);
      c.strokeStyle = '#2e2148'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 2 + sw * 0.5, hy + 8); c.lineTo(x - 4 + sw, y - 2); c.moveTo(x + 2 + sw * 0.5, hy + 8); c.lineTo(x + 4 + sw, y - 2); c.stroke();
      poly(c, [x - 4, hy - 4, x + 1.5, hy - 10, x + 4.5, hy - 4], '#4a3570', K, 0.8);
      circle(c, x, hy, 6.6, '#4a3570', K, 0.8);
      ellipse(c, x, hy + 0.6, 4.2, 4.4, '#0d0a14');
      rect(c, x - 3, hy - 0.6, 2, 1.5, '#f2c14e'); rect(c, x + 1, hy - 0.6, 2, 1.5, '#f2c14e');
    } else if (g.type === 'war_orc') {
      legs('#2a2a2e');
      c.fillStyle = '#7a2f22'; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.rect(x - 7.5, y - 17 - bob, 15, 12); c.fill(); c.stroke(); // wide leather armor
      rect(c, x - 7.5, y - 9 - bob, 15, 2, '#2a2a2e'); rect(c, x - 1.5, y - 9.5 - bob, 3, 3, '#c9a86a');
      circle(c, x - 8, y - 15 - bob, 2.6, '#8a8f98', K, 0.6); circle(c, x + 8, y - 15 - bob, 2.6, '#8a8f98', K, 0.6); // shoulder plates
      const hy = y - 22 - bob;
      circle(c, x, hy, 6.4, '#6f8a4a', K, 0.8);
      c.fillStyle = '#8a8f98'; c.strokeStyle = K; c.beginPath(); c.arc(x, hy - 1, 6.6, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); rect(c, x - 0.8, hy - 9.5, 1.6, 3, '#8a8f98'); // iron cap
      rect(c, x - 4.4, hy - 0.4, 3.4, 1.3, K); rect(c, x + 1, hy - 0.4, 3.4, 1.3, K); rect(c, x - 3.4, hy + 0.3, 1.2, 1.2, '#e5484d'); rect(c, x + 2.2, hy + 0.3, 1.2, 1.2, '#e5484d');
      rect(c, x - 3.4, hy + 3.4, 6.8, 1.2, '#3a2a1a'); poly(c, [x - 3.6, hy + 4, x - 2.2, hy + 4, x - 2.9, hy + 0.8], '#fff8e8'); poly(c, [x + 3.6, hy + 4, x + 2.2, hy + 4, x + 2.9, hy + 0.8], '#fff8e8'); // tusks
    } else if (g.type === 'barbarian') {
      legs('#c98f66');
      rect(c, x - 4.6, y - 2, 3.8, 2, '#5a3a1c'); rect(c, x + 0.8, y - 2, 3.8, 2, '#5a3a1c'); // fur boots
      c.fillStyle = '#d9a077'; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.rect(x - 7, y - 17 - bob, 14, 9); c.fill(); c.stroke(); // bare chest
      rect(c, x - 0.4, y - 16 - bob, 0.8, 5, '#b07a52'); rect(c, x - 4.5, y - 12.6 - bob, 9, 0.8, '#b07a52');
      poly(c, [x - 7, y - 17 - bob, x - 4, y - 17 - bob, x + 7, y - 9 - bob, x + 7, y - 11.5 - bob], '#5a3a1c'); // a strap across
      c.fillStyle = '#8a5a2b'; c.strokeStyle = K; c.beginPath(); c.moveTo(x - 7, y - 8.5 - bob); c.lineTo(x + 7, y - 8.5 - bob); c.lineTo(x + 6, y - 4.5); c.lineTo(x + 3, y - 6); c.lineTo(x, y - 4); c.lineTo(x - 3, y - 6); c.lineTo(x - 6, y - 4.5); c.closePath(); c.fill(); c.stroke(); // fur kilt
      rect(c, x - 7, y - 9.4 - bob, 14, 1.6, '#3d2a14'); circle(c, x, y - 8.6 - bob, 1.3, '#f2c14e');
      const hy = y - 22 - bob;
      circle(c, x, hy, 6, '#d9a077', K, 0.8);
      c.fillStyle = '#c2491d'; c.strokeStyle = K; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x - 5.6, hy + 0.6); c.lineTo(x + 5.6, hy + 0.6); c.lineTo(x + 3.4, hy + 7); c.lineTo(x, hy + 8.6); c.lineTo(x - 3.4, hy + 7); c.closePath(); c.fill(); c.stroke(); // a big red beard
      rect(c, x - 2.2, hy + 2.6, 4.4, 1, '#3a0d12');
      c.fillStyle = '#8a8f98'; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.arc(x, hy - 1.4, 6.4, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); rect(c, x - 6.4, hy - 2.4, 12.8, 1.4, '#5e636c');
      poly(c, [x - 6, hy - 3.5, x - 11, hy - 9.5, x - 4.4, hy - 6.4], '#f4ecd8', K, 0.6); poly(c, [x + 6, hy - 3.5, x + 11, hy - 9.5, x + 4.4, hy - 6.4], '#f4ecd8', K, 0.6); // horns
      rect(c, x - 3.8, hy - 0.8, 2.6, 1.4, K); rect(c, x + 1.2, hy - 0.8, 2.6, 1.4, K); rect(c, x - 4.4, hy - 1.9, 3.4, 0.9, '#8a2f12'); rect(c, x + 1, hy - 1.9, 3.4, 0.9, '#8a2f12');
    } else if (g.type === 'dark_wizard' || g.type === 'red_mage') {
      const dark = g.type === 'dark_wizard', robe = dark ? '#1f1a24' : '#b3262b', trim = dark ? '#7a3fd0' : '#f2c14e', hy = y - 21 - bob;
      poly(c, [x - 5, hy + 3, x + 5, hy + 3, x + 8, y - 1, x - 8, y - 1], robe, K, 0.8);
      rect(c, x - 7.4, y - 3.6, 14.8, 1.6, trim); rect(c, x - 0.8, hy + 5, 1.6, 12, trim);
      c.strokeStyle = dark ? '#000000' : '#7a1218'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 3 + sw * 0.5, hy + 9); c.lineTo(x - 4.5 + sw, y - 4); c.moveTo(x + 3 + sw * 0.5, hy + 9); c.lineTo(x + 4.5 + sw, y - 4); c.stroke();
      circle(c, x, hy, 5.6, dark ? '#b9b3a6' : '#f0b890', K, 0.8);
      if (dark) { // a tall black hat, green eyes, a long grey beard
        poly(c, [x - 8.5, hy - 3, x + 8.5, hy - 3, x + 2.5, hy - 5.5, x + 4, hy - 16, x - 3.5, hy - 5.5], robe, K, 0.8); rect(c, x - 4, hy - 6.4, 7.4, 1.6, trim);
        rect(c, x - 3.4, hy - 1.4, 2.2, 1.6, '#7dff5a'); rect(c, x + 1.2, hy - 1.4, 2.2, 1.6, '#7dff5a');
        poly(c, [x - 4.2, hy + 1.6, x + 4.2, hy + 1.6, x + 1.2, hy + 10, x - 1.2, hy + 10], '#8d8a94', K, 0.5);
      } else { // a red hood with a gold rim, and a small flame in one hand
        c.fillStyle = robe; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.arc(x, hy - 0.6, 6.6, Math.PI * 0.95, Math.PI * 0.05); c.lineTo(x + 2, hy - 9.5); c.closePath(); c.fill(); c.stroke();
        c.strokeStyle = trim; c.lineWidth = 1.1; c.beginPath(); c.arc(x, hy, 5.2, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
        rect(c, x - 3, hy - 0.4, 1.6, 1.7, K); rect(c, x + 1.6, hy - 0.4, 1.6, 1.7, K); rect(c, x - 1.8, hy + 2.8, 3.6, 0.9, '#7a3a2a');
        if (!g.got.length) { const fy = y - 11 - bob + Math.sin(clock * 9 + g.id) * 0.8; circle(c, x - 9, fy, 2.6, '#ff8a1e'); circle(c, x - 9, fy + 0.5, 1.4, '#ffe08a'); poly(c, [x - 10.6, fy - 1.4, x - 9, fy - 5, x - 7.4, fy - 1.4], '#ff8a1e'); }
      }
    } else if (g.type === 'jester') {
      rect(c, x - 4, y - 6 - Math.max(0, sw), 3, 6, '#b3262b'); rect(c, x + 1, y - 6 - Math.max(0, -sw), 3, 6, '#f2c14e');
      rect(c, x - 6, y - 16 - bob, 6, 11, '#f2c14e'); rect(c, x, y - 16 - bob, 6, 11, '#b3262b'); // motley: one half each color
      c.strokeStyle = K; c.lineWidth = 0.8; c.strokeRect(x - 6, y - 16 - bob, 12, 11);
      for (let i = 0; i < 4; i++) poly(c, [x - 6 + i * 3, y - 16 - bob, x - 3 + i * 3, y - 16 - bob, x - 4.5 + i * 3, y - 13 - bob], '#fffaf0'); // a ruff collar
      const hy = y - 21 - bob;
      poly(c, [x - 5, hy - 2, x - 11, hy - 9, x - 1, hy - 6], '#b3262b', K, 0.8); poly(c, [x + 5, hy - 2, x + 11, hy - 9, x + 1, hy - 6], '#f2c14e', K, 0.8); poly(c, [x - 3, hy - 4, x, hy - 12, x + 3, hy - 4], '#2f9e3a', K, 0.8);
      circle(c, x - 11, hy - 9, 1.5, '#ffe08a', K, 0.5); circle(c, x + 11, hy - 9, 1.5, '#ffe08a', K, 0.5); circle(c, x, hy - 12, 1.5, '#ffe08a', K, 0.5); // bells
      circle(c, x, hy, 5.6, '#f6e3d0', K, 0.8);
      rect(c, x - 3, hy - 1.4, 1.6, 2.2, K); rect(c, x + 1.5, hy - 1.4, 1.6, 2.2, K); circle(c, x - 3.6, hy + 1.8, 1, '#ff9aa0'); circle(c, x + 3.6, hy + 1.8, 1, '#ff9aa0');
      c.fillStyle = '#b3262b'; c.beginPath(); c.arc(x, hy + 1.8, 2.8, 0, Math.PI); c.fill();
    } else if (g.type === 'castle_guard') {
      legs('#5a5f6a');
      c.fillStyle = '#2a4fa0'; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.rect(x - 6.5, y - 16 - bob, 13, 11); c.fill(); c.stroke(); // blue tabard over mail
      rect(c, x - 6.5, y - 16 - bob, 2, 11, '#9aa3ad'); rect(c, x + 4.5, y - 16 - bob, 2, 11, '#9aa3ad');
      poly(c, [x - 2.4, y - 9.5 - bob, x - 2.4, y - 13 - bob, x - 1.2, y - 11.6 - bob, x, y - 13.6 - bob, x + 1.2, y - 11.6 - bob, x + 2.4, y - 13 - bob, x + 2.4, y - 9.5 - bob], '#f2c14e');
      rect(c, x + 8.4, y - 31 - bob, 1.2, 30, '#6b4423'); poly(c, [x + 7, y - 31 - bob, x + 9, y - 37 - bob, x + 11, y - 31 - bob], '#c9d0d8', K, 0.5); // a spear
      const hy = y - 21 - bob;
      circle(c, x, hy, 5.6, '#e8b48c', K, 0.8);
      c.fillStyle = '#aab2bc'; c.strokeStyle = K; c.beginPath(); c.arc(x, hy - 0.6, 6.4, Math.PI, 0); c.lineTo(x + 6.4, hy + 1.5); c.lineTo(x + 4, hy + 1.5); c.lineTo(x + 4, hy - 1); c.lineTo(x - 4, hy - 1); c.lineTo(x - 4, hy + 1.5); c.lineTo(x - 6.4, hy + 1.5); c.closePath(); c.fill(); c.stroke();
      rect(c, x - 0.7, hy - 1, 1.4, 3.6, '#aab2bc'); rect(c, x - 0.8, hy - 9.6, 1.6, 3, '#b3262b'); // nose guard and a red plume
      rect(c, x - 3, hy + 0.2, 1.5, 1.4, K); rect(c, x + 1.5, hy + 0.2, 1.5, 1.4, K); rect(c, x - 2, hy + 3, 4, 0.9, '#7a3a2a');
    } else if (g.type === 'king') {
      // the King: bigger than anyone, red robe with a white fur trim, white beard, gold crown
      ellipse(c, x, y, 10, 3, '#00000055');
      const hy = y - 25 - bob;
      poly(c, [x - 6, hy + 4, x + 6, hy + 4, x + 10.5, y - 1, x - 10.5, y - 1], '#a81e28', K, 0.8);
      rect(c, x - 10, y - 4, 20, 3, '#fffaf0'); for (let i = 0; i < 5; i++) rect(c, x - 8.4 + i * 4, y - 3.2, 1.2, 1.4, K);
      rect(c, x - 2.2, hy + 5, 4.4, 17, '#fffaf0'); for (let i = 0; i < 4; i++) rect(c, x - 0.6, hy + 7 + i * 4, 1.2, 1.4, K);
      c.strokeStyle = '#6e1218'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 5 + sw * 0.4, hy + 10); c.lineTo(x - 7 + sw * 0.8, y - 5); c.moveTo(x + 5 + sw * 0.4, hy + 10); c.lineTo(x + 7 + sw * 0.8, y - 5); c.stroke();
      circle(c, x, hy, 6.6, '#f0b890', K, 0.8);
      poly(c, [x - 5.6, hy + 1, x + 5.6, hy + 1, x + 3, hy + 9, x, hy + 11, x - 3, hy + 9], '#fffaf0', K, 0.6); rect(c, x - 3.6, hy + 1.4, 7.2, 1.6, '#e9dcc0');
      rect(c, x - 3.6, hy - 2, 1.8, 2, K); rect(c, x + 1.8, hy - 2, 1.8, 2, K); rect(c, x - 4.2, hy - 3.6, 3, 0.9, '#fffaf0'); rect(c, x + 1.2, hy - 3.6, 3, 0.9, '#fffaf0');
      poly(c, [x - 6.4, hy - 4.4, x - 6.4, hy - 11.5, x - 3.2, hy - 8, x, hy - 12.5, x + 3.2, hy - 8, x + 6.4, hy - 11.5, x + 6.4, hy - 4.4], '#f2c14e', K, 0.8);
      rect(c, x - 6.4, hy - 6, 12.8, 1.8, '#d9a92e'); circle(c, x, hy - 6.6, 1.1, '#e5484d'); circle(c, x - 4, hy - 5.6, 0.8, '#3fa7ff'); circle(c, x + 4, hy - 5.6, 0.8, '#3fa7ff');
      c.globalAlpha = 0.5 + 0.5 * Math.sin(clock * 6); circle(c, x + 6.4, hy - 12.5, 1, '#fff8c8'); c.globalAlpha = 1; // a glint on the crown
    } else { // hunchback
      legs('#3d2a14');
      circle(c, x + 3.5, y - 16 - bob, 6.2, '#6a4c30', K, 0.8); // the hump
      c.fillStyle = '#7a5a3a'; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.rect(x - 6, y - 15 - bob, 12, 10); c.fill(); c.stroke();
      rect(c, x - 6, y - 9 - bob, 12, 1.5, '#c9a86a'); // rope belt
      const hx = x - 2.5, hy = y - 19 - bob;
      circle(c, hx, hy, 5.2, '#e8b48c', K, 0.8);
      rect(c, hx - 4, hy - 5.4, 6, 2, '#8a4a1a'); rect(c, hx - 5, hy - 4, 2, 3, '#8a4a1a');
      rect(c, hx - 3.2, hy - 1, 1.5, 1.5, K); circle(c, hx + 1.6, hy - 0.6, 1.5, '#fff'); circle(c, hx + 1.8, hy - 0.5, 0.8, K);
      rect(c, hx - 2, hy + 2.4, 4, 1, '#7a3a2a');
    }
    if (angry) { // red in the face
      c.fillStyle = '#e5484d'; c.font = '900 9px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('!!', x + 10, y - 22);
    }
    // what they have been given so far, in their hands (the King piles his up at his feet)
    if (g.type === 'king') g.got.forEach((kind, i) => drawOrder(c, kind, x - 9 + i * 6, y - 8 - (i % 2) * 5, 0.5));
    else { if (g.got[0]) drawOrder(c, g.got[0], x + 9, y - 11, 0.62); if (g.got[1]) drawOrder(c, g.got[1], x - 9, y - 11, 0.62); }
  }
  // what a walking guest wants, in a bubble over their head. The King's bubble is gold and holds up to four.
  function drawWant(g) {
    const n = g.wants.length, king = g.type === 'king', grid = n > 2, two = n === 2;
    const w = grid ? 31 : two ? 33 : 25, h = grid ? 31 : 21, k = grid ? 0.74 : two ? 0.8 : 1;
    const x = guestX(g.lane) + (grid || two ? 3.5 : 1), top = Math.max(1.5, g.y - (king ? 60 : 51) - (grid ? 10 : 0)), c = ctx;
    const face = king ? '#fff3c4' : '#fffaf0';
    c.fillStyle = face; c.strokeStyle = king ? '#8a5a12' : K; c.lineWidth = king ? 1.6 : 1;
    rrect(c, x - w / 2, top, w, h, 5); c.fill(); c.stroke();
    const tx = guestX(g.lane) + 1;
    poly(c, [tx - 3, top + h - 0.5, tx + 3, top + h - 0.5, tx - 1, top + h + 4], face); c.beginPath(); c.moveTo(tx - 3, top + h); c.lineTo(tx - 1, top + h + 4); c.lineTo(tx + 3, top + h); c.stroke();
    g.wants.forEach((kind, i) => { const beer = G.isBeer(kind);
      const ox = grid ? (i % 2 ? 7.4 : -7.6) : two ? (i ? 7.6 : -8.2) : 0, cy = grid ? top + 8.6 + Math.floor(i / 2) * 14 : top + h / 2;
      drawOrder(c, kind, x + ox + (beer ? 0.6 * k : 0), cy + (beer ? 0.9 * k : 0), k); });
  }
  function drawYell(g) {
    const c = ctx, words = g.yell.split(' '); let lines = [g.yell];
    if (g.yell.length > 14 && words.length > 1) { // two lines, split near the middle
      let bestI = 1, bestD = 99; for (let i = 1; i < words.length; i++) { const d = Math.abs(words.slice(0, i).join(' ').length - g.yell.length / 2); if (d < bestD) { bestD = d; bestI = i; } }
      lines = [words.slice(0, bestI).join(' '), words.slice(bestI).join(' ')];
    }
    c.font = '800 7.5px Inter, system-ui, sans-serif'; c.textAlign = 'center';
    const w = Math.max(...lines.map(l => c.measureText(l).width)) + 10, h = lines.length * 9 + 6;
    const gx = guestX(g.lane), x = Math.max(w / 2 + 2, Math.min(F.w - w / 2 - 2, gx + 6)), y = g.y - (g.type === 'king' ? 44 : 36) - h;
    const pop = Math.min(1, g.t / 0.12);
    c.save(); c.translate(x, y + h); c.scale(pop, pop); c.translate(-x, -(y + h));
    c.fillStyle = '#fff'; c.strokeStyle = '#e5484d'; c.lineWidth = 1.5; rrect(c, x - w / 2, y, w, h, 4); c.fill(); c.stroke();
    poly(c, [gx - 1, y + h - 0.5, gx + 6, y + h - 0.5, gx + 1, y + h + 5], '#fff'); c.beginPath(); c.moveTo(gx - 1, y + h); c.lineTo(gx + 1, y + h + 5); c.lineTo(gx + 6, y + h); c.stroke();
    c.fillStyle = '#7a0f14'; lines.forEach((l, i) => c.fillText(l, x, y + 10 + i * 9));
    c.restore();
  }

  // ---------- talk ----------
  // a speech bubble with its tail at (ax, ay), wrapped to a few short rows and kept inside the room
  function bubble(text, ax, ay, pop, edge, ink) {
    const c = ctx; c.font = '800 7.5px Inter, system-ui, sans-serif'; c.textAlign = 'center';
    const rows = []; let row = '';
    for (const w of text.split(' ')) { const t = row ? row + ' ' + w : w; if (row && c.measureText(t).width > 104) { rows.push(row); row = w; } else row = t; }
    rows.push(row);
    const w = Math.max(...rows.map(l => c.measureText(l).width)) + 10, h = rows.length * 9 + 6;
    const x = Math.max(w / 2 + 2, Math.min(F.w - w / 2 - 2, ax + 4)), y = Math.max(2, ay - 5 - h), tx = Math.max(x - w / 2 + 5, Math.min(x + w / 2 - 5, ax));
    c.save(); c.translate(ax, ay); c.scale(pop, pop); c.translate(-ax, -ay);
    c.fillStyle = '#fffaf0'; c.strokeStyle = edge; c.lineWidth = 1.5; rrect(c, x - w / 2, y, w, h, 4); c.fill(); c.stroke();
    poly(c, [tx - 3, y + h - 0.5, tx + 3, y + h - 0.5, ax, ay], '#fffaf0'); c.beginPath(); c.moveTo(tx - 3, y + h); c.lineTo(ax, ay); c.lineTo(tx + 3, y + h); c.stroke();
    c.fillStyle = ink; rows.forEach((l, i) => c.fillText(l, x, y + 10 + i * 9));
    c.restore();
  }
  // The cook has opinions. The big moments (a wrong order, a waste, a guest at the counter, a cleared room)
  // always get a line; the small ones are a roll of the dice so they stay a surprise.
  const COOK = {
    open: ['Apron on. Regret pending.', 'We are open! Sadly.', 'Nobody order the soup. There is no soup.'],
    send: ['Order up!', 'Mind the foam!', 'Hot pie coming through!', 'Slide, my beauty!', 'Catch!'],
    wrong: ['That is not what you ordered. That is what you get.', 'Close enough. Eat it.', 'Read the order? In this economy?', 'It is all food if you are brave.'],
    wasted: ['That beer had a name.', 'There goes the profit.', 'The wall was thirsty.', 'I meant to do that. For the wall.'],
    angry: ['I only have two hands!', 'Take a number!', 'Complaints go in the oven.', 'I am one moustache!'],
    busy: ['I only have two hands!', 'Did someone tell the whole town?', 'One at a time! Or four. Fine.'],
    supreme: ['Who orders supreme during a siege?', 'Everything on it. Everything.', 'A supreme. For a supreme pain.'],
    combo: ['A beer AND a pizza? Royalty.', 'Two things? Look at moneybags.'],
    cleared: ['Empty room. Beautiful.', 'Nobody touch anything.', 'Five minutes. I need five minutes.', 'We did a lunch!'],
    last: ['One more and I am closing.', 'I can hear the sign flipping.'],
    king: ['The King! Hide the cheap mugs!', 'Four things. No pressure.', 'Everybody act like a real tavern!'],
    healed: ['Long live the King! And me!', 'I am never washing this apron.', 'He liked it. I may faint.'],
    over: ['That is it. We are closed.', 'Everybody out. Especially you.', 'I am going back to soup.'],
  };
  const COOK_ODDS = { send: 0.07, supreme: 0.3, combo: 0.5, busy: 0.5 };
  function cookSays(key, must) {
    const set = COOK[key]; if (!set) return;
    if (!must && (cookCool > 0 || Math.random() > (COOK_ODDS[key] == null ? 1 : COOK_ODDS[key]))) return;
    let text = set[Math.floor(Math.random() * set.length)]; if (text === lastCook) text = set[(set.indexOf(text) + 1) % set.length];
    lastCook = text; cookSay = { text, t: 0, T: 1.5 + text.length * 0.05 }; cookCool = cookSay.T + 2.5;
  }
  // Guests talk back when they are served too, not only when they are angry. Some lines belong to one kind of
  // guest, some to what they got. The Hunchback sometimes leaves a bell as a tip.
  const THANKS = {
    any: ['Finally.', '*burp*', 'Keep the change. There is none.', 'I take back half of what I said.', 'Oh. It is actually good.'],
    beer: ['Foam! My favorite part.', 'To my health! And only mine.', 'It is wet. I approve.'],
    cheese: ['Cheese. My one weakness.'],
    pepperoni: ['Little meat circles! Yes!'],
    supreme: ['It has everything. Even hope.'],
    goblin: ['Goblin approve!', 'Me pay in buttons.', 'Good pie man! Bad prices!'],
    village_idiot: ['Is this soup?', 'I love bread circles!', 'My goat says thanks.', 'I will eat it hat first.'],
    rogue: ['You saw nothing. Especially this.', 'Acceptable.', 'I was never fed here.'],
    hunchback: ['Worth the stairs.', 'The bells shall hear of this.'],
    war_orc: ['Orc spare kitchen. Today.', 'Good. Strong. Like orc.'],
    barbarian: ['Barbarian pleased!', 'I will not crush you. Yet.'],
    dark_wizard: ['I lift one curse. One.', 'Darkly delicious.'],
    red_mage: ['Hot. I respect hot.', 'Worth the mana.'],
    jester: ['No joke, that is good!', 'I shall juggle it home!'],
    castle_guard: ['Carry on, citizen.', 'You may pass. So may the pie.'],
    king: ['We are pleased.', 'You may keep your head.', 'A knighthood for the cook!'],
  };
  function guestSays(g, kind) {
    if (says.length >= 2 || Math.random() > 0.45) return;
    let text;
    if (g.type === 'hunchback' && Math.random() < 0.4) { text = 'A bell for your trouble.'; bells.push({ x: tableX(g.lane), y: Math.min(F.counterY - 8, g.y + 14), t: 0 }); tone(1568, 0.5, 'sine', 0.06); setTimeout(() => tone(2093, 0.4, 'sine', 0.04), 60); }
    else { const pool = (THANKS[g.type] || []).concat(THANKS[g.type] || [], THANKS.any, THANKS[G.isBeer(kind) ? 'beer' : kind] || []); text = pool[Math.floor(Math.random() * pool.length)]; }
    says.push({ text, x: guestX(g.lane) + 1, y: Math.max(46, g.y - 34), t: 0, T: 1.4 + text.length * 0.04 });
  }
  function drawBell(b) {
    const c = ctx, drop = Math.min(1, b.t / 0.18), y = b.y - (1 - drop) * 10, a = Math.max(0, Math.min(1, (3 - b.t) / 0.4));
    c.globalAlpha = a; c.fillStyle = '#e8b04a'; c.strokeStyle = K; c.lineWidth = 0.7;
    c.beginPath(); c.moveTo(x0(b) - 4, y + 3); c.quadraticCurveTo(x0(b) - 4, y - 5, x0(b), y - 5); c.quadraticCurveTo(x0(b) + 4, y - 5, x0(b) + 4, y + 3); c.closePath(); c.fill(); c.stroke();
    rect(c, x0(b) - 5, y + 2.5, 10, 1.6, '#c98a2a'); circle(c, x0(b), y + 5, 1.2, '#8a5a12'); circle(c, x0(b), y - 5.6, 1, '#c98a2a');
    c.globalAlpha = 1;
  }
  function x0(b) { return b.x + (b.t < 0.6 ? Math.sin(b.t * 40) * (0.6 - b.t) * 2 : 0); } // it rings as it lands

  // every place has its own welcome, shown on your first wave there. After the last place they come round again, busier.
  const PUNCH = {
    'Motley Tavern': ['Home. The roof mostly holds.', 'The regulars are back. Sadly.'],
    'Goblin Market': ['They do not tip.', 'Count your fingers after.'],
    'Wizard Tower': ['Do not ask what is in the dark beer.', 'The pizza was a frog an hour ago.'],
    'Castle Hall': ['The King says the pizza is fine. Just fine.', 'Use the good mugs. We have no good mugs.'],
  };
  function punchline(place, level) { const set = PUNCH[place] || ['']; return set[Math.floor((level - 1) / (G.PLACES.length * T.wavesPerPlace)) % set.length]; }

  // ---------- you: the tavern's pizza cook, with the loaded beer and pizza on the counter ----------
  function drawCook() {
    const c = ctx, x = cookX, y = F.cookY, push = Math.max(0, 1 - (clock - lastSend) / 0.15) * 3;
    const beerSide = x - 13, pieSide = x + 13, top = F.counterY + 9;
    // arms out to the counter
    c.strokeStyle = '#f0b890'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 6, y + 6); c.lineTo(beerSide + 3, top + 4 - (sendKind === 'beer' ? push : 0)); c.moveTo(x + 6, y + 6); c.lineTo(pieSide - 3, top + 4 - (sendKind === 'pizza' ? push : 0)); c.stroke();
    // body: red shirt, white apron
    c.fillStyle = '#b3262b'; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.rect(x - 7, y + 3, 14, 14); c.fill(); c.stroke();
    rect(c, x - 4.5, y + 6, 9, 11, '#fffaf0'); rect(c, x - 4.5, y + 6, 9, 1, '#d8cdb8');
    // head, moustache and a floppy baker's cap
    circle(c, x, y - 2, 6, '#f0b890', K, 0.8);
    rect(c, x - 3.2, y - 3.4, 1.6, 1.8, K); rect(c, x + 1.6, y - 3.4, 1.6, 1.8, K);
    c.fillStyle = '#4a2c16'; c.beginPath(); c.ellipse(x - 2.2, y + 1.2, 2.6, 1.3, -0.2, 0, 7); c.ellipse(x + 2.2, y + 1.2, 2.6, 1.3, 0.2, 0, 7); c.fill();
    c.fillStyle = '#fffaf0'; c.strokeStyle = K; c.lineWidth = 0.8; c.beginPath(); c.ellipse(x + 1, y - 9, 7, 4, -0.15, 0, 7); c.fill(); c.stroke(); rect(c, x - 6, y - 7.4, 12, 2.2, '#e9dcc0');
    // what you are holding, on the counter: faint while it pours or fires, solid when it is ready
    if (s.beer.kind) { c.globalAlpha = s.beer.left > 0 ? 0.4 : 1; drawOrder(c, s.beer.kind, beerSide, top, 0.72); }
    if (s.pizza.kind) { c.globalAlpha = s.pizza.left > 0 ? 0.4 : 1; drawOrder(c, s.pizza.kind, pieSide, top, 0.72); }
    c.globalAlpha = 1;
  }

  // ---------- one frame ----------
  function draw() {
    const c = ctx;
    c.setTransform(sx, 0, 0, sy, 0, 0);
    if (shake > 0) c.translate((Math.random() - 0.5) * shake * 6, (Math.random() - 0.5) * shake * 6);
    c.drawImage(ROOMS[G.placeIndex(s.level)], 0, 0, F.w, F.h); // the place you are in
    // the lane you are standing in
    const lx = laneX(s.lane);
    rect(c, lx, F.topY + 3, F.laneW, F.counterY - F.topY, '#ffe08a1c');
    rect(c, tableX(s.lane) - 8, F.topY + 4, 16, F.counterY - F.topY - 2, '#ffe08a26');
    rect(c, lx, F.counterY + 3, F.laneW, 3, '#ffe08a');
    // crashes on the back wall
    for (const p of splats) { c.globalAlpha = Math.max(0, 1 - p.t / 0.7); for (let i = 0; i < 6; i++) circle(c, p.x + Math.cos(i * 1.05) * p.t * 26, p.y + Math.sin(i * 1.05) * p.t * 14 + p.t * p.t * 30, 1.8, p.color); c.globalAlpha = 1; }
    // things sliding up the tables
    for (const it of s.items) drawOrder(c, it.kind, tableX(it.lane), it.y, 0.85);
    // guests, the far ones first
    const gs = s.guests.slice().sort((a, b) => a.y - b.y);
    for (const g of gs) drawGuest(g);
    for (const g of gs) if (g.state === 'walk') drawWant(g);
    for (const b of bells) drawBell(b);
    drawCook();
    for (const g of gs) if (g.state === 'angry') drawYell(g);
    for (const q of says) { c.globalAlpha = Math.max(0, Math.min(1, (q.T - q.t) / 0.25)); bubble(q.text, q.x, q.y, Math.min(1, q.t / 0.12), '#2f9e3a', '#14401a'); c.globalAlpha = 1; }
    if (cookSay) { c.globalAlpha = Math.max(0, Math.min(1, (cookSay.T - cookSay.t) / 0.25)); bubble(cookSay.text, cookX, F.cookY - 15, Math.min(1, cookSay.t / 0.12), K, '#1a0f06'); c.globalAlpha = 1; }
    // pop-ups
    c.textAlign = 'center';
    for (const f of floats) { c.globalAlpha = Math.max(0, 1 - f.t / f.T); c.font = '900 ' + f.size + 'px Inter, system-ui, sans-serif'; c.lineWidth = 2.2; c.strokeStyle = K; c.strokeText(f.text, f.x, f.y - f.t * 18); c.fillStyle = f.color; c.fillText(f.text, f.x, f.y - f.t * 18); c.globalAlpha = 1; }
    if (banner) { // level start and level cleared, across the middle of the room
      const a = Math.min(1, banner.t / 0.2, (banner.T - banner.t) / 0.3);
      c.globalAlpha = Math.max(0, a); c.textAlign = 'center';
      if (banner.place) { // a new level: its number, the place, and what to expect there
        c.font = '700 8px Inter, system-ui, sans-serif';
        const rows = []; let row = ''; for (const w of banner.sub.split(' ')) { const t = row ? row + ' ' + w : w; if (row && c.measureText(t).width > 176) { rows.push(row); row = w; } else row = t; } rows.push(row);
        const h = 44 + rows.length * 10;
        rect(c, 0, 104, F.w, h, '#140a04e0'); rect(c, 0, 104, F.w, 1.5, '#f2c14e'); rect(c, 0, 104 + h - 1.5, F.w, 1.5, '#f2c14e');
        c.fillStyle = '#e3c9a4'; c.font = '800 8px Inter, system-ui, sans-serif'; c.fillText(banner.text.toUpperCase(), F.w / 2, 117);
        c.fillStyle = banner.color; c.font = '900 17px Cinzel, Georgia, serif'; c.fillText(banner.place, F.w / 2, 135);
        c.fillStyle = '#f8ecd6'; c.font = 'italic 700 8px Inter, system-ui, sans-serif'; rows.forEach((l, i) => c.fillText(l, F.w / 2, 148 + i * 10));
      } else {
        rect(c, 0, 112, F.w, banner.sub ? 46 : 34, '#140a04d0'); rect(c, 0, 112, F.w, 1.5, '#f2c14e'); rect(c, 0, (banner.sub ? 158 : 146) - 1.5, F.w, 1.5, '#f2c14e');
        c.fillStyle = banner.color; c.font = '900 17px Cinzel, Georgia, serif'; c.fillText(banner.text, F.w / 2, 134);
        if (banner.sub) { c.fillStyle = '#f8ecd6'; c.font = '800 9px Inter, system-ui, sans-serif'; c.fillText(banner.sub, F.w / 2, 149); }
      }
      c.globalAlpha = 1;
    }
    if (hurtFlash > 0) { c.setTransform(sx, 0, 0, sy, 0, 0); rect(c, 0, 0, F.w, F.h, 'rgba(229,72,77,' + (Math.min(1, hurtFlash) * 0.35).toFixed(3) + ')'); }
    if (healFlash > 0) { c.setTransform(sx, 0, 0, sy, 0, 0); rect(c, 0, 0, F.w, F.h, 'rgba(242,193,78,' + (healFlash * 0.3).toFixed(3) + ')'); }
  }

  // ---------- the bar across the top and the buttons ----------
  const shown = { score: -1, lives: -1, best: -1, level: -1, keys: {} };
  // one menu button: the item, with a ring that fills clockwise while it pours or fires
  function paintKey(kind) {
    const st = G.itemState(s, kind), p = G.progress(s, kind), sig = st + (st === 'loading' ? p.toFixed(3) : '');
    if (shown.keys[kind] === sig) return; shown.keys[kind] = sig;
    const btn = $('key-' + kind), cv = btn.querySelector('canvas'), c = cv.getContext('2d'), W = cv.width, m = W / 2, k = W / 27;
    const icon = () => drawOrder(c, kind, m - (G.isBeer(kind) ? 1.5 * k : 0), m + (G.isBeer(kind) ? k : 0), k);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, W);
    const R = m - 7, from = -Math.PI / 2, to = from + p * Math.PI * 2;
    c.lineWidth = 9; c.strokeStyle = '#ffffff24'; c.beginPath(); c.arc(m, m, R, 0, 7); c.stroke();
    if (st === 'idle') { c.globalAlpha = 0.8; icon(); c.globalAlpha = 1; }
    else if (st === 'loading') {
      c.globalAlpha = 0.28; icon(); c.globalAlpha = 1;
      c.save(); c.beginPath(); c.moveTo(m, m); c.arc(m, m, W, from, to); c.closePath(); c.clip(); icon(); c.restore(); // the item fills in clockwise
      c.strokeStyle = '#f2c14e'; c.lineCap = 'butt'; c.beginPath(); c.arc(m, m, R, from, to); c.stroke();
    } else { icon(); c.strokeStyle = '#3fbf5f'; c.beginPath(); c.arc(m, m, R, 0, 7); c.stroke(); }
    btn.classList.toggle('loading', st === 'loading'); btn.classList.toggle('ready', st === 'ready');
    const sl = G.isBeer(kind) ? s.beer : s.pizza;
    const label = st === 'ready' ? 'Send' : st === 'loading' ? Math.ceil(sl.left) + 's' : G.isBeer(kind) ? 'Pour' : 'Fire';
    const i = btn.querySelector('i'); if (i.textContent !== label) i.textContent = label;
  }
  function hud() {
    if (shown.level !== s.level) { shown.level = s.level; $('level').textContent = s.level || 1; }
    if (shown.score !== s.score) { shown.score = s.score; $('score').textContent = s.score; }
    if (shown.lives !== s.lives) {
      const el = $('lives'); el.innerHTML = '♥'.repeat(s.lives) + '<s>' + '♥'.repeat(T.lives - s.lives) + '</s>';
      if (shown.lives > s.lives) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
      else if (shown.lives >= 0 && shown.lives < s.lives) { el.classList.remove('heal'); void el.offsetWidth; el.classList.add('heal'); }
      shown.lives = s.lives;
    }
    const b = Math.max(best(), s.score); if (shown.best !== b) { shown.best = b; $('best').textContent = b; }
    for (const kind of G.ORDERS) paintKey(kind);
  }

  // ---------- what just happened: sounds and pop-ups ----------
  const WHY = { wrong: 'Wrong order!', wasted: 'Wasted!', angry: '', king: 'Off with his head!' };
  const SPLAT = { light: '#f6cf3e', dark: '#6a3a1a', cheese: '#ffd24a', pepperoni: '#c81e1e', supreme: '#2f9e3a' };
  function float(text, x, y, color, size, T_) { floats.push({ text, x: Math.max(28, Math.min(F.w - 28, x)), y, color, size: size || 9, t: 0, T: T_ || 0.9 }); }
  function handle(e) {
    if (e.type === 'send') { if (G.isBeer(e.kind)) poured++; else fired++; cookSays('send'); lastSend = clock; sendKind = (e.kind === 'light' || e.kind === 'dark') ? 'beer' : 'pizza'; tone(sendKind === 'beer' ? 520 : 390, 0.09, 'triangle', 0.07, sendKind === 'beer' ? 780 : 590); }
    else if (e.type === 'load') { if (e.kind === 'supreme') cookSays('supreme'); if (G.isBeer(e.kind)) tone(240, 0.25, 'sine', 0.05, 520); else tone(120, 0.3, 'sawtooth', 0.03, 180); }
    else if (e.type === 'ready') { tone(G.isBeer(e.kind) ? 990 : 740, 0.1, 'triangle', 0.07); }
    else if (e.type === 'wait') tone(200, 0.05, 'square', 0.025);
    else if (e.type === 'move') tone(300, 0.03, 'square', 0.02);
    else if (e.type === 'enter') {
      if (e.king) { float('The King!', guestX(e.lane) + 8, 70, '#f2c14e', 12, 1.8); cookSays('king', true); [392, 392, 523, 659].forEach((f, i) => setTimeout(() => tone(f, i === 3 ? 0.3 : 0.1, 'square', 0.05), i * 130)); } // a little fanfare
      else if (e.wants.length > 1) cookSays('combo'); else if (s.guests.filter(g => g.state === 'walk').length >= 6) cookSays('busy');
    }
    else if (e.type === 'level') { banner = { text: 'Level ' + e.level + ' · wave ' + e.wave + ' of ' + T.wavesPerPlace, place: e.place, sub: e.wave === 1 ? punchline(e.place, e.level) : 'Second wave. ' + e.guests + ' guests on the way.', color: '#f2c14e', t: 0, T: 3 }; if (e.level === 1) cookSays('open', true); tone(392, 0.1, 'triangle', 0.06); setTimeout(() => tone(523, 0.1, 'triangle', 0.06), 110); setTimeout(() => tone(659, 0.16, 'triangle', 0.06), 220); }
    else if (e.type === 'cleared') { cookSays('cleared', true); banner = { text: 'Cleared!', sub: e.moving ? 'Next stop: ' + e.next : 'One more wave here', color: '#8ff0a4', t: 0, T: T.breakTime - 0.4 }; for (let i = 0; i < 4; i++) setTimeout(() => tone(523 * Math.pow(1.26, i), 0.12, 'triangle', 0.07), i * 90); }
    else if (e.type === 'part') tone(700, 0.07, 'triangle', 0.06);
    else if (e.type === 'healed') { cookSays('healed', true); float('The King is pleased!', F.w / 2, 128, '#f2c14e', 11, 1.8); float('Lives restored', F.w / 2, 142, '#ff9aa0', 9, 1.8); healFlash = 1; [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.07), 150 + i * 90)); }
    else if (e.type === 'served') { const who = s.guests.find(g => g.id === e.id); if (who) guestSays(who, e.kind); float('+1', guestX(e.lane) + 4, e.y - 30, '#8ff0a4', 11); tone(880, 0.08, 'triangle', 0.07); setTimeout(() => tone(1320, 0.12, 'triangle', 0.07), 70); }
    else if (e.type === 'hit') {
      hurtFlash = 1; shake = 1; tone(160, 0.3, 'sawtooth', 0.08, 70);
      if (s.lives > 0) cookSays(s.lives === 1 && Math.random() < 0.5 ? 'last' : e.why, true);
      if (navigator.vibrate) try { navigator.vibrate(60); } catch (err) { }
      if (e.why === 'king') { hurtFlash = 2.2; float(WHY.king, F.w / 2, 136, '#ff6b70', 14, 2.2); tone(90, 0.8, 'sawtooth', 0.09, 40); }
      else if (e.why !== 'angry') { float(WHY[e.why], e.why === 'wasted' ? tableX(e.lane) - 10 : guestX(e.lane) + 8, Math.max(52, e.y + (e.why === 'wasted' ? 26 : -6)), '#ff6b70', 9, 1.1); splats.push({ x: e.why === 'wasted' ? tableX(e.lane) : guestX(e.lane) + 6, y: e.why === 'wasted' ? F.topY + 2 : e.y - 14, t: 0, color: SPLAT[e.kind] }); }
    }
    else if (e.type === 'over') { mode = 'over'; overAt = performance.now(); bestBefore = best(); cookSays('over', true); setTimeout(showOver, 1500); tryStart.over(s.score); } // the Arcade saves the score
  }
  // one review under the tab. The stars go by guests served: under 5, 5, 15, 35, and 70 or more
  const REVIEWS = {
    1: ['Waited forever. Goblin ate my shoe. One star.', 'I ordered a beer and got a lecture. One star.', 'The cook cried. Then I cried. One star.', 'My pizza hit the wall. The wall liked it. One star.'],
    2: ['Pizza arrived. Not mine, but it arrived. Two stars.', 'The dark beer was mostly foam and regret. Two stars.', 'I have had worse. In prison. Two stars.'],
    3: ['Fine. It was fine. Everyone calm down. Three stars.', 'Got my order on the second try. Three stars.', 'The moustache was the best part. Three stars.'],
    4: ['Fast, hot, and only slightly thrown at me. Four stars.', 'Would bring my goat again. Four stars.', 'Nobody stabbed me. Lovely evening. Four stars.'],
    5: ['Would be haunted here again. Five stars.', 'I have never been served so hard. Five stars.', 'Tell the cook I love him. Five stars.', 'I came for a beer and left a better man. Five stars.'],
  };
  const REVIEWERS = Object.keys(G.GUESTS).filter(t => !G.GUESTS[t].king).map(t => (t === 'rogue' ? 'A ' : 'The ') + G.GUESTS[t].name);
  function showOver() {
    const old = bestBefore, n = s.score; if (n > old) saveBest(n);
    // the tab: four lines, then what one guest thought of the place
    $('rClosed').textContent = s.executed ? 'Put to death by the King' : 'Closed for the night';
    $('rServed').textContent = n; $('rLevel').textContent = Math.max(1, s.level); $('rBeers').textContent = poured; $('rPizzas').textContent = fired;
    const stars = n >= 70 ? 5 : n >= 35 ? 4 : n >= 15 ? 3 : n >= 5 ? 2 : 1, set = REVIEWS[stars];
    $('stars').textContent = '★'.repeat(stars) + '☆'.repeat(5 - stars); $('stars').setAttribute('aria-label', stars + ' out of 5 stars');
    $('review').textContent = '"' + set[Math.floor(Math.random() * set.length)] + '"';
    $('reviewer').textContent = REVIEWERS[Math.floor(Math.random() * REVIEWERS.length)];
    $('finalSub').textContent = n > old && n > 0 ? 'A new best for you!' : 'Your best: ' + Math.max(old, n);
    const r = $('receipt'); r.classList.remove('print'); void r.offsetWidth; r.classList.add('print');
    $('overCard').classList.remove('hidden'); $('pt').classList.add('closed');
    for (let i = 0; i < 7; i++) setTimeout(() => tone(1800 + (i % 2) * 300, 0.03, 'square', 0.02), i * 110); // the printer
  }

  // ---------- the loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now; clock += dt;
    if (mode === 'play') G.step(s, dt);
    for (const e of s.events) handle(e); s.events.length = 0;
    if (Math.abs(cookAt(s.lane) - cookX) > F.laneW * 1.5) cookX = cookAt(s.lane); // going round the end: no slide across the room
    cookX += (cookAt(s.lane) - cookX) * Math.min(1, dt * 28);
    if (banner) { banner.t += dt; if (banner.t >= banner.T) banner = null; }
    if (cookSay) { cookSay.t += dt; if (cookSay.t >= cookSay.T) cookSay = null; } cookCool = Math.max(0, cookCool - dt);
    for (const q of says) q.t += dt; says = says.filter(q => q.t < q.T);
    for (const b of bells) b.t += dt; bells = bells.filter(b => b.t < 3);
    for (const f of floats) f.t += dt; floats = floats.filter(f => f.t < f.T);
    for (const p of splats) p.t += dt; splats = splats.filter(p => p.t < 0.7);
    if (mode === 'over') for (const g of s.guests) if (g.state === 'angry') g.t = Math.min(g.t + dt, T.angryTime - 0.01); // the last one keeps yelling
    hurtFlash = Math.max(0, hurtFlash - dt * 3); healFlash = Math.max(0, healFlash - dt * 2); shake = Math.max(0, shake - dt * 4);
    hud(); draw();
    requestAnimationFrame(frame);
  }

  function start() {
    s = G.newGame(); mode = 'play'; floats = []; splats = []; banner = null; hurtFlash = healFlash = shake = 0; cookX = cookAt(s.lane);
    poured = fired = 0; cookSay = null; cookCool = 0; says = []; bells = [];
    $('startCard').classList.add('hidden'); $('overCard').classList.add('hidden'); $('pt').classList.remove('closed');
    tone(440, 0.08, 'triangle', 0.06); setTimeout(() => tone(660, 0.12, 'triangle', 0.06), 90);
  }

  // ---------- taps, buttons and keys ----------
  // moving is by the two arrow buttons only. Tapping the room does nothing.
  canvas.addEventListener('pointerdown', e => e.preventDefault());
  function step(id, d) { if (mode !== 'play') return; G.move(s, d); const b = $(id); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 90); }
  for (const [id, d] of [['left', -1], ['right', 1]]) { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); step(id, d); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
  function press(kind) { if (mode !== 'play') return; G.tap(s, kind); const b = $('key-' + kind); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 90); }
  for (const kind of G.ORDERS) { const b = $('key-' + kind); b.addEventListener('pointerdown', e => { e.preventDefault(); press(kind); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
  const KEYS = { z: 'light', x: 'dark', c: 'cheese', v: 'pepperoni', b: 'supreme' };
  window.addEventListener('keydown', e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (mode !== 'play') { if ((k === ' ' || k === 'Enter') && (mode === 'start' || performance.now() - overAt > 2600)) { e.preventDefault(); tryStart(); } return; }
    if (k === 'ArrowLeft') { e.preventDefault(); step('left', -1); }
    else if (k === 'ArrowRight') { e.preventDefault(); step('right', 1); }
    else if (KEYS[k]) press(KEYS[k]);
  });
  // The Arcade (arcade/cabinet.js) draws the Start and Play again buttons, and a game only starts once a credit is used.
  const tryStart = window.ARCADE.cabinet('pizza', start);
  // the sound button is a small speaker in the top row
  const SPEAKER = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor"/>';
  function soundUi() {
    const b = $('sound'); b.setAttribute('aria-pressed', String(soundOn)); b.setAttribute('aria-label', soundOn ? 'Sound is on' : 'Sound is off');
    b.innerHTML = SPEAKER + (soundOn ? '<path d="M13 7a4.5 4.5 0 010 6M15 4.5a8 8 0 010 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' : '<path d="M13 7.5l5 5M18 7.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>');
  }
  $('sound').addEventListener('click', () => { soundOn = !soundOn; soundUi(); });
  soundUi();

  cookX = cookAt(s.lane);
  // for checking the screen by hand or from a test browser. The card game does not use this.
  window.TAVERN_PIZZA_SCREEN = { state: () => s, mode: () => mode, start: () => tryStart() };
  requestAnimationFrame(frame);
})();
