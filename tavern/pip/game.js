// The Legend of Pip: the screen. Phaser draws the room from logic.js every frame and reads the keys and buttons.
// All the rules live in logic.js. Shapes are drawn in code, no art files yet (v1).
// Nothing in this file is loaded by the card game.
(function () {
  const L = window.TAVERN_PIP;
  const T = 48;                       // pixels per tile on the canvas (the page scales it to fit)
  const k = T / 32;                   // drawing sizes below are written for 32px tiles
  const W = L.ROOM.cols * T, H = L.ROOM.rows * T;
  const $ = id => document.getElementById(id);

  // ---------- best score, kept on this device only ----------
  const BEST_KEY = 'motley52.pip.best';
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch (e) { /* storage blocked */ }
  function saveBest(n) { best = Math.max(best, n); try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* storage blocked */ } }

  // ---------- sound: tiny beeps, no files ----------
  let soundOn = true, ctx = null;
  try { soundOn = localStorage.getItem('motley52.pip.sound') !== 'off'; } catch (e) { /* storage blocked */ }
  function beep(freq, dur, type = 'square', vol = 0.06, slide = 0) {
    if (!soundOn) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* no audio */ }
  }
  const SOUNDS = {
    shoot: () => beep(880, 0.06, 'square', 0.03, -300),
    beam: () => beep(70 + Math.random() * 20, 0.09, 'sawtooth', 0.025),
    boom: () => { beep(90, 0.35, 'sawtooth', 0.09, -60); beep(60, 0.4, 'square', 0.05, -30); },
    power: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.09, 'triangle', 0.06), i * 60)); },
    powerOut: () => beep(392, 0.25, 'triangle', 0.05, -200),
    drop: () => beep(1200, 0.08, 'sine', 0.04, 300),
    hop: () => beep(300, 0.08, 'sine', 0.025, 250),
    hit: () => beep(220, 0.07, 'square', 0.05, -80),
    enemyDown: () => beep(330, 0.18, 'triangle', 0.07, -250),
    hurt: () => beep(140, 0.25, 'sawtooth', 0.07, -60),
    chestLocked: () => beep(120, 0.08, 'square', 0.04),
    key: () => { beep(660, 0.1, 'triangle', 0.07); setTimeout(() => beep(990, 0.18, 'triangle', 0.07), 90); },
    heart: () => beep(740, 0.15, 'triangle', 0.07, 200),
    potion: () => { beep(523, 0.1, 'sine', 0.08); setTimeout(() => beep(784, 0.2, 'sine', 0.08), 100); },
    poison: () => beep(200, 0.3, 'sawtooth', 0.06, -120),
    applause: () => { for (let i = 0; i < 6; i++) setTimeout(() => beep(2000 + Math.random() * 1500, 0.03, 'square', 0.02), i * 55); },
    roomClear: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.12, 'triangle', 0.06), i * 80)); },
    gameOver: () => { [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.07), i * 160)); },
  };
  const soundBtn = $('sound');
  function showSound() { soundBtn.textContent = soundOn ? 'Sound on' : 'Sound off'; soundBtn.setAttribute('aria-pressed', String(soundOn)); }
  soundBtn.addEventListener('click', () => { soundOn = !soundOn; try { localStorage.setItem('motley52.pip.sound', soundOn ? 'on' : 'off'); } catch (e) { /* storage blocked */ } showSound(); });
  showSound();

  // ---------- input: keyboard and the on-screen pad share one list of held directions ----------
  // The newest direction pressed wins, so there are never diagonals.
  const held = [];
  let fireHeld = false, firePressed = false;
  function press(dir) { const i = held.indexOf(dir); if (i >= 0) held.splice(i, 1); held.push(dir); }
  function release(dir) { const i = held.indexOf(dir); if (i >= 0) held.splice(i, 1); }
  function fireDown() { if (!fireHeld) firePressed = true; fireHeld = true; $('fire').classList.add('on'); }
  function fireUp() { fireHeld = false; $('fire').classList.remove('on'); }
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
  window.addEventListener('keydown', e => {
    if (KEYS[e.key]) { e.preventDefault(); press(KEYS[e.key]); }
    else if (e.key === ' ' || e.key === 'z' || e.key === 'Z') { e.preventDefault(); if (!e.repeat) fireDown(); }
    else if (e.key === 'Enter' && !playing) { e.preventDefault(); begin(); }
  });
  window.addEventListener('keyup', e => {
    if (KEYS[e.key]) release(KEYS[e.key]);
    else if (e.key === ' ' || e.key === 'z' || e.key === 'Z') fireUp();
  });
  window.addEventListener('blur', () => { held.length = 0; fireUp(); });

  for (const b of document.querySelectorAll('.dpad .key')) {
    const dir = b.dataset.dir;
    const on = e => { e.preventDefault(); press(dir); b.classList.add('on'); };
    const off = e => { e.preventDefault(); release(dir); b.classList.remove('on'); };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  // sliding a thumb across the pad switches direction without lifting. Lifting anywhere on the pad lets go of every direction.
  const dpad = $('pad').querySelector('.dpad');
  dpad.addEventListener('pointerdown', e => { if (e.target.hasPointerCapture && e.target.hasPointerCapture(e.pointerId)) e.target.releasePointerCapture(e.pointerId); });
  const letGo = () => { for (const b of document.querySelectorAll('.dpad .key')) { release(b.dataset.dir); b.classList.remove('on'); } };
  dpad.addEventListener('pointerup', letGo); dpad.addEventListener('pointercancel', letGo);
  window.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse' && !e.target.closest?.('.fire')) letGo(); });
  dpad.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && !e.buttons) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const dir = el && el.dataset && el.dataset.dir;
    if (dir && held[held.length - 1] !== dir) {
      for (const b of document.querySelectorAll('.dpad .key')) { b.classList.toggle('on', b.dataset.dir === dir); release(b.dataset.dir); }
      press(dir);
    }
  });
  const fireBtn = $('fire');
  fireBtn.addEventListener('pointerdown', e => { e.preventDefault(); fireDown(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) fireBtn.addEventListener(ev, e => { e.preventDefault(); fireUp(); });
  fireBtn.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- the game state and the page around the canvas ----------
  let state = L.newGame();
  let playing = false;
  let scene = null;

  function showHud() {
    $('rooms').textContent = state.roomsCleared;
    const h = state.pip.hearts;
    $('hearts').innerHTML = '♥'.repeat(h) + '<i>' + '♥'.repeat(L.TUNE.hearts - h) + '</i>';
    $('best').textContent = best;
    showMagic();
  }
  const POWER_COLOR = { explosive: '#ff8a3d', beam: '#b07cff', triple: '#4fd6c8' };
  function showMagic() {
    const p = state.pip, cell = $('powerCell');
    $('powerName').textContent = p.power ? L.POWERS[p.power].name : 'No power';
    $('magic').style.width = p.power ? `${Math.max(0, p.magic / L.TUNE.magicTime) * 100}%` : '0%';
    $('magic').style.background = p.power ? POWER_COLOR[p.power] : '';
    cell.classList.toggle('on', !!p.power);
    cell.classList.toggle('low', !!p.power && p.magic < 3);
  }
  function shakeHearts() { const el = $('hearts'); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
  let noteTimer = 0;
  function note(text, ms = 1400) {
    const el = $('note'); el.textContent = text; el.classList.remove('hidden');
    clearTimeout(noteTimer); noteTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  function begin() {
    state = L.newGame();
    held.length = 0; fireUp();
    playing = true;
    $('startCard').classList.add('hidden'); $('overCard').classList.add('hidden');
    showHud();
    if (scene) scene.cameras.main.fadeIn(250, 0, 0, 0);
    note('Clear the room', 1200);
  }
  $('start').addEventListener('click', begin);
  $('again').addEventListener('click', begin);

  function finish() {
    playing = false;
    const n = state.roomsCleared, newBest = n > best;
    saveBest(n); showHud();
    $('final').textContent = n === 1 ? '1 room cleared' : `${n} rooms cleared`;
    $('finalSub').textContent = newBest && n > 0 ? 'A new best on this device!' : `Best on this device: ${best}`;
    setTimeout(() => $('overCard').classList.remove('hidden'), 700);
  }

  // ---------- colors ----------
  const hsl = (h, s, l) => Phaser.Display.Color.HSLToColor(((h % 360) + 360) % 360 / 360, s, l).color;
  // a fixed speck pattern per tile so floors look worn but do not flicker
  const speck = (c, r, n) => ((c * 73856093) ^ (r * 19349663) ^ (n * 83492791)) >>> 0;

  const ITEM_POP = { key: '🗝️ Key!', heart: '❤️ +1', potion: '🧪 Full heal', poison: '☠️ Poison', applause: '👏' };

  // ---------- the Phaser scene ----------
  class RoomScene extends Phaser.Scene {
    constructor() { super('room'); }
    create() {
      scene = this;
      this.g = this.add.graphics();
      showHud();
    }

    pop(x, y, text, color = '#ffffff') {
      const t = this.add.text(x * T, y * T, text, { fontFamily: 'Inter, system-ui, sans-serif', fontSize: `${Math.round(18 * k)}px`, fontStyle: '800', color, stroke: '#000000', strokeThickness: 4 * k }).setOrigin(0.5);
      this.tweens.add({ targets: t, y: t.y - 30 * k, alpha: 0, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
    }

    puff(x, y, color) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, dot = this.add.circle(x * T, y * T, 3 * k, color);
        this.tweens.add({ targets: dot, x: x * T + Math.cos(a) * 18 * k, y: y * T + Math.sin(a) * 18 * k, alpha: 0, duration: 380, onComplete: () => dot.destroy() });
      }
    }

    handle(events) {
      for (const e of events) {
        if (SOUNDS[e.type]) SOUNDS[e.type]();
        if (e.type === 'hurt') { this.cameras.main.shake(140, 0.008); shakeHearts(); }
        if (e.type === 'enemyDown') this.puff(e.x, e.y, { ghost: 0xdcd6f7, blob: 0xe77fb1, frog: 0x9be36a, bat: 0x7a6a9a }[e.kind] || 0x9be36a);
        if (e.type === 'chestLocked') note('Beat every creature first');
        if (e.type === 'roomSafe') note('Room clear! Open a chest', 1600);
        if (e.type === 'chest') {
          const colors = { key: '#f2c14e', heart: '#ff6b6b', potion: '#7fd4ff', poison: '#b48cff', applause: '#ffffff' };
          this.pop(e.c + 0.5, e.r + 0.1, ITEM_POP[e.item], colors[e.item]);
          if (SOUNDS[e.item]) SOUNDS[e.item]();
          if (e.item === 'key') note('The door is open!', 1600);
          if (e.item === 'poison') { this.cameras.main.flash(180, 120, 60, 200); shakeHearts(); }
        }
        if (e.type === 'boom') this.boom(e.x, e.y);
        if (e.type === 'power') { note(L.POWERS[e.power].name + '!', 1400); this.cameras.main.flash(120, 255, 255, 255, false); }
        if (e.type === 'powerOut') note('Magic ran out', 1200);
        if (e.type === 'roomClear') { this.cameras.main.fadeIn(300, 0, 0, 0); note(`Room ${e.rooms + 1}`, 1000); }
        if (e.type === 'gameOver') { this.cameras.main.shake(300, 0.012); finish(); }
      }
      if (events.length) showHud();
    }

    boom(x, y) {
      const r = L.TUNE.blastR * T;
      const ring = this.add.circle(x * T, y * T, r * 0.3, 0xffb347, 0.85);
      const core = this.add.circle(x * T, y * T, r * 0.25, 0xfff1b8, 1);
      this.tweens.add({ targets: ring, radius: r, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
      this.tweens.add({ targets: core, radius: r * 0.6, alpha: 0, duration: 260, onComplete: () => core.destroy() });
      this.puff(x, y, 0xff7a2f);
      this.cameras.main.shake(160, 0.01);
    }

    update(time, delta) {
      if (playing) {
        L.step(state, Math.min(delta / 1000, 0.05), { dir: held[held.length - 1] || null, fire: fireHeld, firePressed });
        firePressed = false;
        this.handle(state.events);
        if (state.beam && (this.beamSound = (this.beamSound || 0) - delta) <= 0) { this.beamSound = 90; SOUNDS.beam(); }
        if (state.pip.power) showMagic();
      }
      this.draw(time / 1000);
    }

    draw(t) {
      const g = this.g, room = state.room, hue = room.palette.hue;
      g.clear();
      const floorA = hsl(hue, 0.22, 0.24), floorB = hsl(hue, 0.22, 0.21), floorSpeck = hsl(hue, 0.2, 0.17);
      const wall = hsl(hue, 0.28, 0.40), wallTop = hsl(hue, 0.30, 0.52), wallDark = hsl(hue, 0.32, 0.26);

      // floor and walls
      for (let r = 0; r < L.ROOM.rows; r++) for (let c = 0; c < L.ROOM.cols; c++) {
        const x = c * T, y = r * T, tile = room.grid[r][c];
        if (tile === L.WALL) {
          g.fillStyle(wall); g.fillRect(x, y, T, T);
          g.fillStyle(wallTop); g.fillRect(x, y, T, 6 * k);
          g.fillStyle(wallDark); g.fillRect(x, y + T - 6 * k, T, 6 * k);
          g.fillStyle(wallDark, 0.5); g.fillRect(x + (speck(c, r, 1) % 2 ? 6 : 18) * k, y + 12 * k, 10 * k, 3 * k);
          continue;
        }
        g.fillStyle((c + r) % 2 ? floorA : floorB); g.fillRect(x, y, T, T);
        const sp = speck(c, r, 2);
        if (sp % 3 === 0) { g.fillStyle(floorSpeck); g.fillRect(x + (sp % 24 + 4) * k, y + ((sp >> 5) % 24 + 4) * k, 3 * k, 3 * k); }
      }

      // the door
      { const x = L.DOOR.c * T, y = L.DOOR.r * T;
        g.fillStyle(wall); g.fillRect(x, y, T, T);
        if (room.door.open) {
          g.fillStyle(0x05060a); g.fillRoundedRect(x + 4 * k, y + 2 * k, T - 8 * k, T - 2 * k, { tl: 12 * k, tr: 12 * k, bl: 0, br: 0 });
          g.fillStyle(0xf2c14e, 0.18 + 0.12 * Math.sin(t * 5)); g.fillRect(x + 4 * k, y + T - 6 * k, T - 8 * k, 6 * k);
        } else {
          g.fillStyle(0x5a3a1c); g.fillRoundedRect(x + 4 * k, y + 2 * k, T - 8 * k, T - 2 * k, { tl: 12 * k, tr: 12 * k, bl: 0, br: 0 });
          g.lineStyle(2 * k, 0x3a240f); g.lineBetween(x + 12 * k, y + 6 * k, x + 12 * k, y + T); g.lineBetween(x + 20 * k, y + 6 * k, x + 20 * k, y + T);
          g.fillStyle(0xf2c14e); g.fillCircle(x + 16 * k, y + 19 * k, 4 * k); g.fillRect(x + 14.5 * k, y + 19 * k, 3 * k, 7 * k);
          g.fillStyle(0x2a1d00); g.fillCircle(x + 16 * k, y + 19 * k, 1.5 * k);
        }
      }

      // chests
      for (const ch of room.chests) {
        const cx = (ch.c + 0.5) * T, cy = (ch.r + 0.5) * T, a = ch.lost ? 0.3 : 1;
        if (room.safe && !ch.opened && !ch.lost) { g.fillStyle(0xf2c14e, 0.14 + 0.1 * Math.sin(t * 4 + ch.c)); g.fillCircle(cx, cy, 15 * k); }
        g.fillStyle(0x000000, 0.3 * a); g.fillEllipse(cx, cy + 10 * k, 24 * k, 6 * k);
        if (ch.opened) {
          g.fillStyle(0x6b4220, a); g.fillRect(cx - 11 * k, cy - 2 * k, 22 * k, 12 * k);
          g.fillStyle(0x1a0f06, a); g.fillRect(cx - 9 * k, cy - 2 * k, 18 * k, 4 * k);
          g.fillStyle(0x8b5a2b, a); g.fillRect(cx - 11 * k, cy - 14 * k, 22 * k, 6 * k);
          g.fillStyle(0xf2c14e, a); g.fillRect(cx - 11 * k, cy + 3 * k, 22 * k, 2 * k);
        } else {
          g.fillStyle(ch.lost ? 0x555555 : 0x8b5a2b, a); g.fillRoundedRect(cx - 11 * k, cy - 9 * k, 22 * k, 19 * k, 3 * k);
          g.fillStyle(ch.lost ? 0x333333 : 0x6b4220, a); g.fillRect(cx - 11 * k, cy - 2 * k, 22 * k, 2 * k);
          g.fillStyle(ch.lost ? 0x777777 : 0xf2c14e, a); g.fillRect(cx - 7 * k, cy - 9 * k, 2 * k, 19 * k); g.fillRect(cx + 5 * k, cy - 9 * k, 2 * k, 19 * k);
          g.fillRect(cx - 2 * k, cy - 2 * k, 4 * k, 5 * k);
        }
      }

      // enemies, each kind drawn its own way
      const p = state.pip;
      for (const e of room.enemies) this.drawEnemy(g, e, p, t);

      // arrows
      for (const a of state.arrows) {
        const d = { x: a.vx, y: a.vy }, ax = a.x * T, ay = a.y * T;
        g.lineStyle(2.5 * k, a.explosive ? 0x6b4a2b : 0xe8d8b0); g.lineBetween(ax - d.x * 12 * k, ay - d.y * 12 * k, ax, ay);
        if (a.explosive) {
          g.fillStyle(0xff7a2f, 0.35 + 0.25 * Math.sin(t * 40)); g.fillCircle(ax, ay, 6 * k);
          g.fillStyle(0x2a1a10); g.fillCircle(ax, ay, 3.5 * k);
          g.fillStyle(0xffd166); g.fillCircle(ax - d.x * 4 * k, ay - d.y * 4 * k, 1.5 * k);
        } else {
          g.fillStyle(0xd8dde6); g.fillTriangle(ax + d.x * 5 * k, ay + d.y * 5 * k, ax - d.y * 3 * k, ay + d.x * 3 * k, ax + d.y * 3 * k, ay - d.x * 3 * k);
        }
        g.fillStyle(0xe5484d); g.fillRect(ax - d.x * 12 * k - 1.5 * k, ay - d.y * 12 * k - 1.5 * k, 3 * k, 3 * k);
      }

      // power-ups on the floor
      for (const u of room.pickups) {
        if (u.life < 3 && Math.floor(u.life * 6) % 2 === 0) continue;
        this.drawPickup(g, u, t);
      }

      // the magic staff beam: black core, purple glow, flickering
      if (state.beam) {
        const b = state.beam, x0 = b.x0 * T, y0 = b.y0 * T, x1 = b.x1 * T, y1 = b.y1 * T, w = L.TUNE.beamWidth * T * 2, fl = 1 + Math.sin(t * 60) * 0.12;
        g.lineStyle(w * 1.7 * fl, 0x7a3cff, 0.28); g.lineBetween(x0, y0, x1, y1);
        g.lineStyle(w * fl, 0x4b1a8c, 0.85); g.lineBetween(x0, y0, x1, y1);
        g.lineStyle(w * 0.45, 0x07020f, 1); g.lineBetween(x0, y0, x1, y1);
        g.fillStyle(0xc9a6ff, 0.7); g.fillCircle(x1, y1, w * 0.7 * fl);
        g.fillStyle(0x07020f); g.fillCircle(x1, y1, w * 0.3);
      }

      this.drawPip(g, p, t);

      // the room gets a little darker at the edges
      g.fillStyle(0x000000, 0.12); g.fillRect(0, 0, W, 4 * k); g.fillRect(0, H - 4 * k, W, 4 * k);
    }

    drawPickup(g, u, t) {
      const x = u.x * T, y = u.y * T + Math.sin(t * 4 + u.x) * 2 * k, glow = { explosive: 0xff8a3d, beam: 0xb07cff, triple: 0x4fd6c8 }[u.power];
      g.fillStyle(0x000000, 0.3); g.fillEllipse(u.x * T, u.y * T + 11 * k, 16 * k, 5 * k);
      g.fillStyle(glow, 0.25 + 0.12 * Math.sin(t * 6)); g.fillCircle(x, y, 13 * k);
      g.fillStyle(0x1d1530); g.fillCircle(x, y, 9 * k);
      g.lineStyle(1.5 * k, glow); g.strokeCircle(x, y, 9 * k);
      if (u.power === 'explosive') {
        g.fillStyle(0x2a1a10); g.fillCircle(x, y + 1 * k, 4.5 * k);
        g.lineStyle(1.5 * k, 0xc9a66b); g.lineBetween(x + 2 * k, y - 3 * k, x + 4 * k, y - 6 * k);
        g.fillStyle(0xffd166); g.fillCircle(x + 4.5 * k, y - 6.5 * k, 1.8 * k * (1 + 0.3 * Math.sin(t * 30)));
      } else if (u.power === 'triple') {
        g.lineStyle(2 * k, glow);
        g.lineBetween(x, y + 5 * k, x, y - 5 * k); g.lineBetween(x, y + 5 * k, x - 4.5 * k, y - 3.5 * k); g.lineBetween(x, y + 5 * k, x + 4.5 * k, y - 3.5 * k);
        g.fillStyle(0xd8dde6); for (const dx of [-4.5, 0, 4.5]) g.fillCircle(x + dx * k, y - (dx ? 4 : 5.5) * k, 1.4 * k);
      } else {
        g.lineStyle(2 * k, 0x8a5a2b); g.lineBetween(x - 3 * k, y + 6 * k, x + 2 * k, y - 3 * k);
        g.fillStyle(0x07020f); g.fillCircle(x + 3 * k, y - 4 * k, 3.5 * k);
        g.lineStyle(1.2 * k, glow); g.strokeCircle(x + 3 * k, y - 4 * k, 3.5 * k);
      }
    }

    drawEnemy(g, e, p, t) {
      const ex = e.x * T, ey = e.y * T, white = e.flash > 0, kind = e.kind || 'ghost';
      const look = (dx, dy, n) => { const len = Math.hypot(dx, dy) || 1; return [dx / len * n * k, dy / len * n * k]; };

      if (kind === 'ghost') {
        // a pale floating sheet with a wavy hem, eyes on Pip
        const fl = Math.sin(t * 3 + e.id) * 2 * k, body = white ? 0xffffff : 0xdcd6f7, a = white ? 1 : 0.85;
        g.fillStyle(0x000000, 0.22); g.fillEllipse(ex, ey + 11 * k, 16 * k, 5 * k);
        g.fillStyle(body, a); g.fillCircle(ex, ey - 4 * k + fl, 10 * k); g.fillRect(ex - 10 * k, ey - 4 * k + fl, 20 * k, 11 * k);
        for (let i = 0; i < 3; i++) g.fillCircle(ex - 6.7 * k + i * 6.7 * k, ey + 7 * k + fl + Math.sin(t * 8 + i) * 1 * k, 3.4 * k);
        const [lx, ly] = look(p.x - e.x, p.y - e.y, 1.5);
        g.fillStyle(0x2a2340); g.fillEllipse(ex - 4 * k + lx, ey - 4 * k + fl + ly, 4 * k, 6 * k); g.fillEllipse(ex + 4 * k + lx, ey - 4 * k + fl + ly, 4 * k, 6 * k);
        g.fillStyle(0x2a2340, 0.8); g.fillEllipse(ex, ey + 2 * k + fl, 4 * k, 3 * k);
        return;
      }

      if (kind === 'blob') {
        // a pink jelly that squashes when it bounces, eyes the way it is going
        const sq = e.bounce > 0 ? 1.25 : 1 + Math.sin(t * 10 + e.id) * 0.06;
        g.fillStyle(0x000000, 0.3); g.fillEllipse(ex, ey + 9 * k, 22 * k, 6 * k);
        g.fillStyle(white ? 0xffffff : (e.hp < 2 ? 0xe77fb1 : 0xd0508f)); g.fillEllipse(ex, ey + 1 * k, 24 * k * sq, 20 * k / sq);
        g.fillStyle(0xffffff, 0.45); g.fillEllipse(ex - 5 * k, ey - 4 * k, 6 * k, 4 * k);
        const [lx, ly] = look(e.vx || 0, e.vy || 1, 1.5);
        g.fillStyle(0x2a0f1e); g.fillCircle(ex - 4 * k + lx, ey + ly, 2.2 * k); g.fillCircle(ex + 4 * k + lx, ey + ly, 2.2 * k);
        return;
      }

      if (kind === 'frog') {
        // a green frog; mid-hop it rises off its shadow
        const K = L.KINDS.frog, hp = e.hop ? Math.min(1, e.hop.t / K.hopTime) : 0, lift = Math.sin(hp * Math.PI) * 10 * k;
        const crouch = !e.hop && e.sit < 0.25 ? 2 * k : 0;
        g.fillStyle(0x000000, 0.3); g.fillEllipse(ex, ey + 9 * k, (20 - lift / k * 0.6) * k, 5 * k);
        const y = ey - lift + crouch, skin = white ? 0xffffff : 0x4f9e3a;
        g.fillStyle(white ? 0xffffff : 0x3b7a2b);
        g.fillEllipse(ex - 9 * k, y + 6 * k, 8 * k, 6 * k); g.fillEllipse(ex + 9 * k, y + 6 * k, 8 * k, 6 * k);
        g.fillStyle(skin); g.fillEllipse(ex, y + 2 * k, 22 * k, 17 * k);
        g.fillStyle(white ? 0xffffff : 0xc9e08a); g.fillEllipse(ex, y + 5 * k, 12 * k, 8 * k);
        g.fillStyle(skin); g.fillCircle(ex - 6 * k, y - 6 * k, 4.5 * k); g.fillCircle(ex + 6 * k, y - 6 * k, 4.5 * k);
        g.fillStyle(0xfff6c0); g.fillCircle(ex - 6 * k, y - 6 * k, 3 * k); g.fillCircle(ex + 6 * k, y - 6 * k, 3 * k);
        const d = L.DIRS[e.face || 'down'];
        g.fillStyle(0x111111); g.fillRect(ex - 6 * k + d.x * k - 1 * k, y - 7 * k + d.y * k, 2 * k, 2.5 * k); g.fillRect(ex + 6 * k + d.x * k - 1 * k, y - 7 * k + d.y * k, 2 * k, 2.5 * k);
        return;
      }

      // bat: flapping wings, red eyes, flying above its shadow
      const flap = Math.sin(t * 28 + e.id) * 5 * k, y = ey - 6 * k;
      g.fillStyle(0x000000, 0.25); g.fillEllipse(ex, ey + 9 * k, 14 * k, 4 * k);
      const wing = white ? 0xffffff : 0x4a3a63, body = white ? 0xffffff : 0x2e2440;
      g.fillStyle(wing);
      g.fillTriangle(ex - 4 * k, y - 2 * k, ex - 17 * k, y - 4 * k + flap, ex - 5 * k, y + 5 * k);
      g.fillTriangle(ex - 9 * k, y + 1 * k, ex - 15 * k, y + 5 * k + flap * 0.6, ex - 5 * k, y + 5 * k);
      g.fillTriangle(ex + 4 * k, y - 2 * k, ex + 17 * k, y - 4 * k + flap, ex + 5 * k, y + 5 * k);
      g.fillTriangle(ex + 9 * k, y + 1 * k, ex + 15 * k, y + 5 * k + flap * 0.6, ex + 5 * k, y + 5 * k);
      g.fillStyle(body); g.fillCircle(ex, y + 1 * k, 6.5 * k);
      g.fillTriangle(ex - 5 * k, y - 3 * k, ex - 3 * k, y - 10 * k, ex - 1 * k, y - 4 * k);
      g.fillTriangle(ex + 5 * k, y - 3 * k, ex + 3 * k, y - 10 * k, ex + 1 * k, y - 4 * k);
      g.fillStyle(0xff4d4d); g.fillCircle(ex - 2.5 * k, y, 1.5 * k); g.fillCircle(ex + 2.5 * k, y, 1.5 * k);
    }

    // Pip: copper hair in two round buns, pointed ears, blue tunic with a gold belt, a short bow on the side she aims
    drawPip(g, p, t) {
      if (p.hurt > 0 && Math.floor(p.hurt * 12) % 2 === 0) return; // blink while she cannot be hit
      const x = p.x * T, y = p.y * T, aim = L.shotDirection(p), d = L.DIRS[aim];
      const step = p.moving ? Math.sin(t * 18) * 1.5 * k : 0;
      g.fillStyle(0x000000, 0.3); g.fillEllipse(x, y + 12 * k, 20 * k, 6 * k);
      // legs
      g.fillStyle(0x3b2a1a); g.fillRect(x - 5 * k, y + 5 * k + step, 4 * k, 7 * k); g.fillRect(x + 1 * k, y + 5 * k - step, 4 * k, 7 * k);
      // tunic
      g.fillStyle(0x2f6fd6); g.fillTriangle(x - 10 * k, y + 8 * k, x + 10 * k, y + 8 * k, x, y - 6 * k); g.fillRect(x - 7 * k, y - 4 * k, 14 * k, 10 * k);
      g.fillStyle(0xf2c14e); g.fillRect(x - 7 * k, y + 2 * k, 14 * k, 2 * k);
      // head and ears
      const skin = 0xf2c9a0;
      g.fillStyle(skin);
      g.fillTriangle(x - 7 * k, y - 11 * k, x - 13 * k, y - 15 * k, x - 6 * k, y - 7 * k);
      g.fillTriangle(x + 7 * k, y - 11 * k, x + 13 * k, y - 15 * k, x + 6 * k, y - 7 * k);
      g.fillCircle(x, y - 10 * k, 7 * k);
      // hair: two buns on top, a fringe when she faces down or sideways
      const hair = 0xc8552a;
      g.fillStyle(hair); g.fillCircle(x - 6 * k, y - 17 * k, 4 * k); g.fillCircle(x + 6 * k, y - 17 * k, 4 * k);
      if (aim === 'up') g.fillCircle(x, y - 11 * k, 7 * k);
      else { g.fillRect(x - 7 * k, y - 17 * k, 14 * k, 5 * k); }
      // eyes
      if (aim !== 'up') {
        g.fillStyle(0x1a1a2e);
        if (aim === 'down') { g.fillRect(x - 4 * k, y - 10 * k, 2 * k, 3 * k); g.fillRect(x + 2 * k, y - 10 * k, 2 * k, 3 * k); }
        else g.fillRect(x + d.x * 3 * k - 1 * k, y - 10 * k, 2 * k, 3 * k);
      }
      // the magic staff replaces the bow while she holds it
      if (p.power === 'beam') {
        const sx = x + (d.x ? d.x * 11 : 9) * k, sy = y + (d.y ? d.y * 6 : 0) * k;
        g.lineStyle(3 * k, 0x6b4220); g.lineBetween(sx, sy + 10 * k, sx, sy - 12 * k);
        g.fillStyle(0x7a3cff, 0.35 + 0.2 * Math.sin(t * 10)); g.fillCircle(sx, sy - 14 * k, 6 * k);
        g.fillStyle(0x07020f); g.fillCircle(sx, sy - 14 * k, 3.5 * k);
        return;
      }
      // bow (it glows when she has a power-up)
      const bx = x + d.x * 12 * k, by = y - 2 * k + d.y * 10 * k, ang = Math.atan2(d.y, d.x);
      if (p.power) { g.fillStyle(p.power === 'explosive' ? 0xff8a3d : 0x4fd6c8, 0.3 + 0.15 * Math.sin(t * 8)); g.fillCircle(bx, by, 11 * k); }
      g.lineStyle(2.5 * k, 0x8a5a2b);
      g.beginPath(); g.arc(bx, by, 9 * k, ang - 1.2, ang + 1.2); g.strokePath();
      g.lineStyle(1 * k, 0xf8ecd6);
      g.lineBetween(bx + Math.cos(ang - 1.2) * 9 * k, by + Math.sin(ang - 1.2) * 9 * k, bx + Math.cos(ang + 1.2) * 9 * k, by + Math.sin(ang + 1.2) * 9 * k);
    }
  }

  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W, height: H,
    backgroundColor: '#0b0d14',
    scale: { mode: Phaser.Scale.NONE },
    render: { antialias: true },
    banner: false,
    scene: RoomScene,
  });
})();
