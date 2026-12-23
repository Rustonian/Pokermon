// Motley Poker tables (section 38 of schema.sql). The server deals, keeps the clock, plays the Regulars and moves the coins; a
// player's device only shows what its seat may see and asks for moves. Requests, all POST, from a signed-in player:
//   { act: 'open', size: 2-4, regulars: true|false }   open a table and sit down at it. regulars: may Tavern Regulars sit here?
//   { act: 'look', table }                             what I may see. Also from someone watching.
//   { act: 'move', table, move: { type, ... } }        sit, stand, say, bet, arena, draw, attach, attack, endTurn ... (poker/poker.js)
// Each answers with the table as that player may see it: { id, ver, T, me, left (ms on the clock), ... } or { error }.
//   { tick: true }  every minute from pg_cron, with the header x-keeper-key, when a table was left with something to do.
// After every save each player's own channel, pkm-poker-<id>-<key>, gets the same thing, and pkm-poker-<id>-w what a watcher may see. The
// key is random and only that player is told it. So devices rarely ask: when a message seems lost, or a clock ran out.
// The open tables come from poker_list(). Deploy with JWT verification off (this file checks who is asking), after
// node tools/sync-poker.js. No secrets to set.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { drive, handle, type Io } from './serve.ts';
// deno-lint-ignore no-explicit-any
type Any = any;
const URL_ = Deno.env.get('SUPABASE_URL')!, SKEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, AKEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(URL_, SKEY, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-keeper-key', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const io: Io = {
  rpc: async (fn, args) => { const { data, error } = await admin.rpc(fn, args); if (error) throw new Error(error.message); return data; },
  tell: msgs => { const p = fetch(URL_ + '/realtime/v1/api/broadcast', { method: 'POST', headers: { apikey: SKEY, Authorization: 'Bearer ' + SKEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: msgs.map(m => ({ topic: m.topic, event: 't', payload: m.payload })) }) }).then(r => r.body?.cancel()).catch(() => { }), rt = (globalThis as Any).EdgeRuntime; if (rt && rt.waitUntil) rt.waitUntil(p); },
  sleep: ms => new Promise(r => setTimeout(r, ms)),
  // keeps the function running after the answer has gone out
  later: p => { const q = p.catch(e => console.error('drive', e.message)), rt = (globalThis as Any).EdgeRuntime; if (rt && rt.waitUntil) rt.waitUntil(q); },
};
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let body: Any = {}; try { const t = await req.text(); if (t.length > 4000) return json({ error: 'Too long.' }, 413); body = JSON.parse(t) || {}; } catch { /* empty */ }
  try {
    if (body.tick) {
      if ((await io.rpc('keeper_key_ok', { p_key: req.headers.get('x-keeper-key') || '' })) !== true) return json({ error: 'not the keeper' }, 401);
      const ids = await io.rpc('poker_due', {}) as string[]; io.later(Promise.all(ids.map(id => drive(io, id, 50000).catch(e => console.error('drive', id, e.message))))); return json({ tables: ids.length });
    }
    const asUser = createClient(URL_, AKEY, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: who } = await asUser.auth.getUser(); if (!who || !who.user) return json({ error: 'Sign in first.' }, 401);
    const r = await handle(io, who.user.id, body); return json(r.body, r.status);
  } catch (e) { console.error('poker-table', (e as Error).message); return json({ error: 'Something went wrong. Try again.' }, 500); }
});
