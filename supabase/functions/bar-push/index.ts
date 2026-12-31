// New Year's Eve 2026: "There's an open tab at the Tavern", once to every player with notifications on (section 63 of schema.sql).
// Called each minute from 6 PM to 9 PM Central by the database (pg_cron job open-bar), only while someone is still due.
// No sign-in is needed, on purpose: it takes no input. The database says who is due (open_bar_due), and each player is claimed in
// open_bar_calls before anything goes out, so nobody gets it twice. A claim is released only when every device failed for now.
// It goes out as a 'mention', the kind every installed sw.js already knows how to open in the Tavern.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const PUSH_HOST = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com|mozaws\.net)\//;

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await admin.rpc('open_bar_due');
  if (error) return json({ error: error.message }, 500);
  const { data: keys } = await admin.from('push_keys').select('pub, priv').eq('id', 1).maybeSingle();
  if (!keys) return json({ sent: 0, why: 'no keys' });
  const payload = JSON.stringify({ k: 'mention', t: "There's an open tab at the Tavern! 🥂", b: "Every drink is on the house tonight. Come raise a glass to 2027!" });
  const options = { TTL: 4 * 3600, urgency: 'normal',
    vapidDetails: { subject: Deno.env.get('PUSH_CONTACT') || 'mailto:duel@motley52.com', publicKey: keys.pub, privateKey: keys.priv } };
  let sent = 0, failed = 0;
  await Promise.all(((data || []) as { user_id: string }[]).map(async ({ user_id }) => {
    const { error: taken } = await admin.from('open_bar_calls').insert({ user_id });
    if (taken) return;                                         // another run has them
    const { data: subs } = await admin.from('push_subs').select('endpoint, p256dh, auth').eq('user_id', user_id);
    let went = false, again = false;
    for (const s of (subs || []) as { endpoint: string; p256dh: string; auth: string }[]) {
      if (!PUSH_HOST.test(s.endpoint)) continue;
      try {
        const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
        const res = await fetch(r.endpoint, { method: r.method, headers: r.headers, body: r.body });
        if (res.ok) went = true;
        else if (res.status === 404 || res.status === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint);
        else { if (res.status === 429 || res.status >= 500) again = true; console.error('push refused', res.status, (await res.text()).slice(0, 300)); }
      } catch (e) { again = true; console.error('push failed', String(e)); }
    }
    if (went) sent++;
    else { failed++; if (again) await admin.from('open_bar_calls').delete().eq('user_id', user_id); }
  }));
  return json({ sent, failed });
});
