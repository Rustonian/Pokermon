// Notices for player-hosted tournaments (section 36 of schema.sql): email and push. Called every 10 minutes by the
// database (pg_cron job tourney-notice), only when something is due.
//
// No sign-in is needed, on purpose: it takes no input. The database says who is due what (tourney_notice_due), each notice is
// claimed in tourney_notices before it goes out, and one that could go out by no channel at all is released to be tried again.
// Email goes to players with Emails on (profiles.emails); push to every device that switched notifications on (push_subs),
// for the kinds the database marks push. Uses the push keys turn-push made (push_keys).
//
// Secrets (Supabase > Edge Functions > Secrets): RESEND_API_KEY, optional CHALLENGE_FROM, SITE_URL, PUSH_CONTACT.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { mail, push, type Due } from './mail.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const PUSH_HOST = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com|mozaws\.net)\//;

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await admin.rpc('tourney_notice_due');
  if (error) return json({ error: error.message }, 500);
  const key = Deno.env.get('RESEND_API_KEY'), site = Deno.env.get('SITE_URL') || 'https://motley52.com/';
  const { data: keys } = await admin.from('push_keys').select('pub, priv').eq('id', 1).maybeSingle();

  let mailed = 0, pushed = 0, none = 0;
  for (const d of (data || []) as Due[]) {
    const id = { tourney: d.tourney, user_id: d.user_id, kind: d.kind, ref: d.ref };
    const { error: taken } = await admin.from('tourney_notices').insert(id);
    if (taken) continue;                                       // another run has it
    let went = false;
    if (d.email && key) {
      const { data: u } = await admin.auth.admin.getUserById(d.user_id);
      const to = u && u.user && u.user.email;
      if (to) {
        const m = mail(d, site);
        try {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': ['tnotice', d.tourney, d.user_id, d.kind, d.ref].join('-') },
            body: JSON.stringify({ from: Deno.env.get('CHALLENGE_FROM') || 'Motley52 <duel@motley52.com>', to: [to], subject: m.subject, html: m.html, text: m.text }),
          });
          if (res.ok) { went = true; mailed++; }
        } catch (_e) { /* not sent */ }
        await new Promise(r => setTimeout(r, 600));            // Resend takes two a second
      }
    }
    if (d.push && keys) {
      const { data: subs } = await admin.from('push_subs').select('endpoint, p256dh, auth').eq('user_id', d.user_id);
      const payload = JSON.stringify(push(d));
      const options = { TTL: d.kind === 'remind' ? 7200 : 43200, urgency: d.kind === 'remind' ? 'high' : 'normal',
        vapidDetails: { subject: Deno.env.get('PUSH_CONTACT') || 'mailto:duel@motley52.com', publicKey: keys.pub, privateKey: keys.priv } };
      for (const s of (subs || []) as { endpoint: string; p256dh: string; auth: string }[]) {
        if (!PUSH_HOST.test(s.endpoint)) continue;
        try {
          const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options);
          const res = await fetch(r.endpoint, { method: r.method, headers: r.headers, body: r.body });
          if (res.ok) { went = true; pushed++; }
          else if (res.status === 404 || res.status === 410) await admin.from('push_subs').delete().eq('endpoint', s.endpoint);
        } catch (e) { console.error('push failed', String(e)); }
      }
    }
    // nothing could reach them: keep the claim when they simply have no channel (emails off, no devices), so it is not
    // looked at again; release it when a channel exists but the send failed, to try again next time
    if (!went) {
      none++;
      const could = (d.email && !!key) || (d.push && !!keys);
      if (could) await admin.from('tourney_notices').delete().match(id);
    }
  }
  return json({ mailed, pushed, none });
});
