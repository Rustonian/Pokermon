// The Motley52 Arcade (arcade.motley52.com): free play, no account, three initials for the top ten.
// Every machine's page calls:
//   ARCADE.cabinet(machine, go)  draws the Start and Play again buttons, returns the function to call to start; .over(score), .best()
// Your own best scores stay on this device. The shared boards (this week and all time) live in the database
// (supabase/free-scores.sql, address in config.js). If it can't be reached the machines play the same, without boards.
(function () {
  'use strict';
  var NAMES = { trebuchet: 'Trebuchet of the Dead', pizza: 'Pizza Tavern', labyrinth: 'Magic Labyrinth', fullhouse: 'Grand Pip Falls' };
  var cfg = window.ARCADE_CONFIG || {};
  var A = { name: '', names: NAMES, best: {}, boards: null, listeners: [] };
  window.ARCADE = A;

  // ---------- your own best, on this device ----------
  function load() {
    for (var m in NAMES) { var t = []; try { t = JSON.parse(localStorage.getItem('arcade-top-' + m)) || []; } catch (e) { } A.best[m] = (t[0] && +t[0].s) || 0; }
  }
  load();
  function changed() { A.listeners.forEach(function (f) { try { f(A); } catch (e) { } }); }
  A.onChange = function (f) { A.listeners.push(f); f(A); };
  window.addEventListener('pageshow', function (e) { if (e.persisted) { load(); changed(); A.refresh(); } });

  // ---------- the shared boards ----------
  function rpc(fn, args) {
    if (!cfg.url || !window.fetch) return Promise.reject(new Error('off'));
    var stop = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (stop) stop.abort(); }, 9000);
    return fetch(cfg.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}), signal: stop ? stop.signal : undefined })
      .then(function (r) { return r.json().then(function (d) { clearTimeout(tm); if (!r.ok) { var e = new Error((d && d.message) || 'off'); e.said = d && d.code === 'P0001'; throw e; } return d; }); });
  }
  A.refresh = function () { return rpc('arcade_free_boards').then(function (d) { A.boards = d; changed(); return d; }, function () { return null; }); };
  function placeOn(rows, n) { var i = 0; while (i < rows.length && rows[i].s >= n) i++; return i < 10 ? i + 1 : 0; }
  A.refresh();

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  var TH = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH', '9TH', '10TH'];
  A.rowsHtml = function (rows, upto, mine) {
    var h = '';
    for (var i = 0; i < upto; i++) { var r = rows[i]; h += '<li class="p' + (i + 1) + (mine === i + 1 ? ' me' : '') + (r ? '' : ' open') + '"><i>' + TH[i] + '</i><span>' + (r ? esc(r.i) : '---') + '</span><b>' + (r ? r.s : '') + '</b></li>'; }
    return '<ol class="hs-rows">' + h + '</ol>';
  };

  // ---------- the panel over the machine: signing your initials, and the boards ----------
  var pan = null, keys = null;
  function open(html) {
    if (!pan) { pan = document.createElement('div'); pan.className = 'hsp'; pan.setAttribute('role', 'dialog'); pan.setAttribute('aria-modal', 'true'); document.body.appendChild(pan); }
    pan.innerHTML = '<div class="hsb">' + html + '</div>'; return pan;
  }
  function close() { if (pan) pan.remove(); pan = null; keys = null; }
  // while the panel is up the keyboard belongs to it, not to the machine underneath
  ['keydown', 'keyup'].forEach(function (t) { window.addEventListener(t, function (e) {
    if (!pan || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Tab') return;
    e.stopImmediatePropagation(); if (t === 'keydown' && keys && keys(e)) e.preventDefault();
  }, true); });

  A.showBoards = function (m, mine, then) {
    var tab = mine && !mine.week && mine.all ? 'all' : 'week';
    function draw() {
      var b = A.boards && A.boards[m], p = open('<h2>' + NAMES[m] + '</h2><div class="hs-tabs"><button type="button" data-t="week">This week</button><button type="button" data-t="all">All time</button></div>'
        + (b ? A.rowsHtml(b[tab] || [], 10, mine && mine[tab]) : '<p class="hs-msg">The high scores can\'t be reached right now.</p>') + '<button class="hs-done" type="button">Done</button>');
      [].forEach.call(p.querySelectorAll('[data-t]'), function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-t') === tab); x.onclick = function () { tab = x.getAttribute('data-t'); draw(); }; });
      p.querySelector('.hs-done').onclick = done;
    }
    function done() { close(); if (then) then(); }
    draw(); if (!mine) A.refresh().then(function () { if (pan && keys === k) draw(); });
    function k(e) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { tab = tab === 'week' ? 'all' : 'week'; draw(); return true; }
      if ((e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') && !e.repeat) { done(); return true; }
    }
    keys = k;
  };

  // three letters, picked from the grid or typed. run is the game's number from the database
  function sign(m, score, run, place, then) {
    var ini = ''; try { ini = (localStorage.getItem('arcade-initials') || '').replace(/[^A-Z]/g, '').slice(0, 3); } catch (e) { }
    var cells = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(['◀', 'END']), at = ini.length === 3 ? 27 : 0, busy = false, msg = '';
    var rank = place.all ? TH[place.all - 1] + ' OF ALL TIME' : TH[place.week - 1] + ' THIS WEEK';
    var p = open('<h2 class="hs-new">New high score</h2><div class="hs-score">' + score + '</div><p class="hs-rank">' + rank + '</p><div class="hs-ini" aria-live="polite"><b></b><b></b><b></b></div><div class="hs-grid"></div><p class="hs-msg" role="status"></p><button class="hs-skip" type="button">Don\'t sign it</button>');
    var grid = p.querySelector('.hs-grid');
    cells.forEach(function (c, i) { var b = document.createElement('button'); b.type = 'button'; b.textContent = c; b.setAttribute('aria-label', c === '◀' ? 'Rub out' : c === 'END' ? 'End: save my initials' : c); if (i > 25) b.className = 'fn'; b.onclick = function () { at = i; pick(); }; grid.appendChild(b); });
    p.querySelector('.hs-skip').onclick = function () { if (!busy) { close(); then(); } };
    function draw() {
      [].forEach.call(p.querySelectorAll('.hs-ini b'), function (b, i) { b.textContent = ini[i] || '_'; b.className = i === ini.length ? 'on' : ''; });
      [].forEach.call(grid.children, function (b, i) { b.classList.toggle('at', i === at); b.disabled = busy; });
      p.querySelector('.hs-msg').textContent = msg;
    }
    function letter(c) { if (ini.length > 2) ini = ''; ini += c; if (ini.length === 3) at = 27; }
    function pick() {
      if (busy) return; msg = ''; var c = cells[at];
      if (c === '◀') ini = ini.slice(0, -1); else if (c !== 'END') letter(c); else if (ini.length < 3) msg = 'Three letters.'; else return save();
      blip(c === '◀' ? 330 : 660); draw();
    }
    function save() {
      busy = true; msg = 'Saving...'; draw(); try { localStorage.setItem('arcade-initials', ini); } catch (e) { }
      rpc('arcade_free_enter', { p_run: run, p_initials: ini, p_score: score }).then(function (d) {
        A.boards = d.boards; changed(); [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { blip(f); }, i * 90); });
        A.showBoards(m, { week: d.week, all: d.all }, then);
      }, function (e) { busy = false; msg = e.said ? e.message : "Couldn't save. Check your connection and hit END again."; if (e.said && /letters/.test(e.message)) { ini = ''; at = 0; } draw(); });
    }
    keys = function (e) {
      if (busy) return true;
      if (/^[a-z]$/i.test(e.key)) { msg = ''; letter(e.key.toUpperCase()); blip(660); draw(); return true; }
      var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (d) { at = (at + d + 28) % 28; draw(); return true; }
      if (e.key === 'Backspace') { ini = ini.slice(0, -1); draw(); return true; }
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { pick(); return true; }
    };
    draw();
  }

  // ---------- a machine's own page ----------
  // <div data-arc="Start"> in its start card, <div data-arc="Play again"> in its game over card (#overCard)
  A.cabinet = function (m, go) {
    var spots = [].slice.call(document.querySelectorAll('[data-arc]')), card = document.getElementById('overCard');
    var isBest = false, runP = null, owed = null, tm = 0;  // owed: a score that made the board and isn't signed yet
    function draw() {
      spots.forEach(function (el) {
        var l = el.getAttribute('data-arc');
        el.innerHTML = '<button class="big" type="button" data-go>' + l + '</button>' + (l !== 'Start' && isBest ? '<p class="arc-note win">Your new best!</p>' : '') + '<button class="arc-hs" type="button" data-hs>High scores</button>';
      });
    }
    function start() {
      if (pan) return; if (owed) { ask(); return; }
      clearTimeout(tm); isBest = false; runP = rpc('arcade_free_start', { p_machine: m }).catch(function () { return null; }); go();
    }
    spots.forEach(function (el) { el.addEventListener('click', function (e) { if (e.target.closest('[data-go]')) start(); else if (e.target.closest('[data-hs]')) { if (owed) ask(); else A.showBoards(m); } }); });
    function ask() { clearTimeout(tm); if (!owed || pan) return; var o = owed; owed = null; sign(m, o.score, o.run, o.place, function () { }); }
    // the game over card has come up: give it a moment, then ask for initials
    function soon() { if (owed && card && !card.classList.contains('hidden')) { clearTimeout(tm); tm = setTimeout(ask, 1100); } }
    if (card && window.MutationObserver) new MutationObserver(soon).observe(card, { attributes: true, attributeFilter: ['class'] });
    start.over = function (score) {
      score = Math.max(0, Math.round(+score || 0)); owed = null;
      isBest = score > A.best[m];
      if (isBest) { A.best[m] = score; try { localStorage.setItem('arcade-top-' + m, JSON.stringify([{ s: score, d: Date.now() }])); } catch (e) { } }
      draw(); if (!score || !runP) return;
      var mine = runP; runP = null;
      Promise.all([mine, A.refresh()]).then(function (r) {
        var b = r[1] && r[1][m]; if (!r[0] || !b) return;
        var place = { week: placeOn(b.week, score), all: placeOn(b.all, score) };
        if (place.week || place.all) { owed = { score: score, run: r[0], place: place }; soon(); }
      });
    };
    start.best = function () { return A.best[m]; };
    draw(); return start;
  };

  var ac = null;
  function blip(f) {
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.13); } catch (e) { }
  }
})();
