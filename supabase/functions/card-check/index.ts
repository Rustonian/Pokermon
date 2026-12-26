// Reads the words on minted cards that are waiting to be approved, and sorts them for the admins: nothing found, or flagged with a reason.
// It never approves a card or turns one down. Called by the game right after a card is sent in, and when an admin opens "Cards to approve".
// It takes the waiting cards nobody has read in their present form (card_check_take, section 54 of schema.sql), so calling it again costs nothing.
//
// Answers { read: how many, off: true when there is no key }.
// Secret to set: ANTHROPIC_API_KEY. Without it the function says { off: true } and every card simply waits unread.
// Optional: CARD_CHECK_MODEL (default "claude-haiku-5-5").
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase. Keep JWT verification on.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { readCard } from './read.ts';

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
  const { data: cards, error } = await admin.rpc('card_check_take', { p_max: 5 });
  if (error) { console.error('card_check_take', error.message); return json({ error: 'try again later' }, 500); }
  await Promise.all((cards || []).map(async (c: { id: number; sends: number; draft: Record<string, unknown> }) => {
    const r = await readCard(c.draft, key, Deno.env.get('CARD_CHECK_MODEL') || 'claude-haiku-5-5');
    if (r.state === 'error') console.error('card', c.id, r.note);
    const done = await admin.rpc('card_check_done', { p_id: c.id, p_sends: c.sends, p_state: r.state, p_why: r.why, p_note: r.note });
    if (done.error) console.error('card_check_done', done.error.message);
  }));
  return json({ read: (cards || []).length });
});
