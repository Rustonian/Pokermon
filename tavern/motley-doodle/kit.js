// Motley Doodle: small shared pieces for the screens (making elements, waiting, sounds, dice and drawings).
// Address extras for testing: ?auto=1 plays your side too, ?fast=20 runs 20 times faster, ?seed=5 repeats a match,
// ?at=20 starts you on space 20, ?players=2 sets how many people share the device, ?dice=6 gives everyone 6 dice every turn.
(function () {
  const L = window.MOTLEY_DOODLE, q = new URLSearchParams(location.search);
  const AUTO = q.has('auto'), FAST = Number(q.get('fast')) || 1;
  const ART = window.DOODLE_ART || '../../emoji/';
  const K = { q, AUTO, FAST, pace: 1, soundOn: true };
  K.art = code => ART + code + '.webp';
  K.img = (code, cls) => { const i = new Image(); i.src = K.art(code); i.alt = ''; if (cls) i.className = cls; return i; };
  // el('div.card.r', { onclick }, child, 'text', ...)
  K.el = (sel, props, ...kids) => {
    const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div');
    if (cls.length) e.className = cls.join(' ');
    if (tag === 'button') e.type = 'button';
    for (const k in props || {}) { if (k === 'c') e.style.setProperty('--c', props.c); else if (k === 'aria') e.setAttribute('aria-label', props.aria); else e[k] = props[k]; }
    e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
    return e;
  };
  // every pause in the game goes through here. PACES: how long a pause lasts next to the numbers in the code
  K.PACES = [['Normal', 1.7], ['Fast', 1], ['Slow', 2.6]];
  K.pause = () => K.PACES[K.pace - 1][1] / FAST;
  K.wait = ms => new Promise(r => setTimeout(r, ms * K.pause()));
  K.pic = code => { const i = new Image(); i.src = K.art(code); return i; };
  // shows something to choose from and resolves with the choice. make(done) builds it; auto() is what ?auto=1 picks
  K.ask = (make, auto) => new Promise(r => { let over = false; const done = v => { if (!over) { over = true; K.beep(520, .05); r(v); } }; make(done); if (AUTO) setTimeout(() => done(auto()), 30 / FAST); });

  let ac = null;
  K.beep = (f, d = .1, type = 'triangle', v = .12, to) => {
    if (!K.soundOn || AUTO) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
    } catch (e) { /* no sound here */ }
  };
  K.thud = (f, v, d = .08) => K.beep(f, d, 'triangle', v, Math.max(40, f * .55));
  K.tune = good => (good ? [523, 659, 784, 1047] : [392, 330, 262]).forEach((f, i) => setTimeout(() => K.beep(f, .18), i * 110));

  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  K.die = (n, cls) => K.el('div.die' + (cls || ''), { aria: 'Dice showing ' + n }, [...Array(9)].map((_, i) => K.el('i' + (PIPS[n].includes(i) ? '.on' : ''))));
  const el = K.el;
  K.set = (e, ...kids) => { e.replaceChildren(...kids.flat().filter(Boolean)); return e; };
  // tells the 3D table which part of the screen is free: everything between the bottom of one element and the top of another
  K.free = (top, bottom) => { const TB = window.DOODLE_TABLE; if (TB) TB.margin = { top, bottom: innerHeight - bottom }; };

  // ---------- drawings ---------- a drawing is a list of strokes, each a flat list of numbers: x, y, x, y... from 0 to
  // 1000 on a square sheet. That is all that has to be saved or sent for somebody else to see it
  K.ink = (cv, strokes, upTo = 1) => {
    const g = cv.getContext('2d'), k = cv.width / 1000; let left = Math.ceil(strokes.reduce((n, s) => n + s.length / 2, 0) * upTo);
    g.clearRect(0, 0, cv.width, cv.height); g.strokeStyle = g.fillStyle = '#2b1810'; g.lineWidth = 17 * k; g.lineCap = g.lineJoin = 'round';
    for (const s of strokes) {
      if (left <= 0) break; const n = Math.min(left, s.length / 2); left -= n; g.beginPath();
      if (n < 2) { g.arc(s[0] * k, s[1] * k, 9 * k, 0, 7); g.fill(); continue; }
      g.moveTo(s[0] * k, s[1] * k); for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(s[i * 2] * k, s[i * 2 + 1] * k, (s[i * 2] + s[i * 2 + 2]) / 2 * k, (s[i * 2 + 1] + s[i * 2 + 3]) / 2 * k); g.lineTo(s[n * 2 - 2] * k, s[n * 2 - 1] * k); g.stroke();
    }
  };
  // a sheet of paper with a drawing on it
  K.sheet = (strokes, cls) => { const cv = el('canvas'); cv.width = cv.height = 720; K.ink(cv, strokes || []); const s = el('div.sheet' + (cls || ''), null, cv); s.cv = cv; return s; };
  // draws it again, stroke by stroke
  K.replay = (cv, strokes, secs) => new Promise(r => { const t0 = performance.now(), d = secs * 1000 * Math.min(1, K.pause()); const step = () => { const t = Math.min(1, (performance.now() - t0) / d); K.ink(cv, strokes, t); t < 1 && cv.isConnected ? requestAnimationFrame(step) : r(); }; step(); });
  // how much ink is on the paper, in sheet widths
  K.length = strokes => strokes.reduce((n, s) => { for (let i = 2; i < s.length; i += 2) n += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); return n; }, 0) / 1000;
  // turns one of the ready made drawings in doodles.js into strokes, with a shaky tavern hand
  K.fromArt = (name, rnd) => {
    const NS = 'http://www.w3.org/2000/svg', turn = (rnd() - .5) * .16, size = 8.2 + rnd() * .9, ox = (rnd() - .5) * 50, oy = (rnd() - .5) * 50;
    return window.DOODLE_ART_LIST.D[name].map(d => {
      const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); const len = p.getTotalLength(), n = Math.max(2, Math.ceil(len / 2.6)), out = [], a = rnd() * 9, b = rnd() * 9, dx = (rnd() - .5) * 14, dy = (rnd() - .5) * 14;
      for (let i = 0; i <= n; i++) { const q = p.getPointAtLength(len * i / n), x = (q.x - 50) * size, y = (q.y - 50) * size, w = i * .55; out.push(Math.round(500 + ox + dx + x * Math.cos(turn) - y * Math.sin(turn) + Math.sin(w + a) * 5 + Math.sin(w * .37 + b) * 7), Math.round(500 + oy + dy + x * Math.sin(turn) + y * Math.cos(turn) + Math.cos(w * .9 + b) * 5 + Math.sin(w * .31 + a) * 7)); }
      return out;
    });
  };
  window.DOODLE_KIT = K;
})();
