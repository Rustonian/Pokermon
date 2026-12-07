// Tavern darts: the rules and the numbers. No drawing here, so tests.js can check it without a browser.
//
// Everything is measured in "board units": the middle of the board is (0, 0), the outside edge of the
// double ring is 1 away from it, x grows to the right and y grows downward (like the screen).
//
// Nothing in this file is loaded by the card game.
(function () {
  // the numbers around the board, clockwise from the top
  const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  // how far from the middle each ring starts and ends. Chunkier than a pub board so a phone thumb can read it.
  const RINGS = { bull: 0.07, outer: 0.17, tripleIn: 0.53, tripleOut: 0.64, doubleIn: 0.88, doubleOut: 1 };
  // the knobs to tune in playtesting
  const TUNE = {
    band: 0.32,      // how far the timing line swings either side of your aim
    luck: 0.11,      // radius of the luck circle
    periodH: 1.3,    // seconds for the left-right line to go there and back
    periodV: 1.1,    // seconds for the up-down line to go there and back
    darts: 3,        // darts per turn
    rounds: 3,       // turns each
  };

  // what a dart at (x, y) is worth
  function score(x, y) {
    const r = Math.hypot(x, y);
    if (r <= RINGS.bull) return { points: 50, ring: 'bull', num: 25, label: 'Bullseye' };
    if (r <= RINGS.outer) return { points: 25, ring: 'outer', num: 25, label: 'Outer bull' };
    if (r > RINGS.doubleOut) return { points: 0, ring: 'miss', num: 0, label: 'Off the board' };
    let a = Math.atan2(x, -y); // 0 at the top, growing clockwise
    const step = Math.PI / 10;
    const i = Math.floor((((a + step / 2) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / step) % 20;
    const num = ORDER[i];
    if (r >= RINGS.tripleIn && r <= RINGS.tripleOut) return { points: num * 3, ring: 'triple', num, label: 'Triple ' + num };
    if (r >= RINGS.doubleIn) return { points: num * 2, ring: 'double', num, label: 'Double ' + num };
    return { points: num, ring: 'single', num, label: String(num) };
  }

  // the middle of a number's slice at a given distance from the center
  function spot(num, r) {
    const a = ORDER.indexOf(num) * Math.PI / 10;
    return { x: r * Math.sin(a), y: -r * Math.cos(a) };
  }

  // where the timing line is, from -1 to 1, after `t` seconds, having started at `phase` (0 to 1)
  function swing(phase, t, period) {
    const f = (((phase + t / period) % 1) + 1) % 1;
    return 4 * Math.abs(f - 0.5) - 1;
  }

  // the dart lands on a random spot inside the luck circle around the point the two taps picked
  function land(tx, ty, rnd, radius) {
    const R = radius == null ? TUNE.luck : radius, d = R * Math.sqrt(rnd()), a = 2 * Math.PI * rnd();
    return { x: tx + d * Math.cos(a), y: ty + d * Math.sin(a) };
  }

  // roughly bell-shaped, centered on 0, about 1 wide
  const bell = rnd => (rnd() + rnd() + rnd() + rnd() - 2) * 0.866;

  // The computer plays by the same rules as you: it picks an aim, then stops each line by timing. It waits for
  // the line to cross its aim and taps a little early or late. Returns how many seconds it waits before tapping.
  function cpuTap(phase, period, rnd, sd) {
    const f = ((phase % 1) + 1) % 1;
    let wait = ((f < 0.25 ? 0.25 : f < 0.75 ? 0.75 : 1.25) - f) * period; // next time the line crosses the middle
    while (wait < 0.45) wait += period / 2; // let the player see the line move first
    return Math.max(0.15, wait + bell(rnd) * (sd == null ? 0.1 : sd));
  }
  // The three rivals, easiest first. All three are Players from the Classic deck (same ids as data.js).
  //   sd:   how far off their taps are, in seconds (bigger is worse)
  //   wild: how often they aim at some random spot on the board instead of a good one
  //   sharp: always goes for the triple 20, the best spot on the board
  // The Goblin is the first rival ever built (Dec 6). His numbers are the yardstick: do not change them.
  const RIVALS = [
    { id: 'village_idiot', name: 'Village Idiot', level: 1, sd: 0.2, wild: 0.6, color: '#d9731f', says: 'Throws with his eyes shut. Mostly.' },
    { id: 'goblin', name: 'Goblin', level: 2, sd: 0.1, wild: 0, color: '#5c9a3a', says: 'Quick hands. Bad manners.' },
    { id: 'rogue', name: 'Cloaked Stranger', level: 3, sd: 0.03, wild: 0, sharp: true, color: '#8b5cf6', says: 'Says nothing. Rarely misses.' },
  ];
  const rival = id => RIVALS.find(r => r.id === id) || RIVALS[1];

  // where a rival aims: mostly the triple 20, sometimes the bull or the triple 19. A wild rival sometimes just points anywhere.
  function cpuAim(rnd, who) {
    if (who && who.wild && rnd() < who.wild) { const r = 0.95 * Math.sqrt(rnd()), a = 2 * Math.PI * rnd(); return { x: r * Math.cos(a), y: r * Math.sin(a) }; }
    const mid = (RINGS.tripleIn + RINGS.tripleOut) / 2;
    if (who && who.sharp) return spot(20, mid);
    const n = rnd();
    if (n < 0.6) return spot(20, mid);
    if (n < 0.8) return { x: 0, y: 0 };
    return spot(19, mid);
  }
  // one whole rival dart, with no animation (used by the tests)
  function cpuThrow(rnd, who) {
    who = who || RIVALS[1];
    const aim = cpuAim(rnd, who), ph = rnd(), pv = rnd();
    const x = aim.x + TUNE.band * swing(ph, cpuTap(ph, TUNE.periodH, rnd, who.sd), TUNE.periodH);
    const y = aim.y + TUNE.band * swing(pv, cpuTap(pv, TUNE.periodV, rnd, who.sd), TUNE.periodV);
    const hit = land(x, y, rnd);
    return Object.assign({ aim, target: { x, y } }, hit, score(hit.x, hit.y));
  }

  const api = { ORDER, RINGS, TUNE, RIVALS, rival, score, spot, swing, land, bell, cpuTap, cpuAim, cpuThrow };
  if (typeof window !== 'undefined') window.TAVERN_DARTS = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
