// Makes up a random card: the game deals icons and rolls the numbers, Claude picks one of the icons, names things and thinks up a small change to it.
// Then the same check as for a player's card reads it. A card that is flagged, or breaks a rule, is thrown away and another one is made.
import { claude } from '../_mint/make.ts';
import { readCard } from '../card-check/read.ts';
export const WRITES = 'claude-sonnet-5-6', READS = 'claude-haiku-5-5';
// deno-lint-ignore no-explicit-any
export type Any = any;

const ABOUT: Record<string, string> = {
  fantasy: 'Fantasy: magic, monsters, knights, curses, taverns, dragons, fairy tales. The change turns the icon into something from that world: a wizard hat, ram horns, a tiny crown, bat wings, a knight\'s shield.',
  scifi: 'Sci-fi: space, robots, aliens, lasers, gadgets, mutants, time travel. The change turns the icon into something from that world: antennas, a jetpack, a space helmet, a robot arm, a glowing third eye.',
  abstract: 'Abstract: moods, ideas, dreams, paradoxes, odd feelings, shapes with a personality. The change makes the icon strange or alive: sleepy eyes, a smile where there was none, a crack with stars in it, a spiral, melting edges, a tiny cloud over it.',
};
const MOODS = ['pompous', 'grumpy', 'cowardly', 'overly polite', 'dramatic', 'sneaky', 'sleepy', 'proud', 'clumsy', 'mysterious', 'hungry', 'noble', 'mischievous', 'gloomy', 'cheerful', 'ancient', 'vain', 'fierce', 'lovesick', 'stubborn', 'lucky', 'paranoid', 'heroic', 'lazy'];

export const RULES = `You make up characters for Motley52, a lighthearted card battle game that people from 13 up play with friends and family. The game has rolled the numbers and dealt you a few icons (3D emoji). Pick the icon that gives the funniest or cutest character, give it a small change, and name everything.

The change to the icon ("twist"): one or two things an artist adds to or changes on the icon, in under 100 letters, as an instruction, such as "add big curved ram horns" or "give it an eye patch and a tiny pirate hat". The icon must stay plainly the same object or animal. Never a new scene, background, second character, words, letters or numbers. It should be cute, clear at the size of a stamp, and fit the name.

Names: the character, its power if it has one, and its two attacks. 1 to 24 letters each. Only letters, numbers, spaces and ' ! ? . , -, starting with a letter. Funny, short and easy to say. The character's name should be one of a kind, with a wordplay or a title when it fits. Attack names fit both the character and what the attack does. The two attacks have different names.

Colors: 0 keeps a part as it is, and that is usually best. Or 1 red, 2 orange, 3 yellow, 4 green, 5 teal, 6 blue, 7 purple, 8 pink, 9 brown, 10 black, 11 gray, 12 white. Only the parts an icon says it has.

The card must be fine for everyone, on sight. Never: insults, anything sexual or flirty, double meanings, toilet words, religion, politics, nations or ethnic groups, body shaming, real people, characters, places or catchphrases from films, shows, books or games, brands, drugs, drunkenness, guns, suicide, self-harm, real-world violence. Fantasy fights, monsters, ghosts and curses are fine.`;

const shape = (d: Any, n: number) => ({ type: 'object', additionalProperties: false, required: ['icon', 'main_color', 'hair_color', 'accent_color', 'twist', 'name', ...(d.power ? ['power'] : []), 'attack1', 'attack2'], properties: {
  icon: { type: 'integer', enum: Array.from({ length: n }, (_, i) => i + 1), description: 'Which icon, by its number' },
  main_color: { type: 'integer', enum: Array.from({ length: 13 }, (_, i) => i) }, hair_color: { type: 'integer', enum: Array.from({ length: 13 }, (_, i) => i) }, accent_color: { type: 'integer', enum: Array.from({ length: 13 }, (_, i) => i) },
  twist: { type: 'string' }, name: { type: 'string' }, ...(d.power ? { power: { type: 'string', description: 'The name of its power' } } : {}), attack1: { type: 'string' }, attack2: { type: 'string' } } });

// MT: mint.js. Gives { draft, note } or { error }. wrong: what the database has against a draft (random_wrong), or null.
export async function writeCard(MT: Any, theme: string, key: string, old: string[], wrong: (d: Any) => Promise<string | null>, go: typeof fetch = fetch, tries = 5): Promise<{ draft: Any; note: string } | { error: string }> {
  let last = '';
  for (let t = 0; t < tries; t++) {
    const d = MT.roll(), icons = MT.dealIcons(theme, 7), has = (p: string) => ['main color', p.includes('h') && 'hair', p.includes('a') && 'accent'].filter(Boolean).join(', ');
    const does = (a: Any) => [a.dmg ? `${a.dmg} damage` : 'no damage of its own', a.effect && MT.EFFECTS[a.effect][2], a.drawback && MT.DRAWBACKS[a.drawback][2]].filter(Boolean).join('. ');
    const ask = `Theme. ${ABOUT[theme]}
Its nature: ${MOODS[Math.floor(Math.random() * MOODS.length)]}.

Icons:
${icons.map((x: Any, i: number) => `${i + 1}. ${x.i} (${x.w}) parts: ${has(x.p)}`).join('\n')}

HP ${d.hp} (60 is frail, 120 is a giant).
${d.power ? `Its power: ${MT.POWERS[d.power][2]}.` : 'It has no power.'}
Attack 1: ${does(d.attacks[0])}.
Attack 2: ${does(d.attacks[1])}.${old.length ? `\n\nTaken names. Don't use these or their jokes: ${old.join(', ')}.` : ''}`;
    const r = await claude<Any>({ key, model: WRITES, system: RULES, content: ask, schema: shape(d, icons.length) }, go);
    if ('error' in r) { last = r.error; if (/ 40[013]:/.test(last)) break; continue; } // a bad key or no credit won't get better
    const a = r.ok, pic = icons[a.icon - 1]; if (!pic) { last = 'It picked no icon.'; continue; }
    const fine = (s: string) => MT.tidy(String(s || '').replace(/[\u2018\u2019]/g, "'").replace(/\u2014|\u2013/g, '-'));
    Object.assign(d, { icon: MT.skinned(pic.i, MT.hasSkin(pic.i) && !a.main_color ? Math.floor(Math.random() * 6) : 0), tint: a.main_color, hair: a.hair_color, accent: a.accent_color, art: fine(a.twist), name: fine(a.name), powerName: d.power ? fine(a.power) : '' });
    d.attacks[0].name = fine(a.attack1); d.attacks[1].name = fine(a.attack2);
    const miss = !d.art || d.art.length > MT.ART ? ['look', 'The twist is missing or too long.'] : MT.missing(d); if (miss) { last = miss[1]; continue; }
    const draft = MT.pack(d), no = await wrong(draft); if (no) { last = no; if (/name/.test(no)) old = [...old, draft.name]; continue; }
    const seen = await readCard(draft, key, READS, go);
    if (seen.state !== 'clean' || !seen.icon) { last = seen.state === 'error' ? seen.note : `Flagged: ${draft.name}. ${seen.note}`; continue; }
    return { draft, note: draft.art };
  }
  return { error: last || 'Nothing came of it.' };
}
