// The Tavern's chat at the poker table (Ruston, Dec 29): read what is said and answer without getting up. net.js starts it once it knows who you
// are; table.src.js shows it as a second tab beside Table talk. The messages are the Tavern's own (public.tavern), so everyone sees the same talk.
// Only words here: reactions, threads, sending GIFs, drinks and the menu on a name stay in the Tavern itself. Replies show where they were
// said, with what they answer on top. Without an online table (the practice page) this file is not loaded.
(function () {
  'use strict';
  const CK = window.MOTLEY_CHAT, CR = window.POKERMON_CREST, KEEP = 80;
  const GIF = /^\[gif\] (https:\/\/(?:[a-z0-9-]+\.)*klipy\.com\/[A-Za-z0-9\-._~\/%?=&]+)$/; // the same rule as GIF_RE in app.js
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const T = window.POKER_TAVERN = { list: null, err: '', banned: false, open: false, seen: null, onChange: () => { }, onCall: () => { } };
  let sb = null, uid = null, name = '', busy = false, crest = {}, asked = new Set();
  const muted = () => get('pkm-mutes-' + uid) || [], sawKey = () => 'pkm-tavsaw-' + uid; // both shared with the Tavern (muteKey and sawKey in app.js)
  const heard = () => { const m = muted(); return (T.list || []).filter(r => !m.includes(r.user_id)); };
  const newest = () => T.list && T.list.length ? T.list[T.list.length - 1].id : 0;
  const atMe = r => !!(r.data && Array.isArray(r.data.at) && r.data.at.some(x => x.id === uid));
  const news = () => T.seen == null ? [] : heard().filter(r => r.id > T.seen && r.user_id !== uid);
  T.unread = () => news().length; T.calls = () => news().filter(atMe).length;
  // everything on show has been read. The red bubble on the Tavern button in the game goes by the same mark
  T.read = () => { const n = newest(); if (n > (T.seen || 0)) T.seen = n; if (n > (get(sawKey()) || 0)) put(sawKey(), n); };
  function add(rows) {
    const by = new Map((T.list || []).map(r => [r.id, r])); for (const r of rows) if (r && r.kind === 'say' && +r.id) by.set(+r.id, Object.assign({}, r, { id: +r.id }));
    T.list = [...by.values()].sort((a, b) => a.id - b.id).slice(-KEEP); crests();
  }
  function crests() {
    const ids = [...new Set(T.list.map(r => r.user_id))].filter(i => i && !asked.has(i)); if (!ids.length) return; ids.forEach(i => asked.add(i));
    sb.from('profiles').select('id, username, crest').in('id', ids).then(r => { if (r.error) return ids.forEach(i => asked.delete(i)); (r.data || []).forEach(p => { crest[p.id] = p; }); T.onChange(); }, () => ids.forEach(i => asked.delete(i)));
  }
  T.load = async function () {
    if (busy || !sb) return; busy = true; let r; try { r = await sb.from('tavern').select('id, kind, user_id, name, body, data, created_at').eq('kind', 'say').order('id', { ascending: false }).limit(KEEP); } catch (e) { r = { error: e }; }
    busy = false; if (r.error) { if (!T.list) { T.err = "Can't reach the Tavern. Trying again…"; T.onChange(); } return; }
    T.err = ''; const first = T.seen == null, was = newest(), had = T.list; T.list = null; add(r.data || []); if (first) T.seen = newest(); // what was said before you sat down isn't news
    if (had && T.open) T.read(); if (first || newest() !== was || had.length !== T.list.length) T.onChange();
  };
  function live(r) {
    if (!r || r.kind !== 'say') return; const known = (T.list || []).some(x => x.id === +r.id); add([r]); if (T.open) T.read();
    if (!known && r.user_id !== uid && !muted().includes(r.user_id)) T.onCall(r, atMe(r)); T.onChange();
  }
  // one message at a time, 3 seconds apart, which is the pace the database takes them at
  const Q = CK.queue({
    gap: 3150, lastId: newest,
    post: async it => { const r = await sb.rpc('tavern_say', { p_text: it.text }); if (r.error) throw new Error(r.error.message); return r.data; },
    arrived: async it => { const r = await sb.from('tavern').select('id, body').eq('kind', 'say').eq('user_id', uid).gt('id', it.after).limit(10); return !r.error && (r.data || []).some(x => x.body === it.text); },
    landed: (it, id) => { id = +id; if (!id) return void T.load(); if (it.text.includes('@')) try { sb.functions.invoke('mention-push', { body: { line: id } }).catch(() => { }); } catch (e) { }
      if (!(T.list || []).some(r => r.id === id)) { CK.known('poktav', id); add([{ id, kind: 'say', user_id: uid, name, body: it.text, created_at: new Date().toISOString(), data: null }]); } if (T.open) T.read(); },
    changed: () => T.onChange()
  });
  T.say = text => Q.push(text); T.retry = k => Q.retry(k); T.toss = k => Q.drop(k);
  function words(r) {
    const g = GIF.exec(r.body || ''); if (g) return `<img class="cgif" src="${esc(g[1])}" alt="GIF" decoding="async">`;
    let t = esc(r.body); for (const x of (r.data && r.data.at) || []) { const n = '@' + esc(x.name), i = t.toLowerCase().indexOf(n.toLowerCase()); if (i >= 0) t = t.slice(0, i) + `<b class="tat${x.id === uid ? ' me' : ''}">` + t.slice(i, i + n.length) + '</b>' + t.slice(i + n.length); }
    return t;
  }
  function quote(r) {
    const re = r.data && r.data.re; if (!re) return ''; const o = heard().find(x => x.id === re.id), b = o ? GIF.test(o.body) ? 'GIF' : o.body : 'A message further back';
    return `<span class="cquote"><b>${esc((o ? o.user_id : re.uid) === uid ? 'You' : (o && o.name) || re.name || 'Someone')}</b><span>${esc(b.length > 90 ? b.slice(0, 88) + '…' : b)}</span></span>`;
  }
  const when = t => { const d = new Date(t), h = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? h : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + h; };
  T.html = function () {
    if (!T.list) return `<p class="muted cempty">${esc(T.err || 'Pouring you a drink…')}</p>`;
    const rows = heard().concat(Q.show(it => T.list.some(r => r.user_id === uid && r.id > it.after && (it.state === 'out' || r.body === it.text))).map(it => ({ id: it.key, user_id: uid, name, body: it.text, created_at: new Date(it.at).toISOString(), pend: it })));
    const joins = (a, b) => !!(a && b && a.user_id === b.user_id && Date.parse(b.created_at) - Date.parse(a.created_at) < 5 * 6e4);
    return rows.map((r, i) => { const mine = r.user_id === uid, cont = joins(rows[i - 1], r), p = crest[r.user_id] || { id: r.user_id, username: r.name };
      return `<div class="tmsg${mine ? ' mine' : ''}${cont ? ' cont' : ''}${atMe(r) ? ' atme' : ''}${joins(r, rows[i + 1]) ? '' : ' tail'}${r.pend ? ' pend' : ''}" data-k="${r.id}"><span class="tcrest">${CR && r.user_id ? CR.svg(CR.clean(p.crest) || CR.defaultFor(p.id), p.username, 26) : ''}</span>
        <div class="tbody"><div class="thead"><b class="tname">${esc(r.name || 'Someone')}</b><span class="ttime">${esc(when(r.created_at))}</span></div><div class="ttext">${quote(r)}${words(r)}</div>${r.pend ? CK.pendHtml(r.pend) : ''}</div></div>`; }).join('') || '<p class="muted cempty">Quiet in the Tavern. Say something.</p>';
  };
  T.start = function (client, id, who) {
    sb = client; uid = id; name = who; T.load();
    Promise.resolve(sb.rpc('tavern_me')).then(r => { if (r && r.data && r.data.banned) { T.banned = true; T.onChange(); } }, () => { });
    sb.channel('tavern-feed-' + Math.random().toString(36).slice(2, 8))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tavern' }, p => live(p.new))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tavern' }, p => { if (p.new && (T.list || []).some(r => r.id === p.new.id)) { add([p.new]); T.onChange(); } })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'tavern' }, p => { if (p.old && T.list) { T.list = T.list.filter(r => r.id !== p.old.id); T.onChange(); } })
      .subscribe();
    // in the list of who is online, like the Arcade's pages: without this you'd be talking in the Tavern while it says you're out
    const room = sb.channel('motley-tavern', { config: { presence: { key: uid } } });
    room.on('presence', { event: 'sync' }, () => { }).subscribe(s => { if (s === 'SUBSCRIBED') room.track({ id: uid, name, at: 'poker' }); });
    setInterval(() => { if (!document.hidden) T.load(); }, 45000); document.addEventListener('visibilitychange', () => { if (!document.hidden) T.load(); }); // in case the live line misses one
  };
})();
