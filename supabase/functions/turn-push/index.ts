// Sends a "your turn" notification to the phone or computer of the player a saved game is waiting on.
// Called by the game right after a move is saved that hands the game to the other player (account.js, turnPush),
// and once when a player switches notifications on, to fetch the public signing key ({ key: true }).
//
// Rules: only a player in the game can ask, only while the game is waiting on the OTHER player, and one
// notification per turn (table turn_pushes, section 12 of schema.sql). A second one in the same turn is
// allowed only when the game has moved on since (a knockout replacement, a team pick) and 45 seconds have passed.
// Devices are the rows of push_subs; a device the push service says is gone is removed.
// Expected outcomes all answer 200 with { sent, why } so the game can carry on without caring.
//
// No secrets to set. The signing keys (VAPID) are made here on first use and kept in table push_keys,
// which only this function can read. Optional secrets: SITE_URL (default "https://motley52.com/") and
// PUSH_CONTACT (default "mailto:duel@motley52.com", who a push service can write to about this sender).
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
// only the real push services, whatever is in the table
const PUSH_HOST = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com|mozaws\.net)\//;

// deno-lint-ignore no-explicit-any
async function vapid(admin: any): Promise<{ pub: string; priv: string } | null> {
  const read = async () => (await admin.from('push_keys').select('pub, priv').eq('id', 1).maybeSingle()).data;
  let k = await read();
  if (!k) {
    const made = webpush.generateVAPIDKeys();
    await admin.from('push_keys').insert({ id: 1, pub: made.publicKey, priv: made.privateKey }); // two at once: the first one in wins
    k = await read();
  }
  return k || null;
}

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
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const keys = await vapid(admin);
  if (!keys) return json({ sent: false, why: 'setup' });
  if (body.key) return json({ key: keys.pub });

  const game = String(body.game || '');
  if (!/^[0-9a-f-]{36}$/i.test(game)) return json({ error: 'which game?' }, 400);
  const { data: row } = await admin.from('games')
    .select('id, host, guest, host_name, guest_name, status, waiting_on, turn_no, ver').eq('id', game).maybeSingle();
  if (!row || (row.host !== me && row.guest !== me) || !row.guest) return json({ error: 'not your game' }, 403);
  const seat = row.host === me ? 0 : 1;
  if (row.status !== 'active' || (row.waiting_on !== 1 - seat && row.waiting_on !== 2)) return json({ sent: false, why: 'moved' });
  const target = seat ? row.host : row.guest;
  const myName = seat ? row.guest_name : row.host_name;

  const { data: subs } = await admin.from('push_subs').select('endpoint, p256dh, auth').eq('user_id', target);
  if (!subs || !subs.length) return json({ sent: false, why: 'off' });

  // one per turn
  const turn = row.turn_no || 0;
  const { data: last } = await admin.from('turn_pushes').select('turn_no, ver, sent_at').eq('game', row.id).eq('target', target).maybeSingle();
  if (last && last.turn_no === turn && !(row.ver > last.ver && Date.now() - new Date(last.sent_at).getTime() > 45000)) return json({ sent: false, why: 'already' });
  const { error: logErr } = await admin.from('turn_pushes')
    .upsert({ game: row.id, target, turn_no: turn, ver: row.ver, sent_at: new Date().toISOString() });
  if (logErr) return json({ sent: false, why: 'error' });

  // the number for the app icon: every game waiting on them
  const { data: theirs } = await admin.from('games').select('id, host, waiting_on, turn_no, tourney').eq('status', 'active').or(`host.eq.${target},guest.eq.${target}`);
  // (a tournament match nobody has dealt yet may not open until its day, and doesn't count before that)
  // deno-lint-ignore no-explicit-any
  const undealt = (theirs || []).filter((g: any) => g.tourney && g.turn_no == null).map((g: any) => g.id);
  const { data: later } = undealt.length
    ? await admin.from('tourney_matches').select('game').in('game', undealt).gt('opens_at', new Date().toISOString()) : { data: [] };
  // deno-lint-ignore no-explicit-any
  const soon = new Set((later || []).map((m: any) => m.game));
  // deno-lint-ignore no-explicit-any
  const count = (theirs || []).filter((g: any) => !soon.has(g.id) && (g.waiting_on === 2 || g.waiting_on === (g.host === target ? 0 : 1))).length;

  const payload = JSON.stringify({ t: `${myName} awaits thy move`, b: "'Tis thy turn. Tarry not.", g: row.id, n: Math.max(1, count) });
  const options = {
    TTL: 86400, urgency: 'high', topic: row.id.replace(/-/g, ''), // a newer notice for the same game replaces one still waiting to be delivered
    vapidDetails: { subject: Deno.env.get('PUSH_CONTACT') || 'mailto:duel@motley52.com', publicKey: keys.pub, privateKey: keys.priv },
  };
  let sent = 0;
  const codes: number[] = [];
  await Promise.all(subs.map(async (s: { endpoint: string; p256dh: string; auth: string }) => {
    if (!PUSH_HOST.test(s.endpoint)) { codes.push(0); return; }
    try {
      // web-push builds the encrypted request; fetch sends it
      const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
      const res = await fetch(r.endpoint, { method: r.method, headers: r.headers, body: r.body });
      codes.push(res.status);
      if (res.ok) sent++;
      else if (res.status === 404 || res.status === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint); // that device switched off or was wiped
      else console.error('push refused', res.status, (await res.text()).slice(0, 300));
    } catch (e) { codes.push(-1); console.error('push failed', String(e)); }
  }));
  if (!sent) await admin.from('turn_pushes').delete().eq('game', row.id).eq('target', target); // nothing went out: let the next move try again
  return json({ sent: sent > 0, why: sent ? undefined : 'error', devices: sent, codes });
});
