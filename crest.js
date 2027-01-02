// Motley52 crests: the little coat of arms beside a player's name. Looks only; nothing here touches the rules.
// A crest is six picks, saved on the player's profile as { s, p, a, b, c, k }:
//   s shape, p field pattern, a and b the two field colors, c the center ("letter" or a symbol), k the center color.
// The letter is always the first letter of the username. The center color is gold, silver, bone or black.
// The same lists are checked by the database (profiles_crest_check in supabase/schema.sql): change them in both places.
// Everyone starts with the STARTER crest (black and bone, split, shield, their letter). Everything else is an
// item ('paint:crimson', 'shape:round', 'pattern:chevron', 'symbol:crown') bought from the merchant with coins,
// or a symbol earned with a badge (SYMBOL_BADGE). Prices live in the database (shop_items), not here.
(function () {
  const DARK = '#1C1B1A';
  const COLORS = {
    crimson: ['Crimson', '#9B1B30'], royal: ['Royal blue', '#1F3F8F'], forest: ['Forest green', '#1F5C3A'], purple: ['Purple', '#4B2A6B'],
    teal: ['Teal', '#1B6B73'], orange: ['Burnt orange', '#C25A1B'], black: ['Black', DARK], gold: ['Gold', '#C9A227'],
    silver: ['Silver', '#B4BCC6'], bone: ['Bone', '#F1EADA'],
  };
  const INKS = ['gold', 'silver', 'bone', 'black'];
  // the seal's wavy edge: 14 bumps around a circle
  const seal = (() => {
    const n = 14, R = 42, r = 9.8, pt = i => { const t = 2 * Math.PI * i / n - Math.PI / 2; return (50 + R * Math.cos(t)).toFixed(1) + ' ' + (60 + R * Math.sin(t)).toFixed(1); };
    let d = 'M' + pt(0);
    for (let i = 1; i <= n; i++) d += `A${r} ${r} 0 0 1 ${pt(i)}`;
    return d + 'Z';
  })();
  // name, outline (in a 100 x 120 box), where the center sits, how big the center is drawn
  const SHAPES = {
    shield: ['Shield', 'M8 6H92V58C92 88 70 106 50 116C30 106 8 88 8 58Z', 55, 1],
    round: ['Round', 'M4 60A46 46 0 1 0 96 60A46 46 0 1 0 4 60Z', 60, 1],
    banner: ['Banner', 'M12 6H88V114L50 94L12 114Z', 52, 1],
    diamond: ['Diamond', 'M50 4L94 60L50 116L6 60Z', 60, 0.8],
    kite: ['Kite', 'M50 4C76 10 90 30 90 50C90 80 64 104 50 116C36 104 10 80 10 50C10 30 24 10 50 4Z', 55, 0.95],
    hex: ['Hexagon', 'M50 4L92 30V90L50 116L8 90V30Z', 60, 1],
    point: ['Pointed shield', 'M10 6H90V80L50 116L10 80Z', 54, 1],
    seal: ['Wax seal', seal, 60, 0.9],
  };
  const grid = (cols, rows, w, h, pick, cell) => { let d = ''; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (pick(i, j)) d += cell(i * w, j * h); return d; };
  // each pattern is drawn in the second color over a field of the first
  const PATTERNS = {
    split: ['Split', () => 'M50 0H100V120H50Z'],
    diagonal: ['Diagonal', () => 'M0 0H100L0 120Z'],
    chevron: ['Chevron', () => 'M0 84L50 50L100 84V108L50 74L0 108Z'],
    quarters: ['Quarters', () => 'M0 0H50V60H0ZM50 60H100V120H50Z'],
    checkers: ['Checkers', () => grid(4, 5, 25, 24, (i, j) => (i + j) % 2 === 0, (x, y) => `M${x} ${y}h25v24h-25Z`)],
    stripes: ['Stripes', () => grid(5, 1, 20, 0, () => true, x => `M${x + 5} 0h10v120h-10Z`)],
    argyle: ['Argyle', () => grid(4, 3, 25, 40, () => true, (x, y) => `M${x + 12.5} ${y}l12.5 20l-12.5 20l-12.5 -20Z`)],
    plain: ['Plain', null], // one color, with a ring of the second color inside the edge
  };
  // one blade of the nuke's three: a 60 degree slice of a ring, centered on angle a (degrees)
  const blade = a => {
    const p = (r, d) => { const t = (a + d) * Math.PI / 180; return (50 + r * Math.cos(t)).toFixed(1) + ' ' + (60 + r * Math.sin(t)).toFixed(1); };
    return `M${p(9, -30)}L${p(28, -30)}A28 28 0 0 1 ${p(28, 30)}L${p(9, 30)}A9 9 0 0 0 ${p(9, -30)}Z`;
  };
  // a five pointed star
  const star = (x, y, R, r) => {
    let d = '';
    for (let i = 0; i < 10; i++) { const t = Math.PI * i / 5 - Math.PI / 2, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + (x + q * Math.cos(t)).toFixed(1) + ' ' + (y + q * Math.sin(t)).toFixed(1); }
    return d + 'Z';
  };
  const dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  // icons are drawn around the middle of the box (50, 60)
  const CENTERS = {
    letter: ['Your initial', null],
    crown: ['Crown', 'M30 72L26 46L39 58L50 40L61 58L74 46L70 72ZM30 75H70V81H30Z'],
    sword: ['Sword', 'M50 28L55 38V72H63V78H53V88A4.5 4.5 0 1 1 47 88V78H37V72H45V38Z'],
    star: ['Star', 'M50 32L57 53L78 60L57 67L50 88L43 67L22 60L43 53Z'],
    spade: ['Spade', 'M50 34C62 48 73 55 73 66C73 75 62 79 54 71C55 78 57 82 60 86H40C43 82 45 78 46 71C38 79 27 75 27 66C27 55 38 48 50 34Z'],
    heart: ['Heart', 'M50 86C30 70 24 59 24 51C24 43 30 37 37 37C43 37 47 40 50 45C53 40 57 37 63 37C70 37 76 43 76 51C76 59 70 70 50 86Z'],
    club: ['Club', dot(50, 45, 11) + dot(38, 62, 11) + dot(62, 62, 11) + 'M47 60C47 74 44 81 40 86H60C56 81 53 74 53 60Z'],
    diamond: ['Diamond', 'M50 32L71 60L50 88L29 60Z'],
    // symbols earned with badges (SYMBOL_BADGE below). A third entry of 1 means the shape has holes (drawn even-odd).
    bomb: ['Bomb', dot(46, 64, 21) + 'M55 39L66 50L61 55L50 44ZM62 45C65 37 71 35 74 28L78 30C75 38 70 41 66 48Z'],
    nuke: ['Nuke', dot(50, 60, 5) + blade(-90) + blade(30) + blade(150)],
    skull: ['Skull', 'M50 30C66 30 77 41 77 55C77 64 72 69 66 71V82H34V71C28 69 23 64 23 55C23 41 34 30 50 30Z' + dot(39, 56, 7.5) + dot(61, 56, 7.5) +
      'M50 63L55 71H45ZM42.5 74h3v8h-3ZM48.5 74h3v8h-3ZM54.5 74h3v8h-3Z', 1],
    bolt: ['Lightning', 'M57 26L29 64H47L41 94L73 52H54L62 26Z'],
    tomb: ['Tombstone', 'M30 84V52C30 38 38 30 50 30C62 30 70 38 70 52V84ZM47 42h6v9h9v6h-9v17h-6v-17h-9v-6h9ZM23 84H77V91H23Z', 1],
    flag: ['White flag', 'M28 26h5v66h-5ZM33 30C43 25 51 34 61 30C67 27 71 28 75 30V58C69 56 63 60 55 60C46 60 41 55 33 58Z'],
    target: ['Target', dot(50, 60, 27) + dot(50, 60, 20) + dot(50, 60, 13) + dot(50, 60, 6), 1],
    flame: ['Flame', 'M50 25C55 38 71 46 71 65C71 79 62 89 50 89C38 89 29 79 29 66C29 56 35 49 40 43C42 51 45 55 48 56C46 46 47 35 50 25Z' +
      'M50 62C53 68 59 71 59 77C59 83 55 86 50 86C45 86 41 83 41 77C41 71 47 68 50 62Z', 1],
    horseshoe: ['Horseshoe', 'M30 88L25 58A25 25 0 0 1 75 58L70 88H58L62 60A12 12 0 0 0 38 60L42 88Z'],
    acorn: ['Acorn', 'M48 23h4v10h-4ZM25 51C25 38 37 31 50 31C63 31 75 38 75 51ZM30 54H70C70 72 61 83 50 91C39 83 30 72 30 54Z'],
    swords: ['Crossed swords', 'M24 27L34 30L70 73L66 77L30 37ZM61 79L77 63L81 67L65 83ZM70 76L78 84L74 88L66 80Z' +
      'M76 27L66 30L30 73L34 77L70 37ZM39 79L23 63L19 67L35 83ZM30 76L22 84L26 88L34 80Z'],
    medal: ['Medal', 'M33 26H45L55 50H43ZM67 26H55L45 50H57Z' + dot(50, 70, 19) + star(50, 71, 11, 4.6), 1],
    feather: ['Feather', 'M67 25C80 40 73 67 48 80L37 91L34 88L44 77C33 56 46 33 67 25ZM63 33L42 80L44.5 81L65.5 34Z', 1],
    gem: ['Gem', 'M34 33H66L79 50L50 89L21 50ZM38 38H62L69 48H31Z', 1],
  };
  // Behind the bar (Ruston, Jan 1 2027): the Tavern Keeper wears a draught and the Cantina Owner a martini glass. These two symbols and
  // crests are theirs alone: they are not in CENTERS, so they are no item, the merchant never lists them and no player's crest can use them.
  const STAFF_MARKS = {
    draught: ['Draught', 'M22 47C18 41 22 34 29 35C32 28 41 28 45 33C49 28 58 30 58 37C64 37 65 45 61 47ZM25 51H58V89H25ZM62 56H68C74 56 77 60 77 66V73C77 79 74 83 68 83H62V77H67C70 77 71 75 71 73V66C71 64 70 62 67 62H62Z'],
    martini: ['Martini glass', 'M22 33H78L53 62V83H66V89H34V83H47V62Z' + dot(58, 43, 5.5), 1],
  };
  const STAFF = {
    tavern: { s: 'round', p: 'plain', a: 'orange', b: 'gold', c: 'draught', k: 'bone' },
    cantina: { s: 'round', p: 'plain', a: 'purple', b: 'teal', c: 'martini', k: 'silver' },
  };
  const KEYS = ['s', 'p', 'a', 'b', 'c', 'k'];
  // what everyone has from the start, and the crest every account wears until it saves one
  const STARTER = { s: 'shield', p: 'split', a: 'black', b: 'bone', c: 'letter', k: 'bone' };
  const FREE = ['paint:black', 'paint:bone', 'shape:shield', 'pattern:split', 'symbol:letter'];
  // symbols that come with a badge instead of coins. A tiered badge (headhunter_1, _2, _3) gives it at any tier.
  // The same list is in the database (crest_owned in supabase/schema.sql).
  const SYMBOL_BADGE = {
    spade: 'flush_cunning', club: 'flush_brute', diamond: 'flush_magic', bomb: 'bomb', nuke: 'nuke',
    skull: 'headhunter', bolt: 'blitz', tomb: 'darwin_award', flag: 'rage_quit', target: 'overkill', flame: 'scorched_earth',
    horseshoe: 'lucky_dog', acorn: 'hoarder', swords: 'nemesis', medal: 'veteran', feather: 'peacock', gem: 'flawless',
  };
  // the items a crest uses (a paint once, even when it is used twice)
  const needs = c => [...new Set(['shape:' + c.s, 'pattern:' + c.p, 'paint:' + c.a, 'paint:' + c.b, 'paint:' + c.k, 'symbol:' + c.c])];
  // every item there is, in shop order
  const ITEMS = [
    ...Object.keys(COLORS).map(k => 'paint:' + k), ...Object.keys(SHAPES).map(k => 'shape:' + k),
    ...Object.keys(PATTERNS).map(k => 'pattern:' + k), ...Object.keys(CENTERS).map(k => 'symbol:' + k),
  ];
  const KIND = { paint: ['paint', COLORS], shape: ['shape', SHAPES], pattern: ['pattern', PATTERNS], symbol: ['symbol', CENTERS] };
  // an item's name: "Crimson paint", "Round shape", "Chevron pattern", "Bomb symbol"
  function itemName(id) {
    const [kind, k] = String(id).split(':'), L = KIND[kind];
    return L && has(L[1], k) ? `${L[1][k][0]} ${L[0]}` : String(id);
  }
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // a saved crest as a safe, complete set of picks, or null when it is missing or not one of ours
  function clean(c) {
    if (!c || typeof c !== 'object') return null;
    if (!has(SHAPES, c.s) || !has(PATTERNS, c.p) || !has(COLORS, c.a) || !has(COLORS, c.b) || !has(CENTERS, c.c) || !INKS.includes(c.k)) return null;
    if (c.a === c.b) return null;
    return { s: c.s, p: c.p, a: c.a, b: c.b, c: c.c, k: c.k };
  }
  // every account wears the starter crest until it saves one
  function defaultFor() { return Object.assign({}, STARTER); }
  // a random crest made only from the items in `owned` (item ids; the free ones are always included)
  function random(owned) {
    const own = new Set([...FREE, ...(owned || ITEMS)]), pick = list => list[Math.floor(Math.random() * list.length)];
    const of = (kind, L) => Object.keys(L).filter(k => own.has(kind + ':' + k));
    const paints = of('paint', COLORS), a = pick(paints), b = pick(paints.filter(x => x !== a));
    return { s: pick(of('shape', SHAPES)), p: pick(of('pattern', PATTERNS)), a, b,
      c: Math.random() < 0.6 ? 'letter' : pick(of('symbol', CENTERS)), k: pick(INKS.filter(k => paints.includes(k))) };
  }
  const initial = name => { const m = /[A-Za-z0-9]/.exec(String(name || '')); return m ? m[0].toUpperCase() : '?'; };
  const hex = k => COLORS[k][1];
  // the edge and the center's outline are dark, unless the field has black in it; then they take a light color
  const edge = c => (c.a === 'black' || c.b === 'black' ? hex(c.k) : DARK);

  let seq = 0;
  // the crest as an inline picture. `size` is the width in px; the height is 1.2 times that.
  function svg(crest, name, size, label) { return draw(clean(crest) || defaultFor(name), name, size, label); }
  // the crest of whoever is behind the bar: 'tavern' (the Tavern Keeper) or 'cantina' (the Cantina Owner)
  function staff(who, size, label) { return draw(STAFF[who] || STAFF.tavern, '', size, label); }
  function draw(c, name, size, label) {
    const sh = SHAPES[c.s], id = 'crk' + (++seq), w = size || 24, mark = CENTERS[c.c] || STAFF_MARKS[c.c];
    const pat = PATTERNS[c.p][1];
    const field = pat ? `<path d="${pat()}" fill="${hex(c.b)}"/>`
      : `<path d="${sh[1]}" transform="translate(50 60) scale(.78) translate(-50 -60)" fill="none" stroke="${hex(c.b)}" stroke-width="5"/>`;
    const out = c.k === 'black' ? hex('bone') : DARK, m = sh[3];
    const mid = c.c === 'letter'
      ? `<text x="50" y="${(sh[2] + 0.36 * 58 * m).toFixed(1)}" text-anchor="middle" font-family="UnifrakturCook, 'Old English Text MT', serif" font-size="${(58 * m).toFixed(1)}" font-weight="700" fill="${hex(c.k)}" stroke="${out}" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${initial(name)}</text>`
      : `<path d="${mark[1]}"${mark[2] ? ' fill-rule="evenodd"' : ''} transform="translate(50 ${sh[2]}) scale(${m}) translate(-50 -60)" fill="${hex(c.k)}" stroke="${out}" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke"/>`;
    return `<svg class="crest" width="${w}" height="${Math.round(w * 1.2)}" viewBox="0 0 100 120" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>` +
      `<clipPath id="${id}"><path d="${sh[1]}"/></clipPath><g clip-path="url(#${id})"><rect width="100" height="120" fill="${hex(c.a)}"/>${field}</g>` +
      `<path d="${sh[1]}" fill="none" stroke="${edge(c)}" stroke-width="3" stroke-linejoin="round"/>${mid}</svg>`;
  }
  // A deck back in a crest's pattern and two field colors: no shape, no letter, no icon. It stretches to fill
  // whatever box it is put in. Plain gets a frame of the second color inside the edge.
  function back(crest, name) {
    const c = clean(crest) || defaultFor(name), pat = PATTERNS[c.p][1];
    const over = pat ? `<path d="${pat()}" fill="${hex(c.b)}"/>` : `<rect x="13" y="13" width="74" height="94" rx="9" fill="none" stroke="${hex(c.b)}" stroke-width="6"/>`;
    return `<svg class="dkback" viewBox="0 0 100 120" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="120" fill="${hex(c.a)}"/>${over}</svg>`;
  }
  // the center color of a crest and the outline that goes around it (the same pair the letter or icon is drawn in)
  function ink(crest, name) { const c = clean(crest) || defaultFor(name); return { fill: hex(c.k), out: c.k === 'black' ? hex('bone') : DARK }; }
  // is this color light enough to need dark lettering on top of it?
  const light = k => ['gold', 'silver', 'bone', 'orange'].includes(k);

  const api = { COLORS, INKS, SHAPES, PATTERNS, CENTERS, KEYS, STARTER, FREE, SYMBOL_BADGE, ITEMS, KIND, needs, itemName, clean, defaultFor, random, initial, svg, staff, back, ink, hex, light };
  if (typeof window !== 'undefined') window.POKERMON_CREST = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
