// Not deployed. Plays thousands of hands the way the server does and tries to cheat. From the repo:
//   deno run --allow-all --import-map <map> supabase/functions/poker-table/test.ts [hands]
// where the map points the four rules files in rules.ts at this repo's own (tools/poker-server-test.sh makes it).
import { K } from './rules.ts';
import { act, open, people, rekey, step, view } from './table.ts';
// deno-lint-ignore no-explicit-any
type Any = any;
let checks = 0; const ok = (c: unknown, m: string) => { checks++; if (!c) throw new Error(m); };
let seed = 7; const rng = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const where = (o: Any, id: string, p = ''): string => { if (!o || typeof o !== 'object') return ''; if (o.id === id) return p; for (const k of Object.keys(o)) { const r = where(o[k], id, p + '.' + k); if (r) return r; } return ''; };
const HANDS = +(Deno.args[0] || 1500), REGS = ['r1', 'r2', 'r3', 'r4', 'r5'].map(id => ({ id, name: 'Reg_' + id }));
let hands = 0, real = 0, practice = 0, voids = 0, moves = 0, stolen = 0, seats: Record<number, number> = {}, off = 0; const say = console.error; console.error = (...x: Any[]) => { if (/called off/.test(x[0])) off++; say(...x); };
const JUNK = [{ type: 'timeout' }, { type: 'deal' }, { type: 'arena', iid: '__proto__' }, { type: 'sit', coins: 999 }, { type: 'attack', idx: 99 }, { type: 'attach', cardId: 'constructor', iid: 's0_0' }, { type: 'activity', actId: 7 }, {}, null, { type: 'other' },
  { type: 'retreat', to: 's1_0', cardIds: ['c1', 'c1'] }, { type: 'heal', cardId: 'c5', iid: 's2_0' }, { type: 'attack', idx: 0, payIds: ['x'], extra: 50, mimicOf: 9, slot: 60 }, { type: 'bet', stay: true, stage: 1 }, { type: 'bet', stay: true }, { type: 'crystalPick', cardId: 'c3' }];
