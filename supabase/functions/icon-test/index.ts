// TARPIT ONLY, never on the live project: the icon style test (icon-test/index.html). Admins only.
// Secrets: OPENAI_API_KEY draws, ANTHROPIC_API_KEY looks at the result (without it the pictures simply have no verdict).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { draw, judge } from './make.ts';

const SITE = 'https://motley52-tarpit.netlify.app/icon-test/before/';
const CAP = 80; // pictures in all, so a stuck button can never cost more than about 4 dollars
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const COLS = 'id, n, note, state, error, verdict, good, tokens, ms, made';

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
  const { data: who } = await asUser.auth.getUser();
  if (!who?.user) return json({ error: 'Sign in on the Tarpit first.' }, 401);
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: boss } = await db.from('chat_admins').select('user_id').eq('user_id', who.user.id).maybeSingle();
  if (!boss) return json({ error: 'Only an admin can do that.' }, 403);

  const q = await req.json().catch(() => ({}));
  const openai = Deno.env.get('OPENAI_API_KEY'), claude = Deno.env.get('ANTHROPIC_API_KEY');
  const used = async () => (await db.from('icon_tests').select('id', { count: 'exact', head: true }).neq('state', 'error')).count ?? CAP;

  if (q.do === 'list') {
    const { data, error } = await db.from('icon_tests').select(COLS).neq('state', 'error').order('id');
    return error ? json({ error: error.message }, 500) : json({ openai: !!openai, claude: !!claude, cap: CAP, rows: data });
  }
  if (q.do === 'pic') {
    const { data } = await db.from('icon_tests').select('pic').eq('id', Number(q.id)).maybeSingle();
    return data?.pic ? json({ pic: data.pic }) : json({ error: 'No picture.' }, 404);
  }
  if (q.do === 'rate') {
    const { error } = await db.from('icon_tests').update({ good: typeof q.good === 'boolean' ? q.good : null }).eq('id', Number(q.id));
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }
  if (q.do !== 'make') return json({ error: 'What?' }, 400);

  const n = Number(q.n), note = String(q.note || '').trim();
  if (!Number.isInteger(n) || n < 1 || n > 20 || !note || note.length > 140) return json({ error: 'The note must be 1 to 140 letters.' }, 400);
  if (!openai) return json({ error: 'No OPENAI_API_KEY yet.' }, 400);
  if (await used() >= CAP) return json({ error: `That is all ${CAP} pictures of this test.` }, 400);
  const { data: row, error: bad } = await db.from('icon_tests').insert({ n, note }).select('id').single();
  if (bad) return json({ error: bad.message }, 500);
  const save = async (x: Record<string, unknown>) => { const r = await db.from('icon_tests').update(x).eq('id', row.id).select(COLS).single(); if (r.error) throw new Error(r.error.message); return r.data; };
  try {
    const t = Date.now(), src = await fetch(SITE + String(n).padStart(2, '0') + '.webp', { signal: AbortSignal.timeout(10000) });
    if (!src.ok) throw new Error('The starting picture did not load.');
    const before = new Uint8Array(await src.arrayBuffer());
    const d = await draw(before, note, openai);
    if (!d.ok) { await save({ state: 'error', error: d.error }); return json({ error: d.error, wait: d.wait }, 502); }
    const made = await save({ state: 'done', pic: d.pic, tokens: d.tokens, ms: Date.now() - t }); // kept before Claude looks, so a paid picture is never lost
    return json({ row: claude ? await save({ verdict: await judge(before, d.pic, note, claude) }) : made });
  } catch (e) {
    const m = String((e as Error).message || e).slice(0, 200); console.error('icon-test', row.id, m);
    await db.from('icon_tests').update({ state: 'error', error: m }).eq('id', row.id).eq('state', 'busy');
    return json({ error: m }, 500);
  }
});
