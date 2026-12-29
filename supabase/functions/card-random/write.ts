// Makes up a random card. The game rolls the numbers and deals a few corners of life or of the movies to look in. Claude has a dozen ideas for characters there,
// then, in a second question, picks the best one and finishes it: names, and a small change to its icon. What is on brand is in BRAND (Ruston, Dec 26 and 27).
// The other great ideas go into the idea bank (mint_ideas) for later cards, so most cards need only the second question (Ruston, Dec 28).
// Then the same check as for a player's card reads it. A card that is flagged, or breaks a rule, is thrown away and another one is made.
import { claude } from '../_mint/make.ts';
import { readCard } from '../card-check/read.ts';
export const WRITES = 'claude-sonnet-5-6', READS = 'claude-haiku-5-5';
// deno-lint-ignore no-explicit-any
export type Any = any;

const ABOUT: Record<string, string> = {
  everyday: 'Everyday: the stock characters of real life, and of the comedies, dramas, teen movies and reality shows about it. People, pets, cars and machines everybody has met or watched a hundred times. No magic, no space.',
  fantasy: 'Fantasy and horror: the stock characters of fairy tales, sword and sorcery, pirate stories, ghost stories and scary movies. It has to belong in one of those worlds. Never an ordinary animal in a costume.',
  scifi: 'Sci-fi: the stock characters of space adventures, alien movies, monster movies, robot uprisings, superhero stories and bad futures. It has to belong in one of those worlds.',
};
// the kinds of story whose stock characters to go through: a few are dealt for every card, so that cards keep differing
const CORNERS: Record<string, string[]> = {
  everyday: ['high school movies', 'the high school cafeteria', '80s teen movies', '90s sitcoms', 'family sitcoms', 'office comedies', 'romantic comedies', 'wedding comedies', 'reality TV villains', 'dating shows', 'cooking shows', 'court shows', 'talent shows', 'daytime soap operas', 'true crime shows', 'hospital dramas', 'buddy cop movies', 'heist movies', 'mob movies', 'spy movies', 'courtroom dramas', 'underdog sports movies', 'boxing movies', 'pro wrestling', 'road trip movies', 'summer camp movies', 'college comedies', 'small town dramas', 'westerns and rodeos', 'car chase movies', 'trucker movies', 'rock band movies', 'dance movies', 'holiday family movies', 'vacation gone wrong movies', 'babysitter movies', 'dog movies', 'action movie heroes and henchmen', 'late night infomercials', 'local news', 'internet people', 'the family at Thanksgiving', 'the regulars at a dive bar', 'the people at every gym', 'the neighbors on every street', 'the coworkers in every office', 'the teachers in every school', 'the kids on every playground', 'the cars everybody has ridden in', 'the pets everybody has had'],
  fantasy: ['slasher movies', 'haunted house movies', 'teenagers in a cabin', 'zombie movies', 'vampire movies', 'werewolf movies', 'gothic horror', 'creepy child movies', 'evil doll and cursed object movies', 'creature features', 'campfire ghost stories', 'exorcist movies without the religion', 'carnival horror', 'old black and white monster movies', 'witch stories', 'classic fairy tales', 'fairy tale villains', 'princess stories', 'dragon stories', 'knights of the round table stories', 'sword and sorcery', 'the party of adventurers at the inn', 'the dungeon and what lives in it', 'the tavern and its regulars', 'the evil overlord and his staff', 'the king\'s court and its schemers', 'pirate movies', 'sea monster stories', 'Greek myths', 'Norse myths', 'mummy movies', 'genie and lamp stories', 'outlaws of the forest', 'thieves guild stories', 'wizard school stories', 'the enchanted forest', 'the village with a secret', 'swamp and bog stories', 'mad doctor stories', 'ghost ship stories'],
  scifi: ['the crew of every spaceship', 'alien invasion movies', 'alien in the vents movies', 'body snatcher movies', 'robot uprising movies', 'lovable robot movies', 'android who wants to be human stories', 'evil computer movies', 'space operas', 'space smugglers and their ships', 'the galactic empire and its officers', 'rebels against the empire', 'bounty hunter stories', 'space marine movies', 'space westerns', 'giant monster movies', 'nuclear mutant movies', '50s flying saucer movies', 'mad scientist movies', 'the lab where it all went wrong', 'time travel movies', 'clone stories', 'superhero comics', 'supervillains and their henchmen', 'superhero sidekicks', 'cyberpunk movies', 'hacker movies', 'wasteland movies', 'survivors of the apocalypse', 'asteroid disaster movies', 'doomsday preppers', 'UFO believers and government agents', 'evil corporation movies', 'space prison movies', 'space miners and truckers', 'alien planets and their beasts', 'virtual reality movies', 'shrinking and growing ray movies', 'killer animal movies', 'secret government experiments'],
};

