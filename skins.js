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
      wizard:           { name: 'Jack Frost', icon: '🥶', attacks: ['Frostbite', 'Cold Snap'] },
      twin_poppies:     { name: 'Twin Poinsettias', icon: '🌺🌺', attacks: ['Silent Night', 'Double Nip'] },
      pixie:            { name: 'Christmas Angel', icon: '👼', ability: 'Hark!', attacks: ['Glad Tidings', 'Halo Toss'] },
      ghost:            { name: 'Ghost of Christmas Past', short: 'Christmas Past', icon: '👻', ability: 'Thin Air', attacks: ['Rattling Chains', 'Old Regrets'] },
      siren:            { name: 'Carolers', icon: '🎶', attacks: ['O Come All Ye', 'Off-Key Chorus'] },
      elf:              { name: 'Workshop Elf', icon: '🧝', ability: 'Tune-Up', attacks: ['Toy Repair', 'Candy Cane Arrow'] },
      gypsy:            { name: 'Three Wise Men', icon: '🐫', ability: 'Follow the Star', attacks: ['Bearing Gifts', 'Gold or Myrrh'] },
      shapeshifter:     { name: 'Regifter', icon: '🎁', attacks: ['Paper Cut', 'Regift'] },
      // ---- Brute ----
      barbarian:        { name: 'Nutcracker', icon: '💂', attacks: ['Saber Swing', 'Crack Up'] },
      poison_oak:       { name: 'Mistletoe', icon: '🌿', ability: 'Prickly', attacks: ['Poison Kiss', 'Holly Slam'] },
      snapping_turtle:  { name: 'Fruitcake', icon: '🍰', attacks: ['Rock Hard', 'Triple Slice'] },
      volcanic_rock:    { name: 'Yule Log', icon: '🪵', ability: 'Hardwood', attacks: ['Ember', 'Chimney Fire'] },
      cyclops:          { name: 'Abominable Snowman', short: 'Snowman', icon: '☃️', attacks: ['Snowball', 'Icy Grip'] },
      orc:              { name: 'Rudolph', icon: '🦌', ability: 'Light the Way', attacks: ['Red Nose Glare', 'Reindeer Games'] },
      minotaur:         { name: 'Yule Goat', icon: '🐐', attacks: ['Locked Horns', 'Ram Rush'] },
      frogzilla:        { name: 'Inflatable Santa', icon: '🎈', attacks: ['Tangled Tether', 'Yard Stomp'] },
      demi_god:         { name: 'Resolution Guy', icon: '🏋️', ability: 'Starts Again Monday', attacks: ['Gym Selfie', 'Protein Punch'] },
      // ---- Cunning ----
      zombie_cat_herd:  { name: 'Yule Cat', icon: '🐈‍⬛', ability: 'Nine Lives', attacks: ['Ornament Swat', 'Tree Topple'] },
      pirate_gang:      { name: 'Bad Santa', icon: '📦', attacks: ['Package Snatch', 'Getaway Van'] },
      hunchback:        { name: 'Bell Ringer', icon: '🔔', ability: 'Red Kettle', attacks: ['Guilt Trip', 'Spare Change'] },
      grendel:          { name: 'Scrooge', icon: '🎩', ability: 'Bah Humbug', attacks: ['Debt Collection', 'Foreclosure'] },
      rogue:            { name: 'Secret Santa', icon: '🥸', attacks: ['Gift Swap', 'White Elephant'] },
      reptilian:        { name: 'Mall Santa', icon: '🎅', ability: 'Fake Beard', attacks: ['Candy Cane Whip', 'Family Photo'] },
      goblin:           { name: 'Yule Lad', icon: '🧦', attacks: ['Stocking Raid', 'Icicle Shiv'] },
      street_rat:       { name: 'Rat King', icon: '🐭', ability: 'Scurry', attacks: ['Nibble', 'Pestilence'] },
      jester:           { name: 'Jack-in-the-Box', icon: '🤡', ability: 'Surprise!', attacks: ['Crank the Handle', 'Pop Goes the Weasel'] },
      // ---- Classless ----
      lightning_goddess: { name: 'Old Man Winter', icon: '🌬️', attacks: ['Flurry', 'Whiteout'] },
      white_wizard:     { name: 'Santa Claus', icon: '🎅', ability: 'Christmas Spirit', attacks: ['Milk and Cookies', 'Sleigh Ride'] },
      zombie_barbarian: { name: 'Drunk Uncle', icon: '🥴', attacks: ['Sloppy Hug', 'Too Much Eggnog'] },
      undead_barbarian: { name: 'Broken Nutcracker', icon: '🪆', ability: 'Toy Box Grudge', attacks: ['Splinter', 'Unhinged'] },
      village_idiot:    { name: 'Ugly Sweater', icon: '🧶', ability: 'Conversation Piece', attacks: ['Die Hard Debate', 'Icy Driveway'] },
      good_king:        { name: 'Good King Wenceslas', short: 'King Wenceslas', icon: '👑', attacks: ['Feast of Stephen', "King's Decree"] },
      stressed_mom:     { name: 'Stressed Mom', icon: '🤦‍♀️', ability: "Mom's Taxi", attacks: ['Hot Cocoa', 'Anxiety Attack'] },
      dragon:           { name: 'Roaring Fireplace', short: 'Fireplace', icon: '🔥', attacks: ['Roasting Chestnuts', 'Backdraft'] },
      kraken:           { name: 'Kraumpus', icon: '👹', attacks: ['Naughty List', 'Into the Sack'] },
    },
    only: ['grinch', 'sugar_plum', 'xmas_tree', 'coal'],
    extras: [
      { id: 'gingerbread', icon: '🍪', name: 'Gingerbread Man', cls: 'cunning', hp: 70, retreat: 1,
        ability: "Can't Catch Me: he can't be pulled into the Arena and can always retreat", attacks: [
        { name: 'Gumdrop Toss', dmg: 30, total: 10, min: 5, target: 'any', text: 'Can hit any opposing Player, Bench included' },
        { name: 'Candy Cane Shank', dmg: 50, total: 15, min: 8 } ] },
    ],
  };
  const data = { xmas };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.MOTLEY_SKINS = data;
})(typeof window !== 'undefined' ? window : globalThis);
