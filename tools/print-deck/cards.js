// Works out what is printed on every card of the box, from the game's own data.js. node tools/print-deck/cards.js > cards.json
const D = require('../../data.js'), E = require('../../engine.js');
// Card text that only makes sense on a screen, or is explained in the rule sheet. Everything else is the game's own wording.
const TEXT = {
  'zombie_barbarian:Undead Infection': 'Does 10 more for every heart attached to him. Infects the target',
  'street_rat:The Plague': 'Double infection (20 a turn) on the opposing Arena Player and every opposing Bench Player. Then Street Rat is knocked out',
  'goblin:Pickpocket': "Take a random playing card from your opponent's hand. Can't be used again on your next turn",
  'ghost:Possession': "Choose one of the opposing Arena Player's attacks: it can't be used while that Player stays in the Arena. Works once on each opposing Player",
  'dragon:Backdraft': 'Charge-up: the first use only inhales (no damage). Once charged, it does 110. The charge is lost if he leaves the Arena',
};
const ACT = {
  glove: "Take a random playing card from your opponent's hand. Can't be played on the first turn of the game",
  loaded: "For this turn and your opponent's next, every coin flip goes your way: yours land heads, theirs land tails. Leave this card face up until it ends",
  trap: "Put this face down under your Arena Player. If a Player attacks it on your opponent's next turn, the attacker takes 30. Unused, it is discarded at the start of your turn",
  mirror: "Your Arena Player takes no damage from attacks on your opponent's next turn. Leave this card beside it until then",
  map: 'Search the draw pile for any 1 playing card and the Activity pile for any 1 Activity card. Take both, then shuffle both piles',
};
const dmg = a => a.perDiscard ? a.dmg + '+' : a.perFoeEnergy || a.perHeart || a.effect === 'warpath' || a.boost ? a.dmg + '+' : a.flipBonus ? a.dmg + '-' + (a.dmg + a.flipBonus) : a.dmg ? '' + a.dmg : a.effect === 'triplesnap' ? (a.plus || 0) + '-' + E.snapMax(a) : a.effect === 'fate' ? '0-80' : a.effect === 'mimic' ? '?' : '';
const code = i => [...i].map(c => c.codePointAt(0).toString(16)).filter(c => c !== 'fe0f').join('-');
const out = { players: [], acts: [], play: [] };
const order = ['magic', 'brute', 'cunning', 'royal'];
for (const p of D.PLAYERS.filter(p => !p.event).sort((a, b) => order.indexOf(a.cls) - order.indexOf(b.cls))) {
  const c = D.CLASSES[p.cls], m = p.ability && p.ability.match(/^([^:]+): ?(.*)$/s);
  out.players.push({ id: p.id, name: p.name, cls: p.cls, clsName: c.name, suit: c.suit, beats: c.beats ? { name: D.CLASSES[c.beats].name, suit: D.CLASSES[c.beats].suit } : null, hp: p.hp, retreat: p.retreat,
    icons: p.id === 'twin_poppies' ? ['1f33a', '1f33a'] : [code(p.icon)], ability: m ? { name: m[1], text: m[2] } : null,
    attacks: p.attacks.map(a => ({ name: a.name, dmg: dmg(a), total: a.total, min: a.min, text: TEXT[p.id + ':' + a.name] || a.text || '' })) });
}
for (const a of D.ACTIVITIES) for (let i = 1; i <= a.copies; i++) out.acts.push({ id: a.id, n: i, name: a.name, icon: code(a.icon), text: ACT[a.id] || a.text });
for (const s of ['S', 'H', 'C', 'D']) for (const r of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) { const v = E.cardValue({ r, s }), h = s === 'H' ? E.healAmount({ r, s }) : null; out.play.push({ r, s, v, heal: h == null ? null : h === Infinity ? 'all' : h }); }
out.k = { cls: E.CLASS_BONUS, hand: E.HAND_LIMIT, poker: Object.fromEntries(['quads', 'sflush', 'trips', 'run', 'pair'].map(x => [x, E.pokerOf(x)])) };
if (out.players.length !== 36 || out.acts.length !== 28 || out.play.length !== 52) throw new Error('wrong count');
process.stdout.write(JSON.stringify(out, null, 1));
