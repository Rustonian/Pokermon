// Pokermon card data. Edit this file to change the roster.
// Attack cost: `total` energy attached, at least `min` of it in the Player's class suit.
// Hearts count toward total only. Jokers count as 10 of any suit (including the class suit).
// Anything that is paid by discarding is counted in whole cards, never points: `retreat` is the number of
// attached cards to discard, and an attack with `discard: n` discards n attached cards after it resolves
// (`discardClass: true` means they must be class-suit cards). `selfDmg: n` is recoil. `boost` with `boostDiscard: n`
// is extra damage the player may buy by discarding n attached cards (Backstab: only on an already damaged target).
// `perFoeEnergy: n` is n extra damage for every energy card attached to the target (Cannonball).
// `flipBonus: n` flips a coin for n extra damage on heads (Ambush).
// `benchTeleport: true` (Dark Mage) lets a Player on the Bench swap into the Arena for free, as the turn's retreat.
(function (root) {
  const CLASSES = {
    magic:   { name: 'Magic',   suit: 'D', beats: 'brute',   color: '#7c4dff' },
    brute:   { name: 'Brute',   suit: 'C', beats: 'cunning', color: '#d84315' },
    cunning: { name: 'Cunning', suit: 'S', beats: 'magic',   color: '#2e7d32' },
    royal:   { name: 'Royal',   suit: 'H', beats: null,      color: '#f2c14e' }, // heart Royals: costs are a total only, no weakness
  };

  // effect keys are implemented in engine.js
  const PLAYERS = [
    // ---- Magic (♦) ----
    { id: 'witch', icon: '🧙‍♀️', name: 'Dark Mage', cls: 'magic', hp: 80, retreat: 0, benchTeleport: true,
      ability: 'Teleport: once per turn, while she is on your Bench, she can swap into the Arena for free. It takes the place of your retreat', attacks: [
      { name: 'Curse Words', dmg: 20, total: 6, min: 3, effect: 'curse', text: "Target's next attack does 20 less" },
      { name: 'Insidious Beam', dmg: 50, total: 15, min: 8 } ] },
    { id: 'wizard', icon: '🧙', name: 'Dark Wizard', cls: 'magic', hp: 90, retreat: 1, attacks: [
      { name: 'Fireball', dmg: 50, total: 15, min: 8 },
      { name: 'Arcane Storm', dmg: 70, total: 22, min: 12 } ] },
    { id: 'twin_poppies', icon: '🌺', name: 'Twin Poppies', cls: 'magic', hp: 80, retreat: 1, attacks: [
      { name: 'Lullaby', dmg: 10, total: 6, min: 3, effect: 'sleep', text: 'Target falls asleep: each turn it flips a coin, tails it can\u2019t attack' },
      { name: 'Twin Bite', dmg: 30, total: 15, min: 8, effect: 'twinbite', text: '30 to the Arena Player and 20 to any other opposing Player' } ] },

    { id: 'pixie', icon: '🧚', name: 'Pixie', cls: 'magic', hp: 60, retreat: 0,
      ability: 'Revival: once per game, when she is knocked out, she comes right back with 10 HP', attacks: [
      { name: 'Pixie Dust', dmg: 0, total: 0, min: 0, effect: 'rally', text: 'Heal 20 on each of your Bench Players' },
      { name: 'Tiny Punch', dmg: 40, total: 5, min: 5 } ] },
    { id: 'ghost', icon: '👻', name: 'Ghost', cls: 'magic', hp: 70, retreat: 1,
      ability: 'Apparition: when attacked, flip a coin; heads, the attack does no damage', attacks: [
      { name: 'Haunt', dmg: 30, total: 9, min: 5, target: 'any', text: 'Can hit any opposing Player, Bench included' },
      { name: 'Possession', dmg: 0, total: 0, min: 0, effect: 'possess', text: "Choose one of the opposing Arena Player's attacks: it can't be used while that Player stays in the Arena. Works once on each opposing Player" } ] },
    { id: 'siren', icon: '🧜‍♀️', name: 'Siren', cls: 'magic', hp: 90, retreat: 1, attacks: [
      { name: 'Siren Song', dmg: 20, total: 9, min: 5, effect: 'lure', text: 'First, you may pull an opposing Bench Player into the Arena' },
      { name: 'Drowning Wave', dmg: 60, total: 18, min: 10 } ] },

    // ---- Brute (♣) ----
    { id: 'barbarian', icon: '🪓', name: 'Barbarian', cls: 'brute', hp: 100, retreat: 1, attacks: [
      { name: 'Axe Swing', dmg: 40, total: 12, min: 6 },
      { name: 'Berserk', dmg: 70, total: 20, min: 12, effect: 'self20', text: 'Deals 20 to itself' } ] },
    { id: 'poison_oak', icon: '🌿', name: 'Poison Oak', cls: 'brute', hp: 110, retreat: 2, attacks: [
      { name: 'Rash', dmg: 20, total: 6, min: 3, effect: 'poison', text: 'Poison: 10 damage each turn until it retreats' },
      { name: 'Bramble Slam', dmg: 60, total: 18, min: 10 } ] },
    { id: 'zombie_cat_herd', icon: '🐈‍⬛', name: 'Feral Cats', cls: 'cunning', hp: 90, retreat: 1,
      ability: 'Nine Lives: every time it is knocked out, flip a coin; heads, it survives with 10 HP', attacks: [
      { name: 'Cat Scratch Fever', dmg: 20, total: 6, min: 3 },
      { name: 'Feral Pounce', dmg: 50, total: 15, min: 8 } ] },
    { id: 'snapping_turtle', icon: '🐢', name: 'Giant Turtle', cls: 'brute', hp: 120, retreat: 2, attacks: [
      { name: 'Shell Up', dmg: 10, total: 6, min: 3, effect: 'shellup', text: 'Takes 30 less damage next turn' },
      { name: 'Triple Snap', dmg: 0, total: 15, min: 8, effect: 'triplesnap', text: 'Flip 3 coins: 30 damage per heads' } ] },
    { id: 'volcanic_rock', icon: '🌋', name: 'Volcanic Rock', cls: 'brute', hp: 150, retreat: 3, attacks: [
      { name: 'Magma Burn', dmg: 20, total: 8, min: 4, effect: 'burn', text: 'Burn: 10 damage each turn until it retreats' },
      { name: 'Eruption', dmg: 100, total: 32, min: 20, effect: 'self30', discard: 1, discardClass: true, text: 'Deals 30 to itself. Then discard 1 ♣ energy card' } ] },
    { id: 'cyclops', icon: '👁️', name: 'Cyclops', cls: 'brute', hp: 110, retreat: 2, attacks: [
      { name: 'Boulder Toss', dmg: 40, total: 12, min: 6, target: 'any', text: 'Can hit any opposing Player, Bench included' },
      { name: 'Crushing Grip', dmg: 70, total: 22, min: 12 } ] },

    { id: 'orc', icon: '🐗', name: 'War Orc', cls: 'brute', hp: 110, retreat: 2, attacks: [
      { name: 'Club Smash', dmg: 40, total: 12, min: 6 },
      { name: 'Warpath', dmg: 50, total: 16, min: 8, effect: 'warpath', text: 'Does 10 more for each of your knocked-out Players' } ] },
    { id: 'minotaur', icon: '🐂', name: 'Minotaur', cls: 'brute', hp: 130, retreat: 2, attacks: [
      { name: 'Labyrinth', dmg: 20, total: 8, min: 4, effect: 'noretreat', text: "Target can't retreat next turn" },
      { name: 'Bull Rush', dmg: 80, total: 24, min: 14, effect: 'recharge', text: "Minotaur can't attack on his next turn" } ] },

    // ---- Cunning (♠) ----
    { id: 'pirate_gang', icon: '🏴‍☠️', name: 'Pirate Gang', cls: 'cunning', hp: 110, retreat: 1, attacks: [
      { name: 'Plunder', dmg: 20, total: 8, min: 4, effect: 'plunder', selfDmg: 20, text: 'Move 1 energy card from the opposing Arena Player to this one. Deals 20 to itself' },
      { name: 'Cannonball', dmg: 40, total: 20, min: 10, perFoeEnergy: 10, text: 'Does 10 more for every energy card attached to the target' } ] },
    { id: 'hunchback', icon: '🔔', name: 'Hunchback', cls: 'cunning', hp: 80, retreat: 1, attacks: [
      { name: 'Bell Toll', dmg: 20, total: 6, min: 3, effect: 'noretreat', text: "Target can't retreat next turn" },
      { name: 'Ambush', dmg: 50, total: 15, min: 8, flipBonus: 20, text: 'Flip a coin: heads, it does 20 more' } ] },
    { id: 'shapeshifter', icon: '🎭', name: 'Shapeshifter', cls: 'magic', hp: 80, retreat: 1, attacks: [
      { name: 'Claw', dmg: 30, total: 8, min: 4 },
      { name: 'Mimic', dmg: 0, total: 12, min: 6, effect: 'mimic', text: "Use any one of the opposing Arena Player's attacks" } ] },
    { id: 'grendel', icon: '👹', name: 'Grendel', cls: 'cunning', hp: 120, retreat: 2, attacks: [
      { name: 'Night Raid', dmg: 30, total: 9, min: 5, effect: 'nightraid', text: 'Opponent discards a random card from their hand' },
      { name: 'Rend', dmg: 80, total: 24, min: 14, discard: 2, text: 'Then discard 2 energy cards' } ] },

    { id: 'rogue', icon: '🗡️', name: 'Cloaked Stranger', cls: 'cunning', hp: 90, retreat: 1, attacks: [
      { name: 'Smoke Bomb', dmg: 20, total: 8, min: 4, effect: 'smokebomb', text: 'Then you may swap with one of your Bench Players for free' },
      { name: 'Backstab', dmg: 30, total: 12, min: 10, effect: 'backstab', boost: 30, boostDiscard: 1, text: 'If the target is already damaged, you may discard 1 energy card to do 30 more' } ] },
    { id: 'reptilian', icon: '🦎', name: 'Reptilian', cls: 'cunning', hp: 100, retreat: 1,
      ability: 'Regrow: heals 10 at the start of your turn', attacks: [
      { name: 'Tail Whip', dmg: 30, total: 9, min: 5 },
      { name: 'Zeitgeist Hypnosis', dmg: 50, total: 16, min: 9, effect: 'curse', text: "Target's next attack does 20 less" } ] },
    // Oracle was called Gypsy; the id stays 'gypsy' so saved games keep working
    { id: 'gypsy', icon: '🔮', name: 'Oracle', cls: 'cunning', hp: 80, retreat: 1,
      ability: 'Foresight: when she knocks out the opposing Arena Player, you choose which of their Bench Players steps into the Arena', attacks: [
      { name: 'Tarot Reading', dmg: 20, total: 6, min: 3, effect: 'tarot', text: 'Draw a card' },
      { name: 'Twist of Fate', dmg: 0, total: 15, min: 8, effect: 'fate', text: 'Flip 2 coins: 40 damage per heads' } ] },

    // ---- Classless (no class suit, no weakness; costs are a total only) ----
    { id: 'lightning_goddess', icon: '⚡', name: 'Sky Daddy', cls: 'royal', hp: 100, retreat: 1, attacks: [
      { name: 'Static Field', dmg: 20, total: 8, min: 0, effect: 'benchsplash', text: 'Also 10 to each opposing Bench Player' },
      { name: 'Thunderbolt', dmg: 80, total: 30, min: 0, ownBench: 10, discard: 1, text: 'Also 10 to each of your own Bench Players. Then discard 1 energy card' } ] },
    { id: 'white_wizard', icon: '🪄', name: 'White Wizard', cls: 'royal', hp: 90, retreat: 1, attacks: [
      { name: 'Healing Light', dmg: 0, total: 8, min: 0, effect: 'mend', text: 'Heal 30 on your most damaged Player' },
      { name: 'White Fire', dmg: 60, total: 20, min: 0 } ] },
    { id: 'goblin', icon: '👺', name: 'Goblin', cls: 'royal', hp: 70, retreat: 1, attacks: [
      { name: 'Pickpocket', dmg: 20, total: 8, min: 0, effect: 'pickpocket', text: "Take a random card from your opponent's hand" },
      { name: 'Shiv', dmg: 40, total: 18, min: 0 } ] },
    { id: 'zombie_barbarian', icon: '💀', name: 'Zombie', cls: 'royal', hp: 90, retreat: 1, attacks: [
      { name: 'Undead Infection', dmg: 10, total: 10, min: 0, effect: 'infect', perHeart: 10, text: 'Does 10 more for every heart card attached to him. Infects the target: 10 damage every turn until it is knocked out. Only a Potion cures it' },
      { name: 'Acid Vomit', dmg: 50, total: 25, min: 0, perHeart: 10, selfPerHeart: 10, text: 'Does 10 more for every heart card attached to him, and deals 10 to himself for each one too' } ] },

    // ---- Royals (face cards) ----
    // Jacks are dealt like other Players. Queens and Kings are cards in the draw deck:
    // play one on a Jack (or Queen) of ANY suit to Ascend it. The new suit sets its class.
    { id: 'jack_d', icon: '🃏', name: 'Jack of Magic', royal: 'J', suit: 'D', cls: 'magic', hp: 80, retreat: 1, attacks: [
      { name: 'Card Trick', dmg: 20, total: 6, min: 3, effect: 'nightraid', text: 'Opponent discards a random card from their hand' },
      { name: 'Arcane Slash', dmg: 50, total: 15, min: 8 } ] },
    { id: 'queen_d', icon: '👸', name: 'Queen of Magic', royal: 'Q', suit: 'D', cls: 'magic', hp: 100, retreat: 1, attacks: [
      { name: 'Royal Decree', dmg: 30, total: 9, min: 5, effect: 'decree', text: "Opponent can't play Activity cards next turn" },
      { name: 'Starfall', dmg: 70, total: 22, min: 12 } ] },
    { id: 'king_d', icon: '🤴', name: 'King of Magic', royal: 'K', suit: 'D', cls: 'magic', hp: 130, retreat: 2,
      ability: 'Command: when he Ascends, draw 2 cards', attacks: [
      { name: 'Hex Bolt', dmg: 50, total: 14, min: 8 },
      { name: 'Sovereign Blast', dmg: 100, total: 28, min: 16 } ] },

    { id: 'jack_c', icon: '🃏', name: 'Jack of Brute', royal: 'J', suit: 'C', cls: 'brute', hp: 80, retreat: 1,
      ability: 'Shield Wall: takes 10 less damage from every attack', attacks: [
      { name: 'Lance', dmg: 40, total: 12, min: 6 } ] },
    { id: 'queen_c', icon: '👸', name: 'Queen of Brute', royal: 'Q', suit: 'C', cls: 'brute', hp: 110, retreat: 1, attacks: [
      { name: 'Rally', dmg: 20, total: 6, min: 3, effect: 'rally', text: 'Heal 20 on each of your Bench Players' },
      { name: 'Warhammer', dmg: 70, total: 20, min: 12 } ] },
    { id: 'king_c', icon: '🤴', name: 'King of Brute', royal: 'K', suit: 'C', cls: 'brute', hp: 150, retreat: 2,
      ability: 'Iron Will: once per game, survives a knockout with 10 HP', attacks: [
      { name: 'Shield Bash', dmg: 50, total: 14, min: 8 },
      { name: 'Conquer', dmg: 100, total: 28, min: 16 } ] },

    { id: 'jack_s', icon: '🃏', name: 'Jack of Cunning', royal: 'J', suit: 'S', cls: 'cunning', hp: 70, retreat: 0, attacks: [
      { name: 'Dagger Throw', dmg: 30, total: 8, min: 4, target: 'any', text: 'Can hit any opposing Player, Bench included' } ] },
    { id: 'queen_s', icon: '👸', name: 'Queen of Cunning', royal: 'Q', suit: 'S', cls: 'cunning', hp: 100, retreat: 1, attacks: [
      { name: 'Poison Kiss', dmg: 30, total: 9, min: 5, effect: 'poison', text: 'Poison: 10 damage each turn until it retreats' },
      { name: 'Eclipse', dmg: 70, total: 20, min: 12 } ] },
    { id: 'king_s', icon: '🤴', name: 'King of Cunning', royal: 'K', suit: 'S', cls: 'cunning', hp: 130, retreat: 2, attacks: [
      { name: 'Usurp', dmg: 20, total: 8, min: 4, effect: 'usurp', text: 'Move 1 energy card from the opposing Arena Player to him' },
      { name: 'Doom', dmg: 100, total: 28, min: 16 } ] },

    { id: 'jack_h', icon: '🃏', name: 'Jack of Hearts', royal: 'J', suit: 'H', cls: 'royal', hp: 80, retreat: 1, attacks: [
      { name: 'Mend', dmg: 0, total: 8, min: 0, effect: 'mend', text: 'Heal 30 on your most damaged Player' },
      { name: 'Kind Blow', dmg: 30, total: 9, min: 0 } ] },
    { id: 'queen_h', icon: '👸', name: 'Queen of Hearts', royal: 'Q', suit: 'H', cls: 'royal', hp: 100, retreat: 1,
      ability: 'Grace: while she is in play, your heart heals heal 10 more', attacks: [
      { name: 'Heartstrike', dmg: 50, total: 16, min: 0 } ] },
    { id: 'king_h', icon: '🤴', name: 'King of Hearts', royal: 'K', suit: 'H', cls: 'royal', hp: 130, retreat: 2, attacks: [
      { name: 'Royal Feast', dmg: 0, total: 12, min: 0, effect: 'feast', text: 'Heal 30 on each of your Players' },
      { name: 'Crown Strike', dmg: 80, total: 24, min: 0 } ] },
  ];

  const ACTIVITIES = [
    { id: 'potion', icon: '🧪', name: 'Potion', copies: 3, text: 'Fully heal any one of your Players and cure its infection' },
    { id: 'teleport', icon: '📜', name: 'Teleport Scroll', copies: 2, text: 'Swap your Arena Player with a Bench Player for free' },
    { id: 'banish', icon: '🌀', name: 'Banish Hex', copies: 2, text: 'Choose an opposing Bench Player; it swaps into their Arena' },
    { id: 'chest', icon: '💰', name: 'Treasure Chest', copies: 2, text: 'Draw 2 playing cards' },
    { id: 'glove', icon: '🧤', name: "Thieves' Glove", copies: 2, text: "Take a random card from your opponent's hand. Can't be played on the first turn of the game" },
    { id: 'surge', icon: '✨', name: 'Mana Surge', copies: 2, text: 'Attach one extra card this turn' },
    { id: 'dispel', icon: '🚫', name: 'Dispel', copies: 2, text: 'Discard 1 energy card from any opposing Player' },
    { id: 'rage', icon: '🍺', name: 'Rage Draught', copies: 2, text: 'Your attack this turn does 20 more damage' },
    { id: 'crystal', icon: '🔮', name: 'Crystal Ball', copies: 1, text: 'Look at the top 3 cards of the draw pile; take 1' },
    { id: 'soullink', icon: '🔗', name: 'Soul Link', copies: 1, text: 'Move energy cards between your own Players' },
    { id: 'mirror', icon: '🪞', name: 'Mirror Shield', copies: 2, text: "Discard any card from your hand: prevent all damage to your Arena Player on your opponent's next turn" },
    { id: 'phoenix', icon: '🪶', name: 'Phoenix Feather', copies: 1, text: 'Discard 2 hearts: return one knocked-out Player to your Bench with 30 HP' },
    { id: 'map', icon: '🗺️', name: 'Treasure Map', copies: 1, text: 'Search the draw pile for any 1 playing card and the Activity pile for any 1 Activity card. Take both, then shuffle both piles' },
    { id: 'coronation', icon: '👑', name: 'Coronation', copies: 1, text: 'Crown any one of your Players as a Queen or King from your hand. Uses up that Queen or King, and you sacrifice 2 more cards from your hand. Its energy cards stay on. Fully heals it and ends your turn (no attack)' },
    { id: 'loaded', icon: '🪙', name: 'Loaded Coin', copies: 1, text: "For 2 turns (this one and your opponent's next), every coin flip of yours lands heads: attacks, waking up, Nine Lives and Ghost's Apparition" },
    { id: 'grave', icon: '⚰️', name: 'Grave Robber', copies: 2, text: 'Take any 1 playing card from the discard pile' },
    { id: 'trap', icon: '🪤', name: 'Booby Trap', copies: 2, text: "Trap your Arena Player: on your opponent's next turn, a Player that attacks it takes 30" },
  ];

  const data = { CLASSES, PLAYERS, ACTIVITIES };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.POKERMON_DATA = data;
})(typeof window !== 'undefined' ? window : globalThis);
