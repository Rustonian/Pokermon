// Magic Labyrinth: the screen. Draws the labyrinth, reads the keys, buttons and swipes, plays the sounds.
// The rules live in logic.js. The characters are the card game's own icons (emoji/, Fluent Emoji, MIT license,
// adjusted for Motley52): the Village Idiot (1f92a) and the Minotaur's head with its nose ring (1f402). The beers are
// the Tavern's own mug (emoji/beer/), recolored. Everything else is drawn here in code.
(function () {
  'use strict';
  const G = window.MAGIC_LABYRINTH, T = G.TUNE, TS = 24;           // one tile is 24 screen units
  const VW = G.TILES.w * TS, VH = G.TILES.h * TS;                  // 360 x 552
  const $ = id => document.getElementById(id);
  const cv = $('maze'), ctx = cv.getContext('2d');
  const ROOT = '../../';

  // ---------- art ----------
  // A playtest copy carries its art inside the page (window.MAGIC_LABYRINTH_ART); the site loads the files.
  const ART = window.MAGIC_LABYRINTH_ART || null;
  const img = src => { const i = new Image(); i.src = src; return i; };
  const IDIOT = img(ART ? ART.idiot : ROOT + 'emoji/1f92a.png'), BULL = img(ART ? ART.bull : ROOT + 'emoji/1f402.png');
  const FOOD = { tomato: img(ART ? ART.tomato : ROOT + 'emoji/1f345.png'), potion: img(ART ? ART.potion : ROOT + 'emoji/1f9ea.png') };
  const FOOD_GLOW = { tomato: '#ff6a4a', potion: '#6ab8ff' };
  const TRAP = img(ART ? ART.trap : ROOT + 'emoji/1faa4.png'), BOLT = img(ART ? ART.bolt : ROOT + 'emoji/26a1.png'); // the Booby Trap card's icon and the ⚡
  // the potion is a blue potion: the 🧪 painted blue once it has loaded
  function bluePotion() {
    const c = document.createElement('canvas'); c.width = c.height = 144; const x = c.getContext('2d');
    x.drawImage(FOOD.potion, 0, 0, 144, 144); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.55; x.fillStyle = '#2f7dff'; x.fillRect(0, 0, 144, 144);
    FOOD.potionBlue = c;
  }
  if (FOOD.potion.complete && FOOD.potion.naturalWidth) bluePotion(); else FOOD.potion.onload = bluePotion;
  // the Minotaur's head painted blue (Bull's Bane) and pale (Bane wearing off), made once the picture is in
  const tinted = {};
  function tint(color, a) {
    const c = document.createElement('canvas'); c.width = c.height = 144;
    const x = c.getContext('2d'); x.drawImage(BULL, 0, 0, 144, 144);
    x.globalCompositeOperation = 'source-atop'; x.globalAlpha = a; x.fillStyle = color; x.fillRect(0, 0, 144, 144);
    return c;
  }
  BULL.onload = () => { tinted.blue = tint('#2f6dff', 0.62); tinted.pale = tint('#e8f0ff', 0.6); };
  // the beers: the 🍺 mug in layers with the beer recolored. Rage Draught is Morning Dew green, Bull's Bane is
  // Moonbeam blue, Swamp Ale is Black Bog Bock brown.
  const MUGS = { rage: { beer: 'dew', glow: '#7dff8a' }, bane: { beer: 'moonbeam', glow: '#5aa0ff' }, swamp: { beer: 'bogbock', glow: '#b08a4a' } };
  const mugArt = {};
  function svgImg(name) {
    if (!ART) return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = ROOT + 'emoji/beer/' + name + '.webp'; }); // the pre-drawn picture: iPhones draw the SVG's shading pixelated
    return Promise.resolve(ART.beer[name]).then(t => new Promise(res => {
      const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null);
      i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t.replace('<svg ', '<svg width="96" height="96" '));
    })).catch(() => null);
  }
  Promise.all(['foam-back', 'glass', 'foam-top', 'shine', 'beer-dew', 'beer-moonbeam', 'beer-bogbock'].map(svgImg))
    .then(([back, glass, top, shine, dew, moon, bog]) => {
      const beer = { dew, moonbeam: moon, bogbock: bog };
      for (const k in MUGS) {
        const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
        for (const l of [back, glass, beer[MUGS[k].beer], top, shine]) if (l) x.drawImage(l, 0, 0, 96, 96);
        mugArt[k] = c;
      }
    });

  // ---------- sizing: the canvas matches the stage, sharp on any screen ----------
  let scale = 1, mazeLayer = null, mazeFor = null;
  function fit() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; mazeFor = null; }
    scale = cv.width / VW;
  }
  new ResizeObserver(fit).observe(cv);

  // ---------- the labyrinth itself, drawn once per level ----------
  function hash(x, y, k) { let h = (x * 374761393 + y * 668265263 + k * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function drawMaze(layout) {
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    const x = c.getContext('2d'); x.setTransform(scale, 0, 0, scale, 0, 0);
    const t = layout.tiles, wall = (i, j) => i < 0 || j < 0 || i >= G.TILES.w || j >= G.TILES.h || t[G.idx(i, j)];
    // floor: dark flagstones
    for (let j = 0; j < G.TILES.h; j++) for (let i = 0; i < G.TILES.w; i++) {
      if (wall(i, j)) continue;
      const v = hash(i, j, 1), px = i * TS, py = j * TS;
      x.fillStyle = `rgb(${34 + v * 10},${27 + v * 8},${40 + v * 10})`; x.fillRect(px, py, TS, TS);
      x.strokeStyle = '#0000004d'; x.lineWidth = 1;
      x.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
      if (hash(i, j, 2) < 0.25) { x.fillStyle = '#ffffff0a'; x.fillRect(px + 4 + hash(i, j, 3) * 10, py + 5 + hash(i, j, 4) * 10, 3, 2); }
      if (wall(i, j - 1)) { const g = x.createLinearGradient(0, py, 0, py + 9); g.addColorStop(0, '#000000a0'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.fillRect(px, py, TS, 9); }
      if (wall(i - 1, j)) { const g = x.createLinearGradient(px, 0, px + 5, 0); g.addColorStop(0, '#00000070'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.fillRect(px, py, 5, TS); }
    }
    // walls: stone blocks, lit from above, with a darker face where a hallway lies below
    for (let j = 0; j < G.TILES.h; j++) for (let i = 0; i < G.TILES.w; i++) {
      if (!wall(i, j)) continue;
      const px = i * TS, py = j * TS, v = hash(i, j, 5);
      x.fillStyle = `rgb(${74 + v * 14},${64 + v * 12},${86 + v * 14})`; x.fillRect(px, py, TS, TS);
      x.strokeStyle = '#1a1220'; x.lineWidth = 1.2;
      const off = (j % 2) * 8;
      x.beginPath(); x.moveTo(px, py + 12); x.lineTo(px + TS, py + 12);
      for (const k of [off, off + 16]) { const bx = px + (k % TS); x.moveTo(bx, py); x.lineTo(bx, py + 12); x.moveTo((bx + 8) % TS + px, py + 12); x.lineTo((bx + 8) % TS + px, py + TS); }
      x.stroke();
      x.fillStyle = '#ffffff1a'; x.fillRect(px, py, TS, 2);
      if (!wall(i, j + 1)) { x.fillStyle = '#00000059'; x.fillRect(px, py + TS - 6, TS, 6); x.fillStyle = '#ffffff10'; x.fillRect(px, py + TS - 6, TS, 1); }
    }
    return c;
  }

  // ---------- sound: little tones made on the spot ----------
  let ac = null, soundOn = true;
  try { soundOn = localStorage.getItem('tavern-labyrinth-sound') !== 'off'; } catch (e) { }
  function tone(f, d, type, vol, slide, delay) {
    if (!soundOn) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t0 = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + d);
      g.gain.setValueAtTime(vol || 0.06, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + d + 0.02);
    } catch (e) { }
  }
  const SFX = {
    gulp: () => { tone(300, 0.08, 'sine', 0.09, 180); tone(260, 0.1, 'sine', 0.09, 150, 0.1); tone(220, 0.12, 'sine', 0.08, 120, 0.2); },
    rage: () => { tone(330, 0.12, 'sawtooth', 0.05, 660); tone(440, 0.15, 'sawtooth', 0.05, 880, 0.1); },
    swamp: () => { tone(200, 0.35, 'triangle', 0.08, 70); tone(140, 0.2, 'square', 0.03, 90, 0.3); },
    bane: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'triangle', 0.06, 0, i * 0.07)); },
    slay: () => { tone(880, 0.06, 'square', 0.05); tone(1320, 0.1, 'square', 0.05, 0, 0.06); tone(1760, 0.14, 'triangle', 0.05, 0, 0.12); },
    caught: () => { tone(160, 0.35, 'sawtooth', 0.09, 50); tone(90, 0.4, 'square', 0.05, 40, 0.15); },
    escape: () => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.06, 0, i * 0.09)); },
    open: () => { tone(120, 0.25, 'square', 0.05, 60); tone(70, 0.4, 'sawtooth', 0.06, 50, 0.08); },
    dark: () => { tone(400, 0.6, 'sine', 0.06, 90); },
    over: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, 0, i * 0.22)); },
    tick: () => tone(660, 0.05, 'square', 0.03),
    chomp: () => { tone(500, 0.05, 'square', 0.05, 300); tone(420, 0.06, 'square', 0.05, 250, 0.08); },
    potion: () => { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.1, 'sine', 0.06, 0, i * 0.06)); },
    tired: () => { tone(300, 0.4, 'triangle', 0.06, 120); },
    block: () => { tone(1800, 0.08, 'square', 0.05, 900); tone(1200, 0.2, 'triangle', 0.06, 600, 0.05); },
    out: () => { tone(220, 0.5, 'sine', 0.05, 60); },
    lay: () => { tone(300, 0.06, 'square', 0.05); tone(200, 0.08, 'square', 0.04, 0, 0.06); },
    bolt: () => { tone(1600, 0.05, 'sawtooth', 0.06, 200); tone(80, 0.5, 'sawtooth', 0.08, 40, 0.05); },
  };
  const SPEAKER = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor"/>';
  function soundUi() {
    const b = $('sound'); b.setAttribute('aria-pressed', soundOn); b.setAttribute('aria-label', soundOn ? 'Sound is on' : 'Sound is off');
    b.innerHTML = SPEAKER + (soundOn ? '<path d="M13 7a4.5 4.5 0 010 6M15 4.5a8 8 0 010 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' : '<path d="M13 7.5l5 5M18 7.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>');
  }
  $('sound').onclick = () => { soundOn = !soundOn; try { localStorage.setItem('tavern-labyrinth-sound', soundOn ? 'on' : 'off'); } catch (e) { } soundUi(); };
  soundUi();

  // ---------- the run ----------
  let s = null, playing = false, torchOutSaid = false, flashAt = -99, best = 0, fx = [], banner = null, clock = 0, lastTick = -1, introAt = -99;
  const INTRO = 2.6; // seconds of the big "here you are" show at the start of a level and after each restart
  try { best = +localStorage.getItem('tavern-labyrinth-best') || 0; } catch (e) { }
  const rnd = Math.random;
  function hud() {
    $('score').textContent = s ? s.score : 0;
    $('level').textContent = s ? s.level : '-';
    $('lives').textContent = s ? '♥'.repeat(Math.max(0, s.lives)) + '♡'.repeat(Math.max(0, T.lives - s.lives)) : '♥♥♥';
    $('best').textContent = Math.max(window.ARCADE ? window.ARCADE.best.labyrinth || 0 : best, s ? s.score : 0);
    const k = s ? s.stamina / s.staminaMax : 1, bar = $('stam');
    $('stamFill').style.width = (k * 100).toFixed(1) + '%';
    bar.classList.toggle('mid', k < 0.5 && k >= 0.2); bar.classList.toggle('low', k < 0.2); bar.classList.toggle('out', !!s && k <= 0);
    $('stamWord').textContent = s && k <= 0 ? 'Tired: half speed' : 'Stamina';
  }
  function say(text, sub, secs, color) { banner = { text, sub, until: clock + (secs || 1.6), color: color || '#f2c14e', from: clock }; }
  function levelBanner() {
    const n = G.bullsFor(s.level);
    say('Level ' + s.level, n === 1 ? 'One Minotaur' : n + ' Minotaurs', 1.8);
  }
  function start() {
    s = G.newRun(rnd); fx = []; playing = true; mazeFor = null;
    // playtest copies only (no Arcade, so no saved scores): add ?level=5 to the address to start on a later level
    const lv = window.ARCADE ? 0 : +new URLSearchParams(location.search).get('level');
    if (lv > 1) { s.level = Math.min(lv, 30); G.startLevel(s, rnd); }
    $('startCard').classList.add('hidden'); $('overCard').classList.add('hidden');
    hud(); levelBanner(); introAt = clock;
  }
  // The Arcade (arcade/cabinet.js) draws the Start and Play again buttons, uses a credit, then calls start(), and saves
  // the score at the end. A playtest copy has no Arcade: it plays free and keeps its best score on the device.
  let tryStart;
  if (window.ARCADE) tryStart = window.ARCADE.cabinet('labyrinth', start);
  else {
    tryStart = start; tryStart.over = () => { }; tryStart.best = () => best;
    document.querySelectorAll('[data-arc]').forEach(el => { el.innerHTML = '<button class="big" type="button">' + el.getAttribute('data-arc') + '</button>'; el.firstChild.onclick = start; });
  }

  const EPITAPHS = ['He took a left. He should have taken a left.', 'Lost his way, his bucket and his dignity.', 'The bull never forgets. The Idiot never remembers.',
    'Here lies a man who drank the brown one.', 'He found the exit. It was a wall.', 'Gored, but in high spirits.'];
  function gameOver() {
    playing = false;
    if (s.score > best) { best = s.score; try { localStorage.setItem('tavern-labyrinth-best', best); } catch (e) { } }
    tryStart.over(s.score); // the Arcade saves every score; the top three hold the Minotaur trophies
    $('oPoints').textContent = s.score; $('oEscaped').textContent = s.escaped; $('oSlain').textContent = s.slain;
    $('epitaph').textContent = EPITAPHS[Math.floor(Math.random() * EPITAPHS.length)];
    $('overCard').classList.remove('hidden'); hud();
  }

  function handle(e) {
    const px = (e.x + 0.5) * TS, py = (e.y + 0.5) * TS;
    if (e.type === 'drink') {
      SFX.gulp(); setTimeout(SFX[e.kind], 200);
      const n = G.BEERS[e.kind];
      fx.push({ kind: 'text', x: px, y: py - 10, text: n.name, color: MUGS[e.kind].glow, born: clock, life: 1.3 });
      fx.push({ kind: 'ring', x: px, y: py, color: MUGS[e.kind].glow, born: clock, life: 0.5 });
    } else if (e.type === 'eat') {
      SFX[e.kind === 'potion' ? 'potion' : 'chomp']();
      fx.push({ kind: 'text', x: px, y: py - 10, text: e.kind === 'potion' ? 'Full stamina' : '+Stamina', color: FOOD_GLOW[e.kind], born: clock, life: 1.2 });
      fx.push({ kind: 'ring', x: px, y: py, color: FOOD_GLOW[e.kind], born: clock, life: 0.5 });
    } else if (e.type === 'tired') {
      SFX.tired(); const me = G.pos(s.player);
      fx.push({ kind: 'text', x: (me.x + 0.5) * TS, y: (me.y + 0.5) * TS - 16, text: 'Tired!', color: '#ff7a5a', born: clock, life: 1.4 });
    } else if (e.type === 'trap') {
      SFX.chomp(); fx.push({ kind: 'text', x: px, y: py - 10, text: 'Booby Trap', color: '#d8ffc8', born: clock, life: 1.3 });
      fx.push({ kind: 'ring', x: px, y: py, color: '#9be36a', born: clock, life: 0.5 });
    } else if (e.type === 'lay') {
      SFX.lay(); fx.push({ kind: 'ring', x: px, y: py, color: '#9be36a', born: clock, life: 0.4 });
    } else if (e.type === 'snap') {
      SFX.block(); fx.push({ kind: 'text', x: px, y: py - 12, text: 'Snap! Stunned', color: '#d8ffc8', born: clock, life: 1.3 });
      fx.push({ kind: 'ring', x: px, y: py, color: '#ffffff', born: clock, life: 0.5 });
    } else if (e.type === 'bolt') {
      SFX.bolt(); flashAt = clock; say('Lightning!', 'The whole labyrinth is lit', 1.4, '#fff27a');
    } else if (e.type === 'slay') {
      SFX.slay(); fx.push({ kind: 'text', x: px, y: py - 6, text: '+' + e.points, color: '#8fc0ff', born: clock, life: 1.1 });
      fx.push({ kind: 'ring', x: px, y: py, color: '#8fc0ff', born: clock, life: 0.45 });
    } else if (e.type === 'caught') {
      SFX.caught(); say('Caught!', s.lives > 0 ? 'Back to the start' : '', T.caughtPause, '#ff5a4a');
      const l = $('lives'); l.classList.remove('hit'); void l.offsetWidth; l.classList.add('hit');
    } else if (e.type === 'escape') { SFX.escape(); say('Escaped!', '+' + e.points, T.escapePause, '#9be36a'); }
    else if (e.type === 'open') { SFX.open(); fx.push({ kind: 'ring', x: px, y: py, color: '#ff6a4a', born: clock, life: 0.6 }); }
    else if (e.type === 'dark') { SFX.dark(); say('Torch lit', 'It burns down as you go', 1.4, '#ffd77a'); }
    else if (e.type === 'level') { mazeFor = null; levelBanner(); introAt = clock; }
    else if (e.type === 'restart') { introAt = clock; }
    else if (e.type === 'over') { SFX.over(); gameOver(); }
  }

  // ---------- controls: no buttons (Dec 20). Swipe anywhere to steer, hold a finger down to sprint, double tap to use your item ----------
  // Steering: a swipe the opposite way turns him round at once; standing still, a swipe sets him off; any other swipe
  // is stored and taken at the first opening that way. Nothing stored at a wall: he stops and waits.
  // Keyboard: arrow keys or WASD steer, Shift sprints, E (or Space) uses the item.
  let swipeQ = -1, sprintHeld = false, itemPress = false, lastTap = -1;
  const HOLD = 0.2, TAP = 0.25, DOUBLE = 0.32; // seconds: a press longer than HOLD sprints; two short taps within DOUBLE use the item
  const KEYS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
  addEventListener('keydown', e => {
    if (e.code in KEYS) { if (!e.repeat) swipeQ = KEYS[e.code]; e.preventDefault(); return; }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { sprintHeld = true; return; }
    if ((e.code === 'Enter' || e.code === 'Space') && !playing) { e.preventDefault(); tryStart(); return; }
    if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); itemPress = true; }
  });
  addEventListener('keyup', e => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') sprintHeld = false; });
  // every finger on the cabinet (not the links along the top or the start and game over cards)
  const touches = new Map();
  addEventListener('blur', () => { sprintHeld = false; touches.clear(); });
  const holding = () => { const now = performance.now() / 1000; for (const t of touches.values()) if (now - t.t0 >= HOLD) return true; return false; };
  function input() { const i = { swipe: swipeQ, sprint: sprintHeld || holding(), item: itemPress }; itemPress = false; swipeQ = -1; return i; }
  $('lab').addEventListener('pointerdown', e => {
    if (e.target.closest('.topbar, .overlay')) return;
    e.preventDefault();
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, last: -1, moved: false, t0: performance.now() / 1000 });
  });
  addEventListener('pointermove', e => {
    const t = touches.get(e.pointerId); if (!t) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    if (d !== t.last) { swipeQ = d; t.last = d; }
    t.moved = true; t.x = e.clientX; t.y = e.clientY;
  });
  const lift = e => {
    const t = touches.get(e.pointerId); if (!t) return;
    touches.delete(e.pointerId);
    const now = performance.now() / 1000;
    if (e.type !== 'pointerup' || t.moved || now - t.t0 > TAP) return; // a swipe or a hold is not a tap
    if (lastTap > 0 && now - lastTap < DOUBLE) { itemPress = true; lastTap = -1; } else lastTap = now;
  };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  addEventListener('contextmenu', e => { if (playing) e.preventDefault(); });
  // iPhone: a long press would otherwise highlight the screen or select text; stop it (links and the cards' buttons still work)
  $('lab').addEventListener('touchstart', e => { if (!e.target.closest('.topbar, .overlay')) e.preventDefault(); }, { passive: false });
  addEventListener('selectstart', e => e.preventDefault());
  // ---------- drawing ----------
  function drawIcon(im, x, y, size, flip, rot) {
    if (!im || (im.complete === false) || (im.naturalWidth === 0 && !(im instanceof HTMLCanvasElement))) return;
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(im, -size / 2, -size / 2, size, size); ctx.restore();
  }
  function drawExit(L) {
    const x = L.exit.x * TS, y = L.exit.y * TS, cx = x + TS / 2, p = 0.5 + 0.5 * Math.sin(clock * 3);
    const g = ctx.createRadialGradient(cx, y + TS / 2, 2, cx, y + TS / 2, TS * 1.4);
    g.addColorStop(0, `rgba(255,214,120,${0.5 + 0.2 * p})`); g.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = g; ctx.fillRect(x - TS, y - TS, TS * 3, TS * 3);
    ctx.fillStyle = '#5a3a1a'; ctx.beginPath(); ctx.moveTo(x + 3, y + TS - 2); ctx.lineTo(x + 3, y + 10); ctx.arc(cx, y + 10, TS / 2 - 3, Math.PI, 0); ctx.lineTo(x + TS - 3, y + TS - 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(255,236,170,${0.75 + 0.25 * p})`; ctx.beginPath(); ctx.moveTo(x + 6, y + TS - 3); ctx.lineTo(x + 6, y + 11); ctx.arc(cx, y + 11, TS / 2 - 6, Math.PI, 0); ctx.lineTo(x + TS - 6, y + TS - 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(x + 2, y + TS - 3, TS - 4, 2);
  }
  // the lit EXIT sign on the wall by the door: above it, or below when only that side is wall, so it stays off the hallways
  const EXIT_LIGHT = 2.6; // tiles of floor the sign lights around the exit, even with the torch out
  function drawExitSign(L) {
    const e = L.exit, W = 40, H = 15, up = L.tiles[G.idx(e.x, e.y - 1)] || !L.tiles[G.idx(e.x, e.y + 1)];
    const cx = Math.max(W / 2 + 2, Math.min(VW - W / 2 - 2, (e.x + 0.5) * TS)), y = up ? e.y * TS - H - 2 : (e.y + 1) * TS + 3, x = cx - W / 2;
    ctx.save();
    ctx.shadowColor = '#3dff7c'; ctx.shadowBlur = (9 + 3 * Math.sin(clock * 3)) * scale;
    ctx.fillStyle = '#0b7a34'; ctx.fillRect(x, y, W, H); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#d9ffe4'; ctx.lineWidth = 1.2; ctx.strokeRect(x + 1.5, y + 1.5, W - 3, H - 3);
    ctx.font = '800 10.5px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffffff';
    ctx.fillText('EXIT', cx, y + H / 2 + 0.7);
    ctx.restore();
  }
  function drawExitLight(L) { // a wash of green on the floor and walls around it
    const cx = (L.exit.x + 0.5) * TS, cy = (L.exit.y + 0.5) * TS, r = EXIT_LIGHT * TS, g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    g.addColorStop(0, 'rgba(90,255,150,0.26)'); g.addColorStop(1, 'rgba(90,255,150,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  function drawTorch(t, lit) {
    const x = (t.x + 0.5) * TS, y = (t.y + 0.5) * TS + 4, f = Math.sin(clock * 13 + t.x * 3) * 1.2;
    ctx.fillStyle = '#3a2410'; ctx.fillRect(x - 1.5, y, 3, 7);
    ctx.fillStyle = lit ? '#ffb13a' : '#7a4a1a'; ctx.beginPath(); ctx.ellipse(x, y - 2 + f * 0.3, 3, 5 + f * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = lit ? '#fff1a0' : '#a06a2a'; ctx.beginPath(); ctx.ellipse(x, y - 1, 1.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  function drawCage(b, open) {
    const x = b.cage.x * TS, y = b.cage.y * TS;
    ctx.strokeStyle = open ? '#4a4652' : '#8a8494'; ctx.lineWidth = 2;
    ctx.strokeRect(x + 1.5, y + 1.5, TS - 3, TS - 3);
    if (open) return;
    ctx.beginPath(); for (let k = 1; k < 5; k++) { ctx.moveTo(x + k * TS / 5, y + 2); ctx.lineTo(x + k * TS / 5, y + TS - 2); } ctx.stroke();
    ctx.fillStyle = '#c9c3d4'; for (let k = 1; k < 5; k++) ctx.fillRect(x + k * TS / 5 - 1, y + 2, 2, 2);
    const left = b.openAt - s.t;
    if (b.state === 'caged' && left <= 3.05 && left > 0 && !(s.dark && s.t < s.lightsAt && left > 3)) {
      ctx.font = '900 14px Cinzel, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(Math.ceil(left), x + TS / 2, y - 7);
      ctx.fillStyle = '#ff7a5a'; ctx.fillText(Math.ceil(left), x + TS / 2, y - 7);
    }
  }
  function bullImage(b) {
    if (!b.scared) return BULL;
    const flashing = s.bane < T.baneFlash && Math.floor(clock * 6) % 2 === 0;
    return (flashing ? tinted.pale : tinted.blue) || BULL;
  }

  // a soft glow that breathes under a character, always on, so you can find them at a glance
  function halo(x, y, rgb, strength) {
    const p = 0.5 + 0.5 * Math.sin(clock * 4), r = 17 + p * 3;
    const g = ctx.createRadialGradient(x, y, 3, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${(0.42 + 0.18 * p) * strength})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${rgb},${(0.35 + 0.35 * p) * strength})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 13.5 + p * 1.5, 0, Math.PI * 2); ctx.stroke();
  }
  // the start of a level: rings close in on the Idiot with a bouncing arrow, and red rings ripple out of each cage
  function intro(px, py) {
    const t = clock - introAt; if (t < 0 || t > INTRO) return;
    const fade = Math.min(1, (INTRO - t) / 0.5);
    ctx.save(); ctx.globalAlpha = fade;
    for (let k = 0; k < 3; k++) { // gold rings closing in, one after another
      const u = ((t * 1.3) + k / 3) % 1, r = 70 * (1 - u) + 14;
      ctx.strokeStyle = `rgba(255,214,90,${0.9 * u})`; ctx.lineWidth = 3 * u + 1;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.stroke();
    }
    // the arrow points down at him from above, or up from below when a cage sits just above him (or he is at the top)
    const crowded = s.bulls.some(b => { const dx = (b.cage.x + 0.5) * TS - px, dy = (b.cage.y + 0.5) * TS - py; return Math.abs(dx) < 60 && dy < 0 && dy > -90; });
    const f = crowded || py < 60 ? -1 : 1, by = py - f * (30 + Math.abs(Math.sin(t * 6)) * 7);
    ctx.fillStyle = '#ffd65a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, by + 9 * f); ctx.lineTo(px - 7, by); ctx.lineTo(px - 3, by); ctx.lineTo(px - 3, by - 8 * f); ctx.lineTo(px + 3, by - 8 * f); ctx.lineTo(px + 3, by); ctx.lineTo(px + 7, by); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.font = '900 12px Cinzel, serif'; ctx.textAlign = 'center'; ctx.textBaseline = f > 0 ? 'bottom' : 'top'; ctx.lineWidth = 3;
    ctx.strokeText('YOU', px, by - 10 * f); ctx.fillText('YOU', px, by - 10 * f);
    ctx.textAlign = 'center';
    for (const b of s.bulls) {
      const bx = (b.cage.x + 0.5) * TS, cy = (b.cage.y + 0.5) * TS;
      for (let k = 0; k < 2; k++) {
        const u = ((t * 1.1) + k / 2) % 1, r = 12 + u * 40;
        ctx.strokeStyle = `rgba(255,70,50,${0.85 * (1 - u)})`; ctx.lineWidth = 3 * (1 - u) + 1;
        ctx.beginPath(); ctx.arc(bx, cy, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.font = '900 10px Cinzel, serif'; ctx.textBaseline = 'top'; ctx.fillStyle = '#ff6a50'; ctx.lineWidth = 3;
      ctx.strokeText('MINOTAUR', bx, cy + 15); ctx.fillText('MINOTAUR', bx, cy + 15);
    }
    ctx.restore();
  }

  // darkness: a black sheet with a hole cut where the Idiot's torch shines, and small glows at the wall torches
  let darkLayer = null;
  function drawDark(me, reach) {
    if (!darkLayer || darkLayer.width !== cv.width || darkLayer.height !== cv.height) { darkLayer = document.createElement('canvas'); darkLayer.width = cv.width; darkLayer.height = cv.height; }
    const d = darkLayer.getContext('2d');
    d.setTransform(1, 0, 0, 1, 0, 0); d.clearRect(0, 0, darkLayer.width, darkLayer.height);
    d.setTransform(scale, 0, 0, scale, 0, 0);
    d.globalCompositeOperation = 'source-over'; d.fillStyle = 'rgba(4,2,8,0.97)'; d.fillRect(0, 0, VW, VH);
    d.globalCompositeOperation = 'destination-out';
    const r = reach * TS * (1 + Math.sin(clock * 9) * 0.02), cx = (me.x + 0.5) * TS, cy = (me.y + 0.5) * TS;
    let g;
    if (r > 1) {
      g = d.createRadialGradient(cx, cy, r * 0.35, cx, cy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.beginPath(); d.arc(cx, cy, r, 0, Math.PI * 2); d.fill();
    }
    const ex = (s.layout.exit.x + 0.5) * TS, ey = (s.layout.exit.y + 0.5) * TS, er = EXIT_LIGHT * TS; // the EXIT sign's own light
    g = d.createRadialGradient(ex, ey, er * 0.45, ex, ey, er); g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g; d.beginPath(); d.arc(ex, ey, er, 0, Math.PI * 2); d.fill();
    for (const t of s.layout.torches) {
      const tx = (t.x + 0.5) * TS, ty = (t.y + 0.5) * TS, tr = TS * 0.8;
      g = d.createRadialGradient(tx, ty, 2, tx, ty, tr); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g; d.beginPath(); d.arc(tx, ty, tr, 0, Math.PI * 2); d.fill();
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(darkLayer, 0, 0); ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (!s) { drawAttract(); return; }
    const L = s.layout;
    if (mazeFor !== L || !mazeLayer || mazeLayer.width !== cv.width) { mazeLayer = drawMaze(L); mazeFor = L; }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(mazeLayer, 0, 0); ctx.restore();

    const P = s.player, me = G.pos(P);
    const reach = s.over ? Infinity : G.torchReach(s), lightsOut = Number.isFinite(reach); // the lightning bolt lights everything too
    // how far inside a light a spot is, in tiles: your torch, or the EXIT sign
    const inLight = (x, y) => Math.max(reach - Math.hypot(x - me.x, y - me.y), EXIT_LIGHT - 0.4 - Math.hypot(x - L.exit.x, y - L.exit.y));
    const shown = (x, y) => !lightsOut || inLight(x, y) >= 0.3;
    const lit = (x, y) => lightsOut ? Math.max(0, Math.min(1, inLight(x, y) / 0.8)) : 1;
    for (const t of L.torches) drawTorch(t, true);
    drawExitLight(L); drawExit(L); drawExitSign(L);
    for (const b of s.bulls) drawCage(b, b.state !== 'caged');
    // beers: only inside the torchlight once the lights are out
    for (const b of s.beers) {
      if (b.gone || !mugArt[b.kind]) continue;
      const a = lit(b.x, b.y);
      if (a <= 0) continue;
      const bx = (b.x + 0.5) * TS, by = (b.y + 0.5) * TS + Math.sin(clock * 3 + b.x) * 1.2;
      ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = MUGS[b.kind].glow; ctx.shadowBlur = 8;
      ctx.drawImage(mugArt[b.kind], bx - 10, by - 10, 20, 20); ctx.restore();
    }
    // tomatoes and potions, also only inside the torchlight once the lights are out
    for (const f of s.food) {
      if (f.gone) continue;
      const a = lit(f.x, f.y);
      if (a <= 0) continue;
      ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = FOOD_GLOW[f.kind]; ctx.shadowBlur = 7;
      drawIcon(f.kind === 'potion' ? (FOOD.potionBlue || FOOD.potion) : FOOD[f.kind], (f.x + 0.5) * TS, (f.y + 0.5) * TS + Math.sin(clock * 3 + f.y) * 1.2, 17);
      ctx.restore();
    }
    // pick-ups waiting on the floor: the Booby Trap and the lightning bolt
    for (const m of s.items) {
      const a = m.gone ? 0 : lit(m.x, m.y);
      if (a <= 0) continue;
      const bolt = m.kind === 'bolt';
      ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = bolt ? '#fff27a' : '#9be36a'; ctx.shadowBlur = 8 + 4 * Math.sin(clock * 4);
      drawIcon(bolt ? BOLT : TRAP, (m.x + 0.5) * TS, (m.y + 0.5) * TS + Math.sin(clock * 3 + m.x) * 1.2, 18); ctx.restore();
    }
    // traps you have laid: always shown to you, flat on the floor
    for (const t of s.laid) { ctx.save(); ctx.globalAlpha = 0.85; drawIcon(TRAP, (t.x + 0.5) * TS, (t.y + 0.5) * TS + 2, 15); ctx.restore(); }
    // the Minotaurs
    for (const b of s.bulls) {
      const q = b.state === 'out' ? G.pos(b) : { x: b.cage.x, y: b.cage.y };
      const bob = b.state === 'out' ? Math.abs(Math.sin(clock * 10 + b.id)) * -2 : Math.sin(clock * 2 + b.id) * 0.6;
      const facing = b.dir === 1 || (b.state !== 'out' && me.x > q.x);
      const size = b.state === 'out' ? 27 : 23;
      if (b.state !== 'reform' && shown(q.x, q.y)) halo((q.x + 0.5) * TS, (q.y + 0.5) * TS, b.scared ? '90,150,255' : '255,60,40', b.state === 'out' ? 1 : 0.7);
      ctx.save(); if (b.state === 'reform') ctx.globalAlpha = 0.35;
      drawIcon(bullImage(b), (q.x + 0.5) * TS, (q.y + 0.5) * TS + (b.stun > 0 ? 0 : bob), size, facing, b.stun > 0 ? Math.sin(clock * 20) * 0.08 : 0);
      ctx.restore();
      if (b.stun > 0 && shown(q.x, q.y)) { // stunned: little stars go round its head
        for (let k = 0; k < 3; k++) {
          const a = clock * 4 + k * 2.1, sx = (q.x + 0.5) * TS + Math.cos(a) * 11, sy = (q.y + 0.5) * TS - 13 + Math.sin(a) * 3;
          ctx.fillStyle = '#fff3a0'; ctx.font = '700 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✦', sx, sy);
        }
      }
      if (b.state !== 'out') drawCage(b, false);
    }
    // the Village Idiot
    const caught = s.pending === 'restart' || s.pending === 'over', won = s.pending === 'next';
    let rot = 0, size = 27, px = (me.x + 0.5) * TS, py = (me.y + 0.5) * TS;
    const tired = s.stamina <= 0;
    if (P.moving && !s.pause) py -= Math.abs(Math.sin(clock * (tired ? 7 : 14))) * 2.5;
    if (s.swamp > 0) rot = Math.sin(clock * 5) * 0.28;
    if (caught) { const k = 1 - Math.max(0, s.pause) / T.caughtPause; rot = k * 9; size = 27 * (1 - k * 0.5); }
    if (won) { const k = 1 - Math.max(0, s.pause) / T.escapePause; size = 27 * (1 - k * 0.9); py -= k * 6; }
    if (!caught && !won) halo(px, py, '255,220,110', 1.15);
    if (s.held === 'trap' && !caught && !won) drawIcon(TRAP, px - 13, py + 9, 11); // carrying a Booby Trap
    if (P.queue >= 0 && !caught && !won) { // the stored swipe: a small arrow on that side of him, waiting for the wall
      const d = P.queue, ax = px + G.DX[d] * 19, ay = py + G.DY[d] * 19, a = Math.atan2(G.DY[d], G.DX[d]);
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.globalAlpha = 0.6 + 0.3 * Math.sin(clock * 8);
      ctx.fillStyle = '#ffd65a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-3, -5); ctx.lineTo(-3, 5); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    }
    if (s.sprinting && P.moving && !caught && !won) for (let k = 1; k <= 3; k++) { // dust behind him
      const u = (clock * 3 + k / 3) % 1;
      ctx.fillStyle = `rgba(200,180,150,${0.4 * (1 - u)})`; ctx.beginPath();
      ctx.arc(px - (P.dir >= 0 ? G.DX[P.dir] : 0) * (8 + u * 10), py + 8 - u * 3, 2 + u * 2, 0, Math.PI * 2); ctx.fill();
    }
    if (s.rage > 0 && P.moving) for (let k = 3; k >= 1; k--) {
      const bx = px - (P.dir >= 0 ? G.DX[P.dir] : 0) * k * 6, by = py - (P.dir >= 0 ? G.DY[P.dir] : 0) * k * 6;
      ctx.save(); ctx.globalAlpha = 0.14 * (4 - k); drawIcon(IDIOT, bx, by, size, P.dir === 3); ctx.restore();
    }
    if (s.rage > 0) { ctx.save(); ctx.shadowColor = '#7dff8a'; ctx.shadowBlur = 12; drawIcon(IDIOT, px, py, size, P.dir === 3, rot); ctx.restore(); }
    else drawIcon(IDIOT, px, py, size, P.dir === 3, rot);
    if (tired && !caught && !won) { // a drop of sweat
      const u = (clock * 1.5) % 1; ctx.fillStyle = `rgba(140,200,255,${1 - u})`;
      ctx.beginPath(); ctx.ellipse(px + 12, py - 10 + u * 8, 2, 3, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (s.swamp > 0 && Math.floor(clock * 2) % 3 === 0) { ctx.font = '700 9px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#d8c48a'; ctx.fillText('hic!', px + 13, py - 13); }

    if (lightsOut) {
      drawDark(me, reach);
      // what still shows in the dark: the EXIT sign and the floor it lights (cut out of the dark above), and the Minotaurs' red eyes
      for (const b of s.bulls) {
        if (b.state !== 'out') continue;
        const q = G.pos(b); if (shown(q.x, q.y)) continue;
        const ex = (q.x + 0.5) * TS, ey = (q.y + 0.5) * TS - 3, f = b.dir === 1 ? 1 : -1;
        ctx.fillStyle = b.scared ? '#7ab0ff' : '#ff3a2a'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 6;
        ctx.beginPath(); ctx.arc(ex + f * 2, ey, 1.6, 0, Math.PI * 2); ctx.arc(ex + f * 7, ey, 1.6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      }
    }
    intro((me.x + 0.5) * TS, (me.y + 0.5) * TS);
    // the beers you are under, in the corner
    let cx = 6;
    if (s.held === 'trap') { // carrying a Booby Trap: double tap to lay it
      ctx.fillStyle = '#000000a8'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx, 5, 92, 18, 6) : ctx.rect(cx, 5, 92, 18); ctx.fill();
      drawIcon(TRAP, cx + 10, 14, 14); ctx.font = '700 9px Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#d8ffc8';
      ctx.fillText('double tap', cx + 21, 14.5); cx += 96;
    }
    if (s.bolt > 0) {
      ctx.fillStyle = '#000000a8'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx, 5, 64, 18, 6) : ctx.rect(cx, 5, 64, 18); ctx.fill();
      drawIcon(BOLT, cx + 10, 14, 14); ctx.fillStyle = '#fff27a'; ctx.fillRect(cx + 20, 12, 40 * s.bolt / T.boltTime, 4); cx += 68;
    }
    for (const [k, left, max] of [['rage', s.rage, T.rageTime], ['swamp', s.swamp, T.swampTime], ['bane', s.bane, T.baneTime]]) {
      if (left <= 0) continue;
      ctx.fillStyle = '#000000a8'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx, 5, 64, 18, 6) : ctx.rect(cx, 5, 64, 18); ctx.fill();
      if (mugArt[k]) ctx.drawImage(mugArt[k], cx + 2, 6, 16, 16);
      ctx.fillStyle = MUGS[k].glow; ctx.fillRect(cx + 20, 12, 40 * left / max, 4);
      cx += 68;
    }
    // little words that float up
    fx = fx.filter(f => clock - f.born < f.life);
    for (const f of fx) {
      const k = (clock - f.born) / f.life;
      if (f.kind === 'text') {
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.font = '800 11px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
        ctx.strokeText(f.text, f.x, f.y - k * 18); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - k * 18); ctx.restore();
      } else { ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, 6 + k * 22, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
    }
    // the light preview counting down
    if (s.dark && s.t < s.lightsAt) {
      const left = Math.ceil(s.lightsAt - s.t);
      ctx.fillStyle = '#000000b0'; ctx.fillRect(VW / 2 - 70, VH - 30, 140, 22);
      ctx.font = '800 11px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffd77a';
      ctx.fillText('Lights out in ' + left, VW / 2, VH - 19);
    }
    if (clock - flashAt < 0.35) { ctx.fillStyle = `rgba(255,252,220,${0.7 * (1 - (clock - flashAt) / 0.35)})`; ctx.fillRect(0, 0, VW, VH); }
    if (banner && clock < banner.until) drawBanner();
  }
  function drawBanner() {
    const k = Math.min(1, (clock - banner.from) / 0.2), out = Math.min(1, (banner.until - clock) / 0.3);
    ctx.save(); ctx.globalAlpha = Math.min(k, out);
    ctx.fillStyle = '#0b0712d0'; ctx.fillRect(0, VH / 2 - 34, VW, banner.sub ? 62 : 46);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 30px Cinzel, serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(banner.text, VW / 2, VH / 2 - 12);
    ctx.fillStyle = banner.color; ctx.fillText(banner.text, VW / 2, VH / 2 - 12);
    if (banner.sub) { ctx.font = '700 12px Inter, sans-serif'; ctx.fillStyle = '#e9def5'; ctx.fillText(banner.sub, VW / 2, VH / 2 + 15); }
    ctx.restore();
  }
  // before the first game: a labyrinth sits behind the start card
  let attract = null;
  function drawAttract() {
    if (!attract || attract.w !== cv.width) { const L = G.makeLayout(1, Math.random); attract = { L, layer: drawMaze(L), w: cv.width }; }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(attract.layer, 0, 0); ctx.restore();
    for (const t of attract.L.torches) drawTorch(t, true);
    drawExitLight(attract.L); drawExit(attract.L); drawExitSign(attract.L);
  }

  // ---------- the loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
    if (s && playing) {
      const sub = Math.ceil(dt / (1 / 120));
      const inp = input();
      for (let k = 0; k < sub && !s.over; k++) G.step(s, dt / sub, inp, rnd);
      const reach = G.torchReach(s);
      if (reach === 0 && !torchOutSaid) { torchOutSaid = true; SFX.out(); say('Your torch is out', 'Find the way in the dark', 1.6, '#cdbfe0'); }
      if (reach > 0) torchOutSaid = false;
      const ev = s.events.splice(0); for (const e of ev) handle(e);
      // the cage ticks in its last three seconds
      for (const b of s.bulls) if (b.state === 'caged') { const left = Math.ceil(b.openAt - s.t); if (left <= 3 && left >= 1 && left !== lastTick && !(s.dark && s.t < s.lightsAt && b.openAt - s.t > 3)) { lastTick = left; SFX.tick(); } }
      hud();
    }
    if (cv.width > 1) draw();
    requestAnimationFrame(frame);
  }
  window.MAGIC_LABYRINTH_NOW = () => s; // for playtesting from the browser console
  fit(); hud(); requestAnimationFrame(frame);
})();
