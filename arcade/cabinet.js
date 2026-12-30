// The Motley52 Arcade on its own address (arcade.motley52.com): free play, no account.
// Stands in for the card game's arcade/cabinet.js with the same calls, so the machines' own code is unchanged:
//   ARCADE.cabinet(machine, go)  draws the Start button, returns the function to call to start; .over(score), .best()
// The best three scores on each machine are kept on this device only (localStorage). Nothing is sent anywhere.
(function () {
  'use strict';
  var TROPHY = { trebuchet: 'zombie', pizza: 'beer', labyrinth: 'minotaur' }, METAL = ['gold', 'silver', 'bronze'];
  var here = document.currentScript.src, ROOT = here.slice(0, here.lastIndexOf('/arcade/') + 1);
  var A = { name: '', best: { trebuchet: 0, pizza: 0, labyrinth: 0 }, top: {}, listeners: [] };
  window.ARCADE = A;

  function load(m) {
    var t = []; try { t = JSON.parse(localStorage.getItem('arcade-top-' + m)) || []; } catch (e) { }
    if (!Array.isArray(t)) t = [];
    A.top[m] = t.filter(function (r) { return r && r.s > 0; }).slice(0, 3); A.best[m] = A.top[m].length ? A.top[m][0].s : 0;
  }
  A.reload = function () { for (var m in TROPHY) load(m); A.listeners.forEach(function (f) { f(A); }); };
  A.onChange = function (f) { A.listeners.push(f); f(A); };
  for (var k in TROPHY) load(k);
  window.addEventListener('pageshow', function (e) { if (e.persisted) A.reload(); });
  window.addEventListener('storage', A.reload);

  // your best three on a machine; now = the place the last game took, to light it up
  A.boardHtml = function (m, now) {
    var html = '';
    for (var i = 0; i < 3; i++) {
      var r = A.top[m][i], day = '';
      if (r) try { day = new Date(r.d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); } catch (e) { }
      html += '<li class="' + (now === i + 1 ? 'me' : '') + (r ? '' : ' open') + '"><img class="arc-tro" alt="' + METAL[i] + '" draggable="false" src="' + ROOT + 'emoji/trophy-' + TROPHY[m] + '-' + METAL[i] + '.svg">'
        + '<span>' + (r ? day : 'Open') + '</span><b>' + (r ? Math.round(r.s) : '') + '</b></li>';
    }
    return '<ol class="arc-board">' + html + '</ol>';
  };
  // the game just ended: keep the score if it makes the best three. Returns the place it took, or 0
  A.score = function (m, n) {
    n = Math.max(0, Math.round(+n || 0)); if (!n) return 0;
    var row = { s: n, d: Date.now() }, t = A.top[m].concat([row]).sort(function (a, b) { return b.s - a.s; }).slice(0, 3);
    A.top[m] = t; A.best[m] = t[0].s;
    try { localStorage.setItem('arcade-top-' + m, JSON.stringify(t)); } catch (e) { }
    return t.indexOf(row) + 1;
  };

  // a machine's own page: <div data-arc="Start"> in its start card, <div data-arc="Play again"> in its game over card
  A.cabinet = function (m, go) {
    var spots = [].slice.call(document.querySelectorAll('[data-arc]')), place = 0;
    function draw() {
      spots.forEach(function (el) {
        var label = el.getAttribute('data-arc'), html = '<button class="big" type="button">' + label + '</button>';
        if (label !== 'Start') html += (place === 1 ? '<p class="arc-note win">Your new best!</p>' : '') + A.boardHtml(m, place);
        el.innerHTML = html;
      });
    }
    spots.forEach(function (el) { el.addEventListener('click', function (e) { if (e.target.closest('button')) go(); }); });
    function start() { go(); }
    start.over = function (score) { place = A.score(m, score); draw(); };
    start.best = function () { return A.best[m]; };
    draw();
    return start;
  };
})();
