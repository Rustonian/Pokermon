// Motley Doodle: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// Four players race home from the tavern along 60 spaces. Each turn everybody pulls a clue from the bucket and doodles
// it, then gets one short look at each of the other three doodles and types what it is. You earn a dice for every doodle
// you guess and a dice for every player who guesses yours, six at most. The dice only go from 1 to 3. Everyone may play
// one item in secret, then players roll all their dice at once and move, in turn order. First one into bed wins, and the
// match stops right there.
//
// The words and how they are checked are in words.js. Nothing in this file is loaded by the card game.
(function () {
  const TUNE = {
    spaces: 60,          // spaces between the tavern (0) and bed (spaces + 1)
    faces: [1, 1, 2, 2, 3, 3],
    jester: [1, 1, 1, 1, 1, 3],
    drawSecs: 10,        // from the moment the pen touches the paper
    lookSecs: 12,        // how long a doodle stays open
    typeSecs: 5,         // extra time to finish typing after it folds up
    hold: 3,             // items a player can hold
    start: 1,            // random items everyone starts with
    auto: 12, rage: 4,
    trapBack: 4, trebBack: 4, trebReach: 1, sirenBack: 6, shapeReach: 12,
    botGuess: 0.6,       // computer players cannot see: this is how often they get a doodle right
  };
  const SUITS = ['C', 'S', 'D', 'H'];
  // the four shops and what they stock
  const SUIT = {
    C: { mark: '\u2663\uFE0E', shop: "The War Orc's Armory", color: '#2c7a4b', sells: ['treb', 'trap', 'shield'] },
    S: { mark: '\u2660\uFE0E', shop: "The Goblin's Stall", color: '#3d4f9e', sells: ['pick', 'shape', 'jdice', 'cut'] },
    D: { mark: '\u2666\uFE0E', shop: 'The Dice Maker', color: '#d9822b', sells: ['double', 'custom', 'auto', 'mulligan'] },
    H: { mark: '\u2665\uFE0E', shop: 'The Tavern Cart', color: '#c23a2c', sells: ['rage', 'swamp', 'siren'] },
  };
  // the printed board, the same places as Motley Stumble
  const SHOPS = { 6: 'S', 13: 'D', 19: 'C', 27: 'H', 33: 'S', 41: 'D', 47: 'C', 55: 'H' };
  const LINKS = [{ from: 5, to: 16, kind: 'ladder' }, { from: 21, to: 34, kind: 'woods' }, { from: 26, to: 38, kind: 'cart' }, { from: 24, to: 14, kind: 'mud' }, { from: 40, to: 29, kind: 'rock' }, { from: 50, to: 42, kind: 'goose' }];
  const CHARS = [
    ['wizard', 'Dark Wizard', '1f9d9'], ['witch', 'Red Mage', '1f9d9-200d-2640'], ['pixie', 'Pixie', '1f9da'], ['elf', 'Elf', '1f9dd'],
    ['zombie', 'Zombie', '1f9df'], ['frogzilla', 'Frogzilla', '1f438'], ['cats', 'Feral Cats', '1f408-200d-2b1b'], ['oracle', 'Oracle', '1f52e'],
    ['rat', 'Street Rat', '1f400'], ['grendel', 'Grendel', '1f608'], ['turtle', 'Giant Turtle', '1f422'], ['ghost', 'Ghost', '1f47b'],
  ].map(c => ({ id: c[0], name: c[1], art: c[2] }));

  // aim: 'any' (any other player), 'ahead' (someone ahead of you), 'near' (ahead, within shapeReach)
  const ITEMS = {
    double:  { name: 'Double Dice', art: '1f3b2', text: 'Roll twice as many dice as you earned' },
    custom:  { name: 'Custom Dice', art: '1f3af', text: 'Pick 1, 2 or 3 when you roll. All your dice show it' },
    auto:    { name: 'Auto 12', art: '1f340', text: 'Move 12, even if you earned no dice' },
    rage:    { name: 'Rage Draught', art: '1f37a', text: '+4 to your roll' },
    mulligan:{ name: 'Mulligan', art: '1f504', text: 'Roll all your dice twice, keep the better roll' },
    shield:  { name: 'Mirror Shield', art: '1fa9e', text: 'Bounces the next attack back. Stays up until you are hit' },
    cut:     { name: 'Cut in Line', art: '1f5e1', text: 'Pick a new turn order. It lasts until someone cuts again' },
    pick:    { name: 'Goblin Pickpocket', art: '1f47a', attack: true, aim: 'any', text: 'Steal a random item' },
    swamp:   { name: 'Swamp Ale', art: '1f974', attack: true, aim: 'any', text: 'Halve their whole roll' },
    trap:    { name: 'Booby Trap', art: '1faa4', attack: true, text: 'Leave it on your space. The next to land there goes back 4' },
    treb:    { name: 'Trebuchet', art: '1faa8', attack: true, aim: 'any', text: 'Everyone on or beside their space goes back 4' },
    jdice:   { name: "Jester's Dice", art: '1f0cf', attack: true, aim: 'any', text: 'All their dice are 1, 1, 1, 1, 1, 3' },
    siren:   { name: "Siren's Song", art: '1f9dc-200d-2640', attack: true, aim: 'ahead', text: 'Pull someone ahead of you back 6' },
    shape:   { name: 'Shapeshifter', art: '1f3ad', attack: true, aim: 'near', text: 'Swap places with someone up to 12 ahead' },
  };
  const ITEM_IDS = Object.keys(ITEMS);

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
  // st is plain data, so a match can be saved or sent to another player as it is
  function newMatch(rnd) {
    const four = f => seats.map(f);
    return { pos: four(() => 0), hands: four(() => Array.from({ length: TUNE.start }, () => pick(rnd, ITEM_IDS))), skip: four(() => false), shield: four(() => false), order: seats.slice(), traps: [], turn: 0, home: TUNE.spaces + 1 };
  }
  // a normal dice each, highest goes first, ties roll again. Returns { order, rounds }: rounds is what was thrown,
  // [{ who: [seats], dice: [numbers] }]
  function rollOrder(rnd) {
    const rounds = [];
    const sort = who => {
      if (who.length < 2) return who;
      const dice = who.map(() => 1 + int(rnd, 6)); rounds.push({ who, dice });
      return [6, 5, 4, 3, 2, 1].flatMap(n => { const same = who.filter((_, k) => dice[k] === n); return same.length === who.length ? sort(same) : same.length > 1 ? sort(same) : same; });
    };
    return { order: sort(seats.slice()), rounds };
  }
  const standing = st => seats.slice().sort((a, b) => st.pos[b] - st.pos[a]);

  // ---------- doodles to dice ----------
  // right[i][j]: did player i guess player j's doodle? A dice for each one you guess, and one for each who guesses yours
  const earn = right => seats.map(i => seats.filter(j => j !== i && right[i][j]).length + seats.filter(j => j !== i && right[j][i]).length);

  // ---------- items ----------
  const aims = (st, i, id) => {
    const aim = ITEMS[id].aim; if (!aim) return [];
    return seats.filter(j => j !== i && (aim === 'any' || (st.pos[j] > st.pos[i] && (aim !== 'near' || st.pos[j] - st.pos[i] <= TUNE.shapeReach))));
  };
  // a player who is missing a turn cannot use up a dice item; the trap needs a real space under it
  const playable = (st, i, id) => st.skip[i] && !ITEMS[id].attack && id !== 'shield' && id !== 'cut' ? false : id === 'trap' ? st.pos[i] > 0 && !st.traps.some(t => t.at === st.pos[i]) : id === 'shield' ? !st.shield[i] : !ITEMS[id].aim || aims(st, i, id).length > 0;
  // one player to a space: the closest empty space to n, looking backward from it
  const empty = (st, i, n) => { n = Math.max(0, n); while (n > 0 && seats.some(j => j !== i && st.pos[j] === n)) n--; return n; };

  // plays[i]: null or { id, target, order }. Changes st and returns what happened, in order, for the screen to act out.
  // Power-ups first, then attacks from last place to first. A player can be hit once a turn.
  function playItems(st, plays, rnd) {
    const back = (j, n) => { st.pos[j] = empty(st, j, st.pos[j] - n); };
    const ev = [], hit = [false, false, false, false], fx = seats.map(() => ({}));
    const say = (o) => ev.push(Object.assign({ pos: st.pos.slice(), order: st.order.slice() }, o));
    seats.forEach(i => { if (plays[i]) st.hands[i].splice(st.hands[i].indexOf(plays[i].id), 1); });
    for (const i of st.order.slice()) {
      const p = plays[i]; if (!p || ITEMS[p.id].attack) continue;
      if (p.id === 'shield') st.shield[i] = true; else if (p.id === 'cut') st.order = p.order.slice(); else fx[i].power = p.id;
      say({ who: i, id: p.id, out: 'on' });
    }
    for (const i of standing(st).reverse()) {
      const p = plays[i]; if (!p || !ITEMS[p.id].attack) continue;
      if (p.id === 'trap') { if (st.pos[i] > 0 && !st.traps.some(t => t.at === st.pos[i])) { st.traps.push({ at: st.pos[i], by: i }); say({ who: i, id: 'trap', out: 'set' }); } else say({ who: i, id: 'trap', out: 'miss' }); continue; }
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

  // what one player rolls with n dice: { dice, total, tries }. tries: the Mulligan's two rolls. f.n: the Custom Dice pick
  function roll(f, rnd, n) {
    const d = () => pick(rnd, f.jdice ? TUNE.jester : TUNE.faces), many = k => Array.from({ length: k }, d);
    let dice = [], total, tries = null;
    if (f.power === 'auto') total = TUNE.auto;
    else {
      dice = f.power === 'custom' ? Array(n).fill(f.n) : many(f.power === 'double' ? n * 2 : n);
      if (f.power === 'mulligan' && n) { tries = [dice, many(n)]; if (sum(tries[1]) > sum(dice)) dice = tries[1]; }
      total = sum(dice);
    }
    if (f.swamp) total = Math.ceil(total / 2);
    if (f.power === 'rage') total += TUNE.rage;
    return { dice, total, tries };
  }

  // ---------- moving ----------
  // land on a player and they are knocked back to the closest empty space behind, and set nothing off
  function bump(st, i) {
    const at = st.pos[i]; if (at < 1 || at >= st.home) return null;
    const who = seats.find(j => j !== i && st.pos[j] === at); if (who === undefined) return null;
    return { who, from: at, to: (st.pos[who] = empty(st, who, at - 1)) };
  }
  // walk total spaces. Returns { from, went, bumped, trap, link, shop }: a trap sends you back, a link is waiting to be played
  function arrive(st, i, total) {
    const from = st.pos[i], went = from + total;
    if (!total) return { from, went, bumped: null, trap: null, link: null, shop: null };
    st.pos[i] = Math.min(went, st.home);
    if (went >= st.home) return { from, went: st.home, home: true };
    const bumped = bump(st, i), trap = st.traps.find(t => t.at === went) || null;
    if (trap) { st.traps.splice(st.traps.indexOf(trap), 1); st.pos[i] = empty(st, i, went - TUNE.trapBack); }
    return { from, went, bumped, trap, link: trap ? null : LINKS.find(l => l.from === went) || null, shop: trap ? null : SHOPS[went] || null };
  }
  // play a special space. The woods need a normal dice: 5 or 6 through, 3 or 4 through but miss a turn, 1 or 2 wolves
  function follow(st, i, link, v) {
    if (link.kind === 'woods') { if (v < 5) st.skip[i] = true; if (v < 3) return { moved: false, bumped: null }; }
    st.pos[i] = link.to; return { moved: true, bumped: bump(st, i) };
  }
  // an item into the pockets if there is room
  const give = (st, i, id) => st.hands[i].length < TUNE.hold && !!st.hands[i].push(id);
  // pockets full: keep the new item and drop one (drop may be the new one itself)
  const keep = (st, i, id, drop) => { const all = st.hands[i].concat(id); all.splice(all.lastIndexOf(drop), 1); st.hands[i] = all; return drop !== id; };
  const winner = st => { const w = seats.find(i => st.pos[i] >= st.home); return w === undefined ? null : w; };

  // ---------- computer players ----------
  const WORTH = { double: 9, auto: 9, custom: 7, rage: 6, shape: 7, siren: 6, mulligan: 5, treb: 5, shield: 5, swamp: 5, cut: 4, pick: 4, jdice: 4, trap: 3 };
  const wouldEnd = (st, i, n) => { const at = st.pos[i] + n, l = LINKS.find(x => x.from === at); return l && l.kind !== 'woods' ? l.to : at; };
  const botCustom = (st, i, n) => [3, 2, 1].sort((a, b) => wouldEnd(st, i, b * n) - wouldEnd(st, i, a * n))[0];
  const botWoods = (st, i, rnd) => { const next = Math.max(...seats.filter(j => j !== i).map(j => st.pos[j])); return rnd() < (st.pos[i] - next > 8 ? 0.3 : 0.7); };
  const botDrop = (st, i, id) => st.hands[i].concat(id).sort((a, b) => WORTH[a] - WORTH[b])[0];
  const botShop = (suit, rnd) => { const can = SUIT[suit].sells.slice().sort((a, b) => WORTH[b] - WORTH[a]); return rnd() < 0.6 ? can[0] : pick(rnd, can); };
  // first in line, then whoever is furthest behind
  const botOrder = (st, i) => [i, ...standing(st).reverse().filter(j => j !== i)];
  function botPlay(st, i, rnd) {
    const can = st.hands[i].filter(id => playable(st, i, id) && (id !== 'cut' || st.order[0] !== i));
    if (!can.length || rnd() < 0.3) return null;
    const id = can.sort((a, b) => WORTH[b] - WORTH[a])[rnd() < 0.7 ? 0 : can.length - 1], a = aims(st, i, id);
    const lead = a.slice().sort((x, y) => st.pos[y] - st.pos[x])[0];
    return { id, target: a.length ? (rnd() < 0.7 ? lead : pick(rnd, a)) : undefined, order: id === 'cut' ? botOrder(st, i) : undefined };
  }

  const api = { TUNE, SUITS, SUIT, SHOPS, LINKS, CHARS, ITEMS, ITEM_IDS, WORTH, seats, seeded, int, pick, shuffle, sum,
    newMatch, rollOrder, cell, standing, earn, aims, playable, playItems, empty, roll, bump, arrive, follow, give, keep, winner,
    wouldEnd, botCustom, botWoods, botDrop, botShop, botOrder, botPlay };
  if (typeof window !== 'undefined') window.MOTLEY_DOODLE = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
