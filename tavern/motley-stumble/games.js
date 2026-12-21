// Motley Stumble: the eight mini games' screens. Each one is play(box, P, rnd) and resolves with
// { scores, show }: scores (more is better) for the prizes, show is what each player's line says at the end.
// P: the four players { name, art, color }; seat 0 is you. teams: null, or the reds and the blacks.
//  The rule for all of them: lock in, reveal, watch.
(function () {
  const TB = () => window.STUMBLE_TABLE;
  const L = window.MOTLEY_STUMBLE, K = window.STUMBLE_KIT, { el, img, wait, ask, set, card, beep } = K, T = L.TUNE;
  const others = [1, 2, 3], G = {};

  // the frame every game shares: title, the four seats, a body and a foot
  function frame(box, P, title) {
    const seat = P.map(p => { const s = el('div.seat', { c: p.color }, img(p.art), el('span', null, '')); return s; });
    const body = el('div.body'), foot = el('div.foot');
    set(box, el('div.mg', null, el('h3', null, title), el('div.seats', null, seat), body, foot));
    return { body, foot, put: (i, e) => set(seat[i].lastChild, e), seat: (i, text, cls) => { seat[i].lastChild.textContent = text; seat[i].className = 'seat' + (cls ? ' ' + cls : ''); } };
  }
  const lockAll = f => L.seats.forEach(i => f.seat(i, i ? 'Locked in' : 'Your pick'));
  // ---------- Three Rolls ---------- a small craps table
  G.dice = async (box, P, rnd) => {
    const f = frame(box, P, 'Three Rolls'), bets = L.seats.map(() => L.botDice(rnd)), won = [0, 0, 0, 0];
    const face = b => b.hard ? el('span.hw', null, K.die(b.n / 2, '.sm'), K.die(b.n / 2, '.sm')) : el('strong', null, String(b.n));
    const spots = L.BETS.map(b => el('button.spotb' + (b.hard ? '.hard' : ''), { aria: (b.hard ? 'Hard ' : '') + b.n + ', pays ' + b.pays }, el('div.lb', null, face(b), el('em', null, b.pays + 'x')), el('div.stks')));
    const hole = el('div.hole'), tots = [0, 1, 2].map(() => el('b', null, ''));
    set(f.body, hole, el('div.totals', null, tots), el('div.felt', null, el('div.g3', null, spots.slice(0, 6)), el('small', null, 'Hard ways: only the double pays'), el('div.g4', null, spots.slice(6, 10)), el('small', null, 'Long shots'), el('div.g4', null, spots.slice(10)))); lockAll(f); K.tray(box, hole, 2);
    const chips = all => spots.forEach((s, k) => set(s.lastChild, (all || [bets[0]]).map((b, i) => b[k] ? K.stack(P[i].color, b[k], `${P[i].name}: ${b[k]}`) : null)));
    const mine = L.BETS.map(() => 0);
    bets[0] = await ask(done => {
      const go = el('button.btn', { onclick: () => done(mine) }, 'Lock in'), clr = el('button.btn.alt', { onclick: () => { mine.fill(0); show(); } }, 'Clear'), pile = el('div.pile');
      const show = () => { const n = T.chips - L.sum(mine); bets[0] = mine; chips(); set(pile, n ? K.stack(P[0].color, n) : null, el('div.hint', null, n ? 'Tap a number to stack a chip on it' : 'All ten are down')); go.disabled = n > 0; };
      spots.forEach((s, k) => { s.onclick = () => { if (L.sum(mine) < T.chips) { mine[k]++; beep(300 + mine[k] * 40, .05); show(); } }; }); set(f.foot, pile, el('div.row', null, clr, go)); show();
    }, () => L.botDice(rnd)); spots.forEach(s => { s.onclick = null; });
    set(f.foot, el('div.word', null, 'Bets are in!'), el('div.hint', null, 'Here is where everyone stacked')); chips(bets); beep(660, .15); L.seats.forEach(i => f.seat(i, '0 won')); await wait(3000);
    for (let n = 0; n < 3; n++) {
      spots.forEach(s => s.classList.remove('hit')); L.seats.forEach(i => f.seat(i, won[i] + ' won'));
      await ask(done => set(f.foot, el('button.btn', { onpointerdown: () => { if (!K.AUTO) TB().shakeCup(); }, onclick: () => done(1) }, ['First roll', 'Second roll', 'Last roll'][n])), () => 1);
      const r = [1 + L.int(rnd, 6), 1 + L.int(rnd, 6)], t = r[0] + r[1], hard = r[0] === r[1] && t > 2 && t < 12; set(f.foot, el('div.word', null, 'Come on!'), el('div.hint', null, '')); await TB().throwDice(r); tots[n].textContent = t; beep(440, .15);
      set(f.foot, el('div.word', null, t === 7 ? 'Seven!' : hard ? `${t}, the hard way!` : t + '!'), el('div.hint', null, '')); await wait(1000);
      const got = bets.map(b => L.paid(b, r)); L.BETS.forEach((b, k) => { if (L.hits(b, r)) spots[k].classList.add('hit'); });
      got.forEach((x, i) => { won[i] += x; f.seat(i, x ? `+${x} = ${won[i]}` : won[i] + ' won', x ? 'good' : ''); }); const who = L.seats.filter(i => got[i]); if (who.length) beep(780, .3);
      f.foot.lastChild.textContent = who.length ? who.map(i => `${P[i].name} +${got[i]}`).join(', ') : t === 7 ? 'Nobody gets paid on a seven' : 'Nobody was on it'; await wait(2600);
    }
    const top = Math.max(...won), who = L.seats.filter(i => won[i] === top); set(f.foot, el('div.word', null, !top ? 'Nobody won a chip' : who.length > 1 ? 'A tie at the top' : who[0] ? `${P[who[0]].name} takes the table` : 'You take the table!')); L.seats.forEach(i => f.seat(i, won[i] + ' won', won[i] === top ? 'good' : '')); await wait(2000);
    return { scores: won, show: won.map(s => s + ' chips') };
  };

  // ---------- Twenty-One ----------
  G.bj = async (box, P, rnd) => {
    const f = frame(box, P, 'Twenty-One'), chips = [0, 0, 0, 0].map(() => T.chips), show = () => L.seats.forEach(i => f.seat(i, chips[i] + ' chips'));
    for (let h = 0; h < T.twentyOneHands; h++) {
      const best = Math.max(...chips), borrowed = chips.map(c => c < 1); chips.forEach((c, i) => { if (c < 1) chips[i] = 1; }); show();
      set(f.body, img('1f417', 'hero'), el('div.word', null, `Hand ${h + 1} of ${T.twentyOneHands}`), el('p', null, borrowed[0] ? 'You are broke. The War Orc lends you a chip.' : h === 2 ? 'Last hand. Go big?' : 'How much are you in for?'));
      let n = Math.min(chips[0], 3);
      const bets = chips.map((c, i) => L.botBet21(c, h, best, rnd));
      bets[0] = await ask(done => { const b = el('div.pile'), upd = d => { n = Math.max(1, Math.min(chips[0], n + d)); set(b, K.stack(P[0].color, n)); }; upd(0); set(f.foot, b, el('div.row', null, el('button.btn.alt', { onclick: () => upd(-1), aria: 'One less' }, '\u2212'), el('button.btn.alt', { onclick: () => upd(1), aria: 'One more' }, '+'), el('button.btn.alt', { onclick: () => upd(99) }, 'All in')), el('button.btn', { onclick: () => done(n) }, 'Lock in')); }, () => L.botBet21(chips[0], h, best, rnd));
      const d = L.shuffle(rnd, L.deck()), hand = P.map(() => [d.pop(), d.pop()]), orc = [d.pop(), d.pop()], stood = P.map((_, i) => L.count21(hand[i]) === 21);
      let open = false;
      const draw = () => set(f.body, el('div.cards', null, img('1f417', 'orcimg'), orc.map((c, k) => card(k && !open ? null : c))), el('div.hint', null, open ? 'The War Orc has ' + L.count21(orc) : 'The War Orc deals'),
        el('div.tbl', null, P.map((p, i) => el('div.spot' + (L.count21(hand[i]) > 21 ? '.bust' : ''), { c: p.color }, el('div.cards', null, hand[i].map(c => card(c))), el('div', null, img(p.art, 'f'), el('span', null, L.count21(hand[i]) > 21 ? 'Bust' : L.natural(hand[i]) ? 'Twenty-One!' : L.count21(hand[i]) + (stood[i] ? ', stands' : '')), K.stack(p.color, bets[i]))))));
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
    const steal = L.seats.map(i => L.botSteal(rnd, i, hands[i]));
    steal[0] = await ask(done => set(f.foot, el('div.hint', null, 'Take a random card from someone, or guard: nobody can rob you'), el('div.row', null, others.map(j => el('button.who', { c: P[j].color, onclick: () => done(j) }, img(P[j].art), 'Rob ' + P[j].name)), el('button.who', { c: P[0].color, onclick: () => done(null) }, img('1f6e1'), 'Guard'))), () => steal[0]);
    P.forEach((_, i) => f.seat(i, steal[i] === null ? 'Guards' : 'Robs ' + (steal[i] ? P[steal[i]].name : 'you'), steal[i] === null ? 'good' : '')); const tries = steal.filter(x => x === 0).length, robbed = steal[0] === null ? 0 : tries;
    set(f.foot, el('div.word', null, 'Hands in pockets!'), el('div.hint', null, steal[0] === null ? tries ? 'Your guard stops them' : 'Nobody tried you' : robbed ? `You are being robbed ${['', 'once', 'twice', 'three times'][robbed]}` : 'Nobody is robbing you')); beep(300, .2, 'sawtooth', .06, 700); await wait(2400);
    const S = L.stealAll(hands, steal, d, rnd); S.hands.forEach(sort);
    set(f.body, called(), mine(S.hands[0], c => S.took[0] && c === S.took[0] ? '.stolen' : '')); f.body.firstChild.textContent = L.bestHand(S.hands[0]).name;
    const t = S.took[0]; set(f.foot, el('div.word', null, !t ? steal[0] === null ? 'You kept your five' : `${P[steal[0]].name} was guarding!` : `You stole ${t.s === 'J' ? 'the Jester!' : 'the ' + L.face(t.r) + ' of ' + L.SUIT[t.s].name}`), el('div.hint', null, robbed ? S.drew[0] ? `You lost ${robbed} and drew ${S.drew[0]} back` : 'You lost one card' : t ? 'Six cards: your best five count' : 'Now let us see them')); await wait(3000);
    const best = S.hands.map(h => L.bestHand(h)), order = L.seats.slice().sort((a, b) => best[a].v - best[b].v);
    const rows = P.map((p, i) => el('div.hrow', { c: p.color }, img(p.art, 'f'), el('div.cards', null, S.hands[i].map(() => card(null))), el('b', null, '')));
    set(f.body, el('div.hands', null, rows)); set(f.foot, el('div.word', null, 'Show them')); L.seats.forEach(i => f.seat(i, '')); await wait(900);
    for (const i of order) { set(rows[i].children[1], S.hands[i].map(c => card(c, '.new' + (S.took[i] && c === S.took[i] ? '.stolen' : '')))); rows[i].lastChild.textContent = best[i].name; beep(400 + 90 * order.indexOf(i), .12); await wait(1250); }
    rows.forEach((r, i) => { if (best[i].v === best[order[3]].v) r.classList.add('win'); }); set(f.foot, el('div.word', null, order[3] ? `${P[order[3]].name} takes it` : 'You take it!')); await wait(2200);
    return { scores: best.map(b => b.v), show: best.map(b => b.name) };
  };

  // ---------- Potluck Hold'em ---------- three cards each, throw one in the middle for everyone to share
  G.pot = async (box, P, rnd) => {
    const f = frame(box, P, "Potluck Hold'em"), d = L.shuffle(rnd, L.deck()), hands = P.map(() => d.splice(-3).sort((a, b) => b.r - a.r)), mid = [null, null, null, null, null];
    const draw = (mark, tap, fresh) => set(f.body, el('div.potmid', null, el('small', null, 'The pot'), el('div.cards', null, mid.map((c, k) => c ? el('div.by', { c: k < 4 ? P[k].color : '#f3e4c3' }, card(c, fresh === k || fresh === 'all' ? '.new' : '')) : el('div.slot', null, k < 4 ? img(P[k].art) : '?')))),
      el('div.word', null, L.best7(hands[0].concat(mid.filter(Boolean))).name || ''), el('div.cards.big3', null, hands[0].map((c, k) => { const x = tap ? el('button.cb', { onclick: () => tap(k) }, card(c, mark === k ? '.up' : '')) : card(c); return x; })));
    const five = h => h.length + mid.filter(Boolean).length >= 5; const name = () => { const w = f.body.querySelector('.word'); if (!five(hands[0])) w.textContent = hands[0][0].r === hands[0][1].r || (hands[0][2] && hands[0][1].r === hands[0][2].r) ? 'You hold a pair' : 'Your three cards'; };
    lockAll(f); const thr = hands.map(L.botThrow);
    thr[0] = await ask(done => { let k = -1; const show = () => { draw(k, j => { k = j; beep(400, .04); show(); }); name(); set(f.foot, el('div.hint', null, 'Throw one in the pot. Everyone gets to use it'), el('button.btn', { onclick: () => done(k), disabled: k < 0 }, k < 0 ? 'Pick a card' : `Throw in the ${L.face(hands[0][k].r)}`)); }; show(); }, () => thr[0]);
    hands.forEach((h, i) => { mid[i] = h.splice(thr[i], 1)[0]; }); draw(-1, null, 'all'); name(); L.seats.forEach(i => f.seat(i, `Threw ${/^[8A]/.test(L.face(mid[i].r)) ? 'an' : 'a'} ${L.face(mid[i].r)}`)); beep(500, .1); set(f.foot, el('div.word', null, 'Into the pot!'), el('div.hint', null, 'One more card to come from the deck')); await wait(2300);
    mid[4] = d.pop(); draw(-1, null, 4); beep(660, .2); set(f.foot, el('div.word', null, `The last card is ${/^[8A]/.test(L.face(mid[4].r)) ? 'an' : 'a'} ${L.face(mid[4].r)}`), el('div.hint', null, 'Your best five of seven')); await wait(2300);
    const best = hands.map(h => L.best7(h.concat(mid))), order = L.seats.slice().sort((a, b) => best[a].v - best[b].v), rows = P.map(p => el('div.hrow', { c: p.color }, img(p.art, 'f'), el('div.cards', null, card(null), card(null)), el('b', null, '')));
    set(f.body, el('div.potmid', null, el('small', null, 'The pot'), el('div.cards', null, mid.map(c => card(c)))), el('div.hands.two', null, rows)); set(f.foot, el('div.word', null, 'Show them')); L.seats.forEach(i => f.seat(i, '')); await wait(900);
    for (const i of order) { set(rows[i].children[1], hands[i].map(c => card(c, '.new'))); rows[i].lastChild.textContent = best[i].name; beep(400 + 90 * order.indexOf(i), .12); await wait(1250); }
    const top = best[order[3]], many = best.filter(b => b.v === top.v).length; rows.forEach((r, i) => { if (best[i].v === top.v) r.classList.add('win'); });
    f.body.querySelectorAll('.potmid .card').forEach((c, k) => { if (!top.cards.includes(mid[k])) c.classList.add('dim'); });
    set(f.foot, el('div.word', null, many === 4 ? 'The pot plays for everyone' : many > 1 ? 'They split it' : order[3] ? `${P[order[3]].name} takes it` : 'You take it!')); await wait(2400);
    return { scores: best.map(b => b.v), show: best.map(b => b.name) };
  };

  // ---------- Liar's Cup ---------- three dice each under a cup. Go up, or call it
  G.liar = async (box, P, rnd, teams) => {
    const f = frame(box, P, "Liar's Cup"), cups = L.seats.map(() => Array.from({ length: T.cupDice }, () => 1 + L.int(rnd, 6)).sort()), says = [null, null, null, null], many = T.cupDice * 4;
    let last = null, open = false, turn = null;
    // two against two: the turns go red, black, red, black
    let line = teams ? [teams[0][0], teams[1][0], teams[0][1], teams[1][1]] : L.seats.slice(); { const k = L.int(rnd, 4); line = line.slice(k).concat(line.slice(0, k)); }
    const words = c => `${c.n} ${c.n === 1 ? 'die' : 'dice'} showing ${c.f}`, small = c => el('span.cl', null, `${c.n} \u00d7`, K.die(c.f, '.sm'));
    const draw = () => { set(f.body, el('div.claim', null, last ? [el('div', null, img(P[last.by].art), el('span', null, last.by ? `${P[last.by].name} says` : 'You say')), el('b', null, last.n + ' \u00d7', K.die(last.f, '.big'))] : [el('div', null, el('span', null, `${many} dice on the table. How many are the same?`))]),
      el('div.cups', null, P.map((p, i) => el('div.cupb' + (i ? '' : '.me') + (turn === i ? '.on' : ''), { c: p.color }, i && !open ? el('div.cupa') : el('div.cds', null, cups[i].map(x => K.die(x, '.md' + (open && last && x === last.f ? '.hot' : '')))), el('span', null, img(p.art), i ? p.name : 'You'))))); L.seats.forEach(i => { f.seat(i, says[i] ? says[i] === 'liar' ? 'Liar!' : '' : turn === i ? 'Thinking' : '', turn === i ? 'good' : ''); if (says[i] && says[i] !== 'liar') f.put(i, small(says[i])); }); };
    draw(); set(f.foot, el('div.word', null, 'Shake, slam, peek'), el('div.hint', null, 'Nobody else can see your three')); beep(140, .2, 'square', .08); await wait(2200);
    let caller = null;
    for (let t = 0; caller === null; t++) {
      const i = line[t % 4]; turn = i; draw(); let c = null;
      if (i) { set(f.foot, el('div.word', null, `${P[i].name} thinks`), el('div.hint', null, last ? `Is it true? There are ${many} dice in all` : 'First to claim')); await wait(1100 + rnd() * 700); c = L.botClaim(cups[i], last, rnd); }
      else c = await ask(done => {
        let n = last ? last.n : 1, g = last ? last.f + 1 : cups[0].slice().sort((a, b) => L.countDice([cups[0]], b) - L.countDice([cups[0]], a) || b - a)[0]; if (g > 6) { g = 1; n++; } n = Math.min(n, many);
        const cnt = el('b.num', null, ''), claim = el('button.btn', { onclick: () => done({ n, f: g }) }, ''), minus = el('button.btn.alt.sq', { aria: 'Fewer', onclick: () => { n--; show(); } }, '\u2212'), plus = el('button.btn.alt.sq', { aria: 'More', onclick: () => { n++; show(); } }, '+'), dice = [1, 2, 3, 4, 5, 6].map(x => el('button.db', { aria: 'Showing ' + x, onclick: () => { g = x; if (!L.higher({ n, f: g }, last)) n = Math.min(many, last.n + 1); show(); } }, K.die(x, '.md')));
        const show = () => { cnt.textContent = n; const ok = L.higher({ n, f: g }, last) && n <= many; claim.disabled = !ok; claim.textContent = `Claim ${n} \u00d7 ${g}`; minus.disabled = n <= 1 || !L.higher({ n: n - 1, f: g }, last); plus.disabled = n >= many; dice.forEach((b, k) => b.classList.toggle('on', k + 1 === g)); beep(340, .03); };
        set(f.foot, el('div.hint', null, last ? `Go higher than ${last.n} \u00d7 ${last.f}, or call it` : 'How many dice in all four cups?'), el('div.row.pickn', null, minus, cnt, plus, el('div.dbs', null, dice)), el('div.row', null, last ? el('button.btn.red', { onclick: () => done(null) }, 'Liar!') : null, claim)); show();
      }, () => L.botClaim(cups[0], last, rnd));
      if (!c) { caller = i; says[i] = 'liar'; } else { last = { n: c.n, f: c.f, by: i }; says.fill(null); says[i] = c; draw(); beep(360 + c.n * 40, .1); set(f.foot, el('div.word', null, i ? `${P[i].name} says ${c.n} \u00d7 ${c.f}` : `You say ${c.n} \u00d7 ${c.f}`)); await wait(i ? 1300 : 700); }
    }
    draw(); set(f.foot, el('div.word', null, caller ? `${P[caller].name}: "Liar!"` : 'You call it. Liar!'), el('div.hint', null, `Was it ${words(last)}?`)); beep(180, .35, 'sawtooth', .08); await wait(2000);
    open = true; turn = null; const n = L.countDice(cups, last.f), lie = n < last.n, lose = lie ? last.by : caller, win = lie ? caller : last.by; draw(); L.seats.forEach(i => f.seat(i, L.countDice([cups[i]], last.f) + ' of them', ''));
    set(f.foot, el('div.word', null, `${n} of them`), el('div.hint', null, `The claim was ${last.n}`)); beep(600, .2); await wait(2200);
    f.seat(win, win === caller ? 'Good call' : 'Honest', 'good'); f.seat(lose, lose === caller ? 'Bad call' : 'Caught!', 'bad');
    set(f.foot, el('div.word', null, lie ? (last.by ? `${P[last.by].name} was lying!` : 'You were caught!') : (last.by ? `${P[last.by].name} told the truth` : 'You told the truth!')), el('div.hint', null, `${win ? P[win].name : 'You'} ${win ? 'wins' : 'win'} it. ${lose ? P[lose].name : 'You'} ${lose ? 'comes' : 'come'} last`)); beep(lose ? 780 : 200, .3); await wait(2600);
    return { scores: L.seats.map(i => i === win ? 3 : i === lose ? 0 : 2), show: L.seats.map(i => i === win ? (i === caller ? 'Called the lie' : 'Told the truth') : i === lose ? (i === caller ? 'Wrong call' : 'Caught lying') : 'Stayed out of it') };
  };

  // ---------- Tavern Golf ---------- four cards, two of them a mystery. Lowest score wins
  const D = window.STUMBLE_GOLF, gscore = k => L.GOLF[k].v < 0 ? '\u2212' + -L.GOLF[k].v : String(L.GOLF[k].v);
  // a golf card: k, or null for its back. tag: button when it can be tapped
  const gcard = (k, cls, tap) => { const e = el((tap ? 'button' : 'div') + '.gc' + (cls || ''), tap ? { onclick: tap, aria: k === null ? 'Mystery card' : L.GOLF[k].name } : null); e.innerHTML = k === null ? D.back() : D.card(k); if (k !== null) e.append(el('b' + (L.GOLF[k].v > 1 ? '.bad' : ''), null, gscore(k))); return e; };
  const signed = n => n < 0 ? '\u2212' + -n : String(n);
  G.golf = async (box, P, rnd) => {
    const f = frame(box, P, 'Tavern Golf'), d = L.golfDeck(rnd), h = P.map(() => d.splice(0, 4)), known = P.map(() => [true, true, false, false]), swaps = [0, 0, 0, 0];
    const mine = (tap, fresh) => el('div.gmine', null, h[0].map((k, i) => gcard(known[0][i] ? k : null, fresh === i ? '.new' : '', tap && (() => tap(i)))));
    const now = () => { const s = h[0].filter((_, i) => known[0][i]), q = 4 - s.length; return `Yours: ${signed(L.golfScore(s))}` + (q ? ` and ${q} ${q > 1 ? 'mysteries' : 'mystery'}` : ''); };
    L.seats.forEach(i => f.seat(i, '4 cards')); set(f.body, el('div.word', null, 'Your four cards'), mine(), el('div.hint', null, now())); set(f.foot, el('div.hint', null, 'You may peek at two. Lowest score wins, and two of a kind cancel out')); await wait(1200); await ask(done => f.foot.append(el('button.btn', { onclick: () => done(1) }, 'Tee off')), () => 1);
    for (let t = 0; t < T.golfTurns; t++) {
      const c = L.seats.map(() => d.pop()), put = L.seats.map(i => L.botGolf(h[i], known[i], c[i], rnd)); L.seats.forEach(i => f.seat(i, i ? 'Locked in' : 'Your turn'));
      put[0] = await ask(done => { set(f.body, el('div.gtop', null, el('div', null, el('div.word', null, `Hole ${t + 1} of ${T.golfTurns}`), el('div', null, L.GOLF[c[0]].name + ' scores ' + gscore(c[0])), el('div.hint', null, now())), gcard(c[0], '.offer.new')), mine(done)); set(f.foot, el('div.hint', null, 'Tap the card you want to swap it for'), el('button.btn.alt', { onclick: () => done(-1) }, 'Pass')); beep(480, .08); }, () => put[0]);
      const out = put[0] >= 0 ? h[0][put[0]] : null, blind = out !== null && !known[0][put[0]]; L.seats.forEach(i => { if (put[i] >= 0) { h[i][put[i]] = c[i]; known[i][put[i]] = true; swaps[i]++; } });
      set(f.body, el('div.gtop', null, el('div', null, el('div.word', null, out === null ? 'You pass' : 'Swapped'), el('div', null, out === null ? L.GOLF[c[0]].name + ' goes back' : (blind ? 'The mystery was ' : 'Goodbye, ') + L.GOLF[out].name), el('div.hint', null, now())), gcard(out === null ? c[0] : out, '.offer.gone')), mine(null, put[0]));
      L.seats.forEach(i => f.seat(i, put[i] >= 0 ? 'Swapped' : 'Passed', put[i] >= 0 ? 'good' : '')); beep(out !== null && L.GOLF[out].v > L.GOLF[c[0]].v ? 700 : 360, .15); set(f.foot, el('div.word', null, `${put.filter(x => x >= 0).length} of 4 swapped`)); await wait(2100);
    }
    const rows = P.map(p => el('div.grow', { c: p.color }, img(p.art, 'f'), el('div.gs', null, [0, 1, 2, 3].map(() => gcard(null))), el('b.pts', null, ''))), sc = h.map(L.golfScore), order = L.seats.slice().sort((a, b) => sc[b] - sc[a]);
    set(f.body, el('div.hands', null, rows)); set(f.foot, el('div.word', null, 'Cards up')); L.seats.forEach(i => f.seat(i, '')); await wait(900);
    for (const i of order) {
      set(rows[i].children[1], h[i].map(k => gcard(k, '.new'))); beep(420, .1); await wait(700); const used = []; h[i].forEach((k, a) => { if (L.GOLF[k].v > 0 && !used.includes(a)) { const b = h[i].findIndex((x, z) => z > a && x === k && !used.includes(z)); if (b >= 0) used.push(a, b); } }); used.forEach(a => rows[i].children[1].children[a].classList.add('off'));
      rows[i].lastChild.textContent = signed(sc[i]); f.seat(i, 'Scores ' + signed(sc[i])); if (used.length) beep(760, .15); await wait(1100);
    }
    const low = Math.min(...sc), who = L.seats.filter(i => sc[i] === low); who.forEach(i => { rows[i].classList.add('win'); f.seat(i, 'Scores ' + signed(sc[i]), 'good'); }); set(f.foot, el('div.word', null, who.length > 1 ? `A tie on ${signed(low)}` : who[0] ? `${P[who[0]].name} wins the round` : 'You win the round!')); await wait(2300);
    return { scores: sc.map(s => -s || 0), show: sc.map(signed) };
  };

  // ---------- Greedy Goblin ---------- roll or bank, all together. A 1 and the Goblin takes the lot
  G.goblin = async (box, P, rnd) => {
    const f = frame(box, P, 'Greedy Goblin'), pts = [0, 0, 0, 0], st = P.map(() => 'in'), nerve = P.map(() => 8 + rnd() * 11);
    const hole = el('div.hole.wide'), rows = P.map(p => el('div.gob', { c: p.color }, img(p.art), el('b', null, '0'), el('span', null, 'Rolling'))); set(f.body, hole, el('div.gobs', null, rows)); K.tray(box, hole, 4);
    const tell = () => P.forEach((_, i) => { rows[i].className = 'gob ' + st[i]; rows[i].children[1].textContent = pts[i]; rows[i].lastChild.textContent = st[i] === 'bank' ? 'Banked' : st[i] === 'bust' ? 'Robbed!' : 'Still in'; f.seat(i, st[i] === 'bank' ? pts[i] + ' safe' : st[i] === 'bust' ? 'Robbed' : pts[i] + ' at risk', st[i] === 'bank' ? 'good' : st[i] === 'bust' ? 'out' : ''); }); tell();
    for (let r = 0; r < T.goblinMax && st.includes('in'); r++) {
      const best = Math.max(0, ...pts.filter((_, i) => st[i] === 'bank')), go = P.map((_, i) => st[i] === 'in' && (r === 0 || L.botGreed(rnd, pts[i], nerve[i], best)));
      if (st[0] === 'in') { const pick = await ask(done => { set(f.foot, el('div.hint', null, r ? `${pts[0]} points. Roll a 1 and they are gone` : 'Everyone rolls together. A 1 loses it all'), el('div.row', null, el('button.btn.alt', { onclick: () => done(false), disabled: !r }, r ? `Bank ${pts[0]}` : 'Bank'), el('button.btn', { onpointerdown: () => { if (!K.AUTO) TB().shakeCup(); }, onclick: () => done(true) }, 'Roll'))); }, () => go[0]); go[0] = pick; if (!pick) TB().hideCup(); }
      const banks = L.seats.filter(i => st[i] === 'in' && !go[i]), roll = L.seats.filter(i => go[i]); banks.forEach(i => { st[i] = 'bank'; }); tell();
      if (banks.length) { set(f.foot, el('div.word', null, banks.length === 1 ? (banks[0] ? `${P[banks[0]].name} banks ${pts[banks[0]]}` : `You bank ${pts[0]}`) : `${banks.length} players bank`)); beep(660, .15); await wait(1100); } if (!roll.length) break;
      set(f.foot, el('div.word', null, roll.length > 1 ? `${roll.length} dice in the cup` : roll[0] ? `${P[roll[0]].name} rolls alone` : 'You roll alone')); const v = roll.map(() => 1 + L.int(rnd, 6)); await TB().throwDice(v, roll.map(i => P[i].color));
      const ones = []; roll.forEach((i, k) => { if (v[k] === 1) { st[i] = 'bust'; pts[i] = 0; ones.push(i); } else pts[i] += v[k]; }); tell(); roll.forEach((i, k) => { if (v[k] > 1) rows[i].lastChild.textContent = '+' + v[k]; });
      set(f.foot, el('div.word', null, ones.length ? (ones.includes(0) ? 'The Goblin robs you!' : ones.length > 1 ? 'The Goblin robs two of them!' : `The Goblin robs ${P[ones[0]].name}!`) : go[0] ? `+${v[roll.indexOf(0)]}` : 'All safe'), el('div.hint', null, ones.length ? 'A 1 takes the lot' : '')); if (ones.length > 2 && !ones.includes(0)) f.foot.firstChild.textContent = 'The Goblin robs them all!'; ones.length ? beep(130, .45, 'sawtooth', .09, 70) : beep(560, .1); await wait(ones.length ? 1800 : 1100);
    }
    st.forEach((s, i) => { if (s === 'in') st[i] = 'bank'; }); tell(); const top = Math.max(...pts), who = L.seats.filter(i => pts[i] === top); set(f.foot, el('div.word', null, !top ? 'The Goblin got everyone' : who.length > 1 ? `A tie on ${top}` : who[0] ? `${P[who[0]].name} keeps the most` : 'You keep the most!')); await wait(2000);
    return { scores: pts, show: pts.map(p => p ? p + ' points' : 'Robbed') };
  };

  window.STUMBLE_GAMES = G;
})();
