// Not deployed. Players at the same tables at the same time, through the function's own request handling, on a scratch Postgres
// with schema.sql loaded (PGURL). Time is sped up. Run by hand; see tools/poker-server-test.sh for the import map.
import pg from 'npm:pg@8';
import { K } from './rules.ts';
import { drive, handle, type Io } from './serve.ts';
// deno-lint-ignore no-explicit-any
type Any = any;
const pool = new pg.Pool({ connectionString: Deno.env.get('PGURL'), max: 12 }), q = async (s: string, a: Any[] = []) => (await pool.query(s, a)).rows;
let checks = 0, skip = 0, conflicts = 0, pings = 0; const ok = (c: unknown, m: string) => { checks++; if (!c) throw new Error(m); };
const real = Date.now, wait = (ms: number) => new Promise(r => setTimeout(r, ms)), jobs = new Set<Promise<unknown>>();
const io: Io = {
  rpc: async (fn, args) => { const ks = Object.keys(args); if (!/^[a-z_]+$/.test(fn)) throw new Error('fn');
    const r = (await q(`select public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, ks.map(k => args[k] && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k])))[0].r;
    if (fn === 'poker_load' && r) r.now += skip; if (fn === 'poker_commit' && r == null) conflicts++; return r; },
  ping: () => { pings++; }, sleep: async ms => { skip += ms; await wait(1); }, later: p => { const x = p.catch(e => console.error('later', e.message)).finally(() => jobs.delete(x)); jobs.add(x); },
};
await q('truncate public.poker_tables cascade'); await q("delete from public.coins where ref like 'poker:%'"); await q('delete from public.regulars');
const ids: Record<string, string> = {}; const add = async (n: string, coins: number) => { const id = (await q("insert into auth.users (email) values ($1) returning id", [n + Math.random() + '@x.y']))[0].id; await q('insert into public.profiles (id, username) values ($1, $2)', [id, n]);
  await q('delete from public.coins where user_id = $1', [id]); if (coins) await q("insert into public.coins (user_id, amount, reason, ref) values ($1, $2, 'gift', 'test')", [id, coins]); ids[n] = id; return id; };
const tag = 'T' + (real() % 100000), P = ['a', 'b', 'c', 'd', 'e', 'f'].map(x => tag + x); for (const n of P) await add(n, 60); const poor = await add(tag + 'poor', 3), out = await add(tag + 'out', 50);
for (const n of [...P, tag + 'poor']) await q('insert into public.testers (user_id) values ($1)', [ids[n]]);
for (let i = 0; i < 4; i++) { const id = await add(tag + 'reg' + i, 0); await q('insert into public.regulars (id, key, lore) values ($1, $2, $3)', [id, tag + i, 'x']); }
const bal = async (id: string) => (await q('select public.coin_balance($1) as n', [id]))[0].n, players = [...P.map(n => ids[n]), poor];
const total = async () => (await Promise.all(players.map(bal))).reduce((a, b) => a + b, 0), begin = await total();
// who may do what
{ const c = await pool.connect(); try { const as = async (u: string, s: string) => { await c.query('begin'); await c.query("select set_config('request.jwt.claim.sub', $1, true)", [u]); await c.query('set local role authenticated'); try { return (await c.query(s)).rows; } catch (e) { return (e as Error).message; } finally { await c.query('rollback'); } };
    ok((await handle(io, out, { act: 'open', size: 2 })).status === 403, 'not a tester'); const t = await handle(io, ids[P[0]], { act: 'open', size: 3, regulars: false }); ok(t.status === 200 && t.body.me === 0 && t.body.regulars === false, 'open'); ok((await handle(io, ids[P[0]], { act: 'open' })).body.error === 'You are already at a table.', 'one table at a time');
    for (const s of ['select * from public.poker_tables', 'select * from public.poker_seats', "select public.poker_load('" + t.body.id + "')", 'select public.poker_due()', "select public.poker_commit(null, 1, null, null, null, null, null, null, null, null)"]) ok(/permission denied/.test(String(await as(ids[P[0]], s))), 'a player can run ' + s);
    ok((await as(out, 'select public.poker_list() as r') as Any[])[0].r.length === 0, 'the list is hidden'); const l = (await as(ids[P[1]], 'select public.poker_list() as r') as Any[])[0].r; ok(l.length === 1 && l[0].seats[0].name === P[0] && l[0].regulars === false && l[0].mine === false && !/deck|chars/.test(JSON.stringify(l)), 'the list');
    ok((await handle(io, ids[P[0]], { act: 'move', table: t.body.id, move: { type: 'stand' } })).body.closed, 'the last one out closes it'); ok((await q('select count(*)::int as n from public.poker_seats'))[0].n === 0, 'seats are free');
  } finally { c.release(); } }
// two tables of three and four, everyone playing at once, one person tapping everything twice and another who keeps leaving and spending
const T1 = (await handle(io, ids[P[0]], { act: 'open', size: 4, regulars: true })).body.id, T2 = (await handle(io, ids[P[3]], { act: 'open', size: 4, regulars: true })).body.id; let done = false, acted = 0, spent = 0; const errs: Record<string, number> = {};
const send = async (u: string, table: string, move: Any) => { const r = await handle(io, u, { act: 'move', table, move }); acted++; if (r.body.error) errs[r.body.error.replace(/T\d+[a-z]+\d*/g, 'X')] = (errs[r.body.error.replace(/T\d+[a-z]+\d*/g, 'X')] || 0) + 1; return r; };
async function person(n: string, table: string, how: string) { const u = ids[n];
  while (!done) { await wait(2 + Math.random() * 6);
    const v = await handle(io, u, { act: 'look', table }); if (v.status !== 200 || v.body.closed) { if (!done) { const o = await handle(io, u, { act: 'open', size: 2, regulars: true }); if (o.status === 200) table = o.body.id; } continue; }
    if (v.body.me < 0) { if (!v.body.queued) await send(u, table, { type: 'sit' }); continue; }
    if (how === 'leaves' && Math.random() < 0.04) { await send(u, table, { type: 'stand' }); continue; }
    if (how === 'spends' && Math.random() < 0.03 && await bal(u) > 0) { await q("insert into public.coins (user_id, amount, reason, ref) values ($1, -1, 'beer', $2)", [u, crypto.randomUUID()]); spent++; }
    if (how === 'away' && Math.random() < 0.9) continue;
    if (!v.body.waiting.includes(v.body.me)) { if (v.body.left === 0) skip += 0; continue; }
    const S = (await q('select state from public.poker_tables where id = $1', [table]))[0].state, i = v.body.me; if (S.T.seq !== v.body.T.seq) continue; let a: Any; try { a = K.bot(S.T, i); } catch { continue; } if (a.type === 'bet') a.stage = S.T.bet.stage;
    const go = [send(u, table, a)]; if (how === 'twice') go.push(send(u, table, a), send(u, table, a)); await Promise.all(go); } }
const run = [person(P[0], T1, ''), person(P[1], T1, 'twice'), person(P[2], T1, 'leaves'), person(P[3], T2, ''), person(P[4], T2, 'spends'), person(P[5], T1, 'away'), person(tag + 'poor', T2, '')];
const t0 = real(), secs = +(Deno.args[0] || 60); 
const clock = (async () => { while (!done) { await wait(25); skip += 250; for (const r of await q('select id from public.poker_tables where open')) await drive(io, r.id, 400).catch(e => console.error('drive', e.message)); // the minute knock, often
  } })();
await Promise.race([wait(secs * 1000), Promise.all(run)]); done = true; await Promise.all([...run, clock]); while (jobs.size) await Promise.all(jobs);
// everybody goes home: all hands end, nothing is left on a table
for (const u of players) { const t = (await q('select table_id from public.poker_seats where user_id = $1', [u]))[0]; if (t) await handle(io, u, { act: 'move', table: t.table_id, move: { type: 'stand' } }); } while (jobs.size) await Promise.all(jobs);
const house = (await q("select coalesce(sum(amount), 0)::int as n from public.coins c join public.regulars r on r.id = c.user_id where c.reason in ('stake', 'refund', 'pot')"))[0].n, end = await total();
const st = (await q("select count(*) filter (where amount < 0)::int as stakes, count(distinct ref) filter (where reason = 'stake')::int as hands, count(*) filter (where reason = 'pot')::int as pots from public.coins where ref like 'poker:%'"))[0];
const open = (await q('select count(*)::int as n from public.poker_tables where open'))[0].n;
const byHand = await q("select replace(ref, ':void', '') as h, sum(amount)::int as n, count(*) filter (where u.id is not null)::int as regs from public.coins c left join public.regulars u on u.id = c.user_id where ref like 'poker:%' group by 1 having sum(amount) <> 0");
console.log({ hands: st.hands, pots: st.pots, acted, conflicts, pings, errs, begin, spent, end, house, openTables: open, unbalanced: byHand, secs: Math.round((real() - t0) / 1000) });
ok(open === 0, 'tables left open'); ok((await q('select min(public.coin_balance(id)) as n from public.profiles where id = any($1)', [players]))[0].n >= 0, 'below zero');
ok(byHand.every((h: Any) => h.n < 0), 'a hand paid out more than it took'); ok(end + house + spent - begin === byHand.reduce((n: number, h: Any) => n + h.n, 0), 'coins that no hand explains');
console.log(checks, 'checks: all good'); await pool.end();
