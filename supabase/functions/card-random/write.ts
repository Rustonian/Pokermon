// Makes up a random card. The game rolls the numbers and deals a few corners of life or of the movies to look in. Claude has a dozen ideas for characters there,
// then, in a second question, picks the best one and finishes it: names, and a small change to its icon. What is on brand is in BRAND (Ruston, Dec 26 and 27).
// Then the same check as for a player's card reads it. A card that is flagged, or breaks a rule, is thrown away and another one is made.
import { claude } from '../_mint/make.ts';
import { readCard } from '../card-check/read.ts';
export const WRITES = 'claude-sonnet-5-6', READS = 'claude-haiku-5-5';
// deno-lint-ignore no-explicit-any
export type Any = any;

const ABOUT: Record<string, string> = {
  everyday: 'Everyday: the people, pets, machines and things everybody has met, put up with or grown up with. No magic, no space.',
  fantasy: 'Fantasy and horror: the monsters, villains, townsfolk and cursed things of fairy tales, taverns, legends and scary movies. It has to belong in that world: a monster, a villain, a haunted thing, somebody from the village or the castle. Never a modern person or an ordinary animal in a costume.',
  scifi: 'Sci-fi: the crews, robots, aliens, mutants, machines and disasters of space movies, monster movies and bad futures. It has to belong in that world, not in an ordinary house or office of today.',
};
// where to look for a character: a few are dealt for every card, so that cards keep differing
const CORNERS: Record<string, string[]> = {
  everyday: ['family reunions', 'high school', 'the office', 'the gym', 'the DMV', 'a dive bar', 'the neighborhood', 'a road trip', 'the mall', 'a wedding', 'reality TV', 'the internet', 'a trailer park', 'a diner at 3 am', 'the golf course', 'a yard sale', 'a small town', 'the beach', 'a rock concert', 'a kids birthday party', 'the 80s', 'the 90s', 'a gas station', 'dating', 'pets', 'junk in the garage', 'cars and trucks', 'the kitchen', 'summer camp', 'a cruise ship', 'the airport', 'college', 'a poker night', 'Texas', 'a bad apartment', 'the hospital', 'old technology', 'the backyard', 'bugs and pests', 'a talent show', 'the principal\'s office', 'a car dealership', 'the county fair', 'wrestling', 'the emo and goth kids', 'skaters and punks', 'grandparents', 'babysitting', 'the farm', 'a fast food job'],
  fantasy: ['haunted houses', 'slasher movies', 'vampires', 'witches', 'a swamp', 'a graveyard', 'the king\'s court', 'a dungeon', 'a cheap tavern', 'the dark forest', 'knights', 'cursed objects', 'fairy tale villains', 'mythical beasts', 'the underworld', 'sea monsters', 'pirates', 'a traveling carnival', 'thieves and assassins', 'ghosts', 'giants and trolls', 'a mad alchemist\'s cellar', 'a village with a secret', 'an army of the dead', 'wild animals gone wrong', 'black magic', 'gods and demigods', 'the plague years', 'a wizard school dropout', 'mountain monsters', 'creepy children', 'toys in the attic', 'old legends from the desert', 'a torture chamber', 'fortune tellers', 'a dragon\'s cave', 'werewolves', 'the blacksmith and the market', 'demons', 'a masked ball'],
  scifi: ['a mining colony', 'a space prison', 'alien invasions', 'killer robots', 'household robots', 'a secret lab', 'mutants', 'the wasteland after the end', 'a smugglers\' port', 'space marines', 'giant monsters', 'cyberpunk streets', 'artificial intelligence', 'time travel', 'clones', 'a ship lost in space', 'space pirates', 'alien animals', 'a desert planet', 'an ice planet', 'conspiracy theories', 'Area 51', 'a space casino', 'bounty hunters', 'evil corporations', 'superheroes and villains', 'parasites', 'a crashed ship', 'an android factory', 'space truckers', 'virtual reality', 'dying stars', 'the galactic empire', 'rebels', 'mad scientists', 'nuclear accidents', 'old space age technology', 'space tourists', 'drones and satellites', 'monsters under the ice'],
};

// what the card should be this time: left alone, the AI makes everybody somebody's dad
const KINDS: Record<string, string[]> = {
  everyday: ['a person, but nobody\'s parent or grandparent', 'a person, but nobody\'s parent or grandparent', 'a person who works somewhere', 'somebody in the family', 'an animal or a pest', 'a thing, a machine or a car', 'a thing, a machine or a car'],
  fantasy: ['a monster', 'a monster', 'a villain or an outlaw', 'somebody from the village, the castle or the tavern', 'a beast', 'a cursed or haunted thing', 'something dead that won\'t stay dead'],
  scifi: ['a robot or a machine', 'an alien or a mutant', 'one of a ship\'s crew', 'a villain or an outlaw', 'a survivor or a crackpot', 'a ship, a gadget or a disaster', 'a creature'],
};

