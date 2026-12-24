// Sends a "tomato!" notification to the other player of a saved game when someone throws a tomato at them.
// Called by the game when a player taps the tomato in a saved game (account.js, tomatoPush). The splat on
// screen is sent separately over the game's live channel; this is only for a player who is not looking.
//
// Rules: only a player in the game can ask, and only while the game is active. At most one notification
// an hour from a thrower to a target, across all their games (table tomato_pushes, section 14 of schema.sql).
// Devices are the rows of push_subs (the ones that switched notifications on); gone devices are removed.
// Expected outcomes all answer 200 with { sent, why } so the game can carry on without caring.
//
// Uses the same signing keys as turn-push (table push_keys). If they don't exist yet, turn-push makes them
// the first time anyone switches notifications on, so before that there is nobody to notify anyway.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const PUSH_HOST = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com|mozaws\.net)\//;
const HOUR = 3600 * 1000;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const auth = req.headers.get('Authorization') || '';
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: who } = await asUser.auth.getUser();
  if (!who || !who.user) return json({ error: 'sign in first' }, 401);
  const me = who.user.id;

  // deno-lint-ignore no-explicit-any
  let body: any = {};
  try { body = (await req.json()) || {}; } catch (_e) { /* no body */ }
  const game = String(body.game || '');
  if (!/^[0-9a-f-]{36}$/i.test(game)) return json({ error: 'which game?' }, 400);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: row } = await admin.from('games').select('id, host, guest, host_name, guest_name, status, space:state->space').eq('id', game).maybeSingle();
  if (!row || (row.host !== me && row.guest !== me) || !row.guest) return json({ error: 'not your game' }, 403);
  if (row.status !== 'active') return json({ sent: false, why: 'over' });
  const seat = row.host === me ? 0 : 1;
  const target = seat ? row.host : row.guest;
  const myName = (seat ? row.guest_name : row.host_name) || 'Thy foe';

  const { data: keys } = await admin.from('push_keys').select('pub, priv').eq('id', 1).maybeSingle();
  if (!keys) return json({ sent: false, why: 'off' });
  const { data: subs } = await admin.from('push_subs').select('endpoint, p256dh, auth').eq('user_id', target);
  if (!subs || !subs.length) return json({ sent: false, why: 'off' });

  // once an hour, thrower to target. Claim the hour first so two quick taps can't both get through.
  const since = new Date(Date.now() - HOUR).toISOString();
  const { data: last } = await admin.from('tomato_pushes').select('sent_at').eq('thrower', me).eq('target', target).maybeSingle();
  if (last && new Date(last.sent_at).getTime() > Date.now() - HOUR) return json({ sent: false, why: 'limit', next: new Date(new Date(last.sent_at).getTime() + HOUR).toISOString() });
  const stamp = new Date().toISOString();
  let claim = admin.from('tomato_pushes').update({ sent_at: stamp, game: row.id }).eq('thrower', me).eq('target', target).lte('sent_at', since).select('thrower');
  if (!last) claim = admin.from('tomato_pushes').insert({ thrower: me, target, game: row.id, sent_at: stamp }).select('thrower');
  const { data: got, error: claimErr } = await claim;
  if (claimErr || !got || !got.length) return json({ sent: false, why: 'limit' });

  // a game dealt from the Space Bar deck fires homing missiles instead (still k: 'tomato', so every installed service worker knows it)
  const payload = JSON.stringify(row.space === true
    ? { k: 'tomato', m: 1, t: `${myName} fired a homing missile at you! 🚀`, b: 'Direct hit. Your Arena Player is smoking. Return fire?', g: row.id, f: myName }
    : { k: 'tomato', t: `${myName} hurled a tomato at thee! 🍅`, b: 'Splat. Thy Arena Player is dripping. Return fire?', g: row.id, f: myName });
  const options = {
    TTL: 3600, urgency: 'normal', // a tomato more than an hour old isn't funny any more
    vapidDetails: { subject: Deno.env.get('PUSH_CONTACT') || 'mailto:duel@motley52.com', publicKey: keys.pub, privateKey: keys.priv },
  };
  let sent = 0;
  await Promise.all(subs.map(async (s: { endpoint: string; p256dh: string; auth: string }) => {
    if (!PUSH_HOST.test(s.endpoint)) return;
    try {
      const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
      const res = await fetch(r.endpoint, { method: r.method, headers: r.headers, body: r.body });
      if (res.ok) sent++;
      else if (res.status === 404 || res.status === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint);
      else console.error('push refused', res.status, (await res.text()).slice(0, 300));
    } catch (e) { console.error('push failed', String(e)); }
  }));
  if (!sent) await admin.from('tomato_pushes').delete().eq('thrower', me).eq('target', target).eq('sent_at', stamp); // nothing went out: the next tomato can try
  return json({ sent: sent > 0, why: sent ? undefined : 'error' });
});
