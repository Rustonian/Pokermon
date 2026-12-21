// Motley Stumble: the board and the flow of a match. You are seat 0; the other three are computer players.
(function () {
  const L = window.MOTLEY_STUMBLE, K = window.STUMBLE_KIT, G = window.STUMBLE_GAMES, { el, img, wait, ask, set, beep } = K, T = L.TUNE;
  const $ = id => document.getElementById(id), COLORS = ['#ffc93c', '#35d0c0', '#ff7a6b', '#b79cff'];
  const seed = Number(K.q.get('seed')) || (Date.now() ^ Math.floor(Math.random() * 1e9)), rnd = L.seeded(seed);
  let st, P, tok = [], me = null;
  const isMe = i => i === 0, name = i => P[i].name, does = (i, you, they) => i ? `${P[i].name} ${they}` : `You ${you}`, whom = i => i ? P[i].name : 'you';

  // ---------- drawing the board ----------
  // spaces wind up the screen, five to a row, from the tavern at the bottom to bed at the top
  const spot = i => {
    if (i <= 0) return [42, 474]; if (i > T.spaces) return [52, 44];
    const r = Math.floor((i - 1) / 5), c = (i - 1) % 5, x = 50 + (r % 2 ? 4 - c : c) * 65;
    return [x, 432 - r * 47.5 + Math.sin(i * 1.7) * 6];
  };
  function drawBoard() {
    const pts = Array.from({ length: T.spaces + 2 }, (_, i) => spot(i)); let d = `M${pts[0]}`;
    for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [x, y] = pts[i]; const turn = i > 1 && i <= T.spaces && (i - 1) % 5 === 0, out = a > 180 ? 34 : -34; d += turn ? `C${a + out},${b} ${x + out},${y} ${x},${y}` : `Q${(a + x) / 2},${(b + y) / 2 - 4} ${x},${y}`; }
    const tree = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-34L15-8H7L18 10H-18L-7-8H-15Z" fill="#1d4d45"/><path d="M-3 10h6v8h-6z" fill="#5c3b22"/></g>`;
    const lamp = (x, y) => `<circle cx="${x}" cy="${y - 20}" r="17" fill="#ffd76a" opacity=".22"/><path d="M${x} ${y}V${y - 18}" stroke="#0d0b22" stroke-width="2.5"/><circle cx="${x}" cy="${y - 20}" r="4" fill="#ffe59a"/>`;
    const cards = pts.slice(1, -1).map(([x, y], k) => { const s = st.suits[k + 1], red = 'DH'.includes(s); return `<g transform="translate(${x} ${y}) rotate(${Math.sin(k * 2.3) * 6})"><rect x="-15" y="-17" width="30" height="36" rx="6" fill="#0006"/><rect x="-15" y="-19" width="30" height="36" rx="6" fill="#fff8e8"/><text y="8" text-anchor="middle" font-size="25" font-family="Georgia,serif" fill="${red ? '#d6303f' : '#221d38'}">${L.SUIT[s].mark}</text></g>`; }).join('');
    $('board').innerHTML = `<svg viewBox="0 0 360 500" role="img" aria-label="The road home">
      <circle cx="306" cy="34" r="21" fill="#fff3c4"/><circle cx="298" cy="29" r="18" fill="#1b1843"/>
      ${[[120, 14], [168, 34], [210, 10], [252, 40], [350, 80], [14, 12]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#fff"/>`).join('')}
      <path d="M-60 92Q60 58 180 82T420 70V520H-60Z" fill="#2b3f6b"/><path d="M-60 210Q80 176 200 206T420 190V520H-60Z" fill="#2a5a5e"/><path d="M-60 345Q90 312 220 342T420 330V520H-60Z" fill="#2c6b52"/>
      ${tree(338, 128, .7)}${tree(22, 172, .6)}${tree(345, 316, .8)}${tree(18, 268, .7)}${tree(210, 486, .8)}${tree(250, 490, .6)}${tree(338, 486, .9)}
      <path d="${d}" fill="none" stroke="#0004" stroke-width="37" stroke-linecap="round" transform="translate(0 4)"/><path d="${d}" fill="none" stroke="#c99a5b" stroke-width="34" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#dcb377" stroke-width="24" stroke-linecap="round"/>
      ${lamp(148, 126)}${lamp(212, 218)}${lamp(82, 316)}${lamp(278, 412)}
      <g transform="translate(6 446)"><path d="M0 14L36-10 72 14V50H0Z" fill="#7b3b2a"/><path d="M-6 17L36-14 78 17 72 23 36-5 0 23Z" fill="#3b1c16"/><rect x="8" y="22" width="14" height="13" fill="#ffd76a"/><rect x="50" y="22" width="14" height="13" fill="#ffd76a"/><path d="M27 50V30a9 9 0 0118 0V50Z" fill="#2a120d"/></g><text x="86" y="488" font-size="13" font-weight="800" fill="#fff8e8" font-family="Inter,sans-serif">The tavern</text>
      <g transform="translate(14 4)"><path d="M2 26L38 0 74 26V58H2Z" fill="#5b4bb8"/><path d="M-4 28L38-4 80 28 75 34 38 5 1 34Z" fill="#2c2362"/><rect x="14" y="30" width="48" height="21" rx="3" fill="#ffe08a"/><path d="M18 48V38h5v4h30q5 0 5 6" fill="none" stroke="#7b3b2a" stroke-width="3.5"/><rect x="25" y="37" width="10" height="5" rx="2" fill="#fff"/></g><text x="100" y="32" font-size="13" font-weight="800" fill="#fff8e8" font-family="Inter,sans-serif">Bed</text>
      ${cards}</svg>`;
    tok = P.map((p, i) => { const t = el('div.tok' + (i ? '' : '.me'), { c: p.color, aria: p.name }, img(p.art)); $('board').append(t); return t; });
    putAll(st.pos);
  }
  const OFF = [[[0, 0]], [[-9, 0], [9, 0]], [[-10, 4], [10, 4], [0, -8]], [[-10, -6], [10, -6], [-10, 8], [10, 8]]];
  function putAll(pos) {
    L.seats.forEach(i => { const at = Math.min(st.home, pos[i]), same = L.seats.filter(j => Math.min(st.home, pos[j]) === at), o = OFF[same.length - 1][same.indexOf(i)], [x, y] = spot(at); tok[i].style.left = (x + o[0]) / 3.6 + '%'; tok[i].style.top = (y + o[1]) / 5 + '%'; });
    document.querySelectorAll('.trapm').forEach(e => e.remove());
    st.traps.forEach(t => { const [x, y] = spot(t.at), e = el('div.trapm', null, img('1faa4')); e.style.left = (x + 13) / 3.6 + '%'; e.style.top = (y + 14) / 5 + '%'; $('board').append(e); });
  }
  const flash = (i, cls) => { tok[i].classList.remove(cls); void tok[i].offsetWidth; tok[i].classList.add(cls); };
  async function walk(from, to) { // everyone hops along the road at once
    const now = from.slice(); let left = true;
    while (left) { left = false; L.seats.forEach(i => { if (now[i] < Math.min(to[i], st.home)) { now[i]++; left = true; flash(i, 'hop'); } }); if (left) { putAll(now); beep(330 + Math.random() * 60, .04); await wait(230); } }
  }

  // ---------- the players along the top and the panel below ----------
  function drawPlayers(pos) {
    const at = pos || st.pos;
    set($('players'), P.map((p, i) => el('div.pl', { c: p.color }, img(p.art), el('div', null, el('b', null, p.name), el('i', null, st.round ? `${Math.max(0, st.home - at[i])} left` : 'Ready'),
      el('div.bag', null, i ? st.hands[i].map(() => el('span', { aria: 'an item' })) : st.hands[i].map(id => img(L.ITEMS[id].art)), st.shield[i] ? img('1fa9e') : null)))));
  }
  const say = (art, title, text, ...more) => set($('panel'), el('div.say', null, art ? img(art) : null, el('div', null, el('b', null, title), text ? el('p', null, text) : null)), ...more);
  const cover = (...kids) => { $('cover').classList.remove('hidden'); $('cover').style.animation = 'none'; void $('cover').offsetWidth; $('cover').style.animation = ''; return set($('cover'), ...kids); };
  const uncover = () => { $('cover').classList.add('hidden'); set($('cover')); };
  const itemCard = (id, props) => el('button.item' + (L.ITEMS[id].attack ? '.atk' : ''), props, img(L.ITEMS[id].art), el('div', null, el('b', null, L.ITEMS[id].name), el('span', null, L.ITEMS[id].text)));
  const whoBtn = (i, done) => el('button.who', { c: P[i].color, onclick: () => done(i) }, img(P[i].art), P[i].name);

  // ---------- one round on the board ----------
  async function choosePlay() {
    const bot = () => L.botPlay(st, 0, rnd);
    for (;;) {
      const v = await ask(done => {
        const roll = el('button.btn', { onclick: () => done('roll') }, st.hands[0].length ? 'Roll without an item' : 'Roll');
        if (!st.hands[0].length) say(P[0].art, `Round ${st.round}`, st.round === 1 ? 'Closing time. First one into bed wins.' : 'No items in your pockets. Just roll.', roll);
        else set($('panel'), el('div.items', null, st.hands[0].map(id => itemCard(id, { onclick: () => done(id), disabled: !L.playable(st, 0, id) }))), roll);
      }, () => { const b = bot(); return b || 'roll'; });
      if (v === 'roll') return null; if (typeof v === 'object') return v;
      const back = done => el('button.btn.alt', { onclick: () => done(null) }, 'Back');
      if (v === 'custom') { const n = await ask(done => set($('panel'), el('div.hint', null, 'Pick your number'), el('div.nums', null, [1, 2, 3, 4, 5, 6].map(k => el('button.btn', { onclick: () => done(k) }, String(k)))), back(done)), () => 6); if (n) return { id: v, n }; continue; }
      const a = L.aims(st, 0, v); if (!a.length) return { id: v };
      const t = await ask(done => set($('panel'), el('div.hint', null, v === 'treb' ? 'Whose space do you aim at?' : `Who gets the ${L.ITEMS[v].name}?`), el('div.row', null, a.map(i => whoBtn(i, done)), back(done))), () => a[0]); if (t !== null) return { id: v, target: t };
    }
  }
  function describe(e) {
    const it = L.ITEMS[e.id], w = e.who, t = e.target, list = a => a.map((i, k) => k || i ? whom(i) : 'You').join(' and ');
    if (e.out === 'on') return it.text; if (e.out === 'set') return does(w, 'leave a trap behind', 'leaves a trap behind');
    if (e.out === 'miss') return e.id === 'treb' ? 'The boulder hits nobody' : 'Too late, nobody is in reach'; if (e.out === 'spared') return `${t ? P[t].name + ' has' : 'You have'} already been hit this round`;
    if (e.out === 'blocked') return `${t ? P[t].name + "'s" : 'Your'} Mirror Shield stops it`;
    if (e.id === 'treb') return (e.bounced.length ? 'A Mirror Shield bounces it! ' : '') + (e.down.length ? list(e.down) + (e.down.length > 1 || !e.down[0] ? ' go' : ' goes') + ' back 3' : '');
    const v = e.victim, pre = e.out === 'bounced' ? 'Mirror Shield! It bounces back. ' : '';
    if (e.id === 'pick') return pre + (e.got ? `${does(v, 'lose', 'loses')} ${v && w ? 'an item' : 'the ' + L.ITEMS[e.got].name}` : `${v ? P[v].name + "'s" : 'Your'} pockets are empty`);
    if (e.id === 'swamp') return pre + `${v ? P[v].name + "'s" : 'Your'} next roll is halved`; if (e.id === 'jdice') return pre + `${does(v, 'roll', 'rolls')} a dice of 1, 1, 1, 2, 2, 6`;
    if (e.id === 'siren') return pre + `${does(v, 'are', 'is')} pulled back 4`; return `${does(w, 'swap', 'swaps')} places with ${whom(v)}`;
  }
  async function itemsPhase() {
    const plays = [await choosePlay(), 1, 2, 3].map((p, i) => i ? L.botPlay(st, i, rnd) : p), before = st.pos.slice(), r = L.playItems(st, plays, rnd);
    if (!r.events.length) return r.fx;
    set($('panel'), el('div.hint', null, 'Items are in'), el('div.rolls', null, P.map((p, i) => el('div.rl', null, img(p.art), el('div.ds', null, plays[i] ? img(L.ITEMS[plays[i].id].art, 'ic') : ''), el('small', null, plays[i] ? L.ITEMS[plays[i].id].name : 'Nothing')))));
    beep(500, .12); await wait(1900); let last = before;
    for (const e of r.events) {
      say(L.ITEMS[e.id].art, `${does(e.who, 'use', 'uses')} ${L.ITEMS[e.id].name}` + (e.target !== undefined ? ` on ${whom(e.target)}` : ''), describe(e));
      const hurt = L.seats.filter(i => e.pos[i] < last[i]); putAll(e.pos); drawPlayers(e.pos); hurt.forEach(i => flash(i, 'hurt')); if (e.victim !== undefined) flash(e.victim, 'hurt'); beep(L.ITEMS[e.id].attack ? 200 : 620, .2, L.ITEMS[e.id].attack ? 'sawtooth' : 'triangle', .08); last = e.pos;
      await wait(L.ITEMS[e.id].attack ? 2300 : 1200);
    }
    return r.fx;
  }
  async function rollPhase(fx) {
    const rolls = L.seats.map(i => L.roll(fx[i], rnd)), cells = P.map(p => el('div.rl', null, img(p.art), el('div.ds'), el('span', null, ''), el('small', null, '')));
    set($('panel'), el('div.rolls', null, cells));
    for (let k = 0; k < 7; k++) { rolls.forEach((r, i) => set(cells[i].children[1], r.dice.map(() => K.die(1 + Math.floor(Math.random() * 6))))); beep(200 + k * 15, .03); await wait(85); }
    rolls.forEach((r, i) => { set(cells[i].children[1], r.dice.length ? r.dice.map(d => K.die(d)) : img(L.ITEMS[fx[i].power].art, 'ic')); cells[i].children[2].textContent = r.total; cells[i].children[3].textContent = [r.tries ? `best of ${r.tries.join(', ')}` : '', fx[i].power === 'rage' ? '+3' : '', fx[i].swamp ? 'halved' : '', fx[i].jdice && r.dice.length ? "Jester's" : ''].filter(Boolean).join(' '); });
    beep(560, .12); await wait(1100);
    const from = st.pos.slice(), m = L.move(st, rolls); await walk(from, m.went); 
    for (const s of m.sprung) { say('1faa4', 'Snap!', `${s.who.map((i, k) => i ? P[i].name : k ? 'you' : 'You').join(' and ')} ${s.who.length > 1 || !s.who[0] ? 'go' : 'goes'} back 3`); s.who.forEach(i => flash(i, 'hurt')); beep(120, .3, 'square'); await wait(700); putAll(st.pos); await wait(1300); }
    putAll(st.pos); drawPlayers();
  }
  const suitAt = i => st.suits[st.pos[i]] || 'H'; // back at the tavern counts as Hearts
  async function handPhase(fx) {
    const s = L.seats.map(suitAt);
    for (const i of L.seats) if (fx[i].power === 'sleeve') {
      s[i] = i ? L.pick(rnd, L.SUITS) : await ask(done => set($('panel'), el('div.hint', null, `You landed on ${L.SUIT[s[0]].name}. What is up your sleeve?`), el('div.row', null, L.SUITS.map(x => el('button.btn', { onclick: () => done(x), aria: L.SUIT[x].name, style: 'font-size:28px;background:var(--paper);color:' + ('DH'.includes(x) ? 'var(--red)' : 'var(--black)') }, L.SUIT[x].mark)))), () => L.pick(rnd, L.SUITS));
    }
    const h = L.readHand(s, rnd), two = h.buddies, line = h.mode === 'loner' ? `${does(h.loner, 'are', 'is')} on ${h.loner ? 'their' : 'your'} own against three` : h.mode === 'teams' ? 'Two against two' : h.jackpot ? 'Jackpot! Everyone gets an item' : two ? `${two[0] ? P[two[0]].name : 'You'} and ${P[two[1]].name} are drinking buddies` : 'Last place picks the game';
    set($('panel'), el('div.say', null, el('div', { style: 'text-align:center' }, el('b', null, h.name), el('p', null, line))), el('div.hand4', null, P.map((p, i) => el('div.rl', null, el('div.card' + ('DH'.includes(s[i]) ? '.r' : '') + '.new', { style: 'width:36px;font-size:23px' }, L.SUIT[s[i]].mark), img(p.art)))));
    beep(660, .15); await wait(2700);
    let game = null;
    if (h.suit) game = L.nextGame(st, h.suit, rnd);
    else { const who = L.lastPlace(st, rnd), list = L.SUITS.map(x => L.nextGame(st, x, rnd)); game = who ? L.pick(rnd, list) : await ask(done => { cover(el('div.mid', null, el('h2', null, 'You are last, so you pick'), el('div.prizes', null, list.map(g => el('button.item', { onclick: () => done(g) }, img(L.GAMES[g].art), el('div', null, el('b', null, L.GAMES[g].name), el('span', null, L.GAMES[g].rule))))))); }, () => L.pick(rnd, list)); if (who) { say(P[who].art, `${P[who].name} picks`, L.GAMES[game].name); await wait(1500); } st.last = game; }
    return { h, game };
  }
  const faces = (list, cls) => el('div' + (cls || ''), null, list.map(i => { const m = img(P[i].art); m.style.background = P[i].color; return m; }));
  async function gamePhase(h, game) {
    const g = L.GAMES[game], solo = h.buddies ? [faces(h.buddies, '.bud'), ...L.seats.filter(i => !h.buddies.includes(i)).map(i => faces([i]))] : L.seats.map(i => faces([i]));
    const sides = h.mode === 'loner' ? [faces([h.loner]), 'vs', faces(L.seats.filter(i => i !== h.loner))] : h.mode === 'teams' ? [faces(h.teams[0]), 'vs', faces(h.teams[1])] : solo;
    const aim = h.mode === 'loner' ? `${does(h.loner, 'have', 'has')} to beat the middle score of the three` : h.mode === 'teams' ? (g.how === 'best' ? 'The best hand wins it for the team' : 'Team scores are added together') : h.buddies ? 'Everyone for themselves. If one buddy wins, both get a prize' : 'Everyone for themselves';
    await ask(done => cover(el('div.mid', null, el('span.tag' + ('DH'.includes(g.suit) ? '.r' : ''), null, `${L.SUIT[g.suit].mark} ${L.SUIT[g.suit].kind}`), img(g.art, 'hero'), el('h2', null, g.name), el('p', null, g.rule), el('div.vs', null, sides), el('p.hint', null, aim)), el('button.btn', { onclick: () => done(1) }, 'Play')), () => 1);
    const box = cover(), r = await G[game](box, P, rnd), j = L.judge(h, r.scores, g.how);
    await results(h, r, j); return j;
  }
  async function results(h, r, j) {
    const order = L.seats.slice().sort((a, b) => r.scores[b] - r.scores[a]), won = j.win.includes(0), bud = !won && j.buddy.includes(0);
    const head = j.win.length === 4 ? 'A tie! Everyone wins' : h.mode === 'solo' ? (j.win.length === 1 ? `${does(j.win[0], 'win', 'wins')}!` : 'A tie!') : h.mode === 'loner' ? (j.win.length === 1 ? `${does(h.loner, 'beat', 'beats')} all three!` : 'The three win') : won ? 'Your team wins!' : 'Their team wins'; K.tune(won || bud);
    const gets = [];
    const row = i => el('div' + (j.win.includes(i) ? '.win' : j.buddy.includes(i) ? '.bud' : ''), null, img(P[i].art), el('span', null, P[i].name, el('small', null, gets[i] || (j.win.includes(i) ? 'Wins an item' : j.buddy.includes(i) ? (h.jackpot ? 'Jackpot item' : 'Shares the prize') : ''))), el('span', null, r.show[i]));
    const draw = btn => cover(el('div.mid', null, el('h2', null, head), el('div.rank', null, order.map(row))), btn);
    const prizes = L.seats.map(() => []); L.seats.forEach(i => { if (j.buddy.includes(i)) prizes[i].push(L.pick(rnd, L.ITEM_IDS)); if (i && j.win.includes(i)) prizes[i].push(L.botChoose(rnd, [0, 1, 2].map(() => L.pick(rnd, L.ITEM_IDS)))); });
    if (won) { await ask(done => draw(el('button.btn', { onclick: () => done(1) }, 'Pick your prize')), () => 1); const three = L.shuffle(rnd, L.ITEM_IDS.slice()).slice(0, 3); prizes[0].push(await ask(done => cover(el('div.mid', null, el('h2', null, 'Pick one'), el('div.prizes', null, three.map(id => itemCard(id, { onclick: () => done(id) }))))), () => L.botChoose(rnd, three))); }
    for (const i of L.seats) for (const id of prizes[i]) { if (await take(i, id)) gets[i] = (gets[i] ? gets[i] + ' and ' : 'Gets ') + (i ? 'an item' : L.ITEMS[id].name); else gets[i] = gets[i] || 'Pockets full'; }
    drawPlayers(); await ask(done => draw(el('button.btn', { onclick: () => done(1) }, 'Back to the road')), () => 1); uncover();
  }
  // puts an item in a player's pockets. Full: you choose what to drop, computers drop the weakest
  async function take(i, id) {
    if (L.give(st, i, id)) return true;
    const all = st.hands[i].concat(id), drop = i ? all.slice().sort((a, b) => L.WORTH[a] - L.WORTH[b])[0] : await ask(done => cover(el('div.mid', null, el('h2', null, 'Your pockets are full'), el('p', null, `You got ${L.ITEMS[id].name}. Tap the one to drop`), el('div.prizes', null, all.map(x => itemCard(x, { onclick: () => done(x) }))))), () => all[0]);
    all.splice(all.lastIndexOf(drop), 1); st.hands[i] = all; return all.includes(id);
  }
  async function pityPhase() { const i = L.lastPlace(st, rnd), id = L.pick(rnd, L.ATTACKS); if (st.hands[i].length >= T.hold) return; L.give(st, i, id); drawPlayers(); say(i ? P[i].art : L.ITEMS[id].art, i ? `${P[i].name} is last` : 'You are last', i ? 'and finds something nasty in the ditch' : `You find ${L.ITEMS[id].name} in the ditch. ${L.ITEMS[id].text}`); beep(300, .2); await wait(i ? 1700 : 2500); }

  // ---------- a match ----------
  function seatPlayers(mine) { const rest = L.shuffle(rnd, L.CHARS.filter(c => c.id !== mine.id)).slice(0, 3); P = [mine, ...rest].map((c, i) => ({ id: c.id, art: c.art, name: i ? c.name.replace('Giant ', '').replace('Dark ', '') : 'You', color: COLORS[i] })); if (P.slice(1).some(p => p.name === 'You')) throw new Error('names'); }
  async function match(mine) {
    seatPlayers(mine); st = L.newMatch(rnd); uncover(); drawPlayers(); drawBoard();
    for (;;) {
      st.round++; drawPlayers(); const fx = await itemsPhase(); await rollPhase(fx);
      const w = L.winners(st); if (w.length) return finish(w, mine);
      const { h, game } = await handPhase(fx); await gamePhase(h, game); await pityPhase();
    }
  }
  async function finish(w, mine) {
    say('1f4a4', 'Bed!', w.length > 1 ? 'A dead heat. They roll for the pillow' : `${does(w[0], 'fall', 'falls')} face first into the pillow`); await wait(2000);
    while (w.length > 1) { const r = w.map(() => 1 + L.int(rnd, 6)), top = Math.max(...r); set($('panel'), el('div.rolls', null, w.map((i, k) => el('div.rl', null, img(P[i].art), el('div.ds', null, K.die(r[k])), String(r[k]))))); beep(500, .1); await wait(1700); w = w.filter((_, k) => r[k] === top); }
    let wins = 0; try { wins = Number(localStorage.getItem('stumble_wins')) || 0; if (!w[0]) localStorage.setItem('stumble_wins', ++wins); } catch (e) { /* no storage */ }
    K.tune(!w[0]); window.STUMBLE_DONE = (window.STUMBLE_DONE || 0) + 1; window.STUMBLE_ROUNDS = st.round; const order = [w[0], ...L.standing(st).filter(i => i !== w[0])];
    const again = await ask(done => cover(el('div.mid', null, img(P[w[0]].art, 'hero'), el('h2', null, w[0] ? `${P[w[0]].name} is home first` : 'You made it to bed!'), el('p', null, `${st.round} rounds. ` + (wins ? `You have won ${wins} on this device.` : 'You will get them tomorrow night.')), el('div.rank', null, order.map((i, k) => el('div' + (k ? '' : '.win'), null, img(P[i].art), el('span', null, P[i].name), el('span', null, st.pos[i] >= st.home ? 'In bed' : `${st.home - st.pos[i]} to go`))))), el('button.btn', { onclick: () => done('same') }, 'Go again'), el('button.btn.alt', { onclick: () => done('pick') }, 'Change character')), () => 'stop');
    if (again === 'same') return match(mine); if (again === 'pick') return start();
  }
  async function start() {
    const c = await ask(done => {
      const go = el('button.btn', { disabled: !me, onclick: () => done(me) }, me ? `Go as ${me.name}` : 'Pick a character'), grid = el('div.pickgrid', null, L.CHARS.map(x => el('button.ch' + (me === x ? '.on' : ''), { onclick: e => { me = x; grid.querySelectorAll('.on').forEach(y => y.classList.remove('on')); e.currentTarget.classList.add('on'); go.disabled = false; go.textContent = `Go as ${x.name}`; beep(440, .06); } }, img(x.art), x.name)));
      cover(el('h1', null, 'Motley Stumble'), el('p', null, 'The tavern is closing. Roll, play dirty, win mini games, and be first home to bed.'), grid, go);
    }, () => L.pick(rnd, L.CHARS));
    return match(c);
  }

  $('sound').onclick = e => { K.soundOn = !K.soundOn; e.currentTarget.setAttribute('aria-pressed', K.soundOn); };
  $('speed').onclick = e => { K.speed = K.speed === 1 ? 2 : 1; e.currentTarget.textContent = K.speed + 'x'; };
  if (window.STUMBLE_ALONE) $('backLink').style.visibility = 'hidden';
  [...L.CHARS, ...Object.values(L.ITEMS), ...Object.values(L.GAMES)].forEach(x => { new Image().src = K.art(x.art); });
  const one = K.q.get('game');
  if (G[one]) { seatPlayers(L.CHARS[4]); st = L.newMatch(rnd); drawPlayers(); drawBoard(); (async () => { const j = await gamePhase(L.readHand(['H', 'H', 'S', 'D'], rnd), one); window.STUMBLE_DONE = 1; window.STUMBLE_LAST = j; say(null, 'Done', '', el('button.btn', { onclick: () => location.reload() }, 'Again')); })(); }
  else start();
})();
