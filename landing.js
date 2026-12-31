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
// "Buy" and opens it. While `buy` is blank the button takes an email for the deck list instead, which arrives under
// You > Feedback (Admin), starting with "DECK LIST".
(function () {
  var DECKS = [
    { id: 'classic', name: 'The Classic deck', price: '', buy: '' },
    { id: 'scifi', name: 'The Sci-fi deck', price: '', buy: '' },
  ];
  var V = ((document.currentScript && document.currentScript.src || '').match(/[?&]v=(\d+)/) || [])[1] || '1';
  var root = null, api = null, seenDecks = false;
  var img = function (n, alt, c, w) { return '<img class="' + (c || 'lc') + '" src="/landing/' + n + '.webp?v=' + V + '" alt="' + (alt || '') + '" width="' + (w || 560) + '" height="' + Math.round((w || 560) * 1.4) + '" draggable="false">'; };
  var deck = function (id) { return DECKS.filter(function (d) { return d.id === id; })[0]; };
  function deckBtn(id) {
    var d = deck(id);
    if (d.buy) return '<a class="cta gold" href="' + d.buy + '">Buy ' + d.name.replace('The ', 'the ') + (d.price ? ' · ' + d.price : '') + '</a>';
    return '<button class="cta ' + (id === 'classic' ? 'gold' : 'line') + '" data-l="want" data-d="' + id + '">Tell me when I can buy it</button>';
  }
  function listForm() {
    if (DECKS.every(function (d) { return d.buy; })) return '';
    return '<form class="lform" hidden><label for="lmail">Where should we write when <b data-lname>the Classic deck</b> goes on sale?</label>'
      + '<div class="lrow"><input id="lmail" type="email" required maxlength="120" autocomplete="email" inputmode="email" placeholder="you@example.com"><button class="cta gold" type="submit">Put me on the list</button></div>'
      + '<p class="lnote" role="status">We use it for deck news only.</p></form>';
  }
  function html(a) {
    var play = a.phone ? '<button class="cta gold" data-l="phone">Put it on my phone</button>'
      : '<button class="cta gold" data-l="play">' + (a.signedIn ? 'Open the game' : 'Play free online') + '</button>';
    return '<div class="land">'
      + '<header class="lhead"><button class="lmark" data-l="top" aria-label="Motley52, back to the top"><span>M</span>Motley52</button><nav>'
      + '<button data-l="ways">Ways to play</button><button data-l="decks">Decks</button><button data-l="phone">On your phone</button></nav>'
      + (a.phone ? '<button class="lsign" data-l="phone">Get the game</button>' : a.signedIn ? '<button class="lsign" data-l="play">Open the game</button>' : '<button class="lsign" data-l="sign">Sign in</button>') + '</header>'

      + '<section class="lhero"><div class="lpitch"><h1>Where a deck of cards can get you punched by an orc</h1>'
      + '<p>Motley52 is a card battle for two. Lead a team of five fantasy fighters, power their attacks with ordinary playing cards, and knock out your friend’s team before they get yours.</p>'
      + '<div class="lbtns">' + play + '<button class="cta line" data-l="decks">See the real decks</button></div></div>'
      + '<div class="lfan" aria-hidden="true">' + ['zombie', 'dark-wizard', 'war-orc', 'jester', 'kraken'].map(function (n) { return img(n); }).join('') + '</div></section>'

      + '<section class="lturn"><div class="lcopy"><h2>One turn, start to finish</h2>'
      + '<ol><li><b>Draw a playing card.</b> The same 52 you already know.</li>'
      + '<li><b>Attach one to a fighter.</b> Its value becomes pips, and pips pay for attacks. This wizard got a 9 last turn and a 6 now, so that’s 15.</li>'
      + '<li><b>Attack.</b> Fireball needs 15 pips. It does 40 damage and leaves the target burning.</li></ol>'
      + '<p>Knock out all five of your friend’s fighters and you win.</p>'
      + '<button class="cta line" data-l="video">Watch how to play</button></div>'
      + '<div class="ldemo"><div class="latt">' + img('9d', '9 of diamonds', 'lc p1', 360) + img('6c', '6 of clubs', 'lc p2', 360) + img('dark-wizard', 'Dark Wizard, with the 9 of diamonds and 6 of clubs attached', 'lc wz') + '</div>'
      + '<div class="lhit" aria-hidden="true"><b>40</b><span>Fireball</span></div></div></section>'

      + '<section class="lways" id="land-ways"><h2>Two ways to play</h2><div class="lgrid">'
      + '<article class="lway on"><div class="lpic"><img class="lgame" src="/landing/game.webp?v=' + V + '" alt="A game of Motley52 on a phone" width="600" height="1230" loading="lazy"></div><div><h3>Online</h3>'
      + '<p>Send a friend a link and duel from anywhere. Take your turn now or after lunch, and the game waits. No friend handy? Play the computer, or find a match in the Tavern.</p>'
      + '<p class="lneed">You need a free account and a phone or computer.</p>'
      + '<button class="cta gold" data-l="' + (a.phone ? 'phone">Put it on my phone' : 'play">' + (a.signedIn ? 'Open the game' : 'Play free online')) + '</button></div></article>'
      + '<article class="lway off"><div class="lpic ltable" aria-hidden="true"><div class="lbench far">' + img('zombie') + img('dark-wizard') + img('siren') + img('kraken') + '</div>'
      + '<div class="larena"><span class="far">' + img('ks', '', 'lc under', 360) + img('grendel') + '</span><span>' + img('7h', '', 'lc under', 360) + img('minotaur') + '</span></div>'
      + '<div class="lbench">' + img('war-orc') + img('pixie') + img('dragon') + img('jester') + '</div></div><div><h3>In person</h3>'
      + '<p>Same fighters, same attacks, across a real table. Look your friend in the eye while you send in the Minotaur. The main rules come first, with class matchups and poker hands as power-ups when you’re ready.</p>'
      + '<p class="lneed">You need one Motley52 deck, a pack of playing cards and two players.</p>'
      + '<button class="cta gold" data-l="decks">See the decks</button></div></article></div></section>'

      + '<section class="ldecks" id="land-decks"><div class="lbox"><div class="lspread" aria-hidden="true">' + img('back', '', 'lc', 360) + img('grendel') + img('pixie') + img('minotaur') + '</div>'
      + '<div class="lcopy"><h2>The Classic deck</h2><p>36 fighters and 19 Activity cards. One deck is enough for two players, and the playing cards can come from any pack you own.</p>'
      + '<p>' + (deck('classic').buy ? 'Shipped to your door.' : 'We’re testing the first printed cards now. Leave your email and you’ll hear when decks go on sale.') + '</p>' + deckBtn('classic')
      + '<div class="lnext"><h3>Next: the Sci-fi deck</h3><p>36 new fighters from the Space Bar. Buying it unlocks the deck online too.</p>' + deckBtn('scifi') + '</div>' + listForm() + '</div></div></section>'

      + '<section class="lphone" id="land-phone"><div class="lcopy"><h2>Save it to your phone</h2><p>There’s no app store download. Add Motley52 to your home screen and it opens full screen, with your games and turn alerts one tap away.</p></div>'
      + '<div class="lhow">' + how(a) + '</div></section>'

      + '<footer class="lfoot"><p>Motley52. Made in Texas by a motley crew.</p><p><a href="/privacy.html">Privacy</a> <a href="/terms.html">Terms</a> <a href="mailto:hello@motley52.com">hello@motley52.com</a></p></footer></div>';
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
    f.querySelector('[data-lname]').textContent = d.name.replace('The ', 'the ');
    f.querySelector('.lrow').hidden = false; f.querySelector('.lnote').textContent = 'We use it for deck news only.';
    f.scrollIntoView({ block: 'center', behavior: 'smooth' }); f.querySelector('input').focus({ preventScroll: true });
  }
  function click(e) {
    var b = e.target.closest('[data-l]'); if (!b) return;
    var k = b.dataset.l;
    if (k === 'play') api.play(); else if (k === 'sign') api.sign(); else if (k === 'video') api.video(); else if (k === 'install') api.install();
    else if (k === 'want') want(b.dataset.d); else go(k);
  }
  function submit(e) {
    var f = e.target.closest('.lform'); if (!f) return; e.preventDefault();
    var note = f.querySelector('.lnote'), b = f.querySelector('.cta'), mail = f.querySelector('input').value.trim(), d = deck(f.dataset.d);
    b.disabled = true; note.textContent = 'Adding you…';
    api.list('DECK LIST: ' + mail + ' wants ' + d.name.replace('The ', 'the '), { kind: 'deck-list', deck: d.id, email: mail }).then(function () {
      b.disabled = false; f.querySelector('.lrow').hidden = f.querySelector('label').hidden = true; note.textContent = 'You’re on the list. We’ll write to ' + mail + ' when ' + d.name.replace('The ', 'the ') + ' goes on sale.';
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
