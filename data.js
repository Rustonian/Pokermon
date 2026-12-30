// Motley52 card data. Edit this file to change the roster.
// Attack cost: `total` energy attached, at least `min` of it in the Player's class suit.
// Hearts count toward total only. (Jokers left the deck on Dec 22; in a game dealt before then one counts as 10 of any suit, the class suit included.)
// Anything that is paid by discarding is counted in whole cards, never points: `retreat` is the number of
// attached cards to discard, and an attack with `discard: n` discards n attached cards after it resolves
// (`discardClass: true` means they must be class-suit cards). `selfDmg: n` is recoil. `boost` with `boostDiscard: n`
// is extra damage the player may buy by discarding n attached cards (Backstab: only on an already damaged target).
// `perFoeEnergy: n` is n extra damage for every energy card attached to the target (Cannonball).
// `perOwnEnergy: n` is n extra damage for every energy card attached to the attacker, capped at `maxDmg` before other bonuses (Hammer Punch).
// `revives: true` (Pixie's Revival, Demi God's Immortality): once per game, a knockout brings the Player right back with 10 HP.
// `flipBonus: n` flips a coin for n extra damage on heads (Ambush).
// `ownBenchPick: n` (Tyranny, on the retired Bad King) also does n to one of the attacker's own Bench Players, chosen by the attacker.
// `heartsDouble: true` (White Wizard): while he is in his owner's Arena, that player's heart heals are doubled (not the opponent's).
// `selfKO: true` (The Plague) knocks the attacker out after the attack resolves. Effect `plague` infects the opposing Arena Player and every opposing Bench Player.
// `benchTeleport: true` (Mage) lets a Player on the Bench swap into the Arena for free, as the turn's retreat.
// `event: 'xmas'` marks a Christmas-only Player: it is dealt only in the Christmas deck, and only if SKINS.xmas.only lists it
// (see SKINS and SEASON at the bottom; Gingerbread Man is built but not listed).
// It is left out of the regular roster count, the Collector badge and Classic games. `event: 'xmas_old'` is a Christmas
// Player from before the Christmas deck that became a regular Player's Christmas look: kept so old games open, never dealt.
// `reviveName` names a `revives` ability in the log. `koActs: n` (Presents Underneath): its owner draws n Activity cards when it is
// knocked out, instead of 1. `lastNerve: n` with `nerveAt: hp` (no Player has it now; it was Stressed Mom's): attacks do n more while at that much HP or less.
// `benchBoost: n` (Rudolph): while he is on his owner's Bench, their Arena Player's attacks do n more.
// `mendPerHeart: n` on a `mend` attack heals n more for every heart card attached to the healer (House Stew); `mend: n` sets the base heal (30 when left out). `guard: n` on a `mend` attack also shields the healer like Shell Up: n less from attacks on the opponent's next turn (no card uses it now; Healing Light did until Dec 16).
// `coins: n, per: m` on a `triplesnap` attack flips n coins for m damage per heads instead of 3 coins at 30 (Reindeer Games).
// Effect `pestilence` (Rat King, Zombie) infects the target. Every infection an attack gives, The Plague's included, marks its Player `pest` and spreads to the team once, when that Player goes from the Arena to the Bench: see pestSpread in engine.js.
// `lullaby: 'ability name'` (Sugar Plum Fairy): while she is in the Arena, the opposing Arena Player falls asleep at the start of each of its turns.
// `once: true` on an attack: it can be used once per game by that Player. `frozen: true` on a sleep attack words it as frozen.
// `feud: { vs: id, n }` (Undead Barbarian's Blood Feud): his attacks do n more to that Player, Arena or Bench.
// `armor: n` (Volcano's Rock Solid): every attack that hits this Player does n less, in the Arena or on the Bench, whoever's attack it is.
// It does not reduce its own recoil, burn, poison, infection or Booby Trap.
// `drain: n` on an attack (Black Magic Beam): when it does damage, the attacker heals n.
// `selfHeal: n` on an attack (White Light): the attacker heals n even if the damage was blocked, but not if the attack missed.
// `thorns: n` (Poison Oak): every attack that damages this Player does n back to the attacker.
// `benchMend: n` (Elf's Elven Blessing): while she is on her owner's Bench, their Arena Player heals n at the start of their turn.
// `benchArmor: n` (Hunchback's Sanctuary): while he is on his owner's Bench, their Bench Players take n less from attacks.
// `koDraw: n` (Village Idiot's Comic Relief): while he is on his owner's Bench, they draw n playing cards whenever one of their Players is knocked out.
// `retreatAura: n` (Tavern Keeper's On the House): while she is on her owner's Bench, their retreats cost n cards less.
// `boostName` names a `benchBoost` ability in the log (War Orc's War Drums, Rudolph's Light the Way).
// `pairBonus: [a, b]` on an attack (Righteous Hand): a more for a pair among the attacker's attached cards (two of the same rank), b more for three of a kind or better. A Joker counts as a 10.
// `charge: true` on an attack (Dragon's Backdraft): the first use only charges it (no damage, the turn ends). Once charged it can be used for its damage. The charge is lost if the Player leaves the Arena.
// `lastLaugh: n` (Jester): when an opposing attack knocks him out, the attacker takes n.
// `plus: n` on a `triplesnap` attack is damage it always does, before the coins (Juggle).
// Effect `undertow` (Kraken): if the target survives, it goes to its Bench and can't come back to the Arena on its owner's next turn; its owner picks who steps in.
// Effect `stealxmas` (Steal Christmas) takes one energy card from every opposing Player: the highest-value card on each, whatever its suit.
// `perDiscard: n` with `minDiscard: k` (Hammer Punch): the attacker discards k or more attached cards, as many as it likes, for n more damage each.
// `healAll: n` heals every Player on your team, `healAllPerHeart: n` adds n for every heart attached to the attacker (House Stew).
// ---- The Space Bar deck (Dec 14): 36 Players of its own, at the end of the list (event: 'space'). They are never in a Classic or
// Christmas game; a game dealt from it has st.space (see poolFor in engine.js). Their classes are the same four suits under other
// names (`space` in CLASSES): Tech, Cosmic, Outlaw, Crew. `as: id` means "has that Player's built-in power" (a coin dodge, Foresight).
// Hands are read off the cards attached to the attacker (handOf in engine.js). A Joker counts as a 10 of any suit; an Ace is high or low.
// On an attack: `runBonus`, `flushBonus` (3 in a row; 3 of one suit), `perPair`, `perFace` (J, Q, K attached), `perFoeFace` (face cards in the
//   opponent's hand), `infectedBonus`, `vs: { id, n }` (n more to that Player), `perBenchCls: { cls, n }` (n more per Player of that class on
//   your Bench) are extra damage; `pairDouble` and `sflushDouble` (3 in a row, one suit) double it; `tripsHeads` makes every coin heads
//   with three of a kind. `shell: n` is how much a `shellup` blocks (30 when left out), `second: n` a `twinbite`'s second hit (30),
//   `recharge: true` winds the attacker, `healAll: n` heals every Player on your team, `pairDiscard: true` discards the target's best card
//   with a pair attached, `peek: true` shows you the opponent's hand.
//   Effects: `extinction` (knocks out the target whatever its HP; with selfKO, the attacker too), `mark` (the attacker can hit that Player anywhere for
//   the rest of the game), `undo` (the target's last attached card goes back to its owner's hand), `rewind` (heal one of your Players by
//   what it took on the opponent's last turn), `racket` (the opponent discards a card or takes 20 more), `train` (next turn's attack does 10 more).
// On a Player: `reviveFull`, `quickDraw: n` (first attack of the game does n more), `network: { n, max }` (n more per other standing Player of its class),
//   `benchCls: { cls, n }` (its attacks do n more per Player of that class on your Bench), `chain: { atk, n }` (that attack does n more with a run),
//   `hidden` (can't be hit on the Bench), `bond: { with, dmg, armor, name }` (does more and takes less while that Player is on your Bench),
//   `bounty: id` (an Activity card for knocking that Player out), `lesson: n`, `rally: n`, `partners`, `leaveHurt: n` (damage whenever it leaves the Arena, however that happens).
(function (root) {
  const CLASSES = {
    magic:   { name: 'Magic', space: 'Tech',   suit: 'D', beats: 'cunning', color: '#7c4dff' },
    brute:   { name: 'Brute', space: 'Cosmic',   suit: 'C', beats: 'magic',   color: '#d84315' },
    cunning: { name: 'Cunning', space: 'Outlaw', suit: 'S', beats: 'brute',   color: '#2e7d32' },
    royal:   { name: 'Classless', space: 'Crew', suit: 'H', beats: null,    color: '#f2c14e' }, // no class suit: costs are a total only, no weakness, no class bonus
  };

  // effect keys are implemented in engine.js
  const PLAYERS = [
    // ---- Magic (♦) ----
    { id: 'witch', icon: '🧙‍♀️', name: 'Red Mage', cls: 'magic', hp: 80, retreat: 0, paper: 53, benchTeleport: true,
      ability: 'Teleport: Once a turn, while she is on your Bench, swap her into the Arena for free. This is your retreat for the turn', attacks: [
      { name: 'Curse Words', dmg: 20, total: 6, min: 3, effect: 'curse', text: "The target's next attack does 20 less, whenever that is" },
      { name: 'Insidious Beam', dmg: 50, total: 15, min: 8 } ] },
    { id: 'wizard', icon: '🧙', name: 'Dark Wizard', cls: 'magic', hp: 90, retreat: 1, paper: 41, attacks: [
      { name: 'Fireball', dmg: 40, total: 15, min: 8, effect: 'burn', text: "Burns the target: 10 damage at the start of its owner's turns, until it goes to the Bench" },
      { name: 'Black Magic Beam', dmg: 60, total: 22, min: 12, drain: 20, text: 'If it does any damage, Dark Wizard heals 20' } ] },
    { id: 'twin_poppies', icon: '🌺🌺', name: 'Twin Poppies', cls: 'magic', hp: 80, retreat: 1, paper: 48, attacks: [
      { name: 'Lullaby', dmg: 20, total: 6, min: 3, effect: 'sleep', text: "Puts the target to sleep. At the start of its owner's turns, flip a coin: heads, it wakes up. Tails, it can't attack that turn" },
      { name: 'Twin Bite', dmg: 30, total: 15, min: 8, effect: 'twinbite', text: 'Does 30 to the opposing Arena Player and 30 to one opposing Bench Player you choose' } ] },

    { id: 'pixie', icon: '🧚', name: 'Pixie', cls: 'magic', hp: 60, retreat: 0, paper: 72, revives: true,
      ability: 'Revival: The first time she would be knocked out, she stays with 10 HP left instead. Once a game', attacks: [
      { name: 'Pixie Dust', dmg: 0, total: 0, min: 0, effect: 'rally', text: 'Heal 20 on each of your Bench Players (not on Pixie)' },
      { name: 'Tiny Punch', dmg: 40, total: 5, min: 5 } ] },
    { id: 'ghost', icon: '👻', name: 'Ghost', cls: 'magic', hp: 70, retreat: 1, paper: 76,
      ability: 'Apparition: When an attack aimed at Ghost would do damage, flip a coin: heads, it does none. Its other effects still happen', attacks: [
      { name: 'Haunt', dmg: 30, total: 9, min: 5, target: 'any', text: 'Can hit any opposing Player, Arena or Bench' },
      { name: 'Possession', dmg: 0, total: 0, min: 0, effect: 'possess', text: "Choose 1 of the opposing Arena Player's attacks. It can't be used until that Player leaves the Arena. Works once a game on each Player" } ] },
    { id: 'siren', icon: '🧜‍♀️', name: 'Siren', cls: 'magic', hp: 90, retreat: 1, paper: 47, attacks: [
      { name: 'Siren Song', dmg: 20, total: 9, min: 5, effect: 'lure', text: 'First, you may swap an opposing Bench Player into the Arena. This attack then hits that Player' },
      { name: 'Drowning Wave', dmg: 60, total: 18, min: 10 } ] },
    { id: 'elf', icon: '🧝', name: 'Elf', cls: 'magic', hp: 80, retreat: 1, paper: 47, benchMend: 10,
      ability: 'Elven Blessing: While she is on your Bench, heal 10 on your Arena Player at the start of your turn', attacks: [
      { name: 'Elven Song', dmg: 0, total: 8, min: 4, effect: 'mend', text: 'Heal 30 on your Player with the most damage, Arena or Bench' },
      { name: 'Moonlit Arrow', dmg: 40, total: 14, min: 8, target: 'any', text: 'Can hit any opposing Player, Arena or Bench' } ] },
    // Oracle was called Gypsy; the id stays 'gypsy' so saved games keep working
    { id: 'gypsy', icon: '🔮', name: 'Oracle', cls: 'magic', hp: 80, retreat: 1, paper: 43,
      ability: 'Foresight: When her attack knocks out the opposing Arena Player, you choose which of their Bench Players steps in', attacks: [
      { name: 'Tarot Reading', dmg: 20, total: 6, min: 3, effect: 'tarot', text: 'Draw 1 playing card' },
      { name: 'Twist of Fate', dmg: 0, total: 15, min: 8, effect: 'fate', text: 'Flip 2 coins: 40 damage for each heads' } ] },

    // ---- Brute (♣) ----
    { id: 'barbarian', icon: '🪓', name: 'Barbarian', cls: 'brute', hp: 100, retreat: 1, paper: 39, attacks: [
      { name: 'Axe Swing', dmg: 40, total: 12, min: 6 },
      { name: 'Berserk', dmg: 70, total: 20, min: 12, effect: 'self20', text: 'Barbarian takes 20 too' } ] },
    { id: 'poison_oak', icon: '🌿', name: 'Poison Oak', cls: 'brute', hp: 110, retreat: 2, paper: 59, thorns: 10,
      ability: 'Thorns: Each time an attack does damage to Poison Oak, the attacker takes 10', attacks: [
      { name: 'Rash', dmg: 10, total: 6, min: 3, effect: 'poison', text: "Poisons the target: 20 damage at the start of its owner's turns, until it goes to the Bench" },
      { name: 'Bramble Slam', dmg: 60, total: 18, min: 10 } ] },
    { id: 'zombie_cat_herd', icon: '🐈‍⬛', name: 'Feral Cats', cls: 'cunning', hp: 70, retreat: 1, paper: 40,
      ability: 'Nine Lives: Every time they would be knocked out, flip a coin: heads, they stay with 10 HP left', attacks: [
      { name: 'Cat Scratch Fever', dmg: 20, total: 6, min: 3 },
      { name: 'Feral Pounce', dmg: 50, total: 15, min: 8 } ] },
    { id: 'snapping_turtle', icon: '🐢', name: 'Giant Turtle', cls: 'brute', hp: 120, retreat: 2, paper: 50, attacks: [
      { name: 'Shell Up', dmg: 10, total: 6, min: 3, effect: 'shellup', text: "On your opponent's next turn, an attack aimed at Giant Turtle does 30 less to it" },
      { name: 'Triple Snap', dmg: 0, total: 15, min: 8, effect: 'triplesnap', text: 'Flip 3 coins: 30 damage for each heads' } ] },
    { id: 'volcanic_rock', icon: '🌋', name: 'Volcano', cls: 'brute', hp: 130, retreat: 3, paper: 70, armor: 10,
      ability: 'Rock Solid: Every attack does 10 less to Volcano, Arena or Bench', attacks: [
      { name: 'Magma Burn', dmg: 20, total: 8, min: 4, effect: 'burn', text: "Burns the target: 10 damage at the start of its owner's turns, until it goes to the Bench" },
      { name: 'Eruption', dmg: 100, total: 30, min: 20, effect: 'benchsplash', ownBench: 10, selfDmg: 30, discard: 1, text: 'Also does 10 to every Bench Player on both sides. Then discard 1 card attached to Volcano, and it takes 30' } ] },
    { id: 'cyclops', icon: '👁️', name: 'Cyclops', cls: 'brute', hp: 110, retreat: 2, paper: 50, attacks: [
      { name: 'Boulder Toss', dmg: 40, total: 12, min: 6, target: 'any', text: 'Can hit any opposing Player, Arena or Bench' },
      { name: 'Crushing Grip', dmg: 70, total: 22, min: 12 } ] },

    { id: 'orc', icon: '🐗', name: 'War Orc', cls: 'brute', hp: 110, retreat: 2, paper: 49, benchBoost: 10, boostName: 'War Drums',
      ability: "War Drums: While he is on your Bench, add 10 when your Arena Player's attack does damage", attacks: [
      { name: 'Club Smash', dmg: 40, total: 12, min: 6 },
      { name: 'Warpath', dmg: 50, total: 16, min: 8, effect: 'warpath', text: 'Does 10 more for each of your own Players that is knocked out' } ] },
    { id: 'minotaur', icon: '🐂', name: 'Minotaur', cls: 'brute', hp: 130, retreat: 2, paper: 50, attacks: [
      { name: 'Labyrinth', dmg: 20, total: 8, min: 4, effect: 'noretreat', text: "The target can't retreat on its owner's next turn" },
      { name: 'Bull Rush', dmg: 80, total: 24, min: 14, effect: 'recharge', text: "Minotaur can't attack at all on your next turn" } ] },
    { id: 'frogzilla', icon: '🐸', name: 'Frogzilla', cls: 'brute', hp: 110, retreat: 2, paper: 55, attacks: [
      { name: 'Sticky Tongue', dmg: 20, total: 8, min: 4, effect: 'lure', text: 'First, you may swap an opposing Bench Player into the Arena. This attack then hits that Player' },
      { name: 'City Stomp', dmg: 60, total: 26, min: 20, effect: 'benchsplash', splash: 20, rest: true, text: "Also does 20 to each opposing Bench Player. Can't be used two turns in a row" } ] },
    // Hercules: half god, all muscle
    { id: 'demi_god', icon: '💪', name: 'Demi God', cls: 'brute', hp: 130, retreat: 2, paper: 61, revives: true,
      ability: 'Immortality: The first time he would be knocked out, he stays with 10 HP left instead. Once a game', attacks: [
      { name: 'Vanity Flex', dmg: 10, total: 0, min: 0 },
      { name: 'Hammer Punch', dmg: 40, total: 24, min: 14, perDiscard: 20, minDiscard: 1, text: 'Discard 1 or more of the cards attached to him. Does 40, plus 20 for each card you discard' } ] },

    // ---- Cunning (♠) ----
    { id: 'pirate_gang', icon: '🏴‍☠️', name: 'Pirate Gang', cls: 'cunning', hp: 110, retreat: 1, paper: 54, attacks: [
      { name: 'Plunder', dmg: 20, total: 8, min: 4, effect: 'plunder', selfDmg: 20, rest: true, text: "First, take the highest card attached to the opposing Arena Player and attach it to Pirate Gang. Afterward, Pirate Gang takes 20. Can't be used two turns in a row" },
      { name: 'Cannonball', dmg: 30, total: 20, min: 10, perFoeEnergy: 10, text: 'Does 10 more for each card attached to the target' } ] },
    { id: 'hunchback', icon: '🔔', name: 'Hunchback', cls: 'cunning', hp: 80, retreat: 1, paper: 43, benchArmor: 10,
      ability: 'Sanctuary: While he is on your Bench, attacks do 10 less to each of your Bench Players, Hunchback too', attacks: [
      { name: 'Bell Toll', dmg: 20, total: 6, min: 3, effect: 'noretreat', text: "The target can't retreat on its owner's next turn" },
      { name: 'Ambush', dmg: 50, total: 15, min: 8, flipBonus: 20, text: 'Flip a coin: heads, it does 20 more' } ] },
    { id: 'shapeshifter', icon: '🎭', name: 'Shapeshifter', cls: 'magic', hp: 80, retreat: 1, paper: 45, attacks: [
      { name: 'Claw', dmg: 30, total: 8, min: 4 },
      { name: 'Mimic', dmg: 0, total: 12, min: 6, effect: 'mimic', text: "Use one of the opposing Arena Player's attacks as Shapeshifter's own. You only need the pips for Mimic, but the copied attack's discards and other costs still count" } ] },
    { id: 'grendel', icon: '😈', name: 'Grendel', cls: 'cunning', hp: 90, retreat: 2, paper: 58,
      ability: 'Dread: The first time each opposing Player attacks him, its owner flips a coin: tails, the attack fails and that turn ends', attacks: [
      { name: 'Night Raid', dmg: 20, total: 9, min: 5, effect: 'nightraid', rest: true, text: "First, take 1 card of your choice attached to an opposing Bench Player and attach it to Grendel. Can't be used two turns in a row" },
      { name: 'Rend', dmg: 80, total: 24, min: 14, discard: 2, text: 'Then discard 2 cards attached to Grendel' } ] },

    { id: 'rogue', icon: '🗡️', name: 'Cloaked Stranger', cls: 'cunning', hp: 90, retreat: 1, paper: 43, attacks: [
      { name: 'Smoke Bomb', dmg: 20, total: 8, min: 4, effect: 'smokebomb', text: 'Then you may swap Cloaked Stranger with one of your Bench Players for free' },
      { name: 'Backstab', dmg: 30, total: 12, min: 10, effect: 'backstab', boost: 30, boostDiscard: 1, text: 'If the target already has damage on it, you may discard 1 card attached to Cloaked Stranger to do 30 more' } ] },
    { id: 'reptilian', icon: '🦎', name: 'Reptilian', cls: 'cunning', hp: 100, retreat: 1, paper: 64,
      ability: 'Regrow: Heals 10 at the start of your turn, Arena or Bench', attacks: [
      { name: 'Tail Whip', dmg: 30, total: 9, min: 5 },
      { name: 'Zeitgeist Hypnosis', dmg: 40, total: 16, min: 9, effect: 'curse', text: "The target's next attack does 20 less, whenever that is" } ] },
    // The joker in the pack. Last Laugh: `lastLaugh`.
    { id: 'jester', icon: '🃏', name: 'Jester', cls: 'cunning', hp: 80, retreat: 0, paper: 52, lastLaugh: 30,
      ability: 'Last Laugh: When an attack knocks him out, the attacker takes 30', attacks: [
      { name: 'Juggle', dmg: 0, total: 8, min: 4, effect: 'triplesnap', coins: 3, per: 10, plus: 10, text: 'Does 10. Flip 3 coins: 10 more for each heads' },
      { name: 'Pie in the Face', dmg: 40, total: 14, min: 8, effect: 'dazzle', text: "Flip a coin: heads, the target can't attack on its owner's next turn" } ] },
    { id: 'goblin', icon: '👺', name: 'Goblin', cls: 'cunning', hp: 70, retreat: 1, paper: 33, attacks: [
      { name: 'Pickpocket', dmg: 20, total: 8, min: 4, effect: 'pickpocket', rest: true, text: "Take a random playing card from your opponent's hand and put it in your hand. Can't be used two turns in a row" },
      { name: 'Shiv', dmg: 50, total: 18, min: 10 } ] },
    { id: 'street_rat', icon: '🐀', name: 'Street Rat', cls: 'cunning', hp: 40, retreat: 1, paper: 72,
      ability: 'Dodge: When an attack is aimed at Street Rat, flip a coin: heads, the whole attack misses', attacks: [
      { name: 'Bite', dmg: 10, total: 0, min: 0, effect: 'pestilence', text: "Infects the target: 10 damage at the start of its owner's turns, until it is healed" },
      { name: 'The Plague', dmg: 40, total: 14, min: 8, effect: 'plague', selfKO: true, text: "Infects every opposing Player, Arena and Bench, twice as badly: 20 damage at the start of their owner's turns, until healed. Then Street Rat is knocked out" } ] },

    // ---- Classless (no class suit, no weakness; costs are a total only) ----
    // Zeus has been Lightning Goddess, Sky Daddy and Demi God; the id stays 'lightning_goddess' so saved games keep working.
    // (Demi God is now a separate Brute Player, id 'demi_god'.)
    { id: 'lightning_goddess', icon: '⚡', name: 'Zeus', cls: 'royal', hp: 100, retreat: 1, paper: 44, attacks: [
      { name: 'Static Field', dmg: 20, total: 8, min: 0, effect: 'benchsplash', text: 'Also does 10 to each opposing Bench Player' },
      { name: 'Thunderbolt', dmg: 80, total: 30, min: 0, ownBench: 10, discard: 1, text: 'Also does 10 to each of your own Bench Players. Then discard 1 card attached to Zeus' } ] },
    { id: 'white_wizard', icon: '🧙‍♂️', name: 'White Wizard', cls: 'royal', hp: 90, retreat: 1, paper: 50, heartsDouble: true,
      ability: 'Pure Heart: While he is in your Arena, hearts you discard to heal are worth double, on any of your Players', attacks: [
      { name: 'White Light', dmg: 10, total: 8, min: 0, perHeart: 10, selfHeal: 20, text: 'Does 10 more for each heart attached to him. Then he heals 20' },
      { name: 'Staff of Power', dmg: 60, total: 20, min: 0 } ] },
    { id: 'zombie_barbarian', icon: '🧟', name: 'Zombie', cls: 'royal', hp: 90, retreat: 1, paper: 48, attacks: [
      { name: 'Undead Infection', dmg: 10, total: 10, min: 0, effect: 'pestilence', perHeart: 10, text: "Does 10 more for each heart attached to Zombie. Infects the target: 10 damage at the start of its owner's turns, until it is healed. The first time it goes to the Bench while infected, its whole team is infected" },
      { name: 'Acid Vomit', dmg: 50, total: 25, min: 0, perHeart: 10, text: 'Does 10 more for each heart attached to Zombie' } ] },
    // A new Player, not the old Zombie Barbarian (that id is Zombie's). Blood Feud: `feud: { vs: 'barbarian', n: 30 }`.
    { id: 'undead_barbarian', icon: '💀', name: 'Undead Barbarian', cls: 'royal', hp: 80, retreat: 1, paper: 33, feud: { vs: 'barbarian', n: 30 },
      ability: 'Blood Feud: His attacks do 30 more to the Player named Barbarian', attacks: [
      { name: 'Grave Axe', dmg: 40, total: 12, min: 0 },
      { name: 'Reckless Rampage', dmg: 90, total: 22, min: 0, selfDmg: 40, discard: 1, text: 'Then discard 1 card attached to him, and he takes 40' } ] },
    // The worst Player in the game on purpose: lowest HP, one feeble attack that hurts him too. His one trick is free, and he is good company on the Bench.
    { id: 'village_idiot', icon: '🤪', name: 'Village Idiot', cls: 'royal', hp: 60, retreat: 0, paper: 26, koDraw: 1,
      ability: 'Comic Relief: While he is on your Bench, draw 1 playing card whenever another of your Players is knocked out', attacks: [
      { name: 'Stupid Question', dmg: 10, total: 0, min: 0, effect: 'dazzle', text: "Flip a coin: heads, the target can't attack on its owner's next turn" },
      { name: 'Faceplant', dmg: 30, total: 2, min: 0, selfDmg: 10, text: 'He takes 10 too' } ] },
    // Jolly King was called Good King; the id stays 'good_king' so saved games keep working. He moved from Cunning to Classless.
    { id: 'good_king', icon: '🤴', name: 'Jolly King', cls: 'royal', hp: 100, retreat: 2, paper: 54, attacks: [
      { name: 'Royal Feast', dmg: 0, total: 14, min: 0, effect: 'feast', text: 'Heal 30 on each of your Players, Arena and Bench. Jolly King too' },
      { name: 'Righteous Hand', dmg: 60, total: 22, min: 0 } ] },
    // Tavern Keeper was the Christmas Player Stressed Mom; the id stays 'stressed_mom' so saved games keep working. She is in the regular deck now.
    { id: 'stressed_mom', icon: '🍻', name: 'Tavern Keeper', cls: 'royal', hp: 80, retreat: 1, paper: 45, retreatAura: 1,
      ability: 'On the House: While she is on your Bench, your retreats cost 1 card less', attacks: [
      { name: 'House Stew', dmg: 0, total: 3, min: 0, healAll: 20, healAllPerHeart: 10, rest: true, text: "Heal 20 on each of your Players, Arena and Bench, plus 10 more on each for every heart attached to her. Can't be used two turns in a row" },
      { name: 'Bar Brawl', dmg: 30, total: 24, min: 0, effect: 'benchsplash', splash: 20, perHeart: 10, text: 'Does 10 more for each heart attached to her. Also does 20 to each opposing Bench Player' } ] },
    { id: 'dragon', icon: '🐉', name: 'Dragon', cls: 'royal', hp: 120, retreat: 2, paper: 60, attacks: [
      { name: 'Fire Breath', dmg: 30, total: 10, min: 0, effect: 'burn', text: "Burns the target: 10 damage at the start of its owner's turns, until it goes to the Bench" },
      { name: 'Backdraft', dmg: 110, total: 22, min: 0, charge: true, text: 'Takes two turns. The first use only charges it: no damage, and your turn ends. Use it again on a later turn to do 110. The charge is lost if he leaves the Arena' } ] },
    { id: 'kraken', icon: '🐙', name: 'Kraken', cls: 'royal', hp: 130, retreat: 3, paper: 58, attacks: [
      { name: 'Tentacles', dmg: 20, total: 10, min: 0, effect: 'lure', text: 'First, you may swap an opposing Bench Player into the Arena. This attack then hits that Player' },
      { name: 'Undertow', dmg: 50, total: 28, min: 0, effect: 'undertow', text: "If the target survives, it goes to its Bench and its owner picks another Player to step in. It can't come back to the Arena on its owner's next turn" } ] },
    // ---- Christmas (event: 'xmas'): only in Christmas Tournament games and during the holiday window ----
    { id: 'kraumpus', icon: '👹', name: 'Kraumpus', cls: 'magic', hp: 120, retreat: 2, paper: 59, event: 'xmas_old', attacks: [
      { name: 'Birch Slap', dmg: 30, total: 9, min: 5, effect: 'noretreat', text: "The target can't retreat on its owner's next turn" },
      { name: 'Into the Sack', dmg: 60, total: 20, min: 11, effect: 'lure', text: 'First, you may swap an opposing Bench Player into the Arena. This attack then hits that Player' } ] },
    { id: 'snowman', icon: '☃️', name: 'Abominable Snowman', short: 'Snowman', cls: 'brute', hp: 140, retreat: 2, paper: 65, event: 'xmas_old', attacks: [
      { name: 'Snowball', dmg: 30, total: 10, min: 5, target: 'any', text: 'Can hit any opposing Player, Arena or Bench' },
      { name: 'Deep Freeze', dmg: 50, total: 22, min: 12, effect: 'sleep', frozen: true, text: "Freezes the target. At the start of its owner's turns, flip a coin: heads, it thaws out. Tails, it can't attack that turn" } ] },
    { id: 'grinch', icon: '👿', name: 'Mr Grinch', cls: 'cunning', hp: 90, retreat: 1, paper: 69, event: 'xmas', revives: true, reviveName: 'Change of Heart',
      ability: 'Change of Heart: once per game, when he is knocked out, he comes right back with 10 HP', attacks: [
      { name: 'Garlic Breath', dmg: 40, total: 8, min: 4 },
      { name: 'Steal Christmas', dmg: 0, total: 24, min: 14, effect: 'stealxmas', once: true, text: 'Take the highest card attached to every opposing Player and attach them all to him. Once per game' } ] },
    { id: 'rudolph', icon: '🦌', name: 'Rudolph', cls: 'magic', hp: 80, retreat: 0, paper: 47, event: 'xmas_old', benchBoost: 10, boostName: 'Light the Way',
      ability: "Light the Way: while he is on your Bench, your Arena Player's attacks do 10 more", attacks: [
      { name: 'Red Nose Glare', dmg: 20, total: 6, min: 3 },
      { name: 'Reindeer Games', dmg: 0, total: 14, min: 8, effect: 'triplesnap', coins: 5, per: 20, text: 'Flip 5 coins: 20 damage for each heads' } ] },
    { id: 'xmas_tree', icon: '🎄', name: 'Christmas Tree', cls: 'brute', hp: 110, retreat: 3, paper: 48, event: 'xmas', koActs: 2,
      ability: 'Presents Underneath: when it is knocked out, you draw 2 Activity cards instead of 1', attacks: [
      { name: 'Pine Needles', dmg: 20, total: 8, min: 4, effect: 'benchsplash', text: 'Also does 10 to each opposing Bench Player' },
      { name: 'Timber!', dmg: 80, total: 24, min: 14, effect: 'self30', text: 'Deals 30 to itself' } ] },
    // A stocking stuffer nobody asked for: the biggest HP in the game and one feeble attack
    { id: 'coal', icon: '⚫', name: 'Lump of Coal', cls: 'brute', hp: 200, retreat: 3, paper: 56, event: 'xmas', attacks: [
      { name: 'Disappoint', dmg: 20, total: 3, min: 3 } ] },
    { id: 'sugar_plum', icon: '🧚‍♀️', name: 'Sugar Plum Fairy', cls: 'magic', hp: 60, retreat: 0, paper: 66, event: 'xmas', lullaby: 'Sugar Coma',
      ability: 'Sugar Coma: while she is in the Arena, the opposing Arena Player falls asleep at the start of every turn. It flips a coin: tails, it can\u2019t attack', attacks: [
      { name: 'Sweet Dreams', dmg: 20, total: 0, min: 0 },   // no sleep of its own: Sugar Coma already does that
      { name: 'Pirouette', dmg: 40, total: 14, min: 8, perOwnEnergy: 10, text: 'Does 10 more for each card attached to her' } ] },
    // Run, run, as fast as you can. `slippery: true` (Can't Catch Me): nothing the opponent does can pull him from the Bench into
    // the Arena (a lure, Naughty List, or Follow the Star while they have anyone else to choose), and nothing can stop him retreating.
    { id: 'gingerbread', icon: '🍪🧍', name: 'Gingerbread Man', short: 'Gingerbread', cls: 'cunning', hp: 70, retreat: 1, paper: 50, event: 'xmas', slippery: true,
      ability: "Can't Catch Me: your opponent can't pull him from your Bench into the Arena, and nothing can stop him retreating", attacks: [
      { name: 'Gumdrop Toss', dmg: 30, total: 10, min: 5, target: 'any', text: 'Can hit any opposing Player, Arena or Bench' },
      { name: 'Eat and Run', dmg: 50, total: 15, min: 8, effect: 'smokebomb', swapSay: 'eats and runs', text: 'Then you may swap this Player with one of your Bench Players for free' } ] },
    { id: 'rat_king', icon: '🐭', name: 'Rat King', cls: 'cunning', hp: 100, retreat: 1, paper: 67, event: 'xmas_old', attacks: [
      { name: 'Bad Dreams', dmg: 20, total: 0, min: 0, effect: 'sleep', text: "Puts the target to sleep. At the start of its owner's turns, flip a coin: heads, it wakes up. Tails, it can't attack that turn" },
      { name: 'Pestilence', dmg: 50, total: 16, min: 9, effect: 'pestilence', text: "Infects the target: 10 damage at the start of its owner's turns, until it is healed" } ] },
  ];

  // ---- the Space Bar deck: see the notes at the top ----
  // `paper` here is each Player's win rate over 12,000 computer games (Dec 20, after the attack remix). It only settles ties in the character rankings,
  // like before anyone has played the deck (cardRanks in engine.js).
  // ---- Summer (event: 'summer', Dec 23): six Players of their own that join the Sci-fi deck for the Summer Tournament and in June.
  // They use rules other Players already have. Their ids start with sb_ like the rest of the deck: the database tells a Sci-fi game by that.
  const SUMMER = [
    { id: 'sb_lifeguard', icon: '🛟⛱', name: 'Lifeguard Droid', cls: 'magic', hp: 90, retreat: 1, paper: 45.6, event: 'summer', benchArmor: 10,
      ability: 'On Duty: while it is on your Bench, your Bench Players take 10 less from attacks', attacks: [
      { name: 'Whistle', dmg: 20, total: 8, min: 4, effect: 'noretreat', text: "The target can't retreat on its owner's next turn" },
      { name: 'Rescue Tow', dmg: 50, total: 18, min: 10, effect: 'lure', text: 'First, you may swap an opposing Bench Player into the Arena. This attack then hits that Player' } ] },
    { id: 'sb_sun', icon: '🌞⛱', name: 'The Sun', cls: 'brute', hp: 130, retreat: 3, paper: 57.3, event: 'summer', thorns: 10, immune: ['burn'],
      ability: "Too Hot to Touch: whoever hits it with an attack takes 10, and it can't be burned", attacks: [
      { name: 'Sunburn', dmg: 20, total: 10, min: 5, effect: 'burn', text: "Burns the target: 10 damage at the start of its owner's turns, until it goes to the Bench" },
      { name: 'Solar Flare', dmg: 80, total: 26, min: 14, effect: 'benchsplash', splash: 10, ownBench: 10, text: 'Also does 10 to every Bench Player on both sides' } ] },
    { id: 'sb_mosquito', icon: '🦟⛱', name: 'Mosquito Swarm', cls: 'cunning', hp: 60, retreat: 0, paper: 44, event: 'summer', attacks: [
      { name: 'Itchy Bites', dmg: 10, total: 0, min: 0, effect: 'pestilence', text: "Infects the target: 10 damage at the start of its owner's turns, until it is healed" },
      { name: 'Bloodsucker', dmg: 40, total: 14, min: 8, drain: 20, text: 'Heals them 20 when it does damage' } ] },
    { id: 'sb_ice_cream', icon: '🚚⛱', name: 'Ice Cream Truck', cls: 'royal', hp: 90, retreat: 2, paper: 57.5, event: 'summer', benchMend: 10,
      ability: 'Soft Serve: while it is on your Bench, your Arena Player heals 10 at the start of your turn', attacks: [
      { name: 'Free Samples', dmg: 0, total: 8, min: 0, effect: 'mend', text: 'Heal 30 on your Player with the most damage, Arena or Bench' },
      { name: 'Double Scoop', dmg: 40, total: 20, min: 0, effect: 'sleep', frozen: true, text: "Freezes the target. At the start of its owner's turns, flip a coin: heads, it thaws out. Tails, it can't attack that turn" } ] },
    { id: 'sb_shark', icon: '🦈⛱', name: 'Laser Shark', cls: 'magic', hp: 110, retreat: 1, paper: 45.1, event: 'summer', vsHurt: 20,
      ability: 'Blood in the Water: its attacks do 20 more to a Player that is already damaged', attacks: [
      { name: 'Chomp', dmg: 20, total: 9, min: 5 },
      { name: 'Head Laser', dmg: 50, total: 20, min: 11, target: 'any', text: 'Can hit any opposing Player, Arena or Bench' } ] },
    { id: 'sb_surfer', icon: '🏄⛱', name: 'Surfer Bro', cls: 'brute', hp: 100, retreat: 1, paper: 47.5, event: 'summer', immune: ['sleep'],
      ability: "Up at Dawn: can't be put to sleep", attacks: [
      { name: 'Hang Loose', dmg: 20, total: 8, min: 4, effect: 'smokebomb', swapSay: 'paddles out', text: 'Then you may swap this Player with one of your Bench Players for free' },
      { name: 'Total Wipeout', dmg: 60, total: 20, min: 11, effect: 'benchsplash', text: 'Also does 10 to each opposing Bench Player' } ] },
  ];
  const SPACE = [
    // ---- Tech (♦) ----
    { id: 'sb_ai_overlord', icon: '👾', name: 'AI Overlord', cls: 'magic', hp: 110, retreat: 2, paper: 48.2, event: 'space', attacks: [
      { name: 'Firewall', dmg: 20, total: 8, min: 4, effect: 'shellup', shell: 20, text: "On your opponent's next turn, an attack aimed at this Player does 20 less to it" },
      { name: 'Purge Protocol', dmg: 60, total: 22, min: 12 } ] },
    { id: 'sb_kill_bot', icon: '💀🤖', name: 'Kill Bot', cls: 'magic', hp: 120, retreat: 2, paper: 55.7, event: 'space', immune: ['infect'], vsHurt: 20,
      ability: "Machine Body: can't be infected. Its attacks do 20 more to a Player that is already damaged", attacks: [
      { name: 'Lock On', dmg: 30, total: 8, min: 4 },
      { name: 'Terminate', dmg: 60, total: 20, min: 11 } ] },
    { id: 'sb_battle_mech', icon: '🦿', name: 'Battle Mech', cls: 'magic', hp: 130, retreat: 3, paper: 44.9, event: 'space', attacks: [
      { name: 'Stomp', dmg: 30, total: 10, min: 5, vs: { id: 'sb_kaiju', n: 30 }, text: 'Does 30 more to the Kaiju' },
      { name: 'Missile Barrage', dmg: 80, total: 26, min: 14, effect: 'benchsplash', recharge: true, text: "Also does 10 to each opposing Bench Player. Battle Mech can't attack on its next turn" } ] },
    { id: 'sb_nuclear_reactor', icon: '⚛️', name: 'Nuclear Reactor', cls: 'magic', hp: 120, retreat: 3, paper: 49.2, event: 'space', immune: ['poison'],
      ability: "Lead Shielding: can't be poisoned", attacks: [
      { name: 'Radiation Leak', dmg: 10, total: 8, min: 4, effect: 'poison', alsoSplash: true, text: "10 to every opposing Player. Poisons the Arena Player: 20 damage at the start of its owner's turns, until it goes to the Bench" },
      { name: 'Meltdown', dmg: 80, total: 30, min: 20, effect: 'benchsplash', splash: 20, ownBench: 20, selfDmg: 30, text: 'Also does 20 to every Bench Player on both sides. Deals 30 to itself' } ] },
    { id: 'sb_singularity', icon: '🌀', name: 'The Singularity', cls: 'magic', hp: 90, retreat: 1, paper: 45, event: 'space', attacks: [
      { name: 'Recursive Loop', dmg: 20, total: 8, min: 4, effect: 'tarot', text: 'Draw 1 playing card' },
      { name: 'Runaway Code', dmg: 50, total: 18, min: 10 } ] },
    { id: 'sb_mutant_clones', icon: '👥', name: 'Mutant Clones', cls: 'magic', hp: 60, retreat: 1, paper: 45.1, event: 'space', revives: true, reviveFull: true, reviveName: 'Spare Copy',
      ability: 'Spare Copy: once per game, when they are knocked out, they come right back with full HP', attacks: [
      { name: 'Copy Paste', dmg: 20, total: 6, min: 3, effect: 'twinbite', second: 20, text: 'Does 20 to the opposing Arena Player and 20 to one opposing Bench Player you choose' },
      { name: 'Pile On', dmg: 20, total: 14, min: 8, perBenchCls: { cls: 'magic', n: 10 }, text: 'Does 10 more for each Tech on your Bench' } ] },
    { id: 'sb_cyborg', icon: '🦾', name: 'Cyborg', cls: 'magic', hp: 100, retreat: 2, paper: 52.6, event: 'space', armor: 10,
      ability: 'Armor Plating: takes 10 less damage from every attack', attacks: [
      { name: 'Hydraulic Grip', dmg: 30, total: 9, min: 5, effect: 'noretreat', text: "The target can't retreat on its owner's next turn" },
      { name: 'Arm Cannon', dmg: 60, total: 20, min: 0, target: 'any', text: 'Can hit any opposing Player, Arena or Bench. Any suit pays for it' } ] },
    { id: 'sb_liquid_metal', icon: '🫧', name: 'Liquid Metal', cls: 'magic', hp: 80, retreat: 1, paper: 47.5, event: 'space', recon: 20,
      ability: 'Reconstitute: after he survives an attack, he heals 20 at the start of your next turn', attacks: [
      { name: 'Blade Arm', dmg: 20, total: 8, min: 4, effect: 'smokebomb', swapSay: 'melts away', text: 'Then you may swap this Player with one of your Bench Players for free' },
      { name: 'Copy Protocol', dmg: 0, total: 12, min: 6, effect: 'mimic', text: "Use one of the opposing Arena Player's attacks as Liquid Metal's own. You only need the pips for Copy Protocol, but the copied attack's discards and other costs still count" } ] },
    { id: 'sb_loyal_droid', icon: '🤖🟨', name: 'Loyal Droid', cls: 'magic', hp: 80, retreat: 1, paper: 55.9, event: 'space', benchMend: 10,
      ability: 'Repair Bay: while it is on your Bench, your Arena Player heals 10 at the start of your turn', attacks: [
      { name: 'Patch Up', dmg: 0, total: 8, min: 4, effect: 'mend', healDouble: 'run', text: 'Heal 30 on your Player with the most damage, Arena or Bench. Heals double with a run of 3 attached' },
      { name: 'Tow Cable', dmg: 40, total: 14, min: 8, effect: 'lure', text: 'First, you may swap an opposing Bench Player into the Arena. This attack then hits that Player' } ] },
    // ---- Cosmic (♣) ----
    { id: 'sb_kaiju', icon: '🦖', name: 'Kaiju', cls: 'brute', hp: 130, retreat: 3, paper: 48.7, event: 'space', attacks: [
      { name: 'Tail Swipe', dmg: 30, total: 10, min: 5, effect: 'benchsplash', text: 'Also does 10 to each opposing Bench Player' },
      { name: 'Atomic Roar', dmg: 120, total: 24, min: 14, charge: true, text: 'Takes two turns. The first use only charges it: no damage, and your turn ends. Use it again on a later turn to do 120. The charge is lost if it leaves the Arena' } ] },
    { id: 'sb_comet', icon: '☄️', name: 'Comet', cls: 'brute', hp: 100, retreat: 2, paper: 45.9, event: 'space', armor: 10, immune: ['burn'],
      ability: "Heat Shield: takes 10 less damage from every attack, and can't be burned", attacks: [
      { name: 'Fiery Tail', dmg: 30, total: 10, min: 5, effect: 'burn', text: "Burns the target: 10 damage at the start of its owner's turns, until it goes to the Bench" },
      { name: 'Extinction Event', dmg: 0, total: 24, min: 14, effect: 'extinction', splash: 20, ownBench: 20, selfKO: true, text: 'Knocks out both Arena Players, this one included. Also does 20 to every Bench Player on both sides. Only a shield that blocks all damage, or a dodge, saves the target' } ] },
    { id: 'sb_mothership', icon: '🛸', name: 'Mothership', cls: 'brute', hp: 130, retreat: 3, paper: 53.2, event: 'space',
      ability: 'Command Ship: while it is on your Bench, Little Green Men do 10 more and take 10 less from attacks', attacks: [
      { name: 'Abduction Beam', dmg: 20, total: 9, min: 5, effect: 'pickpocket', rest: true, text: "Take a random playing card from your opponent's hand and put it in your hand. Can't be used two turns in a row" },
      { name: 'Invasion', dmg: 60, total: 22, min: 12, effect: 'benchsplash', splash: 20, text: 'Also does 20 to each opposing Bench Player' } ] },
    { id: 'sb_the_brain', icon: '🧠', name: 'The Brain', cls: 'brute', hp: 80, retreat: 1, paper: 47.6, event: 'space', as: 'gypsy',
      ability: 'All Seeing: when it knocks out the opposing Arena Player, you choose which of their Bench Players steps into the Arena', attacks: [
      { name: 'Mind Blast', dmg: 30, total: 9, min: 5, effect: 'curse', text: "The target's next attack does 20 less, whenever that is" },
      { name: 'Psychic Crush', dmg: 40, total: 18, min: 10, perFace: 20, text: 'Does 20 more for each face card attached (J, Q, K)' } ] },
    { id: 'sb_space_parasite', icon: '🦠', name: 'Space Parasite', cls: 'brute', hp: 60, retreat: 0, paper: 47.9, event: 'space', hidden: true,
      ability: 'Hidden Host: it can\'t be hit by attacks while it is on your Bench', attacks: [
      { name: 'Latch On', dmg: 10, total: 0, min: 0, effect: 'pestilence', text: "Infects the target: 10 damage at the start of its owner's turns, until it is healed" },
      { name: 'Burst Out', dmg: 50, total: 14, min: 8, infectedBonus: 30, text: 'Does 30 more if the target is infected' } ] },
    { id: 'sb_black_hole', icon: '🕳️', name: 'Black Hole', cls: 'brute', hp: 120, retreat: 2, paper: 54.3, event: 'space', attacks: [
      { name: 'Gravity Well', dmg: 20, total: 9, min: 5, effect: 'lure', text: 'First, you may swap an opposing Bench Player into the Arena. This attack then hits that Player' },
      { name: 'Event Horizon', dmg: 50, total: 20, min: 11, foeDiscard: true, text: 'Then discards the highest card attached to the target' } ] },
    { id: 'sb_sand_worm', icon: '🐛', name: 'Giant Sand Worm', cls: 'brute', hp: 130, retreat: 3, paper: 47, event: 'space', immune: ['poison', 'infect', 'burn', 'sleep'],
      ability: "Evolved Immunity: can't be poisoned, infected, burned or put to sleep", attacks: [
      { name: 'Sand Trap', dmg: 20, total: 10, min: 5, effect: 'noretreat', text: "The target can't retreat on its owner's next turn" },
      { name: 'Swallow Whole', dmg: 60, total: 24, min: 14, koHeal: 40, text: 'If it knocks the target out, he heals 40' } ] },
    { id: 'sb_ancient_fungus', icon: '🍄', name: 'Ancient Fungus', cls: 'brute', hp: 110, retreat: 2, paper: 52.4, event: 'space', immune: ['poison', 'infect', 'burn', 'sleep'],
      ability: "Evolved Immunity: can't be poisoned, infected, burned or put to sleep", attacks: [
      { name: 'Spore Cloud', dmg: 10, total: 6, min: 3, effect: 'poison', text: "Poisons the target: 20 damage at the start of its owner's turns, until it goes to the Bench" },
      { name: 'Psilocybin Slam', dmg: 40, total: 15, min: 8, effect: 'sleep', text: "Puts the target to sleep. At the start of its owner's turns, flip a coin: heads, it wakes up. Tails, it can't attack that turn" } ] },
    { id: 'sb_prophecy', icon: '📜', name: 'The Prophecy', cls: 'brute', hp: 100, retreat: 2, paper: 46.7, event: 'space', attacks: [
      { name: 'Foresee', dmg: 0, total: 6, min: 3, effect: 'rally', text: 'Heal 20 on each of your Bench Players' },
      { name: 'Three Omens', dmg: 0, total: 15, min: 8, effect: 'triplesnap', tripsHeads: true, text: 'Flip 3 coins: 30 damage for each heads. With three of a kind attached, all three are heads' } ] },
    // ---- Outlaw (♠) ----
    { id: 'sb_space_cowboy', icon: '🤠', name: 'Space Cowboy', cls: 'cunning', hp: 100, retreat: 1, paper: 51.2, event: 'space', quickDraw: 20,
      ability: 'Quick Draw: his first attack of the game does 20 more damage', attacks: [
      { name: 'Straight Shooter', dmg: 30, total: 8, min: 4 },
      { name: 'Long Shot', dmg: 50, total: 18, min: 10, sflushDouble: true, text: 'Double damage with a straight flush attached (3 in a row, all one suit)' } ] },
    { id: 'sb_bounty_hunter', icon: '🎯', name: 'Bounty Hunter', cls: 'cunning', hp: 100, retreat: 1, paper: 45.9, event: 'space', bounty: 'sb_space_cowboy',
      ability: 'Dead or Alive: when he knocks out the Space Cowboy, you draw an Activity card', attacks: [
      { name: 'Tracking Dart', dmg: 20, total: 8, min: 4, effect: 'mark', text: 'Marks the target: for the rest of the game the Bounty Hunter can attack it, on the Bench or in the Arena' },
      { name: 'Collect', dmg: 40, total: 16, min: 9, markBonus: 30, text: 'Does 30 more to a Player he has marked' } ] },
    { id: 'sb_hacker_kid', icon: '💻', name: 'Hacker Kid', cls: 'cunning', hp: 60, retreat: 0, paper: 46.6, event: 'space', edge: { cls: 'magic', more: 20, less: 20 },
      ability: 'Quantum Encryption: does 20 more to Tech Players and takes 20 less from them', attacks: [
      { name: 'Peek', dmg: 10, total: 0, min: 0, effect: 'tarot', peek: true, text: "Look at your opponent's hand, then draw 1 playing card" },
      { name: 'Ctrl+Z', dmg: 50, total: 14, min: 8, effect: 'undo', text: 'The last card attached to the target goes back to its owner\'s hand' } ] },
    { id: 'sb_time_traveller', icon: '⏱️', name: 'Time Traveller', cls: 'cunning', hp: 80, retreat: 1, paper: 51.5, event: 'space', benchArmor: 10,
      ability: 'Hindsight: while he is on your Bench, your Bench Players take 10 less from attacks', attacks: [
      { name: 'Fast Forward', dmg: 20, total: 6, min: 3, effect: 'tarot', text: 'Draw 1 playing card' },
      { name: 'Rewind', dmg: 40, total: 15, min: 8, effect: 'rewind', healDouble: 'run', text: 'Then heal one of your Players by the damage it took on your opponent\'s last turn. Heals double with a run of 3 attached' } ] },
    { id: 'sb_lab_rat', icon: '🐀⬜', name: 'Lab Rat', cls: 'cunning', hp: 40, retreat: 1, paper: 50.8, event: 'space', as: 'street_rat',
      ability: 'Scurry: whenever an attack is aimed at it, flip a coin; heads, the attack misses completely', attacks: [
      { name: 'Gnaw', dmg: 10, total: 0, min: 0, foeDiscardLow: true, text: 'Then discards the lowest card attached to the target' },
      { name: 'Outbreak', dmg: 20, total: 14, min: 8, effect: 'plague', single: true, once: true, text: "Infects every opposing Player, Arena and Bench: 10 damage at the start of their owner's turns, until healed. Once per game" } ] },
    { id: 'sb_lone_survivor', icon: '👤🟦', name: 'Lone Survivor', cls: 'cunning', hp: 80, retreat: 1, paper: 49.9, event: 'space', lastStand: { more: 20, armor: 20 },
      ability: 'Last of Their Kind: when she is your last Player standing, her attacks do 20 more damage and she takes 20 less', attacks: [
      { name: 'Scavenged Blaster', dmg: 20, total: 6, min: 3, target: 'any', text: 'Can hit any opposing Player, Arena or Bench' },
      { name: 'Nothing Left to Lose', dmg: 50, total: 15, min: 8 } ] },
    { id: 'sb_little_green_men', icon: '👽', name: 'Little Green Men', cls: 'cunning', hp: 70, retreat: 1, paper: 53.9, event: 'space', as: 'ghost', beamOut: true, bond: { with: 'sb_mothership', dmg: 10, armor: 10, name: 'Command Ship' },
      ability: 'Beam Out: when attacked, flip a coin; heads, the attack does no damage and they beam back to your Bench for free', attacks: [
      { name: 'Probe', dmg: 20, total: 6, min: 0 },
      { name: 'Group Hug', dmg: 60, total: 15, min: 8 } ] },
    { id: 'sb_crime_boss', icon: '💰', name: 'Crime Boss', cls: 'cunning', hp: 140, retreat: 3, paper: 48.6, event: 'space', leaveHurt: 40,
      ability: 'No Way Out: whenever he leaves the Arena, in any way, he takes 40 damage', attacks: [
      { name: 'Protection Racket', dmg: 20, total: 10, min: 5, effect: 'racket', text: 'Your opponent discards a card from their hand, or this does 20 more (their choice)' },
      { name: 'Henchmen', dmg: 60, total: 24, min: 14, perBenchCls: { cls: 'cunning', n: 10 }, text: 'Does 10 more for each Outlaw on your Bench' } ] },
    { id: 'sb_space_pirates', icon: '🏴‍☠️', name: 'Space Pirates', cls: 'cunning', hp: 110, retreat: 1, paper: 61.9, event: 'space', attacks: [
      { name: 'Boarding Party', dmg: 20, total: 8, min: 0, effect: 'plunder', selfDmg: 20, rest: true, text: "First, take the highest card attached to the opposing Arena Player and attach it to Space Pirates. Afterward, they take 20. Can't be used two turns in a row" },
      { name: 'Broadside', dmg: 40, total: 20, min: 10, perOwnEnergy: 10, text: 'Does 10 more for each card attached to them' } ] },
    // ---- Crew (no class suit, no weakness; costs are a total only) ----
    { id: 'sb_emperor', icon: '🤴⬛', name: 'Emperor', cls: 'royal', hp: 130, retreat: 2, paper: 50.6, event: 'space', attacks: [
      { name: 'Tribute', dmg: 10, total: 8, min: 0, effect: 'benchsplash', healAll: 10, text: '10 to every opposing Player, and heals 10 on each of your Players' },
      { name: 'Death Sentence', dmg: 20, total: 22, min: 0, perFace: 20, text: 'Does 20 more for each face card attached (J, Q, K)' } ] },
    { id: 'sb_dark_lord', icon: '😈', name: 'Dark Lord', cls: 'royal', hp: 120, retreat: 2, paper: 54.6, event: 'space', feud: { vs: 'sb_chosen_one', n: 30 },
      ability: 'Sworn Enemy: his attacks do 30 more to the Chosen One, his son', attacks: [
      { name: 'Choke Hold', dmg: 30, total: 12, min: 0, effect: 'noretreat', perHeart: 20, text: "Does 20 more for each heart attached to him. The target can't retreat on its owner's next turn" },
      { name: 'Crimson Blade', dmg: 80, total: 22, min: 0, drain: 20, discard: 1, text: 'Heals him 20. Then discard 1 card attached to him' } ] },
    { id: 'sb_chosen_one', icon: '⚔️', name: 'Chosen One', cls: 'royal', hp: 100, retreat: 1, paper: 51.6, event: 'space', bond: { with: 'sb_prophecy', dmg: 20, armor: 20, name: 'Destiny' },
      ability: 'Destiny: while The Prophecy is on your Bench, he does 20 more and takes 20 less from attacks', attacks: [
      { name: 'Deflect', dmg: 20, total: 10, min: 0, effect: 'shellup', text: "On your opponent's next turn, an attack aimed at this Player does 30 less to it" },
      { name: 'Leap of Faith', dmg: 70, total: 20, min: 0, selfDmg: 20, text: 'Deals 20 to himself' } ] },
    { id: 'sb_wise_mentor', icon: '🗡️', name: 'Wise Mentor', cls: 'royal', hp: 90, retreat: 1, paper: 50.8, event: 'space', lesson: 30,
      ability: 'Final Lesson: when he is knocked out, your Arena Player\'s attacks do 30 more on your next turn', attacks: [
      { name: 'Ancient Wisdom', dmg: 0, total: 8, min: 0, effect: 'mend', text: 'Heal 30 on your Player with the most damage, Arena or Bench' },
      { name: 'Mind Trick', dmg: 40, total: 20, min: 0, effect: 'dazzle', text: "Flip a coin: heads, the target can't attack on its owner's next turn" } ] },
    { id: 'sb_rebel_princess', icon: '🥷🟥', name: 'Rebel Princess', cls: 'royal', hp: 90, retreat: 1, paper: 50.2, event: 'space', rally: 30,
      ability: 'Rallying Cry: when one of your Players is knocked out, her next attack does 30 more', attacks: [
      { name: 'Blaster Shot', dmg: 30, total: 8, min: 0, target: 'any', text: 'Can hit any opposing Player, Arena or Bench' },
      { name: 'Hold the Line', dmg: 50, total: 18, min: 0, flushBonus: 30, text: 'Does 30 more with a flush of 3 attached (3 of one suit)' } ] },
    { id: 'sb_fuzzy_sidekick', icon: '🦧', name: 'Fuzzy Sidekick', cls: 'royal', hp: 90, retreat: 2, paper: 52, event: 'space', partners: true,
      ability: 'Partners: once per turn, move 1 attached card between him and any of your Players. It does not use your card play', attacks: [
      { name: 'Bear Hug', dmg: 40, total: 12, min: 0 },
      { name: 'Loyal Fury', dmg: 60, total: 20, min: 0 } ] },
    { id: 'sb_genius_mechanic', icon: '🧑‍🔧', name: 'Genius Mechanic', cls: 'royal', hp: 80, retreat: 1, paper: 53.1, event: 'space', edge: { cls: 'magic', more: 20, less: 20 },
      ability: 'Under the Hood: does 20 more to Tech Players and takes 20 less from them', attacks: [
      { name: 'Overclock', dmg: 0, total: 8, min: 0, effect: 'overclock', boostAlly: 30, text: 'Choose one of your Players: its next attack does 30 more' },
      { name: 'Monkey Wrench', dmg: 50, total: 18, min: 0, healPick: 20, healDouble: 'pair', text: 'Then heal 20 on one of your Players. Heals double with a pair attached' } ] },
    { id: 'sb_rookie_cadet', icon: '🧑‍🚀', name: 'Rookie Cadet', cls: 'royal', hp: 70, retreat: 0, paper: 44.3, event: 'space', attacks: [
      { name: 'Training', dmg: 0, total: 0, min: 0, effect: 'train', text: 'His attack on your next turn does 10 more' },
      { name: 'Lucky Shot', dmg: 0, total: 12, min: 0, effect: 'triplesnap', coins: 1, per: 60, text: 'Flip a coin: heads, 60 damage' } ] },
    { id: 'sb_cantina_owner', icon: '🍸', name: 'Cantina Owner', cls: 'royal', hp: 80, retreat: 1, paper: 44.9, event: 'space', retreatAura: 1,
      ability: 'On the House: while she is on your Bench, your retreats cost 1 card less', attacks: [
      { name: 'House Special', dmg: 0, total: 3, min: 0, healAll: 20, healAllPerHeart: 10, rest: true, text: "Heal 20 on each of your Players, Arena and Bench, plus 10 more on each for every heart attached to her. Can't be used two turns in a row" },
      { name: 'Bar Fight', dmg: 30, total: 24, min: 0, effect: 'benchsplash', splash: 20, perHeart: 10, text: 'Does 10 more for each heart attached to her. Also does 20 to each opposing Bench Player' } ] },
  ];
  PLAYERS.push(...SPACE, ...SUMMER);

  const ACTIVITIES = [
    { id: 'potion', icon: '🧪', name: 'Potion', copies: 3, text: 'Heal all the damage on one of your Players, Arena or Bench. This cures infection too' },
    { id: 'teleport', icon: '📜', name: 'Teleport Scroll', copies: 2, text: 'Swap your Arena Player with one of your Bench Players. Discard nothing. This is your retreat for the turn' },
    { id: 'banish', icon: '🌀', name: 'Banish Hex', copies: 2, text: 'Choose an opposing Bench Player. It swaps places with their Arena Player' },
    { id: 'chest', icon: '💰', name: 'Treasure Chest', copies: 2, text: 'Draw 2 playing cards' },
    { id: 'glove', icon: '🧤', name: "Thieves' Glove", copies: 2, text: "Take a random playing card from your opponent's hand and put it in your hand. Can't be played on the first turn of the game" },
    { id: 'surge', icon: '✨', name: 'Mana Surge', copies: 2, text: 'Make 1 extra card play this turn: attach a playing card, or heal with a heart' },
    { id: 'dispel', icon: '🚫', name: 'Dispel', copies: 2, text: 'Choose 1 card attached to any opposing Player, Arena or Bench. Discard it' },
    { id: 'rage', icon: '🍺', name: 'Rage Draught', copies: 2, text: 'Your attack this turn does 20 more damage' },
    { id: 'crystal', icon: '🔮', name: 'Crystal Ball', copies: 1, text: 'Look at the top 3 cards of the draw pile. Put 1 in your hand and the other 2 back on top in the same order' },
    { id: 'soullink', icon: '🔗', name: 'Soul Link', copies: 1, text: 'Take any number of cards attached to your Players and attach them all to one of your Players' },
    { id: 'mirror', icon: '🪞', name: 'Mirror Shield', copies: 2, text: "Attacks do no damage to your Arena Player on your opponent's next turn. Their other effects still happen" },
    { id: 'phoenix', icon: '🪶', name: 'Phoenix Feather', copies: 1, text: 'Discard 2 hearts from your hand. Put one of your knocked-out Players on your Bench with 30 HP left' },
    { id: 'map', icon: '🗺️', name: 'Treasure Map', copies: 1, text: 'Search the draw pile for any 1 playing card and the Activity pile for any 1 Activity card. Take both, then shuffle both piles' },
    { id: 'loaded', icon: '🪙', name: 'Loaded Coin', copies: 1, text: "For 2 turns (this one and your opponent's next), every coin flip goes your way: yours land heads and your opponent's land tails. Attacks, waking up, Nine Lives, Apparition, Dodge and Dread all count" },
    { id: 'grave', icon: '⚰️', name: 'Grave Robber', copies: 2, text: 'Take any 1 playing card from the discard pile and put it in your hand' },
    { id: 'trap', icon: '🪤', name: 'Booby Trap', copies: 2, text: "Secretly trap your Arena Player. If an attack that does damage is aimed at it on your opponent's next turn, the attacker takes 30. Your opponent can't see the trap" },
  ];

  // ---- Deck skins. The Christmas deck is the regular deck with a few Christmas touches: the Players listed in `players`
  // go by a Christmas name and icon (same HP, costs and rules), and the Christmas-only Players in `only` join the pool.
  // Everyone else, and every Activity card, is as in the Classic deck. A game dealt from it has st.xmas, and each of its
  // Players carries x: 1, so engine.js names it from here (def). `activities` can rename Activity cards the same way
  // (name, icon, and a game log line: {me} the player, {them} the opponent, {a} and {b} the Players or cards named, {n} a number).
  // SEASON: the Christmas deck is dealt in every game started from `from` through `to` (dates in Central time).
  // A window with `yearly` comes back every year: from and to are month and day (601 is June 1).
  // Christmas starts December 5, the earliest day the Christmas Tournament can (the Thursday before the second Sunday; 2026's was December 16 to 25).
  const SEASON = { xmas: { yearly: true, from: 1205, to: 1225, tz: 'America/Chicago', dates: 'December 5 through 25' },
    summer: { yearly: true, from: 601, to: 630, tz: 'America/Chicago', dates: 'June' } };
  // The summer deck (Ruston, Dec 23): the Sci-fi deck in June, and in the Summer Tournament. The same 36 Players, 21 of them in
  // their summer clothes, plus the six in `only` (event: 'summer'). A game dealt from it has st.space and st.summer, and each of
  // its Players carries x: 2. The Activity cards keep their Sci-fi names. Names, icons and attack names are Claude's picks.
  const summer = {
    name: 'Summer',
    players: {
      sb_emperor:          { name: 'Emperor on Vacation', short: 'Emperor', icon: '🤴⬛⛱', attacks: ['Cabana Service', 'Sandcastle Siege'] },
      sb_dark_lord:        { name: 'Sunburned Lord', icon: '😈⛱', ability: 'Family Vacation', attacks: ['Towel Snap', 'Peeling Rage'] },
      sb_sand_worm:        { name: 'Giant Beach Worm', short: 'Beach Worm', icon: '🐛⛱', ability: 'SPF 1000', attacks: ['Sandcastle Trap', 'Swallow the Cooler'] },
      sb_little_green_men: { name: 'Little Green Tourists', icon: '👽⛱', ability: 'Back to the Shade', attacks: ['Splash Fight', 'Group Photo'] },
      sb_cantina_owner:    { name: 'Poolside Bartender', icon: '🍸⛱', ability: 'Happy Hour', attacks: ['Frozen Drinks', 'Cooler Toss'] },
      sb_fuzzy_sidekick:   { name: 'Yeti', icon: '🦧⛱', ability: 'Buddy System', attacks: ['Slushy Hug', 'Summer Shedding'] },
      sb_nuclear_reactor:  { name: 'Bug Zapper', icon: '⚛️⛱', ability: 'Citronella', attacks: ['Buzzing Glow', 'Full Voltage'] },
      sb_prophecy:         { name: 'The Forecast', icon: '📜⛱', attacks: ['Clear Skies', 'Scattered Storms'] },
      sb_kaiju:            { name: 'Sandcastle Kaiju', icon: '🦖⛱', attacks: ['Kick Sand', 'High Tide Roar'] },
      sb_battle_mech:      { name: 'Lawn Monster', icon: '🦿⛱', attacks: ['Mulch', 'Clippings Barrage'] },
      sb_time_traveller:   { name: 'Road Tripper', icon: '⏱️⛱', ability: 'Rearview Mirror', attacks: ['Fast Lane', 'Turn the Van Around'] },
      sb_space_pirates:    { name: 'Seagull Gang', icon: '🏴‍☠️⛱', attacks: ['Snatch a Fry', 'Dive Bomb'] },
      sb_kill_bot:         { name: 'Grill Bot', icon: '💀🤖⛱', ability: 'Fireproof Apron', attacks: ['Preheat', 'Well Done'] },
      sb_crime_boss:       { name: 'Lemonade Racket', icon: '💰⛱', ability: 'Unlicensed Stand', attacks: ['Pay for the Refill', 'Squeeze Play'] },
      sb_genius_mechanic:  { name: 'The AC Guy', icon: '🧑‍🔧⛱', ability: 'Between 8 and 5', attacks: ['Fresh Freon', 'Service Fee'] },
      sb_wise_mentor:      { name: 'Campfire Mentor', icon: '🗡️⛱', ability: 'One Last Ghost Story', attacks: ['Perfect Toast', 'Smoke in Your Eyes'] },
      sb_the_brain:        { name: 'Brain Freeze', icon: '🧠⛱', attacks: ['Cold Snap', 'Sprinkle Storm'] },
      sb_black_hole:       { name: 'Swimming Hole', icon: '🕳️⛱', attacks: ['Rope Swing', 'No Lifeguard on Duty'] },
      sb_lab_rat:          { name: 'Boardwalk Rat', icon: '🐀⬜⛱', attacks: ['Fry Bite', 'Bad Shrimp'] },
      sb_comet:            { name: 'Fireworks Show', icon: '☄️⛱', ability: 'Safe Distance', attacks: ['Sparkler', 'Grand Finale'] },
      sb_space_parasite:   { name: 'Pool Parasite', icon: '🦠⛱', ability: 'Under the Filter', attacks: ['Cling to a Swimmer', 'Come Up for Air'] },
    },
    activities: {},
    only: ['sb_lifeguard', 'sb_sun', 'sb_mosquito', 'sb_ice_cream', 'sb_shark', 'sb_surfer'],
  };
  const xmas = {
    name: 'Christmas',
    players: {
      twin_poppies:     { name: 'Twin Poinsettias', icon: '🌺🟥🌺🟥', attacks: ['Silent Night', 'Double Nip'] },
      siren:            { name: 'Carolers', icon: '🎶', attacks: ['O Come All Ye', 'Off-Key Chorus'] },
      elf:              { name: 'Workshop Elf', icon: '🧝🍬', ability: 'Tune-Up', attacks: ['Toy Repair', 'Candy Cane Hurl'] },
      grendel:          { name: 'Scrooge', icon: '🎩', ability: 'Bah Humbug', attacks: ['Debt Collection', 'Foreclosure'] },
      undead_barbarian: { name: 'Rat King', icon: '🐭', ability: 'Sworn Enemy', attacks: ['Pestilence', 'Royal Tantrum'] },
      good_king:        { name: 'Jolly St Nick', icon: '🎅', attacks: ['Christmas Feast', 'The Bag'] },
      stressed_mom:     { name: 'Stressed Mom', icon: '🤦‍♀️', ability: "Mom's Taxi", attacks: ['Hot Cocoa', 'Anxiety Attack'] },
      kraken:           { name: 'Kraumpus', icon: '👹', attacks: ['Birch Slap', 'Into the Sack'] },
      street_rat:       { name: 'Ugly Sweater', icon: '👕🎄', attacks: ['Scratchy Wool', 'Party Pooper'] },
      barbarian:        { name: 'Nutcracker', icon: '💂', attacks: ['March', 'Shell Crack'] }, // so the Rat King's Sworn Enemy is the Nutcracker
    },
    activities: {},
    only: ['grinch', 'xmas_tree', 'sugar_plum', 'coal'],
    extras: [],
    // Dec 10: the full Christmas deck (every Player and Activity card renamed) was tried and dropped the same day. Its
    // names are kept here, unused, in case any are wanted again: move a line up into `players` or `activities` to use it.
    spare: {
      players: {
        witch:            { name: 'Mrs Claus', icon: '🤶', ability: 'Down the Chimney', attacks: ['Wise Words', 'Rolling Pin'] },
        wizard:           { name: 'Jack Frost', icon: '🥶', attacks: ['Frostbite', 'Cold Front'] },
        pixie:            { name: 'Christmas Angel', icon: '👼', ability: 'Hark!', attacks: ['Glad Tidings', 'Halo Toss'] },
        ghost:            { name: 'Ghost of Christmas Past', short: 'Christmas Past', icon: '👻', ability: 'Thin Air', attacks: ['Rattling Chains', 'Old Regrets'] },
        gypsy:            { name: 'Three Wise Men', icon: '🐫', ability: 'Follow the Star', attacks: ['Star of Wonder', 'Gold or Myrrh'] },
        shapeshifter:     { name: 'Regifter', icon: '🎁', attacks: ['Paper Cut', 'Regift'] },
        poison_oak:       { name: 'Mistletoe', icon: '🌿⚪', ability: 'Prickly', attacks: ['Poison Kiss', 'Holly Slam'] },
        snapping_turtle:  { name: 'Deviled Eggs', icon: '🥚😈', attacks: ['Hard Boiled', 'Flatulence'] },
        volcanic_rock:    { name: 'Yule Log', icon: '🪵', ability: 'Hardwood', attacks: ['Ember', 'Chimney Fire'] },
        cyclops:          { name: 'Abominable Snowman', short: 'Snowman', icon: '☃️😠', attacks: ['Snowball', 'Icy Grip'] },
        orc:              { name: 'Rudolph', icon: '🦌', ability: 'Light the Way', attacks: ['Red Nose Glare', 'Reindeer Games'] },
        minotaur:         { name: 'Holiday Traffic', short: 'Traffic', icon: '🚗', attacks: ['Gridlock', 'Flip the Bird'] },
        frogzilla:        { name: 'Parade Float', icon: '🎈', attacks: ['Candy Toss', 'Runaway Float'] },
        demi_god:         { name: 'Resolution Guy', icon: '🏋️', ability: 'Starts Again Monday', attacks: ['Gym Selfie', 'Protein Punch'] },
        zombie_cat_herd:  { name: 'Christmas Puppy', short: 'Puppy', icon: '🐶🎅', ability: 'Puppy Dog Eyes', attacks: ['Pee on the Floor', 'Chew the Slippers'] },
        pirate_gang:      { name: 'Bad Santa', icon: '🎅⬛', attacks: ['Package Snatch', 'Inappropriate Jokes'] },
        hunchback:        { name: 'Tiny Tim', icon: '🩼', ability: 'God Bless Us', attacks: ['Guilt Trip', 'Spare Change'] },
        rogue:            { name: 'White Elephant', icon: '🐘⚪', attacks: ['Gift Swap', 'Gag Gift'] },
        reptilian:        { name: 'Mall Santa', icon: '🎅👀', ability: 'Beard Glue', attacks: ['Fake Beard', 'Embarrassing Photo'] },
        goblin:           { name: 'Porch Pirate', icon: '📦🏴‍☠️', attacks: ['Doorstep Grab', 'Box Cutter'] },
        street_rat:       { name: 'Snot-Nosed Kid', icon: '🤧', ability: 'Squirmy', attacks: ['Sneeze', 'School Germs'] },
        jester:           { name: 'In-Laws', icon: '👴👵', ability: 'The Last Word', attacks: ['Unsolicited Advice', 'Overstayed Welcome'] },
        lightning_goddess: { name: 'Old Man Winter', icon: '🧙‍♂️🟦', attacks: ['Flurry', 'Whiteout'] },
        white_wizard:     { name: 'Christmas Ham', icon: '🍖', ability: 'Honey Glaze', attacks: ['Second Helping', 'Ham Bone'] },
        zombie_barbarian: { name: 'Drunk Aunt', icon: '🥴', attacks: ['Sloppy Hug', 'Too Much Eggnog'] },
        village_idiot:    { name: 'Ugly Sweater', icon: '👕🎄', ability: 'Conversation Piece', attacks: ['Die Hard Debate', 'Party Pooper'] },
        dragon:           { name: 'Roaring Fireplace', short: 'Fireplace', icon: '🪵🔥', attacks: ['Roasting Chestnuts', 'Backdraft'] },
      },
      activities: {
        potion:   { name: 'Chicken Soup', icon: '🍲', log: '{me} fed {a} some chicken soup. Good as new.' },
        teleport: { name: 'Magic Sleigh', icon: '🛷', log: '{me} called the magic sleigh: {a} rides out, {b} rides in.' },
        banish:   { name: 'Naughty List', icon: '📜', log: "{them}'s {a} was added to the naughty list and hauled into the Arena." },
        chest:    { name: 'Stocking Stuffers', icon: '🧦', log: '{me} dug {n} cards out of the stocking.' },
        glove:    { name: 'Sticky Mittens', icon: '🧤', log: "{me}'s sticky mittens swiped {a} from {them}." },
        surge:    { name: 'Sugar Rush', icon: '🍭', log: '{me} is on a sugar rush: one more card this turn.' },
        dispel:   { name: 'Gift in Fireplace', icon: '🔥', log: "{me} threw {them}'s {a} in the fire." },
        rage:     { name: 'Spiked Eggnog', icon: '🥛', log: '{me} spiked the eggnog: +20 damage this turn.' },
        crystal:  { name: 'Snow Globe', icon: '🔮', log: '{me} shook the snow globe and took a peek.' },
        soullink: { name: 'Gift Exchange', icon: '🔄', log: '{me} held a gift exchange: {n} cards moved to {a}.' },
        mirror:   { name: 'Snow Fort', icon: '🏰', log: '{me} built a snow fort around {a}. Nothing gets through until next turn.' },
        phoenix:  { name: 'Christmas Miracle', icon: '🌟', log: "It's a Christmas miracle! {a} is back on the Bench with 30 HP." },
        map:      { name: 'Letter to Santa', icon: '📬', log: '{me} wrote a letter to Santa and got just what they asked for.' },
        loaded:   { name: 'Chocolate Coin', icon: '🪙', log: '{me} unwrapped a chocolate coin. Every flip goes their way for 2 turns.' },
        grave:    { name: 'Leftovers', icon: '🍗', log: '{me} raided the leftovers and came back with {a}.' },
        trap:     { name: 'Icy Steps', icon: '⚠️', log: "{them}'s {a} slipped on the icy steps and takes 30." },
      },
    },
  };
  // The Space Bar deck's names and icons for the Activity cards (Ruston's picks, Dec 15). Same cards, same rules, same number of each.
  // The icons are our own artwork, emoji/sa-*.svg: each is written as the Classic icon followed by 🛸 (see MAP in emoji.js).
  const SPACE_ACTS = {
    potion: { name: 'Healing Nanobots', icon: '🧪🛸' },
    teleport: { name: 'Wormhole', icon: '📜🛸' },
    banish: { name: 'Airlock Eject', icon: '🌀🛸' },
    chest: { name: 'Cargo Crate', icon: '💰🛸' },
    glove: { name: 'Tractor Beam', icon: '🧤🛸' },
    surge: { name: 'Cold Fusion', icon: '✨🛸' },
    dispel: { name: 'Short Circuit', icon: '🚫🛸' },
    rage: { name: 'Power Pill', icon: '🍺🛸' },
    crystal: { name: 'Telescope', icon: '🔮🛸' },
    soullink: { name: 'Docking Port', icon: '🔗🛸' },
    mirror: { name: 'Invisibility Cloak', icon: '🪞🛸' },
    phoenix: { name: 'Clone Vat', icon: '🪶🛸' },
    map: { name: 'Galaxy Map', icon: '🗺🛸' },
    loaded: { name: 'Lucky Moon Rock', icon: '🪙🛸', text: "For 2 turns (this one and your opponent's next), every coin flip goes your way: yours land heads and your opponent's land tails. Attacks, waking up, Scurry and Beam Out all count" },
    grave: { name: 'Space Junk', icon: '⚰🛸' },
    trap: { name: 'Tripwire', icon: '🪤🛸' },
  };
  const SKINS = { xmas, summer };
  const data = { CLASSES, PLAYERS, ACTIVITIES, SPACE_ACTS, SKINS, SEASON };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.POKERMON_DATA = data;
})(typeof window !== 'undefined' ? window : globalThis);
