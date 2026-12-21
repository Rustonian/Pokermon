// Motley Stumble: the flow of a match. You are seat 0; the other three are computer players. The rules are in logic.js,
// the board and everything that moves on it is in table.js (TB), the mini games are in games.js (G).
(function () {
  const L = window.MOTLEY_STUMBLE, K = window.STUMBLE_KIT, G = window.STUMBLE_GAMES, { el, img, wait, ask, set, beep } = K, T = L.TUNE;
  const $ = id => document.getElementById(id), COLORS = ['#ffc93c', '#35d0c0', '#ff7a6b', '#b79cff'];
  const seed = Number(K.q.get('seed')) || (Date.now() ^ Math.floor(Math.random() * 1e9)), rnd = L.seeded(seed);
  let st, P, TB, me = null, busy = null;
  const others = [1, 2, 3], does = (i, you, they) => i ? `${P[i].name} ${they}` : `You ${you}`, whom = i => i ? P[i].name : 'you', whose = i => i ? P[i].name + "'s" : 'Your';
  const cardName = c => `${{ 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' }[c.r] || c.r} of ${L.SUIT[c.s].name}`, look = c => { const e = img(c.art); e.src = 'art/' + c.art + '.webp'; return e; };

  // ---------- the players along the top, your cards, and the panel below ----------
  function drawPlayers(on = busy) {
    busy = on;
    set($('players'), P.map((p, i) => el('div.pl' + (on === i ? '.on' : ''), { c: p.color }, st.bonus[i] ? el('em', { aria: `plus ${st.bonus[i]} on the next roll` }, '+' + st.bonus[i]) : null, img(p.art), el('b', null, p.name), el('i', null, st.pos[i] >= st.home ? 'In bed' : st.skip[i] ? 'Out cold' : `${st.home - st.pos[i]} to go`),
      el('div.bag', null, st.hands[i].map(id => i ? el('span', { aria: 'an item' }) : img(L.ITEMS[id].art)), st.shield[i] ? img('1fa9e') : null))));
  }
  // the cards you hold. lit: the ones to light up
  function drawHand(list = st.cards[0], lit = [], fresh = []) { set($('hand'), list.length ? el('small', null, 'Your cards') : el('small', null, 'No cards yet'), el('div', null, list.slice().sort((a, b) => a.r - b.r).map(c => K.card(c, (lit.includes(c) ? '.lit' : '') + (fresh.includes(c) ? '.new' : ''))))); }
  const say = (art, title, text, ...more) => set($('panel'), el('div.say', null, art ? (typeof art === 'string' ? img(art) : art) : null, el('div', null, el('b', null, title), text ? el('p', null, text) : null)), ...more);
  const cover = (...kids) => { const c = $('cover'); document.body.dataset.cover = '1'; c.className = 'cover'; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; return set(c, ...kids); };
  const uncover = () => { $('cover').className = 'cover hidden'; set($('cover')); document.body.dataset.cover = ''; TB.wide = 2; free(); TB.view('board'); };
  const free = () => { if ($('cover').classList.contains('hidden')) K.free($('players').getBoundingClientRect().bottom, $('hand').getBoundingClientRect().top); };
  const itemCard = (id, props) => el('button.item' + (L.ITEMS[id].attack ? '.atk' : ''), props, img(L.ITEMS[id].art), el('div', null, el('b', null, L.ITEMS[id].name), el('span', null, L.ITEMS[id].text)));
  const whoBtn = (i, done) => el('button.who', { c: P[i].color, onclick: () => done(i) }, img(P[i].art), P[i].name);
  const go = (text = 'Continue') => ask(done => $('panel').append(el('button.btn', { onclick: () => done(1) }, text)), () => 1);
  // hold to shake the cup, let go to throw
  const rollBtn = (text = 'Roll') => ask(done => $('panel').append(el('button.btn', { onpointerdown: () => { if (!K.AUTO) TB.shakeCup(); }, onpointerleave: () => TB.hideCup(), onclick: () => done(1) }, text)), () => 1);

  // ---------- items: everyone picks in secret, all turn over at once, then they are acted out ----------
  async function choosePlay() {
    if (!st.hands[0].some(id => L.playable(st, 0, id))) return null;
    for (;;) {
      const v = await ask(done => set($('panel'), el('div.hint', null, `Round ${st.round}. ${st.skip[0] ? 'You miss this turn, but you can still play dirty' : 'Play an item before anyone rolls?'}`), el('div.items', null, st.hands[0].map(id => itemCard(id, { onclick: () => done(id), disabled: !L.playable(st, 0, id) }))), el('button.btn', { onclick: () => done('none') }, 'Save them')), () => L.botPlay(st, 0, rnd) || 'none');
      if (v === 'none') return null; if (typeof v === 'object') return v;
      const back = done => el('button.btn.alt', { onclick: () => done(null) }, 'Back');
      if (v === 'custom') { const plus = st.bonus[0], n = await ask(done => set($('panel'), el('div.hint', null, plus ? `Pick your number. Your +${plus} goes on top` : 'Pick your number'), el('div.nums', null, [1, 2, 3, 4, 5, 6].map(k => el('button.btn', { onclick: () => done(k) }, String(k), el('small', null, spaceName(st.pos[0] + k + plus))))), back(done)), () => 6); if (n) return { id: v, n }; continue; }
      const a = L.aims(st, 0, v); if (!a.length) return { id: v };
      const t = await ask(done => set($('panel'), el('div.hint', null, v === 'treb' ? 'Whose space do you aim at?' : `Who gets the ${L.ITEMS[v].name}?`), el('div.row', null, a.map(i => whoBtn(i, done))), back(done)), () => a[0]); if (t !== null) return { id: v, target: t };
    }
  }
  const spaceName = n => { if (n >= st.home) return 'Bed'; const l = L.LINKS.find(x => x.from === n); if (l) return { ladder: 'Ladder', woods: 'Woods', cart: 'Cart', mud: 'Mud', rock: 'Rock', goose: 'Goose' }[l.kind]; const b = st.board[n]; return b.shop ? 'Shop' : L.face(b.card.r) + L.SUIT[b.card.s].mark; };
  function describe(e) {
    const it = L.ITEMS[e.id], w = e.who, t = e.target, list = a => a.map((i, k) => k || i ? whom(i) : 'You').join(' and ');
    if (e.out === 'on') return it.text; if (e.out === 'set') return does(w, 'leave a trap behind', 'leaves a trap behind');
    if (e.out === 'miss') return e.id === 'treb' ? 'The boulder hits nobody' : 'Too late, nobody is in reach'; if (e.out === 'spared') return `${t ? P[t].name + ' has' : 'You have'} already been hit this round`;
    if (e.out === 'blocked') return `${whose(t)} Mirror Shield stops it`;
    if (e.id === 'treb') return (e.bounced.length ? 'A Mirror Shield bounces it! ' : '') + (e.down.length ? list(e.down) + (e.down.length > 1 || !e.down[0] ? ' go' : ' goes') + ` back ${T.trebBack}` : '');
    const v = e.victim, pre = e.out === 'bounced' ? 'Mirror Shield! It bounces back. ' : '';
    if (e.id === 'pick') return pre + (e.got ? `${does(v, 'lose', 'loses')} ${v && w ? 'an item' : 'the ' + L.ITEMS[e.got].name}` : `${whose(v)} pockets are empty`);
    if (e.id === 'swamp') return pre + `${whose(v)} next roll is halved`; if (e.id === 'jdice') return pre + `${does(v, 'roll', 'rolls')} a dice of 1, 1, 1, 2, 2, 6`;
    if (e.id === 'siren') return pre + `${does(v, 'are', 'is')} pulled back ${T.sirenBack}`; return `${does(w, 'swap', 'swaps')} places with ${whom(v)}`;
  }
  async function itemsPhase() {
    const plays = [await choosePlay()].concat(others.map(i => L.botPlay(st, i, rnd))), before = st.pos.slice(), r = L.playItems(st, plays, rnd);
    if (!r.events.length) return r.fx;
    const cells = P.map(p => el('div.rl', null, img(p.art), el('div.ds', null, el('div.card.back')), el('small', null, '')));
    set($('panel'), el('div.word', null, 'Items, everyone!'), el('div.rolls', null, cells)); await wait(900);
    P.forEach((p, i) => { set(cells[i].children[1], plays[i] ? img(L.ITEMS[plays[i].id].art, 'ic') : el('span.no', null, '\u2013')); cells[i].children[2].textContent = plays[i] ? L.ITEMS[plays[i].id].name + (plays[i].target !== undefined ? ` on ${whom(plays[i].target)}` : '') : 'Nothing'; });
    $('panel').firstChild.remove(); beep(600, .2); await go(); let last = before;
    for (const e of r.events) {
      const atk = L.ITEMS[e.id].attack, title = `${does(e.who, 'use', 'uses')} ${L.ITEMS[e.id].name}` + (e.target !== undefined ? ` on ${whom(e.target)}` : ''); drawPlayers(e.who); TB.focus(e.target !== undefined ? e.target : e.who);
      say(L.ITEMS[e.id].art, title, atk ? '' : describe(e)); beep(atk ? 260 : 620, .15); await wait(atk ? 1100 : 1300); if (!atk) continue;
      say(L.ITEMS[e.id].art, title, describe(e)); if (e.id === 'trap') TB.traps(st.traps.map(t => t.at)); if (e.victim !== undefined) TB.focus(e.victim);
      const moved = L.seats.filter(i => e.pos[i] !== last[i]); beep(170, .3, 'sawtooth', .08); if (e.id === 'shape' && moved.length === 2) await TB.swap(moved[0], moved[1]); else { await Promise.all(moved.map(i => TB.fling(i, e.pos[i]))); if (e.victim !== undefined && !moved.length) await TB.shake(e.victim); } last = e.pos; await wait(1200);
    }
    drawPlayers(null); return r.fx;
  }

  // ---------- one turn each ----------
  const LINK = {
    ladder: ['A ladder!', i => `${does(i, 'climb', 'climbs')} up to the next street`, true], cart: ['A hay cart!', i => `${does(i, 'catch', 'catches')} a ride`, true], mud: ['Mud!', i => `${does(i, 'slip', 'slips')} and ${i ? 'slides' : 'slide'} back down`, false],
    rock: ['Watch the rock!', i => `${does(i, 'trip', 'trips')} and ${i ? 'rolls' : 'roll'} down the hill`, false], goose: ['An angry goose!', i => `${does(i, 'run', 'runs')} back the way ${i ? 'they' : 'you'} came`, false],
  };
  async function knock(i, b) { if (!b) return; say(P[b.who].art, `${does(i, 'land', 'lands')} on ${whom(b.who)}!`, `${does(b.who, 'are', 'is')} knocked back to the next free space`); await TB.fling(b.who, b.to); drawPlayers(); await wait(700); }
  async function takeLink(i, l) {
    if (l.kind !== 'woods') { const [title, text, up] = LINK[l.kind]; say(TB.badge(l.kind), title, text(i)); up ? K.tune(true) : beep(420, .5, 'sawtooth', .08, 110); await wait(700); const r = L.follow(st, i, l); await TB.follow(i, l); drawPlayers(); return knock(i, r.bumped); }
    const text = 'Roll 5 or 6: straight through. 3 or 4: through, but you miss your next turn. 1 or 2: wolves. You stay here and miss your next turn.';
    const yes = i ? L.botWoods(st, i, rnd) : await ask(done => say(TB.badge('woods'), `Cut through the woods? ${l.to - l.from} spaces ahead`, text, el('div.row', null, el('button.btn.alt', { onclick: () => done(false) }, 'Stay on the road'), el('button.btn', { onclick: () => done(true) }, 'Into the woods'))), () => L.botWoods(st, 0, rnd));
    if (!yes) { say(TB.badge('woods'), `${does(i, 'stay', 'stays')} on the road`, 'Not tonight'); return wait(1100); }
    const v = 1 + L.int(rnd, 6); say(TB.badge('woods'), `${does(i, 'head', 'heads')} into the woods`, '5 or 6 gets through. 1 or 2 is wolves'); if (i) await wait(700); else await rollBtn('Roll for it'); await TB.throwDice([v]); await wait(400);
    const r = L.follow(st, i, l, v);
    if (!r.moved) { say(TB.badge('woods'), 'Wolves!', `${does(i, 'get', 'gets')} nowhere and ${i ? 'misses' : 'miss'} a turn`); TB.hideDice(); beep(200, .7, 'sawtooth', .07, 420); await TB.wolves(i); drawPlayers(); return wait(700); }
    say(TB.badge('woods'), v > 4 ? 'Straight through!' : 'Made it, just', v > 4 ? 'Not a scratch' : `${does(i, 'are', 'is')} worn out and ${i ? 'misses' : 'miss'} a turn`); if (v > 4) K.tune(true); TB.hideDice(); await TB.follow(i, l); await knock(i, r.bumped); if (v < 5) await TB.lie(i); drawPlayers(); await wait(700);
  }
  // puts a won item in a player's pockets. Full: you choose what to let go, computers drop the weakest
  async function take(i, id) {
    if (L.give(st, i, id)) return true;
    const drop = i ? L.botDrop(st, i, id) : await ask(done => set($('panel'), el('div.hint', null, `Pockets full. ${L.ITEMS[id].name} is the new one. Tap the one to let go`), el('div.items.two', null, st.hands[0].concat(id).map(x => itemCard(x, { onclick: () => done(x) })))), () => L.botDrop(st, 0, id));
    const kept = L.keep(st, i, id, drop); drawPlayers(); if (i) { say(P[i].art, `${P[i].name}'s pockets are full`, kept ? 'Something gets dropped to make room' : 'It gets left behind'); await wait(1100); } return kept;
  }
  // cards go into a player's hand, and every set is traded for a free item on the spot
  async function pickUp(i, cards, title) {
    let now = st.cards[i].concat(cards); const sets = L.collect(st, i, cards, rnd), show = cs => el('div.got', null, cs.map(c => K.card(c, '.new')));
    if (!i) drawHand(now, [], cards); beep(500, .08); say(show(cards), title || `${does(i, 'pick', 'picks')} up the ${cardName(cards[0])}`, sets.length ? '' : i ? '' : 'Pairs, runs of three and three of a suit win an item'); await wait(i ? 800 : 1100);
    for (const s of sets) { if (!i) drawHand(now, s.cards); say(show(s.cards), { Pair: 'A pair!', Flush: 'Three of a suit!', Straight: 'Three in a row!', 'Straight flush': 'Three in a row, one suit!' }[s.name], i ? `${P[i].name} trades them for an item` : `You trade them for ${L.ITEMS[s.item].name}. ${L.ITEMS[s.item].text}`); K.tune(true); await wait(i ? 1300 : 2200); now = now.filter(c => !s.cards.includes(c)); if (!i) drawHand(now); await take(i, s.item); drawPlayers(); }
    if (!i) drawHand(); drawPlayers();
  }
  async function shop(i, suit) {
    const S = L.SUIT[suit];
    // a shop gives one free item of your choice from what it stocks
    if (i) { const id = L.botShop(st, i, suit, rnd); say(P[i].art, S.shop, `${P[i].name} takes ${L.ITEMS[id].name}`); beep(560, .1); await wait(1300); return take(i, id); }
    const v = await ask(done => set($('panel'), el('div.shopt', { c: S.color }, el('b', null, S.shop), el('span', null, 'Take one, free')), el('div.items.two', null, S.sells.map(id => itemCard(id, { onclick: () => done(id) })))), () => L.botShop(st, 0, suit, rnd));
    beep(760, .2); await take(0, v); drawPlayers();
  }
  async function rollPhase(fx) {
    for (const i of L.seats) {
      TB.hideDice(); TB.focus(i); drawPlayers(i); const f = fx[i];
      if (st.skip[i]) { st.skip[i] = false; say('1f4a4', `${does(i, 'miss', 'misses')} this turn`, 'Back up next round' + (st.bonus[i] ? `, and the +${st.bonus[i]} will keep` : '')); await wait(1300); await TB.wake(i); drawPlayers(); continue; }
      const plus = st.bonus[i], r = L.roll(f, rnd, plus), no = !r.dice.length; st.bonus[i] = 0;
      const how = [f.power && f.power !== 'sleeve' ? L.ITEMS[f.power].name : '', f.jdice && !no ? "Jester's Dice" : '', f.swamp ? 'Swamp Ale' : '', plus ? `+${plus} from the last game` : ''].filter(Boolean).join(', ');
      say(no ? L.ITEMS[f.power].art : P[i].art, i ? `${P[i].name}'s turn` : 'Your turn', how || (st.round === 1 && !i ? 'Last call. First one to bed wins' : `${st.home - st.pos[i]} spaces from bed`)); if (i) await wait(700); else if (no) await go('Move'); else await rollBtn();
      if (!no) { say(P[i].art, i ? `${P[i].name} rolls` : 'You roll', how); await TB.throwDice(r.tries || r.dice); }
      const why = [r.tries ? `Best of ${r.tries.join(' and ')}` : r.dice.length > 1 || (r.dice.length && r.total !== r.dice[0]) ? r.dice.join(' + ') : '', f.swamp ? 'halved' : '', f.power === 'rage' ? `+${T.rage} rage` : '', plus ? `+${plus} bonus` : ''].filter(Boolean).join(', '), to = Math.min(st.home, st.pos[i] + r.total);
      const m = L.arrive(st, i, r.total), sp = to < st.home ? st.board[to] : null, land = !sp ? 'All the way to bed!' : L.LINKS.some(l => l.from === to) && !m.trap ? 'Uh oh. A special space' : sp.shop ? `To ${L.SUIT[sp.shop].shop}` : `To the ${cardName(sp.card)}`;
      say(P[i].art, no ? does(i, `move ${r.total}`, `moves ${r.total}`) : i ? `${P[i].name} rolled ${r.total}` : `You rolled ${r.total}`, why ? `${why}. ${land}` : land); beep(560, .12); await wait(900); TB.hideDice(); await TB.walk(i, m.went); drawPlayers();
      if (m.home) { K.tune(true); const first = L.seats.slice(0, i).every(j => st.pos[j] < st.home); say('1f4a4', `${does(i, 'are', 'is')} home!`, first && i < 3 ? 'Everyone left this round gets one more roll to catch up' : ''); await wait(1800); continue; }
      await knock(i, m.bumped);
      if (m.trap) { TB.traps(st.traps.map(t => t.at)); say('1faa4', 'Snap! A Booby Trap', `${does(i, 'go', 'goes')} back ${T.trapBack}`); beep(420, .5, 'sawtooth', .08, 110); await TB.fling(i, st.pos[i]); drawPlayers(); await wait(700); }
      else { if (m.link) await takeLink(i, m.link); const h = L.here(st, i); if (h && h.card) await pickUp(i, [h.card]); else if (h && h.shop) await shop(i, h.shop); }
      if (f.power === 'sleeve') await pickUp(i, [0, 1].map(() => L.pick(rnd, L.deck())), `${does(i, 'slip', 'slips')} two cards from ${i ? 'a' : 'your'} sleeve`);
    }
    TB.hideDice(); drawPlayers(null);
  }

  // ---------- the wheel, the mini game and what it pays ----------
  const faces = (list, cls) => el('div' + (cls || ''), null, list.map(i => { const m = img(P[i].art); m.style.background = P[i].color; return m; }));
  async function gamePhase(force) {
    const c = L.colors(st), t = L.teams(st), names = (a, low) => a.map((i, k) => i ? P[i].name : k || low ? 'you' : 'You').join(' and ');
    TB.view('whole'); set($('panel'), el('div.say.mid0', null, el('div', null, el('b', null, t ? 'Reds against blacks' : 'Everyone for themselves'), el('p', null, t ? `${names(t[0])} against ${names(t[1], 1)}` : 'It takes two reds and two blacks to make teams'))), el('div.rolls', null, P.map((p, i) => el('div.rl.side' + (c[i] === null ? '' : c[i] ? '.red' : '.blk'), null, img(p.art), el('small', null, c[i] === null ? 'Tavern' : c[i] ? 'Red' : 'Black'))))); beep(660, .15); await go();
    let game = force; if (!game) { game = L.spin(st, rnd); TB.view('wheel'); say(null, 'What are we playing?', ''); await go('Spin the wheel'); say(null, 'Round and round', ''); await TB.spin(L.GAME_IDS.indexOf(game)); say(L.GAMES[game].art, L.GAMES[game].name + '!', ''); beep(700, .3); await wait(1200); }
    const g = L.GAMES[game], prize = t ? `Both winners get +${T.team} on their next roll` : `Next roll: ${T.solo.slice(0, 3).map(n => '+' + n).join(', ')} and nothing for last`;
    await ask(done => cover(el('div.mid', null, img(g.art, 'hero'), el('h2', null, g.name), el('p', null, g.rule), el('div.vs', null, t ? [faces(t[0], '.red'), 'vs', faces(t[1], '.blk')] : L.seats.map(i => faces([i]))), el('p.hint', null, (t ? (g.how === 'best' ? 'The best hand wins it for the team. ' : 'Team scores are added together. ') : '') + prize)), el('button.btn', { onclick: () => done(1) }, 'Play')), () => 1);
    const r = await G[game](cover(), P, rnd, t), j = L.judge(t, r.scores, g.how); st.bonus = j.bonus.slice(); drawPlayers();
    const order = L.seats.slice().sort((a, b) => j.place[a] - j.place[b] || r.scores[b] - r.scores[a]), firsts = L.seats.filter(i => !j.place[i]), won = !j.place[0]; K.tune(won);
    const head = j.tie ? 'A dead heat!' : t ? (won ? 'Your team wins!' : 'Their team wins') : firsts.length > 1 ? 'A tie at the top!' : `${does(firsts[0], 'win', 'wins')}!`;
    await ask(done => cover(el('div.mid', null, el('h2', null, head), el('div.rank', null, order.map(i => el('div' + (j.place[i] ? '' : '.win'), null, img(P[i].art), el('span', null, P[i].name, el('small', null, r.show[i])), el('span.plus', null, j.bonus[i] ? '+' + j.bonus[i] : '\u2013')))), el('p.hint', null, 'The bonus goes on your next roll')), el('button.btn', { onclick: () => done(1) }, 'Back to the board')), () => 1); uncover();
  }

  // ---------- a match ----------
  function seatPlayers(mine) { const rest = L.shuffle(rnd, L.CHARS.filter(c => c.id !== mine.id)).slice(0, 3); P = [mine, ...rest].map((c, i) => ({ id: c.id, art: c.art, name: i ? c.name.replace(/^(Giant|Dark|Feral|Street|Red) /, '') : 'You', color: COLORS[i] })); }
  async function setUp(mine) { seatPlayers(mine); st = L.newMatch(rnd); if (K.q.has('at')) st.pos[0] = Number(K.q.get('at')); TB.board(st); await TB.seat(P); if (st.pos[0]) await TB.fling(0, st.pos[0]); drawHand(); drawPlayers(null); say('1f37a', 'Last call', 'First one to bed wins'); uncover(); }
  async function match(mine) {
    await setUp(mine); TB.view('whole'); await wait(1500); TB.view('board');
    for (;;) {
      st.round++; drawPlayers(null); TB.focus(0); await rollPhase(await itemsPhase());
      const w = L.winners(st); if (w.length) return finish(w, mine);
      await gamePhase();
    }
  }
  async function finish(w, mine) {
    TB.focus(w[0]); say('1f4a4', 'Bed!', w.length > 1 ? 'A dead heat. They roll for the pillow' : `${does(w[0], 'fall', 'falls')} face first into the pillow`); if (w.length === 1) await TB.lie(w[0]); await wait(1700);
    while (w.length > 1) { const r = w.map(() => 1 + L.int(rnd, 6)), top = Math.max(...r); await TB.throwDice(r, w.map(i => P[i].color)); set($('panel'), el('div.rolls', null, w.map((i, k) => el('div.rl', null, img(P[i].art), el('div.ds', null, K.die(r[k])))))); await wait(1500); w = w.filter((_, k) => r[k] === top); }
    let wins = 0; try { wins = Number(localStorage.getItem('stumble_wins')) || 0; if (!w[0]) localStorage.setItem('stumble_wins', ++wins); } catch (e) { /* no storage */ }
    K.tune(!w[0]); window.STUMBLE_DONE = (window.STUMBLE_DONE || 0) + 1; window.STUMBLE_ROUNDS = st.round; const order = [w[0], ...L.standing(st).filter(i => i !== w[0])], win = look(P[w[0]]); win.className = 'hero big';
    const again = await ask(done => cover(el('div.mid', null, win, el('h2', null, w[0] ? `${P[w[0]].name} is home first` : 'You made it to bed!'), el('p', null, `${st.round} rounds. ` + (wins ? `You have won ${wins} on this device.` : 'You will get them tomorrow night.')), el('div.rank', null, order.map((i, k) => el('div' + (k ? '' : '.win'), null, img(P[i].art), el('span', null, P[i].name), el('span', null, st.pos[i] >= st.home ? 'In bed' : `${st.home - st.pos[i]} to go`))))), el('button.btn', { onclick: () => done('same') }, 'Go again'), el('button.btn.alt', { onclick: () => done('pick') }, 'Change character')), () => 'stop');
    if (again === 'same') return match(mine); if (again === 'pick') return start();
  }
  async function start() {
    const c = await ask(done => {
      const go = el('button.btn', { disabled: !me, onclick: () => done(me) }, me ? `Go as ${me.name}` : 'Pick a character'), grid = el('div.pickgrid', null, L.CHARS.map(x => el('button.ch' + (me === x ? '.on' : ''), { onclick: e => { me = x; grid.querySelectorAll('.on').forEach(y => y.classList.remove('on')); e.currentTarget.classList.add('on'); go.disabled = false; go.textContent = `Go as ${x.name}`; beep(440, .06); } }, look(x), x.name)));
      cover(el('h1', null, 'Motley Stumble'), el('p', null, 'Last call. Four of you have to get home, and only the first one gets the good pillow.'), grid, go);
    }, () => L.pick(rnd, L.CHARS));
    return match(c);
  }

  $('sound').onclick = e => { K.soundOn = !K.soundOn; e.currentTarget.setAttribute('aria-pressed', K.soundOn); };
  const pace = n => { K.pace = K.PACES[n - 1] ? n : 1; $('speed').textContent = K.PACES[K.pace - 1][0]; try { localStorage.setItem('stumble_pace', K.pace); } catch (e) { /* no storage */ } };
  let was = 1; try { was = Number(localStorage.getItem('stumble_pace')) || 1; } catch (e) { /* no storage */ } pace(was); $('speed').onclick = () => pace(K.pace % K.PACES.length + 1);
  $('whole').onclick = () => TB && TB.now !== 'wheel' && TB.view(TB.now === 'whole' ? 'board' : 'whole');
  if (window.STUMBLE_ALONE) $('backLink').style.visibility = 'hidden';
  [...L.CHARS, ...Object.values(L.ITEMS), ...Object.values(L.GAMES)].forEach(x => K.pic(x.art));
  new ResizeObserver(free).observe($('panel')); addEventListener('resize', free);
  // the 3D table loads on its own: wait for it, or say so if this browser cannot do 3D
  (async () => {
    cover(el('div.mid', null, el('h1', null, 'Motley Stumble'), el('p', null, 'Setting the table...')));
    if (!document.createElement('canvas').getContext('webgl2')) return cover(el('div.mid', null, el('h2', null, 'No table to play on'), el('p', null, 'This board is drawn in 3D, and this browser has 3D switched off. Try another browser.')));
    while (!window.STUMBLE_TABLE) await new Promise(r => setTimeout(r, 40)); TB = window.STUMBLE_TABLE;
    const one = K.q.get('game'); if (!G[one]) return start();
    await setUp(L.CHARS[4]); st.pos = K.q.has('teams') ? [1, 2, 3, 4].map((_, k) => { let n = 1; for (let i = 1, s = 0; i < 40; i++) { const h = st.board[i]; if (h.card && L.RED(h.card.s) === (k % 2 === 0) && s++ === Math.floor(k / 2)) { n = i; break; } } return n; }) : st.pos;
    await gamePhase(one); window.STUMBLE_DONE = 1; say(null, 'Done', st.bonus.join(' / '), el('button.btn', { onclick: () => location.reload() }, 'Again'));
  })();
})();
