// Motley52 Tavern music. Three chiptunes by RandomMind (opengameart.org, CC0: free to use, no credit needed),
// played in order and then round again, only while the player is on the Tavern page.
// The fiddle at the top of the Tavern switches it on or off; the choice is remembered on this device (pkm-music).
// There is no way to pick a track, on purpose.
//
// The music goes through Web Audio (a gain node) instead of the audio element's own volume, because an iPhone
// ignores the element's volume: this way it fades in and out and sits under the game's sounds on every phone.
(function () {
  const TRACKS = ['music/old-tower-inn.mp3', 'music/minstrel-dance.mp3', 'music/bards-tale.mp3'];
  const KEY = 'pkm-music', VOL = 0.3, FADE = 1.2; // seconds
  const AC = window.AudioContext || window.webkitAudioContext;
  let on = false, here = false, i = 0, a = null, ctx = null, gain = null, fails = 0, stopTm = null;
  try { on = localStorage.getItem(KEY) === 'on'; } catch (e) { }

  function el() {
    if (a) return a;
    a = new Audio();
    a.preload = 'none';
    a.setAttribute('playsinline', '');
    a.addEventListener('ended', () => { i = (i + 1) % TRACKS.length; load(); go(); });
    a.addEventListener('playing', () => { fails = 0; });
    // a track that won't load is skipped; if none load, it stops trying until the next time it's switched on
    a.addEventListener('error', () => { if (++fails >= TRACKS.length) return; i = (i + 1) % TRACKS.length; load(); go(); });
    load();
    return a;
  }
  function load() { a.src = TRACKS[i]; }
  function graph() {
    if (ctx || !AC) return;
    try {
      ctx = new AC();
      gain = ctx.createGain(); gain.gain.value = 0;
      ctx.createMediaElementSource(el()).connect(gain); gain.connect(ctx.destination);
    } catch (e) { ctx = null; gain = null; }
  }
  function ramp(to) {
    if (!gain) { if (a) a.volume = to ? VOL : 0; return; }
    const t = ctx.currentTime, g = gain.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + FADE);
  }
  // start (or carry on) playing; on a phone this only works after a tap, so a refused start waits for the next one
  function go() {
    if (!on || !here || document.hidden || fails >= TRACKS.length) return;
    clearTimeout(stopTm);
    graph(); el();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => { });
    const p = a.play();
    if (p && p.catch) p.catch(() => { });
    ramp(VOL);
  }
  // fade out, then pause where it was, so coming back to the Tavern picks the tune up again
  function hush() {
    if (!a || a.paused) return;
    ramp(0);
    clearTimeout(stopTm);
    stopTm = setTimeout(() => { if (!(on && here && !document.hidden)) a.pause(); }, FADE * 1000 + 50);
  }
  function sync() { if (on && here && !document.hidden) go(); else hush(); }

  ['pointerdown', 'keydown', 'touchend'].forEach(ev => window.addEventListener(ev, () => { if (on && here && (!a || a.paused || (ctx && ctx.state === 'suspended'))) go(); }, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', sync);

  window.Music = {
    isOn: () => on,
    // the page tells it whether the player is in the Tavern right now (called on every render)
    here(b) { b = !!b; if (b === here) return; here = b; sync(); },
    toggle() {
      on = !on;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { }
      if (on) fails = 0;
      sync();
      return on;
    },
  };
})();
