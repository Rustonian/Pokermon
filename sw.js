// Motley52 notifications.
//
// This file runs in the background on a phone or computer where the player switched notifications on
// (push.js registers it; nobody else ever loads it). It does two things: shows "your turn" when the
// server sends one (or "X hurled a tomato at thee!", or "X mentions thee in the Tavern"), and opens that game
// (or the Tavern) when the notification is tapped.
//
// It never stores or serves the game's files, on purpose: there is no "fetch" handler here, so the game
// always loads fresh from the site and update.js keeps working exactly as before.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

function setBadge(n) {
  try {
    if (!self.navigator || !self.navigator.setAppBadge) return Promise.resolve();
    return (n > 0 ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge()).catch(function () { });
  } catch (e) { return Promise.resolve(); }
}
function windows() { return self.clients.matchAll({ type: 'window', includeUncontrolled: true }); }

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { }
  var tomato = d.k === 'tomato'; // someone threw a tomato (tomato-push): its own notification, and the app icon number stays as it is
  var mention = d.k === 'mention'; // someone @mentioned this player in the Tavern (mention-push)
  var duel = d.k === 'duel'; // someone took up this player's gauntlet, or said yes to them (mention-push)
  var tourney = d.k === 'tourney'; // a player-hosted tournament's notice (tourney-notice): opens its match, or its page (d.s, the slug)
  var tag = mention ? 'tavern-mention' : duel ? 'tavern-duel' : tourney ? 'tourney-' + (d.s || '') : (tomato ? 'tomato-' : 'game-') + (d.g || 'motley52');
  var scope = self.registration.scope;
  var opts = {
    body: d.b || "'Tis thy turn.", tag: tag, renotify: true,
    icon: scope + 'icons/icon-192.png', badge: scope + 'icons/badge-96.png',
    data: { url: scope + (mention ? '?tavern=1' : d.g ? '?game=' + d.g : duel ? '?tavern=1' : tourney && d.s ? '?tourney=' + encodeURIComponent(d.s) : ''), game: d.g || null, tavern: mention || (duel && !d.g), tourney: tourney ? d.s || null : null },
  };
  e.waitUntil(self.registration.showNotification(d.t || 'Motley52', opts).then(function () {
    if (tourney) return null; // stays up even with the game on screen; the app icon number is left alone
    return Promise.all([tomato || mention || duel ? null : setBadge(+d.n || 0), windows().then(function (list) {
      // the game is on screen right now: tell it, and take the notification straight back down
      var open = list.filter(function (c) { return c.visibilityState === 'visible'; });
      if (!open.length) return;
      open.forEach(function (c) { c.postMessage({ type: mention ? 'mention' : duel ? 'duel' : tomato ? 'tomato' : 'turn', game: d.g || null, from: d.f || null, missile: !!d.m }); });
      return self.registration.getNotifications({ tag: tag }).then(function (ns) { ns.forEach(function (n) { n.close(); }); });
    })]);
  }));
});

self.addEventListener('notificationclick', function (e) {
  var data = e.notification.data || {};
  var url = data.url || self.registration.scope;
  e.notification.close();
  e.waitUntil(windows().then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.focus) { c.postMessage({ type: 'open', game: data.game || null, tavern: !!data.tavern, tourney: data.tourney || null, url: url }); return c.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});

// the browser replaced this device's push address by itself: ask the page to save the new one next time it opens
self.addEventListener('pushsubscriptionchange', function (e) {
  e.waitUntil(windows().then(function (list) { list.forEach(function (c) { c.postMessage({ type: 'resub' }); }); }));
});
