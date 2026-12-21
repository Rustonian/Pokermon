// Motley Stumble: the nine mini games' screens. Each one is play(box, P, rnd) and resolves with
// { scores, show }: scores (more is better) for the prizes, show is what each player's line says at the end.
// P: the four players { name, art, color }; seat 0 is you. The rule for all of them: lock in, reveal, watch.
(function () {
  const L = window.MOTLEY_STUMBLE, K = window.STUMBLE_KIT, M = window.MAGIC_LABYRINTH, { el, img, wait, ask, set, card, beep } = K, T = L.TUNE;
  const others = [1, 2, 3], G = {};

  // the frame every game shares: title, the four seats, a body and a foot
  function frame(box, P, title) {
    const seat = P.map(p => { const s = el('div.seat', { c: p.color }, img(p.art), el('span', null, '')); return s; });
    const body = el('div.body'), foot = el('div.foot');
    set(box, el('div.mg', null, el('h3', null, title), el('div.seats', null, seat), body, foot));
    return { body, foot, seat: (i, text, cls) => { seat[i].lastChild.textContent = text; seat[i].className = 'seat' + (cls ? ' ' + cls : ''); } };
  }
  const lockAll = f => L.seats.forEach(i => f.seat(i, i ? 'Locked in' : 'Your pick'));
  const chip = (P, i, n) => el('span.chip', { c: P[i].color, aria: P[i].name + ' ' + n }, String(n));

  // betting ten chips over several spots: tap a spot to add one. draw(bets) refreshes the spots
  function placeBets(f, spots, bots, draw) {
    const b = spots.map(() => 0);
    return ask(done => {
      const left = () => T.chips - L.sum(b), hint = el('div.hint'), go = el('button.btn', { onclick: () => done(b) }, 'Lock in'), clr = el('button.btn.alt', { onclick: () => { b.fill(0); show(); } }, 'Clear');
      const show = () => { draw(b); hint.textContent = left() ? `Tap a bet to add a chip. ${left()} to place` : 'All ten are down'; go.disabled = left() > 0; };
      spots.forEach((s, k) => { s.onclick = () => { if (left()) { b[k]++; beep(300 + b[k] * 40, .05); show(); } }; });
      set(f.foot, hint, el('div.row', null, clr, go)); show();
    }, bots).then(v => { spots.forEach(s => { s.onclick = null; }); return v; });
  }

  // ---------- Three Rolls ----------
  G.dice = async (box, P, rnd) => {
    const f = frame(box, P, 'Three Rolls'), bets = L.seats.map(() => L.botDice(rnd));
    const spots = L.BETS.map(b => el('button.bet', null, el('span', null, b.name), el('em', null, b.pays + 'x'), el('div.cs')));
    const dice = el('div.dicebox', null, K.die(3, '.big'), K.die(4, '.big')), tots = [0, 1, 2].map(() => el('b', null, '')); 
    set(f.body, el('div.dicebox', null, dice, el('div.totals', null, tots)), el('div.bets', null, spots)); lockAll(f);
    const chips = all => spots.forEach((s, k) => set(s.lastChild, (all || [bets[0]]).map((b, i) => b[k] ? chip(P, i, b[k]) : null)));
    bets[0] = (await placeBets(f, spots, () => L.botDice(rnd), b => { bets[0] = b; chips(); })).slice();
    set(f.foot, el('div.word', null, 'Bets are in!')); chips(bets); beep(660, .15); L.seats.forEach(i => f.seat(i, '0 chips')); await wait(2300);
    const rolls = [];
    for (let n = 0; n < 3; n++) {
      set(f.foot, el('div.word', null, ['First roll', 'Second roll', 'Last roll'][n]));
      for (let k = 0; k < 9; k++) { set(dice, K.die(1 + L.int(rnd, 6), '.big'), K.die(1 + L.int(rnd, 6), '.big')); beep(180 + k * 10, .03); await wait(80 + k * 8); }
      const r = [1 + L.int(rnd, 6), 1 + L.int(rnd, 6)]; rolls.push(r); set(dice, r.map(x => K.die(x, '.big'))); tots[n].textContent = r[0] + r[1]; beep(440, .15);
      await wait(450);
      L.BETS.forEach((b, k) => { spots[k].className = 'bet ' + b.check(rolls).replace('open', ''); });
      L.seats.forEach(i => f.seat(i, L.settle(bets[i], rolls) + ' chips'));
      const w = L.BETS.filter(b => b.check(rolls) === 'won' && b.check(rolls.slice(0, -1)) !== 'won' && bets.some(x => x[L.BETS.indexOf(b)]));
      if (w.length) beep(780, .25);
      set(f.foot, el('div.word', null, `${r[0] + r[1]}${r[0] === r[1] ? ', doubles' : ''}!`), el('div.hint', null, w.length ? w.map(b => b.name).join(' and ') + (w.length > 1 ? ' pay' : ' pays') : 'Nothing pays yet'));
      await wait(1900);
    }
    const scores = bets.map(b => L.settle(b, rolls)); return { scores, show: scores.map(s => s + ' chips') };
  };

  // ---------- The Suit Race ----------
  G.race = async (box, P, rnd) => {
    const f = frame(box, P, 'The Suit Race'), R = L.dealRace(rnd), bets = L.seats.map(() => L.botRace(rnd, R.pays)), at = { C: 0, S: 0, D: 0, H: 0 };
    const ace = L.SUITS.map(s => card({ r: 14, s })), trk = L.SUITS.map((s, k) => el('button.trk', { aria: 'Bet on ' + L.SUIT[s].name }, ace[k])), cs = L.SUITS.map(() => el('div.cs')), side = L.SUITS.map((s, k) => el('div', null, el('em', null, R.pays[k] + 'x'), cs[k])), lane = L.SUITS.map((s, k) => el('div.lane', null, trk[k], side[k]));
    const put = k => { ace[k].style.left = `calc(${at[L.SUITS[k]] / (T.raceSteps + 1) * 100}% + 4px)`; }; L.SUITS.forEach((s, k) => put(k));
    const top = el('div.trail', null, R.shown.map(c => card(c))), head = el('div.hint', null, 'Out of the deck');
    set(f.body, head, top, lane); lockAll(f);
    const chips = all => cs.forEach((c, k) => set(c, (all || [bets[0]]).map((b, i) => b[k] ? chip(P, i, b[k]) : null)));
    bets[0] = (await placeBets(f, trk, () => L.botRace(rnd, R.pays), b => { bets[0] = b; chips(); })).slice();
    set(f.foot, el('div.word', null, 'Bets are in!')); chips(bets); L.seats.forEach(i => f.seat(i, '')); await wait(2300);
    head.textContent = 'And they are off'; set(top);
    for (const c of R.flips) {
      set(top, [...top.children].slice(-6), card(c, '.new')); const k = L.SUITS.indexOf(c.s); at[c.s]++; put(k); beep(260 + at[c.s] * 70, .08);
      const near = Math.max(...Object.values(at)) === T.raceSteps - 1; set(f.foot, el('div.word', null, L.SUIT[c.s].name + (at[c.s] === T.raceSteps ? ' win!' : near && at[c.s] === 4 ? ', one to go!' : ' move'))); await wait(near ? 1050 : 720);
    }
    const w = L.SUITS.indexOf(R.win); lane[w].classList.add('win'); beep(880, .3);
    const scores = bets.map(b => L.betPay(b[w], R.pays[w])); scores.forEach((s, i) => f.seat(i, s + ' chips', s ? 'good' : '')); await wait(1900);
    return { scores, show: scores.map(s => s + ' chips') };
  };

  // ---------- Twenty-One ----------
  G.bj = async (box, P, rnd) => {
    const f = frame(box, P, 'Twenty-One'), chips = [0, 0, 0, 0].map(() => T.chips), show = () => L.seats.forEach(i => f.seat(i, chips[i] + ' chips'));
    for (let h = 0; h < T.twentyOneHands; h++) {
      const best = Math.max(...chips), borrowed = chips.map(c => c < 1); chips.forEach((c, i) => { if (c < 1) chips[i] = 1; }); show();
      set(f.body, img('1f417', 'hero'), el('div.word', null, `Hand ${h + 1} of ${T.twentyOneHands}`), el('p', null, borrowed[0] ? 'You are broke. The War Orc lends you a chip.' : h === 2 ? 'Last hand. Go big?' : 'How much are you in for?'));
      let n = Math.min(chips[0], 3);
      const bets = chips.map((c, i) => L.botBet21(c, h, best, rnd));
      bets[0] = await ask(done => { const b = el('div.word'), upd = d => { n = Math.max(1, Math.min(chips[0], n + d)); b.textContent = n + (n === 1 ? ' chip' : ' chips'); }; upd(0); set(f.foot, b, el('div.row', null, el('button.btn.alt', { onclick: () => upd(-1), aria: 'One less' }, '\u2212'), el('button.btn.alt', { onclick: () => upd(1), aria: 'One more' }, '+'), el('button.btn.alt', { onclick: () => upd(99) }, 'All in')), el('button.btn', { onclick: () => done(n) }, 'Lock in')); }, () => L.botBet21(chips[0], h, best, rnd));
      const d = L.shuffle(rnd, L.deck()), hand = P.map(() => [d.pop(), d.pop()]), orc = [d.pop(), d.pop()], stood = P.map((_, i) => L.count21(hand[i]) === 21);
      let open = false;
      const draw = () => set(f.body, el('div.cards', null, img('1f417', 'orcimg'), orc.map((c, k) => card(k && !open ? null : c))), el('div.hint', null, open ? 'The War Orc has ' + L.count21(orc) : 'The War Orc deals'),
        el('div.tbl', null, P.map((p, i) => el('div.spot' + (L.count21(hand[i]) > 21 ? '.bust' : ''), { c: p.color }, el('div.cards', null, hand[i].map(c => card(c))), el('div', null, img(p.art, 'f'), el('span', null, L.count21(hand[i]) > 21 ? 'Bust' : L.natural(hand[i]) ? 'Twenty-One!' : L.count21(hand[i]) + (stood[i] ? ', stands' : '')), chip(P, i, bets[i]))))));
      draw(); set(f.foot, el('div.word', null, 'Bets are in!')); beep(500, .1); await wait(1700);
      while (stood.some(s => !s)) {
        const mv = P.map((_, i) => stood[i] ? null : L.bot21(hand[i], orc[0], rnd));
        if (!stood[0]) mv[0] = await ask(done => set(f.foot, el('div.hint', null, `You have ${L.count21(hand[0])}. The War Orc shows ${L.face(orc[0].r)}`), el('div.row', null, el('button.btn', { onclick: () => done(true) }, 'Hit'), el('button.btn.alt', { onclick: () => done(false) }, 'Stand'))), () => mv[0]);
        P.forEach((_, i) => { if (stood[i]) return; if (mv[i]) { hand[i].push(d.pop()); if (L.count21(hand[i]) >= 21) stood[i] = true; } else stood[i] = true; });
        draw(); beep(420, .06); set(f.foot, el('div.word', null, stood.every(Boolean) ? 'Everyone is done' : 'Cards fly')); await wait(900);
      }
      open = true; draw(); beep(300, .12); await wait(1000);
      while (L.count21(orc) < 17) { orc.push(d.pop()); draw(); beep(300, .12); await wait(950); }
      const got = P.map((_, i) => L.pay21(bets[i], hand[i], orc)); P.forEach((_, i) => { chips[i] += got[i] - bets[i]; if (borrowed[i]) chips[i] = Math.max(0, chips[i] - 1); });
      L.seats.forEach(i => f.seat(i, chips[i] + ' chips', got[i] > bets[i] ? 'good' : got[i] < bets[i] ? 'bad' : ''));
      set(f.foot, el('div.word', null, L.count21(orc) > 21 ? 'The War Orc busts!' : got[0] > bets[0] ? `You win ${got[0] - bets[0]}!` : got[0] === bets[0] ? 'You get your bet back' : 'The War Orc takes it')); beep(got[0] > bets[0] ? 780 : 220, .25); await wait(2100);
    }
    return { scores: chips, show: chips.map(c => c + ' chips') };
  };

  // ---------- Higher or Lower ----------
  G.hilo = async (box, P, rnd) => {
    const f = frame(box, P, 'Higher or Lower'), d = L.shuffle(rnd, L.deck()), seen = [d.pop()], run = [0, 0, 0, 0], st = P.map(() => 'in'), top = T.ladder.length - 1;
    const draw = fresh => set(f.body, el('div.trail', null, seen.slice(-8, -1).map(c => card(c))), el('div.bigcard', null, card(seen[seen.length - 1], fresh ? '.new' : '')));
    const worth = i => T.ladder[run[i]], tell = () => L.seats.forEach(i => f.seat(i, st[i] === 'bust' ? 'Bust' : st[i] === 'bank' ? worth(i) + ' banked' : worth(i) + ' riding', st[i] === 'bust' ? 'out' : st[i] === 'bank' ? 'good' : ''));
    draw(); tell();
    while (st.includes('in')) {
      const now = seen[seen.length - 1], mv = P.map((_, i) => st[i] === 'in' ? L.botHilo(now.r, seen, run[i], rnd) : null);
      if (st[0] === 'in') mv[0] = await ask(done => set(f.foot, el('div.hint', null, run[0] ? `Riding ${worth(0)}. The next right guess makes it ${T.ladder[run[0] + 1]}` : 'Aces are high. The same card is safe'), el('div.row', null, el('button.btn', { onclick: () => done('h') }, 'Higher'), el('button.btn', { onclick: () => done('l') }, 'Lower'), el('button.btn.alt', { onclick: () => done('bank'), disabled: !run[0] }, 'Bank ' + worth(0)))), () => mv[0]);
      P.forEach((_, i) => { if (mv[i]) f.seat(i, { h: 'Higher', l: 'Lower', bank: 'Bank ' + worth(i) }[mv[i]], mv[i] === 'bank' ? 'good' : ''); if (mv[i] === 'bank') st[i] = 'bank'; });
      set(f.foot, el('div.word', null, 'Guesses are in!')); beep(500, .1); await wait(1500);
      if (!st.includes('in')) break;
      const c = d.pop(); seen.push(c); draw(true);
      P.forEach((_, i) => { if (st[i] !== 'in' || c.r === now.r) return; if ((c.r > now.r) === (mv[i] === 'h')) { if (++run[i] >= top) st[i] = 'bank'; } else st[i] = 'bust'; });
      const me = mv[0] && mv[0] !== 'bank'; beep(me && st[0] === 'bust' ? 180 : 600, .2); tell();
      set(f.foot, el('div.word', null, c.r === now.r ? 'The same! Everyone is safe' : c.r > now.r ? 'Higher!' : 'Lower!')); await wait(1500);
    }
    const scores = P.map((_, i) => st[i] === 'bust' ? 0 : worth(i)); return { scores, show: P.map((_, i) => st[i] === 'bust' ? 'Bust' : scores[i] + ' banked') };
  };

  // ---------- Five Card Showdown ----------
  G.poker = async (box, P, rnd) => {
    const f = frame(box, P, 'Five Card Showdown'), d = L.shuffle(rnd, L.deck(true)), sort = h => h.sort((a, b) => b.r - a.r || (a.s < b.s ? 1 : -1)), hands = P.map(() => sort(d.splice(-5)));
    const mine = (h, mark, tap) => el('div.cards.mine', null, h.map((c, k) => { const x = card(c, mark(c, k)); if (tap) x.onclick = () => tap(k); return x; })), called = () => el('div.word', null, L.bestHand(hands[0]).name);
    lockAll(f);
    const swaps = hands.map(h => L.botSwap(h));
    swaps[0] = await ask(done => { const on = new Set(), show = () => { set(f.body, called(), mine(hands[0], (c, k) => on.has(k) ? '.up' : '', k => { on.has(k) ? on.delete(k) : on.add(k); beep(400, .04); show(); })); set(f.foot, el('div.hint', null, 'Tap the cards you want to swap'), el('button.btn', { onclick: () => done([...on]) }, on.size ? `Swap ${on.size}` : 'Keep all five')); }; show(); }, () => swaps[0]);
    hands.forEach((h, i) => { swaps[i].forEach(k => { h[k] = d.pop(); }); sort(h); f.seat(i, swaps[i].length ? 'Swaps ' + swaps[i].length : 'Kept all'); });
    set(f.body, called(), mine(hands[0], () => '.new')); set(f.foot, el('div.hint', null, 'Swaps are in')); await wait(1700);
    const steal = L.seats.map(i => L.pick(rnd, L.seats.filter(j => j !== i)));
    steal[0] = await ask(done => set(f.foot, el('div.word', null, 'Rob someone'), el('div.row', null, others.map(j => el('button.who', { c: P[j].color, onclick: () => done(j) }, img(P[j].art), P[j].name)))), () => steal[0]);
    P.forEach((_, i) => f.seat(i, 'Robs ' + (steal[i] ? P[steal[i]].name : 'you'))); const robbed = steal.filter(x => x === 0).length;
    set(f.foot, el('div.word', null, 'Hands in pockets!'), el('div.hint', null, robbed ? `You are being robbed ${['', 'once', 'twice', 'three times'][robbed]}` : 'Nobody is robbing you')); beep(300, .2, 'sawtooth', .06, 700); await wait(2400);
    const S = L.stealAll(hands, steal, d, rnd); S.hands.forEach(sort);
    set(f.body, called(), mine(S.hands[0], c => c === S.took[0] ? '.stolen' : '')); f.body.firstChild.textContent = L.bestHand(S.hands[0]).name;
    const t = S.took[0]; set(f.foot, el('div.word', null, `You stole ${t.s === 'J' ? 'the Jester!' : 'the ' + L.face(t.r) + ' of ' + L.SUIT[t.s].name}`), el('div.hint', null, robbed ? S.drew[0] ? `You lost ${robbed} and drew ${S.drew[0]} back` : 'You lost one card' : 'Six cards: your best five count')); await wait(3000);
    const best = S.hands.map(h => L.bestHand(h)), order = L.seats.slice().sort((a, b) => best[a].v - best[b].v);
    const rows = P.map((p, i) => el('div.hrow', { c: p.color }, img(p.art, 'f'), el('div.cards', null, S.hands[i].map(() => card(null))), el('b', null, '')));
    set(f.body, el('div.hands', null, rows)); set(f.foot, el('div.word', null, 'Show them')); L.seats.forEach(i => f.seat(i, '')); await wait(900);
    for (const i of order) { set(rows[i].children[1], S.hands[i].map(c => card(c, '.new' + (c === S.took[i] ? '.stolen' : '')))); rows[i].lastChild.textContent = best[i].name; beep(400 + 90 * order.indexOf(i), .12); await wait(1250); }
    rows.forEach((r, i) => { if (best[i].v === best[order[3]].v) r.classList.add('win'); }); set(f.foot, el('div.word', null, order[3] ? `${P[order[3]].name} takes it` : 'You take it!')); await wait(2200);
    return { scores: best.map(b => b.v), show: best.map(b => b.name) };
  };

  // ---------- Slap the Jester ----------
  G.slap = async (box, P, rnd) => {
    const f = frame(box, P, 'Slap the Jester'), total = [0, 0, 0, 0], skill = P.map(() => rnd()), deck = L.slapDeck(rnd), c = el('div.slapc'), pad = el('div.fill', null, c); set(f.body, pad);
    const word = el('div.word', null, 'Get ready'), hint = el('div.hint', null, 'Tap anywhere, but only for the Jester'); set(f.foot, word, hint);
    const tell = () => L.seats.forEach(i => f.seat(i, total[i].toFixed(2) + ' s')); tell(); await wait(1600); word.textContent = '';
    let tap = null; pad.onpointerdown = () => { if (tap) tap(performance.now()); };
    const key = e => { if ((e.key === ' ' || e.key === 'Enter') && tap) { e.preventDefault(); tap(performance.now()); } }; addEventListener('keydown', key);
    const real = s => new Promise(r => setTimeout(r, s * 1000 / K.FAST));
    for (const k of deck) {
      c.className = 'slapc' + (k.kind === 'jester' ? ' jest' : ''); set(c, img(k.kind === 'jester' ? '1f0cf' : k.kind === 'idiot' ? '1f92a' : L.CHARS[k.art].art)); beep(k.kind === 'jester' ? 700 : 240, .05); word.textContent = '';
      await new Promise(r => requestAnimationFrame(r)); const t0 = performance.now(); let mine = null;
      if (k.kind === 'jester') {
        const b = P.map((_, i) => L.botSlap(rnd, skill[i])); if (K.AUTO) mine = b[0].t;
        await Promise.race([real(k.stay), new Promise(r => { tap = t => { if (mine === null) mine = (t - t0) / 1000; tap = null; c.classList.add('hit'); beep(150, .12, 'square', .1); r(); }; })]); tap = null;
        const t = b.map((x, i) => i ? x.t : mine === null ? T.slapMiss : mine); t.forEach((x, i) => { total[i] += x; });
        const top = Math.min(...t); L.seats.forEach(i => f.seat(i, t[i] >= T.slapMiss ? 'Missed' : t[i].toFixed(2) + ' s', t[i] === top ? 'good' : '')); word.textContent = t[0] === top ? 'Fastest!' : mine === null ? 'Too slow!' : 'Slapped!'; await wait(1500); tell();
      } else {
        const oops = others.filter(() => k.kind === 'idiot' && rnd() < .16); tap = () => { mine = 1; tap = null; }; await real(k.stay); tap = null;
        if (mine) { total[0] += T.slapWrong; c.classList.add('wrong'); word.textContent = k.kind === 'idiot' ? 'That was the Idiot! +1 second' : 'Not the Jester! +1 second'; beep(120, .3, 'sawtooth'); }
        oops.forEach(i => { total[i] += T.slapWrong; }); if (oops.length && !mine) word.textContent = P[oops[0]].name + ' slapped the Idiot!';
        if (mine || oops.length) { tell(); await wait(800); }
      }
    }
    removeEventListener('keydown', key); tell(); word.textContent = 'Hands off!'; await wait(1300);
    return { scores: total.map(t => -Math.round(t * 100) / 100), show: total.map(t => t.toFixed(2) + ' s') };
  };

  // ---------- Chug ----------
  G.chug = async (box, P, rnd) => {
    const f = frame(box, P, 'Chug'), total = [0, 0, 0, 0];
    const mug = P.map((p, i) => { const ale = el('div.ale'), band = el('div.band', null, i ? '' : '?'); const e = el('div.mug' + (i ? '' : '.me'), null, el('div.m', null, ale, band), img(p.art), el('span', null, '')); e.ale = ale; e.band = band; return e; });
    const pad = el('div.fill', null, el('div.mugs', null, mug)); set(f.body, pad); const lvl = (i, x) => { mug[i].ale.style.height = Math.max(0, x) * 100 + '%'; };
    for (let k = 0; k < T.mugs; k++) {
      const v = L.mugSpeed(rnd, k), left = P.map(() => L.botChug(rnd)); L.seats.forEach(i => { lvl(i, 1); mug[i].band.classList.remove('off'); mug[i].classList.remove('spilt'); mug[i].lastChild.textContent = i ? '...' : ''; f.seat(i, k ? total[i].toFixed(0) + '% left' : 'Thirsty'); });
      set(f.foot, el('div.word', null, `Mug ${k + 1} of ${T.mugs}`), el('div.hint', null, k ? 'This one goes down faster' : 'Hold to drink. Let go before it runs dry'));
      if (!K.AUTO) {
        let held = false, begun = false, t = 0; const dn = () => { held = begun = true; }, up = () => { held = false; }, kd = e => { if (e.key === ' ') { e.preventDefault(); dn(); } }, ku = e => { if (e.key === ' ') up(); };
        pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); dn(); }; pad.onpointerup = pad.onpointercancel = up; addEventListener('keydown', kd); addEventListener('keyup', ku);
        let glug = 0; await K.loop(dt => { if (held) { t += dt; glug -= dt; if (glug < 0) { beep(170 + 160 * t, .07, 'sine', .2, 110); glug = .17; } } left[0] = L.chugLeft(t, v); lvl(0, left[0]); return !(begun && !held) && left[0] > -.06; });
        pad.onpointerdown = pad.onpointerup = pad.onpointercancel = null; removeEventListener('keydown', kd); removeEventListener('keyup', ku);
      }
      set(f.foot, el('div.word', null, 'Mugs down!')); others.forEach(i => lvl(i, Math.min(1, Math.max(0, left[i])))); await wait(1000);
      const sc = left.map(L.mugScore), top = Math.min(...sc); L.seats.forEach(i => { mug[i].band.classList.add('off'); total[i] += sc[i]; mug[i].lastChild.textContent = left[i] < 0 ? 'Spilled!' : sc[i].toFixed(1) + '%'; if (left[i] < 0) mug[i].classList.add('spilt'); f.seat(i, total[i].toFixed(0) + '% left', sc[i] === top ? 'good' : left[i] < 0 ? 'bad' : ''); });
      set(f.foot, el('div.word', null, left[0] < 0 ? 'You spilled!' : sc[0] === top ? 'Best of the four!' : `${sc[0].toFixed(1)}% left`)); beep(left[0] < 0 ? 140 : 620, .25); await wait(2300);
    }
    return { scores: total.map(t => -Math.round(t * 10) / 10), show: total.map(t => t.toFixed(1) + '% left') };
  };

  // ---------- Last One Standing ----------
  G.barrel = async (box, P, rnd) => {
    const f = frame(box, P, 'Last One Standing'), pad = el('div.fill'); set(f.body, pad); const C = K.canvas(pad), pics = P.map(p => img(p.art));
    const word = el('div.word', null, 'Hop on'); set(f.foot, word, el('div.hint', null, 'Hold left or right to lean that way'));
    const fall = P.map((_, i) => i || K.AUTO ? L.botBarrel(rnd) : Infinity), b = { a: 0, w: 0, t: 0 }, down = P.map(() => 0), ph = P.map(() => rnd() * 6); let push = 0, spin = 0, ready = 1.6;
    pad.onpointerdown = pad.onpointermove = e => { if (e.type === 'pointermove' && !e.buttons) return; const r = pad.getBoundingClientRect(); push = e.clientX < r.left + r.width / 2 ? -1 : 1; }; pad.onpointerup = pad.onpointercancel = pad.onpointerleave = () => { push = 0; };
    const kd = e => { if (e.key === 'ArrowLeft') push = -1; if (e.key === 'ArrowRight') push = 1; }, ku = e => { if (/Arrow(Left|Right)/.test(e.key)) push = 0; }; addEventListener('keydown', kd); addEventListener('keyup', ku);
    const one = (i, x, y, r, a, gone) => {
      const g = C.g; g.save(); g.translate(x, y); g.fillStyle = '#0006'; g.beginPath(); g.ellipse(0, r * 1.02, r * 1.3, r * .16, 0, 0, 7); g.fill();
      g.save(); g.rotate(spin * (i % 2 ? 1 : -1)); g.fillStyle = '#8a5426'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = '#5c3413'; g.lineWidth = r * .06; for (let k = -2; k < 3; k++) { const q = k * r * .36, h = Math.sqrt(r * r - q * q); g.beginPath(); g.moveTo(q, -h); g.lineTo(q, h); g.stroke(); } g.strokeStyle = '#b9b3c9'; g.lineWidth = r * .13; g.beginPath(); g.arc(0, 0, r * .94, 0, 7); g.stroke(); g.fillStyle = '#3b210b'; g.beginPath(); g.arc(r * .4, 0, r * .12, 0, 7); g.fill(); g.restore();
      if (!gone || gone < 1.2) { g.translate(0, -r); g.rotate(a); if (gone) { g.translate(Math.sign(a) * gone * r * 2, gone * gone * r * 2.4); g.rotate(Math.sign(a) * gone * 4); g.globalAlpha = Math.max(0, 1.2 - gone); } g.fillStyle = P[i].color; g.beginPath(); g.arc(0, -r * .68, r * .76, 0, 7); g.fill(); if (pics[i].complete) g.drawImage(pics[i], -r * .68, -r * 1.36, r * 1.36, r * 1.36); }
      g.restore();
    };
    await K.loop(dt => {
      C.fit(); if (ready > 0) { ready -= dt; if (ready <= 0) word.textContent = 'Hold on!'; } else {
        if (!down[0]) { if (K.AUTO) { b.t += dt; if (b.t > fall[0]) b.down = true; } else L.barrelStep(b, push, dt, rnd); if (b.down) { fall[0] = b.t; down[0] = .001; word.textContent = 'Down you go!'; beep(300, .5, 'sawtooth', .1, 70); } } else b.t += dt;
        others.forEach(i => { if (!down[i] && b.t >= fall[i]) { down[i] = .001; beep(260, .35, 'sawtooth', .07, 80); if (!down[0]) word.textContent = P[i].name + ' is down!'; } });
      }
      spin += dt * (1 + b.t * .16); P.forEach((_, i) => { if (down[i]) down[i] += dt; f.seat(i, down[i] ? fall[i].toFixed(1) + ' s' : b.t.toFixed(1) + ' s', down[i] ? 'out' : ''); });
      const g = C.g, W = C.w, H = C.h; g.fillStyle = '#4b2f1c'; g.fillRect(0, 0, W, H); g.fillStyle = '#3a2415'; for (let x = 0; x < W; x += 46) g.fillRect(x, 0, 3, H); g.fillStyle = '#6d4526'; g.fillRect(0, H * .9, W, H); for (const q of [.34, .22, .1]) { g.fillStyle = '#ffd76a26'; g.beginPath(); g.arc(W / 2, 0, W * q, 0, 7); g.fill(); }
      const r = Math.min(W * .16, H * .13), s = r * .52; others.forEach((i, k) => { const left = fall[i] - b.t, a = down[i] ? Math.sin(ph[i]) || 1 : Math.sin(b.t * 2.2 + ph[i]) * (.12 + b.t * .012) + (left < 1 ? (1 - left) * .9 * Math.sign(Math.sin(ph[i]) || 1) : 0); one(i, W * (.2 + .3 * k), H * .36, s, a, down[i]); });
      one(0, W / 2, H * .9 - r, r, K.AUTO ? Math.sin(b.t * 2) * .2 : b.a, down[0]);
      const up = L.seats.filter(i => !down[i]).length; return up > 1 || (up === 1 && down.some(x => x && x < 1));
    });
    removeEventListener('keydown', kd); removeEventListener('keyup', ku); const last = L.seats.find(i => !down[i]); if (last !== undefined) fall[last] = Math.max(b.t, ...fall.filter(Number.isFinite)) + (last ? 0 : .01);
    word.textContent = last === 0 ? 'Last one standing!' : last === undefined ? 'Everyone is down' : P[last].name + ' is the last one standing'; await wait(1900);
    return { scores: fall.map(x => Math.round(x * 100) / 100), show: fall.map((x, i) => i === last ? 'Still standing' : x.toFixed(1) + ' s') };
  };

  // ---------- Labyrinth Run ---------- uses Magic Labyrinth's own rules (level 1, lights on, no lives lost)
  G.run = async (box, P, rnd) => {
    M.TUNE.darkFrom = 99; M.TUNE.bolts = 0;
    const f = frame(box, P, 'Labyrinth Run'), s = M.newRun(rnd); s.lives = 999; const Y = s.layout, W = M.TILES.w, H = M.TILES.h, dist = M.distances(Y.tiles, Y.exit.x, Y.exit.y);
    const bot = P.map(() => L.botRun(rnd, Y.tiles, W, Y.spawn, Y.exit, dist, M.TUNE.playerSpeed)), end = P.map((_, i) => i || K.AUTO ? bot[i].secs : Infinity), bar = P.map(p => el('i', { c: p.color })), pad = el('div.fill'), hint = el('div.hint', null, 'Swipe to run. Hold to sprint. Double tap lays a trap'), pics = {};
    set(f.body, pad); set(f.foot, el('div.bars', null, bar.map(b => el('div', null, b))), hint); const C = K.canvas(pad), pic = a => pics[a] || (pics[a] = img(a));
    let t = 0, from = null, swipe = -1, hold = false, holdAt = 0, item = false, lastTap = 0;
    pad.onpointerdown = e => { from = [e.clientX, e.clientY]; holdAt = performance.now(); const n = performance.now(); if (n - lastTap < 300) item = true; lastTap = n; };
    pad.onpointermove = e => { if (!from) return; const x = e.clientX - from[0], y = e.clientY - from[1]; if (Math.max(Math.abs(x), Math.abs(y)) > 22) { swipe = Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0); from = [e.clientX, e.clientY]; } }; pad.onpointerup = pad.onpointercancel = () => { from = null; hold = false; };
    const kd = e => { const k = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key); if (k >= 0) { e.preventDefault(); swipe = k; } if (e.key === 'Shift') hold = true; if (e.key === ' ') item = true; }, ku = e => { if (e.key === 'Shift') hold = false; }; addEventListener('keydown', kd); addEventListener('keyup', ku);
    const ghost = (i, time) => { const b = bot[i], q = Math.min(.999, time / b.secs) * (b.steps.length - 1), k = Math.floor(q), a = b.steps[k], z = b.steps[k + 1] || a, u = q - k; return [a[0] + (z[0] - a[0]) * u, a[1] + (z[1] - a[1]) * u, q / b.steps.length]; };
    const total = Y.toExit; if (K.q.has('peek')) window.STUMBLE_PEEK = { s, dist, W, M };
    const beer = { rage: '#ff5a3c', bane: '#4aa8ff', swamp: '#6fbf4a' };
    await K.loop(dt => {
      const done = end[0] <= t; t += dt; if (from && performance.now() - holdAt > 260) hold = true;
      if (!done && !K.AUTO) { M.step(s, dt, { swipe, sprint: hold, item }, rnd); swipe = -1; item = false;
        for (const e of s.events.splice(0)) { if (e.type === 'escape') { end[0] = t; beep(880, .3); } else if (e.type === 'caught') { hint.textContent = 'Gored! Start the maze over'; beep(110, .5, 'sawtooth'); } else if (e.type === 'restart') hint.textContent = 'Go!'; else if (e.type === 'trap') hint.textContent = 'You have a trap. Double tap to lay it'; else if (['drink', 'eat', 'lay', 'snap', 'slay'].includes(e.type)) beep(520, .08); }
        if (t >= T.runMax && end[0] === Infinity) end[0] = T.runMax; }
      const fin = end[0] <= t; if (fin && hint.textContent[0] !== 'O') hint.textContent = 'Out! Watch the others';
      C.fit(); const g = C.g, u = Math.min(C.w / W, C.h / H), ox = (C.w - u * W) / 2, oy = (C.h - u * H) / 2; g.clearRect(0, 0, C.w, C.h); g.translate(ox, oy); g.fillStyle = '#6b5a96'; g.fillRect(0, 0, u * W, u * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!Y.tiles[y * W + x]) { g.fillStyle = (x + y) % 2 ? '#241c3d' : '#2a2148'; g.fillRect(x * u - .4, y * u - .4, u + .8, u + .8); }
      const at = (a, x, y, k = 1.5) => { const p = pic(a); if (p.complete && p.naturalWidth) g.drawImage(p, (x + .5 - k / 2) * u, (y + .5 - k / 2) * u, k * u, k * u); }, glow = (x, y, c, r = .95) => { g.fillStyle = c; g.beginPath(); g.arc((x + .5) * u, (y + .5) * u, u * r, 0, 7); g.fill(); };
      glow(Y.exit.x, Y.exit.y, '#ffc93c66', 1.3 + Math.sin(t * 4) * .2); g.fillStyle = '#ffc93c'; g.beginPath(); g.arc((Y.exit.x + .5) * u, (Y.exit.y + .45) * u, u * .5, Math.PI, 0); g.lineTo((Y.exit.x + 1) * u, (Y.exit.y + 1) * u); g.lineTo(Y.exit.x * u, (Y.exit.y + 1) * u); g.fill();
      if (!fin) { s.beers.forEach(b => { if (!b.gone) { glow(b.x, b.y, beer[b.kind], .6); at('1f37a', b.x, b.y, 1); } }); s.food.forEach(b => { if (!b.gone) at(b.kind === 'potion' ? '1f9ea' : '1f345', b.x, b.y, 1.05); }); s.items.forEach(b => { if (!b.gone) at('1faa4', b.x, b.y, 1.05); }); s.laid.forEach(b => at('1faa4', b.x, b.y, 1)); }
      s.bulls.forEach(b => { const p = b.state === 'out' ? M.pos(b) : b.cage; glow(p.x, p.y, b.scared ? '#4aa8ff88' : '#ff3b3b77'); at('1f402', p.x, p.y, 1.6); if (b.state !== 'out') { g.strokeStyle = '#cfc9dd'; g.lineWidth = 2; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo((p.x + k / 3) * u, (p.y - .1) * u); g.lineTo((p.x + k / 3) * u, (p.y + 1.1) * u); g.stroke(); } } });
      if (fin) others.forEach(i => { if (end[i] > t) { const p = ghost(i, t); glow(p[0], p[1], P[i].color); at(P[i].art, p[0], p[1], 1.5); } });
      if (!fin) { const p = K.AUTO ? { x: ghost(0, t)[0], y: ghost(0, t)[1] } : M.pos(s.player); if (t < 2.5) { g.strokeStyle = P[0].color; g.lineWidth = 3; g.beginPath(); g.arc((p.x + .5) * u, (p.y + .5) * u, u * (1.4 + (2.5 - t) * 2.4 % 3), 0, 7); g.stroke(); } glow(p.x, p.y, P[0].color); at(P[0].art, p.x, p.y, 1.5); if (!K.AUTO) { g.fillStyle = '#0008'; g.fillRect((p.x - .4) * u, (p.y - .9) * u, u * 1.8, 4); g.fillStyle = s.stamina > 0 ? '#35c98b' : '#ff6b5e'; g.fillRect((p.x - .4) * u, (p.y - .9) * u, u * 1.8 * Math.max(.04, s.stamina / s.staminaMax), 4); } }
      const m = M.tileOf(s.player), my = K.AUTO ? ghost(0, t)[2] : 1 - dist[m.y * W + m.x] / total; P.forEach((_, i) => { const d = end[i] <= t; bar[i].style.width = (d ? 100 : Math.max(2, Math.min(97, 100 * (i ? ghost(i, t)[2] : my)))) + '%'; f.seat(i, d ? (end[i] >= T.runMax ? 'Lost' : end[i].toFixed(1) + ' s') : i ? 'Running' : t.toFixed(1) + ' s', d ? 'good' : ''); });
      if (fin) t += dt * 1.5; return end.some(e => e > t);
    });
    removeEventListener('keydown', kd); removeEventListener('keyup', ku); await wait(1200);
    return { scores: end.map(e => -Math.round(e * 100) / 100), show: end.map(e => e >= T.runMax ? 'Lost in the maze' : e.toFixed(1) + ' s') };
  };

  window.STUMBLE_GAMES = G;
})();
