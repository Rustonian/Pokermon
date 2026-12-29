// The whole way of one icon: the original in its colors, the change, a look at it, and both sizes put in the store (bucket mint-icons).
import { before, load, newName, small, type Load, type Look } from './pic.ts';
import { draw, look, type Seen } from './make.ts';
export type Keys = { openai: string; claude: string };
export type Made = { marks: string; file: string; seen: Seen | { error: string } } | { error: string };
// deno-lint-ignore no-explicit-any
type Db = any;
export async function makeIcon(db: Db, d: Look, note: string, keys: Keys, go: typeof fetch = fetch, get: Load = load): Promise<Made> {
  try {
    const was = await before(d, get);
    let r = await draw(was, note, keys.openai, go);
    if ('error' in r && r.wait) { await new Promise(f => setTimeout(f, 15000)); r = await draw(was, note, keys.openai, go); }
    if ('error' in r) return { error: r.error };
    const name = newName(), tiny = await small(r.pic, get), pic = r.pic;
    const put = async (file: string, body: Uint8Array) => { const x = await db.storage.from('mint-icons').upload(file, body, { contentType: 'image/webp', cacheControl: '31536000' }); if (x.error) throw new Error('The picture was not saved: ' + x.error.message); };
    const [seen] = await Promise.all([look(was, pic, note, keys.claude, go), put(name.file + '.webp', tiny), put(name.file + '-large.webp', pic)]);
    return { ...name, seen };
  } catch (e) { return { error: String((e as Error).message || e).slice(0, 250) }; }
}
