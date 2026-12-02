// Pokermon sounds. Everything is made with the Web Audio API, so there is nothing to download.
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
  const chime = (t, f, dur, gain) => { // a soft bell: the note plus a quiet octave above it
    tone(t, f, dur, { type: 'triangle', gain });
    tone(t, f * 2, dur * 0.6, { gain: gain * 0.35 });
    tone(t, f * 3.01, dur * 0.35, { gain: gain * 0.12 });
  };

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
        [2640, 4150, 6240].forEach((f, k) => tone(t0, f * p, 1.1, { gain: 0.07 / (k + 1), wob: 13, wobAmt: 0.004, attack: 0.002 }));
        noise(t0, 0.02, { filter: 'highpass', f: 5000, gain: 0.2, attack: 0.001 });
        tone(land, 2900 * p, 0.25, { gain: 0.1, attack: 0.001 });
        tone(land, 4700 * p, 0.14, { gain: 0.05, attack: 0.001 });
        noise(land, 0.03, { f: 1800, q: 1, gain: 0.22, attack: 0.001 });
        tone(land + 0.09, 3100 * p, 0.12, { gain: 0.05, attack: 0.001 });
      }
    },
    // battle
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
    block(t) {
      tone(t, 1760, 0.22, { type: 'square', gain: 0.07, attack: 0.001, lp: 6000 });
      tone(t, 2637, 0.3, { gain: 0.1, attack: 0.001 });
      noise(t, 0.03, { filter: 'highpass', f: 4000, gain: 0.2, attack: 0.001 });
    },
    ko(t) {
      tone(t, 392, 0.55, { type: 'triangle', to: 70, gain: 0.3 });
      tone(t + 0.02, 294, 0.6, { type: 'sawtooth', to: 52, gain: 0.12, lp: 900 });
      S.bigHit(t + 0.5);
    },
    revive(t) {
      tone(t, 300, 0.4, { to: 1200, type: 'triangle', gain: 0.16, attack: 0.1 });
      chime(t + 0.3, 1318.5, 0.6, 0.16); chime(t + 0.4, 1760, 0.7, 0.14);
    },
    // good things
    heal(t) { [523.25, 659.25, 783.99].forEach((f, i) => chime(t + i * 0.085, f, 0.5, 0.16)); },
    good(t) { chime(t, 659.25, 0.3, 0.14); chime(t + 0.1, 880, 0.4, 0.14); },
    activity(t) { // a little run of sparkles
      noise(t, 0.35, { filter: 'highpass', f: 5000, to: 9000, gain: 0.05, attack: 0.1 });
      [880, 1108.7, 1318.5, 1760].forEach((f, i) => chime(t + i * 0.055, f, 0.35, 0.1));
    },
    ascend(t) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => chime(t + i * 0.11, f, 0.7, 0.17));
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(f => chime(t + 0.5, f, 1.4, 0.09));
      noise(t + 0.5, 0.9, { filter: 'highpass', f: 6000, gain: 0.04, attack: 0.05 });
    },
    steal(t) { tone(t, 900, 0.09, { to: 500, type: 'triangle', gain: 0.16 }); tone(t + 0.1, 600, 0.12, { to: 1300, type: 'triangle', gain: 0.16 }); S.slide(t + 0.05); },
    // bad things
    tick(t) { // poison, burn or infection doing its damage at the start of a turn
      tone(t, 196, 0.14, { type: 'square', to: 150, gain: 0.13, lp: 700 });
      tone(t + 0.15, 147, 0.2, { type: 'square', to: 104, gain: 0.13, lp: 700 });
    },
    poison(t) {
      tone(t, 330, 0.6, { to: 150, type: 'triangle', gain: 0.2, wob: 9, wobAmt: 0.08 });
      [0.1, 0.24, 0.33, 0.46].forEach(d => tone(t + d, rnd(500, 900), 0.06, { to: rnd(1000, 1500), gain: 0.07 })); // bubbles
    },
    burn(t) {
      noise(t, 0.5, { f: 900, to: 3500, q: 0.7, gain: 0.2, attack: 0.03 });
      for (let i = 0; i < 9; i++) noise(t + rnd(0.02, 0.5), 0.012, { filter: 'highpass', f: 3500, gain: rnd(0.1, 0.25), attack: 0.001 }); // crackle
      tone(t, 110, 0.5, { type: 'sawtooth', to: 70, gain: 0.1, lp: 500 });
    },
    infect(t) { // two notes that grind against each other, sinking
      tone(t, 233, 0.8, { type: 'sawtooth', to: 110, gain: 0.13, lp: 1100, wob: 6, wobAmt: 0.03 });
      tone(t, 247, 0.8, { type: 'sawtooth', to: 104, gain: 0.13, lp: 1100 });
      noise(t + 0.1, 0.5, { f: 400, to: 180, q: 3, gain: 0.2, attack: 0.1 });
    },
    curse(t) {
      tone(t, 440, 0.3, { type: 'triangle', gain: 0.2 }); tone(t + 0.16, 311.1, 0.55, { type: 'triangle', to: 290, gain: 0.22 });
      tone(t + 0.16, 155.5, 0.6, { type: 'sawtooth', gain: 0.08, lp: 600 });
    },
    sleep(t) { tone(t, 659.25, 0.4, { gain: 0.15, attack: 0.05 }); tone(t + 0.3, 523.25, 0.45, { gain: 0.15, attack: 0.05 }); tone(t + 0.6, 392, 0.8, { to: 370, gain: 0.15, attack: 0.05 }); },
    dazzle(t) { for (let i = 0; i < 7; i++) tone(t + i * 0.05 + rnd(0, 0.02), rnd(2200, 5200), 0.12, { gain: 0.07, attack: 0.001 }); },
    debuff(t) { tone(t, 349.2, 0.16, { type: 'triangle', gain: 0.18 }); tone(t + 0.14, 261.6, 0.32, { type: 'triangle', to: 247, gain: 0.2 }); },
    // turns and endings
    turn(t) { chime(t, 659.25, 0.5, 0.2); chime(t + 0.16, 987.77, 0.8, 0.2); },
    win(t) {
      [523.25, 659.25, 783.99].forEach((f, i) => chime(t + i * 0.13, f, 0.4, 0.2));
      [523.25, 659.25, 783.99, 1046.5].forEach(f => chime(t + 0.42, f, 1.6, 0.13));
      [1046.5, 1318.5, 1568].forEach((f, i) => chime(t + 0.75 + i * 0.1, f, 1.1, 0.1));
    },
    lose(t) {
      [392, 349.2, 311.1].forEach((f, i) => tone(t + i * 0.26, f, 0.4, { type: 'triangle', gain: 0.2 }));
      [130.8, 155.5, 196].forEach(f => tone(t + 0.78, f, 1.5, { type: 'triangle', gain: 0.14 }));
    },
  };

  // volume of each sound, balanced so the card sounds sit under the hits and chimes
  const TRIM = { deal: 1.7, slide: 3, coin: 1.4, whoosh: 2.5, block: 1.1, revive: 1.7, heal: 1.7, good: 2, activity: 2.2, steal: 1.7,
    tick: 2.5, poison: 2.1, burn: 1.7, infect: 1.7, curse: 1.4, sleep: 2, dazzle: 3.5, debuff: 1.8, turn: 1.8, lose: 1.7 };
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
    [/Nine Lives!|Revival!|Iron Will!/, 'revive'],
    [/wakes up/, 'good'],
    [/^---|wins!|Flips:|Coin flip|flips (heads|tails)|Incorporeal|wears off|^New game|Teams are set|revealed/, null],
    [/is knocked out!/, 'ko'],
    [/Ascends into|is crowned/, 'ascend'],
    [/takes \d+ from (infection|poison|burn)/, 'tick'],
    [/is infected/, 'infect'], [/is poisoned/, 'poison'], [/is burned/, 'burn'], [/is cursed/, 'curse'],
    [/falls asleep|stays asleep/, 'sleep'], [/dazzled/, 'dazzle'],
    [/can't retreat|can't play Activity|is winded|is recovering|Booby Trap!/, 'debuff'],
    [/ plays .+: .*heal/, 'heal'],
    [/ plays .+:/, 'activity'],
    [/heals? (by )?\d+|to heal|Fully healed/, 'heal'],
    [/blocks|takes no damage|misses|shells up/, 'block'],
    [/ uses .+!$/, 'whoosh'],
    [/takes \d+( recoil)?\.$/, null],
    [/shuffle/, 'shuffle'],
    [/steals|It takes/, 'steal'],
    [/attaches|picks /, 'place'],
    [/draws|takes a card|takes a playing card|takes an Activity|discards|retreats|the Arena|vanishes/, 'slide'],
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