export const BRAND = `You make up characters for Motley52, a card battle game friends and family play, 13 and up. Its deck is a motley crew: every character is a type everybody knows on sight, played straight.

What a great one looks like: Goth Baddie. Old Dog. Weird Uncle. Bad Boss. Mini Van. Possessed Doll. Swamp Witch. Cursed Werewolf. Asteroid Miner. Village Idiot. Crime Boss. Street Rat. Feral Cats. Hacker Kid. Surfer Bro.
Why they work: one to three plain words people really say. You picture one exact person or thing, you have a feeling about it (you dated her, you're related to him, you'd cross the street), and it is a little funny that this thing is in a fight at all. The name has attitude, but it never tells the joke.

What is wrong: Snorelock the Unhatched, Archmage Dozecap, Admiral Hissalot, Sneaky Gloop the Scoop, Pawnpous the Great. Puns, invented first names, titles, "the Something", cute nonsense, food or objects turned into people, two ideas glued together.
Also too weak: a bare job or a bare thing with no attitude (Royal Guard, Office Printer, Chef), or an adjective that was picked at random (Sleepy Pilot).

Fine for everyone, on sight. Never: slurs, sexual jokes, body shaming, religion, politics, nations or ethnic groups, disabilities, real people, characters or titles from films, shows, books, songs or games, brands, drugs, drunkenness, guns, suicide, self-harm, real crimes. Never use a trademarked word. A type from the movies is fine (Possessed Doll), somebody's own character is not.`;

const IDEAS = { type: 'object', additionalProperties: false, required: ['ideas'], properties: { ideas: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'icon'], properties: { name: { type: 'string' }, icon: { type: 'string', description: 'One icon from the list, exactly as it stands there' } } } } } };
const color = { type: 'integer', enum: Array.from({ length: 13 }, (_, i) => i) };
const shape = (d: Any, n: number) => ({ type: 'object', additionalProperties: false, required: ['pick', 'gold', 'main_color', 'hair_color', 'accent_color', 'twist', ...(d.power ? ['power'] : []), 'attack1', 'attack2'], properties: {
  pick: { type: 'integer', enum: Array.from({ length: n }, (_, i) => i + 1), description: 'The number of the best idea' },
  gold: { type: 'integer', enum: [1, 2, 3, 4, 5], description: 'How well it would sit beside Goth Baddie and Weird Uncle. 5: just as good. 3: fine but forgettable. 1: off brand' },
  main_color: color, hair_color: color, accent_color: color, twist: { type: 'string' }, ...(d.power ? { power: { type: 'string', description: 'The name of its power' } } : {}), attack1: { type: 'string' }, attack2: { type: 'string' } } });

const some = <T>(l: T[], n: number) => { const a = l.slice(), out: T[] = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return out; };
const plain = (s: string) => s.replace(/\ufe0f|[\u{1F3FB}-\u{1F3FF}]/gu, '');

