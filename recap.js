// The Tavern Keeper's nightly word on the tournament (Dec 16). At midnight the database posts one Tavern line of kind
// 'keeper' holding the day's facts (tourney_recap() in section 31 of schema.sql: who beat whom, what was left standing,
// the knockouts). This file turns those facts into what she says. The same facts always give the same words, so every
// player reads the same story, and a line can be reworded here without touching the database.
//
// Each match is one plain line. The jokes are all in Matchup of the day (Ruston, Dec 16).
// tell(facts, E) -> { head, intro, matches: [text], pair, stats: [[label, text]], gone, next: [text], crown }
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
  // Matchup of the day. {k} who struck the blow, {v} who fell, {a} the attack. First what she has to say about {k}.
  // Christmas names have lines of their own (the X lists)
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

  // then what she has to say about {v}, who lost
  const FALL = {
    witch: '{v} went down muttering about the weather.', wizard: '{v} left a scorch mark shaped like regret.', twin_poppies: '{v} wilted, both of them, on the count of three.',
    pixie: 'I swept {v} up with the crumbs, very gently.', ghost: 'How you knock out a ghost is between you and your priest.', siren: '{v} hit one last high note. I am down two windows.',
    elf: '{v} blamed the wind. We were indoors.', gypsy: '{v} claims to have foreseen it, which raises questions.', barbarian: '{v} fell on my second-best table. That makes four this year.',
    poison_oak: 'Nobody will carry {v} out. I have asked for volunteers.', zombie_cat_herd: '{v} landed on their feet, then fell over anyway.', snapping_turtle: '{v} is on his back by the door and cannot get up. Step around.',
    volcanic_rock: '{v} has gone out. I was using that to heat the soup.', cyclops: '{v} never saw it coming, at least not on that side.', orc: '{v} cried a little. We all pretended not to notice.',
    minotaur: '{v} got lost on the way to the exit.', frogzilla: '{v} croaked. I am sorry. Somebody had to.', demi_god: '{v} would like it known that he slipped.',
    pirate_gang: '{v} went down with the ship. There was no ship.', hunchback: '{v} did not deserve that and I will not hear otherwise.', shapeshifter: '{v} turned into a stool halfway through. I have sold it.',
    grendel: '{v} wants a word with whoever is in charge of this story.', rogue: '{v} slipped out the back, flat on a board.', reptilian: '{v} shed a whole skin on my floor. It is still there.',
    jester: '{v} got the biggest laugh of his life on the way down.', goblin: '{v} tried to pick a pocket from the floor. You have to admire it.', street_rat: 'I have been after {v} with a broom since spring.',
    lightning_goddess: '{v} has gone home to sulk, so expect rain.', white_wizard: '{v} said it was all part of the plan. It was not.', zombie_barbarian: '{v} was dead when he came in, so I am calling it even.',
    undead_barbarian: '{v} has died so often I give him a punch card.', village_idiot: '{v} is fine. He thinks he won.', good_king: 'Long live {v}. Well. Lived.',
    stressed_mom: 'That was me, and I would rather we moved on.', dragon: '{v} was saving up for a hoard. I have the tip jar.', kraken: '{v} needs eight bandages and a very big tub.',
    grinch: '{v} says he never liked it here anyway.', xmas_tree: 'There are needles everywhere. I will be finding {v} until spring.', coal: '{v} cracked. Under pressure, if you can believe it.',
    sugar_plum: '{v} dissolved. Do not leave her near the tea.', gingerbread: '{v} lost a leg and somebody ate it.',
  };
  const FALLX = {
    twin_poppies: 'I had only just watered {v}.', siren: '{v} stopped mid-verse. A few of you clapped, and I saw who.', elf: '{v} has filed a complaint with the workshop.', grendel: '{v} had the burial itemized.',
    undead_barbarian: 'That is the end of the tail for {v}.', good_king: '{v} shook like a bowl of jelly and then stopped.', stressed_mom: '{v} finally got to lie down.', kraken: '{v} is in the sack now. See how he likes it.',
    street_rat: '{v} came apart at the seams.', barbarian: '{v} went to pieces. There is a spring under the piano.',
  };

  const SIZE = ['That is {khp} HP toppling {vhp}, for anyone who still thinks size matters.', '{khp} HP against {vhp}. I would have lost money on that.', 'On paper it was {vhp} HP to {khp}. Paper burns lovely, as it happens.'];
  const MEET = ["{A}'s {k} met {B}'s {v} on my good rug.", "{B} sent out {v}. {A} had {k} waiting.", "Picture it: {A}'s {k} on one side, {B}'s {v} on the other.", "The whole bar turned round when {A}'s {k} squared up to {B}'s {v}."];

  const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? '' : o[k]));
  function tell(d, E) {
    const used = new Set(), seed = (d.slug || '') + ':' + d.day;
    // a line from a list, the same one every time for the same key, and never twice in one telling while others are left
    const pick = (list, key) => { let i = hash(seed + ':' + key) % list.length; for (let n = 0; n < list.length && used.has(list[i]); n++) i = (i + 1) % list.length; used.add(list[i]); return list[i]; };
    const who = p => (p && p.id ? `[[${p.name}|${p.id}]]` : p ? p.name : 'nobody');
    const mins = ms => { const m = Math.round(ms / 60000); return m < 1 ? 'under a minute' : m === 1 ? 'a minute' : m < 90 ? m + ' minutes' : (Math.round(m / 6) / 10) + ' hours'; };
    const all = (d.matches || []).map(m => read(m, E)), real = all.filter(m => !m.bye);

    const pl = n => `${n} Player${n === 1 ? '' : 's'}`;
    // one plain line a match: who won, how, and what was left
    const story = m => {
      const w = who(m.w), l = who(m.l);
      if (m.bye) return `${w} had a bye.`;
      if (!m.g) return m.early ? `${w} advances. ${l} withdrew.` : `${w} advances on seed. ${l} and ${w} never played.`;
      if (m.quit) return `${w} beat ${l} by forfeit.`;
      if (m.why) return m.why === 'stall' ? `${w} beat ${l} at midnight, with ${l} to move.` : m.why === 'clock' ? `${w} beat ${l} at midnight on the clock.` : `${w} beat ${l} at midnight on seed.`;
      return `${w} beat ${l} with ${m.last ? `only ${m.last.name} left (${m.last.hp} HP)` : `${pl(m.left)} left`}.`;
    };
    const rank = m => (m.bye ? 3 : !m.g ? 2 : m.quit || m.why ? 1 : 0);
    const matches = all.slice().sort((a, b) => rank(a) - rank(b)).map(story);

    // Matchup of the day: the one place she tells a story. A pair with a history first, or else the likeliest to be funny
    const kills = real.flatMap(m => m.kills.map(k => Object.assign({ A: who(m.side[k.by]), B: who(m.side[1 - k.by]) }, k)));
    const dice = k => hash(seed + k.kc + '>' + k.vc) % 40, gap = k => k.vhp - k.khp;
    const star = kills.sort((a, b) => (PAIR[b.kc + '>' + b.vc] ? 1000 : 0) + gap(b) + dice(b) - (PAIR[a.kc + '>' + a.vc] ? 1000 : 0) - gap(a) - dice(a) || (a.k < b.k ? -1 : 1))[0];
    let pair = '';
    if (star) {
      const key = star.kc + '>' + star.vc, known = (star.x && PAIRX[key]) || PAIR[key];
      pair = [fill(pick(MEET, 'meet'), star), fill(known || (star.skin && ENDX[star.kc]) || END[star.kc] || '{k} finished {v} with {a}.', star), fill((star.vskin && FALLX[star.vc]) || FALL[star.vc] || '', star),
        gap(star) >= 40 ? fill(pick(SIZE, 'size'), star) : ''].filter(Boolean).join(' ');
    }

    // ---- the stats sheet: five that are always there when the day has them, and two more that change from day to day
    const stats = [], add = (k, v) => { if (v) stats.push([k, v]); };
    const done = real.filter(m => m.g && !m.quit && !m.why), by = done.slice().sort((a, b) => b.turns - a.turns || (a.id < b.id ? -1 : 1));
    const pairOf = m => `${who(m.w)} and ${who(m.l)}, ${m.turns} turns`;
    const seats = real.filter(m => m.g).flatMap(m => m.seats.map((s, i) => Object.assign({ m, won: m.seats[i].p === m.w }, s)));
    const best = (f, min) => { let b = null; for (const s of seats) { const v = f(s); if (v >= min && (!b || v > b.v)) b = { v, s }; } return b; };
    if (by.length) add('Longest match', pairOf(by[0]));
    if (by.length > 1) add('Shortest match', pairOf(by[by.length - 1]));
    const mvp = best(s => (s.ace ? s.ace.n * 100 + (s.won ? 50 : 0) + (s.ace.up ? 25 : 0) : 0), 100);
    if (mvp) { const a = mvp.s.ace; add('MVP', `${a.name} for ${who(mvp.s.p)}, ${a.n} knockout${a.n === 1 ? '' : 's'}${a.up ? (mvp.s.m.last ? ' and the last one standing' : ' and still standing') : ''}`); }
    const poor = seats.filter(s => s.paper).sort((a, b) => a.paper - b.paper)[0];
    if (poor && seats.length > 2) add('Worst bench dealt', `${who(poor.p)}: ${list(poor.team)}${poor.won ? '. Won anyway' : ''}`);
    const dog = done.filter(m => m.w.seed && m.l.seed && m.w.seed - m.l.seed >= 2).sort((a, b) => (b.w.seed - b.l.seed) - (a.w.seed - a.l.seed))[0];
    if (dog) add('Underdog win', `${who(dog.w)} (seed ${dog.w.seed}) over ${who(dog.l)} (seed ${dog.l.seed})`);
    else { const weak = done.map(m => { const a = m.seats.find(s => s.p === m.w), b = m.seats.find(s => s.p === m.l); return { m, d: b.paper - a.paper }; }).filter(x => x.d >= 20).sort((a, b) => b.d - a.d)[0];
      if (weak) add('Underdog win', `${who(weak.m.w)} over ${who(weak.m.l)}, with the weaker team`); }
    const fallen = real.reduce((n, m) => n + (m.g ? m.seats[0].ko + m.seats[1].ko : 0), 0);
    const top = (f, min, say) => () => { const b = best(f, min); return b && say(b); };
    const more = [
      ['Closest call', () => { const m = done.filter(x => x.last).sort((a, b) => a.last.hp - b.last.hp)[0]; return m && `${who(m.w)}, won on ${m.last.name}'s last ${m.last.hp} HP`; }],
      ['Most healing', top(s => s.hl, 100, b => `${who(b.s.p)}, ${b.v} HP`)],
      ['Worst luck', top(s => s.fz, 3, b => `${who(b.s.p)}, ${b.v} flips lost`)],
      ['Deepest thinker', top(s => s.ms, 5 * 60000, b => `${who(b.s.p)}, ${mins(b.v)} on the clock`)],
      ['Most cards stolen', top(s => s.sf, 2, b => `${who(b.s.p)}, ${b.v}`)],
      ['Best bench dealt', () => { const s = seats.filter(x => x.paper).sort((a, b) => b.paper - a.paper)[0]; return s && seats.length > 2 && `${who(s.p)}: ${list(s.team)}${s.won ? '' : '. Lost anyway'}`; }],
      ['Fastest hands', () => { const s = seats.filter(x => x.ms && x.m.turns && !x.m.quit && !x.m.why).sort((a, b) => a.ms - b.ms)[0]; return s && `${who(s.p)}, ${mins(s.ms)} for the whole match`; }],
      ['Carried out', () => fallen > 1 && `${fallen} Players knocked out`],
      ['Biggest turn', top(s => s.mk, 2, b => `${who(b.s.p)}, ${b.v} knockouts in one turn`)],
    ];
    for (let k = 0, n = 0; k < more.length && n < 2; k++) { const [label, f] = more[(d.day * 2 - 2 + k) % more.length], v = f(); if (v) { add(label, v); n++; } }

    const gone = all.filter(m => m.out && m.l).map(m => who(m.l));
    const champ = d.champion ? who(d.champion) : '';
    return {
      head: `Day ${d.day}` + (d.rounds && d.rounds.length ? ' · ' + d.rounds.map(r => roundName(r, d.size)).join(' and ') : ''),
      intro: INTRO[(hash(d.slug || '') + d.day) % INTRO.length], matches, pair, stats,
      gone: gone.length ? `Out of the tournament: ${list(gone)}.` : '',
      next: champ ? [] : (d.next || []).map(m => `${who(m.a)} against ${who(m.b)}`),
      crown: champ ? `And that is the tournament. All hail ${champ}, champion of the ${d.name || 'tournament'}. Mugs up!` : '',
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
    const r = { id: m.id, w: P[s], l: P[1 - s], side: P, bye: !m.b || !m.a, early: !!m.early, out: !!m.out, g, kills: [], seats: [], left: 0 };
    if (r.bye) { r.w = m.a || m.b; r.l = null; }
    if (!g) return r;
    const nm = (c, short) => { const i = { cid: c, x: g.xmas ? 1 : 0 }; try { return short ? E.shortName(i) : E.def(i).name; } catch (e) { return c; } };
    const hp = c => { try { return E.def({ cid: c, x: g.xmas ? 1 : 0 }).hp; } catch (e) { return 0; } };
    r.turns = g.turns || 0; r.quit = !!g.quit; r.why = (g.why && g.why.by) || '';
    const skin = c => !!g.xmas && nm(c) !== E.BY_ID[c].name; // goes by another name in the Christmas deck
    const owner = {}, T = g.tally || [], ms = g.ms || [];
    g.pl.forEach((p, i) => {
      for (const iid of Object.keys(p.chars || {})) { const c = p.chars[iid].c; owner[nm(c)] = owner[nm(c, true)] = { i, c }; }
      const t = T[i] || {}, pk = Object.entries(t.pk || {}).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
      r.seats.push({ p: P[i], ko: p.ko || 0, hl: t.hl || 0, fz: t.fz || 0, sf: t.sf || 0, ms: +ms[i] || 0, mk: t.mk || 0,
        team: Object.values(p.chars || {}).map(c => nm(c.c, true)).sort(), paper: Object.values(p.chars || {}).reduce((n, c) => n + ((E.BY_ID[c.c] || {}).paper || 0), 0),
        ace: pk ? { name: nm(pk[0].replace(/^p\d_/, '')), n: pk[1], up: (p.up || []).includes(pk[0]) } : null });
    });
    const W = g.pl[s], up = (W.up || []).map(iid => W.chars[iid]).filter(Boolean);
    r.left = up.length;
    if (up.length === 1) r.last = { name: nm(up[0].c), hp: Math.max(0, hp(up[0].c) - (up[0].d || 0)) };
    // who knocked out whom, from the log (its last 80 lines, so a long match has lost its early ones)
    let by = null;
    for (const l of g.log || []) {
      if (/^--- /.test(l)) { by = null; continue; }
      let x = /^(.+?) uses (.+)!$/.exec(l); if (x && owner[x[1]]) { by = { k: x[1], a: x[2], o: owner[x[1]] }; continue; }
      x = /^(.+) is knocked out!$/.exec(l); const v = x && owner[x[1]];
      if (v && by && by.o.i !== v.i) { const e = { k: by.k, a: by.a, kc: by.o.c, v: x[1], vc: v.c, khp: hp(by.o.c), vhp: hp(v.c), by: by.o.i, x: !!g.xmas, skin: skin(by.o.c), vskin: skin(v.c) }; r.kills.push(e); }
    }
    return r;
  }
  const api = { tell, END, ENDX, FALL, FALLX, PAIR: Object.assign({}, PAIRX, PAIR) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MOTLEY_RECAP = api;
})(typeof window !== 'undefined' ? window : globalThis);
