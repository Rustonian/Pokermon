// The tavern keeper: plays the ten Tavern Regulars (section 19 of schema.sql, personas in regulars.ts).
//
// Since Dec 29 the Regulars are gone from the Tavern (Ruston): they take no gauntlets, challenges or friend requests and buy
// no drinks. All that is left here is finishing the games they were already in. A tick with no such game ends at once.
// (At poker tables that allow Regulars, the poker-table function plays them. That is separate.)
//
// Called two ways:
//   { tick: true }  every minute by pg_cron, with the header x-keeper-key (the Vault secret keeper_key). A tick runs for
//                   about 50 seconds while there is a game to play.
//   { game: id }  by a signed-in player's device right after they move against a Regular, so the Regular answers in
//                   seconds. Runs for about 25s.
//
// The Regulars play with the very same rules and computer player as the site: rules.ts brings in data.js, engine.js
// and ai.js from the GitHub commit that last changed them, baked in at deploy (`node tools/sync-keeper.js` writes it;
// the tests fail if it is out of date). If the live site's rules differ from the deployed ones (the site was updated but this function was not redeployed), the
// Regulars stop moving in games until it is redeployed, so an old copy can never spoil a game. Everything else
// carries on.
//
// The minute knock carries the Vault secret 'keeper_key' (made once in the SQL editor), which keeper_key_ok checks.
// No function secrets to set. Optional: SITE_URL
// (default https://motley52.com/). SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY come from Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { RULES_HASH } from './rules.ts';
import { PERSONAS, type Persona } from './regulars.ts';
import { E, holiday, patchOf, due, choose } from './play.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!, SKEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SITE = (Deno.env.get('SITE_URL') || 'https://motley52.com/').replace(/\/?$/, '/');
// deno-lint-ignore no-explicit-any
type Any = any;
const admin = createClient(URL_, SKEY, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-keeper-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const MIN = 60000;

const IDLE_FORFEIT = 48 * 60 * MIN; // a game left waiting on a player this long: the Regular bows out

type Reg = { id: string; key: string; name: string; p: Persona };

// ---------- the Regulars' accounts: made on the first run, kept after ----------
async function ensureRegulars() {
  const { data: rows } = await admin.from('regulars').select('key');
  if (!rows || rows.length) return; // only an empty database gets them (poker tables use these accounts too)
  for (const p of PERSONAS) {
    const email = `regular-${p.key}@motley52.com`;
    let uid: string | null = null;
    const made = await admin.auth.admin.createUser({ email, email_confirm: true, password: crypto.randomUUID() + 'Aa1!', user_metadata: { regular: true } });
    if (made.data && made.data.user) uid = made.data.user.id;
    else { // made on an earlier run that stopped halfway
      for (let page = 1; page <= 10 && !uid; page++) {
        const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        const u = data && data.users.find((x: Any) => x.email === email);
        if (u) uid = u.id;
        if (!data || data.users.length < 200) break;
      }
    }
    if (!uid) { console.error('could not make', p.key, made.error && made.error.message); continue; }
    const prof = await admin.from('profiles').upsert({ id: uid, username: p.name, crest: p.crest, emails: false });
    if (prof.error) { console.error('profile', p.key, prof.error.message); continue; }
    await admin.from('regulars').upsert({ id: uid, key: p.key, lore: p.lore, next_visit: new Date().toISOString() });
  }
}

async function loadRegs(): Promise<Reg[]> {
  const { data } = await admin.from('regulars').select('id, key, profiles!inner(username)');
  const byKey = new Map(PERSONAS.map(p => [p.key, p]));
  return (data || []).filter((r: Any) => byKey.has(r.key)).map((r: Any) => ({ id: r.id, key: r.key, name: r.profiles.username, p: byKey.get(r.key)! }));
}

// ---------- the games they are still in ----------
async function activeGames(ids: string[]) {
  const list = ids.join(',');
  const { data } = await admin.from('games').select('id, host, guest, ver, state, status, waiting_on, updated_at, created_at, teams, deck, chal, host_name, guest_name, tourney')
    .or(`host.in.(${list}),guest.in.(${list})`).eq('status', 'active');
  return (data || []) as Any[];
}

// ---------- the live site's rules must match the copies here before a Regular moves ----------
let rulesOk: { at: number; ok: boolean } | null = null;
async function rulesMatch() {
  if (rulesOk && Date.now() - rulesOk.at < 5 * MIN) return rulesOk.ok;
  let ok = true;
  try {
    const txt = await Promise.all(['data.js', 'engine.js', 'ai.js'].map(f => fetch(SITE + f + '?k=' + Date.now()).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.text(); })));
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt.join('\n/*--*/\n')));
    const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    ok = hex === RULES_HASH;
    if (!ok) console.error('rules differ from the live site: redeploy tavern-keeper (node tools/sync-keeper.js first)');
  } catch (e) { console.error('rules check', (e as Error).message); ok = rulesOk ? rulesOk.ok : true; } // site unreachable: keep the last answer
  rulesOk = { at: Date.now(), ok };
  return ok;
}

