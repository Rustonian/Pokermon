// The tavern keeper: plays the ten Tavern Regulars (section 19 of schema.sql, personas in regulars.ts).
//
// Called two ways:
//   { tick: true }  every minute by pg_cron, with the header x-keeper-key (the Vault secret keeper_key). A tick runs for
//                   about 50 seconds: Regulars come and go, order beers, greet newcomers, answer and take up
//                   gauntlets, throw their own, accept challenges, play their games one move at a time, and say
//                   their piece in the Tavern after every match (Dec 9: the only other time they talk there).
//   { game: id } or { duel: id }  by a signed-in player's device right after they move against a Regular or take up
//                   a Regular's gauntlet, so the Regular answers in seconds. Only duels and games run, for about 25s.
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
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
const MIN = 60000;
// a fixed number from 0 to 1 for a thing, so a delay picked for it stays the same from one run to the next
const fixed = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) % 10000) / 10000; };

const MAX_GAMES = 3;            // a Regular plays at most this many games at once
const MAX_HERE = 4;             // at most this many Regulars in the Tavern at once
const NEW_DAYS = 3;             // an account this many days old or less is a newcomer, welcomed on their first visit
const IDLE_FORFEIT = 48 * 60 * MIN; // a game left waiting on a player this long: the Regular bows out

const central = () => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' }).format(new Date());
const inHours = (p: Persona, h: number) => p.hours.some(([a, b]) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b));

type Reg = { id: string; key: string; name: string; p: Persona; here_until: string | null; next_visit: string | null; data: Any };
const here = (r: Reg, now: number) => !!r.here_until && Date.parse(r.here_until) > now;

