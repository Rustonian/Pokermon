// Grand Pip Falls (it was Full House until Dec 31; the rules and the names inside the code are the same): the screen. Draws the cards, reads the keys, buttons and swipes, plays the sounds. The rules live in logic.js.
(function () {
  'use strict';
  const G = window.FULL_HOUSE, { W, H } = G, $ = id => document.getElementById(id);
  const cv = $('table'), c = cv.getContext('2d');
  const VW = 270, VH = 408, C = 40, BX = 4, BY = 4, SX = BX + W * C + 6;   // one card is 40 units; the strip on the right starts at SX
  let s = G.newGame(), mode = 'start', overAt = 0, held = { down: false };
  let falls = [], hold = null, floats = [], banner = null, shake = 0, bits = [];
  const RANK = r => r < 11 ? String(r) : 'JQKA'[r - 11], RED = '#c9252d', BLACK = '#1b1b26';
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- drawing ----------
  let scale = 1;
  function fit() { const r = cv.getBoundingClientRect(), d = Math.min(3, window.devicePixelRatio || 1); cv.width = Math.max(1, Math.round(r.width * d)); cv.height = Math.max(1, Math.round(r.height * d)); scale = cv.width / VW; }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(cv); window.addEventListener('resize', fit); fit();
  function box(x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  // the suits are drawn, not typed, so no phone turns them into emoji. x, y is the middle, z the size
  function suit(k, x, y, z) {
    c.save(); c.translate(x, y); c.scale(z / 20, z / 20); c.beginPath();
    if (k === 2) { c.moveTo(0, -10); c.lineTo(8, 0); c.lineTo(0, 10); c.lineTo(-8, 0); }
    else if (k === 1) { c.moveTo(0, 9); c.bezierCurveTo(-14, -1, -9, -11, -4, -9); c.bezierCurveTo(-1, -8, 0, -5, 0, -4); c.bezierCurveTo(0, -5, 1, -8, 4, -9); c.bezierCurveTo(9, -11, 14, -1, 0, 9); }
    else if (k === 0) { c.moveTo(0, -10); c.bezierCurveTo(14, 1, 8, 8, 4, 6); c.quadraticCurveTo(2, 5, 1.2, 3.5); c.lineTo(3.5, 10); c.lineTo(-3.5, 10); c.lineTo(-1.2, 3.5); c.quadraticCurveTo(-2, 5, -4, 6); c.bezierCurveTo(-8, 8, -14, 1, 0, -10); }
    else { c.arc(0, -5, 4.6, 0, 7); c.closePath(); c.moveTo(0, 2); c.arc(-4.8, 2, 4.6, 0, 7); c.closePath(); c.moveTo(9.4, 2); c.arc(4.8, 2, 4.6, 0, 7); c.closePath(); c.moveTo(-1.2, 0); c.lineTo(1.2, 0); c.lineTo(3.5, 10); c.lineTo(-3.5, 10); }
    c.fill(); c.restore();
  }
  // the two extras: the Joker, a wild card, and the Barrel, which breaks stone
  function joker(x, y, z, glow) {
    const q = z / C;
    c.fillStyle = '#00000050'; box(x + 1.5 * q, y + 2.5 * q, z - 3 * q, z - 3 * q, 5 * q); c.fill();
    c.fillStyle = glow ? '#fff3b0' : '#3a1d66'; box(x + 1.5 * q, y + 1 * q, z - 3 * q, z - 3 * q, 5 * q); c.fill();
    c.strokeStyle = '#f2c14e'; c.lineWidth = 2 * q; c.stroke();
    c.fillStyle = glow ? '#7a3bd0' : '#ffd23f'; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? 4.6 : 10.5) * q; c[i ? 'lineTo' : 'moveTo'](x + 20 * q + Math.cos(a) * r, y + 17 * q + Math.sin(a) * r); }
    c.closePath(); c.fill();
    c.fillStyle = glow ? '#3a1d66' : '#fff'; c.font = `800 ${7.5 * q}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('JOKER', x + 20 * q, y + 32.5 * q);
  }
  function barrelPic(x, y, z) {
    const q = z / C, X = v => x + v * q, Y = v => y + v * q;
    c.fillStyle = '#00000050'; c.beginPath(); c.ellipse(X(20), Y(36), 13 * q, 3 * q, 0, 0, 7); c.fill();
    c.fillStyle = '#8a5a2b'; c.beginPath(); c.moveTo(X(9), Y(4)); c.lineTo(X(31), Y(4)); c.quadraticCurveTo(X(37), Y(20), X(31), Y(36)); c.lineTo(X(9), Y(36)); c.quadraticCurveTo(X(3), Y(20), X(9), Y(4)); c.closePath(); c.fill();
    c.fillStyle = '#b9824a'; c.beginPath(); c.moveTo(X(11), Y(5)); c.lineTo(X(17), Y(5)); c.quadraticCurveTo(X(15), Y(20), X(17), Y(35)); c.lineTo(X(11), Y(35)); c.quadraticCurveTo(X(7), Y(20), X(11), Y(5)); c.closePath(); c.fill();
    c.strokeStyle = '#5a3618'; c.lineWidth = 1 * q; for (const v of [20, 26]) { c.beginPath(); c.moveTo(X(v), Y(4)); c.quadraticCurveTo(X(v + (v - 20) * .25 + 1), Y(20), X(v), Y(36)); c.stroke(); }
    c.fillStyle = '#3a4046'; for (const v of [8, 28]) { c.fillRect(X(v < 20 ? 7.2 : 7.2), Y(v), 25.6 * q, 3.4 * q); } c.fillStyle = '#aeb6bd'; for (const v of [8, 28]) c.fillRect(X(7.2), Y(v), 25.6 * q, 1 * q);
  }
  function card(k, x, y, z, glow) {
    if (k.joker) return joker(x, y, z, glow); if (k.barrel) return barrelPic(x, y, z);
    const q = z / C;
    c.fillStyle = '#00000050'; box(x + 1.5 * q, y + 2.5 * q, z - 3 * q, z - 3 * q, 5 * q); c.fill();
    c.fillStyle = glow ? '#fff3b0' : '#fbf5e6'; box(x + 1.5 * q, y + 1 * q, z - 3 * q, z - 3 * q, 5 * q); c.fill();
    c.strokeStyle = glow ? '#f2a51e' : '#b9a984'; c.lineWidth = (glow ? 2.5 : 1) * q; c.stroke();
    c.fillStyle = k.s === 1 || k.s === 2 ? RED : BLACK; const t = RANK(k.r);
    c.font = `800 ${(t.length > 1 ? 19 : 22) * q}px Inter, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(t, x + (t.length > 1 ? 13 : 12) * q, y + 14 * q); suit(k.s, x + 27 * q, y + 27 * q, 17 * q);
  }
  function stone(x, y, i) {
    c.fillStyle = '#3d4a50'; box(x + .5, y + .5, C - 1, C - 1, 6); c.fill(); c.fillStyle = '#6b7a80'; box(x + 1.5, y + 1.5, C - 4, C - 5, 6); c.fill();
    c.fillStyle = '#6f9a4e'; c.fillRect(x + 5, y + 2.5, C - 14 - (i % 3) * 4, 2.5); c.fillStyle = '#a9c9d2'; c.fillRect(x + (i % 2 ? 22 : 8), y + 8, 9, 1.5); c.strokeStyle = '#3d4a50'; c.lineWidth = 1.5; c.beginPath();
    if (i % 2) { c.moveTo(x + 9, y + 12); c.lineTo(x + 16, y + 19); c.lineTo(x + 14, y + 27); } else { c.moveTo(x + 29, y + 10); c.lineTo(x + 23, y + 17); c.lineTo(x + 28, y + 26); } c.stroke();
  }
  function text(t, x, y, size, color, align, max) { c.font = `800 ${size}px Inter, system-ui, sans-serif`; c.textAlign = align || 'center'; c.textBaseline = 'middle'; c.lineWidth = size / 4; c.lineJoin = 'round'; c.strokeStyle = '#04161cdd'; c.strokeText(t, x, y, max); c.fillStyle = color; c.fillText(t, x, y, max); }
  // what a row already holds, for the little tag beside it
  function holds(row) {
    const all = row.filter(Boolean); if (all.length < 2 || row.stone) return null;
    const k = all.filter(x => !x.joker), wild = all.length - k.length;
    const n = {}; k.forEach(x => n[x.r] = (n[x.r] || 0) + 1); const m = Object.values(n).sort((a, b) => b - a); m[0] = (m[0] || 0) + wild; // a Joker joins the most there is
    if (m[0] > 3) return ['4 KIND', 1]; if (m[0] === 3) return [m[1] > 1 ? 'FULL' : '3 KIND', 1]; if (m[0] === 2) return [m[1] === 2 ? '2 PAIR' : 'PAIR', 1];
    if (all.length < 4) return null; if (k.every(x => x.s === k[0].s)) return ['FLUSH?', 2];
    for (let r = 2; r < 15; r++) if (G.ORDER.indexOf(G.hand(all.concat([{ r, s: (k[0].s + 1) % 4 }]))) === G.ORDER.indexOf('straight')) return ['STRAIGHT?', 2]; // one card short
    return ['NO PAIR', 0];
  }

  // the falls: five sheets of water coming down, white streaks running through them, foam at the lip and mist in the pool
  const STREAKS = []; for (let i = 0; i < 46; i++) STREAKS.push({ x: (i * 37 % 97) / 97 * W * C, len: 14 + (i * 53 % 34), v: 70 + (i * 29 % 80), o: (i * 71 % 100) / 100, w: i % 5 ? 1 : 2, a: .16 + (i % 4) * .07 });
  function falls_(now) {
    const t = calm ? 3 : now / 1000, x0 = BX, y0 = BY, w = W * C, h = H * C;
    c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
    const g = c.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, '#2f93a8'); g.addColorStop(.5, '#1c6f86'); g.addColorStop(1, '#124e66'); c.fillStyle = g; c.fillRect(x0, y0, w, h);
    for (let x = 1; x < W; x += 2) { c.fillStyle = '#00000021'; c.fillRect(x0 + x * C, y0, C, h); }
    c.fillStyle = '#ffffff';
    for (const k of STREAKS) { const y = y0 - k.len + ((k.o * (h + k.len) + t * k.v) % (h + k.len)); c.globalAlpha = k.a; c.fillRect(x0 + k.x, y, k.w, k.len); }
    // foam where the river goes over the lip
    c.globalAlpha = .8; c.beginPath(); c.moveTo(x0, y0); for (let x = 0; x <= w; x += 8) c.lineTo(x0 + x, y0 + 4 + Math.sin(x / 9 + t * 3) * 1.6 + Math.sin(x / 23 - t * 2) * 1.2); c.lineTo(x0 + w, y0); c.closePath(); c.fill();
    // mist rising off the pool
    const m = c.createLinearGradient(0, y0 + h - 64, 0, y0 + h); m.addColorStop(0, '#ffffff00'); m.addColorStop(1, '#ffffff70'); c.globalAlpha = 1; c.fillStyle = m; c.fillRect(x0, y0 + h - 64, w, 64);
    c.fillStyle = '#ffffff'; for (let i = 0; i < 9; i++) { c.globalAlpha = .10 + .05 * Math.sin(t * 1.3 + i * 2); c.beginPath(); c.arc(x0 + (i + .5) * w / 9 + Math.sin(t * .7 + i) * 5, y0 + h - 4 + Math.sin(t + i * 1.7) * 3, 13 + (i % 3) * 4, 0, 7); c.fill(); }
    c.restore(); c.globalAlpha = 1;
  }

  function draw(now) {
    c.setTransform(scale, 0, 0, scale, 0, 0); c.clearRect(0, 0, VW, VH);
    if (shake > 0 && !calm) c.translate(Math.sin(now / 18) * shake * 4, Math.cos(now / 23) * shake * 3);
    c.fillStyle = '#0c1c22'; c.fillRect(-9, -9, VW + 18, VH + 18);
    falls_(now);
    const grid = hold ? hold.before : s.grid, moving = {}; if (!hold) for (const f of falls) moving[f.x + ',' + f.y] = f;
    const f = hold ? hold.t / hold.life : 0;
    for (let y = 0; y < H; y++) {
      const row = grid[y], win = hold && hold.rows.find(r => r.y === y && r.hand !== 'high'), newStone = hold && hold.rows.find(r => r.y === y && r.hand === 'high'), gone = hold && hold.smashed.includes(y);
      for (let x = 0; x < W; x++) {
        const k = row[x]; if (!k || moving[x + ',' + y]) continue; const px = BX + x * C, py = BY + y * C;
        if (win) { c.globalAlpha = f > .75 ? Math.max(0, 1 - (f - .75) * 4) : 1; card(k, px, py, C, true); c.globalAlpha = 1; }
        else if (newStone) { card(k, px, py, C); if (f * 7 > x + 1) stone(px, py, x + y); }
        else if (gone) { if (f < .45) stone(px + (calm ? 0 : Math.sin(now / 15 + x) * 1.5), py, x + y); }
        else if (row.stone) stone(px, py, x + y); else card(k, px, py, C);
      }
      const tag = !hold && mode !== 'start' && y > 2 && holds(row); if (tag) text(tag[0], SX, BY + y * C + C / 2, 11, ['#ff8a8d', '#ffd23f', '#8fd0ff'][tag[1]], 'left', VW - SX - 2);
    }
    for (const q of falls) if (!hold) { const e = Math.min(1, q.t / .12); card(q.card, BX + q.x * C, BY + (q.from + (q.y - q.from) * e * e) * C, C); }
    if (s.piece && !hold && (mode === 'play' || mode === 'pause')) {
      const cs = G.cells(s.piece);
      for (const l of G.landing(s)) if (l.y >= 0 && l.y !== l.from) { c.globalAlpha = .3; card(l.card, BX + l.x * C, BY + l.y * C, C); c.globalAlpha = 1; c.strokeStyle = '#ffd23f'; c.lineWidth = 1.5; c.setLineDash([4, 3]); box(BX + l.x * C + 2, BY + l.y * C + 2, C - 4, C - 4, 5); c.stroke(); c.setLineDash([]); }
      c.save(); c.beginPath(); c.rect(BX, BY, W * C, H * C); c.clip(); for (const k of cs) card(k.card, BX + k.x * C, BY + k.y * C, C); c.restore();
    }
    // the strip: what comes next
    if (mode !== 'start') {
      c.fillStyle = '#061419'; box(SX - 2, BY, VW - SX - 2, 98, 6); c.fill(); text('NEXT', SX + (VW - SX) / 2 - 3, BY + 11, 10, '#9fdbe6');
      const sh = G.SHAPES[s.next.kind][0], z = s.next.kind === 'bar' ? 18 : 25, w = Math.max(...sh.map(q => q[0])) + 1, h = Math.max(...sh.map(q => q[1])) + 1, x0 = SX - 2 + (VW - SX - 2 - w * z) / 2, y0 = BY + 20 + (74 - h * z) / 2;
      sh.forEach(([x, y], i) => card(s.next.cards[i], x0 + x * z, y0 + y * z, z));
    }
    for (const b of bits) { c.globalAlpha = Math.min(1, b.life * 2); c.fillStyle = b.color; c.fillRect(b.x, b.y, b.z, b.z); } c.globalAlpha = 1;
    if (hold) hold.rows.forEach(r => { const y = BY + r.y * C + C / 2, nice = r.hand !== 'high'; const pop = calm ? 1 : Math.min(1, .6 + f * 4); text((nice ? G.HANDS[r.hand][0] + '!' : 'Nothing').toUpperCase(), BX + W * C / 2, y - 6, (nice ? 21 : 17) * pop, nice ? '#ffd23f' : '#d5dae6', 'center', W * C - 8); if (nice) text('+' + r.points, BX + W * C / 2, y + 13, 14, '#fff'); });
    if (banner) { c.globalAlpha = Math.min(1, (banner.life - banner.t) * 3); text(banner.text, BX + W * C / 2, 150, 24, '#8fd0ff', 'center', W * C - 8); text(banner.sub, BX + W * C / 2, 174, 12, '#fff', 'center', W * C - 8); c.globalAlpha = 1; }
  }

  // ---------- what happened ----------
  function crumble(y) { if (!calm) for (let i = 0; i < 22; i++) bits.push({ x: BX + Math.random() * W * C, y: BY + (y + Math.random()) * C, vx: (Math.random() - .5) * 160, vy: -60 - Math.random() * 120, z: 3 + Math.random() * 5, life: .5 + Math.random() * .5, color: ['#8a999e', '#6b7a80', '#3d4a50'][i % 3] }); }
  function knock(k) { if (!calm) for (let i = 0; i < 16; i++) bits.push({ x: BX + (k.x + Math.random()) * C, y: BY + (k.y + Math.random()) * C, vx: (Math.random() - .5) * 220, vy: -80 - Math.random() * 160, z: 3 + Math.random() * 4, life: .4 + Math.random() * .4, color: ['#fbf5e6', '#b9824a', '#8a5a2b'][i % 3] }); }
  function spray(y) { if (!calm) for (let i = 0; i < 26; i++) bits.push({ x: BX + Math.random() * W * C, y: BY + (y + .3 + Math.random() * .6) * C, vx: (Math.random() - .5) * 190, vy: -90 - Math.random() * 150, z: 2 + Math.random() * 3, life: .4 + Math.random() * .5, color: ['#ffffff', '#c9f1fa', '#8fdcec'][i % 3] }); }
  function handle(e) {
    if (e.type === 'move') sfx('move'); else if (e.type === 'turn') sfx('turn');
    else if (e.type === 'barrel') { sfx('land'); if (e.knocked) { sfx('stone'); knock(e.knocked); } }
    else if (e.type === 'land') { falls = e.cards.filter(q => q.from !== q.y).map(q => Object.assign({ t: 0 }, q)); sfx('land'); }
    else if (e.type === 'rows') {
      const big = e.rows.some(r => G.HANDS[r.hand][2] > 1), any = e.rows.some(r => r.hand !== 'high');
      hold = { before: e.before, rows: e.rows, smashed: e.smashed, t: 0, life: big ? 1.15 : any ? .75 : .6, broke: false }; sfx(big ? 'big' : any ? 'win' : 'stone'); e.rows.forEach(r => { if (r.hand !== 'high') spray(r.y); });
    } else if (e.type === 'level') { banner = { text: 'Level ' + e.level, sub: 'New deck, +' + e.points + '. The rocks rise!', t: 0, life: 1.8 }; setTimeout(() => sfx('level'), hold ? 700 : 0); }
    else if (e.type === 'over') over();
  }
  function hud() { const set = (id, v) => { v = String(v); if ($(id).textContent !== v) $(id).textContent = v; }; set('score', s.score); set('level', s.level); set('left', s.left); set('best', Math.max(tryStart ? tryStart.best() : 0, s.score)); }
  function start() {
    s = G.newGame(); falls = []; hold = null; bits = []; banner = null; shake = 0; held.down = false; mode = 'play';
    $('startCard').classList.add('hidden'); $('overCard').classList.add('hidden'); $('pauseCard').classList.add('hidden'); hud(); sfx('level');
  }
  function over() {
    mode = 'over'; overAt = performance.now(); held.down = false; const g = s;
    $('oPoints').textContent = s.score; $('oHands').textContent = s.hands; $('oStone').textContent = s.broken; $('oBest').textContent = s.hands ? G.HANDS[s.best][0] : 'None';
    setTimeout(() => sfx('over'), 200); setTimeout(() => { if (mode === 'over' && s === g) $('overCard').classList.remove('hidden'); }, 1300);
    hud(); tryStart.over(s.score);
  }
  function pause(on) { if (on && mode === 'play') { mode = 'pause'; held.down = false; $('pauseCard').classList.remove('hidden'); } else if (!on && mode === 'pause') { mode = 'play'; $('pauseCard').classList.add('hidden'); } }

  // ---------- the loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!document.hidden) {
      if (mode === 'play' && !hold) G.step(s, dt, held);
      for (const e of s.events.splice(0)) handle(e);
      if (mode !== 'pause') {
        if (hold) { hold.t += dt; if (!hold.broke && hold.t > hold.life * .45) { hold.broke = true; hold.smashed.forEach(crumble); if (hold.smashed.length) { shake = 1; sfx('smash'); } } if (hold.t >= hold.life) { hold = null; falls = []; } }
        else { falls.forEach(q => q.t += dt); falls = falls.filter(q => q.t < .12); }
        bits.forEach(b => { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 500 * dt; b.life -= dt; }); bits = bits.filter(b => b.life > 0);
        if (banner && !hold) { banner.t += dt; if (banner.t >= banner.life) banner = null; } shake = Math.max(0, shake - dt * 3);
      }
      if (mode === 'play') hud(); draw(now);
    }
    requestAnimationFrame(frame);
  }

  // ---------- keys, buttons and swipes ----------
  const can = () => mode === 'play' && !hold;
  const act = { left: () => can() && G.move(s, -1), right: () => can() && G.move(s, 1), turn: () => can() && G.turn(s, 1), drop: () => { if (can()) G.drop(s); } };
  const KEYS = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'turn', w: 'turn', x: 'turn', ArrowDown: 'down', s: 'down', ' ': 'drop', Enter: 'drop', p: 'pause', Escape: 'pause' };
  window.addEventListener('keydown', e => {
    const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (!k || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest && e.target.closest('button, a') && k === 'drop' && mode !== 'play') return; // a focused button gets its own Enter
    e.preventDefault();
    if (mode === 'start' || mode === 'over') { if (k === 'drop' && !e.repeat && (mode === 'start' || performance.now() - overAt > 2400)) tryStart(); return; }
    if (k === 'pause') { if (!e.repeat) pause(mode === 'play'); return; }
    if (mode === 'pause') { if (k === 'drop' && !e.repeat) pause(false); return; }
    if (k === 'down') held.down = true; else if (k === 'left' || k === 'right' || !e.repeat) act[k]();
  });
  window.addEventListener('keyup', e => { if (KEYS[e.key] === 'down' || e.key === 'S') held.down = false; });
  function button(id, what, again) {
    const b = $(id); let tm = 0; const up = () => { clearTimeout(tm); b.classList.remove('on'); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { } up(); b.classList.add('on'); act[what](); if (again) { const rep = () => { act[what](); tm = setTimeout(rep, 75); }; tm = setTimeout(rep, 230); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    b.addEventListener('click', e => { if (e.detail === 0) act[what](); }); // from a keyboard or a screen reader
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  button('left-key', 'left', true); button('right-key', 'right', true); button('turn', 'turn'); button('drop', 'drop');
  // on the table: slide to move, tap to turn, flick down to drop
  let sw = null;
  cv.addEventListener('pointerdown', e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } sw = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: performance.now(), slid: false, id: s.decks * 99 + s.left }; });
  cv.addEventListener('pointermove', e => { if (!sw) return; const z = cv.getBoundingClientRect().width / VW * C * .8; if (Math.abs(e.clientY - sw.y0) > Math.abs(e.clientX - sw.x0) * 1.3 && !sw.slid) return; while (Math.abs(e.clientX - sw.x) >= z) { const d = e.clientX > sw.x ? 1 : -1; act[d > 0 ? 'right' : 'left'](); sw.x += d * z; sw.slid = true; } });
  cv.addEventListener('pointerup', e => { if (!sw) return; const q = sw; sw = null; const dx = e.clientX - q.x0, dy = e.clientY - q.y0; if (q.slid) return; if (dy > 34 && dy > Math.abs(dx) * 1.2) act.drop(); else if (Math.abs(dx) < 14 && Math.abs(dy) < 14 && performance.now() - q.at < 500) act.turn(); });
  cv.addEventListener('pointercancel', () => { sw = null; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); }); window.addEventListener('blur', () => { held.down = false; });
  $('resume').addEventListener('click', () => pause(false));

  // ---------- little sounds, made on the spot ----------
  let ac = null, soundOn = true; try { soundOn = localStorage.getItem('arcade-fullhouse-sound') !== 'off'; } catch (e) { }
  function tone(type, f1, f2, dur, vol, delay) { const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02); }
  function noise(dur, vol, cut) { const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const q = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); q.buffer = b; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = vol; q.connect(f).connect(g).connect(ac.destination); q.start(); }
  function sfx(k) {
    if (!soundOn) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      if (k === 'move') tone('square', 420, 400, .03, .025); else if (k === 'turn') tone('square', 560, 700, .05, .03);
      else if (k === 'land') noise(.07, .25, 2200); else if (k === 'stone') { tone('sine', 120, 55, .3, .35); noise(.25, .2, 400); }
      else if (k === 'win') { noise(.35, .16, 3200); [659, 784, 988].forEach((f, i) => tone('triangle', f, f, .14, .15, i * .07)); } else if (k === 'big') { noise(.6, .2, 3600); [523, 659, 784, 1047, 1319].forEach((f, i) => tone('square', f, f, .16, .07, i * .08)); }
      else if (k === 'smash') { tone('sine', 80, 30, .5, .5); noise(.45, .4, 900); } else if (k === 'level') [392, 523, 659].forEach((f, i) => tone('triangle', f, f, .12, .14, i * .09)); else if (k === 'over') tone('sawtooth', 300, 60, .9, .12);
    } catch (e) { }
  }
  function soundUi() { const b = $('sound'); b.setAttribute('aria-pressed', soundOn); b.setAttribute('aria-label', soundOn ? 'Sound is on' : 'Sound is off'); b.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor"/><path d="' + (soundOn ? 'M13 7a4.5 4.5 0 010 6M15 4.5a8 8 0 010 11' : 'M13 7.5l5 5M18 7.5l-5 5') + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'; }
  $('sound').addEventListener('click', () => { soundOn = !soundOn; try { localStorage.setItem('arcade-fullhouse-sound', soundOn ? 'on' : 'off'); } catch (e) { } soundUi(); sfx('turn'); });

  const tryStart = window.ARCADE.cabinet('fullhouse', start);
  window.FULL_HOUSE_SCREEN = { state: () => s, mode: () => mode, drop: act.drop }; // for the tests
  soundUi(); hud(); requestAnimationFrame(frame);
})();
