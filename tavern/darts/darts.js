// Tavern darts: the screen. The rules and numbers live in logic.js.
//
// The board is painted once, pixel by pixel, on a small 200 x 236 picture and then blown up in whole
// steps so the pixels stay square. Each pixel asks logic.js what it is worth, so what you see is
// exactly what scores.
//
// Nothing in this file is loaded by the card game.
(function () {
  'use strict';
  const L = window.TAVERN_DARTS, T = L.TUNE;
  const W = 200, H = 236, CX = 100, CY = 118, R = 78; // R: screen pixels per board unit
  const RIM = 1.2;                                     // the number ring ends here
  const COL = { you: '#c9a227', cpu: '#2a9aa6', gold: '#f2c14e', dark: '#120904', bone: '#f1eada', steel: '#d8dde3' };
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
    const wide = Math.min(window.innerWidth - 30, 430), tall = Math.max(200, window.innerHeight - 290) * W / H;
    Z = Math.max(1, Math.floor(Math.min(wide, tall) * dpr / W));
    cv.width = W * Z; cv.height = H * Z;
    cv.style.width = (W * Z / dpr) + 'px'; cv.style.height = (H * Z / dpr) + 'px';
  }
  window.addEventListener('resize', fit);

  // ---------- small drawing helpers (all in board-picture pixels) ----------
  const dot = (x, y, c, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w || 1, h || 1); };
  const sx = b => CX + b * R, sy = b => CY + b * R;
  function dart(px, py, who, fresh) {
    px = Math.round(px); py = Math.round(py);
    if (fresh) { dot(px - 2, py, COL.bone); dot(px + 2, py, COL.bone); dot(px, py - 2, COL.bone); dot(px, py + 2, COL.bone); }
    dot(px + 1, py + 1, '#00000066', 5, 1);                       // shadow
    dot(px, py, COL.dark);                                         // the point
    for (let i = 1; i <= 4; i++) dot(px + i, py - i, COL.steel);   // the barrel
    dot(px + 4, py - 7, COL.dark, 4, 4); dot(px + 5, py - 7, COL[who], 3, 3); // the flight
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
  let st, run = 0; // `run` goes up with every new game so old timers stop mattering
  function fresh() {
    run++;
    st = { phase: 'aim', who: 'you', round: 1, dart: 0, totals: { you: 0, cpu: 0 }, throws: { you: [], cpu: [] }, stuck: [],
      aim: { x: 0, y: 0 }, hx: 0, vy: 0, p0: 0, t0: 0, tapAt: null, target: null, hit: null, last: null };
    $('call').classList.add('hidden');
    ui();
  }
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
    st.tapAt = st.who === 'cpu' ? L.cpuTap(st.p0, period(), Math.random) : null;
    ui();
  }
  function stop(at) {
    const t = at == null ? now() - st.t0 : at;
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
    const call = $('call'); call.textContent = res.ring === 'single' || !res.points ? res.label : res.label + ' · ' + res.points; call.classList.remove('hidden');
    st.phase = 'rest'; ui();
    later(next, 950);
  }
  function next() {
    st.dart++;
    if (st.dart < T.darts) { if (st.who === 'you') { st.phase = 'aim'; $('call').classList.add('hidden'); ui(); } else cpuDart(); return; }
    if (st.who === 'you') { st.phase = 'wait'; ui(); later(() => startTurn('cpu'), 500); return; }
    if (st.round >= T.rounds) { st.phase = 'over'; ui(); return; }
    st.round++; startTurn('you');
  }
  function cpuDart() {
    st.aim = L.cpuAim(Math.random); st.phase = 'cpuaim'; $('call').classList.add('hidden'); ui();
    later(() => startLine('h'), 550);
  }
  // the one thing the player does: lock the aim, stop a line, or start again
  function act() {
    if (st.phase === 'over') { fresh(); return; }
    if (st.who !== 'you') return;
    if (st.phase === 'aim') startLine('h');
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
    if (p === 'over') {
      const a = st.totals.you, b = st.totals.cpu;
      say = a > b ? 'You win, ' + a + ' to ' + b + '.' : a < b ? 'The rival wins, ' + b + ' to ' + a + '.' : 'A draw at ' + a + ' each.';
      label = 'Play again';
    } else if (!you) { say = 'The rival is throwing.'; label = 'Wait'; off = true; }
    else if (p === 'aim') { say = 'Dart ' + (st.dart + 1) + ' of ' + T.darts + '. Drag on the board to pick your spot.'; label = 'Lock aim'; }
    else if (p === 'h') say = 'Tap to stop the line.';
    else if (p === 'v') say = 'Now the other one.';
    else { say = p === 'wait' ? 'The rival steps up.' : ' '; label = 'Wait'; off = true; }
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
    if (st.who !== 'you') return;
    if (st.phase === 'aim') { dragging = true; try { cv.setPointerCapture(e.pointerId); } catch (err) { } aimAt(e); } else act();
  });
  cv.addEventListener('pointermove', e => { if (dragging && st.phase === 'aim' && st.who === 'you') aimAt(e); });
  ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, () => { dragging = false; }));
  $('go').addEventListener('click', act);
  document.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); act(); } });

  // ---------- drawing every frame ----------
  function frame() {
    const p = st.phase, t = now() - st.t0;
    if ((p === 'h' || p === 'v') && st.tapAt != null && t >= st.tapAt) stop(st.tapAt);
    if (st.phase === 'fly' && now() - st.t0 >= 0.32) landed();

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
    if (q === 'fly') {
      const k = Math.min(1, (now() - st.t0) / 0.32), fx = CX + (sx(st.hit.x) - CX) * k, fy = (H + 8) + (sy(st.hit.y) - (H + 8)) * k - Math.sin(Math.PI * k) * 14;
      dart(fx, fy, st.who, false);
    }
    // darts still in hand, bottom corner
    if (q !== 'over') for (let i = 0; i < T.darts - st.dart - (q === 'fly' || q === 'rest' ? 1 : 0); i++) dart(6 + i * 9, H - 4, st.who, false);
    requestAnimationFrame(frame);
  }

  fit(); fresh(); requestAnimationFrame(frame);
  window.__tavernDarts = { state: () => st, act, logic: L }; // for checks from the console
})();
