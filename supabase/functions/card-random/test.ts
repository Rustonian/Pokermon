// deno run -A supabase/functions/card-random/test.ts <folder with the originals and the .wasm files>        with stand-ins for both AIs, the database and the store
import '../../../data.js'; import '../../../engine.js'; import '../../../mint-icons.js'; import '../../../mint.js';
import { type Any, deal, writeCard } from './write.ts';
import { makeIcon } from '../_mint/icon.ts';
import { codeOf, small } from '../_mint/pic.ts';
let n = 0, bad = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { bad++; console.log('FAILED: ' + m); } };
const MT = (globalThis as Any).MOTLEY_MINT, dir = Deno.args[0], get = (f: string) => Deno.readFile(`${dir}/${f}`);
const say = (o: unknown) => new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(o) }] }));
let k = 0, flags = 0, asked: Any = null, pics = 0, picks = 0;
const ai = (over: Any = {}) => (async (u: string, o: Any) => {
  if (u.includes('openai')) { pics++; if (over.broke) return new Response(JSON.stringify({ error: { message: 'You have no credits remaining.', code: 'x' } }), { status: 429 }); return new Response(JSON.stringify({ data: [{ b64_json: btoa(String.fromCharCode(...await get('1f981-mint.webp'))) }] })); }
  const b = JSON.parse(o.body), props = b.output_config.format.schema.properties;
  if (props.flag) return say({ flag: flags-- > 0, why: ['brand'], note: 'no', icon_ok: true });
  if (props.clean) return say({ done: true, clean: true, note: 'fine' });
  asked = b;
  if (props.ideas) { k++; return say({ ideas: [{ name: 'The One the Two', icon: '🦁' }, { name: 'Old One', icon: '🐺' }, { name: 'No Icon', icon: '☢' }, { name: 'Tired Dad', icon: '👴' }, { name: 'Bad Test ' + k, icon: '🫦' }, { name: 'Old Test ' + k, icon: '👵' }, { name: 'Mini Test ' + k, icon: '🚐' }] }); }
  picks = props.pick.enum.length;
  return say({ pick: 1 + k % 3, gold: over.gold ?? 5, main_color: k % 13, hair_color: 0, accent_color: 0, twist: 'add tiny horns', ...(props.power ? { power: 'It\u2019s \u2014 Alive' } : {}), attack1: 'Bonk', attack2: 'Big Bonk', ...over });
}) as Any;
for (const theme of Object.keys(MT.THEMES)) for (let i = 0; i < 60; i++) {
  const w = await writeCard(MT, theme, 'k', ['Old One'], () => Promise.resolve(null), ai()) as Any;
  ok(w.draft && MT.sound(w.draft) && !MT.missing(w.draft) && MT.price(MT.points(w.draft)) === MT.COIN && w.note === 'add tiny horns' && picks >= 3, 'a card: ' + JSON.stringify(w));
}
ok(JSON.stringify(asked).includes('Mini Test') && JSON.stringify(asked).includes('Goth Baddie') && !JSON.stringify(asked).includes('The One the Two'), 'what the AI is told');
k = 0; await writeCard(MT, 'everyday', 'k', [], () => Promise.resolve(null), ai({ gold: 2 })); ok(k === 2, 'a forgettable card gets one more try');
flags = 2; let w = await writeCard(MT, 'scifi', 'k', [], () => Promise.resolve(null), ai()) as Any; ok(w.draft && flags === -1, 'two flagged cards are thrown away');
flags = 99; w = await writeCard(MT, 'scifi', 'k', [], () => Promise.resolve(null), ai()) as Any; ok(w.error && w.error.startsWith('Flagged'), 'only flagged cards: none at all'); flags = 0;
w = await writeCard(MT, 'scifi', 'k', [], () => Promise.resolve(null), ai({ attack2: 'Bonk' })) as Any; ok(w.error, 'two attacks with one name');
let no = 0; w = await writeCard(MT, 'fantasy', 'k', [], () => Promise.resolve(no++ ? null : 'There is already a card with that name.'), ai()) as Any; ok(w.draft && no === 2, 'a taken name');
const store: Record<string, number> = {}, db = { storage: { from: (b: string) => ({ upload: (f: string, x: Uint8Array) => { store[b + '/' + f] = x.length; return Promise.resolve({ error: null }); } }) } };
const m = await makeIcon(db, { icon: '🦁', tint: 6 }, 'add horns', { openai: 'k', claude: 'k' }, ai(), get) as Any;
ok(Array.from(m.marks as string).length === 4 && Array.from(m.marks as string).every(c => c.codePointAt(0)! >= 0xE0130 && c.codePointAt(0)! <= 0xE01EF) && store[`mint-icons/${m.file}.webp`] > 2000 && store[`mint-icons/${m.file}.webp`] < 30000 && store[`mint-icons/${m.file}-large.webp`] > 10000 && m.seen.clean, 'a picture in both sizes');
ok((await makeIcon(db, { icon: '🦁' }, 'x', { openai: 'k', claude: 'k' }, ai({ broke: 1 }), get) as Any).error.includes('no credits'), 'no credit');
ok(codeOf('👩🏿‍🚀').file === '1f469-200d-1f680-mint-5', 'a skin tone');
if (Deno.args[1]) { let miss = 0; const have = new Set([...Deno.readDirSync(dir)].map(f => f.name)); for (const i of MT.iconList()) for (const t of MT.hasSkin(i) ? [0, 1, 2, 3, 4, 5] : [0]) { const c = codeOf(MT.skinned(i, t)); if (!have.has(c.file + '.webp') || !have.has(c.base + '-parts.webp')) { miss++; console.log('no original for', i, t); } } ok(!miss, 'an original for every icon'); }
await small(await get('1f981-mint.webp'), get);
{ const E = (globalThis as Any).POKERMON, minted: Any[] = [], mk = m.marks as string; // straight into the deck: classes stay even, the card is the one made up
  for (let i = 0; i < 200; i++) { const d = { ...MT.roll(), name: 'Card ' + i, icon: '🦁', powerName: 'Pow' }; d.attacks[0].name = 'A'; d.attacks[1].name = 'B'; const c = deal(MT, E, d, i % 2 ? mk : null, minted); ok(c && c.name === d.name && c.hp === d.hp && c.icon.endsWith(mk) === !!(i % 2) && c.attacks.every((a: Any) => a.total >= a.min), 'dealt ' + JSON.stringify(c)); if (c) minted.push(c); }
  const t = Object.values(MT.totals(minted)).map((x: Any) => x.n); ok(Math.max(...t) - Math.min(...t) <= 1, 'classes ' + t); }
console.log(bad ? `${bad} of ${n} FAILED` : `card-random: ${n} checks, all good`); if (bad) Deno.exit(1);
