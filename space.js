// Motley52: what comes with the Space Bar deck besides its Players: 52 badges and 52 drinks. Looks and rewards only, no rules,
// so they live here and not in data.js. Loaded by the site (index.html), tools/make-space-drinks.py and tests/run.js.
(function (root) {
  // ---------- badges ----------
  // Earned in ranked Space Bar games, and only by a player who owns the deck. In the database each id has sb_ in front.
  // The three with a count are career badges, worked out by the database. The other 49 are worked out by the game while it is
  // played (the Space Bar's badges in engine.js), and space_badges() in supabase/schema.sql lists them (tests/run.js checks all three agree).
  const SPACE_BADGES = [
    // winning and losing
    { id: 'small_step', icon: '👣', name: 'One Small Step', how: 'Win your first game with the Sci-fi deck' },
    { id: 'perfect_landing', icon: '🪂', name: 'Perfect Landing', how: 'Win without losing a single Player' },
    { id: 'escape_pod', icon: '🛟', name: 'Escape Pod', how: 'Win with one Player left, at 30 HP or less' },
    { id: 'warp_speed', icon: '💫', name: 'Warp Speed', how: 'Win in under 25 turns (28 in Pick 5, 17 in Pick 3)' },
    { id: 'light_years', icon: '🌌', name: 'Light Years', how: 'Win a game that runs 60 turns or more' },
    { id: 'houston', icon: '📡', name: 'Houston, We Have a Problem', how: 'Lose without knocking out a single Player' },
    // teams
    { id: 'machines', icon: '🦾', name: 'Rise of the Machines', how: 'Win with a team that is all Tech ♦. Crew ♥ Players are wild' },
    { id: 'invaders', icon: '👾', name: 'Space Invaders', how: 'Win with a team that is all Cosmic ♣. Crew ♥ Players are wild' },
    { id: 'outlaw_country', icon: '🤠', name: 'Outlaw Country', how: 'Win with a team that is all Outlaw ♠. Crew ♥ Players are wild' },
    { id: 'skeleton_crew', icon: '🦴', name: 'Skeleton Crew', how: 'Win with 3 or more Crew ♥ Players on your team' },
    // poker hands
    { id: 'royal', icon: '🏰', name: 'Royal Treatment', how: 'Attach a Jack, a Queen and a King to one Player' },
    { id: 'full_house', icon: '🏠', name: 'Full House', how: 'Attach three of a kind and a pair to one Player' },
    { id: 'to_the_moon', icon: '🌕', name: 'Straight to the Moon', how: 'Attach a run of 4 cards to one Player, like 5, 6, 7, 8' },
    { id: 'flush_gordon', icon: '🚽', name: 'Flush Gordon', how: 'Attach 5 cards of one suit to one Player' },
    { id: 'clowns', icon: '🤡', name: 'Clowns in Space', how: 'Attach both one-eyed Jacks, J♠ and J♥, to one Player' },
    { id: 'dead_mans_hand', icon: '⚰️', name: "Dead Man's Hand", how: 'Your Space Cowboy is knocked out holding an Ace and an 8' },
    { id: 'high_roller', icon: '🎰', name: 'High Roller', how: "Hit with the Space Cowboy's Long Shot while he holds a straight flush" },
    { id: 'fours', icon: 'four', name: 'May the Fours Be With You', how: 'Attach three 4s to one Player' },
    // rivals and duos. work_day and rebellion were the Dark Lord and Chosen One rivalry, removed Dec 30 2026 (Ruston); the database keeps the old ids
    { id: 'dead_or_alive', icon: '📜', name: 'Dead or Alive', how: 'Your Bounty Hunter knocks out the Space Cowboy' },
    { id: 'work_day', icon: '💔', name: 'Heartbreaker', how: "Hit for 90 or more with the Dark Lord's Choke Hold" },
    { id: 'rebellion', icon: '🤸', name: 'Look Out Below', how: "Your Chosen One's Leap of Faith knocks out a Player" },
    { id: 'foretold', icon: '🌠', name: 'It Was Foretold', how: 'Your Chosen One knocks out a Player with The Prophecy on your Bench' },
    { id: 'monster_mash', icon: '🥾', name: 'Monster Mash', how: "Your Battle Mech's Stomp knocks out the Kaiju" },
    { id: 'city_limits', icon: '🏙️', name: 'King of the Monsters', how: 'Your Kaiju knocks out the Battle Mech' },
    { id: 'leader', icon: '🛸', name: 'Take Me to Your Leader', how: 'Your Little Green Men knock out a Player with the Mothership on your Bench' },
    { id: 'turned_off', icon: '🔌', name: 'Have You Tried Turning It Off?', how: 'Your Hacker Kid knocks out the AI Overlord' },
    { id: 'rebel_yell', icon: '📣', name: 'Rebel Yell', how: 'Your Rebel Princess knocks out the Emperor' },
    { id: 'dino_killer', icon: '🦖', name: 'Dinosaur Killer', how: "Your Comet's Extinction Event takes out the Kaiju" },
    // one Player's big moment
    { id: 'not_the_droid', icon: '🛢️', name: "Not the Droid You're Looking For", how: 'Your Loyal Droid knocks out a Player of 100 HP or more' },
    { id: 'red_shirt', icon: 'redshirt', name: 'Red Shirt', how: 'Your Rookie Cadet is the first Player knocked out in the game' },
    { id: 'beginners_luck', icon: '🐣', name: "Beginner's Luck", how: "Your Rookie Cadet's Lucky Shot knocks out a Player" },
    { id: 'montage', icon: '🥋', name: 'Training Montage', how: 'Use Training 2 times in one game and win' },
    { id: 'core_breach', icon: '🧨', name: 'Core Breach', how: "Nuclear Reactor's Meltdown knocks out 2 or more Players at once" },
    { id: 'clones', icon: '🐑', name: 'Send in the Clones', how: 'Win with your Mutant Clones still standing after Spare Copy brought them back' },
    { id: 'be_back', icon: '🕶️', name: "I'll Be Back", how: 'Your Liquid Metal pulls itself back together with Reconstitute, then knocks out a Player' },
    { id: 'dinner_guest', icon: '🍽️', name: 'Dinner Guest', how: "Space Parasite's Burst Out knocks out an infected Player" },
    { id: 'lab_leak', icon: '🧪', name: 'Lab Leak', how: "Lab Rat's Outbreak infects a full Arena and Bench" },
    { id: 'can_run', icon: '👟', name: "You Can Run, But...", how: 'Your Bounty Hunter knocks out a marked Player hiding on the Bench' },
    { id: 'read_em', icon: '👀', name: "Read 'Em and Weep", how: 'Knock out a Player with three of a kind attached to your attacker' },
    { id: 'ctrl_freak', icon: '⌨️', name: 'Ctrl Freak', how: 'Take back cards with Ctrl+Z 2 times in one game' },
    { id: 'deja_vu', icon: '⏪', name: 'Déjà Vu', how: "Time Traveller's Rewind heals 50 HP or more at once" },
    { id: 'protection', icon: '💵', name: 'Protection Money', how: 'Your opponent pays up to Protection Racket 2 times in one game' },
    { id: 'last_call', icon: '🔔', name: 'Last Call', how: "Cantina Owner's Bar Fight knocks out a Player" },
    { id: 'helmets', icon: '🪖', name: 'Off With Their Helmets', how: "Hit for 80 or more with the Emperor's Death Sentence" },
    { id: 'bad_trip', icon: '🍄', name: 'Bad Trip', how: "Your Ancient Fungus's poison knocks out a Player" },
    { id: 'spaghettified', icon: '🍝', name: 'Spaghettified', how: 'Your Black Hole pulls a Player off the Bench and knocks it out in the same attack' },
    { id: 'own_medicine', icon: '💊', name: 'Taste of Your Own Medicine', how: "Liquid Metal knocks out a Player with that Player's own attack" },
    { id: 'hug_it_out', icon: '🧸', name: 'Hug It Out', how: 'Knock out a Player with Bear Hug or Group Hug' },
    { id: 'partners', icon: '🤝', name: 'Partners in Crime', how: 'Move cards with Partners 3 times in one game and win' },
    // careers
    { id: 'exterminator', icon: '🔫', name: 'Exterminator', tiers: [10, 100, 1000], unit: 'knockouts', count: p => p.space_knockouts || 0 },
    { id: 'frequent_flyer', icon: '🚀', name: 'Frequent Flyer', tiers: [10, 50, 250], unit: 'Sci-fi deck games', count: p => p.space_games || 0 },
    { id: 'full_manifest', icon: '📋', name: 'Full Manifest', how: 'Win with all 36 different Sci-fi Players', of: 36, count: p => (p.space_won_with || []).length },
  ];

  // ---------- drinks ----------
  // The Space Bar's own menu: 52 drinks, one per playing card, four sections with a glass each. Only an owner of the deck can
  // buy them, for anyone (buy_beer in supabase/schema.sql checks). `pal` is the drink's color, dark to light: tools/make-space-drinks.py
  // paints emoji/beer/beer-<id>.svg from it. Adding or renaming one: also change space_drinks() in schema.sql (tests/run.js checks they match).
  const SPACE_SECTIONS = [
    { suit: 'H', name: 'Mocktails, for all ages', short: 'Mocktails', icon: '🍹', glass: 'mock' },
    { suit: 'C', name: 'Beer, by the mug', short: 'Beer', icon: '🍺', glass: 'mug' },
    { suit: 'S', name: 'Whiskey, on the rocks', short: 'Whiskey', icon: '🥃', glass: 'whis' },
    { suit: 'D', name: 'Martinis, shaken by turbulence', short: 'Martinis', icon: '🍸', glass: 'mart' },
  ];
  const D = (suit, rank, id, name, note, pal, glow) => Object.assign({ id, name, note, suit, rank, pal: pal.split(' ').map(c => '#' + c), bar: 'space' }, glow ? { glow: '#' + glow } : {});
  const SPACE_DRINKS = [
    D('H', 'A', 'zerog', 'Zero-G Zinger', 'Floats right out of the glass', '0a5a8a 1a9ad8 5cd0ff d0f6ff', '5cd0ff'),
    D('H', '2', 'shirley', 'Shirley Temporal', 'You ordered it tomorrow', '8a0a2a d8204a ff6a80 ffd0c8', 'ff6a80'),
    D('H', '3', 'orbitade', 'Orbit Orangeade', 'What goes around comes around', 'a84a04 f07a10 ffac3c ffe8b0'),
    D('H', '4', 'rocketpop', 'Rocket Pop Fizz', 'Three, two, one, burp', '1a1a9a 3a4af0 7a9aff ffe0f0', '7a9aff'),
    D('H', '5', 'saturnslush', 'Saturn Slush', 'Comes with its own rings', '8a5a1a d0a04a f0d08a fff6dc'),
    D('H', '6', 'cosmicade', 'Cosmic Lemonade', 'Squeezed from actual suns', 'a88a04 f0cc10 ffee5a ffffd0', 'ffee5a'),
    D('H', '7', 'milkyshake', 'Milky Way Shake', 'A hundred billion sprinkles', '8a6a7a d8b8c8 f4e4ec ffffff'),
    D('H', '8', 'limealien', 'Alien Limeade', 'Glows in the dark. So will you', '1a6a04 3cc010 8af83c e4ffb0', '8af83c'),
    D('H', '9', 'bubblegum', 'Bubblegum Nebula', 'Pink, stretchy and light years across', '9a1a7a f04ac0 ff94e0 ffe0f8', 'ff94e0'),
    D('H', '10', 'cometcoco', 'Comet Coconut Cooler', 'Back on the menu every 76 years', '4a8a8a 9ad8d0 d4f8f0 ffffff', 'b4fff4'),
    D('H', 'J', 'sherbot', 'Sherbet the Robot', 'Beep. Boop. Brain freeze', 'c04a3a ff8a5a ffc090 fff0d0'),
    D('H', 'Q', 'blueberry', 'Blueberry Black Hole', 'No blueberry escapes', '10063a 2a1480 5a3cd0 b0a0ff', '6a4cf0'),
    D('H', 'K', 'captainapple', "Captain's Apple Juice", 'For official use only', '8a5a04 d09a1a f4cc4a fff4b8'),
    D('C', 'A', 'interipa', 'Interplanetary Pale Ale', 'The original IPA', 'a0600a dc9a1e f8c84a fff0b0'),
    D('C', '2', 'liftoff', 'Liftoff Lager', 'We have ignition', 'a8841a e4c03c fae47a fffbd8'),
    D('C', '3', 'redgiant', 'Red Giant Ale', 'Huge, warm and about to collapse', '5a0a04 a8240c ee5a24 ffb480', 'ff6a30'),
    D('C', '4', 'darkmatter', 'Dark Matter Stout', "Nobody knows what's in it", '040208 100a1c 2a2040 6a5a90'),
    D('C', '5', 'smallsip', 'Moon Landing Pilsner', 'One small sip', 'a89a5a dcd09a f4ecc8 ffffff'),
    D('C', '6', 'hopdrive', 'Hop Drive IPA', 'Skips the boring part of the evening', '3a6a0a 6ab81a b0ec4a ecffb4', 'b0ec4a'),
    D('C', '7', 'asteroid', 'Asteroid Amber', 'May contain rocks', '4a2008 8a4414 c87a34 f2bc80'),
    D('C', '8', 'martianred', 'Martian Red', 'Rusty, dusty and dry', '5a1a0a 9a3418 d8643a f8b090'),
    D('C', '9', 'warpwheat', 'Warp Wheat', 'It arrived before you ordered it', '0a4a7a 1e8ac8 6ad0f8 dcf8ff', '6ad0f8'),
    D('C', '10', 'slimemold', 'Slime Mold Saison', 'The yeast says hello', '1e5a14 48a030 98e060 e4ffc0', '98e060'),
    D('C', 'J', 'wormhole', 'Wormhole Porter', 'In one end, out the other', '14041e 34104a 62308a b890e0', '8a50c8'),
    D('C', 'Q', 'supernova', 'Supernova Sour', 'Goes out with a bang', 'a0084a f02a7a ff8a6a fff09a', 'ff5a8a'),
    D('C', 'K', 'jupiterbock', 'Jupiter Bock', 'The biggest one we pour', '4a2a14 94603a d0a07a f8e0c8'),
    D('S', 'A', 'oldfuture', 'Old Fashioned Future', 'The future, as ordered in 1962', '5a2404 a04e10 e08a30 ffd090'),
    D('S', '2', 'moonshine', 'Actual Moonshine', 'Distilled on location', '6a88a8 a8c8e4 dcf0fc ffffff', 'cfe8ff'),
    D('S', '3', 'neutron', 'Neutron Neat', 'A teaspoon weighs a billion tons', '04384a 0a7a98 30c4e0 b8f8ff', '30c4e0'),
    D('S', '4', 'rustyrobot', 'Rusty Robot', 'Loosens the joints', '5a1e04 9a4008 d87020 f8b878'),
    D('S', '5', 'gravity', 'Gravity Sour', 'Keeps you in your seat', '8a6a04 d0a818 f4d84a fff6b4'),
    D('S', '6', 'contraband', "Smuggler's Cut", 'Kept under the floor panels', '3a1404 6e300a ac5c1c e8a458'),
    D('S', '7', 'bountybourbon', "Bounty Hunter's Bourbon", 'Wanted, dead or on the rocks', '4a1c04 8a4408 cc7a1c f8c068'),
    D('S', '8', 'cryosleep', 'Cryosleep on the Rocks', 'See you in two hundred years', '0a3a8a 2a7ae0 7cc0ff e0f6ff', '7cc0ff'),
    D('S', '9', 'meteorrye', 'Meteor Rye', 'Burns on the way down', '6a0c04 b8300a f87020 ffd070', 'ff7a20'),
    D('S', '10', 'degreaser', 'Engine Degreaser', 'Also cleans engines', '1a4a0a 3c8a14 84cc34 dcf890', '84cc34'),
    D('S', 'J', 'airlock', "Dead Man's Airlock", "One sip and you're out", '14141c 34343f 666678 b0b0c4'),
    D('S', 'Q', 'saturnqueen', 'Queen of Saturn', 'Smooth, golden and a little distant', '7a4a0a c08a2a f0c86a fff0c0', 'f0c86a'),
    D('S', 'K', 'emperors', "Emperor's Reserve", 'He will know if you touched it', '2a0408 5a0a14 981e2c e06a70', 'c02838'),
    D('D', 'A', 'lasertini', 'Laser Martini', 'Cuts right through a long day', '8a0410 f0102a ff5a6a ffd0d0', 'ff3048'),
    D('D', '2', 'eveningstar', 'Evening Star Martini', 'As dry as space itself', '6a9098 b0d4d8 e0f6f4 ffffff', 'd8fffa'),
    D('D', '3', 'cosmonaut', 'Cosmonaut Cosmo', 'Pink, tart and cleared for launch', '9a0a4a e4307a ff80ac ffd8e4', 'ff80ac'),
    D('D', '4', 'lightspeed', 'Lightspeed Espresso Martini', "You'll sleep next week", '140804 341a0c 6a3c20 c09068'),
    D('D', '5', 'greentini', 'Little Green Martini', 'It comes in peace', '1a7a1a 3ccc3c 8cff7a e4ffd8', '6aff5a'),
    D('D', '6', 'moonboots', 'Dirty Moon Boots', 'Extra olives, extra dust', '4a4c2a 888a54 c0c28c eef0cc'),
    D('D', '7', 'electricsheep', 'Electric Sheep', 'What androids dream of drinking', '0a3aaa 2a80ff 80c8ff f0fbff', '4a9aff'),
    D('D', '8', 'appletini', "Newton's Appletini", 'Fell on us, too', '4a7a0a 8cc41e c8f04c f6ffc0', 'c8f04c'),
    D('D', '9', 'plasmatini', 'Plasma Martini', 'The fourth state of happy hour', '4a0a9a 9a2af0 d080ff f6dcff', 'c060ff'),
    D('D', '10', 'abduction', 'Lychee Abduction', "You'll be missing about three hours", 'a06a8a e4b0cc fadcea ffffff', 'ffd0f0'),
    D('D', 'J', 'baydoor', 'Bay Door Martini', "The ship's computer would rather you didn't", '6a1404 c83a10 ff7a3a ffd8a0', 'ff5a20'),
    D('D', 'Q', 'venus', 'Venus in Vermouth', 'Gorgeous. 900 degrees', 'a85a1a f0a040 ffd08a fff4dc', 'ffb85a'),
    D('D', 'K', 'voidtini', 'Void Martini', 'You look into it. It looks into you', '02020a 0c0a2a 241c5a 7a6ad0', '5a48d0'),
  ];

  const data = { SPACE_BADGES, SPACE_SECTIONS, SPACE_DRINKS };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else root.MOTLEY_SPACE = data;
})(typeof window !== 'undefined' ? window : globalThis);
