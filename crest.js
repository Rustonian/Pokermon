// Motley52 crests: the little coat of arms beside a player's name. Looks only; nothing here touches the rules.
// A crest is six picks, saved on the player's profile as { s, p, a, b, c, k }:
//   s shape, p field pattern, a and b the two field colors, c the center ("letter" or an icon), k the center color.
// The letter is always the first letter of the username. The center color is gold, silver, bone or black, and
// can't match either field color. The same lists are checked by the database (profiles_crest_check in
// supabase/schema.sql): change them in both places.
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
  };
  const KEYS = ['s', 'p', 'a', 'b', 'c', 'k'];
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // a saved crest as a safe, complete set of picks, or null when it is missing or not one of ours
  function clean(c) {
    if (!c || typeof c !== 'object') return null;
    if (!has(SHAPES, c.s) || !has(PATTERNS, c.p) || !has(COLORS, c.a) || !has(COLORS, c.b) || !has(CENTERS, c.c) || !INKS.includes(c.k)) return null;
    if (c.a === c.b || c.k === c.a || c.k === c.b) return null;
    return { s: c.s, p: c.p, a: c.a, b: c.b, c: c.c, k: c.k };
  }
  // the center colors a pair of field colors leaves open
  const inksFor = (a, b) => INKS.filter(k => k !== a && k !== b);
  function build(rnd) {
    const pick = list => list[Math.floor(rnd() * list.length)];
    const a = pick(Object.keys(COLORS)), b = pick(Object.keys(COLORS).filter(x => x !== a));
    return { s: pick(Object.keys(SHAPES)), p: pick(Object.keys(PATTERNS)), a, b, c: 'letter', k: pick(inksFor(a, b)) };
  }
  // every account has a crest before it picks one: the same one every time, worked out from the account id
  function defaultFor(id) {
    let h = 2166136261;
    for (const ch of String(id || '')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return build(() => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; });
  }
  function random() { const c = build(Math.random); if (Math.random() < 0.3) c.c = Object.keys(CENTERS).filter(x => x !== 'letter')[Math.floor(Math.random() * 7)]; return c; }
  const initial = name => { const m = /[A-Za-z0-9]/.exec(String(name || '')); return m ? m[0].toUpperCase() : '?'; };
  const hex = k => COLORS[k][1];
  // the edge and the center's outline are dark, unless the field has black in it; then they take a light color
  const edge = c => (c.a === 'black' || c.b === 'black' ? hex(c.k) : DARK);

  let seq = 0;
  // the crest as an inline picture. `size` is the width in px; the height is 1.2 times that.
  function svg(crest, name, size, label) {
    const c = clean(crest) || defaultFor(name), sh = SHAPES[c.s], id = 'crk' + (++seq), w = size || 24;
    const pat = PATTERNS[c.p][1];
    const field = pat ? `<path d="${pat()}" fill="${hex(c.b)}"/>`
      : `<path d="${sh[1]}" transform="translate(50 60) scale(.78) translate(-50 -60)" fill="none" stroke="${hex(c.b)}" stroke-width="5"/>`;
    const out = c.k === 'black' ? hex('bone') : DARK, m = sh[3];
    const mid = c.c === 'letter'
      ? `<text x="50" y="${(sh[2] + 0.36 * 58 * m).toFixed(1)}" text-anchor="middle" font-family="UnifrakturCook, 'Old English Text MT', serif" font-size="${(58 * m).toFixed(1)}" font-weight="700" fill="${hex(c.k)}" stroke="${out}" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${initial(name)}</text>`
      : `<path d="${CENTERS[c.c][1]}" transform="translate(50 ${sh[2]}) scale(${m}) translate(-50 -60)" fill="${hex(c.k)}" stroke="${out}" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke"/>`;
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

  const api = { COLORS, INKS, SHAPES, PATTERNS, CENTERS, KEYS, clean, defaultFor, random, inksFor, initial, svg, back, ink, hex, light };
  if (typeof window !== 'undefined') window.POKERMON_CREST = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
