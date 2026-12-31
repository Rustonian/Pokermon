// The landing page at motley52.com: what a visitor sees before they play (Ruston, Dec 30, 2026).
//
// The game and this page share one address on purpose. Every saved home screen icon, invite link and notification already opens
// motley52.com, so app.js decides which of the two to show (see landDue there):
//   - the home screen app, invite links, saved games and signed-in players on a computer go straight to the game, as before
//   - a visitor who isn't signed in, and any phone browser without an invite, gets this page
// motley52.com/?decks=1 opens this page at the decks for anyone, signed in or not: that is the link to share when selling them.
//
// ---- Selling the decks ----
// Paste a checkout link (a Stripe payment link, for example) in `buy` and the price in `price`, and that deck's button becomes
// "Pre-order" and opens it. While `buy` is blank the button takes an email for the deck list instead, which arrives under
// You > Feedback (Admin), starting with "DECK LIST".
// On the Tarpit (PREVIEW) the buttons always show as pre-orders at the `trial` price and open a pretend checkout. motley52.com never does.
(function () {
  var PREVIEW = /^(tarpit\.motley52\.com|localhost)$|motley52-tarpit\.netlify\.app$/.test(location.hostname);
  var DECKS = [
    { id: 'classic', name: 'The Classic deck', price: '', buy: '', trial: 24 },
    { id: 'scifi', name: 'The Sci-fi deck', price: '', buy: '', trial: 24 },
    { id: 'next', name: 'The next deck' },
  ];
  var SOON = [['suburbia', 'Suburbia'], ['texas', 'Small Town Texas'], ['haunted', 'Haunted House'], ['office', 'Office Life']];
  var V = ((document.currentScript && document.currentScript.src || '').match(/[?&]v=(\d+)/) || [])[1] || '1';
  var root = null, api = null, seenDecks = false;
  var img = function (n, alt, c, w) { return '<img class="' + (c || 'lc') + '" src="/landing/' + n + '.webp?v=' + V + '" alt="' + (alt || '') + '" width="' + (w || 560) + '" height="' + Math.round((w || 560) * 1.4) + '" draggable="false">'; };
  var deck = function (id) { return DECKS.filter(function (d) { return d.id === id; })[0]; };
  var the = function (d) { return d.name.replace('The ', 'the '); };
  var onSale = function (d) { return !!d.buy || PREVIEW; };
  function deckBtn(id) {
    var d = deck(id);
    if (d.buy) return '<a class="cta gold" href="' + d.buy + '">Pre-order' + (d.price ? ' · ' + d.price : '') + '</a>';
    if (PREVIEW) return '<button class="cta gold" data-l="order" data-d="' + id + '">Pre-order · $' + d.trial + '</button>';
    return '<button class="cta gold" data-l="want" data-d="' + id + '">Tell me when I can buy it</button>';
  }
  function listForm() {
    return '<form class="lform" hidden><label for="lmail">Where should we write when <b data-lname>the Classic deck</b> is ready to order?</label>'
      + '<div class="lrow"><input id="lmail" type="email" required maxlength="120" autocomplete="email" inputmode="email" placeholder="you@example.com"><button class="cta gold" type="submit">Put me on the list</button></div>'
      + '<p class="lnote" role="status">We use it for deck news only.</p></form>';
  }
  function html(a) {
    var play = a.phone ? '<button class="cta gold" data-l="phone">Put it on my phone</button>'
      : '<button class="cta gold" data-l="play">' + (a.signedIn ? 'Open the game' : 'Play free online') + '</button>';
    var pre = onSale(deck('classic')) ? 'Pre-order a deck' : 'See the decks';
    var who = function (n, name, line) { return '<figure>' + img(n, name + ' card') + '<figcaption>' + line + '</figcaption></figure>'; };
    return '<div class="land">'
      + '<header class="lhead"><button class="lmark" data-l="top" aria-label="Motley52, back to the top"><span>M</span>Motley52</button><nav>'
      + '<button data-l="ways">Ways to play</button><button data-l="decks">Decks</button><button data-l="phone">On your phone</button></nav>'
      + (a.phone ? '<button class="lsign" data-l="phone">Get the game</button>' : a.signedIn ? '<button class="lsign" data-l="play">Open the game</button>' : '<button class="lsign" data-l="sign">Sign in</button>') + '</header>'

      + '<section class="lhero"><div class="lpitch"><h1>Outwit your friends with magic, cunning and one&nbsp;angry&nbsp;orc</h1>'
      + '<p>Motley52 is a battle card game for nerds and non-nerds. It runs on classic playing cards, so you already know half the deck.</p>'
      + '<div class="lbtns">' + play + '<button class="cta line" data-l="decks">' + pre + '</button></div></div>'
      + '<div class="lfan" aria-hidden="true">' + ['jester', 'dark-wizard', 'war-orc', 'grendel', 'frogzilla'].map(function (n) { return img(n); }).join('') + '</div></section>'

      + '<section class="lcrew"><div class="lintro"><h2>Some are mighty. Some are the Village Idiot.</h2>'
      + '<p>Every game deals you a new crew of five. You’ll pick a favorite, and it will let you down at the worst moment. That’s how one game turns into five.</p></div>'
      + '<div class="lcast">' + who('village-idiot', 'Village Idiot', 'His big move is falling on his face. It hurts him too.')
      + who('pixie', 'Pixie', 'Her best attack is called Tiny Punch. Go ahead, laugh.')
      + who('tavern-keeper', 'Tavern Keeper', 'Stew for her friends. A bar brawl for yours.')
      + who('feral-cats', 'Feral Cats', 'Nine lives. No loyalty.') + '</div></section>'

      + '<section class="lturn"><div class="lcopy"><h2>There’s serious math in here. Nobody has to know.</h2>'
      + '<p>Your playing cards power every attack, so each turn is a small, delicious problem. Spend the nine now, or save it? Heal the wizard, or let him burn?</p>'
      + '<p>You’ll count the odds, hide your plans and study your friend’s face, all on behalf of a frog the size of a building.</p>'
      + '<button class="cta line" data-l="video">Watch how to play</button></div>'
      + '<div class="ldemo"><div class="latt">' + img('9d', '9 of diamonds', 'lc p1', 360) + img('6c', '6 of clubs', 'lc p2', 360) + img('dark-wizard', 'Dark Wizard, with the 9 of diamonds and 6 of clubs attached', 'lc wz') + '</div>'
      + '<p class="lsum">9 + 6 = <b>fireball</b></p></div></section>'

      + '<section class="lbridge"><div class="lmix" aria-hidden="true">' + img('ks', '', 'lc', 360) + img('7h', '', 'lc', 360) + img('9d', '', 'lc', 360) + img('minotaur') + img('dragon') + '</div>'
      + '<div class="lcopy"><h2>The trading card game with no trading</h2>'
      + '<p>No booster packs. No rare cards to chase. No friend with a better binder. You both draw from the same deck, so all you can bring is nerve, luck and a plan.</p>'
      + '<p>And everyone knows a king beats a queen. So the nephew who lives for this stuff can sit down with the grandmother who’s been bluffing at cards for sixty years. Our money’s on her.</p></div></section>'

      + '<section class="lways" id="land-ways"><h2>Two ways to settle it</h2><div class="lgrid">'
      + '<article class="lway on"><div class="lpic"><img class="lgame" src="/landing/game.webp?v=' + V + '" alt="A game of Motley52 on a phone" width="600" height="1230" loading="lazy"></div><div><h3>Online</h3>'
      + '<p>For the friend who moved away. Send a challenge, take your turn at lunch, gloat by dinner. If nobody’s free, the computer always is.</p>'
      + '<p class="lneed">Free to play, on a phone or computer.</p>'
      + '<button class="cta gold" data-l="' + (a.phone ? 'phone">Put it on my phone' : 'play">' + (a.signedIn ? 'Open the game' : 'Play free online')) + '</button></div></article>'
      + '<article class="lway off"><div class="lpic ltable" aria-hidden="true"><div class="lbench far">' + img('zombie') + img('dark-wizard') + img('siren') + img('kraken') + '</div>'
      + '<div class="larena"><span class="far">' + img('ks', '', 'lc under', 360) + img('grendel') + '</span><span>' + img('7h', '', 'lc under', 360) + img('minotaur') + '</span></div>'
      + '<div class="lbench">' + img('war-orc') + img('pixie') + img('dragon') + img('jester') + '</div></div><div><h3>In person</h3>'
      + '<p>For game night, the cabin and the kitchen table. Nothing beats watching a friend’s face when the Minotaur walks in.</p>'
      + '<p class="lneed">One deck, any pack of playing cards, two players.</p>'
      + '<button class="cta gold" data-l="decks">' + pre + '</button></div></article></div></section>'

      + '<section class="ldecks" id="land-decks"><div class="lintro"><h2>Pick your crew</h2><p>One deck plays two. The playing cards can come from any pack in the house.</p></div>'
      + '<div class="lshop"><article><div class="lspread" aria-hidden="true">' + img('back-classic', '', 'lc', 420) + img('dragon') + img('war-orc') + '</div>'
      + '<h3>The Classic deck</h3><p>Wizards, orcs, a dragon and one Village Idiot. 36 characters and 19 Activity cards.</p>' + deckBtn('classic') + '</article>'
      + '<article><div class="lspread" aria-hidden="true">' + img('back-scifi', '', 'lc', 420) + img('little-green-men') + img('kaiju') + '</div>'
      + '<h3>The Sci-fi deck</h3><p>A kaiju, a space cowboy and little green men who attack with a Group Hug. 36 characters, and it unlocks the deck online.</p>' + deckBtn('scifi') + '</article></div>'
      + '<div class="lsoon"><h3>Coming soon</h3><ul>' + SOON.map(function (d) { return '<li>' + img('back-' + d[0], '', 'lc', 420) + '<b>' + d[1] + '</b></li>'; }).join('') + '</ul>'
      + '<button class="cta line" data-l="want" data-d="next">Tell me when the next one’s out</button></div>' + listForm() + '</section>'

      + '<section class="lphone" id="land-phone"><div class="lcopy"><h2>Keep a rematch in your pocket</h2><p>Save Motley52 to your home screen and it opens like any app. No app store needed.</p></div>'
      + '<div class="lhow">' + how(a) + '</div></section>'

      + '<footer class="lfoot"><p>Motley52. Made in Texas by a motley crew.</p><p><a href="/privacy.html">Privacy</a> <a href="/terms.html">Terms</a> <a href="mailto:hello@motley52.com">hello@motley52.com</a></p></footer></div>';
  }
  // the pretend checkout on the Tarpit: what a buyer does between the button and paying
  function order(id) {
    var d = deck(id), n = 1, el = api.sheet('<div class="lorder"><h3>Pre-order ' + the(d) + '</h3><div class="loline">' + img(id === 'scifi' ? 'back-scifi' : 'back-classic', '', 'lc', 420)
      + '<div><b>' + d.name + '</b><span>$' + d.trial + ' each</span><div class="lqty"><button aria-label="One fewer" data-n="-1">−</button><output>1</output><button aria-label="One more" data-n="1">+</button></div></div></div>'
      + '<p class="lototal"><span>Total before shipping</span><b></b></p><button class="btn" data-pay>Continue to payment</button><p class="muted" role="status">Pre-orders ship when the first print run is done.</p><button class="btn ghost" data-shut>Close</button></div>');
    var draw = function () { el.querySelector('output').textContent = n; el.querySelector('.lototal b').textContent = '$' + n * d.trial; };
    draw();
    el.querySelector('.lorder').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.n) { n = Math.max(1, Math.min(9, n + +b.dataset.n)); draw(); }
      else if (b.dataset.pay != null) el.querySelector('[role=status]').innerHTML = '<b>This is the Tarpit, so nothing was ordered.</b> On the live site, this step opens the real checkout.';
      else if (b.dataset.shut != null) api.shut();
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
