// Motley Doodle: the clues in the bucket, and how a typed answer is checked. No drawing here.
//
// Spelling is very forgiving: capitals, spaces, "a" and "the", plurals, typos and sounds-like spellings all pass. The one
// thing that does not pass is a different real word, so "car" is never "cat". OTHERS is the list of real words that sit
// close to an answer; if you add clues, add any near misses for them there.
(function () {
  // the first word is what goes on the folded clue, the ones after | are also right
  const CLUES = (
    'cat|kitty|kitten,dog|puppy,fish,bird,snake,spider,rabbit|bunny,turtle|tortoise,elephant,giraffe,pig,cow,horse,sheep|lamb,duck' + ',' +
    'chicken|hen|rooster,penguin,owl,frog|toad,mouse|rat,bee|wasp,butterfly,ladybug|ladybird,snail,octopus|squid,shark,whale,crab' + ',' +
    'jellyfish,starfish,lion,monkey,kangaroo,crocodile|alligator,dinosaur|t rex,bat,hedgehog|porcupine,camel,caterpillar,tree' + ',' +
    'flower|daisy,cactus,mushroom|toadstool,leaf,palm tree,sunflower,carrot,apple,banana,cherry|cherries,grapes,pineapple,strawberry' + ',' +
    'lemon|lime,watermelon,corn,pumpkin|jack o lantern,pizza,hamburger|burger|cheeseburger,hot dog,ice cream|ice cream cone' + ',' +
    'cake|birthday cake,cupcake|muffin,donut|doughnut,cookie|biscuit,egg|fried egg,cheese,bread|loaf,pretzel,popcorn,taco' + ',' +
    'french fries|fries|chips,sandwich,lollipop|lolly,candy cane,coffee|coffee cup|cup of coffee|mug,teapot|kettle' + ',' +
    'wine glass|wine|glass of wine,sun,moon,star,cloud,rain,rainbow,lightning|lightning bolt|thunder|bolt,snowflake,snowman' + ',' +
    'tornado|twister,volcano,mountain,island|desert island,wave,fire|flame|campfire,house|home,castle,door,window,chair,table,bed,lamp' + ',' +
    'clock|watch,key,lock|padlock,candle,mirror,bathtub|bath,toilet,broom,bucket|pail,ladder,hammer,saw,axe|hatchet,scissors,umbrella' + ',' +
    'glasses|sunglasses|spectacles,hat|top hat,crown,shoe|boot|sneaker,sock,shirt|t shirt,pants|trousers,dress,glove|mitten,ring,bow tie' + ',' +
    'necklace,backpack|rucksack,balloon,kite,present|gift,ball|beach ball,basketball,football,baseball,bowling|bowling ball,golf' + ',' +
    'tennis|tennis racket,skateboard,bicycle|bike,car,truck|lorry,bus,train,airplane|plane|aeroplane,helicopter,rocket|spaceship' + ',' +
    'boat|sailboat|ship,submarine,anchor,hot air balloon,tent,flag,bridge,lighthouse,windmill,igloo,pyramid,ferris wheel' + ',' +
    'traffic light|stop light,guitar,drum,piano|keyboard,trumpet|horn,bell,music|music note|note,book,pencil,paintbrush|brush' + ',' +
    'letter|envelope|mail,phone|telephone|cell phone,computer|laptop,television|tv,camera,light bulb|bulb,magnet,robot,battery,heart,eye' + ',' +
    'nose,ear,mouth|lips,hand,foot,tooth|teeth,skeleton,skull,mustache|moustache,beard,baby,angel,alien|ufo,mermaid|siren,ghost,witch' + ',' +
    'wizard,dragon,unicorn,zombie,vampire|dracula,mummy,knight,pirate,princess,king,queen,jester|clown,goblin,troll|ogre,minotaur|bull' + ',' +
    'cyclops,ninja,sword,shield,bow and arrow|archery|arrow,bomb,cannon,trebuchet|catapult,treasure chest|treasure,treasure map|map' + ',' +
    'potion,cauldron,magic wand|wand,torch,barrel|keg,beer|ale|pint,dice|die,playing card|card,dartboard|darts|target,coffin' + ',' +
    'gravestone|tombstone|grave,spider web|web|cobweb,bone,net,fishing|fishing rod,swing,slide,seesaw|teeter totter,trampoline,snowboard' + ',' +
    'skis|skiing,surfboard|surfing,parachute,maze|labyrinth,scarecrow,stairs|steps,well,fence,road,nest,feather,shell|seashell' + ',' +
    'sandcastle,sleeping|sleep|asleep,crying|cry|tears,running|run,kiss,dancing|dance,swimming|swim,snoring|snore').split(',').map(c => c.split('|'));
  const OTHERS = new Set((
    'groups forces goals singles boys bias bois days dads hours tons towns twins tunes hour' + ' ' +
    'aap abbot abby abe able aboard ace act action actor acts added adler advancing ae aero aerospace age agent agnes agree agrees ain aint aires airline' + ' ' +
    'airs al ala alan alec alex ali alias align all allan allegation allen alley allies ally alone aloud alps als alt amber ames amp ample anchored and' + ' ' +
    'anders andre angela angelo anger angle ankle anna annoy anon ant anton ants anyhow ap ape apes apply ar arab archer archers arches are ariel aroused' + ' ' +
    'array art artery arts asking aspire at ate atop aug aus author ave aw awe axel axis axle aye ba baba babe babylon bach back backed backs bad badge' + ' ' +
    'badger bae bag bahamas bail baird bait bake bakery bald bale bali ballot ballots ballroom balm bam ban band bane banging banking banning banter bar' + ' ' +
    'barbed barber bard bare barely barge barker barley barlow barnes barney barr barrage barred barren barrett barrier barrow barry bart base basel bash' + ' ' +
    'bashing basis basket bass batch bates batter battered battle bauer baxter bay bcs bd bea bead beak bean beans bear bearer bears beat beatles beck' + ' ' +
    'becker beckett beef been beep beetle beg beige bel bella belle belly belong belongs below belt ben bend benny bent bergen berger berries berry best' + ' ' +
    'bet beta beth better bey bid bidder bieber big bigger biker biking bill billing billion billy bind bing binge birdie bis bit bite bitten bitter' + ' ' +
    'bitterly bladder blah blame bland bleeding blew block bloom blower blowing blown blue blues blush boar board boast boating bob bodies body boeing bog' + ' ' +
    'boil boiled boiler boiling boko bold bolster bom bombay bombing bon bona bond bonding bong bonnie bono bonus bonuses bony boo boogie booking boom' + ' ' +
    'booming boon boone boost boosted booster booth booty border bore bored boring born borne boss bosses bot both bother bothers bottle bout bow bowed' + ' ' +
    'bowen bowie bowl bowman boxing boyd braces bracket brad brady brain brakes brat brave braves brawl break breaker bred breed brew brewer brewers bribe' + ' ' +
    'bridal bride brides bridget brig briggs bright bring brings broad brood brook brown browning browser browsing bruh bs bt bts bu buck buckle buckley' + ' ' +
    'bucks bud budget buds buenos buffer buffet bug bugs built bulk bullet bully bullying bum bumper bun bundle bunker buns burden burgess burglar burial' + ' ' +
    'buried burke burned burner burning burr burying bush bust buster busy but butler butter buy buyer buying buys buzz buzzer bye ca cab cable cad cafe' + ' ' +
    'caffeine cage cain cairo cal call cam came cameo cameron camp camper campers campus can canada canal canals cancel candid candidate candy cane canine' + ' ' +
    'canned cannes canning cannot canoe canon cant canton canyon cap cape capsule capt cara carb carbon cardboard cardio care cared carey cargo caring carl' + ' ' +
    'carlo carlos carol carole carpet carr carrie carries carroll carry carrying carson cart cartel carts carving cary cas case casing cass cassie cast' + ' ' +
    'caste castro casts catch catcher catches cater cathy cattle caucus causes cave cavs cease cecil cell cent center chai chain chamber chandler chap char' + ' ' +
    'chariot chase chassis chat cheap checked cheek cheeks cheeky cheer cheered cheers cheesy chefs chelsea chen cheney cheque cher cheryl chess chest' + ' ' +
    'chester chevy chi chic chick chicks child chin chinese ching chip choice choices choir choke choose chop chops chores chorus chose chow chris cider' + ' ' +
    'circuit cite citing clad clair clamp clan clans clashes class classed classes claude clauses clean clergy click clicked cling clip clips cloak clone' + ' ' +
    'clones closer clover co coastal coaster coat cobb cod coding cohort coin coke col cold colin collins colon colt com comb combine come comin coming' + ' ' +
    'commute commuter compete competed compiler composer compute computed con conan cone conn connie connor contain convey coo cook cooke cooked cooker' + ' ' +
    'cooking cooks cooling cop coping copying cor cora cord core corey cork corona corp cory cos costly cotton could courses court courts cousin coward' + ' ' +
    'cowards cowboy cowboys cox cpr cr cradle craig cranes crate crates crave craving crease creature creeping crescent crew crews crib cricket cringe' + ' ' +
    'crises crochet crow crowd crows cruises crush ct cube cubes cuddle cuff cunning cupboard curb cure cured cures curing curling curry cursing cut cute' + ' ' +
    'cutter cw cy cycle cycles cyclone dae daft daily dairy dale damon damp danced dancer dane dangling dante dar dare daring dark darling darren darryl' + ' ' +
    'dart dashboard dashing dat dating daunting dave de deacon deaf dear deck deco dee deer dei dell demon den denis dennis dense dent denying depot det' + ' ' +
    'deter dexter di dia diaz dickens did died diet dig dim dime din dine ding dining dion dip dips dir dire dirt dirty dis diseases dish ditch div dive' + ' ' +
    'diy do doc dock dod doe doi doj dolly dom dome don donate done dong donkey donor dont doo doom dora doris dorm dos dose dot doug dow downing drag' + ' ' +
    'drain drama dramas draper drawn dre dread dream dreams drown drug dry drying dublin duct due dug duke dull dummy dun dunk during dusk dwell dwight dye' + ' ' +
    'dyer dying ea earl earn easter eat eater eb ebook ed ee eg ego eight either elegant elevation elle ellen email emirates emitted emotion empire en eng' + ' ' +
    'ent enter er era err error est esther et ether eur euro euros eve ewing ey eyed facing facts fail fair fairies fairs fairy fake fall fallon fame fancy' + ' ' +
    'far fare fargo farmer farrell fart farther faster fasting fat father fathers fear fears feat feature feb fed fee feet fell fences fencing ferry fest' + ' ' +
    'fewer fiance fiat fibre fide field fife fig fight fighter fighters fighting file filing filler filling filming finding fine finishing finland fir' + ' ' +
    'fired firing firm fishy fist fitch fitted fitting five fixing fla flair flakes flanders flap flare flashes flashing flat flatter flaw flawed fleeing' + ' ' +
    'fleeting flies flight flip flips flock floor flora flores flow flowed flown flows flushing fly flyer flying fo fodder fog folder follower folly font' + ' ' +
    'foo food fool fooling footballer fore forget forster fort foster founder fountain fountains fowler fr frame frames frat free french frenchman fri' + ' ' +
    'fridge fried fright frightening fringe fro from frown fry frying full fuller fun funding funny furry further fury gadget gail gain gale gall gallon' + ' ' +
    'gamer gamers games gap gaps gases gasp gates gather gave gaze gear gears gee geese gen gentle germain gerry gesture gestures get gg gif gifs gig git' + ' ' +
    'gland glass glide glitter globe gloss glossy glover gmail goalie goat goin gold gone gore gotten grab grabs grace grade graded grader graders grades' + ' ' +
    'grain grains grams grants grape graph graphs gras grass grasses gravel gravy grieve grimes grip grips groom groove grove groves growers grown grudge' + ' ' +
    'guest guests gulf gun gupta gus gutter ha habit hacker had hah hai hail hair hairs haiti hal hale hall halt ham hamas hamburg hamlet hammered hamper' + ' ' +
    'hamster han handed handing handle handled handler handles handy hang hanging hank hanna hans hanson hard harder harmed harper harry hart hartford has' + ' ' +
    'hassle haste hatch hatched hate haters hath havana have hay hazard haze he headphone hear heard hears hearty heat heater heath heather hee heh height' + ' ' +
    'held hell hence henry her hes hex hey hiatus hike hiking hind hinder hindi hindu hindus hint hip hips hire hit hitch hitter hmmm hobbit hockey hoe hog' + ' ' +
    'hole holly holmes holt homer homie hon honda honey honoring hoodie hook hope horace horror horses hose host hot hotter hound housed how howe howling' + ' ' +
    'ht hug hull hume humor humour hun hunger hunter hunting hurdle hurry hurt hurting hurts hustle hut hyun iain ice iceland ie ig ignoring ike indo ing' + ' ' +
    'inland inning insight int ion ip iphone ips ireland irving ish islam islanders iss itch jacket jail jake jammed janet jar jasper jaw jeb jen jenner' + ' ' +
    'jennings jerry jesse jet jock jockey jog jolly jones jose jug jun kale kang kara karate kate kathy katie katy kay ke keen keeping keith ken kent kerry' + ' ' +
    'kev keyword kg ki kids kin kind kindle kindly kirsten kissing kit kitchen kits knit knot knowing kobe kong kristen kun kung kurds ky lab lack laden' + ' ' +
    'ladies lag lake lakers lam lama lame lance land landed landing landscape lane lansing lap laps lapse large larger largest larry lars laser lashes' + ' ' +
    'lastly latch later latte latter laurel law lawn lawyer layer laying le lea lead leader leafy leah leak lean leap leather led ledger lee leg len lender' + ' ' +
    'lennon lent leon leone leroy lesser lest lester let letting lever li liam lib lick lid lie lies life lift lifting light lighten lighter lighting' + ' ' +
    'lightly like liking lil lilly lim lima limb limbo limestone limiting limo limp lin line linen ling lining lip listen listening listing lit lite liter' + ' ' +
    'litre litter little liu liv live liz lizard load loan lobster loch locke locked locker log lone look lookin loop loops loot looting lore lori lose' + ' ' +
    'loser losses lotion lottery loud louder love lover low lowe lower lowers lowly lowry lp luca lucas luck lucky lump lurking luther lying lynn lyon ma' + ' ' +
    'mac mace mad madden made mae mag maga magical magician magna magnetic magnum magnus mai maid main maine mainland maintain maize maj make mal male mali' + ' ' +
    'mall man mane mann manned manner manning manson mantle mao mar marcel mare margot marine mario market marrow marry mart marvel mas mass masses master' + ' ' +
    'mastery mat match matched matches mate math matte matter matters max may mayor mayors meal meals mean means measure med meg mega men merger merry met' + ' ' +
    'meter meth mg mickey micro midland might migrate mike mikey mil mile miles mill mills milo milton mine ming miniature minor mint mirage mirrored miss' + ' ' +
    'missing mister misuse mitch mitt moan mock mocked mockery moines molly molten mommy mon mona monaco monday money monica monk monks mono monster' + ' ' +
    'montana monte month monty mood moonlight moor moose mop moron morris morrow morse mosaic moss moth motion motions moto motto mountainous mounting mp' + ' ' +
    'mu mud mum murder murray muse musk muster mute mvp myrtle myth myths nail nana nap narrow nasa nasty nat nate nation nato navigator ne near nearer' + ' ' +
    'neat nec ned neither neo nes ness new newest newman next nice nicest nightclub nights nike nina nine ninth nip nitrate node noise noisy none noon nope' + ' ' +
    'norman nos not noted noting notion notions notre now nt null nun nursing nut nxt nye oath oats obligatory obstacle odor offenses offer og oil oilers' + ' ' +
    'oily ol ole omitted onboard one onion operate option options ore oregon orion otter ow owe owing own owning oyster pacing packet pact paddle paid pain' + ' ' +
    'paint painters paints pair pairs pal palate pale palmer palo pamela pan panama pans panties paolo pap papal par parade parasite parcel parity parrot' + ' ' +
    'part parties parts party passes past paste pastel pat patch patches path patio patron pats pattern patton paul paula paulo paw paying peanut peanuts' + ' ' +
    'pear pee peel peer peg pen penal pence penelope pennies percent peril perry perth pest pet peter petition petitions peyton pg phil phoned phony photon' + ' ' +
    'phrase pi pic picket pie pier pike pile piles pill pills pin pine ping pink pinnacle pins pip piper piracy pirates pit pitch pitt place plain plains' + ' ' +
    'plan planet plank plans plant plants plate platter pleasure plight png pocket pockets point poison poland polio poll polling polls polly pool pools' + ' ' +
    'poor poppy porch port portion portions porto ports pose position poster potter pottery pow power pratt praying presence presented presenter presently' + ' ' +
    'president press pressure pretend pretext prevent prevents prices pride prince princes print printers private process prone proton prudent psg puck' + ' ' +
    'pull pumping pun punt pupil pupils purge purity purple pushing putin python quarrel quid quinn quite ra rabbi races racing racket rad rae raf raft rag' + ' ' +
    'rai raid raider rail raj rake ram ramon ramp ran rand rang ranging ranking rant rao rap raptors rate rather ratio ratios rattle rave raw ray read' + ' ' +
    'ready rear reassure reboot recent recycle red reed reese reg regent reid rein ren rene reno rent renting repent represent resent reset respectable' + ' ' +
    'rest rested reuters revision rex rey reyes rhino rice ride rider ridge ridges rift rig right righteous rightful ringing rink riot riots rip rips' + ' ' +
    'rising risking rita rite rn roam roar roaring roasted robbie robbins robin roche rock rocked rocker rockies rocks rocky rod rode roland roll rolling' + ' ' +
    'rollins rome ron rookie rookies room root rooted ropes rose roster rot roth rotten rounder rounding router row rowing rowling rt ru rub rubbing rue' + ' ' +
    'rug ruin ruining ruling rum rush rushing rutgers ruth ryan rye sa sac sack sad saddle sag sai sail sailed sailing sails sake sal sale saloon sam sami' + ' ' +
    'san sand sanders sane sang sank sao sap sas sat satire saunders save saving say saying scar scaring scars sci score scoring seam seams sean sears' + ' ' +
    'seattle see seeing seek seeker seeking seeks seem seeming seems seen sees seizing selfish sell semi sen sent sep serena serving set settle settled' + ' ' +
    'settlers settles setup sew sewing shack shake shale shall shannon shape shapes share sharing sharp shaw she shed sheen sheer sheet sheila shelf' + ' ' +
    'shelley shelly shelton shen sherry shi shia shift shin shining shire shock shop shore short shot should shove show shower showing shred si sick side' + ' ' +
    'sided sides siding sig sight sighting sightings signing sikh sim simmer sin sing singh sip sire sis sister site sk skating skeletal ski skid skies' + ' ' +
    'skill skin skinny skins skip skipping skirt sky skye slade slamming slander slang slap slapping sleek slice slid sliding slight slim slime sling slip' + ' ' +
    'slipping slips slope slopes slowed slower slowing smell smiled smiling smokey smoking smug snack snacks snare sneak sneaky sniper snowden snyder soak' + ' ' +
    'soaking soar soaring soc socket softball solid solids some son song songs sons sony soon sore sorry sorting sourcing south sow spaces spade spark' + ' ' +
    'sparrow speaker speakers special specially specials spectacular spectator spectators spectral speeding spell spice spices spies spike spikes spine' + ' ' +
    'spines spinner spite spoiler sporting spotlight spring spun spying squad sri sta stab stable stacks stag stages stain stains stake stakes stalls' + ' ' +
    'stamps stan stand stands stare staring stark starr starship start starts stat states stats status stay stays steamer steep steer steering stem' + ' ' +
    'stemming stems step steph stepping stew sting stir stock stop stops store stories storing story str straight strain strains straits strauss straw' + ' ' +
    'stray stress stresses string strips stroll struck stuffing stun stunning su sub subscribe subtle sue suing sum summaries summarized summer sung sunk' + ' ' +
    'sunlight sunni sup sur surfer surge surgery susan suv sw swam swan swans sweater sweep sweeping swell swine switch swore sworn swung tablet tac tack' + ' ' +
    'tad tagged tail tailed tails take tale tall tanaka tanning tao tap tapes tar tara targeted tart taste tat taught tea teacher team teams tear ted tee' + ' ' +
    'teen teens telescope televised tell tempo ten tenant tenants tend tender tends tens tense tenth terra terrain terror terry test tested tex text that' + ' ' +
    'thatcher thee their theirs then theories theory there theres these thicker thinker thinner third thirst thirty thor thorn three threw thrill throttle' + ' ' +
    'tibet tick ticket ticks tie tied tier tight tightening tile tiles tilt time tinder ting tip tips tire title tnt toaster today todd told toll tomatoes' + ' ' +
    'tombs tone toni tonight tonnes took torah tore torn torpedo torres tote touch tour tours tow towed tower towing traces track trades trail trainee' + ' ' +
    'trait trans traps tray tread treasurer treasury trek trenches trent trey trial trials trick tricky tries trio trolley trooper troopers troy truce true' + ' ' +
    'truly trump trumps trunk try tryin trying tuck tucked tucker tug tumble tummy tuning turin turk turks turned turner turning turret twain twenties' + ' ' +
    'twenty twilight twist twisted twists twitch twitter tying tyre tyres uefa ufc ulster umpire un unborn under uniform union unison uno upstairs uptake' + ' ' +
    'urge urged urges urging us utter utterly vader vain vale vance var varying vastly vat veg vent vest vested vet vettel vice vie viking vine violet vip' + ' ' +
    'volcanic volt vote vow vulcan wade wage wagner wagon wake wales wall wally wan wanda wander wang wanna want wanting wants war ward ware warmer warp' + ' ' +
    'warren was wash washing waste wat watched waterloo waved wayne wb we weaker weapon wear wears weather weave webb webster wed wee weeping wei weight' + ' ' +
    'weld welp wen wendy went wes west western wet what wheel wheels when which while whine whip whole wicket wide wider widow widows wife wig will willard' + ' ' +
    'willis willow willy win wind winds windsor windy wines wing wink winnie winning wins winter wipe wire wireless wisdom wise wiser wish wishing with' + ' ' +
    'witty wives wolf womb wool word worn worry worse wound wounds wow wraps wrath wright writ written wrong wrongs yale yard ye year years yee yell yen' + ' ' +
    'yet yield yikes ying yoon youth yummy yun zack zambia zen zion zip zone').split(' '));

  const squash = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]+/g, m => /[\u0300-\u036f']/.test(m) ? '' : ' ').trim().split(/ +/).filter((w, i, a) => a.length === 1 || !['a', 'an', 'the', 'some'].includes(w));
  const one = w => w.length > 3 ? w.replace(/ies$/, 'y').replace(/(s|x|ch|sh)es$/, '$1').replace(/([^s])s$/, '$1') : w;
  const flat = words => one(words.join(''));
  // letters swapped, missing, added or wrong: how many
  function apart(a, b) {
    let p2 = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); }
      p2 = p; p = c;
    }
    return p[b.length];
  }
  const slack = n => n < 3 ? 0 : n < 6 ? 1 : n < 9 ? 2 : 3;
  // roughly how a word sounds
  const sound = w => w.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/ph/g, 'f').replace(/([aeiou])gh(t|$)/g, '$1$2').replace(/tch/g, 'C').replace(/ch/g, 'C').replace(/sh/g, 'S').replace(/dg/g, 'j').replace(/c(?=[eiy])/g, 's').replace(/g(?=[eiy])/g, 'j').replace(/ck|c|q/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/wh/g, 'w')
    .replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiouyhw]/g, '').replace(/^[aeiou]/, 'A').replace(/(.)\1+/g, '$1');

  const ALL = new Map(); // every answer in the bucket, squashed, to the clues it is right for
  CLUES.forEach((c, k) => c.forEach(a => { const f = flat(squash(a)); if (!ALL.has(f)) ALL.set(f, new Set()); ALL.get(f).add(k); }));
  // is this guess right for clue k?
  function match(k, guess) {
    const words = squash(String(guess).slice(0, 60)); if (!words.length || !words[0]) return false;
    const right = [...new Set(CLUES[k].flatMap(a => [flat(squash(a)), squash(a).join('')]))], whole = flat(words), raw = words.join(''), forms = [whole, raw, raw.replace(/s$/, '')];
    if (forms.some(f => right.includes(f))) return true;
    // a different thing altogether, whole: "hot dog" is not "dog"
    if (ALL.has(whole) || OTHERS.has(whole) || OTHERS.has(raw)) return false;
    const close = g => right.some(r => apart(g, r) <= slack(r.length) || (g.length > 3 && sound(r).length > 1 && sound(g) === sound(r) && apart(g, r) <= slack(r.length) + 1));
    if (close(whole) || (!OTHERS.has(forms[2]) && close(raw))) return true;
    // or one of a few words is it: "big old castle"
    if (words.length < 2 || words.length > 4) return false;
    for (let i = 0; i < words.length; i++) for (let j = i + 1; j <= words.length; j++) { const g = flat(words.slice(i, j)); if (right.includes(g) || (!ALL.has(g) && !OTHERS.has(g) && !OTHERS.has(words.slice(i, j).join('')) && g.length > 3 && close(g))) return true; }
    return false;
  }
  const find = name => CLUES.findIndex(c => c[0] === name);

  const api = { CLUES, OTHERS, match, find, apart, sound };
  if (typeof window !== 'undefined') window.DOODLE_WORDS = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
