// deno run supabase/functions/icon-test/test.ts        with stand-ins for both AIs
import { draw, judge } from './make.ts';
let n = 0, bad = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { bad++; console.log('FAILED: ' + m); } };
// deno-lint-ignore no-explicit-any
let sent: any; const says = (b: unknown, s = 200) => ((u: string, o: any) => { sent = { u, ...o }; return Promise.resolve(new Response(JSON.stringify(b), { status: s })); }) as unknown as typeof fetch;
const px = new Uint8Array(100000).fill(7), off = (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
let d = await draw(px, 'add horns', 'k', says({ data: [{ b64_json: 'QUJD' }], usage: { output_tokens: 1449 } }));
ok(d.ok && d.pic === 'QUJD' && d.tokens === 1449, 'a picture');
ok(sent.body.get('background') === 'transparent' && sent.body.get('output_format') === 'webp' && sent.body.getAll('image[]')[0].size === 100000 && sent.body.get('prompt').includes('<<<add horns>>>'), 'what OpenAI gets');
d = await draw(px, 'x', 'k', says({ error: { message: 'slow down', code: 'rate_limit_exceeded' } }, 429)); ok(!d.ok && d.wait, 'too fast');
d = await draw(px, 'x', 'k', says({ error: { message: 'no money', code: 'insufficient_quota' } }, 429)); ok(!d.ok && !d.wait && d.error.includes('no money'), 'no credit');
d = await draw(px, 'x', 'k', says({ data: [] })); ok(!d.ok, 'no picture');
d = await draw(px, 'x', 'k', off); ok(!d.ok && d.error.includes('offline'), 'offline');
const say = (o: unknown) => says({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(o) }] });
let v = await judge(px, 'QUJD', 'add horns', 'k', say({ done: true, style: false, clean: true, note: 'z'.repeat(900) }));
ok('done' in v && v.done && !v.style && v.note.length === 300, 'a verdict');
const c = JSON.parse(sent.body).messages[0].content; ok(c[1].source.data.length === 133336 && c[3].source.data === 'QUJD', 'both pictures sent');
v = await judge(px, 'QUJD', 'x', 'k', says({ stop_reason: 'refusal', content: [] })); ok('clean' in v && !v.clean, 'a refusal');
v = await judge(px, 'QUJD', 'x', 'k', says({ error: { message: 'bad key' } }, 401)); ok('error' in v && v.error.includes('bad key'), 'a bad key');
v = await judge(px, 'QUJD', 'x', 'k', off); ok('error' in v, 'offline');
console.log(bad ? `${bad} of ${n} FAILED` : `icon-test: ${n} checks, all good`); if (bad) Deno.exit(1);