// what the card should be this time: left alone, the AI makes everybody somebody's dad
const KINDS: Record<string, string[]> = {
  everyday: ['a person, but nobody\'s parent or grandparent', 'a person, but nobody\'s parent or grandparent', 'a person who works somewhere', 'somebody in the family', 'an animal or a pest', 'a thing, a machine or a car', 'a thing, a machine or a car'],
  fantasy: ['a monster', 'a monster', 'a villain or an outlaw', 'somebody from the village, the castle or the tavern', 'a beast', 'a cursed or haunted thing', 'something dead that won\'t stay dead'],
  scifi: ['a robot or a machine', 'an alien or a mutant', 'one of a ship\'s crew', 'a villain or an outlaw', 'a survivor or a crackpot', 'a ship, a gadget or a disaster', 'a creature'],
};

export const BRAND = `You make up characters for Motley52, a card battle game friends and family play, 13 and up. Its deck is a motley crew: every character is a trope, the stock character everybody has seen a hundred times, played straight.

What a great one looks like: Goth Baddie. Old Dog. Weird Uncle. Bad Boss. Mini Van. Possessed Doll. Swamp Witch. Cursed Werewolf. Asteroid Miner. Village Idiot. Crime Boss. Street Rat. Feral Cats. Hacker Kid. Surfer Bro.
Why they work: ask ten people to draw it and you get ten times the same drawing, with the same outfit. Go hard on the cliche: the more worn out the trope, the better the card. The name is one to three plain words, the name people really use for that type. You picture one exact person or thing, you have a feeling about it (you dated her, you're related to him, you'd cross the street), and it is a little funny that this thing is in a fight at all. The name has attitude, but it never tells the joke.

What is wrong: Snorelock the Unhatched, Archmage Dozecap, Admiral Hissalot, Sneaky Gloop the Scoop, Pawnpous the Great. Puns, invented first names, titles, "the Something", cute nonsense, food or objects turned into people, two ideas glued together.
Also wrong: a clever or unusual take on a trope. The trope itself is the point.
Also too weak: a bare creature, job or thing (Unicorn, Vampire Count, Evil Queen, Royal Guard, Office Printer). A trope is somebody with a habit, a bad attitude or a problem: Broke Vampire, Drama Queen, Yelling Coach, Masked Wrestler, Expendable Crewman, or an adjective that was picked at random (Sleepy Pilot).

Fine for everyone, on sight. Never: slurs, sexual jokes, body shaming, religion, politics, nations or ethnic groups, disabilities, real people, characters or titles from films, shows, books, songs or games, brands, drugs, drunkenness, guns, suicide, self-harm, real crimes. Never use a trademarked word. A type from the movies is fine (Possessed Doll), somebody's own character is not.`;

const IDEAS = { type: 'object', additionalProperties: false, required: ['ideas'], properties: { ideas: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'icon'], properties: { name: { type: 'string' }, icon: { type: 'string', description: 'One icon from the list, exactly as it stands there' } } } } } };
const color = { type: 'integer', enum: Array.from({ length: 13 }, (_, i) => i) };
const shape = (d: Any, n: number, fresh: boolean) => ({ type: 'object', additionalProperties: false, required: [...(fresh ? ['keep'] : []), 'pick', 'gold', 'main_color', 'hair_color', 'accent_color', 'twist', ...(d.power ? ['power'] : []), 'attack1', 'attack2'], properties: {
  pick: { type: 'integer', enum: Array.from({ length: n }, (_, i) => i + 1), description: 'The number of the best idea' },
  gold: { type: 'integer', enum: [1, 2, 3, 4, 5], description: 'How big a trope it is, beside Goth Baddie and Weird Uncle. 5: everybody can see the outfit and hear the voice. 3: a real type, but no cliche. 1: off brand' },
  ...(fresh ? { keep: { type: 'array', items: { type: 'integer', enum: Array.from({ length: n }, (_, i) => i + 1) }, description: 'The numbers of up to 4 others that are every bit as big a trope, a full 5, for later cards. None close to your pick or to each other. Empty when none is' } } : {}),
  main_color: color, hair_color: color, accent_color: color, twist: { type: 'string' }, ...(d.power ? { power: { type: 'string', description: 'The name of its power' } } : {}), attack1: { type: 'string' }, attack2: { type: 'string' } } });

