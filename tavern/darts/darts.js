// Tavern darts: the screen. The rules and numbers live in logic.js.
//
// Everything is drawn with smooth shapes on a picture measured as 200 x 300, scaled up to the screen's full
// sharpness. The board is painted once per screen size; each slice asks logic.js for its rings, so what you
// see is exactly what scores.
//
// Nothing in this file is loaded by the card game.
(function () {
  'use strict';
  const L = window.TAVERN_DARTS, T = L.TUNE, ART = window.TAVERN_ART;
  const W = 200, H = 300, CX = 100, CY = 118, R = 78; // R: screen pixels per board unit
  const FLY = 0.2, MUZZLE = 200; // seconds a bolt is in the air; how far down the screen the loaded bolt's tip sits
                        // seconds a bolt is in the air; where the bolt leaves the crossbow
  const RIM = 1.2;                                     // the number ring ends here
  const COL = { you: '#c9a227', cpu: '#5c9a3a', // cpu takes the rival's color when one is picked
    gold: '#f2c14e', dark: '#120904', bone: '#f1eada', steel: '#d8dde3', shaft: '#d9b47a' };
  const $ = id => document.getElementById(id);
  const cv = $('board'), ctx = cv.getContext('2d');
  const now = () => performance.now() / 1000;

  // ---------- painting the wall and the board ----------
  // Painted once per screen size onto a spare picture at the screen's full sharpness, then stamped down every
  // frame. The slices and rings come straight from logic.js, so what you see is exactly what scores.
  const grain = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  let BOARD = null;
  function paintBoard(z) {
    const off = document.createElement('canvas'); off.width = Math.round(W * z); off.height = Math.round(H * z);
    const o = off.getContext('2d'), G = L.RINGS; o.scale(z, z);
    const circle = (r, c) => { o.beginPath(); o.arc(CX, CY, r * R, 0, 2 * Math.PI); o.fillStyle = c; o.fill(); };
    // the wall: upright planks, lit from above the board
    const wall = o.createLinearGradient(0, 0, 0, H); wall.addColorStop(0, '#5a371c'); wall.addColorStop(1, '#3c2312');
    o.fillStyle = wall; o.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) { o.fillStyle = i % 2 ? '#00000016' : '#ffffff0b'; o.fillRect(grain(i, 7) * W, grain(i, 13) * H, 0.5, 12 + grain(i, 3) * 46); }
    for (let x = 0; x <= W; x += 25) { o.fillStyle = '#0000005c'; o.fillRect(x - 0.4, 0, 0.9, H); o.fillStyle = '#ffffff12'; o.fillRect(x + 0.5, 0, 0.5, H); }
    const glow = o.createRadialGradient(CX, CY - 30, 20, CX, CY, 190); glow.addColorStop(0, '#ffdc9438'); glow.addColorStop(0.6, '#00000000'); glow.addColorStop(1, '#00000066');
    o.fillStyle = glow; o.fillRect(0, 0, W, H);
    // the board's shadow on the wall, then its wooden rim and the dark number ring
    o.save(); o.shadowColor = '#000000b0'; o.shadowBlur = 9 * z; o.shadowOffsetX = 3 * z; o.shadowOffsetY = 6 * z; circle(RIM, '#6b4423'); o.restore();
    const rim = o.createLinearGradient(0, CY - RIM * R, 0, CY + RIM * R); rim.addColorStop(0, '#9a6a3a'); rim.addColorStop(1, '#4f3018');
    circle(RIM, rim); circle(RIM - 0.045, '#1c1b1a');
    // the slices
    const step = Math.PI / 10, band = (a0, a1, rOut, rIn, c) => { o.beginPath(); o.arc(CX, CY, rOut * R, a0, a1); o.arc(CX, CY, rIn * R, a1, a0, true); o.closePath(); o.fillStyle = c; o.fill(); };
    L.ORDER.forEach((n, i) => {
      const a0 = -Math.PI / 2 + (i - 0.5) * step - 0.002, a1 = a0 + step + 0.004, odd = i % 2 === 1, flat = odd ? '#2a2623' : '#ece2c9', hot = odd ? '#1f6b43' : '#a81f36';
      band(a0, a1, G.doubleOut, G.doubleIn, hot); band(a0, a1, G.doubleIn, G.tripleOut, flat); band(a0, a1, G.tripleOut, G.tripleIn, hot); band(a0, a1, G.tripleIn, G.outer, flat);
    });
    circle(G.outer, '#a81f36'); circle(G.bull, '#d4ab2c');
    // the wires
    o.strokeStyle = '#d8dde3b0'; o.lineWidth = 0.4;
    [G.doubleOut, G.doubleIn, G.tripleOut, G.tripleIn, G.outer, G.bull].forEach(r => { o.beginPath(); o.arc(CX, CY, r * R, 0, 2 * Math.PI); o.stroke(); });
    for (let i = 0; i < 20; i++) { const a = -Math.PI / 2 + (i - 0.5) * step; o.beginPath(); o.moveTo(CX + G.outer * R * Math.cos(a), CY + G.outer * R * Math.sin(a)); o.lineTo(CX + R * Math.cos(a), CY + R * Math.sin(a)); o.stroke(); }
    // a soft light across the face
    const face = o.createRadialGradient(CX - 25, CY - 35, 5, CX, CY, RIM * R); face.addColorStop(0, '#ffffff22'); face.addColorStop(0.5, '#ffffff00'); face.addColorStop(1, '#00000038');
    circle(RIM, face);
    // the numbers
    o.fillStyle = COL.bone; o.font = '700 9.5px Cinzel, Georgia, serif'; o.textAlign = 'center'; o.textBaseline = 'middle';
    L.ORDER.forEach(n => { const p = L.spot(n, 1.092); o.fillText(String(n), CX + p.x * R, CY + p.y * R + 0.6); });
    return off;
  }

  // ---------- sizing: as sharp as the screen allows ----------
  let Z = 1;
  function fit() {
    const dpr = window.devicePixelRatio || 1;
    const wide = Math.min(window.innerWidth - 30, 430), tall = Math.max(200, window.innerHeight - 330) * W / H;
    const css = Math.floor(Math.min(wide, tall));
    cv.width = Math.round(css * dpr); Z = cv.width / W; cv.height = Math.round(H * Z);
    cv.style.width = css + 'px'; cv.style.height = (cv.height / dpr) + 'px';
    BOARD = paintBoard(Z);
  }
  window.addEventListener('resize', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (BOARD) BOARD = paintBoard(Z); }); // repaint the numbers once the lettering has loaded

  // ---------- small drawing helpers (all measured on a 200 x 300 picture, whatever the real size) ----------
  const dot = (x, y, c, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w || 1, h || 1); };
  const line = (x0, y0, x1, y1, c, w) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.strokeStyle = c; ctx.lineWidth = w || 1; ctx.lineCap = 'round'; ctx.stroke(); };
  const disc = (x, y, r, c) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fillStyle = c; ctx.fill(); };
  const poly = (pts, c, edge) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 0.5; ctx.lineJoin = 'round'; ctx.stroke(); } };
  const pill = (x, y, w, h, r, c, edge) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 0.7; ctx.stroke(); } };
  const sx = b => CX + b * R, sy = b => CY + b * R;
  // a mini arrow stuck in the board: the point is at (px, py), the tail hangs down and to the right
  function dart(px, py, who, fresh) {
    if (fresh) { ctx.beginPath(); ctx.arc(px, py, 3.6, 0, 2 * Math.PI); ctx.strokeStyle = '#f1eadacc'; ctx.lineWidth = 0.6; ctx.stroke(); }
    line(px + 1.6, py + 2.2, px + 8.4, py + 9, '#00000050', 1.3);                  // shadow
    line(px, py, px + 7, py + 7, COL.shaft, 1.1);                                   // the shaft
    poly([[px + 4.2, py + 4.2], [px + 6.6, py + 3.6], [px + 7.6, py + 5.6], [px + 6.6, py + 6.6]], COL[who], '#00000060'); // feathers
    poly([[px + 4.2, py + 4.2], [px + 3.6, py + 6.6], [px + 5.6, py + 7.6], [px + 6.6, py + 6.6]], COL[who], '#00000060');
    disc(px + 7.2, py + 7.2, 0.7, COL.dark);                                        // the nock
    line(px, py, px + 1.5, py + 1.5, COL.steel, 1.7); disc(px, py, 0.6, COL.dark); // the point
  }
  // an upright mini arrow, point up at (px, py): in the quiver
  function bolt(px, py, who, len) {
    len = len || 14;
    line(px, py + 2, px, py + len, COL.shaft, 1);
    poly([[px, py - 1], [px - 1.4, py + 2.6], [px + 1.4, py + 2.6]], COL.steel, '#00000060');
    poly([[px, py + len - 6], [px - 2, py + len - 4], [px - 2, py + len], [px, py + len - 1.5]], COL[who], '#00000050');
    poly([[px, py + len - 6], [px + 2, py + len - 4], [px + 2, py + len], [px, py + len - 1.5]], COL[who], '#00000050');
  }
  // First person: your hand reaches in from the bottom of the screen, holding a pistol crossbow that points
  // up at the board. It is drawn big because it is close to you and the board is across the room.
  // `cx` is the middle of the crossbow, `dy` pushes the whole thing down (recoil, breathing).
  // `loaded`: the string is pulled back and a bolt sits on the rail.
  const HAND = { you: ['#f2be98', '#cf8f68'], village_idiot: ['#f2be98', '#cf8f68'], goblin: ['#6aa845', '#3f7228'], rogue: ['#54407c', '#2e2148'] };
  function crossbow(cx, dy, who, loaded) {
    const C = COL[who], skin = who === 'you' ? HAND.you : HAND[st.rival.id] || HAND.you;
    ctx.save(); ctx.translate(cx, H + dy); ctx.scale(1.5, 1.5); // from here on, (0, 0) is the bottom middle and up is minus
    ctx.shadowColor = '#00000070'; ctx.shadowBlur = 5 * Z; ctx.shadowOffsetY = 3 * Z;
    // the bow across the front, its ends bending back toward you
    const bow = (w, c) => { ctx.beginPath(); ctx.moveTo(-27, -45); ctx.quadraticCurveTo(0, -61, 27, -45); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke(); };
    bow(4.2, COL.dark); ctx.shadowColor = 'transparent'; bow(3, '#7a5230'); ctx.save(); ctx.translate(0, -0.7); bow(0.9, '#b98a52'); ctx.restore();
    disc(-27, -45, 2.3, COL.dark); disc(27, -45, 2.3, COL.dark); disc(-27, -45, 1.6, C); disc(27, -45, 1.6, C);
    // the string
    if (loaded) { line(-26.5, -44.5, 0, -21, COL.bone, 0.55); line(26.5, -44.5, 0, -21, COL.bone, 0.55); } else line(-26.5, -44.5, 26.5, -44.5, COL.bone, 0.55);
    // the stock: narrow at the far end, wide where you hold it
    const wood = ctx.createLinearGradient(-7.5, 0, 7.5, 0); wood.addColorStop(0, '#9a6c3c'); wood.addColorStop(0.45, '#6b4423'); wood.addColorStop(1, '#3f2511');
    poly([[-3, -58], [3, -58], [7.5, -4], [-7.5, -4]], wood, COL.dark);
    line(0, -57, 0, -23, '#2a170b', 0.9);
    pill(-3, -22.5, 6, 3, 1, COL.steel, COL.dark);
    // the bolt on the rail
    if (loaded) {
      line(0, -63, 0, -24, COL.shaft, 1.1);
      poly([[0, -67], [-1.7, -62.5], [1.7, -62.5]], COL.steel, '#00000070');
      poly([[0, -32], [-2.4, -30], [-2.4, -24.5], [0, -26]], C, '#00000060'); poly([[0, -32], [2.4, -30], [2.4, -24.5], [0, -26]], C, '#00000060');
    }
    // the hand: trigger finger up the left side, thumb up the right, fist round the grip
    const flesh = ctx.createLinearGradient(-13, 0, 13, 0); flesh.addColorStop(0, skin[0]); flesh.addColorStop(1, skin[1]);
    pill(-13.5, -19, 4.6, 14, 2.3, flesh, COL.dark);
    pill(9.5, -17, 5, 13, 2.5, flesh, COL.dark);
    pill(-13, -10, 26, 24, 5, flesh, COL.dark);
    [-4.5, 0.5].forEach(v => line(-11, v, 4, v + 0.4, skin[1], 0.7));
    line(-10, -8.6, 9, -8.6, '#ffffff40', 0.8);
    ctx.restore();
  }
  function cross(px, py, c) {
    const arms = [[-6, 0, -2.5, 0], [2.5, 0, 6, 0], [0, -6, 0, -2.5], [0, 2.5, 0, 6]];
    arms.forEach(a => line(px + a[0], py + a[1], px + a[2], py + a[3], COL.dark, 2.4));
    arms.forEach(a => line(px + a[0], py + a[1], px + a[2], py + a[3], c, 1.2));
    disc(px, py, 0.7, c);
  }
  function ring(px, py, r, c) {
    ctx.save(); ctx.setLineDash([1.6, 1.6]); ctx.beginPath(); ctx.arc(px, py, r, 0, 2 * Math.PI); ctx.strokeStyle = c; ctx.lineWidth = 0.7; ctx.stroke(); ctx.restore();
    disc(px, py, 0.7, c);
  }

  // ---------- the game ----------
  let st = null, run = 0; // `st` is null on the pick screen. `run` goes up with every new game so old timers stop mattering
  function fresh(rival) {
    run++;
    st = { rival, phase: 'aim', who: 'you', round: 1, dart: 0, totals: { you: 0, cpu: 0 }, throws: { you: [], cpu: [] }, stuck: [],
      aim: { x: 0, y: 0 }, hx: 0, vy: 0, p0: 0, t0: 0, tapAt: null, target: null, hit: null, last: null };
    COL.cpu = rival.color; document.documentElement.style.setProperty('--cpu', rival.color);
    $('nameCpu').textContent = rival.name; ART.paint($('faceCpu'), rival.id); ART.paint($('faceEnd'), rival.id);
    $('pick').classList.add('hidden'); $('game').classList.remove('hidden');
    $('call').classList.add('hidden'); $('result').classList.add('hidden');
    fit(); ui();
  }

  // ---------- the pick screen, and remembering who you have beaten (on this device only) ----------
  const WINS = 'tavern-darts-wins';
  function wins() { try { return JSON.parse(localStorage.getItem(WINS)) || {}; } catch (e) { return {}; } }
  function addWin(id) { try { const w = wins(); w[id] = (w[id] || 0) + 1; localStorage.setItem(WINS, JSON.stringify(w)); } catch (e) { } }
  function showPick() {
    run++; st = null;
    const w = wins(), box = $('rivals'); box.textContent = '';
    L.RIVALS.forEach(r => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rival'; b.style.setProperty('--c', r.color);
      const face = document.createElement('canvas'); face.className = 'face'; ART.paint(face, r.id);
      const txt = document.createElement('div'), n = w[r.id] || 0;
      txt.innerHTML = '<div class="name"></div><div class="says"></div><div class="meta"><span class="pips">' +
        [1, 2, 3].map(i => '<i' + (i <= r.level ? ' class="on"' : '') + '></i>').join('') + '</span><span class="won"></span></div>';
      txt.querySelector('.name').textContent = r.name; txt.querySelector('.says').textContent = r.says;
      txt.querySelector('.won').textContent = n ? 'Beaten ' + (n === 1 ? 'once' : n + ' times') : '';
      b.setAttribute('aria-label', r.name + ', level ' + r.level + ' of 3');
      b.append(face, txt); b.addEventListener('click', () => { sfx('tap'); fresh(r); });
      box.append(b);
    });
    $('game').classList.add('hidden'); $('pick').classList.remove('hidden');
  }
  // what each rival says when the game ends: [you won, they won, a draw]
  const QUOTES = {
    village_idiot: ['"I was aiming for the window."', '"Did I win? Which one is me?"', '"Same! We are the same!"'],
    goblin: ['"Cheat! Cheat! ...Again."', '"Hee hee. Pay up."', '"Nobody wins? Boo."'],
    rogue: ['"...Well shot."', 'The stranger only nods.', 'The stranger tips his hood.'],
  };

  // ---------- little sounds, made on the spot (no sound files) ----------
  let ac = null, soundOn = true;
  try { soundOn = localStorage.getItem('tavern-darts-sound') !== 'off'; } catch (e) { }
  function tone(freq, at, len, type, vol) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
  }
  function sfx(name) {
    if (!soundOn) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      if (name === 'tap') tone(660, 0, 0.05);
      else if (name === 'thunk') { tone(140, 0, 0.12, 'triangle', 0.25); tone(90, 0.01, 0.1, 'sine', 0.2); }
      else if (name === 'great') { tone(140, 0, 0.12, 'triangle', 0.25); tone(880, 0.05, 0.09); tone(1320, 0.13, 0.14); }
      else if (name === 'twang') { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.14); g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.18); }
      else if (name === 'miss') tone(110, 0, 0.18, 'sawtooth', 0.05);
      else if (name === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.16));
      else if (name === 'lose') [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.2, 'triangle', 0.12));
    } catch (e) { }
  }
  function soundUi() { const b = $('sound'); b.textContent = soundOn ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', soundOn); }
  $('sound').addEventListener('click', () => { soundOn = !soundOn; try { localStorage.setItem('tavern-darts-sound', soundOn ? 'on' : 'off'); } catch (e) { } soundUi(); sfx('tap'); });

  const later = (fn, ms) => { const mine = run; setTimeout(() => { if (mine === run) fn(); }, ms); };
  const period = () => (st.phase === 'h' ? T.periodH : T.periodV);
  const linePos = t => T.band * L.swing(st.p0, t, period());

  function startTurn(who) {
    st.who = who; st.dart = 0; st.stuck = []; st.throws[who] = []; st.last = null;
    $('call').classList.add('hidden');
    if (who === 'you') { st.phase = 'aim'; ui(); } else cpuDart();
  }
  function startLine(phase) {
    st.phase = phase; st.p0 = Math.random(); st.t0 = now();
    st.tapAt = st.who === 'cpu' ? L.cpuTap(st.p0, period(), Math.random, st.rival.sd) : null;
    ui();
  }
  function stop(at) {
    const t = at == null ? now() - st.t0 : at;
    if (st.phase === 'v') sfx('twang'); else sfx('tap');
    if (st.phase === 'h') { st.hx = st.aim.x + linePos(t); startLine('v'); }
    else if (st.phase === 'v') {
      st.vy = st.aim.y + linePos(t);
      st.target = { x: st.hx, y: st.vy }; st.hit = L.land(st.hx, st.vy, Math.random);
      st.phase = 'fly'; st.t0 = now(); ui();
    }
  }
  function landed() {
    const res = L.score(st.hit.x, st.hit.y);
    st.last = { x: st.hit.x, y: st.hit.y, who: st.who }; st.stuck.push(st.last);
    st.totals[st.who] += res.points; st.throws[st.who].push(res.points);
    const call = $('call'); call.textContent = res.ring === 'single' || !res.points ? res.label : res.label + ' · ' + res.points; call.classList.toggle('great', res.points >= 50); call.classList.remove('hidden');
    sfx(res.points >= 50 ? 'great' : res.points ? 'thunk' : 'miss');
    if (st.who === 'you' && navigator.vibrate) { try { navigator.vibrate(res.points >= 50 ? [15, 40, 25] : 12); } catch (e) { } }
    st.phase = 'rest'; ui();
    later(next, 950);
  }
  function next() {
    st.dart++;
    if (st.dart < T.darts) { if (st.who === 'you') { st.phase = 'aim'; $('call').classList.add('hidden'); ui(); } else cpuDart(); return; }
    if (st.who === 'you') { st.phase = 'wait'; ui(); later(() => startTurn('cpu'), 500); return; }
    if (st.round >= T.rounds) { later(gameOver, 400); st.phase = 'wait'; ui(); return; }
    st.round++; startTurn('you');
  }
  function gameOver() {
    const a = st.totals.you, b = st.totals.cpu, k = a > b ? 0 : a < b ? 1 : 2;
    st.phase = 'over'; st.stuck = []; $('call').classList.add('hidden');
    if (k === 0) addWin(st.rival.id);
    $('verdict').textContent = ['Victory!', 'Defeated', 'A draw'][k];
    $('final').textContent = 'You ' + a + '  ·  ' + st.rival.name + ' ' + b;
    $('quote').textContent = (QUOTES[st.rival.id] || ['', '', ''])[k];
    $('result').classList.toggle('lost', k === 1); $('result').classList.remove('hidden');
    sfx(k === 0 ? 'win' : k === 1 ? 'lose' : 'tap'); ui();
  }
  function cpuDart() {
    st.aim = L.cpuAim(Math.random, st.rival); st.phase = 'cpuaim'; $('call').classList.add('hidden'); ui();
    later(() => startLine('h'), 550);
  }
  // the one thing the player does: lock the aim, stop a line, or start again
  function act() {
    if (!st) return;
    if (st.phase === 'over') { sfx('tap'); fresh(st.rival); return; }
    if (st.who !== 'you') return;
    if (st.phase === 'aim') { sfx('tap'); startLine('h'); }
    else if ((st.phase === 'h' || st.phase === 'v') && now() - st.t0 > 0.15) stop();
  }

  // ---------- words and buttons ----------
  function ui() {
    const you = st.who === 'you', p = st.phase, go = $('go');
    $('round').textContent = p === 'over' ? 'Game over' : 'Round ' + st.round + ' of ' + T.rounds;
    $('totalYou').textContent = st.totals.you; $('totalCpu').textContent = st.totals.cpu;
    const list = a => (a.length ? a.join(' + ') + ' = ' + a.reduce((x, y) => x + y, 0) : '');
    $('throwsYou').textContent = list(st.throws.you); $('throwsCpu').textContent = list(st.throws.cpu);
    $('sideYou').classList.toggle('on', you && p !== 'over'); $('sideCpu').classList.toggle('on', !you && p !== 'over');
    let label = 'Stop!', off = false, say = '';
    const name = st.rival.name, the = 'The ' + name;
    if (p === 'over') { say = ' '; label = 'Rematch'; }
    else if (!you) { say = p === 'wait' ? ' ' : the + ' takes aim.'; label = 'Wait'; off = true; }
    else if (p === 'aim') { say = 'Shot ' + (st.dart + 1) + ' of ' + T.darts + '. Drag on the board to pick your spot.'; label = 'Lock aim'; }
    else if (p === 'h') say = 'Tap to stop the line.';
    else if (p === 'v') say = 'Now the other one.';
    else { say = p === 'wait' ? the + ' steps up.' : ' '; label = 'Wait'; off = true; }
    $('prompt').textContent = say; go.textContent = label; go.disabled = off;
  }

  // ---------- touch, mouse and keys ----------
  let dragging = false;
  function aimAt(e) {
    const box = cv.getBoundingClientRect();
    let x = ((e.clientX - box.left) / box.width * W - CX) / R, y = ((e.clientY - box.top) / box.height * H - CY) / R;
    const r = Math.hypot(x, y); if (r > 1) { x /= r; y /= r; }
    st.aim = { x, y };
  }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!st || st.who !== 'you') return;
    if (st.phase === 'aim') { dragging = true; try { cv.setPointerCapture(e.pointerId); } catch (err) { } aimAt(e); } else act();
  });
  cv.addEventListener('pointermove', e => { if (dragging && st && st.phase === 'aim' && st.who === 'you') aimAt(e); });
  ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, () => { dragging = false; }));
  $('go').addEventListener('click', act);
  $('leave').addEventListener('click', () => { sfx('tap'); showPick(); });
  document.addEventListener('keydown', e => { if (st && (e.key === ' ' || e.key === 'Enter') && !e.repeat && (e.target === document.body || e.target === $('go'))) { e.preventDefault(); act(); } });

  // ---------- drawing every frame ----------
  function frame() {
    requestAnimationFrame(frame);
    if (!st) return;
    const p = st.phase, t = now() - st.t0;
    if ((p === 'h' || p === 'v') && st.tapAt != null && t >= st.tapAt) stop(st.tapAt);
    if (st.phase === 'fly' && now() - st.t0 >= FLY) landed();

    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(BOARD, 0, 0);
    ctx.setTransform(Z, 0, 0, Z, 0, 0);
    st.stuck.forEach(d => dart(sx(d.x), sy(d.y), d.who, d === st.last && st.phase === 'rest'));

    const q = st.phase, c = COL[st.who], ax = sx(st.aim.x), ay = sy(st.aim.y), b = T.band * R;
    if (q === 'aim' || q === 'cpuaim') cross(ax, ay, c);
    if (q === 'h' || q === 'v') {
      // the box the lines swing inside
      dot(ax - b, ay - b, '#00000040', 2 * b, 2 * b);
      dot(ax - b, ay - 0.3, '#ffffff55', 2 * b, 0.6); dot(ax - 0.3, ay - b, '#ffffff55', 0.6, 2 * b);
      const tt = now() - st.t0;
      if (q === 'h') { const x = ax + linePos(tt) * R; dot(x - 1.2, ay - b, COL.dark, 2.4, 2 * b); dot(x - 0.6, ay - b, c, 1.2, 2 * b); }
      else {
        const x = sx(st.hx), y = ay + linePos(tt) * R;
        dot(x - 1.2, ay - b, COL.dark, 2.4, 2 * b); dot(x - 0.6, ay - b, COL.bone, 1.2, 2 * b);
        dot(ax - b, y - 1.2, COL.dark, 2 * b, 2.4); dot(ax - b, y - 0.6, c, 2 * b, 1.2);
      }
    }
    if ((q === 'fly' || q === 'rest') && st.target) ring(sx(st.target.x), sy(st.target.y), T.luck * R, COL.bone);
    // the crossbow leans toward where it is pointing, and the hand is never quite still
    const loaded = q === 'aim' || q === 'cpuaim' || q === 'h' || q === 'v';
    const aimX = loaded ? st.aim.x : st.target ? st.target.x : 0, bowX = CX + Math.max(-1, Math.min(1, aimX)) * R * 0.45;
    if (q === 'fly') {
      // the bolt in the air: a short streak from the crossbow to the board
      const k = Math.min(1, (now() - st.t0) / FLY), k0 = Math.max(0, k - 0.22), x1 = sx(st.hit.x), y1 = sy(st.hit.y), at = kk => [bowX + (x1 - bowX) * kk, MUZZLE + (y1 - MUZZLE) * kk];
      const head = at(k), tail = at(k0);
      line(tail[0], tail[1], head[0], head[1], COL.shaft, 1.2); disc(tail[0], tail[1], 1.2, COL[st.who]); disc(head[0], head[1], 0.9, COL.steel);
    }
    if (q !== 'over') {
      const since = now() - st.t0, kick = q === 'fly' ? 6 : q === 'rest' ? Math.max(0, 6 - since * 12) : 0; // recoil, then settle
      const breathe = loaded ? Math.sin(now() * 2.2) * 1.2 : 0, sway = loaded ? Math.sin(now() * 1.3) * 0.8 : 0;
      crossbow(bowX + sway, kick + breathe, st.who, loaded);
      // bolts still in the quiver, bottom corner (the one on the crossbow is not counted)
      const left = T.darts - st.dart - 1;
      for (let i = 0; i < left; i++) bolt(9 + i * 7, H - 22, st.who, 18);
    }
  }

  soundUi(); showPick(); requestAnimationFrame(frame);
  window.__tavernDarts = { state: () => st, act, pick: id => fresh(L.rival(id)), logic: L }; // for checks from the console
})();
