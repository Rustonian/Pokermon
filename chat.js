// Motley52 chat kit (Dec 22): what the Tavern and a game's chat share, so a fix to one is a fix to both.
//   box()      the message box: grows as you type, with its icons inside, and a reply strip on top
//   wire()     makes a message box work: Enter sends, and what is typed is kept as a draft
//   queue()    sends messages one at a time in the background; the box is free the moment you hit Send
//   typers()   who is typing right now
//   gestures   hold a message, or swipe it to the right (phones)
//   arrivals() slides in only the messages that are new
// app.js decides what a message looks like and where it goes; nothing here knows about the game.
(function () {
  const ICO = {
    send: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 19V6M6 11.5 12 5.5l6 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    reply: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M10 6 4.5 11.5 10 17M5 11.5h8.5a6 6 0 0 1 6 6V19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const flat = s => String(s || '').replace(/[\r\n]+/g, ' ');

  // ---------- drafts: what is typed but not sent, and the message it answers. Kept per chat until the app is closed,
  // so a pop-up, a redraw, an update or a look at the board never loses it ----------
  const DKEY = 'pkm-drafts';
  let drafts = {}; try { drafts = JSON.parse(sessionStorage.getItem(DKEY)) || {}; } catch (e) { }
  function draft(key) { return drafts[key] || { t: '', re: null }; }
  function setDraft(key, d) {
    if (!key) return;
    const n = Object.assign({}, draft(key), d);
    if (n.t || n.re) drafts[key] = n; else delete drafts[key];
    try { sessionStorage.setItem(DKEY, JSON.stringify(drafts)); } catch (e) { }
  }

  // ---------- the message box ----------
  // o: id, ph (placeholder), aria, max, send (the attribute that carries the click), sendId, tools (icons before Send)
  function box(o) {
    return `<div class="cbox"><div class="crep hidden"></div><textarea id="${o.id}" class="cin" rows="1" maxlength="${o.max || 200}" placeholder="${esc(o.ph)}" aria-label="${esc(o.aria || o.ph)}" autocomplete="off" autocapitalize="sentences" enterkeyhint="send"></textarea>${o.tools || ''}<button type="button"${o.sendId ? ` id="${o.sendId}"` : ''} class="csend" aria-label="Send" title="Send" disabled ${o.send}>${ICO.send}</button></div>`;
  }
  function grow(i) { if (!i || !i.offsetParent) return; i.style.height = 'auto'; i.style.height = i.scrollHeight + 'px'; }
  // the box after its words were changed by the app: size, Send lit or not, the reply strip, the draft
  function sync(i) {
    if (!i) return;
    const b = i.closest('.cbox'), key = i._ckey; if (key) setDraft(key, { t: i.value });
    if (b) {
      const s = b.querySelector('.csend'), r = b.querySelector('.crep'), re = key && draft(key).re;
      if (s) s.disabled = !i.value.trim();
      if (r) {
        r.classList.toggle('hidden', !re);
        r.innerHTML = re ? `<span class="crepb"><b>Replying to ${esc(re.who)}</b><span>${esc(re.body)}</span></span><button type="button" class="crepx" aria-label="Don't reply">✕</button>` : '';
      }
    }
    grow(i);
  }
  // o: key (whose draft), send(text, re), input() after each change, keydown(e) true when it used the key
  function wire(i, o) {
    if (!i) return;
    i._ckey = o.key; i._cbusy = false; i.value = draft(o.key).t;
    const go = () => {
      const text = i.value.trim(); if (!text) return;
      const re = draft(o.key).re;
      i.value = ''; setDraft(o.key, { t: '', re: null }); sync(i); // free at once: the next message can be typed while this one goes out
      o.send(text, re);
    };
    i._csend = go;
    // a word still being put together (autocorrect, other languages) belongs to the keyboard: Enter finishes the word, not the message
    const composing = e => e.isComposing || e.keyCode === 229;
    i.onkeydown = e => {
      if (composing(e)) return;
      if (o.keydown && o.keydown(e)) return;
      if (e.key === 'Enter') { e.preventDefault(); go(); } else if (e.key === 'Escape') i.blur();
    };
    // some phone keyboards never say "Enter", they only ask for a new line
    i.onbeforeinput = e => { if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') { e.preventDefault(); if (!e.isComposing) go(); } };
    i.oninput = e => {
      if (!(e && e.isComposing) && /[\r\n]/.test(i.value)) { const at = i.selectionStart; i.value = flat(i.value); try { i.setSelectionRange(at, at); } catch (x) { } }
      sync(i); if (o.input) o.input(i);
    };
    const x = i.closest('.cbox'); if (x) x.querySelector('.crep').onclick = e => { if (e.target.closest('.crepx')) { setDraft(o.key, { re: null }); sync(i); } };
    sync(i);
  }
  function send(i) { if (i && i._csend) i._csend(); }
  function replyTo(i, re, still) { if (!i) return; setDraft(i._ckey, { re }); sync(i); if (still) return; try { i.focus({ preventScroll: true }); } catch (e) { } }
  // tapping an icon in the box, or a message, keeps the phone's keyboard as it is
  document.addEventListener('mousedown', e => { if (e.target.closest && (e.target.closest('.csend, .crepx, .gifbtn, .tthead button') || (finger && e.target.closest('.cmsg, .tmsg')))) e.preventDefault(); });

  // ---------- sending ----------
  // One message goes out at a time, in order, and shows in the chat right away. A message that fails stays, with its words,
  // until it is tried again or thrown away. Told to slow down, it waits and tries again by itself.
  // cfg: post(item) -> Promise of the new message's id; landed(item, id); changed(); lastId(); gap (ms between messages);
  //      arrived(item) -> Promise of true when a message that seemed to fail did get there after all
  const WAIT = 15000;
  let keys = 0;
  function queue(cfg) {
    const q = { items: [] }; let busy = false, last = 0;
    const has = it => q.items.includes(it);
    const land = (it, id) => { if (!has(it)) return; q.items = q.items.filter(x => x !== it); cfg.landed(it, id); cfg.changed(); };
    function next() {
      if (busy) return;
      const it = q.items.find(x => x.state === 'wait'); if (!it) return;
      busy = true;
      setTimeout(() => {
        if (!has(it)) { busy = false; return next(); }
        it.state = 'out'; it.after = cfg.lastId(); it.tries++;
        let done = false;
        const fin = err => {
          if (done) return; done = true; busy = false; last = Date.now(); clearTimeout(tm);
          if (err && has(it)) {
            if (/easy there|slow down/i.test(err.message || '') && it.tries < 6) { it.state = 'wait'; it.hold = Date.now() + 1500 * it.tries; }
            else { it.state = 'fail'; it.err = err.message || 'Not sent.'; }
            cfg.changed();
          }
          next();
        };
        const tm = setTimeout(() => fin(new Error('No answer from the server.')), WAIT);
        let p; try { p = Promise.resolve(cfg.post(it)); } catch (e) { p = Promise.reject(e); }
        p.then(id => { land(it, id); fin(); }, fin); // an answer that comes late still counts
      }, Math.max(0, last + (cfg.gap || 0) - Date.now(), (it.hold || 0) - Date.now()));
    }
    q.push = (text, re, extra) => { const it = Object.assign({ key: 'p' + (++keys), text, re: re || null, state: 'wait', tries: 0, at: Date.now() }, extra); q.items.push(it); cfg.changed(true); next(); return it; };
    q.retry = key => {
      const it = q.items.find(x => x.key === key && x.state === 'fail'); if (!it) return;
      const again = () => { if (!has(it)) return; it.state = 'wait'; it.tries = 0; it.hold = 0; cfg.changed(); next(); };
      it.state = 'check'; cfg.changed();
      (cfg.arrived ? cfg.arrived(it) : Promise.resolve(false)).then(yes => (yes ? land(it, null) : again()), again);
    };
    q.drop = key => { q.items = q.items.filter(x => !(x.key === key && x.state === 'fail')); cfg.changed(); };
    // what to draw after the real messages. One that has just shown up for real (isMine: newer, and mine) is left out
    q.show = isIn => q.items.filter(it => !((it.state === 'out' || it.state === 'fail') && isIn(it)));
    return q;
  }
  // under a message that isn't sent yet. "Sending" only appears if it takes a moment (style.css)
  function pendHtml(it) {
    return it.state === 'fail' ? `<span class="cstat bad" title="${esc(it.err)}">Not sent <button type="button" data-retry="${it.key}">Try again</button><button type="button" data-toss="${it.key}">Delete</button></span>`
      : '<span class="cstat going">Sending…</span>';
  }

  // ---------- who is typing ----------
  // say(): tell the others, at most every 2.5 seconds. in(id): someone else is; it wears off by itself after 5
  function typers(tell, changed) {
    const on = new Map(); let told = 0, tm = null;
    const sweep = () => { const now = Date.now(); let ch = false; on.forEach((t, id) => { if (t <= now) { on.delete(id); ch = true; } }); clearTimeout(tm); if (on.size) tm = setTimeout(sweep, 1000); if (ch) changed(); };
    return {
      say(text) { if (!text.trim()) return; if (Date.now() - told > 2500) { told = Date.now(); tell(); } },
      sent() { told = 0; },
      in(id) { const was = on.has(id); on.set(id, Date.now() + 5000); if (!was) changed(); clearTimeout(tm); tm = setTimeout(sweep, 1000); },
      out(id) { if (on.delete(id)) changed(); },
      ids() { return [...on.keys()]; },
      clear() { on.clear(); clearTimeout(tm); }
    };
  }
  const dots = '<span class="cdots" aria-hidden="true"><i></i><i></i><i></i></span>';

  // ---------- new messages slide in; ones already seen don't move when the list is redrawn ----------
  const seen = {};
  function arrivals(name, box, sel, attr) {
    const els = [...box.querySelectorAll(sel)], was = seen[name], now = new Set(els.map(el => el.getAttribute(attr)));
    if (was) els.forEach(el => { if (!was.has(el.getAttribute(attr))) el.classList.add('cnew'); });
    seen[name] = was ? new Set([...was, ...now].slice(-600)) : now;
  }
  function known(name, id) { if (seen[name]) seen[name].add(String(id)); }
  function forget(name) { delete seen[name]; }

  // ---------- redraw a list without rebuilding it ----------
  // Only the messages that changed are replaced; the rest, and every GIF, stay exactly as they are, and so does your place.
  // (Rebuilding the list made all its GIFs load again: each was a few pixels tall until it had, and the chat jumped.)
  function patch(box, html) {
    const t = document.createElement('template'); t.innerHTML = html;
    const next = [...t.content.children], old = new Map(), keyOf = n => n.getAttribute('data-k') || '~' + n._src;
    [...box.children].forEach(n => { if (n._src == null) n._src = n.outerHTML; const k = keyOf(n); if (old.has(k)) n.remove(); else old.set(k, n); });
    next.forEach(n => { n._src = n.outerHTML; });
    const keys = new Set(next.map(keyOf)), edge = box.getBoundingClientRect().top;
    const hold = [...box.children].find(n => n.getAttribute('data-k') && keys.has(n.getAttribute('data-k')) && !n.classList.contains('tstick') && n.getBoundingClientRect().bottom > edge), was = hold && hold.getBoundingClientRect().top;
    const hk = hold && hold.getAttribute('data-k');
    old.forEach((n, k) => { if (!keys.has(k)) { n.remove(); old.delete(k); } });
    let at = box.firstElementChild; const now = new Map();
    next.forEach(n => {
      const k = keyOf(n), p = old.get(k); old.delete(k);
      if (p && p._src === n._src) { now.set(k, p); if (p === at) at = at.nextElementSibling; else box.insertBefore(p, at); return; }
      box.insertBefore(n, at); now.set(k, n);
      if (p) {
        const gifs = [...p.querySelectorAll('.cgif')];
        n.querySelectorAll('.cgif').forEach(g => { const same = gifs.find(x => x.getAttribute('src') === g.getAttribute('src')); if (same) g.replaceWith(same); });
        if (p === at) at = at.nextElementSibling; p.remove();
      }
    });
    if (hold) { const d = now.get(hk).getBoundingClientRect().top - was; if (Math.abs(d) >= 1) box.scrollTop += d; }
  }

  // ---------- the reactions, Reply and Copy on a message ----------
  // They float over the chat, under the message or above it, whichever has room, so nothing else moves. The rest dims.
  const MENU = 156; // the bar's two rows of five, then Reply and Copy
  function menu(box, sel, id) {
    if (!box) return;
    const el = id == null ? null : box.querySelector(sel.replace('?', id));
    box.querySelectorAll('.rxpick').forEach(n => { if (n !== el) { n.classList.remove('rxpick'); n.style.removeProperty('--my'); } });
    box.classList.toggle('picking', !!el);
    if (!el || el.classList.contains('rxpick')) return;
    const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    const y = b.bottom - r.bottom >= MENU + 6 ? r.height + 6 : r.top - b.top >= MENU + 6 ? -MENU : Math.min(Math.max(b.top - r.top, 0) + 8, Math.max(0, b.bottom - r.top - MENU));
    el.style.setProperty('--my', Math.round(y) + 'px'); el.classList.add('rxpick');
  }

  // ---------- GIFs keep their space ----------
  // A GIF has a set size until it has loaded, then its own, remembered for next time. One that settles above what you are
  // looking at moves the list along with it.
  const GKEY = 'pkm-gifsize'; let gsize = {}; try { gsize = JSON.parse(localStorage.getItem(GKEY)) || {}; } catch (e) { }
  function fitGif(g, w, h) { const k = Math.min(1, 220 / w, 200 / h); g.style.width = Math.round(w * k) + 'px'; g.style.height = Math.round(h * k) + 'px'; }
  function gifs(box) { box.querySelectorAll('.cgif:not([style])').forEach(g => { const s = gsize[g.getAttribute('src')]; if (s) fitGif(g, s[0], s[1]); }); }
  function gifLoaded(g, box) {
    const w = g.naturalWidth, h = g.naturalHeight, src = g.getAttribute('src'); if (!w || !h) return;
    const a = g.getBoundingClientRect(), above = a.top < box.getBoundingClientRect().top;
    fitGif(g, w, h);
    if (box._end) box.scrollTop = box.scrollHeight; else if (above) box.scrollTop += g.getBoundingClientRect().height - a.height;
    if (!gsize[src]) { gsize[src] = [w, h]; const ks = Object.keys(gsize); if (ks.length > 200) delete gsize[ks[0]]; try { localStorage.setItem(GKEY, JSON.stringify(gsize)); } catch (e) { } }
  }

  // ---------- hold a message, or swipe it to the right (fingers only) ----------
  // cb: sel (what can be held), hold(el), swipe(el) or null when it can't be answered
  const lists = [];
  function gestures(cb) { lists.push(cb); }
  let g = null, ate = false;
  const PULL = 52;
  function let_go() { if (!g) return; clearTimeout(g.tm); if (g.move) { const el = g.el; el.classList.remove('cpull', 'cgo'); el.style.transform = ''; } g = null; }
  document.addEventListener('pointerdown', e => {
    let_go(); ate = false;
    if (e.pointerType === 'mouse' || !e.isPrimary || !e.target.closest || e.target.closest('button, [data-u]')) return;
    for (const cb of lists) {
      const el = e.target.closest(cb.sel); if (!el) continue;
      g = { cb, el, id: e.pointerId, x: e.clientX, y: e.clientY, move: false };
      g.tm = setTimeout(() => { if (!g || g.move) return; ate = true; const h = g; g = null; h.cb.hold(h.el); }, 380);
      return;
    }
  });
  document.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.move) {
      if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
      if (dx > 9 && dx > Math.abs(dy) * 1.4 && g.cb.can(g.el)) { g.move = true; clearTimeout(g.tm); g.el.classList.add('cpull'); }
      else return let_go(); // scrolling
    }
    const d = Math.max(0, Math.min(72, dx * .8));
    g.d = d; g.el.style.transform = `translateX(${d}px)`; g.el.classList.toggle('cgo', d >= PULL);
  });
  document.addEventListener('pointerup', e => {
    if (!g || e.pointerId !== g.id) return;
    const h = g, yes = g.move && g.d >= PULL; if (g.move) ate = true;
    let_go(); if (yes) h.cb.swipe(h.el);
  });
  document.addEventListener('pointercancel', let_go);
  // the tap that ends a hold or a swipe isn't a tap
  document.addEventListener('click', e => { if (ate) { ate = false; if (e.target.closest && lists.some(l => e.target.closest(l.sel))) { e.stopPropagation(); e.preventDefault(); } } }, true);
  let finger = false; document.addEventListener('pointerdown', e => { finger = e.pointerType !== 'mouse'; }, true);
  document.addEventListener('contextmenu', e => { if (finger && e.target.closest && lists.some(l => e.target.closest(l.sel))) e.preventDefault(); });

  // ---------- a chat panel over the game sits right above the phone's keyboard ----------
  function fit() {
    const vv = window.visualViewport, root = document.documentElement, on = vv && document.querySelector('#sheet:not(.hidden) .cpanel');
    if (!on) { root.style.removeProperty('--cph'); root.style.removeProperty('--cpy'); return; }
    root.style.setProperty('--cph', Math.round(Math.min(vv.height, innerHeight)) + 'px'); root.style.setProperty('--cpy', Math.round(Math.max(0, vv.offsetTop)) + 'px');
    const l = on.querySelector('.chatlist'); if (l && document.activeElement && on.contains(document.activeElement)) l.scrollTop = l.scrollHeight;
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); }
  // the list changes height (the keyboard, a taller message box): stay on the newest message if that's where it was
  const pins = window.ResizeObserver ? new ResizeObserver(es => es.forEach(e => { const l = e.target; if (l._end) l.scrollTop = l.scrollHeight; })) : null;
  function pin(l) { if (!l || !pins) return; l._end = true; l.addEventListener('scroll', () => { l._end = l.scrollHeight - l.scrollTop - l.clientHeight < 60; }, { passive: true }); pins.observe(l); }
  // the box was hidden or a different width when it was measured
  window.addEventListener('resize', () => document.querySelectorAll('.cin').forEach(grow));

  window.MOTLEY_CHAT = { ICO, box, wire, sync, send, replyTo, draft, setDraft, queue, pendHtml, typers, dots, arrivals, patch, menu, gifs, gifLoaded, known, forget, gestures, fit, pin };
})();
