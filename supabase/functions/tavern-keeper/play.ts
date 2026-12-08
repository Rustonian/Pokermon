// The Regulars' moves: pure game logic, no database (tested by test.ts).
import './rules/data.js';
import './rules/engine.js';
import './rules/ai.js';
// deno-lint-ignore no-explicit-any
const G = globalThis as any;
export const E = G.POKERMON, AI = G.POKERMON_AI;
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
// deno-lint-ignore no-explicit-any
type Any = any;

export function holiday() { const d = new Date(), n = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); return n >= 20261221 && n <= 20261227; }
export function patchOf(st: Any) { // the same as cloudPatch in app.js
  const over = st.phase === 'over', pl = st.players;
  const w = over ? null : st.pending.length ? st.pending[0].player : st.phase === 'draft' ? st.draft.turn
    : st.phase === 'setup' ? (pl[0].ready ? (pl[1].ready ? null : 1) : pl[1].ready ? 0 : 2) : st.turn;
  return { state: st, status: over ? 'over' : 'active', waiting_on: w == null ? null : w, turn_no: st.turnNo || 0, winner: over ? st.winner : null };
}
export function due(st: Any, p: number) {
  if (!st || st.phase === 'over') return false;
  if (st.phase === 'draft') return st.draft.turn === p;
  if (st.phase === 'setup') return !st.players[p].ready;
  return st.pending.length ? st.pending[0].player === p : st.turn === p;
}
// the computer's move, except that now and then (more often for the clumsier Regulars) it takes a lesser one
export function choose(st: Any, p: number, skill: number) {
  const a = AI.next(st, p);
  if (Math.random() >= skill) return a;
  if (a.type === 'draftPick' && st.draft.pool.length > 1) return { type: 'draftPick', cid: pick(st.draft.pool) };
  if (a.type === 'attack') {
    const P = st.players[p], c = P.chars[P.arena], n = c ? E.def(c).attacks.length : 0;
    for (const idx of [...Array(n).keys()].filter(i => i !== a.idx).sort(() => Math.random() - 0.5)) {
      const trial = structuredClone(st);
      if (!E.apply(trial, p, { type: 'attack', idx })) return { type: 'attack', idx };
    }
  }
  return a;
}