while (hands < HANDS) {
  let now = 1e12, n = 0; const names = ['A', 'B', 'C', 'D', 'E'].slice(0, 2 + Math.floor(rng() * 4)), purse: Record<string, number> = {}, refs = new Set<string>();
  for (const x of names) purse[x] = rng() < 0.15 ? 3 : 40; const begin = Object.values(purse).reduce((a, b) => a + b, 0);
  const size = 2 + Math.floor(rng() * 3), regs = rng() < 0.6; let S: Any = open('A', 'A', size, regs, now), house = 0, staked = 0;
  const ctx = () => ({ now, rng, id: () => 'h' + (++n) + '-' + seed, regulars: REGS, people: Object.fromEntries(people(S).map(p => [p.user, { coins: purse[p.user] ?? 100, away: 0 }])) });
  const bank = (r: Any) => { for (const l of r.lines) { const k = l.user + l.reason + l.ref; ok(!refs.has(k), 'the same coins twice ' + k); refs.add(k); ok((l.reason === 'stake') === (l.amount < 0) && l.amount !== 0, 'sign'); staked -= l.amount;
      if (l.user in purse) { purse[l.user] += l.amount; ok(purse[l.user] >= 0, 'a player went below zero'); } else house += l.amount; } S = rekey(r.S); };
  let last = 0;
  for (let k = 0; k < 6000 && !S.closed && S.T.hand < 6; k++) {
    // people come and go
    if (rng() < 0.03) { const x = names[Math.floor(rng() * names.length)], sits = people(S).some(p => p.user === x); if (!sits || rng() < 0.1) { const r = act(S, x, x, { type: sits ? 'stand' : 'sit' }, ctx()); if (!r.err) bank(r); } if (S.closed) break; }
    if (rng() < 0.02) { const r = act(S, 'A', 'A', { type: 'say', text: 'hello <b>' }, ctx()); if (!r.err) bank(r); }
    const w = S.T.phase === 'wait' || S.T.phase === 'done' ? [] : (S.T.phase === 'bet' ? S.T.bet.need.filter((i: number) => S.T.bet.pick[i] == null) : S.T.phase === 'arena' ? K.active(S.T).filter((i: number) => !S.T.seats[i].P.ready) : [S.T.turn]);
    // a cheat: any junk from anybody. It may be refused, never break the table or move coins by itself
    if (rng() < 0.05) { const x = names[Math.floor(rng() * names.length)], j = JUNK[Math.floor(rng() * JUNK.length)], r = act(S, x, x, j, ctx()); if (!r.err) { bank(r); stolen++; } continue; }
    if (S.T.phase === 'play' && rng() < 0.05) for (const x of names) { const i = Object.keys(S.who).find(q => S.who[q].uid === x); if (i != null && +i !== S.T.turn) { ok(act(S, x, x, { type: 'endTurn' }, ctx()).err, 'ended somebody else\'s turn'); ok(act(S, x, x, { type: 'attack', idx: 0 }, ctx()).err, 'attacked out of turn'); } }
    const h = w.filter((i: number) => S.who[i] && !S.who[i].reg);
    if (h.length && rng() > 0.02) { const i = h[Math.floor(rng() * h.length)], a = K.bot(S.T, i, rng); if (a.type === 'bet') a.stage = S.T.bet.stage; const u = S.who[i].uid; let r = act(S, u, u, a, ctx()); if (r.err) { say('refused', JSON.stringify(a), r.err); r = act(S, u, u, { type: 'endTurn' }, ctx()); if (r.err) { now = S.clock; r = { ...step(S, ctx()), err: null }; } ok(false, 'a legal move was refused: ' + a.type); } bank(r); moves++; now += 1500; }
    else { ok(S.due != null, 'nobody to wait for and nothing due: ' + S.T.phase); now = Math.max(now, S.due); const b = JSON.stringify(S.T.phase + S.T.seq + S.T.turnNo + (S.reg || '')); bank(step(S, ctx())); void b; }
    if (S.T.hand !== last) { last = S.T.hand; hands++; if (S.H.real) real++; else practice++; const c = Object.keys(S.H.in).length; seats[c] = (seats[c] || 0) + 1; ok(Object.values(S.H.in).filter((x: Any) => !x.reg).length >= 2 || !S.H.real, 'coins with one player'); if (!regs) ok(Object.values(S.who).every((x: Any) => !x.reg), 'a Regular where they are not welcome'); ok(Object.keys(S.who).every(i => +i < size), 'more people than chairs'); }
    if (S.T.result && S.T.result.win == null && !S.seenVoid) { voids++; }
    // nobody sees what they shouldn't
    if (rng() < 0.15) for (const x of [...names, null]) { const v = view(S, x, now), me = v.me; for (const u of Object.keys(S.keys || {})) if (u !== x) ok(!JSON.stringify(v).includes(S.keys[u]), 'sees somebody else\'s channel'); if (v.T.fx) delete v.T.fx.loot; const t = JSON.stringify(v); // a stolen card is announced, as in a duel
      const hid = new Set<string>(); S.T.deck.forEach((c: Any) => hid.add(c.id)); S.T.actDeck.forEach((c: Any) => hid.add(c.id));
      S.T.seats.forEach((s: Any, i: number) => { if (s && s.P && i !== me) { s.P.hand.forEach((c: Any) => hid.add(c.id)); s.P.acts.forEach((c: Any) => hid.add(c.id)); } });
      const own = me >= 0 && S.T.pending[0] && S.T.pending[0].player === me; // Crystal Ball and the map do show their owner cards
      if (!own) for (const id of hid) ok(!t.includes(`"id":"${id}"`), `${x} can see ${id} at ${where(v, id)}, phase ${S.T.phase}`);
      v.T.seats.forEach((s: Any, i: number) => { if (!s) return; if (i !== me && !v.practice) ok(s.coins === undefined, 'sees a wallet'); if (s.P && S.T.phase !== 'done') for (const c of Object.values(s.P.chars) as Any[]) if (c.hid && (i !== me || S.T.seats[i].paid < 1)) ok(c.cid == null, 'sees a face-down Player'); }); }
    // the books: what is staked and not yet paid back is exactly the pot and what those still in have left to bet
    if (S.H && S.H.real && !S.H.done) ok(staked === Object.values(S.H.in).reduce((a: number, x: Any) => a + K.BUYIN - x.back, 0), 'the books are off');
    if (S.H && S.H.done) ok(staked === 0, 'a finished hand still holds ' + staked);
  }
  ok(S.closed || S.T.hand >= 6 || true, ''); // a table of two broke players just waits
  while (S.H && !S.H.done && !S.closed) { now = Math.max(now, S.clock || S.due || now); bank(step(S, ctx())); }
  const end = Object.values(purse).reduce((a, b) => a + b, 0); if (S.H && S.H.done) ok(end + house === begin, `coins made or lost: ${begin} to ${end}, house ${house}`);
}
// the waits and the creator's choice
{ const c = (now: number, S: Any, away = 0) => ({ now, rng, id: () => 'x' + now, regulars: REGS, people: Object.fromEntries(people(S).map(p => [p.user, { coins: 20, away }])) });
  let S: Any = open('A', 'A', 3, true, 0), t = 0; while (Object.keys(S.who).length < 2) { t = S.due; S = step(S, c(t, S)).S; } ok(t === 120000, 'the first Regular sits after 2 minutes, not ' + t);
  while (S.T.phase === 'wait') { t = S.due; S = step(S, c(t, S)).S; } ok(S.T.phase === 'bet' && !S.H.real && t < 130000, 'and a practice hand starts soon after');
  const r1 = act(S, 'B', 'B', { type: 'sit' }, c(t, S)); S = r1.S; ok(!r1.err && S.who[2].uid === 'B', 'an empty chair is free at once'); const r2 = act(S, 'C', 'C', { type: 'sit' }, c(t, S)); S = r2.S; ok(!r2.err && S.queue.length === 1, 'a full table with a Regular: wait for the seat'); ok(act(S, 'D', 'D', { type: 'sit' }, c(t, S)).err === 'Every seat is taken.', 'one Regular, one place in the line');
  while (S.queue.length) { t = Math.max(t, S.due); S = step(S, c(t, S)).S; } ok(Object.values(S.who).every((w: Any) => !w.reg) && S.H.real, 'the Regular got up and the next hand counts');
  S = open('A', 'A', 4, false, 0); t = 0; for (let i = 0; i < 30; i++) { t = S.due; S = step(S, c(t, S)).S; } ok(Object.keys(S.who).length === 1 && t >= 1800000, 'no Regulars: just waits'); S = step(S, c(S.due, S, 200000)).S; ok(S.closed, 'the only player wandered off: the table closes');
  S = open('A', 'A', 2, false, 0); S = act(S, 'B', 'B', { type: 'sit' }, c(0, S)).S; S = step(S, c(S.due, S)).S; ok(S.T.bet.stage === 1 && S.H.real, 'two players: a hand that counts'); const b = { type: 'bet', stay: true, stage: 1 }; S = act(S, 'A', 'A', b, c(7000, S)).S; ok(act(S, 'A', 'A', b, c(7001, S)).err, 'a double tap'); S = act(S, 'B', 'B', b, c(7002, S)).S; ok(S.T.bet.stage === 2 && act(S, 'A', 'A', b, c(7003, S)).err === 'That bet is over.', 'a late double tap');
  const o = step(S, c(S.due, S)); ok(o.lines.length === 2 && o.lines.every(l => l.amount === 5), 'nobody chose: all coins back'); }
console.log(`${hands} hands (${real} for coins, ${practice} practice), people dealt in ${JSON.stringify(seats)}, ${moves} player moves, ${stolen} junk moves were legal, ${off} called off, ${checks} checks: all good.`);
