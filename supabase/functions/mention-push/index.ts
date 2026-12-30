// Sends "X mentions thee in the Tavern" to the players a Tavern message @mentions. Called by the game right after
// its own message is posted (account.js, mentionPush), with the line's id.
//
// Rules: only the line's writer can ask, and only for a fresh line. Who it mentions comes from the line itself
// (tavern_say() worked it out, section 13 of schema.sql), never from the caller. At most one notification a minute
// from one player to another (table mention_pushes, section 30), and none to someone who muted the writer.
//
// Since Dec 29 also { duel: id }, a gauntlet's news (account.js, duelPush): from the player who took it up, "X takes up thy
// gauntlet" to the challenger; from the challenger who said yes, "X accepts" to that player. Who is told comes from the duels
// row, never from the caller. The same mutes and the same one a minute count.
// Devices are the rows of push_subs (the ones that switched notifications on); gone devices are removed.
// Expected outcomes all answer 200 with { sent, why }. Uses the same signing keys as turn-push (table push_keys).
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
const GAP = 60 * 1000, FRESH = 5 * 60 * 1000;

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
  if (body.duel != null) return await gauntlet(createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!), me, Number(body.duel));
  const line = Number(body.line);
  if (!Number.isSafeInteger(line) || line < 1) return json({ error: 'which line?' }, 400);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: row } = await admin.from('tavern').select('id, kind, user_id, name, body, data, created_at').eq('id', line).maybeSingle();
  if (!row || row.kind !== 'say' || row.user_id !== me) return json({ error: 'not your line' }, 403);
  if (Date.now() - new Date(row.created_at).getTime() > FRESH) return json({ sent: 0, why: 'old' });
  // deno-lint-ignore no-explicit-any
  let targets: string[] = ((row.data && row.data.at) || []).map((x: any) => x.id).filter((id: string) => id && id !== me).slice(0, 5);
  if (!targets.length) return json({ sent: 0, why: 'nobody' });
  const { data: mutes } = await admin.from('chat_mutes').select('user_id').eq('other', me).in('user_id', targets);
  const muted = new Set((mutes || []).map((m: { user_id: string }) => m.user_id));
  targets = targets.filter(id => !muted.has(id));

  const { data: keys } = await admin.from('push_keys').select('pub, priv').eq('id', 1).maybeSingle();
  if (!keys || !targets.length) return json({ sent: 0, why: 'off' });
  const { data: subs } = await admin.from('push_subs').select('user_id, endpoint, p256dh, auth').in('user_id', targets);
  if (!subs || !subs.length) return json({ sent: 0, why: 'off' });

  const said = String(row.body || '');
  const payload = JSON.stringify({ k: 'mention', t: `${row.name} mentions thee in the Tavern`, b: said.length > 140 ? said.slice(0, 139) + '…' : said, f: row.name });
  const options = {
    TTL: 6 * 3600, urgency: 'normal',
    vapidDetails: { subject: Deno.env.get('PUSH_CONTACT') || 'mailto:duel@motley52.com', publicKey: keys.pub, privateKey: keys.priv },
  };
  let reached = 0;
  await Promise.all([...new Set(subs.map((s: { user_id: string }) => s.user_id))].map(async target => {
    // once a minute, writer to target. Claim the minute first so two quick calls can't both get through
    const stamp = new Date().toISOString(), since = new Date(Date.now() - GAP).toISOString();
    const { data: last } = await admin.from('mention_pushes').select('line, sent_at').eq('sender', me).eq('target', target).maybeSingle();
    if (last && (last.line >= row.id || new Date(last.sent_at).getTime() > Date.now() - GAP)) return;
    const { data: got, error } = last
      ? await admin.from('mention_pushes').update({ line: row.id, sent_at: stamp }).eq('sender', me).eq('target', target).lte('sent_at', since).select('sender')
      : await admin.from('mention_pushes').insert({ sender: me, target, line: row.id, sent_at: stamp }).select('sender');
    if (error || !got || !got.length) return;
    let ok = 0;
    await Promise.all(subs.filter((s: { user_id: string }) => s.user_id === target).map(async (s: { endpoint: string; p256dh: string; auth: string }) => {
      if (!PUSH_HOST.test(s.endpoint)) return;
      try {
        const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
        const res = await fetch(r.endpoint, { method: r.method, headers: r.headers, body: r.body });
        if (res.ok) ok++;
        else if (res.status === 404 || res.status === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint);
        else console.error('push refused', res.status, (await res.text()).slice(0, 300));
      } catch (e) { console.error('push failed', String(e)); }
    }));
    if (ok) reached++;
  }));
  return json({ sent: reached });
});

