// Makes the card a player described, step by step, in the Mint (Ruston, Dec 29), or makes the change they asked for. See write.ts and ../_mint.
// card_order and card_change (section 54 of schema.sql) check the player and take the coins, order_done hands them the card to look at, order_fail pays back.
// It answers as soon as the order is in and goes on by itself, so the player may close the game. The page asks my_orders() how it is going.
//
// Post { brief, extra, price, terms } for a new card or { order, text, name } for a change. Answers { order } or { error }.
// Secrets: ANTHROPIC_API_KEY and OPENAI_API_KEY. Without them nothing is charged. Keep JWT verification on.
import { createClient } from 'npm:@supabase/supabase-js@2';
import '../../../data.js';
import '../../../engine.js';
import '../../../mint-icons.js';
import '../../../mint.js';
import { makeIcon } from '../_mint/icon.ts';
import { metered } from '../_mint/cost.ts';
import { type Any, type Job, sameLook, writeCard } from './write.ts';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export async function make(db: Any, MT: Any, order: number, keys: { openai: string; claude: string }) {
  const bill = metered(), call = async (f: string, a: Any) => { const r = await db.rpc(f, a); if (r.error) throw new Error(`${f}: ${r.error.message}`); return r.data; };
  const more = async () => Number((await db.rpc('mint_purse', {})).data?.left) > .06; // a second try only while the month has money
  try {
    const job: Job = await call('order_job', { p_order: order }); if (!job) throw new Error('There is no such order.');
    const w = await writeCard(MT, job, keys.claude, d => call('order_wrong', { p_order: order, d }), bill.go, more);
    if ('error' in w) throw new Error(w.error);
    let pic: Any = null, kept = ''; const note = w.draft.art as string | null, old = job.was && job.was.pic;
    if (note && old && old.state === 'done' && sameLook(w.draft, job.was!.draft)) pic = old;
    // two tries at the picture. One that isn't fit to show is never used: the card then keeps the plain icon, and an admin can have it drawn again.
    else if (note && w.ai.icon) for (let i = 0; i < 2 && !pic; i++) {
      if (i && !await more()) break;
      if (!(await db.rpc('mint_pic_room', { p_n: 1 })).data) { kept = 'No more pictures today.'; break; }
      const m = await makeIcon(db, w.draft, note, keys, bill.go);
      if ('error' in m) { kept = m.error; if (/credit|quota|billing|spend.limit|answered 40[13]/i.test(kept)) throw new Error(kept); continue; } // no money or a bad key: nobody pays for a card without its picture
      if ('error' in m.seen || !m.seen.clean || !m.seen.done) { kept = 'error' in m.seen ? m.seen.error : m.seen.note; continue; }
      pic = { state: 'done', note, ...m };
    } else if (note) kept = 'The check would not have this change drawn.';
    if (note && !pic) { console.error('order', order, 'plain icon:', kept); w.say = 'The change to the icon did not work out this time, so it is the plain one for now. ' + w.say; }
    const bad = await call('order_done', { p_order: order, p_version: { draft: w.draft, ai: w.ai, say: w.say, pic: pic || (note ? { state: 'error', note, error: kept } : null) } });
    if (bad) throw new Error(bad);
  } catch (e) {
    const m = String((e as Error).message || e).slice(0, 300); console.error('order', order, m);
    const f = await db.rpc('order_fail', { p_order: order, p_error: m }); if (f.error) console.error('order_fail', f.error.message); // my_orders pays back later if this fails too
  }
  const s = await db.rpc('mint_spent', { p_what: 'order', p_ref: order, p_usd: bill.usd() }); if (s.error) console.error('mint_spent', s.error.message);
}

if (import.meta.main || (globalThis as Any).EdgeRuntime) Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!, q = await req.json().catch(() => ({}));
  const openai = Deno.env.get('OPENAI_API_KEY'), claude = Deno.env.get('ANTHROPIC_API_KEY');
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
  const { data: who } = await asUser.auth.getUser();
  if (!who?.user) return json({ error: 'Sign in to mint a card.' });
  if (!openai || !claude) return json({ error: 'The card maker is not switched on yet.' });
  const t = q.order ? await asUser.rpc('card_change', { p_order: q.order, p_text: q.text, p_name: q.name }) : await asUser.rpc('card_order', { p_brief: q.brief, p_extra: q.extra, p_price: q.price, p_terms: q.terms });
  if (t.error) return json({ error: t.error.message });
  const order = Number(q.order || t.data);
  const work = make(createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!), (globalThis as Any).MOTLEY_MINT, order, { openai, claude });
  const rt = (globalThis as Any).EdgeRuntime; if (rt) rt.waitUntil(work); else await work;
  return json({ order });
});
