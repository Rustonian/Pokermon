// Motley Doodle: the flow of a match and the paper screens (the bucket, drawing, guessing, the reveal). The rules are in
// logic.js, the words in words.js, and the board with everything that moves on it is in table.js (TB).
// One to four people share this device and pass it round; computer players fill the other seats. They draw from the ready
// made list in doodles.js, and they guess by luck, because they cannot see a drawing.
(function () {
  const L = window.MOTLEY_DOODLE, W = window.DOODLE_WORDS, ART = window.DOODLE_ART_LIST, K = window.DOODLE_KIT, { el, img, wait, ask, set, beep } = K, T = L.TUNE;
  const $ = id => document.getElementById(id), COLORS = ['#ffc93c', '#35d0c0', '#ff7a6b', '#b79cff'];
  const seed = Number(K.q.get('seed')) || (Date.now() ^ Math.floor(Math.random() * 1e9)), rnd = L.seeded(seed);
  // P: the players. people: how many of them are people, always the first seats. viewer: whose items may be shown
  let st, P, TB, people = 1, busy = null, viewer = null, dice = null, bucket = [], ready = [];
  const you = i => people === 1 && i === 0, does = (i, a, b) => you(i) ? `You ${a}` : `${P[i].name} ${b}`, whom = i => you(i) ? 'you' : P[i].name, whose = i => you(i) ? 'Your' : P[i].name + (/s$/.test(P[i].name) ? "'" : "'s"), they = i => you(i) ? 'you' : 'they';
  const look = c => { const e = img(c.art); e.src = 'art/' + c.art + '.webp'; return e; };
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('doodle_' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('doodle_' + k, JSON.stringify(v)); } catch (e) { /* no storage */ } } };

  // ---------- the players along the top in turn order, and the panel below ----------
  function drawPlayers(on = busy) {
    busy = on; const v = people === 1 ? 0 : viewer;
    set($('players'), st.order.map(i => { const p = P[i]; return el('div.pl' + (on === i ? '.on' : ''), { c: p.color }, dice ? el('em', { aria: `${dice[i]} dice` }, String(dice[i])) : null, img(p.art), el('b', null, p.name), el('i', null, st.pos[i] >= st.home ? 'In bed' : st.skip[i] ? 'Out cold' : `${st.home - st.pos[i]} to go`),
      el('div.bag', null, st.hands[i].map(id => i === v ? img(L.ITEMS[id].art) : el('span', { aria: 'an item' })), st.shield[i] ? img('1fa9e') : null)); }));
    $('note').textContent = st.turn ? `Turn ${st.turn}. Turn order runs left to right` : '';
  }
  const say = (art, title, text, ...more) => set($('panel'), el('div.say', null, art ? (typeof art === 'string' ? img(art) : art) : null, el('div', null, el('b', null, title), text ? el('p', null, text) : null)), ...more);
  const cover = (...kids) => { const c = $('cover'); document.body.dataset.cover = '1'; c.className = 'cover'; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; return set(c, ...kids); };
  const uncover = () => { $('cover').className = 'cover hidden'; set($('cover')); document.body.dataset.cover = ''; free(); TB.view('board'); };
  const free = () => { if ($('cover').classList.contains('hidden')) K.free($('players').getBoundingClientRect().bottom, $('tray').getBoundingClientRect().top); };
  const itemCard = (id, props) => el('button.item' + (L.ITEMS[id].attack ? '.atk' : ''), props, img(L.ITEMS[id].art), el('div', null, el('b', null, L.ITEMS[id].name), el('span', null, L.ITEMS[id].text)));
  const whoBtn = (i, done) => el('button.who', { c: P[i].color, onclick: () => done(i) }, img(P[i].art), P[i].name);
  const go = (text = 'Continue') => ask(done => $('panel').append(el('button.btn', { onclick: () => done(1) }, text)), () => 1);
  // hold to shake the cup, let go to throw
  const rollBtn = (text = 'Roll') => ask(done => $('panel').append(el('button.btn', { onpointerdown: () => { if (!K.AUTO) TB.shakeCup(); }, onpointerleave: () => TB.hideCup(), onclick: () => done(1) }, text)), () => 1);
  const spaceName = n => { if (n >= st.home) return 'Bed'; const l = L.LINKS.find(x => x.from === n); return l ? { ladder: 'Ladder', woods: 'Woods', cart: 'Cart', mud: 'Mud', rock: 'Rock', goose: 'Goose' }[l.kind] : L.SHOPS[n] ? 'Shop' : `Space ${n}`; };
  // more than one person: nobody sees the next screen until the right one has the phone
  let holder = 0;
  async function pass(i, why) { viewer = i; if (people === 1 || holder === i) return; holder = i; await ask(done => cover(el('div.mid', null, look(P[i]), el('h2', null, `Pass to ${P[i].name}`), el('p', null, why)), el('button.btn', { onclick: () => done(1) }, `I'm ${P[i].name}`)), () => 1); }

  // ---------- the bucket ----------
  const BUCKET = () => { const b = el('div.bucket'); b.innerHTML = `<svg viewBox="0 0 300 300" aria-hidden="true"><defs><linearGradient id="wd" x1="0" x2="1"><stop offset="0" stop-color="#5d3318"/><stop offset=".3" stop-color="#a8683a"/><stop offset=".62" stop-color="#8b5229"/><stop offset="1" stop-color="#4a2712"/></linearGradient><linearGradient id="mt" x1="0" x2="1"><stop offset="0" stop-color="#55575f"/><stop offset=".3" stop-color="#d5d7de"/><stop offset=".6" stop-color="#8f929c"/><stop offset="1" stop-color="#3e4047"/></linearGradient></defs>
    <ellipse cx="150" cy="284" rx="104" ry="12" fill="#0006"/><path d="M40 112C34 10 266 10 260 112" fill="none" stroke="url(#mt)" stroke-width="8"/><ellipse cx="150" cy="116" rx="116" ry="30" fill="#2b150a"/><g class="slips">${[[70, 104, -24], [112, 92, 12], [154, 84, -9], [198, 94, 20], [232, 108, -14], [92, 118, 34], [134, 112, -30], [176, 114, 16], [212, 122, -34], [152, 124, 4]].map(([x, y, a], i) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M-27 -15L25 -19L28 14L-24 18Z" fill="${i % 2 ? '#fffaf0' : '#f1e2c2'}" stroke="#b79a68" stroke-width="1.6"/><path d="M-26 2L27 -2" stroke="#cdb48a" stroke-width="2"/><path d="M-26 2L27 -2L28 14L-24 18Z" fill="#0000000d"/></g>`).join('')}</g>
    <path d="M34 116C34 156 266 156 266 116L240 268C236 290 64 290 60 268Z" fill="url(#wd)"/><g stroke="#3b1e0d" stroke-width="3" fill="none"><path d="M76 139L92 281"/><path d="M118 145L126 285"/><path d="M160 146L158 285"/><path d="M202 143L194 284"/><path d="M240 133L222 278"/></g><path d="M40 152C62 184 238 184 260 152L257 172C234 204 66 204 43 172Z" fill="url(#mt)"/><path d="M54 232C80 260 220 260 246 232L243 250C218 278 82 278 57 250Z" fill="url(#mt)"/><path d="M34 116C34 156 266 156 266 116" fill="none" stroke="#c98f58" stroke-width="7"/><circle cx="40" cy="114" r="9" fill="url(#mt)"/><circle cx="260" cy="114" r="9" fill="url(#mt)"/></svg>`; return b; };
  const nextClue = () => { if (!bucket.length) fill(); return bucket.pop(); };
  // people never get a clue the computer players may still draw this match
  function fill() { const seen = store.get('seen', []), old = k => seen.includes(k) ? 0 : 1; bucket = L.shuffle(rnd, W.CLUES.map((_, k) => k).filter(k => !ready.includes(k))).sort((a, b) => old(a) - old(b)); }
  const remember = k => store.set('seen', store.get('seen', []).filter(x => x !== k).concat(k).slice(-90));
  async function pull(i) {
    let k = nextClue(), swaps = 1;
    const reach = async () => { const slip = el('div.slip'), b = BUCKET(); await ask(done => { const btn = el('button.dig', { aria: 'Pull a clue from the bucket', onclick: () => done(1) }, b); cover(el('div.mid', null, el('h2', null, swaps ? `Turn ${st.turn}. ${people > 1 ? P[i].name + ', reach' : 'Reach'} in` : 'One more go'), btn, el('p.hint', null, 'Tap the bucket to pull out a clue'))); }, () => 1); b.append(slip); b.classList.add('go'); beep(300, .12); await wait(620); };
    for (;;) {
      await reach(); beep(660, .15);
      const v = await ask(done => cover(el('div.mid', null, el('p.hint', null, 'Your clue'), el('div.clue', null, W.CLUES[k][0]), el('p', null, 'Draw it so the others can guess. No letters or numbers.'), el('p.hint', null, `You get ${T.drawSecs} seconds. The clock starts when you touch the paper.`)), el('div.row', null, swaps ? el('button.btn.alt', { onclick: () => done('swap') }, 'Swap it (1)') : null, el('button.btn', { onclick: () => done('draw') }, 'Get drawing'))), () => rnd() < .2 && swaps ? 'swap' : 'draw');
      if (v === 'draw') return remember(k), k; swaps--; k = nextClue();
    }
  }

  // ---------- drawing ----------
  const clock = () => { const f = el('i'), b = el('div.clock', null, f, el('b', null, '')); b.show = (left, of) => { f.style.transform = `scaleX(${Math.max(0, left / of)})`; b.lastChild.textContent = Math.ceil(Math.max(0, left)); b.classList.toggle('low', left < 4); }; return b; };
  async function draw(i, k) {
    if (K.AUTO) { const n = W.CLUES[k][0]; return ART.D[n] ? K.fromArt(n, rnd) : K.fromArt(L.pick(rnd, ART.names), rnd); }
    return new Promise(finish => {
      const strokes = [], sheet = K.sheet([], '.live'), cv = sheet.cv, bar = clock(), note = el('p.hint', null, 'Touch the paper to start the clock'); let t0 = 0, cur = null, over = false, tick = 9; bar.show(T.drawSecs, T.drawSecs);
      const end = async () => { if (over) return; over = true; cur = null; sheet.classList.remove('live'); note.textContent = 'Pens down!'; clear.disabled = done.disabled = true; beep(392, .4); await new Promise(r => setTimeout(r, 900)); finish(strokes); };
      const run = () => { if (over || !cv.isConnected) return; const left = T.drawSecs - (performance.now() - t0) / 1000; bar.show(left, T.drawSecs); if (left < tick && left < 3) { tick = Math.floor(left); beep(880, .06); } else if (left < tick) tick = Math.floor(left); if (left <= 0) return end(); requestAnimationFrame(run); };
      const at = e => { const r = cv.getBoundingClientRect(), c = v => Math.round(Math.max(0, Math.min(1000, v * 1000))); return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]; };
      const clear = el('button.btn.alt', { onclick: () => { strokes.length = 0; K.ink(cv, strokes); } }, 'Start over'), done = el('button.btn', { onclick: () => { if (strokes.length) end(); } }, 'Done');
      cv.onpointerdown = e => { if (over || cur) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* not a real pointer */ } if (!t0) { t0 = performance.now(); note.textContent = 'Go!'; beep(660, .12); run(); } cur = at(e); cur.id = e.pointerId; strokes.push(cur); K.ink(cv, strokes); };
      cv.onpointermove = e => { if (!cur || e.pointerId !== cur.id) return; for (const q of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) { const [x, y] = at(q), n = cur.length; if (Math.hypot(x - cur[n - 2], y - cur[n - 1]) > 5) cur.push(x, y); } K.ink(cv, strokes); };
      cv.onpointerup = cv.onpointercancel = e => { if (cur && e.pointerId === cur.id) cur = null; };
      cover(el('div.word', null, W.CLUES[k][0]), bar, el('div.paper', null, sheet), note, el('div.row', null, clear, done));
    }).then(s => s.map(a => a.slice()));
  }

  // ---------- guessing ---------- one look: it opens on a tap, and the keyboard comes up with it
  async function guess(i, j, n, sheet) {
    const tries = []; let right = false;
    if (K.AUTO) { right = rnd() < .6; if (!right) tries.push(W.CLUES[L.int(rnd, W.CLUES.length)][0]); right = right && W.match(sheet.k, W.CLUES[sheet.k][0].toUpperCase() + 's'); return { right, tries }; }
    await new Promise(finish => {
      const pic = K.sheet(sheet.strokes, '.shut'), bar = clock(), box = el('input', { type: 'text', id: 'guess', placeholder: 'What is it?', autocomplete: 'off', enterKeyHint: 'go', maxLength: 40 }), said = el('div.said'), send = el('button.btn', { type: 'submit' }, 'Guess'), form = el('form.gform', null, box, send), note = el('p.hint', null, `Tap to unfold it. You get one look, ${T.lookSecs} seconds`);
      box.setAttribute('autocapitalize', 'off'); box.disabled = send.disabled = true; bar.show(T.lookSecs, T.lookSecs); let state = 'shut', t0 = 0;
      const end = async text => { if (state === 'over') return; state = 'over'; box.disabled = send.disabled = true; pic.classList.add('shut'); note.textContent = text; box.blur(); K.tune(right); await new Promise(r => setTimeout(r, right ? 900 : 1100)); finish(); };
      const check = () => { const t = box.value.trim(); if (!t || state === 'over') return; if (W.match(sheet.k, t)) { right = true; pic.classList.add('yes'); end('Got it!'); return; } tries.push(t); box.value = ''; beep(180, .15, 'sawtooth', .06); set(said, tries.slice(-3).map(x => el('s', null, x))); form.classList.remove('no'); void form.offsetWidth; form.classList.add('no'); };
      const run = () => { if (state === 'over' || !box.isConnected) return; const t = (performance.now() - t0) / 1000; if (state === 'open') { bar.show(T.lookSecs - t, T.lookSecs); if (t >= T.lookSecs) { state = 'late'; pic.classList.add('shut'); note.textContent = 'Folded up. Finish typing!'; beep(392, .2); } } else { bar.show(T.lookSecs + T.typeSecs - t, T.typeSecs); if (t >= T.lookSecs + T.typeSecs) { check(); if (!right) end('Time!'); return; } } requestAnimationFrame(run); };
      pic.onclick = () => { if (state !== 'shut') return; state = 'open'; pic.classList.remove('shut'); box.disabled = send.disabled = false; box.focus(); note.textContent = 'Guess as often as you like. Spelling does not matter'; beep(520, .1); t0 = performance.now(); run(); };
      form.onsubmit = e => { e.preventDefault(); check(); };
      const c = cover(el('div.ghead', null, look(P[j]), el('b', null, `${whose(j)} doodle`), el('span', null, `${n} of 3`)), bar, el('div.paper', null, pic), form, said, note); c.classList.add('typing');
    });
    return { right, tries };
  }

  // ---------- one turn of doodles. Returns sheets: [{ k, strokes }] by player, and right / tries [guesser][drawer] ----------
  async function doodles() {
    const sheets = [], out = L.seats.map(() => []), plays = [];
    for (const i of L.seats) if (i >= people) { if (!ready.length) stock(); const k = ready.pop(); remember(k); sheets[i] = { k, strokes: K.fromArt(W.CLUES[k][0], rnd) }; }
    for (let i = 0; i < people; i++) { await pass(i, 'Time to draw. No peeking, everyone else.'); const k = await pull(i); sheets[i] = { k, strokes: await draw(i, k) }; }
    // whoever drew last already has the phone, so they guess first
    for (let i = people - 1; i >= 0; i--) { await pass(i, 'Three doodles to guess. You get one look at each.'); let n = 0; for (const j of L.seats) if (j !== i) out[i][j] = await guess(i, j, ++n, sheets[j]); uncover(); drawPlayers(null); TB.focus(i); plays[i] = await choosePlay(i); }
    viewer = null; holder = -1;
    for (let i = people; i < 4; i++) { for (const j of L.seats) if (j !== i) { const right = K.length(sheets[j].strokes) > .5 && rnd() < T.botGuess, tries = []; if (!right || rnd() < .4) tries.push(W.CLUES[L.int(rnd, W.CLUES.length)][0]); out[i][j] = { right, tries: tries.filter(t => !W.match(sheets[j].k, t)) }; } plays[i] = L.botPlay(st, i, rnd); }
    return { sheets, right: out.map(r => L.seats.map(j => !!(r[j] && r[j].right))), tries: out.map(r => L.seats.map(j => r[j] ? r[j].tries : [])), plays };
  }
  const stock = () => { const seen = store.get('seen', []), old = k => seen.includes(k) ? 0 : 1; ready = L.shuffle(rnd, ART.names.map(W.find)).sort((a, b) => old(a) - old(b)).slice(-10 * (4 - people)); };

  // ---------- the reveal: every doodle drawn again, who got it, and the dice piling up ----------
  async function reveal(r) {
    const count = [0, 0, 0, 0], pips = () => L.seats.map(i => el('div', { c: P[i].color }, img(P[i].art), el('b', null, String(count[i])), el('span', null, 'dice')));
    if (people > 1) await ask(done => cover(el('div.mid', null, el('h2', null, 'Everyone gather round'), el('p', null, 'All the doodles are in. Put the phone where you can all see it.')), el('button.btn', { onclick: () => done(1) }, 'Show them')), () => 1);
    for (const [n, j] of st.order.entries()) {
      const s = r.sheets[j], sheet = K.sheet([]), ans = el('div.clue.sm', null, '\u00a0'), tally = el('div.tally', null, pips()), rows = st.order.filter(i => i !== j).map(i => ({ i, e: el('div.gr', { c: P[i].color }, img(P[i].art), el('span', null, P[i].name, el('small', null, '\u00a0')), el('b', null, '')) }));
      const c = cover(el('div.ghead', null, look(P[j]), el('b', null, `${whose(j)} doodle`), el('span', null, `${n + 1} of 4`)), el('div.paper', null, sheet), ans, el('div.grs', null, rows.map(x => x.e)), tally, el('div.foot'));
      await K.replay(sheet.cv, s.strokes, 1.5); ans.textContent = W.CLUES[s.k][0]; ans.classList.add('in'); beep(600, .15); await wait(450);
      for (const { i, e } of rows) { const ok = r.right[i][j], t = r.tries[i][j]; e.classList.add(ok ? 'ok' : 'nope'); e.children[1].lastChild.textContent = ok ? (t.length ? `after ${t.slice(-2).join(', ')}` : 'first try') : t.length ? t.slice(-2).join(', ') : 'no idea'; e.lastChild.textContent = ok ? '+1' : '\u2013'; if (ok) { count[i]++; count[j]++; set(tally, pips()); } beep(ok ? 740 : 200, .12, ok ? 'triangle' : 'sawtooth', ok ? .12 : .05); await wait(420); }
      await ask(done => c.lastChild.append(el('button.btn', { onclick: () => done(1) }, n < 3 ? 'Next doodle' : 'To the board')), () => 1);
    }
    dice = L.earn(r.right); if (K.q.has('dice')) dice = dice.map(() => Number(K.q.get('dice'))); uncover();
  }

  // ---------- items: everyone picks in secret, all turn over at once, then they are acted out ----------
  async function choosePlay(i) {
    if (!st.hands[i].some(id => L.playable(st, i, id))) { if (people > 1) { say(null, 'No item to play', 'Pass it on'); await go('Done'); } return null; }
    for (;;) {
      const v = await ask(done => set($('panel'), el('div.hint', null, st.skip[i] ? 'You miss this move, but you can still play dirty' : 'Play an item? Nobody sees it until the dice are counted'), el('div.items' + (st.hands[i].length > 2 ? '.two' : ''), null, st.hands[i].map(id => itemCard(id, { onclick: () => done(id), disabled: !L.playable(st, i, id) }))), el('button.btn', { onclick: () => done('none') }, st.hands[i].length > 1 ? 'Save them' : 'Save it')), () => L.botPlay(st, i, rnd) || 'none');
      if (v === 'none') return null; if (typeof v === 'object') return v;
      const back = done => el('button.btn.alt', { onclick: () => done(null) }, 'Back');
      if (v === 'cut') { const list = []; const o = await ask(done => { const draw = () => set($('panel'), el('div.hint', null, `Tap them in the order you want. ${['First', 'Second', 'Third'][list.length]}?`), el('div.row', null, L.seats.map(j => { const b = whoBtn(j, () => { list.push(j); if (list.length === 3) done(list.concat(L.seats.filter(x => !list.includes(x)))); else { beep(440, .06); draw(); } }); if (list.includes(j)) { b.disabled = true; b.append(el('em', null, String(list.indexOf(j) + 1))); } return b; })), back(done)); draw(); }, () => null); if (o) return { id: v, order: o }; continue; }
      const a = L.aims(st, i, v); if (!a.length) return { id: v };
      const t = await ask(done => set($('panel'), el('div.hint', null, v === 'treb' ? 'Whose space do you aim at?' : `Who gets the ${L.ITEMS[v].name}?`), el('div.row', null, a.map(j => whoBtn(j, done))), back(done)), () => a[0]); if (t !== null) return { id: v, target: t };
    }
  }
  function describe(e) {
    const it = L.ITEMS[e.id], w = e.who, t = e.target, list = a => a.map((i, k) => k || !you(i) ? whom(i) : 'You').join(' and ');
    if (e.id === 'cut') return `New order: ${e.order.map(i => P[i].name).join(', ')}`; if (e.out === 'on') return it.text; if (e.out === 'set') return does(w, 'leave a trap behind', 'leaves a trap behind');
    if (e.out === 'miss') return e.id === 'treb' ? 'The boulder hits nobody' : e.id === 'trap' ? 'No room for it here' : 'Too late, nobody is in reach'; if (e.out === 'spared') return `${you(t) ? 'You have' : P[t].name + ' has'} already been hit this turn`;
    if (e.out === 'blocked') return `${whose(t)} Mirror Shield stops it`;
    if (e.id === 'treb') return (e.bounced.length ? 'A Mirror Shield bounces it! ' : '') + (e.down.length ? list(e.down) + (e.down.length > 1 || you(e.down[0]) ? ' go' : ' goes') + ` back ${T.trebBack}` : '');
    const v = e.victim, pre = e.out === 'bounced' ? 'Mirror Shield! It bounces back. ' : '';
    if (e.id === 'pick') return pre + (e.got ? `${does(v, 'lose', 'loses')} ${people === 1 && (you(v) || you(w)) ? 'the ' + L.ITEMS[e.got].name : 'an item'}` : `${whose(v)} pockets are empty`);
    if (e.id === 'swamp') return pre + `${whose(v)} whole roll is halved`; if (e.id === 'jdice') return pre + `${whose(v)} dice are nearly all ones`;
    if (e.id === 'siren') return pre + `${does(v, 'are', 'is')} pulled back ${T.sirenBack}`; return `${does(w, 'swap', 'swaps')} places with ${whom(v)}`;
  }
  async function itemsPhase(plays) {
    const before = st.pos.slice(), r = L.playItems(st, plays, rnd); if (!r.events.length) return r.fx;
    const cells = P.map(p => el('div.rl', null, img(p.art), el('div.ds', null, el('div.card.back')), el('small', null, '')));
    set($('panel'), el('div.word', null, 'Items, everyone!'), el('div.rolls', null, cells)); await wait(900);
    P.forEach((p, i) => { set(cells[i].children[1], plays[i] ? img(L.ITEMS[plays[i].id].art, 'ic') : el('span.no', null, '\u2013')); cells[i].children[2].textContent = plays[i] ? L.ITEMS[plays[i].id].name + (plays[i].target !== undefined ? ` on ${whom(plays[i].target)}` : '') : 'Nothing'; });
    $('panel').firstChild.remove(); beep(600, .2); await go(); let last = before;
    for (const e of r.events) {
      const atk = L.ITEMS[e.id].attack, title = `${does(e.who, 'use', 'uses')} ${L.ITEMS[e.id].name}` + (e.target !== undefined ? ` on ${whom(e.target)}` : ''); drawPlayers(e.who); TB.focus(e.target !== undefined ? e.target : e.who);
      say(L.ITEMS[e.id].art, title, atk ? '' : describe(e)); beep(atk ? 260 : 620, .15); await wait(atk ? 1100 : 1400); if (!atk) continue;
      say(L.ITEMS[e.id].art, title, describe(e)); if (e.id === 'trap') TB.traps(st.traps.map(t => t.at)); if (e.victim !== undefined) TB.focus(e.victim);
      const moved = L.seats.filter(i => e.pos[i] !== last[i]); beep(170, .3, 'sawtooth', .08); if (e.id === 'shape' && moved.length === 2) await TB.swap(moved[0], moved[1]); else { await Promise.all(moved.map(i => TB.fling(i, e.pos[i]))); if (e.victim !== undefined && !moved.length) await TB.shake(e.victim); } last = e.pos; await wait(1200);
    }
    drawPlayers(null); return r.fx;
  }

  // ---------- rolling and moving, one player at a time ----------
  const LINK = {
    ladder: ['A ladder!', i => `${does(i, 'climb', 'climbs')} up to the next street`, true], cart: ['A hay cart!', i => `${does(i, 'catch', 'catches')} a ride`, true], mud: ['Mud!', i => `${does(i, 'slip and slide', 'slips and slides')} back down`, false],
    rock: ['Watch the rock!', i => `${does(i, 'trip and roll', 'trips and rolls')} down the hill`, false], goose: ['An angry goose!', i => `${does(i, 'run', 'runs')} back the way ${they(i)} came`, false],
  };
  async function knock(i, b) { if (!b) return; say(P[b.who].art, `${does(i, 'land', 'lands')} on ${whom(b.who)}!`, `${does(b.who, 'are', 'is')} knocked back to the next free space`); await TB.fling(b.who, b.to); drawPlayers(); await wait(700); }
  async function takeLink(i, l) {
    if (l.kind !== 'woods') { const [title, text, up] = LINK[l.kind]; say(TB.badge(l.kind), title, text(i)); up ? K.tune(true) : beep(420, .5, 'sawtooth', .08, 110); await wait(700); const r = L.follow(st, i, l); await TB.follow(i, l); drawPlayers(); return knock(i, r.bumped); }
    const text = 'Roll 5 or 6: straight through. 3 or 4: through, but you miss your next move. 1 or 2: wolves. You stay here and miss your next move.';
    const yes = i >= people ? L.botWoods(st, i, rnd) : await ask(done => say(TB.badge('woods'), `Cut through the woods? ${l.to - l.from} spaces ahead`, text, el('div.row', null, el('button.btn.alt', { onclick: () => done(false) }, 'Stay on the road'), el('button.btn', { onclick: () => done(true) }, 'Into the woods'))), () => L.botWoods(st, i, rnd));
    if (!yes) { say(TB.badge('woods'), `${does(i, 'stay', 'stays')} on the road`, 'Not tonight'); return wait(1100); }
    const v = 1 + L.int(rnd, 6); say(TB.badge('woods'), `${does(i, 'head', 'heads')} into the woods`, 'A normal dice. 5 or 6 gets through, 1 or 2 is wolves'); if (i >= people) await wait(700); else await rollBtn('Roll for it'); await TB.throwDice([v], null, true); await wait(400);
    const r = L.follow(st, i, l, v);
    if (!r.moved) { say(TB.badge('woods'), 'Wolves!', `${does(i, 'get nowhere and miss', 'gets nowhere and misses')} a move`); TB.hideDice(); beep(200, .7, 'sawtooth', .07, 420); await TB.wolves(i); drawPlayers(); return wait(700); }
    say(TB.badge('woods'), v > 4 ? 'Straight through!' : 'Made it, just', v > 4 ? 'Not a scratch' : `${does(i, 'are worn out and miss', 'is worn out and misses')} a move`); if (v > 4) K.tune(true); TB.hideDice(); await TB.follow(i, l); await knock(i, r.bumped); if (v < 5) await TB.lie(i); drawPlayers(); await wait(700);
  }
  // puts an item in a player's pockets. Full: people choose what to let go, computers drop the weakest
  async function take(i, id) {
    if (L.give(st, i, id)) return;
    const drop = i >= people ? L.botDrop(st, i, id) : await ask(done => set($('panel'), el('div.hint', null, `Pockets full. ${L.ITEMS[id].name} is the new one. Tap the one to let go`), el('div.items.two', null, st.hands[i].concat(id).map(x => itemCard(x, { onclick: () => done(x) })))), () => L.botDrop(st, i, id));
    const kept = L.keep(st, i, id, drop); if (i >= people) { say(P[i].art, `${whose(i)} pockets are full`, kept ? 'Something gets dropped to make room' : 'It gets left behind'); await wait(1100); }
  }
  async function shop(i, suit) {
    const S = L.SUIT[suit];
    if (i >= people) { const id = L.botShop(suit, rnd); say(P[i].art, S.shop, `${P[i].name} takes ${L.ITEMS[id].name}`); beep(560, .1); await wait(1300); await take(i, id); return drawPlayers(); }
    const v = await ask(done => set($('panel'), el('div.shopt', { c: S.color }, el('b', null, S.shop), el('span', null, 'Take one, free')), el('div.items.two', null, S.sells.map(id => itemCard(id, { onclick: () => done(id) })))), () => L.botShop(suit, rnd));
    beep(760, .2); await take(i, v); drawPlayers();
  }
  // returns true as soon as somebody is home
  async function rollPhase(fx) {
    for (const i of st.order.slice()) {
      const f = fx[i], n = dice[i], man = i < people; TB.hideDice(); TB.focus(i); drawPlayers(i);
      const used = () => { dice[i] = 0; drawPlayers(); };
      if (st.skip[i]) { st.skip[i] = false; say('1f4a4', `${does(i, 'miss', 'misses')} this move`, n ? 'Those dice go to waste' : 'Back up next turn'); await wait(1400); await TB.wake(i); used(); continue; }
      if (!n && f.power !== 'auto' && f.power !== 'rage') { say(P[i].art, `No dice for ${whom(i)}`, 'Nothing guessed, and nobody guessed it. Better luck next turn'); await TB.shake(i); await wait(1300); continue; }
      const how = [f.power ? L.ITEMS[f.power].name : '', f.jdice && f.power !== 'auto' && f.power !== 'custom' ? "Jester's Dice" : '', f.swamp ? 'Swamp Ale' : ''].filter(Boolean).join(', '), title = you(i) ? 'Your roll' : `${whose(i)} roll`;
      if (f.power === 'custom') { const end = k => st.pos[i] + (f.swamp ? Math.ceil(k * n / 2) : k * n); f.n = man ? await ask(done => set($('panel'), el('div.hint', null, `Custom Dice. All ${n} of your dice will show the number you pick`), el('div.nums.three', null, [1, 2, 3].map(k => el('button.btn', { onclick: () => done(k) }, String(k), el('small', null, `${end(k) - st.pos[i]}: ${spaceName(end(k))}`))))), () => L.botCustom(st, i, n)) : L.botCustom(st, i, n); }
      const r = L.roll(f, rnd, n), c = r.dice.length, have = c ? `${c} dice` : 'No dice needed';
      say(c ? P[i].art : L.ITEMS[f.power].art, title, [have, how].filter(Boolean).join('. ')); if (!man) await wait(800); else if (!c) await go('Move'); else await rollBtn(c > 1 ? `Roll all ${c}` : 'Roll it');
      if (c) {
        const col = Array(c).fill(P[i].color); if (r.tries) { say(P[i].art, title, 'First roll'); await TB.throwDice(r.tries[0], col); await wait(900); say(P[i].art, title, `${L.sum(r.tries[0])}. And again...`); TB.hideDice(); await TB.throwDice(r.tries[1], col); await wait(500); }
        else { say(P[i].art, you(i) ? 'You roll' : `${P[i].name} rolls`, how); await TB.throwDice(r.dice, col); }
      }
      const why = [r.tries ? `Best of ${r.tries.map(L.sum).join(' and ')}` : '', f.swamp ? 'halved' : '', f.power === 'rage' ? `+${T.rage} rage` : ''].filter(Boolean).join(', '), to = Math.min(st.home, st.pos[i] + r.total), m = L.arrive(st, i, r.total);
      const land = m.home ? 'All the way to bed!' : m.link || (m.trap && L.LINKS.some(l => l.from === to)) ? 'Uh oh. A special space' : L.SHOPS[to] ? `To ${L.SUIT[L.SHOPS[to]].shop}` : `${st.home - to} from bed`;
      say(P[i].art, does(i, `move ${r.total}`, `moves ${r.total}`), why ? `${why}. ${land}` : land); beep(560, .12); used(); await wait(1000); TB.hideDice(); await TB.walk(i, m.went); drawPlayers();
      if (m.home) return true;
      await knock(i, m.bumped);
      if (m.trap) { TB.traps(st.traps.map(t => t.at)); say('1faa4', 'Snap! A Booby Trap', `${does(i, 'go', 'goes')} back ${T.trapBack}`); beep(420, .5, 'sawtooth', .08, 110); await TB.fling(i, st.pos[i]); drawPlayers(); await wait(700); }
      else if (m.link) await takeLink(i, m.link); else if (m.shop) await shop(i, m.shop);
    }
    TB.hideDice(); drawPlayers(null); return false;
  }

  // ---------- a match ----------
  function seatPlayers(picked) {
    const rest = L.shuffle(rnd, L.CHARS.filter(c => !picked.includes(c))).slice(0, 4 - picked.length);
    P = [...picked, ...rest].map((c, i) => ({ id: c.id, art: c.art, name: people === 1 && !i ? 'You' : c.name.replace(/^(Giant|Dark|Feral|Street|Red) /, ''), color: COLORS[i] }));
  }
  async function match(picked) {
    seatPlayers(picked); st = L.newMatch(rnd); if (K.q.has('at')) st.pos = st.pos.map((_, i) => Math.max(0, Number(K.q.get('at')) - i)); dice = null; viewer = null; holder = -1; stock(); fill(); TB.board(); await TB.seat(P); drawPlayers(null); say('1f37a', 'Last call', 'First one to bed wins'); uncover();
    TB.view('whole'); await wait(1300); TB.view('board'); if (K.q.has('at')) await Promise.all(L.seats.map(i => TB.fling(i, st.pos[i])));
    await whoGoesFirst();
    for (;;) {
      st.turn++; dice = null; drawPlayers(null); const r = await doodles(); await reveal(r); drawPlayers(null); TB.focus(st.order[0]);
      const fx = await itemsPhase(r.plays); if (await rollPhase(fx)) return finish(L.winner(st), picked);
    }
  }
  async function whoGoesFirst() {
    const { order, rounds } = L.rollOrder(rnd); say('1f3b2', 'Who goes first?', 'Everyone rolls a normal dice. Highest goes first'); TB.focus(1); await go('Roll for it');
    for (const [k, r] of rounds.entries()) { if (k) { say('1f3b2', 'A tie!', `${r.who.map(i => P[i].name).join(' and ')} roll again`); await wait(1000); TB.hideDice(); } await TB.throwDice(r.dice, r.who.map(i => P[i].color), true); set($('panel'), el('div.rolls', null, r.who.map((i, x) => el('div.rl', null, img(P[i].art), el('div.ds', null, K.die(r.dice[x])), el('small', null, P[i].name))))); await wait(1500); }
    st.order = order; drawPlayers(null); say(P[order[0]].art, `${does(order[0], 'go', 'goes')} first`, `Then ${order.slice(1).map(whom).join(', ')}. The order stays unless someone cuts in line`); K.tune(true); await go('To the bucket'); TB.hideDice();
  }
  async function finish(w, picked) {
    TB.focus(w); say('1f4a4', 'Bed!', `${does(w, 'fall', 'falls')} face first into the pillow`); await TB.lie(w); await wait(1700);
    let wins = store.get('wins', 0); if (you(w)) store.set('wins', ++wins); K.tune(w < people); window.DOODLE_DONE = (window.DOODLE_DONE || 0) + 1; window.DOODLE_TURNS = st.turn;
    const order = [w, ...L.standing(st).filter(i => i !== w)], win = look(P[w]); win.className = 'hero big';
    const again = await ask(done => cover(el('div.mid', null, win, el('h2', null, you(w) ? 'You made it to bed!' : `${P[w].name} is home first`), el('p', null, `${st.turn} turns.` + (people > 1 ? '' : wins ? ` You have won ${wins} on this device.` : ' You will get them tomorrow night.')), el('div.rank', null, order.map((i, k) => el('div' + (k ? '' : '.win'), null, img(P[i].art), el('span', null, P[i].name), el('span', null, st.pos[i] >= st.home ? 'In bed' : `${st.home - st.pos[i]} to go`))))), el('button.btn', { onclick: () => done('same') }, 'Go again'), el('button.btn.alt', { onclick: () => done('pick') }, 'Change players')), () => 'stop');
    if (again === 'same') return match(picked); if (again === 'pick') return start();
  }
  async function start() {
    const demo = K.fromArt('castle', rnd), cv = K.sheet([]);
    people = await ask(done => { cover(el('h1', null, 'Motley Doodle'), el('div.paper.demo', null, cv), el('p', null, 'Ten seconds to draw it. One look to guess it. Every right answer is a dice, and the first one home gets the good pillow.'), el('p.hint', null, 'How many people are sharing this device?'), el('div.row', null, [1, 2, 3, 4].map(n => el('button.btn', { onclick: () => done(n) }, String(n)))), el('p.hint', null, 'Computer players fill the empty seats. They cannot really see your doodles, so they guess by luck.')); K.replay(cv.cv, demo, 2.2); }, () => Number(K.q.get('players')) || 1);
    const picked = [];
    while (picked.length < people) picked.push(await ask(done => {
      let me = null; const n = picked.length, ok = el('button.btn', { disabled: true, onclick: () => done(me) }, 'Pick a character'), grid = el('div.pickgrid', null, L.CHARS.map(x => el('button.ch', { disabled: picked.includes(x), onclick: e => { me = x; grid.querySelectorAll('.on').forEach(y => y.classList.remove('on')); e.currentTarget.classList.add('on'); ok.disabled = false; ok.textContent = `Go as ${x.name}`; beep(440, .06); } }, look(x), x.name)));
      cover(el('h2', null, people > 1 ? `Player ${n + 1}, who are you?` : 'Who are you tonight?'), grid, ok);
    }, () => L.pick(rnd, L.CHARS.filter(c => !picked.includes(c)))));
    return match(picked);
  }

  $('sound').onclick = e => { K.soundOn = !K.soundOn; e.currentTarget.setAttribute('aria-pressed', K.soundOn); };
  const pace = n => { K.pace = K.PACES[n - 1] ? n : 1; $('speed').textContent = K.PACES[K.pace - 1][0]; store.set('pace', K.pace); };
  pace(store.get('pace', 1)); $('speed').onclick = () => pace(K.pace % K.PACES.length + 1);
  $('whole').onclick = () => TB && TB.view(TB.now === 'whole' ? 'board' : 'whole');
  if (window.DOODLE_ALONE) $('backLink').style.visibility = 'hidden';
  [...L.CHARS, ...Object.values(L.ITEMS)].forEach(x => K.pic(x.art));
  new ResizeObserver(free).observe($('panel')); addEventListener('resize', free);
  // the guessing screen fits above a phone's keyboard
  const vv = window.visualViewport, fit = () => { document.documentElement.style.setProperty('--vh', (vv ? vv.height : innerHeight) + 'px'); document.documentElement.style.setProperty('--vt', (vv ? vv.offsetTop : 0) + 'px'); }; fit(); if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); } addEventListener('resize', fit);
  (async () => {
    cover(el('div.mid', null, el('h1', null, 'Motley Doodle'), el('p', null, 'Setting the table...')));
    if (!document.createElement('canvas').getContext('webgl2')) return cover(el('div.mid', null, el('h2', null, 'No table to play on'), el('p', null, 'This board is drawn in 3D, and this browser has 3D switched off. Try another browser.')));
    while (!window.DOODLE_TABLE) await new Promise(r => setTimeout(r, 40)); TB = window.DOODLE_TABLE; return start();
  })();
})();