// deno-lint-ignore no-explicit-any
async function gauntlet(admin: any, me: string, id: number) {
  if (!Number.isSafeInteger(id) || id < 1) return json({ error: 'which gauntlet?' }, 400);
  const { data: d } = await admin.from('duels').select('id, host, host_name, taker, taker_name, game, asked_at, answered_at').eq('id', id).maybeSingle();
  if (!d || !d.taker) return json({ sent: 0, why: 'gone' });
  const yes = !!d.game;
  if (me !== (yes ? d.host : d.taker)) return json({ error: 'not yours to tell' }, 403);
  if (Date.now() - new Date(yes ? d.answered_at : d.asked_at).getTime() > FRESH) return json({ sent: 0, why: 'old' });
  const target = yes ? d.taker : d.host, name = yes ? d.host_name : d.taker_name;
  const { data: mute } = await admin.from('chat_mutes').select('user_id').eq('other', me).eq('user_id', target).maybeSingle();
  if (mute) return json({ sent: 0, why: 'off' });
  const { data: keys } = await admin.from('push_keys').select('pub, priv').eq('id', 1).maybeSingle();
  const { data: subs } = await admin.from('push_subs').select('endpoint, p256dh, auth').eq('user_id', target);
  if (!keys || !subs || !subs.length) return json({ sent: 0, why: 'off' });
  // the same once a minute as mentions, so asking and cancelling over and over can't ring someone's phone. The line it keeps stays as it was
  const stamp = new Date().toISOString(), since = new Date(Date.now() - GAP).toISOString();
  const { data: last } = await admin.from('mention_pushes').select('line, sent_at').eq('sender', me).eq('target', target).maybeSingle();
  if (last && new Date(last.sent_at).getTime() > Date.now() - GAP) return json({ sent: 0, why: 'soon' });
  const { data: got, error } = last
    ? await admin.from('mention_pushes').update({ sent_at: stamp }).eq('sender', me).eq('target', target).lte('sent_at', since).select('sender')
    : await admin.from('mention_pushes').insert({ sender: me, target, line: 0, sent_at: stamp }).select('sender');
  if (error || !got || !got.length) return json({ sent: 0, why: 'soon' });
  const payload = JSON.stringify(yes
    ? { k: 'duel', t: `${name} accepts thy challenge`, b: 'To arms! Thy duel is ready.', f: name, g: d.game }
    : { k: 'duel', t: `${name} takes up thy gauntlet`, b: 'Say yes and the duel begins.', f: name });
  const options = {
    TTL: 24 * 3600, urgency: 'high',
    vapidDetails: { subject: Deno.env.get('PUSH_CONTACT') || 'mailto:duel@motley52.com', publicKey: keys.pub, privateKey: keys.priv },
  };
  let ok = 0;
  await Promise.all(subs.map(async (s: { endpoint: string; p256dh: string; auth: string }) => {
    if (!PUSH_HOST.test(s.endpoint)) return;
    try {
      const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
      const res = await fetch(r.endpoint, { method: r.method, headers: r.headers, body: r.body });
      if (res.ok) ok++;
      else if (res.status === 404 || res.status === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint);
      else console.error('push refused', res.status, (await res.text()).slice(0, 300));
    } catch (e) { console.error('push failed', String(e)); }
  }));
  return json({ sent: ok ? 1 : 0 });
}
