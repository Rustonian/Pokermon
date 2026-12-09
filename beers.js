// Motley52: the Tavern's beers. Loaded by the site (index.html) and by tools/make-beers.py and tests/run.js.
(function (root) {
  // The Tavern's 52 beers on tap (Dec 8): one per playing card, 13 to a suit, each suit a kind of beer.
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
    {"id": "porter", "name": "Midnight Porter", "note": "Roasty and smooth, best after dark", "suit": "S", "rank": "2", "pal": ["#1a0a04", "#3a1a0a", "#6e3a1c", "#b07448"]},
    {"id": "coffee", "name": "Night Shift Coffee Stout", "note": "Breakfast and a nightcap in one mug", "suit": "S", "rank": "3", "pal": ["#0e0604", "#24120a", "#4a2a18", "#8a5e40"]},
    {"id": "oatmeal", "name": "Grandma’s Oatmeal Stout", "note": "Thick enough to stand a spoon in", "suit": "S", "rank": "4", "pal": ["#1c0e06", "#3e200e", "#70421e", "#b88650"]},
    {"id": "smoke", "name": "Smokehouse Rauchbier", "note": "Tastes like a campfire story", "suit": "S", "rank": "5", "pal": ["#2a0e04", "#541e08", "#8a3c14", "#c87a3c"]},
    {"id": "choc", "name": "Chocolate Milk Stout", "note": "Dessert wearing a disguise", "suit": "S", "rank": "6", "pal": ["#1e0c06", "#44200e", "#7a4426", "#c49070"]},
    {"id": "tyrant", "name": "Imperial Tyrant", "note": "Big, black and bossy", "suit": "S", "rank": "7", "pal": ["#080302", "#160806", "#34140c", "#6a3420"]},
    {"id": "vampire", "name": "Vampire Porter", "note": "A hint of cherry. Don’t ask whose", "suit": "S", "rank": "8", "pal": ["#140204", "#36060c", "#6a1018", "#b03a40"]},
    {"id": "shadow", "name": "Shadow Lager", "note": "Looks scary, drinks easy", "suit": "S", "rank": "9", "pal": ["#160a04", "#38180a", "#6a3414", "#a8683a"]},
    {"id": "smuggler", "name": "Smuggler’s Rum Porter", "note": "Fell off a ship, probably", "suit": "S", "rank": "10", "pal": ["#200a02", "#4a1c06", "#80380e", "#c4702c"]},
    {"id": "mild", "name": "Thieves’ Mild", "note": "Light on the wallet, dark in the glass", "suit": "S", "rank": "J", "pal": ["#2a1206", "#5a2a0e", "#8e4c1e", "#c8884a"]},
    {"id": "raven", "name": "Raven’s Wing", "note": "Glossy black with a purple sheen", "suit": "S", "rank": "Q", "pal": ["#0c040e", "#1e0c24", "#3e1e48", "#7a4c86"]},
    {"id": "ink", "name": "Deep Sea Ink Stout", "note": "Brewed with squid ink. Allegedly", "suit": "S", "rank": "K", "pal": ["#02060e", "#081428", "#142a4a", "#3a5a80"]},
    {"id": "ipa", "name": "Shire IPA", "note": "Golden and hoppy, second breakfast approved", "suit": "C", "rank": "A"},
    {"id": "red", "name": "Sherwood Red", "note": "Copper red, a little sweet", "suit": "C", "rank": "2", "pal": ["#4a1206", "#7e260e", "#c4542c", "#f4a070"]},
    {"id": "hazy", "name": "Hazy Hollow IPA", "note": "Cloudy, juicy, smells like a fruit stand", "suit": "C", "rank": "3", "pal": ["#a05a0a", "#d8901e", "#f6bc4a", "#ffe6a4"]},
    {"id": "pine", "name": "West Coast Pine", "note": "Like licking a pine tree, in a good way", "suit": "C", "rank": "4", "pal": ["#7a4e06", "#b8820e", "#e6b42c", "#fde488"]},
    {"id": "amber", "name": "Blacksmith’s Amber", "note": "Toasty, malty, forged in fire", "suit": "C", "rank": "5", "pal": ["#5a2204", "#94400a", "#cc6e1c", "#f4ac5c"]},
    {"id": "bitter", "name": "Old Codger’s Bitter", "note": "Complains a lot, tastes great", "suit": "C", "rank": "6", "pal": ["#6a3006", "#a4540e", "#d48426", "#f6c06a"]},
    {"id": "barleywine", "name": "Dragon’s Barleywine", "note": "Sip slowly. It breathes fire", "suit": "C", "rank": "7", "pal": ["#3e0e04", "#6e1e06", "#a8400e", "#e47a30"]},
    {"id": "heavy", "name": "Highland Wee Heavy", "note": "Caramel, kilts and courage", "suit": "C", "rank": "8", "pal": ["#4a1a04", "#7c320a", "#b45a1a", "#e89650"]},
    {"id": "double", "name": "Double Trouble IPA", "note": "Twice the hops, twice the bad decisions", "suit": "C", "rank": "9", "pal": ["#8a4a04", "#c4780c", "#ecaa26", "#ffd878"]},
    {"id": "bock", "name": "Battle Axe Bock", "note": "Hits like the blade, sweet like the handle", "suit": "C", "rank": "10", "pal": ["#3a1204", "#68240a", "#9a4418", "#d07c48"]},
    {"id": "session", "name": "Squire’s Session", "note": "Light enough to drink on the job", "suit": "C", "rank": "J", "pal": ["#a07214", "#d4a636", "#f2d06a", "#fff2bc"]},
    {"id": "brown", "name": "Lumberjack Brown Ale", "note": "Nutty, bearded, flannel in a mug", "suit": "C", "rank": "Q", "pal": ["#2e1406", "#5a2a10", "#8c4e26", "#c88a5a"]},
    {"id": "tripel", "name": "King’s Ransom Tripel", "note": "Costs a fortune. Still only one coin", "suit": "C", "rank": "K", "pal": ["#a8700a", "#dca420", "#f8d052", "#fff4b8"]},
    {"id": "witch", "name": "Witch’s Brew", "note": "It glows. Nobody knows what’s in it", "suit": "D", "rank": "A", "pal": ["#08145a", "#1a46c4", "#4c9cff", "#b8f4ff"], "glow": "#4f9dff"},
    {"id": "goblin", "name": "Goblin Green", "note": "Bright green and slightly suspicious", "suit": "D", "rank": "2", "pal": ["#0e3a06", "#26800e", "#5cc42a", "#c4f87a"], "glow": "#5cdc3a"},
    {"id": "phoenix", "name": "Phoenix Sunrise", "note": "Red below, gold above, reborn every round", "suit": "D", "rank": "3", "pal": ["#8a1004", "#e0400c", "#ff9a20", "#fff07a"], "glow": "#ff8a20"},
    {"id": "mermaid", "name": "Mermaid Tears", "note": "Sea salt sour, teal as a lagoon", "suit": "D", "rank": "4", "pal": ["#04403e", "#0a8a84", "#30cec2", "#b4fff4"]},
    {"id": "unicorn", "name": "Unicorn Sparkle", "note": "Pink, glittery, judgment free", "suit": "D", "rank": "5", "pal": ["#7a0a5a", "#d02a9a", "#ff7ad0", "#ffd8f4"], "glow": "#ff6ad0"},
    {"id": "nightshade", "name": "Nightshade Elixir", "note": "Deep purple. Mostly not poison", "suit": "D", "rank": "6", "pal": ["#1e0436", "#4a0c80", "#8030c8", "#d0a0ff"]},
    {"id": "ghost", "name": "Ghost Pale", "note": "So pale you can see right through it", "suit": "D", "rank": "7", "pal": ["#8a9aa4", "#c0ccd2", "#e4ecef", "#ffffff"], "glow": "#d8f0ff"},
    {"id": "necro", "name": "Necromancer’s Nectar", "note": "Raises the dead, or at least your spirits", "suit": "D", "rank": "8", "pal": ["#0a1a04", "#24400c", "#5a8a1a", "#b4e85a"], "glow": "#8ae03a"},
    {"id": "fairy", "name": "Fairy Fizz", "note": "Lavender bubbles that giggle", "suit": "D", "rank": "9", "pal": ["#4a2a7a", "#8a64c4", "#c0a4ec", "#f0e4ff"]},
    {"id": "lightning", "name": "Liquid Lightning", "note": "Electric yellow. It tingles", "suit": "D", "rank": "10", "pal": ["#7a6a00", "#d4c400", "#fff21a", "#ffffb0"], "glow": "#fff21a"},
    {"id": "mana", "name": "Mana Potion", "note": "Restores the mind, empties the purse", "suit": "D", "rank": "J", "pal": ["#14084a", "#3a1ca8", "#6a4cf0", "#c4b4ff"], "glow": "#7a5cff"},
    {"id": "starfall", "name": "Starfall Stout", "note": "Black as night, with stars that won’t sit still", "suit": "D", "rank": "Q", "pal": ["#04041a", "#0e1040", "#28307a", "#8a9ae8"], "glow": "#8aa0ff"},
    {"id": "lava", "name": "Lava Lager", "note": "Molten red, served at a safe distance", "suit": "D", "rank": "K", "pal": ["#5a0402", "#b01206", "#f24a0e", "#ffc04a"], "glow": "#ff4a1a"},
    {"id": "elven", "name": "Elven Ale", "note": "Pale gold and light as a leaf", "suit": "H", "rank": "A", "pal": ["#9a6a14", "#d0a63a", "#f4d470", "#fff8d0"]},
    {"id": "pilsner", "name": "Village Pilsner", "note": "Crisp, clean, nothing to prove", "suit": "H", "rank": "2", "pal": ["#a8841a", "#dcbc3c", "#f6e078", "#fffbd8"]},
    {"id": "wheat", "name": "Sunny Wheat", "note": "Banana, clove and a lazy afternoon", "suit": "H", "rank": "3", "pal": ["#b48a24", "#e2bc4c", "#f8de88", "#fff6d8"]},
    {"id": "cider", "name": "Orchard Cider", "note": "Crisp apples from the hill orchard", "suit": "H", "rank": "4", "pal": ["#8a5a08", "#c48c1a", "#eabc46", "#fff0a8"]},
    {"id": "mead", "name": "Honey Mead", "note": "The oldest drink in the room. Still sweet", "suit": "H", "rank": "5", "pal": ["#8a4a02", "#cc7c0a", "#f4ae2a", "#ffe28a"]},
    {"id": "raspberry", "name": "Raspberry Sour", "note": "Pucker up, buttercup", "suit": "H", "rank": "6", "pal": ["#6a0420", "#b4103c", "#ea4a72", "#ffb4c8"]},
    {"id": "radler", "name": "Lemon Radler", "note": "Half beer, half lemonade, all porch", "suit": "H", "rank": "7", "pal": ["#a8981a", "#dcd03c", "#f6ee80", "#fffde0"]},
    {"id": "blueberry", "name": "Blueberry Wheat", "note": "Breakfast fruit, bar rules", "suit": "H", "rank": "8", "pal": ["#2a1a5a", "#523c9a", "#8a74cc", "#d2c8f4"]},
    {"id": "pumpkin", "name": "Pumpkin Spice Ale", "note": "Tastes like October", "suit": "H", "rank": "9", "pal": ["#7a2c04", "#c45a0c", "#f08a26", "#ffc874"]},
    {"id": "watermelon", "name": "Watermelon Wheat", "note": "Summer in a mug", "suit": "H", "rank": "10", "pal": ["#8a1426", "#d63a52", "#fa7a8a", "#ffd4da"]},
    {"id": "rootbeer", "name": "Root Beer", "note": "No ale at all. Still a hero", "suit": "H", "rank": "J", "pal": ["#1a0804", "#3e140a", "#6e2a14", "#a85a36"]},
    {"id": "rose", "name": "Rose Petal Cider", "note": "Pink, floral and very fancy", "suit": "H", "rank": "Q", "pal": ["#8a2a4a", "#cc5a7e", "#f29ab4", "#ffe2ec"]},
    {"id": "kriek", "name": "Cherry Kriek", "note": "Tart cherries, aged in oak, very royal", "suit": "H", "rank": "K", "pal": ["#3e0210", "#7a0620", "#b81a3a", "#f2687e"]},
  ];

  const data = { BEERS, BEER_SUITS };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.MOTLEY_BEERS = data;
})(typeof window !== 'undefined' ? window : globalThis);
