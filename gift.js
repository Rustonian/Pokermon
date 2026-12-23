// The Christmas gift (Dec 25, 2026): a wrapped box you hold to unwrap, and what flies out of it.
// This file only knows how to show a gift. What is in it, who gets it and when are in app.js (showDeckGift, showTrophyGift).
//
// MOTLEY_GIFT.show({ title, sub, cards, won, text, buttons, play, onOpen, onLater })
//   cards    HTML of the cards that fan out, left to right (5 looks best), or
//   prize    HTML of one big thing that rises out of the box instead
//   look     '' for red paper around a spaceship crate, 'pine' for green paper around a warm wooden one
//   won/text the heading and the line under the cards once it is open
//   buttons  [[label, class, fn]]; each one closes the gift, then runs fn
//   play     plays one of the game's sounds by name (sound.js)
//   onOpen   called once, at the moment it bursts open; onLater when it is put away still wrapped
// Letting go part way keeps the last layer that came off, so nobody has to start over.
(function () {
  'use strict';
  const HOLD = 2600, SLIP = 1400;       // ms to unwrap it all, and to slip back from full to nothing when let go
  const KEEP = [0.34, 0.68];            // bow and ribbon off, half the paper off: progress never slips below these again
  // the layers, in the order they come off: [class, at what progress]
  const LAYERS = [['bow', 0.2], ['rv', 0.3], ['rh', 0.34], ['p1', 0.46], ['p2', 0.58], ['p3', 0.68], ['p4', 0.78], ['p5', 0.87], ['p6', 0.94]];
  const LOOKS = { '': { paper: ['#d3303a', '#96101d'], crate: ['#3b347e', '#171436'], edge: '#7f74e8', glow: '#8ff5ff' },
    pine: { paper: ['#2c8a56', '#0f4a2c'], crate: ['#8a5a2f', '#4a2c14'], edge: '#d79a5a', glow: '#ffd97a' } };
  const boxSvg = L => `<svg viewBox="0 0 240 250" aria-hidden="true">
    <defs>
      <linearGradient id="gwPaper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${L.paper[0]}"/><stop offset="1" stop-color="${L.paper[1]}"/></linearGradient>
      <linearGradient id="gwGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#d79a2b"/></linearGradient>
      <linearGradient id="gwHull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.crate[0]}"/><stop offset="1" stop-color="${L.crate[1]}"/></linearGradient>
      <pattern id="gwDots" width="38" height="38" patternUnits="userSpaceOnUse"><g fill="#ffd97a" font-size="13" font-family="serif" opacity=".6"><text x="3" y="14">♦</text><text x="22" y="14">♣</text><text x="3" y="33">♠</text><text x="22" y="33">♥</text></g></pattern>
    </defs>
    <ellipse cx="120" cy="234" rx="96" ry="10" fill="#0006"/>
    <g class="gw-body">
      <rect x="32" y="104" width="176" height="126" rx="8" fill="url(#gwHull)" stroke="${L.edge}" stroke-width="2"/>
      <path class="gw-seam" d="M32 146H208M32 190H208M86 104V230M154 104V230" fill="none" stroke="${L.glow}" stroke-width="3"/>
      <circle class="gw-seam" cx="120" cy="168" r="17" fill="none" stroke="${L.glow}" stroke-width="4"/>
    </g>
    <g class="gw-lid">
      <rect x="22" y="74" width="196" height="36" rx="8" fill="url(#gwHull)" stroke="${L.edge}" stroke-width="2"/>
      <path class="gw-seam" d="M40 92H200" stroke="${L.glow}" stroke-width="3"/>
    </g>
    ${[['p1', '30,102 124,102 112,122 126,140 108,158 118,170 30,170'], ['p2', '210,102 122,102 110,122 124,140 106,158 116,170 210,170'],
      ['p3', '30,168 120,168 132,186 114,204 128,218 120,232 30,232'], ['p4', '210,168 118,168 130,186 112,204 126,218 118,232 210,232'],
      ['p5', '20,72 126,72 114,84 126,96 116,112 20,112'], ['p6', '220,72 124,72 112,84 124,96 114,112 220,112']]
      .map(([k, pts]) => `<g class="gw-l ${k}"><polygon points="${pts}" fill="url(#gwPaper)"/><polygon points="${pts}" fill="url(#gwDots)"/></g>`).join('')}
    <g class="gw-l rh"><rect x="28" y="156" width="184" height="24" fill="url(#gwGold)"/></g>
    <g class="gw-l rv"><rect x="108" y="71" width="24" height="162" fill="url(#gwGold)"/></g>
    <g class="gw-l bow" stroke="#a8701a" stroke-width="2">
      <path d="M116 66 88 102 104 100 110 112 126 72Z" fill="url(#gwGold)"/><path d="M124 66 152 102 136 100 130 112 114 72Z" fill="url(#gwGold)"/>
      <path d="M118 64C96 20 44 22 50 48 54 70 94 72 118 66Z" fill="url(#gwGold)"/><path d="M122 64C144 20 196 22 190 48 186 70 146 72 122 66Z" fill="url(#gwGold)"/>
      <rect x="106" y="50" width="28" height="26" rx="8" fill="url(#gwGold)"/>
    </g></svg>`;

  let el = null;
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function shut() { if (el) { el.remove(); el = null; document.documentElement.classList.remove('gifting'); } }

  function show(o) {
    shut();
    const play = o.play || function () { };
    let p = 0, floor = 0, held = false, done = false, last = 0, beat = 0, off = 0;
    el = document.createElement('div');
    const me = el;
    el.className = 'gw' + (o.look ? ' ' + o.look : ''); el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', o.title);
    el.innerHTML = `<div class="gw-fx" aria-hidden="true"><div class="gw-sky"></div><div class="gw-rays"></div><div class="gw-bits"></div></div>
      <button type="button" class="gw-x">Open it later</button>
      <div class="gw-head"><h2>${o.title}</h2><p>${o.sub}</p></div>
      <button type="button" class="gw-box" aria-label="Hold to unwrap">${boxSvg(LOOKS[o.look || ''])}</button>
      <div class="gw-hint"><span>Hold to unwrap</span><div class="gw-bar"><i></i></div></div>
      <div class="gw-out">${o.prize ? `<div class="gw-prize" aria-hidden="true">${o.prize}</div>` : `<div class="gw-cards" aria-hidden="true">${o.cards.map((c, i) => `<div class="gw-c" style="--i:${i - (o.cards.length - 1) / 2};--n:${i}">${c}</div>`).join('')}</div>`}
        <h2 tabindex="-1">${o.won}</h2><p>${o.text}</p>${o.buttons.map((b, i) => `<button type="button" class="btn ${b[1]}" data-b="${i}">${b[0]}</button>`).join('')}</div>`;
    document.body.appendChild(el); document.documentElement.classList.add('gifting');
    const box = el.querySelector('.gw-box'), svg = box.querySelector('svg'), hint = el.querySelector('.gw-hint span');

    function layers() {
      while (off < LAYERS.length && p >= LAYERS[off][1]) {
        me.querySelector('.gw-l.' + LAYERS[off][0]).classList.add('off'); off++;
        play(off <= 3 ? 'whoosh' : 'slide'); if (navigator.vibrate) navigator.vibrate(18);
      }
      for (const k of KEEP) if (p >= k) floor = Math.max(floor, k);
    }
    function frame(now) {
      if (el !== me || done) return;
      const dt = Math.min(60, now - (last || now)); last = now;
      if (held) p = Math.min(1, p + dt / HOLD); else p = Math.max(floor, p - dt / SLIP);
      layers();
      me.style.setProperty('--p', p.toFixed(3));
      if (held && !calm()) { const a = 1 + p * 6; svg.style.transform = `translate(${((Math.random() - .5) * a).toFixed(1)}px,${((Math.random() - .5) * a).toFixed(1)}px) rotate(${((Math.random() - .5) * a * .7).toFixed(2)}deg) scale(${(1 + p * .08).toFixed(3)})`; }
      else svg.style.transform = '';
      if (held && now - beat > 230 - p * 130) { beat = now; play('place', { pitch: .8 + p * .7 }); }
      if (p >= 1) return burst();
      if (held || p > floor) requestAnimationFrame(frame); else last = 0;
    }
    function hold() { if (done || held) return; held = true; last = 0; me.classList.add('held'); hint.textContent = 'Keep holding…'; requestAnimationFrame(frame); }
    function drop() { if (done || !held) return; held = false; me.classList.remove('held'); hint.textContent = p >= KEEP[0] ? 'Almost! Hold to finish' : 'Hold to unwrap'; }
    function burst() {
      done = true; held = false; svg.style.transform = '';
      me.classList.remove('held'); me.classList.add('open');
      play('win'); play('dazzle', { delay: .15 }); if (navigator.vibrate) navigator.vibrate([40, 40, 90]);
      if (!calm()) { const S = ['♦', '♣', '♠', '♥', '★', '✦'], C = ['#8ff5ff', '#ffd97a', '#ff7ad9', '#a99bff', '#fff'];
        me.querySelector('.gw-bits').innerHTML = Array.from({ length: 36 }, (_, i) => { const a = i / 36 * 6.283 + Math.random() * .3, r = 130 + Math.random() * 230;
          return `<i style="--x:${(Math.cos(a) * r).toFixed(0)}px;--y:${(Math.sin(a) * r - 40).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;color:${C[i % C.length]};font-size:${(12 + Math.random() * 18).toFixed(0)}px">${S[i % S.length]}</i>`; }).join(''); }
      if (o.onOpen) o.onOpen();
      setTimeout(() => { if (el === me) me.querySelector('.gw-out h2').focus({ preventScroll: true }); }, 900);
    }
    box.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch (x) { } hold(); });
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(k => box.addEventListener(k, drop));
    el.addEventListener('keydown', e => { if (done || (e.target !== el && e.target !== box)) return; if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) hold(); } });
    el.addEventListener('keyup', e => { if (held && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); drop(); } });
    el.addEventListener('contextmenu', e => e.preventDefault()); // a long press must not open the phone's own menu
    const later = () => { if (done) return; shut(); if (o.onLater) o.onLater(); };
    el.querySelector('.gw-x').addEventListener('click', later);
    el.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!done) later(); }
      else if (e.key === 'Tab') { const f = [...me.querySelectorAll(done ? '.gw-out button' : '.gw-x, .gw-box')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1) + (i < 0 && e.shiftKey ? 1 : 0)) % f.length].focus(); } });
    el.querySelectorAll('[data-b]').forEach(b => b.addEventListener('click', () => { if (!done) return; shut(); const f = o.buttons[+b.dataset.b][2]; if (f) f(); }));
    el.focus({ preventScroll: true });
  }
  window.MOTLEY_GIFT = { show, shut, isOpen: () => !!el };
})();
