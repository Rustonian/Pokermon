// Tavern darts: pixel art drawn in code. Each picture is 16 x 16, one letter per pixel, with its own
// small palette. A dot is see-through. These are our own drawings of Classic deck Players.
//
// Nothing in this file is loaded by the card game.
(function () {
  const K = '#120904';
  const SPRITES = {
    // bucket for a hat, eyes going two ways, big daft grin
    village_idiot: { pal: { k: K, g: '#9aa3ad', G: '#6b737c', h: '#e0b84a', s: '#f0b890', S: '#d8946c', w: '#ffffff', e: K, m: '#8a1f2b', t: '#fff8e8', p: '#f07a8c', c: '#7a8f4a' }, rows: [
      '................',
      '.....kkkkkk.....',
      '....kggggggk....',
      '....kgggggGk....',
      '...kkkkkkkkkk...',
      '..khhsssssshhk..',
      '..khsssssssshk..',
      '..kswwssswwwsk..',
      '..kswesssewwsk..',
      '..ksssssSssssk..',
      '..ksmmmmmmmmsk..',
      '..ksmtttttmmsk..',
      '...ksmmmmmpsk...',
      '....kssssssk....',
      '...kcccccccck...',
      '..kcccccccccck..'] },
    // green, long ears, yellow eyes, two fangs
    goblin: { pal: { k: K, g: '#5c9a3a', G: '#3d6e26', y: '#f2d14e', e: K, m: '#3a0d12', t: '#fff8e8', c: '#6b4423' }, rows: [
      '................',
      '......kkkk......',
      '....kkggggkk....',
      '...kggggggggk...',
      'kk.kggggggggk.kk',
      'kgkkggggggggkkgk',
      'kggkgyyggyygkggk',
      '.kgkgyeggeygkgk.',
      '..kkgggGGgggkk..',
      '...kgggGGgggk...',
      '...kgmmmmmmgk...',
      '...kgtmmmmtgk...',
      '....kggggggk....',
      '.....kkkkkk.....',
      '...kcccccccck...',
      '..kcccccccccck..'] },
    // a deep hood, two eyes in the dark, a little chin
    rogue: { pal: { k: K, h: '#4a3570', H: '#2e2148', d: '#0d0a14', y: '#f2c14e', s: '#a88a78' }, rows: [
      '................',
      '......kkkk......',
      '....kkhhhhkk....',
      '...khhhhhhhhk...',
      '..khhhHHHHhhhk..',
      '..khhHddddHhhk..',
      '.khhHddddddHhhk.',
      '.khhHdyddydHhhk.',
      '.khhHddddddHhhk.',
      '.khhHddssddHhhk.',
      '.khhhHdssdHhhhk.',
      '.khhhhHHHHhhhhk.',
      'khhhhhhhhhhhhhhk',
      'khhhhHhhhhHhhhhk',
      'khhhHhhhhhhHhhhk',
      'khhHhhhhhhhhHhhk'] },
  };
  // paint a sprite onto a canvas, one canvas pixel per sprite pixel (CSS makes it big and keeps it sharp)
  function paint(canvas, name) {
    const s = SPRITES[name]; if (!s || !canvas) return;
    canvas.width = 16; canvas.height = 16;
    const c = canvas.getContext('2d'); c.clearRect(0, 0, 16, 16);
    s.rows.forEach((row, y) => { for (let x = 0; x < 16; x++) { const col = s.pal[row[x]]; if (col) { c.fillStyle = col; c.fillRect(x, y, 1, 1); } } });
  }
  const api = { SPRITES, paint };
  if (typeof window !== 'undefined') window.TAVERN_ART = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
