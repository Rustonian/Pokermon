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

  // Hot chocolates (Dec 15): while the Christmas deck is dealt (SEASON in data.js) the Tavern pours these instead of beers. One short
  // list, ace to king and two Jokers, so the whole menu fits on one screen. `top` is what floats on it (TOPS in tools/make-beers.py).
  // They are kept in the same table as beers; the ids start with hc_. Adding or renaming one: also cocoa_names() in supabase/schema.sql.
  const COCOAS = [
    {"id": "hc_hearth", "name": "Hearthside Classic", "note": "Milk, chocolate and a warm fire", "suit": "X", "rank": "A", "pal": ["#2a1008", "#54261a", "#8a4a30", "#c88a66"], "top": "cream"},
    {"id": "hc_moat", "name": "Marshmallow Moat", "note": "No knight has ever crossed it hungry", "suit": "X", "rank": "2", "pal": ["#341408", "#64301a", "#9a5834", "#d49c74"], "top": "marsh"},
    {"id": "hc_lance", "name": "Candy Cane Lance", "note": "Stir well before jousting", "suit": "X", "rank": "3", "pal": ["#3a1010", "#6e2a22", "#a4523e", "#e0987c"], "top": "cane"},
    {"id": "hc_gingerkeep", "name": "Gingerbread Keep", "note": "Spiced walls, gumdrop towers", "suit": "X", "rank": "4", "pal": ["#4a1c04", "#84400e", "#bc6c26", "#eeb06a"], "top": "ginger"},
    {"id": "hc_snowmelt", "name": "Snowmelt White Cocoa", "note": "All that is left of the snowman", "suit": "X", "rank": "5", "pal": ["#a88a68", "#d6be9c", "#f0e0c6", "#fffaf0"], "top": "marsh"},
    {"id": "hc_dragonfire", "name": "Dragon’s Breath Cocoa", "note": "Chili and dark chocolate. Mind thy beard", "suit": "X", "rank": "6", "pal": ["#2a0402", "#640e06", "#a82a10", "#f0703a"], "top": "chili"},
    {"id": "hc_reindeer", "name": "Reindeer Fuel", "note": "Half cocoa, half coffee, all night long", "suit": "X", "rank": "7", "pal": ["#180a04", "#38200e", "#664026", "#a87c58"], "top": "cinnamon"},
    {"id": "hc_sleighbell", "name": "Sleigh Bell Caramel", "note": "Sweet enough to ring", "suit": "X", "rank": "8", "pal": ["#4e2404", "#8e4c0c", "#ca8222", "#f8c468"], "top": "caramel"},
    {"id": "hc_yulelog", "name": "Yule Log Cocoa", "note": "Smoky, like it fell in the hearth", "suit": "X", "rank": "9", "pal": ["#1c0c06", "#402014", "#6c4030", "#a87862"], "top": "cinnamon"},
    {"id": "hc_nutcracker", "name": "Nutcracker Hazelnut", "note": "Cracks under pressure, in a good way", "suit": "X", "rank": "10", "pal": ["#34180a", "#6a3a1a", "#a06a3a", "#daa876"], "top": "caramel"},
    {"id": "hc_velvet", "name": "Red Velvet Robe", "note": "Fit for a king, or a cake", "suit": "X", "rank": "J", "pal": ["#40040c", "#7e101e", "#b83038", "#f08a84"], "top": "cream"},
    {"id": "hc_sugarplum", "name": "Sugar Plum Swirl", "note": "Visions of it dance in thy head", "suit": "X", "rank": "Q", "pal": ["#2e0c40", "#5e2478", "#944cb0", "#d8a4ea"], "top": "plum"},
    {"id": "hc_golden", "name": "The King’s Golden Cocoa", "note": "Gold on top. Taxes not included", "suit": "X", "rank": "K", "pal": ["#4a2804", "#946008", "#dca01c", "#ffe080"], "top": "star"},
    {"id": "hc_mistletoe", "name": "Mistletoe Mint", "note": "Beware who stands beside thee", "suit": "X", "rank": "★", "pal": ["#0a3420", "#1c6440", "#449a68", "#a4e0b8"], "top": "holly"},
    {"id": "hc_coal", "name": "Lump of Coal Cocoa", "note": "For the naughty. Worth it", "suit": "X", "rank": "★", "pal": ["#060404", "#161010", "#322826", "#6e5e58"], "top": "coal"},
  ];

  const data = { BEERS, BEER_SUITS, COCOAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.MOTLEY_BEERS = data;
})(typeof window !== 'undefined' ? window : globalThis);
