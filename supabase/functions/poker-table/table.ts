// A Motley Poker table on the server: who sits where, whose clock is running, what the Regulars do, which coins move.
// No database and no network, so test.ts can play thousands of hands with it. The card rules are poker/poker.js (K).
//
// S, what is saved in poker_tables.state:
//   T      the table poker.js knows, hidden cards included
//   opt    { size, regulars, by }: how many seats, may Regulars sit here (the creator's choice), who opened it
//   who    seat -> { uid, name, reg }: reg is a Tavern Regular
//   queue  players waiting for a Regular to give up a seat between hands
//   keys   uid -> the unguessable name of that player's own channel, where the server sends what they may see
//   net    uid -> coins won or lost since sitting down, counting hands only
//   H      the hand being played: { id, real, in: seat -> { uid, reg, paid, back } }. real: coins move (2 or more players in it)
//   reg    when the next Regular may sit down;  due: when the server has to do something by itself;  key/clock/pace: the turn clock
// Every function returns a new S and the coin lines that have to be saved with it.
import { K } from './rules.ts';
// deno-lint-ignore no-explicit-any
type Any = any;
export type Line = { user: string; amount: number; reason: 'stake' | 'refund' | 'pot'; ref: string };
export type Ctx = { now: number; rng: () => number; people: Record<string, { coins: number; away: number }>; regulars: { id: string; name: string }[]; id: () => string };

const SEC = 1000, MIN = 60000;
export const TURN = 60 * SEC;       // a player's time to choose or to play a turn (Ruston, Dec 20)
export const GRACE = 6 * SEC;       // on top, for the coins and cards to finish moving on their screen
export const WAIT_REG = 2 * MIN;    // a player has waited this long for company: a Regular sits down, like the gauntlets
export const NEXT_REG = MIN;        // and another each minute after, while there are empty seats
const START = 6 * SEC, BETWEEN = 12 * SEC; // before the first hand, and between hands
const GONE = 3 * MIN;               // waiting for a hand and not heard from for this long: their seat is free
const PRACTICE = 20;                // the coins everyone plays a practice hand with
const copy = (x: Any) => JSON.parse(JSON.stringify(x));
const at = (S: Any, uid: string) => { const k = Object.keys(S.who).find(i => S.who[i].uid === uid); return k == null ? -1 : +k; };
const seated = (S: Any) => Object.keys(S.who).map(Number).filter(i => S.T.seats[i] && !S.T.seats[i].leaving);
const humans = (S: Any) => seated(S).filter(i => !S.who[i].reg);
const idle = (S: Any) => S.T.phase === 'wait' || S.T.phase === 'done';
const empty = (S: Any) => [0, 1, 2, 3].slice(0, S.opt.size).filter(i => !S.T.seats[i]);

export function open(uid: string, name: string, size: number, regulars: boolean, now: number) {
  const S: Any = { v: 1, T: K.newTable(), opt: { size, regulars, by: uid }, who: {}, queue: [], keys: {}, net: {}, H: null, reg: now + WAIT_REG, due: null, key: '', clock: null, pace: null };
  take(S, 0, { uid, name, reg: false }); plan(S, now); return S;
}
function run(S: Any, seat: number, a: Any, rng: () => number): string | null { const r = K.apply(S.T, seat, a, rng); if (!r.err) S.T = r.T; return r.err; }
function take(S: Any, seat: number, w: { uid: string; name: string; reg: boolean }) {
  const e = run(S, seat, { type: 'sit', name: w.name, bot: w.reg, coins: PRACTICE }, Math.random);
  if (!e) { S.who[seat] = w; if (S.net[w.uid] == null) S.net[w.uid] = 0; }
  return e;
}

