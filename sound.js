// Motley52 sounds. Everything is made with the Web Audio API, so there is nothing to download.
// To use a recorded clip instead of a generated sound, put the file in sounds/ and list it in
// CLIPS below (e.g. deal: ['sounds/deal1.mp3', 'sounds/deal2.mp3']). Use mp3 so iPhones can play it.
(function () {
  const CLIPS = {}; // name -> [file, file, ...]; one is picked at random each time
  const KEY = 'pkm-sound';
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master = null, out = null, noiseBuf = null, muted = false;
  const bufs = {};
  try { muted = localStorage.getItem(KEY) === 'off'; } catch (e) { }

  function init() {
    if (ctx || !AC) return;
    ctx = new AC();
    // a gentle limiter, so sounds that land on top of each other never crackle
    const lim = ctx.createWaveShaper(), curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) { const x = (i - 512) / 512 * 2; curve[i] = Math.tanh(x); }
    lim.curve = curve;
    master = ctx.createGain(); master.gain.value = 0.5; // the curve covers -2..2, so this maps full volume to its middle
    master.connect(lim); lim.connect(ctx.destination);
    out = master;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const k in CLIPS) CLIPS[k].forEach((url, i) => {
      fetch(url).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b, buf => { (bufs[k] = bufs[k] || [])[i] = buf; }, () => { })).catch(() => { });
    });
  }
  // phones only allow sound after a tap, so the first touch anywhere switches it on
  function unlock() { init(); if (ctx && ctx.state === 'suspended') ctx.resume(); }
  ['pointerdown', 'keydown', 'touchend'].forEach(ev => window.addEventListener(ev, unlock, { capture: true, passive: true }));

  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- building blocks ----------
  function env(t, dur, gain, attack) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + (attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out); return g;
  }
  function tone(t, f, dur, o) {
    o = o || {};
    const osc = ctx.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    if (o.wob) { // wobble, for the sickly sounds
      const l = ctx.createOscillator(), lg = ctx.createGain();
      l.frequency.value = o.wob; lg.gain.value = f * (o.wobAmt || 0.04);
      l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dur + 0.05);
    }
    let dest = env(t, dur, o.gain || 0.2, o.attack);
    if (o.lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; fl.connect(dest); dest = fl; }
    osc.connect(dest); osc.start(t); osc.stop(t + dur + 0.05);
  }
  function noise(t, dur, o) {
    o = o || {};
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = o.filter || 'bandpass';
    fl.frequency.setValueAtTime(o.f || 3000, t);
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    fl.Q.value = o.q || 0.8;
    src.connect(fl); fl.connect(env(t, dur, o.gain || 0.2, o.attack));
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  // --- instruments: plucked and bowed strings, wooden bars and blocks, hummed voices (no bells) ---
  function env2(t, dur, gain, attack, release) { // swell in, hold, fade out
    const g = ctx.createGain(), a = attack || 0.06, r = release || 0.15;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a);
    g.gain.setValueAtTime(gain, t + Math.max(a, dur - r)); g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(out); return g;
  }
  const strings = {};
  function pluck(t, f, dur, gain) { // a plucked string (harp, guitar), modelled the classic way: a burst of noise ringing down
    const sr = ctx.sampleRate, key = Math.round(f) + ':' + dur;
    let buf = strings[key];
    if (!buf) {
      const n = Math.max(2, Math.round(sr / f)), ring = new Float32Array(n);
      let prev = 0;
      for (let i = 0; i < n; i++) { prev = 0.5 * prev + 0.5 * (Math.random() * 2 - 1); ring[i] = prev; } // a soft pick, not a sharp one
      buf = strings[key] = ctx.createBuffer(1, Math.floor(sr * dur), sr);
      const d = buf.getChannelData(0);
      for (let i = 0, j = 0; i < d.length; i++) { const k = (j + 1) % n; d[i] = ring[j]; ring[j] = 0.4985 * (ring[j] + ring[k]); j = k; }
    }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.setValueAtTime(gain, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(lp); lp.connect(g); g.connect(out); src.start(t);
  }
  function wood(t, f, dur, gain) { // a wooden bar, like a marimba
    tone(t, f, dur, { gain, attack: 0.003 });
    tone(t, f * 4, Math.min(0.09, dur), { gain: gain * 0.28, attack: 0.002 });
    noise(t, 0.012, { f: 1100, q: 1.5, gain: gain * 0.7, attack: 0.001 });
  }
  function knock(t, f, gain) { // a hollow wood block
    noise(t, 0.07, { f, q: 9, gain: gain * 2.2, attack: 0.001 });
    tone(t, f, 0.06, { gain: gain * 0.6, attack: 0.001 });
  }
  const VOWEL = { oo: [[320, 1], [820, 0.4], [2300, 0.04]], ah: [[700, 1], [1150, 0.6], [2500, 0.12]], mm: [[260, 1], [1000, 0.1]], uh: [[520, 1], [1000, 0.5], [2300, 0.06]] };
  function voice(t, f, dur, o) { // a hummed or sung note: a buzzy source shaped by the mouth's resonances
    o = o || {};
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.value = f * 0.012; // a little vibrato
    l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dur + 0.05);
    const dest = env2(t, dur, o.gain || 0.2, o.attack || 0.09, o.release || 0.2);
    (VOWEL[o.vowel || 'oo']).forEach(([ff, amt]) => {
      const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = ff; b.Q.value = 5;
      const g = ctx.createGain(); g.gain.value = amt; osc.connect(b); b.connect(g); g.connect(dest);
    });
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function bow(t, f, dur, gain, to) { // a bowed string, cello-like
    [1, 1.004].forEach(m => {
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f * m, t);
      if (to) osc.frequency.exponentialRampToValueAtTime(to * m, t + dur);
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = f * 0.008;
      l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dur + 0.05);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(2200, f * 6); lp.Q.value = 0.7;
      osc.connect(lp); lp.connect(env2(t, dur, gain * 0.5, 0.07, 0.18)); osc.start(t); osc.stop(t + dur + 0.05);
    });
  }
  // note pitches
  const N = { C2: 65.41, G2: 98, A2: 110, C3: 130.81, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, G3: 196, A3: 220, Bb3: 233.08, B3: 246.94,
    C4: 261.63, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99 };

  // ---------- the sounds ----------
  const S = {
    // cards
    deal(t, o) { // a card flicked off the deck and landing on the table
      const p = (o && o.pitch) || rnd(0.9, 1.15);
      noise(t, 0.09, { f: 5200 * p, to: 2200 * p, q: 0.7, gain: 0.34, attack: 0.012 });
      noise(t + 0.075, 0.03, { f: 1500 * p, q: 1.2, gain: 0.3, attack: 0.002 });
      tone(t + 0.075, 170 * p, 0.06, { to: 90, gain: 0.16, attack: 0.002 });
    },
    slide(t) { // a card sliding across the felt
      const p = rnd(0.9, 1.1);
      noise(t, 0.2, { f: 1800 * p, to: 4200 * p, q: 0.6, gain: 0.2, attack: 0.05 });
      noise(t + 0.17, 0.03, { f: 1400, q: 1.2, gain: 0.16, attack: 0.002 });
    },
    place(t) { // a card snapped down onto another
      const p = rnd(0.92, 1.1);
      noise(t, 0.035, { filter: 'highpass', f: 2500 * p, gain: 0.34, attack: 0.001 });
      tone(t, 190 * p, 0.08, { to: 80, gain: 0.26, attack: 0.002 });
      noise(t + 0.01, 0.07, { f: 900 * p, q: 1, gain: 0.14 });
    },
    shuffle(t) { // two riffles and a bridge
      for (let r = 0; r < 2; r++) {
        const t0 = t + r * 0.5; let x = 0;
        for (let i = 0; i < 26; i++) { // the cards ticking past each other, speeding up
          x += 0.016 - i * 0.00035 + rnd(0, 0.004);
          noise(t0 + x, 0.014, { f: rnd(2600, 4800), q: 1.5, gain: rnd(0.1, 0.24), attack: 0.001 });
        }
        noise(t0, 0.36, { f: 2400, to: 3600, q: 0.5, gain: 0.07, attack: 0.05 });
      }
      noise(t + 1.02, 0.32, { f: 2200, to: 5200, q: 0.6, gain: 0.2, attack: 0.1 }); // the bridge
      S.place(t + 1.38); // squaring the deck on the table
    },
    // coin
    coin(t, o) {
      const n = Math.max(1, Math.min(3, (o && o.n) || 1));
      for (let i = 0; i < n; i++) {
        const t0 = t + i * 0.07, land = t0 + 1.45 + i * 0.15, p = 1 + i * 0.06;
        [1480, 2330, 3110].forEach((f, k) => tone(t0, f * p, 0.5, { gain: 0.06 / (k + 1), wob: 13, wobAmt: 0.004, attack: 0.002 })); // a short, dull ring
        noise(t0, 0.02, { filter: 'highpass', f: 5000, gain: 0.2, attack: 0.001 });
        tone(land, 1650 * p, 0.14, { gain: 0.09, attack: 0.001 });
        tone(land, 2480 * p, 0.09, { gain: 0.05, attack: 0.001 });
        noise(land, 0.03, { f: 1800, q: 1, gain: 0.22, attack: 0.001 });
        knock(land, 500, 0.12); tone(land + 0.09, 1750 * p, 0.08, { gain: 0.04, attack: 0.001 });
      }
    },
    // the poker table (poker/): a coin dropped on the others, a small heap of them settling, a clock ticking, a hand thrown in
    chip(t, o) { // dull and short, coin on coin: no ringing
      const p = (o && o.pitch) || rnd(0.9, 1.12);
      noise(t, 0.022, { f: 3000 * p, q: 1.4, gain: 0.3, attack: 0.001 });
      tone(t, 1240 * p, 0.07, { gain: 0.09, attack: 0.001 }); tone(t, 1910 * p, 0.045, { gain: 0.05, attack: 0.001 });
      knock(t + 0.004, 420 * p, 0.07);
    },
    heap(t) { for (let i = 0; i < 7; i++) S.chip(t + i * 0.035 + rnd(0, 0.02), { pitch: rnd(0.8, 1.2) }); tone(t, 130, 0.12, { to: 70, gain: 0.2, attack: 0.002 }); },
    tock(t, o) { knock(t, o && o.n % 2 ? 620 : 820, 0.16); },
    fold(t) { noise(t, 0.16, { f: 3000, to: 1200, q: 0.6, gain: 0.2, attack: 0.02 }); S.place(t + 0.13); },
    // battle
    // tomatoes (looks only, see app.js)
    toss(t) { noise(t, 0.24, { f: 700, to: 2600, q: 1.3, gain: 0.22, attack: 0.09 }); },
    splat(t) { // a wet smack, a squelch, then a slow slide down the card
      noise(t, 0.26, { filter: 'lowpass', f: 1400, to: 220, q: 0.7, gain: 0.55, attack: 0.002 });
      tone(t, 170, 0.18, { to: 52, gain: 0.32, attack: 0.002 });
      [0.03, 0.07, 0.11, 0.16].forEach(d => noise(t + d + rnd(0, 0.02), 0.04, { f: rnd(1300, 2600), q: 5, gain: rnd(0.08, 0.15), attack: 0.003 }));
      noise(t + 0.9, 1.2, { f: 420, to: 230, q: 2.2, gain: 0.07, attack: 0.4 });
      tone(t + 1.5, 900, 0.05, { to: 1500, gain: 0.05, attack: 0.003 }); // a drip
    },
    // the Space Bar's homing missiles, in place of the tomatoes
    missile(t) { // ignition, the burn as it flies, and three lock-on beeps
      noise(t, 0.16, { filter: 'lowpass', f: 900, to: 300, gain: 0.3, attack: 0.004 });
      noise(t + 0.04, 1.15, { f: 420, to: 2300, q: 0.9, gain: 0.24, attack: 0.25 });
      tone(t + 0.05, 95, 1.0, { to: 210, gain: 0.12, attack: 0.15 });
      [0.36, 0.62, 0.82].forEach((d, i) => tone(t + d, 1250 + i * 190, 0.06, { gain: 0.07, attack: 0.003 }));
    },
    boom(t) { // a thump, the blast, and bits pattering down
      tone(t, 120, 0.5, { to: 30, gain: 0.55, attack: 0.002 });
      noise(t, 0.5, { filter: 'lowpass', f: 2400, to: 160, q: 0.6, gain: 0.5, attack: 0.002 });
      noise(t + 0.05, 0.7, { f: 320, to: 120, q: 0.5, gain: 0.16, attack: 0.05 });
      [0.3, 0.38, 0.5, 0.63].forEach(d => noise(t + d + rnd(0, 0.04), 0.03, { f: rnd(1800, 3600), q: 4, gain: rnd(0.05, 0.1), attack: 0.002 }));
    },
    whoosh(t) { noise(t, 0.3, { f: 500, to: 3200, q: 1.1, gain: 0.3, attack: 0.16 }); },
    hit(t) {
      tone(t, 150, 0.2, { to: 48, gain: 0.5, attack: 0.002 });
      noise(t, 0.09, { filter: 'lowpass', f: 1400, gain: 0.34, attack: 0.001 });
    },
    bigHit(t) {
      tone(t, 130, 0.42, { to: 34, gain: 0.6, attack: 0.002 });
      tone(t, 65, 0.5, { to: 30, gain: 0.4, attack: 0.002 });
      noise(t, 0.2, { filter: 'lowpass', f: 2600, to: 400, gain: 0.45, attack: 0.001 });
      noise(t + 0.02, 0.35, { f: 700, q: 0.5, gain: 0.14 });
    },
    block(t) { // a hard knock on wood
      knock(t, 950, 0.3); knock(t + 0.012, 620, 0.22);
      tone(t, 140, 0.09, { to: 80, gain: 0.25, attack: 0.002 });
    },
    ko(t) { // a falling groan, then the body hits the floor
      voice(t, N.G4, 0.55, { to: 80, vowel: 'ah', gain: 0.24, attack: 0.03, release: 0.1 });
      bow(t, N.D4, 0.55, 0.14, 60);
      S.bigHit(t + 0.5);
    },
    revive(t) { // a voice rising back up, then a bright pluck
      voice(t, N.G3, 0.55, { to: N.G4, vowel: 'ah', gain: 0.22, attack: 0.12 });
      pluck(t + 0.42, N.C4, 0.9, 0.3); pluck(t + 0.5, N.G4, 0.9, 0.3); pluck(t + 0.58, N.C5, 1, 0.28);
    },
    // good things
    heal(t) { // a harp run over a soft hum
      [N.C4, N.E4, N.G4, N.C5].forEach((f, i) => pluck(t + i * 0.085, f, 0.9, 0.3));
      voice(t, N.C4, 0.75, { vowel: 'oo', gain: 0.1, attack: 0.15, release: 0.3 });
    },
    good(t) { wood(t, N.E4, 0.3, 0.3); wood(t + 0.11, N.A4, 0.4, 0.3); },
    say(t) { wood(t, N.A4, 0.18, 0.22); wood(t + 0.09, N.E4, 0.22, 0.2); }, // a chat message: two soft knocks
    activity(t) { // a quick run up a marimba
      [N.A3, N.D4, N.E4, N.A4].forEach((f, i) => wood(t + i * 0.06, f, 0.32, 0.26));
      pluck(t + 0.24, N.A3, 0.7, 0.16);
    },
    steal(t) { pluck(t, N.A3, 0.25, 0.3); pluck(t + 0.1, N.D4, 0.3, 0.3); S.slide(t + 0.05); },
    // bad things
    tick(t) { // poison, burn or infection doing its damage at the start of a turn
      wood(t, N.G3, 0.16, 0.3); wood(t + 0.15, N.Eb3, 0.24, 0.32);
    },
    poison(t) {
      voice(t, N.E4, 0.65, { to: N.Bb3, vowel: 'uh', gain: 0.2, attack: 0.05 }); // a queasy groan sliding down
      [0.1, 0.24, 0.33, 0.46].forEach(d => tone(t + d, rnd(350, 600), 0.06, { to: rnd(700, 950), gain: 0.07 })); // bubbles
    },
    burn(t) {
      noise(t, 0.5, { f: 900, to: 3500, q: 0.7, gain: 0.2, attack: 0.03 });
      for (let i = 0; i < 9; i++) noise(t + rnd(0.02, 0.5), 0.012, { filter: 'highpass', f: 3500, gain: rnd(0.1, 0.25), attack: 0.001 }); // crackle
      tone(t, 110, 0.5, { type: 'sawtooth', to: 70, gain: 0.1, lp: 500 });
    },
    infect(t) { // two low voices that grind against each other, sinking
      voice(t, N.Bb3, 0.85, { to: N.A2, vowel: 'uh', gain: 0.2, attack: 0.06 });
      voice(t, N.B3, 0.85, { to: 104, vowel: 'ah', gain: 0.16, attack: 0.06 });
      noise(t + 0.1, 0.5, { f: 400, to: 180, q: 3, gain: 0.16, attack: 0.1 });
    },
    curse(t) { // a cello sinking a dark interval
      bow(t, N.A3, 0.3, 0.3); bow(t + 0.24, N.Eb3, 0.65, 0.34, 150);
      voice(t + 0.24, N.Eb3 / 2, 0.65, { vowel: 'oo', gain: 0.12 });
    },
    sleep(t) { // a hummed lullaby drifting down
      voice(t, N.E4, 0.42, { vowel: 'mm', gain: 0.2, attack: 0.07 }); voice(t + 0.36, N.C4, 0.42, { vowel: 'mm', gain: 0.2, attack: 0.07 });
      voice(t + 0.72, N.G3, 0.8, { to: 185, vowel: 'mm', gain: 0.2, attack: 0.07, release: 0.4 });
    },
    dazzle(t) { const P = [N.E4, N.G4, N.B4, N.D5, N.E5]; for (let i = 0; i < 7; i++) pluck(t + i * 0.05 + rnd(0, 0.02), P[Math.floor(rnd(0, 5))], 0.3, 0.2); }, // a scatter of pizzicato
    debuff(t) { wood(t, N.F3, 0.2, 0.3); wood(t + 0.14, N.C3, 0.38, 0.34); },
    // turns and endings
    turn(t) { knock(t, 700, 0.2); wood(t, N.G3, 0.4, 0.3); wood(t + 0.17, N.D4, 0.6, 0.3); },
    win(t) { // a strummed chord, a marimba flourish and voices holding the chord
      [N.G2, N.D3, N.G3, N.B3, N.D4, N.G4].forEach((f, i) => pluck(t + i * 0.03, f, 1.8, 0.24));
      [N.G3, N.B3, N.D4, N.G4].forEach((f, i) => wood(t + 0.3 + i * 0.1, f, 0.4, 0.22));
      [[N.G3, 'ah'], [N.B3, 'ah'], [N.D4, 'ah']].forEach(([f, v]) => voice(t + 0.6, f, 1.3, { vowel: v, gain: 0.12, attack: 0.25, release: 0.5 }));
      [N.G2, N.D3, N.G3, N.B3, N.D4, N.G4].forEach((f, i) => pluck(t + 0.72 + i * 0.025, f, 1.4, 0.22));
    },
    lose(t) { // a cello walking down, and a low hum to finish
      [N.G3, N.F3, N.Eb3].forEach((f, i) => bow(t + i * 0.3, f, 0.36, 0.3));
      bow(t + 0.9, N.C3, 1.2, 0.3); voice(t + 0.9, N.C3, 1.2, { vowel: 'mm', gain: 0.14, attack: 0.2, release: 0.5 }); voice(t + 0.9, N.G2, 1.2, { vowel: 'oo', gain: 0.1, attack: 0.2, release: 0.5 });
    },
  };

  // volume of each sound, balanced so the card sounds sit under the hits and chimes
  const TRIM = { toss: 2, splat: 1.6, missile: 1.7, boom: 1.3, deal: 1.7, slide: 3, whoosh: 2.5, coin: 1.5, chip: 1.3, heap: 1.1, tock: 1.4, fold: 1.4, revive: 1.4, heal: 1.2, poison: 2.6, burn: 1.6, infect: 2.6, curse: 1.3, sleep: 3.2, dazzle: 1.4, lose: 1.5 };
  function play(name, o) {
    if (muted) return;
    init();
    if (!ctx || ctx.state !== 'running' || !S[name]) return; // not unlocked yet: skip, don't pile sounds up
    const t = ctx.currentTime + ((o && o.delay) || 0) + 0.01;
    const clips = (bufs[name] || []).filter(Boolean);
    if (clips.length) {
      const src = ctx.createBufferSource(); src.buffer = clips[Math.floor(Math.random() * clips.length)];
      src.playbackRate.value = (o && o.pitch) || rnd(0.94, 1.08);
      src.connect(master); src.start(t); return;
    }
    out = ctx.createGain(); out.gain.value = TRIM[name] || 1; out.connect(master); // each sound has its own volume
    try { S[name](t, o); } catch (e) { }
    out = master;
  }

  // Which sound goes with a line of the game log? Both players get the same log, so both hear it.
  // (Attack damage and coin flips are timed with their animations instead, in app.js.)
  const RULES = [
    [/^\u{1F4AC}/u, 'say'], // a chat message: checked first, so the words in it can't set off another sound
    [/Nine Lives!|Revival!|Immortality!|Relentless!|Spare Copy!/, 'revive'],
    [/wakes up| trains:|collects the bounty/, 'good'],
    [/^---|wins!|Flips:|Coin flip|flips (heads|tails)|Apparition|Beam Out:|Dodge:|Scurry:|Dread: heads|wears off|^New game|Teams are set|revealed/, null],
    [/is knocked out!/, 'ko'],
    [/takes \d+ from (infection|poison|burn)/, 'tick'],
    [/infection is cured/, 'heal'], [/is infected/, 'infect'], [/is poisoned/, 'poison'], [/is burned/, 'burn'], [/is cursed/, 'curse'],
    [/falls asleep|stays asleep/, 'sleep'], [/dazzled|confused/, 'dazzle'],
    [/can't retreat|Dread: tails|is winded|is recovering|(Booby Trap|Tripwire)!|is marked/, 'debuff'],
    [/ plays .+: .*heal/, 'heal'],
    [/ plays .+:/, 'activity'],
    [/heals? (by )?\d+|to heal|Fully healed/, 'heal'],
    [/blocks|takes no damage|misses|shells up|braces/, 'block'],
    [/ uses .+!$/, 'whoosh'],
    [/takes \d+( recoil)?\.$/, null],
    [/shuffle/, 'shuffle'],
    [/steals|It takes/, 'steal'],
    [/attaches|picks /, 'place'],
    [/draws|takes a card|takes a playing card|takes an Activity|discards|trades in|retreats|the Arena|vanishes/, 'slide'],
  ];
  function cueFor(line) {
    for (const [re, name] of RULES) if (re.test(line)) return name;
    return null;
  }
  // play a batch of sounds one after another instead of all on top of each other
  function cues(names) {
    let t = 0, last = '', run = 0;
    for (const n of names.slice(0, 8)) {
      run = n === last ? run + 1 : 0; last = n;
      if (run >= 3) continue; // five heals in a row don't need five chimes
      if (n === 'ko') t = Math.max(t, 0.75); // let the hit land first
      play(n, { delay: t });
      t += n === 'shuffle' ? 1.5 : n === 'whoosh' ? 0.12 : n === 'ko' ? 0.9 : 0.24;
    }
  }

  window.POKERMON_SFX = {
    play, cues, cueFor, unlock,
    muted: () => muted,
    ready: () => !!ctx && ctx.state === 'running',
    setMuted(m) { muted = !!m; try { localStorage.setItem(KEY, muted ? 'off' : 'on'); } catch (e) { } if (!muted) { unlock(); play('good'); } },
    supported: !!AC,
  };
})();
