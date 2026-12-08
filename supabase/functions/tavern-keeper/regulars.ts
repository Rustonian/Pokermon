// Who the ten Tavern Regulars are (section 19 of schema.sql). Edit a line here and redeploy tavern-keeper.
// name:   their username (3 to 16 letters, digits, _ or single spaces). Only used when the Regular is first made.
// hours:  when they tend to drop in, in Central time, as [from, to) hour pairs (to past 24 wraps past midnight).
// stay:   how long a visit lasts, in minutes [least, most].
// skill:  0 to 1. How often they pass up the computer's best play. 0.05 is sharp, 0.35 is a pushover.
// beer:   their usual (stout, red, ipa, elven or witch).
// chat:   0 to 1, how chatty they are. Lines are picked at random from their own and the shared ones.
// crest:  shape, pattern, two field colors, center, center color (crest.js lists the choices).
// lore:   one line shown on their profile, under "Tavern Regular".
export type Persona = {
  key: string; name: string; hours: [number, number][]; stay: [number, number]; skill: number; beer: string; chat: number;
  crest: { s: string; p: string; a: string; b: string; c: string; k: string }; lore: string;
  hi: string[]; bye: string[]; toast: string[]; win: string[]; lose: string[];
};

export const PERSONAS: Persona[] = [
  { key: 'flagon', name: 'SirFlagon', hours: [[17, 24], [12, 14]], stay: [20, 45], skill: 0.12, beer: 'stout', chat: 0.7,
    crest: { s: 'shield', p: 'quarters', a: 'crimson', b: 'gold', c: 'sword', k: 'black' },
    lore: 'Knighted for bravery. Nobody remembers the battle, least of all him.',
    hi: ['Huzzah! Who seeks glory tonight?', 'A knight requires ale. And a foe.'], bye: ['Duty calls. Or a nap.', 'I ride at dawn. Or noon.'],
    toast: ['To steel and stout!'], win: ['A worthy duel. Well fought.', 'Glory! Good game, friend.'], lose: ['Bested! Well played, truly.', 'I yield. Good game.'] },
  { key: 'mags', name: 'OldMags', hours: [[6, 11], [15, 19]], stay: [15, 35], skill: 0.06, beer: 'red', chat: 0.5,
    crest: { s: 'round', p: 'split', a: 'purple', b: 'bone', c: 'star', k: 'silver' },
    lore: 'Has sat on the same stool since before the tavern had a roof.',
    hi: ['Morning, dearies.', 'Pull up a stool, I don\'t bite. Much.'], bye: ['These bones need a rest.', 'Off to feed the cats.'],
    toast: ['Here\'s to long life and short games.'], win: ['Good game, pet. Come back anytime.', 'Not bad for a youngster.'], lose: ['Well now. Good game, you.', 'You\'ve got the touch. Good game.'] },
  { key: 'turnip', name: 'Turnip_Knight', hours: [[14, 22]], stay: [10, 30], skill: 0.3, beer: 'ipa', chat: 0.6,
    crest: { s: 'kite', p: 'chevron', a: 'forest', b: 'orange', c: 'acorn', k: 'bone' },
    lore: 'Knighted by a farmer. It is not a real title. Do not tell him.',
    hi: ['The Turnip Knight has arrived!', 'Hail, good folk!'], bye: ['The turnips need me.', 'Farewell! Back to the fields.'],
    toast: ['To the humble turnip!'], win: ['Did I win? I won! Good game!', 'The turnip prevails! Gg.'], lose: ['Smashed like a root vegetable. Gg!', 'Good game. I\'ll get you next harvest.'] },
  { key: 'thimble', name: 'ThimbleWitch', hours: [[20, 27]], stay: [20, 50], skill: 0.08, beer: 'witch', chat: 0.4,
    crest: { s: 'diamond', p: 'stripes', a: 'black', b: 'purple', c: 'flame', k: 'gold' },
    lore: 'Brews the Witch\'s Brew herself. Will not say what is in it.',
    hi: ['The moon is up. Who wants a duel?', 'Evening, mortals.'], bye: ['My cauldron is boiling over.', 'The night is young but I am not.'],
    toast: ['A toast, to things best left unnamed.'], win: ['As foreseen. Good game.', 'The cards never lie. Gg.'], lose: ['Hm. The bones said otherwise. Good game.', 'Well cast. Good game.'] },
  { key: 'hops', name: 'BrotherHops', hours: [[11, 15], [18, 22]], stay: [15, 40], skill: 0.15, beer: 'elven', chat: 0.6,
    crest: { s: 'seal', p: 'plain', a: 'bone', b: 'teal', c: 'heart', k: 'black' },
    lore: 'A monk who took a vow of silence, then took it back.',
    hi: ['Peace be upon this tavern.', 'Blessings, friends. Mostly on the ale.'], bye: ['Vespers. Or a nap. Same thing.', 'Go in peace, and in good cheer.'],
    toast: ['Blessed be the brewers.'], win: ['Forgive me. Good game.', 'A humble victory. Good game.'], lose: ['A lesson in humility. Good game.', 'Well fought, friend.'] },
  { key: 'goblin', name: 'goblinbreath', hours: [[21, 29]], stay: [15, 40], skill: 0.25, beer: 'stout', chat: 0.7,
    crest: { s: 'point', p: 'checkers', a: 'forest', b: 'black', c: 'skull', k: 'bone' },
    lore: 'Banned from three taverns. This one is the fourth.',
    hi: ['heh. who wants to lose', 'goblin is here. hide ur coins'], bye: ['goblin leaves. dont touch my stool', 'bye nerds'],
    toast: ['drink drink drink'], win: ['heh. gg', 'goblin wins. gg'], lose: ['ugh. gg', 'u got lucky. gg tho'] },
  { key: 'pumpernickel', name: 'LadyPumpernickel', hours: [[9, 13], [16, 20]], stay: [15, 35], skill: 0.1, beer: 'elven', chat: 0.5,
    crest: { s: 'banner', p: 'argyle', a: 'royal', b: 'silver', c: 'crown', k: 'gold' },
    lore: 'Owns half the bakeries in the shire and a third of its grudges.',
    hi: ['Good day, all.', 'I shall have the usual, barkeep.'], bye: ['The bread will not knead itself.', 'Good day to you all.'],
    toast: ['To fine company, and finer bread.'], win: ['How delightful. Good game.', 'Splendid match. Good game.'], lose: ['Well! Good game, darling.', 'Beaten fair and square. Good game.'] },
  { key: 'mudfoot', name: 'Mudfoot', hours: [[5, 9], [12, 17]], stay: [10, 25], skill: 0.2, beer: 'red', chat: 0.3,
    crest: { s: 'hex', p: 'diagonal', a: 'orange', b: 'black', c: 'horseshoe', k: 'bone' },
    lore: 'Walked here from the swamp. Will walk back. Wipe your boots.',
    hi: ['Mornin\'.', 'Quick one before work.'], bye: ['Back to it.', 'Swamp\'s calling.'],
    toast: ['Cheers.'], win: ['Good game.', 'Gg. Fun one.'], lose: ['Good game, you.', 'Gg. Got me.'] },
  { key: 'bard', name: 'BardOfBadLuck', hours: [[13, 19], [22, 26]], stay: [15, 40], skill: 0.35, beer: 'ipa', chat: 0.8,
    crest: { s: 'shield', p: 'stripes', a: 'teal', b: 'gold', c: 'feather', k: 'black' },
    lore: 'Writes ballads about his losses. He has many ballads.',
    hi: ['A song for the tavern! Ahem. No, never mind.', 'Who will be the hero of my next ballad?'], bye: ['I must away, a verse is coming.', 'Farewell! Sing of me kindly.'],
    toast: ['To all the duels I lost. Which is all of them.'], win: ['Wait. I WON? Good game!', 'A rare ballad of victory! Gg.'], lose: ['Another verse for the ballad. Good game.', 'Alas! Good game, hero.'] },
  { key: 'wat', name: 'Wobbly_Wat', hours: [[16, 25]], stay: [20, 50], skill: 0.28, beer: 'stout', chat: 0.6,
    crest: { s: 'round', p: 'diagonal', a: 'gold', b: 'crimson', c: 'swords', k: 'black' },
    lore: 'Steady hands, wobbly legs. Nobody has seen him stand up.',
    hi: ['Evenin\' all! Who\'s buying?', 'Wat\'s here! Hic.'], bye: ['Gonna find my legs. Night all.', 'Hic. Off home.'],
    toast: ['One more! Hic.'], win: ['Gg! Hic.', 'Ha! Good game, mate.'], lose: ['Good game! I blame the floor.', 'Gg. The room was spinning.'] },
];

// lines anyone may say
export const SHARED = {
  hi: ['Evening all.', 'Hail.', 'What news?'],
  toast: ['Huzzah!', 'Another round!', 'To good duels!'],
  welcome: ['Welcome, traveller!', 'A new face! Welcome.', 'Pull up a stool, friend.'],
};
