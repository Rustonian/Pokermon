// The Tavern Keeper's nightly word on the tournament (Dec 16). At midnight the database posts one Tavern line of kind
// 'keeper' holding the day's facts (tourney_recap() in section 31 of schema.sql: who beat whom, what was left standing,
// the knockouts). This file turns those facts into what she says. The same facts always give the same words, so every
// player reads the same story, and a line can be reworded here without touching the database.
//
// tell(facts, E) -> { head, intro, matches: [text], pair, stats: [[label, text]], next: [text], crown, outro }
// In the texts, [[name|id]] is a player (the app makes it a tappable name). Everything else is plain text.
(function (root) {
  'use strict';
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; }

  const INTRO = [
    'Gather round and mind the wet floor. Here is how the day went.',
    'Chairs up, candles low. I saw the whole thing from behind the bar.',
    'That is midnight, my loves. Blades down, ears open.',
    'I have swept up the teeth and counted the mugs. Now, the news.',
    'Hush, the lot of you. The Keeper has the floor.',
    'Last call has come and gone, so you will have to settle for gossip.',
    'Pull your stools in close. There was blood on my good rug today.',
    'Another day, another broken table. Let me tell you who broke it.',
  ];
  const OUTRO = [
    'Now off to bed. Tabs are due in the morning.',
    'Drink some water. Some of you need it.',
    'Whoever bled on the fiddle, I will find you.',
    'Sleep well, and leave the mugs where I can reach them.',
    'That is all from me. Somebody walk the Village Idiot home.',
    'The fire is nearly out, and so am I. Good night.',
    'Good night, brave hearts. You too, sore losers.',
  ];
  // how a match was won. {w} the winner, {l} the loser
  const LAST = [
    '{w} beat {l} by the skin of the teeth: only {s} was left standing, with {hp} HP.',
    '{w} and {l} traded blows to the very last. When the dust settled, {s} stood alone on {hp} HP.',
    'It came down to one for {w}. {s}, {hp} HP, and {l} with nobody left to send.',
    '{w} got past {l} with a single Player still upright. Take a bow, {s}, if {hp} HP will let you.',
  ];
  const ROUT = [
    '{w} flattened {l} and still had {n} Players standing. I had to look away.',
    '{w} went through {l} like a hot knife through my lard, with {n} Players to spare.',
    '{l} met {w} today and I am sorry to report it. {n} Players left over.',
    'I barely had time to pour before {w} was done with {l}. {n} Players still on their feet.',
  ];
  const FLAWLESS = ['{w} beat {l} without losing a single Player. Not one. I checked under the tables.', 'Not a scratch on the roster: {w} beat {l} and kept all {n} Players.'];
  const WON = [
    '{w} saw off {l} with {n} Players left.',
    '{w} bested {l}, {n} Players still standing at the end.',
    '{l} put up a proper fight, but {w} had {n} Players left when it was over.',
    '{w} sent {l} home with {n} Players to spare.',
  ];
  const BACK = [
    '{s} had already died once, mind you, and came back for more.',
    'On a second life, no less. {s} tried being dead and did not care for it.',
    '{s} had been dead already. Some folk never read the rules.',
  ];
  const COMEBACK = ['{w} was down to one Player with at least three against, and won it anyway.', 'At one point {w} had a single Player facing three or more. I had already written the sympathy card.'];
  const QUIT = ['{l} threw in the bar towel, so {w} goes through. I would like the towel back.', '{l} yielded and {w} advances. No shame in it. A little shame.'];
  const STALL = ['{l} owed the table a move when the bell tolled, so {w} takes it. The candle burns for no one.', 'Midnight struck with {l} still thinking. {w} goes through.'];
  const CLOCK = ['{w} and {l} ran out of night. {w} had used less of the clock and goes through.', 'No knockout by midnight. {w} played the quicker game, so {l} is the one who loses out.'];
  const SEED = ['{w} and {l} left it level at midnight, so the higher seed, {w}, goes through.'];
  const UNDEALT = ['{w} and {l} never dealt a card. {w} advances as the higher seed, and my dust has settled on the deck.'];
  const BOWED = ['{l} bowed out before a card was dealt, so {w} walks on through. Come back and see us, {l}.'];
  const BYE = ['{w} had a bye and spent the day by my fire, smelling of cider.', '{w} had nobody to fight and ate all the pretzels.'];

  // the blow that ended it. {k} who struck it, {v} who fell, {a} the attack. Christmas names have lines of their own (x)
  const END = {
    witch: '{k} ended it, melting {v} with {a}. Very insidious.', wizard: '{k} finished {v} with {a} and did not even thank the crowd.',
    twin_poppies: '{k} put {v} to bed for good.', pixie: 'The last blow came from {k}, who is the size of a spoon. Sorry, {v}.',
    ghost: '{k} finished {v}, and now nobody will sit in that corner.', siren: '{k} sang {v} straight to the bottom.',
    elf: '{k} put the last arrow in {v} and asked if we had any salad.', gypsy: '{k} finished {v} and says she saw it coming.',
    barbarian: '{k} finished {v} with {a}. Subtle as ever.', poison_oak: '{k} finished {v}. Do not touch the body.',
    zombie_cat_herd: '{k} finished {v}, then knocked a mug off my bar while looking me in the eye.', snapping_turtle: '{k} got there in the end and flattened {v}.',
    volcanic_rock: '{k} went off all over {v}. I have only just had the ceiling done.', cyclops: '{k} finished {v} with one good eye on the door.',
    orc: '{k} finished {v} and then complimented my soup.', minotaur: '{k} finished {v}. Nobody mention the china cabinet.',
    frogzilla: '{k} finished {v}, and there is a hole in my roof shaped like a frog.', demi_god: '{k} finished {v} and checked the mirror twice on the way out.',
    pirate_gang: '{k} finished {v} and took the spoons.', hunchback: '{k} finished {v}. I have always had a soft spot for that one.',
    shapeshifter: '{k} finished {v}, or someone who looked a lot like them did.', grendel: '{k} finished {v} and complained about the noise.',
    rogue: '{k} finished {v} with {a}. Nobody saw a thing. Nobody ever does.', reptilian: '{k} finished {v} without blinking.',
    jester: '{k} finished {v} and took a bow nobody asked for.', goblin: '{k} finished {v} and charged them for it.',
    street_rat: '{k} finished {v}. Wash your hands, everyone.', lightning_goddess: '{k} finished {v} with {a}, and every candle in the place went out.',
    white_wizard: '{k} finished {v} and called it a teachable moment.', zombie_barbarian: '{k} finished {v}. Slowly. Horribly. With his mouth open.',
    undead_barbarian: '{k} finished {v}, and he has been dead for years.', village_idiot: '{k} finished {v}. {k}! I have checked twice.',
    good_king: '{k} finished {v} and asked what was for pudding.', stressed_mom: 'I finished {v} myself, if you must know. House rules.',
    dragon: '{k} finished {v}, medium rare.', kraken: '{k} dragged {v} under. The floor is still damp.',
    grinch: '{k} finished {v} with {a}. The smell may never leave the curtains.', xmas_tree: '{k} finished {v}. Beaten by a decoration. I have no words.',
    coal: '{k} finished {v}. Somebody was on the naughty list.', sugar_plum: '{k} finished {v}, dancing the whole time.',
    gingerbread: '{k} finished {v} and ran, ran, as fast as he could.',
  };
  const ENDX = {
    twin_poppies: '{k} finished {v}. Two plants. {v} lost to two potted plants.', siren: '{k} finished {v} with {a}, and it was still better than the second verse.',
    elf: '{k} clocked in, finished {v}, and clocked out.', grendel: '{k} finished {v} with {a}. Nothing personal, just business.',
    undead_barbarian: '{k} finished {v} and has been insufferable about the crown ever since.', good_king: '{k} checked the list twice, then finished {v}.',
    stressed_mom: '{k} finished {v}. She has asked you all nicely, several times.', kraken: '{k} stuffed {v} in the sack and that was that.',
    street_rat: '{k} finished {v}. Beaten by knitwear.', barbarian: '{k} finished {v} with {a}. Crunch.',
  };
  // knockouts that were always going to be funny: killer>victim
  const PAIR = {
    'grinch>xmas_tree': '{k} took down {v}. Of all the things he could have picked.', 'xmas_tree>grinch': '{v} was flattened by {k}. Christmas sends its regards.',
    'grinch>good_king': '{k} knocked out {v}. The children are asking questions.', 'good_king>grinch': '{k} knocked out {v}. It appears he was on the list after all.',
    'grinch>sugar_plum': '{k} knocked out {v}. He really does hate all of it.', 'undead_barbarian>barbarian': '{k} got {v} at last. I am told it was a family matter.',
    'barbarian>undead_barbarian': '{k} cracked {v}. An old score, settled on my floor.', 'street_rat>good_king': '{k} laid {v} low. Royalty, meet rodent.',
    'good_king>street_rat': '{k} stooped to squash {v}. Beneath him, if you ask me.', 'coal>good_king': '{k} knocked out {v}. He used to hand those out.',
    'goblin>volcanic_rock': '{k} stabbed {v}. Stabbed. A volcano.', 'village_idiot>dragon': '{k} defeated {v}. The bards will want this one.',
    'village_idiot>demi_god': '{k} knocked out {v}. Somewhere a gymnasium has gone quiet.', 'zombie_cat_herd>street_rat': '{k} got {v}. Nature is healing.',
    'street_rat>zombie_cat_herd': '{k} got {v}. That is not how that is meant to go.', 'pixie>frogzilla': '{k} brought down {v}. Put that on a tapestry.',
    'demi_god>lightning_goddess': '{k} knocked out {v}. That is his father. Supper will be awkward.', 'lightning_goddess>demi_god': '{k} knocked out {v}, his own boy. Supper will be awkward.',
    'siren>pirate_gang': '{k} sank {v}. They never learn.', 'kraken>pirate_gang': '{k} took {v}, ship and all.', 'pirate_gang>kraken': '{k} bagged {v}. It is calamari for a week.',
    'elf>cyclops': '{k} shot {v} right where you would expect.', 'grendel>hunchback': '{k} put {v} out on the street. The bells have never sounded so sad.',
    'coal>volcanic_rock': '{k} put out {v}. A rock fight, and the smaller rock won.', 'sugar_plum>undead_barbarian': '{k} finished {v}. That is not in the ballet I saw.',
    'dragon>xmas_tree': '{k} met {v}. It went about how you would think.', 'dragon>elf': '{k} toasted {v}. Crunchy on the outside.',
    'white_wizard>wizard': '{k} beat {v}. It is always the beards.', 'wizard>white_wizard': '{k} beat {v}. It is always the beards.',
  };

  // the same, where the Christmas names make a different joke
  const PAIRX = { 'undead_barbarian>barbarian': '{k} got {v} at last. Somebody tell the ballet.', 'street_rat>good_king': '{k} laid {v} low. Royalty, meet laundry.',
    'good_king>street_rat': '{k} knocked out {v}. He has seen enough of those on the sleigh.' };

  const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? '' : o[k]));
  function tell(d, E) {
    const used = new Set(), seed = (d.slug || '') + ':' + d.day;
    // a line from a list, the same one every time for the same key, and never twice in one telling while others are left
    const pick = (list, key) => { let i = hash(seed + ':' + key) % list.length; for (let n = 0; n < list.length && used.has(list[i]); n++) i = (i + 1) % list.length; used.add(list[i]); return list[i]; };
    const who = p => (p && p.id ? `[[${p.name}|${p.id}]]` : p ? p.name : 'nobody');
    const mins = ms => { const m = Math.round(ms / 60000); return m < 1 ? 'under a minute' : m === 1 ? 'a minute' : m < 90 ? m + ' minutes' : (Math.round(m / 6) / 10) + ' hours'; };
    const all = (d.matches || []).map(m => read(m, E)), real = all.filter(m => !m.bye);
    const many = real.length > 4;

    const story = m => {
      const o = { w: who(m.w), l: who(m.l), n: m.left };
      if (m.bye) return fill(pick(BYE, m.id), o);
      if (!m.g) return fill(pick(m.early ? BOWED : UNDEALT, m.id), o);
      if (m.quit) return fill(pick(QUIT, m.id), o);
      if (m.why) return fill(pick(m.why === 'stall' ? STALL : m.why === 'clock' ? CLOCK : SEED, m.id), o);
      const out = [];
      if (m.left === 1 && m.last) {
        o.s = m.last.name; o.hp = m.last.hp; out.push(fill(pick(LAST, m.id), o));
        if (m.last.revived) out.push(fill(pick(BACK, m.id + 'b'), o));
      } else out.push(fill(pick(!m.lost ? FLAWLESS : m.left >= 4 ? ROUT : WON, m.id), o));
      if (m.comeback) out.push(fill(pick(COMEBACK, m.id + 'c'), o));
      if (m.end && (out.length < 2 || !many)) out.push(fill((m.end.skin && ENDX[m.end.kc]) || END[m.end.kc] || '{k} struck the last blow on {v} with {a}.', { k: m.end.k, v: m.end.v, a: m.end.a }));
      return out.join(' ');
    };
    // the best stories first, the byes last
    const juice = m => (m.bye ? -9 : !m.g ? -3 : m.quit ? -1 : m.why ? 0 : 3 + (m.left === 1 ? 4 - (m.last ? m.last.hp / 100 : 0) : 0) + (m.comeback ? 3 : 0) + (m.last && m.last.revived ? 2 : 0) + (!m.lost ? 2 : 0));
    const order = all.slice().sort((a, b) => juice(b) - juice(a) || (a.id < b.id ? -1 : 1));
    const matches = order.map(story);

    // one knockout to laugh about: a pair with a history if there was one, or else the biggest upset by size
    const kills = real.flatMap(m => m.kills.filter(k => k !== m.end)); // the last blows are told already
    let pair = '';
    const known = kills.filter(k => PAIR[k.kc + '>' + k.vc]).sort((a, b) => hash(seed + a.kc + a.vc) - hash(seed + b.kc + b.vc))[0];
    if (known) pair = fill((known.x && PAIRX[known.kc + '>' + known.vc]) || PAIR[known.kc + '>' + known.vc], known);
    else {
      const big = kills.filter(k => k.vhp - k.khp >= 30).sort((a, b) => (b.vhp - b.khp) - (a.vhp - a.khp) || (a.k < b.k ? -1 : 1))[0];
      if (big) pair = `${big.k} (${big.khp} HP on a good day) knocked out ${big.v} (${big.vhp}). Size is not everything.`;
    }

    const stats = [], top = (f, min) => { let b = null; for (const m of real) if (m.g) for (const s of m.seats) { const v = f(s); if (v >= min && (!b || v > b.v)) b = { v, s, m }; } return b; };
    const fallen = real.reduce((n, m) => n + (m.g ? m.seats[0].ko + m.seats[1].ko : 0), 0);
    if (fallen) stats.push(['Carried out', `${fallen} Player${fallen === 1 ? '' : 's'} knocked out`]);
    const long = real.filter(m => m.turns).sort((a, b) => b.turns - a.turns)[0];
    if (long) stats.push(['Longest match', `${who(long.w)} and ${who(long.l)}, ${long.turns} turns`]);
    const ace = top(s => (s.ace ? s.ace.n : 0), 2);
    if (ace) stats.push(['Deadliest', `${ace.s.ace.name}, ${ace.v} knockouts for ${who(ace.s.p)}`]);
    const hl = top(s => s.hl, 100); if (hl) stats.push(['Best nurse', `${who(hl.s.p)}, ${hl.v} HP healed`]);
    const fz = top(s => s.fz, 3); if (fz) stats.push(['Worst luck', `${who(fz.s.p)}, ${fz.v} flips lost`]);
    const sf = top(s => s.sf, 2); if (sf) stats.push(['Light fingers', `${who(sf.s.p)}, ${sf.v} cards stolen`]);
    const ms = top(s => s.ms, 5 * 60000); if (ms) stats.push(['Deepest thinker', `${who(ms.s.p)}, ${mins(ms.v)} on the clock`]);

    const gone = all.filter(m => m.out && m.l).map(m => who(m.l));
    const champ = d.champion ? who(d.champion) : '';
    return {
      head: `Day ${d.day}` + (d.rounds && d.rounds.length ? ' · ' + d.rounds.map(r => roundName(r, d.size)).join(' and ') : ''),
      intro: INTRO[(hash(d.slug || '') + d.day) % INTRO.length], matches, pair, stats,
      gone: gone.length ? `Out of the tournament: ${list(gone)}. The first one is on the house.` : '',
      next: champ ? [] : (d.next || []).map(m => `${who(m.a)} against ${who(m.b)}`),
      crown: champ ? `And that is the tournament. All hail ${champ}, champion of the ${d.name || 'tournament'}. Mugs up!` : '',
      outro: OUTRO[(hash(d.slug || '') + d.day) % OUTRO.length],
    };
  }
  function list(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function roundName(r, size) {
    const k = Math.round(Math.log2(size || 16)), n = +r.slice(1);
    if (r[0] === 'F') return n === 1 ? 'the Final' : 'the Final, deciding game';
    if (r[0] === 'W') return n === k ? 'Winners final' : 'Winners round ' + n;
    return n === 2 * (k - 1) ? 'Losers final' : 'Losers round ' + n;
  }
  // one match's facts, worked out from what the database kept of its game
  function read(m, E) {
    const s = m.w && m.b && m.w === m.b.id ? 1 : 0, P = [m.a, m.b], g = m.g || null;
    const r = { id: m.id, w: P[s], l: P[1 - s], bye: !m.b || !m.a, early: !!m.early, out: !!m.out, g, kills: [], seats: [], left: 0, lost: 0 };
    if (r.bye) { r.w = m.a || m.b; r.l = null; }
    if (!g) return r;
    const nm = (c, short) => { const i = { cid: c, x: g.xmas ? 1 : 0 }; try { return short ? E.shortName(i) : E.def(i).name; } catch (e) { return c; } };
    const hp = c => { try { return E.def({ cid: c, x: g.xmas ? 1 : 0 }).hp; } catch (e) { return 0; } };
    r.turns = g.turns || 0; r.quit = !!g.quit; r.why = (g.why && g.why.by) || '';
    const owner = {}, T = g.tally || [], ms = g.ms || [];
    g.pl.forEach((p, i) => {
      for (const iid of Object.keys(p.chars || {})) { const c = p.chars[iid].c; owner[nm(c)] = owner[nm(c, true)] = { i, c }; }
      const t = T[i] || {}, pk = Object.entries(t.pk || {}).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
      r.seats.push({ p: P[i], ko: p.ko || 0, hl: t.hl || 0, fz: t.fz || 0, sf: t.sf || 0, ms: +ms[i] || 0, ace: pk ? { name: nm(pk[0].replace(/^p\d_/, '')), n: pk[1] } : null });
    });
    const W = g.pl[s], up = (W.up || []).map(iid => W.chars[iid]).filter(Boolean);
    r.left = up.length; r.lost = W.ko || 0; r.comeback = !!(T[s] && T[s].cb);
    if (up.length === 1) r.last = { name: nm(up[0].c), hp: Math.max(0, hp(up[0].c) - (up[0].d || 0)), revived: !!up[0].r };
    // who knocked out whom, from the log (its last 80 lines, so a long match has lost its early ones)
    let by = null;
    for (const l of g.log || []) {
      if (/^--- /.test(l)) { by = null; continue; }
      let x = /^(.+?) uses (.+)!$/.exec(l); if (x && owner[x[1]]) { by = { k: x[1], a: x[2], o: owner[x[1]] }; continue; }
      x = /^(.+) is knocked out!$/.exec(l); const v = x && owner[x[1]];
      if (v && by && by.o.i !== v.i) { const e = { k: by.k, a: by.a, kc: by.o.c, v: x[1], vc: v.c, khp: hp(by.o.c), vhp: hp(v.c), by: by.o.i, x: !!g.xmas, skin: !!g.xmas && nm(by.o.c) !== E.BY_ID[by.o.c].name }; r.kills.push(e); r.end = e; }
      else if (v) r.end = null; // poison, its own recoil: no last blow to tell of
    }
    if (r.end && r.end.by !== s) r.end = null;
    return r;
  }
  const api = { tell, END, ENDX, PAIR: Object.assign({}, PAIRX, PAIR) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MOTLEY_RECAP = api;
})(typeof window !== 'undefined' ? window : globalThis);
