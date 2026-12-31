// The printed Sci-fi deck: 36 Players and 19 Activity cards, from the game's own data.js. node tools/print-deck/space.js > space.json
// Like cards.js: every line is written for paper and was checked against engine.js (Dec 30), and the build stops if a card has text with no line here,
// or if data.js moves on. No Effect cards come in the box, so every card says what it does and when it ends.
const D = require('../../data.js'), E = require('../../engine.js');
const NOT2 = "Can't be used two turns in a row", TURNLY = "at the start of its owner's turns";
const LURE = 'First, you may swap an opposing Bench Player into the Arena. This attack then hits that Player';
const CURSE = "The target's next attack does 20 less, whenever that is", ANY = 'Can hit any opposing Player, Arena or Bench', STUCK = "The target can't retreat on its owner's next turn";
const BURN = `Burns the target: 10 damage ${TURNLY}, until it goes to the Bench`, INFECT = `Infects the target: 10 damage ${TURNLY}, until it is healed`, POISON = `Poisons the target: 20 damage ${TURNLY}, until it goes to the Bench`;
const less = (n, who) => `On your opponent's next turn, an attack aimed at ${who} does ${n} less`;
const TEXT = {
  'ai_overlord:Firewall': less(20, 'AI Overlord'),
  'battle_mech:Stomp': 'Does 30 more to Kaiju', 'battle_mech:Missile Barrage': "Also does 10 to each opposing Bench Player. Battle Mech can't attack at all on your next turn",
  'nuclear_reactor:Radiation Leak': `Also does 10 to each opposing Bench Player. ${POISON}`,
  'nuclear_reactor:Meltdown': 'Also does 20 to every Bench Player on both sides. Nuclear Reactor takes 30',
  'singularity:Recursive Loop': 'Draw 1 playing card',
  'mutant_clones:Copy Paste': 'Does 20 to the opposing Arena Player and 20 to one opposing Bench Player you choose', 'mutant_clones:Pile On': 'Does 10 more for each Tech Player on your Bench',
  'cyborg:Hydraulic Grip': STUCK, 'cyborg:Arm Cannon': ANY,
  'liquid_metal:Blade Arm': 'Then you may swap Liquid Metal with one of your Bench Players for free',
  'liquid_metal:Copy Protocol': "Use one of the opposing Arena Player's attacks as Liquid Metal's own. You only need the pips for Copy Protocol, but the copied attack's discards and other costs still count",
  'loyal_droid:Patch Up': 'Heal 30 on your Player with the most damage, Arena or Bench. Heal 60 instead if Loyal Droid has 3 cards in a row attached', 'loyal_droid:Tow Cable': LURE,
  'kaiju:Tail Swipe': 'Also does 10 to each opposing Bench Player',
  'kaiju:Atomic Roar': 'Takes two turns. The first use only charges it: no damage, and your turn ends. Use it again on a later turn to do 120. The charge is lost if Kaiju leaves the Arena',
  'comet:Fiery Tail': BURN, 'comet:Extinction Event': 'Knocks out the target, whatever its HP, and Comet too. Also does 20 to every Bench Player on both sides. Only a dodge or an Invisibility Cloak saves the target',
  'mothership:Abduction Beam': `Take a random playing card from your opponent's hand and put it in your hand. ${NOT2}`, 'mothership:Invasion': 'Also does 20 to each opposing Bench Player',
  'the_brain:Mind Blast': CURSE, 'the_brain:Psychic Crush': 'Does 20 more for each J, Q or K attached to The Brain',
  'space_parasite:Latch On': INFECT, 'space_parasite:Burst Out': 'Does 30 more if the target is already infected',
  'black_hole:Gravity Well': LURE, 'black_hole:Event Horizon': 'Then discard the highest card attached to the target',
  'sand_worm:Sand Trap': STUCK, 'sand_worm:Swallow Whole': 'If it knocks out the target, Giant Sand Worm heals 40',
  'ancient_fungus:Spore Cloud': POISON, 'ancient_fungus:Psilocybin Slam': `Puts the target to sleep. ${TURNLY[0].toUpperCase() + TURNLY.slice(1)}, flip a coin: heads, it wakes up. Tails, it can't attack that turn`,
  'prophecy:Foresee': 'Heal 20 on each of your Bench Players (not on The Prophecy)', 'prophecy:Three Omens': "Flip 3 coins: 30 damage for each heads. With three of a kind attached, don't flip: it does 90",
  'space_cowboy:Long Shot': 'Does double damage with 3 cards in a row, all one suit, attached',
  'bounty_hunter:Tracking Dart': 'Marks the target. For the rest of the game, Bounty Hunter can attack that Player in the Arena or on the Bench', 'bounty_hunter:Collect': 'Does 30 more to a Player he has marked',
  'hacker_kid:Peek': "Look at your opponent's playing cards, then draw 1 playing card", 'hacker_kid:Ctrl+Z': "The last card attached to the target goes back to its owner's hand",
  'time_traveller:Fast Forward': 'Draw 1 playing card', 'time_traveller:Rewind': "Then heal one of your Players by the damage it took on your opponent's last turn. Heal double if Time Traveller has 3 cards in a row attached",
  'lab_rat:Gnaw': 'Then discard the lowest card attached to the target', 'lab_rat:Outbreak': `Infects every opposing Player, Arena and Bench: 10 damage ${TURNLY.replace("its owner's", "their owner's")}, until healed. Once a game`,
  'lone_survivor:Scavenged Blaster': ANY,
  'crime_boss:Protection Racket': 'Your opponent chooses: discard a playing card from their hand, or this does 20 more', 'crime_boss:Henchmen': 'Does 10 more for each Outlaw on your Bench',
  'space_pirates:Boarding Party': `First, take the highest card attached to the opposing Arena Player and attach it to Space Pirates. Afterward, Space Pirates take 20. ${NOT2}`,
  'space_pirates:Broadside': 'Does 10 more for each card attached to Space Pirates',
  'emperor:Tribute': 'Also does 10 to each opposing Bench Player. Then heal 10 on each of your Players', 'emperor:Death Sentence': 'Does 20 more for each J, Q or K attached to Emperor',
  'dark_lord:Choke Hold': `Does 20 more for each heart attached to him. ${STUCK}`, 'dark_lord:Crimson Blade': 'If it does any damage, Dark Lord heals 20. Then discard 1 card attached to him',
  'chosen_one:Deflect': less(30, 'Chosen One'), 'chosen_one:Leap of Faith': 'Chosen One takes 20 too',
  'wise_mentor:Ancient Wisdom': 'Heal 30 on your Player with the most damage, Arena or Bench. If tied, you choose', 'wise_mentor:Mind Trick': "Flip a coin: heads, the target can't attack on its owner's next turn",
  'rebel_princess:Blaster Shot': ANY, 'rebel_princess:Hold the Line': 'Does 30 more with 3 cards of one suit attached',
  'genius_mechanic:Overclock': 'Choose one of your Players. Its next attack does 30 more, whenever that is', 'genius_mechanic:Monkey Wrench': 'Then heal 20 on one of your Players. Heal 40 instead if Genius Mechanic has a pair attached',
  'rookie_cadet:Training': 'His attack on your next turn does 10 more', 'rookie_cadet:Lucky Shot': 'Flip a coin: heads, it does 60. Tails, nothing',
  'cantina_owner:House Special': `Heal 20 on each of your Players, Arena and Bench, plus 10 more on each for every heart attached to her. ${NOT2}`,
  'cantina_owner:Bar Fight': 'Does 10 more for each heart attached to her. Also does 20 to each opposing Bench Player',
};
const IMMUNE = "Can't be poisoned, infected, burned or put to sleep", TECH = "Does 20 more to Tech Players, and their attacks do 20 less to";
// [what it says, true when the power works from the Bench]
const ABIL = {
  kill_bot: ["Can't be infected. Its attacks do 20 more to a Player that already has damage on it"], nuclear_reactor: ["Can't be poisoned"],
  mutant_clones: ['The first time they would be knocked out, they heal all their damage instead. Once a game'],
  cyborg: ['Every attack does 10 less to Cyborg, Arena or Bench'],
  liquid_metal: ['After an attack aimed at Liquid Metal does damage to it, it heals 20 at the start of your next turn'],
  loyal_droid: ['While it is on your Bench, heal 10 on your Arena Player at the start of your turn', true],
  comet: ["Every attack does 10 less to Comet, Arena or Bench. It can't be burned"],
  mothership: ["While it is on your Bench, Little Green Men's attacks do 10 more, and attacks do 10 less to them", true],
  the_brain: ['When its attack knocks out the opposing Arena Player, you choose which of their Bench Players steps in'],
  space_parasite: ["While it is on your Bench, attacks can't hit it or spread damage to it", true],
  sand_worm: [IMMUNE], ancient_fungus: [IMMUNE],
  space_cowboy: ['His first attack of the game does 20 more'],
  bounty_hunter: ['When his attack knocks out Space Cowboy, draw an Activity card'],
  hacker_kid: [`${TECH} Hacker Kid`], genius_mechanic: [`${TECH} Genius Mechanic`],
  time_traveller: ['While he is on your Bench, attacks do 10 less to each of your Bench Players, Time Traveller too', true],
  lab_rat: ['When an attack is aimed at Lab Rat, flip a coin: heads, the whole attack misses'],
  lone_survivor: ['When she is your last Player standing, her attacks do 20 more, and attacks do 20 less to her'],
  little_green_men: ['When an attack aimed at them would do damage, flip a coin: heads, it does none and they go to your Bench for free. You pick who steps in'],
  crime_boss: ['Every time he goes from the Arena to the Bench, he takes 40'],
  dark_lord: ['His attacks do 30 more to Chosen One'],
  chosen_one: ['While The Prophecy is on your Bench, his attacks do 20 more, and attacks do 20 less to him'],
  wise_mentor: ["When he is knocked out, your Arena Player's attack does 30 more on your next turn"],
  rebel_princess: ["When one of your other Players is knocked out, her next attack does 30 more. This doesn't add up"],
  fuzzy_sidekick: ["Once a turn, move 1 attached card between Fuzzy Sidekick and another of your Players. It isn't your card play"],
  cantina_owner: ['While she is on your Bench, your retreats cost 1 card less', true],
};
const ACT = {
  potion: 'Heal all the damage on one of your Players, Arena or Bench. This cures infection too', teleport: 'Swap your Arena Player with one of your Bench Players. Discard nothing. This is your retreat for the turn',
  banish: 'Choose an opposing Bench Player. It swaps places with their Arena Player', chest: 'Draw 2 playing cards',
  glove: "Take a random playing card from your opponent's hand and put it in your hand. Can't be played on the first turn of the game", surge: 'Make 1 extra card play this turn: attach a playing card, or heal with a heart',
  dispel: 'Choose 1 card attached to any opposing Player, Arena or Bench. Discard it', rage: 'Your attack this turn does 20 more damage',
  crystal: 'Look at the top 3 cards of the draw pile. Put 1 in your hand and the other 2 back on top in the same order', soullink: 'Take any number of cards attached to your Players and attach them all to one of your Players',
  mirror: "Attacks do no damage to your Arena Player on your opponent's next turn. Their other effects still happen. Leave this card beside it until then", phoenix: 'Discard 2 hearts from your hand. Put one of your knocked-out Players on your Bench with 30 HP left',
  map: 'Search the draw pile for any 1 playing card and the Activity pile for any 1 Activity card. Put both in your hand, then shuffle both piles',
  loaded: "For this turn and your opponent's next, every coin flip goes your way: yours land heads, theirs land tails. Leave this card face up until it ends", grave: 'Take any 1 playing card from the discard pile and put it in your hand',
};
// 19 cards: one of each (no Tripwire: a hidden trap doesn't work on a table), and a second of these four
const TWICE = ['potion', 'teleport', 'chest', 'rage'];
const GAME = 'ff7e8a26946f';
const sp = D.PLAYERS.filter(p => p.event === 'space');
const hash = require('crypto').createHash('sha256').update(JSON.stringify([sp.map(p => [p.id, p.hp, p.retreat, p.ability, p.attacks]), D.ACTIVITIES.map(a => [a.id, a.text]), D.SPACE_ACTS])).digest('hex').slice(0, 12);
if (process.argv.includes('--game')) { console.log(hash); process.exit(); }
if (hash !== GAME) throw new Error('data.js changed since the Sci-fi wording was written: check the cards, then set GAME to ' + hash);
const used = new Set(), say = (t, own, what) => { used.add(what); if (own && !t) throw new Error('no printed wording for ' + what); if (t && !own) throw new Error('wording for text the game does not have: ' + what); return t || ''; };
const MAP = JSON.parse(require('fs').readFileSync(__dirname + '/../../emoji.js', 'utf8').match(/var MAP = (\{.*?\});/)[1]);
const pic = i => { const f = MAP[i] || MAP[i.replace(/\ufe0f/g, '')]; if (!f) throw new Error('no picture for ' + i); return f; };
const dmg = a => a.effect === 'extinction' ? 'KO' : a.effect === 'mimic' ? '?' : a.effect === 'triplesnap' ? (a.plus || 0) + '-' + E.snapMax(a)
  : a.vs || a.perBenchCls || a.perFace || a.infectedBonus || a.markBonus || a.perHeart || a.perOwnEnergy || a.flushBonus || a.sflushDouble || a.effect === 'racket' ? a.dmg + '+' : a.dmg ? '' + a.dmg : '';
