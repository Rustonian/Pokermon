// Motley52 rules engine. Pure game logic, no UI or network.
// The host runs apply(); guests only send actions.
(function (root) {
  const DATA = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.POKERMON_DATA;
  const { CLASSES, PLAYERS, ACTIVITIES, SPACE_ACTS, SKINS, SEASON } = DATA;
  const BY_ID = Object.fromEntries(PLAYERS.map(p => [p.id, p]));
  // The regular roster. Event Players (Christmas) join the pool only in a game started with that event switched on.
  const REGULAR = PLAYERS.filter(p => !p.event);
  const ACT_BY_ID = Object.fromEntries(ACTIVITIES.map(a => [a.id, a]));

  // ---------- the Christmas deck (SKINS.xmas in data.js) ----------
  // The same cards under other names. XDEF holds a Christmas copy of every regular Player: its Christmas name, icon,
  // ability name and attack names, with the Classic Players' names swapped in its rule text. Nothing else differs, so
  // every rule reads the same numbers either way. An attack's Classic name stays on it as `base` (badges go by it).
  // A game dealt from the Christmas deck has st.xmas, and each of its Players carries x: 1 (see newChar and def).
  // The summer deck (SKINS.summer) does the same for the Sci-fi Players: SDEF, st.summer beside st.space, and x: 2.
  const XS = SKINS.xmas, XAB = {}, XACT = {}, SS = SKINS.summer;
  const SPACE = PLAYERS.filter(p => p.event === 'space'); // the Space Bar deck: 36 Players of its own; a game dealt from it has st.space
  function dress(deck, skin, ab) {
    const out = {}, esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pairs = [];
    for (const p of deck) { const x = skin.players[p.id]; if (!x) continue;
      pairs.push([p.name, x.name]); if (p.short) pairs.push([p.short, x.short || x.name]); }
    pairs.sort((a, b) => b[0].length - a[0].length);
    const re = new RegExp('\\b(' + pairs.map(n => esc(n[0])).join('|') + ')\\b', 'g'), to = Object.fromEntries(pairs);
    const xtext = t => t && pairs.length ? t.replace(re, m => to[m]) : t;
    for (const p of deck) {
      const x = skin.players[p.id]; if (!x) continue;
      const d = Object.assign({}, p, { name: x.name, icon: x.icon, base: p.name });
      if (x.short) d.short = x.short; else delete d.short;
      if (p.ability) {
        const i = p.ability.indexOf(':'), old = p.ability.slice(0, i), nm = x.ability || old;
        ab[old] = nm; d.ability = nm + xtext(p.ability.slice(i));
        if (p.revives) d.reviveName = nm;
        if (p.boostName) d.boostName = nm;
        if (p.lullaby) d.lullaby = nm;
      }
      d.attacks = p.attacks.map((a, n) => Object.assign({}, a, { name: (x.attacks && x.attacks[n]) || a.name, base: a.name }, a.text ? { text: xtext(a.text) } : {}));
      out[p.id] = d;
    }
    // a Player in its usual clothes whose rules name one that changed (Battle Mech and the Kaiju) needs the new name too
    if (skin === SS) for (const p of deck) { if (out[p.id]) continue;
      const t = [p.ability].concat(p.attacks.map(a => a.text)).filter(Boolean).join(' '); re.lastIndex = 0; if (!re.test(t)) continue;
      out[p.id] = Object.assign({}, p, { attacks: p.attacks.map(a => a.text ? Object.assign({}, a, { text: xtext(a.text) }) : a) }, p.ability ? { ability: xtext(p.ability) } : {}); }
    return out;
  }
  const SAB = {}, XDEF = dress(REGULAR, XS, XAB), SDEF = dress(SPACE, SS, SAB);
  for (const p of SPACE) if (p.bond && SAB[p.bond.name]) (SDEF[p.id] = SDEF[p.id] || Object.assign({}, p)).bond = Object.assign({}, p.bond, { name: SAB[p.bond.name] });
  for (const a of ACTIVITIES) if (XS.activities[a.id]) XACT[a.id] = Object.assign({}, a, { name: XS.activities[a.id].name, icon: XS.activities[a.id].icon || a.icon, base: a.name });
  // every name that changes in the summer deck, old to new: for a power named on another Player's attack (Overclock, Final Lesson)
  const SWORD = Object.assign({}, SAB); for (const id in SS.players) BY_ID[id].attacks.forEach((a, n) => { const x = (SS.players[id].attacks || [])[n]; if (x) SWORD[a.name] = x; });
  // the summer pool: the 36 as they look in June, and the ones that only come out then
  const SUMMER = SPACE.map(p => SDEF[p.id] || p).concat(SS.only.map(id => BY_ID[id]));
  const spacey = d => !!d && (d.event === 'space' || d.event === 'summer'); // a Player of the Sci-fi deck, the summer ones included
  const skinOf = st => !st ? 0 : st.xmas ? 1 : st.summer ? 2 : 0; // what its Players carry as `x`
  function poolFor(st) { if (st && st.motley) return (st.pool || []).map(id => BY_ID[id]).filter(Boolean); if (st && st.space) return st.summer ? SUMMER : SPACE; const x = !!(st && st.xmas); return PLAYERS.filter(p => !p.event || (x && p.event === 'xmas' && XS.only.includes(p.id))).map(p => (x && XDEF[p.id]) || p); }

  // ---------- minted cards and the Motley Deck (Dec 22) ----------
  // A minted card is a Player a player made. It lives in the database (section 41 of schema.sql), not in data.js, and its id is
  // m<card>r<version>: m12r1 is card 12 as it was first approved, m12r2 the same card after a change. A version never changes,
  // so BY_ID can hold it for good. A game carries its own copy of every minted card it may use in st.cards, and migrate() puts
  // them in BY_ID when the game is opened. So both devices, the Tavern Regulars and an old saved game all read the same card,
  // whatever has happened to it since. Nothing here goes to the network.
  // cleanCard() is the gate: it copies only the fields below, each checked, so a made-up card can't bring its own rules or markup.
  // Fields that point at one other Player (feud, vs, bond, bounty, edge) are left out: that Player may not be in the game.
  const MINTED = /^m[1-9]\d{0,8}r[1-9]\d{0,3}$/;
  const EFFECTS = new Set(PLAYERS.filter(p => !p.event || p.event === 'space').flatMap(p => p.attacks.map(a => a.effect)).filter(Boolean));
  const POWERS = new Set(['reptilian', 'zombie_cat_herd', 'ghost', 'grendel', 'street_rat', 'gypsy']); // `as`: has that Player's built-in power
  const NAME = /^[\p{L}\p{N}][\p{L}\p{N} '\u2019!?.,-]{0,23}$/u;
  const num = (lo, hi, step) => v => Number.isInteger(v) && v >= lo && v <= hi && v % (step || 1) === 0, yes = v => v === true;
  const words = n => v => typeof v === 'string' && v.length > 0 && v.length <= n && !/[<>&"\u0000-\u001f]/.test(v), name = v => typeof v === 'string' && NAME.test(v);
  const TEN = num(10, 60, 10), FEW = num(1, 5);
  const CARD_FIELDS = { short: name, ability: words(300), by: words(40), as: v => POWERS.has(v), benchTeleport: yes, revives: yes, reviveFull: yes, reviveName: name, benchMend: TEN, thorns: TEN,
    armor: TEN, benchBoost: TEN, boostName: name, benchArmor: TEN, lastLaugh: TEN, heartsDouble: yes, koDraw: FEW, retreatAura: FEW, vsHurt: TEN, recon: TEN, hidden: yes, quickDraw: TEN, leaveHurt: TEN,
    lesson: TEN, rally: TEN, partners: yes, slippery: yes, immune: v => Array.isArray(v) && v.length > 0 && v.every(k => ['poison', 'infect', 'burn', 'sleep'].includes(k)) };
  const ATTACK_FIELDS = { effect: v => EFFECTS.has(v), text: words(300), target: v => v === 'any', drain: TEN, ownBench: TEN, selfDmg: TEN, discard: FEW, splash: TEN, rest: yes, perDiscard: TEN, minDiscard: FEW, perFoeEnergy: TEN,
    flipBonus: TEN, boost: TEN, boostDiscard: FEW, coins: FEW, per: TEN, plus: TEN, selfKO: yes, perHeart: TEN, selfHeal: TEN, healAll: TEN, healAllPerHeart: TEN, charge: yes, shell: TEN, recharge: yes, alsoSplash: yes,
    second: TEN, perFace: TEN, infectedBonus: TEN, foeDiscard: yes, koHeal: TEN, peek: yes, foeDiscardLow: yes, once: yes, perOwnEnergy: TEN, maxDmg: num(10, 200, 10), mend: TEN, healPick: TEN };
  // the card as the engine may use it, or null when anything about it is off (a field it doesn't know counts as off)
  function cleanCard(d) {
    if (!d || typeof d !== 'object' || !MINTED.test(d.id) || !name(d.name) || !words(24)(d.icon) || !Object.prototype.hasOwnProperty.call(CLASSES, d.cls)) return null;
    if (!num(30, 200, 10)(d.hp) || !num(0, 3)(d.retreat) || !Array.isArray(d.attacks) || d.attacks.length < 1 || d.attacks.length > 2) return null;
    const out = { id: d.id, icon: d.icon, name: d.name, cls: d.cls, hp: d.hp, retreat: d.retreat, event: 'minted' };
    const take = (from, to, fields, known) => Object.keys(from).every(k => known.includes(k) || (Object.prototype.hasOwnProperty.call(fields, k) && fields[k](from[k]) && ((to[k] = Array.isArray(from[k]) ? from[k].slice() : from[k]), true)));
    if (!take(d, out, CARD_FIELDS, ['id', 'icon', 'name', 'cls', 'hp', 'retreat', 'event', 'attacks'])) return null;
    // a power has to say what it does, as "Name: what it does" (the log reads its name off that)
    const power = Object.keys(CARD_FIELDS).some(k => k in out && !['short', 'by', 'ability', 'boostName', 'reviveName'].includes(k));
    if (power !== !!out.ability || (power && !name(out.ability.split(':')[0]))) return null;
    out.attacks = [];
    for (const a of d.attacks) {
      if (!a || typeof a !== 'object' || !name(a.name) || !num(0, 150, 10)(a.dmg) || !num(0, 40)(a.total) || !num(0, a.total)(a.min) || (d.cls === 'royal' && a.min)) return null; // Classless costs are a total only
      const x = { name: a.name, dmg: a.dmg, total: a.total, min: a.min };
      if (!take(a, x, ATTACK_FIELDS, ['name', 'dmg', 'total', 'min'])) return null;
      out.attacks.push(x);
    }
    return new Set(out.attacks.map(a => a.name)).size === out.attacks.length ? out : null; // resting and once-a-game go by the attack's name
  }
  // Puts minted cards in BY_ID and returns the good ones. The first copy of a version stays: a version never changes.
  function addCards(list) {
    const out = [];
    for (const raw of list || []) { const d = raw && Object.prototype.hasOwnProperty.call(BY_ID, raw.id) && MINTED.test(raw.id) ? BY_ID[raw.id] : cleanCard(raw); if (d) { BY_ID[d.id] = d; out.push(d); } }
    return out;
  }
  // m12r2 and m12r1 are one card to everything that counts cards (results, rankings)
  function cardId(cid) { return MINTED.test(cid) ? cid.replace(/r\d+$/, '') : cid; }
  // The Motley Deck is on its way to being made by players only (Ruston, Dec 30). It is MOTLEY_CLS Players of each class: it began as the 36 of
  // Classic, and every minted card takes the place of the Classic Player of its class that is most like it (alike), for good. Once a class
  // has MOTLEY_CLS minted cards or more, no Classic Player of it is left, and each game draws that many of them. No Sci-fi (Dec 23).
  // The oldest card chooses first, so a new card never changes who an earlier one replaced. The draw is st.pool.
  const MOTLEY_CLS = 9;
  const kindOf = a => a.effect || (a.target === 'any' ? 'any' : a.drain || a.selfHeal ? 'heal' : '');
  const POWER_KEYS = Object.keys(CARD_FIELDS).filter(k => !['short', 'by', 'ability', 'as', 'boostName', 'reviveName', 'reviveFull'].includes(k));
  // how far a minted card is from a Classic Player: HP, retreat, what the attacks do and the power. Lower is more alike.
  function alike(m, c) {
    const hit = (a, b) => Math.abs(a.dmg - b.dmg) / 20 + (kindOf(a) === kindOf(b) ? (kindOf(a) ? -4 : 0) : 1);
    const none = { dmg: 0 }, [a, b] = [m.attacks[0], m.attacks[1] || none], [x, y] = [c.attacks[0], c.attacks[1] || none];
    const same = m.as === c.id || POWER_KEYS.some(k => m[k] && c[k]);
    return Math.abs(m.hp - c.hp) / 10 + Math.abs(m.retreat - c.retreat) + Math.min(hit(a, x) + hit(b, y), hit(a, y) + hit(b, x)) + (same ? -5 : !!m.ability === !!c.ability ? 0 : 1);
  }
  // { minted card's id: the id of the Classic Player it took the place of, or null when its class had none left }
  function motleySwaps(minted) {
    const left = REGULAR.slice(), out = {}, no = d => +/^m(\d+)/.exec(d.id)[1];
    for (const m of minted.slice().sort((a, b) => no(a) - no(b))) {
      let best = -1, far = Infinity;
      left.forEach((c, i) => { if (c.cls !== m.cls) return; const n = alike(m, c); if (n < far) { far = n; best = i; } });
      out[m.id] = best < 0 ? null : left.splice(best, 1)[0].id;
    }
    return out;
  }
  // every card in the deck today: the Classic Players nobody has replaced yet, and the minted cards
  function motleyDeck(minted) { const gone = new Set(Object.values(motleySwaps(minted))); return REGULAR.filter(d => !gone.has(d.id)).concat(minted); }
  function motleyDraw(minted, rng) {
    const all = motleyDeck(minted);
    return shuffle(Object.keys(CLASSES).flatMap(k => shuffle(all.filter(d => d.cls === k), rng).slice(0, MOTLEY_CLS)), rng).map(d => d.id);
  }
  // a Player by its id, as the game `st` names it (the draft pool, lists)
  // the name of the attack that put up a Player's shell (Shell Up; Hard Boiled in the Christmas deck, or a `mend` attack with `guard`)
  function shellName(c) { const a = def(c).attacks.find(x => x.effect === 'shellup' || x.guard); return a ? a.name : 'Shell Up'; }
  // Gingerbread Man's Can't Catch Me (`slippery`): the opponent can't pull him from the Bench into the Arena.
  function slippery(c) { return !!c && !!BY_ID[c.cid] && !!BY_ID[c.cid].slippery; }
  // May the other side send W's Bench Player `iid` into W's Arena? Always, unless it is slippery. Foresight is the one
  // case with no way out (someone has to step in), so there a slippery Player may be sent only when nobody else can go.
  function pullable(W, iid, forced) {
    if (!slippery(W.chars[iid])) return true;
    return !!forced && !W.bench.some(i => i !== iid && !sunk(W, i) && !slippery(W.chars[i]));
  }
  function defOf(st, cid) { return (st && (st.xmas ? XDEF[cid] : st.summer && SDEF[cid])) || BY_ID[cid]; }
  // an ability's name, and an Activity card, as the game `st` names them
  function AB(st, name) { return (st && st.xmas && XAB[name]) || name; }
  // the same for a power that a Space Bar Player shares with a Classic one: that Player's own ability name
  function AN(st, c, name) { const d = c && def(c); return d && (spacey(d) || d.event === 'minted') && d.ability ? d.ability.split(':')[0] : AB(st, name); }
  // a class's name in the deck that Player is from (Magic is Tech at the Space Bar)
  function clsName(d) { const k = CLASSES[d.cls]; return spacey(d) ? k.space : k.name; }
  const SACT = Object.fromEntries(ACTIVITIES.map(a => [a.id, Object.assign({}, a, SPACE_ACTS[a.id])])); // the Space Bar's names for them
  function act(st, k) { return (st && (st.xmas ? XACT[k] : st.space && SACT[k])) || ACT_BY_ID[k]; }
  // a Christmas log line for an Activity card: {me} {them} {a} {b} {n}
  function xline(t, P, O, v) {
    if (v.n === 1) t = t.replace('{n} cards', '1 card');
    return t.replace(/\{(me|them|a|b|n)\}/g, (m, k) => k === 'me' ? P.name : k === 'them' ? O.name : v[k] == null ? '' : v[k]);
  }
  // Which deck a game started at `now` is dealt from: 'xmas' every December 5 to 25, 'summer' every June (SEASON in data.js, dates in its time zone), else null.
  function season(now) {
    if (now == null) { let s = 'none'; try { s = localStorage.getItem('tarpit-season2') || s; } catch (e) { } return s === 'none' ? null : s; } // tavern-keeper's site.ts skips this line by the words localStorage.getItem('tarpit-season')
    for (const k of Object.keys(SEASON)) { const w = SEASON[k];
      let n;
      try { n = +new Intl.DateTimeFormat('en-CA', { timeZone: w.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now == null ? Date.now() : now)).replace(/-/g, ''); }
      catch (e) { const d = new Date(now == null ? Date.now() : now); n = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
      if (w.yearly) n %= 10000;
      if (n >= w.from && n <= w.to) return k; }
    return null;
  }

  const SUIT_SYM = { D: '♦', C: '♣', H: '♥', S: '♠', J: '★' };
  const HAND_LIMIT = 9;
  const CLASS_BONUS = 20; // extra damage when hitting the class you beat
  const LUCKY_DOG = 5; // Lucky Dog badge: win more than this many coin flips in one game
  const SAY = '\u{1F4AC}', SAY_MAX = 100; // a chat line in the game log starts with the speech balloon; a message is this long at most
  const TURN_LIMIT = 120; // the game ends when this turn is over (turns are counted across both players)

  // ---------- helpers ----------
  function cardValue(c) { return c.r === 'A' ? 14 : c.r === 'K' ? 13 : c.r === 'Q' ? 12 : c.r === 'J' ? 11 : c.r === 'JK' ? 10 : parseInt(c.r, 10); }
  function cardLabel(c) { return c.r === 'JK' ? 'Joker' : c.r + SUIT_SYM[c.s]; }
  function isHeart(c) { return c.s === 'H' || c.s === 'J'; }
  // The draw trade: once per turn, discard a poker hand from your hand to draw (Ruston, Dec 22). Nothing is wild: hearts
  // are a suit like any other here, in every game mode. `tradeOf` names the hand a chosen set of cards makes (null when
  // it makes none, and every card has to be part of it), `hasDrawSet` checks whether a hand holds one, `trades` lists them all.
  const TRADES = { quads: [4, 3, 'four of a kind', 'Four of a kind'], sflush: [3, 2, 'a straight flush', 'Straight flush'], trips: [3, 2, 'three of a kind', 'Three of a kind'],
    flush: [3, 1, 'a flush', 'Flush'], run: [3, 1, 'a straight', 'Straight'], pair: [2, 1, 'a pair', 'Pair'] };
  function tradeOf(cs) {
    if (!Array.isArray(cs) || cs.length < 2 || cs.length > 4 || cs.some(c => !c || c.r === 'JK') || new Set(cs.map(c => c.id)).size !== cs.length) return null;
    const rank = cs.every(c => c.r === cs[0].r), suit = cs.every(c => c.s === cs[0].s), n = cs.length;
    const k = rank ? { 2: 'pair', 3: 'trips', 4: 'quads' }[n] : n !== 3 ? null : inRow(cs) ? (suit ? 'sflush' : 'run') : suit ? 'flush' : null;
    return k ? { key: k, draw: TRADES[k][1], why: TRADES[k][2], name: TRADES[k][3] } : null;
  }
  function trades(hand) {
    const out = [], n = hand.length, go = (from, cs) => {
      const t = tradeOf(cs); if (t) out.push(Object.assign({ cards: cs }, t));
      if (cs.length < 4) for (let i = from; i < n; i++) go(i + 1, cs.concat(hand[i]));
    };
    go(0, []); return out;
  }
  function hasDrawSet(hand) { return trades(hand).length > 0; }
  // a heart heals 10 for every pip: a 7 heals 70, a King 130, an Ace 140 (Ruston, Dec 30; it was half that, and an Ace healed everything)
  function healAmount(c, dbl) { return cardValue(c) * 10 * (dbl ? 2 : 1); }
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }
  // Two of the same Player in one game (Pick 3 and Pick 5): the challenger's wears its second color. The icon followed by ALT is that picture (emoji.js, tools/alt-icons.py).
  const ALT = '\u{1F501}', ADEF = new Map();
  function altIcon(ic) { const h = ic.slice(0, ic.length / 2); return ic === h + h ? h + ALT + h + ALT : ic + ALT; } // Twin Poppies: both of them
  // a minted card has no second picture: its color changes instead (the invisible mark mint.js puts after the icon), to blue or back to plain
  // its main color becomes pink, or blue if it was pink already (the marks are in emoji.js); hair and accent stay
  function mintAlt(ic) { const pink = ic.includes('\u{E0108}'); return ic.replace(/[\u{E0101}-\u{E010C}]/gu, '') + (pink ? '\u{E0106}' : '\u{E0108}'); }
  function def(inst) {
    const d = (inst.x === 2 ? SDEF[inst.cid] : inst.x && XDEF[inst.cid]) || BY_ID[inst.cid];
    if (!inst.alt || !d) return d;
    if (!ADEF.has(d)) ADEF.set(d, Object.assign({}, d, { icon: d.event === 'minted' ? mintAlt(d.icon) : altIcon(d.icon) }));
    return ADEF.get(d);
  }
  // the name used in the log and messages. When both sides have that Player, its icon comes first, so you can tell whose it is.
  // hid: a Player still face down at a Motley Poker table, holding its owner's name (poker.js). Nothing else sets it.
  function shortName(inst) { if (inst.hid) return inst.hid + "'s face-down Player"; const d = def(inst); return (inst.twin ? d.icon + ' ' : '') + (d.short || d.name); }
  // White Wizard's Pure Heart: while player p's White Wizard stands in their Arena, a heart p discards to
  // heal any of their Players heals double. The opponent gets nothing from it, and nothing else about
  // hearts changes (energy value, the draw trade).
  function heartsDouble(st, p) {
    const P = st && st.players && st.players[p], c = P && P.arena && P.chars && P.chars[P.arena];
    return !!c && !!BY_ID[c.cid] && !!BY_ID[c.cid].heartsDouble;
  }
  // Is card `c` in Player `inst`'s own suit? A Joker always is. In a Wild Hearts game from before Dec 30 (`inst.w`) every heart is too.
  function inSuit(inst, c) { return c.s === CLASSES[def(inst).cls].suit || c.s === 'J' || (!!inst.w && c.s === 'H'); }
  function energyTotals(inst) {
    let total = 0, cls = 0;
    for (const c of inst.energy) { const v = cardValue(c); total += v; if (inSuit(inst, c)) cls += v; }
    return { total, cls };
  }
  // Cards an attack's discard cost may be paid with: class-suit cards (Jokers count) when it asks for them.
  function payable(inst, atk) {
    const cls = inst.energy.filter(c => inSuit(inst, c));
    return atk.discardClass && cls.length ? cls : inst.energy;
  }
  // Hammer Punch: the fewest attached cards it can discard (`minDiscard`)
  function leastDiscard(inst, atk) { return atk.perDiscard ? Math.min(atk.minDiscard || 0, inst.energy.length) : 0; }
  // How many cards the attack's discard cost takes right now (never more than are attached).
  function payCount(inst, atk) { return Math.min(atk.discard || 0, inst.energy.length); }
  // Is this a legal way to pay? Class cards come first; other cards only cover a shortfall (Mimic can cause one).
  function payOk(inst, atk, ids) {
    const n = payCount(inst, atk);
    if (!Array.isArray(ids) || ids.length !== n || new Set(ids).size !== n) return false;
    const cs = ids.map(id => inst.energy.find(c => c.id === id)); if (cs.some(c => !c)) return false;
    const pool = payable(inst, atk);
    return cs.filter(c => pool.includes(c)).length >= Math.min(n, pool.length);
  }
  function autoPay(inst, atk) {
    const pool = payable(inst, atk), byVal = (x, y) => cardValue(x) - cardValue(y);
    const order = [...[...pool].sort(byVal), ...inst.energy.filter(c => !pool.includes(c)).sort(byVal)];
    return order.slice(0, payCount(inst, atk)).map(c => c.id);
  }
  function canPay(inst, atk) { const e = energyTotals(inst); return e.total >= atk.total && e.cls >= atk.min; }
  // Players standing on P's Bench that have data.js field `k`, added up (the Bench auras).
  function benchSum(P, k) {
    if (!P || !P.bench) return 0;
    return P.bench.reduce((n, iid) => n + ((P.chars[iid] && !P.chars[iid].hid && !P.chars[iid].turning && BY_ID[P.chars[iid].cid] && BY_ID[P.chars[iid].cid][k]) || 0), 0);
  }
  function benchName(P, k) { const iid = P.bench.find(i => P.chars[i] && !P.chars[i].hid && BY_ID[P.chars[i].cid] && BY_ID[P.chars[i].cid][k]); return iid ? P.chars[iid] : null; }
  // What retreating Player c costs its owner P right now, in attached cards. Tavern Keeper's On the House: 1 less while she is on the Bench.
  function retreatCost(P, c) { return Math.max(0, def(c).retreat - benchSum(P, 'retreatAura')); }
  // Righteous Hand: the bonus for the best set of same-rank cards attached to the attacker. A Joker counts as a 10.
  function pairBonus(inst, atk) {
    if (!atk.pairBonus || !inst) return 0;
    const n = {}; for (const c of inst.energy) { const r = c.r === 'JK' ? '10' : c.r; n[r] = (n[r] || 0) + 1; }
    const top = Math.max(0, ...Object.values(n));
    return top >= 3 ? atk.pairBonus[1] : top === 2 ? atk.pairBonus[0] : 0;
  }
  // ---------- poker hands (the Space Bar deck) ----------
  // What the cards attached to a Player make. A Joker is a 10 of any suit, an Ace is high or low (Q K A and A 2 3, not K A 2).
  const FACES = ['J', 'Q', 'K'];
  function inRow(cs) {
    const v = new Set(); for (const c of cs) { v.add(cardValue(c)); if (c.r === 'A') v.add(1); }
    return [...v].some(n => v.has(n + 1) && v.has(n + 2));
  }
  function handOf(inst) {
    const cs = (inst && inst.energy) || [], n = {};
    for (const c of cs) { const k = c.r === 'JK' ? '10' : c.r; n[k] = (n[k] || 0) + 1; }
    const suits = ['D', 'C', 'H', 'S'].map(s => cs.filter(c => c.s === s || c.s === 'J' || (inst.w && c.s === 'H'))), top = Math.max(0, ...Object.values(n));
    return { pairs: Object.values(n).reduce((t, k) => t + Math.floor(k / 2), 0), pair: top >= 2, trips: top >= 3, quads: top >= 4, faces: cs.filter(c => FACES.includes(c.r)).length,
      run: inRow(cs), flush: suits.some(x => x.length >= 3), sflush: suits.some(inRow) };
  }
  // The poker hand rule (every deck): the best hand among a Player's attached cards adds to any attack that does damage.
  // Only the best one counts. A plain flush earns nothing extra (a class Player's own suit makes a flush too easily), but a
  // suited run does (Ruston, Dec 20: suited run +30, four of a kind +40).
  const POKER = [['quads', 40, 'four of a kind', 'Four of a kind'], ['sflush', 30, 'a suited run', 'Suited run'], ['trips', 30, 'three of a kind', 'Three of a kind'],
    ['run', 20, 'a run of 3', 'Run of 3'], ['pair', 20, 'a pair', 'Pair']];
  const pokerOf = k => POKER.find(x => x[0] === k)[1];
  let pokerOn = true; // tests switch it off to check other rules on their own
  function setPoker(on) { pokerOn = !!on; }
  function pokerHand(inst) {
    if (!pokerOn || !inst || !inst.energy || inst.energy.length < 2) return null;
    const h = handOf(inst), x = POKER.find(k => h[k[0]]);
    return x ? { key: x[0], n: x[1], why: x[2], name: x[3] } : null;
  }
  // Immunities (`immune: ['infect', 'poison', 'burn', 'sleep']` on a Space Bar Player): that status never lands on it.
  const IMMUNE_SAY = { infect: 'infected', poison: 'poisoned', burn: 'burned', sleep: 'put to sleep' };
  function immune(c, k) { const im = c && def(c).immune; return !!im && im.includes(k); }
  // Edge (`edge: { vs: id } or { cls }, more, less`): Quantum Encryption, Under the Hood. Does `more` to that Player or class, takes `less` from it.
  function edgeOver(me, them) { const e = me && def(me).edge; return e && them && (e.vs ? them.cid === e.vs : def(them).cls === e.cls) ? e : null; }
  // Last of Their Kind (`lastStand`): the only Player its owner has left standing
  function lastOne(P, c) { return !!c && !!def(c).lastStand && Object.keys(P.chars).length - P.ko.length === 1 && !P.ko.includes(c.iid); }
  // heals that double with a hand attached (`healDouble: 'run'` or 'pair'); read straight from the cards, whatever the poker rule switch says
  function healMult(me, atk) { return atk.healDouble && handOf(me)[atk.healDouble] ? 2 : 1; }
  const heartFlush = c => c.energy.filter(x => x.s === 'H' || x.s === 'J').length >= 3;
  // is player P's Player c fighting beside the Player its bond is with (Command Ship, Destiny)?
  function bonded(P, c) { const b = c && def(c).bond; return b && P && P.bench.some(i => P.chars[i].cid === b.with) ? b : null; }
  function onBench(P, cls) { return P.bench.filter(i => def(P.chars[i]).cls === cls).length; }
  // Extra damage from the attack itself: what the attached cards make, who is on the Bench, what state the target is in. [{ n, why }]
  // `foeHand` is the opponent's hand when the rules may look at it (a preview can't: the hand is secret until the attack).
  function handBonus(P, me, atk, target, foeHand) {
    const out = [], h = handOf(me), add = (n, why) => { if (n) out.push({ n, why }); }, d = def(me);
    if (atk.runBonus && h.run) add(atk.runBonus, 'a run of 3');
    if (d.chain && d.chain.atk === atk.name && h.run) add(d.chain.n, 'a run of 3');
    if (atk.flushBonus && h.flush) add(atk.flushBonus, 'a flush of 3');
    if (atk.perPair) add(atk.perPair * h.pairs, h.pairs === 1 ? 'a pair' : h.pairs + ' pairs');
    if (atk.perFace) add(atk.perFace * h.faces, h.faces === 1 ? '1 face card' : h.faces + ' face cards');
    if (atk.perFoeFace && foeHand) { const k = foeHand.filter(c => FACES.includes(c.r)).length; add(atk.perFoeFace * k, `${k} face card${k === 1 ? '' : 's'} in their hand`); }
    if (atk.infectedBonus && target && target.status.infect) add(atk.infectedBonus, 'an infected target');
    if (d.vsHurt && target && target.dmg > 0) add(d.vsHurt, 'a damaged target'); // Kill Bot's Seek and Destroy: every attack on a Player that is already hurt
    if (atk.perBenchCls) { const k = onBench(P, atk.perBenchCls.cls); add(atk.perBenchCls.n * k, `${k} ${CLASSES[atk.perBenchCls.cls].space}${k === 1 ? '' : 's'} on the Bench`); }
    if (atk.vs && target && target.cid === atk.vs.id) add(atk.vs.n, def(target).name);
    if (atk.markBonus && target && target.marked === me.iid) add(atk.markBonus, 'a marked target'); // Collect
    return out;
  }
  // what doubles it, once each: [why]
  function doubles(me, atk) {
    const out = [], h = handOf(me);
    if (atk.pairDouble && h.pair) out.push('a pair');
    if (atk.sflushDouble && h.sflush) out.push('a straight flush');
    return out;
  }
  // Extra damage from abilities, added to any attack that does damage: [{ n, why }]. `T` is the turn (Final Lesson).
  function powerBonus(P, me, T) {
    const out = [], d = def(me), up = [P.arena, ...P.bench].filter(i => i && i !== me.iid).map(i => P.chars[i]);
    const ph = pokerHand(me); if (ph) out.push({ n: ph.n, why: ph.why });
    if (d.network) { const k = Math.min(d.network.max, d.network.n * up.filter(c => def(c).cls === d.cls).length); if (k) out.push({ n: k, why: 'Network' }); }
    if (d.quickDraw && !me.fired) out.push({ n: d.quickDraw, why: d.ability ? d.ability.split(':')[0] : 'Quick Draw' });
    if (d.benchCls) { const k = onBench(P, d.benchCls.cls) * d.benchCls.n; if (k) out.push({ n: k, why: d.ability.split(':')[0] }); }
    const b = bonded(P, me); if (b) out.push({ n: b.dmg, why: b.name });
    if (me.status.rally) out.push({ n: d.rally || 30, why: 'Rallying Cry' });
    if (me.status.overclock) out.push({ n: me.status.overclock, why: me.x === 2 && SWORD.Overclock || 'Overclock' });
    if (me.status.train === 2) out.push({ n: 10, why: (d.attacks.find(a => a.effect === 'train') || { name: 'Training' }).name });
    if (T && T.lesson) out.push({ n: T.lesson, why: me.x === 2 && SWORD['Final Lesson'] || 'Final Lesson' });
    return out;
  }
  // Three Omens: three of a kind makes every coin heads, so nothing is flipped
  function sureCoins(me, atk) { return !!atk.tripsHeads && handOf(me).trips; }
  // Hidden Host (Space Parasite): attacks can't touch it on the Bench. P is its owner.
  function hidden(P, c) { return !!c && !!def(c).hidden && P.bench.includes(c.iid); }
  // Who `me` may aim `atk` at: the Arena Player, anyone for an attack that reaches the Bench, and any Player it has marked (Tracking Dart).
  function targets(O, me, atk) {
    return [O.arena, ...O.bench].filter(i => i && !hidden(O, O.chars[i]) && (i === O.arena || atk.target === 'any' || O.chars[i].marked === me.iid));
  }
  // Rewind: your standing Players hurt on the opponent's last turn, and by how much it can heal them: [{ c, n }], most first
  function rewinds(st, p) {
    const P = st.players[p];
    return [P.arena, ...P.bench].filter(Boolean).map(i => P.chars[i]).filter(c => c.took && c.took.t === st.turnNo - 1 && c.dmg > 0)
      .map(c => ({ c, n: Math.min(c.took.n, c.dmg) })).sort((a, b) => b.n - a.n);
  }
  // Partners (Fuzzy Sidekick): the Player on P's team whose cards can be shared right now, or null
  function partner(P) { const i = [P.arena, ...P.bench].find(x => x && def(P.chars[x]).partners); return i ? P.chars[i] : null; }

  // A charge-up attack (Backdraft) that this Player has not charged yet: using it now only charges it.
  function uncharged(c, atk) { return !!c && !!atk && !!atk.charge && c.status.charge !== atk.name; }
  // Undertow: a Player dragged under can't go back to the Arena on its owner's next turn, unless nobody else on the Bench can.
  function sunk(P, iid) { const c = P.chars[iid]; return !!c && !!c.status.sunk && P.bench.some(i => i !== iid && !P.chars[i].status.sunk); }

  // ---------- Motley Poker (poker.js) ----------
  // A poker table runs an attack once against each opponent, with st.tbl set. Everything below does nothing in a normal game.
  // st.tbl: split (how many opponents share the damage), coins (the attacker's flips, the same for the whole table), loot (stolen
  // cards wait here for the thief to choose one), bounce (damage coming back at the attacker), copy (the attack Mimic copies).
  // attack() stops before the attacker's own costs and heals; the table runs selfEffects() once at the end.
  function share(st, n) { return st.tbl && st.tbl.split > 1 && n > 0 ? Math.ceil(n / st.tbl.split / 5) * 5 : n; }

  // ---------- setup ----------
  // opts.teams is the game mode: 'random' (Classic, each player is dealt 5 Players), 'pick3' (Pick 3: both players
  // choose their 3 from the whole pool at the same time, without seeing the other's, and both may have the same Player)
  // or 'pick' (Pick 5: the same with 5 Players, dealt the cards of a Classic game).
  // 'wild' (Wild Hearts) was retired on Dec 30, 2026, for Pick 5: a game that still asks for it is dealt as Classic, and one that was
  // under way then plays on, its Players marked `w` (inSuit). Drafts from before Dec 20 still finish by taking turns (`st.draft.turn`, 'draftPick').
  // opts.xmas deals the game from the Christmas deck (every game started in the SEASON window, see season()); st.xmas records it.
  // opts.space deals it from the Space Bar deck (never together with opts.xmas, which wins); st.space records it.
  // opts.summer, with opts.space, deals it from the summer deck (June and the Summer Tournament); st.summer records it.
  // opts.motley deals it from the Motley Deck, with the minted cards given in opts.cards (opts.xmas wins, and it wins over opts.space);
  // st.motley records it, st.pool is the draw it was dealt from and st.cards its copy of the minted cards among them.
  // In Pick 3 and Pick 5 the draw also holds the minted cards named in opts.own (both players' own), so anyone can bring a card they made.
  // opts.gift, with opts.xmas in Classic, guarantees each player one Christmas Player (Christmas Tournament games only).
  const TEAM_SIZE = 5;
  const DRAFT_SIZES = { pick: 5, pick3: 3 };
  // Counted as the game goes, for badges: how many Players each side has lost (a Player brought back by
  // Phoenix Feather still counts), and whether a side landed The Plague on a whole, untouched team.
  // Character matchup badges: `by` (yours) knocks out `ko` (theirs). `atk`: only with that attack. `bench`: only while `ko` is on the Bench.
  const MATCHUPS = [
    { k: 'ff', by: 'barbarian', ko: 'undead_barbarian' },                       // Family Feud
    { k: 'dj', by: 'siren', ko: 'pirate_gang', atk: 'Drowning Wave' },         // Davy Jones
    { k: 'dj', by: 'kraken', ko: 'pirate_gang' },                               // Davy Jones too, with either attack
    { k: 'di', by: 'demi_god', ko: 'lightning_goddess' },                       // Daddy Issues
    { k: 'be', by: 'elf', ko: 'cyclops', atk: 'Moonlit Arrow', bench: true },  // Bullseye
  ];
  function newTally(st) { return [0, 1].map(p => ({ ko: st ? st.players[p].ko.length : 0, pz: false })); }
  function newChar(p, cid, x) { const c = { iid: 'p' + p + '_' + cid, cid, owner: p, dmg: 0, energy: [], status: {}, nineUsed: false }; if (x) c.x = +x; return c; }
  // Who still has to choose a team: 0, 1, 2 for both (the same numbers as games.waiting_on), or null.
  function drafting(st) {
    const dr = st.phase === 'draft' && st.draft; if (!dr) return null;
    if (!dr.picks) return dr.turn;
    return dr.picks[0] ? (dr.picks[1] ? null : 1) : dr.picks[1] ? 0 : 2;
  }
  function toDraft(st, p) { const w = drafting(st); return w === p || w === 2; }
  // Both teams are in: put them on the table. A Player on both sides is marked `twin`, and the challenger's copy `alt`
  // (st.chal is the challenger's seat when it isn't seat 0, after a rematch).
  function draftDone(st) {
    const dr = st.draft, both = dr.picks[0].filter(id => dr.picks[1].includes(id)), chal = st.chal === 1 ? 1 : 0;
    st.players.forEach((P, p) => {
      for (const cid of dr.picks[p]) { const c = newChar(p, cid, skinOf(st)); if (both.includes(cid)) { c.twin = 1; if (p === chal) c.alt = 1; } P.chars[c.iid] = c; }
      P.bench = Object.keys(P.chars);
      log(st, `${P.name} picks ${Object.values(P.chars).map(shortName).join(', ')}.`);
    });
    delete dr.picks; dr.pool = []; dr.turn = null; st.phase = 'setup';
    log(st, 'Teams are set! Each player picks an Arena Player.');
  }
  function newGame(names, rng = Math.random, opts = {}) {
    const size = DRAFT_SIZES[opts.teams] || TEAM_SIZE, pick = !!DRAFT_SIZES[opts.teams];
    let n = 0;
    const deck = [];
    for (const s of ['D', 'C', 'H', 'S']) for (const r of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']) deck.push({ id: 'c' + (n++), r, s });
    // 52 cards, no Jokers since Dec 25. The rules still read a Joker (r: 'JK') because a game dealt before that keeps its two.
    shuffle(deck, rng);
    const actDeck = [];
    let an = 0;
    for (const a of ACTIVITIES) for (let i = 0; i < a.copies; i++) actDeck.push({ id: 'a' + (an++), k: a.id });
    shuffle(actDeck, rng);
    const motley = !!opts.motley && !opts.xmas, space = !!opts.space && !opts.xmas && !motley, summer = space && !!opts.summer;
    const minted = motley ? addCards(opts.cards) : [];
    const all = motley ? motleyDraw(minted, rng) : poolFor({ xmas: !!opts.xmas, space, summer }).map(p => p.id);
    if (motley && pick) for (const id of opts.own || []) if (!all.includes(id) && minted.some(d => d.id === id)) all.push(id);
    const pool = shuffle(all.slice(), rng);
    // opts.gift (Christmas Tournament games): each player is dealt one Christmas Player first, then the
    // other 4 come from what is left of the same shuffled pool, exactly as a normal deal would.
    const xm = opts.gift && opts.xmas && !pick ? pool.filter(id => BY_ID[id].event === 'xmas') : [];
    const gifts = xm.length >= 2 ? xm.slice(0, 2) : null;
    const rest = gifts ? pool.filter(id => !gifts.includes(id)) : pool;
    const players = [0, 1].map(p => {
      const chars = {};
      const ids = pick ? [] : gifts ? [gifts[p]].concat(rest.slice(p * (TEAM_SIZE - 1), (p + 1) * (TEAM_SIZE - 1))) : pool.slice(p * TEAM_SIZE, p * TEAM_SIZE + TEAM_SIZE);
      for (const cid of ids) { const c = newChar(p, cid, skinOf({ xmas: opts.xmas, summer })); chars[c.iid] = c; }
      return { name: names[p] || ('Player ' + (p + 1)), hand: [], acts: [], chars, arena: null, bench: Object.keys(chars), ko: [], ready: false };
    });
    const st = { phase: pick ? 'draft' : 'setup', teams: pick ? opts.teams : 'random', size, players, deck, discard: [], actDeck, actDiscard: [], turn: 0, first: 0, turnNo: 0,
      t: {}, pending: [], winner: null, log: [], seq: 0, tally: newTally() };
    if (opts.xmas) st.xmas = true;
    if (space) st.space = true;
    if (summer) st.summer = true;
    if (motley) { st.motley = true; st.pool = all.slice(); st.cards = Object.fromEntries(all.filter(id => MINTED.test(id)).map(id => [id, BY_ID[id]])); }
    const deal = opts.teams === 'pick3' ? { cards: 4, acts: 2 } : { cards: 4, acts: 3 }; // everyone starts with 4 playing cards; Pick 3 gets one less Activity card
    for (const p of [0, 1]) { draw(st, p, deal.cards); for (let i = 0; i < deal.acts; i++) drawAct(st, p); }
    if (pick) {
      st.draft = { pool: all, turn: null, size, picks: [null, null] };
      log(st, `New game! Pick ${size}: each player chooses ${size} Players. You both pick at the same time.`);
    } else log(st, 'New game! Each player picks an Arena Player.');
    tickClock(st, Date.now());
    return st;
  }

  // `only` makes the line private to one player (a hidden Booby Trap): it is stored with a marker,
  // viewFor() drops it from the other player's log, and it stays out of the turn recap.
  function log(st, msg, only) {
    if (only != null) { st.log.push('\u0001' + only + msg); if (st.log.length > 80) st.log.shift(); return; }
    st.log.push(msg); if (st.log.length > 80) st.log.shift();
    // turnLog feeds the "what your opponent did" recap on the next turn pop-up. An attack
    // adds only its headline there: the details were just shown in its own pop-up.
    if (st.turnLog && (!st.cap || !st.cap.length || st.cap === st.t.notes)) st.turnLog.push(msg);
    if (st.cap) st.cap.push(msg);
  }
  // Turn times in the log: when a turn is handed over, the last line of that turn (the one just before the next
  // "--- X's turn ---" header, or the last line of a won game) gets LOG_AT + the time in ms on its end.
  // The turn's own "draws a card" line gets one too (Dec 16). Only the full game log shows the times, never the preview.
  // viewFor() strips it back off into v.logAt, so nothing else ever sees the marker.
  const LOG_AT = '\u0002';
  function stampTurn(st, handed, now) {
    let i = st.log.length - 1;
    if (handed) { while (i >= 0 && !/^--- /.test(st.log[i])) i--; i--; }
    while (i >= 0 && st.log[i][0] === '\u0001') i--; // a private line would hide the time from the other player
    if (i >= 0 && st.log[i].indexOf(LOG_AT) < 0) st.log[i] += LOG_AT + Math.round(now);
  }
  // what a player typed, made safe for the log: one line, no control characters (the log uses one as a
  // private-line marker), trimmed to SAY_MAX
  function sayText(s) {
    return Array.from(String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, SAY_MAX).join('').trim();
  }
  // every coin flip goes through here so both players can watch it
  // `owner` is the player the flip belongs to (heads is always the good side for them).
  // owner is the player who wants heads. A Loaded Coin makes every flip go its holder's way: their own
  // flips land heads and their opponent's land tails. The who-goes-first flip has no owner and stays fair.
  function flip(st, rng, label, owner) {
    const mine = owner != null && st.players[owner].loaded > 0;
    const theirs = owner != null && !mine && st.players[1 - owner].loaded > 0;
    const loaded = mine || theirs;
    let h;
    if (st.tbl && owner === 0 && !loaded && label === st.tbl.atk) { const k = st.tbl.at++, c = st.tbl.coins; if (c[k] == null) c[k] = rng() < 0.5; h = c[k]; } // one flip counts for the whole table
    else h = mine ? true : theirs ? false : rng() < 0.5;
    if (st.fl) st.fl.push({ label: loaded ? label + ' (' + act(st, 'loaded').name + ')' : label, h });
    if (owner != null && !loaded && st.tally) { if (h) st.tally[owner].fw = (st.tally[owner].fw || 0) + 1; else st.tally[owner].fz = (st.tally[owner].fz || 0) + 1; } // Lucky Dog and Against the Odds badges: flips won and lost honestly (a Loaded Coin and the who-goes-first flip don't count)
    return h;
  }
  function flipNote(st, note) { if (st.fl && st.fl.length) st.fl[st.fl.length - 1].note = note; }
  // A set Booby Trap card waits face down in `traps`, out of the public discard pile, until it springs or expires.
  function springTrap(st, P) { if (P.traps && P.traps.length) st.actDiscard.push(...P.traps); delete P.traps; }
  function setEvent(st, ev) { st.evn = (st.evn || 0) + 1; st.event = Object.assign({ id: st.evn }, ev); }
  function pname(st, p) { return st.players[p].name; }

  // Full Deck badge: the shared draw pile was emptied, so both players have been through the whole deck.
  function deckOut(st) { if (st.tally && !st.deck.length) for (const t of st.tally) t.dk = true; }
  // Draws up to k cards. A full hand (HAND_LIMIT) draws nothing. Returns how many were drawn.
  function draw(st, p, k) {
    let got = 0;
    for (let i = 0; i < k; i++) {
      if (st.players[p].hand.length >= HAND_LIMIT) { log(st, `${pname(st, p)}'s hand is full (${HAND_LIMIT}), so no card is drawn.`); break; }
      if (!st.deck.length) {
        deckOut(st);
        if (!st.discard.length) return got;
        st.deck = shuffle(st.discard, Math.random); st.discard = [];
        log(st, 'The draw pile ran out, so the discard pile was shuffled back in.');
      }
      st.players[p].hand.push(st.deck.pop()); got++; deckOut(st);
    }
    return got;
  }
  function drawAct(st, p) {
    if (!st.actDeck.length) {
      if (!st.actDiscard.length) return null;
      st.actDeck = shuffle(st.actDiscard, Math.random); st.actDiscard = [];
    }
    const a = st.actDeck.pop(); st.players[p].acts.push(a); return a;
  }

  // ---------- turn flow ----------
  function startTurn(st, p, rng) {
    st.turn = p; st.turnNo++;
    // what the other player did on the turn that just ended (skipping the routine lines)
    const recap = (st.turnLog || []).filter(l => !/^--- /.test(l) && !/ (draws a card|ends the turn)\.$/.test(l));
    st.turnLog = [];
    st.t = { drawn: false, playUsed: false, extraAttach: 0, heartDraw: false, retreated: false, rage: 0, sleepBlocked: false, blockWhy: '', actUsed: false, notes: [], recap };
    const P = st.players[p];
    if (P.lesson) { st.t.lesson = P.lesson; delete P.lesson; } // Final Lesson
    for (const iid of Object.keys(P.chars)) { const s = P.chars[iid].status; delete s.shell; delete s.mirror; delete s.trap; }
    springTrap(st, P); // an unsprung Booby Trap goes to the discard pile now
    log(st, `--- ${P.name}'s turn ---`);
    const outer = st.cap; st.cap = st.t.notes; // start-of-turn effects are shown on the turn pop-up
    st.sfx = true; startEffects(st, p, rng); delete st.sfx;
    st.cap = outer;
  }
  function startEffects(st, p, rng) {
    const P = st.players[p];
    const a = P.arena && P.chars[P.arena];
    for (const iid of [P.arena, ...P.bench]) {
      const c = iid && P.chars[iid];
      if (abil(c, 'reptilian') && (c.dmg > 0 || c.status.infect)) { const h = heal(st, c, 10); if (h) log(st, `${AN(st, c, 'Regrow')}: ${shortName(c)} heals ${h}.`); }
      if (c && c.status.recon && !P.ko.includes(iid)) { const h = heal(st, c, c.status.recon); delete c.status.recon; c.reconned = true; log(st, `${AN(st, c, 'Reconstitute')}: ${shortName(c)} heals ${h}.`); }
    }
    const mend = benchSum(P, 'benchMend'); // Elf's Elven Blessing
    if (mend && a && (a.dmg > 0 || a.status.infect)) { const h = heal(st, a, mend); log(st, `${AN(st, benchName(P, 'benchMend'), 'Elven Blessing')}: ${shortName(a)} heals ${h}.`); }
    for (const iid of [P.arena, ...P.bench]) { // infection follows a Player everywhere, Bench included
      const c = iid && P.chars[iid];
      if (c && c.status.infect && st.phase === 'play' && !P.ko.includes(iid)) { const n = infectDmg(c); log(st, `${shortName(c)} takes ${n} from ${n > 10 ? 'the plague' : 'infection'}.`); st.by = c.status.infectBy; st.dot = true; damage(st, p, iid, n, rng); delete st.by; delete st.dot; }
    }
    if (st.phase !== 'play') return;
    if (a) {
      for (const k of ['poison', 'burn']) {
        if (a.status[k] && st.phase === 'play' && P.arena === a.iid) {
          const n = k === 'poison' ? 20 : 10; // poison 20 a turn, burn 10
          log(st, `${shortName(a)} takes ${n} from ${k}.`);
          st.by = a.status[k + 'By']; st.dot = k; damage(st, p, a.iid, n, rng); delete st.by; delete st.dot;
        }
      }
      if (st.phase !== 'play') return;
      const a2 = P.arena && P.chars[P.arena];
      // Sugar Plum Fairy's Sugar Coma (`lullaby` in data.js): while she is in the other Arena, your Arena Player falls asleep at the start of every turn of yours
      const O2 = st.players[1 - p], singer = O2.arena && O2.chars[O2.arena];
      if (a2 && singer && def(singer).lullaby && !a2.status.sleep && !immune(a2, 'sleep')) { a2.status.sleep = true; log(st, `${def(singer).lullaby}: ${shortName(a2)} falls asleep.`); }
      if (a2 && a2.status.sleep) {
        const ice = a2.status.sleep === 'frozen'; // Deep Freeze is sleep by another name
        if (flip(st, rng, `${shortName(a2)} is ${ice ? 'frozen' : 'asleep'}`, p)) { delete a2.status.sleep; log(st, `${shortName(a2)} flips heads and ${ice ? 'thaws out' : 'wakes up'}.`); flipNote(st, ice ? 'Heads: it thaws out' : 'Heads: it wakes up'); }
        else { st.t.sleepBlocked = true; st.t.blockWhy = ice ? 'frozen' : 'asleep'; log(st, `${shortName(a2)} flips tails and stays ${ice ? 'frozen' : 'asleep'} (can't attack).`); flipNote(st, `Tails: it stays ${ice ? 'frozen' : 'asleep'} and can't attack`); }
      }
      if (a2 && a2.status.dazzle) { st.t.sleepBlocked = true; st.t.blockWhy = st.t.blockWhy || 'confused'; log(st, `${shortName(a2)} is confused and can't attack this turn.`); }
      if (a2 && a2.status.tired) { st.t.sleepBlocked = true; st.t.blockWhy = st.t.blockWhy || 'recovering'; log(st, `${shortName(a2)} is recovering and can't attack this turn.`); }
    }
  }

  // what wears off when P's turn ends
  function turnSweep(P) {
    for (const iid of Object.keys(P.chars)) { const s = P.chars[iid].status; delete s.noRetreat; delete s.dazzle; delete s.sunk; if (s.tired === 1) s.tired = 2; else delete s.tired; if (s.train === 1) s.train = 2; else delete s.train; if (s.rest && s.rest.n === 1) s.rest.n = 2; else delete s.rest; }
  }
  function endTurn(st, rng) {
    const p = st.turn, P = st.players[p];
    if (st.tbl) return; // the table moves the turn on itself
    if (P.hand.length > HAND_LIMIT && !st.pending.some(x => x.type === 'discardDown')) {
      st.pending.push({ type: 'discardDown', player: p, n: P.hand.length - HAND_LIMIT });
      st.endQueued = true; return;
    }
    if (st.pending.length) { st.endQueued = true; return; }
    st.endQueued = false;
    turnSweep(P);
    for (const X of st.players) if (X.loaded > 0 && --X.loaded === 0) { delete X.loaded; log(st, `${X.name}'s ${act(st, 'loaded').name} wears off.`); }
    if (st.turnNo >= TURN_LIMIT) return endByLimit(st);
    startTurn(st, 1 - p, rng);
  }

  // The turn limit: so no game can go on forever, it ends when turn TURN_LIMIT is over. The winner is whoever has more
  // Players left, then more HP left in total. Still level: whoever has taken less time on their clock, and failing
  // that the player who went second. There is always a winner (the leaderboard has no draws).
  // st.limit = { by, n: [a, b] } records what decided it, for the game-over screen.
  function endByLimit(st) {
    const up = st.players.map(P => [P.arena, ...P.bench].filter(Boolean).map(i => P.chars[i]));
    const left = up.map(cs => cs.length), hp = up.map(cs => cs.reduce((n, c) => n + Math.max(0, def(c).hp - c.dmg), 0));
    const ms = [0, 1].map(p => clockMs(st, p, Date.now()));
    let w, by, n;
    if (left[0] !== left[1]) { w = left[0] > left[1] ? 0 : 1; by = 'players'; n = left; }
    else if (hp[0] !== hp[1]) { w = hp[0] > hp[1] ? 0 : 1; by = 'hp'; n = hp; }
    else if (ms[0] !== ms[1]) { w = ms[0] < ms[1] ? 0 : 1; by = 'time'; n = ms; }
    else { w = 1 - st.first; by = 'second'; n = [0, 0]; }
    st.phase = 'over'; st.winner = w; st.pending = []; st.endQueued = false; st.limit = { by, n };
    const why = by === 'players' ? `more Players left (${n[w]} to ${n[1 - w]})` : by === 'hp' ? `more HP left (${n[w]} to ${n[1 - w]})` : by === 'time' ? 'the same Players and HP left, and less time on the clock' : 'everything level, and went second';
    log(st, `Turn ${TURN_LIMIT} is over, so the game ends. ${pname(st, w)} wins with ${why}.`);
  }

  function continueAfterPending(st, rng) {
    if (!st.pending.length && st.endQueued && st.phase === 'play') endTurn(st, rng);
  }

  // ---------- damage / KO ----------
  function damage(st, owner, iid, amt, rng) {
    const P = st.players[owner], c = P.chars[iid];
    if (!c || amt <= 0) return false;
    const hp = def(c).hp, was = c.dmg;
    c.dmg = Math.min(hp, c.dmg + amt);
    if ((st.space || st.motley) && st.turn !== owner) c.took = { t: st.turnNo, n: (c.took && c.took.t === st.turnNo ? c.took.n : 0) + c.dmg - was }; // for Rewind
    if (st.hits) st.hits.push({ owner, iid, amt });
    if (c.dmg >= hp) return knockOut(st, owner, iid, rng);
    return false;
  }

  function knockOut(st, owner, iid, rng) {
    const P = st.players[owner], c = P.chars[iid], d = def(c);
    delete c.hid;
    if (abil(c, 'zombie_cat_herd')) { // every knockout, not once per game
      if (flip(st, rng, AN(st, c, 'Nine Lives'), owner)) { c.dmg = d.hp - 10; log(st, `${AN(st, c, 'Nine Lives')}! ${d.name} flips heads and survives with 10 HP.`); flipNote(st, 'Heads: it survives with 10 HP'); return false; }
      log(st, `${AN(st, c, 'Nine Lives')}: ${d.name} flips tails.`); flipNote(st, 'Tails: it is knocked out');
    }
    if (d.revives && !c.revived) { // once per game: Pixie's Revival, Demi God's Immortality
      c.revived = true; c.dmg = d.reviveFull ? 0 : d.hp - 10; c.status = {}; st.revivedNow = c.iid; log(st, `${d.reviveName || (abil(c, 'pixie') ? 'Revival' : 'Immortality')}! ${d.name} ${d.reviveFull ? 'come right back with full HP' : 'comes right back with 10 HP'}.`); return false;
    }
    // character matchup badges: who knocked out whom (the attacker, with the attack it used and where the target stood)
    const killer = st.by && st.players[1 - owner].chars[st.by];
    if (st.space) spaceKO(st, owner, c, killer, P.bench.includes(iid));
    st.discard.push(...c.energy); c.energy = []; c.status = {}; c.dmg = d.hp;
    if (killer && st.tally && !st.dot) {
      const fromBench = P.bench.includes(iid);
      for (const m of MATCHUPS) if (killer.cid === m.by && c.cid === m.ko && (!m.atk || st.atk === m.atk) && (!m.bench || fromBench)) st.tally[1 - owner][m.k] = true;
    }
    // Black Death badge: Street Rat's The Plague knocks out the Jolly King, either with the attack itself or later through the
    // infection it gave (a tick of the plague, or of the infection a plague carrier passed to its team; st.by is then the Street Rat)
    if (killer && st.tally && killer.cid === 'street_rat' && c.cid === 'good_king' && (st.dot || st.atk === 'The Plague')) st.tally[1 - owner].bd = true;
    if (P.arena === iid) P.arena = null;
    P.bench = P.bench.filter(x => x !== iid);
    P.ko.push(iid);
    if (st.tally) {
      st.tally[owner].ko++;
      // Bomb and Nuke badges: the other side's Players knocked out within one turn. A turn's kills are the ones
      // on your own turn, or the ones your infection, poison or burn finishes at the start of theirs. A Player knocked out
      // by its own side on its own turn (recoil, its own Bench damage) is nobody's kill.
      if (st.turn !== owner || st.sfx) {
        const T = st.tally[1 - owner];
        if (T.kt !== st.turnNo) { T.kt = st.turnNo; T.kn = 0; }
        T.kn++; if (T.kn > (T.mk || 0)) T.mk = T.kn;
        // Double, Triple and Quadruple Kill and Squad Wipe badges: knockouts by one and the same Player over the whole game.
        // st.by is the Player doing the damage: the attacker for its whole attack (Bench damage included), or for infection,
        // poison and burn the Player that put it there.
        if (st.by && st.by.startsWith('p' + (1 - owner) + '_')) { const K = T.pk || (T.pk = {}); K[st.by] = (K[st.by] || 0) + 1; }
        if (st.dot) T.ct = (T.ct || 0) + 1; // Contagious badge: knockouts by infection, poison or burn
      }
      // Comeback Kid badge: down to the last Player while the other side still has 3 or more standing
      const O = st.players[1 - owner], standing = Q => [Q.arena, ...Q.bench].filter(Boolean).length;
      if (standing(P) === 1 && standing(O) >= 3) st.tally[owner].cb = true;
    }
    log(st, `${shortName(c)} is knocked out!`);
    let got = 0;
    for (let i = 0; i < (d.koActs || 1); i++) if (drawAct(st, owner)) got++; // Presents Underneath: 2 instead of 1
    if (got) log(st, got > 1 ? `${d.koActs ? 'Presents Underneath: ' : ''}${P.name} draws ${got} Activity cards.` : `${P.name} draws an Activity card.`);
    const relief = benchSum(P, 'koDraw'); // Village Idiot's Comic Relief
    if (relief && draw(st, owner, relief)) log(st, `${AN(st, benchName(P, 'koDraw'), 'Comic Relief')}: ${P.name} draws a card.`);
    if (killer && !st.dot && def(killer).bounty === c.cid && drawAct(st, 1 - owner)) log(st, `${def(killer).ability.split(':')[0]}! ${pname(st, 1 - owner)} collects the bounty: an Activity card.`);
    if (d.lesson) { if (st.sfx && st.turn === owner) st.t.lesson = d.lesson; else P.lesson = d.lesson; log(st, `${d.ability.split(':')[0]}: ${P.name}'s Arena Player does ${d.lesson} more on ${st.sfx && st.turn === owner ? 'this' : 'their next'} turn.`); }
    for (const i of [P.arena, ...P.bench]) { const r = i && P.chars[i]; if (r && def(r).rally) { r.status.rally = true; log(st, `${def(r).ability.split(':')[0]}: ${shortName(r)}'s next attack does ${def(r).rally} more.`); } }
    if (!P.arena && !P.bench.length) {
      st.phase = 'over'; st.winner = 1 - owner; st.pending = [];
      log(st, st.tbl ? `${P.name} is out of the hand.` : `${pname(st, 1 - owner)} wins! All of ${P.name}'s Players are knocked out.`);
    } else if (!P.arena) {
      const waiting = st.pending.some(x => x.type === 'promote' && promoteOf(x) === owner);
      if (waiting) { /* already asked to choose */ }
      else if (P.bench.length === 1) { P.arena = P.bench.shift(); delete P.chars[P.arena].hid; log(st, `${shortName(P.chars[P.arena])} steps into the Arena.`); }
      else if (P.bench.filter(i => !sunk(P, i)).length === 1) { const up = P.bench.find(i => !sunk(P, i)); P.bench = P.bench.filter(i => i !== up); P.arena = up; log(st, `${shortName(P.chars[up])} steps into the Arena.`); } // everyone else was dragged under
      else st.pending.push({ type: 'promote', player: owner });
    }
    return true;
  }

  // whose Bench a promote prompt fills. Normally the chooser's own; Oracle's Foresight lets the attacker (`player`) choose for the other side (`of`).
  // the most a `triplesnap` coin attack can do: every coin heads
  function snapMax(atk) { return (atk.plus || 0) + (atk.coins || 3) * (atk.per || 30); }
  function promoteOf(x) { return x.of != null ? x.of : x.player; }
  // A curse is not cleared here or at the end of a turn: it stays on the Player, wherever it goes and however long it waits, until its next attack.
  // Every infection an attack gives is contagious (Undead Infection, Pestilence, The Plague's Arena and Bench victims alike): the Player is marked
  // `pest`, and the moment it goes from the Arena to the Bench, however it got there (retreat, Teleport Scroll, Mage's Teleport, Smoke Bomb, or pulled
  // out by the opponent with Banish Hex or a lure), every other standing Player on its team is infected. It spreads once: the mark goes when it
  // spreads or when the infection is cured, and a Player that caught it from a teammate is not marked, so it never passes it on.
  // A knockout does not spread it.
  function pestSpread(st, P, c) {
    if (!c.status.pest || !c.status.infect) { delete c.status.pest; return; }
    delete c.status.pest;
    log(st, `${shortName(c)} carries the infection back to its team.`);
    for (const iid of [P.arena, ...P.bench]) { const o = P.chars[iid]; if (!o || o === c || P.ko.includes(iid) || o.status.infect || immune(o, 'infect')) continue; o.status.infect = true; if (c.status.infectBy) o.status.infectBy = c.status.infectBy; log(st, `${shortName(o)} is infected.`); }
  }
  // No Way Out (Crime Boss, `leaveHurt`): it costs him every time he goes from the Arena to the Bench, whoever sent him there.
  // Called once the swap is finished. He can be knocked out by it.
  function noWayOut(st, c, rng) {
    const n = def(c).leaveHurt; if (!n || st.phase !== 'play' || !st.players[c.owner].bench.includes(c.iid)) return;
    log(st, `${def(c).ability.split(':')[0]}: ${shortName(c)} left the Arena and takes ${n}.`);
    const by = st.by, atk = st.atk; delete st.by; delete st.atk; // nobody's attack
    damage(st, c.owner, c.iid, n, rng);
    if (by) st.by = by; if (atk) st.atk = atk;
  }

  // ---------- the Space Bar's badges ----------
  // 52 of their own (space.js). 49 of them are worked out here while the game is played, as a list of ids for each player that
  // goes into the result (summary, seat.b). The database gives them to a player who owns the deck (section 35 of schema.sql).
  function spark(st, p, id) { if (st.space && st.tally) (st.tally[p].b = st.tally[p].b || {})[id] = true; }
  function times(st, p, k) { if (!st.space || !st.tally) return 0; const c = st.tally[p].c = st.tally[p].c || {}; return (c[k] = (c[k] || 0) + 1); }
  // who knocked out whom: [badge, killer, victim or null, attack or null]
  const SPACE_KO = [['dead_or_alive', 'bounty_hunter', 'space_cowboy'], ['rebellion', 'chosen_one', null, 'Leap of Faith'],
    ['monster_mash', 'battle_mech', 'kaiju', 'Stomp'], ['city_limits', 'kaiju', 'battle_mech'], ['turned_off', 'hacker_kid', 'ai_overlord'], ['rebel_yell', 'rebel_princess', 'emperor'],
    ['dino_killer', 'comet', 'kaiju', 'Extinction Event'], ['beginners_luck', 'rookie_cadet', null, 'Lucky Shot'], ['last_call', 'cantina_owner', null, 'Bar Fight'],
    ['hug_it_out', 'fuzzy_sidekick', null, 'Bear Hug'], ['hug_it_out', 'little_green_men', null, 'Group Hug']];
  function spaceKO(st, owner, c, killer, fromBench) { // before the Player's cards and statuses are cleared away
    const q = 1 - owner, is = (x, id) => !!x && x.cid === 'sb_' + id;
    if (is(c, 'rookie_cadet') && !st.players[0].ko.length && !st.players[1].ko.length) spark(st, owner, 'red_shirt');
    if (is(c, 'space_cowboy') && c.energy.some(x => x.r === 'A') && c.energy.some(x => x.r === '8')) spark(st, owner, 'dead_mans_hand');
    if (!killer) return;
    if (st.dot) { if (is(killer, 'ancient_fungus') && st.dot === 'poison') spark(st, q, 'bad_trip'); return; }
    for (const [id, k, v, a] of SPACE_KO) if (is(killer, k) && (!v || is(c, v)) && (!a || st.atk === a)) spark(st, q, id);
    const Q = st.players[q];
    if (is(killer, 'chosen_one') && bonded(Q, killer)) spark(st, q, 'foretold');
    if (is(killer, 'little_green_men') && bonded(Q, killer)) spark(st, q, 'leader');
    if (is(killer, 'loyal_droid') && def(c).hp >= 100) spark(st, q, 'not_the_droid');
    if (is(killer, 'liquid_metal') && killer.reconned) spark(st, q, 'be_back'); // I'll Be Back: Liquid Metal pulled itself back together, then got a knockout
    if (is(killer, 'space_parasite') && st.atk === 'Burst Out' && c.status.infect) spark(st, q, 'dinner_guest');
    if (is(killer, 'bounty_hunter') && fromBench && c.marked === killer.iid) spark(st, q, 'can_run');
    if (is(killer, 'black_hole') && st.pulled === c.iid) spark(st, q, 'spaghettified');
    if (is(killer, 'liquid_metal') && def(c).attacks.some(x => x.name === st.atk)) spark(st, q, 'own_medicine');
  }
  // what a Player is holding, looked at after every move
  function spaceHands(st) {
    if (!st.space || !st.tally || st.phase === 'draft' || st.phase === 'setup') return;
    st.players.forEach((P, p) => { for (const i of [P.arena, ...P.bench]) {
      const cs = i ? P.chars[i].energy : []; if (cs.length < 2) continue;
      const n = {}, v = new Set(); for (const c of cs) { const r = c.r === 'JK' ? '10' : c.r; n[r] = (n[r] || 0) + 1; v.add(cardValue(c)); if (c.r === 'A') v.add(1); }
      const many = Object.values(n).sort((a, b) => b - a);
      if (['S', 'H'].every(s => cs.some(c => c.r === 'J' && c.s === s))) spark(st, p, 'clowns'); // was both Jokers, until they left the deck
      if (n.J && n.Q && n.K) spark(st, p, 'royal');
      if (many[0] >= 3 && many[1] >= 2) spark(st, p, 'full_house');
      if ((n['4'] || 0) >= 3) spark(st, p, 'fours');
      if (['D', 'C', 'H', 'S'].some(s => cs.filter(c => c.s === s || c.s === 'J').length >= 5)) spark(st, p, 'flush_gordon');
      if ([...v].some(x => [1, 2, 3].every(k => v.has(x + k)))) spark(st, p, 'to_the_moon');
    } });
  }
  function spaceBadges(st, p) {
    const T = st.tally && st.tally[p]; if (!T) return [];
    const b = Object.assign({}, T.b), c = T.c || {}, P = st.players[p], cs = Object.values(P.chars), up = [P.arena, ...P.bench].filter(Boolean).map(i => P.chars[i]), mode = st.teams || 'random';
    if (st.winner === p && !st.forfeit) {
      b.small_step = true;
      if (!T.ko) b.perfect_landing = true;
      if (up.length === 1 && def(up[0]).hp - up[0].dmg <= 30) b.escape_pod = true;
      if (st.turnNo < (mode === 'pick3' ? 17 : mode === 'pick' ? 28 : 25)) b.warp_speed = true;
      if (st.turnNo >= 60) b.light_years = true;
      const suit = teamSuit(cs.map(x => x.cid)); if (suit) b[{ D: 'machines', C: 'invaders', S: 'outlaw_country' }[suit]] = true;
      if (cs.filter(x => def(x).cls === 'royal').length >= 3) b.skeleton_crew = true;
      if (c.train >= 2) b.montage = true;
      if (c.partners >= 3) b.partners = true;
      if (up.some(x => x.cid === 'sb_mutant_clones' && x.revived)) b.clones = true;
    } else if (!st.forfeit && !st.tally[1 - p].ko) b.houston = true;
    return Object.keys(b).sort();
  }
  function moveToBench(c) { for (const k of ['poison', 'burn', 'sleep', 'noRetreat', 'dazzle', 'tired', 'possessed', 'charge']) delete c.status[k]; }
  // does this Player have that Player's ability?
  // The Plague gives a double infection (status.infect === 2): 20 a turn. Every other infection is `true`: 10 a turn.
  function infectDmg(c) { return c.status.infect === 2 ? 20 : 10; }
  function abil(c, cid) { return !!c && (c.cid === cid || (!!BY_ID[c.cid] && BY_ID[c.cid].as === cid)); }
  // Ghost's Possession switches one attack off for as long as the possessed Player stays in the Arena.
  // status.possessed holds that attack's number + 1; `wasPossessed` on the Player marks the once-per-Player use.
  function attackOff(c, idx) { return !!c && c.status.possessed === idx + 1; }
  // City Stomp can't be used two turns running. status.rest = { a: attack name, n } marks it: n is 1 on the turn it
  // was used and 2 through its owner's next turn, then it clears. Only that attack rests, the Player's others still
  // work, and it follows the Player to the Bench and back (and a Shapeshifter that copied it).
  function resting(c, atk) { return !!c && !!atk && !!c.status.rest && c.status.rest.a === atk.name; }
  // A once-per-game attack (Steal Christmas) that this Player has already used. `spent` on the Player lists them by name.
  function spent(c, atk) { return !!c && !!atk && !!atk.once && !!c.spent && c.spent.includes(atk.name); }
  // Steal Christmas: what it would take from each opposing Player right now, as [{ from, card }]: the highest-value
  // energy card on each one, whatever its suit.
  function stealPlan(st, p, me) {
    const O = st.players[1 - p], out = [];
    for (const iid of [O.arena, ...O.bench].filter(Boolean)) {
      const c = O.chars[iid]; if (!c || !c.energy.length) continue;
      out.push({ from: c, card: c.energy.reduce((b, x) => cardValue(x) > cardValue(b) ? x : b) });
    }
    return out;
  }

  // ---------- clock ----------
  // How long each player has taken on their turns. st.clock = { ms: [a, b], who, at }: time already banked for each
  // seat, whose clock is running (null when nobody's is) and when it started (epoch ms). A player's clock starts
  // when they click Draw and stops when they end their turn or attack. Everything in between is deliberately not
  // counted: reading the pop-ups before drawing, picking a team, choosing a knockout replacement, discarding down
  // after ending the turn, and any moment the turn player is waiting on a choice the other player has to make.
  function onClock(st) {
    if (st.phase !== 'play' || st.endQueued || !st.t || st.t.drawn !== true) return null;
    if (st.pending.length && st.pending[0].player !== st.turn) return null;
    return st.turn;
  }
  function tickClock(st, now) {
    const k = st.clock || (st.clock = { ms: [0, 0], who: null, at: now });
    if (k.who != null) k.ms[k.who] += Math.max(0, now - k.at);
    k.who = onClock(st); k.at = now;
  }
  // A device calls this when it takes in a game the other device saved or sent (`was` is the clock this device
  // held just before, if it had the game open). Two things can be off, because the other device stamped it:
  // 1. A device on a build from before the clocks moves the game but leaves the clock alone, so it would keep
  //    charging the player who just moved until this device makes a move. Hand it over here instead.
  // 2. The start time is on the other device's clock, which can be ahead of or behind this one. A move was just
  //    made, so restart the running clock from this device's own time.
  function syncClock(st, now, was) {
    const k = st && st.clock; if (!k) return;
    const who = onClock(st);
    if (k.who !== who) { if (k.who != null) k.ms[k.who] += Math.max(0, now - k.at); k.who = who; k.at = now; }
    else if (was && was.at !== k.at) k.at = now;
    else if (k.at > now) k.at = now;
  }
  // time taken by seat p as of `now`, in ms (0 for a game saved before the clock existed, until its next move)
  function clockMs(st, p, now) {
    const k = st && st.clock; if (!k) return 0;
    return k.ms[p] + (k.who === p ? Math.max(0, now - k.at) : 0);
  }

  // ---------- actions ----------
  // apply(st, p, action, rng) mutates st; returns null on success or an error string.
  function apply(st, p, a, rng = Math.random) {
    migrate(st);
    st.fl = [];
    const turn0 = st.turnNo, phase0 = st.phase;
    const err = applyInner(st, p, a, rng);
    const fl = st.fl, pk = st.pk; delete st.fl; delete st.pk;
    if (!err) {
      st.seq++;
      // a turn was handed over (or the game was won): stamp the time on its last line for the full game log
      if (phase0 === 'play' && a.type !== 'forfeit' && (st.turnNo > turn0 || st.phase === 'over')) stampTurn(st, st.turnNo > turn0, Date.now());
      // Bench Warmer badge: note every Player that has stood in the Arena (not during setup, where the pick is secret)
      if (st.phase === 'play' || st.phase === 'over') for (const P of st.players) if (P.arena && P.chars[P.arena]) P.chars[P.arena].up = true;
      tickClock(st, Date.now());
      spaceHands(st);
      if (st.phase === 'over' && !st.sum) st.sum = summary(st); // after the clock, so it holds each player's final time
      if (fl.length) { // flips with the same label are shown together, at once
        const sets = [];
        for (const f of fl) {
          const last = sets[sets.length - 1];
          if (last && last.label === f.label) { last.flips.push(f.h); if (f.note) last.note = f.note; }
          else sets.push({ label: f.label, flips: [f.h], note: f.note || '' });
        }
        st.coinN = (st.coinN || 0) + 1; st.coins = { id: st.coinN, sets };
      }
      if (pk) { st.pickN = (st.pickN || 0) + 1; st.pick = Object.assign({ id: st.pickN }, pk); } // a face-down pick to show both players

    }
    return err;
  }

  // The one class suit a whole team shares, with Classless (hearts) Players counting as wild: 'D', 'C' or 'S'.
  // '' for a mixed team, and for a team that is all Classless, since it has no suit of its own to match.
  function teamSuit(cids) {
    const suits = new Set(cids.map(id => BY_ID[id] && CLASSES[BY_ID[id].cls].suit));
    suits.delete('H');
    return cids.length >= 3 && suits.size === 1 && 'DCS'.includes([...suits][0]) ? [...suits][0] : '';
  }
  // The facts about a finished game that badges are worked out from. Both devices send this with their
  // result, and it only counts when the two copies match.
  function summary(st) {
    const seats = st.players.map((P, p) => {
      const cs = Object.values(P.chars), up = [P.arena, ...P.bench].filter(Boolean).map(i => P.chars[i]);
      return { team: cs.map(c => cardId(c.cid)).sort(), lost: st.tally ? st.tally[p].ko : P.ko.length, left: up.length,
        hp: up.reduce((n, c) => n + Math.max(0, def(c).hp - c.dmg), 0), pz: !!(st.tally && st.tally[p].pz), ms: st.clock ? Math.round(st.clock.ms[p]) : null,
        flex: (st.tally && st.tally[p].flex) || 0, ok: !!(st.tally && st.tally[p].ok), dar: !!(st.tally && st.tally[p].dar),
        mk: (st.tally && st.tally[p].mk) || 0, pk: st.tally && st.tally[p].pk ? Math.max(0, ...Object.values(st.tally[p].pk)) : 0,
        mar: !!(st.tally && st.tally[p].mar), tm: !!(st.tally && st.tally[p].tm), dg: !!(st.tally && st.tally[p].dg), se: !!(st.tally && st.tally[p].se), ge: !!(st.tally && st.tally[p].ge),
        ld: !!(st.tally && st.tally[p].fw > LUCKY_DOG), hd: P.hand.length >= HAND_LIMIT, dk: !!(st.tally && st.tally[p].dk), fl: teamSuit(cs.map(c => c.cid)),
        warm: P.bench.filter(i => !P.chars[i].up).length,
        hl: (st.tally && st.tally[p].hl) || 0, sf: (st.tally && st.tally[p].sf) || 0, op: !!(st.tally && st.tally[p].op),
        ct: (st.tally && st.tally[p].ct) || 0, fz: (st.tally && st.tally[p].fz) || 0, cb: !!(st.tally && st.tally[p].cb),
        ff: !!(st.tally && st.tally[p].ff), dj: !!(st.tally && st.tally[p].dj), di: !!(st.tally && st.tally[p].di), be: !!(st.tally && st.tally[p].be), bd: !!(st.tally && st.tally[p].bd),
        df: !!(st.tally && st.tally[p].df) };
    });
    const out = { v: 1, mode: st.teams || 'random', turns: st.turnNo, forfeit: !!st.forfeit, roster: (st.motley ? poolFor(st) : st.space ? SPACE : REGULAR).map(d => cardId(d.id)).sort(), seats }; // Collector is the regular roster only
    if (st.motley) out.deck = 'motley'; // no badges of its own, and none of the other decks'
    if (st.space) { out.deck = 'space'; seats.forEach((s, p) => { s.b = spaceBadges(st, p); }); } // its own badges, none of the Classic ones
    return out;
  }
  function applyInner(st, p, a, rng) {
    const P = st.players[p], O = st.players[1 - p];
    if (st.phase === 'over') return 'The game is over.';
    // give up the game at any point; the other player wins
    if (a.type === 'forfeit') { log(st, `${pname(st, p)} forfeits. ${pname(st, 1 - p)} wins!`); st.phase = 'over'; st.winner = 1 - p; st.forfeit = true; st.pending = []; return null; }

    if (st.phase === 'draft') {
      const dr = st.draft;
      if (dr.picks) {
        if (a.type !== 'draftTeam') return 'Pick your team first.';
        if (dr.picks[p]) return 'Your team is already in.';
        const ids = a.cids;
        if (!Array.isArray(ids) || ids.length !== dr.size || new Set(ids).size !== dr.size) return `Choose ${dr.size} different Players.`;
        if (ids.some(id => !dr.pool.includes(id))) return "That Player isn't in this deck.";
        dr.picks[p] = ids.slice();
        if (dr.picks[1 - p]) draftDone(st);
        return null;
      }
      if (a.type !== 'draftPick') return 'Pick your team first.';
      if (dr.turn !== p) return `It's ${pname(st, dr.turn)}'s pick.`;
      const at = dr.pool.indexOf(a.cid);
      if (at < 0) return 'That Player is already taken.';
      dr.pool.splice(at, 1);
      const c = newChar(p, a.cid, skinOf(st)); P.chars[c.iid] = c; P.bench.push(c.iid);
      log(st, `${pname(st, p)} picks ${shortName(c)}.`);
      if (st.players.every(x => Object.keys(x.chars).length >= dr.size)) {
        st.phase = 'setup'; dr.turn = null;
        log(st, 'Teams are set! Each player picks an Arena Player.');
      } else if (Object.keys(O.chars).length < dr.size) dr.turn = 1 - p;
      return null;
    }

    if (st.phase === 'setup') {
      if (a.type !== 'setupPick') return 'Pick your Arena Player first.';
      if (!P.chars[a.iid]) return 'Not your Player.';
      P.arena = a.iid; P.bench = Object.keys(P.chars).filter(x => x !== a.iid); P.ready = true;
      if (st.players.every(x => x.ready)) {
        st.phase = 'play';
        st.first = flip(st, rng, 'Who goes first?') ? 0 : 1;
        flipNote(st, `${pname(st, st.first)} goes first`);
        log(st, `Both Arena Players revealed: ${shortName(st.players[0].chars[st.players[0].arena])} vs ${shortName(st.players[1].chars[st.players[1].arena])}.`);
        log(st, `Coin flip: ${pname(st, st.first)} goes first, so they can't attack on their first turn.`);
        startTurn(st, st.first, rng);
      }
      return null;
    }

    // pending prompts (drop any promote that no longer applies)
    st.pending = st.pending.filter(x => x.type !== 'promote' || !st.players[promoteOf(x)].arena);
    if (st.pending.length) {
      const pd = st.pending[0];
      if (pd.player !== p) return `Waiting for ${pname(st, pd.player)}.`;
      if (pd.type === 'promote') {
        const W = st.players[promoteOf(pd)]; // Foresight: the Oracle's owner chooses from the other side's Bench
        if (a.type !== 'promote' || !W.bench.includes(a.iid)) return W === P ? 'Choose a Bench Player to send into the Arena.' : `Choose which of ${W.name}'s Bench Players steps into the Arena.`;
        if (sunk(W, a.iid)) return `${shortName(W.chars[a.iid])} was dragged under and can't come back to the Arena yet.`;
        if (W !== P && !pullable(W, a.iid, true)) return `${shortName(W.chars[a.iid])} can't be caught: choose another of ${W.name}'s Bench Players.`;
        W.bench = W.bench.filter(x => x !== a.iid); W.arena = a.iid;
        log(st, W === P ? `${shortName(W.chars[a.iid])} steps into the Arena.` : `${pd.name || AB(st, 'Foresight')}: ${P.name} sends ${shortName(W.chars[a.iid])} into the Arena.`);
      } else if (pd.type === 'discardDown') {
        if (a.type !== 'discardDown' || !Array.isArray(a.cardIds) || a.cardIds.length !== pd.n) return `Discard exactly ${pd.n} card(s).`;
        const cs = takeFromHand(P, a.cardIds); if (!cs) return 'Card not in hand.';
        st.discard.push(...cs); log(st, `${P.name} discards ${cs.length} card(s) down to ${HAND_LIMIT}.`);
      } else if (pd.type === 'racket') { // Protection Racket: the player who was hit pays with a card, or takes the rest
        if (a.type !== 'racket') return `Discard a card, or take ${pd.n} more.`;
        if (a.cardId) {
          const cs = takeFromHand(P, [a.cardId]); if (!cs) return 'Card not in hand.';
          if (times(st, 1 - p, 'paid') === 2) spark(st, 1 - p, 'protection');
          st.discard.push(...cs); log(st, `${P.name} pays up and discards ${cardLabel(cs[0])}.`);
        } else {
          const c = P.chars[pd.iid];
          if (c && !P.ko.includes(pd.iid)) { log(st, `${P.name} won't pay: ${shortName(c)} takes ${pd.n} more.`); st.by = pd.by; st.atk = pd.atk; damage(st, p, pd.iid, pd.n, rng); delete st.by; delete st.atk; }
        }
        if (st.phase !== 'play') return null;
      } else if (pd.type === 'crystal') {
        if (a.type !== 'crystalPick') return `Pick a card from the ${act(st, 'crystal').name}.`;
        const i = pd.cards.findIndex(c => c.id === a.cardId); if (i < 0) return 'Pick one of the shown cards.';
        const [c] = pd.cards.splice(i, 1); P.hand.push(c);
        for (let j = pd.cards.length - 1; j >= 0; j--) st.deck.push(pd.cards[j]);
        deckOut(st); // the pick was the last card of the pile
        log(st, `${P.name} takes a card from the ${act(st, 'crystal').name}.`);
      } else if (pd.type === 'map') {
        if (a.type !== 'mapPick') return `Pick your cards from the ${act(st, 'map').name}.`;
        const c = pd.cards.length ? st.deck.find(x => x.id === a.cardId) : null;
        if (pd.cards.length && !c) return 'Pick a playing card.';
        const ac = pd.acts.length ? st.actDeck.find(x => x.k === a.actK) : null;
        if (pd.acts.length && !ac) return 'Pick an Activity card.';
        if (c) { st.deck = st.deck.filter(x => x !== c); P.hand.push(c); shuffle(st.deck, rng); deckOut(st); }
        if (ac) { st.actDeck = st.actDeck.filter(x => x !== ac); P.acts.push(ac); shuffle(st.actDeck, rng); }
        log(st, `${P.name} takes ${[c && 'a playing card', ac && 'an Activity card'].filter(Boolean).join(' and ')} and shuffles.`);
      }
      st.pending.shift();
      continueAfterPending(st, rng);
      return null;
    }

    if (st.turn !== p) return "It's not your turn.";
    const T = st.t;

    // chat: a short message that shows in the game log for both players. One per turn, on your own turn.
    // It changes nothing else in the game.
    if (a.type === 'say') {
      if (T.said) return 'You already sent a message this turn.';
      const text = sayText(a.text);
      if (!text) return 'Type a message first.';
      T.said = true;
      log(st, `${SAY} ${P.name}: ${text}`);
      return null;
    }
    const arena = P.arena && P.chars[P.arena];

    if (a.type === 'draw') {
      if (T.drawn !== false) return 'You already drew this turn.';
      T.drawn = true;
      if (draw(st, p, 1)) { log(st, `${P.name} draws a card.`); st.log[st.log.length - 1] += LOG_AT + Math.round(Date.now()); } // timed, so the full log shows when each turn got going
      return null;
    }
    if (T.drawn === false) return 'Draw your card first.';

    switch (a.type) {
      case 'attach': {
        const tgt = P.chars[a.iid];
        if (!tgt || P.ko.includes(a.iid)) return 'Choose one of your Players.';
        // check the card first, so a stale or doubled tap can't use up the turn's card play
        if (!P.hand.some(x => x.id === a.cardId)) return 'Card not in hand.';
        if (!T.playUsed) T.playUsed = true; else if (T.extraAttach > 0) T.extraAttach--; else return 'You already made your card play this turn.';
        const cs = takeFromHand(P, [a.cardId]); if (!cs) return 'Card not in hand.';
        tgt.energy.push(cs[0]);
        log(st, `${P.name} attaches ${cardLabel(cs[0])} to ${shortName(tgt)}.`);
        return null;
      }
      case 'heal': {
        const tgt = P.chars[a.iid];
        if (!tgt || P.ko.includes(a.iid)) return 'Choose one of your Players.';
        if (T.playUsed && !(T.extraAttach > 0)) return 'You already made your card play this turn.';
        const c = P.hand.find(x => x.id === a.cardId);
        if (!c || !isHeart(c)) return 'Healing needs a heart.';
        if (!T.playUsed) T.playUsed = true; else T.extraAttach--; // Mana Surge's extra play can heal too
        takeFromHand(P, [c.id]); st.discard.push(c);
        const dbl = heartsDouble(st, p), amt = healAmount(c, dbl);
        const healed = heal(st, tgt, amt);
        log(st, `${P.name} uses ${cardLabel(c)} to heal ${shortName(tgt)} by ${healed}${dbl ? ` (${AN(st, P.chars[P.arena], 'Pure Heart')} doubles it)` : ''}.`);
        return null;
      }
      case 'heartDraw': {
        if (T.heartDraw) return 'You can only do this once per turn.';
        const need = 'Choose a poker hand to trade in: a pair, a straight, a flush, three or four of a kind.';
        if (!Array.isArray(a.cardIds)) return need;
        const cs = a.cardIds.map(id => P.hand.find(x => x.id === id));
        const tr = tradeOf(cs); if (!tr) return need;
        takeFromHand(P, a.cardIds); st.discard.push(...cs); T.heartDraw = true;
        log(st, `${P.name} trades in ${tr.why} (${cs.map(cardLabel).join(', ')}) to draw ${tr.draw === 1 ? 'a card' : tr.draw + ' cards'}.`);
        draw(st, p, tr.draw);
        return null;
      }
      case 'retreat': {
        if (!arena) return 'No Arena Player.';
        if (T.retreated) return 'You can only retreat once per turn.';
        if (arena.status.noRetreat && !slippery(arena)) return `${shortName(arena)} can't retreat this turn.`;
        if (!P.bench.includes(a.to)) return 'Choose a Bench Player.';
        if (sunk(P, a.to)) return `${shortName(P.chars[a.to])} was dragged under and can't come back to the Arena this turn.`;
        const ids = a.cardIds || [];
        const cs = ids.map(id => arena.energy.find(c => c.id === id));
        if (cs.some(c => !c) || new Set(ids).size !== ids.length) return 'Choose cards attached to your Arena Player.';
        const cost = retreatCost(P, arena);
        if (cs.length !== cost) return `Retreat costs ${cost} attached card${cost === 1 ? '' : 's'}.`;
        arena.energy = arena.energy.filter(c => !ids.includes(c.id)); st.discard.push(...cs);
        moveToBench(arena);
        P.bench = P.bench.filter(x => x !== a.to); P.bench.push(arena.iid); P.arena = a.to; T.retreated = true; T.sleepBlocked = false; T.blockWhy = '';
        log(st, `${shortName(arena)} retreats; ${shortName(P.chars[a.to])} enters the Arena.`); pestSpread(st, P, arena);
        noWayOut(st, arena, rng);
        return null;
      }
      case 'teleportIn': { // Mage's Teleport: from the Bench straight into the Arena, nothing discarded
        const m = P.chars[a.iid];
        if (!arena || !m || !P.bench.includes(a.iid) || !def(m).benchTeleport) return 'Choose a Player on your Bench that can Teleport.';
        if (T.retreated) return 'You have already retreated this turn.';
        if (sunk(P, a.iid)) return `${shortName(m)} was dragged under and can't come back to the Arena this turn.`;
        moveToBench(arena);
        P.bench = P.bench.filter(x => x !== a.iid); P.bench.push(arena.iid); P.arena = a.iid; T.retreated = true; T.sleepBlocked = false; T.blockWhy = '';
        log(st, `${shortName(m)} ${spacey(def(m)) ? 'blinks' : 'teleports'} into the Arena; ${shortName(arena)} goes to the Bench.`); pestSpread(st, P, arena); noWayOut(st, arena, rng);
        return null;
      }
      case 'partners': { // Fuzzy Sidekick's Partners: one attached card between him and any of your Players, once a turn
        const f = partner(P), from = P.chars[a.from], to = P.chars[a.to];
        if (!f) return 'You have nobody to share cards with.';
        if (T.partners) return 'You already shared a card this turn.';
        if (!from || !to || from === to || P.ko.includes(a.from) || P.ko.includes(a.to)) return 'Choose two of your Players.';
        if (from !== f && to !== f) return `${shortName(f)} has to give the card or take it.`;
        const c = from.energy.find(x => x.id === a.cardId); if (!c) return 'Choose a card attached to that Player.';
        from.energy = from.energy.filter(x => x !== c); to.energy.push(c); T.partners = true; times(st, p, 'partners');
        log(st, `${def(f).ability.split(':')[0]}: ${cardLabel(c)} moves from ${shortName(from)} to ${shortName(to)}.`);
        return null;
      }
      case 'activity': return playActivity(st, p, a, rng);
      case 'attack': return attack(st, p, a, rng);
      case 'endTurn': {
        log(st, `${P.name} ends the turn.`);
        endTurn(st, rng); return null;
      }
    }
    return 'Unknown action.';
  }

  function takeFromHand(P, ids) {
    const out = [];
    for (const id of ids) { const c = P.hand.find(x => x.id === id); if (!c || out.includes(c)) return null; out.push(c); }
    P.hand = P.hand.filter(c => !out.includes(c));
    return out;
  }
  // Every heal goes through here (hearts and Jokers, Potion, healing attacks, Regrow), and any heal at all cures an infection.
  function heal(st, c, amt) {
    const before = c.dmg; c.dmg = Math.max(0, c.dmg - amt);
    if (st.tally && c.owner != null && before > c.dmg) st.tally[c.owner].hl = (st.tally[c.owner].hl || 0) + before - c.dmg; // Field Medic badge
    if (c.status.infect) { delete c.status.infect; delete c.status.pest; log(st, `${shortName(c)}'s infection is cured.`); }
    return before - c.dmg;
  }

  // Takes a playing card from the opponent's hand, never an Activity card (Thieves' Glove, Goblin's Pickpocket).
  // It works like a real table: the opponent fans their hand face down in a fresh shuffled order and the thief
  // taps one. `slot` is the position tapped; with none (the computer, an old client) it is a random position.
  // Either way the shuffle makes it a fair random pick. Returns null if their hand is empty, else
  // { card: its name, full }. `full`: the taker's hand was full, so it is discarded.
  // The card is named out loud: the thief now holds it and the victim knows what is missing.
  function stealRandom(st, p, rng, slot) {
    const P = st.players[p], O = st.players[1 - p];
    if (!O.hand.length) return null;
    const fan = shuffle(O.hand.slice(), rng);
    const i = Number.isInteger(slot) && slot >= 0 && slot < fan.length ? slot : Math.floor(rng() * fan.length);
    const c = fan[i];
    O.hand = O.hand.filter(x => x !== c);
    st.pk = { by: p, n: fan.length, slot: i, card: c }; // shown to both players as the fan with that card turned over
    if (P.hand.length < HAND_LIMIT) { P.hand.push(c); return { card: cardLabel(c), full: false }; }
    st.discard.push(c); return { card: cardLabel(c), full: true };
  }
  // Ghost's Apparition: coin flip, heads and the attack does no damage at all.
  // Rock Solid (Volcano, `armor` in data.js): every attack that hits it does that much less.
  // Sanctuary (Hunchback, `benchArmor`): while he is on the Bench, every attack that hits a Player on that Bench does that much less.
  function benchArmor(st, target) {
    const P = target && st.players[target.owner];
    return P && P.bench.includes(target.iid) ? benchSum(P, 'benchArmor') : 0;
  }
  function armored(st, target, dmg, by) {
    const eg = by && dmg > 0 ? edgeOver(target, by) : null; // Quantum Encryption, Under the Hood: takes less from that Player
    if (eg) { log(st, `${AN(st, target, 'Edge')} blocks ${Math.min(eg.less, dmg)}.`); dmg = Math.max(0, dmg - eg.less); }
    if (dmg > 0 && target && lastOne(st.players[target.owner], target)) { const n = def(target).lastStand.armor; log(st, `${AN(st, target, 'Last Stand')} blocks ${Math.min(n, dmg)}.`); dmg = Math.max(0, dmg - n); }
    const n = target && def(target).armor;
    if (n && dmg > 0) { log(st, `${AN(st, target, 'Rock Solid')} blocks ${Math.min(n, dmg)}.`); dmg = Math.max(0, dmg - n); }
    const b = dmg > 0 ? benchArmor(st, target) : 0;
    if (b) { log(st, `${AN(st, benchName(st.players[target.owner], 'benchArmor'), 'Sanctuary')} blocks ${Math.min(b, dmg)}.`); dmg = Math.max(0, dmg - b); }
    const bd = dmg > 0 && target ? bonded(st.players[target.owner], target) : null; // Command Ship, Destiny
    if (bd) { log(st, `${bd.name} blocks ${Math.min(bd.armor, dmg)}.`); dmg = Math.max(0, dmg - bd.armor); }
    return dmg;
  }
  // Thorns (Poison Oak): an attack that damaged it hurts the attacker back. Not for a teammate's friendly fire.
  function thorns(st, p, me, victim, rng) {
    const n = victim && victim.owner !== p && def(victim).thorns;
    if (!n || st.phase !== 'play' || st.players[p].ko.includes(me.iid)) return;
    if (st.tbl) { st.tbl.bounce.push({ n, why: AB(st, 'Thorns') }); return; }
    log(st, `${AN(st, victim, 'Thorns')}: ${shortName(me)} takes ${n}.`);
    const by = st.by; st.by = victim.iid; damage(st, p, me.iid, n, rng); st.by = by;
  }

  function ghostly(st, target, dmg, rng) {
    if (!abil(target, 'ghost') || dmg <= 0) return dmg;
    if (flip(st, rng, AN(st, target, 'Apparition'), target.owner)) { log(st, `${AN(st, target, 'Apparition')}: heads, the attack passes right through ${shortName(target)}.`); flipNote(st, `Heads: ${shortName(target)} takes no damage`); if (def(target).beamOut) st.beamOut = target.iid; return 0; }
    log(st, `${AN(st, target, 'Apparition')}: tails.`); flipNote(st, 'Tails: full damage'); return dmg;
  }

  // Street Rat's Dodge: any attack aimed at it flips a coin, and on heads the whole attack misses (damage and effects).
  const AIMED = ['extinction', 'possess', 'curse', 'sleep', 'infect', 'pestilence', 'poison', 'burn', 'noretreat', 'dazzle', 'plunder'];
  const aimed = atk => atk.dmg > 0 || atk.effect === 'triplesnap' || atk.effect === 'fate' || AIMED.includes(atk.effect);
  // Grendel's Dread: each opposing Player flips a coin the first time it attacks him, and on tails the whole attack fails.
  // `faced` on the attacker marks that it has had its first try, whichever way the coin fell. Once per opposing Player, for the whole game.
  function dreads(st, me, target, atk, rng) {
    if (!abil(target, 'grendel') || me.faced || !aimed(atk)) return false;
    me.faced = true;
    if (flip(st, rng, AN(st, target, 'Dread'), me.owner)) { log(st, `${AN(st, target, 'Dread')}: heads, ${shortName(me)} holds its nerve.`); flipNote(st, 'Heads: the attack goes ahead'); return false;  }
    log(st, `${AN(st, target, 'Dread')}: tails, ${shortName(me)} is too scared of ${shortName(target)} and the attack fails.`); flipNote(st, 'Tails: too scared, the attack fails'); return true;
  }
  function dodges(st, target, atk, rng) {
    if (!abil(target, 'street_rat')) return false;
    if (!aimed(atk)) return false;
    if (flip(st, rng, AN(st, target, 'Dodge'), target.owner)) { log(st, `${AN(st, target, 'Dodge')}: heads, ${shortName(target)} scurries clear and the attack misses.`); flipNote(st, 'Heads: the attack misses'); return true; }
    log(st, `${AN(st, target, 'Dodge')}: tails.`); flipNote(st, 'Tails: the attack lands'); return false;
  }

  function playActivity(st, p, a, rng) {
    const P = st.players[p], O = st.players[1 - p], T = st.t;
    const card = P.acts.find(x => x.id === a.actId);
    if (!card) return 'Activity card not in hand.';
    const k = card.k, nm = act(st, k).name, X = st.xmas && XS.activities[k];
    let xv = {}; // what a Christmas log line names
    const arena = P.arena && P.chars[P.arena];
    let msg = '', pestOf = null;
    switch (k) {
      case 'potion': {
        const t = P.chars[a.iid]; if (!t || P.ko.includes(a.iid)) return 'Choose one of your Players.';
        const cured = t.status.infect; delete t.status.infect; delete t.status.pest;
        xv = { a: shortName(t) }; msg = `fully heals ${shortName(t)} (+${heal(st, t, Infinity)})${cured ? ' and cures its infection' : ''}`; break;
      }
      case 'teleport': {
        if (!P.bench.includes(a.to) || !arena) return 'Choose a Bench Player.';
        if (T.retreated) return `You have already retreated this turn. A ${nm} counts as your retreat.`;
        if (sunk(P, a.to)) return `${shortName(P.chars[a.to])} was dragged under and can't come back to the Arena this turn.`;
        moveToBench(arena); P.bench = P.bench.filter(x => x !== a.to); P.bench.push(arena.iid); P.arena = a.to; T.retreated = true; T.sleepBlocked = false; T.blockWhy = '';
        pestOf = [P, arena]; xv = { a: shortName(arena), b: shortName(P.chars[a.to]) }; msg = `swaps in ${shortName(P.chars[a.to])}`; break;
      }
      case 'banish': {
        if (!O.bench.includes(a.iid) || !O.arena) return 'Choose an opposing Bench Player.';
        if (!pullable(O, a.iid)) return `${shortName(O.chars[a.iid])} can't be caught. Choose another Bench Player.`;
        const old = O.chars[O.arena]; moveToBench(old);
        O.bench = O.bench.filter(x => x !== a.iid); O.bench.push(old.iid); O.arena = a.iid;
        pestOf = [O, old]; xv = { a: shortName(O.chars[a.iid]) }; msg = `drags ${shortName(O.chars[a.iid])} into the Arena`; break;
      }
      case 'chest': {
        if (P.hand.length >= HAND_LIMIT) return `Your hand is full (${HAND_LIMIT}).`;
        const n = draw(st, p, 2); xv = { n }; msg = `draws ${n} card${n === 1 ? '' : 's'}`; break;
      }
      case 'glove': {
        if (st.turnNo === 1) return `${nm} can't be played on the first turn of the game.`;
        const r = stealRandom(st, p, rng, a.slot);
        if (!r) return 'Your opponent has no playing cards in hand.';
        if (st.tally) st.tally[p].sf = (st.tally[p].sf || 0) + 1; // Sticky Fingers badge
        xv = { a: r.card, tail: r.full ? ' Their own hand was full, so it was discarded.' : '' };
        msg = r.full ? `steals ${r.card} from ${O.name}, but their own hand is full so it is discarded` : `steals ${r.card} from ${O.name}`; break;
      }
      case 'surge': T.extraAttach++; msg = 'can play one extra card this turn'; break;
      case 'dispel': {
        const t = O.chars[a.iid]; if (!t || O.ko.includes(a.iid)) return 'Choose an opposing Player.';
        const c = t.energy.find(x => x.id === a.cardId); if (!c) return 'Choose an attached card on that Player.';
        t.energy = t.energy.filter(x => x !== c); st.discard.push(c);
        xv = { a: cardLabel(c) }; msg = `discards ${cardLabel(c)} from ${shortName(t)}`; break;
      }
      case 'rage': T.rage += 20; if (T.rage >= 40 && st.tally) st.tally[p].df = true; msg = 'powers up: +20 damage this turn'; break; // (df: Double Fisting badge, two in one turn)
      case 'crystal': {
        if (P.hand.length >= HAND_LIMIT) return `Your hand is full (${HAND_LIMIT}).`;
        const cards = [];
        for (let i = 0; i < 3; i++) {
          if (!st.deck.length && st.discard.length) { deckOut(st); st.deck = shuffle(st.discard, rng); st.discard = []; }
          if (st.deck.length) cards.push(st.deck.pop());
        }
        if (!cards.length) return 'The draw pile is empty.';
        st.pending.push({ type: 'crystal', player: p, cards });
        msg = st.space ? `looks through the ${nm}` : `gazes into the ${nm}`; break;
      }
      case 'soullink': {
        const to = P.chars[a.to]; if (!to || P.ko.includes(a.to)) return 'Choose one of your Players.';
        const ids = a.cardIds || []; if (!ids.length) return 'Choose cards to move.';
        for (const id of ids) {
          const from = Object.values(P.chars).find(c => !P.ko.includes(c.iid) && c.energy.some(e => e.id === id));
          if (!from) return 'Card not found.';
        }
        for (const id of ids) {
          const from = Object.values(P.chars).find(c => c.energy.some(e => e.id === id));
          const e = from.energy.find(x => x.id === id); from.energy = from.energy.filter(x => x !== e); to.energy.push(e);
        }
        xv = { n: ids.length, a: shortName(to) }; msg = `moves ${ids.length} card${ids.length === 1 ? "" : "s"} to ${shortName(to)}`; break;
      }
      case 'mirror': {
        if (!arena) return 'No Arena Player.';
        arena.status.mirror = true; // free: no card from the hand
        xv = { a: shortName(arena) }; msg = `${st.space ? 'hides' : 'shields'} ${shortName(arena)} until next turn`; break;
      }
      case 'phoenix': {
        if (!P.ko.includes(a.iid)) return 'Choose a knocked-out Player.';
        const ids = a.cardIds || []; const cs = ids.map(id => P.hand.find(x => x.id === id));
        if (ids.length !== 2 || cs.some(c => !c || !isHeart(c)) || ids[0] === ids[1]) return 'Discard 2 hearts.';
        takeFromHand(P, ids); st.discard.push(...cs);
        const c = P.chars[a.iid]; c.dmg = def(c).hp - 30; c.status = {}; c.phoenix = true; // the feather status icon (Dec 13)
        P.ko = P.ko.filter(x => x !== a.iid); P.bench.push(a.iid);
        xv = { a: shortName(c) }; msg = `revives ${shortName(c)} to the Bench with 30 HP`; break;
      }
      case 'map': {
        // search both piles: any 1 playing card (if there is room in hand) and any 1 Activity card
        if (!st.deck.length && st.discard.length) { deckOut(st); st.deck = shuffle(st.discard, rng); st.discard = []; }
        if (!st.actDeck.length && st.actDiscard.length) { st.actDeck = shuffle(st.actDiscard, rng); st.actDiscard = []; }
        const room = P.hand.length < HAND_LIMIT;
        const order = 'DCSHJ';
        const cards = room ? [...st.deck].sort((x, y) => order.indexOf(x.s) - order.indexOf(y.s) || cardValue(y) - cardValue(x)) : [];
        const acts = ACTIVITIES.map(x => x.id).filter(id => st.actDeck.some(x => x.k === id));
        if (!cards.length && !acts.length) return room ? 'Both piles are empty.' : `Your hand is full (${HAND_LIMIT}) and the Activity pile is empty.`;
        st.pending.push({ type: 'map', player: p, cards, acts });
        msg = 'searches the piles'; break;
      }
      case 'grave': {
        if (P.hand.length >= HAND_LIMIT) return `Your hand is full (${HAND_LIMIT}).`;
        const c = st.discard.find(x => x.id === a.cardId); if (!c) return 'Choose a card from the discard pile.';
        st.discard = st.discard.filter(x => x !== c); P.hand.push(c);
        xv = { a: cardLabel(c) }; msg = `takes ${cardLabel(c)} from the discard pile`; break;
      }
      case 'trap': {
        if (!arena) return 'No Arena Player.';
        if (arena.status.trap) return `${shortName(arena)} is already trapped.`;
        arena.status.trap = true;
        // hidden: only the owner is told, and the card stays face down until the trap springs or expires
        P.acts = P.acts.filter(x => x !== card); (P.traps = P.traps || []).push(card); T.actUsed = true;
        const line = `${P.name} plays ${nm}: ${st.xmas && XS.activities.trap ? 'ices the steps under' : 'rigs'} ${shortName(arena)}, hidden from ${O.name}. An attacker takes 30 next turn.`;
        log(st, line, p);
        setEvent(st, { type: 'activity', by: p, only: p, icon: act(st, k).icon, lines: [line] });
        return null;
      }
      case 'loaded': P.loaded = 2; msg = 'every coin flip goes their way this turn and next'; break;
      default: return 'Unknown Activity card.';
    }
    P.acts = P.acts.filter(x => x !== card); st.actDiscard.push(card); T.actUsed = true;
    // the Christmas deck tells it its own way ("Ruston threw Henry's 7♦ in the fire.")
    const said = X ? xline(X.log, P, O, xv) + (xv.tail || '') : `${P.name} plays ${nm}: ${msg}.`;
    log(st, said);
    if (pestOf) { pestSpread(st, pestOf[0], pestOf[1]); noWayOut(st, pestOf[1], rng); }
    setEvent(st, { type: 'activity', by: p, icon: act(st, k).icon, lines: X ? [nm + ': ' + said] : [said] });
    return null;
  }

  // What an attack does to its own side once the damage is done: heals, guards, recoil, costs.
  function selfEffects(st, p, me, atk, a, payIds, heartSafe, rng) {
    const P = st.players[p], O = st.players[1 - p], myDef = def(me);
    const mine = [P.arena, ...P.bench].filter(Boolean).map(i => P.chars[i]);
    if (atk.effect === 'rally') for (const c of P.bench.map(i => P.chars[i])) { const h = heal(st, c, 20); if (h) log(st, `${shortName(c)} heals ${h}.`); }
    if (atk.effect === 'feast') for (const c of mine) { const h = heal(st, c, 30); if (h) log(st, `${shortName(c)} heals ${h}.`); }
    if (atk.healAll) { const n = atk.healAll + (atk.healAllPerHeart || 0) * me.energy.filter(isHeart).length; for (const c of mine) { const h = heal(st, c, n); if (h) log(st, `${shortName(c)} heals ${h}.`); } }
    if (atk.effect === 'rewind' && st.phase === 'play') { const list = rewinds(st, p), x = list.find(y => y.c.iid === a.healIid) || list[0]; if (x) { const n = heal(st, x.c, x.n * healMult(me, atk)); log(st, `${atk.name}: ${shortName(x.c)} heals ${n}${healMult(me, atk) > 1 ? ' (double, for a run of 3)' : ''}.`); if (n >= 50) spark(st, p, 'deja_vu'); } }
    if (atk.effect === 'train') { me.status.train = 1; times(st, p, 'train'); log(st, `${shortName(me)} trains: his attack next turn does 10 more.`); }
    if (atk.effect === 'mend' && mine.length) { const c = mine.reduce((b, x) => x.dmg > b.dmg ? x : b); const hearts = atk.mendPerHeart ? me.energy.filter(isHeart).length : 0; if (hearts) log(st, `+${atk.mendPerHeart * hearts} healing for ${hearts} heart card${hearts > 1 ? 's' : ''}.`); const x2 = healMult(me, atk); if (x2 > 1) log(st, `${atk.name}: a ${atk.healDouble === 'run' ? 'run of 3' : 'pair'}, so it heals double.`); const h = heal(st, c, ((atk.mend || 30) + (atk.mendPerHeart || 0) * hearts) * x2); log(st, `${shortName(c)} heals ${h}.`); if (atk.guard) { me.status.shell = atk.guard; log(st, `${shortName(me)} is guarded: it takes ${atk.guard} less from attacks on ${O.name}'s next turn.`); } }
    if (atk.selfHeal && !P.ko.includes(me.iid)) { const h = heal(st, me, atk.selfHeal); if (h) log(st, `${atk.name} heals ${shortName(me)} ${h}.`); } // White Light
    if ((atk.effect === 'overclock' || atk.healPick) && mine.length) { // Overclock and Monkey Wrench: one of your Players you choose (the computer's pick when none is named)
      const pick = mine.find(c => c.iid === a.ally && !P.ko.includes(c.iid)) || (atk.healPick ? mine.reduce((b, x) => x.dmg > b.dmg ? x : b) : me);
      if (atk.effect === 'overclock') { pick.status.overclock = atk.boostAlly || 30; log(st, `${atk.name}: ${shortName(pick)}'s next attack does ${pick.status.overclock} more.`); }
      if (atk.healPick && !P.ko.includes(pick.iid)) { const x2 = healMult(me, atk), h = heal(st, pick, atk.healPick * x2); log(st, `${atk.name}: ${shortName(pick)} heals ${h}${x2 > 1 ? ' (double, for a pair)' : ''}.`); }
    }
    if (atk.effect === 'shellup') { me.status.shell = atk.shell || 30; log(st, `${shortName(me)} ${spacey(myDef) ? 'braces' : 'shells up'}: it takes ${atk.shell || 30} less from attacks on ${O.name}'s next turn.`); }
    if (atk.effect === 'discard5') {
      const sorted = [...me.energy].sort((x, y) => cardValue(x) - cardValue(y));
      let sum = 0; const gone = [];
      for (const c of sorted) { if (sum >= (atk.discard || 5)) break; gone.push(c); sum += cardValue(c); }
      me.energy = me.energy.filter(c => !gone.includes(c)); st.discard.push(...gone);
      log(st, `${shortName(me)} discards ${gone.map(cardLabel).join(', ')}.`);
    }
    if (st.phase === 'play' && atk.ownBench) { // friendly fire: hits the attacker's own Bench
      for (const iid of [...P.bench]) { if (st.phase !== 'play') break; if (iid === me.iid || hidden(P, P.chars[iid])) continue; const d = armored(st, P.chars[iid], atk.ownBench); log(st, d > 0 ? `${shortName(P.chars[iid])} takes ${d}.` : `${shortName(P.chars[iid])} takes no damage.`); damage(st, p, iid, d, rng); }
    }
    if (st.phase === 'play' && atk.ownBenchPick && a.hurt && P.bench.includes(a.hurt)) { // Tyranny: the attacker picks which of their own Bench Players pays
      const d = armored(st, P.chars[a.hurt], atk.ownBenchPick); log(st, d > 0 ? `${shortName(P.chars[a.hurt])} takes ${d}.` : `${shortName(P.chars[a.hurt])} takes no damage.`); damage(st, p, a.hurt, d, rng);
    }
    if (atk.rest && !P.ko.includes(me.iid)) { me.status.rest = { a: atk.name, n: 1 }; log(st, `${shortName(me)} can't use ${atk.name} on its next turn.`); }
    if ((atk.effect === 'recharge' || atk.recharge) && !P.ko.includes(me.iid)) { me.status.tired = 1; log(st, `${shortName(me)} is winded and can't attack on its next turn.`); }
    if (st.phase === 'play' && atk.effect === 'smokebomb' && a.swapTo && P.arena === me.iid && P.bench.includes(a.swapTo)) {
      moveToBench(me); P.bench = P.bench.filter(x => x !== a.swapTo); P.bench.push(me.iid); P.arena = a.swapTo;
      log(st, `${shortName(me)} ${atk.swapSay || 'vanishes in the smoke'}; ${shortName(P.chars[a.swapTo])} enters the Arena.`); pestSpread(st, P, me); noWayOut(st, me, rng);
    }
    if (st.phase === 'play' && atk.selfPerHeart && !P.ko.includes(me.iid)) {
      const n = atk.selfPerHeart * me.energy.filter(isHeart).length;
      if (n) { log(st, `${shortName(me)} takes ${n} recoil.`); damage(st, p, me.iid, n, rng); }
    }
    if (payIds.length && !P.ko.includes(me.iid)) {
      const gone = me.energy.filter(c => payIds.includes(c.id));
      me.energy = me.energy.filter(c => !gone.includes(c)); st.discard.push(...gone);
      if (gone.length) log(st, `${shortName(me)} discards ${gone.map(cardLabel).join(', ')}.`);
    }
    if (heartSafe && atk.selfDmg && st.phase === 'play') log(st, `${atk.name}: a flush of hearts, so ${shortName(me)} takes no damage.`);
    else if (st.phase === 'play' && !P.ko.includes(me.iid) && (atk.effect === 'self20' || atk.effect === 'self30' || atk.selfDmg)) {
      const n = atk.selfDmg || (atk.effect === 'self20' ? 20 : 30);
      log(st, `${shortName(me)} takes ${n} recoil.`); damage(st, p, me.iid, n, rng);
      if (st.tally && st.phase === 'over' && st.winner === 1 - p && me.cid === 'village_idiot') st.tally[p].dar = true; // Darwin Award badge: Faceplant ended his own team's game
    }
  }

  function attack(st, p, a, rng) {
    const P = st.players[p], O = st.players[1 - p], T = st.t;
    const me = P.arena && P.chars[P.arena];
    if (!me) return 'No Arena Player.';
    if (st.turnNo === 1) return "The first player can't attack on turn 1.";
    if (T.sleepBlocked) return `${shortName(me)} is ${T.blockWhy || 'asleep'} and can't attack this turn.`;
    const myDef = def(me);
    const own = myDef.attacks[a.idx];
    if (!own) return 'Choose an attack.';
    if (attackOff(me, a.idx)) return `${own.name} is switched off by Possession until ${shortName(me)} leaves the Arena.`;
    if (!canPay(me, own)) return 'Not enough pips for that attack.';
    let foe = O.arena && O.chars[O.arena];
    if (!foe) return 'No opposing Arena Player.';
    let atk = own;
    if (own.effect === 'mimic') {
      const copy = st.tbl ? st.tbl.copy : def(foe).attacks[a.mimicIdx];
      if (!copy || copy.effect === 'mimic') return 'Choose an attack to copy.';
      atk = copy;
    }
    if (resting(me, atk)) return `${atk.name} can't be used two turns in a row. ${shortName(me)} can use it again next turn.`;
    if (spent(me, atk)) return `${atk.name} can only be used once per game.`;
    if (atk.effect === 'possess') { // refused up front, so a wasted Possession never spends the turn
      if (foe.wasPossessed) return `${shortName(foe)} has already been possessed once.`;
      if (!def(foe).attacks[a.possessIdx]) return 'Choose which attack to switch off.';
    }
    const koWas = [P.ko.length, O.ko.length]; // for the Martyr and Scorched Earth badges
    // resolve main target
    let target = foe;
    if (atk.target === 'any' && a.target) {
      const t = O.chars[a.target];
      if (!t || O.ko.includes(a.target)) return 'Choose an opposing Player.';
      if (hidden(O, t)) return `${shortName(t)} can't be hit while it is on the Bench.`;
      target = t;
    } else if (a.target && O.bench.includes(a.target) && O.chars[a.target].marked === me.iid) { // a Player this one has marked (Tracking Dart)
      if (hidden(O, O.chars[a.target])) return `${shortName(O.chars[a.target])} can't be hit while it is on the Bench.`;
      target = O.chars[a.target];
    }
    let second = null;
    if (atk.effect === 'twinbite') {
      if (O.bench.some(i => !hidden(O, O.chars[i]))) {
        second = O.chars[a.target2];
        if (!second || !O.bench.includes(a.target2)) return 'Choose a second opposing Player.';
        if (hidden(O, second)) return `${shortName(second)} can't be hit while it is on the Bench.`;
      }
    }

    if (atk.effect === 'lure' && a.pull && !O.bench.includes(a.pull)) return 'Choose an opposing Bench Player.';
    if (atk.effect === 'lure' && a.pull && !pullable(O, a.pull)) return `${shortName(O.chars[a.pull])} can't be caught. Choose another Bench Player, or none.`;
    if (atk.effect === 'smokebomb' && a.swapTo && !P.bench.includes(a.swapTo)) return 'Choose one of your Bench Players.';
    if (atk.effect === 'smokebomb' && a.swapTo && sunk(P, a.swapTo)) return `${shortName(P.chars[a.swapTo])} was dragged under and can't come back to the Arena this turn.`;
    // Night Raid: the attacker picks which energy card to steal from the opposing Bench (the best one when none is named)
    const raidFrom = id => O.bench.map(iid => O.chars[iid]).find(c => c && c.energy.some(x => x.id === id));
    if (atk.effect === 'nightraid' && a.stealId && !raidFrom(a.stealId)) return "Choose an attached card on one of the opponent's Bench Players.";
    if (atk.effect === 'rewind' && a.healIid && !rewinds(st, p).some(x => x.c.iid === a.healIid)) return 'Choose one of your Players that was hurt on the last turn.';
    if ((atk.effect === 'overclock' || atk.healPick) && a.ally && ![P.arena, ...P.bench].includes(a.ally)) return 'Choose one of your Players.';
    if (atk.ownBenchPick && P.bench.length && !P.bench.includes(a.hurt)) return `Choose one of your Bench Players to take ${atk.ownBenchPick}.`;
    // discard cost: whole cards, chosen by the player (or the cheapest ones when none are named)
    let payIds = [];
    // optional boost (Backstab): only when asked for, the target is already damaged and a card is there to pay with
    const boostAtk = atk.boostDiscard ? { discard: atk.boostDiscard } : null;
    const boosted = !!(boostAtk && a.boost && target.dmg > 0 && payCount(me, boostAtk) === atk.boostDiscard);
    if (boostAtk && a.boost && !boosted) return target.dmg > 0 ? 'Not enough cards attached for the extra damage.' : 'The extra damage only works on a damaged target.';
    if (boosted) {
      payIds = a.payIds ? a.payIds : autoPay(me, boostAtk);
      if (!payOk(me, boostAtk, payIds)) return `Choose ${atk.boostDiscard} attached card${atk.boostDiscard === 1 ? '' : 's'} to discard.`;
    }
    // Hammer Punch: discard as many attached cards as you choose, `perDiscard` more damage for each (`extra` is how many)
    const least = leastDiscard(me, atk), extra = atk.perDiscard ? (a.extra == null ? least : a.extra | 0) : 0;
    if (atk.perDiscard && (extra < least || extra > me.energy.length)) return `${atk.name}: you can discard ${least} to ${me.energy.length} attached cards.`;
    if (extra) {
      const x = { discard: extra };
      payIds = a.payIds ? a.payIds : autoPay(me, x);
      if (!payOk(me, x, payIds)) return `Choose ${extra} attached card${extra === 1 ? '' : 's'} to discard.`;
    }
    if (atk.discard) {
      payIds = a.payIds ? a.payIds : autoPay(me, atk);
      if (!payOk(me, atk, payIds)) { const n = payCount(me, atk); return `Choose ${n} ${atk.discardClass ? 'class ' : ''}attached card${n === 1 ? '' : 's'} to discard.`; }
    }

    if (uncharged(me, atk)) { // a charge-up attack: this use only charges it. No damage, nothing aimed, nothing paid, and the turn ends.
      st.cap = []; st.hits = [];
      log(st, `${shortName(me)} takes a deep breath: ${atk.name} is charged and ready for a later turn.`);
      me.status.charge = atk.name;
      setEvent(st, { type: 'attack', by: p, src: me.iid, icon: myDef.icon, lines: st.cap, hits: st.hits });
      st.cap = null; st.hits = null;
      endTurn(st, rng);
      return null;
    }
    if (st.tbl) { st.tbl.atk = atk.name; st.tbl.at = 0; }
    st.cap = []; st.hits = []; st.revivedNow = null;
    const koSeen = O.ko.slice(); // for Last Laugh
    if (st.tally && (atk.base || atk.name) === 'Vanity Flex') st.tally[p].flex = (st.tally[p].flex || 0) + 1; // Peacock badge
    log(st, `${shortName(me)} uses ${own.effect === 'mimic' ? `${own.name} → ${atk.name}` : atk.name}!`);
    if (atk.effect === 'lure' && a.pull) {
      moveToBench(foe);
      O.bench = O.bench.filter(x => x !== a.pull); O.bench.push(foe.iid); O.arena = a.pull;
      const lured = foe;
      foe = O.chars[a.pull]; target = foe; delete foe.hid;
      log(st, `${shortName(foe)} is lured into the Arena.`); pestSpread(st, O, lured); noWayOut(st, lured, rng);
      st.pulled = foe.iid;
    }

    const dodged = dreads(st, me, target, atk, rng) || dodges(st, target, atk, rng); // either way the whole attack misses
    if (dodged) {
      // Nothing about the attack happens: no damage, no effect on either side, nothing stolen, drawn or discarded, no recoil,
      // no cost paid, no rest, and a Booby Trap on the target stays set. It still counts as the turn's attack (and as a
      // cursed Player's next attack), so the turn ends.
      delete me.status.curse; delete me.status.rally; delete me.status.overclock; if (myDef.quickDraw) me.fired = true;
      if (atk.charge) delete me.status.charge; // the charge is spent on the miss
      setEvent(st, { type: 'attack', by: p, src: me.iid, icon: myDef.icon, lines: st.cap, hits: st.hits });
      st.cap = null; st.hits = null;
      if (st.tbl) st.tbl.missed = true;
      if (st.phase === 'play') endTurn(st, rng);
      return null;
    }
    if (atk.charge) delete me.status.charge;
    // pre-damage effects
    if (atk.effect === 'plunder' && foe.energy.length && !dodged) {
      const best = foe.energy.reduce((b, c) => cardValue(c) > cardValue(b) ? c : b);
      foe.energy = foe.energy.filter(x => x !== best); if (st.tbl) st.tbl.loot.push(best); else me.energy.push(best); if (st.tally) st.tally[p].sf = (st.tally[p].sf || 0) + 1;
      if (!st.tbl) log(st, `It steals ${cardLabel(best)} from ${shortName(foe)}.`);
    }
    if (atk.effect === 'pickpocket' && st.tbl) { if (O.hand.length) { const c = O.hand.splice(Math.floor(rng() * O.hand.length), 1)[0]; st.tbl.loot.push(c); } }
    else if (atk.effect === 'pickpocket') {
      const r = stealRandom(st, p, rng, a.slot);
      if (r) { if (st.tally) st.tally[p].sf = (st.tally[p].sf || 0) + 1; log(st, r.full ? `It steals ${r.card} from ${O.name}, but ${P.name}'s hand is full so it is discarded.` : `It steals ${r.card} from ${O.name}.`); }
    }
    if (atk.effect === 'tarot' && !st.tbl) { if (draw(st, p, 1)) log(st, `${P.name} draws a card.`); }
    if (atk.peek) { // Peek, Read the Table: the attacker's owner sees the other hand (viewFor keeps it from the other player)
      st.peekN = (st.peekN || 0) + 1; st.peek = { id: st.peekN, by: p, name: atk.name, cards: O.hand.map(c => Object.assign({}, c)) };
      log(st, `${P.name} looks at ${O.name}'s hand.`);
    }
    if (atk.effect === 'stealxmas') { // one energy card from every opposing Player, Arena and Bench
      const plan = stealPlan(st, p, me);
      for (const x of plan) { x.from.energy = x.from.energy.filter(c => c !== x.card); me.energy.push(x.card); if (st.tally) st.tally[p].sf = (st.tally[p].sf || 0) + 1; log(st, `It steals ${cardLabel(x.card)} from ${shortName(x.from)}.`); }
      if (!plan.length) log(st, 'There is nothing to steal.');
    }
    if (atk.once) (me.spent || (me.spent = [])).push(atk.name);
    if (atk.effect === 'nightraid') {
      // steals one energy card from an opposing Bench Player onto the attacker: the chosen card, or the most valuable one when none was named
      let from = a.stealId && raidFrom(a.stealId), c = from && from.energy.find(x => x.id === a.stealId);
      if (!c) for (const iid of O.bench) for (const x of O.chars[iid].energy) if (!c || cardValue(x) > cardValue(c)) { c = x; from = O.chars[iid]; }
      if (c) {
        from.energy = from.energy.filter(x => x !== c); if (st.tbl) st.tbl.loot.push(c); else me.energy.push(c); if (st.tally) st.tally[p].sf = (st.tally[p].sf || 0) + 1;
        if (!st.tbl) log(st, `It steals ${cardLabel(c)} from ${shortName(from)} on the Bench.`);
      }
    }

    // main damage
    st.by = me.iid; st.atk = atk.base || atk.name; // knockouts from here on are this attacker's, with this attack (see knockOut)
    const heartSafe = !!atk.heartFlushSafe && heartFlush(me); // Crimson Blade: read before any card is discarded
    const wipe = atk.effect === 'extinction'; // knocks the target out, whatever its HP: nothing adds to it, and only a full block stops it
    let base = wipe ? def(target).hp - target.dmg : atk.dmg;
    if (dodged) base = 0;
    if (sureCoins(me, atk)) { base = snapMax(atk); log(st, `${atk.name}: three of a kind, so every coin is heads → ${base} damage.`); }
    else if (atk.effect === 'triplesnap' && !dodged) {
      let heads = 0; const flips = [];
      for (let i = 0; i < (atk.coins || 3); i++) { const h = flip(st, rng, atk.name, p); flips.push(h ? 'H' : 'T'); if (h) heads++; }
      base = (atk.plus || 0) + (atk.per || 30) * heads; log(st, `Flips: ${flips.join(' ')} → ${base} damage.`); flipNote(st, `${heads} heads: ${base} damage`);
    }
    if (atk.effect === 'fate' && !dodged) {
      let heads = 0; const flips = [];
      for (let i = 0; i < 2; i++) { const h = flip(st, rng, atk.name, p); flips.push(h ? 'H' : 'T'); if (h) heads++; }
      base = 40 * heads; log(st, `Flips: ${flips.join(' ')} → ${base} damage.`); flipNote(st, `${heads} heads: ${base} damage`);
    }
    if (atk.flipBonus && !dodged) { // Ambush: one coin, heads adds to the damage
      if (flip(st, rng, atk.name, p)) { base += atk.flipBonus; log(st, `${atk.name} flips heads: +${atk.flipBonus}.`); flipNote(st, `Heads: ${atk.flipBonus} more damage`); }
      else { log(st, `${atk.name} flips tails: no extra damage.`); flipNote(st, 'Tails: no extra damage'); }
    }
    if (atk.perOwnEnergy && me.energy.length && !dodged) { // Hammer Punch: grows with his own energy cards, up to maxDmg
      const n = Math.min(atk.perOwnEnergy * me.energy.length, Math.max(0, (atk.maxDmg || Infinity) - base));
      if (n) { base += n; log(st, `${atk.name}: +${n} for ${me.energy.length} attached card${me.energy.length > 1 ? 's' : ''} on ${shortName(me)}.`); }
    }
    if (atk.perFoeEnergy && target.energy.length && !dodged) { const n = atk.perFoeEnergy * target.energy.length; base += n; log(st, `${atk.name}: +${n} for ${target.energy.length} attached card${target.energy.length > 1 ? 's' : ''} on ${shortName(target)}.`); }
    if (atk.pairBonus && !dodged) { const n = pairBonus(me, atk); if (n) { base += n; log(st, `${atk.name}: +${n} for ${n === atk.pairBonus[1] ? 'three of a kind' : 'a pair'} attached.`); } }
    if (atk.effect === 'warpath' && P.ko.length && !dodged) { base += 10 * P.ko.length; log(st, `${atk.name}: +${10 * P.ko.length} for knocked-out allies.`); }
    if (boosted && !dodged) { base += atk.boost; log(st, `${atk.name}: +${atk.boost} on a wounded target.`); }
    if (extra && !dodged) { base += atk.perDiscard * extra; log(st, `${atk.name}: +${atk.perDiscard * extra} for ${extra} card${extra === 1 ? '' : 's'} discarded.`); }
    for (const x of handBonus(P, me, atk, target, O.hand)) { base += x.n; log(st, `${atk.name}: +${x.n} for ${x.why}.`); }
    if (base > 0 && !wipe) for (const why of doubles(me, atk)) { base *= 2; log(st, `${atk.name}: ${why}, double damage!`); }
    // Booby Trap springs on any hostile attack aimed at the trapped Arena Player, even if it is blocked or knocks it out
    const raged = T.rage > 0 && !dodged && !wipe; // Rage Draught adds its damage even to an attack that does none (Possession)
    const hostile = wipe || atk.dmg > 0 || atk.effect === 'triplesnap' || atk.effect === 'fate' || raged;
    const trapped = hostile && target.status.trap && O.arena === target.iid;
    if (trapped) { delete target.status.trap; springTrap(st, O); }
    let dmg = base;
    if (wipe) {
      if (target.status.mirror && O.arena === target.iid) { dmg = 0; log(st, `${act(st, 'mirror').name} blocks all damage!`); }
      dmg = ghostly(st, target, dmg, rng);
    } else if (base > 0 || raged) {
      dmg += T.rage;
      if (base > 0) {
      if (myDef.lastNerve && myDef.hp - me.dmg <= myDef.nerveAt) { dmg += myDef.lastNerve; log(st, `Last Nerve: +${myDef.lastNerve}.`); }
      const lit = benchBoost(P, me);
      if (lit) { dmg += lit; log(st, `${boostName(P)}: +${lit}.`); }
      for (const x of powerBonus(P, me, T)) { dmg += x.n; log(st, `${x.why}: +${x.n}.`); }
      if (atk.perHeart) { const h = me.energy.filter(isHeart).length; if (h) { dmg += atk.perHeart * h; log(st, `+${atk.perHeart * h} for ${h} heart card${h > 1 ? 's' : ''}.`); } }
      if (myDef.feud && target.cid === myDef.feud.vs) { dmg += myDef.feud.n; log(st, `${AN(st, me, 'Blood Feud')}: +${myDef.feud.n}.`); }
      const eg = edgeOver(me, target); if (eg) { dmg += eg.more; log(st, `${AN(st, me, 'Edge')}: +${eg.more}.`); }
      if (target === foe && CLASSES[myDef.cls].beats === def(target).cls) { dmg += CLASS_BONUS; log(st, `Super effective: +${CLASS_BONUS} (${clsName(myDef)} beats ${clsName(def(target))}).`); }
      if (lastOne(P, me)) { dmg += myDef.lastStand.more; log(st, `${AN(st, me, 'Last Stand')}: +${myDef.lastStand.more}.`); }
      }
      if (me.status.curse) { dmg = Math.max(0, dmg - 20); log(st, 'Cursed: -20.'); }
      if (target.status.mirror && O.arena === target.iid) { dmg = 0; log(st, `${act(st, 'mirror').name} blocks all damage!`); }
      if (target.status.shell) { dmg = Math.max(0, dmg - target.status.shell); log(st, `${shellName(target)} blocks ${target.status.shell}.`); }
      dmg = armored(st, target, dmg, me);
      dmg = ghostly(st, target, dmg, rng);
    }
    dmg = share(st, dmg);
    delete me.status.curse; delete me.status.rally; delete me.status.overclock; if (myDef.quickDraw) me.fired = true;
    if (st.space && dmg > 0) {
      if (atk.sflushDouble && handOf(me).sflush) spark(st, p, 'high_roller');
      if ((atk.base || atk.name) === 'Death Sentence' && dmg >= 80) spark(st, p, 'helmets');
      if ((atk.base || atk.name) === 'Choke Hold' && dmg >= 90) spark(st, p, 'work_day');
    }
    let ko = false;
    const hpLeft = def(target).hp - target.dmg, untouched = target.dmg === 0;
    if (dmg > 0) { log(st, `${shortName(target)} takes ${dmg}.`); ko = damage(st, 1 - p, target.iid, dmg, rng); }
    else if (base > 0 || raged) log(st, `${shortName(target)} takes no damage.`);
    if (ko && atk.koHeal && !P.ko.includes(me.iid)) { const h = heal(st, me, atk.koHeal); if (h) log(st, `${atk.name}: ${shortName(me)} heals ${h}.`); } // Swallow Whole
    if (dmg > 0 && atk.drain && !P.ko.includes(me.iid)) { const h = heal(st, me, atk.drain); if (h) log(st, `${atk.name} drains ${h} back to ${shortName(me)}.`); }
    if (dmg > 0) thorns(st, p, me, target, rng);
    if (dmg > 0 && !ko && def(target).recon && !O.ko.includes(target.iid)) target.status.recon = def(target).recon; // Reconstitute: heals at the start of its owner's next turn
    if (ko && st.space && handOf(me).trips) spark(st, p, 'read_em'); // Read 'Em and Weep: a knockout with three of a kind attached
    if (ko && st.tally && hpLeft === 10 && dmg >= 100) st.tally[p].ok = true; // Overkill badge: 100 or more into a Player with 10 HP left
    if (ko && st.tally && def(target).hp >= 100 && untouched && target === foe) st.tally[p].op = true; // One Punch badge: a 100+ HP Player from full health in one hit
    if (ko && st.tally && def(target).hp >= 100) {
      if ((atk.base || atk.name) === 'Tiny Punch') st.tally[p].tm = true; // Tiny But Mighty badge: Tiny Punch finishes a Player of 100 HP or more
      if (me.cid === 'village_idiot') st.tally[p].dg = true; // David and Goliath badge: Village Idiot finishes one
    }

    // status effects on target (if it survived)
    if (!ko && !dodged && st.phase === 'play' && st.revivedNow !== target.iid) { // a Player that just used Revival shrugs off the attack's effect
      const s = target.status;
      if (atk.effect === 'possess' && target === foe) {
        s.possessed = a.possessIdx + 1; target.wasPossessed = true;
        log(st, `${shortName(target)} is possessed: it can't use ${def(target).attacks[a.possessIdx].name} while it stays in the Arena.`);
      }
      if (atk.effect === 'curse') { s.curse = true; log(st, `${shortName(target)} is cursed.`); }
      const shrug = k => { if (!immune(target, k)) return false; log(st, `${AN(st, target, 'Immunity')}: ${shortName(target)} can't be ${IMMUNE_SAY[k]}.`); return true; };
      if (atk.effect === 'sleep' && !shrug('sleep')) { s.sleep = atk.frozen ? 'frozen' : true; log(st, atk.frozen ? `${shortName(target)} is frozen solid.` : `${shortName(target)} falls asleep.`); }
      if ((atk.effect === 'plague' || atk.effect === 'infect' || atk.effect === 'pestilence') && shrug('infect')) { }
      else if (atk.effect === 'plague' && atk.single) { if (s.infect !== 2) s.infect = true; s.pest = true; s.infectBy = me.iid; log(st, `${shortName(target)} is infected.`); } // Outbreak: a single infection
      else if (atk.effect === 'plague') { s.infect = 2; s.pest = true; s.infectBy = me.iid; log(st, `${shortName(target)} catches the plague.`); }
      else if (atk.effect === 'infect' || atk.effect === 'pestilence') { if (s.infect !== 2) { s.infect = true; s.infectBy = me.iid; } s.pest = true; log(st, `${shortName(target)} is infected.`); }
      if (atk.effect === 'poison' && !shrug('poison')) { s.poison = true; s.poisonBy = me.iid; log(st, `${shortName(target)} is poisoned.`); }
      if (atk.effect === 'burn' && !shrug('burn')) { s.burn = true; s.burnBy = me.iid; log(st, `${shortName(target)} is burned.`); }
      if (atk.effect === 'noretreat') { if (slippery(target)) log(st, `${def(target).ability.split(':')[0]}: ${shortName(target)} can still retreat.`); else { s.noRetreat = true; log(st, `${shortName(target)} can't retreat next turn.`); } }
      if (atk.effect === 'mark') { target.marked = me.iid; log(st, `${shortName(target)} is marked: ${shortName(me)} can attack it anywhere for the rest of the game.`); }
      if (target.energy.length && (atk.foeDiscard || (atk.pairDiscard && handOf(me).pair))) {
        const c = target.energy.reduce((b, x) => cardValue(x) > cardValue(b) ? x : b);
        target.energy = target.energy.filter(x => x !== c); st.discard.push(c); log(st, `${atk.name}: ${atk.foeDiscard ? '' : 'a pair, so '}${shortName(target)} loses ${cardLabel(c)}.`);
      }
      if (atk.foeDiscardLow && target.energy.length) { // Snip, on minted cards
        const c = target.energy.reduce((b, x) => cardValue(x) < cardValue(b) ? x : b);
        target.energy = target.energy.filter(x => x !== c); st.discard.push(c); log(st, `${atk.name}: ${shortName(target)} loses ${cardLabel(c)}.`);
      }
      if (atk.effect === 'undo' && target.energy.length) {
        if (times(st, p, 'undo') === 2) spark(st, p, 'ctrl_freak');
        const c = target.energy.pop();
        if (O.hand.length < HAND_LIMIT) { O.hand.push(c); log(st, `${cardLabel(c)} goes back to ${O.name}'s hand.`); }
        else { st.discard.push(c); log(st, `${cardLabel(c)} comes off, but ${O.name}'s hand is full so it is discarded.`); }
      }
      if (atk.effect === 'racket' && dmg > 0) {
        if (O.hand.length) { st.pending.push({ type: 'racket', player: 1 - p, n: 20, iid: target.iid, by: me.iid, atk: st.atk }); log(st, `${O.name} has to discard a card, or ${shortName(target)} takes 20 more.`); }
        else { log(st, `${O.name} has no card to pay with: ${shortName(target)} takes 20 more.`); ko = damage(st, 1 - p, target.iid, 20, rng); }
      }
      if (atk.effect === 'undertow' && target === foe && O.arena === target.iid) {
        if (!O.bench.length) log(st, `${shortName(target)} has no Bench to be dragged to.`);
        else {
          const others = O.bench.slice(); // who can step in: anyone already on the Bench
          moveToBench(target); target.status.sunk = true;
          O.arena = null; O.bench.push(target.iid);
          log(st, `${shortName(target)} is dragged under to the Bench and can't come back next turn.`); pestSpread(st, O, target);
          const free = others.filter(i => !O.chars[i].status.sunk), can = free.length ? free : others;
          if (can.length === 1) { O.bench = O.bench.filter(i => i !== can[0]); O.arena = can[0]; delete O.chars[can[0]].hid; log(st, `${shortName(O.chars[can[0]])} steps into the Arena.`); }
          else st.pending.push({ type: 'promote', player: 1 - p });
          noWayOut(st, target, rng); // after the Arena has someone coming, so a knockout here doesn't ask twice
        }
      }
      if (atk.effect === 'dazzle') {
        if (flip(st, rng, atk.name, p)) { s.dazzle = true; log(st, `Heads: ${shortName(target)} is confused and can't attack next turn.`); flipNote(st, `Heads: ${shortName(target)} can't attack next turn`); }
        else { log(st, `Tails: ${shortName(target)} ignores it.`); flipNote(st, 'Tails: no effect'); }
      }
    }
    if (st.phase === 'play' && second && O.chars[second.iid] && !O.ko.includes(second.iid)) {
      let d2 = atk.second || 30; if (second.status.shell) d2 = Math.max(0, d2 - second.status.shell);
      d2 = armored(st, second, d2);
      d2 = ghostly(st, second, d2, rng);
      if (d2 > 0 && dodges(st, second, { dmg: d2 }, rng)) d2 = 0;
      d2 = share(st, d2);
      if (d2 > 0) { log(st, `${shortName(second)} takes ${d2}.`); damage(st, 1 - p, second.iid, d2, rng); thorns(st, p, me, second, rng); }
      else log(st, `${shortName(second)} takes no damage.`);
    }
    if (st.phase === 'play' && (atk.effect === 'benchsplash' || atk.alsoSplash || wipe)) {
      const splash = atk.splash || 10;
      for (const iid of [...O.bench]) { if (st.phase !== 'play') break; if (hidden(O, O.chars[iid])) continue; const v = O.chars[iid], d = share(st, armored(st, v, splash)); log(st, d > 0 ? `${shortName(v)} takes ${d}.` : `${shortName(v)} takes no damage.`); damage(st, 1 - p, iid, d, rng); if (d > 0) thorns(st, p, me, v, rng); }
    }

    if (st.phase === 'play' && atk.effect === 'plague') { // The Plague: the Arena Player is infected above (if it survived); every opposing Bench Player is infected too
      for (const iid of O.bench) { const v = O.chars[iid]; if (hidden(O, v) || (iid === target.iid && dodged) || v.status.infect === 2 || (atk.single && v.status.infect) || immune(v, 'infect')) continue; v.status.infect = atk.single ? true : 2; v.status.pest = true; v.status.infectBy = me.iid; log(st, atk.single ? `${shortName(v)} is infected.` : `${shortName(v)} catches the plague.`); }
      // Patient Zero: nobody on the other team has been knocked out, and every one of them is now infected
      const up = [O.arena, ...O.bench].filter(Boolean);
      if (st.tally && !st.tally[1 - p].ko && up.length === Object.keys(O.chars).length && up.every(iid => O.chars[iid].status.infect)) { st.tally[p].pz = true; spark(st, p, 'lab_leak'); }
    }

    if (st.tbl) { // a poker table: what comes back at the attacker waits, and the table does the rest once
      for (const iid of O.ko) { const n = !koSeen.includes(iid) && def(O.chars[iid]).lastLaugh; if (n) st.tbl.bounce.push({ n, why: AB(st, 'Last Laugh') }); }
      if (trapped) st.tbl.bounce.push({ n: 30, why: act(st, 'trap').name });
      st.tbl.ctx = { atk, payIds, heartSafe };
      delete st.by; delete st.atk; delete st.pulled; delete st.beamOut;
      setEvent(st, { type: 'attack', by: p, src: me.iid, icon: myDef.icon, lines: st.cap, hits: st.hits });
      st.cap = null; st.hits = null;
      return null;
    }
    selfEffects(st, p, me, atk, a, payIds, heartSafe, rng);
    for (const iid of O.ko) { // Jester's Last Laugh: this attack knocked him out, so the attacker pays for it
      const n = !koSeen.includes(iid) && def(O.chars[iid]).lastLaugh;
      if (n && st.phase === 'play' && !P.ko.includes(me.iid)) { log(st, `${AN(st, O.chars[iid], 'Last Laugh')}! ${shortName(me)} takes ${n}.`); const by = st.by; st.by = iid; damage(st, p, me.iid, n, rng); st.by = by; }
    }
    if (st.phase === 'play' && trapped && !P.ko.includes(me.iid)) {
      log(st, st.xmas && XS.activities.trap ? xline(XS.activities.trap.log, O, P, { a: shortName(me) }) : `${act(st, 'trap').name}! ${shortName(me)} takes 30.`);
      if (damage(st, p, me.iid, 30, rng) && st.tally) st.tally[1 - p].ge = true; // Got 'Em badge: the trap knocks out the attacker
    }

    if (st.phase === 'play' && atk.selfKO && !P.ko.includes(me.iid)) { // The Plague takes its carrier with it
      log(st, `${atk.name} takes ${shortName(me)} with it.`); damage(st, p, me.iid, def(me).hp, rng);
    }

    // Beam Out (Little Green Men): heads on the dodge, and they go back to their Bench for free; their owner picks who steps in
    if (st.beamOut && st.phase === 'play') {
      const t = O.chars[st.beamOut];
      if (t && O.arena === t.iid && !O.ko.includes(t.iid) && O.bench.length) {
        const others = O.bench.slice(); moveToBench(t); O.arena = null; O.bench.push(t.iid);
        log(st, `${AN(st, t, 'Beam Out')}: ${shortName(t)} beam back to the Bench.`); pestSpread(st, O, t);
        if (others.length === 1) { O.bench = O.bench.filter(i => i !== others[0]); O.arena = others[0]; log(st, `${shortName(O.chars[others[0]])} steps into the Arena.`); }
        else st.pending.push({ type: 'promote', player: 1 - p });
      }
    }
    delete st.beamOut;
    // Oracle's Foresight: she knocked out the opposing Arena Player, so her owner picks its replacement
    if (st.phase === 'play' && ko && abil(me, 'gypsy') && !P.ko.includes(me.iid)) {
      const pr = st.pending.find(x => x.type === 'promote' && x.player === 1 - p && x.of == null);
      if (pr) { pr.player = p; pr.of = 1 - p; if (st.space) pr.name = AN(st, me, 'Foresight'); log(st, `${AN(st, me, 'Foresight')}: ${P.name} chooses who steps into the Arena for ${O.name}.`); }
    }

    if (st.tally) {
      const theirs = O.ko.length - koWas[1], mine = P.ko.length - koWas[0];
      if (theirs > 0 && P.ko.includes(me.iid)) st.tally[p].mar = true; // Martyr badge: the attacker took an opposing Player down and went down with it (still has to win the game)
      if ((atk.base || atk.name) === 'Eruption' && theirs + mine >= 2) st.tally[p].se = true;
      if ((atk.base || atk.name) === 'Meltdown' && theirs + mine >= 2) spark(st, p, 'core_breach');
      // Scorched Earth badge: Eruption knocks out 2 or more Players, either side
    }
    delete st.by; delete st.atk; delete st.pulled;
    setEvent(st, { type: 'attack', by: p, src: me.iid, icon: myDef.icon, lines: st.cap, hits: st.hits });
    st.cap = null; st.hits = null;
    if (st.phase === 'play') endTurn(st, rng);
    return null;
  }

  // Rudolph's Light the Way: what the Bench adds to an attack by player P's Arena Player `me` (nothing when `me` is on the Bench itself).
  function benchBoost(P, me) {
    if (!P || !me || P.arena !== me.iid) return 0;
    return benchSum(P, 'benchBoost');
  }
  // what to call it in the log: the ability of whoever is giving the boost (both names when two of them are on the Bench)
  function boostName(P) {
    const names = [...new Set(P.bench.map(i => P.chars[i] && BY_ID[P.chars[i].cid] && def(P.chars[i])).filter(d => d && d.benchBoost).map(d => d.boostName || 'Bench boost'))];
    return names.join(' and ') || 'Bench boost';
  }

  // ---------- damage preview ----------
  // What an attack would do right now if player p's Player `iid` used it: the printed damage plus every
  // bonus and reduction that is already known (hearts, class bonus, Rage, Curse, shields). Coin flips
  // are not known yet, so flip attacks report their best case, `flips: true` and `low` (the all-tails damage), and Ghost's dodge is
  // left out. Works on a full state or on a player's view. Mirrors the maths in attack().
  function preview(st, p, iid, atk, targetIid, boost) {
    const P = st.players[p], O = st.players[1 - p], me = P.chars[iid];
    const sure = !!me && sureCoins(me, atk);
    const flips = (atk.effect === 'triplesnap' && !sure) || atk.effect === 'fate' || !!atk.flipBonus;
    const printed = atk.effect === 'triplesnap' ? snapMax(atk) : atk.effect === 'fate' ? 80 : atk.dmg + (atk.flipBonus || 0);
    const out = { printed, dmg: printed, low: atk.flipBonus ? atk.dmg : (atk.plus || 0), flips, notes: [], target: null }; // low: what all tails does
    if (me && uncharged(me, atk) && P.arena === iid) { out.dmg = 0; out.low = 0; out.charging = true; out.notes.push('charges first: no damage this turn'); return out; }
    const rage = st.phase === 'play' && st.turn === p && P.arena === iid ? (st.t.rage || 0) : 0;
    if (!me || (!printed && !rage) || P.ko.includes(iid)) return out;
    const foe = O.arena ? O.chars[O.arena] : null;
    const target = targetIid && O.chars[targetIid] && !O.ko.includes(targetIid) ? O.chars[targetIid] : foe;
    let d = printed;
    const add = (n, why) => { if (n) { d += n; out.notes.push((n > 0 ? '+' : '\u2212') + Math.abs(n) + ' ' + why); } };
    if (printed) {
    if (atk.effect === 'warpath') add(10 * P.ko.length, 'knocked-out allies');
    if (atk.pairBonus) add(pairBonus(me, atk), pairBonus(me, atk) === atk.pairBonus[1] ? 'three of a kind' : 'a pair');
    if (atk.perOwnEnergy) add(Math.min(atk.perOwnEnergy * me.energy.length, Math.max(0, (atk.maxDmg || Infinity) - printed)), 'his attached cards');
    if (atk.perFoeEnergy && target) add(atk.perFoeEnergy * target.energy.length, 'their attached cards');
    if (atk.boost && boost && target && target.dmg > 0) add(atk.boost, 'wounded target');
    if (atk.perDiscard) { const k = Math.max(leastDiscard(me, atk), Math.min(+boost || 0, me.energy.length)); add(atk.perDiscard * k, `${k} card${k === 1 ? '' : 's'} discarded`); }
    for (const x of handBonus(P, me, atk, target, null)) add(x.n, x.why);
    for (const why of doubles(me, atk)) { d *= 2; out.notes.push('×2 ' + why); }
    }
    add(rage, act(st, 'rage').name);
    if (printed) {
    if (def(me).lastNerve && def(me).hp - me.dmg <= def(me).nerveAt) add(def(me).lastNerve, 'Last Nerve');
    add(benchBoost(P, me), boostName(P));
    for (const x of powerBonus(P, me, st.phase === 'play' && st.turn === p && P.arena === iid ? st.t : null)) add(x.n, x.why);
    if (atk.perHeart) add(atk.perHeart * me.energy.filter(isHeart).length, 'hearts');
    if (target) {
      out.target = target.iid;
      if (def(me).feud && target.cid === def(me).feud.vs) add(def(me).feud.n, AN(st, me, 'Blood Feud'));
      const eg = edgeOver(me, target); if (eg) add(eg.more, AN(st, me, 'Edge'));
      if (target === foe && CLASSES[def(me).cls].beats === def(target).cls) add(CLASS_BONUS, 'class bonus');
    }
    if (lastOne(P, me)) add(def(me).lastStand.more, AN(st, me, 'Last Stand'));
    }
    if (target) out.target = target.iid;
    if (me.status.curse) add(-Math.min(20, d), 'Cursed');
    if (target) {
      if (target.status.mirror && target === foe) { out.notes.push('blocked by ' + act(st, 'mirror').name); d = 0; }
      if (target.status.shell) add(-Math.min(target.status.shell, d), shellName(target));
      const te = edgeOver(target, me); if (te) add(-Math.min(te.less, Math.max(0, d)), AN(st, target, 'Edge'));
      if (lastOne(O, target)) add(-Math.min(def(target).lastStand.armor, Math.max(0, d)), AN(st, target, 'Last Stand'));
      if (def(target).armor) add(-Math.min(def(target).armor, Math.max(0, d)), AN(st, target, 'Rock Solid'));
      const sanc = O.bench.includes(target.iid) ? benchSum(O, 'benchArmor') : 0;
      if (sanc) add(-Math.min(sanc, Math.max(0, d)), AN(st, benchName(O, 'benchArmor'), 'Sanctuary'));
      const bd = bonded(O, target); if (bd) add(-Math.min(bd.armor, Math.max(0, d)), bd.name);
    }
    out.dmg = Math.max(0, d);
    out.low = atk.flipBonus ? Math.max(0, out.dmg - atk.flipBonus) : atk.plus ? Math.max(0, out.dmg - (snapMax(atk) - atk.plus)) : 0;
    return out;
  }

  // ---------- retired cards ----------
  // The Jack, Queen and King Players, Ascension and the Coronation card were removed. A game saved while
  // they existed is patched the next time it is loaded, so it still opens: a retired Player becomes the
  // first Player of its class that nobody in that game has (the same choice on every device), keeping its
  // energy and damage, and Coronation cards are dropped.
  // Bad King was removed later; in a saved game he becomes a Cunning Player the same way.
  const RETIRED_CLS = { d: 'magic', c: 'brute', s: 'cunning', h: 'royal' };
  const RETIRED_ID = { bad_king: 'cunning' };
  function migrate(st) {
    if (!st || !st.players) return st;
    if (st.cards) addCards(Object.values(st.cards)); // the game's own copies of its minted cards
    if (!st.tally && st.players.every(P => P.ko)) { // games begun before badges: nobody in them counts as a Bench Warmer
      st.tally = newTally(st);
      for (const P of st.players) for (const c of Object.values(P.chars || {})) c.up = true;
    }
    const all = st.players.flatMap(P => Object.values(P.chars || {}));
    const used = new Set(all.map(c => c.cid));
    for (const P of st.players) {
      for (const c of Object.values(P.chars || {})) {
        if (c.stack) { if (st.discard) st.discard.push(...c.stack); delete c.stack; }
        if (BY_ID[c.cid]) continue;
        const cls = RETIRED_ID[c.cid] || RETIRED_CLS[String(c.cid).slice(-1)];
        const d = REGULAR.find(x => x.cls === cls && !used.has(x.id)) || REGULAR.find(x => !used.has(x.id));
        c.cid = d.id; used.add(d.id);
        c.dmg = (P.ko || []).includes(c.iid) ? d.hp : Math.min(c.dmg, d.hp - 10);
        for (const o of all) if (o.status && o.status.possessed) delete o.status.possessed; // attack numbers no longer line up
      }
      if (P.acts) P.acts = P.acts.filter(a => ACT_BY_ID[a.k]);
      delete P.decree;
    }
    for (const k of ['actDeck', 'actDiscard']) if (st[k]) st[k] = st[k].filter(a => ACT_BY_ID[a.k]);
    if (st.draft && st.draft.pool) st.draft.pool = st.draft.pool.filter(id => BY_ID[id]);
    for (const c of all) delete c.hx; // left by a short-lived build that doubled heart energy
    return st;
  }

  // ---------- views ----------
  // What player `p` is allowed to see.
  function viewFor(st, p) {
    const v = JSON.parse(JSON.stringify(migrate(st)));
    const o = v.players[1 - p];
    o.handCount = o.hand.length; o.hand = [];
    // a set Booby Trap is hidden: no icon, no log line, no pop-up, and the card still counts as in their hand
    o.actsCount = o.acts.length + (o.traps || []).length; o.acts = []; delete o.traps;
    for (const iid of Object.keys(o.chars || {})) if (o.chars[iid].status) delete o.chars[iid].status.trap;
    v.log = v.log.filter(l => l[0] !== '\u0001' || +l[1] === p).map(l => l[0] === '\u0001' ? l.slice(2) : l);
    v.logAt = v.log.map(l => { const k = l.indexOf(LOG_AT); return k < 0 ? 0 : +l.slice(k + 1) || 0; });
    v.log = v.log.map(l => { const k = l.indexOf(LOG_AT); return k < 0 ? l : l.slice(0, k); });
    if (v.event && v.event.only != null && v.event.only !== p) delete v.event;
    if (v.peek && v.peek.by !== p) delete v.peek; // only the player who looked sees the other hand
    v.deckCount = v.deck.length; v.deck = [];
    v.actDeckCount = v.actDeck.length; v.actDeck = [];
    v.pending = v.pending.map(x => ((x.type === 'crystal' || x.type === 'map') && x.player !== p) ? { type: x.type, player: x.player } : x);
    if (v.draft && v.draft.picks && v.draft.picks[1 - p]) v.draft.picks[1 - p] = true; // they are done, and that is all you may know until you are too
    v.me = p;
    return v;
  }


  // ---------- card rankings ----------
  // rows: [{ card, games, wins }] from the database (card_rankings): ranked games only. Each deck ranks its own 36 Players,
  // 1 to 36, by the share of those games they won (Ruston, Dec 15; before, a blend with an on-paper score). Christmas-only Players
  // are in neither deck and get no number. A Player with no ranked game yet counts as even, one win for every loss. Same share: the
  // better wins minus losses goes first, then `paper` (data.js: what we expected of the card before anyone played it), then the name.
  function cardRanks(rows) {
    const got = {}, byId = {}, decks = {};
    for (const r of rows || []) if (r && BY_ID[r.card]) got[r.card] = { games: r.games | 0, wins: r.wins | 0 };
    for (const [name, deck] of [['classic', REGULAR], ['space', SPACE]]) {
      const list = decks[name] = deck.map(d => { const g = got[d.id] || { games: 0, wins: 0 }; return { id: d.id, games: g.games, wins: g.wins, win: g.games ? g.wins / g.games : 0.5, up: 2 * g.wins - g.games, paper: d.paper || 0, name: d.name }; })
        .sort((a, b) => b.win - a.win || b.up - a.up || b.paper - a.paper || (a.name < b.name ? -1 : 1));
      list.forEach((r, i) => { r.rank = i + 1; byId[r.id] = r; });
    }
    return { byId, decks };
  }

  const api = { cleanCard, addCards, cardId, MINTED, MOTLEY_CLS, motleySwaps, motleyDeck, EFFECTS, POWERS, CARD_FIELDS, ATTACK_FIELDS, SPACE_KO, immune, edgeOver, lastOne, healMult, handBonus, doubles, powerBonus, bonded, sureCoins, hidden, targets, rewinds, partner, clsName, SPACE, share, startTurn, turnSweep, selfEffects, damage, draw, drawAct, shuffle, benchSum, retreatCost, pairBonus, uncharged, sunk, boostName, snapMax, infectDmg, pestSpread, DATA, BY_ID, ACT_BY_ID, SUIT_SYM, SAY, SAY_MAX, HAND_LIMIT, CLASS_BONUS, TURN_LIMIT, LUCKY_DOG, cardValue, cardLabel, isHeart, tradeOf, trades, hasDrawSet, TRADES, POKER, pokerOf, pokerHand, setPoker, handOf, leastDiscard, healAmount, heartsDouble, energyTotals, canPay, payable, payCount,
    TEAM_SIZE, REGULAR, XDEF, SDEF, SUMMER, SWORD, spacey, poolFor, defOf, slippery, pullable, act, abilName: AB, season, abil, attackOff, resting, spent, stealPlan, benchBoost, clockMs, syncClock, newGame, drafting, toDraft, altIcon, inSuit, apply, viewFor, migrate, def, shortName, preview, summary, teamSuit, cardRanks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.POKERMON = api;
})(typeof window !== 'undefined' ? window : globalThis);
