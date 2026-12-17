// Who the ten Tavern Regulars are (section 19 of schema.sql). Edit a line here and redeploy tavern-keeper.
// name:    their username (3 to 16 letters, digits, _ or single spaces). Only used when the Regular is first made.
// hours:   when they tend to drop in, in Central time, as [from, to) hour pairs (to past 24 wraps past midnight).
// stay:    how long a visit lasts, in minutes [least, most].
// skill:   0 to 1. How often they pass up the computer's best play. 0.05 is sharp, 0.35 is a pushover.
// crest:   shape, pattern, two field colors, center, center color (crest.js lists the choices).
// lore:    one line shown on their profile, under "Tavern Regular".
// Since Dec 16 the Regulars don't talk or drink, so their lines and their usual are gone (they are in git before build 286).
export type Persona = {
  key: string; name: string; hours: [number, number][]; stay: [number, number]; skill: number;
  crest: { s: string; p: string; a: string; b: string; c: string; k: string }; lore: string;
};

export const PERSONAS: Persona[] = [
  { key: 'flagon', name: 'SirFlagon', hours: [[17, 24], [12, 14]], stay: [20, 45], skill: 0.12,
    crest: { s: 'shield', p: 'quarters', a: 'crimson', b: 'gold', c: 'sword', k: 'black' },
    lore: 'Knighted for bravery. Nobody remembers the battle, least of all him.' },
  { key: 'mags', name: 'OldMags', hours: [[6, 11], [15, 19]], stay: [15, 35], skill: 0.06,
    crest: { s: 'round', p: 'split', a: 'purple', b: 'bone', c: 'star', k: 'silver' },
    lore: 'Has sat on the same stool since before the tavern had a roof.' },
  { key: 'turnip', name: 'Turnip_Knight', hours: [[14, 22]], stay: [10, 30], skill: 0.3,
    crest: { s: 'kite', p: 'chevron', a: 'forest', b: 'orange', c: 'acorn', k: 'bone' },
    lore: 'Knighted by a farmer. It is not a real title. Do not tell him.' },
  { key: 'thimble', name: 'ThimbleWitch', hours: [[20, 27]], stay: [20, 50], skill: 0.08,
    crest: { s: 'diamond', p: 'stripes', a: 'black', b: 'purple', c: 'flame', k: 'gold' },
    lore: 'Brews the Poison Apple Ale herself. Will not say what is in it.' },
  { key: 'hops', name: 'BrotherHops', hours: [[11, 15], [18, 22]], stay: [15, 40], skill: 0.15,
    crest: { s: 'seal', p: 'plain', a: 'bone', b: 'teal', c: 'heart', k: 'black' },
    lore: 'A monk who took a vow of silence, then took it back.' },
  { key: 'goblin', name: 'goblinbreath', hours: [[21, 29]], stay: [15, 40], skill: 0.25,
    crest: { s: 'point', p: 'checkers', a: 'forest', b: 'black', c: 'skull', k: 'bone' },
    lore: 'Banned from three taverns. This one is the fourth.' },
  { key: 'pumpernickel', name: 'LadyPumpernickel', hours: [[9, 13], [16, 20]], stay: [15, 35], skill: 0.1,
    crest: { s: 'banner', p: 'argyle', a: 'royal', b: 'silver', c: 'crown', k: 'gold' },
    lore: 'Owns half the bakeries in the shire and a third of its grudges.' },
  { key: 'mudfoot', name: 'Mudfoot', hours: [[5, 9], [12, 17]], stay: [10, 25], skill: 0.2,
    crest: { s: 'hex', p: 'diagonal', a: 'orange', b: 'black', c: 'horseshoe', k: 'bone' },
    lore: 'Walked here from the swamp. Will walk back. Wipe your boots.' },
  { key: 'bard', name: 'BardOfBadLuck', hours: [[13, 19], [22, 26]], stay: [15, 40], skill: 0.35,
    crest: { s: 'shield', p: 'stripes', a: 'teal', b: 'gold', c: 'feather', k: 'black' },
    lore: 'Writes ballads about his losses. He has many ballads.' },
  { key: 'wat', name: 'Wobbly_Wat', hours: [[16, 25]], stay: [20, 50], skill: 0.28,
    crest: { s: 'round', p: 'diagonal', a: 'gold', b: 'crimson', c: 'swords', k: 'black' },
    lore: 'Steady hands, wobbly legs. Nobody has seen him stand up.' },
];
