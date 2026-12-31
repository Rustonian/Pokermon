// Motley52: the Tavern's beers. Loaded by the site (index.html) and by tools/make-beers.py and tests/run.js.
(function (root) {
  // The Tavern's 52 beers on tap (Dec 8; Ruston's own picks Dec 9): one per playing card, 13 to a suit, each suit a kind of beer.
  // Looks only: beers never touch the rules, so they live here and not in data.js (the Regulars' rules don't change). `pal` is the beer's color, dark to light (tools/make-beers.py paints
  // emoji/beer/beer-<id>.svg from it; Shire IPA keeps the mug's own color). `glow` makes the mug glow that color.
  // Adding or renaming one: also add it to beer_names() in supabase/schema.sql (tests/run.js checks they match).
  const BEER_SUITS = [
    { suit: 'S', name: 'Dark & Roasty', short: 'Dark' },
    { suit: 'C', name: 'Hoppy & Hearty', short: 'Hoppy' },
    { suit: 'D', name: 'Strange Brews', short: 'Strange' },
    { suit: 'H', name: 'Light, Fruity & Sweet', short: 'Light' },
  ];
  const BEERS = [
    {"id": "stout", "name": "Nottingham Stout", "note": "Black as the sheriff’s heart", "suit": "S", "rank": "A", "pal": ["#120602", "#2a1006", "#5a2c14", "#9a6438"]},
    {"id": "thornwood", "name": "Thornwood Porter", "note": "Brewed where the brambles bite back", "suit": "S", "rank": "2", "pal": ["#1a0a04", "#3a1a0a", "#6e3a1c", "#b07448"]},
    {"id": "bogbock", "name": "Black Bog Bock", "note": "Dredged from the marsh, smooth as mud", "suit": "S", "rank": "3", "pal": ["#0e0a04", "#24180a", "#46341a", "#86704a"]},
    {"id": "espresso", "name": "Warlock’s Espresso Stout", "note": "Hexed beans. Wide awake till dawn", "suit": "S", "rank": "4", "pal": ["#0e0604", "#24120a", "#4a2a18", "#8a5e40"]},
    {"id": "skeleton", "name": "Skeleton Key Stout", "note": "Unlocks every door, and a few secrets", "suit": "S", "rank": "5", "pal": ["#0a0808", "#1c1614", "#3a302a", "#7a6a5c"]},
    {"id": "troll", "name": "Cave Troll", "note": "Big, dark and best left undisturbed", "suit": "S", "rank": "6", "pal": ["#0c0a06", "#22200e", "#44401e", "#807848"]},
    {"id": "choc", "name": "Chocolate Milk Stout", "note": "Dessert wearing a disguise", "suit": "S", "rank": "7", "pal": ["#1e0c06", "#44200e", "#7a4426", "#c49070"]},
    {"id": "kingjohn", "name": "King John’s Oatmeal Stout", "note": "Rich and smooth. Taxed by the pint", "suit": "S", "rank": "8", "pal": ["#1c0e06", "#3e200e", "#70421e", "#b88650"]},
    {"id": "schwarz", "name": "Dark Forest Schwarzbier", "note": "Black as the woods, light as a footstep", "suit": "S", "rank": "9", "pal": ["#100a04", "#2a1a0a", "#523418", "#94683c"]},
    {"id": "lantern", "name": "Lantern-Out Lager", "note": "A dark lager for when the lights go out", "suit": "S", "rank": "10", "pal": ["#160a04", "#38180a", "#6a3414", "#a8683a"]},
    {"id": "smuggler", "name": "Smuggler’s Rum Porter", "note": "Fell off a ship, probably", "suit": "S", "rank": "J", "pal": ["#200a02", "#4a1c06", "#80380e", "#c4702c"]},
    {"id": "tower", "name": "Dark Tower Porter", "note": "Climb it slowly. Nobody comes down sober", "suit": "S", "rank": "Q", "pal": ["#0c040e", "#1e0c24", "#3e1e48", "#7a4c86"]},
    {"id": "reaper", "name": "Reaper’s Reserve", "note": "The last pour you’ll ever need", "suit": "S", "rank": "K", "pal": ["#080302", "#160806", "#34140c", "#6a3420"]},
    {"id": "ipa", "name": "Shire IPA", "note": "Golden and hoppy, second breakfast approved", "suit": "C", "rank": "A"},
    {"id": "red", "name": "Sherwood Red", "note": "Copper red, a little sweet", "suit": "C", "rank": "2", "pal": ["#4a1206", "#7e260e", "#c4542c", "#f4a070"]},
    {"id": "longbow", "name": "Longbow IPA", "note": "Hits the mark from a hundred paces", "suit": "C", "rank": "3", "pal": ["#7a4e06", "#b8820e", "#e6b42c", "#fde488"]},
    {"id": "tuck", "name": "Friar Tuck’s Tripel", "note": "Strong, blessed and a bit round in the middle", "suit": "C", "rank": "4", "pal": ["#a8700a", "#dca420", "#f8d052", "#fff4b8"]},
    {"id": "bramble", "name": "Bramble Bitter", "note": "Thorny up front, berries at the finish", "suit": "C", "rank": "5", "pal": ["#6a3006", "#a4540e", "#d48426", "#f6c06a"]},
    {"id": "stag", "name": "Stag’s Head Amber", "note": "Hung over the bar since anyone can remember", "suit": "C", "rank": "6", "pal": ["#5a2204", "#94400a", "#cc6e1c", "#f4ac5c"]},
    {"id": "jester", "name": "Jester’s Juicy IPA", "note": "Hazy, juicy and laughing at you", "suit": "C", "rank": "7", "pal": ["#a05a0a", "#d8901e", "#f6bc4a", "#ffe6a4"]},
    {"id": "dank", "name": "Dank Cellar IPA", "note": "Sticky, piney, aged next to the potatoes", "suit": "C", "rank": "8", "pal": ["#6a5006", "#a6860e", "#d8b82c", "#f8e88a"]},
    {"id": "house", "name": "Motley Tavern Amber", "note": "The house draught. Ask for it by name", "suit": "C", "rank": "9", "pal": ["#4a1a04", "#7c320a", "#b45a1a", "#e89650"]},
    {"id": "ironbeard", "name": "Ironbeard Barleywine", "note": "Strong enough to grow one", "suit": "C", "rank": "10", "pal": ["#3e0e04", "#6e1e06", "#a8400e", "#e47a30"]},
    {"id": "mist", "name": "Mist Valley IPA", "note": "Cloudy as morning in the valley", "suit": "C", "rank": "J", "pal": ["#b48a24", "#e2bc4c", "#f8de88", "#fff6d8"]},
    {"id": "trebuchet", "name": "Trebuchet Triple IPA", "note": "Launches hops over the castle wall", "suit": "C", "rank": "Q", "pal": ["#8a4a04", "#c4780c", "#ecaa26", "#ffd878"]},
    {"id": "littlejohn", "name": "Little John’s Big Bitter", "note": "Not little at all", "suit": "C", "rank": "K", "pal": ["#3a1204", "#68240a", "#9a4418", "#d07c48"]},
    {"id": "burp", "name": "Thunder Burp Bock", "note": "Rumbles going down, roars coming up", "suit": "D", "rank": "A", "pal": ["#0e1426", "#24345a", "#4e6a9a", "#b4c8ec"], "glow": "#8aa8ff"},
    {"id": "phoenix", "name": "Phoenix Sunrise", "note": "Red below, gold above, reborn every round", "suit": "D", "rank": "2", "pal": ["#8a1004", "#e0400c", "#ff9a20", "#fff07a"], "glow": "#ff8a20"},
    {"id": "ghost", "name": "Ghost Pale", "note": "So pale you can see right through it", "suit": "D", "rank": "3", "pal": ["#8a9aa4", "#c0ccd2", "#e4ecef", "#ffffff"], "glow": "#d8f0ff"},
    {"id": "starfall", "name": "Starfall Stout", "note": "Black as night, with stars that won’t sit still", "suit": "D", "rank": "4", "pal": ["#04041a", "#0e1040", "#28307a", "#8a9ae8"], "glow": "#8aa0ff"},
    {"id": "mana", "name": "Mana Potion", "note": "Restores the mind, empties the purse", "suit": "D", "rank": "5", "pal": ["#14084a", "#3a1ca8", "#6a4cf0", "#c4b4ff"], "glow": "#7a5cff"},
    {"id": "lightning", "name": "Liquid Lightning", "note": "Electric yellow. It tingles", "suit": "D", "rank": "6", "pal": ["#7a6a00", "#d4c400", "#fff21a", "#ffffb0"], "glow": "#fff21a"},
    {"id": "eggnog", "name": "Dragon Egg Nog", "note": "Creamy, spiced and still warm from the nest", "suit": "D", "rank": "7", "pal": ["#8a3a04", "#d0741a", "#f4b85a", "#fff0c8"], "glow": "#ff9a30"},
    {"id": "poison", "name": "Poison Apple Ale", "note": "One sip and you’ll sleep for a hundred years", "suit": "D", "rank": "8", "pal": ["#5a0206", "#a80c18", "#e83a3a", "#ffb0a0"], "glow": "#6aff4a"},
    {"id": "bean", "name": "Magic Bean Brew", "note": "Green as a beanstalk. It grows on you", "suit": "D", "rank": "9", "pal": ["#0e3a06", "#26800e", "#5cc42a", "#c4f87a"], "glow": "#5cdc3a"},
    {"id": "serpent", "name": "Sea Serpent Cider", "note": "Something long and teal swims in it", "suit": "D", "rank": "10", "pal": ["#04403e", "#0a8a84", "#30cec2", "#b4fff4"], "glow": "#30e0d0"},
    {"id": "youth", "name": "Elixir of Youth", "note": "Pink and sparkly. Takes ten years off", "suit": "D", "rank": "J", "pal": ["#7a0a5a", "#d02a9a", "#ff7ad0", "#ffd8f4"], "glow": "#ff6ad0"},
    {"id": "moonbeam", "name": "Moonbeam Elixir", "note": "Silver blue light, bottled at midnight", "suit": "D", "rank": "Q", "pal": ["#08145a", "#1a46c4", "#4c9cff", "#b8f4ff"], "glow": "#4f9dff"},
    {"id": "dew", "name": "Morning Dew", "note": "Fresh as the grass at dawn. It sparkles", "suit": "D", "rank": "K", "pal": ["#2a6a3a", "#5ab86a", "#a4ecac", "#eaffea"], "glow": "#a4ffb4"},
    {"id": "elven", "name": "Elven Ale", "note": "Pale gold and light as a leaf", "suit": "H", "rank": "A", "pal": ["#9a6a14", "#d0a63a", "#f4d470", "#fff8d0"]},
    {"id": "spellbook", "name": "Spellbook Sour", "note": "Tart, purple and full of surprises", "suit": "H", "rank": "2", "pal": ["#2a1a5a", "#523c9a", "#8a74cc", "#d2c8f4"]},
    {"id": "weefolk", "name": "Wee Folk Wheat", "note": "Small mug, big smile, brewed under a toadstool", "suit": "H", "rank": "3", "pal": ["#a8841a", "#e0b84a", "#f6dc8a", "#fff6dc"]},
    {"id": "troubadour", "name": "Troubadour Blonde", "note": "Sings sweetly, ends on a high note", "suit": "H", "rank": "4", "pal": ["#a07214", "#d4a636", "#f2d06a", "#fff2bc"]},
    {"id": "gose", "name": "Gooseberry Gose", "note": "Salty, tart and green as a hedge", "suit": "H", "rank": "5", "pal": ["#5a7a14", "#90b43a", "#c8e27a", "#f4ffd4"]},
    {"id": "rhubarb", "name": "Rhubarb Crumble Sour", "note": "Grandma’s pie in a mug", "suit": "H", "rank": "6", "pal": ["#6a0420", "#b4103c", "#ea4a72", "#ffb4c8"]},
    {"id": "bloodorange", "name": "Blood Orange Wheat", "note": "Sunny wheat with a dark orange heart", "suit": "H", "rank": "7", "pal": ["#8a1a06", "#d0461a", "#f68a3c", "#ffd0a4"]},
    {"id": "cobbler", "name": "Peach Cobbler Ale", "note": "Warm peaches and a buttery crust", "suit": "H", "rank": "8", "pal": ["#9a4a14", "#dc8240", "#f8b47c", "#ffe6cc"]},
    {"id": "favor", "name": "Lady’s Favor Lager", "note": "Crisp and golden, worn on your sleeve", "suit": "H", "rank": "9", "pal": ["#a8841a", "#dcbc3c", "#f6e078", "#fffbd8"]},
    {"id": "hydra", "name": "Hydra Head Ale", "note": "Drink one head, two more appear", "suit": "H", "rank": "10", "pal": ["#6a7a14", "#a8b83a", "#dce47a", "#fbffd8"]},
    {"id": "elderflower", "name": "Elderflower Ale", "note": "Floral, light and very proper", "suit": "H", "rank": "J", "pal": ["#8a2a4a", "#cc5a7e", "#f29ab4", "#ffe2ec"]},
    {"id": "pils", "name": "Peasant’s Pils", "note": "Cheap, crisp, honest work", "suit": "H", "rank": "Q", "pal": ["#b0941e", "#e0c84a", "#f8ec90", "#fffde8"]},
    {"id": "pear", "name": "Spiced Pear Cider", "note": "Orchard pears and a pinch of winter", "suit": "H", "rank": "K", "pal": ["#8a5a08", "#c48c1a", "#eabc46", "#fff0a8"]},
  ];

  // Holiday drinks (Dec 15, Ruston's own twelve): while the Christmas deck is dealt (SEASON in data.js) the Tavern pours these
  // instead of beers. One short list, so the whole menu fits on one screen: chocolates first, the ones with alcohol last. `top` is what floats on it (TOPS in tools/make-beers.py).
  // They are kept in the same table as beers; the ids start with hc_. Adding or renaming one: also cocoa_names() in supabase/schema.sql.
  const COCOAS = [
    {"id": "hc_classic", "name": "Classic Hot Chocolate", "note": "Milk, chocolate and a warm fire", "suit": "X", "rank": "1", "pal": ["#2a1008", "#54261a", "#8a4a30", "#c88a66"], "top": "cream"},
    {"id": "hc_fudge", "name": "Double Fudge", "note": "One fudge was not enough", "suit": "X", "rank": "2", "pal": ["#140604", "#30140c", "#543020", "#94664e"], "top": "fudge"},
    {"id": "hc_white", "name": "White Chocolate Marshmallow", "note": "More marshmallow than mug", "suit": "X", "rank": "3", "pal": ["#a88a68", "#d6be9c", "#f0e0c6", "#fffaf0"], "top": "marsh"},
    {"id": "hc_coal", "name": "Lump of Coal Cocoa", "note": "For the naughty. Worth it", "suit": "X", "rank": "4", "pal": ["#060404", "#161010", "#322826", "#6e5e58"], "top": "coal"},
    {"id": "hc_ginger", "name": "Gingerbread House Party", "note": "Somebody ate the front door", "suit": "X", "rank": "5", "pal": ["#4a1c04", "#84400e", "#bc6c26", "#eeb06a"], "top": "ginger"},
    {"id": "hc_toffee", "name": "Troll Toll Toffee", "note": "Pay the troll. He accepts toffee", "suit": "X", "rank": "6", "pal": ["#3c1a06", "#74380e", "#ae6220", "#eaa85a"], "top": "toffee"},
    {"id": "hc_pixie", "name": "Pixie Dust Peppermint", "note": "Tastes like flying, kicks like a candy cane", "suit": "X", "rank": "7", "pal": ["#8a2a4c", "#cc5a80", "#f29cb8", "#ffe4ee"], "top": "cane"},
    {"id": "hc_sugarplum", "name": "Sugar Plum Swirl", "note": "Visions of it dance in thy head", "suit": "X", "rank": "8", "pal": ["#2e0c40", "#5e2478", "#944cb0", "#d8a4ea"], "top": "plum"},
    {"id": "hc_apple", "name": "Candy Apple Cider", "note": "Sticky, shiny and gone before the fair closes", "suit": "X", "rank": "9", "pal": ["#5e0406", "#a8121a", "#e2382c", "#ff9a72"], "top": "apple"},
    {"id": "hc_toddy", "name": "Hot Toddy", "note": "Whiskey, honey and lemon. Cures everything, says Grandpa", "suit": "X", "rank": "10", "pal": ["#6a3204", "#b06a12", "#e2a038", "#ffe09a"], "top": "lemon"},
    {"id": "hc_eggnog", "name": "Spiked Eggnog", "note": "It is mostly egg. It is mostly not egg", "suit": "X", "rank": "11", "pal": ["#a87c3c", "#dcb878", "#f6e2b4", "#fffaea"], "top": "nutmeg"},
    {"id": "hc_mimosa", "name": "Cranberry Mimosa", "note": "It is brunch somewhere in the North Pole", "suit": "X", "rank": "12", "pal": ["#8a0c22", "#cc2a3e", "#f26a5c", "#ffd0b0"], "top": "cranberry"},
  ];

  // New Year's Eve 2026 (Ruston, Dec 31): the open bar. One night only, 5 PM to 3 AM Central (6 PM until Ruston moved it up, Dec 31, 4:43pm): every drink in the house is free, and these
  // twelve sit above the four suits, three to a glass. `glass`: flut, mart, whis or mock (tools/make-space-drinks.py paints them).
  // The same names and hours are in nye_drinks() and nye_time() in supabase/schema.sql (tests/run.js checks they match).
  const NYE = { from: '2026-12-31T23:00:00Z', to: '2027-01-01T09:00:00Z' };
  const NYE_ROWS = [['flut', 'Champagne'], ['mart', 'Martinis'], ['whis', 'Whiskey, in a short glass'], ['mock', 'Party cocktails']];
  const N = (glass, id, name, note, pal, glow) => Object.assign({ id: 'ny_' + id, name, note, suit: 'N', rank: '', glass, pal: pal.split(' ').map(c => '#' + c) }, glow ? { glow: '#' + glow } : {});
  const NYE_DRINKS = [ // Ruston's own picks, Dec 31, 4:05pm
    N('flut', 'grendel', 'Grendel’s Bubbly', 'He crashed the party for this', '2a6a1c 5fae34 a6e05c ecffc8', 'a6e05c'),
    N('flut', 'royal', 'Royal Fizz', 'The Good King’s private stock', '5a2090 8a48d0 c08cf4 f0deff', 'c08cf4'),
    N('flut', 'peasant', 'Peasant’s Prosecco', 'Tastes rich, costs nothing', 'b8860b e6b422 f7d765 fff6c8', 'f7d765'),
    N('mart', 'witching', 'Witching Hour Martini', 'Stirred by broomstick', '1c0a3a 4a1f8a 8a4fe0 dcc4ff', '9a5cf0'),
    N('mart', 'appletini', 'Poison Appletini', 'The fairest pour of all', '2c6a08 62b414 a8ec3c ecffb8', 'a8ec3c'),
    N('mart', 'slipper', 'Glass Slipper', 'Drink it before it stops fitting', '2a5aa8 5a9ae8 9accff eef8ff', 'b4dcff'),
    N('whis', 'smokedorc', 'Smoked Orc Bourbon', 'He insisted on the smoke', '3a1404 7a300a bc5c1c f0a860'),
    N('whis', 'minotaur', 'Maple Minotaur', 'Sweet, until you’re lost', '6a2a02 b8580c ee9a34 ffdc98'),
    N('whis', 'nightcap', 'Father Time’s Nightcap', 'He’s had a long year', '240a04 4e180a 8a3418 d08058'),
    N('mock', 'idiot', 'Village Idiot Punch', 'Nobody knows what’s in it', '9a1408 e83a1c ff7e4a ffd8b8', 'ff7e4a'),
    N('mock', 'glitter', 'Goblin Glitter Bomb', 'You’ll never get it all off', '1a7a2a 34cc4c 86f48a e2ffdc', '86f48a'),
    N('mock', 'colada', 'Zombie Cat Colada', 'Back for a tenth life', 'c8a850 f0dc98 fff2c8 ffffff', 'fff0b8'),
  ];

  const data = { BEERS, BEER_SUITS, COCOAS, NYE, NYE_ROWS, NYE_DRINKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.MOTLEY_BEERS = data;
})(typeof window !== 'undefined' ? window : globalThis);