// ---------- after any move: the coins, the empty chairs, the clock ----------
function tidy(S: Any, c: Ctx, lines: Line[], bets: number) {
  const T = S.T, H = S.H;
  if (H && !H.done) {
    if (T.lastBet && T.lastBet.n !== bets) for (const i of T.lastBet.inn) H.in[i].paid += K.COST[T.lastBet.stage];
    const give = (i: number, n: number, reason: 'refund' | 'pot', ref: string) => { const h = H.in[i]; h.back += n; if (n > 0 && H.real) lines.push({ user: h.uid, amount: n, reason, ref }); };
    const over = T.phase === 'done', nobody = over && T.result.win == null;
    for (const k of Object.keys(H.in)) { const i = +k, h = H.in[i], s = T.seats[i];
      if (nobody) { give(i, K.BUYIN - h.back, 'refund', H.id + ':void'); h.left = true; continue; } // nobody won it: everyone gets their coins back
      if (!h.left && (over || !s || s.folded || s.out || s.leaving)) { h.left = true; give(i, K.BUYIN - h.paid, 'refund', H.id); } }
    if (over) {
      if (nobody) { T.carry = 0; T.result.pot = 0; for (const s of T.seats) if (s && s.in) s.coins += s.paid; const l = T.log[T.log.length - 1]; if (l && /^Everyone folded/.test(l.m)) l.m = 'Everyone folded, so everyone gets their coins back.'; }
      else give(T.result.win, T.result.pot, 'pot', H.id);
      if (H.real) for (const k of Object.keys(H.in)) { const h = H.in[k]; if (S.net[h.uid] != null) S.net[h.uid] += h.back - K.BUYIN; }
      H.done = true;
    }
  }
  for (const k of Object.keys(S.who)) if (!T.seats[k]) { const w = S.who[k]; delete S.who[k]; if (!S.queue.some((q: Any) => q.uid === w.uid)) delete S.net[w.uid]; }
}
// who the table is waiting for
export function waiting(S: Any): number[] {
  const T = S.T;
  if (T.phase === 'bet') return T.bet.need.filter((i: number) => T.bet.pick[i] == null);
  if (T.phase === 'arena') return K.active(T).filter((i: number) => !T.seats[i].P.ready);
  return T.phase === 'play' ? [T.turn] : [];
}
function plan(S: Any, now: number) {
  const T = S.T, key = [T.hand, T.phase, T.turnNo, T.phase === 'play' ? T.turn : '', T.bet ? T.bet.stage : '', T.lastBet ? T.lastBet.n : ''].join('.');
  if (!humans(S).length && !S.queue.length) { S.closed = true; S.due = null; return; }
  if (key !== S.key) { S.key = key; S.clock = idle(S) ? null : now + TURN + GRACE; S.next = null; S.pace = null; }
  if (idle(S)) {
    const reg = S.opt.regulars && empty(S).length > S.queue.length;
    if (seated(S).length + S.queue.length >= 2) { if (S.next == null) S.next = now + (T.phase === 'done' ? BETWEEN : START); S.due = S.next; return; }
    S.next = null; S.due = Math.min(now + MIN, reg ? Math.max(S.reg, now) : Infinity);
    return;
  }
  const w = waiting(S);
  if (!w.some(i => S.who[i] && S.who[i].reg)) S.pace = null;
  else if (S.pace == null || S.pace <= now) S.pace = now + (T.phase === 'bet' ? 1500 : 2200) + Math.random() * (T.phase === 'bet' ? 2500 : 1800); // a person's pace
  S.due = Math.min(S.clock, S.pace == null ? Infinity : S.pace);
}
// the hand can't go on (a fault in a card rule): everyone in it gets back everything they staked
function calloff(S: Any, lines: Line[]) {
  const H = S.H;
  if (H && !H.done) { for (const k of Object.keys(H.in)) { const h = H.in[k], n = K.BUYIN - h.back; if (n > 0 && H.real) lines.push({ user: h.uid, amount: n, reason: 'refund', ref: H.id + ':void' }); } H.done = true; }
  const T = S.T; Object.assign(T, { phase: 'wait', bet: null, turn: null, pending: [], pot: 0, carry: 0, result: null, fx: null, resume: null });
  for (const s of T.seats) if (s) Object.assign(s, { in: false, folded: false, out: false, paid: 0, P: null });
  T.seats.forEach((s: Any, i: number) => { if (s && s.leaving) T.seats[i] = null; });
  T.log.push({ n: ++T.logN, m: 'Something went wrong with that hand, so everyone gets their coins back.' });
}

// ---------- what a player asks for ----------
const s_ = (x: Any) => typeof x === 'string' && /^[\w-]{1,40}$/.test(x) && !(x in {}) ? x : undefined; // never a name like __proto__
const n_ = (x: Any) => Number.isInteger(x) && x >= 0 && x < 100 ? x : undefined;
// only these, and only these parts of them, ever reach the rules
const MOVES: Record<string, (a: Any) => Any> = {
  bet: a => ({ stay: a.stay === true }), arena: a => ({ iid: s_(a.iid) }), draw: () => ({}), endTurn: () => ({}),
  other: a => { const o: Any = {};
    for (const k of ['iid', 'to', 'actId', 'actK', 'cardId', 'swapTo', 'where', 'target', 'target2', 'ally', 'healIid', 'stealId']) if (s_(a[k]) !== undefined) o[k] = a[k];
    for (const k of ['idx', 'mimicIdx', 'possessIdx', 'mimicOf', 'slot', 'extra']) if (n_(a[k]) !== undefined) o[k] = a[k];
    for (const k of ['boost', 'pull']) if (a[k]) o[k] = true;
    for (const k of ['payIds', 'cardIds']) if (Array.isArray(a[k]) && a[k].length <= 20 && a[k].every((x: Any) => s_(x) !== undefined)) o[k] = [...new Set(a[k])];
    return o; },
};
const OTHER = ['attach', 'heal', 'heartDraw', 'retreat', 'teleportIn', 'activity', 'attack', 'crystalPick', 'mapPick'];