// MT: mint.js. Gives { draft, note } or { error }. wrong: what the database has against a draft (random_wrong), or null.
export async function writeCard(MT: Any, theme: string, key: string, old: string[], wrong: (d: Any) => Promise<string | null>, go: typeof fetch = fetch, tries = 4): Promise<{ draft: Any; note: string; gold: number } | { error: string }> {
  let last = ''; const pool = new Map<string, Any>(MT.charIcons().map((x: Any) => [plain(x.i), x])), list = [...pool.keys()].join(' ');
  const bare = new Set(['Everyday folk', 'Hands and hearts'].flatMap(g => MT.ICONS[g]).filter((x: Any) => MT.hasSkin(x.i)).map((x: Any) => x.i));
  let best: { draft: Any; note: string; gold: number } | null = null;
  const stop = (e: string) => / 40[013]:/.test(e); // a bad key or no credit won't get better
  for (let t = 0; t < tries; t++) {
    const d = MT.roll(), kind = some(KINDS[theme], 1)[0], taken = new Set(old.map(n => n.toLowerCase()));
    const one = await claude<{ ideas: { name: string; icon: string }[] }>({ key, model: WRITES, schema: IDEAS, system: BRAND, content: `Theme. ${ABOUT[theme]}

Look around in: ${some(CORNERS[theme], 3).join('; ')}.

Every idea must be: ${kind}.

Give 14 ideas, all different from each other. Not the first ones anybody would think of, but every one instantly known. Names of 1 to 24 letters, only letters, numbers, spaces and ' ! ? . , -.

Each needs an icon from this list that shows it well once an artist adds one or two things to it (lips with fangs for Goth Baddie). The icon shows the character itself: a person gets a face or a person, an animal that animal, a thing that thing. Never an object that stands for its owner, such as an apple for a stepmother. A plain yellow smiley only when nothing else fits. Leave out an idea that has no fitting icon.
${list}${old.length ? `\n\nTaken: ${old.join(', ')}. Nothing close to these.` : ''}` }, go);
    if ('error' in one) { last = one.error; if (stop(last)) break; continue; }
    const fine = (s: string) => MT.tidy(String(s || '').replace(/[\u2018\u2019]/g, "'").replace(/\u2014|\u2013/g, '-'));
    const ideas = (one.ok.ideas || []).map(x => ({ name: fine(x.name), pic: pool.get(plain(String(x.icon || '').trim())) })).filter(x => x.pic && x.name && x.name.length <= 24 && !taken.has(x.name.toLowerCase()) && !/ the /i.test(x.name) && (/family|parent/.test(kind) && !/nobody/.test(kind) || !/\b(gran|dad|mom|nana)/i.test(x.name))).slice(0, 14);
    if (ideas.length < 3) { last = 'Too few ideas.'; continue; }
    const has = (p: string) => ['main', p.includes('h') && 'hair', p.includes('a') && 'accent'].filter(Boolean).join(', ');
    const does = (a: Any) => [a.dmg ? `${a.dmg} damage` : 'no damage of its own', a.effect && MT.EFFECTS[a.effect][2], a.drawback && MT.DRAWBACKS[a.drawback][2]].filter(Boolean).join('. ');
    const two = await claude<Any>({ key, model: WRITES, schema: shape(d, ideas.length), system: BRAND, content: `You are the editor with the taste. Pick the one idea that would get a laugh of recognition around the table, and finish its card. Theme: ${theme}.

${ideas.map((x, i) => `${i + 1}. ${x.name} ${x.pic.i} (colors it can have: ${has(x.pic.p)})`).join('\n')}

The numbers are rolled already. HP ${d.hp} (60 is frail, 120 is a giant).
${d.power ? `Its power: ${MT.POWERS[d.power][2]}.` : 'It has no power.'}
Attack 1: ${does(d.attacks[0])}.
Attack 2: ${does(d.attacks[1])}.

Attack${d.power ? ' and power' : ''} names: 1 to 24 letters, plain words, what this character would really do or say (Goth Baddie: Fatal Kiss, Boot Stomp. Village Idiot: Stupid Question, Faceplant). Different from each other, and they should fit what the attack does if they can. No puns.

twist: what an artist adds to or changes on the icon so it is this character, in under 100 letters, as an instruction, such as "give the teeth vampire fangs" or "add a black eye patch and a scar". One or two small things. The icon stays plainly what it is: no new scene, background, second character, words or letters. Never put a face on something that has none.

Colors: 0 keeps a part as it is, usually best. 1 red, 2 orange, 3 yellow, 4 green, 5 teal, 6 blue, 7 purple, 8 pink, 9 brown, 10 black, 11 gray, 12 white.` }, go);
    if ('error' in two) { last = two.error; if (stop(last)) break; continue; }
    const a = two.ok, it = ideas[a.pick - 1]; if (!it) { last = 'It picked nothing.'; continue; }
    if (bare.has(it.pic.i)) a.main_color = 0; // on a bare face or hand the color would go on the skin: a purple grandma
    Object.assign(d, { icon: MT.skinned(it.pic.i, MT.hasSkin(it.pic.i) && !a.main_color ? Math.floor(Math.random() * 6) : 0), tint: a.main_color, hair: a.hair_color, accent: a.accent_color, art: fine(a.twist), name: it.name, powerName: d.power ? fine(a.power) : '' });
    d.attacks[0].name = fine(a.attack1); d.attacks[1].name = fine(a.attack2);
    const miss = !d.art || d.art.length > MT.ART ? ['look', 'The twist is missing or too long.'] : MT.missing(d); if (miss) { last = miss[1]; continue; }
    const draft = MT.pack(d), no = await wrong(draft); if (no) { last = no; if (/name/.test(no)) old = [...old, draft.name]; continue; }
    const seen = await readCard(draft, key, READS, go);
    if (seen.state !== 'clean' || !seen.icon) { last = seen.state === 'error' ? seen.note : `Flagged: ${draft.name}. ${seen.note}`; old = [...old, draft.name]; continue; }
    const card = { draft, note: draft.art, gold: Number(a.gold) || 3 };
    if (card.gold >= 4 || t >= 1 && best) return best && best.gold > card.gold ? best : card; // a forgettable one gets one more try, and the better of the two wins
    if (!best || card.gold > best.gold) best = card;
  }
  return best || { error: last || 'Nothing came of it.' };
}
