// Minting a card: what a player may put on one, what each part costs in power, and what the coins buy.
// The player says in their own words what the card should be, one step at a time (app.js, showMake), and an AI puts it together from the lists here
// (supabase/functions/card-make): an icon and color, HP, retreat, up to one power and two attacks. The game writes the rule text from the
// lists here, so a card can't say something it doesn't do. The admin sets the class and what each attack costs when they approve it
// (that is why a draft has no pips on it). The finished card is checked by cleanCard in engine.js like any other minted card.
// Points: every 10 HP is 1, every 10 damage is 1, a cheap retreat, a power and an effect cost what they say, a drawback gives some back.
// The same numbers are in mint_parts() in supabase/schema.sql, where the price is worked out for real: tests/run.js compares them.
(function (root) {
  const E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.POKERMON;
  // The icons a minted card can have, by group: [{ i: icon, w: words to search, p: what can be colored (mint-icons.js) }]. Colors are invisible marks after the icon (emoji.js).
  const LIST = (typeof module !== 'undefined' && module.exports) ? require('./mint-icons.js') : root.MOTLEY_MINT_ICONS;
  const ICONS = Object.fromEntries(Object.entries(LIST).map(([g, l]) => [g, l.split('|').map(x => { const [, i, p, w] = /^(.*?)~([a-z]*) (.*)$/u.exec(x); return { i, p, w }; })]));
  // Icons the rest of the game shows too. The Mint has pictures of its own for them (BOTH in emoji.js is the same list): without a color or a picture, LOOK after the icon asks for that one.
  const BOTH = new Set(["👻","💀","☠","🧟","👹","👺","😈","👿","🐉","🧙","🧙‍♂","🧙‍♀","🧚","🧚‍♀","🧝","🧜‍♀","👽","👾","🤴","🤡","👼","☃","🎅","🤶","💂","🧑‍🔧","🧑‍🚀","🤪","🤠","🥸","🥶","🥴","🦖","🐙","🐸","🐢","🦎","🐀","🐭","🐗","🐂","🐈‍⬛","🐶","🐕","🐇","🦌","🐿","🐑","🐫","🦧","🐣","🐌","🐛","🐜","💪","🧠","👁","👀","🦴","🦾","🦿","🔥","⚡","🌋","🌀","🌊","☄","🌩","🌠","🌕","⚔","🗡","🪓","🏹","🛡","🔱","💣","👑","🔮","💎","💰","🏆","🎭","🃏","🏴‍☠","🔔","📜","🪞","⏳","🧸","🪦","⚰","🎯","🕳","🎩","🕶","🪖","💻","📡","⏱","⚛","🧪","🚀","🛸","🚗","🏰","🌺","🌿","🍄","🎄","🪵","🦠"]), LOOK = '\u{E0110}';
  const SKINS = ['🏻', '🏼', '🏽', '🏾', '🏿'], SKIN = /[\u{1F3FB}-\u{1F3FF}]/u;
  // The 12 colors, for the main color, the hair and the accent. 0 is as it is. The same list as PAINT in emoji.js.
  const COLORS = [['Red', '#e0282e'], ['Orange', '#f5821f'], ['Yellow', '#f9c62b'], ['Green', '#3fae49'], ['Teal', '#16a5a0'], ['Blue', '#2f7fe6'], ['Purple', '#8347d6'], ['Pink', '#f060a8'], ['Brown', '#8a5230'], ['Black', '#2b2830'], ['Gray', '#8f9099'], ['White', '#f3f1f6']];
  const HP = { min: 40, max: 150 }, DMG = { max: 120 }, RETREAT = [3, 2, 1, 0]; // RETREAT[n]: points for a retreat of n cards
  const ART = 140;                                  // letters in the note about the icon ("add horns"), which only the admins see
  // The day of the wording a player says yes to before minting (section "Cards you mint" in terms.html), and the line beside the box. Change both together.
  const AGREE = ['2026-12-29', 'The character is my own idea, and the mint may finish the card with AI. Motley52 may use, change, print and sell it, alone or in a deck, without paying me. If I am under 18, my parent or guardian says yes too.'];
  const COIN = 10, LUCK = 10;                       // coins to mint a card of your own, and a random one (Ruston, Dec 27)
  // What a random card can be about (Ruston, Dec 26 and 27). The game rolls its numbers (roll), the AI thinks up the character and a small change to its icon
  // (supabase/functions/card-random). A theme more: here, in random_take() in schema.sql, and in ABOUT and CORNERS in card-random/write.ts.
  const THEMES = {
    everyday: ['🚐', 'Everyday', 'Weird uncles, bad bosses and old dogs'],
    fantasy: ['🧙', 'Fantasy', 'Swamp witches, cursed things and scary movies'],
    scifi: ['🚀', 'Sci-fi', 'Killer robots, aliens and space crews'],
  };
  const LUCK_AGREE = ['random 2026-12-26', 'The game makes this card up for me, and there is no swapping it. Motley52 may use, change, print and sell it, alone or in a deck, without paying me. If I am under 18, my parent or guardian says yes too.'];
  const FREE = 24, STEP = 2, EXTRA = [5, 10, 20, 40]; // points every card gets; each step up is STEP more points for that many more coins (Ruston, Dec 21)

  // key: [suggested name, points, what it does, engine fields]
  const POWERS = {
    regrow: ['Regrow', 2, 'heals 10 at the start of your turn', { as: 'reptilian' }],
    armor: ['Thick Skin', 3, 'takes 10 less damage from every attack', { armor: 10 }],
    dodge: ['Dodge', 5, 'whenever an attack is aimed at it, flip a coin; heads, the attack misses completely', { as: 'street_rat' }],
    revive: ['Second Wind', 3, 'once per game, when it is knocked out, it comes right back with 10 HP', { revives: true }],
    clone: ['Spare Copy', 6, 'once per game, when it is knocked out, it comes right back with full HP', { revives: true, reviveFull: true }],
    lives: ['Nine Lives', 4, 'every time it is knocked out, flip a coin; heads, it survives with 10 HP', { as: 'zombie_cat_herd' }],
    recon: ['Shake It Off', 3, 'after it survives an attack, it heals 20 at the start of your next turn', { recon: 20 }],
    immune: ['Iron Stomach', 2, "can't be poisoned, infected, burned or put to sleep", { immune: ['poison', 'infect', 'burn', 'sleep'] }],
    thorns: ['Prickly', 2, 'whoever hits it with an attack takes 10, every time', { thorns: 10 }],
    laugh: ['Last Laugh', 2, 'when an attack knocks it out, the attacker takes 30', { lastLaugh: 30 }],
    dread: ['Dread', 2, 'the first time each opposing Player attacks it, that Player flips a coin; tails, the attack fails', { as: 'grendel' }],
    bully: ['Bully', 3, 'its attacks do 20 more to a Player that is already damaged', { vsHurt: 20 }],
    quick: ['Quick Start', 1, 'its first attack of the game does 20 more damage', { quickDraw: 20 }],
    avenge: ['Avenger', 2, 'when one of your Players is knocked out, its next attack does 30 more', { rally: 30 }],
    foresight: ['Foresight', 1, 'when it knocks out the opposing Arena Player, you choose which of their Bench Players steps into the Arena', { as: 'gypsy' }],
    hearts: ['Pure Heart', 2, 'while it is in the Arena, hearts heal double for your whole team', { heartsDouble: true }],
    teleport: ['Teleport', 2, 'once per turn, while it is on your Bench, it can swap into the Arena for free. It takes the place of your retreat', { benchTeleport: true }],
    hidden: ['Hideout', 2, "it can't be hit by attacks while it is on your Bench", { hidden: true }],
    slippery: ['Slippery', 1, "your opponent can't pull it from your Bench into the Arena, and nothing can stop it retreating", { slippery: true }],
    drums: ['War Drums', 3, "while it is on your Bench, your Arena Player's attacks do 10 more", { benchBoost: 10 }],
    medic: ['Medic', 2, 'while it is on your Bench, your Arena Player heals 10 at the start of your turn', { benchMend: 10 }],
    shelter: ['Shelter', 2, 'while it is on your Bench, your Bench Players take 10 less from attacks', { benchArmor: 10 }],
    comic: ['Comic Relief', 2, 'while it is on your Bench, you draw a card whenever one of your Players is knocked out', { koDraw: 1 }],
    door: ['Open Door', 1, 'while it is on your Bench, your retreats cost 1 card less', { retreatAura: 1 }],
    lesson: ['Final Lesson', 2, "when it is knocked out, your Arena Player's attacks do 30 more on your next turn", { lesson: 30 }],
    share: ['Share', 2, 'once per turn, move 1 attached card between it and any of your Players. It does not use your card play', { partners: true }],
  };
  // key: [label, points, what it does, engine fields, true when the attack does no damage of its own, drawbacks it can't be mixed with]
  const EFFECTS = {
    burn: ['Burn', 2, 'Burn: 10 damage each turn until it retreats', { effect: 'burn' }],
    poison: ['Poison', 3, 'Poison: 20 damage each turn until it retreats', { effect: 'poison' }],
    infect: ['Infect', 3, 'Infects the target: 10 damage every turn until it is knocked out. Any heal cures it. If it goes to the Bench infected, its whole team is infected', { effect: 'pestilence' }],
    sleep: ['Sleep', 3, "Target falls asleep: each turn it flips a coin, tails it can't attack", { effect: 'sleep' }],
    dazzle: ['Confuse', 2, "Flip a coin: heads, the target can't attack next turn", { effect: 'dazzle' }],
    curse: ['Weaken', 2, "Target's next attack does 20 less", { effect: 'curse' }],
    hold: ['Hold', 1, "Target can't retreat next turn", { effect: 'noretreat' }],
    lure: ['Pull in', 2, 'First, you may pull an opposing Bench Player into the Arena', { effect: 'lure' }],
    drag: ['Drag away', 2, "If the target survives, it is dragged to its Bench and can't come back to the Arena next turn", { effect: 'undertow' }],
    snipe: ['Long shot', 2, 'Can hit any opposing Player, Bench included', { target: 'any' }],
    splash: ['Splash', 2, 'Also 10 to each opposing Bench Player', { effect: 'benchsplash' }],
    wave: ['Big splash', 4, 'Also 20 to each opposing Bench Player', { effect: 'benchsplash', splash: 20 }],
    twin: ['Second hit', 2, 'Also 20 to any other opposing Player', { effect: 'twinbite', second: 20 }],
    ambush: ['Lucky hit', 1, 'Flip a coin: heads, it does 20 more', { flipBonus: 20 }],
    stab: ['Backstab', 2, 'If the target is already damaged, you may discard 1 attached card to do 30 more', { effect: 'backstab', boost: 30, boostDiscard: 1 }, false, ['toss1', 'toss2']],
    grudge: ['Grudge', 2, 'Does 10 more for each of your knocked-out Players', { effect: 'warpath' }],
    heavy: ['Heavy load', 2, 'Does 10 more for every card attached to the target', { perFoeEnergy: 10 }],
    hoard: ['Hoard', 3, 'Does 10 more for every card attached to it', { perOwnEnergy: 10 }],
    heart: ['Heart power', 2, 'Does 10 more for every heart card attached to it', { perHeart: 10 }],
    royal: ['Royal flush', 2, 'Does 20 more for each face card attached (J, Q, K)', { perFace: 20 }],
    drain: ['Drain', 2, 'When it does damage, it heals 20', { drain: 20 }],
    devour: ['Devour', 2, 'If it knocks the target out, it heals 40', { koHeal: 40 }],
    guard: ['Guard', 3, 'Takes 30 less damage next turn', { effect: 'shellup' }],
    slip: ['Slip away', 1, 'Then you may swap with one of your Bench Players for free', { effect: 'smokebomb' }],
    draw: ['Draw', 2, 'Draw a card', { effect: 'tarot' }],
    peek: ['Peek', 3, "Look at your opponent's hand, then draw a card", { effect: 'tarot', peek: true }],
    snatch: ['Snatch', 3, "Move 1 attached card from the opposing Arena Player to this one. Can't be used again on your next turn", { effect: 'plunder', rest: true }, false, ['rest', 'tired']],
    pocket: ['Pickpocket', 3, "Take a random playing card from your opponent's hand (never an Activity card). Can't be used again on your next turn", { effect: 'pickpocket', rest: true }, false, ['rest', 'tired']],
    snip: ['Snip', 2, 'Then discards the lowest card attached to the target', { foeDiscardLow: true }],
    smash: ['Smash', 4, 'Then discards the highest card attached to the target', { foeDiscard: true }],
    coins: ['Three coins', 5, 'Flip 3 coins: 30 damage per heads', { effect: 'triplesnap' }, true],
    fate: ['Two coins', 4, 'Flip 2 coins: 40 damage per heads', { effect: 'fate' }, true],
    mend: ['Heal one', 3, 'Heal 30 on your most damaged Player', { effect: 'mend' }, true],
    bandage: ['Heal the Bench', 4, 'Heal 20 on each of your Bench Players', { effect: 'rally' }, true],
    feast: ['Heal everyone', 6, 'Heal 30 on each of your Players', { effect: 'feast' }, true],
    mimic: ['Mimic', 5, "Use any one of the opposing Arena Player's attacks", { effect: 'mimic' }, true, ['*']],
    possess: ['Possess', 4, "Choose one of the opposing Arena Player's attacks: it can't be used while that Player stays in the Arena. Works once on each opposing Player", { effect: 'possess' }, true, ['*']],
  };
  // key: [label, points given back, what it does, engine fields, true when it needs an attack that does damage of its own]
  const DRAWBACKS = {
    hurt1: ['Hurts itself 10', 1, 'Deals 10 to itself', { selfDmg: 10 }],
    hurt2: ['Hurts itself 20', 2, 'Deals 20 to itself', { selfDmg: 20 }],
    hurt3: ['Hurts itself 30', 3, 'Deals 30 to itself', { selfDmg: 30 }],
    toss1: ['Discard 1', 1, 'Then discard 1 attached card', { discard: 1 }],
    toss2: ['Discard 2', 2, 'Then discard 2 attached cards', { discard: 2 }],
    rest: ['Rests', 1, "Can't be used again on your next turn", { rest: true }],
    tired: ['Wears it out', 3, "It can't attack on your next turn", { recharge: true }],
    bench: ['Hits your Bench', 2, 'Also 10 to each of your own Bench Players', { ownBench: 10 }],
    windup: ['Charge-up', 4, 'Charge-up: the first use does no damage. Once charged, it hits. The charge is lost if it leaves the Arena', { charge: true }, true],
    once: ['Once per game', 4, 'Once per game', { once: true }],
    boom: ['Goes down with it', 5, 'Then it is knocked out', { selfKO: true }],
  };
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const blank = () => ({ name: '', icon: '', tint: 0, hair: 0, accent: 0, art: '', hp: 90, retreat: 1, power: null, powerName: '', wish: null, attacks: [{ name: '', dmg: 30, effect: null, drawback: null }, { name: '', dmg: 60, effect: null, drawback: null }] });
  // may this drawback go with that effect?
  function fits(effect, drawback, dmg) {
    if (!drawback) return true;
    const no = effect && EFFECTS[effect][5];
    return !(no && (no[0] === '*' || no.includes(drawback))) && !(DRAWBACKS[drawback][4] && !dmg);
  }
  function attackPoints(a) { return Math.max(0, a.dmg / 10 + (a.effect ? EFFECTS[a.effect][1] : 0) - (a.drawback ? DRAWBACKS[a.drawback][1] : 0)); }
  function points(d) { return d.hp / 10 + RETREAT[d.retreat] + (d.power ? POWERS[d.power][1] : 0) + d.attacks.reduce((n, a) => n + attackPoints(a), 0); }
  // how many steps of extra power that is (0 to 4), or null when no card may have so much
  function steps(pts) { const n = Math.max(0, Math.ceil((pts - FREE) / STEP)); return n > EXTRA.length ? null : n; }
  function price(pts) { const n = steps(pts); return n == null ? null : COIN + EXTRA.slice(0, n).reduce((a, b) => a + b, 0); }
  const MAX = FREE + STEP * EXTRA.length;
  // the numbers and picks are ones a player could have made
  function sound(d) {
    return !!d && Number.isInteger(d.hp) && d.hp % 10 === 0 && d.hp >= HP.min && d.hp <= HP.max && Number.isInteger(d.retreat) && d.retreat >= 0 && d.retreat <= 3 && [d.tint, d.hair || 0, d.accent || 0].every(c => Number.isInteger(c) && c >= 0 && c <= COLORS.length)
      && (d.power == null || own(POWERS, d.power)) && (d.wish == null || own(E.DATA.CLASSES, d.wish)) && Array.isArray(d.attacks) && d.attacks.length === 2
      && d.attacks.every(a => a && Number.isInteger(a.dmg) && a.dmg % 10 === 0 && a.dmg >= 0 && a.dmg <= DMG.max && (a.effect == null || own(EFFECTS, a.effect)) && (a.drawback == null || own(DRAWBACKS, a.drawback))
        && !(a.effect && !!EFFECTS[a.effect][4] === !!a.dmg) && fits(a.effect, a.drawback, a.dmg));
  }
  const NAME = /^[\p{L}\p{N}][\p{L}\p{N} '\u2019!?.,-]{0,23}$/u, tidy = s => String(s || '').replace(/\s+/g, ' ').trim();
  const taken = new Set(E.REGULAR.concat(E.SPACE).map(p => p.name.toLowerCase()));
  // what is wrong with a card's name, or null. The database looks for minted cards of that name.
  function nameWrong(s) {
    const nm = tidy(s);
    return !nm ? 'Give your card a name.' : !NAME.test(nm) ? 'A name can have letters, numbers, spaces and simple punctuation, up to 24.' : taken.has(nm.toLowerCase()) ? `There is already a ${nm}. Yours has to be one of a kind.` : null;
  }
  const attackWrong = s => { const nm = tidy(s); return nm && !NAME.test(nm) ? "An attack's name can have letters, numbers, spaces and simple punctuation, up to 24." : null; };
  // what still has to be done before the card can be minted, in the builder's order: [page, message], or null
  function missing(d) {
    if (!sound(d)) return ['stats', 'Something on this card is not allowed.'];
    if (!d.icon || !iconOk(d.icon)) return ['look', 'Pick an icon.'];
    const who = copyOf(d, true);
    if (who) return ['look', `That icon belongs to ${who}. Give yours another color, or ask for something to be added.`];
    const bad = nameWrong(d.name); if (bad) return ['look', bad];
    if (d.power && !NAME.test(tidy(d.powerName))) return ['power', 'Give its power a name.'];
    for (let i = 0; i < 2; i++) {
      const a = d.attacks[i];
      if (!NAME.test(tidy(a.name))) return ['attacks', `Name the ${i ? 'second' : 'first'} attack.`];
      if (!a.dmg && !a.effect) return ['attacks', `${tidy(a.name)} does nothing yet. Give it damage or an effect.`];
    }
    if (tidy(d.attacks[0].name).toLowerCase() === tidy(d.attacks[1].name).toLowerCase()) return ['attacks', 'The two attacks need different names.'];
    if (price(points(d)) == null) return ['stats', `That is more power than any card may have (${points(d)} of ${MAX}).`];
    return null;
  }
  // Our own Players' icons may be used, but not as they are (Ruston, Dec 28): a purple ghost or a skull in a top hat, never a second Ghost. icon -> whose it is
  const OWNERS = new Map();
  for (const c of E.poolFor({ xmas: true }).concat(E.SUMMER || [], E.SPACE, E.REGULAR)) OWNERS.set(c.icon.replace(/\ufe0f/g, ''), c.name); // the everyday name last, so it is the one that is said
  // colors that change nothing to speak of, such as white on the ghost: t the main color, h the hair, a the accent (tools/mint-close.py)
  const CLOSE = {"🧙‍♀":"t1.6.12 a1.2.3.4.5.6.7.8.9.11.12","🧙":"t1.6.12","🧚":"t2.7 h1.2.3.4.5.6.7.8.9.10.11.12 a11","👻":"t12 a8","💂":"t1.8","🐢":"t4.5.11","🌋":"a1.2","👁":"a9","🐗":"t9.11","🐂":"t9","🐸":"a3","💪":"t3","🏴‍☠":"t10 a12","🔔":"t3","🎭":"t6 a3","🎩":"a1.8.9","🗡":"t2","🦎":"t4.5","🃏":"t12 a1.2.3.4.5.6.7.8.9.11.12","👺":"t1 a3.12","⚡":"t2","🧙‍♂":"t1.6.10.12 a1.2.12","🧟":"t5.11 a10","🐭":"a8","🤪":"t3 a8","🎅":"t12 a1.2.8","🐉":"t4.5 a2.3","👹":"a3.12","👿":"t4.7 a3.12","🎄":"t4 a1.7.8.9.11","🧚‍♀":"t1.2.6.7.11 h1.2.3.4.5.6.7.8.9.10.11.12 a11","👾":"t7","🌀":"t7","🦾":"t11","🛸":"t11 a3","🍄":"t6.8 a3.12","🎯":"t1.8 a5.6.11","🧑‍🚀":"a9.10.11","🦿":"t11","⚛":"t7.10 a12","🦖":"t4","☄":"t8 a12","🧠":"t8","🦠":"t4","🕳":"t10 a5.11","🐛":"t5","📜":"t3","💰":"t2","😈":"t1.7.9.10 a10.12","🦧":"t2 a9","🧑‍🔧":"t6","🧜‍♀":"t4.5 h2.3","🧝":"t9 h1.2.3.8.11 a2.4.5.11","🪓":"t1 a1.2.3.4.5.6.7.8.9.11.12","🐀":"t9.12 a1.8.11","💀":"t12 a9.10","🤴":"t2.3.10 a6.10","🐙":"t8 a2.3"};
  // the name of the Player whose icon this is, as it is, or null. A skin tone alone is no change. noted: count the note, whose change is still to be drawn
  function copyOf(d, noted) {
    const who = OWNERS.get(plain(d.icon)); if (!who || (noted && tidy(d.art))) return null;
    const c = colorsOf(d), near = (q, n) => (CLOSE[plain(d.icon)] || '').split(' ').some(x => x[0] === q && x.slice(1).split('.').includes(String(n)));
    return [['t', c.tint], ['h', c.hair], ['a', c.accent]].some(([q, n]) => n && !near(q, n)) ? null : who;
  }
  // the same card in a color that sets it apart: for a random card whose picture didn't work out
  function recolor(d, rng) { const l = COLORS.map((_, i) => i + 1).filter(n => !copyOf(Object.assign({}, d, { tint: n }))); return Object.assign({}, d, { tint: l[Math.floor((rng || Math.random)() * l.length)] }); }
  let icons = null;
  function iconList() { return icons || (icons = Object.values(ICONS).flatMap(l => l.map(x => x.i))); }
  let known = null;
  const plain = i => String(i || '').replace(SKIN, '');
  // what can be colored on an icon besides its main color: the letters in mint-icons.js
  const partsOf = i => { known = known || new Map(Object.values(ICONS).flatMap(l => l.map(x => [x.i, x.p]))); return known.get(plain(i)) || ''; };
  const hasSkin = i => partsOf(i).includes('s');
  // the icon in skin tone n (1 to 5, light to dark), or as it comes (0). The tone goes right after the first character.
  const skinned = (i, n) => { const p = plain(i); return !n || !hasSkin(p) ? p : String.fromCodePoint(p.codePointAt(0)) + SKINS[n - 1] + p.slice(String.fromCodePoint(p.codePointAt(0)).length); };
  const skinOf = i => { const m = SKIN.exec(i || ''); return m ? SKINS.indexOf(m[0]) + 1 : 0; };
  const iconOk = i => iconList().includes(plain(i)) && i === skinned(i, skinOf(i));
  // the icons whose words start with every word typed, up to n
  function findIcons(q, n) {
    const ws = tidy(q).toLowerCase().split(' ').filter(Boolean), all = Object.values(ICONS).flat();
    return ws.length ? all.filter(x => { const w = ' ' + x.w; return ws.every(y => w.includes(' ' + y)); }).slice(0, n || 90) : [];
  }
  // the icon as the card carries it: the color goes on as an invisible mark
  // (an icon that isn't on the list shows as nothing: it goes on the page as it is)
  // hair and accent only count on an icon that has them
  const colorsOf = d => { const p = partsOf(d.icon); return { tint: d.tint || 0, hair: p.includes('h') ? d.hair || 0 : 0, accent: p.includes('a') ? d.accent || 0 : 0 }; };
  const marks = d => { const c = colorsOf(d); return [c.tint, c.hair && c.hair + 16, c.accent && c.accent + 32].filter(Boolean).map(n => String.fromCodePoint(0xE0100 + n)).join(''); };
  // pic: the four invisible marks of a picture the icon maker finished (card_requests.pic), which has the colors in it already
  function iconOf(d, pic) { return !iconOk(d.icon) ? '' : d.icon + (pic || marks(d) || (BOTH.has(plain(d.icon)) ? LOOK : '')); }
  // The card a draft makes. set: { cls, costs: [[total, min], [total, min]], id, pic }, the admin's part; until then the class asked for, and free attacks.
  function build(d, set) {
    set = set || {};
    const cls = set.cls || d.wish || 'royal', out = { id: set.id || 'm1r1', icon: iconOf(d, set.pic) || '❔', name: tidy(d.name) || 'Your card', cls, hp: d.hp, retreat: d.retreat };
    if (d.power) {
      const p = POWERS[d.power], nm = tidy(d.powerName) || p[0];
      Object.assign(out, p[3]); if (p[3].immune) out.immune = p[3].immune.slice();
      if (p[3].benchBoost) out.boostName = nm; if (p[3].revives) out.reviveName = nm;
      out.ability = `${nm}: ${p[2]}`;
    }
    out.attacks = d.attacks.map((a, i) => {
      const c = (set.costs || [])[i] || [0, 0], x = { name: tidy(a.name) || (i ? 'Second attack' : 'First attack'), dmg: a.dmg, total: c[0], min: cls === 'royal' ? 0 : c[1] }, say = [];
      if (a.effect) { Object.assign(x, EFFECTS[a.effect][3]); say.push(EFFECTS[a.effect][2]); }
      if (a.drawback) { Object.assign(x, DRAWBACKS[a.drawback][3]); say.push(DRAWBACKS[a.drawback][2]); }
      if (say.length) x.text = say.join('. ');
      return x;
    });
    return out;
  }
  // only the fields a draft has, tidied: what is sent to the database
  function pack(d) { return { name: tidy(d.name), icon: d.icon, ...colorsOf(d), art: tidy(d.art).slice(0, ART) || null, hp: d.hp, retreat: d.retreat, power: d.power || null, powerName: d.power ? tidy(d.powerName) : null, wish: d.wish || null, attacks: d.attacks.map(a => ({ name: tidy(a.name), dmg: a.dmg, effect: a.effect || null, drawback: a.drawback || null })) }; }
  // The numbers of a random card: a sound draft without a name or a look, as strong as a card without extra power may be, or a little less.
  // Ruston, Dec 27: about 1 in 10 has a power, and about half have an attack that does something besides damage. The rest are plain HP and damage.
  // Those two are settled first, so that throwing away unfit numbers doesn't shift them.
  function roll(rng) {
    rng = rng || Math.random;
    const pick = l => l[Math.floor(rng() * l.length)], has = n => rng() < n, keys = Object.keys;
    const power = has(.1), does = has(.5) ? (has(.2) ? [1, 1] : has(.5) ? [1, 0] : [0, 1]) : [0, 0];
    for (;;) {
      const d = blank(); d.hp = 10 * (6 + Math.floor(rng() * 7)); d.retreat = pick([0, 1, 1, 1, 2, 2, 3]); d.power = power ? pick(keys(POWERS)) : null;
      d.attacks.forEach((a, i) => { a.effect = does[i] ? pick(keys(EFFECTS)) : null; a.dmg = a.effect && EFFECTS[a.effect][4] ? 0 : i ? pick([40, 50, 60, 60, 70, 80, 90]) : pick([10, 20, 20, 30, 30, 40]);
        const w = (does[0] || does[1]) && has(i ? .3 : .08) ? pick(keys(DRAWBACKS)) : null; a.drawback = fits(a.effect, w, a.dmg) ? w : null; });
      const p = points(d), [a, b] = d.attacks;
      if (p >= FREE - 3 && p <= FREE && sound(d) && (!a.effect || a.effect !== b.effect) && (a.dmg || b.dmg) && d.attacks.every(x => attackPoints(x) >= 1)) return d;
    }
  }
  // An AI's numbers made right: every pick one that exists, and exactly `want` points in all. lean says where the card's strength is ('hp', 'attacks' or 'even'),
  // so that "really high HP with small attacks" stays that when something has to go up or down. Changes d. False when it can't be done.
  function fitTo(d, want, lean) {
    const ten = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round((Number(n) || 0) / 10) * 10)), P = () => points(d);
    d.hp = ten(d.hp, HP.min, HP.max); d.retreat = Math.max(0, Math.min(3, Math.round(Number(d.retreat) || 0))); if (!own(POWERS, d.power)) d.power = null;
    for (const a of d.attacks) {
      if (!own(EFFECTS, a.effect)) a.effect = null;
      const none = a.effect && EFFECTS[a.effect][4]; a.dmg = none ? 0 : ten(a.dmg, 10, DMG.max);
      if (!own(DRAWBACKS, a.drawback) || !fits(a.effect, a.drawback, a.dmg)) a.drawback = null;
    }
    const [a, b] = d.attacks, body = 'hp', hits = () => [a, b].filter(x => x.dmg), size = x => x === body ? d.hp / 10 : attackPoints(x);
    const move = (x, by) => { // one step of 10 up or down, if that changes the points
      const o = x === body ? d : x, k = x === body ? 'hp' : 'dmg', lo = x === body ? HP.min : 10, hi = x === body ? HP.max : DMG.max, was = P(), v = o[k];
      for (let n = v + by; n >= lo && n <= hi; n += by) { o[k] = n; if (P() !== was) return true; }
      o[k] = v; return false;
    };
    for (let i = 0; i < 90 && P() !== want; i++) {
      const up = P() < want, big = hits().sort((x, y) => size(y) - size(x)), lone = big[0], even = !lone ? [body] : (d.hp / 10 > size(lone) + 2) === up ? [lone, body, ...big] : [body, lone, ...big];
      // up: the strong part first. Down: the other part first, but no HP under 60 while anything else can give
      const l = lean === 'hp' ? (up ? [body, ...big] : [...big, body]) : lean === 'attacks' ? (up ? [...big, body] : [...(d.hp > 60 ? [body] : []), ...big, body]) : even;
      if (l.some(x => move(x, up ? 10 : -10))) continue;
      if (up && d.retreat > 0) d.retreat--; else if (!up && d.retreat < 3) d.retreat++; else if (!up && a.effect && !EFFECTS[a.effect][4]) a.effect = null; else if (!up && d.power) d.power = null; else if (up && (a.drawback || b.drawback)) (a.drawback ? a : b).drawback = null; else break;
    }
    return P() === want && sound(d);
  }
  // the icons a random card may start from: no signs, no people caught in the middle of something, and of a job only the man and the woman
  function charIcons() { return Object.keys(ICONS).filter(g => g !== 'Symbols' && g !== 'On the move').flatMap(g => ICONS[g]).filter(x => !x.i.startsWith('🧑\u200d')); }
  // the numbers alone, the way mint_parts() in schema.sql has them
  function parts() { const p = (o, f) => Object.fromEntries(Object.keys(o).map(k => [k, f(o[k])])); return { powers: p(POWERS, x => x[1]), effects: p(EFFECTS, x => x[1]), drawbacks: p(DRAWBACKS, x => x[1]), nodmg: Object.keys(EFFECTS).filter(k => EFFECTS[k][4]), retreat: RETREAT, free: FREE, step: STEP, coin: COIN, luck: LUCK, extra: EXTRA }; }

  // ---------- the admin's side: what class and costs to give a card (app.js, showReview) ----------
  // Pips by an attack's points. Read off the 72 cards in data.js: the middle of what they ask for an attack of that strength.
  const PIPS = [0, 3, 6, 8, 9, 12, 16, 20, 23, 26, 29, 32, 34, 36, 38, 39, 40], SUIT = 0.55; // SUIT: the part of it in the card's own suit
  const suitOf = (total, cls) => cls === 'royal' ? 0 : Math.round(total * SUIT);
  // [[total, suit], [total, suit]]. A card with extra power pays 1 pip more on each attack for every 2 points over the free ones.
  function suggestCosts(d, cls) {
    const extra = Math.max(0, Math.ceil((points(d) - FREE) / 2));
    return d.attacks.map(a => { const n = Math.round(attackPoints(a)), t = n < 2 ? PIPS[n] : Math.min(40, PIPS[Math.min(n, PIPS.length - 1)] + extra); return [t, suitOf(t, cls)]; });
  }
  // what each class has in the Motley Deck: { magic: { n, made, hp, dmg }, ... }. made: how many of its n cards players minted. minted: the live minted cards
  function totals(minted) {
    const t = Object.fromEntries(Object.keys(E.DATA.CLASSES).map(k => [k, { n: 0, made: 0, hp: 0, dmg: 0 }]));
    for (const c of E.motleyDeck(minted || [])) { // each minted card has taken a Classic Player's place
      const x = t[c.cls]; x.n++; if (E.MINTED.test(c.id)) x.made++; x.hp += c.hp; x.dmg += c.attacks.reduce((n, a) => n + a.dmg, 0); }
    return t;
  }
  // the class with the fewest minted cards, so the last Classic Players leave all four at about the same time. On a tie: the one the player asked for if it is among them, then the one with the least HP and damage.
  function suggestClass(d, t) {
    const low = Math.min(...Object.values(t).map(x => x.made)), tied = Object.keys(t).filter(k => t[k].made === low);
    return tied.includes(d.wish) ? d.wish : tied.sort((a, b) => t[a].hp + t[a].dmg - t[b].hp - t[b].dmg)[0];
  }
  // up to `n` attacks from Classic and Space Bar cards that do the same thing, or about as much: [{ card, icon, attack, dmg, total, min, cls }]
  function similar(a, n) {
    const f = a.effect && EFFECTS[a.effect][3], key = f && Object.keys(f)[0], list = [];
    for (const c of E.REGULAR.concat(E.SPACE)) for (const x of c.attacks) {
      const same = f ? JSON.stringify(x[key]) === JSON.stringify(f[key]) : !x.text;
      if (same) list.push({ card: c.name, icon: c.icon, attack: x.name, dmg: x.dmg, total: x.total, min: x.min, cls: c.cls, far: Math.abs(x.dmg - a.dmg) });
    }
    return list.sort((x, y) => x.far - y.far || x.total - y.total).slice(0, n || 2);
  }
  // One computer against computer game of the Motley Deck with this card on seat p's team. Returns 1 when its side won, 0 when it lost.
  // The computer plays every card the same way, so this says how strong a card is on paper, not in clever hands.
  function trial(AI, def, minted, p, rng) {
    rng = rng || Math.random;
    const [c] = E.addCards([def]); if (!c) return null;
    const st = E.newGame(['A', 'B'], rng, { motley: true, cards: minted }), P = st.players[p];
    if (!Object.values(P.chars).some(x => x.cid === c.id)) { // it takes the place of the first Player dealt to that side
      const old = Object.values(P.chars)[0], iid = 'p' + p + '_' + c.id;
      delete P.chars[old.iid]; P.bench = P.bench.map(i => i === old.iid ? iid : i); P.chars[iid] = Object.assign(old, { iid, cid: c.id });
      if (!st.pool.includes(c.id)) st.pool.push(c.id); st.cards[c.id] = c;
    }
    for (let i = 0; i < 3000 && st.phase !== 'over'; i++) {
      const q = st.pending.length ? st.pending[0].player : st.phase === 'setup' ? (st.players[0].ready ? 1 : 0) : st.turn;
      if (E.apply(st, q, AI.next(st, q), rng) && E.apply(st, q, { type: 'endTurn' }, rng)) E.apply(st, q, { type: 'draw' }, rng);
    }
    return st.phase !== 'over' || st.winner == null ? null : st.winner === p ? 1 : 0;
  }

  const api = { AGREE, nameWrong, attackWrong, fitTo, LUCK, LUCK_AGREE, THEMES, roll, charIcons, suitOf, suggestCosts, totals, suggestClass, similar, trial, ICONS, COLORS, HP, DMG, RETREAT, FREE, STEP, EXTRA, COIN, MAX, POWERS, EFFECTS, DRAWBACKS, blank, fits, attackPoints, points, steps, price, sound, missing, iconList, iconOf, iconOk, partsOf, hasSkin, skinned, skinOf, BOTH, OWNERS, copyOf, recolor, findIcons, SKINS, ART, build, pack, parts, tidy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MOTLEY_MINT = api;
})(typeof window !== 'undefined' ? window : globalThis);
