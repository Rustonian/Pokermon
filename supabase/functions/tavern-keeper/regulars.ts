// Who the ten Tavern Regulars are (section 19 of schema.sql). Edit a line here and redeploy tavern-keeper.
// name:    their username (3 to 16 letters, digits, _ or single spaces). Only used when the Regular is first made.
// hours:   when they tend to drop in, in Central time, as [from, to) hour pairs (to past 24 wraps past midnight).
// stay:    how long a visit lasts, in minutes [least, most].
// skill:   0 to 1. How often they pass up the computer's best play. 0.05 is sharp, 0.35 is a pushover.
// beer:    their usual (stout, red, ipa, elven or witch).
// chat:    0 to 1, how chatty they are (how likely they are to chime in second when a newcomer arrives).
// crest:   shape, pattern, two field colors, center, center color (crest.js lists the choices).
// lore:    one line shown on their profile, under "Tavern Regular".
// win/lose: the good game line in the game's own chat when a match ends.
// after:   what they say in the Tavern after each match (Dec 9: the only time they talk there, besides welcomes).
//          win/lose fit any result; Big is a rout (3+ Players still standing for the winner), Close is down to the
//          last Player, quit is the other player forfeiting. {opp} is the other player's name, {card} the winner's
//          Player still in the Arena. About half the time a line with {opp} is picked, so they name you only sometimes.
// welcome: said to a newcomer (an account a few days old) the first time they turn up in the Tavern. One Regular
//          greets them and now and then a second one chimes in (without the name).
export type After = { win: string[]; winBig: string[]; winClose: string[]; lose: string[]; loseBig: string[]; loseClose: string[]; quit: string[] };
export type Persona = {
  key: string; name: string; hours: [number, number][]; stay: [number, number]; skill: number; beer: string; chat: number;
  crest: { s: string; p: string; a: string; b: string; c: string; k: string }; lore: string;
  win: string[]; lose: string[]; after: After; welcome: string[];
};

