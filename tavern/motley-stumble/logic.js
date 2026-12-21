// Motley Stumble: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// Four players race home from the tavern. Every space is a card suit. Each round: everyone may play one item (picked in
// secret, revealed together), then each player rolls and moves in turn (up ladders, down slides), the four spaces make a hand, the hand sets the teams and the
// kind of mini game, and the winners take a new item back to the board. First one into bed wins.
//
// Nothing in this file is loaded by the card game.
(function () {
  const TUNE = {
    spaces: 40,          // spaces between the tavern (0) and bed (spaces + 1)
    die: 6,
    hold: 2,             // items a player can hold
    rage: 3,             // Rage Draught adds this
    trapBack: 3, trebBack: 3, trebReach: 1, sirenBack: 4, shapeReach: 10,
    chips: 10,
    twentyOneHands: 3,
    ladder: [0, 1, 2, 3, 5, 8, 13, 21, 34],   // Higher or Lower: what a streak is worth
    ladders: [[2, 9], [10, 18], [17, 26]],   // one ladder starts somewhere in each of these stretches of road
    slides: [[16, 25], [27, 34], [35, 39]],   // and one slide
    jesters: 5, slapOpen: 1.25, slapMiss: 1.5, slapWrong: 1,
    mugs: 3, spill: 50, foam: 0.3,            // Chug: a spill counts as this much left; foam hides the last 30%
    barrelMax: 45, barrelFall: 1.05,          // Last One Standing: seconds, and the lean (radians) you fall at
    runMax: 60,                               // Labyrinth Run: seconds before the race is called off
  };
  const SUITS = ['C', 'S', 'D', 'H'];
  const SUIT = {
    C: { name: 'Clubs', kind: 'Arcade', mark: '\u2663\uFE0E' }, S: { name: 'Spades', kind: 'Cards', mark: '\u2660\uFE0E' },
    D: { name: 'Diamonds', kind: 'Dice and bets', mark: '\u2666\uFE0E' }, H: { name: 'Hearts', kind: 'Tavern silliness', mark: '\u2665\uFE0E' },
  };
  const CHARS = [
    ['wizard', 'Dark Wizard', '1f9d9'], ['witch', 'Red Mage', '1f9d9-200d-2640'], ['pixie', 'Pixie', '1f9da'], ['elf', 'Elf', '1f9dd'],
    ['zombie', 'Zombie', '1f9df'], ['frogzilla', 'Frogzilla', '1f438'], ['cats', 'Feral Cats', '1f408-200d-2b1b'], ['oracle', 'Oracle', '1f52e'],
    ['rat', 'Street Rat', '1f400'], ['grendel', 'Grendel', '1f608'], ['turtle', 'Giant Turtle', '1f422'], ['ghost', 'Ghost', '1f47b'],
  ].map(c => ({ id: c[0], name: c[1], art: c[2] }));

  // aim: 'any' (any other player), 'ahead' (someone ahead of you), 'near' (ahead, within shapeReach)
  const ITEMS = {
    double:  { name: 'Double Dice', art: '1f3b2', text: 'Roll two dice and add them' },
    custom:  { name: 'Custom Dice', art: '1f3af', text: 'Pick any number from 1 to 6' },
    auto8:   { name: 'Auto 8', art: '1f340', text: 'Move 8. No dice needed' },
    rage:    { name: 'Rage Draught', art: '1f37a', text: '+3 to your roll' },
    mulligan:{ name: 'Mulligan', art: '1f504', text: 'Roll twice, keep the better one' },
    shield:  { name: 'Mirror Shield', art: '1fa9e', text: 'Bounces the next attack back. Stays up until you are hit' },
    sleeve:  { name: 'Card up your Sleeve', art: '1f3a9', text: 'After you move, change the suit you landed on' },
    pick:    { name: 'Goblin Pickpocket', art: '1f47a', attack: true, aim: 'any', text: 'Steal a random item' },
    swamp:   { name: 'Swamp Ale', art: '1f974', attack: true, aim: 'any', text: 'Halve their next roll' },
    trap:    { name: 'Booby Trap', art: '1faa4', attack: true, text: 'Leave it on your space. The next to land there goes back 3' },
    treb:    { name: 'Trebuchet', art: '1faa8', attack: true, aim: 'any', text: 'Everyone on or beside their space goes back 3' },
    jdice:   { name: "Jester's Dice", art: '1f0cf', attack: true, aim: 'any', text: 'They roll a dice of 1, 1, 1, 2, 2, 6' },
    siren:   { name: "Siren's Song", art: '1f9dc-200d-2640', attack: true, aim: 'ahead', text: 'Pull someone ahead of you back 4' },
    shape:   { name: 'Shapeshifter', art: '1f3ad', attack: true, aim: 'near', text: 'Swap places with someone up to 10 ahead' },
  };
  const ITEM_IDS = Object.keys(ITEMS), ATTACKS = ITEM_IDS.filter(k => ITEMS[k].attack);
  const JESTER_DIE = [1, 1, 1, 2, 2, 6];

  // how: 'sum' (2 against 2 adds the scores up) or 'best' (the team with the best score wins)
  const GAMES = {
    run:     { suit: 'C', name: 'Labyrinth Run', art: '1f402', how: 'sum', rule: 'Same maze for everyone. Swipe to run, hold to sprint. Caught? Start the maze over. Shortest time wins.' },
    bj:      { suit: 'S', name: 'Twenty-One', art: '1f417', how: 'sum', rule: 'Ten chips, three hands against the War Orc. Most chips wins.' },
    hilo:    { suit: 'D', name: 'Higher or Lower', art: '1f409', how: 'sum', rule: 'Everyone guesses on the same card. Bank your streak before you bust.' },
    poker:   { suit: 'S', name: 'Five Card Showdown', art: '1f47a', how: 'best', rule: 'Swap what you want, then everyone steals a card. The Jester is wild. Best hand wins.' },
    dice:    { suit: 'D', name: 'Three Rolls', art: '1f3b2', how: 'sum', rule: 'Stack ten chips on the numbers in secret. Three rolls. Every time your number hits, it pays. Most chips wins.' },
    slap:    { suit: 'H', name: 'Slap the Jester', art: '1f0cf', how: 'sum', rule: 'Slap when the Jester shows. Five Jesters, lowest time wins. Beware the Village Idiot.' },
    chug:    { suit: 'H', name: 'Chug', art: '1f37b', how: 'sum', rule: 'Hold to drink, let go to stop. Three mugs, least ale left wins. Drink past the bottom and you spill.' },
    barrel:  { suit: 'H', name: 'Last One Standing', art: '1fab5', how: 'sum', rule: 'Hold left or right to stay on the barrel. It only gets faster. Last one up wins.' },
  };
  const GAME_IDS = Object.keys(GAMES);

  function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const int = (rnd, n) => Math.floor(rnd() * n);
  const pick = (rnd, list) => list[int(rnd, list.length)];
  const shuffle = (rnd, a) => { for (let i = a.length - 1; i > 0; i--) { const j = int(rnd, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const seats = [0, 1, 2, 3];
  const sum = a => a.reduce((x, y) => x + y, 0);

  // ---------- the board ----------
  // the road winds up the screen five spaces to a row: where space i sits, as [column, row]
  const PER_ROW = 5;
  const cell = i => { const r = Math.floor((i - 1) / PER_ROW), c = (i - 1) % PER_ROW; return [r % 2 ? PER_ROW - 1 - c : c, r]; };
  // ladders and slides: { from, to, up }. Each joins two spaces one or two rows apart and one or two columns across, and none cross
  function makeLinks(rnd) {
    const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    const cross = (a, b) => { const [p, q, r, s] = [cell(a.from), cell(a.to), cell(b.from), cell(b.to)]; return side(p, q, r) * side(p, q, s) <= 0 && side(r, s, p) * side(r, s, q) <= 0; };
    for (;;) {
      const out = [];
      for (const [list, up] of [[TUNE.ladders, true], [TUNE.slides, false]]) for (const [a, b] of list) {
        const from = a + int(rnd, b - a + 1), p = cell(from), to = [];
        for (let i = 1; i <= TUNE.spaces; i++) { const q = cell(i), dr = up ? q[1] - p[1] : p[1] - q[1], dc = Math.abs(q[0] - p[0]); if (dr >= 1 && dr <= 2 && dc >= 1 && dc <= 2 && Math.abs(i - from) >= 4) to.push(i); }
        const l = { from, to: to.length ? pick(rnd, to) : 0, up };
        if (l.to && !out.some(o => [o.from, o.to].some(x => x === l.from || x === l.to) || cross(o, l))) out.push(l);
      }
      if (out.length === TUNE.ladders.length + TUNE.slides.length) return out;
    }
  }
  function newMatch(rnd) {
    let suits;
    do { suits = shuffle(rnd, Array.from({ length: TUNE.spaces }, (_, i) => SUITS[i % 4])); }
    while (suits.some((s, i) => i > 1 && s === suits[i - 1] && s === suits[i - 2]));
    return { links: makeLinks(rnd), suits: [null].concat(suits, null), pos: [0, 0, 0, 0], hands: [[], [], [], []], shield: [false, false, false, false], traps: [], round: 0, bags: {}, home: TUNE.spaces + 1 };
  }
  const standing = st => seats.slice().sort((a, b) => st.pos[b] - st.pos[a]);
  const place = (st, i) => 1 + seats.filter(j => st.pos[j] > st.pos[i]).length;
  const aims = (st, i, id) => {
    const aim = ITEMS[id].aim;
    if (!aim) return [];
    return seats.filter(j => j !== i && (aim === 'any' || (st.pos[j] > st.pos[i] && (aim !== 'near' || st.pos[j] - st.pos[i] <= TUNE.shapeReach))));
  };
  // the trap needs a real space under it; the rest need someone to aim at
  const playable = (st, i, id) => id === 'trap' ? st.pos[i] > 0 && !st.traps.some(t => t.at === st.pos[i]) : id === 'shield' ? !st.shield[i] : !ITEMS[id].aim || aims(st, i, id).length > 0;

  // plays[i]: null or { id, target, n }. Changes st and returns what happened, in order, for the screen to act out.
  // Power-ups first, then attacks from last place to first. A player can be hit once a round.
  function playItems(st, plays, rnd) {
    const ev = [], hit = [false, false, false, false], fx = seats.map(() => ({}));
    const say = (o) => ev.push(Object.assign({ pos: st.pos.slice() }, o));
    seats.forEach(i => { if (plays[i]) st.hands[i].splice(st.hands[i].indexOf(plays[i].id), 1); });
    const back = (j, n) => { st.pos[j] = Math.max(0, st.pos[j] - n); };
    for (const i of seats) {
      const p = plays[i]; if (!p || ITEMS[p.id].attack) continue;
      if (p.id === 'shield') st.shield[i] = true; else fx[i].power = p.id;
      if (p.id === 'custom') fx[i].n = p.n;
      say({ who: i, id: p.id, out: 'on' });
    }
    for (const i of standing(st).reverse()) {
      const p = plays[i]; if (!p || !ITEMS[p.id].attack) continue;
      if (p.id === 'trap') { st.traps.push({ at: st.pos[i], by: i }); say({ who: i, id: 'trap', out: 'set' }); continue; }
      let t = p.target, from = i;
      if (ITEMS[p.id].aim !== 'any' && !aims(st, i, p.id).includes(t)) { say({ who: i, id: p.id, target: t, out: 'miss' }); continue; }
      if (p.id === 'treb') {
        const at = st.pos[t], down = [], bounced = [];
        for (const j of seats) if (Math.abs(st.pos[j] - at) <= TUNE.trebReach && st.pos[j] > 0 && !hit[j]) {
          if (st.shield[j]) { st.shield[j] = false; hit[j] = true; bounced.push(j); } else down.push(j);
        }
        if (bounced.length && !bounced.includes(i) && !down.includes(i) && !hit[i]) down.push(i);
        for (const j of down) { hit[j] = true; back(j, TUNE.trebBack); }
        say({ who: i, id: 'treb', target: t, at, down, bounced, out: down.length || bounced.length ? 'hit' : 'miss' });
        continue;
      }
      if (hit[t]) { say({ who: i, id: p.id, target: t, out: 'spared' }); continue; }
      let bounce = false;
      if (st.shield[t]) {
        st.shield[t] = false; hit[t] = true; bounce = true;
        if (st.shield[i] || hit[i] || p.id === 'shape') { st.shield[i] = false; say({ who: i, id: p.id, target: t, out: 'blocked' }); continue; }
        [from, t] = [t, i];
      }
      hit[t] = true;
      let got = null;
      if (p.id === 'pick') { if (st.hands[t].length) { got = st.hands[t].splice(int(rnd, st.hands[t].length), 1)[0]; if (st.hands[from].length < TUNE.hold) st.hands[from].push(got); } }
      else if (p.id === 'swamp') fx[t].swamp = true;
      else if (p.id === 'jdice') fx[t].jdice = true;
      else if (p.id === 'siren') back(t, TUNE.sirenBack);
      else if (p.id === 'shape') [st.pos[i], st.pos[t]] = [st.pos[t], st.pos[i]];
      say({ who: i, id: p.id, target: p.target, got, victim: t, out: bounce ? 'bounced' : 'hit' });
    }
    return { events: ev, fx };
  }

  // what one player rolls: { dice, total, tries } (tries: the Mulligan's two rolls)
  function roll(f, rnd) {
    const d = () => f.jdice ? pick(rnd, JESTER_DIE) : 1 + int(rnd, TUNE.die);
    let dice = [], total, tries = null;
    if (f.power === 'auto8') total = 8;
    else if (f.power === 'custom') total = f.n;
    else {
      dice = f.power === 'double' ? [d(), d()] : [d()];
      if (f.power === 'mulligan') { tries = [dice[0], d()]; dice = [Math.max(tries[0], tries[1])]; }
      total = sum(dice);
    }
    if (f.swamp) total = Math.ceil(total / 2);
    if (f.power === 'rage') total += TUNE.rage;
    return { dice, total, tries };
  }
  // one player's move. A trap on the space you land on sends you back; otherwise a ladder or a slide takes you along.
  // Being knocked back or pulled never sets off a trap, a ladder or a slide. Returns { from, went, trap, link, end }
  function turn(st, i, total) {
    const from = st.pos[i], went = from + total, trap = went < st.home && st.traps.find(t => t.at === went), link = !trap && st.links.find(l => l.from === went);
    if (trap) st.traps.splice(st.traps.indexOf(trap), 1);
    st.pos[i] = trap ? Math.max(0, went - TUNE.trapBack) : link ? link.to : went;
    return { from, went, trap: trap || null, link: link || null, end: st.pos[i] };
  }
  // where a roll of n would leave you, for picking a number with the Custom Dice
  const wouldEnd = (st, i, n) => { const at = st.pos[i] + n, l = st.links.find(x => x.from === at); return l ? l.to : at; };
  // the furthest one home wins; a dead heat goes to a roll-off
  const winners = st => { const top = Math.max(...st.pos); return top < st.home ? [] : seats.filter(i => st.pos[i] === top); };

  // ---------- the hand ----------
  // s: four suits. Returns the hand, who is with whom and the suit that picks the game (null: last place picks the game)
  function readHand(s, rnd) {
    const by = {}; s.forEach((x, i) => (by[x] = by[x] || []).push(i));
    const g = Object.keys(by).map(k => ({ suit: k, who: by[k] })).sort((a, b) => b.who.length - a.who.length);
    const n = g.map(x => x.who.length).join('');
    if (n === '4') return { hand: 'four', name: 'Four of a kind', mode: 'solo', suit: g[0].suit, jackpot: true };
    if (n === '31') return { hand: 'three', name: 'Three of a kind', mode: 'loner', loner: g[1].who[0], suit: g[0].suit };
    if (n === '22') return { hand: 'twopair', name: 'Two pair', mode: 'teams', teams: [g[0].who, g[1].who], suit: g[int(rnd, 2)].suit };
    if (n === '211') return { hand: 'pair', name: 'One pair', mode: 'solo', buddies: g[0].who, suit: g[0].suit };
    return { hand: 'none', name: 'All different', mode: 'solo', suit: null };
  }
  // the next game of a suit: every game of the suit comes up before one repeats
  function nextGame(st, suit, rnd) {
    let bag = st.bags[suit];
    if (!bag || !bag.length) { bag = shuffle(rnd, GAME_IDS.filter(g => GAMES[g].suit === suit)); if (bag.length > 1 && bag[bag.length - 1] === st.last) bag.unshift(bag.pop()); }
    st.bags[suit] = bag; return (st.last = bag.pop());
  }
  // scores: more is better. Returns { win, buddy } (win picks an item; buddy gets a random one)
  function judge(h, scores, how) {
    if (h.mode === 'loner') {
      const rest = seats.filter(i => i !== h.loner), mid = rest.map(i => scores[i]).sort((a, b) => a - b)[1];
      return { win: scores[h.loner] > mid ? [h.loner] : rest, buddy: [], mid };
    }
    if (h.mode === 'teams') {
      const t = h.teams.map(w => how === 'best' ? Math.max(...w.map(i => scores[i])) : sum(w.map(i => scores[i])));
      return { win: Math.abs(t[0] - t[1]) < 1e-9 ? seats.slice() : h.teams[t[0] > t[1] ? 0 : 1].slice(), buddy: [], team: t };
    }
    const top = Math.max(...scores), win = seats.filter(i => scores[i] === top);
    let buddy = [];
    if (h.buddies && h.buddies.some(i => win.includes(i))) buddy = h.buddies.filter(i => !win.includes(i));
    if (h.jackpot) buddy = seats.slice();
    return { win, buddy };
  }
  const give = (st, i, id) => { if (st.hands[i].length < TUNE.hold) { st.hands[i].push(id); return true; } return false; };
  const lastPlace = (st, rnd) => { const low = Math.min(...st.pos); return pick(rnd, seats.filter(i => st.pos[i] === low)); };

  // ---------- computer players on the board ----------
  const WORTH = { auto8: 9, double: 8, custom: 7, rage: 6, shape: 6, treb: 5, siren: 5, shield: 5, swamp: 4, mulligan: 4, pick: 4, jdice: 4, trap: 3, sleeve: 2 };
  function botPlay(st, i, rnd) {
    const can = st.hands[i].filter(id => playable(st, i, id));
    if (!can.length || rnd() < 0.2) return null;
    const id = can.sort((a, b) => WORTH[b] - WORTH[a])[rnd() < 0.7 ? 0 : can.length - 1], a = aims(st, i, id);
    const lead = a.slice().sort((x, y) => st.pos[y] - st.pos[x])[0];
    return { id, target: a.length ? (rnd() < 0.7 ? lead : pick(rnd, a)) : undefined, n: [6, 5, 4, 3, 2, 1].sort((x, y) => wouldEnd(st, i, y) - wouldEnd(st, i, x))[0] };
  }
  const botChoose = (rnd, list) => rnd() < 0.8 ? list.slice().sort((a, b) => WORTH[b] - WORTH[a])[0] : pick(rnd, list);

  // ---------- cards ----------
  // a card: { r: 2..14, s: 'C' } or { r: 0, s: 'J' } for the Jester
  const deck = (jester) => { const d = []; for (const s of SUITS) for (let r = 2; r <= 14; r++) d.push({ r, s }); if (jester) d.push({ r: 0, s: 'J' }); return d; };
  const face = r => r > 10 ? 'JQKA'[r - 11] : r === 0 ? '\u2605' : String(r);

  const HANDS = ['High card', 'A pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Five of a kind'];
  function rank5(c) {
    const n = {}; c.forEach(x => { n[x.r] = (n[x.r] || 0) + 1; });
    const g = Object.keys(n).map(Number).sort((a, b) => n[b] - n[a] || b - a), k = g.map(r => n[r]).join('');
    const flush = c.every(x => x.s === c[0].s);
    let top = 0;
    if (g.length === 5) { const h = g.slice().sort((a, b) => b - a); if (h[0] - h[4] === 4) top = h[0]; else if (h.join() === '14,5,4,3,2') top = 5; }
    const cat = k === '5' ? 9 : flush && top ? 8 : k === '41' ? 7 : k === '32' ? 6 : flush ? 5 : top ? 4 : k === '311' ? 3 : k === '221' ? 2 : k === '2111' ? 1 : 0;
    const t = top ? [top] : g;
    let v = cat; for (let i = 0; i < 5; i++) v = v * 15 + (t[i] || 0);
    return { cat, v };
  }
  // the best five of five or six cards, the Jester standing in for whatever helps most
  function bestHand(cards) {
    let best = { v: -1 };
    const sets = cards.length > 5 ? cards.map((_, i) => cards.filter((_, j) => j !== i)) : [cards];
    for (const five of sets) {
      const wild = five.filter(c => c.s !== 'J');
      const tries = wild.length === 5 ? [five] : deck().map(c => wild.concat(c));
      for (const t of tries) { const r = rank5(t); if (r.v > best.v) best = { v: r.v, cat: r.cat, cards: five, name: HANDS[r.cat] }; }
    }
    return best;
  }
  // which cards a sensible player swaps (indexes)
  function botSwap(h) {
    const b = bestHand(h); if (b.cat >= 4) return [];
    const n = {}; h.forEach(c => { n[c.r] = (n[c.r] || 0) + 1; });
    const s = {}; h.forEach(c => { s[c.s] = (s[c.s] || 0) + 1; });
    const four = SUITS.find(x => (s[x] || 0) + (s.J || 0) >= 4);
    if (four && b.cat < 2) return h.map((c, i) => c.s === four || c.s === 'J' ? -1 : i).filter(i => i >= 0);
    const high = Math.max(...h.map(c => c.r)), pairs = h.some(c => c.r && n[c.r] > 1);
    return h.map((c, i) => c.s === 'J' || n[c.r] > 1 || (!pairs && c.r === high) ? -1 : i).filter(i => i >= 0);
  }
  // steal[i]: whom i robs. Everyone grabs at once from the five cards their victim holds after the swap.
  // Robbed more than once: draw back up to five. Not robbed at all: keep six and play the best five.
  function stealAll(hands, steal, d, rnd) {
    const out = hands.map(h => h.slice()), took = [], drew = [0, 0, 0, 0];
    seats.forEach(i => { const h = out[steal[i]]; took[i] = h.splice(int(rnd, h.length), 1)[0]; });
    seats.forEach(i => out[i].push(took[i]));
    seats.forEach(i => { while (out[i].length < 5) { out[i].push(d.pop()); drew[i]++; } });
    return { hands: out, took, drew };
  }

  // Twenty-One
  function count21(cards) { let t = 0, a = 0; cards.forEach(c => { t += c.r === 14 ? 11 : Math.min(10, c.r); if (c.r === 14) a++; }); while (t > 21 && a) { t -= 10; a--; } return t; }
  const natural = c => c.length === 2 && count21(c) === 21;
  const pay21 = (bet, me, orc) => { const m = count21(me), o = count21(orc); if (m > 21) return 0; if (natural(me) && !natural(orc)) return Math.floor(bet * 2.5); if (natural(orc) && !natural(me)) return 0; return o > 21 || m > o ? bet * 2 : m === o ? bet : 0; };
  const bot21 = (cards, up, rnd) => { const t = count21(cards), o = Math.min(10, up.r === 14 ? 11 : up.r); if (rnd() < 0.07) return t < 19 && rnd() < 0.5; return t < 12 || (t < 17 && o >= 7) || (t === 12 && o < 4); };
  const botBet21 = (chips, hand, best, rnd) => { const last = hand === TUNE.twentyOneHands - 1; const b = last && chips < best ? chips : Math.ceil(chips * (0.2 + rnd() * 0.45)); return Math.max(1, Math.min(chips, b)); };

  // Higher or Lower: the same card is safe but adds nothing. Aces are high.
  const hiloOdds = (r, seen) => { const left = deck().filter(c => !seen.some(x => x.r === c.r && x.s === c.s)); const h = left.filter(c => c.r > r).length, l = left.filter(c => c.r < r).length; return { h: h / left.length, l: l / left.length }; };
  function botHilo(r, seen, streak, rnd) { const o = hiloOdds(r, seen), side = o.h >= o.l ? 'h' : 'l', nerve = 0.56 + rnd() * 0.16; if (streak && Math.max(o.h, o.l) < nerve) return 'bank'; return side; }

  // Three Rolls: a small craps table. Your chips stay where you put them, and every time a roll hits your spot it pays
  // chips x pays. A hard way needs the double. Nobody can bet on 7: it is the one roll that pays nothing.
  // Every spot is worth the same on average (1.25 to 1.33 back a chip), so it is all nerve.
  const spotOf = (n, pays, hard) => ({ id: (hard ? 'h' : 'n') + n, n, pays, hard: !!hard });
  const BETS = [4, 5, 6, 8, 9, 10].map(n => spotOf(n, { 4: 5, 5: 4, 6: 3, 8: 3, 9: 4, 10: 5 }[n]))
    .concat([4, 6, 8, 10].map(n => spotOf(n, 15, true)), [2, 3, 11, 12].map(n => spotOf(n, n === 2 || n === 12 ? 15 : 8)));
  const hits = (b, r) => r[0] + r[1] === b.n && (!b.hard || r[0] === r[1]);
  const paid = (bets, r) => sum(BETS.map((b, k) => hits(b, r) ? bets[k] * b.pays : 0));
  const settle = (bets, rolls) => sum(rolls.map(r => paid(bets, r)));
  function spread(rnd, n, weights) { const b = weights.map(() => 0), focus = 2 + int(rnd, 4), on = weights.map((w, i) => [w * (0.3 + rnd()), i]).sort((x, y) => y[0] - x[0]).slice(0, focus).map(x => x[1]); for (let i = 0; i < n; i++) b[pick(rnd, on)]++; return b; }
  const botDice = rnd => spread(rnd, TUNE.chips, BETS.map(b => b.hard ? 2 : b.pays > 5 ? 1.6 : 4));

  // Slap the Jester: the cards that come up, with how long each stays. Jesters are never next to each other
  function slapDeck(rnd) {
    const out = []; let since = 0, n = 0;
    while (n < TUNE.jesters) {
      const j = since >= 2 && (rnd() < 0.3 || since >= 6);
      const idiot = !j && out.length > 0 && rnd() < 0.24 && out[out.length - 1].kind !== 'idiot';
      out.push(j ? { kind: 'jester', stay: TUNE.slapOpen } : { kind: idiot ? 'idiot' : 'other', art: int(rnd, 12), stay: 0.32 + rnd() * 0.75 });
      if (j) { n++; since = 0; } else since++;
    }
    out.push({ kind: 'other', art: int(rnd, 12), stay: 0.5 });
    return out;
  }
  const botSlap = (rnd, skill) => ({ t: Math.min(TUNE.slapMiss, 0.36 + skill * 0.2 + rnd() * rnd() * 0.45), wrong: rnd() < 0.06 + skill * 0.07 });

  // Chug: how much is left (1 full, 0 empty, below 0 is a spill) after holding for t seconds
  const chugLeft = (t, v) => 1 - v * (t * 0.55 + t * t * 0.45);
  const mugSpeed = (rnd, k) => 0.42 + k * 0.17 + rnd() * 0.16;
  const mugScore = left => left < 0 ? TUNE.spill : Math.round(left * 1000) / 10;
  const botChug = rnd => { const l = 0.012 + rnd() * rnd() * 0.3; return rnd() < 0.14 ? -0.05 : l; };

  // Last One Standing: a = lean, w = how fast it is leaning, push = -1, 0 or 1. The barrel gets livelier with t.
  function barrelStep(b, push, dt, rnd) {
    b.t += dt;
    if ((b.next = (b.next || 0) - dt) <= 0) { b.gust = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.9) * Math.min(1, 0.25 + b.t * 0.2) * (1 + b.t * 0.075); b.next = 0.5 + rnd() * 0.9; }
    const k = 0.55 + b.t * 0.16;
    b.w += (k * Math.sin(b.a) * 2 + (b.gust || 0) + push * (4.2 + b.t * 0.05)) * dt;
    b.w *= Math.exp(-0.9 * dt);
    b.a += b.w * dt;
    if (Math.abs(b.a) > TUNE.barrelFall || b.t >= TUNE.barrelMax) b.down = true;
    return b;
  }
  const botBarrel = rnd => 7 + rnd() * 9 + rnd() * 9;

  // Labyrinth Run: a computer player's walk. path: tiles from start to exit. It takes a few wrong turns and walks
  // at 80 to 100% of your pace. Returns { steps: [[x, y]...], secs }
  function botRun(rnd, tiles, w, spawn, exit, dist, speed) {
    const D = [[0, -1], [1, 0], [0, 1], [-1, 0]], steps = [[spawn.x, spawn.y]], stray = 0.1 + rnd() * 0.16;
    let x = spawn.x, y = spawn.y, wander = 0, came = -1;
    for (let g = 0; g < 400 && (x !== exit.x || y !== exit.y); g++) {
      const open = [0, 1, 2, 3].filter(d => !tiles[(y + D[d][1]) * w + x + D[d][0]]);
      const near = open.slice().sort((a, b) => dist[(y + D[a][1]) * w + x + D[a][0]] - dist[(y + D[b][1]) * w + x + D[b][0]])[0];
      let d = near;
      if (wander > 0) { const o = open.filter(k => k !== came); d = o.length ? pick(rnd, o) : came; wander--; }
      else if (open.length > 2 && rnd() < stray) { d = pick(rnd, open); wander = 1 + int(rnd, 4); }
      came = (d + 2) % 4; x += D[d][0]; y += D[d][1]; steps.push([x, y]);
    }
    const secs = steps.length / (speed * (0.8 + rnd() * 0.2)) + 1.2 + rnd() * 2 + (rnd() < 0.18 ? 6 + rnd() * 5 : 0);
    return { steps, secs: Math.min(TUNE.runMax, secs) };
  }

  const api = { TUNE, SUITS, SUIT, CHARS, ITEMS, ITEM_IDS, ATTACKS, GAMES, GAME_IDS, BETS, HANDS, JESTER_DIE, seats, seeded, int, pick, shuffle, sum,
    newMatch, standing, place, aims, playable, playItems, roll, winners, cell, makeLinks, turn, wouldEnd, readHand, nextGame, judge, give, lastPlace, botPlay, botChoose, WORTH,
    deck, face, rank5, bestHand, botSwap, stealAll, count21, natural, pay21, bot21, botBet21, hiloOdds, botHilo, hits, paid, settle, botDice,
    slapDeck, botSlap, chugLeft, mugSpeed, mugScore, botChug, barrelStep, botBarrel, botRun };
  if (typeof window !== 'undefined') window.MOTLEY_STUMBLE = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
