// Tavern darts: the screen. The rules and numbers live in logic.js.
//
// The board is painted once, pixel by pixel, on a small 200 x 300 picture and then blown up in whole
// steps so the pixels stay square. Each pixel asks logic.js what it is worth, so what you see is
// exactly what scores.
//
// Nothing in this file is loaded by the card game.
(function () {
  'use strict';
  const L = window.TAVERN_DARTS, T = L.TUNE, ART = window.TAVERN_ART;
  const W = 200, H = 300, CX = 100, CY = 118, R = 78; // R: screen pixels per board unit
  const FLY = 0.2, MUZZLE = 204; // (the bolt tip also lands near 204 after the close-up zoom)
                        // seconds a bolt is in the air; where the bolt leaves the crossbow
  const RIM = 1.2;                                     // the number ring ends here
  const COL = { you: '#c9a227', cpu: '#5c9a3a', // cpu takes the rival's color when one is picked
    gold: '#f2c14e', dark: '#120904', bone: '#f1eada', steel: '#d8dde3', shaft: '#d9b47a' };
  const $ = id => document.getElementById(id);
  const cv = $('board'), ctx = cv.getContext('2d');
  const now = () => performance.now() / 1000;

  // ---------- painting the wall and the board (once) ----------
  const DIGITS = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
    5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111' };
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const grain = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177 | 0; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  function paintBoard() {
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const o = off.getContext('2d'), img = o.createImageData(W, H), d = img.data;
    const C = { wall: hex('#4a2c16'), seam: hex('#2a170b'), rim: hex('#6b4423'), ring: hex('#1c1b1a'), light: hex('#e9dfc6'), dim: hex('#2b2622'),
      red: hex('#9b1b30'), green: hex('#1f5c3a'), bull: hex('#c9a227'), shade: hex('#1a0d05') };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const bx = (x + 0.5 - CX) / R, by = (y + 0.5 - CY) / R, r = Math.hypot(bx, by);
      let c, tex = 10;
      if (r > RIM) {
        // the wall: upright planks, with the board's shadow falling down and to the right
        c = x % 25 === 0 ? C.seam : C.wall; tex = 14;
        if (Math.hypot(bx - 0.05, by - 0.07) <= RIM) c = C.shade;
      } else if (r > RIM - 0.04) c = C.rim;
      else if (r > 1) { c = C.ring; tex = 6; }
      else {
        const s = L.score(bx, by), odd = L.ORDER.indexOf(s.num) % 2 === 1;
        c = s.ring === 'bull' ? C.bull : s.ring === 'outer' ? C.red : s.ring === 'single' ? (odd ? C.dim : C.light) : (odd ? C.green : C.red);
      }
      const g = (grain(x, y) - 0.5) * tex, lit = r <= RIM ? (by < 0 ? 4 : -4) : 0, i = (y * W + x) * 4;
      d[i] = c[0] + g + lit; d[i + 1] = c[1] + g + lit; d[i + 2] = c[2] + g + lit; d[i + 3] = 255;
    }
    o.putImageData(img, 0, 0);
    // the numbers around the edge
    o.fillStyle = COL.bone;
    L.ORDER.forEach(n => {
      const p = L.spot(n, 1.085), s = String(n), w = s.length * 4 - 1;
      let x0 = Math.round(CX + p.x * R - w / 2), y0 = Math.round(CY + p.y * R - 2.5);
      for (const ch of s) { const bits = DIGITS[ch]; for (let k = 0; k < 15; k++) if (bits[k] === '1') o.fillRect(x0 + k % 3, y0 + Math.floor(k / 3), 1, 1); x0 += 4; }
    });
    return off;
  }
  const BOARD = paintBoard();

  // ---------- sizing: whole-number zoom so pixels stay square ----------
  let Z = 1;
  function fit() {
    const dpr = window.devicePixelRatio || 1;
    const wide = Math.min(window.innerWidth - 30, 430), tall = Math.max(200, window.innerHeight - 330) * W / H;
    Z = Math.max(1, Math.floor(Math.min(wide, tall) * dpr / W));
    cv.width = W * Z; cv.height = H * Z;
    cv.style.width = (W * Z / dpr) + 'px'; cv.style.height = (H * Z / dpr) + 'px';
  }
  window.addEventListener('resize', fit);

  // ---------- small drawing helpers (all in board-picture pixels) ----------
  let pen = ctx; // what the helpers below draw on
  const dot = (x, y, c, w, h) => { pen.fillStyle = c; pen.fillRect(Math.round(x), Math.round(y), w || 1, h || 1); };
  const sx = b => CX + b * R, sy = b => CY + b * R;
  // a mini arrow stuck in the board: the point is at (px, py), the tail hangs down and to the right
  function dart(px, py, who, fresh) {
    px = Math.round(px); py = Math.round(py);
    if (fresh) { dot(px - 2, py, COL.bone); dot(px + 2, py, COL.bone); dot(px, py - 2, COL.bone); dot(px, py + 2, COL.bone); }
    for (let i = 1; i <= 6; i++) dot(px + i + 1, py + i + 1, '#00000055');       // shadow
    for (let i = 1; i <= 6; i++) dot(px + i, py + i, i === 6 ? COL.dark : COL.shaft); // the shaft, with a dark nock on the end
    dot(px + 5, py + 3, COL[who]); dot(px + 6, py + 4, COL[who]); dot(px + 3, py + 5, COL[who]); dot(px + 4, py + 6, COL[who]); // feathers
    dot(px, py, COL.dark); dot(px + 1, py + 1, COL.steel);                         // the point
  }
  // an upright mini arrow, point up at (px, py): on the crossbow, in the quiver, and in the air
  function bolt(px, py, who, len) {
    px = Math.round(px); py = Math.round(py); len = len || 14;
    dot(px, py, COL.steel); dot(px - 1, py + 1, COL.steel, 3, 1);
    dot(px, py + 2, COL.shaft, 1, len - 2);
    dot(px - 1, py + len - 4, COL[who], 1, 3); dot(px + 1, py + len - 4, COL[who], 1, 3);
  }
  // First person: your arm reaches in from the bottom of the screen, holding a pistol crossbow that points
  // up at the board. It is drawn big because it is close to you and the board is across the room.
  // `cx` is the middle of the crossbow, `dy` pushes the whole thing down (recoil, breathing).
  // `loaded`: the string is pulled back and a bolt sits on the rail.
  const NEAR = document.createElement('canvas'); NEAR.width = 120; NEAR.height = 110;
  const HAND = { you: ['#f0b890', '#d8946c'], village_idiot: ['#f0b890', '#d8946c'], goblin: ['#5c9a3a', '#3d6e26'], rogue: ['#4a3570', '#2e2148'] };
  function crossbow(cx, dy, who, loaded) {
    cx = Math.round(cx); dy = Math.round(dy);
    const y = v => v + dy, C = COL[who], skin = who === 'you' ? HAND.you : HAND[st.rival.id] || HAND.you;
    // the bow across the front, its ends bending back toward you
    const limb = dx => Math.round(dx * dx / 85), tipY = y(216) + limb(26);
    for (let dx = -26; dx <= 26; dx++) dot(cx + dx, y(213) + limb(dx), COL.dark, 1, 5);
    for (let dx = -26; dx <= 26; dx++) { dot(cx + dx, y(214) + limb(dx), '#8a6238', 1, 2); dot(cx + dx, y(216) + limb(dx), '#5a3a1c'); }
    dot(cx - 28, tipY - 3, COL.dark, 4, 7); dot(cx + 25, tipY - 3, COL.dark, 4, 7); dot(cx - 27, tipY - 2, C, 2, 5); dot(cx + 26, tipY - 2, C, 2, 5);
    // the string
    const nut = loaded ? y(246) : tipY;
    for (let i = 0; i <= 25; i++) { const yy = Math.round(tipY + (nut - tipY) * i / 25); dot(cx - 25 + i, yy, COL.bone); dot(cx + 25 - i, yy, COL.bone); }
    // the stock: narrow at the far end, wide where you hold it
    for (let v = 209; v <= 262; v++) {
      const half = 3 + Math.round((v - 209) * 4 / 53);
      dot(cx - half - 1, y(v), COL.dark, 2 * half + 3, 1); dot(cx - half, y(v), '#6b4423', 2 * half + 1, 1); dot(cx - half, y(v), '#8a6238'); dot(cx + half, y(v), '#4a2c16');
      if (v < 246) dot(cx, y(v), '#33200f');
    }
    dot(cx - 3, y(245), COL.dark, 7, 4); dot(cx - 2, y(246), COL.steel, 5, 2);
    // the bolt on the rail
    if (loaded) {
      dot(cx, y(MUZZLE - 2), COL.steel); dot(cx - 1, y(MUZZLE - 1), COL.steel, 3, 2); dot(cx, y(MUZZLE + 1), COL.shaft, 1, 40);
      dot(cx - 2, y(237), C, 1, 6); dot(cx - 1, y(238), C, 1, 6); dot(cx + 2, y(237), C, 1, 6); dot(cx + 1, y(238), C, 1, 6);
    }
    // the hand: trigger finger up the left side, thumb up the right, fist round the grip
    dot(cx - 14, y(249), COL.dark, 5, 12); dot(cx - 13, y(250), skin[0], 3, 10);
    dot(cx + 10, y(251), COL.dark, 6, 12); dot(cx + 11, y(252), skin[0], 4, 10);
    dot(cx - 13, y(258), COL.dark, 27, 27); dot(cx - 12, y(259), skin[0], 25, 25);
    dot(cx - 12, y(259), '#ffffff30', 25, 2);
    [265, 271, 277].forEach(v => dot(cx - 12, y(v), skin[1], 17, 1));
    dot(cx + 5, y(259), skin[1], 1, 25);
    // the sleeve, in the shooter's color
    dot(cx - 16, y(283), COL.dark, 33, 40); dot(cx - 15, y(284), C, 31, 40); dot(cx - 15, y(284), '#00000040', 31, 3); dot(cx + 12, y(287), '#00000030', 4, 40);
  }
  function cross(px, py, c) {
    px = Math.round(px); py = Math.round(py);
    [[-5, 0, 3, 1], [3, 0, 3, 1], [0, -5, 1, 3], [0, 3, 1, 3]].forEach(a => { dot(px + a[0] - 1, py + a[1] - 1, COL.dark, a[2] + 2, a[3] + 2); });
    [[-5, 0, 3, 1], [3, 0, 3, 1], [0, -5, 1, 3], [0, 3, 1, 3]].forEach(a => { dot(px + a[0], py + a[1], c, a[2], a[3]); });
  }
  function ring(px, py, r, c) {
    const n = Math.max(12, Math.round(r * 5));
    for (let i = 0; i < n; i++) if (i % 2 === 0) { const a = 2 * Math.PI * i / n; dot(px + r * Math.cos(a), py + r * Math.sin(a), c); }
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

    ctx.setTransform(Z, 0, 0, Z, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(BOARD, 0, 0);
    st.stuck.forEach(d => dart(sx(d.x), sy(d.y), d.who, d === st.last && st.phase === 'rest'));

    const q = st.phase, c = COL[st.who], ax = sx(st.aim.x), ay = sy(st.aim.y), b = T.band * R;
    if (q === 'aim' || q === 'cpuaim') cross(ax, ay, c);
    if (q === 'h' || q === 'v') {
      // the box the lines swing inside
      ctx.fillStyle = '#00000040'; ctx.fillRect(Math.round(ax - b), Math.round(ay - b), Math.round(2 * b), Math.round(2 * b));
      dot(ax - b, ay, '#ffffff55', 2 * b, 1); dot(ax, ay - b, '#ffffff55', 1, 2 * b);
      const tt = now() - st.t0;
      if (q === 'h') { const x = ax + linePos(tt) * R; dot(x - 1, ay - b, COL.dark, 3, 2 * b); dot(x, ay - b, c, 1, 2 * b); }
      else {
        const x = sx(st.hx), y = ay + linePos(tt) * R;
        dot(x - 1, ay - b, COL.dark, 3, 2 * b); dot(x, ay - b, COL.bone, 1, 2 * b);
        dot(ax - b, y - 1, COL.dark, 2 * b, 3); dot(ax - b, y, c, 2 * b, 1);
      }
    }
    if (q === 'fly' || q === 'rest') {
      if (st.target) { ring(sx(st.target.x), sy(st.target.y), T.luck * R, COL.bone); dot(sx(st.target.x), sy(st.target.y), COL.bone); }
    }
    // the crossbow leans toward where it is pointing, and the hand is never quite still
    const loaded = q === 'aim' || q === 'cpuaim' || q === 'h' || q === 'v';
    const aimX = loaded ? st.aim.x : st.target ? st.target.x : 0, bowX = CX + Math.max(-1, Math.min(1, aimX)) * R * 0.45;
    if (q === 'fly') {
      // the bolt in the air: a short streak from the crossbow to the board
      const k = Math.min(1, (now() - st.t0) / FLY), x0 = bowX, y0 = MUZZLE, x1 = sx(st.hit.x), y1 = sy(st.hit.y);
      for (let i = 0; i < 9; i++) { const kk = Math.max(0, k - i * 0.03); dot(x0 + (x1 - x0) * kk, y0 + (y1 - y0) * kk, i === 0 ? COL.steel : i > 6 ? COL[st.who] : COL.shaft); }
    }
    if (q !== 'over') {
      const since = now() - st.t0, kick = q === 'fly' ? 6 : q === 'rest' ? Math.max(0, 6 - since * 12) : 0; // recoil, then settle
      const breathe = loaded ? Math.sin(now() * 2.2) * 1.2 : 0;
      // drawn small on a scrap picture, then blown up 1.5 times so it sits close to you; the fist runs off the bottom of the screen
      pen = NEAR.getContext('2d'); pen.clearRect(0, 0, 120, 110); pen.setTransform(1, 0, 0, 1, 0, -196);
      crossbow(60, 0, st.who, loaded);
      pen.setTransform(1, 0, 0, 1, 0, 0); pen = ctx;
      const nx = Math.round(bowX + (loaded ? Math.sin(now() * 1.3) * 0.8 : 0) - 90), ny = Math.round(H - 71 * 1.5 + kick + breathe);
      ctx.drawImage(NEAR, nx, ny, 180, 165);
      // bolts still in the quiver, bottom corner (the one on the crossbow is not counted)
      const left = T.darts - st.dart - 1;
      for (let i = 0; i < left; i++) bolt(8 + i * 7, H - 22, st.who, 18);
    }
  }

  soundUi(); showPick(); requestAnimationFrame(frame);
  window.__tavernDarts = { state: () => st, act, pick: id => fresh(L.rival(id)), logic: L }; // for checks from the console
})();