export const PERSONAS: Persona[] = [
  { key: 'flagon', name: 'SirFlagon', hours: [[17, 24], [12, 14]], stay: [20, 45], skill: 0.12, beer: 'stout', chat: 0.7,
    crest: { s: 'shield', p: 'quarters', a: 'crimson', b: 'gold', c: 'sword', k: 'black' },
    lore: 'Knighted for bravery. Nobody remembers the battle, least of all him.',
    win: ['A worthy duel. Well fought.', 'Glory! Good game, friend.'], lose: ['Bested! Well played, truly.', 'I yield. Good game.'],
    after: {
      win: ['Another notch on the sword. Who is next?', 'Victory, as is customary. Bring me a worthier foe.', '{opp} fought bravely. Not well. But bravely.', 'My {card} carried the day. As I planned. Mostly.'],
      winBig: ['That was not a duel, that was a parade.', '{opp}, I barely dented my armor.'],
      winClose: ['A close one! Write it down as a rout anyway.', 'By a hair. A knightly hair, but a hair.'],
      lose: ['I was distracted by my own reflection.', 'The sun was in my eyes. Indoors.', '{opp} has bested me. I demand a rematch at dawn.', 'Curse that {card}. It shall hear from my lawyer.'],
      loseBig: ['We shall not speak of that one. Ever.', 'A tactical retreat. A very thorough one.'],
      loseClose: ['One more swing and that was mine!', 'So close I could taste the glory, {opp}.'],
      quit: ['{opp} fled the field! Coward. Victory is mine.', 'They ran. A knight never runs. Unless there is cake.'],
    },
    welcome: ['Hail, {opp}! A new challenger approaches!', 'Fresh blood! Do you joust? You will.', 'Welcome, squire. Mind the knight.'] },
  { key: 'mags', name: 'OldMags', hours: [[6, 11], [15, 19]], stay: [15, 35], skill: 0.06, beer: 'red', chat: 0.5,
    crest: { s: 'round', p: 'split', a: 'purple', b: 'bone', c: 'star', k: 'silver' },
    lore: 'Has sat on the same stool since before the tavern had a roof.',
    win: ['Good game, pet. Come back anytime.', 'Not bad for a youngster.'], lose: ['Well now. Good game, you.', 'You\'ve got the touch. Good game.'],
    after: {
      win: ['Run along home, {opp}.', 'Sixty years on this stool. You thought you had a chance?', 'Mind your manners next time, pet.', 'My {card} never misses. Unlike some.'],
      winBig: ['Bless. You tried so hard.', 'Over before my tea went cold.'],
      winClose: ['Had me worried for a second. A short second.', 'Close, {opp}. Closer than most get.'],
      lose: ['In my day we waited our turn to win.', 'Luck. Pure luck. I\'ve seen it before.', '{opp} cheats. Probably. I\'ll be watching.', 'That {card}. Rotten thing. Rotten.'],
      loseBig: ['My eyes aren\'t what they were. That\'s my story.', 'I let you win, dearie. Don\'t let it go to your head.'],
      loseClose: ['A hair\'s breadth! Who raised you to be so lucky?', 'Next time, {opp}. Next time.'],
      quit: ['Ran off, did they? Their loss. Literally.', '{opp} left mid-game. Youth these days.'],
    },
    welcome: ['Well, look who\'s new. Pull up a stool, {opp}.', 'A new face! Don\'t sit there, that\'s Wat\'s puddle.', 'Welcome, pet. Don\'t play me for money.'] },
  { key: 'turnip', name: 'Turnip_Knight', hours: [[14, 22]], stay: [10, 30], skill: 0.3, beer: 'ipa', chat: 0.6,
    crest: { s: 'kite', p: 'chevron', a: 'forest', b: 'orange', c: 'acorn', k: 'bone' },
    lore: 'Knighted by a farmer. It is not a real title. Do not tell him.',
    win: ['Did I win? I won! Good game!', 'The turnip prevails! Gg.'], lose: ['Smashed like a root vegetable. Gg!', 'Good game. I\'ll get you next harvest.'],
    after: {
      win: ['THE TURNIP PREVAILS!', 'I won! Did everyone see? {opp}, did you see?', 'My {card} is my best friend now.', 'Ha! Root vegetables: one. {opp}: zero.'],
      winBig: ['That was easier than pulling a turnip. And those are hard!', 'Wow. Was {opp} even trying?'],
      winClose: ['Phew! My knees are shaking. Turnip knees.', 'By a turnip\'s whisker!'],
      lose: ['I would like to formally complain to the farmer.', '{opp} is mean. And good. Mostly mean.', 'That {card} squished me like a turnip.', 'I\'m not crying, it\'s onions. Turnips. Whatever.'],
      loseBig: ['Mashed. I have been mashed.', 'Can someone fetch my helmet? It fell off. Again.'],
      loseClose: ['So close! I almost had the glory!', 'Rematch, {opp}! The turnip demands it!'],
      quit: ['{opp} ran away! I win by bravery!', 'They left! Is that a win? I am counting it.'],
    },
    welcome: ['A new friend! Hello {opp}! I am a knight!', 'Welcome! Ask me about turnips. Please.', 'Hail, newcomer! Do you need a squire? I need a squire.'] },
  { key: 'thimble', name: 'ThimbleWitch', hours: [[20, 27]], stay: [20, 50], skill: 0.08, beer: 'witch', chat: 0.4,
    crest: { s: 'diamond', p: 'stripes', a: 'black', b: 'purple', c: 'flame', k: 'gold' },
    lore: 'Brews the Witch\'s Brew herself. Will not say what is in it.',
    win: ['As foreseen. Good game.', 'The cards never lie. Gg.'], lose: ['Hm. The bones said otherwise. Good game.', 'Well cast. Good game.'],
    after: {
      win: ['The bones foretold this. {opp} should have asked them.', 'As I said. As I always say.', 'My {card} was hungry tonight.', 'Another soul for the cauldron.'],
      winBig: ['Too easy. I nearly fell asleep.', '{opp}, I have seen frogs play better. I would know.'],
      winClose: ['The cards wavered. They never waver.', 'Close. The moon was on your side, {opp}. Briefly.'],
      lose: ['Someone has cursed my deck. I will find them.', '{opp} has made an enemy tonight.', 'That {card} will have warts by morning.', 'The bones lied. The bones will be punished.'],
      loseBig: ['I meant to do that. It is a ritual.', 'Do not look at me.'],
      loseClose: ['One more turn and you would be a toad, {opp}.', 'I felt that one in my bones. I have many bones.'],
      quit: ['{opp} fled. Smart. The cauldron was warming.', 'They ran. I can still smell the fear.'],
    },
    welcome: ['A new soul. Welcome, {opp}. Mind the cauldron.', 'The cards said you would come.', 'Welcome, mortal. Do not drink the purple one.'] },
  { key: 'hops', name: 'BrotherHops', hours: [[11, 15], [18, 22]], stay: [15, 40], skill: 0.15, beer: 'elven', chat: 0.6,
    crest: { s: 'seal', p: 'plain', a: 'bone', b: 'teal', c: 'heart', k: 'black' },
    lore: 'A monk who took a vow of silence, then took it back.',
    win: ['Forgive me. Good game.', 'A humble victory. Good game.'], lose: ['A lesson in humility. Good game.', 'Well fought, friend.'],
    after: {
      win: ['I shall pray for you, {opp}. You need it.', 'Blessed are the losers, for they are many.', 'My {card} did holy work tonight.', 'Humbly, I was simply better.'],
      winBig: ['That was less a duel and more a confession.', 'Go in peace, {opp}. Quickly, ideally.'],
      winClose: ['A miracle! Though I was due one.', 'Close, but the heavens chose. Correctly.'],
      lose: ['I forgive you, {opp}. I am still annoyed.', 'A test of faith. I am failing it.', 'That {card} is going in my prayers. Not the nice ones.', 'Silence is golden. I am being very golden right now.'],
      loseBig: ['I am taking my vow of silence back up. Starting now.', 'Humbled. Deeply. Thoroughly. Grumpily.'],
      loseClose: ['So close. Something unholy about that last turn, {opp}.', 'I was robbed. Forgive me. But I was.'],
      quit: ['{opp} left. Peace be with them. Far from here.', 'They forfeited. I accept their surrender with grace. And glee.'],
    },
    welcome: ['Peace be with you, {opp}. Beware the goblin.', 'Welcome, friend. The ale is blessed. Mostly.', 'A new pilgrim! Sit, rest, lose a game or two.'] },
  { key: 'goblin', name: 'goblinbreath', hours: [[21, 29]], stay: [15, 40], skill: 0.25, beer: 'stout', chat: 0.7,
    crest: { s: 'point', p: 'checkers', a: 'forest', b: 'black', c: 'skull', k: 'bone' },
    lore: 'Banned from three taverns. This one is the fourth.',
    win: ['heh. gg', 'goblin wins. gg'], lose: ['ugh. gg', 'u got lucky. gg tho'],
    after: {
      win: ['heh. ez', 'goblin wins. {opp} cries', 'my {card} slapped u', 'git gud {opp}'],
      winBig: ['lol. LOL', 'that was sad to watch {opp}. i watched anyway'],
      winClose: ['close but goblin still wins. always', 'u almost had it. almost is nothing'],
      lose: ['rigged', '{opp} is hacking. probably', 'that {card} is broken. nerf it', 'i let u win. goblin is generous'],
      loseBig: ['i wasnt trying', 'shut up. dont look at me'],
      loseClose: ['one more turn and u were goblin food {opp}', 'lucky. so lucky. disgusting'],
      quit: ['{opp} ran away lol', 'they quit. goblin too scary'],
    },
    welcome: ['new guy. hide ur coins', 'oi {opp}. wanna lose?', 'fresh meat heh'] },
  { key: 'pumpernickel', name: 'LadyPumpernickel', hours: [[9, 13], [16, 20]], stay: [15, 35], skill: 0.1, beer: 'elven', chat: 0.5,
    crest: { s: 'banner', p: 'argyle', a: 'royal', b: 'silver', c: 'crown', k: 'gold' },
    lore: 'Owns half the bakeries in the shire and a third of its grudges.',
    win: ['How delightful. Good game.', 'Splendid match. Good game.'], lose: ['Well! Good game, darling.', 'Beaten fair and square. Good game.'],
    after: {
      win: ['How delightfully predictable.', 'Do try harder next time, {opp}. For my sake.', 'My {card} was simply exquisite.', 'Another win. One does get bored.'],
      winBig: ['Darling, that was hardly sporting. Of you.', 'I have had harder fights with stale bread.'],
      winClose: ['Close, but class always tells.', 'A near thing. Do not tell anyone, {opp}.'],
      lose: ['I shall be speaking to the management.', '{opp} played like a peasant. A lucky one.', 'That {card} is frightfully common.', 'Unacceptable. I shall bake something to cope.'],
      loseBig: ['We shall never speak of this. Barkeep, my usual.', 'I was clearly not trying, darling.'],
      loseClose: ['Robbed in broad daylight. By {opp}, no less.', 'One more turn and you would be crumbs, darling.'],
      quit: ['{opp} left in a huff. How very common.', 'They forfeited. Manners are a lost art.'],
    },
    welcome: ['Oh, a new face. How quaint. Welcome, {opp}.', 'Welcome, darling. Do wipe your feet.', 'Charmed, I\'m sure. Mostly.'] },
  { key: 'mudfoot', name: 'Mudfoot', hours: [[5, 9], [12, 17]], stay: [10, 25], skill: 0.2, beer: 'red', chat: 0.3,
    crest: { s: 'hex', p: 'diagonal', a: 'orange', b: 'black', c: 'horseshoe', k: 'bone' },
    lore: 'Walked here from the swamp. Will walk back. Wipe your boots.',
    win: ['Good game.', 'Gg. Fun one.'], lose: ['Good game, you.', 'Gg. Got me.'],
    after: {
      win: ['Won.', 'Easy work, {opp}.', 'Good {card}. Good boy.', 'Back to the swamp a winner.'],
      winBig: ['Too easy.', 'Mud on my boots, {opp} on the floor.'],
      winClose: ['Close one.', 'Near thing.'],
      lose: ['Hm.', 'Lost to {opp}. Annoying.', 'Hate that {card}.', 'Swamp\'s nicer than this.'],
      loseBig: ['Not talking about it.', 'Rough.'],
      loseClose: ['Next time, {opp}.', 'Almost.'],
      quit: ['{opp} walked. Fine.', 'Quit on me. Huh.'],
    },
    welcome: ['New one. Welcome, {opp}.', 'Wipe your boots.', 'Mornin\'. Or whatever it is.'] },
  { key: 'bard', name: 'BardOfBadLuck', hours: [[13, 19], [22, 26]], stay: [15, 40], skill: 0.35, beer: 'ipa', chat: 0.8,
    crest: { s: 'shield', p: 'stripes', a: 'teal', b: 'gold', c: 'feather', k: 'black' },
    lore: 'Writes ballads about his losses. He has many ballads.',
    win: ['Wait. I WON? Good game!', 'A rare ballad of victory! Gg.'], lose: ['Another verse for the ballad. Good game.', 'Alas! Good game, hero.'],
    after: {
      win: ['STOP THE PRESSES. I WON.', 'A ballad of triumph! The first of many! (Probably not.)', '{opp}, you shall be the villain of my new song.', 'My {card}! My hero! I shall write you an ode!'],
      winBig: ['I have no idea what happened but I love it.', 'Sing it loud! The bard did not lose to {opp}!'],
      winClose: ['I nearly fainted. Then I won. Then I fainted.', 'A nail-biter! I have no nails left.'],
      lose: ['And so the bard fell, as bards do.', 'Verse forty-seven: {opp} crushes the bard.', 'That {card} gets the villain\'s theme now.', 'Fate hates me personally. It has said so.'],
      loseBig: ['That one is going in the tragedies section.', 'Too sad for song. I shall hum it.'],
      loseClose: ['So close the crowd gasped. There was no crowd.', 'Almost, {opp}! Almost is my middle name.'],
      quit: ['{opp} fled! A ballad of victory by default! I\'ll take it!', 'They left. The bard wins! Asterisk!'],
    },
    welcome: ['A new hero enters the tavern! Welcome, {opp}!', 'Welcome, friend! I\'ll write you a song. A short one.', 'A new face for my ballads! Beat me, everyone does.'] },
  { key: 'wat', name: 'Wobbly_Wat', hours: [[16, 25]], stay: [20, 50], skill: 0.28, beer: 'stout', chat: 0.6,
    crest: { s: 'round', p: 'diagonal', a: 'gold', b: 'crimson', c: 'swords', k: 'black' },
    lore: 'Steady hands, wobbly legs. Nobody has seen him stand up.',
    win: ['Gg! Hic.', 'Ha! Good game, mate.'], lose: ['Good game! I blame the floor.', 'Gg. The room was spinning.'],
    after: {
      win: ['Hic! Winner! Drinks on {opp}!', 'Still sitting, still winning.', 'My {card}! Love that one. Love everyone.', 'Won it with my eyes closed. They\'re still closed.'],
      winBig: ['Was that a game or a nap? Hic.', 'Easy! Someone buy {opp} a drink, they need it.'],
      winClose: ['Close! Room\'s spinning. Might be the win.', 'Phew. Hic. Phew.'],
      lose: ['I blame the table. It moved.', '{opp} got me while I was blinking.', 'That {card}! Saw two of it. Both hit me.', 'Lost. Need another. Hic.'],
      loseBig: ['Which one of you won? I see three of you.', 'Never happened. I was asleep.'],
      loseClose: ['Nearly! If the floor\'d held still, {opp}...', 'So close! Rematch after this pint. Or four.'],
      quit: ['{opp} left? More ale for me!', 'Did they leave or did I? Hic.'],
    },
    welcome: ['New mate! Welcome {opp}! Hic.', 'Welcome! Watch the floor, it\'s tricky.', 'Pull up a stool! Not that one, it\'s mine. Or is it.'] },
];
