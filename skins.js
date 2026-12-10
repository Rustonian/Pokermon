// Motley52 deck skins: other names and icons for the same cards. One deck, several looks.
// Nothing here changes the rules and the game does not deal from it yet: for now it only feeds the admin
// preview of the Christmas deck (showXmasDeck in app.js). Card stats and rules stay in data.js.
//
// xmas.players: for each Player id in the regular deck, its Christmas name and icon, its ability's Christmas name
//               (when it has an ability) and its attacks' Christmas names, in the same order as data.js.
// xmas.only:    ids of the Christmas-only Players already in data.js that stay Christmas-only.
// xmas.extras:  Christmas-only Players that are planned but not built yet, written the way data.js writes a Player.
(function (root) {
  const xmas = {
    name: 'Christmas',
    players: {
      // ---- Magic ----
      witch:            { name: 'Mrs Claus', icon: '🤶', ability: 'Down the Chimney', attacks: ['Naughty Words', 'Rolling Pin'] },
      wizard:           { name: 'Jack Frost', icon: '🥶', attacks: ['Frostbite', 'Cold Front'] },
      twin_poppies:     { name: 'Twin Poinsettias', icon: '🌺🟥🌺🟥', attacks: ['Silent Night', 'Double Nip'] },
      pixie:            { name: 'Christmas Angel', icon: '👼', ability: 'Hark!', attacks: ['Glad Tidings', 'Halo Toss'] },
      ghost:            { name: 'Ghost of Christmas Past', short: 'Christmas Past', icon: '👻', ability: 'Thin Air', attacks: ['Rattling Chains', 'Old Regrets'] },
      siren:            { name: 'Carolers', icon: '🎶', attacks: ['O Come All Ye', 'Off-Key Chorus'] },
      elf:              { name: 'Workshop Elf', icon: '🧝🍬', ability: 'Tune-Up', attacks: ['Toy Repair', 'Candy Cane Arrow'] },
      gypsy:            { name: 'Three Wise Men', icon: '🐫', ability: 'Follow the Star', attacks: ['Bearing Gifts', 'Gold or Myrrh'] },
      shapeshifter:     { name: 'Regifter', icon: '🎁', attacks: ['Paper Cut', 'Regift'] },
      // ---- Brute ----
      barbarian:        { name: 'Nutcracker', icon: '💂', attacks: ['Saber Swing', 'Crack Up'] },
      poison_oak:       { name: 'Mistletoe', icon: '🌿⚪', ability: 'Prickly', attacks: ['Poison Kiss', 'Holly Slam'] },
      snapping_turtle:  { name: 'Devilled Eggs', icon: '🥚😈', attacks: ['Hard Boiled', 'Flatulence'] },
      volcanic_rock:    { name: 'Yule Log', icon: '🪵', ability: 'Hardwood', attacks: ['Ember', 'Chimney Fire'] },
      cyclops:          { name: 'Abominable Snowman', short: 'Snowman', icon: '☃️😠', attacks: ['Snowball', 'Icy Grip'] },
      orc:              { name: 'Rudolph', icon: '🦌', ability: 'Light the Way', attacks: ['Red Nose Glare', 'Reindeer Games'] },
      minotaur:         { name: 'Holiday Traffic', short: 'Traffic', icon: '🚗', attacks: ['Gridlock', 'Pileup'] },
      frogzilla:        { name: 'Parade Float', icon: '🎈', attacks: ['Candy Toss', 'Runaway Float'] },
      demi_god:         { name: 'Resolution Guy', icon: '🏋️', ability: 'Starts Again Monday', attacks: ['Gym Selfie', 'Protein Punch'] },
      // ---- Cunning ----
      zombie_cat_herd:  { name: 'Cats in the Tree', icon: '🐈‍⬛🎄', ability: 'Nine Lives', attacks: ['Ornament Swat', 'Tree Topple'] },
      pirate_gang:      { name: 'Bad Santa', icon: '🎅⬛', attacks: ['Package Snatch', 'Getaway Van'] },
      hunchback:        { name: 'Tiny Tim', icon: '🩼', ability: 'God Bless Us', attacks: ['Guilt Trip', 'Spare Change'] },
      grendel:          { name: 'Scrooge', icon: '🎩', ability: 'Bah Humbug', attacks: ['Debt Collection', 'Foreclosure'] },
      rogue:            { name: 'White Elephant', icon: '🐘⚪', attacks: ['Gift Swap', 'Gag Gift'] },
      reptilian:        { name: 'Mall Santa', icon: '🎅👀', ability: 'Fake Beard', attacks: ['Candy Cane Whip', 'Family Photo'] },
      goblin:           { name: 'Porch Pirate', icon: '📦🏴‍☠️', attacks: ['Doorstep Grab', 'Box Cutter'] },
      street_rat:       { name: 'Snot-Nosed Kid', icon: '🤧', ability: 'Squirmy', attacks: ['Sneeze', 'School Germs'] },
      jester:           { name: 'In-Laws', icon: '👴👵', ability: 'The Last Word', attacks: ['Unsolicited Advice', 'Overstayed Welcome'] },
      // ---- Classless ----
      lightning_goddess: { name: 'Old Man Winter', icon: '🧙‍♂️🟦', attacks: ['Flurry', 'Whiteout'] },
      white_wizard:     { name: 'Christmas Ham', icon: '🍖', ability: 'Honey Glaze', attacks: ['Second Helping', 'Ham Bone'] },
      zombie_barbarian: { name: 'Drunk Aunt', icon: '🥴', attacks: ['Sloppy Hug', 'Too Much Eggnog'] },
      undead_barbarian: { name: 'Rat King', icon: '🐭', ability: 'Sworn Enemy', attacks: ['Pestilence', 'Royal Tantrum'] },
      village_idiot:    { name: 'Ugly Sweater', icon: '👕🎄', ability: 'Conversation Piece', attacks: ['Die Hard Debate', 'Icy Driveway'] },
      good_king:        { name: 'Jolly St Nick', icon: '🎅', attacks: ['Christmas Feast', 'Naughty or Nice'] },
      stressed_mom:     { name: 'Stressed Mom', icon: '🤦‍♀️', ability: "Mom's Taxi", attacks: ['Hot Cocoa', 'Anxiety Attack'] },
      dragon:           { name: 'Roaring Fireplace', short: 'Fireplace', icon: '🪵🔥', attacks: ['Roasting Chestnuts', 'Backdraft'] },
      kraken:           { name: 'Kraumpus', icon: '👹', attacks: ['Naughty List', 'Into the Sack'] },
    },
    // Activity cards: Christmas name, and the game log line the Christmas deck should use when one is played.
    // {me} is the player, {them} the opponent, {a} and {b} the Players or cards named, {n} a number. Not wired into the game yet.
    activities: {
      potion:   { name: 'Chicken Soup', log: '{me} fed {a} some chicken soup. Good as new.' },
      teleport: { name: 'Magic Sleigh', log: '{me} called the magic sleigh: {a} rides out, {b} rides in.' },
      banish:   { name: 'Naughty List', log: "{them}'s {a} was added to the naughty list and hauled into the Arena." },
      chest:    { name: 'Stocking Stuffers', log: '{me} dug {n} cards out of the stocking.' },
      glove:    { name: 'Sticky Mittens', log: "{me}'s sticky mittens swiped {a} from {them}." },
      surge:    { name: 'Sugar Rush', log: '{me} is on a sugar rush: one more card this turn.' },
      dispel:   { name: 'Gift in Fireplace', log: "{me} threw {them}'s {a} in the fire." },
      rage:     { name: 'Spiked Eggnog', log: '{me} spiked the eggnog: +20 damage this turn.' },
      crystal:  { name: 'Snow Globe', log: '{me} shook the snow globe and took a peek.' },
      soullink: { name: 'Gift Exchange', log: '{me} held a gift exchange: {n} cards moved to {a}.' },
      mirror:   { name: 'Snow Fort', log: '{me} built a snow fort around {a}. Nothing gets through until next turn.' },
      phoenix:  { name: 'Christmas Miracle', log: "It's a Christmas miracle! {a} is back on the Bench with 30 HP." },
      map:      { name: 'Letter to Santa', log: '{me} wrote a letter to Santa and got just what they asked for.' },
      loaded:   { name: 'Chocolate Coin', log: '{me} unwrapped a chocolate coin. Every flip goes their way for 2 turns.' },
      grave:    { name: 'Leftovers', log: '{me} raided the leftovers and came back with {a}.' },
      trap:     { name: 'Icy Steps', log: "{them}'s {a} slipped on the icy steps and takes 30." },
    },
    only: ['grinch', 'sugar_plum', 'xmas_tree', 'coal'],
    extras: [
      { id: 'gingerbread', icon: '🍪🧍', name: 'Gingerbread Man', cls: 'cunning', hp: 70, retreat: 1,
        ability: "Can't Catch Me: he can't be pulled into the Arena and can always retreat", attacks: [
        { name: 'Gumdrop Toss', dmg: 30, total: 10, min: 5, target: 'any', text: 'Can hit any opposing Player, Bench included' },
        { name: 'Candy Cane Shank', dmg: 50, total: 15, min: 8 } ] },
    ],
  };
  const data = { xmas };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.MOTLEY_SKINS = data;
})(typeof window !== 'undefined' ? window : globalThis);
