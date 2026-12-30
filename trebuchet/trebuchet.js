// Tavern trebuchet: the screen. Draws the field, reads the keys and buttons, plays the sounds.
// The rules are in logic.js. Every shape here is drawn in code (no art files yet).
(function () {
  'use strict';
  const G = window.TAVERN_TREBUCHET, F = G.FIELD, T = G.TUNE;
  const $ = id => document.getElementById(id);
  const canvas = $('field'), ctx = canvas.getContext('2d');
  const BEST = 'tavern-trebuchet-best', INTRO_SEEN = 'tavern-trebuchet-intro';

  const startWave = 1; // every game starts at wave 1: scores go on the machine's high score board
  let s = G.newGame({ wave: startWave });
  let mode = 'start';           // start | play | over
  let overAt = 0;               // when the game ended (so a held space does not restart it at once)
  let firedAt = -9;             // for the arm swing
  const held = { left: false, right: false, fire: false };
  let craters = [], bits = [], floats = [], banner = null, hurtFlash = 0, shake = 0;
  let intro = null;             // the cold open before a game: { t, long }
  let comboPop = 0;             // the combo badge jumps when the multiplier goes up
  let fleeT = 0;                // seconds since the line fell (the orcs run, the arm drops)
  let bubble = null, bubbleCool = 0, lastLine = '', leverFuss = []; // what an orc is saying, and when they may speak again

  // ---------- best score: your own best on record at the Arcade (it follows your account, not the device) ----------
  function best() { return tryStart.best(); }
  function saveBest() { } // the Arcade saves every score when the game ends (tryStart.over)

  // ---------- sizing ----------
  let sx = 1, sy = 1;
  function fit() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr));
    sx = canvas.width / F.w; sy = canvas.height / F.h;
  }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas); else window.addEventListener('resize', fit);
  fit();

  // ---------- the night field, drawn once ----------
  const bg = document.createElement('canvas'); bg.width = F.w * 2; bg.height = F.h * 2;
  (function paintField() {
    const b = bg.getContext('2d'); b.scale(2, 2);
    let seed = 42; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sky = b.createLinearGradient(0, 0, 0, 36); sky.addColorStop(0, '#0b1222'); sky.addColorStop(1, '#16233a');
    b.fillStyle = sky; b.fillRect(0, 0, F.w, 40);
    for (let i = 0; i < 40; i++) { b.fillStyle = `rgba(255,255,230,${0.3 + r() * 0.6})`; b.fillRect(r() * F.w, r() * 30, 1, 1); }
    b.fillStyle = '#e8e2c4'; b.beginPath(); b.arc(300, 15, 8, 0, 7); b.fill();
    b.fillStyle = '#16233a'; b.beginPath(); b.arc(304, 13, 7, 0, 7); b.fill();
    // far hills
    b.fillStyle = '#1a2a24'; b.beginPath(); b.moveTo(0, 40);
    for (let x = 0; x <= F.w; x += 20) b.lineTo(x, 30 + Math.sin(x * 0.03) * 5 + r() * 3); b.lineTo(F.w, 44); b.lineTo(0, 44); b.fill();
    // the slope down to the trebuchet
    const g = b.createLinearGradient(0, 36, 0, F.h); g.addColorStop(0, '#1c2e22'); g.addColorStop(1, '#2c3f26');
    b.fillStyle = g; b.fillRect(0, 38, F.w, F.h - 38);
    for (let i = 0; i < 260; i++) { const y = 40 + r() * (F.h - 40); b.fillStyle = r() < 0.5 ? '#ffffff08' : '#00000018'; b.fillRect(r() * F.w, y, 2 + r() * 5, 1); }
    for (let i = 0; i < 90; i++) { const x = r() * F.w, y = 46 + r() * (F.wallY - 56); b.strokeStyle = '#3d5a30'; b.lineWidth = 1; b.beginPath(); b.moveTo(x, y); b.lineTo(x - 2, y - 4); b.moveTo(x, y); b.lineTo(x + 1, y - 5); b.stroke(); }
    // the stakes the zombies must not pass
    b.fillStyle = '#00000030'; b.fillRect(0, F.wallY + 2, F.w, 8);
    for (let x = 4; x < F.w; x += 12) { b.fillStyle = '#6b4423'; b.fillRect(x, F.wallY - 6, 5, 12); b.fillStyle = '#8a5a30'; b.beginPath(); b.moveTo(x, F.wallY - 6); b.lineTo(x + 2.5, F.wallY - 11); b.lineTo(x + 5, F.wallY - 6); b.fill(); }
    b.fillStyle = '#4a3018'; b.fillRect(0, F.wallY - 1, F.w, 3);
    // the track the trebuchet rolls on
    b.fillStyle = '#3a2f1c'; b.fillRect(0, F.trebY + 6, F.w, 12);
    b.fillStyle = '#2a2214'; for (let x = 0; x < F.w; x += 9) b.fillRect(x, F.trebY + 8 + (x % 2), 4, 2);
  })();

  // ---------- drawing pieces ----------
  const lerp = (a, b, t) => a + (b - a) * t;
  function ellipse(x, y, rx, ry, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }
  function circle(x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }

  function drawZombie(z) {
    const sw = Math.sin(z.wob) * 3;
    ellipse(z.x, z.y + 9, 8, 3, '#00000055');
    ctx.strokeStyle = '#3f4a36'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(z.x - 3, z.y + 2); ctx.lineTo(z.x - 3 + sw * 0.4, z.y + 8); ctx.moveTo(z.x + 3, z.y + 2); ctx.lineTo(z.x + 3 - sw * 0.4, z.y + 8); ctx.stroke();
    ctx.fillStyle = '#5f6f4f'; ctx.fillRect(z.x - 6, z.y - 6, 12, 10);
    ctx.fillStyle = '#4a5a3c'; ctx.fillRect(z.x - 6, z.y + 1, 4, 3); ctx.fillRect(z.x + 2, z.y - 2, 4, 2);
    ctx.strokeStyle = '#8fa67a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(z.x - 6, z.y - 4); ctx.lineTo(z.x - 8 - sw * 0.3, z.y + 6); ctx.moveTo(z.x + 6, z.y - 4); ctx.lineTo(z.x + 8 + sw * 0.3, z.y + 6); ctx.stroke();
    circle(z.x + sw * 0.2, z.y - 10, 5.5, '#a3b88c');
    ctx.fillStyle = '#ff4a3a'; ctx.fillRect(z.x - 3 + sw * 0.2, z.y - 10, 2, 2); ctx.fillRect(z.x + 1 + sw * 0.2, z.y - 10, 2, 2);
    if (z.shield > 0) { // a round wooden shield held out in front: it takes the first hit
      const hx = z.x - 2, hy = z.y + 1;
      circle(hx, hy, 8.5, '#2a1c10'); circle(hx, hy, 7.3, '#8a5a30'); ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx - 2.5, hy - 6.8); ctx.lineTo(hx - 2.5, hy + 6.8); ctx.moveTo(hx + 2.5, hy - 6.8); ctx.lineTo(hx + 2.5, hy + 6.8); ctx.stroke();
      ctx.strokeStyle = '#b9bcc4'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(hx, hy, 7.3, 0, 7); ctx.stroke(); circle(hx, hy, 2.4, '#c9ccd4'); circle(hx - 0.7, hy - 0.7, 1, '#f1f2f5');
    }
  }

  // a bat: flaps down the field a little above the ground (its shadow shows where a rock has to land)
  function drawBat(z) {
    const hang = z.hover > 0, flap = Math.sin(z.wob * (hang ? 0.6 : 1)), x = z.x, y = z.y - 7 + (hang ? Math.sin(s.t * 4 + z.id) * 1.5 : 0);
    ellipse(z.x, z.y + 7, 7 + flap, 2.2, '#00000066');
    ctx.fillStyle = '#6a4a92';
    for (const d of [-1, 1]) { // wings with scalloped edges
      const tipX = x + d * 15, tipY = y - 2 - flap * 6;
      ctx.beginPath(); ctx.moveTo(x + d * 2, y - 2); ctx.lineTo(tipX, tipY); ctx.quadraticCurveTo(x + d * 10, y + 1 - flap * 2, x + d * 8.5, y + 3 - flap * 2); ctx.quadraticCurveTo(x + d * 6.5, y, x + d * 5, y + 3.5 - flap); ctx.quadraticCurveTo(x + d * 3.5, y + 1, x + d * 2, y + 3); ctx.fill();
    }
    ellipse(x, y, 4, 5, '#8a66b8'); circle(x, y - 4.5, 3.4, '#8a66b8');
    ctx.beginPath(); ctx.moveTo(x - 3, y - 6); ctx.lineTo(x - 3.4, y - 10.5); ctx.lineTo(x - 0.8, y - 7.2); ctx.moveTo(x + 3, y - 6); ctx.lineTo(x + 3.4, y - 10.5); ctx.lineTo(x + 0.8, y - 7.2); ctx.fillStyle = '#8a66b8'; ctx.fill();
    ctx.fillStyle = '#ffe94a'; ctx.fillRect(x - 2.2, y - 5.3, 1.5, 1.5); ctx.fillRect(x + 0.7, y - 5.3, 1.5, 1.5);
    ctx.fillStyle = '#f4efe0'; ctx.fillRect(x - 1.3, y - 2.6, 0.9, 1.6); ctx.fillRect(x + 0.4, y - 2.6, 0.9, 1.6);
  }

  // the giant: a boss. Twice the size of a troll, stitched together, dragging a gravestone.
  function drawGiant(z) {
    const sw = Math.sin(z.wob * 0.5) * 3, x = z.x, y = z.y, hitT = z.hp / z.maxHp;
    ellipse(x, y + 22, 26, 7, '#00000077');
    ctx.fillStyle = '#3d4636'; ctx.fillRect(x - 14, y + 6 + sw * 0.4, 11, 16 - sw * 0.4); ctx.fillRect(x + 3, y + 6 - sw * 0.4, 11, 16 + sw * 0.4);
    ctx.fillStyle = '#66755a'; ctx.beginPath(); ctx.ellipse(x, y - 4, 21, 18, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x - 19, y + 2, 38, 9); ctx.fillStyle = '#2a1f14'; ctx.fillRect(x - 3, y + 2, 6, 9);
    ctx.strokeStyle = '#2f3829'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - 12, y - 14); ctx.lineTo(x - 4, y - 2); for (let i = 0; i < 4; i++) { ctx.moveTo(x - 12 + i * 2.2 - 2, y - 12 + i * 3.2); ctx.lineTo(x - 12 + i * 2.2 + 2, y - 13 + i * 3.2); } ctx.stroke(); // stitches
    ctx.strokeStyle = '#66755a'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 20, y - 10); ctx.lineTo(x - 27 - sw * 0.4, y + 12); ctx.moveTo(x + 20, y - 10); ctx.lineTo(x + 28 + sw * 0.4, y + 10); ctx.stroke();
    // the gravestone it swings
    const gx = x + 31 + sw * 0.4, gy = y + 2;
    ctx.fillStyle = '#7b8494'; ctx.beginPath(); ctx.moveTo(gx - 7, gy + 12); ctx.lineTo(gx - 7, gy - 8); ctx.quadraticCurveTo(gx, gy - 17, gx + 7, gy - 8); ctx.lineTo(gx + 7, gy + 12); ctx.fill();
    ctx.fillStyle = '#4a5260'; ctx.fillRect(gx - 3.5, gy - 6, 7, 1.5); ctx.fillRect(gx - 0.8, gy - 9, 1.6, 8);
    circle(x, y - 25, 10.5, '#7a8a6c'); ctx.fillStyle = '#3d4636'; ctx.fillRect(x - 9, y - 32, 18, 3.5);
    ctx.fillStyle = hitT < 0.35 ? '#ff2a1a' : '#ffb13a'; ctx.fillRect(x - 6, y - 27, 3.5, 3.5); ctx.fillRect(x + 2.5, y - 27, 3.5, 3.5);
    ctx.fillStyle = '#1a1208'; ctx.fillRect(x - 5, y - 19.5, 10, 2.5); ctx.fillStyle = '#f4efe0'; for (let i = 0; i < 3; i++) ctx.fillRect(x - 4 + i * 3.2, y - 19.5, 1.8, 2.5);
    ctx.fillStyle = '#5a6a4c'; ctx.fillRect(x - 13.5, y - 26, 3.5, 2); ctx.fillRect(x + 10, y - 26, 3.5, 2); // bolts
  }

  function drawGhost(z) {
    const bob = Math.sin(z.wob * 1.3) * 2.5, y = z.y + bob;
    ellipse(z.x, z.y + 9, 6, 2, '#00000033');
    ctx.save(); ctx.globalAlpha = 0.78;
    const g = ctx.createRadialGradient(z.x, y - 6, 2, z.x, y - 4, 16); g.addColorStop(0, '#e8f4ff'); g.addColorStop(1, '#8fb4d888');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(z.x, y - 6, 8, Math.PI, 0);
    for (let i = 0; i <= 4; i++) ctx.lineTo(z.x + 8 - i * 4, y + 5 + (i % 2 ? -3 : 0) + Math.sin(z.wob * 2 + i) * 1.5);
    ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#1b2440'; ctx.beginPath(); ctx.ellipse(z.x - 3, y - 7, 1.6, 2.4, 0, 0, 7); ctx.ellipse(z.x + 3, y - 7, 1.6, 2.4, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(z.x, y - 2, 1.8, 1.4, 0, 0, 7); ctx.fill();
  }

  function drawSkeleton(z) {
    // while rising, only the part above the ground shows, over a mound of dirt
    const up = z.rise > 0 ? 1 - z.rise / T.riseTime : 1, sink = (1 - up) * 22;
    const sw = z.rise > 0 ? 0 : Math.sin(z.wob) * 3;
    ellipse(z.x, z.y + 9, 11, 4, '#2a1f12');
    ellipse(z.x, z.y + 8, 8, 2.5, '#4a3820');
    ctx.save(); ctx.beginPath(); ctx.rect(z.x - 20, z.y - 40, 40, 49); ctx.clip(); ctx.translate(0, sink);
    if (z.rise > 0) ctx.translate(Math.sin(s.t * 40 + z.id) * 0.8, 0);
    ctx.strokeStyle = '#e9e4d2'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(z.x - 2, z.y + 1); ctx.lineTo(z.x - 3 + sw * 0.4, z.y + 8); ctx.moveTo(z.x + 2, z.y + 1); ctx.lineTo(z.x + 3 - sw * 0.4, z.y + 8);
    ctx.moveTo(z.x, z.y - 6); ctx.lineTo(z.x, z.y + 1);
    ctx.moveTo(z.x - 4, z.y - 4); ctx.lineTo(z.x + 4, z.y - 4); ctx.moveTo(z.x - 3.5, z.y - 1.5); ctx.lineTo(z.x + 3.5, z.y - 1.5);
    const reach = z.rise > 0 ? -6 : 4;
    ctx.moveTo(z.x - 4, z.y - 5); ctx.lineTo(z.x - 7 - sw * 0.3, z.y + reach); ctx.moveTo(z.x + 4, z.y - 5); ctx.lineTo(z.x + 7 + sw * 0.3, z.y + reach); ctx.stroke();
    circle(z.x, z.y - 11, 5, '#efe9d6'); ctx.fillStyle = '#efe9d6'; ctx.fillRect(z.x - 2.5, z.y - 8, 5, 3);
    ctx.fillStyle = '#1a1208'; ctx.fillRect(z.x - 3, z.y - 12, 2, 2); ctx.fillRect(z.x + 1, z.y - 12, 2, 2);
    ctx.fillStyle = '#7ee0ff'; ctx.fillRect(z.x - 2.5, z.y - 11.5, 1, 1); ctx.fillRect(z.x + 1.5, z.y - 11.5, 1, 1);
    ctx.restore();
  }

  function drawTroll(z, stone) {
    const sw = Math.sin(z.wob * 0.7) * 3;
    const skin = stone ? '#7d8aa6' : '#7a8a3c', dark = stone ? '#4d5872' : '#55602a', cloth = stone ? '#3a3550' : '#5a3a1c';
    ellipse(z.x, z.y + 13, 15, 4.5, '#00000066');
    ctx.fillStyle = dark; ctx.fillRect(z.x - 8, z.y + 4 + sw * 0.3, 6, 9 - sw * 0.3); ctx.fillRect(z.x + 2, z.y + 4 - sw * 0.3, 6, 9 + sw * 0.3);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(z.x, z.y - 2, 12, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = cloth; ctx.fillRect(z.x - 11, z.y + 1, 22, 6);
    ctx.strokeStyle = skin; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(z.x - 11, z.y - 5); ctx.lineTo(z.x - 15 - sw * 0.3, z.y + 8); ctx.moveTo(z.x + 11, z.y - 5); ctx.lineTo(z.x + 15 + sw * 0.3, z.y + 8); ctx.stroke();
    // club
    ctx.strokeStyle = '#4a3018'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(z.x + 15, z.y + 8); ctx.lineTo(z.x + 20, z.y - 6); ctx.stroke();
    circle(z.x + 20, z.y - 7, 3.5, '#5a3a1c');
    circle(z.x, z.y - 13, 6.5, skin);
    ctx.fillStyle = dark; ctx.fillRect(z.x - 5, z.y - 17, 10, 2);
    ctx.fillStyle = stone ? '#ffd23a' : '#ff6a2a'; ctx.fillRect(z.x - 3.5, z.y - 14, 2, 2); ctx.fillRect(z.x + 1.5, z.y - 14, 2, 2);
    ctx.fillStyle = '#f4efe0'; ctx.fillRect(z.x - 3, z.y - 9, 1.5, 2.5); ctx.fillRect(z.x + 1.5, z.y - 9, 1.5, 2.5);
    if (stone) { ctx.fillStyle = '#9aa6c0'; ctx.fillRect(z.x - 6, z.y - 6, 3, 3); ctx.fillRect(z.x + 4, z.y - 3, 3, 2); ctx.fillRect(z.x - 1, z.y - 20, 2, 3); }
  }

  // a goblin: small, hunched, big ears, a purple hood. When it stops it looks the way it is about to hop; then it leans into the hop.
  function drawGoblin(z) {
    const stepping = z.side > 0, paused = z.pause > 0, dir = z.dir || 0;
    const sw = paused ? 0 : Math.sin(z.wob) * 3, lean = stepping ? dir * 3 : 0, hop = stepping ? Math.sin((1 - z.side / T.gobStep) * Math.PI) * 5 : 0;
    const x = z.x, y = z.y - hop, hx = x + lean + (paused ? dir * 1.5 : 0), hy = y - 7;
    ellipse(z.x, z.y + 8, 7 - hop * 0.4, 2.5, '#00000055');
    ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 2.5, y + 2); ctx.lineTo(x - 3 + sw * 0.4 - lean * 0.6, y + 7); ctx.moveTo(x + 2.5, y + 2); ctx.lineTo(x + 3 - sw * 0.4 - lean * 0.6, y + 7); ctx.stroke();
    ctx.fillStyle = '#5b3a78'; ctx.beginPath(); ctx.moveTo(x - 5 + lean * 0.4, y - 5); ctx.lineTo(x + 5 + lean * 0.4, y - 5); ctx.lineTo(x + 4.5, y + 3); ctx.lineTo(x - 4.5, y + 3); ctx.fill(); // tunic
    ctx.strokeStyle = '#c9853a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 5, y - 3); ctx.lineTo(x - 7 - sw * 0.3 + lean, y + 3); ctx.moveTo(x + 5, y - 3); ctx.lineTo(x + 7 + sw * 0.3 + lean, y + 3); ctx.stroke();
    ctx.fillStyle = '#c9853a'; // the ears, long and pointed
    ctx.beginPath(); ctx.moveTo(hx - 4, hy - 1); ctx.lineTo(hx - 11, hy - 5); ctx.lineTo(hx - 4, hy + 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(hx + 4, hy - 1); ctx.lineTo(hx + 11, hy - 5); ctx.lineTo(hx + 4, hy + 2); ctx.fill();
    circle(hx, hy, 5, '#d9963f');
    ctx.fillStyle = '#5b3a78'; ctx.beginPath(); ctx.arc(hx, hy - 0.5, 5.3, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(hx, hy - 9.5); ctx.fill(); // the hood, with a point
    const look = (paused || stepping ? dir : 0) * 1.2;
    ctx.fillStyle = '#fff36a'; ctx.fillRect(hx - 3.2 + look, hy - 1, 2.2, 2.2); ctx.fillRect(hx + 1 + look, hy - 1, 2.2, 2.2);
    ctx.fillStyle = '#1a1208'; ctx.fillRect(hx - 2.6 + look * 1.6, hy - 0.4, 1, 1.2); ctx.fillRect(hx + 1.6 + look * 1.6, hy - 0.4, 1, 1.2);
    ctx.fillStyle = '#f4efe0'; ctx.fillRect(hx - 1.5, hy + 2.5, 1.2, 1.6); ctx.fillRect(hx + 0.5, hy + 2.5, 1.2, 1.6);
  }

  function drawEnemy(z) {
    if (z.kind === 'ghost') drawGhost(z);
    else if (z.kind === 'goblin') drawGoblin(z);
    else if (z.kind === 'bat') drawBat(z);
    else if (z.kind === 'giant') drawGiant(z);
    else if (z.kind === 'skeleton') drawSkeleton(z);
    else if (z.kind === 'troll') drawTroll(z, false);
    else if (z.kind === 'stoneTroll') drawTroll(z, true);
    else drawZombie(z);
    const top = z.y - (z.r || 10) - 12;
    // health: a bar for the giant, pips for the others that take more than one hit
    if (z.maxHp > 3) { const w = 46; ctx.fillStyle = '#000000aa'; ctx.fillRect(z.x - w / 2 - 1, top - 9, w + 2, 6); ctx.fillStyle = '#3a1a1a'; ctx.fillRect(z.x - w / 2, top - 8, w, 4); ctx.fillStyle = '#e5484d'; ctx.fillRect(z.x - w / 2, top - 8, w * z.hp / z.maxHp, 4); }
    else if (z.maxHp > 1) for (let i = 0; i < z.maxHp; i++) { ctx.fillStyle = '#000000aa'; ctx.fillRect(z.x - z.maxHp * 4 + i * 8, top - 4, 6, 4); ctx.fillStyle = i < z.hp ? '#e5484d' : '#3a1a1a'; ctx.fillRect(z.x - z.maxHp * 4 + i * 8 + 1, top - 3, 4, 2); }
    if (z.burn > 0) flame(z.x, z.y - (z.r || 10) - 4, 4, z.id);
  }

  function flame(x, y, size, seed) {
    const f = Math.sin(s.t * 18 + seed) * 0.25 + 1;
    ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.moveTo(x - size, y + size); ctx.quadraticCurveTo(x - size, y - size * f, x, y - size * 2.2 * f); ctx.quadraticCurveTo(x + size, y - size * f, x + size, y + size); ctx.fill();
    ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(x - size * 0.5, y + size); ctx.quadraticCurveTo(x, y - size * f, x + size * 0.5, y + size); ctx.fill();
  }

  // a power-up lying on the field: a glowing token with a ring on the ground that says "hit me"
  function drawDrop(d) {
    const left = d.life - d.t;
    if (left < 3 && Math.floor(left * 6) % 2 === 0) return; // blinks before it fades
    const c = POWER_COLOR[d.kind], pulse = 0.5 + 0.5 * Math.sin(s.t * 5 + d.id), bob = Math.sin(s.t * 3 + d.id) * 2.5;
    const pop = Math.min(1, d.t / 0.25);
    ctx.strokeStyle = c; ctx.globalAlpha = 0.35 + 0.35 * pulse; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(d.x, d.y + 4, 14 + 4 * pulse, 6 + 2 * pulse, 0, 0, 7); ctx.stroke();
    ctx.globalAlpha = 1;
    const y = d.y - 10 + bob - (1 - pop) * 14;
    circle(d.x, y, 11, '#0a0e18cc');
    ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(d.x, y, 11, 0, 7); ctx.stroke();
    drawToken(d.kind, d.x, y, 5);
  }

  // mud left by a water balloon: a wet brown patch that dries at the end
  function drawMud(m) {
    const a = Math.min(1, (m.life - m.t) / 1.2, m.t / 0.2);
    ctx.save(); ctx.globalAlpha = a;
    ellipse(m.x, m.y, m.r, m.r * 0.6, '#3b2a17'); ellipse(m.x - 3, m.y - 2, m.r * 0.86, m.r * 0.5, '#4d3820');
    for (let i = 0; i < 7; i++) { const ang = i * 0.9 + 0.4, rr = m.r * (0.35 + (i % 3) * 0.17); ellipse(m.x + Math.cos(ang) * rr, m.y + Math.sin(ang) * rr * 0.55, 6 + (i % 2) * 3, 2.5 + (i % 2), i % 2 ? '#2c1f10' : '#6a4f2e'); }
    ellipse(m.x - m.r * 0.3, m.y - m.r * 0.18, m.r * 0.22, m.r * 0.07, '#9a7a4a66'); // a wet shine
    ctx.restore();
  }

  function drawFire(f) {
    const a = Math.min(1, (f.life - f.t) / 0.8, f.t / 0.15);
    ctx.save(); ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r); g.addColorStop(0, '#ff9a2a88'); g.addColorStop(0.7, '#c8401a55'); g.addColorStop(1, '#c8401a00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r, f.r * 0.6, 0, 0, 7); ctx.fill();
    for (let i = 0; i < 9; i++) { const ang = i * 2.4, rr = (i % 3) * f.r * 0.28; flame(f.x + Math.cos(ang) * rr, f.y + Math.sin(ang) * rr * 0.55, 3.5 + (i % 2), i * 7); }
    ctx.restore();
  }

  function drawOrc(x, y, face, walk) {
    const step = Math.sin(walk) * 2.5;
    ellipse(x, y + 9, 6, 2.5, '#00000055');
    ctx.fillStyle = '#2a1c10'; ctx.fillRect(x - 4, y + 2 + step * 0.3, 3, 7 - step * 0.3); ctx.fillRect(x + 1, y + 2 - step * 0.3, 3, 7 + step * 0.3);
    ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x - 5, y - 6, 10, 9);
    ctx.strokeStyle = '#4c7f2e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + face * 3, y - 4); ctx.lineTo(x + face * 9, y - 1); ctx.stroke();
    circle(x + face * 1.5, y - 10, 5, '#5c9a3a');
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(x + face * 3 - 1, y - 12, 2, 2);
    ctx.fillStyle = '#f4efe0'; ctx.fillRect(x + face * 2, y - 7, 1.5, 2.5); ctx.fillRect(x + face * 4.5, y - 7, 1.5, 2.5);
  }

  function armAngle() {
    const cocked = -2.4, up = 0.35, since = s.t - firedAt;
    if (mode === 'over') { const q = Math.min(1, fleeT / 0.5); return lerp(cocked, 1.75, q * q) + (q >= 1 ? Math.sin(Math.min(fleeT - 0.5, 0.6) * 20) * 0.08 * Math.max(0, 1 - (fleeT - 0.5) / 0.6) : 0); } // nobody is holding it: the arm drops and rattles
    if (since < 0.18) return lerp(cocked, up, since / 0.18);
    if (s.reload > 0) { const q = 1 - s.reload / s.reloadFull; return lerp(up, cocked, q * q * (3 - 2 * q)); }
    return cocked;
  }

  function drawTrebuchet() {
    const x = s.x, y = F.trebY, live = G.ammo(s) === 'bolt' && mode === 'play', walk = s.t * (live ? 20 : 12);
    const fl = mode === 'over' ? fleeT * 130 : 0, run = fl ? -1 : 1; // when the line falls the orcs turn and run for the sides
    const moving = fl > 0 || (s.moving !== 0 && (mode === 'play' || mode === 'intro'));
    // orcs behind first, then the frame, then orcs in front
    drawOrc(x - 34 - fl, y - 2, run, moving ? walk : 0); drawOrc(x + 34 + fl, y - 2, -run, moving ? walk + 1.5 : 0);
    ellipse(x, y + 10, 30, 5, '#00000066');
    ctx.fillStyle = '#5a3a1c'; ctx.fillRect(x - 26, y + 1, 52, 7);
    ctx.fillStyle = '#7a5028'; ctx.fillRect(x - 26, y + 1, 52, 2);
    const wheelTurn = s.x * 0.12;
    for (const wx of [x - 19, x + 19]) {
      circle(wx, y + 9, 6, '#3a2510'); ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(wx, y + 9, 5, 0, 7); ctx.moveTo(wx + Math.cos(wheelTurn) * 5, y + 9 + Math.sin(wheelTurn) * 5); ctx.lineTo(wx - Math.cos(wheelTurn) * 5, y + 9 - Math.sin(wheelTurn) * 5); ctx.stroke();
    }
    // uprights
    const px = x, py = y - 22;
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 15, y + 2); ctx.lineTo(px, py); ctx.lineTo(x + 15, y + 2); ctx.stroke();
    // the arm, with the counterweight on the short end
    const a = armAngle(), dx = Math.sin(a), dy = -Math.cos(a);
    const tipX = px + dx * 32, tipY = py + dy * 32, cwX = px - dx * 11, cwY = py - dy * 11;
    ctx.strokeStyle = '#9a6a38'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cwX, cwY); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.fillStyle = '#4a4a4a'; ctx.fillRect(cwX - 6, cwY - 5, 12, 10); ctx.fillStyle = '#5e5e5e'; ctx.fillRect(cwX - 6, cwY - 5, 12, 3);
    circle(px, py, 2.5, '#d9b26a');
    if (G.ready(s) && mode !== 'over') drawAmmo(G.ammo(s), tipX, tipY, 5);
    // the lever: leans further forward the further it throws
    const la = -0.9 + (s.notch - 1) * 1.8 / (T.notches - 1), lx = x + 24, ly = y + 2;
    ctx.strokeStyle = '#2a1c10'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + Math.sin(la) * 13, ly - Math.cos(la) * 13); ctx.stroke();
    circle(lx + Math.sin(la) * 13, ly - Math.cos(la) * 13, 2.5, '#f2c14e');
    drawOrc(x - 24 - fl * 0.85, y + 6, run, moving ? walk + 3 : 0); drawOrc(x + 24 + fl * 0.85, y + 6, -run, moving ? walk + 4.5 : 0);
    if (live) { // lightning in hand: the whole machine crackles
      const pts = [[x - 19, y + 9], [x + 19, y + 9], [px, py], [tipX, tipY], [cwX, cwY], [x - 26, y + 3], [x + 26, y + 3]];
      for (let i = 0; i < 2; i++) { const a = pts[Math.floor(Math.random() * pts.length)], b = pts[Math.floor(Math.random() * pts.length)]; if (a !== b) spark(a[0], a[1], b[0], b[1], 5); }
    }
    // reload bar
    const p = live ? 1 : s.reload > 0 ? 1 - s.reload / s.reloadFull : 1, bw = 56;
    ctx.fillStyle = '#000000aa'; ctx.fillRect(x - bw / 2 - 1, y + 19, bw + 2, 7);
    ctx.fillStyle = p >= 1 ? POWER_COLOR[G.ammo(s)] : '#a8742a'; ctx.fillRect(x - bw / 2, y + 20, bw * p, 5);
    if (p >= 1 && mode === 'play') { ctx.fillStyle = `rgba(255,240,180,${0.25 + 0.2 * Math.sin(s.t * 8)})`; ctx.fillRect(x - bw / 2, y + 20, bw, 5); }
  }

  const POWER_COLOR = { rock: '#f2c14e', fire: '#ff7a1a', bolt: '#ffe94a', water: '#4aa3ff', bomb: '#c9c9c9', draught: '#ff5a4c' };
  const POWER_NAME = { fire: 'Fire rocks', bolt: 'Lightning', water: 'Water balloons' };
  // a jagged spark from one point to another, different every frame
  function spark(x1, y1, x2, y2, jag, alpha) {
    const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 7)), pts = [[x1, y1]];
    for (let i = 1; i < n; i++) pts.push([lerp(x1, x2, i / n) + (Math.random() - 0.5) * 2 * jag, lerp(y1, y2, i / n) + (Math.random() - 0.5) * 2 * jag]);
    pts.push([x2, y2]);
    ctx.save(); ctx.globalAlpha *= alpha == null ? 1 : alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [w, c] of [[3, '#ffe94a66'], [1.2, '#fffbe0']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); for (const q of pts) ctx.lineTo(q[0], q[1]); ctx.stroke(); }
    ctx.restore();
  }
  // what a drop looks like in its ring (and in the badge): lightning is a bolt, a draught is a mug, the rest are their ammo
  function drawToken(kind, x, y, rr) {
    const k = rr / 5;
    if (kind === 'bolt') {
      ctx.fillStyle = '#ffe94a'; ctx.strokeStyle = '#7a5a00'; ctx.lineWidth = 0.8; ctx.lineJoin = 'round';
      ctx.beginPath(); for (const [i, [dx, dy]] of [[1.5, -7], [-3.5, 1], [-0.5, 1], [-1.5, 7], [3.5, -1.5], [0.5, -1.5]].entries()) ctx[i ? 'lineTo' : 'moveTo'](x + dx * k, y + dy * k); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (kind === 'draught') {
      ctx.strokeStyle = '#f4efe0'; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.arc(x + 3.2 * k, y + 1.2 * k, 2.6 * k, -1.3, 1.3); ctx.stroke(); // the handle
      ctx.fillStyle = '#d98a1e'; ctx.fillRect(x - 4.5 * k, y - 3 * k, 8 * k, 9 * k); ctx.fillStyle = '#f2b33c'; ctx.fillRect(x - 3.2 * k, y - 2 * k, 1.8 * k, 7 * k);
      ctx.fillStyle = '#8a5210'; ctx.fillRect(x - 4.5 * k, y + 5 * k, 8 * k, 1.2 * k);
      for (const [dx, r] of [[-3, 2.3], [-0.4, 2.8], [2.4, 2.2]]) circle(x + dx * k, y - 4 * k, r * k, '#fffdf2'); // foam
    } else drawAmmo(kind, x, y, rr);
  }
  function drawAmmo(kind, x, y, rr) {
    if (kind === 'bolt') { // an electrified rock: a rock in a yellow glow, with sparks jumping off it
      circle(x, y, rr * 1.7, '#ffe94a33'); circle(x, y, rr, '#8a8a92'); circle(x - rr * 0.3, y - rr * 0.3, rr * 0.45, '#c8c8d4'); circle(x + rr * 0.35, y + rr * 0.3, rr * 0.25, '#5f5f6a');
      for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, b = a + 1.6 + Math.random() * 1.6; spark(x + Math.cos(a) * rr * 0.9, y + Math.sin(a) * rr * 0.9, x + Math.cos(b) * rr * 1.7, y + Math.sin(b) * rr * 1.7, rr * 0.35); }
    }
    else if (kind === 'bomb') { circle(x, y, rr * 1.05, '#1e1e24'); circle(x - rr * 0.35, y - rr * 0.35, rr * 0.3, '#4a4a58'); ctx.strokeStyle = '#a07a4a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + rr * 0.5, y - rr * 0.8); ctx.lineTo(x + rr * 0.9, y - rr * 1.4); ctx.stroke(); circle(x + rr * 0.95, y - rr * 1.5, 1.5 + Math.random() * 1.5, Math.random() < 0.5 ? '#ffd23a' : '#ff7a1a'); }
    else if (kind === 'water') { circle(x, y, rr * 1.05, '#2f7fe0'); circle(x - rr * 0.35, y - rr * 0.35, rr * 0.35, '#bfe0ff'); ctx.fillStyle = '#2f7fe0'; ctx.beginPath(); ctx.moveTo(x - rr * 0.3, y - rr * 0.95); ctx.lineTo(x + rr * 0.3, y - rr * 0.95); ctx.lineTo(x, y - rr * 1.5); ctx.fill(); }
    else if (kind === 'fire') { circle(x, y, rr * 1.5, '#ff7a1a44'); circle(x, y, rr, '#6a4a3a'); circle(x - rr * 0.3, y - rr * 0.3, rr * 0.45, '#ff9a2a'); flame(x, y - rr * 0.6, rr * 0.6, 3); }
    else { circle(x, y, rr, '#7d7d7d'); circle(x - rr * 0.3, y - rr * 0.3, rr * 0.45, '#a5a5a5'); circle(x + rr * 0.35, y + rr * 0.3, rr * 0.25, '#5f5f5f'); }
  }
  function drawRock(r) {
    const p = G.rockAt(r), k = Math.min(1, p.lift / 60);
    ellipse(p.x, p.groundY, 5 + 3 * (1 - k), 2.5 + 1 * (1 - k), `rgba(0,0,0,${0.5 - 0.25 * k})`);
    const y = p.groundY - p.lift, rr = 6 + 4 * k;
    if (r.kind === 'bolt') { const q = G.rockAt({ ...r, t: Math.max(0, r.t - 0.09) }); spark(q.x, q.groundY - q.lift, p.x, y, 4, 0.8); } // it trails a spark
    if (r.kind === 'fire') for (let i = 1; i <= 4; i++) { const q = G.rockAt({ ...r, t: Math.max(0, r.t - i * 0.03) }); circle(q.x, q.groundY - q.lift, rr * (1 - i * 0.18), `rgba(255,${120 + i * 20},40,${0.5 - i * 0.1})`); }
    drawAmmo(r.kind, p.x, y, rr);
  }

  function drawBlast(b) {
    const size = G.blastSize(b.kind), q = Math.min(1, b.t / 0.35), fade = 1 - b.t / 1.2;
    const flash = b.kind === 'bolt' ? '255,252,200' : b.kind === 'water' ? '190,225,255' : b.kind === 'bomb' ? '255,240,200' : '255,230,150', ring = b.kind === 'bolt' ? '255,233,74' : b.kind === 'water' ? '90,165,255' : b.kind === 'fire' ? '255,120,40' : '255,190,90';
    if (b.kind === 'bolt' && b.t < 0.3) for (let i = 0; i < 5; i++) { const a = i * 1.257 + b.x, rr = size * (0.5 + 0.5 * Math.min(1, b.t / 0.12)); spark(b.x, b.y, b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr * 0.7, 6, 1 - b.t / 0.3); } // the charge jumps out along the ground
    if (b.t < 0.12) circle(b.x, b.y, size * (b.kind === 'bomb' ? 0.9 : 0.7), `rgba(${flash},${0.75 * (1 - b.t / 0.12)})`);
    ctx.strokeStyle = `rgba(${ring},${0.8 * fade})`; ctx.lineWidth = (b.kind === 'bomb' ? 5 : 3) * fade + 0.5;
    ctx.beginPath(); ctx.arc(b.x, b.y, size * (0.3 + 0.7 * (1 - (1 - q) * (1 - q))), 0, 7); ctx.stroke();
  }

  function drawPowerBadge() {
    if (!s.power || mode !== 'play') return;
    const k = s.power.kind, w = 96, x = 6, y = F.h - 30;
    ctx.fillStyle = '#0a0e18cc'; ctx.fillRect(x, y, w, 26); ctx.strokeStyle = POWER_COLOR[k]; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, 26);
    drawToken(k, x + 12, y + 12, k === 'bolt' ? 4 : 5);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '800 11px Inter, sans-serif'; ctx.fillStyle = '#f8ecd6'; ctx.fillText(POWER_NAME[k], x + 23, y + 10);
    ctx.fillStyle = '#00000088'; ctx.fillRect(x + 23, y + 18, w - 29, 3);
    ctx.fillStyle = POWER_COLOR[k]; ctx.fillRect(x + 23, y + 18, (w - 29) * Math.max(0, s.power.left / T.powerTime), 3);
  }

  // the combo, top right of the field: the multiplier once there is one, and the count of hits in a row
  function drawCombo() {
    if (mode !== 'play' || s.combo < 2) return;
    const m = G.comboMult(s), next = T.comboAt.find(n => n > s.combo), k = 1 + comboPop * 0.5;
    ctx.save(); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (m > 1) { ctx.translate(F.w - 8, 62); ctx.scale(k, k); ctx.font = '900 26px Cinzel, serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#120904'; ctx.strokeText('x' + m, 0, 0); ctx.fillStyle = ['', '', '#ffe08a', '#ffb13a', '#ff6a5c'][m]; ctx.fillText('x' + m, 0, 0); ctx.setTransform(sx, 0, 0, sy, 0, 0); }
    ctx.font = '800 10.5px Inter, system-ui, sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = '#120904'; const t = s.combo + ' in a row' + (next ? ' (x' + (m + 1) + ' at ' + next + ')' : '');
    ctx.strokeText(t, F.w - 8, m > 1 ? 82 : 58); ctx.fillStyle = '#f8ecd6'; ctx.fillText(t, F.w - 8, m > 1 ? 82 : 58);
    ctx.restore();
  }

  function drawBanner() {
    if (!banner) return;
    const a = Math.min(1, banner.t / 0.25, (banner.life - banner.t) / 0.4);
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 30px Cinzel, serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#120904'; ctx.strokeText(banner.text, F.w / 2, 200); ctx.fillStyle = banner.color; ctx.fillText(banner.text, F.w / 2, 200);
    if (banner.sub) { ctx.font = '700 14px Inter, sans-serif'; ctx.lineWidth = 4; ctx.strokeText(banner.sub, F.w / 2, 230); ctx.fillStyle = '#f8ecd6'; ctx.fillText(banner.sub, F.w / 2, 230); }
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const shx = shake > 0 ? (Math.random() - 0.5) * 6 * shake : 0, shy = shake > 0 ? (Math.random() - 0.5) * 6 * shake : 0;
    ctx.setTransform(sx, 0, 0, sy, shx * sx, shy * sy);
    ctx.drawImage(bg, 0, 0, F.w, F.h);
    for (const c of craters) { const a = Math.min(1, c.life / 2), m = c.big ? 1.5 : 1; ellipse(c.x, c.y, 16 * m, 7 * m, `rgba(20,14,8,${0.55 * a})`); ellipse(c.x, c.y - 1, 11 * m, 4 * m, `rgba(60,44,26,${0.5 * a})`); }
    for (const m of s.muds) drawMud(m);
    for (const f of s.fires) drawFire(f);
    for (const d of s.drops) drawDrop(d);
    for (const b of s.blasts) drawBlast(b);
    const zs = s.zombies.slice().sort((a, b) => a.y - b.y);
    for (const z of zs) drawEnemy(z);
    for (const p of bits) { ctx.fillStyle = p.c; ctx.fillRect(p.x - 1.5, p.y - p.h - 1.5, 3, 3); }
    drawTrebuchet();
    for (const r of s.rocks) drawRock(r);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const f of floats) { ctx.globalAlpha = Math.min(1, f.life); ctx.font = `900 ${f.big ? 20 : 16}px Cinzel, serif`; ctx.lineWidth = 4; ctx.strokeStyle = '#120904'; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y); }
    ctx.globalAlpha = 1;
    if (hurtFlash > 0) { const g = ctx.createLinearGradient(0, F.h, 0, F.h - 220); g.addColorStop(0, `rgba(229,72,77,${0.55 * hurtFlash})`); g.addColorStop(1, 'rgba(229,72,77,0)'); ctx.fillStyle = g; ctx.fillRect(0, F.h - 220, F.w, 220); }
    drawPowerBadge();
    drawCombo();
    drawBanner();
    drawBubble();
    if (mode === 'intro') drawIntro();
    if (mode === 'over') { ctx.fillStyle = `rgba(6,8,14,${0.5 * Math.min(1, fleeT / 1.6)})`; ctx.fillRect(0, 0, F.w, F.h); } // night closes in
  }

  // ---------- the cold open ----------
  // First game on this device: wind and a bell, a hand comes up out of a grave, the title slams in a word at a
  // time, the orcs wheel the trebuchet in, then START! After that only the roll in and START! A tap skips to START!
  const GRAVE = { x: 246, y: 338 };
  function introTimes() { const o = intro.long ? 4.0 : 0; return { roll: o, start: o + 1.25, end: o + 2.15 }; }
  function slam(text, at, y, size, color, spacing) {
    const t = intro.t - at; if (t < 0) return;
    const k = t < 0.14 ? lerp(2.4, 1, t / 0.14) : 1, T = introTimes(), a = Math.min(1, t / 0.08) * Math.max(0, Math.min(1, (T.roll + 0.55 - intro.t) / 0.4));
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(F.w / 2, y); ctx.scale(k, k);
    ctx.font = `900 ${size}px Cinzel, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    try { ctx.letterSpacing = (spacing || 0) + 'px'; } catch (e) { }
    ctx.lineWidth = size > 30 ? 6 : 4; ctx.strokeStyle = '#05070c'; ctx.strokeText(text, 0, 0); ctx.fillStyle = color; ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  function drawIntro() {
    const t = intro.t, T = introTimes();
    if (intro.long) {
      const dark = 0.72 * Math.max(0, Math.min(1, (T.roll + 0.5 - t) / 0.7));
      if (dark > 0) { ctx.fillStyle = `rgba(4,6,12,${dark})`; ctx.fillRect(0, 0, F.w, F.h); }
      // the grave, and the hand that comes up out of it
      const ga = Math.max(0, Math.min(1, t / 0.6, (T.roll + 1.0 - t) / 0.5));
      if (ga > 0) {
        ctx.save(); ctx.globalAlpha = ga;
        const up = t < 1.3 ? 0 : t < 1.75 ? (t - 1.3) / 0.45 : t > T.roll + 0.3 ? Math.max(0, 1 - (t - T.roll - 0.3) / 0.35) : 1;
        ctx.fillStyle = '#7b8494'; ctx.beginPath(); ctx.moveTo(GRAVE.x - 13, GRAVE.y - 6); ctx.lineTo(GRAVE.x - 13, GRAVE.y - 30); ctx.quadraticCurveTo(GRAVE.x, GRAVE.y - 44, GRAVE.x + 13, GRAVE.y - 30); ctx.lineTo(GRAVE.x + 13, GRAVE.y - 6); ctx.fill();
        ctx.fillStyle = '#5d6676'; ctx.fillRect(GRAVE.x - 13, GRAVE.y - 12, 26, 6); ctx.fillStyle = '#4a5260'; ctx.fillRect(GRAVE.x - 6, GRAVE.y - 30, 12, 2); ctx.fillRect(GRAVE.x - 1, GRAVE.y - 34, 2, 12);
        ellipse(GRAVE.x, GRAVE.y + 8, 20, 7, '#2a1f12'); ellipse(GRAVE.x - 2, GRAVE.y + 6, 15, 4.5, '#4a3820');
        if (up > 0) { // forearm and four grabbing fingers
          const hx = GRAVE.x + 1 + (up >= 1 ? Math.sin(t * 9) * 1.5 : 0), top = GRAVE.y + 6 - 22 * up;
          ctx.save(); ctx.beginPath(); ctx.rect(GRAVE.x - 20, GRAVE.y - 40, 40, 46); ctx.clip();
          ctx.fillStyle = '#7fae62'; ctx.fillRect(hx - 3.5, top + 6, 7, 26); ctx.fillStyle = '#8fc070'; ctx.fillRect(hx - 5.5, top, 11, 8);
          for (let i = 0; i < 4; i++) ctx.fillRect(hx - 5.5 + i * 3, top - 5 - (i % 2) * 2 + (up >= 1 ? Math.sin(t * 12 + i) * 1.2 : 0), 2, 6);
          ctx.fillStyle = '#5c8a46'; ctx.fillRect(hx - 3.5, top + 12, 7, 1.5);
          ctx.restore();
        }
        ctx.restore();
      }
      slam('TREBUCHET', 2.2, 176, 38, '#f2c14e', 1);
      slam('OF THE', 2.7, 214, 17, '#f8ecd6', 5);
      slam('DEAD', 3.2, 258, 56, '#e5484d', 3);
    }
    // START!, flashing like it should
    const st = t - T.start;
    if (st >= 0 && Math.floor(st / 0.11) % 2 === 0) {
      const k = st < 0.12 ? lerp(1.8, 1, st / 0.12) : 1;
      ctx.save(); ctx.translate(F.w / 2, 230); ctx.scale(k, k); ctx.font = '900 58px Cinzel, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      try { ctx.letterSpacing = '3px'; } catch (e) { }
      ctx.lineWidth = 8; ctx.strokeStyle = '#05070c'; ctx.strokeText('START!', 0, 0); ctx.fillStyle = '#ffe08a'; ctx.fillText('START!', 0, 0);
      ctx.restore();
    }
  }
  function stepIntro(dt) {
    const before = intro.t, T = introTimes(); intro.t += dt; s.t += dt;
    const cue = (at, fn) => { if (before < at && intro.t >= at) fn(); };
    if (intro.long) {
      cue(0.05, () => sfx('wind')); cue(0.5, () => sfx('bell'));
      cue(1.3, () => { sfx('rise'); burst(GRAVE.x, GRAVE.y + 6, 14, ['#4a3820', '#2a1f12'], 45); });
      cue(2.2, () => { sfx('slam'); shake = 0.5; }); cue(2.7, () => { sfx('slam'); shake = 0.3; }); cue(3.2, () => { sfx('bomb'); shake = 1; });
    }
    cue(T.start, () => sfx('start'));
    // the orcs wheel it in from the left
    const q = Math.max(0, Math.min(1, (intro.t - T.roll) / 1.15)), e = 1 - (1 - q) * (1 - q);
    s.x = lerp(-70, F.w / 2, e); s.moving = q > 0 && q < 1 ? 1 : 0;
    if (intro.t >= T.end) beginPlay();
  }
  function skipIntro() { if (mode === 'intro') { const T = introTimes(); if (intro.t < T.start) { intro.t = T.start - 0.001; shake = 0; } } }
  function beginPlay() { intro = null; mode = 'play'; s.t = 0; s.x = F.w / 2; s.moving = 0; firedAt = -9; }

  // ---------- the crew has opinions ----------
  // Short lines in a speech bubble over one of the four orcs. Most are a roll of the dice so they stay a surprise;
  // the big moments (a life lost, a wave cleared, a new kind of enemy) always get one.
  const LINES = {
    start: ['Me push. You aim.', 'Nobody said zombies!', 'We get paid for this?', 'Left is... that way?', 'I only signed up for the snacks.'],
    fire: ['Bye, rock!', 'Heave!', 'Rock go now!', 'That was my favorite rock.', 'Fly, little boulder!', 'Fling!'],
    miss: ['Close! (No.)', 'Wind. Definitely wind.', 'The grass had it coming.', 'You scared them, at least.', 'Aim is more of a suggestion.', 'Good hole, though.'],
    kill: ['Got him!', 'He is re-dead!', 'Stay dead this time!', 'Sorry! Not sorry.', 'Flat is a good look on you!'],
    multi: ['Family discount!', 'That is a lot of legs.', 'STRIKE!', 'Do it again! Do it again!', 'Zombie pancakes!'],
    bomb: ['Big boom time!', 'Cover your ears, Grug!', 'I lit it! I think!', 'Fire in the field!', 'Who brought the loud one?'],
    noBombs: ['No more booms.', 'Booms all gone. Sad.', 'Back to rocks, I guess.'],
    fire_power: ['Ooh, warm rocks!', 'Hot hot hot hot!', 'Who set the rocks on fire? Thank you!'],
    bolt: ['Zap zap zap!', 'My teeth are buzzing!', 'Grug is glowing!', 'Fast legs! FAST LEGS!', 'Do not lick the rocks, Grug.'],
    headshot: ['Right in the face!', 'He lost his head!', 'Bonk!', 'That is where the thinking was!', 'Did you aim that? On purpose?'],
    draughtDrop: ['Somebody dropped a drink!', 'Is that a draught? Out HERE?', 'Do not let it go flat!'],
    draught: ['Tastes like courage!', 'Grug feels better!', 'Mine! ...Fine, we share.', 'One for the road!', 'Ahh. Where were we?'],
    water: ['Who filled these?', 'Mud bath! Very fancy.', 'Do not drink the ammo, Grug.'],
    wave: ['More?!', 'Do they not have homes?', 'I counted. It is too many.', 'Here they come again.', 'Did we leave the gate open?'],
    cleared: ['Lunch?', 'We did a war!', 'Is it over? ...No?', 'Nap time.', 'I was very brave. Tell everyone.'],
    ghost: ['You cannot smash a ghost! ...You can?', 'It went through Grug!'],
    troll: ['That one is bigger than Grug.', 'Hit it twice. Maybe three times. Just keep hitting.'],
    stoneTroll: ['It is a rock with opinions.', 'We are throwing rocks at a rock.'],
    goblin: ['Hold still, you little weasel!', 'It moved! That is cheating!', 'Grug has a cousin who looks like that.'],
    bat: ['Rocks do not go UP, do they?', 'It is in my hair! IT IS IN MY HAIR!', 'Wait for it to stop. Then bonk.'],
    giant: ['That is not a troll. That is a hill.', 'Hit it in the middle! Lots!', 'Grug, hide behind me. No, I hide behind you.', 'Why is it carrying a grave?!'],
    giantDown: ['TIMBER!', 'We felled a hill!', 'Tell everyone it was bigger.', 'Is the ground supposed to shake?'],
    shield: ['Clang!', 'He brought a plate!', 'Hit him again, the door is open now!'],
    combo: ['Do not miss. DO NOT MISS.', 'Somebody write this down!', 'We are on a roll!', 'Is this what winning is?'],
    comboLost: ['It was fun while it lasted.', 'Who sneezed?', 'Back to one. Like Grug counts.'],
    sidestep: ['Stop wiggling!', 'He did the hop again!', 'Left! No, other left!', 'Why will it not hold STILL?'],
    skeleton: ['He forgot his skin!', 'Bones! In the dirt!', 'Somebody count the graves.', 'That one was already dead twice.'],
    hurt: ['They touched me!', 'Not the face!', 'Mommy.', 'I quit. (I cannot quit.)', 'It bit the trebuchet!'],
    lastLife: ['It was nice knowing you, Grug.', 'One more and I am running.', 'Tell my rock I loved it.'],
    lever: ['Up. Down. Make up mind!', 'The lever is not a toy!', 'Far! No, near! No, far!'],
    over: ['RUN!', 'Every orc for himself!', 'I left the stove on!', 'Tell them we tried a little!', 'Grug first! Grug first!'],
  };
  const ODDS = { fire: 0.12, miss: 0.4, kill: 0.1, bomb: 0.6, noBombs: 0.7, skeleton: 0.35, wave: 0.6, lever: 1, headshot: 0.5, draughtDrop: 0.6, sidestep: 0.08, shield: 0.4, comboLost: 0.6 };
  function say(key, must) {
    const set = LINES[key]; if (!set) return;
    if (!must && (bubbleCool > 0 || Math.random() > (ODDS[key] == null ? 1 : ODDS[key]))) return;
    let text = set[Math.floor(Math.random() * set.length)]; if (text === lastLine) text = set[(set.indexOf(text) + 1) % set.length];
    lastLine = text;
    bubble = { text, t: 0, life: 1.5 + text.length * 0.05, orc: Math.floor(Math.random() * 4), x: s.x };
    bubbleCool = bubble.life + 2.5;
  }
  function drawBubble() {
    if (!bubble) return;
    const b = bubble, a = Math.min(1, b.t / 0.12, (b.life - b.t) / 0.25); if (a <= 0) return;
    const ox = [-34, -24, 24, 34][b.orc], from = (mode === 'over' ? b.x : s.x) + ox, fy = F.trebY - 20;
    ctx.save(); ctx.font = '800 11.5px Inter, system-ui, sans-serif'; try { ctx.letterSpacing = '0px'; } catch (e) { }
    // long lines take two rows so they stay on the field
    let rows = [b.text];
    if (ctx.measureText(b.text).width > 190) { const w = b.text.split(' '); let cut = 1, bestD = 1e9; for (let i = 1; i < w.length; i++) { const d = Math.abs(ctx.measureText(w.slice(0, i).join(' ')).width - ctx.measureText(w.slice(i).join(' ')).width); if (d < bestD) { bestD = d; cut = i; } } rows = [w.slice(0, cut).join(' '), w.slice(cut).join(' ')]; }
    const tw = Math.max(...rows.map(r => ctx.measureText(r).width)), bw = tw + 16, bh = rows.length * 14 + 9;
    const bx = Math.max(4, Math.min(F.w - bw - 4, from - bw / 2)), by = fy - 12 - bh, k = b.t < 0.12 ? lerp(0.6, 1, b.t / 0.12) : 1;
    ctx.globalAlpha = a; ctx.translate(from, fy); ctx.scale(k, k); ctx.translate(-from, -fy);
    const tx = Math.max(bx + 9, Math.min(bx + bw - 9, from));
    ctx.fillStyle = '#fffbe9'; ctx.strokeStyle = '#120904'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(tx - 5, by + bh - 1); ctx.lineTo(from, fy - 2); ctx.lineTo(tx + 5, by + bh - 1); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 7); else ctx.rect(bx, by, bw, bh); ctx.stroke(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(tx - 4, by + bh - 2); ctx.lineTo(from, fy - 3.5); ctx.lineTo(tx + 4, by + bh - 2); ctx.fill();
    ctx.fillStyle = '#1a0f06'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    rows.forEach((r, i) => ctx.fillText(r, bx + bw / 2, by + 5 + 7 + i * 14));
    ctx.restore();
  }

  // ---------- what just happened ----------
  const KILL_BITS = { zombie: '#8fa67a', ghost: '#dceeff', skeleton: '#efe9d6', troll: '#7a8a3c', stoneTroll: '#7d8aa6', goblin: '#d9963f', bat: '#8a66b8', giant: '#66755a' };
  function burst(x, y, n, colors, speed) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = (0.3 + Math.random()) * speed; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, h: 0, vh: 60 + Math.random() * 120, life: 0.9, c: colors[i % colors.length] }); } }
  function handle(e) {
    if (e.type === 'fire') { firedAt = s.t; sfx(e.kind === 'bolt' ? 'zap' : 'fire'); if (e.kind === 'bomb') { bombUi(); say(s.bombs === 0 ? 'noBombs' : 'bomb'); } else if (e.kind !== 'bolt') say('fire'); }
    else if (e.type === 'lever') { sfx('lever'); leverUi(); if (navigator.vibrate) try { navigator.vibrate(8); } catch (err) { }
      leverFuss = leverFuss.filter(t => s.t - t < 2.5); leverFuss.push(s.t); if (leverFuss.length >= 8) { leverFuss = []; say('lever'); } }
    else if (e.type === 'ready') { if (G.ammo(s) !== 'bolt') sfx('ready'); }
    else if (e.type === 'land') {
      if (e.kind === 'bolt') { craters.push({ x: e.x, y: e.y, life: 6 }); if (craters.length > 14) craters.shift(); burst(e.x, e.y, 12, ['#ffe94a', '#fffbe0', '#5a4630'], 100); shake = Math.max(shake, 0.25); sfx('zapLand'); }
      else if (e.kind === 'water') { burst(e.x, e.y, 22, ['#bfe0ff', '#4aa3ff', '#4d3820'], 110); shake = Math.max(shake, 0.3); sfx('splash'); }
      else {
        craters.push({ x: e.x, y: e.y, life: 6, big: e.kind === 'bomb' }); if (craters.length > 14) craters.shift();
        burst(e.x, e.y, e.kind === 'bomb' ? 30 : 14, e.kind === 'fire' ? ['#ff7a1a', '#ffd23a', '#5a4630'] : ['#5a4630', '#6b5438'], e.kind === 'bomb' ? 150 : 90);
        shake = Math.max(shake, e.kind === 'bomb' ? 1 : 0.5);
        sfx(e.kind === 'bomb' ? 'bomb' : 'land');
      }
      if (e.kills >= 4) floats.push({ x: e.x, y: e.y - 42, text: 'Smash!', color: '#ffe08a', life: 1.1, big: true });
      if (e.kills >= 3) say('multi', true); else if (e.heads > 0) say('headshot'); else if (e.kills > 0) say('kill'); else if (!e.hit && e.kind !== 'bolt') say('miss');
    }
    else if (e.type === 'kill') {
      burst(e.x, e.y, 8, [KILL_BITS[e.kind] || '#8fa67a'], 70);
      if (e.kind === 'giant') { burst(e.x, e.y - 10, 40, ['#66755a', '#7a8a6c', '#7b8494', '#4a3a2a'], 170); shake = 1.4; craters.push({ x: e.x, y: e.y + 10, life: 6, big: true }); banner = { text: 'Giant down!', sub: '+' + e.points + ' points', color: '#9ad17a', t: 0, life: 1.8 }; sfx('bossDown'); say('giantDown', true); }
      if (e.head) { // a direct hit: double points, and it says so
        burst(e.x, e.y - 8, 10, ['#ff5a4c', '#ffe08a'], 120);
        floats.push({ x: Math.max(78, Math.min(F.w - 78, e.x)), y: e.y - 24, text: 'Headshot! +' + e.points, color: '#ff6a5c', life: 1.3, big: true }); sfx('head');
      } else floats.push({ x: e.x, y: e.y - 20, text: '+' + e.points, color: '#f2c14e', life: 1.0, big: e.points >= 2 });
      sfx('hit');
    }
    else if (e.type === 'shield') { burst(e.x, e.y, 9, ['#8a5a30', '#6b4423', '#c9ccd4'], 110); floats.push({ x: e.x, y: e.y - 20, text: 'Clang!', color: '#c9ccd4', life: 0.8 }); sfx('clang'); say('shield'); }
    else if (e.type === 'combo') { comboPop = 1; floats.push({ x: Math.max(60, Math.min(F.w - 60, e.x)), y: e.y - 44, text: 'Combo x' + e.mult + '!', color: ['', '', '#ffe08a', '#ffb13a', '#ff6a5c'][e.mult], life: 1.2, big: true }); sfx('combo' + e.mult); say('combo'); }
    else if (e.type === 'comboLost') { floats.push({ x: F.w - 52, y: 70, text: 'Combo lost', color: '#b9b0a0', life: 1 }); sfx('comboLost'); say('comboLost'); }
    else if (e.type === 'boss') { sfx('boss'); shake = Math.max(shake, 0.8); }
    else if (e.type === 'sidestep') { burst(e.x, e.y + 6, 5, ['#6b5438', '#8a7a5a'], 35); sfx('hop'); say('sidestep'); }
    else if (e.type === 'rise') { burst(e.x, e.y + 6, 12, ['#4a3820', '#2a1f12'], 40); sfx('rise'); say('skeleton'); }
    else if (e.type === 'power') { banner = { text: POWER_NAME[e.kind] + '!', sub: { fire: 'They leave the ground burning', bolt: 'Fast orcs, no reloading. Hold Fire!', water: 'They leave mud that slows the horde' }[e.kind], color: POWER_COLOR[e.kind], t: 0, life: 1.6 }; sfx('power'); say(e.kind === 'fire' ? 'fire_power' : e.kind, true); }
    else if (e.type === 'powerEnd') sfx('powerEnd');
    else if (e.type === 'drop') { sfx('drop'); if (e.kind === 'draught') say('draughtDrop'); }
    else if (e.type === 'heal') { // a draught: one heart back
      burst(e.x, e.y - 8, 16, ['#fffdf2', '#f2b33c', '#d98a1e'], 90);
      floats.push({ x: e.x, y: e.y - 22, text: '+♥', color: '#ff5a4c', life: 1.4, big: true });
      banner = { text: 'A draught!', sub: 'One heart back', color: '#ff6a5c', t: 0, life: 1.5 }; sfx('heal'); say('draught', true);
      hud(); const l = $('lives'); l.classList.remove('hit', 'heal'); void l.offsetWidth; l.classList.add('heal');
    }
    else if (e.type === 'dropGone') burst(e.x, e.y - 10, 6, ['#ffffff88'], 30);
    else if (e.type === 'hurt') { hurtFlash = 1; shake = 1; sfx('hurt'); if (s.lives > 0) say(s.lives === 1 ? 'lastLife' : 'hurt', true); const l = $('lives'); l.classList.remove('hit', 'heal'); void l.offsetWidth; l.classList.add('hit'); }
    else if (e.type === 'wave') { banner = { text: 'Wave ' + e.wave, sub: newcomers(e.wave) || (e.wave === 1 ? 'Here they come' : G.waveSize(e.wave) + ' coming'), color: e.boss ? '#ff6a5c' : '#f2c14e', t: 0, life: e.boss ? 2.4 : 1.8 }; sfx('wave'); bombUi();
      const fresh = ['ghost', 'troll', 'goblin', 'stoneTroll', 'bat'].find(k => G.KINDS[k].from === e.wave); if (e.boss) say('giant', true); else if (fresh) say(fresh, true); else if (e.wave === 1) say('start', true); else say('wave'); }
    else if (e.type === 'cleared') { banner = { text: 'Wave cleared', sub: 'Reload and get ready', color: '#9ad17a', t: 0, life: T.breakTime - 0.4 }; sfx('cleared'); say('cleared', true); }
    else if (e.type === 'over') gameOver();
  }
  function newcomers(w) {
    const names = { ghost: 'Ghosts are coming. They are fast.', troll: 'Trolls! Two hits each.', goblin: 'Goblins! They do not hold still.', stoneTroll: 'Stone trolls! Three hits each.', bat: 'Bats! They zigzag, then hang still.' };
    const plural = { goblin: 'Goblins', bat: 'Bats' }; let fresh = '';
    for (const k of ['ghost', 'troll', 'goblin', 'stoneTroll', 'bat']) if (G.KINDS[k].from === w) fresh = k;
    if (G.isBossWave(w)) return fresh && plural[fresh] ? plural[fresh] + ', and a giant!' : 'A giant! Hit it in the middle.'; // every 4th wave
    if (fresh) return names[fresh];
    if (w === T.shieldFrom) return 'Some of them carry shields now.';
    return '';
  }

  function hud() {
    $('score').textContent = s.score;
    $('wave').textContent = s.wave || '-';
    $('lives').textContent = '♥'.repeat(s.lives) + '♡'.repeat(T.lives - s.lives);
    $('best').textContent = Math.max(best(), s.score);
    const am = G.ammo(s), p = am === 'bolt' ? 1 : s.reload > 0 ? 1 - s.reload / s.reloadFull : 1, fb = $('fire'); // lightning never shows a reload
    fb.style.setProperty('--p', p.toFixed(3));
    fb.classList.toggle('wait', p < 1);
    fb.dataset.ammo = am;
    $('fireLabel').textContent = p < 1 ? 'RELOADING' : { rock: 'FIRE', fire: 'FIRE ROCK', bolt: 'RAPID FIRE', water: 'BALLOON' }[am];
    const bb = $('bomb'), can = G.canBomb(s) && mode === 'play';
    if (bb.classList.contains('off') === can) bb.classList.toggle('off', !can);
  }
  // the bomb button: one black dot for every bomb still in hand this wave
  function bombUi() {
    $('bombLeft').innerHTML = Array.from({ length: T.bombsPerWave }, (_, i) => `<i class="${i < s.bombs ? 'on' : ''}"></i>`).join('');
    $('bomb').setAttribute('aria-label', 'Throw a bomb. ' + s.bombs + ' left this wave.');
  }
  // the lever on the right: its handle sits on one of the notches, top is furthest
  function leverUi() {
    $('ticks').innerHTML = Array.from({ length: T.notches }, (_, i) => `<i class="${T.notches - i === s.notch ? 'on' : ''}"></i>`).join('');
    $('handle').style.setProperty('--at', (T.notches - s.notch) / (T.notches - 1));
    $('lever').setAttribute('aria-valuenow', s.notch); $('lever').setAttribute('aria-valuemax', T.notches);
    $('lever').style.setProperty('--n', T.notches);
  }

  function startGame() {
    s = G.newGame({ wave: startWave }); craters = []; bits = []; floats = []; banner = null; firedAt = -9;
    bubble = null; bubbleCool = 0; fleeT = 0; leverFuss = []; comboPop = 0; $('treb').classList.remove('fallen');
    $('startCard').classList.add('hidden'); $('overCard').classList.add('hidden');
    // the cold open: the long one the first time on this device, then just the roll in and START!
    let seen = false; try { seen = localStorage.getItem(INTRO_SEEN) === '1'; localStorage.setItem(INTRO_SEEN, '1'); } catch (e) { }
    intro = { t: 0, long: !seen }; mode = 'intro'; s.x = -70;
    leverUi(); bombUi(); hud(); sfx('tap');
  }
  const EPITAPHS = ['They were very brave. Briefly.', 'Cause of death: zombies.', 'Gone to the big tavern in the sky.', 'The orcs send their regards. From far away.', 'It seemed like enough rocks.', 'Beloved by four orcs, roughly.', 'Should have aimed more.'];
  function gameOver() {
    mode = 'over'; overAt = performance.now();
    const old = best(), isBest = s.score > old; if (isBest) saveBest(s.score);
    fleeT = 0; say('over', true);
    // four tombstones, one for each number: points, smashed, waves held and headshots. And a few kind words.
    const who = (window.ARCADE && window.ARCADE.name) || '';
    $('tombName').textContent = who ? who + (/s$/i.test(who) ? "' line" : "'s line") : 'the line';
    $('tPoints').textContent = s.score; $('tSmashed').textContent = s.kills; $('tWaves').textContent = s.wavesCleared; $('tHeads').textContent = s.headshots;
    $('epitaph').textContent = (isBest && s.score > 0 ? 'A new best. ' : '') + EPITAPHS[Math.floor(Math.random() * EPITAPHS.length)];
    hud(); sfx('over');
    // the orcs run and the arm drops first; then the stones come up one after another
    const fallen = s; setTimeout(() => {
      if (mode !== 'over' || s !== fallen) return;
      const g = $('graves'); g.classList.remove('rise'); void g.offsetWidth; g.classList.add('rise'); $('overCard').classList.remove('hidden'); $('treb').classList.add('fallen');
      for (let i = 0; i < 4; i++) setTimeout(() => { if (mode === 'over' && s === fallen) sfx('stone'); }, i * 220);
    }, 1700);
    tryStart.over(s.score); // the Arcade saves the score and shows where it stands
  }

  // ---------- the loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!document.hidden) {
      if (mode === 'play') {
        if (held.fire) G.fire(s);
        G.step(s, dt, held, Math.random);
      } else if (mode === 'intro') stepIntro(dt);
      else if (mode === 'over') fleeT += dt;
      if (bubble) { bubble.t += dt; if (bubble.t >= bubble.life) bubble = null; }
      bubbleCool = Math.max(0, bubbleCool - dt);
      const evs = s.events.splice(0); for (const e of evs) handle(e);
      for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vh -= 400 * dt; p.h = Math.max(0, p.h + p.vh * dt); p.life -= dt; }
      bits = bits.filter(p => p.life > 0);
      for (const f of floats) { f.y -= 26 * dt; f.life -= dt; } floats = floats.filter(f => f.life > 0);
      for (const c of craters) c.life -= dt; craters = craters.filter(c => c.life > 0);
      if (banner) { banner.t += dt; if (banner.t > banner.life) banner = null; }
      hurtFlash = Math.max(0, hurtFlash - dt * 2.5); shake = Math.max(0, shake - dt * 3); comboPop = Math.max(0, comboPop - dt * 3);
      if (mode === 'play') hud();
      draw();
    }
    requestAnimationFrame(frame);
  }

  // ---------- keyboard ----------
  const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ' ': 'fire', Enter: 'fire', b: 'bomb', B: 'bomb' };
  window.addEventListener('keydown', e => {
    const k = KEYS[e.key]; if (!k) return;
    e.preventDefault();
    if (mode === 'intro') { if (k === 'fire' && !e.repeat) skipIntro(); return; }
    if (mode !== 'play') { if (k === 'fire' && !e.repeat && performance.now() - overAt > 2400) tryStart(); return; }
    if (k === 'left' || k === 'right') held[k] = true;
    else if (k === 'up' && !e.repeat) G.lever(s, 1);
    else if (k === 'down' && !e.repeat) G.lever(s, -1);
    else if (k === 'fire') { held.fire = true; if (!e.repeat) G.fire(s); }
    else if (k === 'bomb' && !e.repeat) G.bomb(s);
  });
  window.addEventListener('keyup', e => { const k = KEYS[e.key]; if (k === 'left' || k === 'right' || k === 'fire') held[k] = false; });
  window.addEventListener('blur', () => { held.left = held.right = held.fire = false; });

  // ---------- on-screen buttons ----------
  function holdButton(id, key, onPress) {
    const b = $(id);
    const down = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { } b.classList.add('on'); if (key) held[key] = true; if (onPress && mode === 'play') onPress(); };
    const up = () => { b.classList.remove('on'); if (key) held[key] = false; };
    b.addEventListener('pointerdown', down);
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  holdButton('left', 'left'); holdButton('right', 'right');
  // the lever: press or drag anywhere on it and the handle goes to the nearest notch
  (function () {
    const lv = $('lever'), slot = $('slot');
    let dragging = false;
    const to = y => {
      if (mode !== 'play') return;
      const r = slot.getBoundingClientRect(), pad = r.height / (T.notches * 2); // the notches sit a half step in from each end
      const f = Math.max(0, Math.min(1, (y - r.top - pad) / (r.height - pad * 2)));
      const want = T.notches - Math.round(f * (T.notches - 1));
      while (s.notch !== want) G.lever(s, want > s.notch ? 1 : -1);
      leverUi(); // the handle follows the finger at once; the click sound comes with the next frame
    };
    lv.addEventListener('pointerdown', e => { e.preventDefault(); dragging = true; try { lv.setPointerCapture(e.pointerId); } catch (x) { } lv.classList.add('on'); to(e.clientY); });
    lv.addEventListener('pointermove', e => { if (dragging) to(e.clientY); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) lv.addEventListener(ev, () => { dragging = false; lv.classList.remove('on'); });
    lv.addEventListener('contextmenu', e => e.preventDefault());
  })();
  holdButton('fire', 'fire', () => G.fire(s));
  holdButton('bomb', null, () => G.bomb(s));
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); skipIntro(); }); // a tap on the screen skips the cold open to START!
  // The Arcade (arcade/cabinet.js) draws the Start and Play again buttons, and a game only starts once a credit is used.
  const tryStart = window.ARCADE.cabinet('trebuchet', startGame);

  // ---------- little sounds, made on the spot (no sound files) ----------
  let ac = null, soundOn = true;
  try { soundOn = localStorage.getItem('tavern-trebuchet-sound') !== 'off'; } catch (e) { }
  function tone(type, f1, f2, dur, vol, delay) {
    const t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, cutoff) {
    const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol;
    src.connect(f).connect(g).connect(ac.destination); src.start();
  }
  function sfx(kind) {
    if (!soundOn) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      if (kind === 'fire') { tone('sine', 110, 45, 0.3, 0.5); noise(0.18, 0.25, 900); }
      else if (kind === 'land') { tone('sine', 70, 30, 0.45, 0.6); noise(0.4, 0.45, 500); }
      else if (kind === 'hit') tone('square', 220, 70, 0.18, 0.08);
      else if (kind === 'hurt') tone('sawtooth', 140, 60, 0.35, 0.15);
      else if (kind === 'wave') { tone('triangle', 392, 392, 0.18, 0.2); tone('triangle', 523, 523, 0.3, 0.2, 0.18); }
      else if (kind === 'cleared') { tone('triangle', 523, 523, 0.14, 0.18); tone('triangle', 659, 659, 0.14, 0.18, 0.14); tone('triangle', 784, 784, 0.3, 0.18, 0.28); }
      else if (kind === 'ready') tone('sine', 1200, 1100, 0.05, 0.08);
      else if (kind === 'lever') tone('square', 700, 600, 0.03, 0.05);
      else if (kind === 'over') tone('sawtooth', 300, 60, 0.9, 0.15);
      else if (kind === 'bomb') { tone('sine', 55, 25, 0.7, 0.7); noise(0.6, 0.6, 700); }
      else if (kind === 'zap') { tone('sawtooth', 1400, 260, 0.09, 0.07); noise(0.06, 0.12, 5000); }
      else if (kind === 'zapLand') { tone('sine', 80, 35, 0.3, 0.4); noise(0.22, 0.3, 3500); tone('square', 1800, 500, 0.1, 0.04); }
      else if (kind === 'head') { tone('square', 988, 988, 0.07, 0.1); tone('square', 1319, 1319, 0.07, 0.1, 0.07); tone('square', 1976, 1976, 0.16, 0.1, 0.14); }
      else if (kind === 'heal') { tone('sine', 300, 180, 0.12, 0.15); tone('sine', 260, 160, 0.12, 0.15, 0.13); tone('triangle', 659, 659, 0.12, 0.18, 0.3); tone('triangle', 880, 880, 0.3, 0.18, 0.42); }
      else if (kind === 'splash') { noise(0.35, 0.35, 1800); tone('sine', 420, 140, 0.25, 0.12); }
      else if (kind === 'clang') { tone('square', 1900, 1500, 0.12, 0.07); tone('triangle', 2900, 2500, 0.2, 0.05); noise(0.05, 0.2, 6000); }
      else if (kind === 'combo2' || kind === 'combo3' || kind === 'combo4') { const n = +kind.slice(5), f = [0, 0, 659, 784, 988][n]; for (let i = 0; i < n; i++) tone('square', f * (1 + i * 0.25), f * (1 + i * 0.25), 0.08, 0.09, i * 0.07); }
      else if (kind === 'comboLost') tone('triangle', 400, 180, 0.3, 0.1);
      else if (kind === 'boss') { tone('sawtooth', 73, 69, 1.2, 0.22); tone('sawtooth', 110, 104, 1.2, 0.12, 0.05); noise(0.8, 0.2, 250); }
      else if (kind === 'bossDown') { tone('sine', 60, 22, 1.1, 0.8); noise(0.9, 0.6, 500); tone('triangle', 523, 523, 0.14, 0.18, 0.5); tone('triangle', 784, 784, 0.3, 0.18, 0.64); }
      else if (kind === 'hop') tone('square', 420, 760, 0.07, 0.04);
      else if (kind === 'rise') { noise(0.5, 0.15, 300); tone('triangle', 180, 120, 0.5, 0.06); }
      else if (kind === 'power') { tone('triangle', 523, 523, 0.1, 0.2); tone('triangle', 784, 784, 0.1, 0.2, 0.1); tone('triangle', 1046, 1046, 0.25, 0.2, 0.2); }
      else if (kind === 'drop') { tone('sine', 880, 880, 0.08, 0.08); tone('sine', 1320, 1320, 0.12, 0.07, 0.07); }
      else if (kind === 'powerEnd') tone('triangle', 600, 300, 0.25, 0.1);
      else if (kind === 'tap') tone('sine', 900, 800, 0.04, 0.08);
      else if (kind === 'wind') noise(2.6, 0.07, 420);
      else if (kind === 'bell') { tone('sine', 196, 194, 2.2, 0.22); tone('sine', 392, 390, 1.6, 0.1); tone('sine', 587, 585, 0.9, 0.05); }
      else if (kind === 'slam') { tone('sine', 90, 40, 0.3, 0.5); noise(0.2, 0.3, 600); }
      else if (kind === 'start') { tone('square', 523, 523, 0.09, 0.1); tone('square', 659, 659, 0.09, 0.1, 0.09); tone('square', 784, 784, 0.09, 0.1, 0.18); tone('square', 1046, 1046, 0.3, 0.1, 0.27); }
      else if (kind === 'stone') { tone('sine', 70, 45, 0.3, 0.3); noise(0.25, 0.18, 300); }
    } catch (e) { }
  }
  const SPEAKER = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor"/>';
  function soundUi() {
    const b = $('sound'); b.setAttribute('aria-pressed', soundOn); b.setAttribute('aria-label', soundOn ? 'Sound is on' : 'Sound is off');
    b.innerHTML = SPEAKER + (soundOn ? '<path d="M13 7a4.5 4.5 0 010 6M15 4.5a8 8 0 010 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' : '<path d="M13 7.5l5 5M18 7.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>');
  }
  $('sound').addEventListener('click', () => { soundOn = !soundOn; try { localStorage.setItem('tavern-trebuchet-sound', soundOn ? 'on' : 'off'); } catch (e) { } soundUi(); sfx('tap'); });

  soundUi(); leverUi(); bombUi(); hud(); requestAnimationFrame(frame);
})();
