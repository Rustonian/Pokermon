// The Tavern Keeper's nightly word on the tournament (Dec 16). When the day's matches end the database posts one Tavern line of kind
// 'keeper' holding the day's facts (tourney_recap() in section 31 of schema.sql: who beat whom, what was left standing,
// the knockouts). This file turns those facts into what she says. The same facts always give the same words, so every
// player reads the same story, and a line can be reworded here without touching the database.
//
// Each match is one plain line, no jokes (Ruston, Dec 16; a Matchup of the day with jokes was tried and dropped that day).
// tell(facts, E) -> { head, intro, matches: [text], stats: [[label, text]], gone, notice, next: [text], crown }
// A line with facts.type 'board' is her word on a finished month or year of the leaderboard (Dec 18): who topped it,
// who came close, who played the most, and the trophy. Short and sweet, recognition only (Ruston, Dec 18).
// In the texts, [[name|id]] is a player (the app makes it a tappable name). Everything else is plain text.
(function (root) {
  'use strict';
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; }

  const INTRO = [
    'Gather round and mind the wet floor. Here is how the day went.',
    'Chairs up, candles low. I saw the whole thing from behind the bar.',
    'That is time, my loves. Blades down, ears open.',
    'I have swept up the teeth and counted the mugs. Now, the news.',
    'Hush, the lot of you. The Keeper has the floor.',
    'Last call has come and gone, so you will have to settle for gossip.',
    'Pull your stools in close. There was blood on my good rug today.',
    'Another day, another broken table. Let me tell you who broke it.',
  ];
  // ---- the leaderboard: a month or a year is over (board_awards() in section 34 of schema.sql)
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const ANIMALS = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
  const BOARD_INTRO = [
    'Mugs down a moment. The board has been read and the chalk wiped.',
    'Gather in. Before the slate is cleaned, credit where it is due.',
    'I keep a tally behind the bar, you know. Here is how it ended.',
    'Quiet now. The Keeper has names to read.',
  ];
  const cap1 = w => w ? w[0].toUpperCase() + w.slice(1) : '';
  function tellBoard(d) {
    const who = p => (p && p.id ? `[[${p.name}|${p.id}]]` : p ? p.name : 'nobody');
    const rec = p => `${p.wins} win${p.wins === 1 ? '' : 's'}, ${p.losses} loss${p.losses === 1 ? '' : 'es'}`;
    const [y, mo] = String(d.period || '').split('-').map(Number), top = d.top || [], a = top[0], K = cap1(d.kind);
    const stats = [], add = (k, v) => { if (v) stats.push([k, v]); };
    if (mo) {
      add('Top player', a && `${who(a)}, ${rec(a)}`);
      add('Close behind', top.slice(1).map(p => `${who(p)} (${p.wins}-${p.losses})`).join(' and '));
    } else {
      ['Gold', 'Silver', 'Bronze'].forEach((k, i) => add(k, top[i] && `${who(top[i])}, ${rec(top[i])}`));
      add('Monthly winners', (d.months || []).map(m => `${MONTHS[+m.period.slice(5) - 1].slice(0, 3)} ${who(m)}`).join(', '));
    }
    add('Busiest at the tables', d.busy && `${who(d.busy)}, ${d.busy.n} ranked games`);
    add('Sharpest', d.sharp && d.sharp.id !== (a && a.id) && `${who(d.sharp)}, won ${Math.round(100 * d.sharp.wins / (d.sharp.wins + d.sharp.losses))}% of ${d.sharp.wins + d.sharp.losses}`);
    add('Ranked games', d.games && `${d.games} between ${d.players} players`);
    const nextMonth = MONTHS[(mo || 12) % 12];
    return {
      head: mo ? `${MONTHS[mo - 1]} ${y} · The month's end` : `${y} · The year's end`,
      intro: BOARD_INTRO[hash(String(d.period)) % BOARD_INTRO.length], matches: [], stats, gone: '', next: [],
      crown: !a ? '' : mo ? `The ${K} trophy goes to ${who(a)}, top player of ${MONTHS[mo - 1]}. Mugs up!`
        : `${who(a)} is the champion of ${y} and takes the gold ${K}.${top[1] ? ` Silver to ${who(top[1])}` : ''}${top[2] ? `, bronze to ${who(top[2])}` : ''}${top[1] ? '.' : ''} Mugs up for ${top.length > 1 ? 'all of you' : 'the champion'}!`,
      notice: mo ? `The board is clean for ${nextMonth}. The first ranked win takes the top spot.`
        : `A new year and a clean board. ${y + 1} is the Year of the ${ANIMALS[(((y + 1 - 2020) % 12) + 12) % 12]}.`,
    };
  }
  // ---- a yearly tournament (section 53 of schema.sql): it is open, last call, or called off
  function tellTourney(d) {
    const sun = d.trophy === 'sun', day = new Date(d.start + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
    const p = d.prizes || {}, n = +d.in || 0, stats = [], metal = sun ? 'sun' : 'tree';
    const out = { head: d.name, intro: '', matches: [], stats, gone: '', next: [], crown: '', notice: '' };
    if (d.what === 'off') return Object.assign(out, { head: `${d.name} · Called off`, intro: `Only ${n === 1 ? 'one of you' : n ? n + ' of you' : 'my cat'} put a name down, and that is no tournament. We will try again next year.` });
    stats.push(['Starts', `${day}, 8 AM Central`]);
    if (d.what === 'call') {
      stats.push(['In so far', `${n} of ${d.spots}`]);
      return Object.assign(out, { head: `${d.name} · Last call`, intro: 'Last call, and for once I do not mean the ale. The list comes down at midnight tonight.', notice: 'Not on it yet? Join from the Games tab.' });
    }
    stats.push(['Format', `Double elimination, one match a day, room for ${d.spots}`]);
    if (sun) stats.push(['Deck', 'Sci-fi, in its summer clothes. No need to own it']);
    else if (d.trophy === 'xmas') stats.push(['Deck', 'Classic, in its Christmas clothes']);
    stats.push(['Prizes', `Gold, silver and bronze ${metal}s${p[1] ? `, with ${[p[1], p[2], p[3]].filter(Boolean).join(', ')} coins` : ''}`]);
    return Object.assign(out, { head: `${d.name} · Now open`, intro: sun ? 'Somebody propped the door open and let the summer in. The list is up on the wall, and there is sand on my floor already.' : 'Snow on the roof, holly on the bar, and the list is up on the wall. Who is brave enough to sign it?', crown: 'Join from the Games tab. Mugs up!' });
  }
  function tell(d, E) {
    if (d && d.type === 'board') return tellBoard(d);
    if (d && d.type === 'tourney') return tellTourney(d);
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
      if (m.why) return m.why === 'stall' ? `${w} beat ${l} at ${m.at}, with ${l} to move.` : m.why === 'clock' ? `${w} beat ${l} at ${m.at} on the clock.` : `${w} beat ${l} at ${m.at} on seed.`;
      return `${w} beat ${l} with ${m.last ? `only ${m.last.name} left (${m.last.hp} HP)` : `${pl(m.left)} left`}.`;
    };
    const rank = m => (m.bye ? 3 : !m.g ? 2 : m.quit || m.why ? 1 : 0);
    const matches = all.slice().sort((a, b) => rank(a) - rank(b)).map(story);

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
      intro: INTRO[(hash(d.slug || '') + d.day) % INTRO.length], matches: some(matches, n => `And ${n} more matches. They are all on the tournament page.`), stats,
      gone: gone.length ? `Out of the tournament: ${list(some(gone, n => `${n} others`))}.` : '',
      next: champ ? [] : some((d.next || []).map(m => `${who(m.a)} against ${who(m.b)}`), n => `and ${n} more matches`),
      // the hour matches end is different from tomorrow on (Dec 16: midnight became 10 PM)
      notice: !champ && d.close && d.close_next && d.close !== d.close_next
        ? `Hear this, all of you: from tomorrow, tournament matches end at ${d.close_next} Central, not ${d.close}. Finish your duel by then, or it is decided for you.` : '',
      crown: champ ? `And that is the tournament. All hail ${champ}, champion of the ${d.name || 'tournament'}. Mugs up!` : '',
    };
  }
  // a big bracket's day can have 64 matches: past MANY lines she reads out the first ten and says how many more there are
  const MANY = 16;
  function some(a, more) { return a.length <= MANY ? a : a.slice(0, 10).concat(more(a.length - 10)); }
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
    const r = { id: m.id, w: P[s], l: P[1 - s], bye: !m.b || !m.a, early: !!m.early, out: !!m.out, g, seats: [], left: 0 };
    if (r.bye) { r.w = m.a || m.b; r.l = null; }
    if (!g) return r;
    const nm = (c, short) => { const i = { cid: c, x: g.xmas ? 1 : g.summer ? 2 : 0 }; try { return short ? E.shortName(i) : E.def(i).name; } catch (e) { return c; } };
    const hp = c => { try { return E.def({ cid: c, x: g.xmas ? 1 : g.summer ? 2 : 0 }).hp; } catch (e) { return 0; } };
    r.turns = g.turns || 0; r.quit = !!g.quit; r.why = (g.why && g.why.by) || ''; r.at = (g.why && g.why.at) || 'midnight';
    const T = g.tally || [], ms = g.ms || [];
    g.pl.forEach((p, i) => {
      const t = T[i] || {}, pk = Object.entries(t.pk || {}).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
      r.seats.push({ p: P[i], ko: p.ko || 0, hl: t.hl || 0, fz: t.fz || 0, sf: t.sf || 0, ms: +ms[i] || 0, mk: t.mk || 0,
        team: Object.values(p.chars || {}).map(c => nm(c.c, true)).sort(), paper: Object.values(p.chars || {}).reduce((n, c) => n + ((E.BY_ID[c.c] || {}).paper || 0), 0),
        ace: pk ? { name: nm(pk[0].replace(/^p\d_/, '')), n: pk[1], up: (p.up || []).includes(pk[0]) } : null });
    });
    const W = g.pl[s], up = (W.up || []).map(iid => W.chars[iid]).filter(Boolean);
    r.left = up.length;
    if (up.length === 1) r.last = { name: nm(up[0].c), hp: Math.max(0, hp(up[0].c) - (up[0].d || 0)) };
    return r;
  }
  const api = { tell };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MOTLEY_RECAP = api;
})(typeof window !== 'undefined' ? window : globalThis);