export function act(S0: Any, uid: string, name: string, a: Any, c: Ctx): { S: Any; lines: Line[]; err: string | null } {
  const S = copy(S0), lines: Line[] = [], bets = S.T.lastBet ? S.T.lastBet.n : 0, no = (err: string) => ({ S: S0, lines: [], err });
  const me = at(S, uid), kind = a && a.type;
  let err: string | null = null;
  if (kind === 'sit') {
    if (me >= 0 && !S.T.seats[me].leaving || S.queue.some((q: Any) => q.uid === uid)) return no('You are already at this table.');
    const free = empty(S), want = n_(a.seat), i = me >= 0 ? me : want !== undefined && free.includes(want) ? want : free[0];
    if (i !== undefined) { err = me >= 0 ? run(S, i, { type: 'sit', name: S.who[i].name }, c.rng) : take(S, i, { uid, name, reg: false }); S.reg = c.now + WAIT_REG; }
    else if (seated(S).filter(j => S.who[j].reg).length > S.queue.length) { S.queue.push({ uid, name }); S.net[uid] = 0; }
    else return no('Every seat is taken.');
  } else if (kind === 'stand') {
    const q = S.queue.findIndex((x: Any) => x.uid === uid);
    if (q >= 0) { S.queue.splice(q, 1); delete S.net[uid]; } else if (me < 0) return no('You are not at this table.'); else { err = run(S, me, { type: 'stand' }, c.rng); S.reg = c.now + WAIT_REG; }
  } else if (me < 0) return no('Take a seat first.');
  else if (kind === 'say') {
    S.said = S.said || {}; if (c.now - (S.said[uid] || 0) < 1200) return no('Slow down a moment.'); S.said[uid] = c.now;
    err = run(S, me, { type: 'say', text: String(a.text || '').slice(0, 400) }, c.rng);
  } else {
    const f = MOVES[kind] && kind !== 'other' ? MOVES[kind] : OTHER.includes(kind) ? MOVES.other : null;
    if (!f) return no('Not now.');
    if (kind === 'bet' && (!S.T.bet || a.stage !== S.T.bet.stage)) return no('That bet is over.'); // a double tap must not pay for the next bet
    try { err = run(S, me, { type: kind, ...f(a) }, c.rng); } catch (e) { console.error('move', kind, (e as Error).message); return no("That can't be done."); }
    if (!err) S.T.seats[me] && (S.T.seats[me].missed = 0);
  }
  if (err) return no(err);
  tidy(S, c, lines, bets); plan(S, c.now); return { S, lines, err: null };
}

