// Emails the challenged player when someone challenges them from the leaderboard.
// Called by the challenger's device right after the challenge is created (account.js, challengeEmail).
//
// Safe to call by anyone signed in: it only ever sends for a challenge the caller made themselves,
// only in the first 15 minutes after it was made, and Resend's Idempotency-Key means the same
// challenge is emailed once however many times this is called.
//
// Secrets (Supabase > Edge Functions > Secrets):
//   RESEND_API_KEY   a Resend API key that can send from motley52.com
//   CHALLENGE_FROM   optional, default "Motley52 <duel@motley52.com>"
//   SITE_URL         optional, default "https://motley52.com/"
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const MODES: Record<string, string> = { random: 'Classic', pick: 'Pick 5', pick3: 'Pick 3', wild: 'Hearts are wild' };

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return json({ error: 'email is not set up' }, 503);

  const url = Deno.env.get('SUPABASE_URL')!;
  const auth = req.headers.get('Authorization') || '';
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: who } = await asUser.auth.getUser();
  if (!who || !who.user) return json({ error: 'sign in first' }, 401);

  let game = '';
  try { game = String((await req.json()).game || ''); } catch (_e) { /* no body */ }
  if (!/^[0-9a-f-]{36}$/i.test(game)) return json({ error: 'which challenge?' }, 400);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: row } = await admin.from('games').select('id, host, guest, host_name, teams, status, created_at').eq('id', game).maybeSingle();
  if (!row || row.status !== 'challenge' || row.host !== who.user.id || !row.guest) return json({ error: 'not your open challenge' }, 403);
  if (Date.now() - new Date(row.created_at).getTime() > 15 * 60 * 1000) return json({ error: 'too late to email this challenge' }, 409);

  const { data: prof } = await admin.from('profiles').select('emails').eq('id', row.guest).maybeSingle();
  if (prof && prof.emails === false) return json({ sent: false, why: 'that player has emails switched off' });

  const { data: guest } = await admin.auth.admin.getUserById(row.guest);
  const to = guest && guest.user && guest.user.email;
  if (!to) return json({ sent: false, why: 'no email on that account' });

  const site = Deno.env.get('SITE_URL') || 'https://motley52.com/';
  const link = site + '?game=' + row.id;
  const name = row.host_name, mode = MODES[row.teams] || 'Classic';
  const line = `${name} hath challenged thee to a duel of Magic, Cunning and Brute. What say ye?`;
  const html = `<div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:24px;text-align:center;color:#1b1b1b">
<div style="font-size:40px">&#9876;&#65039;</div>
<h1 style="font-size:24px;margin:12px 0">${esc(name)} hath challenged thee</h1>
<p style="font-size:17px;line-height:1.5;margin:0 0 20px">to a duel of Magic, Cunning and Brute.<br>What say ye?</p>
<p><a href="${link}" style="display:inline-block;background:#f2c94c;color:#1b1300;font-weight:bold;text-decoration:none;padding:13px 26px;border-radius:12px;font-family:Arial,sans-serif">Answer the challenge</a></p>
<p style="font-size:13px;color:#666;font-family:Arial,sans-serif;margin-top:22px">Game mode: ${mode}. The challenge stays open for 7 days. Accept or decline from Your games on the home screen.</p>
<p style="font-size:12px;color:#999;font-family:Arial,sans-serif">You got this because you have a Motley52 account at motley52.com. To stop these emails, open your profile in the game and switch Emails off.</p></div>`;
  const text = `${line}\n\nAnswer the challenge: ${link}\n\nGame mode: ${mode}. The challenge stays open for 7 days.`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': 'challenge-' + row.id },
    body: JSON.stringify({ from: Deno.env.get('CHALLENGE_FROM') || 'Motley52 <duel@motley52.com>', to: [to], subject: `${name} hath challenged thee to a duel`, html, text }),
  });
  if (!res.ok) return json({ sent: false, why: 'the email service said ' + res.status }, 502);
  return json({ sent: true });
});