const out = { players: [], acts: [] }, order = ['magic', 'brute', 'cunning', 'royal'];
for (const p of sp.slice().sort((a, b) => order.indexOf(a.cls) - order.indexOf(b.cls))) {
  const id = p.id.slice(3), c = D.CLASSES[p.cls], m = p.ability && p.ability.match(/^([^:]+): ?(.*)$/s), b = c.beats && D.CLASSES[c.beats];
  out.players.push({ id, name: p.name, cls: p.cls, clsName: c.space, suit: c.suit, beats: b ? { name: b.space, suit: b.suit } : null, hp: p.hp, retreat: p.retreat, icons: [pic(p.icon)],
    ability: m ? { name: m[1], text: say((ABIL[id] || [])[0], m[2], id), bench: !!ABIL[id][1] } : null,
    attacks: p.attacks.map(a => ({ name: a.name, dmg: dmg(a), total: a.total, min: a.min, text: say(TEXT[id + ':' + a.name], a.text, id + ':' + a.name) })) });
}
for (const a of D.ACTIVITIES) if (a.id !== 'trap') for (let i = 1; i <= (TWICE.includes(a.id) ? 2 : 1); i++) out.acts.push({ id: a.id, n: i, name: D.SPACE_ACTS[a.id].name, icon: pic(D.SPACE_ACTS[a.id].icon), text: say(ACT[a.id], a.text, a.id) });
for (const k of [...Object.keys(TEXT), ...Object.keys(ABIL), ...Object.keys(ACT)]) if (!used.has(k)) throw new Error('wording for a card that is not there: ' + k);
if (out.players.length !== 36 || out.acts.length !== 19) throw new Error('wrong count');
process.stdout.write(JSON.stringify(out, null, 1));
