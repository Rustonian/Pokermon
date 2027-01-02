// Motley52 safety checks. Run before every merge:
//
//   node tests/run.js         quick run (about a minute)
//   node tests/run.js full    long run (several minutes)
//
// It plays thousands of games with the real rules (engine.js) and the real computer player (ai.js)
// and stops with a list of problems if anything breaks. It does not open a browser, so it checks
// the rules, not the screen: taps, pop-ups, sounds, accounts and online play are not covered.
//
// Nothing here is loaded by the game. The folder can be deleted without affecting the site.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const E = require(path.join(ROOT, 'engine.js'));
const AI = require(path.join(ROOT, 'ai.js'));
const D = E.DATA;
const FULL = process.argv.includes('full');
const N = FULL ? { games: 500, chaos: 400, reload: 150 } : { games: 120, chaos: 100, reload: 40 };

const problems = [];
let checks = 0;
function fail(where, msg) { if (problems.length < 40) problems.push(where + ': ' + msg); }
function ok(cond, where, msg) { checks++; if (!cond) fail(where, msg); return !!cond; }

// every game uses its own seeded dice, so a failing game number can be played again exactly
function seeded(seed) {
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const realRandom = Math.random;

// ---------- 1. version numbers ----------
// The same build number has to be in index.html, emoji.js and version.json, or players get a mix of old and new files.
function versions() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const vs = [...html.matchAll(/\?v=(\d+)/g)].map(m => m[1]);
  ok(vs.length > 0 && new Set(vs).size === 1, 'versions', 'index.html has mixed ?v= numbers: ' + [...new Set(vs)].join(', '));
  const emo = (fs.readFileSync(path.join(ROOT, 'emoji.js'), 'utf8').match(/var V = '(\d+)'/) || [])[1];
  ok(emo === vs[0], 'versions', `emoji.js V is ${emo}, index.html is ${vs[0]}`);
  const pok = [...fs.readFileSync(path.join(ROOT, 'poker/index.html'), 'utf8').matchAll(/\?v=(\d+)/g)].map(m => m[1]); ok(pok.length && pok.every(x => x === vs[0]), 'versions', `poker/index.html is ${[...new Set(pok)].join(', ')}, index.html is ${vs[0]}`);
  let vj = null; try { vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).v; } catch (e) { }
  ok(String(vj) === vs[0], 'versions', `version.json is ${vj}, index.html is ${vs[0]}`);
  const map = JSON.parse((fs.readFileSync(path.join(ROOT, 'emoji.js'), 'utf8').match(/var MAP = (\{.*?\});/) || [0, '{}'])[1]);
  for (const k of Object.keys(map)) ok(fs.existsSync(path.join(ROOT, 'emoji', map[k] + (/-mint$/.test(map[k]) ? '.webp' : '.svg'))), 'emoji', `${k} points at a picture that is missing: emoji/${map[k]}`);
  for (const m of html.matchAll(/src="([a-z]+\.js)\?v=/g)) ok(fs.existsSync(path.join(ROOT, m[1])), 'versions', m[1] + ' is in index.html but not in the repo');
  // a merge once dropped the GIF picker's whole block of styles, and the button seemed dead (Dec 23 to 24)
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  for (const c of ['gifpick', 'gifgrid', 'gifhead', 'gifbtn', 'cgif']) ok(css.includes('.' + c), 'styles', `style.css has lost .${c}`);
  return vs[0];
}

// ---------- 2. card data ----------
function data() {
  const ids = new Set();
  for (const p of D.PLAYERS) {
    ok(!ids.has(p.id), 'data', 'two Players share the id ' + p.id); ids.add(p.id);
    ok(D.CLASSES[p.cls], 'data', p.id + ' has an unknown class ' + p.cls);
    ok(p.hp > 0 && p.hp % 10 === 0, 'data', p.id + ' has odd HP ' + p.hp);
    ok(Array.isArray(p.attacks) && p.attacks.length > 0, 'data', p.id + ' has no attacks');
    for (const a of p.attacks || []) ok(a.name && a.total >= a.min, 'data', `${p.id} / ${a.name}: class minimum is more than the total`);
  }
  const aids = new Set();
  for (const a of D.ACTIVITIES) { ok(!aids.has(a.id), 'data', 'two Activity cards share the id ' + a.id); aids.add(a.id); ok(a.copies > 0 && a.text, 'data', a.id + ' needs copies and text'); }
}

// ---------- 3. what must be true after every single move ----------
const ACT_TOTAL = D.ACTIVITIES.reduce((n, a) => n + a.copies, 0);
function invariants(st, where) {
  const cards = [...st.deck, ...st.discard];
  if (st.tally && st.phase !== 'draft' && st.phase !== 'setup' && !(st.pending || []).some(x => x.type === 'crystal')) ok(st.deck.length > 0 || st.tally.every(t => t.dk), where, 'the draw pile is empty but the Full Deck badge was not noted');
  if (st.tally) ok(!!st.tally[0].dk === !!st.tally[1].dk, where, 'the Full Deck badge is noted for one player only');
  const acts = [...st.actDeck, ...st.actDiscard];
  for (const P of st.players) {
    cards.push(...P.hand); acts.push(...P.acts, ...(P.traps || []));
    for (const c of Object.values(P.chars)) cards.push(...c.energy);
  }
  for (const pd of st.pending) if (pd.type === 'crystal') cards.push(...pd.cards);
  ok(cards.length === 52 && !cards.some(c => c.r === 'JK') && new Set(cards.map(c => c.id)).size === 52, where, `playing cards: ${cards.length} found, ${new Set(cards.map(c => c.id)).size} different (should be 52, no Jokers)`);
  ok(acts.length === ACT_TOTAL && new Set(acts.map(c => c.id)).size === ACT_TOTAL, where, `Activity cards: ${acts.length} found (should be ${ACT_TOTAL})`);
  st.players.forEach((P, p) => {
    const spots = [P.arena, ...P.bench, ...P.ko].filter(Boolean);
    ok(spots.length === Object.keys(P.chars).length && new Set(spots).size === spots.length && spots.every(i => P.chars[i]), where, `seat ${p}: a Player is in two places or nowhere`);
    for (const c of Object.values(P.chars)) {
      const hp = E.def(c).hp;
      ok(c.dmg >= 0 && c.dmg <= hp, where, `${c.cid} has damage ${c.dmg} of ${hp}`);
      if (st.phase === 'play' && !P.ko.includes(c.iid)) ok(c.dmg < hp, where, `${c.cid} is standing at 0 HP`);
    }
    const mustDiscard = st.pending.some(x => x.type === 'discardDown' && x.player === p);
    ok(P.hand.length <= E.HAND_LIMIT || mustDiscard, where, `seat ${p} holds ${P.hand.length} cards`);
    if (st.phase === 'play' && !P.arena) ok(st.pending.some(x => x.type === 'promote'), where, `seat ${p} has an empty Arena and nobody is asked to fill it`);
    // nothing secret leaks into the other player's screen
    const v = E.viewFor(st, 1 - p), o = v.players[p];
    ok(o.hand.length === 0 && o.acts.length === 0 && !o.traps && v.deck.length === 0 && v.actDeck.length === 0, where, `seat ${1 - p} can see seat ${p}'s cards or the draw pile`);
    ok(Object.values(o.chars).every(c => !c.status.trap), where, `seat ${1 - p} can see a hidden Booby Trap`);
    ok(!v.peek || v.peek.by === 1 - p, where, `seat ${1 - p} can see what the other player saw when they looked at a hand`);
    ok(v.log.every(l => l[0] !== '\u0001'), where, 'a private log line reached the other player');
  });
  if (st.phase === 'over') { ok(st.winner === 0 || st.winner === 1, where, 'finished game has no winner'); ok(!!st.sum, where, 'finished game has no summary for badges');
    // kills by one Player never add up to more than the other side lost (Grave Robber can bring one back to lose again)
    if (st.tally) for (const p of [0, 1]) { const K = st.tally[p].pk || {}, sum = Object.values(K).reduce((n, v) => n + v, 0);
      ok(sum <= st.tally[1 - p].ko && Object.keys(K).every(i => i.startsWith('p' + p + '_')), where, `seat ${p} has kills by one Player that do not add up: ${JSON.stringify(K)}`); } }
}

function whoMoves(st) {
  if (st.phase === 'draft') return E.toDraft(st, 0) ? 0 : 1;
  if (st.phase === 'setup') return st.players[0].ready ? 1 : 0;
  const pd = st.pending.find(x => x.type !== 'promote' || !st.players[x.of != null ? x.of : x.player].arena);
  return pd ? pd.player : st.turn;
}

// a made-up move: sometimes sensible, often nonsense. The rules have to refuse nonsense cleanly.
function randomMove(st, p, rng) {
  const P = st.players[p], O = st.players[1 - p], pick = a => a[Math.floor(rng() * a.length)];
  const mine = Object.keys(P.chars), theirs = Object.keys(O.chars);
  const card = () => (pick(P.hand) || { id: 'c999' }).id, act = () => (pick(P.acts) || { id: 'a999' }).id;
  const all = [
    () => ({ type: 'draw' }), () => ({ type: 'endTurn' }),
    () => ({ type: 'attach', iid: pick(mine), cardId: card() }),
    () => ({ type: 'attach', iid: pick(mine), cardId: 'c999' }),
    () => ({ type: 'heal', iid: pick(mine), cardId: card() }),
    () => ({ type: 'heartDraw', cardIds: [card(), card(), card(), card()].slice(0, 2 + Math.floor(rng() * 3)) }),
    () => { const t = pick(E.trades(P.hand)); return { type: 'heartDraw', cardIds: t ? t.cards.map(c => c.id) : [card()] }; },
    () => ({ type: 'retreat', to: pick(P.bench), cardIds: P.arena ? P.chars[P.arena].energy.slice(0, Math.floor(rng() * 3)).map(c => c.id) : [] }),
    () => ({ type: 'teleportIn', iid: pick(mine) }),
    () => ({ type: 'attack', idx: Math.floor(rng() * 3), mimicIdx: Math.floor(rng() * 2), target: pick(theirs) }),
    () => ({ type: 'attack', idx: Math.floor(rng() * 2), target: pick(theirs), target2: pick(O.bench), healIid: pick(mine) }),
    () => ({ type: 'partners', from: pick(mine), to: pick(mine), cardId: (pick(mine.flatMap(i => P.chars[i].energy)) || { id: 'c999' }).id }),
    () => ({ type: 'racket', cardId: rng() < 0.5 ? card() : null }),
    () => ({ type: 'activity', actId: act(), iid: pick(rng() < 0.5 ? mine : theirs), to: pick(P.bench), cardId: card(), cardIds: [card(), card()] }),
    () => ({ type: 'promote', iid: pick(rng() < 0.5 ? mine : theirs) }),
    () => ({ type: 'setupPick', iid: pick(mine) }), () => ({ type: 'draftPick', cid: st.draft && pick(st.draft.pool) }),
    () => ({ type: 'draftTeam', cids: st.draft && [0, 1, 2].map(() => pick(st.draft.pool)).slice(0, rng() < 0.9 ? 3 : 2) }),
    () => ({ type: 'discardDown', cardIds: [card()] }), () => ({ type: 'crystalPick', cardId: card() }), () => ({ type: 'mapPick', cardId: card(), actK: 'potion' }),
  ];
  return pick(all)();
}

// plays one whole game. chaos: share of moves that are made up. reload: save and reopen after every move.
function playGame(tag, seed, opts, chaos, reload) {
  const rng = seeded(seed); Math.random = rng;
  const where = `${tag} game ${seed}`;
  let st, moves = 0, stuck = 0;
  try {
    st = E.newGame(['A', 'B'], rng, opts);
    while (st.phase !== 'over') {
      if (++moves > 6000) { fail(where, 'never finished (6,000 moves)'); break; }
      E.migrate(st);
      const p = whoMoves(st), wild = rng() < chaos;
      const a = wild ? randomMove(st, p, rng) : AI.next(st, p);
      const who = wild && rng() < 0.1 ? 1 - p : p;
      const before = JSON.stringify(st);
      const err = E.apply(st, who, a, rng);
      if (err) {
        ok(typeof err === 'string', where, 'a refused move gave no reason');
        // a refused move must leave the game exactly as it was (this is what caught the "card play used up" bug)
        ok(JSON.stringify(st) === before, where, `refused move still changed the game: ${JSON.stringify(a)} -> "${err}"`);
        if (!wild) { fail(where, `the computer's own move was refused: ${JSON.stringify(a)} -> "${err}"`); break; }
        if (++stuck > 400) { fail(where, 'stuck: 400 refused moves in a row'); break; }
      } else stuck = 0;
      invariants(st, where);
      if (reload) st = JSON.parse(JSON.stringify(st)); // same as closing the game and opening the saved copy
      if (problems.length >= 40) break;
    }
    if (st.phase === 'over') ok(st.turnNo <= E.TURN_LIMIT, where, `ran to turn ${st.turnNo}, past the limit of ${E.TURN_LIMIT}`);
  } catch (e) { fail(where, 'crashed: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  Math.random = realRandom;
  return st && st.phase === 'over' ? st.turnNo : null;
}

const MODES = [['Classic', {}], ['Pick 5', { teams: 'pick' }], ['Pick 3', { teams: 'pick3' }], ['Christmas', { xmas: true }], ['Tournament', { xmas: true, gift: true }],
  ['Space Bar', { space: true }], ['Space Bar Pick 5', { space: true, teams: 'pick' }], ['Space Bar Pick 3', { space: true, teams: 'pick3' }],
  ['Summer', { space: true, summer: true }], ['Summer Pick 3', { space: true, summer: true, teams: 'pick3' }]];
function batch(title, count, chaos, reload) {
  const t0 = Date.now(); let turns = 0, done = 0, seed = 1;
  for (const [name, opts] of MODES) for (let i = 0; i < count; i++) { const t = playGame(`${title} / ${name}`, seed++, opts, chaos, reload); if (t != null) { turns += t; done++; } }
  console.log(`  ${title}: ${done} of ${count * MODES.length} games finished, average ${done ? Math.round(turns / done) : 0} turns, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

// ---------- 4. single rules, each on a small set-up position ----------
function rules() {
  const start = (seed, opts) => {
    const rng = seeded(seed); Math.random = rng;
    const st = E.newGame(['A', 'B'], rng, opts || {});
    while (st.phase !== 'play') E.apply(st, whoMoves(st), AI.next(st, whoMoves(st)), rng);
    return { st, rng, p: st.turn };
  };
  // Pick 3: both teams at once and hidden, the same Player on both sides, and the challenger's copy in its second color
  for (const o of [{}, { space: true }, { xmas: true }]) for (const chal of [0, 1]) {
    const W = 'rule: Pick 3', rng = seeded(7 + chal), st = E.newGame(['A', 'B'], rng, { teams: 'pick3', ...o }), pool = st.draft.pool.slice(); if (chal) st.chal = 1;
    const t0 = pool.slice(0, 3), t1 = [pool[0], pool[4], pool[5]], go = (p, cids) => E.apply(st, p, { type: 'draftTeam', cids }, rng);
    ok(E.drafting(st) === 2, W, 'both players should be choosing at the start');
    for (const bad of [null, [], pool.slice(0, 2), pool.slice(0, 4), [pool[0], pool[0], pool[1]], [pool[0], pool[1], 'nobody']]) ok(!!go(1, bad), W, 'took a bad team: ' + JSON.stringify(bad));
    ok(!go(1, t1) && E.drafting(st) === 0 && !!go(1, t0), W, 'seat 1 could not go first, or chose twice');
    const seen = JSON.stringify(E.viewFor(st, 0)); ok(E.viewFor(st, 0).draft.picks[1] === true && !Object.keys(E.viewFor(st, 0).players[1].chars).length && !seen.includes(JSON.stringify(t1)), W, 'the other team can be seen before yours is in');
    ok(!go(0, t0) && st.phase === 'setup' && E.drafting(st) === null, W, 'the game did not go on once both teams were in');
    const c = [0, 1].map(p => st.players[p].chars['p' + p + '_' + pool[0]]);
    ok(c.every(x => x && x.twin) && !!c[chal].alt && !c[1 - chal].alt, W, "the second color is not on the challenger's copy");
    ok(E.def(c[chal]).icon !== E.def(c[1 - chal]).icon && E.def(c[chal]).icon.includes('\u{1F501}') && E.def(c[chal]).hp === E.def(c[1 - chal]).hp && E.shortName(c[0]) !== E.shortName(c[1]), W, 'the two copies cannot be told apart, or play differently');
    ok(st.players.every(P => Object.values(P.chars).filter(x => x.twin || x.alt).length === 1), W, 'a Player only one side has was marked');
  }
  // every Player that can be dealt has a second color
  {
    const map = JSON.parse(/var MAP = (\{.*?\});/.exec(fs.readFileSync(path.join(ROOT, 'emoji.js'), 'utf8'))[1]), marks = Object.keys(map).filter(k => k.endsWith('\u{1F501}')).sort((a, b) => b.length - a.length);
    for (const o of [{}, { space: true }, { xmas: true }, { space: true, summer: true }]) for (const d of E.poolFor(o)) { let t = E.altIcon(d.icon).replace(/\ufe0f/g, ''); for (const k of marks) t = t.split(k).join(''); ok(!t, 'second colors', `${d.name} has no second color: add it to tools/alt-icons.py`); }
  }
  // drafts saved before Dec 20 still finish by taking turns, and a new game that asks for Wild Hearts is dealt as Classic
  for (const size of [5, 3]) {
    const rng = seeded(size), st = E.newGame(['A', 'B'], rng, { teams: 'pick3' }); st.teams = size === 5 ? 'pick' : 'pick3'; st.size = size; st.draft = { pool: st.draft.pool, turn: 1, size };
    let n = 0; while (st.phase === 'draft' && n++ < 20) { const p = whoMoves(st); ok(p === st.draft.turn && !E.apply(st, p, AI.next(st, p), rng), 'old drafts', 'a turn by turn draft got stuck'); }
    ok(st.phase === 'setup' && n === size * 2 && st.players.every(P => Object.keys(P.chars).length === size), 'old drafts', 'a turn by turn draft did not finish');
  }
  { // a Bench power still counts after that Player has been in the Arena (the poker table once switched it off)
    const id = E.DATA.PLAYERS.find(d => d.retreatAura).id, P = { bench: ['x'], chars: { x: { iid: 'x', cid: id, up: true, status: {}, energy: [] } } };
    ok(E.benchSum(P, 'retreatAura') > 0, 'Bench powers', 'a Player who has been in the Arena lost their Bench power'); }
  { const st = E.newGame(['A', 'B'], seeded(3), { teams: 'wild' }); ok(st.phase === 'setup' && st.teams === 'random' && st.size === 5 && st.players.every(P => Object.values(P.chars).every(c => !c.w)), 'Wild Hearts', 'a new Wild Hearts game is not dealt as Classic'); }
  for (const o of [{}, { space: true }, { xmas: true }]) { // Pick 5: both teams of 5 at once, the same Players allowed, and the cards of a Classic game
    const W = 'rule: Pick 5', rng = seeded(11), st = E.newGame(['A', 'B'], rng, { teams: 'pick', ...o }), five = st.draft.pool.slice(0, 5), go = (p, cids) => E.apply(st, p, { type: 'draftTeam', cids }, rng);
    ok(st.teams === 'pick' && st.size === 5 && E.drafting(st) === 2 && st.players.every(P => P.hand.length === 4 && P.acts.length === 3), W, 'not dealt 4 playing cards and 3 Activity cards, or not picked at once');
    ok(!!go(0, five.slice(0, 3)) && !go(0, five) && E.viewFor(st, 1).draft.picks[0] === true && !go(1, five), W, 'a team of 3 was taken, the team can be seen, or a team of 5 was refused');
    ok(st.phase === 'setup' && st.players.every(P => Object.keys(P.chars).length === 5 && Object.values(P.chars).every(c => c.twin)), W, 'the teams of 5 are not on the table');
  }
  // Wild Hearts games from before Dec 30 play on: an attached heart is the Player's own suit, for its pips, its discards and a suited run. In Classic it is not
  for (const teams of ['wild', 'random']) {
    const W = 'rule: Wild Hearts', wild = teams === 'wild', st = E.newGame(['A', 'B'], seeded(5)), all = st.players.flatMap(P => Object.values(P.chars)); if (wild) { st.teams = 'wild'; for (const c of all) c.w = 1; }
    const c = all[0]; c.cid = 'wizard'; const card = (r, s) => ({ id: r + s, r, s });
    c.energy = [card('8', 'H'), card('5', 'D'), card('9', 'S')]; let e = E.energyTotals(c);
    ok(e.total === 22 && e.cls === (wild ? 13 : 5), W, `an 8 of hearts and a 5 of diamonds count as ${e.cls} diamonds`);
    ok(E.payable(c, { discardClass: true }).length === (wild ? 2 : 1), W, 'hearts pay a class discard wrongly');
    c.energy = [card('5', 'D'), card('6', 'H'), card('7', 'D')]; ok(E.handOf(c).run && E.handOf(c).sflush === wild, W, 'a heart in a suited run counts wrongly');
  }
  // one retreat per turn: Retreat, the Mage's Teleport and a Teleport Scroll all share it
  {
    const { st, rng, p } = start(12); const P = st.players[p];
    E.apply(st, p, { type: 'draw' }, rng);
    const mage = P.bench[0], first = P.arena; P.chars[mage].cid = 'witch'; P.chars[first].status = {};
    P.acts.push({ id: 'ts1', k: 'teleport' }, { id: 'ts2', k: 'teleport' });
    const tp = E.apply(st, p, { type: 'teleportIn', iid: mage }, rng);
    ok(!tp && P.arena === mage, 'rule: one retreat', 'the Mage could not Teleport in: ' + tp);
    const scroll = E.apply(st, p, { type: 'activity', actId: 'ts1', to: first }, rng);
    ok(!!scroll && P.arena === mage && P.acts.some(x => x.id === 'ts1'), 'rule: one retreat', 'a Teleport Scroll swapped after the Mage had already Teleported in');
    const re = E.apply(st, p, { type: 'retreat', to: first, cardIds: [] }, rng);
    ok(!!re && P.arena === mage, 'rule: one retreat', 'the Mage retreated after Teleporting in');
  }
  {
    const { st, rng, p } = start(13); const P = st.players[p];
    E.apply(st, p, { type: 'draw' }, rng);
    const mage = P.bench[0]; P.chars[mage].cid = 'witch'; P.chars[P.arena].status = {};
    P.acts.push({ id: 'ts1', k: 'teleport' });
    const scroll = E.apply(st, p, { type: 'activity', actId: 'ts1', to: P.bench[1] || mage }, rng);
    ok(!scroll && st.t.retreated, 'rule: one retreat', 'a Teleport Scroll did not count as the retreat: ' + scroll);
    const tp = E.apply(st, p, { type: 'teleportIn', iid: mage }, rng);
    ok(!!tp, 'rule: one retreat', 'the Mage Teleported in after a Teleport Scroll');
  }
  // the feather status (Dec 13): a Phoenix Feather marks the Player it brings back, for the rest of the game
  {
    const { st, rng, p } = start(14); const P = st.players[p];
    E.apply(st, p, { type: 'draw' }, rng);
    const gone = P.bench.pop(); P.ko.push(gone); P.chars[gone].dmg = 999;
    const hearts = st.deck.filter(c => c.s === 'H').slice(0, 2);
    for (const h of hearts) { st.deck = st.deck.filter(x => x !== h); P.hand.push(h); }
    P.acts.push({ id: 'ph1', k: 'phoenix' });
    const r = E.apply(st, p, { type: 'activity', actId: 'ph1', iid: gone, cardIds: hearts.map(h => h.id) }, rng);
    ok(!r && P.bench.includes(gone) && P.chars[gone].phoenix === true, 'rule: feather', 'a Phoenix Feather did not mark the Player it brought back: ' + r);
  }
  // Thieves' Glove takes only playing cards from the opponent's hand, never an Activity card
  for (let seed = 30; seed < 230; seed++) {
    const { st, rng, p } = start(seed); const P = st.players[p], O = st.players[1 - p];
    E.apply(st, p, { type: 'draw' }, rng); st.turnNo = 2;
    P.acts.push({ id: 'gl1', k: 'glove' });
    const acts = O.acts.length, hand = O.hand.length;
    const err = E.apply(st, p, { type: 'activity', actId: 'gl1' }, rng);
    if (hand) ok(!err && O.acts.length === acts && O.hand.length === hand - 1, "rule: Thieves' Glove", 'the Glove took an Activity card or no playing card: ' + err);
    else ok(!!err && O.acts.length === acts, "rule: Thieves' Glove", 'the Glove played against an empty hand');
    if (seed === 30) { O.hand = []; P.acts.push({ id: 'gl2', k: 'glove' }); const e2 = E.apply(st, p, { type: 'activity', actId: 'gl2' }, rng); ok(!!e2 && O.acts.length === acts, "rule: Thieves' Glove", 'the Glove stole from an opponent holding only Activity cards'); }
  }
  // face-down picks: the tapped position is fair (the hand is reshuffled first), a bad position falls back to random,
  // and both players are shown the pick with the card taken
  {
    const hits = [0, 0, 0];
    for (let seed = 300; seed < 2300; seed++) {
      const { st, rng, p } = start(seed); const P = st.players[p], O = st.players[1 - p];
      E.apply(st, p, { type: 'draw' }, rng); st.turnNo = 2;
      O.hand = O.hand.slice(0, 3); if (O.hand.length < 3) continue;
      const order = O.hand.slice(), slot = [0, 2, 99, -1, 'x'][seed % 5];
      P.acts.push({ id: 'gp', k: 'glove' }); const before = st.pickN || 0;
      const err = E.apply(st, p, { type: 'activity', actId: 'gp', slot }, rng);
      const took = order.find(c => !O.hand.includes(c));
      ok(!err && took && st.pick && st.pick.id === before + 1 && st.pick.card.id === took.id && st.pick.n === 3 && st.pick.by === p, 'rule: face-down pick', 'the pick was not recorded right: ' + err);
      ok(st.pick && Number.isInteger(st.pick.slot) && st.pick.slot >= 0 && st.pick.slot < 3, 'rule: face-down pick', 'a bad slot was not turned into a fair one');
      ok(E.viewFor(st, 1 - p).pick && E.viewFor(st, 1 - p).pick.card.id === took.id, 'rule: face-down pick', 'the victim was not shown the card taken');
      if (slot === 0 && took) hits[order.indexOf(took)]++;
    }
    const n = hits.reduce((a, b) => a + b, 0);
    ok(n > 300 && hits.every(h => h > n * 0.25 && h < n * 0.42), 'rule: face-down pick', 'always tapping the first card is not fair: ' + hits.join(','));
  }
  // Pickpocket takes only playing cards, never an Activity card, and uses the tapped position
  for (let seed = 2400; seed < 2600; seed++) {
    const { st, rng, p } = start(seed); const P = st.players[p], O = st.players[1 - p];
    E.apply(st, p, { type: 'draw' }, rng); st.turnNo = 3;
    const me = P.chars[P.arena]; me.cid = 'goblin'; me.status = {}; me.dmg = 0;
    me.energy = Array.from({ length: 6 }, (_, i) => ({ id: 'pp' + i, r: '10', s: 'S' }));
    const foe = O.chars[O.arena]; foe.cid = 'orc'; foe.status = {}; foe.dmg = 0;
    const acts = O.acts.length, hand = O.hand.length;
    const idx = E.BY_ID.goblin.attacks.findIndex(x => x.effect === 'pickpocket');
    const err = E.apply(st, p, { type: 'attack', idx, slot: 0 }, rng);
    ok(!err, 'rule: Pickpocket', 'Pickpocket was refused: ' + err);
    ok(O.acts.length === acts && O.hand.length === Math.max(0, hand - 1), 'rule: Pickpocket', 'Pickpocket took an Activity card or no playing card');
  }
  // a refused card play does not use up the turn's card play
  {
    const { st, rng, p } = start(11); const P = st.players[p];
    E.apply(st, p, { type: 'draw' }, rng);
    const bad = E.apply(st, p, { type: 'attach', iid: P.arena, cardId: 'not-a-card' }, rng);
    ok(!!bad && !st.t.playUsed, 'rule: stale tap', 'a card that is not in hand used up the card play');
    const good = E.apply(st, p, { type: 'attach', iid: P.arena, cardId: P.hand[0].id }, rng);
    ok(!good && st.t.playUsed, 'rule: stale tap', 'the real card play was refused afterwards: ' + good);
    const again = E.apply(st, p, { type: 'attach', iid: P.arena, cardId: P.hand[0].id }, rng);
    ok(!!again, 'rule: one card play', 'a second card play in one turn was allowed');
  }
  // chat: one message per turn, on your own turn, cleaned up, and it changes nothing but the log
  {
    const { st, rng, p } = start(21); const P = st.players[p];
    ok(!!E.apply(st, 1 - p, { type: 'say', text: 'hi' }, rng), 'rule: chat', 'a message was sent on the other player\'s turn');
    ok(!!E.apply(st, p, { type: 'say', text: '   ' }, rng) && !st.t.said, 'rule: chat', 'an empty message was sent, or it used up the turn\'s message');
    ok(!!E.apply(st, p, { type: 'say' }, rng) && !st.t.said, 'rule: chat', 'a message with no text was sent');
    const snap = s => { const c = JSON.parse(JSON.stringify(s)); delete c.log; delete c.seq; delete c.clock; delete c.turnLog; delete c.t.said; delete c.coins; return JSON.stringify(c); };
    const before = snap(st), lines = st.log.length;
    const err = E.apply(st, p, { type: 'say', text: '  nice\n\u0001try   pal ' + 'x'.repeat(300) }, rng);
    const line = st.log[st.log.length - 1];
    ok(!err && st.log.length === lines + 1, 'rule: chat', 'a message was refused: ' + err);
    ok(line.startsWith(E.SAY + ' ' + P.name + ': nice try pal x') && !/[\u0000-\u001f]/.test(line), 'rule: chat', 'the log line is wrong: ' + JSON.stringify(line));
    ok(Array.from(line).length === Array.from(E.SAY + ' ' + P.name + ': ').length + E.SAY_MAX, 'rule: chat', 'a long message was not cut to ' + E.SAY_MAX);
    ok(snap(st) === before, 'rule: chat', 'a message changed something besides the log');
    ok(E.viewFor(st, 1 - p).log.includes(line) && E.viewFor(st, p).log.includes(line), 'rule: chat', 'a player cannot see the message');
    ok(!!E.apply(st, p, { type: 'say', text: 'again' }, rng), 'rule: chat', 'a second message in one turn was allowed');
    ok(!E.apply(st, p, { type: 'draw' }, rng) && !E.apply(st, p, { type: 'endTurn' }, rng), 'rule: chat', 'the turn could not go on after a message');
    ok(st.turn === 1 - p && st.t.recap.includes(line), 'rule: chat', 'the message is missing from the other player\'s recap');
    ok(!!E.apply(st, p, { type: 'say', text: 'out of turn' }, rng), 'rule: chat', 'a message was sent out of turn');
    ok(!E.apply(st, 1 - p, { type: 'say', text: 'my go' }, rng), 'rule: chat', 'the other player could not send a message on their turn');
    st.pending.push({ type: 'discardDown', player: p, n: 1 });
    ok(!!E.apply(st, p, { type: 'say', text: 'x' }, rng), 'rule: chat', 'a message was sent while a choice was waiting');
  }
  // the first player cannot attack on turn 1, and nobody can move out of turn
  {
    const { st, rng, p } = start(12);
    E.apply(st, p, { type: 'draw' }, rng);
    ok(!!E.apply(st, p, { type: 'attack', idx: 0 }, rng), 'rule: turn 1', 'the first player attacked on turn 1');
    ok(!!E.apply(st, 1 - p, { type: 'endTurn' }, rng), 'rule: turns', 'a player ended the turn when it was not theirs');
  }
  // a player must draw before doing anything else, and only once
  {
    const { st, rng, p } = start(13); const P = st.players[p];
    ok(!!E.apply(st, p, { type: 'attach', iid: P.arena, cardId: P.hand[0].id }, rng), 'rule: draw first', 'a card was played before drawing');
    E.apply(st, p, { type: 'draw' }, rng);
    ok(!!E.apply(st, p, { type: 'draw' }, rng), 'rule: draw first', 'a second draw was allowed');
    // the draw line carries its time for the full game log, and the text both players read stays clean
    for (const q of [0, 1]) { const v = E.viewFor(st, q), k = v.log.length - 1;
      ok(/ draws a card\.$/.test(v.log[k]) && Math.abs(Date.now() - v.logAt[k]) < 5000, 'rule: log times', 'the draw line has no time, or it shows in the text: ' + JSON.stringify(v.log[k])); }
  }
  // Booby Trap: hidden from the opponent, seen by its owner, and the card is still counted
  {
    const { st, rng, p } = start(14); const P = st.players[p];
    E.apply(st, p, { type: 'draw' }, rng);
    P.acts.push(st.actDeck.splice(st.actDeck.findIndex(a => a.k === 'trap') >= 0 ? st.actDeck.findIndex(a => a.k === 'trap') : 0, 1)[0]);
    const trap = P.acts.find(a => a.k === 'trap');
    if (ok(!!trap, 'rule: Booby Trap', 'no Booby Trap card left in the pile to test with')) {
      const before = E.viewFor(st, 1 - p).players[p].actsCount;
      const err = E.apply(st, p, { type: 'activity', actId: trap.id }, rng);
      ok(!err, 'rule: Booby Trap', 'could not be played: ' + err);
      const theirs = E.viewFor(st, 1 - p), mine = E.viewFor(st, p);
      ok(!theirs.players[p].chars[P.arena].status.trap && theirs.players[p].actsCount === before, 'rule: Booby Trap', 'the opponent can tell a trap was set');
      ok(!theirs.log.some(l => /rigs|Booby/i.test(l)), 'rule: Booby Trap', 'the opponent\'s log mentions the trap');
      ok(!!mine.players[p].chars[P.arena].status.trap, 'rule: Booby Trap', 'the owner cannot see their own trap');
      invariants(st, 'rule: Booby Trap');
    }
  }
  // forfeit ends the game for the other player
  {
    const { st, rng, p } = start(15);
    E.apply(st, p, { type: 'forfeit' }, rng);
    ok(st.phase === 'over' && st.winner === 1 - p && st.sum && st.sum.forfeit, 'rule: forfeit', 'forfeit did not hand the win to the other player');
  }
  // the number shown before an attack is the damage it does (attacks with no coin flip, no dodge, no Dread)
  {
    let seen = 0;
    for (let seed = 500; seed < 500 + (FULL ? 200 : 60); seed++) {
      const rng = seeded(seed); Math.random = rng;
      const st = E.newGame(['A', 'B'], rng, {});
      let moves = 0;
      while (st.phase !== 'over' && ++moves < 6000) {
        const p = whoMoves(st), a = AI.next(st, p);
        let want = null, foe = null;
        if (a.type === 'attack' && st.phase === 'play' && !st.pending.length) {
          const P = st.players[p], O = st.players[1 - p], me = P.chars[P.arena]; foe = (a.target && O.chars[a.target]) || O.chars[O.arena]; // some attacks can pick a Bench Player
          const atk = E.def(me).attacks[a.idx], fd = E.def(foe), md = E.def(me);
          const plain = atk && !atk.effect && !atk.flipBonus && !atk.discard && !fd.ability && !md.ability && !Object.keys(foe.status).length && !Object.keys(me.status).length && !O.traps && !st.t.rage && !E.benchSum(O, 'benchMend') && !E.benchSum(O, 'koDraw'); // Elven Blessing heals the target before the check reads it
          if (plain) { const pv = E.preview(st, p, me.iid, atk, foe.iid, false); want = { dmg: typeof pv === 'object' ? pv.dmg : pv, was: foe.dmg, hp: fd.hp }; }
        }
        if (E.apply(st, p, a, rng)) break;
        if (want && typeof want.dmg === 'number') { seen++; ok(Math.min(want.hp, want.was + want.dmg) === Math.min(want.hp, foe.dmg) || foe.dmg === 0, 'rule: damage shown', `seed ${seed}: showed ${want.dmg}, did ${foe.dmg - want.was}`); }
      }
    }
    ok(seen > 50, 'rule: damage shown', 'too few plain attacks were found to check (' + seen + ')');
  }
  badges(start);
  Math.random = realRandom;
}

// ---------- 5. badges that are earned on the table ----------
// Each one is set up on a small position, with a "should earn it" and a "should not" case.
function badges(start) {
  const heads = () => 0.1, tails = () => 0.9;
  // a position on turn 5: `mine` attacks `theirs` (card ids), each with the HP left given; the attacker holds plenty of energy
  const pos = (mine, theirs, myLeft, theirLeft) => {
    const { st, p } = start(40); const P = st.players[p], O = st.players[1 - p];
    st.turnNo = 5; st.t.drawn = true;
    const me = P.chars[P.arena], foe = O.chars[O.arena];
    me.cid = mine; foe.cid = theirs; me.status = {}; foe.status = {}; me.energy = st.deck.splice(0, 30).concat(st.discard.splice(0));
    me.dmg = E.def(me).hp - (myLeft || E.def(me).hp); foe.dmg = E.def(foe).hp - (theirLeft || E.def(foe).hp);
    for (const X of [P, O]) for (const i of X.bench) { X.chars[i].status = {}; X.chars[i].dmg = 0; if (['zombie_cat_herd', 'pixie', 'demi_god', 'street_rat', 'ghost', 'elf', 'hunchback', 'village_idiot', 'orc', 'stressed_mom', 'poison_oak', 'jester', 'volcanic_rock', 'reptilian'].includes(X.chars[i].cid)) X.chars[i].cid = 'barbarian'; } // nobody on a Bench with an ability or aura that would bend the numbers
    return { st, p, P, O, me, foe, T: st.tally[p], OT: st.tally[1 - p] };
  };
  const idx = (c, name) => E.def(c).attacks.findIndex(a => a.name === name);
  // Tiny But Mighty
  { const x = pos('pixie', 'minotaur', 0, 40); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Tiny Punch') }, tails); ok(!e && x.T.tm === true, 'badge: Tiny But Mighty', 'not earned for knocking out Minotaur: ' + e); }
  { const x = pos('pixie', 'elf', 0, 40); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Tiny Punch') }, tails); ok(!x.T.tm, 'badge: Tiny But Mighty', 'earned against an 80 HP Player'); }
  { const x = pos('pixie', 'minotaur', 0, 130); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Tiny Punch') }, tails); ok(!x.T.tm, 'badge: Tiny But Mighty', 'earned without a knockout'); }
  // David and Goliath
  { const x = pos('village_idiot', 'minotaur', 0, 10); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Faceplant') }, tails); ok(!e && x.T.dg === true, 'badge: David and Goliath', 'not earned: ' + e); }
  { const x = pos('village_idiot', 'elf', 0, 10); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Faceplant') }, tails); ok(!x.T.dg, 'badge: David and Goliath', 'earned against an 80 HP Player'); }
  // Got 'Em
  { const x = pos('minotaur', 'elf', 30, 80); x.foe.status.trap = true; const e = E.apply(x.st, x.p, { type: 'attack', idx: 0 }, tails); ok(!e && x.OT.ge === true && x.P.ko.includes(x.me.iid), "badge: Got 'Em", 'not earned when the trap knocked out the attacker: ' + e); }
  { const x = pos('minotaur', 'elf', 60, 80); x.foe.status.trap = true; E.apply(x.st, x.p, { type: 'attack', idx: 0 }, tails); ok(!x.OT.ge, "badge: Got 'Em", 'earned when the attacker survived the trap'); }
  // Martyr: The Plague knocks out its target and the rat
  { const x = pos('street_rat', 'elf', 0, 20); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'The Plague') }, tails); ok(!e && x.T.mar === true, 'badge: Martyr', 'not earned when The Plague took both down: ' + e); }
  { const x = pos('street_rat', 'elf', 0, 80); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'The Plague') }, tails); ok(!x.T.mar && x.P.ko.includes(x.me.iid), 'badge: Martyr', 'earned when only the rat went down'); }
  // Scorched Earth: Eruption takes the Arena Player and a Bench Player
  { const x = pos('volcanic_rock', 'elf', 0, 80); const b = x.O.chars[x.O.bench[0]]; b.dmg = E.def(b).hp - 10; const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Eruption') }, tails); ok(!e && x.T.se === true, 'badge: Scorched Earth', 'not earned for two knockouts: ' + e); }
  { const x = pos('volcanic_rock', 'elf', 0, 80); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Eruption') }, tails); ok(!x.T.se, 'badge: Scorched Earth', 'earned for one knockout'); }
  // Double, Triple and Quadruple Kill and Squad Wipe: knockouts by one and the same Player, over the whole game
  const pkOf = (x, c) => (x.T.pk || {})[c.iid] || 0;
  { const x = pos('volcanic_rock', 'elf', 0, 80); const b = x.O.chars[x.O.bench[0]]; b.dmg = E.def(b).hp - 10; const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Eruption') }, tails);
    ok(!e && pkOf(x, x.me) === 2 && x.T.mk === 2, 'badge: Double Kill', `Eruption's Arena and Bench knockouts gave ${pkOf(x, x.me)} for the Volcano (Bomb count ${x.T.mk}): ${e}`); }
  { const x = pos('minotaur', 'elf', 0, 10); x.T.pk = { [x.me.iid]: 4 }; const e = E.apply(x.st, x.p, { type: 'attack', idx: 0 }, tails); E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails);
    ok(!e && x.st.sum.seats[x.p].pk === 5, 'badge: Squad Wipe', `a fifth knockout by the same Player gave ${x.st.sum.seats[x.p].pk} in the summary: ${e}`); }
  { const x = pos('minotaur', 'elf', 0, 10); const other = x.P.bench[0]; x.T.pk = { [other]: 1 }; E.apply(x.st, x.p, { type: 'attack', idx: 0 }, tails); E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails);
    ok(x.st.sum.seats[x.p].pk === 1, 'badge: Double Kill', `one knockout each by two different Players gave ${x.st.sum.seats[x.p].pk}, not 1`); }
  { const x = pos('elf', 'elf'); E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails); ok(x.st.sum.seats[x.p].pk === 0 && x.st.sum.seats[1 - x.p].pk === 0, 'badge: Double Kill', 'a game with no knockouts has a kill count in the summary'); }
  // infection, poison and burn knockouts belong to the Player that gave them; the tick happens when the turn passes
  for (const k of ['infect', 'poison', 'burn']) {
    const x = pos('pixie', 'elf'); x.foe.status[k] = true; x.foe.status[k === 'infect' ? 'infectBy' : k + 'By'] = x.me.iid; x.foe.dmg = E.def(x.foe).hp - 10;
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Pixie Dust') }, tails);
    ok(!e && x.O.ko.includes(x.foe.iid) && pkOf(x, x.me) === 1, 'badge: Double Kill', `a ${k} knockout was not credited to the Player that gave it: ${e}`);
  }
  { const x = pos('pixie', 'elf'); x.foe.status.infect = true; x.foe.dmg = E.def(x.foe).hp - 10; E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Pixie Dust') }, tails);
    ok(x.O.ko.includes(x.foe.iid) && !x.T.pk && x.T.mk === 1, 'badge: Double Kill', 'an infection from before this change was credited to a Player, or lost its Bomb count'); }
  { const x = pos('poison_oak', 'minotaur'); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Rash') }, tails); ok(x.foe.status.poisonBy === x.me.iid, 'badge: Double Kill', 'Rash did not mark who poisoned the target'); }
  { const x = pos('zombie_barbarian', 'minotaur'); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Undead Infection') }, tails);
    ok(x.foe.status.infectBy === x.me.iid, 'badge: Double Kill', 'Undead Infection did not mark who infected the target'); }
  // a Player knocked out by its own side (recoil) is nobody's kill
  { const x = pos('village_idiot', 'elf', 10, 80); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Faceplant') }, tails); ok(!x.OT.pk, 'badge: Double Kill', "Faceplant's own knockout was credited to the opponent"); }
  // a heart heals 10 for every pip, doubled by White Wizard
  for (const [r, n] of [['2', 20], ['7', 70], ['J', 110], ['Q', 120], ['K', 130], ['A', 140]]) { const c = { id: 'h', r, s: 'H' }; ok(E.healAmount(c) === n && E.healAmount(c, true) === 2 * n, 'rule: hearts', `the ${r} of hearts heals ${E.healAmount(c)}, not ${n}`); }
  // One Punch: a Player of 100 HP or more from full health in one attack
  { const x = pos('volcanic_rock', 'barbarian'); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Eruption') }, tails); ok(!e && x.O.ko.includes(x.foe.iid) && x.T.op === true, 'badge: One Punch', 'not earned for a full-health Barbarian in one hit: ' + e); }
  { const x = pos('volcanic_rock', 'barbarian', 0, 90); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Eruption') }, tails); ok(x.O.ko.includes(x.foe.iid) && !x.T.op, 'badge: One Punch', 'earned on a Player that was already hurt'); }
  { const x = pos('volcanic_rock', 'elf'); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Eruption') }, tails); ok(!x.T.op, 'badge: One Punch', 'earned on an 80 HP Player'); }
  // Field Medic: HP healed on your own Players
  { const x = pos('elf', 'minotaur', 30); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Elven Song') }, tails); ok(!e && x.T.hl > 0 && !x.OT.hl, 'badge: Field Medic', `healing was not counted (${x.T.hl}): ${e}`); }
  { const x = pos('elf', 'minotaur'); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Elven Song') }, tails); ok(!x.T.hl, 'badge: Field Medic', 'a heal on a full-health team was counted'); }
  // Sticky Fingers: cards stolen
  { const x = pos('pirate_gang', 'minotaur'); x.foe.energy = x.me.energy.splice(0, 2); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Plunder') }, tails); ok(!e && x.T.sf === 1, 'badge: Sticky Fingers', `Plunder did not count a steal (${x.T.sf}): ${e}`); }
  { const x = pos('pirate_gang', 'minotaur'); x.foe.energy = []; E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Plunder') }, tails); ok(!x.T.sf, 'badge: Sticky Fingers', 'Plunder with nothing to take counted a steal'); }
  // Contagious: knockouts by infection, poison or burn
  for (const k of ['infect', 'poison', 'burn']) {
    const x = pos('pixie', 'elf'); x.foe.status[k] = true; x.foe.dmg = E.def(x.foe).hp - 10;
    E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Pixie Dust') }, tails);
    ok(x.O.ko.includes(x.foe.iid) && x.T.ct === 1, 'badge: Contagious', `a ${k} knockout was not counted (${x.T.ct})`);
  }
  { const x = pos('minotaur', 'elf', 0, 10); E.apply(x.st, x.p, { type: 'attack', idx: 0 }, tails); ok(x.O.ko.includes(x.foe.iid) && !x.T.ct, 'badge: Contagious', 'an attack knockout was counted'); }
  // Comeback Kid: down to the last Player while the other side has 3 or more standing
  { const x = pos('village_idiot', 'elf', 10, 80); x.P.bench = x.P.bench.slice(0, 1); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Faceplant') }, tails);
    ok(x.P.ko.includes(x.me.iid) && x.T.cb === true && x.st.sum === undefined, 'badge: Comeback Kid', 'not marked when down to one Player against a full team'); }
  { const x = pos('village_idiot', 'elf', 10, 80); x.P.bench = x.P.bench.slice(0, 2); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Faceplant') }, tails); ok(!x.T.cb, 'badge: Comeback Kid', 'marked with two Players still standing'); }
  // Against the Odds: flips lost honestly
  { const x = pos('village_idiot', 'minotaur'); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Stupid Question') }, tails); ok(x.T.fz === 1, 'badge: Against the Odds', 'a lost flip was not counted (' + x.T.fz + ')'); }
  { const x = pos('village_idiot', 'minotaur'); x.O.loaded = 2; E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Stupid Question') }, heads); ok(!x.T.fz, 'badge: Against the Odds', 'a flip lost to a Loaded Coin was counted'); }
  { const x = pos('elf', 'elf'); E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails); const q = x.st.sum.seats[x.p];
    ok(['hl', 'sf', 'ct', 'fz'].every(k => q[k] === 0) && q.op === false && q.cb === false, 'badge: summary', 'the new badge counts are missing from the game summary'); }
  // Double Fisting: two Rage Draughts in one turn; two over two turns don't count
  { const x = pos('minotaur', 'elf'); const drink = id => { x.P.acts.push({ k: 'rage', id }); return E.apply(x.st, x.p, { type: 'activity', actId: id }, tails); };
    const e1 = drink('t-rage1'), one = !x.T.df, e2 = drink('t-rage2');
    ok(!e1 && !e2 && one && x.T.df === true && !x.OT.df, 'badge: Double Fisting', `two in one turn were not marked, or one was enough: ${e1 || e2}`);
    E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails); ok(x.st.sum.seats[x.p].df === true && x.st.sum.seats[1 - x.p].df === false, 'badge: Double Fisting', 'missing from the game summary'); }
  { const x = pos('minotaur', 'elf'); for (const id of ['t-rage1', 't-rage2']) { x.P.acts.push({ k: 'rage', id }); const e = E.apply(x.st, x.p, { type: 'activity', actId: id }, tails); ok(!e, 'badge: Double Fisting', e); x.st.t.rage = 0; }
    ok(!x.T.df, 'badge: Double Fisting', 'earned for one Rage Draught in each of two turns'); }
  // character matchups
  { const x = pos('barbarian', 'undead_barbarian', 0, 10); E.apply(x.st, x.p, { type: 'attack', idx: 0 }, tails); ok(x.O.ko.includes(x.foe.iid) && x.T.ff === true, 'badge: Family Feud', 'Barbarian knocking out the Undead Barbarian was not marked'); }
  { const x = pos('barbarian', 'elf', 0, 10); E.apply(x.st, x.p, { type: 'attack', idx: 0 }, tails); ok(!x.T.ff, 'badge: Family Feud', 'marked against an Elf'); }
  { const x = pos('siren', 'pirate_gang', 0, 10); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Drowning Wave') }, tails); ok(x.O.ko.includes(x.foe.iid) && x.T.dj === true, 'badge: Davy Jones', 'Drowning Wave sinking the Pirate Gang was not marked'); }
  { const x = pos('siren', 'pirate_gang', 0, 10); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Siren Song') }, tails); ok(!x.T.dj, 'badge: Davy Jones', 'marked for Siren Song'); }
  for (const i of [0, 1]) { const x = pos('kraken', 'pirate_gang', 0, 10); const e = E.apply(x.st, x.p, { type: 'attack', idx: i }, tails); ok(!e && x.O.ko.includes(x.foe.iid) && x.T.dj === true, 'badge: Davy Jones', `the Kraken's attack ${i} sinking the Pirate Gang was not marked: ${e}`); }
  { const x = pos('kraken', 'elf', 0, 10); E.apply(x.st, x.p, { type: 'attack', idx: 0 }, tails); ok(!x.T.dj, 'badge: Davy Jones', 'marked for the Kraken against an Elf'); }
  { const x = pos('demi_god', 'lightning_goddess', 0, 10); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Hammer Punch') }, tails); ok(x.O.ko.includes(x.foe.iid) && x.T.di === true, 'badge: Daddy Issues', 'Demi God knocking out Zeus was not marked'); }
  { const x = pos('elf', 'minotaur'); const b = x.O.chars[x.O.bench[0]]; b.cid = 'cyclops'; b.dmg = E.def(b).hp - 10;
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Moonlit Arrow'), target: b.iid }, tails); ok(!e && x.O.ko.includes(b.iid) && x.T.be === true, 'badge: Bullseye', 'Moonlit Arrow on a Bench Cyclops was not marked: ' + e); }
  { const x = pos('elf', 'cyclops', 0, 10); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Moonlit Arrow') }, tails); ok(x.O.ko.includes(x.foe.iid) && !x.T.be, 'badge: Bullseye', 'marked for a Cyclops in the Arena'); }
  // Black Death: Street Rat's The Plague knocks out the Jolly King, with the hit itself or later through its infection
  { const x = pos('street_rat', 'good_king', 0, 20); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'The Plague') }, tails); ok(!e && x.O.ko.includes(x.foe.iid) && x.T.bd === true, 'badge: Black Death', 'not earned when The Plague knocked out the Jolly King: ' + e); }
  { const x = pos('street_rat', 'good_king'); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'The Plague') }, tails); ok(x.foe.status.infect && !x.O.ko.includes(x.foe.iid) && !x.T.bd, 'badge: Black Death', 'earned for only infecting the Jolly King'); }
  { const x = pos('pixie', 'good_king'); const rat = x.P.chars[x.P.bench[0]]; rat.cid = 'street_rat'; x.foe.status.infect = 2; x.foe.status.infectBy = rat.iid; x.foe.dmg = E.def(x.foe).hp - 10;
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Pixie Dust') }, tails); ok(!e && x.O.ko.includes(x.foe.iid) && x.T.bd === true, 'badge: Black Death', 'not earned when the plague infection knocked out the Jolly King: ' + e); }
  { const x = pos('pixie', 'good_king'); const z = x.P.chars[x.P.bench[0]]; z.cid = 'zombie_barbarian'; x.foe.status.infect = true; x.foe.status.infectBy = z.iid; x.foe.dmg = E.def(x.foe).hp - 10;
    E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Pixie Dust') }, tails); ok(x.O.ko.includes(x.foe.iid) && !x.T.bd, 'badge: Black Death', "earned when the Zombie's infection knocked out the Jolly King"); }
  { const x = pos('street_rat', 'elf', 0, 20); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'The Plague') }, tails); ok(x.O.ko.includes(x.foe.iid) && !x.T.bd, 'badge: Black Death', 'earned for knocking out someone other than the Jolly King'); }
  // Lucky Dog: counts flips won, not a Loaded Coin, and needs more than LUCKY_DOG
  { const x = pos('village_idiot', 'minotaur'); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Stupid Question') }, heads); ok(x.T.fw === 1, 'badge: Lucky Dog', 'a won flip was not counted (' + x.T.fw + ')'); }
  { const x = pos('village_idiot', 'minotaur'); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Stupid Question') }, tails); ok(!x.T.fw, 'badge: Lucky Dog', 'a lost flip was counted'); }
  { const x = pos('village_idiot', 'minotaur'); x.P.loaded = 2; E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Stupid Question') }, tails); ok(!x.T.fw, 'badge: Lucky Dog', 'a Loaded Coin flip was counted'); }
  // Loaded Coin goes its holder's way: their flips land heads, the opponent's land tails
  { const x = pos('village_idiot', 'minotaur'); x.P.loaded = 2; E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Stupid Question') }, tails); const f = x.st.coins.sets.flatMap(z => z.flips); ok(f.length && f.every(h => h), 'Loaded Coin', 'the holder lost a flip'); }
  { const x = pos('village_idiot', 'minotaur'); x.O.loaded = 2; E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Stupid Question') }, heads); const f = x.st.coins.sets.flatMap(z => z.flips); ok(f.length && f.every(h => !h) && !x.T.fw, 'Loaded Coin', "the opponent's Loaded Coin did not make the flip land tails"); }
  for (const [n, want] of [[E.LUCKY_DOG, false], [E.LUCKY_DOG + 1, true]]) { const x = pos('elf', 'elf'); x.T.fw = n; E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails); ok(x.st.sum.seats[x.p].ld === want, 'badge: Lucky Dog', `${n} flips won gave ${x.st.sum.seats[x.p].ld}`); }
  // Playing With a Full Deck: the shared draw pile is emptied, and both players get it
  const turnDraw = (deckN, discN) => { const x = pos('elf', 'elf'); const all = x.st.deck.splice(0).concat(x.st.discard.splice(0)); x.st.deck = all.splice(0, deckN); x.st.discard = all.splice(0, discN); x.P.hand = []; x.st.t.drawn = false; x.err = E.apply(x.st, x.p, { type: 'draw' }, tails); return x; };
  { const x = turnDraw(1, 5); ok(!x.err && x.T.dk === true && x.OT.dk === true, 'badge: Full Deck', 'drawing the last card did not count for both players: ' + x.err);
    E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails); ok(x.st.sum.seats[0].dk === true && x.st.sum.seats[1].dk === true, 'badge: Full Deck', 'not in the game summary for both players'); }
  { const x = turnDraw(2, 5); ok(!x.err && !x.T.dk && !x.OT.dk, 'badge: Full Deck', 'earned with a card still in the draw pile'); E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails); ok(x.st.sum.seats[0].dk === false && x.st.sum.seats[1].dk === false, 'badge: Full Deck', 'in the summary without the pile running out'); }
  { const x = turnDraw(0, 5); ok(!x.err && x.T.dk === true && x.st.deck.length === 4 && x.P.hand.length === 1, 'badge: Full Deck', 'a reshuffle of the discard pile did not count: ' + x.err); }
  // The three suit badges: a team of one class, with Classless Players as wild
  for (const [team, want] of [[['elf', 'pixie', 'ghost', 'siren', 'wizard'], 'D'], [['elf', 'pixie', 'white_wizard', 'village_idiot', 'zombie_barbarian'], 'D'],
    [['goblin', 'grendel', 'lightning_goddess'], 'S'], [['minotaur', 'cyclops', 'orc', 'stressed_mom', 'coal'], 'C'],
    [['elf', 'pixie', 'ghost', 'siren', 'goblin'], ''], [['minotaur', 'goblin', 'white_wizard'], ''],
    [['white_wizard', 'village_idiot', 'zombie_barbarian', 'lightning_goddess', 'stressed_mom'], ''], [['elf', 'pixie'], ''], [[], '']])
    ok(E.teamSuit(team) === want, 'badge: suit team', `${team.join(', ') || 'an empty team'} gave "${E.teamSuit(team)}", not "${want}"`);
  for (const d of D.PLAYERS) ok(E.teamSuit([d.id, d.id, d.id]) === (d.cls === 'royal' ? '' : D.CLASSES[d.cls].suit), 'badge: suit team', d.name + ' is not counted under its own class');
  { const x = pos('elf', 'elf'); const ids = ['elf', 'white_wizard', 'pixie', 'village_idiot', 'ghost']; Object.values(x.P.chars).forEach((c, i) => { c.cid = ids[i % ids.length]; }); Object.values(x.O.chars).forEach((c, i) => { c.cid = i ? 'minotaur' : 'goblin'; });
    E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails); ok(x.st.sum.seats[x.p].fl === 'D' && x.st.sum.seats[1 - x.p].fl === '', 'badge: suit team', `the game summary gave "${x.st.sum.seats[x.p].fl}" and "${x.st.sum.seats[1 - x.p].fl}"`); }
  // Hoarder
  for (const [n, want] of [[9, true], [8, false]]) { const x = pos('elf', 'elf'); x.P.hand = x.st.deck.splice(0, n); E.apply(x.st, 1 - x.p, { type: 'forfeit' }, tails); ok(x.st.sum.seats[x.p].hd === want, 'badge: Hoarder', `${n} cards in hand gave ${x.st.sum.seats[x.p].hd}`); }
  // ----- heart-scaled attacks, the 5 coin Reindeer Games and Zombie's spreading infection -----
  // the attacker keeps 8 plain energy cards plus exactly n heart cards
  const hearts = (x, n) => { const h = x.me.energy.filter(E.isHeart), o = x.me.energy.filter(c => !E.isHeart(c)); ok(h.length >= n, 'rule: hearts set-up', 'not enough hearts to test with'); x.me.energy = o.slice(0, 8).concat(h.slice(0, n)); return x; };
  for (const [who, atk, base, per] of [['stressed_mom', 'House Stew', 20, 10]]) for (const n of [0, 1, 2]) {
    const x = hearts(pos(who, 'coal'), n); x.me.dmg = 70;
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, atk) }, tails);
    ok(!e && x.me.dmg === 70 - (base + per * n), 'rule: ' + atk, `${n} hearts healed ${70 - x.me.dmg}, not ${base + per * n}: ${e}`);
  }
  // White Light: 10 plus 10 for every heart on him, and it heals him (nobody else) 20, even when the hit is blocked
  for (const [n, block] of [[0, 0], [1, 0], [3, 0], [0, 30]]) {
    const x = hearts(pos('white_wizard', 'coal'), n), pal = x.P.chars[x.P.bench[0]]; x.me.dmg = 50; pal.dmg = 60; if (block) x.foe.status.shell = block;
    const want = Math.max(0, 10 + 10 * n - block), shown = E.preview(x.st, x.p, x.me.iid, E.def(x.me).attacks[idx(x.me, 'White Light')], x.foe.iid);
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'White Light') }, tails);
    ok(!e && x.foe.dmg === want, 'rule: White Light', `${n} hearts did ${x.foe.dmg}, not ${want}: ${e}`);
    ok(shown.dmg === want, 'rule: White Light', `the card showed ${shown.dmg}, not ${want}`);
    ok(x.me.dmg === 30 && pal.dmg === 60 && !x.me.status.shell, 'rule: White Light', `left him at ${x.me.dmg} damage (want 30), his Bench at ${pal.dmg} (want 60), shield ${x.me.status.shell}`);
  }
  { const x = hearts(pos('white_wizard', 'street_rat'), 1); x.me.dmg = 50; const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'White Light') }, heads); ok(!e && !x.foe.dmg && x.me.dmg === 50, 'rule: White Light', `a dodged White Light still healed him or hit: ${e}`); }
  for (const n of [0, 2]) {
    const x = hearts(pos('stressed_mom', 'coal'), n); x.me.energy = x.me.energy.concat(x.st.deck.filter(c => !E.isHeart(c)).slice(0, 4));
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Bar Brawl') }, tails);
    ok(!e && x.foe.dmg === 30 + 10 * n && x.me.dmg === 0, 'rule: Bar Brawl', `${n} hearts did ${x.foe.dmg} (want ${30 + 10 * n}) and ${x.me.dmg} to herself (want 0): ${e}`);
    ok(x.O.bench.every(i => x.O.chars[i].dmg === 20) && x.P.bench.every(i => x.P.chars[i].dmg === 0), 'rule: Bar Brawl', 'the Bench damage is not 20 to theirs and 0 to her own');
  }
  // ----- the 36 Player deck: drain, Thorns, the Bench auras, pairs, charge-up, Last Laugh, Juggle and Undertow -----
  const pass = x => { E.apply(x.st, 1 - x.p, { type: 'draw' }, tails); return E.apply(x.st, 1 - x.p, { type: 'endTurn' }, tails); }; // the other player draws and ends the turn
  { const x = pos('wizard', 'coal'); x.me.dmg = 50; const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Black Magic Beam') }, tails); ok(!e && x.me.dmg === 30 && x.foe.dmg > 0, 'rule: drain', `Black Magic Beam left Dark Wizard at ${x.me.dmg} damage, not 30: ${e}`); }
  { const x = pos('barbarian', 'poison_oak'); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Axe Swing') }, tails); ok(!e && x.me.dmg === 10 && x.foe.dmg === 40, 'rule: Thorns', `the attacker took ${x.me.dmg}, not 10: ${e}`); }
  { const x = pos('barbarian', 'coal'); x.P.chars[x.P.bench[0]].cid = 'orc'; const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Axe Swing') }, tails); ok(!e && x.foe.dmg === 50, 'rule: War Drums', `Axe Swing did ${x.foe.dmg}, not 50: ${e}`); }
  { const x = pos('orc', 'coal'); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Club Smash') }, tails); ok(!e && x.foe.dmg === 40, 'rule: War Drums', `War Orc boosted himself in the Arena: ${x.foe.dmg}`); }
  { const x = pos('barbarian', 'coal'); x.P.chars[x.P.bench[0]].cid = 'elf'; x.me.dmg = 50; E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Axe Swing') }, tails); const e = pass(x); ok(!e && x.me.dmg === 40, 'rule: Elven Blessing', `the Arena Player is at ${x.me.dmg} damage, not 40: ${e}`); }
  { const x = pos('cyclops', 'coal'); x.O.chars[x.O.bench[0]].cid = 'hunchback'; const t = x.O.chars[x.O.bench[1]]; t.cid = 'barbarian';
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Boulder Toss'), target: t.iid }, tails); ok(!e && t.dmg === 30, 'rule: Sanctuary', `a Bench Player took ${t.dmg}, not 30: ${e}`); }
  { const x = pos('cyclops', 'coal'); x.O.chars[x.O.bench[0]].cid = 'hunchback'; const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Boulder Toss') }, tails); ok(!e && x.foe.dmg === 40, 'rule: Sanctuary', `it protected the Arena Player too: ${x.foe.dmg}`); }
  { const x = pos('barbarian', 'elf', 0, 10); x.O.chars[x.O.bench[0]].cid = 'village_idiot'; const n = x.O.hand.length; const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Axe Swing') }, tails); ok(!e && x.O.ko.includes(x.foe.iid) && x.O.hand.length === n + 1, 'rule: Comic Relief', `the hand went from ${n} to ${x.O.hand.length}: ${e}`); }
  { const x = pos('minotaur', 'coal'); x.P.chars[x.P.bench[0]].cid = 'stressed_mom'; ok(E.retreatCost(x.P, x.me) === 1, 'rule: On the House', 'Minotaur\'s retreat does not cost 1 with Tavern Keeper on the Bench');
    const e = E.apply(x.st, x.p, { type: 'retreat', to: x.P.bench[1], cardIds: [x.me.energy[0].id] }, tails); ok(!e && x.P.bench.includes(x.me.iid), 'rule: On the House', 'the cheaper retreat was refused: ' + e); }
  { const x = pos('minotaur', 'coal'); x.me.cid = 'stressed_mom'; x.P.chars[x.P.bench[0]].cid = 'barbarian'; ok(E.retreatCost(x.P, x.me) === 1, 'rule: On the House', 'it worked from the Arena'); }
  E.setPoker(true); // Righteous Hand is a plain 60 now: the poker hand rule does what its pair bonus did
  for (const [ranks, want] of [[['K', 'K', 'Q'], 80], [['K', 'K', 'K'], 90], [['K', 'Q', 'A'], 80], [['K', 'K', 'Q', 'Q'], 80], [['K', '9', '4'], 60]]) {
    const x = pos('good_king', 'coal'); const all = x.me.energy.concat(x.st.deck, x.P.hand, x.O.hand); const used = new Set();
    x.me.energy = ranks.map(r => { const c = all.find(c => c.r === r && !used.has(c.id)); used.add(c.id); return c; });
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Righteous Hand') }, tails); ok(!e && x.foe.dmg === want, 'rule: pairs', `${ranks.join(' ')} did ${x.foe.dmg}, not ${want}: ${e}`);
  }
  E.setPoker(false);
  { const x = pos('dragon', 'coal'); const i = idx(x.me, 'Backdraft');
    ok(E.preview(x.st, x.p, x.me.iid, E.def(x.me).attacks[i]).dmg === 0, 'rule: charge-up', 'an uncharged Backdraft shows damage');
    let e = E.apply(x.st, x.p, { type: 'attack', idx: i }, tails); ok(!e && x.foe.dmg === 0 && x.me.status.charge === 'Backdraft' && x.st.turn === 1 - x.p, 'rule: charge-up', `the first use did ${x.foe.dmg} or did not charge: ${e}`);
    e = pass(x); E.apply(x.st, x.p, { type: 'draw' }, tails);
    ok(E.preview(x.st, x.p, x.me.iid, E.def(x.me).attacks[i]).dmg === 110, 'rule: charge-up', 'a charged Backdraft does not show 110');
    e = E.apply(x.st, x.p, { type: 'attack', idx: i }, tails); ok(!e && x.foe.dmg === 110 && !x.me.status.charge, 'rule: charge-up', `the charged attack did ${x.foe.dmg}, not 110: ${e}`); }
  { const x = pos('dragon', 'coal'); x.me.status.charge = 'Backdraft'; const e = E.apply(x.st, x.p, { type: 'retreat', to: x.P.bench[0], cardIds: x.me.energy.slice(0, 2).map(c => c.id) }, tails); ok(!e && !x.me.status.charge, 'rule: charge-up', 'the charge survived a retreat: ' + e); }
  { const x = pos('barbarian', 'jester', 0, 10); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Axe Swing') }, tails); ok(!e && x.O.ko.includes(x.foe.iid) && x.me.dmg === 30, 'rule: Last Laugh', `the attacker took ${x.me.dmg}, not 30: ${e}`); }
  { const x = pos('barbarian', 'jester'); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Axe Swing') }, tails); ok(x.me.dmg === 0, 'rule: Last Laugh', 'it went off without a knockout'); }
  for (const [rng, want] of [[heads, 40], [tails, 10]]) { const x = pos('jester', 'wizard'); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Juggle') }, rng); ok(!e && x.foe.dmg === want, 'rule: Juggle', `did ${x.foe.dmg}, not ${want}: ${e}`); }
  { const x = pos('kraken', 'coal'); const other = x.O.bench[0];
    let e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Undertow') }, tails);
    ok(!e && x.foe.dmg === 50 && x.O.bench.includes(x.foe.iid) && x.foe.status.sunk && !x.O.arena, 'rule: Undertow', 'the target was not dragged to the Bench: ' + e);
    ok(!!E.apply(x.st, 1 - x.p, { type: 'promote', iid: x.foe.iid }, tails), 'rule: Undertow', 'the dragged Player could step straight back in');
    e = E.apply(x.st, 1 - x.p, { type: 'promote', iid: other }, tails); ok(!e && x.O.arena === other && x.st.turn === 1 - x.p, 'rule: Undertow', 'the replacement was refused: ' + e);
    E.apply(x.st, 1 - x.p, { type: 'draw' }, tails); const up = x.O.chars[other]; up.energy = up.energy.concat(x.st.deck.splice(0, 3));
    ok(!!E.apply(x.st, 1 - x.p, { type: 'retreat', to: x.foe.iid, cardIds: up.energy.slice(0, E.retreatCost(x.O, up)).map(c => c.id) }, tails), 'rule: Undertow', 'it could retreat back in on the next turn');
    E.apply(x.st, 1 - x.p, { type: 'endTurn' }, tails); ok(!x.foe.status.sunk, 'rule: Undertow', 'it is still dragged under after its owner\'s turn'); }
  { const x = pos('kraken', 'coal'); for (const i of x.O.bench.splice(0)) x.O.ko.push(i); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Undertow') }, tails); ok(!e && x.O.arena === x.foe.iid && x.foe.dmg === 50, 'rule: Undertow', 'it moved a Player with no Bench: ' + e); }
  for (const [rng, want] of [[heads, 100], [tails, 0]]) {
    const x = pos('rudolph', 'kraumpus'); const from = x.st.log.length;
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Reindeer Games') }, rng);
    const line = x.st.log.slice(from).find(l => l.startsWith('Flips:')) || '';
    ok(!e && x.foe.dmg === want && (line.match(/\b[HT]\b/g) || []).length === 5, 'rule: Reindeer Games', `did ${x.foe.dmg}, want ${want}; log: ${line}; ${e}`);
  }
  { const x = pos('rudolph', 'coal'); let n = 0; const rng = () => (n++ % 2 ? 0.9 : 0.1); E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Reindeer Games') }, rng); ok(x.foe.dmg > 0 && x.foe.dmg < 100 && x.foe.dmg % 20 === 0, 'rule: Reindeer Games', 'a mixed flip did ' + x.foe.dmg); }
  { const x = pos('rudolph', 'coal'); ok(E.preview(x.st, x.p, x.me.iid, E.def(x.me).attacks[idx(x.me, 'Reindeer Games')]).printed === 100 && E.snapMax({}) === 90, 'rule: Reindeer Games', 'the best case shown is not 100, or 3 coin attacks changed'); }
  // Street Rat's Bite infects the target (Dec 12), like Undead Infection
  { const x = pos('street_rat', 'minotaur'); const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Bite') }, tails);
    ok(!e && x.foe.dmg > 0 && x.foe.status.infect === true && x.foe.status.pest && x.foe.status.infectBy === x.me.iid, 'rule: Bite infects', 'Bite did not hit and infect the target: ' + e + ' ' + JSON.stringify(x.foe.status) + ' ' + x.foe.dmg); }
  // Undead Infection: the target is infected; going to the Bench infects the rest of its team, staying or healing first does not
  for (const mode of ['retreat', 'stay', 'heal']) {
    const x = pos('zombie_barbarian', 'coal'); const o = 1 - x.p;
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'Undead Infection') }, tails);
    ok(!e && x.foe.status.infect && x.foe.status.pest && x.O.bench.every(i => !x.O.chars[i].status.infect), 'rule: Undead Infection', 'the target was not marked, or the Bench was infected at once: ' + e);
    E.apply(x.st, o, { type: 'draw' }, tails);
    if (mode === 'heal') { const h = { id: 'test-heart', r: '5', s: 'H' }; x.O.hand.push(h); const he = E.apply(x.st, o, { type: 'heal', iid: x.foe.iid, cardId: h.id }, tails); ok(!he && !x.foe.status.infect, 'rule: Undead Infection', 'a heart did not cure it: ' + he); }
    if (mode !== 'stay') {
      x.foe.energy = x.st.deck.splice(0, E.def(x.foe).retreat);
      const re = E.apply(x.st, o, { type: 'retreat', to: x.O.bench[0], cardIds: x.foe.energy.map(c => c.id) }, tails);
      ok(!re, 'rule: Undead Infection', 'the retreat was refused: ' + re);
    }
    const others = [x.O.arena, ...x.O.bench].filter(i => i !== x.foe.iid && !x.O.ko.includes(i)).map(i => x.O.chars[i]);
    const want = mode === 'retreat';
    ok(others.length > 0 && others.every(c => !!c.status.infect === want), 'rule: Undead Infection', `${mode}: the rest of the team ${want ? 'was not' : 'was'} infected`);
  }
  // Every infection an attack gives is contagious and spreads once: The Plague's victims carry it too, a Player that caught it from a
  // teammate does not pass it on, and a carrier that has spread it cannot spread it again.
  {
    const x = pos('street_rat', 'coal'); const o = 1 - x.p;
    x.me.energy = x.st.deck.filter(c => c.s === 'S').slice(0, 4);
    const e = E.apply(x.st, x.p, { type: 'attack', idx: idx(x.me, 'The Plague') }, tails);
    const team = () => [x.O.arena, ...x.O.bench].filter(i => !x.O.ko.includes(i)).map(i => x.O.chars[i]);
    ok(!e && team().length > 1 && team().every(c => c.status.infect && c.status.pest), 'rule: contagious infection', 'The Plague did not leave every Player infected and contagious: ' + e);
    // cure the whole Bench, then the Arena Player (still a carrier) goes to the Bench: they all catch it again, unmarked
    const carrier = x.O.chars[x.O.arena], rest = () => team().filter(c => c !== carrier);
    for (const c of rest()) { delete c.status.infect; delete c.status.pest; }
    E.pestSpread(x.st, x.O, carrier);
    ok(rest().every(c => c.status.infect && !c.status.pest) && carrier.status.infect && !carrier.status.pest, 'rule: contagious infection', 'a Plague carrier did not spread it, or the mark stayed');
    // second hand: one of those teammates goes to the Bench with a cured teammate around, and nothing spreads
    const second = rest()[0], third = rest()[1]; delete third.status.infect;
    E.pestSpread(x.st, x.O, second);
    ok(!third.status.infect, 'rule: contagious infection', 'a Player that caught it from a teammate passed it on');
    // and the original carrier cannot spread it a second time
    E.pestSpread(x.st, x.O, carrier);
    ok(!third.status.infect, 'rule: contagious infection', 'a carrier spread it twice');
  }
}

// ---------- run ----------
console.log(`Motley52 checks (${FULL ? 'full' : 'quick'} run)`);
const v = versions();
// notifications: sw.js must never serve the game's files (no fetch handler), or players could get a stale build
{
  const vm = require('vm');
  for (const f of ['sw.js', 'push.js']) {
    let src = ''; try { src = fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch (e) { }
    ok(!!src, 'notifications', f + ' is missing');
    try { new vm.Script(src, { filename: f }); } catch (e) { ok(false, 'notifications', f + ' does not parse: ' + e.message); }
  }
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  ok(!/addEventListener\(\s*['"]fetch['"]/.test(sw) && !/caches\./.test(sw), 'notifications', 'sw.js must not handle fetch or use caches');
  ok(fs.existsSync(path.join(ROOT, 'icons', 'badge-96.png')), 'notifications', 'icons/badge-96.png is missing');
}
console.log(`  Version numbers agree: ${v}`);
// every icon the game shows has its artwork, and the picture file is a real picture: a .png rendered from a page that
// could not load the .svg comes out as a tiny "broken image" picture (under 2 KB), which the phones then show
{
  const map = JSON.parse(/var MAP = (\{.*?\});/.exec(fs.readFileSync(path.join(ROOT, 'emoji.js'), 'utf8'))[1]);
  let n = 0;
  for (const code of new Set(Object.values(map))) {
    if (/-mint$/.test(code)) { const w = path.join(ROOT, 'emoji', code + '.webp'); ok(fs.existsSync(w) && fs.statSync(w).size > 400, 'icons', `emoji/${code}.webp is missing or empty: run tools/mint-icons.py`); n++; continue; } // the mint's are only a .webp
    const png = path.join(ROOT, 'emoji', code + '.png'), svg = path.join(ROOT, 'emoji', code + '.svg');
    ok(fs.existsSync(svg), 'icons', `emoji/${code}.svg is missing`);
    ok(fs.existsSync(png) && fs.statSync(png).size > 3000, 'icons', `emoji/${code}.png is missing or is a broken-image picture: render it again with tools/emoji-png.py`);
    n++;
  }
  // the pack players download holds exactly these icons, matches the single files, and carries the fingerprint emoji.js asks for
  {
    const h = require('crypto').createHash('sha256'), buf = fs.readFileSync(path.join(ROOT, 'emoji', 'icons.pack'));
    const len = buf.readUInt32LE(0), head = JSON.parse(buf.toString('utf8', 4, 4 + len)); let at = 4 + len;
    for (const [code, size] of head.f) {
      const pic = buf.subarray(at, at + size), one = path.join(ROOT, 'emoji', code + '.webp'); at += size;
      h.update(code + '\0'); h.update(pic);
      ok(fs.existsSync(one) && fs.readFileSync(one).equals(pic), 'icons', `emoji/${code}.webp is not the picture in icons.pack: run python3 tools/icon-pack.py`);
    }
    const alts = [...new Set(Object.values(map))].filter(c => /-(alt|mint)$/.test(c)); // the mint's icons and second colors load one by one, outside the pack
    // our own artwork is shown as the picture made from its SVG, never as the SVG itself: iPhones draw the shading pixelated
    ok(!/emoji\/[^`'"\s]*\.svg[?`'"]/.test(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8')), 'icons', 'app.js shows an SVG from emoji/ directly: use its .webp (tools/art-png.py)');
    for (const d of ['', 'beer']) for (const f of fs.readdirSync(path.join(ROOT, 'emoji', d))) if (f.endsWith('.svg') && f !== 'trophy-sign-options.svg' && (d || /^(trophy|badge|deck)-|^(coin-stack|arcade-cabinet|sa-missile)\./.test(f))) {
      ok(fs.existsSync(path.join(ROOT, 'emoji', d, f.replace('.svg', '.webp'))), 'icons', `emoji/${d ? d + '/' : ''}${f} has no picture: run python3 tools/art-png.py`);
      if (f.startsWith('trophy-')) ok(fs.existsSync(path.join(ROOT, 'emoji', f.replace('.svg', '-big.webp'))), 'icons', `emoji/${f} has no big picture: run python3 tools/art-png.py`);
    }
    for (const c of alts) ok(fs.existsSync(path.join(ROOT, 'emoji', c + '.webp')), 'icons', `emoji/${c}.webp is missing: run python3 tools/icon-pack.py`);
    const want = [...new Set(Object.values(map))].filter(c => !alts.includes(c)).sort().join(), fp = h.digest('hex').slice(0, 10);
    const asked = (fs.readFileSync(path.join(ROOT, 'emoji.js'), 'utf8').match(/var PACK = '([0-9a-f]+)'/) || [])[1];
    ok(at === buf.length && head.f.map(f => f[0]).sort().join() === want, 'icons', 'icons.pack does not hold the icons in emoji.js: run python3 tools/icon-pack.py');
    ok(fp === head.h && fp === asked, 'icons', 'the icon fingerprint in emoji.js is not the one of icons.pack: run python3 tools/icon-pack.py');
  }
  const used = new Set();
  for (const d of E.poolFor({ xmas: true }).concat(D.PLAYERS, E.SUMMER)) used.add(d.icon);
  for (const a of D.ACTIVITIES) { used.add(a.icon); used.add(E.act({ xmas: true }, a.id).icon); used.add(E.act({ space: true }, a.id).icon); }
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  for (const ic of used) { let t = ic.replace(/️/g, ''); for (const k of keys) t = t.split(k).join(''); ok(!t, 'icons', `the icon ${ic} has no artwork in emoji.js`); }
  console.log(`  Icons: ${n} pictures, all real`);
}
// the beers on tap: the site's list (beers.js), the database's (beer_names() in schema.sql) and the mugs agree
{
  const B = require(path.join(ROOT, 'beers.js'));
  const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'schema.sql'), 'utf8');
  const m = sql.match(/function public\.beer_names\(\)[\s\S]*?select '(\{[\s\S]*?\})'::jsonb/);
  let db = {}; try { db = JSON.parse(m[1].replace(/''/g, "'")); } catch (e) { ok(false, 'beers', 'beer_names() in schema.sql does not parse'); }
  ok(B.BEERS.length === 52, 'beers', `${B.BEERS.length} beers on tap, not 52`);
  for (const s of B.BEER_SUITS) ok(B.BEERS.filter(b => b.suit === s.suit).length === 13, 'beers', s.name + ' does not have 13 beers');
  ok(new Set(B.BEERS.map(b => b.suit + b.rank)).size === 52, 'beers', 'two beers share a card');
  ok(Object.keys(db).length === B.BEERS.length, 'beers', 'beer_names() and beers.js list a different number of beers');
  for (const b of B.BEERS) {
    ok(db[b.id] === b.name, 'beers', `${b.id}: beers.js says ${b.name}, schema.sql says ${db[b.id]}`);
    ok(fs.existsSync(path.join(ROOT, 'emoji', 'beer', 'beer-' + b.id + '.svg')), 'beers', `emoji/beer/beer-${b.id}.svg is missing: run python3 tools/make-beers.py`);
  }
  const cm = sql.match(/function public\.cocoa_names\(\)[\s\S]*?select '(\{[\s\S]*?\})'::jsonb/), cdb = cm ? JSON.parse(cm[1].replace(/''/g, "'")) : {};
  ok(B.COCOAS.length === 12 && Object.keys(cdb).length === B.COCOAS.length, 'beers', 'cocoa_names() and COCOAS list a different number of holiday drinks');
  for (const b of B.COCOAS) { ok(cdb[b.id] === b.name, 'beers', `${b.id}: beers.js says ${b.name}, schema.sql says ${cdb[b.id]}`);
    for (const f of ['beer-' + b.id, 'top-' + b.top]) ok(fs.existsSync(path.join(ROOT, 'emoji', 'beer', f + '.svg')), 'beers', `emoji/beer/${f}.svg is missing: run python3 tools/make-beers.py`); }
  const S = D.SEASON.xmas;
  { const nm = sql.match(/function public\.nye_drinks\(\)[\s\S]*?select '(\{[\s\S]*?\})'::jsonb/), ndb = nm ? JSON.parse(nm[1].replace(/''/g, "'")) : {};
    ok(B.NYE_DRINKS.length === 12 && Object.keys(ndb).length === 12 && B.NYE_ROWS.every(([g]) => B.NYE_DRINKS.filter(b => b.glass === g).length === 3), 'beers', "New Year's Eve is not three drinks in each of four glasses");
    for (const b of B.NYE_DRINKS) { ok(ndb[b.id] === b.name, 'beers', `${b.id}: beers.js says ${b.name}, schema.sql says ${ndb[b.id]}`);
      ok(fs.existsSync(path.join(ROOT, 'emoji', 'beer', 'beer-' + b.id + '.svg')), 'beers', `emoji/beer/beer-${b.id}.svg is missing: run python3 tools/make-space-drinks.py`); }
    ok(sql.includes(`p_at >= '${B.NYE.from}'::timestamptz and p_at < '${B.NYE.to}'::timestamptz`), 'beers', 'nye_time() in schema.sql has different hours from NYE in beers.js'); }
  ok([2027, 2028, 2032].every(y => E.season(Date.UTC(y, 11, 5, 12)) === 'xmas' && E.season(Date.UTC(y, 11, 25, 12)) === 'xmas' && !E.season(Date.UTC(y, 11, 4, 12)) && !E.season(Date.UTC(y, 11, 26, 12))), 'beers', 'Christmas does not come back every year');
  ok(sql.includes(`'MMDD') between '${S.from}' and '${S.to}'`), 'beers', 'cocoa_time() in schema.sql has different days from SEASON in data.js');
  console.log(`  On tap: ${B.BEERS.length} beers and ${B.COCOAS.length} holiday drinks, matching the database lists`);
}
// the character rankings: the Classic deck's 36, 1 to 36, by win share in ranked games
// the Tavern Keeper's nightly word (recap.js): every telling comes out whole
{
  const R = require(path.join(ROOT, 'recap.js')), W = 'tavern keeper';
  const u = n => '00000000-0000-4000-8000-00000000000' + n, P = n => ({ id: u(n), name: 'P' + n });
  const g = (o, up) => Object.assign({ turns: 32, xmas: true, why: null, quit: false, ms: [698251, 539237], tally: [{ hl: 310, pk: { p0_grinch: 2 } }, { hl: 140 }],
    pl: [{ ko: 4, up: up || ['p0_grinch'], chars: { p0_grinch: { c: 'grinch', d: 80, r: true }, p0_goblin: { c: 'goblin', d: 0, r: false } } }, { ko: 5, up: [], chars: { p1_witch: { c: 'witch', d: 80, r: false } } }],
    log: ["--- P1's turn ---", 'Mr Grinch uses Garlic Breath!', 'Red Mage is knocked out!'] }, o);
  const M = (id, x, gg, b) => Object.assign({ id, w: u(1), a: P(1), b: b === undefined ? P(2) : b, early: true, out: false, g: gg }, x);
  for (let day = 1; day <= 12; day++) {
    const t = R.tell({ slug: 'x', day, size: 16, rounds: ['W1', 'L1', 'F1'], next: [{ a: P(1), b: P(3) }], champion: day === 12 ? P(1) : null,
      matches: [M('W1-1', {}, g()), M('W1-2', {}, g({ quit: true })), M('W1-3', {}, g({ why: { by: 'stall' } })), M('W1-4', {}, g({ why: { by: 'clock' } })), M('W1-5', {}, g({ why: { by: 'seed' } })),
        M('W1-6', {}, null), M('W1-7', { early: false, out: true }, null), M('W1-8', {}, null, null), M('W1-9', {}, g({}, ['p0_grinch', 'p0_goblin']))] }, E), all = JSON.stringify(t);
    ok(t.matches.length === 9 && !/undefined|null|NaN|[{}]\w+[{}]/.test(all.replace(/^\{|\}$/g, '')), W, 'a telling came out broken: ' + all.slice(0, 300));
    ok(t.matches[0] === `[[P1|${u(1)}]] beat [[P2|${u(2)}]] with only Mr Grinch left (10 HP).`, W, 'a match line changed: ' + t.matches[0]);
    ok(!t.notice, W, 'she announced a change of hours when there was none');
    ok(t.stats.length >= 4, W, 'too few stats: ' + all);
  }
}
{ // the hour matches end changes: she says so the night before, and only then
  const R = require(path.join(ROOT, 'recap.js')), n = (close, close_next) => R.tell({ day: 1, size: 16, matches: [], close, close_next }, E).notice;
  ok(/end at 10 PM Central, not midnight/.test(n('midnight', '10 PM')) && !n('10 PM', '10 PM') && !n('10 PM', null), 'tavern keeper', 'the change of hours is announced wrong');
}
// the character rankings: each deck ranks its own 36, by win share in ranked games
{
  const W = 'character rankings', R = (card, games, wins) => ({ card, games, wins });
  const full = (r, n) => r.decks[n].length === 36 && r.decks[n].every((x, i) => x.rank === i + 1);
  const a = E.cardRanks([]), b = E.cardRanks([R('goblin', 4, 4), R('orc', 20, 14), R('wizard', 10, 7), R('ghost', 6, 1), R('elf', 12, 2), R('grinch', 9, 9), R('gingerbread', 5, 5), R('rudolph', 5, 5), R('sb_kaiju', 3, 2), R('sb_emperor', 3, 0), R('nobody', 3, 3)]);
  for (const r of [a, b, E.cardRanks(null)]) ok(full(r, 'classic') && full(r, 'space') && Object.keys(r.byId).length === 72, W, 'a deck is not ranked 1 to 36, each number once');
  const at = id => b.byId[id].rank;
  ok(at('goblin') === 1 && at('orc') === 2 && at('wizard') === 3 && at('elf') === 36 && at('ghost') === 35, W, `wrong order: ${['goblin', 'orc', 'wizard', 'ghost', 'elf'].map(at)}`);
  ok(at('sb_kaiju') === 1 && at('sb_emperor') === 36, W, 'the Space Bar deck is not ranked on its own');
  ok(!D.PLAYERS.some(p => /^xmas/.test(p.event || '') && b.byId[p.id]), W, 'a Christmas Player has a place');
  ok(E.SPACE.every(p => p.paper > 0) && E.REGULAR.every(p => p.paper > 0), W, 'a Player has nothing to settle a tie with');
  ok(/where m\.ranked and m\.deck <> 'motley' and not coalesce/.test((fs.readFileSync(path.join(ROOT, 'supabase', 'schema.sql'), 'utf8').match(/function public\.card_rankings[\s\S]*?\$\$;/) || [''])[0]), W, 'card_rankings() should count ranked games only');
}
// what comes with the Space Bar deck (space.js): the database's lists, the engine's badges and the artwork agree
{
  const S = require(path.join(ROOT, 'space.js')), B = require(path.join(ROOT, 'beers.js')), W = 'space bar extras';
  const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'schema.sql'), 'utf8'), eng = fs.readFileSync(path.join(ROOT, 'engine.js'), 'utf8'), app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  let db = {}; try { db = JSON.parse(sql.match(/function public\.space_drinks\(\)[\s\S]*?select '(\{[\s\S]*?\})'::jsonb/)[1].replace(/''/g, "'")); } catch (e) { ok(false, W, 'space_drinks() in schema.sql does not parse'); }
  ok(S.SPACE_DRINKS.length === 52 && new Set(S.SPACE_DRINKS.map(b => b.suit + b.rank)).size === 52 && Object.keys(db).length === 52, W, 'not 52 drinks, one per card');
  for (const b of S.SPACE_DRINKS) {
    ok(db[b.id] === b.name, W, `${b.id}: space.js says ${b.name}, schema.sql says ${db[b.id]}`);
    ok(!B.BEERS.some(x => x.id === b.id || x.name === b.name), W, `${b.id} is already on the Tavern's menu`);
    ok(fs.existsSync(path.join(ROOT, 'emoji', 'beer', 'beer-' + b.id + '.svg')), W, `the picture of ${b.id} is missing: run python3 tools/make-space-drinks.py`);
  }
  const ids = S.SPACE_BADGES.filter(b => !b.tiers && !b.of).map(b => b.id).sort(), list = (sql.match(/function public\.space_badges\(\)[\s\S]*?array\[([\s\S]*?)\]/) || ['', ''])[1].match(/[a-z_]+/g).sort();
  ok(S.SPACE_BADGES.length === 52 && new Set(S.SPACE_BADGES.map(b => b.id)).size === 52 && new Set(S.SPACE_BADGES.map(b => b.icon)).size === 52, W, 'not 52 different badges');
  ok(ids.join() === list.join(), W, 'space.js and space_badges() list different badges');
  for (const id of ids) ok(new RegExp(`(spark\\([^)]*'${id}'|b\\.${id} = true|\\['${id}', '|[DCS]: '${id}')`).test(eng) || new RegExp(`'${id}'`).test(eng), W, `no rule in engine.js gives the badge ${id}`);
  const map = fs.readFileSync(path.join(ROOT, 'emoji.js'), 'utf8');
  for (const b of S.SPACE_BADGES) ok(/^[a-z]+$/.test(b.icon) ? fs.existsSync(path.join(ROOT, 'emoji', `badge-${b.icon}.svg`)) && app.includes(`'badge-${b.icon}'`) : map.includes(`"${b.icon.replace(/\ufe0f/g, '')}":`), W, `no artwork for the badge ${b.id}`);
  console.log(`  Space Bar extras: ${S.SPACE_BADGES.length} badges and ${S.SPACE_DRINKS.length} drinks, matching the database lists`);
}
{ // the leaderboard's month and year ends (Dec 18): she names the top players and the trophy, and nothing comes out broken
  const R = require(path.join(ROOT, 'recap.js')), u = n => '00000000-0000-4000-8000-00000000000' + n;
  const T = (n, w, l, place) => ({ id: u(n), name: 'P' + n, wins: w, losses: l, place });
  const yr = R.tell({ type: 'board', period: '2026', kind: 'horse', top: [T(1, 29, 9, 1), T(2, 15, 14, 2), T(3, 11, 16, 3)], busy: { id: u(1), name: 'P1', n: 38 }, sharp: { id: u(4), name: 'P4', wins: 5, losses: 1 }, games: 70, players: 9,
    months: [{ period: '2026-11', id: u(2), name: 'P2' }] }, E);
  const mo = R.tell({ type: 'board', period: '2027-01', kind: 'capricorn', top: [T(6, 2, 0, 1)], busy: null, sharp: null, games: 4, players: 4, months: null }, E);
  for (const t of [yr, mo]) ok(!/undefined|null|NaN/.test(JSON.stringify(t)) && t.matches.length === 0 && t.stats.length >= 2 && t.crown && t.notice, 'tavern keeper', 'a leaderboard telling came out broken: ' + JSON.stringify(t));
  ok(/champion of 2026 and takes the gold Horse/.test(yr.crown) && /Silver to \[\[P2/.test(yr.crown) && /Year of the Goat/.test(yr.notice) && yr.head === "2026 · The year's end", 'tavern keeper', 'the year end reads wrong: ' + JSON.stringify(yr));
  ok(/Capricorn trophy goes to \[\[P6/.test(mo.crown) && /clean for February/.test(mo.notice) && mo.head === "January 2027 · The month's end", 'tavern keeper', 'the month end reads wrong: ' + JSON.stringify(mo));
}
// the Tavern Regulars play with the site's rules as of their last deploy (supabase/functions/tavern-keeper/rules.ts)
{
  const K = require(path.join(ROOT, 'tools', 'sync-keeper.js'));
  let h = ''; try { h = (fs.readFileSync(K.OUT, 'utf8').match(/'([0-9a-f]{64})'/) || [])[1]; } catch (e) { }
  ok(h === K.hash(), 'tavern keeper', 'data.js, engine.js or ai.js changed: after the merge, run node tools/sync-keeper.js and redeploy tavern-keeper');
  console.log('  Tavern Regulars have the current rules');
}
data();
console.log(`  Card data: ${D.PLAYERS.length} Players, ${D.ACTIVITIES.length} Activity cards`);
batch('Computer vs computer', N.games, 0, false);
batch('Computer with made-up moves mixed in', N.chaos, 0.3, false);
batch('Save and reopen after every move', N.reload, 0.1, true);
E.setPoker(false); // the single rule checks below each test one rule on its own; the poker hand rule has its own checks at the end
rules();
// a Christmas Tournament deal: one Christmas Player each, dealt first, then 4 more with no repeats
{
  const isX = id => D.PLAYERS.find(p => p.id === id).event === 'xmas';
  let extra = 0;
  for (let s = 1; s <= 500; s++) {
    const st = E.newGame(['A', 'B'], seeded(s), { xmas: true, gift: true });
    const teams = st.players.map(P => P.bench.map(i => P.chars[i].cid));
    ok(teams.every(t => t.length === E.TEAM_SIZE && isX(t[0])), 'rule: tournament deal', `seed ${s}: a player was not dealt a Christmas Player first: ${JSON.stringify(teams)}`);
    ok(new Set(teams[0].concat(teams[1])).size === 2 * E.TEAM_SIZE, 'rule: tournament deal', `seed ${s}: a Player was dealt twice`);
    extra += teams.reduce((n, t) => n + t.slice(1).filter(isX).length, 0);
  }
  ok(extra > 0, 'rule: tournament deal', 'the other 4 never included a Christmas Player');
  let none = 0;
  for (let s = 1; s <= 500; s++) { const st = E.newGame(['A', 'B'], seeded(s), { xmas: true }); if (st.players.some(P => !P.bench.some(i => isX(P.chars[i].cid)))) none++; }
  ok(none > 0, 'rule: tournament deal', 'the holiday deal (no guarantee) changed');
  const reg = E.newGame(['A', 'B'], seeded(7), { gift: true });
  ok(reg.players.every(P => P.bench.every(i => !isX(P.chars[i].cid))), 'rule: tournament deal', 'a regular game was dealt a Christmas Player');
}
// the Christmas deck: the same cards under Christmas names, dealt in the season, and named that way all through a game
{
  const X = D.SKINS.xmas, old = D.PLAYERS.filter(p => p.event === 'xmas_old').map(p => p.id);
  const nums = d => JSON.stringify([d.cls, d.hp, d.retreat, d.attacks.map(a => Object.keys(a).filter(k => !['name', 'text', 'base'].includes(k)).sort().map(k => [k, a[k]]))]);
  for (const p of E.REGULAR) {
    const x = E.XDEF[p.id];
    ok(!!x === !!X.players[p.id], 'Christmas deck', `${p.name}: its Christmas look and the list of looks disagree`); if (!x) continue; // most Players keep their Classic look
    ok(nums(x) === nums(p), 'Christmas deck', `${p.name} and ${x.name} do not have the same numbers`);
    ok(x.attacks.length === p.attacks.length && x.attacks.every((a, i) => a.name && a.base === p.attacks[i].name), 'Christmas deck', `${x.name}: an attack lost its name`);
    ok(!p.ability === !x.ability, 'Christmas deck', `${x.name}: ability mismatch`);
  }
  for (const a of D.ACTIVITIES) ok(E.act({ xmas: true }, a.id).name === (X.activities[a.id] ? X.activities[a.id].name : a.name) && E.act(null, a.id).name === a.name, 'Christmas deck', `Activity card ${a.name} is named wrongly`);
  ok(Object.keys(X.players).length === 10 && X.only.join() === 'grinch,xmas_tree,sugar_plum,coal', 'Christmas deck', 'the Christmas deck is not the ten swaps and four additions Ruston chose on Dec 10');
  ok(/Nutcracker/.test(E.XDEF.undead_barbarian.ability) && E.XDEF.barbarian.name === 'Nutcracker', 'Christmas deck', "the Rat King's Sworn Enemy should be the Nutcracker");
  ok(E.poolFor({ xmas: true }).length === E.REGULAR.length + X.only.length && !E.poolFor({ xmas: true }).some(p => p.event && !X.only.includes(p.id)), 'Christmas deck', 'the Christmas pool is not the 36 plus the listed Christmas-only Players');
  for (let s = 1; s <= 300; s++) {
    const st = E.newGame(['A', 'B'], seeded(s), { xmas: true }), cs = st.players.flatMap(P => Object.values(P.chars));
    ok(st.xmas && cs.every(c => c.x === 1 && !old.includes(c.cid) && c.cid !== 'gingerbread'), 'Christmas deck', `seed ${s}: a Christmas game dealt an old or unmarked Player`);
    ok(cs.every(c => E.def(c).name === (E.XDEF[c.cid] || E.BY_ID[c.cid]).name), 'Christmas deck', `seed ${s}: a Player is not under its Christmas name`);
    const reg = E.newGame(['A', 'B'], seeded(s), {});
    ok(!reg.xmas && reg.players.every(P => Object.values(P.chars).every(c => !c.x && !D.PLAYERS.find(p => p.id === c.cid).event && E.def(c) === E.BY_ID[c.cid])), 'Christmas deck', `seed ${s}: a Classic game was touched by the Christmas deck`);
  }
  for (const teams of ['pick', 'pick3']) { // a drafted Player is marked too
    const rng = seeded(5); Math.random = rng; const st = E.newGame(['A', 'B'], rng, { teams, xmas: true });
    while (st.phase === 'draft') E.apply(st, whoMoves(st), AI.next(st, whoMoves(st)), rng);
    ok(st.players.every(P => Object.values(P.chars).every(c => c.x === 1)), 'Christmas deck', teams + ': a drafted Player is not marked as Christmas');
    Math.random = realRandom;
  }
  // Gingerbread Man's Can't Catch Me: no lure, no Naughty List, Foresight only when nobody else can go, and he can always retreat
  {
    const begin = seed => { const rng = seeded(seed); Math.random = rng; const st = E.newGame(['A', 'B'], rng, { xmas: true });
      while (st.phase !== 'play') E.apply(st, whoMoves(st), AI.next(st, whoMoves(st)), rng);
      const p = st.turn, P = st.players[p], O = st.players[1 - p]; st.turnNo = 3; E.apply(st, p, { type: 'draw' }, rng);
      for (const X of [P, O]) for (const c of Object.values(X.chars)) { c.cid = 'barbarian'; c.status = {}; c.dmg = 0; }
      return { st, rng, p, P, O }; };
    const pay = c => { c.energy = [{ id: 'z1', r: 'A', s: 'C' }, { id: 'z2', r: 'A', s: 'S' }, { id: 'z3', r: 'A', s: 'D' }]; };
    { const { st, rng, p, P, O } = begin(41); const g = O.bench[0], other = O.bench[1]; O.chars[g].cid = 'gingerbread';
      P.acts.push({ id: 'nb1', k: 'banish' });
      const no = E.apply(st, p, { type: 'activity', actId: 'nb1', iid: g }, rng);
      ok(!!no && O.arena !== g && P.acts.some(x => x.id === 'nb1'), "rule: Can't Catch Me", 'Naughty List pulled Gingerbread Man into the Arena');
      const yes = E.apply(st, p, { type: 'activity', actId: 'nb1', iid: other }, rng);
      ok(!yes && O.arena === other, "rule: Can't Catch Me", 'Naughty List could not pull an ordinary Bench Player: ' + yes); }
    { const { st, rng, p, P, O } = begin(42); const g = O.bench[0], was = O.arena; O.chars[g].cid = 'gingerbread';
      const me = P.chars[P.arena]; me.cid = 'frogzilla'; pay(me);
      const no = E.apply(st, p, { type: 'attack', idx: 0, pull: g }, rng);
      ok(!!no && O.arena === was, "rule: Can't Catch Me", 'a lure pulled Gingerbread Man into the Arena'); }
    { const { st, rng, p, P, O } = begin(43); const me = P.chars[P.arena]; me.cid = 'hunchback'; pay(me);
      const t = O.chars[O.arena]; t.cid = 'gingerbread';
      const idx = E.BY_ID.hunchback.attacks.findIndex(a => a.effect === 'noretreat');
      const err = E.apply(st, p, { type: 'attack', idx }, rng);
      ok(idx >= 0 && !err && !t.status.noRetreat, "rule: Can't Catch Me", 'an attack locked Gingerbread Man in: ' + err); }
    { const { st, rng, p, P, O } = begin(44); const me = P.chars[P.arena]; me.cid = 'gingerbread'; me.status.noRetreat = true; pay(me);
      const err = E.apply(st, p, { type: 'retreat', to: P.bench[0], cardIds: ['z1'] }, rng);
      ok(!err && P.arena !== me.iid, "rule: Can't Catch Me", 'Gingerbread Man could not retreat while locked in: ' + err); }
    { const { st, rng, p, P, O } = begin(46); const me = P.chars[P.arena]; me.cid = 'gingerbread'; pay(me); const to = P.bench[0], foe = O.chars[O.arena]; foe.cid = 'wizard'; // no class edge either way
      const idx = E.BY_ID.gingerbread.attacks.findIndex(x => x.name === 'Eat and Run');
      const err = E.apply(st, p, { type: 'attack', idx, swapTo: to }, rng);
      ok(idx >= 0 && !err && foe.dmg === 50 && P.arena === to && P.bench.includes(me.iid) && me.energy.length === 3, 'rule: Eat and Run', 'Eat and Run did not do 50 and swap him out for free: ' + err); }
    { const { O } = begin(45); const g = O.bench[0]; O.chars[g].cid = 'gingerbread';
      ok(!E.pullable(O, g) && !E.pullable(O, g, true) && E.pullable(O, O.bench[1], true), "rule: Can't Catch Me", 'Foresight could choose Gingerbread Man while others were on the Bench');
      O.bench = [g];
      ok(E.pullable(O, g, true) && !E.pullable(O, g), "rule: Can't Catch Me", 'with nobody else on the Bench, Foresight must be able to send Gingerbread Man in'); }
    Math.random = realRandom;
  }
  // the season, in Central time: every year, on from midnight Dec 5, off from midnight Dec 26
  const at = t => E.season(Date.parse(t));
  ok(at('2027-12-05T06:00:00Z') === 'xmas' && at('2027-12-05T05:59:00Z') === null && at('2026-12-26T05:59:00Z') === 'xmas' && at('2026-12-26T06:00:00Z') === null && at('2027-12-02T18:00:00Z') === null,
    'Christmas deck', 'the season does not run December 5 through 25, Central time');
  // whole Christmas games: no Classic name may turn up in the log, the pop-ups or the coin flips, and no blank is left unfilled
  const xw = new Set(), cw = new Set();
  for (const p of E.poolFor({ xmas: true })) { xw.add(p.name); if (p.short) xw.add(p.short); if (p.ability) xw.add(p.ability.split(':')[0]); p.attacks.forEach(a => xw.add(a.name)); }
  for (const a of D.ACTIVITIES) xw.add(E.act({ xmas: true }, a.id).name);
  for (const p of E.REGULAR.filter(p => E.XDEF[p.id])) { cw.add(p.name); if (p.short) cw.add(p.short); if (p.ability) cw.add(p.ability.split(':')[0]); p.attacks.forEach(a => cw.add(a.name)); }
  for (const a of D.ACTIVITIES) if (X.activities[a.id]) cw.add(a.name);
  const rx = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const xre = new RegExp([...xw].sort((a, b) => b.length - a.length).map(rx).join('|'), 'g');
  const cre = new RegExp('(?:^|[^A-Za-z])(' + [...cw].filter(w => !xw.has(w)).sort((a, b) => b.length - a.length).map(rx).join('|') + ')(?![A-Za-z])');
  const seen = new Set(); let lines = 0, acts = 0;
  const look = (t, where) => { if (typeof t !== 'string' || seen.has(t)) return; seen.add(t); lines++;
    if (/in the fire|naughty list|stocking|sleigh|chicken soup|sugar rush|eggnog|snow globe|gift exchange|snow fort|miracle|Santa|chocolate coin|leftovers|icy steps|sticky mittens/.test(t)) acts++;
    const m = cre.exec(t.replace(xre, ' ')); ok(!m && !/undefined|\{(me|them|a|b|n)\}/.test(t), 'Christmas deck', `${where}: a Classic name or a blank in "${t}"`); };
  for (let s = 1; s <= 120 && problems.length < 40; s++) {
    const rng = seeded(9000 + s); Math.random = rng;
    const st = E.newGame(['Avery', 'Blake'], rng, { xmas: true, teams: s % 4 === 0 ? 'pick3' : undefined });
    for (let i = 0; i < 4000 && st.phase !== 'over'; i++) {
      const p = whoMoves(st), err = E.apply(st, p, AI.next(st, p), rng);
      if (err) { fail('Christmas deck', `game ${s}: the computer's move was refused: ${err}`); break; }
      for (const l of st.log) look(l.replace(/^\u0001\d/, ''), 'game ' + s);
      if (st.event) for (const l of st.event.lines || []) look(l, 'game ' + s + ' pop-up');
      for (const f of st.fl || []) { look(f.label, 'game ' + s + ' flip'); look(f.note, 'game ' + s + ' flip'); }
    }
  }
  Math.random = realRandom;
  ok(lines > 2000 && (acts > 50 || !Object.keys(X.activities).length), 'Christmas deck', `the Christmas games said too little to check (${lines} lines, ${acts} Activity lines)`);
  console.log(`  Christmas deck: ${lines.toLocaleString()} different log lines read, none with the Classic name of a Player in Christmas clothes`);
}
// ---------- the summer deck: the Sci-fi deck in June, and the Summer Tournament ----------
{
  const T = 'summer deck', X = D.SKINS.summer, F = D.PLAYERS.filter(p => p.event === 'summer');
  const nums = d => JSON.stringify([d.cls, d.hp, d.retreat, d.immune, d.armor, d.attacks.map(a => Object.keys(a).filter(k => !['name', 'text', 'base'].includes(k)).sort().map(k => [k, a[k]]))]);
  ok(Object.keys(X.players).length === 21 && F.map(p => p.id).join() === X.only.join() && F.length === 6, T, 'not 21 summer looks and six new Players');
  ok(Object.keys(X.players).every(id => E.SPACE.some(p => p.id === id)) && F.every(p => /^sb_[a-z_]+$/.test(p.id)), T, 'a look for nobody, or a new Player the database would not take for a Sci-fi one');
  ok(E.SUMMER.length === 42 && E.SPACE.length === 36 && !E.poolFor({ space: true }).some(p => F.includes(p)) && !E.poolFor({}).some(p => F.includes(p)), T, 'a summer Player is in another deck');
  for (const p of E.SPACE) { const x = E.SUMMER.find(d => d.id === p.id); ok(nums(x) === nums(p), T, `${p.name} and ${x.name} do not have the same numbers`); }
  const at = t => E.season(Date.parse(t));
  for (const y of [2027, 2031]) ok(at(y + '-06-01T04:59:00Z') === null && at(y + '-06-01T05:00:00Z') === 'summer' && at(y + '-07-01T04:59:00Z') === 'summer' && at(y + '-07-01T05:00:00Z') === null, T, y + ': the season is not all of June, Central time');
  // whole games: dealt right, and nobody in summer clothes goes by the old name anywhere
  const rx = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), words = d => [d.name, d.short, d.ability && d.ability.split(':')[0], ...d.attacks.map(a => a.name)].filter(Boolean);
  const now = new Set(E.SUMMER.flatMap(words).concat(D.ACTIVITIES.map(a => E.act({ space: true }, a.id).name))), old = new Set(E.SPACE.filter(p => X.players[p.id]).flatMap(words).filter(w => !now.has(w)));
  const nre = new RegExp([...now].sort((a, b) => b.length - a.length).map(rx).join('|'), 'g'), ore = new RegExp('(?:^|[^A-Za-z])(' + [...old].map(rx).join('|') + ')(?![A-Za-z])');
  const seen = new Set(), dealt = new Set();
  const look = t => { if (typeof t !== 'string' || seen.has(t)) return; seen.add(t); const m = ore.exec(t.replace(nre, ' ')); ok(!m && !/undefined/.test(t), T, `an old name or a blank in "${t}"`); };
  for (let s = 1; s <= 150 && problems.length < 40; s++) {
    const rng = seeded(7000 + s); Math.random = rng; const st = E.newGame(['Avery', 'Blake'], rng, { space: true, summer: true, teams: s % 4 === 0 ? 'pick3' : undefined });
    for (let i = 0; i < 4000 && st.phase !== 'over'; i++) { const p = whoMoves(st), err = E.apply(st, p, AI.next(st, p), rng); if (err) { fail(T, `game ${s}: ${err}`); break; }
      for (const l of st.log) look(l.replace(/^\u0001\d/, '')); if (st.event) (st.event.lines || []).forEach(look); for (const f of st.fl || []) { look(f.label); look(f.note); } }
    ok(st.space && st.summer && st.players.every(P => Object.values(P.chars).every(c => c.x === 2 && E.SUMMER.some(d => d.id === c.cid))), T, `game ${s} was dealt wrong`);
    st.players.forEach(P => Object.values(P.chars).forEach(c => dealt.add(c.cid)));
    if (st.sum) ok(st.sum.deck === 'space', T, 'a summer game does not count as a Sci-fi one');
  }
  Math.random = realRandom; ok(dealt.size === 42, T, 'some Players were never dealt');
  const x = E.newGame(['A', 'B'], seeded(1), { summer: true }), y = E.newGame(['A', 'B'], seeded(1), { xmas: true, space: true, summer: true });
  ok(!x.summer && !y.summer && y.xmas, T, 'summer without the Sci-fi deck, or over Christmas');
  // what the Tavern Keeper says about it, and the database's list of yearly tournaments
  const R = require(path.join(ROOT, 'recap.js'));
  for (const what of ['open', 'call', 'off']) { const t = R.tell({ type: 'tourney', what, name: 'Summer Tournament', trophy: 'sun', deck: 'space', start: '2027-06-10', spots: 128, in: 9, prizes: { 1: 25, 2: 15, 3: 10 } }, E);
    ok(t && t.intro && Array.isArray(t.stats) && !/undefined|NaN|null/.test(JSON.stringify(t)) && (what === 'off' || /Thursday, June 10/.test(JSON.stringify(t))), T, `the Tavern Keeper's "${what}" line is broken`); }
  { // a day of a 128-player bracket: 64 matches. She reads out ten, says how many more there are, and keeps to one screen or two
    const P = i => ({ id: '00000000-0000-4000-8000-' + String(i).padStart(12, '0'), name: 'P' + i, seed: i });
    const big = R.tell({ slug: 'summer-2027', name: 'Summer Tournament', day: 2, size: 128, rounds: ['W2', 'L1'], matches: Array.from({ length: 64 }, (_, i) => ({ id: (i < 32 ? 'W2-' : 'L1-') + i, w: P(i + 1).id, a: P(i + 1), b: P(i + 65), out: i >= 32 })), next: Array.from({ length: 48 }, (_, i) => ({ a: P(i + 1), b: P(i + 49) })) }, E);
    ok(big.matches.length === 11 && /And 54 more matches/.test(big.matches[10]) && big.next.length === 11 && /and 38 more/.test(big.next[10]) && /and 22 others\.$/.test(big.gone), T, 'a 128-player day is not cut short in the recap'); }
  const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'schema.sql'), 'utf8'); ok(/values \('summer', 'Summer Tournament', 'sun', 'space', 6, 2,/.test(sql) && Math.floor(D.SEASON.summer.from / 100) === 6, T, 'the season and tourney_calendar are in different months');
  ok(/\('xmas', 'Christmas Tournament', 'xmas', 'classic', 12, 2,/.test(sql) && D.SEASON.xmas.from <= 1205 && D.SEASON.xmas.to >= 1225, T, 'the Christmas Tournament is not in tourney_calendar, or its deck comes too late');
  for (const what of ['open', 'call', 'off']) { const t = R.tell({ type: 'tourney', what, name: 'Christmas Tournament', trophy: 'xmas', deck: 'classic', start: '2027-12-09', spots: 128, in: 3, prizes: { 1: 25, 2: 15, 3: 10 } }, E), j = JSON.stringify(t);
    ok(t && t.intro && !/undefined|NaN|null|sun\b|sand/.test(j) && (what === 'off' || /Thursday, December 9/.test(j)), T, `the Tavern Keeper's Christmas "${what}" line is broken`); }
  { const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8'), pics = [...new Set(css.match(/icons\/summer\/[\w.-]+/g) || [])];
    ok(pics.length >= 9 && pics.every(f => fs.existsSync(path.join(ROOT, f))), T, 'a picture of the summer table is missing: run python3 tools/make-beach.py');
    ok(/class="beach"/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')) && /\[data-felt="summer"\]/.test(css), T, 'the summer table is not in the page'); }
  console.log(`  Summer deck: ${seen.size.toLocaleString()} different log lines read, all under summer names`);
}
// ---------- the Space Bar deck: every new rule on a small set-up position ----------
{
  const S = E.SPACE, T = 'Space Bar';
  ok(S.length === 36 && ['magic', 'brute', 'cunning', 'royal'].every(c => S.filter(p => p.cls === c).length === 9), T, 'the deck is not 36 Players, 9 a class');
  ok(S.reduce((n, p) => n + p.hp, 0) === 3480, T, 'the deck does not total 3,480 HP');
  ok(S.every(p => p.id.startsWith('sb_') && !E.REGULAR.includes(p)) && !E.poolFor({}).some(p => S.includes(p)) && !E.poolFor({ xmas: true }).some(p => S.includes(p)), T, 'a Space Bar Player is in another deck');
  ok(S.every(p => /^sb_[a-z_]+$/.test(p.id)), T, 'the database tells a Space Bar game by ids that start with sb_');
  for (let s = 1; s <= 200; s++) {
    const st = E.newGame(['A', 'B'], seeded(s), { space: true });
    ok(st.space && !st.xmas && st.players.every(P => Object.values(P.chars).every(c => E.BY_ID[c.cid].event === 'space')), T, 'a Space Bar game was dealt another deck');
    const x = E.newGame(['A', 'B'], seeded(s), { space: true, xmas: true });
    ok(x.xmas && !x.space && x.players.every(P => Object.values(P.chars).every(c => E.BY_ID[c.cid].event !== 'space')), T, 'Christmas did not win over the Space Bar deck');
  }
  let uid = 0;
  const K = t => t.split(' ').filter(Boolean).map(x => x === 'JK' ? { id: 'q' + (++uid), r: 'JK', s: 'J' } : { id: 'q' + (++uid), r: x.slice(0, -1), s: x.slice(-1) });
  // seat p to move with `me` in the Arena against `foe`. Everyone else is an AI Overlord-sized blank with no ability.
  const set = (me, foe, o = {}) => {
    const rng = o.rng || (() => 0.9); // 0.9 is tails, 0.1 is heads
    const real = seeded(o.seed || 77); Math.random = real;
    const st = E.newGame(['A', 'B'], real, { space: true });
    while (st.phase !== 'play') E.apply(st, whoMoves(st), AI.next(st, whoMoves(st)), real);
    const p = st.turn, P = st.players[p], O = st.players[1 - p];
    E.apply(st, p, { type: 'draw' }, real); st.turnNo = 5;
    for (const X of [P, O]) { X.acts = []; for (const c of Object.values(X.chars)) { c.cid = 'sb_ai_overlord'; c.status = {}; c.dmg = 0; c.energy = []; } }
    const A = P.chars[P.arena], F = O.chars[O.arena]; A.cid = 'sb_' + me; F.cid = 'sb_' + foe; A.energy = K(o.on || '');
    return { st, p, P, O, A, F, b: P.bench.map(i => P.chars[i]), fb: O.bench.map(i => O.chars[i]), hit: (idx, x) => E.apply(st, p, Object.assign({ type: 'attack', idx }, x), rng), act: a => E.apply(st, p, a, rng), foe: a => E.apply(st, 1 - p, a, rng),
      see: (idx, t) => E.preview(E.viewFor(st, p), p, A.iid, E.def(A).attacks[idx], t).dmg };
  };
  // an attack does exactly n, and the number on the card said so before it was used
  const does = (what, g, idx, n, x, skip) => { const said = skip ? n : g.see(idx, x && x.target), t = x && x.target ? g.O.chars[x.target] : g.F, was = t.dmg, err = g.hit(idx, x);
    ok(!err && t.dmg - was === n && said === n, T + ': ' + what, `did ${t.dmg - was}, the card said ${said}, it should be ${n}${err ? ' (' + err + ')' : ''}`); };
  const H = t => E.handOf({ energy: K(t) });
  ok(H('QS KD AC').run && H('AS 2D 3C').run && !H('KS AD 2C').run && H('9S JK JD').run && !H('9S 10D').run, T, 'runs of 3 are read wrongly');
  ok(H('2S 5S 9S').flush && H('2S 5S JK').flush && !H('2S 5S 9D').flush && H('9S JK JS').sflush && !H('9S 10D JS').sflush, T, 'flushes are read wrongly');
  ok(H('5S 5D 9C 9D').pairs === 2 && H('10S JK').pair && H('5S 5D 5C').trips && H('JS QD KC AS').faces === 3, T, 'pairs or face cards are read wrongly');
  // Tech
  { const g = set('ai_overlord', 'crime_boss', { on: 'KD' }); does('Firewall', g, 0, 20 + 20, null); ok(g.A.status.shell === 20, T, 'Firewall does not block 20'); }
  { const g = set('battle_mech', 'kaiju', { on: 'KD' }); does('Stomp on the Kaiju', g, 0, 60); }
  { const g = set('battle_mech', 'dark_lord', { on: 'KD KD' }); does('Missile Barrage', g, 1, 80); ok(g.A.status.tired && g.fb.every(c => c.dmg === 10), T, 'Missile Barrage missed the Bench or did not wind him'); }
  { const g = set('nuclear_reactor', 'emperor', { on: 'QD KD AD' }); does('Meltdown 80', g, 1, 80); ok(g.b.every(c => c.dmg === 20) && g.fb.every(c => c.dmg === 20) && g.A.dmg === 30 && g.A.energy.length === 3, T, 'Meltdown: splash, recoil, and no discard now'); }
  { const g = set('nuclear_reactor', 'emperor', { on: 'KD' }); g.fb[0].cid = 'sb_space_parasite'; ok(g.see(0) === 10, T, 'Radiation Leak: the card does not say 10'); g.hit(0); ok(g.F.status.poison && g.fb[0].dmg === 0 && g.fb.slice(1).every(c => c.dmg === 10) && g.fb.every(c => !c.status.poison), T, 'Radiation Leak: 10 to every opposing Player but the hidden Parasite, poison on the Arena Player only'); }
  { const g = set('singularity', 'emperor', { on: '9D 10D JD' }); g.b.forEach(c => { c.cid = 'sb_comet'; }); does('Runaway Code with a run (plain 50 now)', g, 1, 50); }
  { const g = set('mutant_clones', 'emperor', { on: '5D 5C 9D 9C' }); g.b.forEach(c => { c.cid = 'sb_comet'; }); does('Pile On, no Tech on the Bench', g, 1, 40); }
  { const g = set('mutant_clones', 'emperor', { on: '9D 9C' }); g.b.forEach((c, i) => { c.cid = i < 2 ? 'sb_kill_bot' : 'sb_comet'; }); does('Pile On, two Tech on the Bench', g, 1, 60); }
  { const g = set('mutant_clones', 'emperor', { on: '9D' }); does('Copy Paste', g, 0, 20, { target2: g.fb[0].iid }, true); ok(g.fb[0].dmg === 20, T, 'Copy Paste: the second hit is not 20'); }
  { const g = set('emperor', 'mutant_clones', { on: 'KD QD' }); g.A.energy = K('KD QD'); g.hit(1); ok(g.F.dmg === 0 && g.F.revived && g.O.arena === g.F.iid, T, 'Spare Copy did not bring the Clones back at full HP'); }
  { const g = set('cyborg', 'emperor', { on: 'QS KS' }); does('Arm Cannon on the Bench, any suit', g, 1, 60, { target: g.fb[0].iid }); }
  { const g = set('liquid_metal', 'emperor', { on: '8D' }); const to = g.b[0].iid; does('Blade Arm', g, 0, 20, { swapTo: to }); ok(g.P.arena === to && g.P.bench.includes(g.A.iid), T, 'Blade Arm did not swap Liquid Metal out'); }
  { const g = set('loyal_droid', 'emperor', { on: 'KD 2D' }); g.hit(1, { pull: g.fb[1].iid }); ok(g.O.arena === g.fb[1].iid && g.fb[1].dmg === 40, T, 'Tow Cable did not pull a Bench Player in and hit it'); }
  { const g = set('liquid_metal', 'rebel_princess', { on: 'KD 2C' }); const err = g.hit(1, { mimicIdx: 0, target: g.fb[1].iid }); ok(!err && g.fb[1].dmg === 30, T, 'Copy Protocol could not copy Blaster Shot: ' + err); }
  // Cosmic
  { const g = set('kaiju', 'emperor', { on: 'KC KC' }); g.hit(1); ok(g.F.dmg === 0 && g.A.status.charge === 'Atomic Roar', T, 'Atomic Roar did not charge'); }
  { const g = set('comet', 'emperor', { on: 'KC KC' }); const err = g.hit(1); ok(!err && g.O.ko.includes(g.F.iid) && g.P.ko.includes(g.A.iid) && g.b.every(c => c.dmg === 20) && g.fb.every(c => c.dmg === 20) && g.st.pending.length === 2, T, 'Extinction Event did not take both Arena Players and splash both Benches: ' + err); }
  { const g = set('comet', 'emperor', { on: 'KC KC' }); g.F.status.mirror = true; g.hit(1); ok(!g.O.ko.length && g.P.ko.includes(g.A.iid), T, 'a Mirror Shield did not save the target from Extinction Event'); }
  { const g = set('space_parasite', 'kill_bot'); g.hit(0); ok(!g.F.status.infect, T, 'Machine Body: Kill Bot was infected'); }
  { const g = set('lab_rat', 'emperor'); g.F.energy = K('KD 3S 9C'); does('Gnaw', g, 0, 20); ok(g.F.energy.length === 3, T, 'Gnaw should not discard a card'); }
  { const g = set('comet', 'emperor', { on: 'KC KC' }); g.O.ko.push(...g.O.bench); g.fb.forEach(c => { c.dmg = 80; }); g.O.bench = []; g.hit(1); ok(g.st.phase === 'over' && g.st.winner === g.p, T, 'Extinction Event on the last Player did not win the game'); }
  { const g = set('mothership', 'emperor', { on: '9C 9D' }); g.O.hand = K('5S 6S'); const n = g.P.hand.length; does('Abduction Beam (no pair double now)', g, 0, 20); ok(g.O.hand.length === 1 && g.P.hand.length === n + 1 && g.A.status.rest, T, 'Abduction Beam did not steal a card or rest'); }
  { const g = set('the_brain', 'emperor', { on: 'KC QS JD' }); does('Psychic Crush, three face cards', g, 1, 100); }
  { const g = set('the_brain', 'emperor', { on: 'KC QS JD' }); g.F.dmg = 100; g.hit(1); ok(g.st.pending[0] && g.st.pending[0].player === g.p && g.st.pending[0].of === 1 - g.p && g.st.pending[0].name === 'All Seeing', T, 'All Seeing does not let you choose the next Player'); const e = g.act({ type: 'promote', iid: g.fb[1].iid }); ok(!e && g.O.arena === g.fb[1].iid, T, 'All Seeing: the choice was refused: ' + e); }
  { const g = set('cyborg', 'emperor', { on: 'KD QD' }); g.fb[0].cid = 'sb_space_parasite'; const e = g.hit(1, { target: g.fb[0].iid }); ok(!!e && !E.targets(g.O, g.A, E.def(g.A).attacks[1]).includes(g.fb[0].iid), T, 'Hidden Host: the Parasite was hit on the Bench'); }
  { const g = set('emperor', 'kaiju', { on: 'KD' }); g.fb[0].cid = 'sb_space_parasite'; g.b[0].dmg = 30; g.hit(0); ok(g.fb[0].dmg === 0 && g.fb[1].dmg === 10 && g.F.dmg === 10 && g.b[0].dmg === 20, T, 'Tribute: 10 to all but the hidden Parasite, and 10 healed'); }
  { const g = set('lab_rat', 'kaiju', { on: 'KS 2S' }); g.fb[0].cid = 'sb_space_parasite'; g.hit(1); ok(!g.fb[0].status.infect && g.fb[1].status.infect === true && g.F.status.infect === true && !g.P.ko.includes(g.A.iid), T, 'Outbreak: a single infection on the whole team but the hidden Parasite, and the Rat survives');
    ok(g.A.spent && g.A.spent.includes('Outbreak'), T, 'Outbreak is not once per game'); }
  { const g = set('space_parasite', 'emperor', { on: 'KC 2C' }); g.F.status.infect = true; ok(g.see(1) === 80, T, 'Burst Out: the card does not say 80'); g.hit(1); ok(g.F.dmg === 90, T, 'Burst Out: 80, then 10 from the infection'); }
  { const g = set('black_hole', 'emperor', { on: '10C KC' }); g.F.energy = K('4S KD 7C'); does('Event Horizon', g, 1, 50); ok(g.F.energy.length === 2 && !g.F.energy.some(c => c.r === 'K'), T, 'Event Horizon did not discard the highest card'); }
  { const g = set('sand_worm', 'emperor', { on: 'KC KC' }); does('Swallow Whole', g, 1, 60); ok(g.O.arena === g.F.iid && !g.F.status.sunk, T, 'Swallow Whole should not move the target now'); }
  { const g = set('sand_worm', 'emperor', { on: 'KC KC' }); g.A.dmg = 50; g.F.dmg = 80; g.hit(1); ok(g.O.ko.includes(g.F.iid) && g.A.dmg === 10, T, `Swallow Whole: heals 40 on a knockout, at ${g.A.dmg}`); }
  { const g = set('sand_worm', 'emperor', { on: 'KC KC' }); g.A.dmg = 50; g.hit(1); ok(g.A.dmg === 50, T, 'Swallow Whole healed without a knockout'); }
  { const g = set('ancient_fungus', 'emperor', { on: 'KC 2C' }); does('Psilocybin Slam', g, 1, 40); ok(g.F.status.sleep, T, 'Psilocybin Slam did not put the target to sleep'); }
  { const g = set('prophecy', 'emperor', { on: '6C' }); g.b[0].dmg = 30; g.b[1].dmg = 10; g.A.dmg = 30; g.hit(0); ok(g.b[0].dmg === 10 && g.b[1].dmg === 0 && g.A.dmg === 30, T, 'Foresee should heal 20 on each Bench Player only'); }
  { const g = set('prophecy', 'emperor', { on: '9C 9D 9S' }); does('Three Omens, three of a kind', g, 1, 90); }
  { const g = set('prophecy', 'emperor', { on: 'KC 2C' }); g.hit(1); ok(g.F.dmg === 0, T, 'Three Omens hit on three tails'); }
  // Outlaw
  { const g = set('space_cowboy', 'emperor', { on: '9S' }); does('Quick Draw', g, 0, 50); ok(g.A.fired, T, 'Quick Draw is not used up'); }
  { const g = set('space_cowboy', 'emperor', { on: '4S 5D 6S' }); g.A.fired = true; does('Straight Shooter with a run (plain 30 now)', g, 0, 30); }
  { const g = set('space_cowboy', 'emperor', { on: '5S 6S 7S' }); does('Long Shot, straight flush, first attack: the most he can do', g, 1, 120); }
  { const g = set('space_cowboy', 'emperor', { on: '5S 6S 7S' }); g.A.fired = true; does('Long Shot with a straight flush', g, 1, 100); }
  { const g = set('space_cowboy', 'emperor', { on: '5S 6S 8S' }); g.A.fired = true; does('Long Shot without one', g, 1, 50); }
  { const g = set('space_cowboy', 'lab_rat', { on: '9S', rng: () => 0.1 }); g.hit(0); ok(g.F.dmg === 0 && g.A.fired, T, 'a missed first attack should still use up Quick Draw'); }
  { const g = set('bounty_hunter', 'emperor', { on: 'KS 4S' }); g.hit(0); ok(g.F.marked === g.A.iid, T, 'Tracking Dart did not mark');
    const b = set('bounty_hunter', 'emperor', { on: 'KS 4S' }); b.fb[0].marked = b.A.iid; does('Collect on a marked Bench Player', b, 1, 70, { target: b.fb[0].iid });
    const a = set('bounty_hunter', 'emperor', { on: 'KS 4S' }); a.F.dmg = 10; does('Collect on an unmarked, damaged target', a, 1, 40);
    const c = set('bounty_hunter', 'emperor', { on: 'KS 4S' }); c.hit(1, { target: c.fb[1].iid }); ok(c.fb[1].dmg === 0 && c.F.dmg === 40, T, 'Collect reached an unmarked Bench Player'); }
  { const g = set('bounty_hunter', 'space_cowboy', { on: 'KS 4S' }); g.F.dmg = 70; g.hit(1); ok(g.P.acts.length === 1 && g.O.acts.length === 1, T, 'Dead or Alive did not pay an Activity card'); }
  { const g = set('hacker_kid', 'emperor'); const n = g.P.hand.length, held = g.O.hand.length; g.hit(0); const v = E.viewFor(g.st, g.p), w = E.viewFor(g.st, 1 - g.p); ok(v.peek && v.peek.cards.length === held && !w.peek && g.P.hand.length === n + 1 && g.F.dmg === 10, T, 'Peek: the hand, the draw or the secret is wrong'); }
  { const g = set('hacker_kid', 'emperor', { on: 'KS 4S' }); g.F.energy = K('4S KD'); g.O.hand = K('2S'); does('Ctrl+Z', g, 1, 50); ok(g.F.energy.length === 1 && g.O.hand.some(c => c.r === 'K'), T, 'Ctrl+Z did not send the last card back'); }
  { const g = set('time_traveller', 'emperor', { on: '6S' }); const n = g.P.hand.length; does('Fast Forward', g, 0, 20); ok(g.P.hand.length === n + 1, T, 'Fast Forward did not draw'); }
  { const g = set('time_traveller', 'emperor', { on: 'KS 4S' }); g.b[0].dmg = 50; g.b[0].took = { t: 4, n: 40 }; g.b[1].dmg = 30; g.b[1].took = { t: 2, n: 30 }; const no = g.hit(1, { healIid: g.b[1].iid }); ok(!!no, T, 'Rewind healed a Player that was not hurt last turn'); does('Rewind', g, 1, 40); ok(g.b[0].dmg === 10 && g.b[1].dmg === 30, T, 'Rewind healed the wrong amount'); }
  { const g = set('emperor', 'kaiju', { on: 'KD' }); g.hit(0); ok(g.F.took && g.F.took.n === 10 && g.F.took.t === 5 && E.rewinds(g.st, 1 - g.p).length === 5, T, 'damage on the other turn is not remembered for Rewind'); }
  { const g = set('lone_survivor', 'emperor', { on: 'KS' }); does('Scavenged Blaster, team still standing', g, 0, 20); }
  { const g = set('lone_survivor', 'emperor', { on: 'KS' }); g.P.ko = g.P.bench.slice(); g.P.bench = []; does('Last of Their Kind: 20 more', g, 0, 40);
    g.foe({ type: 'draw' }); const was = g.A.dmg; g.foe({ type: 'attack', idx: 0 }); ok(g.A.dmg - was === 0, T, `Last of Their Kind: took ${g.A.dmg - was} from a 10 damage hit, want 0`); }
  { const g = set('lone_survivor', 'emperor', { on: 'KS 5S' }); g.P.ko = g.P.bench.slice(); g.P.bench = []; does('Last of Their Kind: Nothing Left to Lose, 20 more', g, 1, 70); }
  { const g = set('little_green_men', 'emperor', { on: 'KS 4S' }); g.b[0].cid = 'sb_mothership'; does('Group Hug beside the Mothership', g, 1, 70); }
  { const g = set('chosen_one', 'little_green_men', { on: 'KS' }); g.fb[0].cid = 'sb_mothership'; does('Command Ship blocks 10', g, 0, 10); }
  { const g = set('chosen_one', 'little_green_men', { on: 'KS', rng: () => 0.1 }); g.hit(0); ok(g.F.dmg === 0 && g.O.bench.includes(g.F.iid) && g.O.arena !== g.F.iid && g.st.pending.some(x => x.type === 'promote'), T, 'Beam Out on heads: no damage and back to the Bench, owner picks who steps in'); }
  { const g = set('chosen_one', 'little_green_men', { on: 'KS', rng: () => 0.1 }); g.O.ko = g.O.bench.slice(); g.O.bench = []; g.hit(0); ok(g.F.dmg === 0 && g.O.arena === g.F.iid, T, 'Beam Out with an empty Bench: they stay'); }
  { const g = set('crime_boss', 'emperor', { on: 'KS' }); g.hit(0); const pd = g.st.pending[0]; ok(g.F.dmg === 20 && pd && pd.type === 'racket' && pd.player === 1 - g.p, T, 'Protection Racket does not ask the opponent');
    const n = g.O.hand.length, e = g.foe({ type: 'racket', cardId: g.O.hand[0].id }); ok(!e && g.F.dmg === 20 && g.O.hand.length === n - 1 && g.st.turn === 1 - g.p, T, 'paying the Racket: ' + e);
    const h = set('crime_boss', 'emperor', { on: 'KS' }); h.hit(0); const e2 = h.foe({ type: 'racket', cardId: null }); ok(!e2 && h.F.dmg === 40 && h.st.turn === 1 - h.p, T, 'refusing the Racket: ' + e2);
    const k = set('crime_boss', 'emperor', { on: 'KS' }); k.O.hand = []; k.hit(0); ok(k.F.dmg === 40 && !k.st.pending.length, T, 'the Racket on an empty hand should just do 40');
    const m = set('crime_boss', 'emperor', { on: 'KS' }); m.F.dmg = 100; m.hit(0); m.foe({ type: 'racket', cardId: null }); ok(m.O.ko.includes(m.F.iid) && m.st.pending[0] && m.st.pending[0].type === 'promote', T, 'the Racket knockout did not ask for a replacement'); }
  { const g = set('crime_boss', 'emperor', { on: 'KS AS' }); g.b[0].cid = 'sb_lab_rat'; g.b[1].cid = 'sb_lone_survivor'; does('Henchmen, two Outlaws', g, 1, 80); }
  { const g = set('crime_boss', 'emperor', { on: '2S 3S 4S' }); const e = g.act({ type: 'retreat', to: g.b[0].iid, cardIds: g.A.energy.map(c => c.id) }); ok(!e && g.A.dmg === 40, T, 'No Way Out did not hurt him: ' + e);
    const h = set('crime_boss', 'emperor', { on: '2S 3S 4S' }); h.A.dmg = 110; h.act({ type: 'retreat', to: h.b[0].iid, cardIds: h.A.energy.map(c => c.id) }); ok(h.P.ko.includes(h.A.iid) && h.P.arena === h.b[0].iid, T, 'No Way Out should be able to knock him out'); }
  // every other way out of the Arena costs him 40 as well
  { const g = set('crime_boss', 'emperor'); g.P.acts = [{ id: 'a99', k: 'teleport' }]; const e = g.act({ type: 'activity', actId: 'a99', to: g.b[0].iid }); ok(!e && g.A.dmg === 40, T, 'No Way Out: a Teleport Scroll let him out free: ' + e); }
  { const g = set('emperor', 'crime_boss'); g.P.acts = [{ id: 'a99', k: 'banish' }]; const e = g.act({ type: 'activity', actId: 'a99', iid: g.fb[0].iid }); ok(!e && g.F.dmg === 40, T, 'No Way Out: Banish Hex moved him free: ' + e); }
  { const g = set('black_hole', 'crime_boss', { on: 'KC' }); g.hit(0, { pull: g.fb[0].iid }); ok(g.F.dmg === 40 && g.fb[0].dmg === 40, T, 'No Way Out: Gravity Well moved him free'); }
  { const g = set('black_hole', 'crime_boss', { on: 'KC' }); g.F.dmg = 110; g.hit(0, { pull: g.fb[0].iid }); ok(g.O.ko.includes(g.F.iid) && g.O.arena === g.fb[0].iid && g.fb[0].dmg === 40 && !g.st.pending.length, T, 'No Way Out: knocked out as he is pulled away'); }
  { const g = set('sand_worm', 'crime_boss', { on: 'KC KC 5D' }); g.hit(1); ok(g.F.dmg === 60 && !g.st.pending.length, T, 'No Way Out: Swallow Whole leaves him in the Arena now'); }
  { const g = set('emperor', 'crime_boss', { on: 'KD KD' }); g.F.dmg = 100; g.hit(1); ok(!g.st.log.some(l => /No Way Out/.test(l)), T, 'No Way Out counted a knockout as leaving'); }
  // its badges: what earns one, and what must not
  { const got = (g, p) => ((g.st.tally[p == null ? g.p : p] || {}).b || {}), want = (id, g, yes, p) => ok(!!got(g, p)[id] === (yes !== false), T, `badge ${id}: ${yes === false ? 'given when it should not be' : 'not given'}`);
    const kill = (a, b, idx, on, x, pre) => { const g = set(a, b, { on }); g.F.dmg = E.BY_ID[g.F.cid].hp - 10; if (pre) pre(g); const e = g.hit(idx, x && x(g)); ok(!e, T, `${a} against ${b}: ${e}`); return g; };
    want('spaghettified', kill('black_hole', 'emperor', 0, 'KC', g => ({ pull: g.fb[0].iid }), g => { g.fb[0].dmg = E.BY_ID[g.fb[0].cid].hp - 10; }));
    want('spaghettified', kill('black_hole', 'emperor', 0, 'KC'), false);
    want('work_day', kill('dark_lord', 'emperor', 0, '6H 6H 6H')); want('work_day', kill('dark_lord', 'chosen_one', 0, 'KD KD KD'), false); want('rebellion', kill('chosen_one', 'kaiju', 1, 'KD KD KD')); want('rebellion', kill('chosen_one', 'dark_lord', 0, 'KD KD KD'), false);
    want('rebel_yell', kill('rebel_princess', 'emperor', 0, 'KD KD KD')); want('turned_off', kill('hacker_kid', 'ai_overlord', 0, 'KS KS KS')); want('city_limits', kill('kaiju', 'battle_mech', 0, 'KC KC KC'));
    want('not_the_droid', kill('loyal_droid', 'kaiju', 1, 'KD KD KD')); want('red_shirt', kill('emperor', 'rookie_cadet', 0, 'KD KD KD'), true, 1 - set('emperor', 'kaiju').p);
    { const g = kill('emperor', 'space_cowboy', 0, 'KD KD KD', null, g => { g.F.energy = K('AS 8C'); }); want('dead_mans_hand', g, true, 1 - g.p); }
    { const g = kill('emperor', 'space_cowboy', 0, 'KD KD KD', null, g => { g.F.energy = K('AS 9C'); }); want('dead_mans_hand', g, false, 1 - g.p); }
    { const g = set('emperor', 'kaiju', { on: 'JD QS KC' }); g.act({ type: 'endTurn' }); want('royal', g); want('to_the_moon', g, false); want('full_house', g, false); }
    { const g = set('emperor', 'kaiju', { on: '4D 4S 4C 7H 7D' }); g.act({ type: 'endTurn' }); want('full_house', g); want('fours', g); want('flush_gordon', g, false); }
    { const g = set('emperor', 'kaiju', { on: 'AD 2S 3C 4H' }); g.act({ type: 'endTurn' }); want('to_the_moon', g); }
    { const g = set('emperor', 'kaiju', { on: '2D 5D 7D 9D JD' }); g.act({ type: 'endTurn' }); want('flush_gordon', g); want('to_the_moon', g, false); } }
  { const g = set('space_pirates', 'emperor', { on: 'KD' }); g.F.energy = K('AS 2C'); g.hit(0); ok(g.A.energy.length === 2 && g.A.dmg === 20 && g.F.dmg === 20 && g.A.status.rest, T, 'Boarding Party'); }
  { const g = set('space_pirates', 'emperor', { on: 'KS 8S 2D' }); g.F.energy = K('AS 2C 3C'); does('Broadside, 3 cards on them', g, 1, 70); }
  // Crew
  { const g = set('emperor', 'kaiju', { on: 'KD QD JS' }); does('Death Sentence, three face cards', g, 1, 80); }
  { const g = set('dark_lord', 'chosen_one', { on: '6H 6D' }); does('Choke Hold on the Chosen One, no bonus', g, 0, 50); }
  { const g = set('chosen_one', 'kaiju', { on: 'KD' }); g.b[0].cid = 'sb_prophecy'; does('Destiny', g, 0, 40); ok(g.A.status.shell === 30, T, 'Deflect does not block 30'); }
  { const g = set('starship_captain', 'chosen_one', { on: 'KD' }); g.fb[0].cid = 'sb_prophecy'; does('Destiny blocks 20', g, 0, 0); }
  { const g = set('emperor', 'wise_mentor', { on: 'KD KD' }); g.F.dmg = 80; g.hit(1); g.foe({ type: 'promote', iid: g.fb[0].iid }); ok(g.st.turn === 1 - g.p && g.st.t.lesson === 30, T, 'Final Lesson did not carry to the next turn');
    g.foe({ type: 'draw' }); g.fb[0].cid = 'sb_chosen_one'; g.fb[0].energy = K('KD'); const was = g.A.dmg; E.apply(g.st, 1 - g.p, { type: 'attack', idx: 0 }, () => 0.9); ok(g.A.dmg - was === 50, T, 'Final Lesson: Deflect 20 + 30'); }
  { const g = set('emperor', 'kaiju', { on: 'KD' }); g.F.status.infect = true; g.F.dmg = 110; g.F.cid = 'sb_wise_mentor'; g.F.dmg = 70; g.hit(0); g.foe({ type: 'promote', iid: g.fb[0].iid }); ok(g.st.t.lesson === 30, T, 'Final Lesson should count on the same turn when the infection takes him at its start'); }
  { const g = set('emperor', 'kaiju', { on: 'KD KD' }); g.fb[0].cid = 'sb_rebel_princess'; g.F.dmg = 120; g.hit(0); ok(g.fb[0].status.rally, T, 'Rallying Cry did not start');
    const h = set('rebel_princess', 'emperor', { on: '5D 6D 7D' }); h.A.status.rally = true; does('Hold the Line with a flush and Rallying Cry', h, 1, 110); ok(!h.A.status.rally, T, 'Rallying Cry is not used up'); }
  { const g = set('emperor', 'kaiju'); g.b[0].cid = 'sb_fuzzy_sidekick'; g.b[0].energy = K('KD QD'); const c = g.b[0].energy[0].id; const no = g.act({ type: 'partners', from: g.b[0].iid, to: g.O.arena, cardId: c }), e = g.act({ type: 'partners', from: g.b[0].iid, to: g.A.iid, cardId: c }), two = g.act({ type: 'partners', from: g.A.iid, to: g.b[0].iid, cardId: c });
    ok(!!no && !e && !!two && g.A.energy.length === 1 && !g.st.t.playUsed, T, `Partners: ${no} / ${e} / ${two}`); }
  // Dec 17 changes: immunities, edges, Reconstitute, heals that double, Overclock, Monkey Wrench, Crimson Blade's heart flush
  { const g = set('ancient_fungus', 'sand_worm', { on: 'KC' }); g.hit(0); ok(!g.F.status.poison && g.F.dmg === 10, T, 'Evolved Immunity: the Sand Worm was poisoned'); }
  { const g = set('nuclear_reactor', 'nuclear_reactor', { on: 'KD' }); g.hit(0); ok(!g.F.status.poison, T, 'Lead Shielding: the Reactor was poisoned'); }
  { const g = set('comet', 'comet', { on: 'KC' }); g.hit(0); ok(!g.F.status.burn, T, 'Heat Shield: the Comet was burned'); }
  { const g = set('hacker_kid', 'ai_overlord', { on: 'KS 2S' }); does('Quantum Encryption: 20 more to the AI Overlord', g, 1, 70);
    g.foe({ type: 'draw' }); g.F.energy = K('KD'); const was = g.A.dmg; g.foe({ type: 'attack', idx: 0 }); ok(g.A.dmg - was === 20 + E.CLASS_BONUS - 20, T, `Quantum Encryption: took ${g.A.dmg - was} from Firewall, want ${E.CLASS_BONUS}`); }
  { const g = set('hacker_kid', 'kill_bot', { on: 'KS 2S' }); does('Quantum Encryption: 20 more to any Tech Player', g, 1, 70);
    g.foe({ type: 'draw' }); g.F.energy = K('KD'); const was = g.A.dmg; g.foe({ type: 'attack', idx: 0 }); ok(g.A.dmg - was === 30, T, `Quantum Encryption: took ${g.A.dmg - was} from Lock On, want its plain 30`); }
  { const g = set('hacker_kid', 'emperor', { on: 'KS 2S' }); does('Quantum Encryption: nothing extra to Crew', g, 1, 50); }
  { const g = set('hacker_kid', 'kaiju', { on: 'KS 2S' }); does('Quantum Encryption: only the class bonus on Cosmic', g, 1, 50 + E.CLASS_BONUS); }
  { const g = set('genius_mechanic', 'kill_bot', { on: 'KD QD' }); does('Under the Hood: 20 more to Tech', g, 1, 70); }
  { const g = set('genius_mechanic', 'emperor', { on: 'KD' }); const e = g.hit(0, { ally: g.b[0].iid }); ok(!e && g.b[0].status.overclock === 30, T, 'Overclock did not boost the chosen Player: ' + e);
    ok(E.powerBonus(g.P, g.b[0], null).some(x => x.why === 'Overclock' && x.n === 30), T, 'Overclock is not added to its next attack'); }
  { const g = set('genius_mechanic', 'emperor', { on: 'KD QD 5S 5H' }); g.b[1].dmg = 60; g.hit(1, { ally: g.b[1].iid }); ok(g.b[1].dmg === 20, T, `Monkey Wrench with a pair healed ${60 - g.b[1].dmg}, want 40`); }
  { const g = set('loyal_droid', 'emperor', { on: '4D 5D 6C' }); g.A.dmg = 70; g.hit(0); ok(g.A.dmg === 10, T, `Patch Up with a run healed ${70 - g.A.dmg}, want 60`); }
  { const g = set('cantina_owner', 'emperor', { on: '3D 2H' }); g.A.dmg = 70; g.b[0].dmg = 70; g.hit(0); ok(g.A.dmg === 40 && g.b[0].dmg === 40 && g.A.status.rest, T, `House Special: healed ${70 - g.A.dmg} and ${70 - g.b[0].dmg}, want 30 each (20 plus 10 for a heart), and a rest`); }
  { const g = set('dark_lord', 'emperor', { on: 'KH QD 2H' }); g.A.dmg = 50; does('Crimson Blade', g, 1, 80); ok(g.A.dmg === 30 && g.A.energy.length === 2, T, `Crimson Blade: heals 20, no recoil, discards 1 (at ${g.A.dmg})`); }
  { const g = set('wise_mentor', 'emperor', { on: 'KH QD', rng: () => 0.1 }); does('Mind Trick', g, 1, 40); ok(g.F.status.dazzle, T, 'Mind Trick heads did not stop the target'); }
  { const g = set('wise_mentor', 'emperor', { on: 'KH 2H' }); g.b[0].dmg = 60; g.hit(0); ok(g.b[0].dmg === 30, T, 'Ancient Wisdom: 30, no heart bonus now'); }
  { const g = set('emperor', 'liquid_metal', { on: 'KD QD' }); g.hit(1); ok(g.F.dmg === 60 - 20 && !g.F.status.recon && g.F.reconned, T, `Reconstitute: Liquid Metal took 60 and is at ${g.F.dmg} damage at the start of its owner's turn, want 40`); }
  { const g = set('kill_bot', 'emperor', { on: 'KD QD' }); does('Terminate on an unhurt target', g, 1, 60); }
  { const g = set('kill_bot', 'emperor', { on: 'KD QD' }); g.F.dmg = 10; does('Terminate on a damaged target', g, 1, 80); ok(g.A.energy.length === 2, T, 'Terminate discarded a card'); }
  { const g = set('cyborg', 'emperor', { on: 'KD' }); does('Hydraulic Grip', g, 0, 30); ok(g.F.status.noRetreat && g.A.energy.length === 1, T, 'Hydraulic Grip: no lock, or it discarded'); }
  { const g = set('rookie_cadet', 'emperor', { on: 'KD', rng: () => 0.1 }); g.hit(0); ok(g.A.status.train === 2, T, 'Training did not start'); g.foe({ type: 'draw' }); g.foe({ type: 'endTurn' }); g.act({ type: 'draw' }); const was = g.F.dmg; g.hit(1); ok(g.F.dmg - was === 70 && !g.A.status.train, T, `Training and Lucky Shot did ${g.F.dmg - was}, not 70`); }
  { const g = set('cantina_owner', 'emperor', { on: 'KH KD' }); does('Bar Fight, one heart', g, 1, 40); ok(g.A.dmg === 0 && g.fb.every(c => c.dmg === 20) && g.b.every(c => !c.dmg), T, 'Bar Fight splash'); }
  { const g = set('crime_boss', 'emperor'); g.b[0].cid = 'sb_cantina_owner'; ok(E.retreatCost(g.P, g.A) === 2, T, 'On the House'); }
  // ----- the draw trade: a poker hand from your hand for new cards, once per turn, nothing wild -----
  { const P = 'draw trade', of = t => { const x = E.tradeOf(K(t)); return x ? x.key + x.draw : null; };
    for (const [t, want] of [['5S 5D', 'pair1'], ['5S 6D 7C', 'run1'], ['QS KD AC', 'run1'], ['AS 2D 3C', 'run1'], ['KS AD 2C', null], ['2S 9S KS', 'flush1'], ['2H 9H KH', 'flush1'], ['5S 5D 5C', 'trips2'], ['5S 6S 7S', 'sflush2'],
      ['5S 5D 5C 5H', 'quads3'], ['2S 9S KH', null], ['5S 6S 7H', 'run1'], ['5S 6D', null], ['5H 9S', null], ['5S 5D 9C', null], ['5S 5D 9C 9D', null], ['4S 5S 6S 7S', null], ['5S', null], ['JK 5D', null], ['5S 6S JK', null], ['10S 10D JK', null], ['', null]])
      ok(of(t) === want, P, `${t || 'no cards'} reads as ${of(t)}, not ${want}`);
    { const c = K('5S')[0]; ok(!E.tradeOf([c, c]) && !E.tradeOf([c, undefined]) && !E.tradeOf(null), P, 'the same card twice, or a missing card, makes a hand'); }
    ok(!E.hasDrawSet(K('2S 4D 9H KC')) && !E.hasDrawSet(K('2H 4H 9S KS')) && E.hasDrawSet(K('2S 4D 9H 4C')), P, 'hasDrawSet() is wrong');
    for (const [t, n] of [['5S 5D', 1], ['5S 6S 7S', 2], ['5S 5D 5C 5H', 3]]) for (const teams of [undefined, 'pick']) {
      const st = E.newGame(['A', 'B'], seeded(9), { teams }); st.phase = 'play'; st.turn = 0; st.turnNo = 3; st.players.forEach(X => { X.arena = X.bench.shift(); });
      st.t = { drawn: true, playUsed: false, extraAttach: 0, heartDraw: false, notes: [] };
      const A = st.players[0], hand = K(t), rest = K('2C 9D'), was = st.discard.length, deck = st.deck.length; A.hand = hand.concat(rest);
      ok(!!E.apply(st, 0, { type: 'heartDraw', cardIds: rest.map(c => c.id) }, seeded(1)) && !st.t.heartDraw && A.hand.length === hand.length + 2, P, 'cards that make no hand were taken');
      const err = E.apply(st, 0, { type: 'heartDraw', cardIds: hand.map(c => c.id) }, seeded(1));
      ok(!err && A.hand.length === 2 + n && st.deck.length === deck - n && st.discard.length === was + hand.length, P, `${t}: ${err || A.hand.length - 2 + ' drawn, not ' + n}`);
      A.hand.push(...K('8S 8D')); ok(!!E.apply(st, 0, { type: 'heartDraw', cardIds: A.hand.slice(-2).map(c => c.id) }, seeded(1)), P, 'a second trade in one turn was allowed');
    }
  }
  // a game dealt before the Jokers left (54 cards) still plays to the end, and a Joker is never part of a trade
  for (let s = 1; s <= 40; s++) {
    const rng = seeded(7000 + s); Math.random = rng; const st = E.newGame(['A', 'B'], rng, { space: s % 2 === 0 });
    st.deck.unshift({ id: 'c52', r: 'JK', s: 'J' }, { id: 'c53', r: 'JK', s: 'J' }); for (let i = st.deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [st.deck[i], st.deck[j]] = [st.deck[j], st.deck[i]]; }
    let bad = null;
    for (let i = 0; i < 4000 && st.phase !== 'over' && !bad; i++) { const p = whoMoves(st), a = AI.next(st, p); if (a.type === 'heartDraw' && a.cardIds.some(id => id === 'c52' || id === 'c53')) bad = 'a Joker was traded in'; else bad = E.apply(st, p, a, rng); }
    ok(!bad && st.phase === 'over', 'old 54-card game ' + s, bad || 'did not finish');
  }
  Math.random = realRandom;
  // ----- the poker hand rule, every deck: the best hand attached adds to an attack that does damage. Pair 20, run of 3 20, three of a kind 30, suited run 30, four of a kind 40 -----
  E.setPoker(true);
  { const P = 'poker hand rule';
    const axe = (on, n, what) => { const g = set('emperor', 'emperor', { on }); g.A.cid = 'barbarian'; does(P + ': ' + what, g, 0, n); };
    axe('4C 9C', 40, 'no hand');
    axe('4C 4H 9C', 60, 'a pair');
    axe('4C 4D 4H 9C', 70, 'three of a kind (only the best hand counts)');
    axe('7C 8D 9H', 60, 'a run of 3');
    axe('7C 8C 9C', 70, 'a suited run');
    axe('8C 9C JK', 70, 'a Joker finishes a suited run (any suit, a 10)');
    axe('4C 4D 4H 4S 9C', 80, 'four of a kind');
    axe('4C 4D 4H 4S 5C 6C', 80, 'four of a kind beats a suited run');
    axe('10C 10D 10H JK', 80, 'a Joker makes four of a kind with three 10s');
    axe('2C 7C 9C', 40, 'a flush earns nothing');
    axe('AC 2D 3H', 60, 'Ace low run');
    axe('QC KD AC', 60, 'Ace high run');
    axe('10C JK 5C', 60, 'a Joker pairs with a 10');
    axe('4C 4H 7C 7D', 60, 'two pairs count once');
    { const g = set('emperor', 'emperor', { on: '4C 4H 9D' }); g.A.cid = 'pixie'; g.A.dmg = 30; g.hit(0); ok(g.F.dmg === 0, P, 'a heal with no damage got the bonus'); }
    { const g = set('emperor', 'emperor', { on: '4C 4H 9C' }); g.A.cid = 'barbarian'; ok(E.pokerHand(g.A).name === 'Pair' && E.pokerHand(g.F) === null, P, 'pokerHand() names the wrong hand'); }
    // Hammer Punch: 40, plus 20 for each attached card he discards, at least 1. Zeus's Thunderbolt discards 1
    for (const k of [1, 2, 3]) { const g = set('emperor', 'emperor', { on: '9C 8C 6C 2D 4H' }); g.A.cid = 'demi_god'; g.F.dmg = 0; const said = g.see(1); const e = g.act({ type: 'attack', idx: 1, extra: k });
      ok(!e && g.F.dmg === 40 + 20 * k && g.A.energy.length === 5 - k && said === 60, P, `Hammer Punch discarding ${k}: did ${g.F.dmg}, ${g.A.energy.length} cards left, card said ${said}: ${e}`); }
    { const g = set('emperor', 'emperor', { on: '9C 8C 6C' }); g.A.cid = 'demi_god'; ok(!!g.act({ type: 'attack', idx: 1, extra: 4 }), P, 'Hammer Punch let him discard more cards than he has');
      ok(!!g.act({ type: 'attack', idx: 1, extra: 0 }) && g.A.energy.length === 3 && g.F.dmg === 0, P, 'Hammer Punch let him keep all his cards'); }
    { const g = set('emperor', 'emperor', { on: 'KD QS 9H 2C' }); g.A.cid = 'lightning_goddess'; const e = g.hit(1); ok(!e && g.A.energy.length === 3, P, `Thunderbolt did not discard 1 card: ${g.A.energy.length} left: ${e}`); }
    // Acid Vomit no longer hurts the Zombie; House Stew heals the whole team and rests
    { const g = set('emperor', 'emperor', { on: 'KC QD 9S 2H' }); g.A.cid = 'zombie_barbarian'; g.F.energy = K('5D 9S'); const e = g.hit(1);
      ok(!e && g.F.energy.length === 2 && g.A.dmg === 0, P, `Acid Vomit: target kept ${g.F.energy.map(c => c.r)}, Zombie took ${g.A.dmg}: ${e}`); }
    { const g = set('emperor', 'emperor', { on: '5D 9S 2H' }); g.A.cid = 'stressed_mom'; g.A.dmg = 50; g.b[0].dmg = 50; const e = g.hit(0);
      ok(!e && g.A.dmg === 20 && g.b[0].dmg === 20 && g.A.status.rest && g.A.status.rest.a === 'House Stew', P, `House Stew: she is at ${g.A.dmg} damage, the Bench at ${g.b[0].dmg}, rest ${JSON.stringify(g.A.status.rest)}: ${e}`); }
  }
  E.setPoker(false);
  Math.random = realRandom;
  // the summary names the deck, and whole games never use a Classic name
  const words = [...new Set(E.REGULAR.flatMap(p => [p.name, ...p.attacks.map(a => a.name), ...(p.ability ? [p.ability.split(':')[0]] : [])]))];
  const own = new Set(S.flatMap(p => [p.name, ...p.attacks.map(a => a.name), ...(p.ability ? [p.ability.split(':')[0]] : [])]));
  const bad = new RegExp('(?:^|[^A-Za-z])(' + words.filter(w => !own.has(w) && w !== 'Teleport').concat(['Magic', 'Brute', 'Cunning', 'Classless']).join('|') + ')(?![A-Za-z])');
  { const A = D.ACTIVITIES.map(a => [a, E.act({ space: true }, a.id), E.act({ space: true, xmas: true }, a.id), E.act({}, a.id)]);
    ok(Object.keys(D.SPACE_ACTS).length === 16 && A.every(([a, s, x, c]) => s.name !== a.name && s.icon !== a.icon && s.copies === a.copies && s.id === a.id && (a.id === 'loaded' || s.text === a.text) && x.name === a.name && c === a), T, 'the Activity cards: 16 names of their own here, unchanged in every other deck');
    ok(new Set(A.map(x => x[1].name)).size === 16 && !A.some(x => own.has(x[1].name)), T, 'an Activity card shares its name with another card'); }
  const badAct = new RegExp('(?:^|[^A-Za-z])(' + D.ACTIVITIES.map(a => a.name).join('|') + ')(?![A-Za-z])');
  let lines = 0; const seen = new Set();
  for (let s = 1; s <= 150 && problems.length < 40; s++) {
    const rng = seeded(5000 + s); Math.random = rng; const st = E.newGame(['Avery', 'Blake'], rng, { space: true, teams: s % 4 ? undefined : 'pick3' });
    for (let i = 0; i < 4000 && st.phase !== 'over'; i++) { const p = whoMoves(st); E.apply(st, p, AI.next(st, p), rng); for (const l of st.log) if (!seen.has(l)) { seen.add(l); lines++; const t = l.replace(/\u0001\d/, ''); ok(!bad.test(t) && !badAct.test(t) && !/undefined|NaN|\[object/.test(t), T, `"${t}"`); } }
    ok(st.sum && st.sum.deck === 'space' && st.sum.roster.length === 36, T, 'the summary does not name the deck');
  }
  Math.random = realRandom;
  // the result each device reports has to carry the deck, or a Space Bar win hands out Classic badges
  ok(/function statsFor[\s\S]{0,300}deck: sum\.deck/.test(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8')), T, 'statsFor() in app.js does not send the deck');
  console.log(`  Space Bar deck: 36 Players, every new rule checked, ${lines.toLocaleString()} different log lines read`);
}
// ---------- the poker hands (Dec 25): traded in from the hand, and attached ----------
{
  const T = 'poker hands';
  let uid = 0;
  const K = t => t.split(' ').filter(Boolean).map(x => x === 'JK' ? { id: 'q' + (++uid), r: 'JK', s: 'J' } : { id: 'q' + (++uid), r: x.slice(0, -1), s: x.slice(-1) });
  // seat p to move with `me` in the Arena against `foe`. Everyone else is a plain Player with no ability.
  const set = (me, foe, o = {}) => {
    const rng = o.rng || (() => 0.9); // 0.9 is tails, 0.1 is heads
    const real = seeded(o.seed || 77); Math.random = real;
    const st = E.newGame(['A', 'B'], real, {});
    while (st.phase !== 'play') E.apply(st, whoMoves(st), AI.next(st, whoMoves(st)), real);
    const p = st.turn, P = st.players[p], O = st.players[1 - p];
    E.apply(st, p, { type: 'draw' }, real); st.turnNo = 5;
    for (const X of [P, O]) { X.acts = []; for (const c of Object.values(X.chars)) { c.cid = 'goblin'; c.status = {}; c.dmg = 0; c.energy = []; } }
    const A = P.chars[P.arena], F = O.chars[O.arena]; A.cid = me; F.cid = foe; A.energy = K(o.on || '');
    return { st, p, P, O, A, F, b: P.bench.map(i => P.chars[i]), fb: O.bench.map(i => O.chars[i]), hit: (idx, x) => E.apply(st, p, Object.assign({ type: 'attack', idx }, x), rng), act: a => E.apply(st, p, a, rng), foe: a => E.apply(st, 1 - p, a, rng),
      see: (idx, t) => E.preview(E.viewFor(st, p), p, A.iid, E.def(A).attacks[idx], t).dmg };
  };
  // an attack does exactly n, and the number on the card said so before it was used
  const does = (what, g, idx, n, x, skip) => { const said = skip ? n : g.see(idx, x && x.target), t = x && x.target ? g.O.chars[x.target] : g.F, was = t.dmg, err = g.hit(idx, x);
    ok(!err && t.dmg - was === n && said === n, T + ': ' + what, `did ${t.dmg - was}, the card said ${said}, it should be ${n}${err ? ' (' + err + ')' : ''}`); };
  // ----- the draw trade: a poker hand from your hand for new cards, once per turn, nothing wild -----
  { const P = 'draw trade', of = t => { const x = E.tradeOf(K(t)); return x ? x.key + x.draw : null; };
    for (const [t, want] of [['5S 5D', 'pair1'], ['5S 6D 7C', 'run1'], ['QS KD AC', 'run1'], ['AS 2D 3C', 'run1'], ['KS AD 2C', null], ['2S 9S KS', 'flush1'], ['2H 9H KH', 'flush1'], ['5S 5D 5C', 'trips2'], ['5S 6S 7S', 'sflush2'],
      ['5S 5D 5C 5H', 'quads3'], ['2S 9S KH', null], ['5S 6S 7H', 'run1'], ['5S 6D', null], ['5H 9S', null], ['5S 5D 9C', null], ['5S 5D 9C 9D', null], ['4S 5S 6S 7S', null], ['5S', null], ['JK 5D', null], ['5S 6S JK', null], ['10S 10D JK', null], ['', null]])
      ok(of(t) === want, P, `${t || 'no cards'} reads as ${of(t)}, not ${want}`);
    { const c = K('5S')[0]; ok(!E.tradeOf([c, c]) && !E.tradeOf([c, undefined]) && !E.tradeOf(null), P, 'the same card twice, or a missing card, makes a hand'); }
    ok(!E.hasDrawSet(K('2S 4D 9H KC')) && !E.hasDrawSet(K('2H 4H 9S KS')) && E.hasDrawSet(K('2S 4D 9H 4C')), P, 'hasDrawSet() is wrong');
    for (const [t, n] of [['5S 5D', 1], ['5S 6S 7S', 2], ['5S 5D 5C 5H', 3]]) {
      const st = E.newGame(['A', 'B'], seeded(9), {}); st.phase = 'play'; st.turn = 0; st.turnNo = 3; st.players.forEach(X => { X.arena = X.bench.shift(); });
      st.t = { drawn: true, playUsed: false, extraAttach: 0, heartDraw: false, notes: [] };
      const A = st.players[0], hand = K(t), rest = K('2C 9D'), was = st.discard.length, deck = st.deck.length; A.hand = hand.concat(rest);
      ok(!!E.apply(st, 0, { type: 'heartDraw', cardIds: rest.map(c => c.id) }, seeded(1)) && !st.t.heartDraw && A.hand.length === hand.length + 2, P, 'cards that make no hand were taken');
      const err = E.apply(st, 0, { type: 'heartDraw', cardIds: hand.map(c => c.id) }, seeded(1));
      ok(!err && A.hand.length === 2 + n && st.deck.length === deck - n && st.discard.length === was + hand.length, P, `${t}: ${err || A.hand.length - 2 + ' drawn, not ' + n}`);
      A.hand.push(...K('8S 8D')); ok(!!E.apply(st, 0, { type: 'heartDraw', cardIds: A.hand.slice(-2).map(c => c.id) }, seeded(1)), P, 'a second trade in one turn was allowed');
    }
  }
  // a game dealt before the Jokers left (54 cards) still plays to the end, and a Joker is never part of a trade
  for (let s = 1; s <= 40; s++) {
    const rng = seeded(7000 + s); Math.random = rng; const st = E.newGame(['A', 'B'], rng, {});
    st.deck.unshift({ id: 'c52', r: 'JK', s: 'J' }, { id: 'c53', r: 'JK', s: 'J' }); for (let i = st.deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [st.deck[i], st.deck[j]] = [st.deck[j], st.deck[i]]; }
    let bad = null;
    for (let i = 0; i < 4000 && st.phase !== 'over' && !bad; i++) { const p = whoMoves(st), a = AI.next(st, p); if (a.type === 'heartDraw' && a.cardIds.some(id => id === 'c52' || id === 'c53')) bad = 'a Joker was traded in'; else bad = E.apply(st, p, a, rng); }
    ok(!bad && st.phase === 'over', 'old 54-card game ' + s, bad || 'did not finish');
  }
  Math.random = realRandom;
  // ----- the poker hand rule, every deck: the best hand attached adds to an attack that does damage. Pair 20, run of 3 20, three of a kind 30, suited run 30, four of a kind 40 -----
  E.setPoker(true);
  { const P = 'poker hand rule';
    const axe = (on, n, what) => { const g = set('kraken', 'kraken', { on }); g.A.cid = 'barbarian'; does(P + ': ' + what, g, 0, n); };
    axe('4C 9C', 40, 'no hand');
    axe('4C 4H 9C', 60, 'a pair');
    axe('4C 4D 4H 9C', 70, 'three of a kind (only the best hand counts)');
    axe('7C 8D 9H', 60, 'a run of 3');
    axe('7C 8C 9C', 70, 'a suited run');
    axe('8C 9C JK', 70, 'a Joker finishes a suited run (any suit, a 10)');
    axe('4C 4D 4H 4S 9C', 80, 'four of a kind');
    axe('4C 4D 4H 4S 5C 6C', 80, 'four of a kind beats a suited run');
    axe('10C 10D 10H JK', 80, 'a Joker makes four of a kind with three 10s');
    axe('2C 7C 9C', 40, 'a flush earns nothing');
    axe('AC 2D 3H', 60, 'Ace low run');
    axe('QC KD AC', 60, 'Ace high run');
    axe('10C JK 5C', 60, 'a Joker pairs with a 10');
    axe('4C 4H 7C 7D', 60, 'two pairs count once');
    { const g = set('kraken', 'kraken', { on: '4C 4H 9D' }); g.A.cid = 'pixie'; g.A.dmg = 30; g.hit(0); ok(g.F.dmg === 0, P, 'a heal with no damage got the bonus'); }
    { const g = set('kraken', 'kraken', { on: '4C 4H 9C' }); g.A.cid = 'barbarian'; ok(E.pokerHand(g.A).name === 'Pair' && E.pokerHand(g.F) === null, P, 'pokerHand() names the wrong hand'); }
    // Hammer Punch: 40, plus 20 for each attached card he discards, at least 1. Zeus's Thunderbolt discards 1
    for (const k of [1, 2, 3]) { const g = set('kraken', 'kraken', { on: '9C 8C 6C 2D 4H' }); g.A.cid = 'demi_god'; g.F.dmg = 0; const said = g.see(1); const e = g.act({ type: 'attack', idx: 1, extra: k });
      ok(!e && g.F.dmg === 40 + 20 * k && g.A.energy.length === 5 - k && said === 60, P, `Hammer Punch discarding ${k}: did ${g.F.dmg}, ${g.A.energy.length} cards left, card said ${said}: ${e}`); }
    { const g = set('kraken', 'kraken', { on: '9C 8C 6C' }); g.A.cid = 'demi_god'; ok(!!g.act({ type: 'attack', idx: 1, extra: 4 }), P, 'Hammer Punch let him discard more cards than he has');
      ok(!!g.act({ type: 'attack', idx: 1, extra: 0 }) && g.A.energy.length === 3 && g.F.dmg === 0, P, 'Hammer Punch let him keep all his cards'); }
    { const g = set('kraken', 'kraken', { on: 'KD QS 9H 2C' }); g.A.cid = 'lightning_goddess'; const e = g.hit(1); ok(!e && g.A.energy.length === 3, P, `Thunderbolt did not discard 1 card: ${g.A.energy.length} left: ${e}`); }
    // Acid Vomit no longer hurts the Zombie; House Stew heals the whole team and rests
    { const g = set('kraken', 'kraken', { on: 'KC QD 9S 2H' }); g.A.cid = 'zombie_barbarian'; g.F.energy = K('5D 9S'); const e = g.hit(1);
      ok(!e && g.F.energy.length === 2 && g.A.dmg === 0, P, `Acid Vomit: target kept ${g.F.energy.map(c => c.r)}, Zombie took ${g.A.dmg}: ${e}`); }
    { const g = set('kraken', 'kraken', { on: '5D 9S 2H' }); g.A.cid = 'stressed_mom'; g.A.dmg = 50; g.b[0].dmg = 50; const e = g.hit(0);
      ok(!e && g.A.dmg === 20 && g.b[0].dmg === 20 && g.A.status.rest && g.A.status.rest.a === 'House Stew', P, `House Stew: she is at ${g.A.dmg} damage, the Bench at ${g.b[0].dmg}, rest ${JSON.stringify(g.A.status.rest)}: ${e}`); }
  }
  E.setPoker(false);
}
// ---------- minted cards and the Motley Deck ----------
{
  const T = 'Motley Deck', rnd = seeded(77), pk = x => x[Math.floor(rnd() * x.length)], base = () => ({ id: 'm1r1', icon: '🧪', name: 'Test Tube', cls: 'magic', hp: 90, retreat: 1, attacks: [{ name: 'Fizz', dmg: 30, total: 8, min: 4 }] });
  ok(!!E.cleanCard(base()), T, 'a plain card is refused');
  const off = { 'an id that is not a minted one': d => { d.id = 'witch'; }, 'markup in the name': d => { d.name = '<b>x</b>'; }, 'markup in the icon': d => { d.icon = '<img src=x>'; }, 'an unknown class': d => { d.cls = 'constructor'; },
    '500 HP': d => { d.hp = 500; }, 'a field nobody knows': d => { d.winsGame = true; }, 'an unknown effect': d => { d.attacks[0].effect = 'win'; }, 'a power without words': d => { d.armor = 10; }, 'words without a power': d => { d.ability = 'Big: is big'; },
    'a class cost on a Classless card': d => { d.cls = 'royal'; }, 'a minimum over the total': d => { d.attacks[0].min = 9; }, 'three attacks': d => { d.attacks = [1, 2, 3].map(n => Object.assign({}, d.attacks[0], { name: 'Hit ' + n })); },
    'two attacks of one name': d => { d.attacks.push(Object.assign({}, d.attacks[0])); }, 'a rule about one other Player': d => { d.feud = { vs: 'witch', n: 30 }; d.ability = 'Grudge: hates mages'; } };
  for (const k of Object.keys(off)) { const d = base(); off[k](d); ok(E.cleanCard(d) === null, T, k + ' got through'); }
  { const d = Object.assign(base(), { id: 'm900000001r1' }); E.addCards([d]); E.addCards([Object.assign({}, d, { hp: 200 })]); ok(E.BY_ID[d.id].hp === 90, T, 'a version of a card changed'); ok(E.addCards([Object.assign(base(), { id: 'witch', hp: 30 })]).length === 0 && E.BY_ID.witch.hp !== 30, T, 'a minted card replaced a Classic Player'); }
  // whole games with cards nobody would design: every power and effect the gate lets through, two at a time
  const powers = Object.keys(E.CARD_FIELDS).filter(k => !['short', 'ability', 'by', 'boostName', 'reviveName'].includes(k)), bits = Object.keys(E.ATTACK_FIELDS).filter(k => k !== 'effect' && k !== 'text');
  const val = f => pk([true, 'any', 10, 20, 30, 1, 2, 3].filter(f));
  const wild = i => { const cls = pk(['magic', 'brute', 'cunning', 'royal']), d = { id: `m${i}r1`, icon: '🧪', name: 'Mint ' + i, cls, hp: pk([50, 80, 100, 130]), retreat: pk([0, 1, 2, 3]), attacks: [] };
    if (rnd() < 0.8) { for (let n = 0; n < 2; n++) { const k = pk(powers); d[k] = k === 'as' ? pk([...E.POWERS]) : k === 'immune' ? [pk(['poison', 'infect', 'burn', 'sleep'])] : val(E.CARD_FIELDS[k]); } d.ability = `Power ${i}: does a thing`; }
    for (let n = 0; n < 2; n++) { const total = pk([0, 5, 10, 15, 22]), a = { name: 'Hit ' + n, dmg: pk([0, 10, 30, 60, 90]), total, min: cls === 'royal' ? 0 : total >> 1 };
      if (rnd() < 0.8) a.effect = pk([...E.EFFECTS]); for (let j = 0; j < 2; j++) if (rnd() < 0.6) { const k = pk(bits), v = val(E.ATTACK_FIELDS[k]); if (v !== undefined) a[k] = v; } d.attacks.push(a); }
    return d; };
  let games = 0, minted = 0;
  for (let g = 1; g <= (FULL ? 1500 : 200) && problems.length < 40; g++) {
    const cards = Array.from({ length: 60 }, (_, i) => wild(g * 100 + i)), rng = seeded(8000 + g); Math.random = rng;
    ok(cards.every(d => E.cleanCard(d)), T, 'a card within the rules was refused');
    let st = E.newGame(['Avery', 'Blake'], rng, { motley: true, cards, teams: ['random', 'pick3', 'pick'][g % 3] });
    ok(st.pool.length === 4 * E.MOTLEY_CLS && ['magic', 'brute', 'cunning', 'royal'].every(k => E.poolFor(st).filter(d => d.cls === k).length === E.MOTLEY_CLS) && st.pool.filter(id => E.MINTED.test(id)).every(id => st.cards[id]), T, 'the draw is not 9 of each class, or a minted card is missing from the game');
    for (let i = 0; i < 4000 && st.phase !== 'over'; i++) { const p = whoMoves(st); if (E.apply(st, p, AI.next(st, p), rng)) { if (E.apply(st, p, { type: 'endTurn' }, rng)) E.apply(st, p, { type: 'draw' }, rng); } if (i % 9 === 0) st = E.migrate(JSON.parse(JSON.stringify(st))); }
    ok(st.phase === 'over' && !st.log.some(l => /undefined|NaN|\[object/.test(l)), T, `game ${g} did not finish, or its log is broken`);
    ok(st.sum && st.sum.deck === 'motley' && st.sum.seats.every(s => !s.b && s.team.every(id => !/^m\d+r/.test(id))), T, 'the summary is not a Motley Deck one'); games++; minted += Object.keys(st.cards).length;
  }
  Math.random = realRandom;
  // no Sci-fi in it, and in Pick 3 and Pick 5 (only there) both players' own cards are always among the choices, once each
  { const cards = Array.from({ length: 200 }, (_, i) => Object.assign(base(), { id: `m${700000 + i}r1`, name: 'Own ' + i, cls: ['magic', 'brute', 'cunning'][i % 3] })), own = ['m700003r1', 'm700150r1', 'm999999r9'];
    for (let g = 0; g < 60; g++) for (const teams of ['pick3', 'random', 'pick']) { const st = E.newGame(['A', 'B'], seeded(500 + g), { motley: true, cards, own, teams });
      ok(!st.pool.some(id => (E.BY_ID[id] || {}).event === 'space'), T, 'a Sci-fi Player is in the draw'); ok(new Set(st.pool).size === st.pool.length && !st.pool.includes('m999999r9'), T, 'the draw holds a card twice, or one that does not exist');
      if (teams !== 'random') ok(own.slice(0, 2).every(id => st.pool.includes(id) && st.cards[id]), T, 'a player cannot pick a card they minted'); else ok(st.pool.length === 36, T, 'own cards get into a game that is dealt'); }
    const st = E.newGame(['A', 'B'], seeded(9), { motley: true, cards, own, teams: 'pick3' }), three = [own[0]].concat(st.pool.filter(id => id !== own[0]).slice(0, 2)); ok(!E.apply(st, 0, { type: 'draftTeam', cids: three }, seeded(1)), T, 'a team with an own card is refused'); }
  // each minted card takes the place of one Classic Player of its class, the most similar one, and a later card never changes that (Ruston, Dec 30)
  { const like = (c, n) => Object.assign({}, { id: `m${n}r1`, icon: '🧪', name: 'Like ' + n, cls: c.cls, hp: c.hp, retreat: c.retreat, attacks: c.attacks.map(a => Object.assign({ name: a.name, dmg: a.dmg, total: a.total, min: a.min }, a.effect ? { effect: a.effect } : {}, a.target ? { target: a.target } : {}, a.drain ? { drain: a.drain } : {}, a.selfHeal ? { selfHeal: a.selfHeal } : {})) }), as = (d, cls) => Object.assign(d, { cls, attacks: d.attacks.map(a => Object.assign(a, cls === 'royal' ? { min: 0 } : {})) });
    for (const c of E.REGULAR) ok(E.motleySwaps([like(c, 1)]).m1r1 === c.id, T, `a copy of ${c.name} does not replace ${c.name}`);
    const all = E.REGULAR.map((c, i) => as(wild(950000 + (i * 7) % 36), c.cls)); let was = {};
    for (let n = 0; n <= all.length; n++) { const some = all.slice().sort((a, b) => parseInt(a.id.slice(1), 10) - parseInt(b.id.slice(1), 10)).slice(0, n), sw = E.motleySwaps(some.slice().reverse()), deck = E.motleyDeck(some);
      ok(Object.keys(was).every(k => sw[k] === was[k]), T, 'a new card changed who an earlier one replaced'); was = sw;
      ok(deck.length === 36 && deck.filter(d => E.MINTED.test(d.id)).length === n && ['magic', 'brute', 'cunning', 'royal'].every(k => deck.filter(d => d.cls === k).length === 9), T, `the deck with ${n} minted cards is not those and ${36 - n} Classic Players, 9 of each class`);
      const st = E.newGame(['A', 'B'], seeded(n + 1), { motley: true, cards: some }); ok(some.every(d => st.pool.includes(d.id)), T, 'a minted card is left out of a game while Classic Players are still in it'); }
    const more = all.concat(as(wild(950900), 'magic')), st = E.newGame(['A', 'B'], seeded(5), { motley: true, cards: more }); ok(E.motleySwaps(more).m950900r1 === null && st.pool.length === 36 && st.pool.every(id => E.MINTED.test(id)), T, 'a full deck of minted cards still deals a Classic Player'); }
  { const x = E.newGame(['A', 'B'], seeded(3), { motley: true, xmas: true }); ok(!x.motley && x.xmas, T, 'Christmas does not come first'); }
  console.log(`  Motley Deck: ${games} games with made-up minted cards finished, ${Object.keys(off).length} kinds of bad card refused`);
}
// ---------- the mint (mint.js): making a card ----------
{
  const T = 'mint', M = require(path.join(ROOT, 'mint.js')), rnd = seeded(99), pk = x => x[Math.floor(rnd() * x.length)], keys = Object.keys;
  const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'schema.sql'), 'utf8'), at = (sql.match(/function public\.mint_parts\(\)[\s\S]*?select '(.*?)'::jsonb/) || [])[1];
  ok(at === JSON.stringify(M.parts()), T, 'mint_parts() in schema.sql has other numbers than mint.js');
  const emo = fs.readFileSync(path.join(ROOT, 'emoji.js'), 'utf8'), map = JSON.parse(emo.match(/var MAP = (\{.*?\});/)[1]);
  for (const i of M.BOTH) map[i + ' '] = map[i], map[i] = Array.from(i).map(c => c.codePointAt(0).toString(16)).join('-') + '-mint';   // the Mint's own picture of an icon the game has too
  ok(M.iconList().every(i => /-mint$/.test(map[i] || '')) && new Set(M.iconList()).size === M.iconList().length, T, 'an icon in the builder has no picture, or is there twice');
  // the icons our own Players have: offered, but never as they are
  { const both = JSON.parse(/var BOTH = (\[.*?\]);/.exec(emo)[1]), LOOK = '\u{E0110}'; ok(both.join() === [...M.BOTH].join() && both.every(i => map[i + ' '] && !/-mint$/.test(map[i + ' ']) && M.iconList().includes(i)), T, 'BOTH in emoji.js and mint.js are not the icons the Mint shares with the game');
    for (const w of ['👻', '💀', '🧟', '🧙', '🐉', '👽', '👾', '🦖', '👹', '👺', '🤴']) ok(M.OWNERS.has(w) && M.iconList().includes(w), T, `${w} is not offered, or not known as one of ours`);
    ok(E.REGULAR.concat(E.SPACE).every(c => { const i = c.icon.replace(/\ufe0f/g, ''); return !M.iconList().includes(i) || M.copyOf({ icon: i }) === c.name || M.OWNERS.get(i) !== c.name; }), T, 'an icon of ours may be used as it is');
    const g = Object.assign(M.blank(), { name: 'Boo', icon: '👻' }); g.attacks[0].name = 'A'; g.attacks[1].name = 'B';
    ok(/belongs to Ghost/.test((M.missing(g) || [])[1]) && M.copyOf(Object.assign({}, g, { tint: 12 })) === 'Ghost' && !M.missing(Object.assign({}, g, { tint: 7 })), T, 'a ghost must be changed, and white is no change');
    ok(!M.missing(Object.assign({}, g, { art: 'a top hat' })) && M.copyOf(Object.assign({}, g, { art: 'a top hat' })) === 'Ghost' && M.copyOf(Object.assign({}, g, { icon: M.skinned('🧙', 3) })) === 'Dark Wizard' && M.copyOf(Object.assign({}, g, { icon: '🍄', tint: 6 })) === 'Ancient Fungus' && M.copyOf({ icon: '🧙‍♂', tint: 10 }) && !M.copyOf({ icon: '🧙‍♂', tint: 4 }), T, 'a note counts only until it is drawn, a skin tone never');
    ok(M.iconOf(g) === '👻' + LOOK && M.iconOf(Object.assign({}, g, { tint: 7 })) === '👻\u{E0107}', T, 'the mark for the plain picture');
    for (const i of M.OWNERS.keys()) if (M.iconList().includes(i)) { const d = M.recolor(Object.assign({}, g, { icon: i })); ok(M.sound(d) && !M.copyOf(d), T, `${i} has no color that sets it apart`); } }
  // colors: the same 12 in mint.js and emoji.js, every icon has its picture of the parts, and only parts it has are colored
  { const hex = JSON.parse(/var PAINT = (\[.*?\]);/.exec(emo)[1].replace(/'/g, '"')); ok(hex.length === 12 && hex.join() === M.COLORS.map(c => c[1]).join(), T, 'mint.js and emoji.js have different colors');
    ok(M.iconList().every(i => fs.existsSync(path.join(ROOT, 'emoji', map[i] + '-parts.webp'))), T, 'an icon has no picture of its parts: run tools/mint-parts.py');
    const d = Object.assign(M.blank(), { icon: '🦁', tint: 6, hair: 3, accent: 0 }); ok(M.iconOf(d) === '🦁\u{E0106}' && M.pack(d).hair === 0, T, 'a lion has its hair colored');
    const w = Object.assign(M.blank(), { icon: M.skinned('🦸‍♀', 4), tint: 12, hair: 12, accent: 12 }), n = M.iconOf(w); ok(n.endsWith('\u{E010C}\u{E011C}\u{E012C}') && n.length <= 24, T, 'the colors of a person are wrong'); ok(!M.sound(Object.assign({}, w, { hair: 13 })) && !M.sound(Object.assign({}, w, { tint: 1.5 })), T, 'a color that does not exist is allowed');
    ok(M.iconList().every(i => [0, 5].every(t => M.iconOf({ icon: M.skinned(i, t), tint: 12, hair: 12, accent: 12 }).length <= 24)), T, 'an icon with all its colors is too long for the engine'); }
  // skin tones: every one has its picture, only icons that come in them take one, and the note about the icon is sent tidied
  { const S = M.iconList().filter(M.hasSkin); ok(S.length > 200 && S.every(i => [1, 2, 3, 4, 5].every(n => { const t = M.skinned(i, n); return t.length <= 12 && M.skinOf(t) === n && M.iconOk(t) && M.skinned(t, 0) === i && fs.existsSync(path.join(ROOT, 'emoji', map[i] + '-' + n + '.webp')); })), T, 'a skin tone is wrong or has no picture');
    ok(!M.iconOk('🦁🏽') && !M.iconOk('') && !M.iconOk('🂡') && M.skinned('🦁', 3) === '🦁', T, 'a lion can have a skin tone');
    ok(M.findIcons('fire').length && M.findIcons('woman teach').some(x => x.i === '👩‍🏫') && !M.findIcons('  ').length, T, 'the icon search does not find things');
    const d = M.blank(); d.art = '  add   horns ' + 'x'.repeat(200); ok(M.pack(d).art.startsWith('add horns x') && M.pack(d).art.length === M.ART && M.pack(M.blank()).art === null, T, 'the note about the icon is not tidied'); }
  ok(M.price(24) === 10 && M.price(26) === 15 && M.price(28) === 25 && M.price(30) === 45 && M.price(32) === 85 && M.price(33) === null && M.price(24.5) === 15 && M.LUCK === 10, T, 'the prices are not 10, 15, 25, 45 and 85, and 10 for a random card');
  // random cards: numbers a player could have picked, never more than a card without extra power, icons of the theme, and the same themes everywhere
  { const rng = seeded(77); let pw = 0, fx = 0; for (let i = 0; i < 3000; i++) { const d = M.roll(rng), p = M.points(d); if (d.power) pw++; if (d.attacks.some(x => x.effect)) fx++; else ok(!d.attacks.some(x => x.drawback), T, 'a plain random card has a drawback'); ok(M.sound(d) && p <= M.FREE && p >= M.FREE - 3 && M.price(p) === M.COIN, T, 'a random card is not sound: ' + JSON.stringify(d)); }
    ok(pw > 240 && pw < 360 && fx > 1380 && fx < 1620, T, `1 in 10 random cards should have a power and half an effect: ${pw} and ${fx} of 3000`);
    const wr = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'card-random', 'write.ts'), 'utf8');
for (const k of keys(M.THEMES)) ok(sql.includes(`'${k}'`) && (wr.match(new RegExp(`^  ${k}: `, 'gm')) || []).length === 3, T, `the theme ${k} is not known everywhere`); ok(M.charIcons().length > 600 && M.charIcons().every(x => M.iconOk(x.i)), T, 'the icons for random cards'); }
  // cards made from a player's words: whatever numbers the AI comes up with end up at the points paid for, and stay the kind of card that was asked for
  { const rng = seeded(1229), any = l => l[Math.floor(rng() * l.length)]; let no = 0; const N = 6000;
    for (let i = 0; i < N; i++) { const d = M.blank(), want = M.FREE + M.STEP * (i % 5); d.hp = any([10, 60, 95, 150, 400]); d.retreat = any([0, 1, 2, 3, 9]); d.power = any([null, null, 'nonsense', ...keys(M.POWERS)]); d.attacks.forEach(a => { a.dmg = any([0, 10, 35, 60, 120, 999]); a.effect = any([null, null, 'nonsense', ...keys(M.EFFECTS)]); a.drawback = any([null, null, null, ...keys(M.DRAWBACKS)]); });
      if (!M.fitTo(d, want, any(['hp', 'attacks', 'even', undefined]))) no++; else ok(M.sound(d) && M.points(d) === want && M.steps(want) === i % 5, T, 'fitTo made a wrong card: ' + JSON.stringify(d)); }
    ok(no < N * .02, T, `fitTo gave up on ${no} of ${N}`);
    const f = (hp, a, b, lean, w) => { const d = M.blank(); d.hp = hp; d.attacks[0].dmg = a; d.attacks[1].dmg = b; M.fitTo(d, w || 24, lean); return d; };
    let d = f(150, 20, 50, 'hp'); ok(d.hp === 150 && d.attacks[1].dmg <= 60, T, 'high HP with small attacks did not stay that'); d = f(60, 40, 120, 'attacks'); ok(d.hp <= 90 && d.attacks[1].dmg === 120, T, 'a big attack did not stay big'); d = f(120, 40, 120, 'even'); ok(d.hp >= 80 && d.attacks[0].dmg < d.attacks[1].dmg, T, 'an even card is not even');
    ok(M.nameWrong('Zeus') && M.nameWrong('') && M.nameWrong('<b>') && !M.nameWrong('Goth Baddie') && !M.attackWrong('') && M.attackWrong('x'.repeat(25)), T, 'the check of names');
    ok(sql.includes('function public.card_order(') && !/random boolean not null default true/.test(sql), T, 'random cards are switched on'); }
  // the icon maker's pictures: four marks after the icon, short enough for the engine on any icon, also as the challenger's
  { const four = '\u{E0130}\u{E01EF}\u{E0155}\u{E0180}', all = M.iconList().map(i => M.iconOf({ icon: M.skinned(i, 5), tint: 6, hair: 3, accent: 2 }, four)); ok(all.every(i => i.endsWith(four) && !/[\u{E0101}-\u{E012C}]/u.test(i) && i.length + 2 <= 24), T, 'an icon with a picture of its own is too long');
    const d = M.build(Object.assign(M.blank(), { icon: '🦁', name: 'Leo' }), { cls: 'brute', costs: [[8, 4], [18, 9]], pic: four, id: 'm900000077r1' }); d.attacks[0].name = 'A'; d.attacks[1].name = 'B'; ok(E.cleanCard(d) && E.cleanCard(d).icon === '🦁' + four, T, 'the engine refuses a card with a picture of its own'); }
  // the function paints exactly as the game does
  { const fn = src => src.replace(/\/\/.*$/gm, '').replace(/export /g, '').replace(/: (number\[\]|Uint8ClampedArray|number|\{ k: number; L: number; C: number; t: number\[\]; s: number \}\[\])/g, '').replace(/\s+/g, ''), ts = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', '_mint', 'pic.ts'), 'utf8');
    const cut = (x, a, b) => fn(x.slice(x.indexOf(a), x.indexOf(b, x.indexOf(a)))); ok(cut(emo, 'function lab(', 'var painted = {}') === cut(ts, 'function lab(', '// half the picture'), T, 'paint() in _mint/pic.ts is not the one in emoji.js'); ok(JSON.stringify(JSON.parse(/const PAINT = (\[.*?\]);/.exec(ts)[1].replace(/'/g, '"'))) === JSON.stringify(M.COLORS.map(c => c[1])), T, 'pic.ts has other colors'); }
  { const rd = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'card-check', 'read.ts'), 'utf8'), kinds = JSON.parse(/WHY = (\[.*?\])/.exec(rd)[1].replace(/'/g, '"')), app = /const AIWHY = \{(.*?)\};/.exec(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'))[1];
    ok(kinds.every(k => app.includes(k + ':')), T, 'app.js has no words for something the AI check can say'); ok(/id="cards"/.test(fs.readFileSync(path.join(ROOT, 'terms.html'), 'utf8')) && /^\d{4}-\d\d-\d\d$/.test(M.AGREE[0]), T, 'the printing terms are missing from terms.html'); }
  const made = () => { const d = M.blank(); d.name = 'Test ' + Math.floor(rnd() * 1e6); d.icon = M.skinned(pk(M.iconList()), Math.floor(rnd() * 6)); d.tint = Math.floor(rnd() * 13); d.hair = Math.floor(rnd() * 13); d.accent = Math.floor(rnd() * 13); d.hp = 40 + 10 * Math.floor(rnd() * 12); d.retreat = Math.floor(rnd() * 4); d.power = rnd() < 0.8 ? pk(keys(M.POWERS)) : null; if (d.power) d.powerName = M.POWERS[d.power][0];
    d.attacks.forEach((a, i) => { a.name = 'Hit ' + i; a.effect = rnd() < 0.8 ? pk(keys(M.EFFECTS)) : null; a.dmg = a.effect && M.EFFECTS[a.effect][4] ? 0 : 10 + 10 * Math.floor(rnd() * 12); const w = pk(keys(M.DRAWBACKS)); a.drawback = rnd() < 0.5 && M.fits(a.effect, w, a.dmg) ? w : null; }); return d; };
  // every part makes a card the engine takes, whatever the class
  for (const cls of ['magic', 'royal']) for (const [L, put] of [[M.POWERS, (d, k) => { d.power = k; d.powerName = 'My Power'; }], [M.EFFECTS, (d, k) => { d.attacks[0].effect = k; if (M.EFFECTS[k][4]) d.attacks[0].dmg = 0; }], [M.DRAWBACKS, (d, k) => { d.attacks[1].drawback = k; }]])
    for (const k of keys(L)) { const d = M.blank(); d.name = 'Tester'; d.icon = '🦁'; d.attacks[0].name = 'One'; d.attacks[1].name = 'Two'; put(d, k); const c = M.build(d, { cls, costs: [[8, 4], [18, 9]] }); ok(M.sound(d) && !M.missing(d) && E.cleanCard(c) && (L !== M.POWERS || c.ability.startsWith('My Power: ')), T, `${k} does not make a good card: ${M.missing(d)}`); }
  { const d = M.blank(); ok(M.missing(d)[0] === 'look', T, 'a blank card can be minted'); Object.assign(d, { icon: '🦁', name: 'zeus' }); d.attacks[0].name = 'A'; d.attacks[1].name = 'B'; ok(/one of a kind/.test(M.missing(d)[1]), T, 'a card may be called Zeus'); d.name = 'Leo'; ok(!M.missing(d), T, 'a plain card is refused'); d.attacks[1].dmg = 120; d.hp = 150; d.retreat = 0; ok(/more power/.test((M.missing(d) || [])[1]), T, 'too much power is let through'); }
  // the admin's suggestions: costs close to what the 72 cards ask, a class that evens out the deck, and test games that end
  { const best = (L, a) => keys(L).filter(k => keys(L[k][3]).every(f => JSON.stringify(a[f]) === JSON.stringify(L[k][3][f]))).sort((x, y) => keys(L[y][3]).length - keys(L[x][3]).length)[0] || null; let off = 0, n = 0;
    for (const c of E.REGULAR.concat(E.SPACE)) for (const a of c.attacks) { const e = best(M.EFFECTS, a), w = best(M.DRAWBACKS, a); if (a.text && !e && !w) continue; const d = M.blank(); d.hp = 60; d.attacks = [{ name: 'x', dmg: a.dmg, effect: e, drawback: w }, { name: 'y', dmg: 10, effect: null, drawback: null }]; off += Math.abs(M.suggestCosts(d, c.cls)[0][0] - a.total); n++; }
    ok(n > 90 && off / n < 4, T, `suggested costs are ${(off / n).toFixed(1)} pips away from the real cards on average`);
    const t = M.totals([]); ok(keys(t).every(k => t[k].n === 9), T, 'the deck does not count 9 Classic Players of each class'); const d = M.blank(); d.wish = 'cunning'; ok(M.suggestClass(d, t) === 'cunning', T, 'a tie does not go to the class the player asked for');
    const extra = [1, 2, 3].map(i => M.build(d, { cls: ['cunning', 'brute', 'royal'][i - 1], id: `m${800000 + i}r1` })); ok(M.suggestClass(d, M.totals(extra)) === 'magic', T, 'the suggested class is not the shortest one');
    d.name = 'Trial'; d.icon = '🦁'; d.attacks[0].name = 'A'; d.attacks[1].name = 'B'; const rng = seeded(4242); Math.random = rng; let wins = 0; const N = 300, def = M.build(d, { cls: 'brute', id: 'm700001r1', costs: M.suggestCosts(d, 'brute') });
    for (let i = 0; i < N; i++) { const x = M.trial(AI, def, extra, i % 2, rng); ok(x === 0 || x === 1, T, 'a test game did not end'); wins += x; } Math.random = realRandom;
    ok(wins > N * 0.35 && wins < N * 0.65, T, `a plain card at the suggested costs won ${wins} of ${N}`); }
  // whole games with cards from the builder
  let games = 0; const words = new Set();
  for (let g = 1; g <= (FULL ? 1500 : 200) && problems.length < 40; g++) {
    const cards = Array.from({ length: 60 }, (_, i) => { const d = made(), cls = pk(['magic', 'brute', 'cunning', 'royal']), c = [pk([0, 6, 10]), pk([14, 18, 24])]; if (!M.sound(d)) fail(T, 'the builder made a card it does not take: ' + JSON.stringify(d)); return M.build(d, { cls, id: `m${g * 100 + i}r7`, costs: c.map(t => [t, t >> 1]) }); });
    ok(cards.every(d => E.cleanCard(d)), T, 'a card from the builder is refused by the engine'); const rng = seeded(12000 + g); Math.random = rng;
    let st = E.newGame(['Avery', 'Blake'], rng, { motley: true, cards, teams: ['random', 'pick3', 'pick'][g % 3] });
    for (let i = 0; i < 4000 && st.phase !== 'over'; i++) { const p = whoMoves(st); if (E.apply(st, p, AI.next(st, p), rng)) { if (E.apply(st, p, { type: 'endTurn' }, rng)) E.apply(st, p, { type: 'draw' }, rng); } if (i % 9 === 0) st = E.migrate(JSON.parse(JSON.stringify(st))); for (const l of st.log) words.add(l); }
    ok(st.phase === 'over', T, `game ${g} did not finish`); games++;
  }
  ok(![...words].some(l => /undefined|NaN|\[object/.test(l)), T, 'a log line is broken: ' + [...words].find(l => /undefined|NaN|\[object/.test(l)));
  Math.random = realRandom;
  console.log(`  The mint: ${keys(M.POWERS).length} powers, ${keys(M.EFFECTS).length} effects, ${keys(M.DRAWBACKS).length} drawbacks and ${M.iconList().length} icons, ${games} games with cards from the builder finished`);
}
// every script in the main folder is loaded by index.html: a merge once dropped mint.js from it, and the Mint was gone without an error
{ const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'); for (const f of fs.readdirSync(ROOT).filter(f => /\.js$/.test(f) && f !== 'sw.js')) ok(page.includes(`src="${f}?v=`), 'index.html', `${f} is not loaded`); }
// the first battle's fixed deal (demoDeal in app.js, Jan 1 2027): the lessons of the Show me button only make sense while these numbers hold.
// It is the deal itself, lifted out of app.js and played with the real rules: attach, attack, the computer's written-down turns, retreat, attach, knockout.
{ const T = 'first battle', src = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8'), m = /\n  const DEMO = [\s\S]*?\n  function demoDeal\(\) \{[\s\S]*?\n  \}\n/.exec(src);
  if (ok(!!m, T, 'DEMO and demoDeal() were not found in app.js')) {
    const demoDeal = new Function('E', m[0] + '\n  return demoDeal;')(E);
    for (let g = 0; g < 25; g++) {
      const st = demoDeal(), P = st.players[0], O = st.players[1], run = (p, a) => ok(!E.apply(st, p, a), T, `${a.type} was refused on turn ${st.turnNo}`);
      const nameOf = (W, i) => E.def(W.chars[i]).id, card = k => (P.hand.find(c => c.r + c.s === k) || {}).id, cpu = n => { for (let i = 0; i < n; i++) run(1, st.demo.cpu.shift()); };
      ok(st.phase === 'play' && st.turn === 1 && st.turnNo === 1, T, 'the computer does not go first');
      ok(nameOf(P, P.arena) === 'orc' && nameOf(O, O.arena) === 'white_wizard', T, 'the Arena Players are not War Orc and White Wizard');
      ok(P.hand.length === 4 && O.hand.length === 4 && P.acts.length === 2 && O.acts.length === 2 && st.deck.length === 44 && new Set([...st.deck, ...P.hand, ...O.hand].map(c => c.id)).size === 52, T, 'the deal lost or doubled a card');
      cpu(3); ok(st.turn === 0, T, 'the computer\'s first turn did not end');
      run(0, { type: 'draw' }); ok(!!card('8C'), T, 'your first draw is not the 8 of clubs');
      run(0, { type: 'attach', iid: P.arena, cardId: card('KC') }); run(0, { type: 'attack', idx: 0 });
      ok(O.chars[O.arena].dmg === 40, T, 'Club Smash did not leave White Wizard on 50');
      cpu(3); ok(st.turn === 0 && P.chars[P.arena].dmg === 60 && !st.demo.cpu.length, T, 'Staff of Power did not take the orc to 50');
      run(0, { type: 'draw' });
      const orc = P.arena, barb = P.bench.find(i => nameOf(P, i) === 'barbarian');
      ok(E.retreatCost(P, P.chars[orc]) === 1 && !E.canPay(P.chars[orc], E.def(P.chars[orc]).attacks[1]), T, 'the orc\'s retreat does not cost 1 card');
      run(0, { type: 'retreat', to: barb, cardIds: P.chars[orc].energy.map(c => c.id) });
      run(0, { type: 'attach', iid: barb, cardId: card('QC') }); run(0, { type: 'attack', idx: 0 });
      ok(O.ko.length === 1 && st.pending[0] && st.pending[0].type === 'promote' && st.pending[0].player === 1, T, 'Axe Swing with War Drums did not knock White Wizard out');
    }
  }
}
console.log(`  Single rule checks done`);
console.log('');
if (problems.length) { console.log(`FAILED: ${problems.length}${problems.length >= 40 ? '+' : ''} problem(s) in ${checks.toLocaleString()} checks`); for (const p of problems) console.log('  - ' + p); process.exit(1); }
console.log(`ALL GOOD: ${checks.toLocaleString()} checks passed`);