// ---------- what the server does by itself, once S.due has come ----------
export function step(S0: Any, c: Ctx): { S: Any; lines: Line[] } {
  const S = copy(S0), lines: Line[] = [], bets = S.T.lastBet ? S.T.lastBet.n : 0;
  if (S.closed || S.due == null || c.now < S.due) return { S: S0, lines };
  if (idle(S)) between(S, c, lines);
  else {
    const w = waiting(S), reg = w.find(i => S.who[i] && S.who[i].reg);
    try {
      if (c.now >= S.clock) { for (const i of w) if (waiting(S).includes(i)) { const e = run(S, i, { type: 'timeout' }, c.rng); if (e) throw new Error(e); } }
      else if (reg !== undefined) {
        const T0 = S.T; let e: string | null;
        try { e = run(S, reg, K.bot(S.T, reg, c.rng), c.rng); } catch (x) { e = (x as Error).message; S.T = T0; }
        if (e) { console.error('regular', e); if (run(S, reg, { type: 'endTurn' }, c.rng)) { const e2 = run(S, reg, { type: 'timeout' }, c.rng); if (e2) throw new Error(e2); } }
      }
    } catch (e) { console.error('hand called off:', (e as Error).message); calloff(S, lines); }
  }
  tidy(S, c, lines, bets); plan(S, c.now); return { S, lines };
}
function between(S: Any, c: Ctx, lines: Line[]) {
  const T = () => S.T;
  // players who have wandered off give up their seat, unless they have only just sat down
  for (const i of humans(S)) { const p = c.people[S.who[i].uid]; if (p && p.away > GONE) run(S, i, { type: 'stand' }, c.rng); }
  S.queue = S.queue.filter((q: Any) => !c.people[q.uid] || c.people[q.uid].away <= GONE);
  for (const k of Object.keys(S.who)) if (!T().seats[k]) delete S.who[k];
  // a player is waiting for a seat: a Regular gets up
  while (S.queue.length) {
    let i = empty(S)[0];
    if (i === undefined) { const r = seated(S).filter(j => S.who[j].reg).pop(); if (r === undefined) break; run(S, r, { type: 'stand' }, c.rng); delete S.net[S.who[r].uid]; delete S.who[r]; if (T().seats[r]) break; i = r; }
    take(S, i, { ...S.queue.shift(), reg: false }); S.reg = c.now + WAIT_REG;
  }
  // an empty chair, Regulars welcome, and the wait is over: one sits down
  if (S.opt.regulars && humans(S).length && empty(S).length && c.now >= S.reg) {
    const here = Object.values(S.who).map((w: Any) => w.uid), r = c.regulars.filter(x => !here.includes(x.id));
    if (r.length) { const g = r[Math.floor(c.rng() * r.length)]; take(S, empty(S)[0], { uid: g.id, name: g.name, reg: true }); S.next = Math.max(S.next || 0, c.now + 2500); }
    S.reg = c.now + NEXT_REG;
  }
  if (!humans(S).length || seated(S).length < 2 || (S.next && c.now < S.next)) return;
  // deal. It counts when two or more players can cover it; a player who can't sits that one out. Otherwise it's practice.
  const rich = humans(S).filter(i => (c.people[S.who[i].uid] || { coins: 0 }).coins >= K.BUYIN), real = rich.length >= 2;
  for (const i of seated(S)) { const w = S.who[i], s = T().seats[i]; s.coins = !real ? PRACTICE : w.reg ? 100 : (c.people[w.uid] || { coins: 0 }).coins; s.start = s.coins - (S.net[w.uid] || 0); }
  T().carry = 0;
  if (run(S, -1, { type: 'deal' }, c.rng) || T().phase !== 'bet') { S.next = null; S.key = ''; return; }
  S.H = { id: 'poker:' + c.id(), real, done: false, in: {} };
  for (const i of T().bet.need) { const w = S.who[i]; S.H.in[i] = { uid: w.uid, reg: w.reg, paid: 0, back: 0 }; if (real) lines.push({ user: w.uid, amount: -K.BUYIN, reason: 'stake', ref: S.H.id }); }
}

// ---------- what one person may see ----------
export function view(S: Any, uid: string | null, now: number, wallet?: number) {
  const me = uid ? at(S, uid) : -1, T = K.viewFor(S.T, me), H = S.T.phase === 'wait' ? null : S.H, real = !!(H && H.real), practice = !!(H && !H.real);
  T.actDeckN = S.T.actDeck.length;
  delete T.first; // nobody needs it before the hand starts
  T.seats.forEach((s: Any, i: number) => { if (!s) return; const w = S.who[i]; s.uid = w ? w.uid : null; s.reg = !!(w && w.reg); s.net = w ? S.net[w.uid] || 0 : 0; if (i !== me && !practice) { delete s.coins; delete s.start; } }); // a player's coins are their own business
  return { T, me, size: S.opt.size, regulars: S.opt.regulars, by: S.opt.by, real, practice, wallet, key: (uid && S.keys && S.keys[uid]) || null, buyin: K.BUYIN, waiting: waiting(S), queue: S.queue.map((q: Any) => q.name), queued: !!uid && S.queue.some((q: Any) => q.uid === uid),
    left: S.clock == null ? null : Math.max(0, Math.min(TURN, S.clock - now)), next: idle(S) && S.next && seated(S).length + S.queue.length >= 2 ? Math.max(0, S.next - now) : null,
    regIn: idle(S) && S.opt.regulars && empty(S).length ? Math.max(0, S.reg - now) : null, closed: !!S.closed };
}
// after every change: a channel name for everyone at the table who has none yet, and none for those who left. Regulars need none.
export function rekey(S: Any) {
  const old = S.keys || {}, now: Any = {}; for (const u of [...Object.values(S.who).filter((w: Any) => !w.reg), ...S.queue].map((w: Any) => w.uid)) now[u] = old[u] || crypto.randomUUID();
  S.keys = now; return S;
}
export const people = (S: Any) => [...Object.keys(S.who).filter(i => S.T.seats[i]).map(i => ({ user: S.who[i].uid, seat: +i })), ...S.queue.map((q: Any) => ({ user: q.uid, seat: null }))];
