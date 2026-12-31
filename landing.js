// The landing page at motley52.com: what a visitor sees before they play (Ruston, Dec 30, 2026).
//
// The game and this page share one address on purpose. Every saved home screen icon, invite link and notification already opens
// motley52.com, so app.js decides which of the two to show (see landDue there):
//   - the home screen app, invite links, saved games and signed-in players on a computer go straight to the game, as before
//   - a visitor who isn't signed in, and any phone browser without an invite, gets this page
// motley52.com/?decks=1 opens this page at the decks for anyone, signed in or not: that is the link to share when selling them.
//
// ---- Selling the decks ----
// Each deck comes as three sets (Ruston, Dec 30): the deck $19, with damage counters $24, and the full set with 52 playing cards $29, plus shipping.
// Paste a checkout link (a Stripe payment link, for example) for each set into the deck's `buy`: { deck: '', counters: '', full: '' }.
// Once a deck has all three, its button becomes "Pre-order from $19" and the set they pick opens its link. Until then the button takes an
// email for the deck list instead, which arrives under You > Feedback (Admin), starting with "DECK LIST".
// On the Tarpit (PREVIEW) the buttons always show as pre-orders and the last step is pretend. motley52.com never does that.
(function () {
  var PREVIEW = /^(tarpit\.motley52\.com|localhost)$|motley52-tarpit\.netlify\.app$/.test(location.hostname);
  var SETS = [
    { id: 'deck', name: 'Just the deck', price: 19, line: 'You’ll need to bring your own playing cards and track damage on paper.' },
    { id: 'counters', name: 'Deck and damage counters', price: 24, line: 'You’ll need to bring your own playing cards, and you’re ready for battle.' },
    { id: 'full', name: 'The full set', price: 29, line: 'You won’t need anything. You get the deck, damage counters and 52 playing cards. Open it and play.' },
  ];
  // the pop-up's picture for each set: set-<deck>-<set>.webp (1200 x 460). Swap in real photos by saving over those files.
  var SHOWN = { deck: '', counters: ' with damage counters', full: ' with damage counters and a pack of playing cards' };
  var DECKS = [
    { id: 'classic', name: 'The Classic deck', buy: { deck: '', counters: '', full: '' } },
    { id: 'scifi', name: 'The Sci-fi deck', buy: { deck: '', counters: '', full: '' } },
  ];
  var V = ((document.currentScript && document.currentScript.src || '').match(/[?&]v=(\d+)/) || [])[1] || '1';
  var root = null, api = null, seenDecks = false;
  var img = function (n, alt, c, w) { return '<img class="' + (c || 'lc') + '" src="/landing/' + n + '.webp?v=' + V + '" alt="' + (alt || '') + '" width="' + (w || 560) + '" height="' + Math.round((w || 560) * 1.4) + '" draggable="false">'; };
  var deck = function (id) { return DECKS.filter(function (d) { return d.id === id; })[0]; };
  var the = function (d) { return d.name.replace('The ', 'the '); };
  var linked = function (d) { return !!d.buy && SETS.every(function (x) { return d.buy[x.id]; }); };
  function deckBtn(id) {
    if (linked(deck(id)) || PREVIEW) return '<button class="cta gold" data-l="order" data-d="' + id + '">Pre-order from $' + SETS[0].price + '</button>';
    return '<button class="cta gold" data-l="want" data-d="' + id + '">Tell me when I can buy it</button>';
  }
  function listForm() {
    return '<form class="lform" hidden><label for="lmail">Where should we write when <b data-lname>the Classic deck</b> is ready to order?</label>'
      + '<div class="lrow"><input id="lmail" type="email" required maxlength="120" autocomplete="email" inputmode="email" placeholder="you@example.com"><button class="cta gold" type="submit">Put me on the list</button></div>'
      + '<p class="lnote" role="status">We use it for deck news only.</p></form>';
  }
  function html(a) {
    var online = '<button class="cta gold" data-l="' + (a.phone ? 'phone' : 'play') + '">Play online</button>';
    var cards = '<button class="cta line" data-l="decks">Play with real cards</button>';
    // product pictures: box-<deck>.webp. Swap in a real photo by saving it over that file (1200 x 900).
    var shot = function (n, alt, w, h) { return '<img class="lbox" src="/landing/box-' + n + '.webp?v=' + V + '" alt="' + alt + '" width="' + w + '" height="' + h + '" loading="lazy">'; };
    var item = function (id, line) { var d = deck(id); return '<article>' + shot(id, d.name + ' of Motley52 cards', 1200, 900) + '<div><h3>' + d.name + '</h3><p>' + line + '</p>' + deckBtn(id) + '</div></article>'; };
    return '<div class="land">'
      + '<header class="lhead"><button class="lmark" data-l="top" aria-label="Motley52, back to the top"><span>M</span>Motley52</button><nav>'
      + '<button data-l="ways">Ways to play</button><button data-l="decks">Decks</button><button data-l="phone">On your phone</button></nav>'
      + (a.phone ? '<button class="lsign" data-l="phone">Play online</button>' : a.signedIn ? '<button class="lsign" data-l="play">Open the game</button>' : '<button class="lsign" data-l="sign">Sign in</button>') + '</header>'

      + '<section class="lhero"><div class="lpitch"><h1>The battle card game that can get you punched by an&nbsp;orc</h1>'
      + '<p>Challenge your friends in a game of cunning, magic and brute. Power your team with traditional playing cards and knock out your opponent’s team before they get yours.</p>'
      + '<div class="lbtns">' + online + cards + '</div><button class="lwatch" data-l="video">Watch how to play</button></div>'
      + '<div class="ldemo"><div class="latt">' + img('5d', '5 of diamonds', 'lc p1', 360) + img('8c', '8 of clubs', 'lc p2', 360) + img('war-orc', 'War Orc, a Motley52 character card, with the 5 of diamonds and 8 of clubs attached behind him', 'lc wz') + '</div></div></section>'

      + '<section class="lways" id="land-ways"><h2>Two ways to play</h2><div class="lgrid">'
      + '<article class="lway"><div class="lpic"><img class="lgame" src="/landing/game.webp?v=' + V + '" alt="A game of Motley52 on a phone" width="600" height="1231"></div>'
      + '<div class="lwords"><h3>Online</h3><p>Duel a friend from anywhere, or take on the computer. It’s free.</p>' + online + '</div></article>'
      + '<article class="lway"><div class="lpic ltable" aria-hidden="true"><span>' + img('ks', '', 'lc under', 360) + img('grendel') + '</span><span>' + img('7h', '', 'lc under', 360) + img('minotaur') + '</span></div>'
      + '<div class="lwords"><h3>Real cards</h3><p>One deck, two players and any pack of playing cards.</p>' + cards.replace('line', 'gold') + '</div></article></div></section>'

      + '<section class="ldecks" id="land-decks"><div class="lintro"><h2>Play with real cards</h2><p>One deck is enough for two players. Just add a pack of playing cards.</p></div>'
      + '<div class="lshop">' + item('classic', 'Orcs, wizards, a dragon and one Village Idiot. 36 characters and 19 Activity cards.')
      + item('scifi', 'Little green men, a space cowboy and a kaiju. 36 characters, and it unlocks the deck online.') + '</div>'
      + listForm() + '</section>'

      + '<section class="lphone" id="land-phone"><div class="lcopy"><h2>' + (a.phone ? 'Play online' : 'Play on your phone') + '</h2><p>' + (a.phone ? 'Motley52 runs from your home screen. Add it once, then tap to play.' : 'Save Motley52 to your home screen and it opens like any app. No app store needed.') + '</p></div>'
      + '<div class="lhow">' + how(a) + '</div></section>'

      + '<footer class="lfoot"><p>Motley52. Made in Texas by a motley crew.</p><p><a href="/privacy.html">Privacy</a> <a href="/terms.html">Terms</a> <a href="mailto:hello@motley52.com">hello@motley52.com</a></p></footer></div>';
  }
  // pre-ordering: pick a set, then on to its checkout link. On the Tarpit there may be no link yet, so the last step only says so.
  function order(id) {
    var d = deck(id), el = api.sheet('<div class="lorder"><h3>Pre-order ' + the(d) + '</h3><div class="lsets">' + SETS.map(function (x) { return '<img data-set="' + x.id + '" src="/landing/set-' + id + '-' + x.id + '.webp?v=' + V + '" alt="' + d.name + SHOWN[x.id] + '" width="1200" height="460">'; }).join('') + '</div>'
      + '<fieldset><legend>Pick your set</legend>' + SETS.map(function (x, i) { return '<label><input type="radio" name="lset" value="' + x.id + '"' + (i === 0 ? ' checked' : '') + '><span><b>' + x.name + '</b><small>' + x.line + '</small></span><strong>$' + x.price + '</strong></label>'; }).join('') + '</fieldset>'
      + '<button class="btn" data-pay></button><p class="muted" role="status">Shipping is added at checkout.</p><button class="btn ghost" data-shut>Close</button></div>');
    var pick = function () { var v = el.querySelector('input:checked').value; return SETS.filter(function (x) { return x.id === v; })[0]; };
    var draw = function () { el.querySelector('[data-pay]').textContent = 'Continue · $' + pick().price + ' plus shipping'; el.querySelectorAll('[data-set]').forEach(function (i) { var on = i.dataset.set === pick().id; i.classList.toggle('on', on); i.setAttribute('aria-hidden', !on); }); };
    draw(); el.querySelector('fieldset').addEventListener('change', draw);
    el.querySelector('.lorder').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.shut != null) return api.shut();
      var url = d.buy[pick().id];
      if (url) location.href = url; else el.querySelector('[role=status]').innerHTML = '<b>This is the Tarpit, so nothing was ordered.</b> On the live site, this step opens the real checkout.';
    });
  }
  function how(a) {
    if (a.phone) return a.how + '<p class="lnote">Already added it? Open Motley52 from your home screen.</p>';
    return '<figure class="lqr"><img src="/landing/qr.svg?v=' + V + '" alt="QR code that opens motley52.com" width="180" height="180"><figcaption>Point your phone’s camera here</figcaption></figure>'
      + '<div class="los"><div><h3>iPhone</h3><ol><li>Tap <b>Share</b>. On newer iPhones, tap <b>•••</b> first.</li><li>Tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>.</li></ol></div>'
      + '<div><h3>Android</h3><ol><li>Open the browser menu, <b>⋮</b>.</li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Tap <b>Add</b> or <b>Install</b>.</li></ol></div></div>';
  }
  function go(id) {
    var el = id === 'top' ? root : root.querySelector('#land-' + id); if (!el) return;
    var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }
  function want(id) {
    var f = root.querySelector('.lform'), d = deck(id); if (!f) return;
    f.hidden = false; f.dataset.d = id; f.querySelector('label').hidden = false;
    f.querySelector('[data-lname]').textContent = the(d);
    f.querySelector('.lrow').hidden = false; f.querySelector('.lnote').textContent = 'We use it for deck news only.';
    f.scrollIntoView({ block: 'center', behavior: 'smooth' }); f.querySelector('input').focus({ preventScroll: true });
  }
  function click(e) {
    var b = e.target.closest('[data-l]'); if (!b) return;
    var k = b.dataset.l;
    if (k === 'play') api.play(); else if (k === 'sign') api.sign(); else if (k === 'video') api.video(); else if (k === 'install') api.install();
    else if (k === 'order') order(b.dataset.d); else if (k === 'want') want(b.dataset.d); else go(k);
  }
  function submit(e) {
    var f = e.target.closest('.lform'); if (!f) return; e.preventDefault();
    var note = f.querySelector('.lnote'), b = f.querySelector('.cta'), mail = f.querySelector('input').value.trim(), d = deck(f.dataset.d);
    b.disabled = true; note.textContent = 'Adding you…';
    api.list('DECK LIST: ' + mail + ' wants ' + the(d), { kind: 'deck-list', deck: d.id, email: mail }).then(function () {
      b.disabled = false; f.querySelector('.lrow').hidden = f.querySelector('label').hidden = true; note.textContent = 'You’re on the list. We’ll write to ' + mail + ' when ' + the(d) + ' is ready to order.';
    }, function () { b.disabled = false; note.innerHTML = 'That didn’t go through. Try again, or write to <a href="mailto:hello@motley52.com">hello@motley52.com</a>.'; });
  }
  // Draws the page once. The game redraws its screens often, so a redraw that changes nothing leaves the page alone
  // (a half-typed email and the scroll position stay put); only the install steps are refreshed when they change.
  window.MOTLEY_LAND = {
    show: function (app, a) {
      api = a; var key = [a.phone, a.signedIn].join();
      if (root && root.parentNode === app && root.dataset.k === key) {
        if (a.phone && root.dataset.how !== a.how) { root.dataset.how = a.how; root.querySelector('.lhow').innerHTML = how(a); }
        return;
      }
      app.innerHTML = html(a); root = app.firstChild; root.dataset.k = key; root.dataset.how = a.how || '';
      root.addEventListener('click', click); root.addEventListener('submit', submit);
      if (a.decks && !seenDecks) { seenDecks = true; setTimeout(function () { var el = root.querySelector('#land-decks'); if (el) el.scrollIntoView(); }, 60); }
    },
  };
})();
