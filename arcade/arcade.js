// The Arcade page: the room with the machines. Shows your coins, takes a coin for 3 credits on a machine,
// and sends you to that machine's own page to play. Coins and credits are handled by cabinet.js.
// The cabinets are the ones drawn for the free site (branch arcade-site), with the coin slot working again (Dec 31).
// Every picture on the screens is drawn in code (no art files), and all of it is our own.
(function () {
  'use strict';
  var A = window.ARCADE; if (!A || !A.onChange) return;
  var $ = function (id) { return document.getElementById(id); };
  var cabs = [].slice.call(document.querySelectorAll('.cab'));
  var err = '';          // what went wrong with the last coin, shown under the sign until the next one
  var two = function (n) { return (n < 10 ? '0' : '') + n; };

  function render() {
    var ok = A.ready && A.signedIn && !A.closed;
    $('wallet').innerHTML = ok ? A.coinSvg + A.coins + ' <small>' + (A.coins === 1 ? 'coin' : 'coins') + '</small>' : '';
    var say = $('say'), bad = false;
    if (!A.ready) say.textContent = 'Warming up…';
    else if (A.closed) { say.textContent = 'The machines are dark. ' + A.closed; bad = true; }
    else if (!A.signedIn) say.innerHTML = 'The machines take Motley52 coins. <a href="../">Sign in at the card table</a> to play.';
    else if (err) { say.textContent = err; bad = true; }
    else if (A.coins < 1 && !cabs.some(function (c) { return A.credits[c.getAttribute('data-machine')] > 0; })) say.textContent = 'Your wallet is empty. Win at the card table to earn coins.';
    else say.textContent = '1 coin buys ' + A.plural(A.perCoin, 'credit', 'credits') + '. The top three scores hold the trophies.';
    say.classList.toggle('bad', bad);

    cabs.forEach(function (cab) {
      var m = cab.getAttribute('data-machine'), n = A.credits[m] || 0;
      var slot = cab.querySelector('.slot'), play = cab.querySelector('.act.play');
      cab.querySelector('.led .n').textContent = ok ? two(n) : '--';
      cab.querySelector('.board').innerHTML = ok ? A.boardHtml(m) : '';
      cab.classList.toggle('noscores', !ok); // signed out or closed: the screens just keep playing
      cab.querySelector('.blink').textContent = !ok ? '' : n > 0 ? 'PRESS PLAY' : 'INSERT COIN';
      var canCoin = ok && !A.busy && A.coins > 0;
      slot.disabled = !canCoin;
      slot.setAttribute('aria-label', 'Insert a coin in ' + A.machines[m] + ': 1 coin for ' + A.plural(A.perCoin, 'credit', 'credits'));
      // with no credits here, the big button drops the coin; with some, it plays
      var needs = ok && n < 1;
      play.classList.toggle('gold', needs); play.classList.toggle('off', !ok || (needs && !canCoin));
      play.setAttribute('aria-disabled', String(!ok || (needs && !canCoin)));
      play.innerHTML = needs ? (A.busy === 'coin:' + m ? 'Clink…' : A.coinSvg + ' Insert coin') : 'Play';
    });
  }
  function coin(cab) {
    var m = cab.getAttribute('data-machine'); err = '';
    A.insertCoin(m).then(function () {
      A.blip();
      cab.classList.remove('paid'); void cab.offsetWidth; cab.classList.add('paid'); // play the coin drop again from the top
      setTimeout(function () { cab.classList.remove('paid'); }, 900);
    }, function (e) { err = e.message; render(); });
  }
  cabs.forEach(function (cab) {
    cab.querySelector('.slot').addEventListener('click', function () { if (!this.disabled) coin(cab); });
    cab.querySelector('.act.play').addEventListener('click', function (e) {
      if (this.classList.contains('off')) return e.preventDefault();
      if (this.classList.contains('gold')) { e.preventDefault(); coin(cab); }
    });
  });
  A.onChange(render);

  // every machine's screen cuts to its high scores now and then, like a real cabinet: about 6 seconds of the
  // game, then about 3 of the top three
  var floor = document.querySelector('.floor');
  (function cycle(show) {
    floor.classList.toggle('showscores', show);
    setTimeout(function () { cycle(!show); }, show ? 3200 : 6000);
  })(false);

  // ---------- the screens: a little of each game, looping ----------
  var W = 96, H = 112;
  function px(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); }

  function trebuchet(c, t) {
    px(c, 0, 0, W, 30, '#0c1424'); px(c, 0, 18, W, 12, '#141f38');
    px(c, 72, 6, 9, 9, '#f3edd2'); px(c, 75, 8, 3, 3, '#d8d0ae');                       // the moon
    for (var i = 0; i < 9; i++) px(c, (i * 37) % W, (i * 13) % 16, 1, 1, '#ffffffaa'); // stars
    px(c, 0, 30, W, 68, '#1c3323');
    for (var r = 0; r < 7; r++) px(c, 0, 36 + r * 10, W, 1, '#22402b');
    [[10, 34], [44, 32], [80, 36], [26, 44], [62, 42]].forEach(function (g) { px(c, g[0], g[1], 5, 6, '#6c7280'); px(c, g[0] + 1, g[1] - 1, 3, 1, '#6c7280'); });
    // the horde shuffles down the hill
    for (var z = 0; z < 8; z++) {
      var x = 6 + ((z * 29) % 84), y = 34 + ((t * (5 + z % 3) + z * 17) % 58), sway = Math.sin(t * 3 + z) > 0 ? 1 : 0;
      px(c, x, y, 3, 3, '#8fd06a'); px(c, x, y + 3, 3, 4, '#3d2f4a'); px(c, x - 2 + sway, y + 3, 2, 1, '#8fd06a'); px(c, x + 3 - sway, y + 4, 2, 1, '#8fd06a');
      px(c, x, y + 7, 1, 2, '#2a2033'); px(c, x + 2, y + 7, 1, 2, '#2a2033');
    }
    // the wall and the trebuchet
    px(c, 0, 98, W, 14, '#4f4a45'); for (var b = 0; b < 8; b++) px(c, b * 12 + 5, 98, 1, 14, '#3a3632');
    px(c, 0, 98, W, 1, '#7b746c');
    var tx = 48 + Math.sin(t * 0.7) * 24, cyc = (t % 2.8) / 2.8, arm = cyc < 0.15 ? -1 : 1;
    px(c, tx - 7, 104, 14, 3, '#7a4a22'); px(c, tx - 1, 96, 2, 9, '#5a3416');
    px(c, tx - 6 * arm, 94, 7, 2, '#a86a34'); px(c, tx + (arm > 0 ? 1 : -6), 96, 5, 2, '#a86a34');
    px(c, tx - 11, 103, 3, 4, '#5f8f3a'); px(c, tx + 8, 103, 3, 4, '#5f8f3a');          // the orcs
    // one rock, up the hill and down again
    if (cyc >= 0.15 && cyc < 0.6) {
      var p = (cyc - 0.15) / 0.45, ry = 94 - p * 42, s = 2 + Math.round(Math.sin(p * Math.PI) * 3);
      px(c, tx - s / 2, ry - Math.sin(p * Math.PI) * 10, s, s, '#b9b2a6');
    } else if (cyc >= 0.6 && cyc < 0.75) {
      var q = (cyc - 0.6) / 0.15, rad = 3 + q * 9;
      c.strokeStyle = 'rgba(255,224,138,' + (1 - q) + ')'; c.lineWidth = 2; c.beginPath(); c.arc(tx, 52, rad, 0, 7); c.stroke();
    }
  }

  function pizza(c, t) {
    px(c, 0, 0, W, H, '#3a2212'); px(c, 0, 0, W, 12, '#1d0f07');
    for (var l = 0; l < 4; l++) {
      var x = l * 24;
      px(c, x + 6, 2, 12, 10, '#0b0603'); px(c, x + 7, 3, 10, 9, '#f2c14e33');           // the doors
      px(c, x + 13, 14, 8, 80, '#7a4f2a'); px(c, x + 13, 14, 1, 80, '#9a6a3a');           // the tables
      if (l) px(c, x, 12, 1, 84, '#2a1709');
      // a guest walking down, with what they want over their head
      var gy = 14 + ((t * 6 + l * 31) % 70), hue = ['#7ec4f0', '#e5484d', '#9be36a', '#d9a3ff'][l];
      px(c, x + 5, gy, 4, 4, '#f1c9a0'); px(c, x + 4, gy + 4, 6, 6, hue); px(c, x + 5, gy + 10, 1, 2, '#1d0f07'); px(c, x + 8, gy + 10, 1, 2, '#1d0f07');
      if (l % 2) { px(c, x + 5, gy - 6, 4, 4, '#e8b04a'); px(c, x + 6, gy - 5, 1, 1, '#b81e23'); px(c, x + 7, gy - 3, 1, 1, '#b81e23'); }
      else { px(c, x + 5, gy - 6, 3, 4, '#f2c14e'); px(c, x + 5, gy - 7, 3, 1, '#fff'); px(c, x + 8, gy - 5, 1, 2, '#f2c14e'); }
    }
    px(c, 0, 96, W, 16, '#5a3a1c'); px(c, 0, 96, W, 2, '#a8763c');
    var lane = Math.floor(t / 1.6) % 4, f = (t % 1.6) / 1.6, cx = lane * 24 + 14;
    px(c, cx, 100, 5, 4, '#f1c9a0'); px(c, cx - 1, 96, 7, 4, '#fff'); px(c, cx - 1, 104, 7, 6, '#f8ecd6'); // the cook
    if (f > 0.25) { var py = 92 - (f - 0.25) / 0.75 * 60; px(c, cx, py, 6, 6, '#e8b04a'); px(c, cx + 1, py + 1, 1, 1, '#b81e23'); px(c, cx + 3, py + 3, 1, 1, '#b81e23'); px(c, cx + 4, py + 1, 1, 1, '#b81e23'); }
  }

  function labyrinth(c, t) {
    // a little stone labyrinth: the Idiot runs his loop, a Minotaur follows a few steps behind, the exit glows
    px(c, 0, 0, W, H, '#221a2c');
    var M = ['111111111111', '100000100001', '101110101101', '101000001001', '101011111011', '100010000001',
             '111010111101', '100000100001', '101111101101', '100000001001', '111111111111'];
    var S = 8, ox = 0, oy = 12;
    for (var r = 0; r < M.length; r++) for (var q = 0; q < 12; q++) {
      if (M[r][q] === '1') { px(c, ox + q * S, oy + r * S, S, S, '#5a4c6a'); px(c, ox + q * S, oy + r * S, S, 1, '#7a6a8c'); }
      else px(c, ox + q * S, oy + r * S, S, S, (q + r) % 2 ? '#2c2236' : '#30263a');
    }
    px(c, 0, 0, W, 12, '#140e1a'); px(c, 4, 4, 5, 4, '#ffb23c'); px(c, 12, 4, 5, 4, '#ffb23c'); // score lamps
    var ex = ox + 10 * S, ey = oy + 9 * S, glow = 0.5 + 0.5 * Math.sin(t * 3);
    px(c, ex + 1, ey + 1, 6, 6, 'rgba(255,214,90,' + (0.5 + glow * 0.5) + ')');                      // the exit
    if (!labyrinth.loop) { // a walk through every open square and back, made once: depth first from the top left corner
      var seen = {}, walk = [];
      (function go(x, y) {
        seen[x + ',' + y] = 1; walk.push([x, y]);
        [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (d) {
          var nx = x + d[0], ny = y + d[1];
          if (M[ny] && M[ny][nx] === '0' && !seen[nx + ',' + ny]) { go(nx, ny); walk.push([x, y]); }
        });
      })(1, 1);
      labyrinth.loop = walk;
    }
    var loop = labyrinth.loop;
    function at(k) { var n = loop.length, f = ((k % n) + n) % n, i = Math.floor(f), a = loop[i], b = loop[(i + 1) % n], u = f - i; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; }
    var me = at(t * 2.2), bull = at(t * 2.2 - 3.5);
    var mx = ox + me[0] * S + 1, my = oy + me[1] * S + 1;
    px(c, mx, my, 6, 6, '#ffd23f'); px(c, mx + 1, my + 2, 1, 1, '#2a1d00'); px(c, mx + 4, my + 1, 1, 1, '#2a1d00'); px(c, mx + 2, my + 4, 3, 1, '#e0457a'); // the Idiot
    var bx = ox + bull[0] * S + 1, by = oy + bull[1] * S + 1;
    px(c, bx, by + 1, 6, 5, '#8a4a2a'); px(c, bx - 1, by, 2, 2, '#f0e0b0'); px(c, bx + 5, by, 2, 2, '#f0e0b0'); px(c, bx + 2, by + 5, 2, 1, '#e2b04a'); // the Minotaur and its ring
  }

  function fullhouse(c, t) {
    // Grand Pip Falls: water pours off a ledge, cards come down with it, and a full row goes gold and washes away
    px(c, 0, 0, W, H, '#0c1c22'); px(c, 8, 4, 80, 104, '#1f7f96'); px(c, 8, 56, 80, 52, '#17667e');
    for (var g = 1; g < 5; g += 2) px(c, 8 + g * 16, 4, 16, 104, '#1a6f86');
    for (var k = 0; k < 22; k++) { var sy = ((k * 37 + t * (38 + k % 5 * 9)) % 124) - 14; px(c, 9 + (k * 23) % 78, 4 + Math.max(0, sy), 1, Math.max(0, Math.min(sy + 12, 104) - Math.max(0, sy)), k % 3 ? '#8fd6e4' : '#e9fbff'); }
    for (var e = 0; e < 10; e++) px(c, 8 + e * 8, 4, 8, 2 + ((e + Math.floor(t * 4)) % 2), '#f2fdff'); // foam at the lip
    function card(x, y, red, k) { px(c, x, y, 14, 16, '#f8f0dc'); px(c, x + 2, y + 2, 4, 5, red ? '#d3323a' : '#1a1a24'); px(c, x + 7, y + 8, 5, 5, red ? '#d3323a' : '#1a1a24'); if (k) px(c, x + 9, y + 7, 1, 7, red ? '#d3323a' : '#1a1a24'); }
    for (var z = 0; z < 5; z++) { px(c, 8 + z * 16, 92, 15, 16, '#6b7a80'); px(c, 9 + z * 16, 92, 11 - z % 3 * 2, 2, '#6f9a4e'); px(c, 12 + z * 16, 99, 6, 1, '#3d4a50'); } // mossy rocks in the pool
    var u = t % 5, n = Math.min(5, Math.floor(u / 0.8) + 1), won = u > 4.2;
    for (var i = 0; i < n; i++) { var f = Math.min(1, (u - i * 0.8) / 0.7), y = -18 + f * 92; if (won && Math.floor(u * 10) % 2) px(c, 7 + i * 16, 73, 16, 18, '#ffd23f'); else card(8 + i * 16, y, i % 2, i > 2); }
    for (var m = 0; m < 8; m++) px(c, 6 + m * 11 + Math.floor(Math.sin(t * 2 + m) * 2), 86 + (m + Math.floor(t * 3)) % 3, 9, 3, m % 2 ? '#e9fbff' : '#bfeaf2'); // mist
    if (won) { px(c, 24, 40, 48, 12, '#ffd23f'); px(c, 28, 44, 40, 4, '#7a4a00'); }
  }

  var scenes = { fullhouse: fullhouse, trebuchet: trebuchet, pizza: pizza, labyrinth: labyrinth };
  var screens = cabs.map(function (cab) { return { c: cab.querySelector('.screen').getContext('2d'), draw: scenes[cab.getAttribute('data-machine')] }; });
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lastDraw = 0;
  function frame(now) {
    if (!document.hidden && now - lastDraw > 80) { // about 12 pictures a second, like an old cabinet
      lastDraw = now;
      for (var i = 0; i < screens.length; i++) if (screens[i].draw) screens[i].draw(screens[i].c, still ? 1.2 : now / 1000);
    }
    if (!still) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
