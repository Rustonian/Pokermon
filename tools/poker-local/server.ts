// Try the online poker tables without the real site: the function's own request handling on a scratch Postgres (PGURL), plus this repo's
// files on port 8899. fakelib.js stands in for supabase-js in the browser (window.__UID says who you are). Not deployed.
import pg from 'npm:pg@8';
import { drive, handle, type Io } from '../../supabase/functions/poker-table/serve.ts';
type Any = any; const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const pool = new pg.Pool({ connectionString: Deno.env.get('PGURL'), max: 10 }), q = async (s: string, a: Any[] = []) => (await pool.query(s, a)).rows;
const subs = new Set<{ t: string; s: (x: string) => void }>(), push = (t: string, event: string, payload: Any, from = '') => { for (const x of subs) if (x.t === t) x.s(JSON.stringify({ event, payload, from })); };
const io: Io = { rpc: async (fn, args) => { const ks = Object.keys(args); return (await q(`select public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, ks.map(k => args[k] && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k])))[0].r; },
  tell: ms => { for (const m of ms) push(m.topic, 't', m.payload); }, sleep: ms => new Promise(r => setTimeout(r, ms)), later: p => { p.catch(e => console.error('later', e.message)); } };
setInterval(async () => { for (const id of await io.rpc('poker_due', {})) drive(io, id, 20000); }, 15000);
const js = (x: Any, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { 'content-type': 'application/json' } });
Deno.serve({ port: 8899 }, async req => { const u = new URL(req.url);
  if (u.pathname === '/t/ev') { let me: Any; const b = new ReadableStream({ start(c) { me = { t: u.searchParams.get('t'), s: (x: string) => { try { c.enqueue(new TextEncoder().encode('data: ' + x + '\n\n')); } catch { subs.delete(me); } } }; subs.add(me); me.s('{"event":"_ok"}'); }, cancel() { subs.delete(me); } }); return new Response(b, { headers: { 'content-type': 'text/event-stream' } }); }
  if (u.pathname.startsWith('/t/')) { const b = await req.json(); await new Promise(r => setTimeout(r, 120));
    if (u.pathname === '/t/send') { push(b.t, b.event, b.payload, b.from); return js({}); }
    if (u.pathname === '/t/fn') { try { const r = await handle(io, b.uid, b.body); return js(r.body, r.status); } catch (e) { console.error(e); return js({ error: 'boom ' + (e as Error).message }, 500); } }
    if (u.pathname === '/t/rpc') { const c = await pool.connect(); try { await c.query('begin'); await c.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [b.uid, JSON.stringify({ sub: b.uid, role: 'authenticated' })]); await c.query('set local role authenticated'); const ks = Object.keys(b.args || {}); const r = await c.query(`select * from public.${b.fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, ks.map(k => b.args[k])); await c.query('commit'); return js({ data: r.rows.length && 'r' in r.rows[0] ? r.rows[0].r : r.rows }); } catch (e) { await c.query('rollback'); return js({ error: { message: (e as Error).message } }); } finally { c.release(); } }
    if (u.pathname === '/t/sql') return js(await q(b.s, b.a || [])); }
  let p = u.pathname.replace(/\/$/, '/index.html'); try { const f = await Deno.readFile(ROOT + p); const ext = p.split('.').pop()!; return new Response(f, { headers: { 'content-type': ({ html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', json: 'application/json' } as Any)[ext] || 'application/octet-stream' } }); } catch { return new Response('no', { status: 404 }); } });
