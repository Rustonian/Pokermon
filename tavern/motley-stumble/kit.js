// Motley Stumble: small shared pieces for the screens (making elements, waiting, sounds, cards and dice).
// Address extras for testing: ?auto=1 plays your side too, ?fast=20 runs 20 times faster, ?seed=5 repeats a match,
// ?game=dice opens one mini game straight away, ?at=20 starts
// you on space 20 with ?coins=9 coins.
(function () {
  const L = window.MOTLEY_STUMBLE, q = new URLSearchParams(location.search);
  const AUTO = q.has('auto'), FAST = Number(q.get('fast')) || 1;
  const ART = window.STUMBLE_ART || '../../emoji/';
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

  K.card = (c, cls) => {
    if (!c) return K.el('div.card.back' + (cls || ''));
    if (c.s === 'J') return K.el('div.card' + (cls || ''), { aria: 'Jester' }, K.img('1f0cf'));
    return K.el('div.card' + ('DH'.includes(c.s) ? '.r' : '') + (cls || ''), { aria: L.face(c.r) + ' of ' + L.SUIT[c.s].name }, L.face(c.r), K.el('span', null, L.SUIT[c.s].mark));
  };
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  K.die = (n, cls) => K.el('div.die' + (cls || ''), { aria: 'Dice showing ' + n }, [...Array(9)].map((_, i) => K.el('i' + (PIPS[n].includes(i) ? '.on' : ''))));
  // a stack of chips in a player's color, the count on the top one
  K.stack = (c, n, label) => { const e = el('div.stk', { c, aria: label || n + ' chips' }, [...Array(n)].map((_, k) => { const d = el('i', null, k === n - 1 ? String(n) : ''); d.style.bottom = k * 4 + 'px'; return d; })); e.style.height = 15 + (n - 1) * 4 + 'px'; return e; };
  const el = K.el;
  K.set = (e, ...kids) => { e.replaceChildren(...kids.flat().filter(Boolean)); return e; };
  // tells the 3D table which part of the screen is free: everything between the bottom of one element and the top of another
  K.free = (top, bottom) => { const TB = window.STUMBLE_TABLE; if (TB) TB.margin = { top, bottom: innerHeight - bottom }; };
  // a mini game with real dice: its screen turns see-through and the dice tray shows in the hole
  K.tray = (box, hole, wide) => {
    const TB = window.STUMBLE_TABLE; box.classList.add('see'); document.body.dataset.cover = 'see'; TB.view('tray'); TB.wide = wide;
    const o = new ResizeObserver(() => { if (!hole.isConnected) return o.disconnect(); const r = hole.getBoundingClientRect(); K.free(r.top, r.bottom); }); [hole, hole.parentNode, ...hole.parentNode.children].forEach(e => o.observe(e));
  };
  window.STUMBLE_KIT = K;
})();
