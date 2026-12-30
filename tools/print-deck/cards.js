// Works out what is printed on every card of the box, from the game's own data.js. node tools/print-deck/cards.js > cards.json
const D = require('../../data.js'), E = require('../../engine.js');
// What the printed cards say. The game's own wording leans on the app to do things for you; on paper a card has to say who does it, to whom,
// where a card goes and when it ends. Every line was checked against engine.js (Dec 30). A Player, attack or Activity card with text and no line
// here stops the build, so a new or changed card can't slip through; if data.js changes one of these, GAME below stops it too.
const NOT2 = "Can't be used two turns in a row", TURNLY = "at the start of its owner's turns";
const LURE = 'First, you may swap an opposing Bench Player into the Arena. This attack then hits that Player';
const CURSE = "The target's next attack does 20 less, whenever that is", ANY = 'Can hit any opposing Player, Arena or Bench', STUCK = "The target can't retreat on its owner's next turn";
const BURN = `Burns the target (orange cube): 10 damage ${TURNLY}, until it goes to the Bench`, INFECT = `Infects the target (green cube): 10 damage ${TURNLY}, until it is healed`;
const TEXT = {
  'witch:Curse Words': CURSE, 'reptilian:Zeitgeist Hypnosis': CURSE,
  'wizard:Fireball': BURN, 'dragon:Fire Breath': BURN, 'volcanic_rock:Magma Burn': BURN,
  'wizard:Black Magic Beam': 'If it does any damage, Dark Wizard heals 20',
  'twin_poppies:Lullaby': `Puts the target to sleep. ${TURNLY[0].toUpperCase() + TURNLY.slice(1)}, flip a coin: heads, it wakes up. Tails, it can't attack that turn`,
  'twin_poppies:Twin Bite': 'Does 30 to the opposing Arena Player and 30 to one opposing Bench Player you choose',
  'pixie:Pixie Dust': 'Heal 20 on each of your Bench Players (not on Pixie)',
  'ghost:Haunt': ANY, 'elf:Moonlit Arrow': ANY, 'cyclops:Boulder Toss': ANY,
  'ghost:Possession': "Choose 1 of the opposing Arena Player's attacks. It can't be used until that Player leaves the Arena. Works once a game on each Player",
  'siren:Siren Song': LURE, 'frogzilla:Sticky Tongue': LURE, 'kraken:Tentacles': LURE,
  'elf:Elven Song': 'Heal 30 on your Player with the most damage, Arena or Bench. If tied, you choose',
  'gypsy:Tarot Reading': 'Draw 1 playing card', 'gypsy:Twist of Fate': 'Flip 2 coins: 40 damage for each heads',
  'barbarian:Berserk': 'Barbarian takes 20 too',
  'poison_oak:Rash': `Poisons the target (purple cube): 20 damage ${TURNLY}, until it goes to the Bench`,
  'snapping_turtle:Shell Up': "On your opponent's next turn, an attack aimed at Giant Turtle does 30 less to it",
  'snapping_turtle:Triple Snap': 'Flip 3 coins: 30 damage for each heads',
  'volcanic_rock:Eruption': 'Also does 10 to every Bench Player on both sides. Then discard 1 card attached to Volcano, and it takes 30',
  'orc:Warpath': 'Does 10 more for each of your own Players that is knocked out',
  'minotaur:Labyrinth': STUCK, 'hunchback:Bell Toll': STUCK,
  'minotaur:Bull Rush': "Minotaur can't attack at all on your next turn",
  'frogzilla:City Stomp': `Also does 20 to each opposing Bench Player. ${NOT2}`,
  'demi_god:Hammer Punch': 'Discard 1 or more of the cards attached to him. Does 40, plus 20 for each card you discard',
  'pirate_gang:Plunder': `First, take the highest card attached to the opposing Arena Player and attach it to Pirate Gang. Afterward, Pirate Gang takes 20. ${NOT2}`,
  'pirate_gang:Cannonball': 'Does 10 more for each card attached to the target',
  'hunchback:Ambush': 'Flip a coin: heads, it does 20 more',
  'shapeshifter:Mimic': "Use one of the opposing Arena Player's attacks as Shapeshifter's own. You only need the pips for Mimic, but the copied attack's discards and other costs still count",
  'grendel:Night Raid': `First, take 1 card of your choice attached to an opposing Bench Player and attach it to Grendel. ${NOT2}`,
  'grendel:Rend': 'Then discard 2 cards attached to Grendel',
  'rogue:Smoke Bomb': 'Then you may swap Cloaked Stranger with one of your Bench Players for free',
  'rogue:Backstab': 'If the target already has damage on it, you may discard 1 card attached to Cloaked Stranger to do 30 more',
  'jester:Juggle': 'Does 10. Flip 3 coins: 10 more for each heads',
  'jester:Pie in the Face': "Flip a coin: heads, the target can't attack on its owner's next turn",
  'goblin:Pickpocket': `Take a random playing card from your opponent's hand and put it in your hand. ${NOT2}`,
  'street_rat:Bite': INFECT,
  'street_rat:The Plague': `Infects every opposing Player, Arena and Bench (2 green cubes each): 20 damage at the start of their owner's turns, until healed. Then Street Rat is knocked out`,
  'lightning_goddess:Static Field': 'Also does 10 to each opposing Bench Player',
  'lightning_goddess:Thunderbolt': 'Also does 10 to each of your own Bench Players. Then discard 1 card attached to Zeus',
  'white_wizard:White Light': 'Does 10 more for each heart attached to him. Then he heals 20',
  'zombie_barbarian:Undead Infection': `Does 10 more for each heart attached to Zombie. ${INFECT}`,
  'zombie_barbarian:Acid Vomit': 'Does 10 more for each heart attached to Zombie',
  'undead_barbarian:Reckless Rampage': 'Then discard 1 card attached to him, and he takes 40',
  'village_idiot:Stupid Question': "Flip a coin: heads, the target can't attack on its owner's next turn",
  'village_idiot:Faceplant': 'He takes 10 too',
  'good_king:Royal Feast': 'Heal 30 on each of your Players, Arena and Bench. Jolly King too',
  'stressed_mom:House Stew': `Heal 20 on each of your Players, Arena and Bench, plus 10 more on each for every heart attached to her. ${NOT2}`,
  'stressed_mom:Bar Brawl': 'Does 10 more for each heart attached to her. Also does 20 to each opposing Bench Player',
  'dragon:Backdraft': 'Takes two turns. The first use only charges it: no damage, and your turn ends. Use it again on a later turn to do 110. The charge is lost if he leaves the Arena',
  'kraken:Undertow': "If the target survives, it goes to its Bench and its owner picks another Player to step in. It can't come back to the Arena on its owner's next turn",
};
// [what it says, true when the power works from the Bench (it gets a tag, so you can spot it across the table)]
const ABIL = {
  witch: ['Once a turn, while she is on your Bench, swap her into the Arena for free. This is your retreat for the turn', true],
  pixie: ['The first time she would be knocked out, she stays with 10 HP left instead. Once a game'],
  demi_god: ['The first time he would be knocked out, he stays with 10 HP left instead. Once a game'],
  ghost: ["When an attack aimed at Ghost would do damage, flip a coin: heads, it does none. Its other effects still happen"],
  elf: ['While she is on your Bench, heal 10 on your Arena Player at the start of your turn', true],
  gypsy: ['When her attack knocks out the opposing Arena Player, you choose which of their Bench Players steps in'],
  poison_oak: ['Each time an attack does damage to Poison Oak, the attacker takes 10'],
  zombie_cat_herd: ['Every time they would be knocked out, flip a coin: heads, they stay with 10 HP left'],
  volcanic_rock: ['Every attack does 10 less to Volcano, Arena or Bench'],
  orc: ['While he is on your Bench, add 10 when your Arena Player\'s attack does damage', true],
  hunchback: ['While he is on your Bench, attacks do 10 less to each of your Bench Players, Hunchback too', true],
  grendel: ['The first time each opposing Player attacks him, its owner flips a coin: tails, the attack fails and that turn ends'],
  reptilian: ['Heals 10 at the start of your turn, Arena or Bench'],
  jester: ['When an attack knocks him out, the attacker takes 30'],
  street_rat: ['When an attack is aimed at Street Rat, flip a coin: heads, the whole attack misses'],
  white_wizard: ['While he is in your Arena, hearts you discard to heal are worth double, on any of your Players'],
  undead_barbarian: ['His attacks do 30 more to the Player named Barbarian'],
  village_idiot: ['While he is on your Bench, draw 1 playing card whenever another of your Players is knocked out', true],
  stressed_mom: ['While she is on your Bench, your retreats cost 1 card less', true],
};
const ACT = {
  potion: 'Heal all the damage on one of your Players, Arena or Bench. This cures infection too',
  teleport: 'Swap your Arena Player with one of your Bench Players. Discard nothing. This is your retreat for the turn',
  banish: 'Choose an opposing Bench Player. It swaps places with their Arena Player',
  chest: 'Draw 2 playing cards',
  glove: "Take a random playing card from your opponent's hand and put it in your hand. Can't be played on the first turn of the game",
  surge: 'Make 1 extra card play this turn: attach a playing card, or heal with a heart',
  dispel: 'Choose 1 card attached to any opposing Player, Arena or Bench. Discard it',
  rage: 'Your attack this turn does 20 more damage',
  crystal: 'Look at the top 3 cards of the draw pile. Put 1 in your hand and the other 2 back on top in the same order',
  soullink: 'Take any number of cards attached to your Players and attach them all to one of your Players',
  mirror: "Attacks do no damage to your Arena Player on your opponent's next turn. Their other effects still happen. Leave this card beside it until then",
  phoenix: 'Discard 2 hearts from your hand. Put one of your knocked-out Players on your Bench with 30 HP left',
  map: 'Search the draw pile for any 1 playing card and the Activity pile for any 1 Activity card. Put both in your hand, then shuffle both piles',
  loaded: "For this turn and your opponent's next, every coin flip goes your way: yours land heads, theirs land tails. Leave this card face up until it ends",
  grave: 'Take any 1 playing card from the discard pile and put it in your hand',
  trap: "Put this face down under your Arena Player. If an attack that does damage is aimed at it on your opponent's next turn, the attacker takes 30. Unused, discard it at the start of your turn",
};
// The game's wording these were written from. If data.js moves on, look at the card again, then: node tools/print-deck/cards.js --game
const GAME = '3e8e231435dd';
const gameHash = () => require('crypto').createHash('sha256').update(JSON.stringify([D.PLAYERS.filter(p => !p.event).map(p => [p.id, p.ability, p.attacks]), D.ACTIVITIES.map(a => [a.id, a.text])])).digest('hex').slice(0, 12);
if (process.argv.includes('--game')) { console.log(gameHash()); process.exit(); }
if (gameHash() !== GAME) throw new Error('data.js changed since the printed wording was written: check the cards, then set GAME to ' + gameHash());
const say = (t, own, what) => { if (own && !t) throw new Error('no printed wording for ' + what); if (t && !own) throw new Error('wording for text the game does not have: ' + what); return t || ''; };
const dmg = a => a.perDiscard ? a.dmg + '+' : a.perFoeEnergy || a.perHeart || a.effect === 'warpath' || a.boost ? a.dmg + '+' : a.flipBonus ? a.dmg + '-' + (a.dmg + a.flipBonus) : a.dmg ? '' + a.dmg : a.effect === 'triplesnap' ? (a.plus || 0) + '-' + E.snapMax(a) : a.effect === 'fate' ? '0-80' : a.effect === 'mimic' ? '?' : '';
const code = i => [...i].map(c => c.codePointAt(0).toString(16)).filter(c => c !== 'fe0f').join('-');
const out = { players: [], acts: [], play: [] };
const order = ['magic', 'brute', 'cunning', 'royal'];
for (const p of D.PLAYERS.filter(p => !p.event).sort((a, b) => order.indexOf(a.cls) - order.indexOf(b.cls))) {
  const c = D.CLASSES[p.cls], m = p.ability && p.ability.match(/^([^:]+): ?(.*)$/s);
  out.players.push({ id: p.id, name: p.name, cls: p.cls, clsName: c.name, suit: c.suit, beats: c.beats ? { name: D.CLASSES[c.beats].name, suit: D.CLASSES[c.beats].suit } : null, hp: p.hp, retreat: p.retreat,
    icons: p.id === 'twin_poppies' ? ['1f33a', '1f33a'] : [code(p.icon)], ability: m ? { name: m[1], text: say((ABIL[p.id] || [])[0], m[2], p.id), bench: !!ABIL[p.id][1] } : null,
    attacks: p.attacks.map(a => ({ name: a.name, dmg: dmg(a), total: a.total, min: a.min, text: say(TEXT[p.id + ':' + a.name], a.text, p.id + ':' + a.name) })) });
}
for (const a of D.ACTIVITIES) for (let i = 1; i <= a.copies; i++) out.acts.push({ id: a.id, n: i, name: a.name, icon: code(a.icon), text: say(ACT[a.id], a.text, a.id) });
for (const s of ['S', 'H', 'C', 'D']) for (const r of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) { const v = E.cardValue({ r, s }), h = s === 'H' ? E.healAmount({ r, s }) : null; out.play.push({ r, s, v, heal: h == null ? null : h === Infinity ? 'all' : h }); }
out.k = { cls: E.CLASS_BONUS, hand: E.HAND_LIMIT, poker: Object.fromEntries(['quads', 'sflush', 'trips', 'run', 'pair'].map(x => [x, E.pokerOf(x)])) };
if (out.players.length !== 36 || out.acts.length !== 28 || out.play.length !== 52) throw new Error('wrong count');
process.stdout.write(JSON.stringify(out, null, 1));