// ---------- playing ----------
async function save(g: Any, st: Any) {
  const patch = patchOf(st);
  const { data, error } = await admin.from('games').update({ ...patch, ver: g.ver + 1 }).eq('id', g.id).eq('ver', g.ver).select('ver');
  if (error || !data || !data.length) return false;
  g.ver++; g.state = st; g.status = patch.status; g.waiting_on = patch.waiting_on; g.updated_at = new Date().toISOString();
  ping(g.id, g.ver);
  return true;
}
// tell the player's open game that there is a newer save (it checks every few seconds anyway)
function ping(id: string, ver: number) {
  fetch(URL_ + '/realtime/v1/api/broadcast', { method: 'POST', headers: { apikey: SKEY, Authorization: 'Bearer ' + SKEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ topic: 'pkm-game-' + id, event: 'v', payload: { ver } }] }) }).catch(() => { });
}
const seenTurn = new Map<string, number>(); // the turn each game was on when a Regular last looked
// one move in each game that is waiting on a Regular. Returns how many moved.
async function play(regs: Reg[], games: Any[], only?: string) {
  const byId = new Map(regs.map(r => [r.id, r])), now = Date.now();
  let moved = 0;
  for (const g of games) {
    if (g.status !== 'active' || (only && g.id !== only) || g.tourney) continue;
    const seat = byId.has(g.host) ? 0 : 1, r = byId.get(seat ? g.guest : g.host);
    if (!r || !g.guest || byId.has(seat ? g.host : g.guest)) continue;
    const since = now - Date.parse(g.updated_at);
    // nobody has dealt yet (the player's device usually does it on opening): deal
    if (!g.state) {
      if (since < 12000) continue;
      let cards: Any[] = [], own: string[] = [];
      if (g.deck === 'motley') { // the Motley Deck: every minted card there is right now, and the players' own for Pick 3 and Pick 5 (section 54)
        const { data, error } = await admin.rpc('motley_cards'), o = await admin.rpc('motley_own', { p_users: [g.host, g.guest] });
        if (error || o.error) { console.error('motley cards', (error || o.error)!.message); continue; }
        cards = data || []; own = o.data || [];
      }
      const st = E.newGame([g.host_name, g.guest_name], Math.random, { teams: g.teams, xmas: holiday() && g.deck !== 'space' && g.deck !== 'motley', space: g.deck === 'space', summer: g.deck === 'space' && E.season() === 'summer', motley: g.deck === 'motley', cards, own, gift: false });
      st.meta = { gid: crypto.randomUUID(), uids: [g.host, g.guest], unranked: true, regular: true };
      if (g.chal) st.meta.chal = true;
      if (await save(g, st)) moved++;
      continue;
    }
    const st = E.migrate(structuredClone(g.state));
    if (!due(st, seat)) {
      if (st.phase !== 'over' && since > IDLE_FORFEIT && !E.apply(st, seat, { type: 'forfeit' })) {
        st.meta = { ...(st.meta || {}), unranked: true, regular: true };
        if (await save(g, st)) moved++;
      }
      continue;
    }
    // a person's pace: a moment to look at the board when the turn comes round, quicker after that
    const fresh = st.phase === 'play' && !st.pending.length && seenTurn.get(g.id) !== st.turnNo;
    if (since < (fresh ? rand(2500, 6000) : rand(1000, 2400))) continue;
    seenTurn.set(g.id, st.turnNo);
    if (!(await rulesMatch())) continue;
    E.syncClock(st, Date.now(), null);
    let err = E.apply(st, seat, choose(st, seat, r.p.skill));
    if (err) err = E.apply(st, seat, { type: 'endTurn' });
    if (err) err = E.apply(st, seat, { type: 'draw' });
    if (err) { console.error('stuck', g.id, err); continue; }
    st.meta = { ...(st.meta || {}), unranked: true, regular: true }; // never ranked, whoever dealt
    if (!(await save(g, st))) continue;
    moved++;
  }
  return moved;
}

async function run(budget: number, only?: { game?: string }) {
  const t0 = Date.now();
  if (!only) await ensureRegulars();
  const regs = await loadRegs();
  if (!regs.length) return { regs: 0 };
  const ids = regs.map(r => r.id);
  let games = await activeGames(ids);
  if (!games.length) return { regs: regs.length, moves: 0 }; // nothing left to finish
  let moves = 0, quiet = 0;
  while (Date.now() - t0 < budget) {
    games = await activeGames(ids);
    let m = 0;
    try { m = await play(regs, games, only && only.game); } catch (e) { console.error('play', (e as Error).message); }
    moves += m;
    quiet = m ? 0 : quiet + 1;
    if (only && quiet > 6) break; // a poke: nothing left to do here
    await sleep(m ? 400 : 1500);
  }
  return { regs: regs.length, moves };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let body: Any = {};
  try { body = await req.json(); } catch { /* empty */ }
  if (body.tick) { // the key is checked against the Vault secret 'keeper_key' (keeper_key_ok, section 19)
    const { data: ok } = await admin.rpc('keeper_key_ok', { p_key: req.headers.get('x-keeper-key') || '' });
    if (ok !== true) return json({ error: 'not the keeper' }, 401);
    return json(await run(50000));
  }
  // a poke from a player: they must be in that game, against a Regular
  const asUser = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
  const { data: who } = await asUser.auth.getUser();
  if (!who || !who.user) return json({ error: 'sign in first' }, 401);
  const me = who.user.id;
  if (body.game) {
    const { data: g } = await admin.from('games').select('host, guest').eq('id', body.game).maybeSingle();
    if (!g || (g.host !== me && g.guest !== me)) return json({ ok: false });
    const other = g.host === me ? g.guest : g.host;
    const { data: reg } = await admin.from('regulars').select('id').eq('id', other).maybeSingle();
    if (!reg) return json({ ok: false });
    return json(await run(25000, { game: String(body.game) }));
  }
  return json({ ok: false });
});