// ---------- the Regulars' accounts: made on the first run, kept after ----------
async function ensureRegulars() {
  const { data: rows } = await admin.from('regulars').select('key');
  const have = new Set((rows || []).map((r: Any) => r.key));
  for (const p of PERSONAS) {
    if (have.has(p.key)) continue;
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
  const { data } = await admin.from('regulars').select('id, key, here_until, next_visit, data, profiles!inner(username)');
  const byKey = new Map(PERSONAS.map(p => [p.key, p]));
  return (data || []).filter((r: Any) => byKey.has(r.key)).map((r: Any) => ({ id: r.id, key: r.key, name: r.profiles.username, p: byKey.get(r.key)!, here_until: r.here_until, next_visit: r.next_visit, data: r.data || {} }));
}
async function saveReg(r: Reg, patch: Any) {
  Object.assign(r, patch);
  await admin.from('regulars').update(patch).eq('id', r.id);
}
// act as a Regular through regular_do (schema section 19): the same functions a player's device calls
async function doAs(r: Reg, what: string, args: Any = {}) {
  const { data, error } = await admin.rpc('regular_do', { p_bot: r.id, p_what: what, p_args: args });
  if (error) throw new Error(error.message);
  return data;
}

// ---------- talking ----------
// A line from a pool: lines needing a card or a name we don't have are left out, and about half the time one with
// the other player's name is picked (so they're named only sometimes).
function line(pool: string[], v: { opp?: string; card?: string }, nameChance = 0.5) {
  const ok = pool.filter(l => (!l.includes('{card}') || v.card) && (!l.includes('{opp}') || v.opp));
  if (!ok.length) return '';
  const named = Math.random() < nameChance, pref = ok.filter(l => l.includes('{opp}') === named);
  return pick(pref.length ? pref : ok).replaceAll('{opp}', v.opp || '').replaceAll('{card}', v.card || '');
}
// the Regular's data as saved right now (a poke and the minute tick can run side by side)
async function fresh(r: Reg) { const { data } = await admin.from('regulars').select('data').eq('id', r.id).maybeSingle(); if (data) r.data = data.data || {}; }
async function sayText(r: Reg, text: string) {
  if (!text) return;
  try { await doAs(r, 'say', { text }); } catch (e) { console.error('say', (e as Error).message); }
}

// ---------- after a match (Dec 9) ----------
// Every finished game between a Regular and a player gets the good game line in the game's chat and, a moment
// later, the Regular's word on it in the Tavern: boasting, sulking, a dig. Whoever made the last move. Each deal is
// done once (game id plus its deal id, since a rematch keeps the game id), remembered in the Regular's data.
// Returns how many finished games are still waiting for their line (so a poke stays around for them).
async function aftermath(regs: Reg[], only?: string) {
  const byId = new Map(regs.map(r => [r.id, r])), list = [...byId.keys()].join(','), now = Date.now();
  let q = admin.from('games').select('id, host, guest, host_name, guest_name, state, updated_at, tourney').eq('status', 'over')
    .gt('updated_at', new Date(now - 20 * MIN).toISOString()).or(`host.in.(${list}),guest.in.(${list})`);
  if (only) q = q.eq('id', only);
  const { data } = await q;
  let waiting = 0;
  for (const g of (data || []) as Any[]) {
    const seat = byId.has(g.host) ? 0 : 1, r = byId.get(seat ? g.guest : g.host), oppId = seat ? g.host : g.guest;
    const st = g.state;
    if (!r || !oppId || byId.has(oppId) || g.tourney || !st || st.phase !== 'over' || st.winner == null) continue;
    const key = g.id + ':' + ((st.meta && st.meta.gid) || '');
    if ((r.data.after || []).includes(key)) continue;
    if (now - Date.parse(g.updated_at) < (4 + fixed(key) * 8) * 1000) { waiting++; continue; }
    await fresh(r);
    if ((r.data.after || []).includes(key)) continue;
    await saveReg(r, { data: { ...r.data, after: [...(r.data.after || []), key].slice(-60) } }); // first, so it is said once
    const won = st.winner === seat, W = st.players[st.winner];
    try { await doAs(r, 'game_say', { game: g.id, text: pick(won ? r.p.win : r.p.lose) }); } catch { /* fine */ }
    const standing = [W.arena, ...W.bench].filter(Boolean).length, a = r.p.after;
    const top = W.arena || W.bench[0], c = top && W.chars[top];
    let card = '';
    try { if (c) { const d = E.def(c); card = d.short || d.name || ''; } } catch { /* no card then */ }
    const quit = !!st.forfeit;
    const pool = quit && won ? a.quit
      : won ? (standing >= 3 ? a.winBig.concat(a.winBig, a.win) : standing === 1 ? a.winClose.concat(a.winClose, a.win) : a.win)
      : (standing >= 3 ? a.loseBig.concat(a.loseBig, a.lose) : standing === 1 ? a.loseClose.concat(a.loseClose, a.lose) : a.lose);
    await sleep(rand(2500, 6000));
    await sayText(r, line(pool, { opp: seat ? g.host_name : g.guest_name, card: quit ? '' : card }));
  }
  return waiting;
}

// ---------- welcoming newcomers (Dec 9) ----------
// A player whose account is a few days old, seen in the Tavern or saying something there for the first time, gets a
// welcome from one Regular (one in the room if there is one), and sometimes a second Regular chimes in.
async function welcomes(regs: Reg[], seen: string[]) {
  const now = Date.now(), ids = new Set(regs.map(r => r.id));
  const welcomed = new Set(regs.flatMap(r => r.data.welcomed || []));
  const { data: said } = await admin.from('tavern').select('user_id').eq('kind', 'say').gt('created_at', new Date(now - 10 * MIN).toISOString());
  const who = [...new Set([...seen, ...(said || []).map((x: Any) => x.user_id as string)])].filter(id => id && !ids.has(id) && !welcomed.has(id));
  if (!who.length) return;
  const { data: newbies } = await admin.from('profiles').select('id, username, created_at').in('id', who).gt('created_at', new Date(now - NEW_DAYS * 24 * 60 * MIN).toISOString());
  const h = central();
  for (const p of (newbies || []) as Any[]) {
    let room = regs.filter(r => here(r, now)).sort(() => Math.random() - 0.5);
    let first = room[0];
    if (!first) { first = regs.filter(r => inHours(r.p, h)).sort(() => Math.random() - 0.5)[0] || pick(regs); await arrive(first, now); room = [first]; }
    await fresh(first);
    await saveReg(first, { data: { ...first.data, welcomed: [...(first.data.welcomed || []), p.id].slice(-150) } });
    await sayText(first, line(first.p.welcome, { opp: p.username }));
    const second = room.find(r => r !== first);
    if (second && Math.random() < 0.6 * second.p.chat + 0.15) { await sleep(rand(4000, 9000)); await sayText(second, line(second.p.welcome, {}, 0)); }
  }
}

// ---------- who is around ----------
async function humansSeen(ids: Set<string>, mins: number) {
  const { data } = await admin.from('tavern_seen').select('user_id, at').gt('at', new Date(Date.now() - mins * MIN).toISOString());
  return (data || []).filter((x: Any) => !ids.has(x.user_id)).map((x: Any) => x.user_id as string);
}
async function activeGames(ids: string[]) {
  const list = ids.join(',');
  const { data } = await admin.from('games').select('id, host, guest, ver, state, status, waiting_on, updated_at, created_at, teams, deck, chal, host_name, guest_name, tourney')
    .or(`host.in.(${list}),guest.in.(${list})`).in('status', ['active', 'challenge']);
  return (data || []) as Any[];
}
const gamesOf = (games: Any[], id: string) => games.filter(g => g.status === 'active' && (g.host === id || g.guest === id));
const busyWith = (games: Any[], a: string, b: string) => games.some(g => (g.host === a && g.guest === b) || (g.host === b && g.guest === a));

// ---------- coming and going, beers, welcomes (once a tick) ----------
async function social(regs: Reg[], games: Any[]) {
  const now = Date.now(), h = central(), ids = new Set(regs.map(r => r.id));
  const seen = await humansSeen(ids, 3);
  // leaving: a Regular whose visit is up goes, unless they are mid-game with someone in the Tavern
  for (const r of regs) {
    if (!r.here_until || here(r, now) || r.data.away) continue;
    const playing = gamesOf(games, r.id).some(g => seen.includes(g.host === r.id ? g.guest : g.host));
    if (playing) { await saveReg(r, { here_until: new Date(now + 5 * MIN).toISOString() }); continue; }
    await saveReg(r, { next_visit: new Date(now + rand(20, 120) * MIN).toISOString(), data: { ...r.data, away: true } });
  }
  // arriving: on their own hours, a few at a time, and never an empty room while anyone keeps those hours
  const present = () => regs.filter(r => here(r, now));
  const free = regs.filter(r => !here(r, now) && inHours(r.p, h) && (!r.next_visit || Date.parse(r.next_visit) <= now));
  for (const r of free.sort(() => Math.random() - 0.5)) {
    const n = present().length;
    if (n >= MAX_HERE) break;
    const chance = n === 0 ? 1 : seen.length && n < 2 ? 0.2 : 1 / 25;
    if (Math.random() >= chance) continue;
    await arrive(r, now);
  }
  // beers: a Regular with nothing in hand orders their usual now and then; once in a while one buys a player a round
  const { data: beers } = await admin.from('beers').select('holder, bought_by, created_at').gt('created_at', new Date(now - 24 * 60 * MIN).toISOString());
  const holding = (id: string) => (beers || []).some((b: Any) => b.holder === id && Date.parse(b.created_at) > now - 30 * MIN);
  for (const r of present()) {
    if (!holding(r.id) && Math.random() < 0.1) { try { await doAs(r, 'beer', { beer: r.p.beer }); } catch (e) { console.error('beer', (e as Error).message); } }
  }
  const treated = (id: string) => (beers || []).some((b: Any) => b.holder === id && ids.has(b.bought_by));
  const thirsty = seen.filter(id => !holding(id) && !treated(id));
  if (thirsty.length && present().length && Math.random() < 0.15) {
    const r = pick(present()), who = pick(thirsty);
    try { await doAs(r, 'beer', { for: who, beer: pick(['stout', 'red', 'ipa', 'elven', 'poison', 'house']) }); } catch (e) { console.error('round', (e as Error).message); }
  }
  // newcomers: a welcome (the Regulars otherwise talk in the Tavern only after a match)
  try { await welcomes(regs, seen); } catch (e) { console.error('welcome', (e as Error).message); }
  // throwing down a gauntlet: when a player is in the Tavern and nothing is open
  if (seen.length && Math.random() < 0.25) {
    const { data: open } = await admin.from('duels').select('id, host, created_at').is('game', null).gt('created_at', new Date(now - 15 * MIN).toISOString());
    const recent = regs.some(r => r.data.thrown_at && now - Date.parse(r.data.thrown_at) < 8 * MIN);
    if (!(open || []).length && !recent) {
      const r = present().filter(x => gamesOf(games, x.id).length < MAX_GAMES && !seen.every(s => busyWith(games, x.id, s)))[0];
      if (r) {
        try { await doAs(r, 'throw', { teams: 'random' }); await saveReg(r, { data: { ...r.data, thrown_at: new Date(now).toISOString() } }); }
        catch (e) { console.error('throw', (e as Error).message); }
      }
    }
  }
}
async function arrive(r: Reg, now: number) {
  await saveReg(r, { here_until: new Date(now + rand(r.p.stay[0], r.p.stay[1]) * MIN).toISOString(), data: { ...r.data, away: false } });
}

// ---------- gauntlets and challenges (checked every few seconds) ----------
async function duels(regs: Reg[], games: Any[], only?: number) {
  const now = Date.now(), byId = new Map(regs.map(r => [r.id, r])), h = central();
  let q = admin.from('duels').select('*').is('game', null).gt('created_at', new Date(now - 15 * MIN).toISOString());
  if (only) q = q.eq('id', only);
  const { data } = await q;
  for (const d of (data || []) as Any[]) {
    const host = byId.get(d.host);
    if (host) {
      // someone took up a Regular's gauntlet: yes, after a few seconds' thought
      if (d.taker && !byId.has(d.taker)) {
        if (now - Date.parse(d.asked_at) < 3000 + fixed(d.id + d.taker) * 6000) continue;
        try { await doAs(host, 'answer', { id: d.id, yes: true }); } catch (e) { console.error('answer', (e as Error).message); }
      } else if (!d.taker && now - Date.parse(d.created_at) > 10 * MIN) {
        try { await doAs(host, 'withdraw', { id: d.id }); } catch (e) { console.error('withdraw', (e as Error).message); }
      }
      continue;
    }
    // a player's gauntlet nobody has taken up after a minute or two: a Regular takes it up
    const asked = d.taker && now - Date.parse(d.asked_at) < 60000;
    if (asked || now - Date.parse(d.created_at) < (30 + fixed(String(d.id)) * 120) * 1000) continue;
    if (d.taker && byId.has(d.taker)) continue;
    const ok = (r: Reg) => !(d.refused || []).includes(r.id) && !busyWith(games, r.id, d.host) && gamesOf(games, r.id).length < MAX_GAMES;
    let r = regs.filter(x => here(x, now) && ok(x))[0];
    if (!r) { r = regs.filter(x => inHours(x.p, h) && ok(x)).sort(() => Math.random() - 0.5)[0]; if (r) await arrive(r, now); }
    if (!r) continue;
    try { await doAs(r, 'ask', { id: d.id }); } catch (e) { console.error('ask', (e as Error).message); }
  }
  // friend requests sent to a Regular (section 20): accepted after a minute or two
  const ids = [...byId.keys()].join(',');
  const { data: asks } = await admin.from('friends').select('a, b, asked_by, created_at').eq('accepted', false).or(`a.in.(${ids}),b.in.(${ids})`);
  for (const f of (asks || []) as Any[]) {
    const bot = byId.get(f.a) && f.asked_by !== f.a ? f.a : byId.get(f.b) && f.asked_by !== f.b ? f.b : null;
    if (!bot || byId.has(f.asked_by)) continue;
    if (now - Date.parse(f.created_at) < (30 + fixed(f.a + f.b) * 120) * 1000) continue;
    const { error } = await admin.rpc('regular_friend_accept', { p_bot: bot, p_other: f.asked_by });
    if (error) console.error('friend', error.message);
  }
  // challenges sent to a Regular (from a profile or the Tavern): accepted after a little while
  for (const g of games) {
    if (g.status !== 'challenge' || !byId.has(g.guest)) continue;
    if (Date.parse(g.created_at) < now - 7 * 24 * 60 * MIN) continue;
    if (now - Date.parse(g.created_at) < (15 + fixed(g.id) * 90) * 1000) continue;
    try { await doAs(byId.get(g.guest)!, 'accept', { game: g.id }); g.status = 'active'; g.ver++; } catch (e) { console.error('accept', (e as Error).message); }
  }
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
      const st = E.newGame([g.host_name, g.guest_name], Math.random, { teams: g.teams, xmas: holiday(), space: g.deck === 'space', gift: false });
      st.meta = { gid: crypto.randomUUID(), uids: [g.host, g.guest], unranked: true, regular: true };
      if (g.chal) st.meta.chal = true;
      if (await save(g, st)) moved++;
      continue;
    }
    const st = E.migrate(structuredClone(g.state));
    if (!due(st, seat)) {
      if (st.phase !== 'over' && since > IDLE_FORFEIT && !E.apply(st, seat, { type: 'forfeit' })) {
        st.meta = { ...(st.meta || {}), unranked: true, regular: true };
        if (await save(g, st)) { moved++; try { await doAs(r, 'game_say', { game: g.id, text: 'The candle\'s burnt out. Another night, friend.' }); } catch { /* fine */ } }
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

async function run(budget: number, only?: { game?: string; duel?: number }) {
  const t0 = Date.now();
  if (!only) await ensureRegulars();
  const regs = await loadRegs();
  if (!regs.length) return { regs: 0 };
  const ids = regs.map(r => r.id);
  let games = await activeGames(ids);
  if (!only) { try { await social(regs, games); } catch (e) { console.error('social', (e as Error).message); } }
  let moves = 0, quiet = 0;
  while (Date.now() - t0 < budget) {
    try { await duels(regs, games, only && only.duel); } catch (e) { console.error('duels', (e as Error).message); }
    games = await activeGames(ids);
    let m = 0;
    try { m = await play(regs, games, only && only.game); } catch (e) { console.error('play', (e as Error).message); }
    moves += m;
    let after = 0;
    try { after = await aftermath(regs, only && only.game); } catch (e) { console.error('after', (e as Error).message); }
    quiet = m || after ? 0 : quiet + 1;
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
  // a poke from a player: they must be in that game, or have taken up that gauntlet, against a Regular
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
  if (body.duel) {
    const { data: d } = await admin.from('duels').select('host, taker').eq('id', body.duel).maybeSingle();
    if (!d || d.taker !== me) return json({ ok: false });
    return json(await run(15000, { duel: +body.duel }));
  }
  return json({ ok: false });
});