const some = <T>(l: T[], n: number) => { const a = l.slice(), out: T[] = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return out; };
const plain = (s: string) => s.replace(/\ufe0f|[\u{1F3FB}-\u{1F3FF}]/gu, '');

// The idea bank and the purse, when there are any. more: is there money for another try?
export type Bank = { take: (n: number) => Promise<{ name: string; icon: string }[]>; keep: (l: { name: string; icon: string }[]) => Promise<unknown>; off: (name: string) => Promise<unknown>; more: () => Promise<boolean> };
export const ENOUGH = 4; // fewer saved ideas than this and new ones are made

// MT: mint.js. Gives { draft, note } or { error }. wrong: what the database has against a draft (random_wrong), or null.
export async function writeCard(MT: Any, theme: string, key: string, old: string[], wrong: (d: Any) => Promise<string | null>, go: typeof fetch = fetch, bank: Bank | null = null, tries = 4): Promise<{ draft: Any; note: string; gold: number } | { error: string }> {
  let last = ''; const pool = new Map<string, Any>(MT.charIcons().filter((x: Any) => !MT.ICONS.Faces.includes(x)).map((x: Any) => [plain(x.i), x])), list = [...pool.keys()].join(' ');
  const bare = new Set(['Everyday folk', 'Hands and hearts'].flatMap(g => MT.ICONS[g]).filter((x: Any) => MT.hasSkin(x.i)).map((x: Any) => x.i));
  let best: { draft: Any; note: string; gold: number } | null = null;
  const stop = (e: string) => / 40[013]:/.test(e); // a bad key or no credit won't get better
  let stale = false; // the saved ideas gave nothing great: think of new ones
  for (let t = 0; t < tries; t++) {
    if (t && bank && !await bank.more()) { last = last || 'The money is used up.'; break; }
    const d = MT.roll(), kind = some(KINDS[theme], 1)[0], taken = new Set(old.map(n => n.toLowerCase()));
    const fine = (s: string) => MT.tidy(String(s || '').replace(/[\u2018\u2019]/g, "'").replace(/\u2014|\u2013/g, '-'));
    const fit = (l: { name: string; icon: string }[], any: boolean) => l.map(x => ({ name: fine(x.name), pic: pool.get(plain(String(x.icon || '').trim())) })).filter(x => x.pic && x.name && x.name.length <= 24 && !taken.has(x.name.toLowerCase()) && !/ the /i.test(x.name) && (any || /family|parent/.test(kind) && !/nobody/.test(kind) || !/\b(gran|dad|mom|nana)/i.test(x.name))).slice(0, 14);
    let ideas = bank && !stale ? fit(await bank.take(8), true) : [], fresh = false;
    if (ideas.length < ENOUGH) {
    fresh = true;
    const one = await claude<{ ideas: { name: string; icon: string }[] }>({ key, model: WRITES, schema: IDEAS, system: BRAND, content: `Theme. ${ABOUT[theme]}

Look around in: ${some(CORNERS[theme], 3).join('; ')}.

Every idea must be: ${kind}.

Go through the stock characters of those stories. Give 14, all different from each other: the ones that turn up in every single one of them, the obvious ones first. Names of 1 to 24 letters, only letters, numbers, spaces and ' ! ? . , -.

Each needs an icon from this list that shows it well once an artist adds one or two things to it (lips with fangs for Goth Baddie). The icon shows the character itself: a person gets a face or a person, an animal that animal, a thing that thing. Never an object that stands for its owner, such as an apple for a stepmother. Leave out an idea that has no fitting icon.
${list}${old.length ? `\n\nTaken: ${old.join(', ')}. Nothing close to these: a second cat lady or vampire has to be a different trope altogether.` : ''}` }, go);
    if ('error' in one) { last = one.error; if (stop(last)) break; continue; }
    ideas = fit(one.ok.ideas || [], false);
    }
    if (ideas.length < 3) { last = 'Too few ideas.'; continue; }
    const has = (p: string) => ['main', p.includes('h') && 'hair', p.includes('a') && 'accent'].filter(Boolean).join(', ');
    const does = (a: Any) => [a.dmg ? `${a.dmg} damage` : 'no damage of its own', a.effect && MT.EFFECTS[a.effect][2], a.drawback && MT.DRAWBACKS[a.drawback][2]].filter(Boolean).join('. ');
    const two = await claude<Any>({ key, model: WRITES, schema: shape(d, ideas.length, fresh), system: BRAND, content: `You are the editor with the taste. Pick the biggest trope of them, the one everybody at the table knows before they have read the attacks, and finish its card. Theme: ${theme}.

${ideas.map((x, i) => `${i + 1}. ${x.name} ${x.pic.i} (colors it can have: ${has(x.pic.p)})`).join('\n')}

${fresh || !old.length ? '' : `Already in the deck, so never pick one that is close to any of these: ${old.join(', ')}.\n\n`}The numbers are rolled already. HP ${d.hp} (60 is frail, 120 is a giant).
${d.power ? `Its power: ${MT.POWERS[d.power][2]}.` : 'It has no power.'}
Attack 1: ${does(d.attacks[0])}.
Attack 2: ${does(d.attacks[1])}.

Attack${d.power ? ' and power' : ''} names: 1 to 24 letters, plain words, the thing this trope always does or always says (Goth Baddie: Fatal Kiss, Boot Stomp. Village Idiot: Stupid Question, Faceplant. A detective one day from retirement: One Last Case). Common sayings are fine, never a famous line from one film, show or song. Different from each other, and they should fit what the attack does if they can. No puns.

twist: what an artist adds to or changes on the icon so it is this character, in under 100 letters, as an instruction. Take the one or two things this trope always wears or carries, the piece of costume that gives it away, such as "give the teeth vampire fangs" or "add a black eye patch and a scar". One or two small things. The icon stays plainly what it is: no new scene, background, second character, words or letters. Never put a face on something that has none. Never the look of one famous character somebody owns: an evil computer, but not with one red eye.

Colors: 0 keeps a part as it is, usually best. 1 red, 2 orange, 3 yellow, 4 green, 5 teal, 6 blue, 7 purple, 8 pink, 9 brown, 10 black, 11 gray, 12 white.` }, go);
    if ('error' in two) { last = two.error; if (stop(last)) break; continue; }
    const a = two.ok, it = ideas[a.pick - 1]; if (!it) { last = 'It picked nothing.'; continue; }
    if (bank && fresh && Array.isArray(a.keep)) { const l = ([...new Set(a.keep)] as number[]).filter(k => k !== a.pick && ideas[k - 1]).slice(0, 4).map(k => ({ name: ideas[k - 1].name, icon: plain(ideas[k - 1].pic.i) })); if (l.length) await bank.keep(l); }
    stale = !fresh; // a second try never goes back to the same few
    if (bare.has(it.pic.i)) a.main_color = 0; // on a bare face or hand the color would go on the skin: a purple grandma
    Object.assign(d, { icon: MT.skinned(it.pic.i, MT.hasSkin(it.pic.i) && !a.main_color ? Math.floor(Math.random() * 6) : 0), tint: a.main_color, hair: a.hair_color, accent: a.accent_color, art: fine(a.twist), name: it.name, powerName: d.power ? fine(a.power) : '' });
    d.attacks[0].name = fine(a.attack1); d.attacks[1].name = fine(a.attack2);
    const miss = !d.art || d.art.length > MT.ART ? ['look', 'The twist is missing or too long.'] : MT.missing(d); if (miss) { last = miss[1]; continue; }
    const draft = MT.pack(d), no = await wrong(draft); if (no) { last = no; if (/name/.test(no)) old = [...old, draft.name]; if (bank && /filter/.test(no)) await bank.off(draft.name); continue; }
    const seen = await readCard(draft, key, READS, go);
    if (seen.state !== 'clean' || !seen.icon) { last = seen.state === 'error' ? seen.note : `Flagged: ${draft.name}. ${seen.note}`; old = [...old, draft.name]; if (bank && seen.state === 'flag') await bank.off(draft.name); continue; }
    const card = { draft, note: draft.art, gold: Number(a.gold) || 3 };
    if (bank && !fresh && card.gold < 4) await bank.off(draft.name);
    if (card.gold >= 5 || t >= 1 && best) return best && best.gold > card.gold ? best : card; // a forgettable one gets one more try, and the better of the two wins
    if (!best || card.gold > best.gold) best = card;
  }
  return best || { error: last || 'Nothing came of it.' };
}

// The card as it goes into the Motley Deck: the class the deck is short of and the costs mint.js suggests, as the approval page has them before an
// admin touches anything. minted: the live minted cards. Null when the game would not take it: the card then waits for an admin.
export function deal(MT: Any, E: Any, draft: Any, marks: string | null, minted: Any[]) {
  const cls = MT.suggestClass(draft, MT.totals(minted)), def = MT.build(draft, { cls, costs: MT.suggestCosts(draft, cls), id: 'm1r1', pic: marks });
  return E.cleanCard(def) ? def : null;
}
