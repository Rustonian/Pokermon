// Pokermon app: lobby, online play (PeerJS), and the game board.
(function () {
  const E = window.POKERMON, D = E.DATA;
  const PREFIX = 'pokermon-v1-';
  const PEER_OPTS = { debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
  };

  const app = { mode: null, code: null, name: store.get('pkm-name') || '', state: null, view: null, seat: 0,
    peer: null, conn: null, status: '', sel: new Set(), retry: null };

  // ---------- click handlers ----------
  let handlers = [];
  const on = fn => { handlers.push(fn); return `data-h="${handlers.length - 1}"`; };
  // sheet buttons use their own registry so a board re-render can't break an open sheet
  let sheetH = [];
  const son = fn => { sheetH.push(fn); return `data-s="${sheetH.length - 1}"`; };
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-s]');
    if (s) { if (!s.disabled) { const fn = sheetH[+s.dataset.s]; if (fn) fn(e); } return; }
    const el = e.target.closest('[data-h]');
    if (el && !el.disabled) { const fn = handlers[+el.dataset.h]; if (fn) fn(e); }
  });

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast.tm); toast.tm = setTimeout(() => t.classList.add('hidden'), 2600);
  }
  function setStatus(s) { app.status = s; }

  // ---------- sheets (bottom panels) ----------
  function openSheet(html, onClose) {
    const s = $('#sheet'); s.classList.remove('hidden');
    s.querySelector('.sheet-panel').innerHTML = html;
    s.querySelector('.sheet-bg').onclick = () => { closeSheet(); if (onClose) onClose(); };
  }
  function closeSheet() { $('#sheet').classList.add('hidden'); sheetH = []; }
  // choose one: items = [{label, sub, disabled, value}]
  function choose(title, items, sub) {
    return new Promise(res => {
      const ids = items.map(it => son(() => { closeSheet(); res(it.value); }));
      openSheet(`<h3>${esc(title)}</h3>${sub ? `<p>${sub}</p>` : ''}${items.map((it, i) =>
        `<button class="opt" ${it.disabled ? 'disabled' : ids[i]}>${it.label}${it.sub ? `<small>${it.sub}</small>` : ''}</button>`).join('')}
        <button class="btn ghost" ${son(() => { closeSheet(); res(null); })}>Cancel</button>`, () => res(null));
    });
  }
  // choose several: check(selectedValues) returns {ok, note}
  function chooseMulti(title, items, check, sub) {
    return new Promise(res => {
      const picked = new Set();
      const draw = () => {
        const c = check([...picked].map(i => items[i].value));
        const ids = items.map((it, i) => son(() => { picked.has(i) ? picked.delete(i) : picked.add(i); draw(); }));
        openSheet(`<h3>${esc(title)}</h3>${sub ? `<p>${sub}</p>` : ''}${items.map((it, i) =>
          `<button class="opt ${picked.has(i) ? 'on' : ''}" ${ids[i]}>${picked.has(i) ? '✔ ' : ''}${it.label}${it.sub ? `<small>${it.sub}</small>` : ''}</button>`).join('')}
          <p>${c.note || ''}</p>
          <button class="btn" ${c.ok ? son(() => { closeSheet(); res([...picked].map(i => items[i].value)); }) : 'disabled'}>Confirm</button>
          <button class="btn ghost" ${son(() => { closeSheet(); res(null); })}>Cancel</button>`, () => res(null));
      };
      draw();
    });
  }

  // ---------- lobby ----------
  function params() { return new URLSearchParams(location.search); }
  function renderLobby() {
    handlers = [];
    const join = (params().get('join') || '').toUpperCase();
    const last = store.get('pkm-last');
    const canResume = last && last.role === 'host' && store.get('pkm-host-' + last.code);
    $('#app').innerHTML = `<div class="lobby">
      <h1 class="logo">Pokermon</h1>
      <div class="tag">A card battle for two</div>
      <div class="suits">♠<span class="r">♥</span>♣<span class="r">♦</span></div>
      <div class="box"><h3>Your name</h3><input id="nm" maxlength="16" placeholder="e.g. Rusty" value="${esc(app.name)}"></div>
      ${join ? `<div class="box"><h3>Join game</h3><div class="bigcode">${esc(join)}</div>
        <button class="btn" ${on(() => go(() => startGuest(join)))}>Join game ${esc(join)}</button></div>` : `
      <div class="box"><h3>Start a game</h3>
        <button class="btn" ${on(() => go(() => startHost(randomCode(), false)))}>Create game</button>
        ${canResume ? `<button class="btn alt" ${on(() => go(() => startHost(last.code, true)))}>Resume game ${esc(last.code)}</button>` : ''}
      </div>
      <div class="box"><h3>Join a friend</h3>
        <div class="row"><input id="cd" class="code" maxlength="4" placeholder="CODE"></div>
        <button class="btn alt" ${on(() => { const c = ($('#cd').value || '').trim().toUpperCase(); if (c.length !== 4) return toast('Enter the 4-letter room code.'); go(() => startGuest(c)); })}>Join</button>
      </div>`}
      <button class="link" ${on(() => go(startLocal))}>Practice on one device</button>
    </div>`;
  }
  function go(fn) {
    const n = ($('#nm').value || '').trim();
    if (!n) return toast('Enter your name first.');
    app.name = n; store.set('pkm-name', n); fn();
  }
  function randomCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
  function shareUrl() { return location.origin + location.pathname + '?join=' + app.code; }

  // ---------- host ----------
  function startHost(code, resume) {
    app.mode = 'host'; app.code = code; app.seat = 0;
    history.replaceState(null, '', location.pathname + '?host=' + code);
    app.state = resume ? store.get('pkm-host-' + code) : null;
    if (app.state) app.view = E.viewFor(app.state, 0);
    store.set('pkm-last', { role: 'host', code });
    setStatus('Opening room…'); render(); hostPeer();
  }
  function hostPeer() {
    if (app.peer) { try { app.peer.destroy(); } catch (e) { } }
    const peer = new Peer(PREFIX + app.code, PEER_OPTS); app.peer = peer;
    peer.on('open', () => { setStatus(app.conn ? '' : (app.state ? 'Waiting for your friend to reconnect…' : '')); render(); });
    peer.on('connection', conn => {
      conn.on('open', () => {
        if (app.conn && app.conn.open && app.conn !== conn) { try { app.conn.close(); } catch (e) { } }
        app.conn = conn; setStatus(''); render();
      });
      conn.on('data', msg => onHostMsg(conn, msg));
      conn.on('close', () => { if (app.conn === conn) { app.conn = null; setStatus('Your friend disconnected. They can rejoin with the same link.'); render(); } });
    });
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (e) { } }, 2000); });
    peer.on('error', err => {
      if (err.type === 'unavailable-id') { setStatus('Reopening room ' + app.code + '…'); render(); setTimeout(hostPeer, 5000); }
      else if (err.type === 'browser-incompatible') { setStatus("This browser can't do online play. Try Chrome or Safari."); render(); }
      else { setStatus('Connection trouble (' + err.type + '), retrying…'); render(); setTimeout(() => { if (peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (e) { } }, 3000); }
    });
  }
  function onHostMsg(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'hello') {
      const nm = String(msg.name || 'Friend').slice(0, 16);
      if (!app.state || app.state.phase === 'over' && msg.fresh) app.state = E.newGame([app.name, nm]);
      else app.state.players[1].name = nm;
      hostChanged();
    } else if (msg.t === 'action' && app.state) {
      const err = E.apply(app.state, 1, msg.a);
      if (err) conn.send({ t: 'err', msg: err }); else hostChanged();
    }
  }
  function hostChanged() {
    store.set('pkm-host-' + app.code, app.state);
    if (app.conn && app.conn.open) app.conn.send({ t: 'view', v: E.viewFor(app.state, 1) });
    app.view = E.viewFor(app.state, 0); render();
  }

  // ---------- guest ----------
  function startGuest(code) {
    app.mode = 'guest'; app.code = code; app.seat = 1;
    history.replaceState(null, '', location.pathname + '?join=' + code);
    setStatus('Connecting to room ' + code + '…'); render();
    const peer = new Peer(undefined, PEER_OPTS); app.peer = peer;
    peer.on('open', guestConnect);
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (e) { } }, 2000); });
    peer.on('error', err => {
      if (err.type === 'peer-unavailable') setStatus(`Can't reach room ${code} yet. Make sure your friend has the game open. Retrying…`);
      else setStatus('Connection trouble (' + err.type + '), retrying…');
      render(); scheduleGuest();
    });
  }
  function scheduleGuest() { clearTimeout(app.retry); app.retry = setTimeout(guestConnect, 4000); }
  function guestConnect() {
    if (app.conn && app.conn.open) return;
    if (!app.peer || app.peer.destroyed) return;
    if (app.peer.disconnected) { try { app.peer.reconnect(); } catch (e) { } scheduleGuest(); return; }
    const conn = app.peer.connect(PREFIX + app.code, { reliable: true }); app.conn = conn;
    conn.on('open', () => { setStatus(''); conn.send({ t: 'hello', name: app.name }); render(); });
    conn.on('data', msg => {
      if (msg.t === 'view') { app.view = msg.v; render(); }
      else if (msg.t === 'err') toast(msg.msg);
    });
    conn.on('close', () => { if (app.conn === conn) { app.conn = null; setStatus('Lost connection. Reconnecting…'); render(); scheduleGuest(); } });
  }

  // ---------- local practice ----------
  function startLocal() {
    app.mode = 'local'; app.state = E.newGame([app.name, 'Player 2']); app.seat = 0; localView();
  }
  function localView() {
    const st = app.state;
    if (st.pending.length) app.seat = st.pending[0].player;
    else if (st.phase === 'setup') app.seat = st.players[0].ready ? 1 : 0;
    else if (st.phase === 'play') app.seat = st.turn;
    app.view = E.viewFor(st, app.seat); render();
  }

  // ---------- acting ----------
  function act(a) {
    app.sel.clear();
    if (app.mode === 'guest') {
      if (!app.conn || !app.conn.open) return toast('Not connected right now.');
      app.conn.send({ t: 'action', a });
    } else {
      const err = E.apply(app.state, app.seat, a);
      if (err) return toast(err);
      if (app.mode === 'host') hostChanged(); else localView();
    }
  }

  // ---------- rendering ----------
  const CL = id => D.CLASSES[id];
  function suitSym(cls) { return E.SUIT_SYM[CL(cls).suit]; }
  function chip(c) { return `<span class="chip ${c.s === 'D' || c.s === 'H' ? 'r' : ''} ${c.s === 'J' ? 'j' : ''}">${esc(E.cardLabel(c))}</span>`; }
  function costText(a, cls) { return a.min ? `${a.total} (${a.min}${suitSym(cls)})` : `${a.total} any`; }
  function statusIcons(c, v, owner) {
    const s = c.status, out = [];
    if (s.poison) out.push('☠️'); if (s.burn) out.push('🔥'); if (s.sleep) out.push('💤');
    if (s.noRetreat) out.push('🔒'); if (s.curse) out.push('🩸'); if (s.shell) out.push('🛡️'); if (s.mirror) out.push('🪞');
    return out.join(' ');
  }
  function pcard(v, owner, iid, size) {
    const P = v.players[owner], c = P.chars[iid], d = E.BY_ID[c.cid];
    const ko = P.ko.includes(iid), hp = Math.max(0, d.hp - c.dmg), pct = hp / d.hp * 100;
    const bar = pct > 50 ? '' : pct > 25 ? 'mid' : 'low';
    const et = E.energyTotals(c);
    let inner = `<div class="ic">${d.icon || '?'}</div><div class="nm">${esc(d.short || d.name)}</div>`;
    if (size === 'big') {
      inner += `<div class="meta"><span>${suitSym(d.cls)} ${CL(d.cls).name}</span><span>Retreat ${d.retreat}</span></div>
        <div class="hpbar"><i class="${bar}" style="width:${pct}%"></i></div><div class="hptxt">${hp} / ${d.hp} HP</div>
        <div class="stat">${statusIcons(c)}</div>
        <div class="en">${c.energy.map(chip).join('') || '<span class="muted" style="font-size:11px">No energy</span>'}</div>
        ${c.energy.length ? `<div class="entot">Energy ${et.total} · ${et.cls}${suitSym(d.cls)}</div>` : ''}
        ${d.attacks.map(a => `<div class="atk ${E.canPay(c, a) ? 'ok' : ''}"><b>${esc(a.name)}</b><span>${(x => x ? x + ' · ' : '')(a.dmg || (a.effect === 'triplesnap' ? '0-90' : a.effect === 'mimic' ? '?' : ''))}${costText(a, d.cls)}</span></div>`).join('')}`;
    } else {
      inner += `<div class="hpbar" style="margin-top:3px"><i class="${bar}" style="width:${pct}%"></i></div><div class="hptxt">${ko ? 'KO' : hp}</div>
        <div class="stat">${statusIcons(c)}</div>${c.energy.length ? `<div class="entot" style="text-align:center">⚡${et.total}</div>` : ''}`;
    }
    return `<div class="pc ${size} ${d.cls} ${ko ? 'ko' : ''}" ${on(() => showDetail(owner, iid))}>${c.dmg && !ko ? `<div class="dmg">${c.dmg}</div>` : ''}${inner}</div>`;
  }

  function showDetail(owner, iid) {
    const v = app.view, P = v.players[owner], c = P.chars[iid], d = E.BY_ID[c.cid];
    const mine = owner === v.me, myTurn = v.phase === 'play' && v.turn === v.me && !v.pending.length;
    const et = E.energyTotals(c);
    const st = c.status, sl = [];
    if (st.poison) sl.push('☠️ Poisoned: 10 damage at the start of its turn until it retreats');
    if (st.burn) sl.push('🔥 Burned: 10 damage at the start of its turn until it retreats');
    if (st.sleep) sl.push('💤 Asleep: flips a coin each turn, tails it can’t attack');
    if (st.noRetreat) sl.push("🔒 Can't retreat this turn");
    if (st.curse) sl.push('🩸 Cursed: next attack does 20 less');
    if (st.shell) sl.push('🛡️ Shell Up: takes 30 less damage');
    if (st.mirror) sl.push('🪞 Mirror Shield: no damage this turn');
    openSheet(`<div class="detail"><h3>${d.icon} ${esc(d.name)}</h3>
      <p>${suitSym(d.cls)} ${CL(d.cls).name} · ${CL(d.cls).beats ? 'beats ' + CL(CL(d.cls).beats).name : 'no weakness'} · ${Math.max(0, d.hp - c.dmg)}/${d.hp} HP · Retreat ${d.retreat}</p>
      ${d.ability ? `<p><b>Ability.</b> ${esc(d.ability)}</p>` : ''}
      ${sl.map(x => `<p>${x}</p>`).join('')}
      <p>Energy: ${c.energy.map(chip).join(' ') || 'none'} ${c.energy.length ? `— total ${et.total}, ${et.cls}${suitSym(d.cls)}` : ''}</p>
      ${d.attacks.map((a, i) => `<div class="atkd"><div class="h"><span>${esc(a.name)}</span><span>${a.dmg ? a.dmg : ''}</span></div>
        <div class="cost ${E.canPay(c, a) ? 'ok' : ''}">Needs ${a.total} energy${a.min ? `, at least ${a.min}${suitSym(d.cls)}` : ' (any suits)'}${E.canPay(c, a) ? ' ✔ ready' : ''}</div>
        ${a.text ? `<div class="muted">${esc(a.text)}</div>` : ''}</div>`).join('')}
      ${mine && myTurn && v.players[v.me].arena === iid ? `<button class="btn" ${son(() => { closeSheet(); doAttack(); })}>Attack</button>` : ''}
      <button class="btn ghost" ${son(closeSheet)}>Close</button></div>`);
  }

  function render() {
    handlers = [];
    if (!app.mode) return renderLobby();
    const v = app.view;
    const statusHtml = app.status ? `<div class="status">${esc(app.status)}</div>` : '';
    if (!v) {
      if (app.mode === 'host') {
        $('#app').innerHTML = `<div class="lobby"><h1 class="logo">Pokermon</h1>${statusHtml}
          <div class="box"><h3>Your room code</h3><div class="bigcode">${esc(app.code)}</div>
          <p class="muted">Send your friend this link. The game starts as soon as they join.</p>
          <input readonly value="${esc(shareUrl())}" onclick="this.select()">
          <button class="btn" ${on(shareLink)}>Share link</button></div>
          <p class="muted">Keep this page open while you play.</p>
          <button class="link" ${on(leave)}>Back</button></div>`;
      } else {
        $('#app').innerHTML = `<div class="lobby"><h1 class="logo">Pokermon</h1>${statusHtml}
          <div class="box"><h3>Room</h3><div class="bigcode">${esc(app.code)}</div><p class="muted">Waiting for the game…</p></div>
          <button class="link" ${on(leave)}>Back</button></div>`;
      }
      return;
    }
    const me = v.me, P = v.players[me], O = v.players[1 - me];
    const myTurn = v.phase === 'play' && v.turn === me;
    const pend = v.pending[0];
    const mayAct = myTurn && !pend;

    let html = `<div class="topbar"><span>Room <b>${esc(app.code || 'local')}</b> · Deck ${v.deckCount}</span>
      <span class="turnpill ${myTurn || (pend && pend.player === me) ? 'mine' : ''}">${v.phase === 'setup' ? 'Setup' : v.phase === 'over' ? 'Game over' : myTurn ? 'Your turn' : esc(O.name) + "'s turn"}</span>
      <button class="link" style="margin:0" ${on(showMenu)}>☰</button></div>${statusHtml}`;

    // opponent side
    html += `<div class="side opp"><div class="sidehead"><span><b>${esc(O.name)}</b></span><span>Hand ${O.handCount} · Activities ${O.actsCount} · KO ${O.ko.length}/5</span></div>`;
    if (v.phase === 'setup') html += `<p class="muted">${O.ready ? `${esc(O.name)} has chosen.` : `${esc(O.name)} is choosing…`}</p>`;
    else html += `<div class="arena-row">${O.arena ? pcard(v, 1 - me, O.arena, 'big') : '<div class="pc big" style="--cc:#555"><p class="muted">Choosing…</p></div>'}
      <div class="bench"><span class="bench-label">Bench</span>${O.bench.map(i => pcard(v, 1 - me, i, 'small')).join('')}
      ${O.ko.length ? `<span class="ko-label">Knocked out</span>${O.ko.map(i => pcard(v, 1 - me, i, 'small')).join('')}` : ''}</div></div>`;
    html += `</div>`;

    // log strip
    html += `<div class="logstrip" ${on(showLog)}>${v.log.slice(-3).map(l => `<div>${esc(l)}</div>`).join('')}</div>`;

    // prompts
    html += renderPrompt(v);

    // my side
    if (v.phase !== 'setup') {
      html += `<div class="side"><div class="sidehead"><span><b>${esc(P.name)} (you)</b></span><span>KO ${P.ko.length}/5</span></div>
        <div class="arena-row">${P.arena ? pcard(v, me, P.arena, 'big') : '<div class="pc big" style="--cc:#555"><p class="muted">Empty</p></div>'}
        <div class="bench"><span class="bench-label">Bench</span>${P.bench.map(i => pcard(v, me, i, 'small')).join('')}
        ${P.ko.length ? `<span class="ko-label">Knocked out</span>${P.ko.map(i => pcard(v, me, i, 'small')).join('')}` : ''}</div></div></div>`;
      if (v.phase === 'play') {
        const hearts = P.hand.filter(E.isHeart);
        const t = v.t;
        html += `<div class="actions">
          <button class="primary" ${mayAct ? on(doAttack) : 'disabled'}>Attack</button>
          <button ${mayAct && P.bench.length && !t.retreated ? on(doRetreat) : 'disabled'}>Retreat</button>
          <button ${mayAct && hearts.length >= 2 && !t.heartDraw ? on(doHeartDraw) : 'disabled'}>♥♥ Draw</button>
          <button ${mayAct ? on(() => confirmEnd()) : 'disabled'}>End turn</button></div>
          <div class="playinfo">${myTurn ? (t.playUsed ? (t.extraAttach ? `Extra attach available (${t.extraAttach})` : 'Card play used') : 'Card play available: attach or heal') + (t.rage ? ` · Rage +${t.rage}` : '') : 'Waiting for ' + esc(O.name) + '…'}</div>`;
      }
    }

    // hand
    html += `<div class="hand"><h5>Playing cards (${P.hand.length}/${E.HAND_LIMIT})</h5><div class="cards">${P.hand.map(c => {
      const sel = app.sel.has(c.id);
      return `<div class="card ${c.s === 'D' || c.s === 'H' ? 'r' : ''} ${c.s === 'J' ? 'j' : ''} ${sel ? 'sel' : ''}" ${on(() => clickCard(c))}>${c.r === 'JK' ? '★' : esc(c.r)}<span>${c.r === 'JK' ? '' : E.SUIT_SYM[c.s]}</span></div>`;
    }).join('') || '<span class="muted">Empty</span>'}</div>
      <h5>Activity cards (${P.acts.length})</h5><div class="cards">${P.acts.map(a => {
      const d = E.ACT_BY_ID[a.k];
      return `<div class="act" ${on(() => clickAct(a))}><span class="ai">${d.icon || ''}</span>${esc(d.name)}</div>`;
    }).join('') || '<span class="muted">None</span>'}</div></div>`;

    if (v.phase === 'over') {
      const won = v.winner === me;
      html = `<div class="box winner"><div class="logo">${won ? 'Victory!' : 'Defeat'}</div><p>${esc(v.players[v.winner].name)} knocked out all 5 Players.</p>
        ${app.mode !== 'guest' ? `<button class="btn" ${on(rematch)}>Rematch</button>` : '<p class="muted">The host can start a rematch.</p>'}
        <button class="btn ghost" ${on(leave)}>Leave</button></div>` + html;
    }
    $('#app').innerHTML = html;
  }

  function renderPrompt(v) {
    const me = v.me, P = v.players[me], O = v.players[1 - me];
    if (v.phase === 'setup') {
      if (P.ready) return `<div class="prompt"><h4>${esc(E.BY_ID[P.chars[P.arena].cid].name)} is your Arena Player.</h4><div class="muted">Waiting for ${esc(O.name)}…</div></div>`;
      return `<div class="prompt"><h4>Choose your Arena Player</h4><div class="muted">Tap one to see its stats. The rest go on your Bench.</div>
        <div class="choices" style="margin-top:8px">${Object.keys(P.chars).map(iid => {
          const d = E.BY_ID[P.chars[iid].cid];
          return `<button class="opt" style="width:auto;flex:1 1 45%" ${on(() => pickArena(iid))}>${d.icon} ${esc(d.short || d.name)}<small>${suitSym(d.cls)} ${CL(d.cls).name} · ${d.hp} HP</small></button>`;
        }).join('')}</div></div>`;
    }
    const pd = v.pending[0];
    if (!pd) return '';
    if (pd.player !== me) return `<div class="prompt"><h4>Waiting for ${esc(O.name)}…</h4></div>`;
    if (pd.type === 'promote') return `<div class="prompt"><h4>Your Arena Player was knocked out. Choose who goes in next.</h4><div class="choices">${P.bench.map(iid => {
      const c = P.chars[iid], d = E.BY_ID[c.cid];
      return `<button class="opt" style="width:auto;flex:1 1 45%" ${on(() => act({ type: 'promote', iid }))}>${d.icon} ${esc(d.short || d.name)}<small>${d.hp - c.dmg}/${d.hp} HP</small></button>`;
    }).join('')}</div></div>`;
    if (pd.type === 'discardDown') {
      const n = app.sel.size;
      return `<div class="prompt"><h4>Hand limit is ${E.HAND_LIMIT}. Tap ${pd.n} card(s) below to discard.</h4>
        <button class="btn" ${n === pd.n ? on(() => act({ type: 'discardDown', cardIds: [...app.sel] })) : 'disabled'}>Discard ${n}/${pd.n}</button></div>`;
    }
    if (pd.type === 'crystal') return `<div class="prompt"><h4>Crystal Ball: take one card</h4><div class="cards">${pd.cards.map(c =>
      `<div class="card ${c.s === 'D' || c.s === 'H' ? 'r' : ''} ${c.s === 'J' ? 'j' : ''}" ${on(() => act({ type: 'crystalPick', cardId: c.id }))}>${c.r === 'JK' ? '★' : esc(c.r)}<span>${c.r === 'JK' ? '' : E.SUIT_SYM[c.s]}</span></div>`).join('')}</div></div>`;
    return '';
  }

  async function pickArena(iid) {
    const d = E.BY_ID[app.view.players[app.view.me].chars[iid].cid];
    const ok = await choose(`${d.icon} ${d.name}`, [{ label: 'Send to the Arena', value: true }],
      `${suitSym(d.cls)} ${CL(d.cls).name} · ${d.hp} HP · Retreat ${d.retreat}<br>${d.attacks.map(a => `<b>${esc(a.name)}</b> ${a.dmg || ''} — ${costText(a, d.cls)}${a.text ? ': ' + esc(a.text) : ''}`).join('<br>')}${d.ability ? '<br>' + esc(d.ability) : ''}`);
    if (ok) act({ type: 'setupPick', iid });
  }

  // ---------- player actions ----------
  function alive(P) { return [P.arena, ...P.bench].filter(Boolean); }
  function nameOf(P, iid) { const d = E.BY_ID[P.chars[iid].cid]; return `${d.icon} ${esc(d.short || d.name)}`; }

  async function clickCard(c) {
    const v = app.view, P = v.players[v.me];
    const pd = v.pending[0];
    if (pd && pd.type === 'discardDown' && pd.player === v.me) {
      app.sel.has(c.id) ? app.sel.delete(c.id) : app.sel.add(c.id); render(); return;
    }
    const mayAct = v.phase === 'play' && v.turn === v.me && !pd;
    const t = v.t || {};
    const canAttach = mayAct && (!t.playUsed || t.extraAttach > 0);
    const canHeal = mayAct && !t.playUsed && E.isHeart(c);
    const items = alive(P).map(iid => ({ label: `Attach to ${nameOf(P, iid)}`, sub: energyNote(P.chars[iid], c), disabled: !canAttach, value: { type: 'attach', cardId: c.id, iid } }));
    if (E.isHeart(c)) {
      const amt = E.healAmount(c);
      alive(P).forEach(iid => {
        const ch = P.chars[iid];
        items.push({ label: `Heal ${nameOf(P, iid)} ${amt === Infinity ? 'fully' : 'by ' + amt}`, sub: `${E.BY_ID[ch.cid].hp - ch.dmg}/${E.BY_ID[ch.cid].hp} HP`, disabled: !canHeal || !ch.dmg, value: { type: 'heal', cardId: c.id, iid } });
      });
    }
    if (E.isAscension(c)) {
      const need = c.r === 'Q' ? 'J' : 'Q', n = c.r === 'Q' ? 1 : 2;
      const into = E.BY_ID[(c.r === 'Q' ? 'queen_' : 'king_') + c.s.toLowerCase()];
      alive(P).filter(iid => E.BY_ID[P.chars[iid].cid].royal === need).forEach(iid => {
        const ch = P.chars[iid];
        items.unshift({ label: `✨ Ascend ${nameOf(P, iid)} into ${into.name}`,
          sub: ch.energy.length < n ? `Needs ${n} attached energy card${n > 1 ? 's' : ''}` : (t.actUsed ? 'Not after playing an Activity card' : `Discards ${n} energy card${n > 1 ? 's' : ''}, fully heals, ends your turn`),
          disabled: !mayAct || ch.energy.length < n || t.actUsed, value: { type: 'ascend', cardId: c.id, iid } });
      });
    }
    const why = !mayAct ? "You can play this on your turn." : (!canAttach ? "You've used your card play this turn." : 'Attach as energy' + (E.isHeart(c) ? ', or discard to heal (uses your card play).' : '.'));
    const a = await choose(`${E.cardLabel(c)} (worth ${E.cardValue(c)})`, items, why + (E.isAscension(c) ? '<br>Ascension card: play it on a ' + (c.r === 'Q' ? 'Jack' : 'Queen') + ' of any suit.' : ''));
    if (!a) return;
    if (a.type === 'ascend') {
      const ch = P.chars[a.iid], n = c.r === 'Q' ? 1 : 2;
      const ids = await chooseMulti(`Discard ${n} energy card${n > 1 ? 's' : ''} to Ascend`, ch.energy.map(x => ({ label: E.cardLabel(x), sub: 'worth ' + E.cardValue(x), value: x.id })),
        sel => ({ ok: sel.length === n, note: `${sel.length}/${n} chosen` }));
      if (!ids) return;
      a.cardIds = ids;
    }
    act(a);
  }
  function energyNote(ch, c) {
    const d = E.BY_ID[ch.cid], et = E.energyTotals(ch);
    const add = E.cardValue(c), cls = (c.s === CL(d.cls).suit || c.s === 'J') ? add : 0;
    if (d.cls === 'royal') return `♥ Royal: energy ${et.total} → ${et.total + add}`;
    return `${suitSym(d.cls)} ${CL(d.cls).name}: energy ${et.total} → ${et.total + add} (${et.cls} → ${et.cls + cls}${suitSym(d.cls)})`;
  }

  async function clickAct(card) {
    const v = app.view, me = v.me, P = v.players[me], O = v.players[1 - me];
    const d = E.ACT_BY_ID[card.k];
    const mayAct = v.phase === 'play' && v.turn === me && !v.pending.length;
    const ok = await choose(`${d.icon} ${d.name}`, [{ label: 'Play it', disabled: !mayAct, value: true }], esc(d.text) + (mayAct ? '' : '<br>You can play this on your turn.'));
    if (!ok) return;
    const base = { type: 'activity', actId: card.id };
    switch (card.k) {
      case 'potion': {
        const iid = await choose('Heal 30 on…', alive(P).map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), disabled: !P.chars[i].dmg, value: i })));
        if (iid) act({ ...base, iid }); break;
      }
      case 'teleport': {
        const to = await choose('Swap in…', P.bench.map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), value: i })));
        if (to) act({ ...base, to }); break;
      }
      case 'banish': {
        const iid = await choose("Drag which opposing Player into their Arena?", O.bench.map(i => ({ label: nameOf(O, i), sub: hpText(O.chars[i]), value: i })));
        if (iid) act({ ...base, iid }); break;
      }
      case 'dispel': {
        const items = [];
        alive(O).forEach(i => O.chars[i].energy.forEach(c => items.push({ label: `${E.cardLabel(c)} on ${nameOf(O, i)}`, value: { iid: i, cardId: c.id } })));
        if (!items.length) return toast('Your opponent has no energy attached.');
        const x = await choose('Discard which energy?', items);
        if (x) act({ ...base, ...x }); break;
      }
      case 'soullink': {
        const items = [];
        alive(P).forEach(i => P.chars[i].energy.forEach(c => items.push({ label: `${E.cardLabel(c)} on ${nameOf(P, i)}`, value: c.id })));
        if (!items.length) return toast('You have no energy attached.');
        const ids = await chooseMulti('Move which energy?', items, s => ({ ok: s.length > 0 }));
        if (!ids) return;
        const to = await choose('Move it to…', alive(P).map(i => ({ label: nameOf(P, i), value: i })));
        if (to) act({ ...base, cardIds: ids, to }); break;
      }
      case 'mirror': {
        if (!P.hand.length) return toast('You need a playing card to discard.');
        const cardId = await choose('Discard which card?', P.hand.map(c => ({ label: E.cardLabel(c), value: c.id })));
        if (cardId) act({ ...base, cardId }); break;
      }
      case 'phoenix': {
        if (!P.ko.length) return toast('None of your Players are knocked out.');
        const hearts = P.hand.filter(E.isHeart);
        if (hearts.length < 2) return toast('You need 2 hearts in hand.');
        const iid = await choose('Revive which Player?', P.ko.map(i => ({ label: nameOf(P, i), value: i })));
        if (!iid) return;
        const ids = await chooseMulti('Discard 2 hearts', hearts.map(c => ({ label: E.cardLabel(c), value: c.id })), s => ({ ok: s.length === 2, note: `${s.length}/2 chosen` }));
        if (ids) act({ ...base, iid, cardIds: ids }); break;
      }
      default: act(base);
    }
  }
  function hpText(c) { const d = E.BY_ID[c.cid]; return `${d.hp - c.dmg}/${d.hp} HP`; }

  async function doAttack() {
    const v = app.view, me = v.me, P = v.players[me], O = v.players[1 - me];
    const c = P.chars[P.arena], d = E.BY_ID[c.cid];
    const note = v.turnNo === 1 ? "The first player can't attack on turn 1." : v.t.sleepBlocked ? `${d.name} is asleep this turn.` : 'Attacking ends your turn.';
    const blocked = v.turnNo === 1 || v.t.sleepBlocked;
    const idx = await choose(`${d.icon} ${d.name} attacks`, d.attacks.map((a, i) => ({
      label: `${esc(a.name)} ${a.dmg ? '— ' + a.dmg : ''}`, sub: `${E.canPay(c, a) ? '✔ ' : '✖ '}Needs ${costText(a, d.cls)}${a.text ? ' · ' + esc(a.text) : ''}`,
      disabled: blocked || !E.canPay(c, a), value: String(i) })), note);
    if (idx === null) return;
    const action = { type: 'attack', idx: +idx };
    let atk = d.attacks[+idx];
    const foe = O.chars[O.arena], fd = E.BY_ID[foe.cid];
    if (atk.effect === 'mimic') {
      const m = await choose(`Copy which of ${fd.name}'s attacks?`, fd.attacks.map((a, i) => ({ label: `${esc(a.name)} ${a.dmg ? '— ' + a.dmg : ''}`, sub: a.text ? esc(a.text) : '', disabled: a.effect === 'mimic', value: String(i) })));
      if (m === null) return;
      action.mimicIdx = +m; atk = fd.attacks[+m];
    }
    if (atk.target === 'any') {
      const t = await choose('Hit which Player?', alive(O).map(i => ({ label: nameOf(O, i), sub: hpText(O.chars[i]), value: i })));
      if (!t) return; action.target = t;
    }
    if (atk.effect === 'twinbite' && O.bench.length) {
      const t = await choose('Second bite (20) on…', O.bench.map(i => ({ label: nameOf(O, i), sub: hpText(O.chars[i]), value: i })));
      if (!t) return; action.target2 = t;
    }
    act(action);
  }

  async function doRetreat() {
    const v = app.view, P = v.players[v.me], c = P.chars[P.arena], d = E.BY_ID[c.cid];
    if (c.status.noRetreat) return toast(`${d.name} can't retreat this turn.`);
    const to = await choose(`Retreat ${d.name} (cost ${d.retreat})`, P.bench.map(i => ({ label: nameOf(P, i), sub: hpText(P.chars[i]), value: i })), 'Choose who comes in.');
    if (!to) return;
    let ids = [];
    if (d.retreat > 0) {
      const tot = c.energy.reduce((s, x) => s + E.cardValue(x), 0);
      if (tot < d.retreat) return toast(`Not enough energy attached to retreat (need ${d.retreat}).`);
      ids = await chooseMulti(`Discard energy worth ${d.retreat}+`, c.energy.map(x => ({ label: E.cardLabel(x), sub: 'worth ' + E.cardValue(x), value: x.id })),
        s => { const sum = s.reduce((a, id) => a + E.cardValue(c.energy.find(x => x.id === id)), 0); return { ok: sum >= d.retreat, note: `Selected ${sum} / ${d.retreat}` }; });
      if (!ids) return;
    }
    act({ type: 'retreat', to, cardIds: ids });
  }

  async function doHeartDraw() {
    const P = app.view.players[app.view.me];
    const ids = await chooseMulti('Discard 2 hearts to draw 1', P.hand.filter(E.isHeart).map(c => ({ label: E.cardLabel(c), value: c.id })), s => ({ ok: s.length === 2, note: `${s.length}/2 chosen` }));
    if (ids) act({ type: 'heartDraw', cardIds: ids });
  }
  async function confirmEnd() {
    const ok = await choose('End your turn without attacking?', [{ label: 'End turn', value: true }]);
    if (ok) act({ type: 'endTurn' });
  }

  function showLog() {
    openSheet(`<h3>Game log</h3><div class="logfull">${app.view.log.slice().reverse().map(l => `<div>${esc(l)}</div>`).join('')}</div><button class="btn ghost" ${son(closeSheet)}>Close</button>`);
  }
  function showMenu() {
    openSheet(`<h3>Menu</h3>
      ${app.mode === 'host' ? `<p>Room ${esc(app.code)}. Friends join with this link:</p><input readonly value="${esc(shareUrl())}" onclick="this.select()"><button class="btn" ${son(shareLink)}>Share link</button>` : ''}
      <button class="btn alt" ${son(showRules)}>Rules</button>
      <button class="btn ghost" ${son(() => { closeSheet(); leave(); })}>Leave game</button>`);
  }
  function showRules() {
    openSheet(`<h3>How to play</h3>
      <p><b>Goal:</b> knock out all 5 of your opponent's Players.</p>
      <p><b>Your turn:</b> you draw 1 card. Make one card play: attach a playing card to any of your Players as energy, or discard a heart to heal. Play any Activity cards. Retreat once if you like. Then attack (ends your turn) or end your turn.</p>
      <p><b>Energy:</b> attached cards stay. An attack needing 15 (8♦) needs 15 total energy on that Player, with at least 8 in its class suit. Hearts count toward the total only. Card values: 2–10 face value, Q 12, K 13, Ace 14, Joker 10 of any suit. ♥ Royals are classless: their costs are a total only, and they have no weakness.</p>
      <p><b>Classes:</b> ♦ Magic beats ♣ Brute, ♣ Brute beats ♠ Cunning, ♠ Cunning beats ♦ Magic. Hitting the class you beat does +30.</p>
      <p><b>Ascension:</b> Jacks are dealt like other Players. Queens and Kings are in the draw deck. Play a Queen on any Jack, or a King on any Queen (Arena or Bench): discard 1 attached energy card for a Queen, 2 for a King. It fully heals and takes the new card's class. Ascending ends your turn. You can still make your card play first, but you can't Ascend after playing an Activity card. Queens and Kings also work as energy worth 12 and 13.</p>
      <p><b>Hearts:</b> heal 5× the card's value (Ace heals fully). Or discard 2 hearts to draw a card (once per turn).</p>
      <p><b>Other:</b> hand limit 7. When one of your Players is knocked out you draw an Activity card. The first player can't attack on turn 1.</p>
      <button class="btn ghost" ${son(closeSheet)}>Close</button>`);
  }
  function shareLink() {
    const url = shareUrl();
    if (navigator.share) navigator.share({ title: 'Pokermon', text: `Join my Pokermon game (room ${app.code})`, url }).catch(() => { });
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('Link copied'));
  }
  function rematch() {
    if (app.mode === 'local') { app.state = E.newGame([app.state.players[0].name, app.state.players[1].name]); localView(); return; }
    app.state = E.newGame([app.state.players[0].name, app.state.players[1].name]); hostChanged();
  }
  function leave() {
    try { if (app.conn) app.conn.close(); if (app.peer) app.peer.destroy(); } catch (e) { }
    app.mode = null; app.view = null; app.state = null; app.conn = null; app.peer = null; app.status = '';
    history.replaceState(null, '', location.pathname); closeSheet(); render();
  }

  // ---------- boot ----------
  const hostCode = (params().get('host') || '').toUpperCase();
  if (hostCode && app.name && store.get('pkm-host-' + hostCode)) startHost(hostCode, true);
  else if (params().get('local') === '1') { app.name = app.name || 'Player 1'; startLocal(); }
  else render();
  if (!window.Peer) setStatus('Online play could not load. Check your connection and reload.');
  window.__pokermon = app; app.refresh = () => app.mode === "local" ? localView() : render(); // for debugging
})();
