// Motley52 notifications: "your turn" on the phone or computer, and the number on the app icon.
//
// Nothing here runs until a signed-in player switches notifications on (Profile, or the button on the
// home screen of the installed app). Switching on asks the browser for permission, starts sw.js in the
// background and saves this device's push address to the player's account (push_subs, section 12 of
// supabase/schema.sql). From then on the turn-push function can reach this device when the game is closed.
//
// Where it works: Android and desktop browsers anywhere; iPhone and iPad only from the home screen
// app (Add to home screen), iOS 16.4 or newer. state() says which case this device is in.
(function () {
  var ACCT = window.POKERMON_ACCT || {};
  var KEY = 'pkm-push';   // the account id this device has notifications switched on for
  var P = { onMessage: null };
  var synced = null, reg = null;

  function get() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function set(v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) { } }
  function installed() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function ios() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function able() { return !!(ACCT.enabled && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window); }
  function b64(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var raw = atob(s), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function sameKey(sub, key) {
    try {
      var a = new Uint8Array(sub.options.applicationServerKey), b = b64(key);
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    } catch (e) { return true; } // can't tell: keep the address we have
  }
  function register() {
    if (reg) return Promise.resolve(reg);
    return navigator.serviceWorker.register('sw.js').then(function () { return navigator.serviceWorker.ready; }).then(function (r) { reg = r; return r; });
  }
  // make sure this device has a push address made with the game's current key, and save it to the account
  function subscribe() {
    return register().then(function (r) {
      return Promise.all([r.pushManager.getSubscription(), ACCT.pushKey()]).then(function (x) {
        var sub = x[0], key = x[1];
        var fresh = function () { return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }); };
        if (sub && !sameKey(sub, key)) return sub.unsubscribe().then(fresh);
        return sub || fresh();
      });
    }).then(function (sub) { return ACCT.pushSave(sub.toJSON()).then(function () { return sub; }); });
  }

  // 'on' | 'off' | 'install' (iPhone: add to home screen first) | 'blocked' (switched off in the phone's settings) | 'none' (this browser can't)
  P.state = function () {
    if (!ACCT.enabled) return 'none';
    if (!able()) return ios() && !installed() ? 'install' : 'none';
    if (Notification.permission === 'denied') return 'blocked';
    var uid = ACCT.uid && ACCT.uid();
    return Notification.permission === 'granted' && uid && get() === uid ? 'on' : 'off';
  };
  // Call straight from a tap: phones only show the permission question in answer to one.
  P.enable = function () {
    if (!able()) return Promise.reject(new Error(ios() && !installed() ? 'Add Motley52 to your home screen first, then switch notifications on from there.' : 'This browser can not show notifications.'));
    var uid = ACCT.uid && ACCT.uid();
    if (!uid) return Promise.reject(new Error('Sign in first.'));
    return Promise.resolve(Notification.requestPermission()).then(function (perm) {
      if (perm !== 'granted') throw new Error(perm === 'denied' ? "Notifications are blocked for Motley52. Allow them in your phone's settings, then try again." : 'Notifications were not allowed.');
      return subscribe();
    }).then(function () { set(uid); synced = uid; }, function (e) {
      throw new Error(/^(Notifications|Sign in|Add Motley52|Can't reach)/.test(e && e.message || '') ? e.message : "Couldn't switch notifications on. Try again in a bit.");
    });
  };
  // stop notifications to this device for this account (the switch, and signing out)
  function drop(forget) {
    if (!able()) return Promise.resolve();
    return navigator.serviceWorker.getRegistration().then(function (r) { return r && r.pushManager.getSubscription(); }).then(function (sub) {
      if (!sub) return;
      return ACCT.pushDrop(sub.endpoint).catch(function () { }).then(function () { if (forget) return sub.unsubscribe().catch(function () { }); });
    }).catch(function () { });
  }
  P.disable = function () { set(''); synced = null; return drop(true); };
  P.signingOut = function () { synced = null; return P.state() === 'on' ? drop(false) : Promise.resolve(); }; // the switch stays on for when they sign back in
  // Once per sign-in on a device that is switched on: check the push address is still good and saved.
  P.sync = function () {
    var uid = ACCT.uid && ACCT.uid();
    if (!uid || synced === uid || !able() || get() !== uid) return;
    if (Notification.permission !== 'granted') { set(''); return; } // permission was taken away in settings
    synced = uid;
    subscribe().catch(function () { synced = null; });
  };
  // the number on the app icon (installed app only; other places ignore it)
  P.badge = function (n) {
    try {
      if (!navigator.setAppBadge) return;
      (n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(function () { });
    } catch (e) { }
  };
  // the game is in front of the player: any "your turn" notices still showing are old news
  P.clear = function () {
    if (!able() || P.state() !== 'on') return;
    navigator.serviceWorker.getRegistration().then(function (r) { return r && r.getNotifications ? r.getNotifications() : []; })
      .then(function (ns) { (ns || []).forEach(function (n) { n.close(); }); }).catch(function () { });
  };
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function (e) {
      var d = e.data || {};
      if (d.type === 'resub') { synced = null; P.sync(); }
      else if (P.onMessage) P.onMessage(d);
    });
  }
  window.POKERMON_PUSH = P;
})();
