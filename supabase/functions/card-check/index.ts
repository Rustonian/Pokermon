// Reads the words on minted cards that are waiting to be approved, and sorts them for the admins: nothing found, or flagged with a reason.
// It never approves a card or turns one down. Called by the game right after a card is sent in, and when an admin opens "Cards to approve".
// It takes the waiting cards nobody has read in their present form (card_check_take, section 54 of schema.sql), so calling it again costs nothing.
//
// Then the icon maker: a card with a note about its icon ("give the lion horns") gets the change drawn before an admin sees it (card_pic_take).
//
// Answers { read: how many, drawn: how many pictures it tried, broke: true when the month's money is used up, off: true when there is no key, noart: true when there is none for the pictures }.
// Secrets to set: ANTHROPIC_API_KEY. Without it the function says { off: true } and every card simply waits unread.
//   OPENAI_API_KEY draws the pictures. Without it the cards keep the icon they have.
// Optional: CARD_CHECK_MODEL (default "claude-haiku-5-5").
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase. Keep JWT verification on.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { readCard } from './read.ts';
import { makeIcon } from '../_mint/icon.ts';
import { metered } from '../_mint/cost.ts';
import type { Look } from '../_mint/pic.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
  const { data: who } = await asUser.auth.getUser();
  if (!who || !who.user) return json({ error: 'sign in first' }, 401);

  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ read: 0, off: true });
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const spent = (id: number, usd: number) => admin.rpc('mint_spent', { p_what: 'card', p_ref: id, p_usd: usd }).then(x => { if (x.error) console.error('mint_spent', x.error.message); });
  const { data: cards, error } = await admin.rpc('card_check_take', { p_max: 5 });
  if (error) { console.error('card_check_take', error.message); return json({ error: 'try again later' }, 500); }
  await Promise.all((cards || []).map(async (c: { id: number; sends: number; draft: Record<string, unknown> }) => {
    const bill = metered(), r = await readCard(c.draft, key, Deno.env.get('CARD_CHECK_MODEL') || 'claude-haiku-5-5', bill.go); await spent(c.id, bill.usd());
    if (r.state === 'error') console.error('card', c.id, r.note);
    const done = await admin.rpc('card_check_done', { p_id: c.id, p_sends: c.sends, p_state: r.state, p_why: r.why, p_note: r.note, p_icon: r.icon });
    if (done.error) console.error('card_check_done', done.error.message);
  }));
  // the pictures, two at a time: a function may only compute for so long. The page asks again while there are more.
  const openai = Deno.env.get('OPENAI_API_KEY'), read = (cards || []).length;
  if (!openai) return json({ read, noart: true });
  const pics = await admin.rpc('card_pic_take', { p_max: 2 });
  if (pics.error) { console.error('card_pic_take', pics.error.message); return json({ read }); }
  const work = Promise.all((pics.data || []).map(async (c: { id: number; sends: number; draft: Look; note: string }) => {
    const bill = metered(), m = await makeIcon(admin, c.draft, c.note, { openai, claude: key }, bill.go); await spent(c.id, bill.usd());
    if ('error' in m) console.error('picture', c.id, m.error);
    const done = await admin.rpc('card_pic_done', { p_id: c.id, p_sends: c.sends, p_pic: 'error' in m ? { state: 'error', error: m.error } : { state: 'done', ...m } });
    if (done.error) console.error('card_pic_done', done.error.message);
  }));
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil(work); // goes on when the player closes the game
  await work;
  const drawn = (pics.data || []).length, purse = drawn ? null : (await admin.rpc('mint_purse')).data;
  return json({ read, drawn, broke: !!purse && Number(purse.left) < .06 }); // broke: the month's money is used up, pictures wait

});
