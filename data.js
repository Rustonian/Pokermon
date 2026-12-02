// Pokermon card data. Edit this file to change the roster.
// Attack cost: `total` energy attached, at least `min` of it in the Player's class suit.
// Hearts count toward total only. Jokers count as 10 of any suit (including the class suit).
(function (root) {
  const CLASSES = {
    magic:   { name: 'Magic',   suit: 'D', beats: 'brute',   color: '#7c4dff' },
    brute:   { name: 'Brute',   suit: 'C', beats: 'cunning', color: '#d84315' },
    cunning: { name: 'Cunning', suit: 'S', beats: 'magic',   color: '#2e7d32' },
  };

  // effect keys are implemented in engine.js
  const PLAYERS = [
    // ---- Magic (♦) ----
    { id: 'witch', icon: '🧙‍♀️', name: 'Witch', cls: 'magic', hp: 80, retreat: 5, attacks: [
      { name: 'Curse', dmg: 20, total: 6, min: 3, effect: 'curse', text: "Target's next attack does 20 less" },
      { name: 'Brew Blast', dmg: 50, total: 15, min: 8 } ] },
    { id: 'wizard', icon: '🧙', name: 'Wizard', cls: 'magic', hp: 90, retreat: 10, attacks: [
      { name: 'Fireball', dmg: 50, total: 15, min: 8 },
      { name: 'Arcane Storm', dmg: 70, total: 22, min: 12 } ] },
    { id: 'zombie_barbarian', icon: '💀', name: 'Zombie Barbarian', cls: 'magic', hp: 90, retreat: 10,
      ability: 'Blood Feud: does 30 more damage to Barbarian', attacks: [
      { name: 'Grave Axe', dmg: 40, total: 12, min: 6 },
      { name: 'Bone Fury', dmg: 70, total: 20, min: 12 } ] },
    { id: 'twin_poppies', icon: '🌺', name: 'Twin Poppies', cls: 'magic', hp: 80, retreat: 5, attacks: [
      { name: 'Lullaby', dmg: 10, total: 6, min: 3, effect: 'sleep', text: 'Target falls asleep: each turn it flips a coin, tails it can\u2019t attack' },
      { name: 'Twin Bite', dmg: 30, total: 15, min: 8, effect: 'twinbite', text: '30 to the Arena Player and 20 to any other opposing Player' } ] },
    { id: 'lightning_goddess', icon: '⚡', name: 'Lightning Goddess', cls: 'magic', hp: 100, retreat: 10, attacks: [
      { name: 'Static Field', dmg: 20, total: 8, min: 4, effect: 'benchsplash', text: 'Also 10 to each opposing Bench Player' },
      { name: 'Thunderbolt', dmg: 80, total: 24, min: 14, effect: 'discard5', text: 'Then discard 5 worth of her energy' } ] },

    // ---- Brute (♣) ----
    { id: 'barbarian', icon: '🪓', name: 'Barbarian', cls: 'brute', hp: 100, retreat: 10, attacks: [
      { name: 'Axe Swing', dmg: 40, total: 12, min: 6 },
      { name: 'Berserk', dmg: 70, total: 20, min: 12, effect: 'self20', text: 'Deals 20 to itself' } ] },
    { id: 'poison_oak', icon: '🌿', name: 'Poison Oak', cls: 'brute', hp: 110, retreat: 15, attacks: [
      { name: 'Rash', dmg: 20, total: 6, min: 3, effect: 'poison', text: 'Poison: 10 damage each turn until it retreats' },
      { name: 'Bramble Slam', dmg: 60, total: 18, min: 10 } ] },
    { id: 'zombie_cat_herd', icon: '🐈‍⬛', name: 'Zombie Cat Herd', cls: 'brute', hp: 90, retreat: 10,
      ability: 'Nine Lives: once per game, when knocked out, flip a coin; heads, survive with 10 HP', attacks: [
      { name: 'Scratch Swarm', dmg: 20, total: 6, min: 3 },
      { name: 'Feral Pounce', dmg: 50, total: 15, min: 8 } ] },
    { id: 'snapping_turtle', icon: '🐢', name: 'Three-Headed Snapping Turtle', short: '3-Head Turtle', cls: 'brute', hp: 120, retreat: 20, attacks: [
      { name: 'Shell Up', dmg: 10, total: 6, min: 3, effect: 'shellup', text: 'Takes 30 less damage next turn' },
      { name: 'Triple Snap', dmg: 0, total: 15, min: 8, effect: 'triplesnap', text: 'Flip 3 coins: 30 damage per heads' } ] },
    { id: 'volcanic_rock', icon: '🌋', name: 'Volcanic Rock', cls: 'brute', hp: 150, retreat: 25, attacks: [
      { name: 'Magma Burn', dmg: 20, total: 8, min: 4, effect: 'burn', text: 'Burn: 10 damage each turn until it retreats' },
      { name: 'Eruption', dmg: 100, total: 32, min: 20, effect: 'self30', text: 'Deals 30 to itself' } ] },
    { id: 'cyclops', icon: '👁️', name: 'Cyclops', cls: 'brute', hp: 110, retreat: 15, attacks: [
      { name: 'Boulder Toss', dmg: 40, total: 12, min: 6, target: 'any', text: 'Can hit any opposing Player, Bench included' },
      { name: 'Crushing Grip', dmg: 70, total: 22, min: 12 } ] },

    // ---- Cunning (♠) ----
    { id: 'pirate_gang', icon: '🏴‍☠️', name: 'Mutant Pirate Gang', short: 'Pirate Gang', cls: 'cunning', hp: 100, retreat: 10, attacks: [
      { name: 'Plunder', dmg: 20, total: 8, min: 4, effect: 'plunder', text: 'Move 1 energy card from the opposing Arena Player to this one' },
      { name: 'Broadside', dmg: 60, total: 18, min: 10 } ] },
    { id: 'hunchback', icon: '🔔', name: 'Hunchback', cls: 'cunning', hp: 80, retreat: 5, attacks: [
      { name: 'Bell Toll', dmg: 20, total: 6, min: 3, effect: 'noretreat', text: "Target can't retreat next turn" },
      { name: 'Ambush', dmg: 50, total: 15, min: 8 } ] },
    { id: 'shapeshifter', icon: '🎭', name: 'Shapeshifter', cls: 'cunning', hp: 80, retreat: 5, attacks: [
      { name: 'Claw', dmg: 30, total: 8, min: 4 },
      { name: 'Mimic', dmg: 0, total: 12, min: 6, effect: 'mimic', text: "Use any one of the opposing Arena Player's attacks" } ] },
    { id: 'grendel', icon: '👹', name: 'Grendel', cls: 'cunning', hp: 120, retreat: 15, attacks: [
      { name: 'Night Raid', dmg: 30, total: 9, min: 5, effect: 'nightraid', text: 'Opponent discards a random card from their hand' },
      { name: 'Rend', dmg: 80, total: 24, min: 14 } ] },
  ];

  const ACTIVITIES = [
    { id: 'potion', icon: '🧪', name: 'Potion', copies: 3, text: 'Heal 30 on any of your Players' },
    { id: 'teleport', icon: '📜', name: 'Teleport Scroll', copies: 2, text: 'Swap your Arena Player with a Bench Player for free' },
    { id: 'banish', icon: '🌀', name: 'Banish Hex', copies: 2, text: 'Choose an opposing Bench Player; it swaps into their Arena' },
    { id: 'chest', icon: '💰', name: 'Treasure Chest', copies: 2, text: 'Draw 2 playing cards' },
    { id: 'glove', icon: '🧤', name: "Thieves' Glove", copies: 2, text: "Take a random card from your opponent's hand" },
    { id: 'surge', icon: '✨', name: 'Mana Surge', copies: 2, text: 'Attach one extra card this turn' },
    { id: 'dispel', icon: '🚫', name: 'Dispel', copies: 2, text: 'Discard 1 energy card from any opposing Player' },
    { id: 'rage', icon: '🍺', name: 'Rage Draught', copies: 2, text: 'Your attack this turn does 20 more damage' },
    { id: 'crystal', icon: '🔮', name: 'Crystal Ball', copies: 1, text: 'Look at the top 3 cards of the draw pile; take 1' },
    { id: 'soullink', icon: '🔗', name: 'Soul Link', copies: 1, text: 'Move energy cards between your own Players' },
    { id: 'mirror', icon: '🪞', name: 'Mirror Shield', copies: 2, text: "Discard any card from your hand: prevent all damage to your Arena Player on your opponent's next turn" },
    { id: 'phoenix', icon: '🪶', name: 'Phoenix Feather', copies: 1, text: 'Discard 2 hearts: return one knocked-out Player to your Bench with 30 HP' },
  ];

  const data = { CLASSES, PLAYERS, ACTIVITIES };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.POKERMON_DATA = data;
})(typeof window !== 'undefined' ? window : globalThis);
