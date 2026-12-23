// Emails the players in a daily tournament. Called every 10 minutes by the database (pg_cron job tourney-email).
//
// No sign-in is needed, on purpose: it takes no input. The database says who is due what (tourney_mail_due, section 27
// of schema.sql), each email is claimed in tourney_mails before it is sent, and one that Resend refuses is released to
// be tried again next time. So calling it from outside can do nothing but send what was going out anyway, once.
//
// Secrets (Supabase > Edge Functions > Secrets):
//   RESEND_API_KEY   a Resend API key that can send from motley52.com
//   CHALLENGE_FROM   optional, default "Motley52 <duel@motley52.com>"
//   SITE_URL         optional, default "https://motley52.com/"
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { mail, type Due } from './mail.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return json({ error: 'email is not set up' }, 503);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await admin.rpc('tourney_mail_due');
  if (error) return json({ error: error.message }, 500);

  let sent = 0, failed = 0;
  const began = Date.now();
  for (const d of (data || []) as Due[]) {
    if (Date.now() - began > 90e3) break;                      // a big tournament's morning: stop before the time limit, the next run sends the rest
    const id = { tourney: d.tourney, user_id: d.user_id, kind: d.kind, ref: d.ref };
    const { error: taken } = await admin.from('tourney_mails').insert(id);
    if (taken) continue;                                       // another run has it
    const { data: u } = await admin.auth.admin.getUserById(d.user_id);
    const to = u && u.user && u.user.email;
    if (!to) continue;                                         // no address: stays claimed, so it is not looked up again
    const m = mail(d, Deno.env.get('SITE_URL') || undefined);
    let ok = false;
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': ['tourney', d.tourney, d.user_id, d.kind, d.ref].join('-') },
        body: JSON.stringify({ from: Deno.env.get('CHALLENGE_FROM') || 'Motley52 <duel@motley52.com>', to: [to], subject: m.subject, html: m.html, text: m.text }),
      });
      ok = res.ok;
    } catch (_e) { /* not sent */ }
    if (ok) sent++; else { failed++; await admin.from('tourney_mails').delete().match(id); }
    await new Promise(r => setTimeout(r, 600));                // Resend takes two a second
  }
  return json({ sent, failed });
});
