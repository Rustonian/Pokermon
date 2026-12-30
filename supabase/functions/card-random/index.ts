// Mints a random card (Ruston, Dec 26): the player picks a theme and pays 10 coins, this makes the card up. See write.ts and ../_mint.
// random_take (section 54 of schema.sql) checks the player and takes the coins, random_done puts the finished card in the Motley Deck, random_fail pays back.
// It answers as soon as the coins are taken and goes on by itself, so the player may close the game. The page asks my_roll() how it is going.
//
// Post { theme, price, terms }. Answers { roll } or { error }.
// Secrets: ANTHROPIC_API_KEY and OPENAI_API_KEY. Without them nothing is charged. Keep JWT verification on.
import { createClient } from 'npm:@supabase/supabase-js@2';
import '../../../data.js';
import '../../../engine.js';
import '../../../mint-icons.js';
import '../../../mint.js';
import { makeIcon } from '../_mint/icon.ts';
import { metered } from '../_mint/cost.ts';
import { type Any, type Bank, deal, writeCard } from './write.ts';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export async function make(db: Any, MT: Any, roll: number, theme: string, keys: { openai: string; claude: string }) {
  const bill = metered(), call = async (f: string, a: Any) => { const r = await db.rpc(f, a); if (r.error) console.error(f, r.error.message); return r.data; };
  const more = async () => Number((await call('mint_purse', {}))?.left) > .06; // a second try only while the month has money
  const bank: Bank = { take: async n => (await call('mint_ideas_take', { p_theme: theme, p_n: n })) || [], keep: l => call('mint_ideas_keep', { p_theme: theme, p_ideas: l }), off: n => call('mint_idea_off', { p_name: n }), more };
  try {
    const decks = Object.values((globalThis as Any).POKERMON_DATA?.PLAYERS || {}).map((c: Any) => c.name), old = [...new Set([...((await db.rpc('random_names')).data || []), ...decks])] as string[]; // no second Goblin
    const w = await writeCard(MT, theme, keys.claude, old, async d => { const r = await db.rpc('random_wrong', { d }); if (r.error) throw new Error(r.error.message); return r.data; }, bill.go, bank);
    if ('error' in w) throw new Error(w.error);
    // two tries at the picture. One that isn't fit to show is never used: the card then keeps the plain icon.
    let pic: Any = null, kept = '';
    for (let i = 0; i < 2 && !pic; i++) {
      if (i && !await more()) break;
      if (!(await db.rpc('mint_pic_room', { p_n: 1 })).data) { kept = 'No more pictures today.'; break; }
      const m = await makeIcon(db, w.draft, w.note, keys, bill.go);
      if ('error' in m) { kept = m.error; if (/credit|quota|billing|spend.limit|answered 40[13]/i.test(kept)) throw new Error(kept); continue; } // no money or a bad key: nobody pays for a card without its picture
      if ('error' in m.seen || !m.seen.clean || !m.seen.done) { kept = 'error' in m.seen ? m.seen.error : m.seen.note; continue; }
      pic = { state: 'done', note: w.note, ...m };
    }
    if (!pic) { console.error('roll', roll, 'plain icon:', kept); if (MT.copyOf(w.draft)) w.draft = MT.recolor(w.draft); } // never one of our own Players as it is
    const deck = await db.rpc('motley_cards'); if (deck.error) throw new Error(deck.error.message);
    const def = deal(MT, (globalThis as Any).POKERMON, w.draft, pic && pic.marks, deck.data || []); if (!def) console.error('roll', roll, 'the game would not take it, an admin has to look');
    const r = await db.rpc('random_done', { p_roll: roll, p_draft: w.draft, p_pic: pic || { state: 'error', note: w.note, error: kept }, p_def: def });
    if (r.error || r.data) throw new Error(r.error ? r.error.message : r.data);
  } catch (e) {
    const m = String((e as Error).message || e).slice(0, 300); console.error('roll', roll, m);
    const f = await db.rpc('random_fail', { p_roll: roll, p_error: m }); if (f.error) console.error('random_fail', f.error.message); // my_roll pays back later if this fails too
  }
  await call('mint_spent', { p_what: 'random', p_ref: roll, p_usd: bill.usd() });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!, q = await req.json().catch(() => ({}));
  const openai = Deno.env.get('OPENAI_API_KEY'), claude = Deno.env.get('ANTHROPIC_API_KEY');
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
  const { data: who } = await asUser.auth.getUser();
  if (!who?.user) return json({ error: 'Sign in to mint a card.' });
  if (!openai || !claude) return json({ error: 'The random card maker is not switched on yet.' });
  const t = await asUser.rpc('random_take', { p_theme: q.theme, p_price: q.price, p_terms: q.terms });
  if (t.error) return json({ error: t.error.message });
  const work = make(createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!), (globalThis as Any).MOTLEY_MINT, t.data, q.theme, { openai, claude });
  const rt = (globalThis as Any).EdgeRuntime; if (rt) rt.waitUntil(work); else await work;
  return json({ roll: t.data });
});
