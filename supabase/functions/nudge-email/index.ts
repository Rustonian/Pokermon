// Emails the other player in a saved game to say it is their turn (a "nudge").
// Called from the Nudge button (account.js, nudge).
//
// Rules: only a player in the game can nudge, only while the game is waiting on the other player,
// once per turn (table nudges, section 11 of schema.sql), and never to a player who has switched
// emails off in their profile (profiles.emails).
// Expected outcomes all answer 200 with { sent, why } so the game can say what happened.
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

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return json({ sent: false, why: 'setup' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const auth = req.headers.get('Authorization') || '';
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: who } = await asUser.auth.getUser();
  if (!who || !who.user) return json({ error: 'sign in first' }, 401);
  const me = who.user.id;

  let game = '';
  try { game = String((await req.json()).game || ''); } catch (_e) { /* no body */ }
  if (!/^[0-9a-f-]{36}$/i.test(game)) return json({ error: 'which game?' }, 400);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: row } = await admin.from('games')
    .select('id, host, guest, host_name, guest_name, status, waiting_on, turn_no, gid:state->meta->>gid').eq('id', game).maybeSingle();
  if (!row || (row.host !== me && row.guest !== me) || !row.guest) return json({ error: 'not your game' }, 403);
  const seat = row.host === me ? 0 : 1;
  if (row.status !== 'active' || row.waiting_on !== 1 - seat) return json({ sent: false, why: 'moved' });
  const target = seat ? row.host : row.guest;
  const myName = seat ? row.guest_name : row.host_name;

  const { data: prof } = await admin.from('profiles').select('emails').eq('id', target).maybeSingle();
  if (!prof || prof.emails === false) return json({ sent: false, why: 'off' });

  const { data: them } = await admin.auth.admin.getUserById(target);
  const to = them && them.user && them.user.email;
  if (!to) return json({ sent: false, why: 'off' });

  // one per turn: the primary key turns a second nudge into a duplicate
  const nudge = { gid: String(row.gid || row.id), turn_no: row.turn_no || 0, target, sender: me, game: row.id };
  const { error: dup } = await admin.from('nudges').insert(nudge);
  if (dup) return json({ sent: false, why: dup.code === '23505' ? 'already' : 'error' });

  const site = Deno.env.get('SITE_URL') || 'https://motley52.com/';
  const link = site + '?game=' + row.id;
  const html = `<div style="font-family:Georgia,serif;max-width:480px;margin:0 auto;padding:24px;text-align:center;color:#1b1b1b">
<div style="font-size:40px">&#9203;</div>
<h1 style="font-size:24px;margin:12px 0">${esc(myName)} awaits thy move</h1>
<p style="font-size:17px;line-height:1.5;margin:0 0 20px">The duel standeth still, and 'tis thy turn.<br>Tarry not.</p>
<p><a href="${link}" style="display:inline-block;background:#f2c94c;color:#1b1300;font-weight:bold;text-decoration:none;padding:13px 26px;border-radius:12px;font-family:Arial,sans-serif">Take thy turn</a></p>
<p style="font-size:12px;color:#999;font-family:Arial,sans-serif;margin-top:22px">${esc(myName)} can nudge you once per turn. To stop these emails, open your profile in Motley52 and switch Emails off.</p></div>`;
  const text = `${myName} awaits thy move. The duel standeth still, and 'tis thy turn.\n\nTake thy turn: ${link}\n\nTo stop these emails, open your profile in Motley52 and switch Emails off.`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'Idempotency-Key': `nudge-${nudge.gid}-${nudge.turn_no}-${target}` },
    body: JSON.stringify({ from: Deno.env.get('CHALLENGE_FROM') || 'Motley52 <duel@motley52.com>', to: [to], subject: `${myName} awaits thy move`, html, text }),
  });
  if (!res.ok) {   // not sent: give the nudge back so it can be tried again
    await admin.from('nudges').delete().eq('gid', nudge.gid).eq('turn_no', nudge.turn_no).eq('target', target);
    return json({ sent: false, why: 'error', status: res.status });
  }
  return json({ sent: true });
});
