// What the poker-table function does with a request, apart from how it reaches the database (rpc) and tells the players (ping),
// so test.ts can run it against a scratch database. See index.ts for the requests.
import { act, open, people, rekey, step, view, type Ctx, type Line } from './table.ts';
// deno-lint-ignore no-explicit-any
type Any = any;
export type Io = { rpc: (fn: string, args: Any) => Promise<Any>; tell: (msgs: { topic: string; payload: Any }[]) => void; sleep: (ms: number) => Promise<void>; later: (p: Promise<unknown>) => void };
const buf = new Uint32Array(64); let at = 64;
export const rng = () => { if (at >= 64) { crypto.getRandomValues(buf); at = 0; } return buf[at++] / 4294967296; }; // real dice: Math.random can be guessed
const iso = (ms: number | null) => ms == null || !isFinite(ms) ? null : new Date(ms).toISOString();

async function load(io: Io, id: string, uid: string | null) {
  const row = await io.rpc('poker_load', { p_table: id, p_user: uid }); if (!row) return null;
  return { ...row, skew: row.now - Date.now() }; // the database's clock is the table's clock
}
async function ctx(io: Io, row: Any, need: boolean): Promise<Ctx> { return { now: row.now, rng, people: row.people, regulars: need ? await io.rpc('poker_regulars', {}) : [], id: () => crypto.randomUUID() }; }
// Everyone at the table gets what they may see sent to their own channel, so their devices don't have to come and ask. `but`: the player
// who made the move, who gets it as the answer. Watchers share one channel, with what anybody may see.
function tell(io: Io, row: Any, S: Any, ver: number, lines: Line[], but?: string) {
  const at = 'pkm-poker-' + row.id + '-', one = (uid: string | null, wallet?: number) => ({ id: row.id, ver, ...view(S, uid, row.now, wallet) });
  io.tell([{ topic: at + 'w', payload: one(null) }, ...Object.keys(S.keys || {}).filter(u => u !== but).map(u => ({ topic: at + S.keys[u], payload: one(u, purse(row, u, 0, lines)) }))]);
}
async function save(io: Io, row: Any, S: Any, lines: Line[], but?: string): Promise<number | null> {
  rekey(S);
  const ver = await io.rpc('poker_commit', { p_table: row.id, p_ver: row.ver, p_state: S, p_due: iso(S.due), p_phase: S.T.phase, p_hand: S.T.hand, p_counts: !!(S.H && S.H.real && !S.H.done),
    p_open: !S.closed, p_seats: people(S), p_coins: lines });
  if (ver) tell(io, row, S, ver, lines, but);
  return ver;
}

// Look after a table: do what is due, wait for what is due soon (a Regular's move, the next deal), and stop when only a player can
// go on. One run at a time (poker_drive). When a player's time is up their own device asks again, and the minute knock is the backstop.
export async function drive(io: Io, id: string, budget = 100000) {
  const me = crypto.randomUUID(), t0 = Date.now(); let bad = 0;
  if (!(await io.rpc('poker_drive', { p_table: id, p_driver: me, p_secs: 30 }))) return 0;
  let steps = 0;
  try {
    while (Date.now() - t0 < budget) {
      const row = await load(io, id, null); if (!row || !row.open || row.state.due == null) break;
      const wait = row.state.due - row.now;
      if (wait > 15000) break;
      if (wait > 0) { await io.sleep(Math.min(wait + 20, 5000)); if (!(await io.rpc('poker_drive', { p_table: id, p_driver: me, p_secs: 30 }))) return steps; continue; }
      const idle = row.state.T.phase === 'wait' || row.state.T.phase === 'done', r = step(row.state, await ctx(io, row, idle));
      try { if (await save(io, row, r.S, r.lines)) steps++; bad = 0; }
      catch (e) { console.error('save', (e as Error).message); if (++bad > 4) break; await io.sleep(300); } // a stake that can't be covered any more, or a Regular somebody else just seated: read it all again
    }
  } finally { await io.rpc('poker_drive', { p_table: id, p_driver: me, p_secs: 0 }); }
  return steps;
}

export async function handle(io: Io, uid: string, body: Any): Promise<{ status: number; body: Any }> {
  const no = (error: string, status = 400) => ({ status, body: { error } });
  const who = await io.rpc('poker_user', { p_user: uid });
  if (!who || !who.ok) return no('Poker tables are not open yet.', 403);
  const a = body && body.act;
  if (a === 'open') {
    if (who.table) return no('You are already at a table.');
    const size = [2, 3, 4].includes(body.size) ? body.size : 4, S = rekey(open(uid, who.name, size, body.regulars !== false, Date.now()));
    let id; try { id = await io.rpc('poker_new', { p_user: uid, p_size: size, p_regulars: body.regulars !== false, p_state: S, p_due: iso(S.due) }); } catch (e) { return no((e as Error).message); }
    return { status: 200, body: await look(io, id, uid, who.coins) };
  }
  if (typeof body.table !== 'string' || !/^[0-9a-f-]{36}$/.test(body.table)) return no('Which table?');
  if (a === 'look') {
    const v = await look(io, body.table, uid, who.coins); if (!v) return no('That table is gone.', 404);
    if (v.late) io.later(drive(io, body.table)); delete v.late; return { status: 200, body: v };
  }
  if (a !== 'move' || !body.move || typeof body.move !== 'object') return no('Not now.');
  if (body.move.type === 'sit' && who.table && who.table !== body.table) return no('You are already at a table.');
  for (let i = 0; i < 6; i++) {
    const row = await load(io, body.table, uid); if (!row || !row.open) return no('That table is gone.', 404);
    // their time had already run out when this arrived: the clock comes first
    if (row.state.clock != null && row.now >= row.state.clock && !['say', 'stand', 'sit'].includes(body.move.type)) { await drive(io, body.table, 1); return no('Time ran out.'); }
    const r = act(row.state, uid, who.name, body.move, await ctx(io, row, false)); if (r.err) return no(r.err);
    let ver; try { ver = await save(io, row, r.S, r.lines, uid); } catch (e) { return no((e as Error).message); }
    if (!ver) continue; // somebody else's move got in first: try again on the new table
    io.later(drive(io, body.table));
    return { status: 200, body: { id: row.id, ver, ...view(r.S, uid, row.now, purse(row, uid, who.coins, r.lines)) } };
  }
  return no('The table is busy. Try again.', 409);
}
const purse = (row: Any, uid: string, coins: number, lines: Line[] = []) => lines.reduce((n, l) => n + (l.user === uid ? l.amount : 0), row.people[uid] ? row.people[uid].coins : coins);
async function look(io: Io, id: string, uid: string, coins: number): Promise<Any> {
  const row = await load(io, id, uid); if (!row) return null;
  return { id, ver: row.ver, ...view(row.state, uid, row.now, purse(row, uid, coins)), closed: !row.open, late: row.open && row.state.due != null && row.now > row.state.due + 1500 };
}
