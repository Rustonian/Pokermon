// Grand Pip Falls (it was Full House until Dec 31): the rules, with no screen. Falling pieces of two or three playing cards land on a board five cards wide,
// so every full row is a poker hand. A pair or better clears. A row with nothing in it turns to stone. Two pair or
// better breaks stone; a full house or better breaks all of it. Every 52 cards is a new level: faster, and stone rises.
// Pieces come loose when they land: each card drops to the bottom of its own column, so there are never holes.
// Two extras (Dec 31), each a single piece that shows in NEXT, about one piece in 17 between them:
//   the Joker is wild: in its row it counts as whatever card makes the best hand, short of a royal flush.
//   the Barrel rides its column down, breaks the top row of stone and is gone. With no stone on the board it knocks
//   away the card it lands on instead.
(function (root) {
  'use strict';
  const W = 5, H = 10;
  const TUNE = {
    fall: [0.80, 0.70, 0.61, 0.53, 0.46, 0.40, 0.35, 0.31, 0.27, 0.24, 0.21, 0.18, 0.15, 0.12, 0.10, 0.08], // seconds per row, by level
    softFall: 0.045, lock: 0.40,      // how long a piece rests before it comes loose
    stoneBonus: 50, deckBonus: 200,
    joker: 0.03, barrel: 0.03,        // how often a piece is one of the extras
    rise: l => (l < 3 ? 1 : l < 7 ? 2 : 3), // every new deck pushes this many rows of stone up from the floor
  };
  // name, points, and how many rows of stone it breaks
  const HANDS = {
    high: ['Nothing', 0, 0], pair: ['Pair', 100, 0], two: ['Two pair', 250, 1], three: ['Three of a kind', 400, 1], straight: ['Straight', 600, 2],
    flush: ['Flush', 700, 2], full: ['Full house', 1500, 99], four: ['Four of a kind', 2500, 99], sflush: ['Straight flush', 5000, 99], royal: ['Royal flush', 10000, 99],
  };
  const ORDER = Object.keys(HANDS);
  // each piece turned four ways: where its cards sit, as [column, row], from its top left corner
  const SHAPES = {
    two: [[[0, 0], [1, 0]], [[0, 0], [0, 1]], [[1, 0], [0, 0]], [[0, 1], [0, 0]]],
    bar: [[[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]], [[2, 0], [1, 0], [0, 0]], [[0, 2], [0, 1], [0, 0]]],
    bend: [[[0, 0], [0, 1], [1, 1]], [[1, 0], [0, 0], [0, 1]], [[1, 1], [1, 0], [0, 0]], [[0, 1], [1, 1], [1, 0]]],
    one: [[[0, 0]], [[0, 0]], [[0, 0]], [[0, 0]]],   // a Joker or a Barrel
  };

  // a card is { r: 2..14 (11 jack, 12 queen, 13 king, 14 ace), s: 0..3 (spade, heart, diamond, club), id }
  function shuffled(rnd, deck) {
    const d = []; for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s, id: deck * 52 + s * 13 + r - 2 });
    for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = d[i]; d[i] = d[j]; d[j] = t; }
    return d;
  }
  // what five cards make. Two decks can meet on the board, so five of a kind counts as four.
  // A Joker ({ joker: true }) stands for whichever card makes the most of the row, but never completes a royal flush.
  function hand(cards) {
    const j = cards.findIndex(c => c.joker);
    if (j >= 0) {
      let best = 'high';
      for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) {
        const c = cards.slice(); c[j] = { r, s }; let h = hand(c); if (h === 'royal') h = 'sflush';
        if (ORDER.indexOf(h) > ORDER.indexOf(best)) best = h;
      }
      return best;
    }
    const n = {}; for (const c of cards) n[c.r] = (n[c.r] || 0) + 1;
    const k = Object.values(n).sort((a, b) => b - a), rs = cards.map(c => c.r).sort((a, b) => a - b);
    const flush = cards.every(c => c.s === cards[0].s);
    const straight = k.length === 5 && (rs[4] - rs[0] === 4 || (rs[4] === 14 && rs[3] === 5));
    if (straight && flush) return rs[0] === 10 ? 'royal' : 'sflush';
    if (k[0] >= 4) return 'four';
    if (k[0] === 3 && k[1] === 2) return 'full';
    return flush ? 'flush' : straight ? 'straight' : k[0] === 3 ? 'three' : k[0] === 2 && k[1] === 2 ? 'two' : k[0] === 2 ? 'pair' : 'high';
  }

  function newGame(rnd) {
    const s = { grid: Array.from({ length: H }, () => Array(W).fill(null)), stones: 0, deck: [], decks: 0, left: 52, level: 1, score: 0, hands: 0, broken: 0, best: 'high',
      piece: null, next: null, t: 0, rest: 0, over: false, events: [], rnd: rnd || Math.random };
    s.next = draw(s); spawn(s); return s;
  }
  function take(s) { if (!s.deck.length) s.deck = shuffled(s.rnd, s.decks++); return s.deck.pop(); }
  function draw(s) {
    // the extras never come two in a row, and not in the first few pieces of a game
    s.drawn = (s.drawn || 0) + 1; const x = s.drawn > 5 && !s.lastExtra ? s.rnd() : 1; s.lastExtra = x < TUNE.joker + TUNE.barrel;
    if (s.lastExtra) return { kind: 'one', turn: 0, free: true, cards: [x < TUNE.joker ? { joker: true, id: 'j' + s.drawn } : { barrel: true, id: 'b' + s.drawn }] };
    const kind = s.rnd() < 0.5 ? 'two' : s.rnd() < 0.5 ? 'bar' : 'bend';
    return { kind, turn: 0, cards: SHAPES[kind][0].map(() => take(s)) };
  }
  function cells(p) { return SHAPES[p.kind][p.turn].map(([x, y], i) => ({ x: p.x + x, y: p.y + y, card: p.cards[i] })); }
  function fits(s, p) { return cells(p).every(c => c.x >= 0 && c.x < W && c.y < H && (c.y < 0 || !s.grid[c.y][c.x])); }
  function spawn(s) {
    const p = s.next; p.x = p.kind === 'bar' ? 1 : p.kind === 'two' ? 1 : 1; p.y = 0; s.next = draw(s); s.t = 0; s.rest = 0;
    if (!p.free) s.left -= p.cards.length;   // the extras are not cards of the deck
    if (s.left <= 0) { s.left += 52; s.level++; s.score += TUNE.deckBonus; rise(s, TUNE.rise(s.level)); }
    s.piece = p;
    if (!fits(s, p)) { s.piece = null; s.over = true; s.fallen = p; s.events.push({ type: 'over', score: s.score }); }
  }
  function rise(s, n) {
    const junk = () => { let c; do c = shuffled(s.rnd, 900).slice(0, W); while (hand(c) !== 'high'); return c; };
    for (let i = 0; i < n; i++) { if (s.grid[0].some(Boolean)) break; s.grid.shift(); const r = junk(); r.stone = true; s.grid.push(r); s.stones++; }
    s.events.push({ type: 'level', level: s.level, points: TUNE.deckBonus, rows: n });
  }
  function move(s, d) {
    if (!s.piece || s.over) return false; const p = Object.assign({}, s.piece, { x: s.piece.x + d });
    if (!fits(s, p)) return false; s.piece = p; s.events.push({ type: 'move' }); return true;
  }
  // turns the piece; beside a wall or a stack it shifts over (or up a row) to make room
  function turn(s, d) {
    if (!s.piece || s.over) return false;
    const t = (s.piece.turn + (d || 1) + 4) % 4;
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [0, -1], [-1, -1], [1, -1], [0, -2]]) {
      const p = Object.assign({}, s.piece, { turn: t, x: s.piece.x + dx, y: s.piece.y + dy });
      if (fits(s, p)) { s.piece = p; s.rest = Math.min(s.rest, TUNE.lock * 0.5); s.events.push({ type: 'turn' }); return true; }
    }
    return false;
  }
  function height(s, x) { let y = H; while (y > 0 && s.grid[y - 1][x]) y--; return y; } // the first taken row of a column (H when empty)
  // where each card of the piece would end up, lowest first
  function landing(s, p) {
    p = p || s.piece; if (!p) return [];
    const top = []; for (let x = 0; x < W; x++) top[x] = height(s, x);
    return cells(p).sort((a, b) => b.y - a.y).map(c => ({ x: c.x, y: --top[c.x], from: c.y, card: c.card }));
  }
  function drop(s) { if (!s.piece || s.over) return; s.events.push({ type: 'drop' }); lock(s); }
  function lock(s) {
    const land = landing(s); s.piece = null;
    if (land.some(c => c.y < 0)) { s.over = true; s.events.push({ type: 'over', score: s.score }); return; }
    if (land[0].card.barrel) { barrel(s, land[0]); spawn(s); return; }
    for (const c of land) s.grid[c.y][c.x] = c.card;
    s.events.push({ type: 'land', cards: land });
    settle(s); spawn(s);
  }
  // the Barrel has come down column c.x and would rest at row c.y: it breaks the top row of stone, or with none knocks away the card under it
  function barrel(s, c) {
    s.barrels = (s.barrels || 0) + 1;
    const top = s.grid.findIndex(r => r.stone);
    if (top >= 0) {
      const before = s.grid; before[top].gone = true; s.broken++; s.score += TUNE.stoneBonus;
      s.grid = before.filter(r => !r.gone); while (s.grid.length < H) s.grid.unshift(Array(W).fill(null));
      s.stones = s.grid.filter(r => r.stone).length;
      s.events.push({ type: 'barrel', x: c.x, y: c.y, from: c.from }, { type: 'rows', rows: [], smashed: [top], points: TUNE.stoneBonus, before });
    } else {
      const under = c.y + 1 < H ? s.grid[c.y + 1][c.x] : null;
      if (under) s.grid[c.y + 1][c.x] = null;
      s.events.push({ type: 'barrel', x: c.x, y: c.y, from: c.from, knocked: under ? { x: c.x, y: c.y + 1, card: under } : null });
    }
  }
  // full rows: score them, clear them, turn the empty-handed ones to stone, break stone
  function settle(s) {
    const rows = []; for (let y = H - 1; y >= 0; y--) if (!s.grid[y].stone && s.grid[y].every(Boolean)) rows.push({ y, cards: s.grid[y].slice(), hand: hand(s.grid[y]) });
    if (!rows.length) return;
    const wins = rows.filter(r => r.hand !== 'high'); let points = 0, breaks = 0;
    for (const r of rows) if (r.hand === 'high') { s.grid[r.y].stone = true; }
    for (const r of wins) {
      r.points = HANDS[r.hand][1] * wins.length; points += r.points; breaks += HANDS[r.hand][2]; s.hands++; // two hands in one drop: both pay double
      if (ORDER.indexOf(r.hand) > ORDER.indexOf(s.best)) s.best = r.hand;
      s.grid[r.y].gone = true;
    }
    const smashed = [];
    for (let y = 0; y < H && breaks > 0; y++) if (s.grid[y].stone) { s.grid[y].gone = true; smashed.push(y); breaks--; } // the top stone goes first
    points += smashed.length * TUNE.stoneBonus; s.broken += smashed.length; s.score += points;
    const before = s.grid;
    s.grid = before.filter(r => !r.gone); while (s.grid.length < H) s.grid.unshift(Array(W).fill(null));
    s.stones = s.grid.filter(r => r.stone).length;
    s.events.push({ type: 'rows', rows, smashed, points, before });
  }
  function step(s, dt, input) {
    if (s.over || !s.piece) return;
    const down = Object.assign({}, s.piece, { y: s.piece.y + 1 });
    if (fits(s, down)) {
      s.t += dt; const wait = Math.min(input && input.down ? TUNE.softFall : 9, TUNE.fall[Math.min(s.level, TUNE.fall.length) - 1]);
      if (s.t >= wait) { s.t = 0; s.piece = down; s.rest = 0; }
    } else { s.t = 0; s.rest += dt; if (s.rest >= (input && input.down ? 0.12 : TUNE.lock)) lock(s); }
  }
  const G = { W, H, TUNE, HANDS, ORDER, SHAPES, hand, newGame, cells, fits, move, turn, drop, landing, height, step };
  if (typeof module !== 'undefined') module.exports = G; else root.FULL_HOUSE = G;
})(this);
