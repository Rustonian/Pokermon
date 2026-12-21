// The Motley Poker table: one person against the computer, to test the rules (poker.js) before it goes online.
(function () {
  const K = window.MOTLEY_POKER, E = window.POKERMON, $ = s => document.querySelector(s);
  const ME = 0, TURN = 30, YOU = 'You';
  const REGULARS = ['SirFlagon', 'OldMags', 'Turnip_Knight', 'ThimbleWitch', 'BrotherHops', 'goblinbreath', 'LadyPumpernickel', 'Mudfoot', 'BardOfBadLuck', 'Wobbly_Wat'];
  let S = { T: null, foes: 2, purse: 20, clock: true, fast: false };   // everything worth keeping
  let sel = null, three = null, left = TURN, owner = '', fxSeen = 0, busyTill = 0, thinkAt = 0, chain = null, sheetFor = '';

  // ---------- icons ----------
  const keys = Object.keys(ICON_MAP).sort((a, b) => b.length - a.length);
  const RE = new RegExp(keys.map(k => Array.from(k).map(c => c + '\ufe0f?').join('')).join('|'), 'gu');
  const ico = t => String(t).replace(RE, m => { const c = ICON_MAP[m.replace(/\ufe0f/g, '')]; return `<img class="emo" alt="${m}" src="${ICON_DATA[c] || '../emoji/' + c + '.webp'}">`; });
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sym = { D: '♦', C: '♣', H: '♥', S: '♠' }, red = s => s === 'D' || s === 'H', coin = '🪙';
  const face = c => c.r === 'JK' ? '★' : c.r + sym[c.s];
  const chip = c => `<span class="chip ${red(c.s) ? 'r' : ''}">${face(c)}</span>`;
  const card = (c, x = '') => `<button class="cd ${red(c.s) ? 'r' : ''} ${c.r === 'JK' ? 'j' : ''} ${x}" data-do="card:${c.id}" aria-label="${E.cardLabel(c)}">${c.r === 'JK' ? 'JK<i>★</i>' : `${c.r}<i>${sym[c.s]}</i>`}</button>`;
  const suit = d => E.DATA.CLASSES[d.cls].suit;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // how Activity cards read at a table (the rest read as in a duel)
  const TXT = { glove: 'Draws a random card from every opponent’s hand, face down. You take one of them; the rest are discarded.', banish: 'Every opponent’s Arena Player swaps with their benched one.',
    dispel: 'Discards the highest attached card from every opponent’s Arena Player.', loaded: 'Every coin flip goes your way until your next turn comes around.', mirror: 'Prevents all damage to your Arena Player until your next turn.',
    trap: 'Secretly traps your Arena Player. Until your next turn, everyone who attacks it takes 30.' };
  const actText = k => TXT[k] || E.ACT_BY_ID[k].text;

  // ---------- moves ----------
  const seat = i => S.T.seats[i], here = () => !!seat(ME) && !seat(ME).leaving, my = () => seat(ME) && seat(ME).P;
  const inHand = () => here() && K.active(S.T).includes(ME);
  const myTurn = () => S.T.phase === 'play' && S.T.turn === ME && inHand();
  function go(p, a) {
    const r = K.apply(S.T, p, a); if (r.err) { if (p === ME) toast(r.err); return r.err; }
    S.T = r.T; sel = null; three = null; if (p === ME) close(); showFx(); render(); return null;
  }
  const act = a => go(ME, a);
  function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true; }, 2600); }

  function open(foes) {
    S.foes = foes; S.T = K.newTable(); fxSeen = 0;
    S.T = K.apply(S.T, ME, { type: 'sit', name: YOU, coins: S.purse }).T; fill(); go(ME, { type: 'deal' });
  }
  function fill() { // Regulars take the empty seats
    const order = S.foes === 1 ? [2] : S.foes === 2 ? [1, 3] : [1, 2, 3];
    for (const i of order) if (!seat(i)) { const used = S.T.seats.filter(Boolean).map(s => s.name), free = REGULARS.filter(n => !used.includes(n)); S.T = K.apply(S.T, i, { type: 'sit', bot: true, coins: 20, name: free[Math.floor(Math.random() * free.length)] }).T; }
  }
  function nextHand() {
    for (let i = 1; i < 4; i++) { const s = seat(i); if (s && (s.coins < K.BUYIN || Math.random() < 0.12)) S.T = K.apply(S.T, i, { type: 'stand' }).T; }
    fill(); const p = S.T.seats.findIndex(Boolean); go(p, { type: 'deal' });
  }

  // ---------- the clock and the computer players ----------
  setInterval(() => {
    const T = S.T; if (!T || document.hidden) return;
    const now = Date.now(); if (now < busyTill) return;
    const who = `${T.hand}:${T.phase}:${T.bet ? T.bet.stage : ''}:${T.turnNo}`;
    if (who !== owner) { owner = who; left = T.phase === 'done' ? 12 : TURN; thinkAt = now + pace(700); }
    const wait = T.phase === 'bet' ? inHand() && T.bet.need.includes(ME) && T.bet.pick[ME] == null : T.phase === 'arena' ? inHand() && !my().ready : myTurn();
    if (wait && S.clock) { left -= 0.2; tick(); if (left <= 0) { close(); go(ME, { type: 'timeout' }); return; } }
    if (T.phase === 'done') { left -= 0.2; tick(); if (left <= 0 && $('#sheet').hidden) nextHand(); return; }
    if (T.phase === 'wait') { if (T.seats.filter(Boolean).length > 1 && !(here() && seat(ME).coins < K.BUYIN && K.ready(T).length < 2)) nextHand(); return; }
    if (now < thinkAt) return;
    let p = null;
    if (T.phase === 'bet') p = T.bet.need.find(i => seat(i).bot && T.bet.pick[i] == null);
    else if (T.phase === 'arena') p = K.active(T).find(i => seat(i).bot && !seat(i).P.ready);
    else if (T.turn !== ME) p = T.turn;
    if (p == null) return;
    thinkAt = now + pace(T.phase === 'play' ? 900 : 450);
    if (go(p, K.bot(T, p)) && go(p, { type: 'endTurn' })) go(p, { type: 'timeout' });
  }, 200);
  const pace = ms => S.fast ? ms * 0.35 : ms;
  function tick() { const c = $('.clock'); if (!c) return; const all = S.T.phase === 'done' ? 12 : TURN; c.firstChild.style.width = Math.max(0, left / all * 100) + '%'; c.classList.toggle('hot', left < 8 && S.T.phase !== 'done'); }

  // ---------- what just happened ----------
  function showFx() {
    const f = S.T.fx; if (!f || f.id === fxSeen) return; fxSeen = f.id;
    const who = f.seat === ME ? 'You' : seat(f.seat) ? seat(f.seat).name : '';
    const cs = f.coins && f.coins.length ? `<div class="coins">${f.coins.map(c => `<div class="coin ${c.h ? 'h' : ''}">${c.h ? 'H' : 'T'}</div>`).join('')}</div>${f.coins.filter(c => c.note).map(c => `<div class="w">${esc(c.note)}</div>`).join('')}` : '';
    const lt = f.loot ? `<div class="lootrow">${card(f.loot.card)}${f.loot.rest.map(c => card(c, 'no')).join('')}</div><div class="w">${f.seat === ME ? 'You keep' : esc(who) + ' keeps'} ${E.cardLabel(f.loot.card)}</div>` : '';
    const title = f.kind === 'coins' ? f.coins[0].label : f.title;
    $('#fx').innerHTML = `<div class="boom">${f.icon ? `<div class="ic">${ico(f.icon)}</div>` : ''}<div class="w">${esc(who)}${f.who ? `: ${esc(f.who)}` : ''}</div><div class="n">${esc(title)}</div>${cs}${lt}</div>`;
    const ms = pace((f.kind === 'attack' ? 2300 : 1500) + (cs ? 700 : 0) + (lt ? 900 : 0)); busyTill = Date.now() + ms;
    clearTimeout(showFx.t); showFx.t = setTimeout(() => { $('#fx').innerHTML = ''; }, ms);
    if (f.hits) setTimeout(() => { const sum = {}; for (const h of f.hits) sum[h.seat + ':' + h.iid] = (sum[h.seat + ':' + h.iid] || 0) + h.amt;
      for (const k in sum) { const e = document.querySelector(`[data-ch="${k}"]`); if (!e) continue; const d = document.createElement('div'); d.className = 'flo'; d.textContent = '-' + sum[k]; e.appendChild(d); e.classList.add('hit'); setTimeout(() => d.remove(), 1700); } }, 60);
  }

  // ---------- drawing ----------
  const STAT = { poison: '☠️', burn: '🔥', sleep: '💤', infect: '🦠', curse: '🔻', noRetreat: '⛓️', dazzle: '💫', tired: '😮‍💨', possessed: '👻', shell: '🛡️', mirror: '🪞', trap: '🪤', charge: '🔥', rest: '⏳' };
  const STAT_SAY = { poison: 'Poisoned: 20 a turn', burn: 'Burned: 10 a turn', sleep: 'Asleep', infect: 'Infected', curse: 'Cursed: next attack does 20 less', noRetreat: "Can't retreat", dazzle: "Confused: can't attack next turn", tired: "Winded: can't attack next turn", possessed: 'One attack is switched off', shell: 'Guarded', mirror: 'Mirror Shield', trap: 'Booby Trap (only you see it)', charge: 'Charged up', rest: 'One attack is resting' };
  const stats = c => Object.keys(STAT).filter(k => c.status[k]);
  function hp(c, d) { const h = Math.max(0, d.hp - c.dmg), p = h / d.hp * 100; return `<div class="hp ${p > 50 ? '' : p > 25 ? 'mid' : 'low'}"><i style="width:${p}%"></i></div><div class="hpt">${h} HP</div>`; }
  function small(i, c, P, bench) {
    if (!c.cid) return `<div class="back" data-ch="${i}:${c.iid}" aria-label="Face-down Player">${c.energy.map(chip).join('')}</div>`;
    const d = E.def(c), ko = P.ko.includes(c.iid);
    return `<div class="pl ${d.cls} ${bench ? 'bn' : ''} ${ko ? 'ko' : ''}" data-ch="${i}:${c.iid}" data-do="look:${i}:${c.iid}" role="button" tabindex="0"><span class="cls ${red(suit(d)) ? 'r' : ''}">${sym[suit(d)]}</span><span class="stt">${stats(c).slice(0, 3).map(k => ico(STAT[k])).join('')}</span><div class="ic">${ico(d.icon)}</div><div class="pn">${esc(d.short || d.name)}</div>${ko ? '<div class="hpt">Out</div>' : hp(c, d)}${bench && !c.energy.length ? '' : `<div class="chips">${c.energy.map(chip).join('')}</div>`}</div>`;
  }
  function dmgText(a, c) {
    if (S.T.phase !== 'play' || !inHand() || my().arena !== c.iid) return { t: a.dmg || (a.effect === 'triplesnap' || a.effect === 'fate' ? 'flip' : '0'), s: '' };
    const x = K.preview(S.T, ME, a), v = x.map(y => y.dmg), lo = Math.min(...v), hi = Math.max(...v), up = x.some(y => y.flips);
    return { t: lo === hi ? lo : lo + '-' + hi, s: (up ? 'up to ' : '') + (x.length > 1 ? 'each' : '') };
  }
  function mine(c, P) {
    const d = E.def(c), ko = P.ko.includes(c.iid), T = S.T, turn = myTurn() && !T.pending.length, fight = turn && P.arena === c.iid && T.t.drawn && T.turnNo > 1 && !T.t.sleepBlocked;
    const pick = !ko && ((T.phase === 'arena' && !P.ready) || (turn && sel));
    return `<div class="pl ${d.cls} ${ko ? 'ko' : ''} ${pick ? 'pick' : ''}" data-ch="0:${c.iid}" data-do="mine:${c.iid}" role="button" tabindex="0"><span class="cls ${red(suit(d)) ? 'r' : ''}">${sym[suit(d)]}</span><span class="stt">${stats(c).map(k => ico(STAT[k])).join('')}</span><div class="ic">${ico(d.icon)}</div><div class="pn">${esc(d.short || d.name)}</div>${ko ? '<div class="hpt">Out</div>' : hp(c, d)}<div class="chips">${c.energy.map(chip).join('')}</div>
      ${d.attacks.map((a, i) => { const off = E.attackOff(c, i) || E.resting(c, a), ok = E.canPay(c, a) && !off, x = dmgText(a, c), need = a.total ? `${a.total} pips${a.min ? `, ${a.min}${sym[suit(d)]}` : ''}` : 'free';
        return `<button class="at ${off ? 'off' : ok ? 'go' : ''} ${ok && fight && !sel ? 'use' : ''}" data-do="${ok && fight && !sel ? 'atk:' + i : 'mine:' + c.iid}"><span><b>${esc(a.name)}</b><small>${need}</small></span><strong>${x.t}<small>${x.s}</small></strong></button>`; }).join('')}</div>`;
  }
  function foe(v, i) {
    const s = v.seats[i], T = v; if (!s) return '';
    const P = s.P, gone = s.folded || s.out || !s.in, bet = T.phase === 'bet' && T.bet.need.includes(i), win = T.phase === 'done' && T.result && T.result.win === i;
    const sub = !P ? 'waiting' : bet ? (T.bet.done.includes(i) ? 'has chosen' : 'choosing…') : T.phase === 'arena' ? (P.ready ? 'ready' : 'choosing…') : gone ? '' : `${P.handN + P.actsN} in hand`;
    const cs = !P || !s.paid ? '' : P.arena ? small(i, P.chars[P.arena], P) + Object.values(P.chars).filter(c => c.iid !== P.arena).map(c => small(i, c, P, true)).join('') : Object.values(P.chars).map(c => small(i, c, P, true)).join('');
    return `<div class="foe ${T.phase === 'play' && T.turn === i ? 'on' : ''} ${gone ? 'gone' : ''} ${win ? 'on' : ''}"><div class="nm"><b>${esc(s.name)}</b></div><div class="sub"><span>${win ? 'Wins the pot' : sub}</span><span>${ico(coin)}${s.coins}</span></div><div class="cards">${cs}</div>${win ? '' : s.out ? '<div class="badge">Out</div>' : s.folded ? '<div class="badge">Folded</div>' : ''}</div>`;
  }
  function line(l) { return ico(esc(l.m.replace(/^=== | ===$/g, '').replace(/^--- (.*) ---$/, '$1').replace(/\bYou's\b/g, 'Your').replace(/\bYou (draws|attaches|uses|plays|ends|discards|takes|wins|pays|folds|goes|turns|keeps|sits|gets|runs)\b/g, (m, w) => 'You ' + (w === 'goes' ? 'go' : w.replace(/(ch|s)es$/, '$1').replace(/s$/, ''))).replace(/^(You .*) and shuffles/, '$1 and shuffle').replace(/and keeps it/, l.m.startsWith('You ') ? 'and keep it' : 'and keeps it'))); }
  const CLOCK = '<div class="clock"><i></i></div>';
  function bar(v) {
    const T = v, P = my();
    if (T.phase === 'done') { const r = T.result, w = r.win; return `<div class="bar">${CLOCK}<div class="t">${w == null ? `Everyone folded. ${r.pot} coins stay in the pot for the next hand.` : w === ME ? `You win the pot: ${r.pot} coins!` : `${esc(T.seats[w].name)} wins ${r.pot} coins.`}</div>
      ${here() && seat(ME).coins < K.BUYIN ? `<p>You need ${K.BUYIN} coins to sit in.</p><button class="btn" data-do="rebuy">Take 20 more practice coins</button>` : `<div class="row"><button class="btn" data-do="deal">Deal the next hand</button>${here() ? '<button class="btn alt" data-do="up">Get up</button>' : '<button class="btn alt" data-do="down">Sit down</button>'}</div>`}</div>`; }
    if (!here()) return `<div class="bar"><div class="t">You’re watching.<small>Sit down and you’re dealt into the next hand.</small></div><button class="btn" data-do="down">Sit down</button></div>`;
    const s = seat(ME);
    if (!s.in) return '<div class="bar"><div class="t">You’re in from the next hand.</div></div>';
    if (s.out || s.folded) return `<div class="bar"><div class="t">${s.out ? 'Both your Players are out.' : 'You folded.'}<small>Watch the rest of the hand, or skip ahead.</small></div><div class="row"><button class="btn" data-do="skip">Skip to the end</button><button class="btn alt" data-do="up">Get up</button></div></div>`;
    if (T.phase === 'bet') { const b = T.bet; if (!b.need.includes(ME) || b.done.includes(ME)) return '<div class="bar"><div class="t">Waiting for the others to choose…</div></div>';
      const first = b.stage === 1, say = { 1: 'See your Players?', 2: 'See your hand?', 3: 'First knockout. Stay in?', 4: 'Someone is out. Stay in?' }[b.stage];
      return `<div class="bar">${CLOCK}<div class="t">${say}<small>${plural(b.cost, 'coin')}${T.pot ? `, with ${T.pot} in the pot` : ''}. Everyone chooses at once.${first ? '' : ' Fold and you lose what you’ve put in.'}</small></div><div class="row"><button class="btn" data-do="stay">Pay ${b.cost} ${ico(coin)}</button><button class="btn alt" data-do="fold">${first ? 'Sit this one out' : 'Fold'}</button></div></div>`; }
    if (T.phase === 'arena') return P.ready ? '<div class="bar"><div class="t">Waiting for the others…</div></div>' : `<div class="bar">${CLOCK}<div class="t">Who starts in the Arena?<small>Tap one of your Players. The other waits face down on the Bench.</small></div></div>`;
    if (!myTurn()) return `<div class="bar"><div class="t">${esc(T.seats[T.turn].name)}’s turn</div></div>`;
    if (T.pending.length) return `<div class="bar">${CLOCK}<button class="btn" data-do="pend">Choose your card</button></div>`;
    if (T.t.drawn === false) return `<div class="bar">${CLOCK}<div class="t">Your turn${T.t.blockWhy ? `<small>Your Arena Player is ${T.t.blockWhy} and can’t attack.</small>` : ''}</div><button class="btn" data-do="draw">Draw</button></div>`;
    if (three) return `<div class="bar">${CLOCK}<div class="t">Discard 3 of one suit to draw 1<small>Hearts are wild. ${three.length} of 3 chosen.</small></div><div class="row"><button class="btn" data-do="three3" ${three.length === 3 ? '' : 'disabled'}>Discard and draw</button><button class="btn alt" data-do="three0">Cancel</button></div></div>`;
    const c = P.chars[P.arena], up = P.bench[0] && P.chars[P.bench[0]], cost = E.retreatCost(P, c), can = up && !T.t.retreated, played = T.t.playUsed && !T.t.extraAttach;
    return `<div class="bar">${CLOCK}<div class="t">${sel ? 'Tap one of your Players' : played ? 'Attack, or end your turn' : 'Play a card from your hand'}${T.turnNo === 1 ? '<small>You go first, so you can’t attack this turn.</small>' : T.t.blockWhy ? `<small>Your Arena Player is ${T.t.blockWhy} and can’t attack.</small>` : ''}</div>
      <div class="row">${up && E.def(up).benchTeleport ? `<button class="btn alt" data-do="tele" ${can ? '' : 'disabled'}>Teleport in</button>` : ''}<button class="btn alt" data-do="retreat" ${can && c.energy.length >= cost && !c.status.noRetreat ? '' : 'disabled'}>Retreat (${cost})</button><button class="btn alt" data-do="three" ${E.hasDrawSet(P.hand) && !T.t.heartDraw ? '' : 'disabled'}>3 for 1</button><button class="btn alt" data-do="end">End turn</button></div></div>`;
  }
  function render() {
    save(); const T = S.T;
    if (!T) return room();
    const v = K.viewFor(T, ME), P = here() || (seat(ME) && seat(ME).P) ? v.seats[ME] && v.seats[ME].P : null, s = v.seats[ME], foes = [1, 2, 3].filter(i => v.seats[i]);
    const log = v.log.slice(-2).reverse(), me = P && s.paid && !s.folded;
    $('#app').innerHTML = `<div class="top"><h2>Motley Poker</h2><span class="c">${ico(coin)} ${s ? s.coins : S.purse}</span><button data-do="menu" aria-label="Menu">☰</button></div>
      <div class="felt"><div class="foes" style="--n:${foes.length || 1}">${foes.map(i => foe(v, i)).join('')}</div>
      <div class="mid"><div class="potbox"><small>Pot</small>${T.pot || T.carry}</div><button class="log" data-do="log">${log.map(l => `<div>${line(l)}</div>`).join('')}</button></div>
      ${me ? `<div class="me ${T.phase === 'play' && T.turn === ME ? 'on' : ''}"><div class="mine">${(P.arena ? [P.arena, ...Object.keys(P.chars).filter(i => i !== P.arena)] : Object.keys(P.chars)).map(i => `<div><div class="lab">${!P.arena || P.ko.includes(i) ? '&nbsp;' : i === P.arena ? 'Arena' : P.chars[i].hid ? 'Bench, face down' : 'Bench'}</div>${mine(P.chars[i], P)}</div>`).join('')}</div></div>` : ''}</div>
      <div class="tray">${me && P.hand.length + P.acts.length ? `<div class="hand">${P.hand.map(c => card(c, sel === c.id || (three && three.includes(c.id)) ? 'sel' : '')).join('')}</div><div class="hand">${P.acts.map(a => { const x = E.ACT_BY_ID[a.k]; return `<button class="cd act" data-do="act:${a.id}"><i>${ico(x.icon)}</i>${esc(x.name)}</button>`; }).join('')}</div>` : ''}</div>${bar(v)}`;
    tick();
    if (sheetFor === 'turn' && !myTurn()) close();
    if (myTurn() && T.pending.length && $('#sheet').hidden) pend();
  }
  function room() {
    const st = { 1: ['', 'left:50%;top:-22px;translate:-50%'], 2: ['', 'left:-14px;top:38%', 'right:-14px;top:38%'], 3: ['', 'left:-14px;top:38%', 'left:50%;top:-22px;translate:-50%', 'right:-14px;top:38%'] }[S.foes];
    $('#app').innerHTML = `<div class="room"><h1>Motley Poker</h1><p>Two Players each. Pay to see them, pay to see your hand, and the last one standing takes the pot.</p><div class="oval"><div class="pot">52</div>${st.slice(1).map(x => `<div class="st" style="${x}">Regular</div>`).join('')}<div class="st you" style="left:50%;bottom:-22px;translate:-50%">You</div></div>
      <p>How many opponents?</p><div class="seg">${[1, 2, 3].map(n => `<button class="${S.foes === n ? 'on' : ''}" data-do="n:${n}">${n}</button>`).join('')}</div><button class="btn" data-do="open">Open a table</button><button class="btn alt" data-do="rules">How it works</button><p>A test table against the computer. Coins here are practice coins, not your real ones.</p></div>`;
  }

  // ---------- sheets ----------
  function sheet(html, tie) { sheetFor = tie || ''; $('#sheet').innerHTML = `<div class="pane" role="dialog" aria-modal="true">${html}</div>`; $('#sheet').hidden = false; }
  function close() { $('#sheet').hidden = true; sheetFor = ''; chain = null; }
  const CLOSE = '<button class="btn alt" data-do="close">Close</button>';
  function ask(title, text, opts) { return new Promise(res => { chain = res; sheet(`<h2>${esc(title)}</h2>${text ? `<p>${text}</p>` : ''}${opts.map((o, i) => `<button class="btn ${o.alt ? 'alt' : ''}" data-do="opt:${i}">${o.html || esc(o.t)}</button>`).join('')}<button class="btn alt" data-do="close">Cancel</button>`, 'turn'); ask.o = opts; }); }
  function fan(n) { return new Promise(res => { chain = res; ask.o = Array.from({ length: n }, (_, i) => ({ v: i })); sheet(`<h2>Take one</h2><p>One card from each opponent, shuffled. The one you turn over is yours; the rest are discarded.</p><div class="hand" style="justify-content:center">${ask.o.map((o, i) => `<button class="cd dn" data-do="opt:${i}" aria-label="Face-down card ${i + 1}"></button>`).join('')}</div>${CLOSE}`, 'turn'); }); }
  const others = () => K.foesOf(S.T, ME).map(i => [i, seat(i).P]);
  async function doAttack(idx) {
    const P = my(), c = P.chars[P.arena], a = { type: 'attack', idx }; let atk = E.def(c).attacks[idx];
    if (atk.effect === 'mimic') { const o = others().flatMap(([i, O]) => E.def(O.chars[O.arena]).attacks.map((x, k) => ({ x, i, k, who: E.shortName(O.chars[O.arena]) }))).filter(o => o.x.effect !== 'mimic');
      const p = await ask('Copy which attack?', '', o.map(y => ({ t: `${y.who}: ${y.x.name} (${y.x.dmg})`, v: y }))); a.mimicOf = p.i; a.mimicIdx = p.k; atk = p.x; }
    const bench = others().some(([, O]) => O.bench.length), hurt = others().some(([, O]) => O.chars[O.arena].dmg > 0), charging = E.uncharged(c, atk);
    if (!charging) {
      if (atk.target === 'any' && bench) a.where = await ask(atk.name, 'It hits everyone. Where?', [{ t: 'Their Arena Players', v: 'arena' }, { t: 'Their benched Players', v: 'bench' }]);
      if (atk.effect === 'lure' && bench) a.pull = await ask(atk.name, 'Pull everyone’s benched Player into the Arena first?', [{ t: 'Yes, pull them in', v: true }, { t: 'No, just attack', v: false }]);
      if (atk.effect === 'possess') a.possessIdx = await ask(atk.name, 'Which attack do you switch off, on every opposing Arena Player?', [0, 1].map(k => ({ v: k, t: `${k ? 'Second' : 'First'}: ${others().map(([, O]) => (E.def(O.chars[O.arena]).attacks[k] || { name: 'none' }).name).join(', ')}` })));
      if (atk.boostDiscard && hurt && c.energy.length >= atk.boostDiscard) a.boost = await ask(atk.name, `Discard ${plural(atk.boostDiscard, 'attached card')} for ${atk.boost} more against damaged Players?`, [{ t: 'Yes', v: true }, { t: 'No', v: false }]);
      if (atk.perDiscard) a.extra = await ask(atk.name, `${atk.perDiscard} more for each attached card you discard, lowest first.`, c.energy.map((x, k) => ({ v: k + 1, t: `Discard ${k + 1}: +${atk.perDiscard * (k + 1)}` })));
      if (atk.effect === 'smokebomb' && P.bench.length) a.swapTo = await ask(atk.name, `Then swap with ${E.def(P.chars[P.bench[0]]).name}?`, [{ t: 'Swap', v: P.bench[0] }, { t: 'Stay in the Arena', v: null }]);
      const n = atk.effect === 'plunder' ? others().filter(([, O]) => O.chars[O.arena].energy.length).length : atk.effect === 'nightraid' ? others().filter(([, O]) => O.bench.some(i => O.chars[i].energy.length)).length : atk.effect === 'pickpocket' ? others().filter(([, O]) => O.hand.length).length : 0;
      if (n > 1) a.slot = await fan(n);
    }
    if (a.boost === false) delete a.boost; if (!a.swapTo) delete a.swapTo;
    act(a);
  }
  async function doAct(id) {
    const P = my(), c = P.acts.find(x => x.id === id), k = c.k, x = E.ACT_BY_ID[k], a = { type: 'activity', actId: id }, up = [P.arena, ...P.bench].filter(Boolean);
    const can = myTurn() && S.T.t.drawn && !S.T.pending.length;
    if (!can) return sheet(`<h2>${ico(x.icon)} ${esc(x.name)}</h2><p>${esc(actText(k))}</p>${CLOSE}`);
    const who = i => ({ v: i, t: `${E.def(P.chars[i]).name} (${Math.max(0, E.def(P.chars[i]).hp - P.chars[i].dmg)} HP)` });
    if (k === 'potion') a.iid = await ask(x.name, esc(actText(k)), up.map(who));
    else if (k === 'phoenix') { const hs = P.hand.filter(E.isHeart).sort((m, n) => E.cardValue(m) - E.cardValue(n)); if (!P.ko.length || hs.length < 2) return toast(P.ko.length ? 'You need 2 hearts in hand.' : 'None of your Players is knocked out.'); a.iid = await ask(x.name, `Discards ${hs.slice(0, 2).map(E.cardLabel).join(' and ')}.`, P.ko.map(i => ({ v: i, t: 'Bring back ' + E.def(P.chars[i]).name }))); a.cardIds = hs.slice(0, 2).map(h => h.id); }
    else if (k === 'grave') { const d = S.T.discard; if (!d.length) return toast('The discard pile is empty.'); a.cardId = await pickCard(x.name, 'Take a card from the discard pile.', d); }
    else if (k === 'soullink') { if (up.length < 2) return toast('You only have one Player left.'); const o = up.flatMap(i => P.chars[i].energy.map(e => ({ v: { id: e.id, to: up.find(j => j !== i) }, t: `${E.cardLabel(e)} from ${E.def(P.chars[i]).name}` }))); up.forEach(i => { if (P.chars[i].energy.length > 1) o.push({ v: { all: i, to: up.find(j => j !== i) }, t: `Everything from ${E.def(P.chars[i]).name}` }); }); if (!o.length) return toast('No attached cards to move.'); const m = await ask(x.name, 'What moves to your other Player?', o); a.to = m.to; a.cardIds = m.all ? P.chars[m.all].energy.map(e => e.id) : [m.id]; }
    else { await ask(`${x.name}`, esc(actText(k)), [{ t: 'Play it', v: 1 }]); if (k === 'teleport') { if (!P.bench[0]) return toast('Nobody is on your Bench.'); a.to = P.bench[0]; }
      if (k === 'glove') { const n = others().filter(([, O]) => O.hand.length).length; if (n > 1) a.slot = await fan(n); } }
    act(a);
  }
  const byRank = cs => cs.slice().sort((a, b) => 'DCSHJ'.indexOf(a.s) - 'DCSHJ'.indexOf(b.s) || E.cardValue(b) - E.cardValue(a));
  function pickCard(title, text, cs) { return new Promise(res => { chain = res; const l = byRank(cs); ask.o = l.map(c => ({ v: c.id })); sheet(`<h2>${esc(title)}</h2><p>${text}</p><div class="hand">${l.map((c, i) => card(c).replace(`card:${c.id}`, `opt:${i}`)).join('')}</div><button class="btn alt" data-do="close">Cancel</button>`, 'turn'); }); }
  async function pend() {
    const pd = S.T.pending[0]; if (!pd) return;
    if (pd.type === 'crystal') act({ type: 'crystalPick', cardId: await pickCard('Crystal Ball', 'Take one. The other two go back on the draw pile.', pd.cards) });
    if (pd.type === 'map') { const cardId = pd.cards.length ? await pickCard('Treasure Map', 'First, take any playing card.', pd.cards) : null; const actK = pd.acts.length ? await ask('Treasure Map', 'Now take any Activity card.', pd.acts.map(k => ({ v: k, html: `${ico(E.ACT_BY_ID[k].icon)} ${esc(E.ACT_BY_ID[k].name)}` }))) : null; act({ type: 'mapPick', cardId, actK }); }
  }
  function look(i, iid) {
    const P = seat(i).P, c = P.chars[iid], d = E.def(c), b = E.DATA.CLASSES[d.cls].beats;
    sheet(`<h2>${ico(d.icon)} ${esc(d.name)}</h2><p>${sym[suit(d)]} ${E.DATA.CLASSES[d.cls].name}${b ? `, beats ${E.DATA.CLASSES[b].name}` : ''} · ${Math.max(0, d.hp - c.dmg)} of ${d.hp} HP · Retreat ${d.retreat}</p>${d.ability ? `<p><b>Ability.</b> ${esc(d.ability)}</p>` : ''}${stats(c).filter(k => k !== 'trap' || i === ME).map(k => `<p>${ico(STAT[k])} ${STAT_SAY[k]}</p>`).join('')}<div class="chips" style="justify-content:flex-start">${c.energy.map(chip).join('')}</div>
      ${d.attacks.map(a => `<p><b>${esc(a.name)}: ${a.dmg}</b><br><span class="muted">${a.total ? `Needs ${a.total} pips${a.min ? `, at least ${a.min}${sym[suit(d)]}` : ''}` : 'Needs no pips'}${a.text ? '. ' + esc(a.text) : ''}</span></p>`).join('')}<p class="muted">Damage is split between all opponents. Anything else the attack does hits everyone.</p>${CLOSE}`);
  }
  function rules() { sheet(`<h2>How it works</h2><ul><li><b>1 coin</b> to see your two Players.</li><li><b>1 more</b> to see your hand: ${plural(4, 'playing card')} and 2 Activity cards.</li><li><b>2 more</b> to stay in after the first knockout.</li><li><b>3 more</b> to stay in once somebody has lost both Players.</li></ul><p>Everyone bets at the same time. Last one in takes the pot.</p><ul><li>Attacks hit everyone. The damage is split evenly, rounded up to the next 5.</li><li>Side effects hit everyone in full: infections, confusion, swaps.</li><li>Steals pull a card from every opponent, face down. The thief takes one and the rest are discarded.</li><li>You have 30 seconds. Miss a turn and it just ends. Miss a bet and you fold.</li><li>The benched Player stays face down until it enters the Arena.</li></ul><p>The rest plays like a normal duel, poker hand bonuses included: draw, play one card, attack.</p>${CLOSE}`); }
  function menu() { sheet(`<h2>Table</h2>${S.T ? (here() ? '<button class="btn alt" data-do="up">Get up from the table</button>' : '<button class="btn" data-do="down">Sit down</button>') : ''}<button class="btn alt" data-do="rules">How it works</button><button class="btn alt" data-do="tclock">30 second timer: ${S.clock ? 'on' : 'off'}</button><button class="btn alt" data-do="tfast">Computer players: ${S.fast ? 'fast' : 'normal speed'}</button><button class="btn alt" data-do="leave">Close this table</button>${CLOSE}`); }
  function skip() { // the computer players finish the hand without the show
    let T = S.T, n = 0; while (T.phase !== 'done' && n++ < 4000) { const p = T.phase === 'bet' ? T.bet.need.find(i => T.bet.pick[i] == null) : T.turn; let r = K.apply(T, p, K.bot(T, p)); if (r.err) r = K.apply(T, p, { type: 'endTurn' }); if (r.err) r = K.apply(T, p, { type: 'timeout' }); if (r.err) break; T = r.T; }
    S.T = T; if (T.fx) fxSeen = T.fx.id; busyTill = 0; $('#fx').innerHTML = ''; render();
  }

  // ---------- taps ----------
  const DO = {
    n: x => { S.foes = +x; render(); }, open: () => { if (S.purse < K.BUYIN) S.purse = 20; open(S.foes); }, rules, menu, close,
    log: () => sheet(`<h2>This table so far</h2>${K.viewFor(S.T, ME).log.slice().reverse().map(l => `<div class="lg ${/^(===|---)/.test(l.m) ? 'h' : ''}">${line(l)}</div>`).join('')}${CLOSE}`),
    stay: () => act({ type: 'bet', stay: true }), fold: () => act({ type: 'bet', stay: false }), draw: () => act({ type: 'draw' }), end: () => act({ type: 'endTurn' }), pend, skip,
    deal: () => { if (S.T.phase === 'done') nextHand(); }, rebuy: () => { S.T.seats[ME].coins += 20; nextHand(); },
    up: () => { S.purse = seat(ME).coins; close(); go(ME, { type: 'stand' }); }, down: () => { close(); if (S.purse < K.BUYIN) S.purse = 20; go(ME, { type: 'sit', name: YOU, coins: S.purse }); },
    leave: () => { if (seat(ME)) S.purse = seat(ME).coins; S.T = null; close(); render(); },
    tclock: () => { S.clock = !S.clock; left = TURN; menu(); save(); }, tfast: () => { S.fast = !S.fast; menu(); save(); },
    look: (i, iid) => look(+i, iid), atk: i => doAttack(+i), act: id => doAct(id),
    opt: i => { const f = chain, o = ask.o[+i]; chain = null; close(); if (f) f(o.v); },
    three: () => { three = []; sel = null; render(); }, three0: () => { three = null; render(); }, three3: () => act({ type: 'heartDraw', cardIds: three }),
    card: id => { if (!my() || !my().hand.some(c => c.id === id)) return; if (three) { three = three.includes(id) ? three.filter(x => x !== id) : three.length < 3 ? three.concat(id) : three; return render(); }
      if (!myTurn()) return; if (S.T.t.drawn === false) return toast('Draw your card first.'); if (S.T.t.playUsed && !S.T.t.extraAttach) return toast('You already played a card this turn.'); sel = sel === id ? null : id; render(); },
    retreat: async () => { const P = my(), c = P.chars[P.arena], n = E.retreatCost(P, c), pay = c.energy.slice().sort((a, b) => E.cardValue(a) - E.cardValue(b)).slice(0, n); await ask('Retreat', `${E.def(P.chars[P.bench[0]]).name} comes in.${n ? ` It costs ${pay.map(E.cardLabel).join(' and ')}.` : ''}`, [{ t: 'Retreat', v: 1 }]); act({ type: 'retreat', to: P.bench[0], cardIds: pay.map(x => x.id) }); },
    tele: () => act({ type: 'teleportIn', iid: my().bench[0] }),
    mine: async iid => { const P = my(), T = S.T; if (T.phase === 'arena' && !P.ready && inHand()) return act({ type: 'arena', iid }); if (!sel || !myTurn() || P.ko.includes(iid)) return look(ME, iid);
      const c = P.hand.find(x => x.id === sel), w = P.chars[iid], id = sel;
      if (E.isHeart(c) && (w.dmg || w.status.infect)) { const h = Math.min(w.dmg, E.healAmount(c, E.heartsDouble({ players: [P] }, 0))); const m = await ask(`${E.cardLabel(c)} on ${E.def(w).name}`, '', [{ t: `Heal ${h}${w.status.infect ? ' and cure the infection' : ''}`, v: 'heal' }, { t: 'Attach it for pips', v: 'attach' }]); return act({ type: m, cardId: id, iid }); }
      act({ type: 'attach', cardId: id, iid }); },
  };
  document.addEventListener('click', e => { if (e.target.id === 'sheet') return close(); const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; const [k, ...x] = b.dataset.do.split(':'); DO[k](...x); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute('role') === 'button') { e.preventDefault(); e.target.click(); } });

  function save() { try { localStorage.setItem('motley-poker', JSON.stringify(S)); } catch (e) { } }
  function boot(d) { let was = d && d.foes ? d : null; if (!was) try { was = JSON.parse(localStorage.getItem('motley-poker')); } catch (e) { } if (was && was.foes) S = Object.assign(S, was); if (S.T && S.T.v !== 1) S.T = null; if (S.T && S.T.fx) fxSeen = S.T.fx.id; render(); }
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => S);
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
  window.__poker = { get S() { return S; }, set S(x) { S = x; }, render };
})();
