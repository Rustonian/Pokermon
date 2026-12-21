// Motley Stumble: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// Four players race home from the tavern along 60 spaces: the 52 cards of a deck and eight shops. Each round: everyone
// may play one item (picked in secret, revealed together), then each player rolls and moves in turn. You collect the
// card you land on. Pairs, three card straights and three card flushes turn into coins, and coins buy items in shops.
// Then a wheel picks a mini game, and how you do there is a bonus on your next roll. First one into bed wins.
//
// Nothing in this file is loaded by the card game.
(function () {
  const TUNE = {
    spaces: 60,          // spaces between the tavern (0) and bed (spaces + 1)
    die: 6,
    hold: 3,             // items a player can hold
    rage: 3,             // Rage Draught adds this
    trapBack: 3, trebBack: 3, trebReach: 1, sirenBack: 4, shapeReach: 10,
    chips: 10,
    twentyOneHands: 3,
    ladder: [0, 1, 2, 3, 5, 8, 13, 21, 34],   // Higher or Lower: what a streak is worth
    solo: [4, 2, 1, 0],  // everyone for themselves: the bonus on your next roll for 1st, 2nd, 3rd, 4th
    team: 3,             // two against two: both winners
    coins: { 'Straight flush': 8, Straight: 4, Flush: 3, Pair: 2 },
    cupDice: 3,          // Liar's Cup: dice under each cup
    golfTurns: 4,
    goblinMax: 14,       // Greedy Goblin: rolls before everyone still in has to bank
  };
  const SUITS = ['C', 'S', 'D', 'H'];
  const RED = s => s === 'D' || s === 'H';
  // each suit's shop and what it sells
  const SUIT = {
    C: { name: 'Clubs', mark: '\u2663\uFE0E', shop: "The War Orc's Armory", color: '#2c7a4b', sells: ['treb', 'trap', 'shield'] },
    S: { name: 'Spades', mark: '\u2660\uFE0E', shop: "The Goblin's Stall", color: '#3d4f9e', sells: ['pick', 'shape', 'jdice', 'sleeve'] },
    D: { name: 'Diamonds', mark: '\u2666\uFE0E', shop: 'The Dice Maker', color: '#d9822b', sells: ['double', 'custom', 'auto8', 'mulligan'] },
    H: { name: 'Hearts', mark: '\u2665\uFE0E', shop: 'The Tavern Cart', color: '#c23a2c', sells: ['rage', 'swamp', 'siren'] },
  };
  // the printed board: these never move, only the cards are shuffled
  const SHOPS = { 6: 'S', 13: 'D', 19: 'C', 27: 'H', 33: 'S', 41: 'D', 47: 'C', 55: 'H' };
  const LINKS = [{ from: 5, to: 16, kind: 'ladder' }, { from: 21, to: 34, kind: 'woods' }, { from: 26, to: 38, kind: 'cart' }, { from: 24, to: 14, kind: 'mud' }, { from: 40, to: 29, kind: 'rock' }, { from: 50, to: 42, kind: 'goose' }];
  const CHARS = [
    ['wizard', 'Dark Wizard', '1f9d9'], ['witch', 'Red Mage', '1f9d9-200d-2640'], ['pixie', 'Pixie', '1f9da'], ['elf', 'Elf', '1f9dd'],
    ['zombie', 'Zombie', '1f9df'], ['frogzilla', 'Frogzilla', '1f438'], ['cats', 'Feral Cats', '1f408-200d-2b1b'], ['oracle', 'Oracle', '1f52e'],
    ['rat', 'Street Rat', '1f400'], ['grendel', 'Grendel', '1f608'], ['turtle', 'Giant Turtle', '1f422'], ['ghost', 'Ghost', '1f47b'],
  ].map(c => ({ id: c[0], name: c[1], art: c[2] }));

  // aim: 'any' (any other player), 'ahead' (someone ahead of you), 'near' (ahead, within shapeReach)
  const ITEMS = {
    double:  { name: 'Double Dice', art: '1f3b2', cost: 2, text: 'Roll two dice and add them' },
    custom:  { name: 'Custom Dice', art: '1f3af', cost: 2, text: 'Pick any number from 1 to 6' },
    auto8:   { name: 'Auto 8', art: '1f340', cost: 3, text: 'Move 8. No dice needed' },
    rage:    { name: 'Rage Draught', art: '1f37a', cost: 2, text: '+3 to your roll' },
    mulligan:{ name: 'Mulligan', art: '1f504', cost: 1, text: 'Roll twice, keep the better one' },
    shield:  { name: 'Mirror Shield', art: '1fa9e', cost: 2, text: 'Bounces the next attack back. Stays up until you are hit' },
    sleeve:  { name: 'Card up your Sleeve', art: '1f3a9', cost: 1, text: 'After you move, slip two extra cards into your hand' },
    pick:    { name: 'Goblin Pickpocket', art: '1f47a', cost: 2, attack: true, aim: 'any', text: 'Steal a random item' },
    swamp:   { name: 'Swamp Ale', art: '1f974', cost: 2, attack: true, aim: 'any', text: 'Halve their next roll' },
    trap:    { name: 'Booby Trap', art: '1faa4', cost: 1, attack: true, text: 'Leave it on your space. The next to land there goes back 3' },
    treb:    { name: 'Trebuchet', art: '1faa8', cost: 2, attack: true, aim: 'any', text: 'Everyone on or beside their space goes back 3' },
    jdice:   { name: "Jester's Dice", art: '1f0cf', cost: 1, attack: true, aim: 'any', text: 'They roll a dice of 1, 1, 1, 2, 2, 6' },
    siren:   { name: "Siren's Song", art: '1f9dc-200d-2640', cost: 2, attack: true, aim: 'ahead', text: 'Pull someone ahead of you back 4' },
    shape:   { name: 'Shapeshifter', art: '1f3ad', cost: 3, attack: true, aim: 'near', text: 'Swap places with someone up to 10 ahead' },
  };
  const ITEM_IDS = Object.keys(ITEMS), ATTACKS = ITEM_IDS.filter(k => ITEMS[k].attack);
  const JESTER_DIE = [1, 1, 1, 2, 2, 6];

  // how: 'sum' (two against two adds the scores up) or 'best' (the team with the best score wins). In wheel order
  const GAMES = {
    dice:   { name: 'Three Rolls', art: '1f3b2', how: 'sum', rule: 'Stack ten chips on the numbers in secret. Three rolls. Every time your number hits, it pays.' },
    bj:     { name: 'Twenty-One', art: '1f417', how: 'sum', rule: 'Ten chips, three hands against the War Orc. Most chips wins.' },
    hilo:   { name: 'Higher or Lower', art: '1f409', how: 'sum', rule: 'Everyone guesses on the same card. Bank your streak before you bust.' },
    poker:  { name: 'Five Card Showdown', art: '1f0cf', how: 'best', rule: 'Swap what you want, then rob someone or guard your hand. The Jester is wild.' },
    pot:    { name: "Potluck Hold'em", art: '1f372', how: 'best', rule: 'You get three cards. Throw one in the middle for everyone to share. Best hand wins.' },
    liar:   { name: "Liar's Cup", art: '1f978', how: 'sum', rule: 'Three dice each under a cup. Claim more than the last player, or call them a liar.' },
    golf:   { name: 'Tavern Golf', art: '1f3af', how: 'sum', rule: 'Four cards, two of them a mystery. Swap to improve. Two of a kind cancel out. Lowest score wins.' },
    goblin: { name: 'Greedy Goblin', art: '1f47a', how: 'sum', rule: 'Keep rolling to add points, or bank them. Roll a 1 and the Goblin takes the lot.' },
  };
  const GAME_IDS = Object.keys(GAMES);

  function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const int = (rnd, n) => Math.floor(rnd() * n);
  const pick = (rnd, list) => list[int(rnd, list.length)];
  const shuffle = (rnd, a) => { for (let i = a.length - 1; i > 0; i--) { const j = int(rnd, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const seats = [0, 1, 2, 3];
  const sum = a => a.reduce((x, y) => x + y, 0);

  // ---------- the board ----------
  // the road winds up the board six spaces to a row: where space i sits, as [column, row]
  const PER_ROW = 6;
  const cell = i => { const r = Math.floor((i - 1) / PER_ROW), c = (i - 1) % PER_ROW; return [r % 2 ? PER_ROW - 1 - c : c, r]; };
  function newMatch(rnd) {
    const d = shuffle(rnd, deck()), board = [null];
    for (let i = 1; i <= TUNE.spaces; i++) board.push(SHOPS[i] ? { shop: SHOPS[i] } : { card: d.pop() });
    const four = f => seats.map(f);
    return { board, pos: four(() => 0), hands: four(() => []), cards: four(() => []), coins: four(() => 0), bonus: four(() => 0), skip: four(() => false), shield: four(() => false), traps: [], round: 0, last: null, home: TUNE.spaces + 1 };
  }
  const standing = st => seats.slice().sort((a, b) => st.pos[b] - st.pos[a]);
  const place = (st, i) => 1 + seats.filter(j => st.pos[j] > st.pos[i]).length;
  const aims = (st, i, id) => {
    const aim = ITEMS[id].aim;
    if (!aim) return [];
    return seats.filter(j => j !== i && (aim === 'any' || (st.pos[j] > st.pos[i] && (aim !== 'near' || st.pos[j] - st.pos[i] <= TUNE.shapeReach))));
  };
  // a player who is missing a turn cannot use up a dice item; the trap needs a real space under it; the rest need someone to aim at
  const playable = (st, i, id) => st.skip[i] && !ITEMS[id].attack && id !== 'shield' ? false : id === 'trap' ? st.pos[i] > 0 && !st.traps.some(t => t.at === st.pos[i]) : id === 'shield' ? !st.shield[i] : !ITEMS[id].aim || aims(st, i, id).length > 0;

  // one player to a space: the closest empty space to n, looking backward from it
  const empty = (st, i, n) => { n = Math.max(0, n); while (n > 0 && seats.some(j => j !== i && st.pos[j] === n)) n--; return n; };
  // plays[i]: null or { id, target, n }. Changes st and returns what happened, in order, for the screen to act out.
  // Power-ups first, then attacks from last place to first. A player can be hit once a round.
  function playItems(st, plays, rnd) {
    const back = (j, n) => { st.pos[j] = empty(st, j, st.pos[j] - n); };
    const ev = [], hit = [false, false, false, false], fx = seats.map(() => ({}));
    const say = (o) => ev.push(Object.assign({ pos: st.pos.slice() }, o));
    seats.forEach(i => { if (plays[i]) st.hands[i].splice(st.hands[i].indexOf(plays[i].id), 1); });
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

  // what one player rolls: { dice, total, tries } (tries: the Mulligan's two rolls). bonus: from the last mini game
  function roll(f, rnd, bonus = 0) {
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
    return { dice, base: total, total: total + bonus, tries };
  }
  // land on a player and they are knocked back to the closest empty space behind. They get no card and set nothing off
  function bump(st, i) {
    const at = st.pos[i]; if (at < 1 || at >= st.home) return null;
    const who = seats.find(j => j !== i && st.pos[j] === at); if (who === undefined) return null;
    return { who, from: at, to: (st.pos[who] = empty(st, who, at - 1)) };
  }
  // walk total spaces. Returns { from, went, bumped, trap, link }: a trap sends you back, a link is waiting to be played
  function arrive(st, i, total) {
    const from = st.pos[i], went = from + total; st.pos[i] = went;
    if (went >= st.home) return { from, went, home: true };
    const bumped = bump(st, i), trap = st.traps.find(t => t.at === went) || null;
    if (trap) { st.traps.splice(st.traps.indexOf(trap), 1); st.pos[i] = empty(st, i, went - TUNE.trapBack); }
    return { from, went, bumped, trap, link: trap ? null : LINKS.find(l => l.from === went) || null };
  }
  // play a special space. The woods need a roll: 5 or 6 through, 3 or 4 through but miss a turn, 1 or 2 wolves
  function follow(st, i, link, v) {
    if (link.kind === 'woods') { if (v < 5) st.skip[i] = true; if (v < 3) return { moved: false, bumped: null }; }
    st.pos[i] = link.to; return { moved: true, bumped: bump(st, i) };
  }
  const botWoods = (st, i, rnd) => { const next = Math.max(...seats.filter(j => j !== i).map(j => st.pos[j])); return rnd() < (st.pos[i] - next > 8 ? 0.3 : 0.8); };
  // sets for coins: the best one in the hand, or null. Aces count high or low
  function findSet(h) {
    let best = null; const see = (name, cards) => { if (!best || TUNE.coins[name] > best.coins) best = { name, coins: TUNE.coins[name], cards }; };
    for (let a = 0; a < h.length; a++) for (let b = a + 1; b < h.length; b++) {
      if (h[a].r === h[b].r) see('Pair', [h[a], h[b]]);
      for (let c = b + 1; c < h.length; c++) {
        const t = [h[a], h[b], h[c]], r = t.map(x => x.r).sort((x, y) => x - y), run = (r[1] === r[0] + 1 && r[2] === r[1] + 1) || r.join() === '2,3,14', same = t.every(x => x.s === t[0].s);
        if (run && same) see('Straight flush', t); else if (run) see('Straight', t); else if (same) see('Flush', t);
      }
    }
    return best;
  }
  // put cards in a player's hand and turn every set into coins. Returns the sets
  function collect(st, i, cards) {
    const sets = []; st.cards[i].push(...cards);
    for (let s; (s = findSet(st.cards[i]));) { st.cards[i] = st.cards[i].filter(c => !s.cards.includes(c)); st.coins[i] += s.coins; sets.push(s); }
    return sets;
  }
  const here = (st, i) => st.board[st.pos[i]] || null;
  const canBuy = (st, i, id) => st.coins[i] >= ITEMS[id].cost && st.hands[i].length < TUNE.hold;
  const buy = (st, i, id) => { if (!canBuy(st, i, id)) return false; st.coins[i] -= ITEMS[id].cost; st.hands[i].push(id); return true; };
  function botShop(st, i, suit, rnd) { const got = []; for (;;) { const can = SUIT[suit].sells.filter(id => canBuy(st, i, id)); if (!can.length || rnd() < 0.12) return got; const id = can.sort((a, b) => WORTH[b] - WORTH[a])[rnd() < 0.75 ? 0 : can.length - 1]; buy(st, i, id); got.push(id); } }
  // the furthest one home wins; a dead heat goes to a roll-off
  const winners = st => { const top = Math.max(...st.pos); return top < st.home ? [] : seats.filter(i => st.pos[i] === top); };

  // ---------- teams and prizes ----------
  // the color under each player: true red, false black, null for the tavern or bed
  const colors = st => seats.map(i => { const h = here(st, i); return h ? RED(h.shop || h.card.s) : null; });
  // two red and two black: reds against blacks. Anything else: null, everyone for themselves
  function teams(st) { const c = colors(st), red = seats.filter(i => c[i] === true), black = seats.filter(i => c[i] === false); return red.length === 2 && black.length === 2 ? [red, black] : null; }
  const spin = (st, rnd) => (st.last = pick(rnd, GAME_IDS.filter(g => g !== st.last)));
  // scores: more is better. Returns { bonus, place }: what each player adds to their next roll. Ties share the better one
  function judge(t, scores, how) {
    if (t) {
      const v = t.map(w => how === 'best' ? Math.max(...w.map(i => scores[i])) : sum(w.map(i => scores[i]))), tie = Math.abs(v[0] - v[1]) < 1e-9, win = tie ? seats : t[v[0] > v[1] ? 0 : 1];
      return { bonus: seats.map(i => win.includes(i) ? TUNE.team : 0), place: seats.map(i => win.includes(i) ? 0 : 1), tie, team: v };
    }
    const place = seats.map(i => seats.filter(j => scores[j] > scores[i]).length);
    return { bonus: place.map(p => TUNE.solo[p]), place, tie: place.every(p => p === 0) };
  }

  // ---------- computer players on the board ----------
  const wouldEnd = (st, i, n) => { const at = st.pos[i] + n, l = LINKS.find(x => x.from === at); return l && l.kind !== 'woods' ? l.to : at; };
  const WORTH = { auto8: 9, double: 8, custom: 7, rage: 6, shape: 6, treb: 5, siren: 5, shield: 5, swamp: 4, mulligan: 4, pick: 4, jdice: 4, trap: 3, sleeve: 2 };
  function botPlay(st, i, rnd) {
    const can = st.hands[i].filter(id => playable(st, i, id));
    if (!can.length || rnd() < 0.2) return null;
    const id = can.sort((a, b) => WORTH[b] - WORTH[a])[rnd() < 0.7 ? 0 : can.length - 1], a = aims(st, i, id);
    const lead = a.slice().sort((x, y) => st.pos[y] - st.pos[x])[0];
    return { id, target: a.length ? (rnd() < 0.7 ? lead : pick(rnd, a)) : undefined, n: [6, 5, 4, 3, 2, 1].sort((x, y) => wouldEnd(st, i, y) - wouldEnd(st, i, x))[0] };
  }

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
  // steal[i]: whom i robs, or null to guard. Everyone grabs at once from the five cards their victim holds after the swap.
  // A guarded hand cannot be robbed. Robbed more than once: draw back up to five. Six cards: the best five count.
  function stealAll(hands, steal, d, rnd) {
    const out = hands.map(h => h.slice()), drew = [0, 0, 0, 0];
    const took = seats.map(i => steal[i] === null || steal[steal[i]] === null ? null : out[steal[i]].splice(int(rnd, out[steal[i]].length), 1)[0]);
    seats.forEach(i => { if (took[i]) out[i].push(took[i]); });
    seats.forEach(i => { while (out[i].length < 5) { out[i].push(d.pop()); drew[i]++; } });
    return { hands: out, took, drew };
  }
  const botSteal = (rnd, i, h) => { const c = bestHand(h).cat; return rnd() < (c >= 3 ? 0.85 : c === 2 ? 0.45 : c === 1 ? 0.12 : 0) ? null : pick(rnd, seats.filter(j => j !== i)); };

  // Potluck Hold'em: the best five of your two cards and the five in the middle
  function best7(cards) { let b = { v: -1 }; const n = cards.length; const go = (from, take) => { if (take.length === 5) { const r = rank5(take); if (r.v > b.v) b = { v: r.v, cat: r.cat, name: HANDS[r.cat], cards: take }; return; } for (let i = from; i <= n - (5 - take.length); i++) go(i + 1, take.concat(cards[i])); }; go(0, []); return b; }
  const keepWorth = (a, b) => (a.r === b.r ? 40 + a.r * 2 : 0) + Math.max(a.r, b.r) * 1.2 + Math.min(a.r, b.r) * 0.6 + (a.s === b.s ? 5 : 0) + (Math.abs(a.r - b.r) === 1 ? 4 : Math.abs(a.r - b.r) === 2 ? 2 : 0);
  // which of three cards a sensible player throws in the middle
  const botThrow = h => [0, 1, 2].map(k => { const [a, b] = h.filter((_, i) => i !== k); return [keepWorth(a, b), k]; }).sort((x, y) => y[0] - x[0])[0][1];

  // Liar's Cup. A claim is { n, f }: at least n dice showing f under all the cups. The next must be more dice, or as many of a higher face
  const higher = (a, b) => !b || a.n > b.n || (a.n === b.n && a.f > b.f);
  const countDice = (cups, f) => sum(cups.map(c => c.filter(x => x === f).length));
  function odds(k, n) { if (k <= 0) return 1; let p = 0; for (let i = k; i <= n; i++) { let c = 1; for (let j = 0; j < i; j++) c = c * (n - j) / (j + 1); p += c * Math.pow(1 / 6, i) * Math.pow(5 / 6, n - i); } return p; }
  // what a computer player says: a claim, or null to call the last one a lie
  function botClaim(mine, last, rnd) {
    const others = TUNE.cupDice * 3, sure = c => odds(c.n - mine.filter(x => x === c.f).length, others);
    if (last && (last.n >= TUNE.cupDice * 4 || sure(last) < 0.2 + rnd() * 0.2)) return null;
    const can = []; for (let n = last ? last.n : 1; n <= (last ? last.n + 1 : 3); n++) for (let f = 1; f <= 6; f++) if (higher({ n, f }, last) && n <= TUNE.cupDice * 4) can.push({ n, f });
    const c = can.map(x => [sure(x) + x.n * 0.13 + rnd() * 0.3, x]).sort((a, b) => b[0] - a[0])[0][1];
    return last && sure(c) < 0.12 && rnd() < 0.7 ? null : c;
  }

  // Tavern Golf: ten kinds of card, four of each. Two of a kind cancel out, unless they are good for you
  const GOLF = [['ace', 'The Ace', -2], ['eagle', 'The Eagle', -1], ['birdie', 'The Birdie', 0], ['fairway', 'The Fairway', 1], ['putter', 'The Putter', 2], ['rough', 'The Rough', 3], ['windmill', 'The Windmill', 4], ['bunker', 'The Bunker', 5], ['water', 'Water Hazard', 6], ['goose', 'The Goose', 8]].map(g => ({ id: g[0], name: g[1], v: g[2] }));
  const golfDeck = rnd => shuffle(rnd, GOLF.flatMap((_, k) => [k, k, k, k]));
  const golfScore = h => sum([...new Set(h)].map(k => { const n = h.filter(x => x === k).length; return GOLF[k].v > 0 ? (n % 2) * GOLF[k].v : n * GOLF[k].v; }));
  // known[i]: has this player seen their card i? Returns the place to swap the offered card into, or -1 to pass
  function botGolf(h, known, k, rnd) {
    const guess = 2.6, worth = c => { const seen = c.filter(x => x !== null); return golfScore(seen) + guess * (c.length - seen.length); }, now = h.map((x, i) => known[i] ? x : null);
    let best = [worth(now) - 0.4 - rnd() * 0.4, -1]; for (let i = 0; i < 4; i++) { const t = now.slice(); t[i] = k; const w = worth(t); if (w < best[0]) best = [w, i]; } return best[1];
  }

  // Greedy Goblin: roll or bank
  const botGreed = (rnd, points, nerve, best) => points < Math.max(nerve, best < 40 ? Math.min(26, best + 1) * 0.8 : 0);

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

  const api = { TUNE, SUITS, SUIT, RED, SHOPS, LINKS, CHARS, ITEMS, ITEM_IDS, ATTACKS, GAMES, GAME_IDS, BETS, HANDS, GOLF, seats, seeded, int, pick, shuffle, sum,
    newMatch, cell, standing, place, aims, playable, playItems, empty, roll, bump, arrive, follow, botWoods, findSet, collect, here, canBuy, buy, botShop, winners, colors, teams, spin, judge, wouldEnd, botPlay, WORTH,
    deck, face, rank5, bestHand, botSwap, stealAll, botSteal, best7, botThrow, higher, countDice, odds, botClaim, golfDeck, golfScore, botGolf, botGreed,
    count21, natural, pay21, bot21, botBet21, hiloOdds, botHilo, hits, paid, settle, botDice };
  if (typeof window !== 'undefined') window.MOTLEY_STUMBLE = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
