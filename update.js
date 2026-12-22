// Keeps every open copy of the game on the newest build.
//
// The site has no install step: a phone or tab keeps running whatever files it loaded, for as long as
// it stays open. After an update that means two players can be on different rules. This file asks the
// site which build is current (version.json, a one-line file) and reloads the page when this copy is older.
//
// When it asks: when the page opens, whenever the tab or app comes back to the front, and every 3 minutes.
// When it reloads by itself: on the home screen and other pages, and in a saved game with a friend while
//   you are waiting for their move (those games reopen by themselves from the address).
// When it asks first: any other moment in a game. A bar at the bottom says an update is ready; tapping it
//   reloads. It reloads by itself as soon as the game is over or you go back to the home screen.
//
// With every release: bump ?v= in index.html and poker/index.html, V in emoji.js and the number in version.json together.
// tests/run.js fails if they disagree.
(function () {
  var cur = document.currentScript && document.currentScript.src || '';
  var MINE = +((cur.match(/[?&]v=(\d+)/) || [])[1] || 0);
  if (!MINE || !window.fetch) return;
  var KEY = 'pkm-update', latest = MINE, lastAsk = 0, bar = null, watch = null;

  function tried() { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function reload() {
    try { sessionStorage.setItem(KEY, JSON.stringify({ v: latest, at: Date.now() })); } catch (e) { }
    location.reload();
  }
  // Is this a moment when reloading costs the player nothing?
  function safe() {
    var app = window.__pokermon; if (!app) return false;
    var el = document.activeElement;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.nodeName)) return false; // typing a name, password or feedback
    if (location.hash.length > 1) return false; // a sign-in or password reset link is being handled
    if (document.querySelector('.gw')) return false; // unwrapping a gift
    var over = document.getElementById('overlay'), sheet = document.getElementById('sheet');
    if (over && !over.classList.contains('hidden')) return false; // a coin flip or other pop-up is on screen
    if (!app.mode) return !sheet || sheet.classList.contains('hidden') || !sheet.querySelector('input, textarea, select'); // home screen, lists, tournament page
    var v = app.view;
    if (v && v.phase === 'over') return false; // let them read the result; leaving the game reloads
    if (app.mode !== 'cloud' || !v || v.phase !== 'play') return false;
    if (sheet && !sheet.classList.contains('hidden')) return false;
    if (app.cloud && (app.cloud.queue.length || app.cloud.saving || app.cloud.dirty)) return false; // a move of theirs is still being saved
    var pd = (v.pending || [])[0];
    return pd ? pd.player !== v.me : v.turn !== v.me; // only while waiting for the other player
  }
  function showBar() {
    if (bar) return;
    bar = document.createElement('button');
    bar.className = 'updbar'; bar.type = 'button';
    bar.textContent = 'New version ready. Tap to update.';
    bar.onclick = reload;
    document.body.appendChild(bar);
  }
  function act() {
    if (latest <= MINE) return;
    var t = tried();
    // if a reload did not bring the new build (the site can take a few minutes to serve it), do not loop: wait and offer the bar
    var justTried = t.v === latest && Date.now() - t.at < 180000;
    if (safe() && !justTried) return reload();
    showBar();
    if (!watch) watch = setInterval(function () { var u = tried(); if (safe() && !(u.v === latest && Date.now() - u.at < 180000)) reload(); }, 2000);
  }
  function ask(force) {
    var now = Date.now();
    if (!force && now - lastAsk < 45000) return act();
    lastAsk = now;
    fetch('version.json?t=' + now, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { var n = j && +j.v; if (n > latest) latest = n; act(); })
      .catch(function () { }); // offline or blocked: carry on with this copy and ask again later
  }
  ask(true);
  setInterval(function () { if (document.visibilityState !== 'hidden') ask(false); }, 180000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState !== 'hidden') ask(false); });
  window.addEventListener('focus', function () { ask(false); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) ask(true); });
  window.__pokermonUpdate = { mine: MINE, ask: ask, safe: safe, latest: function () { return latest; } };
})();
