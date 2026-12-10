// Who the ten Tavern Regulars are (section 19 of schema.sql). Edit a line here and redeploy tavern-keeper.
// name:    their username (3 to 16 letters, digits, _ or single spaces). Only used when the Regular is first made.
// hours:   when they tend to drop in, in Central time, as [from, to) hour pairs (to past 24 wraps past midnight).
// stay:    how long a visit lasts, in minutes [least, most].
// skill:   0 to 1. How often they pass up the computer's best play. 0.05 is sharp, 0.35 is a pushover.
// beer:    their usual, a beer id from beers.js (stout, red, ipa, elven or poison).
// chat:    0 to 1, how chatty they are (how likely they are to chime in second when a newcomer arrives).
// crest:   shape, pattern, two field colors, center, center color (crest.js lists the choices).
// lore:    one line shown on their profile, under "Tavern Regular".
// win/lose: the good game line in the game's own chat when a match ends.
// after:   what they say in the Tavern after each match (Dec 9: the only time they talk there, besides welcomes).
//          win/lose fit any result; Big is a rout (3+ Players still standing for the winner), Close is down to the
//          last Player, quit is the other player forfeiting. {opp} is the other player's name, {card} the winner's
//          Player still in the Arena. About half the time a line with {opp} is picked, so they name you only sometimes.
// Dec 9: SirFlagon, BrotherHops, Turnip_Knight and Mudfoot are the honorable ones (gracious win or lose, kind to
//          newcomers). OldMags, ThimbleWitch, goblinbreath and LadyPumpernickel stay sour; the Bard and Wat are cheerful.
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
      win: ['Victory, and with honor. The only kind worth having.', '{opp} fought like a true knight. Fortune smiled on me today.', 'My {card} served nobly. Credit where it is due.', 'Well fought, all. Who seeks a friendly bout next?'],
      winBig: ['A lopsided day. Every knight has them, on both sides of the sword.', '{opp}, keep your chin up. I lost my first hundred.'],
      winClose: ['That could have gone either way. A true contest!', 'By a hair, {opp}. You have my respect.'],
      lose: ['Bested fairly. I salute the victor.', '{opp} outfought me. A lesson, gladly taken.', 'That {card} was magnificent. I tip my helm.', 'Defeat is a fine teacher. I shall study hard.'],
      loseBig: ['Thoroughly beaten. Honor to the winner.', 'I have much to learn. Who shall teach me next?'],
      loseClose: ['A glorious near thing! Well played to the very end.', 'Down to the last blow, {opp}. A duel for the ballads.'],
      quit: ['{opp} had to leave the field. No shame in it. Rest well.', 'A win by forfeit is no win to boast of. Return soon, friend.'],
    },
    welcome: ['Hail, {opp}! Welcome to the Tavern. My sword is yours.', 'A new face! Ask me anything, I am glad to help.', 'Welcome, friend. You will find good company here. Mostly.'] },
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
      win: ['I won! Thank you for playing with me!', 'Good game, {opp}! That was so fun!', 'My {card} was so brave today. Proud of it!', 'The turnip prevails! But kindly!'],
      winBig: ['Don\'t worry, I lose like that all the time!', '{opp}, want a turnip? They make everything better.'],
      winClose: ['Phew! You almost had me! That was great!', 'By a turnip\'s whisker! Well played, {opp}!'],
      lose: ['You beat me fair and square! Good job!', '{opp} is really good! I want to learn from them.', 'That {card} was amazing! I clapped. Out loud.', 'Lost, but I had fun. That counts!'],
      loseBig: ['Mashed! But happily mashed.', 'Wow, I learned so much. Mostly about losing.'],
      loseClose: ['So close! Best game I\'ve had all week!', 'Great game, {opp}! Rematch soon? Please?'],
      quit: ['{opp} had to go. I hope they\'re okay!', 'They left! I\'ll save them a turnip.'],
    },
    welcome: ['A new friend! Hello {opp}! I am a knight!', 'Welcome! If you need help, ask me. Or Brother Hops, he knows more.', 'Hail, newcomer! So glad you\'re here!'] },
  { key: 'thimble', name: 'ThimbleWitch', hours: [[20, 27]], stay: [20, 50], skill: 0.08, beer: 'poison', chat: 0.4,
    crest: { s: 'diamond', p: 'stripes', a: 'black', b: 'purple', c: 'flame', k: 'gold' },
    lore: 'Brews the Poison Apple Ale herself. Will not say what is in it.',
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
      win: ['Peace be with you, {opp}. Well played.', 'A blessed game. Thank you for it.', 'My {card} had a good day. We give thanks.', 'Win or lose, a good game is a gift.'],
      winBig: ['Do not be discouraged. Every pilgrim stumbles.', '{opp}, come sit with me. I will share what I know.'],
      winClose: ['A near thing! Surely the heavens enjoyed that one.', 'Close, {opp}. You played with a brave heart.'],
      lose: ['A humbling. I am grateful for it.', '{opp} played beautifully. I am glad to have seen it.', 'That {card} was a marvel. Blessings upon it.', 'I lost, and yet all is well. A good evening.'],
      loseBig: ['Thoroughly bested. A fine lesson in humility.', 'I shall meditate on that one. With an ale.'],
      loseClose: ['So close! What a joy that game was, {opp}.', 'A finish worth a prayer of thanks. Well played.'],
      quit: ['{opp} had to go. Peace go with them.', 'A forfeit. May they return soon. All is forgiven.'],
    },
    welcome: ['Peace be with you, {opp}. Welcome, friend.', 'Welcome! Sit, rest. All are welcome here.', 'A new pilgrim! May your cards be kind.'] },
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
      win: ['Good game.', 'Good game, {opp}. Played well.', 'Good {card}. Did its job.', 'Fair fight. Thanks.'],
      winBig: ['Rough one. Happens to all of us.', 'Keep at it, {opp}. You\'ll get there.'],
      winClose: ['Close one. Good game.', 'Near thing, {opp}. Well played.'],
      lose: ['Fair win.', 'Well done, {opp}.', 'That {card}. Good play.', 'Earned that one.'],
      loseBig: ['Taught me a thing or two.', 'Beat me clean. Respect.'],
      loseClose: ['Good game, {opp}. Close.', 'Almost. Well played.'],
      quit: ['{opp} had to go. No matter.', 'Left early. Hope all\'s well.'],
    },
    welcome: ['Welcome, {opp}.', 'Glad you came. Stay a while.', 'Mornin\'. Pull up a stool.'] },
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
