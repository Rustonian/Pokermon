// Motley Stumble: the board as a real board game on a tavern table, in 3D. This file only shows things: the rules are in
// logic.js and stumble.js tells it what to act out. Every move is a promise that ends when the acting does.
import * as T from '../lib/three.module.min.js';
import { RoundedBoxGeometry } from '../lib/three-rounded.js';
const L = window.MOTLEY_STUMBLE, K = window.STUMBLE_KIT, { SHOPS, LINKS, SUIT: SU, RED } = L, N = L.TUNE.spaces;
const rand = (a, b) => a + Math.random() * (b - a), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const wait = s => K.wait(s * 1000 / 1.7), mix = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
const thud = K.thud, gl = document.getElementById('gl');

const R = new T.WebGLRenderer({ canvas: gl, antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.18;
const S = new T.Scene(); S.background = new T.Color('#1c0f09'); S.fog = new T.Fog('#1c0f09', 34, 70);
const cam = new T.PerspectiveCamera(40, 1, .1, 120);
S.add(new T.HemisphereLight('#ffe6bf', '#4a2a18', 1.35));
const key = new T.DirectionalLight('#ffe2b0', 2.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = key.shadow.camera.bottom = -11; key.shadow.camera.right = key.shadow.camera.top = 11; key.shadow.camera.far = 50; key.shadow.bias = -.0006; key.shadow.normalBias = .03; S.add(key, key.target);

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const tex = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); return t; };
const mat = (o) => new T.MeshStandardMaterial({ roughness: .85, ...o });
const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });

// ---------- the table ----------
const wood = tex(canvas(1024, 1024, (g, w, h) => { for (let i = 0; i < 6; i++) { g.fillStyle = ['#6b3c20', '#5f341b', '#72432a', '#643820', '#6e3f22', '#5a3019'][i]; g.fillRect(i * w / 6, 0, w / 6, h); g.globalAlpha = .16; for (let k = 0; k < 46; k++) { g.strokeStyle = k % 2 ? '#2a1208' : '#c58a55'; g.lineWidth = rand(.6, 2.6); const x = i * w / 6 + rand(4, w / 6 - 4), s = rand(-8, 8); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + s, h * .3, x - s, h * .7, x, h); g.stroke(); } g.globalAlpha = 1; g.fillStyle = '#210e06'; g.fillRect(i * w / 6 - 3, 0, 6, h); } }));
wood.wrapS = wood.wrapT = T.RepeatWrapping; wood.repeat.set(5, 5); const table = new T.Mesh(new T.PlaneGeometry(110, 110), mat({ map: wood, roughness: .6 })); table.rotation.x = -Math.PI / 2; table.position.y = -.36; table.receiveShadow = true; S.add(table);

// ---------- the board: 60 spaces, one for every card in the deck and eight shops, two of each suit ----------
const W = 13, H = 23.8, DX = 1.86, DZ = 1.86;
const spot = i => { if (i <= 0) return [-4.65, 10.4]; if (i > N) return [-4.1, -10.0]; const [c, r] = L.cell(i); return [(c - 2.5) * DX, 8.45 - r * DZ + Math.sin(i * 1.9) * .13]; };
const PATHC = { ladder: '#f2b632', woods: '#1f5a3c', cart: '#c98a2e', mud: '#6b4426', rock: '#8b8d96', goose: '#ee8a2c' };
function goose(g) { g.fillStyle = '#ee8a2c'; g.fillRect(-16, 58, 7, 28); g.fillRect(12, 58, 7, 28); g.fillRect(-26, 82, 20, 7); g.fillRect(2, 82, 20, 7); g.fillStyle = '#fffdf6'; g.strokeStyle = '#3a2a22'; g.lineWidth = 5; g.beginPath(); g.moveTo(-28, -38); g.quadraticCurveTo(-34, -74, -8, -74); g.quadraticCurveTo(14, -72, 10, -44); g.quadraticCurveTo(6, -18, 14, 0); g.quadraticCurveTo(44, -6, 78, -20); g.quadraticCurveTo(76, 40, 30, 60); g.quadraticCurveTo(-16, 72, -30, 34); g.quadraticCurveTo(-34, 4, -22, -28); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(8, 18); g.quadraticCurveTo(34, 40, 60, 10); g.stroke(); g.fillStyle = '#ee8a2c'; g.beginPath(); g.moveTo(-28, -60); g.lineTo(-66, -58); g.lineTo(-34, -52); g.lineTo(-58, -36); g.lineTo(-24, -40); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#1c1212'; g.beginPath(); g.arc(-12, -58, 5, 0, 7); g.fill(); g.beginPath(); g.moveTo(-24, -72); g.lineTo(-4, -65); g.stroke(); }
const pine = (g, x, y, k, c = '#1f5a3c') => { g.fillStyle = '#4f3018'; g.fillRect(x - 4 * k, y, 8 * k, 14 * k); [[30, 4, 34], [25, -14, 30], [18, -30, 28]].forEach(([w, b, h]) => { g.fillStyle = c; g.strokeStyle = '#0c2c1e'; g.lineWidth = 2.5 * k; g.beginPath(); g.moveTo(x, y + (b - h) * k); g.lineTo(x + w * k, y + b * k); g.lineTo(x - w * k, y + b * k); g.closePath(); g.fill(); g.stroke(); }); };
const stone = (g, x, y, k) => { g.fillStyle = '#9b9da6'; g.strokeStyle = '#3f4048'; g.lineWidth = 3 * Math.min(1, k); g.beginPath(); g.moveTo(x - 26 * k, y + 16 * k); g.lineTo(x - 22 * k, y - 8 * k); g.lineTo(x - 4 * k, y - 22 * k); g.lineTo(x + 18 * k, y - 14 * k); g.lineTo(x + 28 * k, y + 16 * k); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#c3c5cc'; g.beginPath(); g.moveTo(x - 18 * k, y - 6 * k); g.lineTo(x - 3 * k, y - 18 * k); g.lineTo(x + 6 * k, y - 4 * k); g.fill(); };
const BADGE = {
  ladder: g => { g.strokeStyle = '#3b1c0b'; g.lineWidth = 7; g.beginPath(); g.moveTo(-13, -28); g.lineTo(-13, 28); g.moveTo(13, -28); g.lineTo(13, 28); for (const y of [-17, 0, 17]) { g.moveTo(-13, y); g.lineTo(13, y); } g.stroke(); },
  woods: g => { pine(g, -11, 13, .62, '#7fc08a'); pine(g, 13, 17, .52, '#a7dba4'); },
  cart: g => { g.strokeStyle = '#3b1c0b'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 25, 0, 7); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; g.moveTo(Math.cos(a) * 25, Math.sin(a) * 25); g.lineTo(-Math.cos(a) * 25, -Math.sin(a) * 25); } g.stroke(); g.fillStyle = '#3b1c0b'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill(); },
  mud: g => { g.fillStyle = '#c79663'; for (const [x, y, q] of [[0, 4, 19], [-19, -9, 8], [18, -13, 9], [22, 13, 7], [-20, 17, 8], [1, -24, 6]]) { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); } g.fillStyle = '#e6c08f'; g.beginPath(); g.ellipse(-6, -2, 7, 4, -.6, 0, 7); g.fill(); },
  rock: g => stone(g, 0, 4, 1.05),
  goose: g => { g.save(); g.scale(.42, .42); g.translate(-6, -4); goose(g); g.restore(); },
};
// how each path is printed on the board, from (x1, y1) to (x2, y2)
function trail(g, kind, x1, y1, x2, y2) {
  const d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d, bend = { woods: 70, cart: -80, mud: 90, rock: -60, goose: 80, ladder: 0 }[kind], mx = (x1 + x2) / 2 - uy * bend, my = (y1 + y2) / 2 + ux * bend;
  const at = t => [(1 - t) ** 2 * x1 + 2 * t * (1 - t) * mx + t * t * x2, (1 - t) ** 2 * y1 + 2 * t * (1 - t) * my + t * t * y2], line = (c, l, dash = [], off = 0) => { g.save(); g.setLineDash(dash); g.strokeStyle = c; g.lineWidth = l; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 30; i++) { const [x, y] = at(i / 30); g.lineTo(x - uy * off, y + ux * off); } g.stroke(); g.restore(); };
  if (kind === 'ladder') for (const [c, l] of [['#2b1408', 20], ['#f2b632', 10]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); for (const s of [-24, 24]) { g.moveTo(x1 - uy * s, y1 + ux * s); g.lineTo(x2 - uy * s, y2 + ux * s); } for (let q = 34; q < d - 20; q += 38) { g.moveTo(x1 + ux * q - uy * 24, y1 + uy * q + ux * 24); g.lineTo(x1 + ux * q + uy * 24, y1 + uy * q - ux * 24); } g.stroke(); }
  if (kind === 'woods') { line('#143d2a', 118); line('#1f5a3c', 104); line('#c9a469', 26, [2, 34]); for (let i = 1; i < 10; i++) for (const s of [-1, 1]) { const [x, y] = at(i / 10); pine(g, x - uy * 46 * s, y + ux * 46 * s + 6, .78, i % 2 ? '#2f7a50' : '#276844'); } }
  if (kind === 'cart') { line('#5a3a1c', 70); line('#d9ae62', 60); line('#8a5f2c', 9, [], -16); line('#8a5f2c', 9, [], 16); for (let i = 0; i < 46; i++) { const [x, y] = at(Math.random()); g.strokeStyle = '#ffe08a'; g.lineWidth = 4; const a = rand(0, 3), q = rand(-24, 24); g.beginPath(); g.moveTo(x + q, y + q); g.lineTo(x + q + Math.cos(a) * 15, y + q + Math.sin(a) * 15); g.stroke(); } }
  if (kind === 'mud') { line('#3b2413', 76); line('#6b4426', 64); line('#8d6038', 22); for (let i = 0; i < 26; i++) { const [x, y] = at(Math.random()), q = rand(-44, 44); g.fillStyle = i % 3 ? '#6b4426' : '#a9794a'; g.beginPath(); g.ellipse(x - uy * q, y + ux * q, rand(5, 17), rand(4, 11), rand(0, 3), 0, 7); g.fill(); } }
  if (kind === 'rock') { line('#6f7a4a', 84); line('#a8a06c', 70); line('#d8cf9a', 6, [30, 22], -14); line('#d8cf9a', 6, [22, 30], 15); for (let i = 1; i < 11; i++) { const [x, y] = at(i / 11), q = i % 2 ? 36 : -36; stone(g, x - uy * q, y + ux * q, rand(.45, .85)); } }
  if (kind === 'goose') { line('#ffffff3a', 60); for (let i = 1; i < 13; i++) { const [x, y] = at(i / 13), q = i % 2 ? 15 : -15; g.save(); g.translate(x - uy * q, y + ux * q); g.rotate(Math.atan2(uy, ux) + Math.PI / 2); g.strokeStyle = '#e07a1c'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); for (const a of [-.6, 0, .6]) { g.moveTo(0, 14); g.lineTo(Math.sin(a) * 27, 14 - Math.cos(a) * 27); } g.stroke(); g.restore(); } }
}

const boardArt = board => canvas(1560, 2856, (g, w, h) => {
  const k = w / W, X = x => (x + W / 2) * k, Z = z => (z + H / 2) * k, at = i => { const p = spot(i); return [X(p[0]), Z(p[1])]; };
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#26315c'); bg.addColorStop(.2, '#2f4f74'); bg.addColorStop(.45, '#3b7464'); bg.addColorStop(1, '#5c8a4a'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 10; r++) { g.fillStyle = ['#ffffff10', '#00000014'][r % 2]; g.beginPath(); g.moveTo(0, h * r / 9 + 60); g.bezierCurveTo(w * .3, h * r / 9 - 70, w * .6, h * r / 9 + 130, w, h * r / 9 + 10); g.lineTo(w, h * (r + 1) / 9 + 40); g.lineTo(0, h * (r + 1) / 9 + 40); g.fill(); }
  g.fillStyle = '#fff'; for (let i = 0; i < 46; i++) { g.globalAlpha = rand(.3, .9); g.beginPath(); g.arc(rand(0, w), rand(0, h * .1), rand(1.5, 4), 0, 7); g.fill(); } g.globalAlpha = 1;
  const road = () => { g.beginPath(); g.moveTo(...at(0)); for (let i = 1; i <= N + 1; i++) { const [a, b] = at(i - 1), [x, y] = at(i), turn = i > 1 && i <= N && (i - 1) % 6 === 0; if (turn) { const o = a > w / 2 ? 150 : -150; g.bezierCurveTo(a + o, b, x + o, y, x, y); } else g.quadraticCurveTo((a + x) / 2, (b + y) / 2 - (i === 1 ? -40 : 8), x, y); } };
  g.lineCap = g.lineJoin = 'round'; for (const [c, l, dy] of [['#0004', 208, 9], ['#7d5630', 200, 0], ['#d8b27a', 180, 0]]) { g.save(); g.translate(0, dy); g.strokeStyle = c; g.lineWidth = l; road(); g.stroke(); g.restore(); }
  g.save(); g.globalAlpha = .3; for (let i = 0; i < 1500; i++) { const n = rand(0, N + 1), a = spot(Math.floor(n)), b = spot(Math.floor(n) + 1), t = n % 1; g.fillStyle = Math.random() < .5 ? '#8c6437' : '#f3dcae'; g.beginPath(); g.ellipse(X(mix(a[0], b[0], t) + rand(-.62, .62)), Z(mix(a[1], b[1], t) + rand(-.6, .6)), rand(3, 9), rand(2, 6), 0, 0, 7); g.fill(); } g.restore();
  for (const l of LINKS) trail(g, l.kind, ...at(l.from), ...at(l.to));
  for (const i in SHOPS) { const [x, y] = at(+i), q = SU[SHOPS[i]]; g.save(); g.translate(x, y); g.rotate(Math.sin(i * 2.7) * .07); g.fillStyle = '#0005'; g.beginPath(); g.roundRect(-59, -78, 128, 172, 15); g.fill(); g.fillStyle = q.color; g.strokeStyle = '#ffe3a0'; g.lineWidth = 7; g.beginPath(); g.roundRect(-64, -86, 128, 172, 15); g.fill(); g.stroke(); g.fillStyle = '#fff6e0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '104px Georgia,serif'; g.fillText(q.mark, 0, -20); g.font = '900 33px Cinzel,Georgia,serif'; g.fillText('SHOP', 0, 57); g.restore(); }
  for (let i = 1; i <= N; i++) { if (i in SHOPS) continue; const [x, y] = at(i), { r, s } = board[i].card, red = RED(s), cw = 128, ch = 172, l = LINKS.find(q => q.from === i); g.save(); g.translate(x, y); g.rotate(Math.sin(i * 2.7) * .07);
    g.fillStyle = '#0005'; g.beginPath(); g.roundRect(-cw / 2 + 5, -ch / 2 + 8, cw, ch, 15); g.fill(); g.fillStyle = '#fbf1dc'; g.strokeStyle = l ? PATHC[l.kind] : '#5a3a22'; g.lineWidth = l ? 11 : 3.5; g.beginPath(); g.roundRect(-cw / 2, -ch / 2, cw, ch, 15); g.fill(); g.stroke();
    g.fillStyle = red ? '#b92b2f' : '#231b2e'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 72px Cinzel,Georgia,serif'; g.fillText(L.face(r), 0, -33); g.font = '74px Georgia,serif'; g.fillText(SU[s].mark, 0, 42); if (l) { g.translate(56, -80); g.fillStyle = PATHC[l.kind]; g.strokeStyle = '#fff3dc'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 42, 0, 7); g.fill(); g.stroke(); BADGE[l.kind](g); } g.restore(); }
  g.strokeStyle = '#3a1f12'; g.lineWidth = 34; g.strokeRect(0, 0, w, h); g.strokeStyle = '#d9a441'; g.lineWidth = 6; g.strokeRect(27, 27, w - 54, h - 54);
  g.fillStyle = '#ffe3a0'; g.textAlign = 'center'; g.font = '900 78px Cinzel,Georgia,serif'; g.shadowColor = '#000'; g.shadowBlur = 12; g.fillText('Motley Stumble', w * .6, h - 150); g.font = '700 40px Cinzel,Georgia,serif'; g.fillStyle = '#fff3dc'; g.fillText('Last call. First one to bed wins.', w * .6, h - 84);
});
const top = mat({ roughness: .75 }), edge = mat({ color: '#a5784a' }), board = new T.Mesh(new T.BoxGeometry(W, .3, H), [edge, edge, top, edge, edge, edge]); board.position.y = -.16; board.castShadow = board.receiveShadow = true; S.add(board);

// ---------- cardboard ---------- a picture becomes a die-cut stand-up: brown edge, colored outline, white rim, the art
function cutout(img, size, color, { rim = 20, line = 17, sheets = 7, thick = .13, base = true } = {}) {
  const N = 512, pad = rim + line + 5, sc = (N - pad * 2) / Math.max(img.width, img.height), iw = img.width * sc, ih = img.height * sc, x = (N - iw) / 2, y = N - pad - ih;
  const sil = (c, r) => canvas(N, N, g => { const m = canvas(N, N, q => { q.drawImage(img, x, y, iw, ih); q.globalCompositeOperation = 'source-in'; q.fillStyle = c; q.fillRect(0, 0, N, N); }); for (let ring = r; ring > 0; ring -= 9) for (let a = 0; a < 36; a++) g.drawImage(m, Math.cos(a / 5.73) * ring, Math.sin(a / 5.73) * ring); g.drawImage(m, 0, 0); });
  const front = canvas(N, N, g => { g.drawImage(sil(color, rim + line), 0, 0); if (rim) g.drawImage(sil('#fff8ea', rim), 0, 0); g.drawImage(img, x, y, iw, ih); }), out = new T.Group(), body = new T.Group(), geo = new T.PlaneGeometry(size, size), o = { alphaTest: .5, alphaToCoverage: true, side: T.DoubleSide };
  const brown = mat({ map: tex(sil('#b98a58', rim + line)), ...o }), art = mat({ map: tex(front), roughness: .62, ...o });
  for (let i = 0; i <= sheets; i++) { const m = new T.Mesh(geo, i === 0 || i === sheets ? art : brown); m.position.set(0, size / 2 - size * 5 / N, (i / sheets - .5) * thick); m.castShadow = i % 3 === 0; body.add(m); }
  out.add(body); out.body = body;
  if (base) { const b = new T.Mesh(new T.CylinderGeometry(.5, .56, .16, 40), mat({ color, roughness: .45 })); b.position.y = .08; b.castShadow = b.receiveShadow = true; body.position.y = .08; out.add(b); }
  return out;
}
const scenery = {
  tavern: canvas(420, 380, g => { g.fillStyle = '#8a4a2e'; g.fillRect(50, 160, 320, 220); g.fillStyle = '#e9cfa0'; g.fillRect(64, 172, 292, 90); g.fillStyle = '#5a2c1a'; for (const x of [64, 128, 200, 272, 346]) g.fillRect(x, 170, 12, 210); g.fillRect(50, 258, 320, 12); g.beginPath(); g.moveTo(10, 172); g.lineTo(210, 14); g.lineTo(410, 172); g.fillStyle = '#3c2436'; g.fill(); g.strokeStyle = '#6a4358'; g.lineWidth = 6; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(210 - i * 36, 14 + i * 28); g.lineTo(210 + i * 36, 14 + i * 28); g.stroke(); } g.fillStyle = '#ffd35c'; for (const x of [88, 284]) { g.fillRect(x, 186, 44, 54); } g.strokeStyle = '#5a2c1a'; g.lineWidth = 5; for (const x of [88, 284]) { g.strokeRect(x, 186, 44, 54); g.beginPath(); g.moveTo(x + 22, 186); g.lineTo(x + 22, 240); g.stroke(); } g.fillStyle = '#2a130b'; g.beginPath(); g.arc(210, 312, 40, Math.PI, 0); g.rect(170, 312, 80, 68); g.fill(); g.fillStyle = '#d9a441'; g.beginPath(); g.arc(210, 108, 38, 0, 7); g.fill(); g.fillStyle = '#5a2c1a'; g.fillRect(192, 88, 30, 42); g.lineWidth = 7; g.beginPath(); g.arc(226, 108, 11, -1.4, 1.4); g.stroke(); g.fillStyle = '#fff8ea'; g.fillRect(189, 82, 36, 12); }),
  home: canvas(400, 380, g => { g.fillStyle = '#6a58b5'; g.fillRect(50, 160, 300, 220); g.beginPath(); g.moveTo(8, 176); g.lineTo(200, 14); g.lineTo(392, 176); g.fillStyle = '#322860'; g.fill(); g.fillStyle = '#ffdf86'; g.beginPath(); g.roundRect(92, 200, 216, 108, 12); g.fill(); g.strokeStyle = '#4a2412'; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); g.moveTo(118, 226); g.lineTo(118, 288); g.moveTo(118, 270); g.lineTo(282, 270); g.lineTo(282, 288); g.stroke(); g.fillStyle = '#c9402f'; g.beginPath(); g.roundRect(160, 240, 124, 28, 11); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(124, 238, 44, 24, 10); g.fill(); g.fillStyle = '#ffdf86'; g.beginPath(); g.arc(200, 110, 26, 0, 7); g.fill(); g.fillStyle = '#322860'; g.beginPath(); g.arc(210, 103, 23, 0, 7); g.fill(); }),
  goose: canvas(170, 180, g => { g.translate(72, 86); goose(g); }),
  wolf: canvas(260, 260, g => { g.fillStyle = '#4d5563'; g.beginPath(); g.moveTo(30, 96); g.lineTo(44, 8); g.lineTo(100, 58); g.lineTo(160, 58); g.lineTo(216, 8); g.lineTo(230, 96); g.lineTo(252, 142); g.lineTo(206, 176); g.lineTo(166, 244); g.lineTo(94, 244); g.lineTo(54, 176); g.lineTo(8, 142); g.closePath(); g.fill(); g.fillStyle = '#aab2bd'; g.beginPath(); g.moveTo(52, 150); g.lineTo(106, 128); g.lineTo(130, 96); g.lineTo(154, 128); g.lineTo(208, 150); g.lineTo(160, 236); g.lineTo(100, 236); g.fill(); g.fillStyle = '#ffd43b'; for (const f of [-1, 1]) { g.beginPath(); g.moveTo(130 + f * 26, 118); g.lineTo(130 + f * 72, 96); g.lineTo(130 + f * 60, 126); g.fill(); } g.fillStyle = '#1b1e26'; for (const f of [-1, 1]) { g.beginPath(); g.arc(130 + f * 52, 113, 6, 0, 7); g.fill(); } g.beginPath(); g.ellipse(130, 158, 23, 15, 0, 0, 7); g.fill(); g.fillStyle = '#6d1420'; g.beginPath(); g.moveTo(88, 184); g.quadraticCurveTo(130, 202, 172, 184); g.lineTo(152, 228); g.lineTo(108, 228); g.fill(); g.fillStyle = '#fff'; for (const x of [96, 116, 144, 164]) { g.beginPath(); g.moveTo(x - 9, 187); g.lineTo(x + 9, 188); g.lineTo(x, 212); g.fill(); } }),
  tree: canvas(240, 320, g => { g.fillStyle = '#6b4020'; g.fillRect(104, 250, 32, 70); [[230, 285, 112], [170, 215, 92], [105, 150, 70]].forEach(([, b, r], i) => { g.fillStyle = ['#24564a', '#2d6b58', '#3a8068'][i]; g.beginPath(); g.moveTo(120, b - 118); g.lineTo(120 + r, b); g.lineTo(120 - r, b); g.fill(); }); }),
};
const put = (o, x, z) => { o.position.set(x, 0, z); S.add(o); return o; };
put(cutout(scenery.tavern, 3.5, '#d9a441', { rim: 13, line: 8, base: false, thick: .16 }), -4.75, 11.25); put(cutout(scenery.home, 3.2, '#d9a441', { rim: 13, line: 8, base: false, thick: .16 }), -4.2, -10.75);
const wolves = [0, 1, 2].map(() => { const w = put(cutout(scenery.wolf, 1.35, '#c23a2c', { rim: 14, line: 12, base: false }), 0, 0); w.visible = false; return w; }), bird = put(cutout(scenery.goose, 1.3, '#ee8a2c', { rim: 14, line: 10, base: false }), 0, 0); bird.visible = false;
for (const [x, z, s] of [[1.6, -10.5, 1.5], [3.2, -10.9, 2], [5, -10.4, 1.7], [-.6, -11, 1.3], [5.8, 10.4, 1.3]]) put(cutout(scenery.tree, s, '#e8d3a4', { rim: 12, line: 0, base: false, sheets: 5 }), x, z);
// a candle, for the light
const candle = new T.Group(), wax = new T.Mesh(new T.CylinderGeometry(.62, .7, 2.3, 28), mat({ color: '#f5e6c0', emissive: '#a8622a', emissiveIntensity: .35 })), flame = new T.Mesh(new T.SphereGeometry(.2, 16, 16), new T.MeshBasicMaterial({ color: '#ffe08a', toneMapped: false })), dish = new T.Mesh(new T.CylinderGeometry(1.25, 1, .25, 32), mat({ color: '#a07a3a', metalness: .6, roughness: .35 }));
wax.position.y = 1.15; flame.position.y = 2.68; flame.scale.set(.8, 1.9, .8); wax.castShadow = dish.castShadow = true; candle.add(dish, wax, flame); const glow = new T.PointLight('#ffa84a', 70, 26, 1.7); glow.position.y = 3.6; candle.add(glow); candle.position.set(8.4, -.25, -3.5); S.add(candle); const glow2 = new T.PointLight('#ffb25a', 45, 22, 1.7); glow2.position.set(-9, 4.5, 6); S.add(glow2);

// ---------- dice ----------
const PIP = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }, FACES = [3, 4, 1, 6, 2, 5], NORM = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], D = .98;
const dieMat = FACES.map(n => mat({ roughness: .28, map: tex(canvas(256, 256, g => { g.fillStyle = '#fbf0d8'; g.fillRect(0, 0, 256, 256); for (const p of PIP[n]) { const x = 58 + (p % 3) * 70, y = 58 + Math.floor(p / 3) * 70, q = g.createRadialGradient(x, y + 7, 4, x, y, 25); q.addColorStop(0, n === 1 ? '#d8402f' : '#4b3a3a'); q.addColorStop(1, n === 1 ? '#8f1f18' : '#1c1212'); g.fillStyle = q; g.beginPath(); g.arc(x, y, n === 1 ? 34 : 23, 0, 7); g.fill(); } })) }));
const newDie = () => { const d = new T.Mesh(new RoundedBoxGeometry(D, D, D, 5, .15), dieMat.map(m => m.clone())); d.castShadow = true; d.visible = false; S.add(d); return d; }, dice = [0, 1, 2, 3].map(newDie);
const cup = new T.Group(); { const c = new T.Mesh(new T.LatheGeometry([[0, 0], [.85, 0], [.92, .1], [1.02, 1.9], [1.12, 2], [1.02, 2.06], [.93, 1.95], [.82, .15], [0, .15]].map(p => new T.Vector2(...p)), 40), mat({ color: '#6e2f1d', roughness: .55, side: T.DoubleSide })); c.castShadow = true; const b = new T.Mesh(new T.TorusGeometry(.985, .045, 10, 40), mat({ color: '#d9a441', metalness: .6, roughness: .3 })); b.rotation.x = Math.PI / 2; b.position.y = 1.35; cup.add(c, b); cup.visible = false; cup.scale.setScalar(.72); S.add(cup); }
const support = q => { const e = new T.Matrix4().makeRotationFromQuaternion(q).elements; return (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) * (D / 2 - .09) + .09; };
const HOPS = [[0, .3, 0], [.3, .56, .95], [.56, .72, .34], [.72, .82, .09]];
// a throw: it lands on n every time. The tumble is worked backwards from the way it has to end up
function toss(d, n, from, to, floor = 0) {
  const up = new T.Vector3(...NORM[FACES.indexOf(n)]), end = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), rand(-.7, .7)).multiply(new T.Quaternion().setFromUnitVectors(up, new T.Vector3(0, 1, 0))), dir = new T.Vector3(to.x - from.x, 0, to.z - from.z).normalize(), ax = new T.Vector3(dir.z, rand(-.35, .35), -dir.x).normalize(), turns = calm ? 2 : rand(13, 17), dur = rand(1.5, 1.75), q = new T.Quaternion(); let hit = 0; d.visible = true;
  return anim(dur, t => { d.quaternion.copy(q.setFromAxisAngle(ax, -turns * (1 - t) ** 2.1)).multiply(end); const s = 1 - (1 - t) ** 2, h = HOPS.findIndex(p => t < p[1]); let y = 0; if (h === 0) y = (from.y - floor) * (1 - (t / .3) ** 2); else if (h > 0) { const p = HOPS[h], u = (t - p[0]) / (p[1] - p[0]); y = p[2] * 4 * u * (1 - u); } if ((h < 0 ? 4 : h) > hit) { hit = h < 0 ? 4 : h; thud(190 - hit * 12, .5 / hit); } d.position.set(mix(from.x, to.x, s), floor + y + support(d.quaternion), mix(from.z, to.z, s)); });
}
const acts = new Set(), anim = (dur, fn) => new Promise(r => acts.add({ t: 0, dur, fn, r }));

// ---------- the game wheel ----------
const GAMES = L.GAME_IDS.map(g => g === 'poker' ? 'Showdown' : L.GAMES[g].name.replace("'", '\u2019')), WX = 30;
const wheel = new T.Group(), disc = new T.Group(); {
  const cols = ['#c9402f', '#f3e4c3', '#2f6b58', '#d9a441', '#6a58b5', '#f3e4c3', '#2f5a86', '#d9a441'], n = GAMES.length;
  const art = canvas(1024, 1024, g => { g.translate(512, 512); GAMES.forEach((t, i) => { const a = i / n * Math.PI * 2 - Math.PI / 2; g.fillStyle = cols[i]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 512, a - Math.PI / n, a + Math.PI / n); g.fill(); g.strokeStyle = '#3a1f12'; g.lineWidth = 8; g.stroke(); g.save(); g.rotate(a); g.fillStyle = [1, 3, 5, 7].includes(i) ? '#3a1f12' : '#fff3dc'; g.font = '900 47px Cinzel,Georgia,serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; const w = t.split(' '), two = t.length > 11 && w.length > 1; if (two) { const m = Math.ceil(w.length / 2); g.fillText(w.slice(0, m).join(' '), 462, -27); g.fillText(w.slice(m).join(' '), 462, 27); } else g.fillText(t, 462, 0); g.restore(); }); });
  const f = new T.Mesh(new T.CircleGeometry(3, 72), mat({ map: tex(art), roughness: .6 })); f.position.z = .21; f.receiveShadow = true; const rimM = mat({ color: '#6b3c20', roughness: .5 }), back = new T.Mesh(new T.CylinderGeometry(3.05, 3.05, .4, 72), rimM); back.rotation.x = Math.PI / 2; const rim = new T.Mesh(new T.TorusGeometry(3.08, .17, 14, 72), rimM); rim.position.z = .2; back.castShadow = rim.castShadow = true; disc.add(f, back, rim);
  for (let i = 0; i < n; i++) { const a = (i + .5) / n * Math.PI * 2, p = new T.Mesh(new T.CylinderGeometry(.075, .075, .4, 14), mat({ color: '#e0b04a', metalness: .7, roughness: .25 })); p.rotation.x = Math.PI / 2; p.position.set(Math.sin(a) * 3.08, Math.cos(a) * 3.08, .42); p.castShadow = true; disc.add(p); }
  const hub = new T.Mesh(new T.SphereGeometry(.42, 24, 24), mat({ color: '#d9a441', metalness: .7, roughness: .3 })); hub.position.z = .24; hub.scale.z = .5; disc.add(hub); disc.position.y = 4;
  const post = new T.Mesh(new T.BoxGeometry(.7, 4.4, .4), rimM), foot = new T.Mesh(new T.BoxGeometry(4.4, .35, 2), rimM); post.position.set(0, 1.8, -.5); foot.position.y = -.15; post.castShadow = foot.castShadow = true; wheel.add(disc, post, foot);
} const tongue = new T.Mesh(new T.ConeGeometry(.24, .85, 4), mat({ color: '#c9402f', roughness: .4 })), pivot = new T.Group(); tongue.rotation.x = Math.PI; tongue.position.y = -.4; tongue.castShadow = true; pivot.add(tongue); pivot.position.set(0, 7.68, .46); wheel.add(pivot); wheel.position.set(WX, 0, 0); S.add(wheel); const wl = new T.PointLight('#ffb25a', 60, 20, 1.6); wl.position.set(WX - 3, 6, 7); S.add(wl);

// ---------- the dice tray ---------- for the dice games: felt in a wooden box, off to the side of the board
const TX = -30, tray = new T.Group(); {
  const felt = tex(canvas(256, 256, g => { g.fillStyle = '#1d6b49'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 5000; i++) { g.fillStyle = Math.random() < .5 ? '#ffffff0b' : '#0000001a'; g.fillRect(rand(0, 256), rand(0, 256), 2, 2); } }));
  const f = new T.Mesh(new T.BoxGeometry(8.4, .2, 4.6), mat({ map: felt, roughness: 1 })), w = mat({ color: '#7a4526', roughness: .5 }); f.receiveShadow = true; tray.add(f);
  for (const [x, z, a, c] of [[0, -2.45, 9, .4], [0, 2.45, 9, .4], [-4.4, 0, .4, 4.6], [4.4, 0, .4, 4.6]]) { const m = new T.Mesh(new T.BoxGeometry(a, .75, c), w); m.position.set(x, .2, z); m.castShadow = m.receiveShadow = true; tray.add(m); }
  tray.position.set(TX, -.2, 0); S.add(tray); const l = new T.PointLight('#ffb25a', 40, 18, 1.6); l.position.set(TX + 4, 5, 3); S.add(l);
}

// ---------- the players ----------
const near = (p, dx, dz) => new T.Vector3(p.o.position.x + dx, 0, p.o.position.z + dz), CROWD = [[1.35, .85], [2.6, .6], [3.85, .85], [5.1, .6]], PILE = [[0, .3], [.95, .7], [-.9, .75], [.05, 1.2]], cache = {};
let P = [], look = { x: 0, z: 0 }, view = 'board', on = 0;
// one player to a space, but the tavern and bed hold everyone
const home = i => { const at = Math.min(P[i].at, N + 1), [x, z] = spot(at), k = at === 0 || at > N ? P.filter((p, j) => j < i && Math.min(p.at, N + 1) === at).length : 0; if (at && at <= N) return [x, z + .2]; const o = (at ? PILE : CROWD)[at ? k : i]; return [x + o[0], z + o[1]]; };
const set = i => { const [x, z] = home(i); P[i].o.position.set(x, 0, z); };
const face2 = async (p, left) => { const to = left ? Math.PI : 0; if (p.face === to) return; const f = p.face; p.face = to; await anim(.28, t => { p.o.body.rotation.y = mix(f, to, ease(t)); }); };
const jump = (o, x, z, h, d) => { const a = o.position.clone(), way = Math.sign(x - a.x) || 1, f = o.body.rotation.y > 1 ? -1 : 1; return anim(d, t => { o.position.set(mix(a.x, x, t), h * 4 * t * (1 - t), mix(a.z, z, t)); o.body.rotation.z = -way * f * Math.sin(t * Math.PI) * .2; o.scale.set(1 + .06 * Math.cos(t * 6.28), 1 - .07 * Math.cos(t * 6.28), 1); }).then(() => { thud(110, .16); o.scale.set(1, 1, 1); }); };
const wobble = o => anim(.55, t => { o.body.rotation.z = Math.sin(t * 19) * .17 * (1 - t); });
// moves p to space n along the printed path. pose(t) adds the acting
async function ride(p, n, dur, pose) { p.at = n; const [x, z] = home(P.indexOf(p)), a = p.o.position.clone(), b = p.o.body; await anim(dur, t => { const u = ease(t); p.o.position.set(mix(a.x, x, u), 0, mix(a.z, z, u)); pose(t, b, p.o); }); p.o.position.set(x, 0, z); b.rotation.set(0, p.face, 0); thud(100, .4, .12); await wobble(p.o); }
const lie = async p => { p.down = true; const b = p.o.body; await anim(.5, t => { b.rotation.x = -1.42 * t * t; }); thud(90, .3, .1); };
// how each special space is acted: [seconds, pose(t, body, whole, player)]
const POSE = {
  ladder: [1.6, (t, b, o) => { o.position.y = Math.abs(Math.sin(t * 20)) * .16; b.rotation.z = Math.sin(t * 20) * .13; }],
  cart: [1.7, (t, b, o) => { o.position.y = .12 + Math.abs(Math.sin(t * 34)) * .06; b.rotation.z = Math.sin(t * 34) * .05 - .12 * Math.sin(t * Math.PI); }],
  mud: [1.4, (t, b, o, p) => { b.rotation.x = -1.2 * Math.sin(Math.min(1, t * 1.15) * Math.PI); b.rotation.y = p.face + t * Math.PI * 4; }],
  rock: [1.8, (t, b, o) => { o.position.y = Math.abs(Math.sin(t * Math.PI * 4)) * .7 * (1 - t); b.rotation.z = t * Math.PI * 8; }],
  woods: [2, (t, b, o) => { o.position.y = Math.abs(Math.sin(t * 22)) * .28; b.rotation.z = Math.sin(t * 22) * .1; }],
  goose: [1.6, (t, b, o) => { o.position.y = Math.abs(Math.sin(t * 26)) * .4; b.rotation.z = Math.sin(t * 26) * .2; bird.position.set(o.position.x + 1.15, Math.abs(Math.cos(t * 26)) * .3, o.position.z - .15); }],
};
const traps = [], trapArt = K.pic('1faa4'); let shaking = false;
function cupAt() { if (view === 'tray') { cup.position.set(TX + 3, .6, 1.5); return 1; } const { x, z } = P[on].o.position, s = x > 0 ? 1 : -1; cup.position.set(x + s * 1.15, .55, z + 2.7); return s; }
const tint = (d, c) => d.material.forEach(m => m.color.set(c || '#ffffff'));

const TB = window.STUMBLE_TABLE = {
  // the printed board for this match, and the four players at the tavern
  board(st) { if (top.map) top.map.dispose(); top.map = tex(boardArt(st.board)); top.needsUpdate = true; },
  async seat(list) {
    P.forEach(p => S.remove(p.o)); P = [];
    for (const c of list) { const k = c.id + c.color, o = cache[k] || (cache[k] = cutout(await load('art/' + c.art + '.webp'), 1.95, c.color)); o.body.rotation.set(0, 0, 0); S.add(o); P.push({ o, name: c.name, at: 0, face: 0, down: false }); }
    P.forEach((_, i) => set(i)); this.traps([]); on = 0;
  },
  view(v) { view = v; dice.forEach(d => { d.visible = false; }); look.x = look.z = 0; }, get now() { return view; },
  focus(i) { on = i; look.x = look.z = 0; },
  // hop space by space to space n
  async walk(i, n) {
    const p = P[i], d = n - p.at > 8 ? .19 : .27;
    while (p.at < n && p.at <= N) { const [x] = spot(p.at), [x2, z2] = spot(++p.at); await face2(p, x2 < x - .3); const q = p.at === n || p.at > N ? home(i) : [x2, z2 + .2]; await jump(p.o, q[0], q[1], .75, d); }
    p.at = n; await wobble(p.o);
  },
  // thrown through the air to space n, by a player or an item
  async fling(i, n) { const p = P[i], a = p.o.position.clone(); thud(120, .8, .16); p.at = n; const [x, z] = home(i); await anim(.8, t => { p.o.position.set(mix(a.x, x, t), 1.7 * 4 * t * (1 - t), mix(a.z, z, t)); p.o.body.rotation.z = t * Math.PI * 4; }); p.o.body.rotation.z = 0; thud(90, .5, .14); await wobble(p.o); },
  async swap(i, j) { [P[i].at, P[j].at] = [P[j].at, P[i].at]; await Promise.all([i, j].map(k => { const [x, z] = home(k); return jump(P[k].o, x, z, 1.6, .9); })); },
  shake: i => wobble(P[i].o),
  // a special space's path
  async follow(i, l) {
    const p = P[i]; if (l.kind === 'goose') { bird.visible = true; bird.position.copy(near(p, 1.1, -.2)); await jump(bird, p.o.position.x + .9, p.o.position.z - .1, .5, .4); await wait(.4); }
    const [d, f] = POSE[l.kind]; await ride(p, l.to, d, (t, b, o) => f(t, b, o, p)); bird.visible = false;
  },
  async wolves(i) {
    const p = P[i], { x, z } = p.o.position; await Promise.all(wolves.map(async (w, k) => { await wait(k * .16); w.visible = true; w.position.set(x + [-2.6, 2.6, .3][k], 0, z + [-.6, -.7, -1.6][k]); await jump(w, x + [-1.15, 1.15, .1][k], z + [-.2, -.25, -.75][k], .7, .4); }));
    await anim(1, t => { p.o.body.rotation.z = Math.sin(t * 42) * .24; wolves.forEach((w, k) => { w.position.y = Math.abs(Math.sin(t * 20 + k)) * .22; }); }); p.o.body.rotation.z = 0; await lie(p); await wait(1); wolves.forEach(w => { w.visible = false; });
  },
  lie: i => lie(P[i]),
  async wake(i) { const p = P[i]; if (!p.down) return; p.down = false; await anim(.45, t => { p.o.body.rotation.x = -1.42 * (1 - ease(t)); }); p.o.body.rotation.x = 0; await wobble(p.o); },
  traps(list) { while (traps.length) S.remove(traps.pop()); for (const n of list) { const [x, z] = spot(n), m = cutout(trapArt, .95, '#c23a2c', { rim: 14, line: 12, base: false, sheets: 4 }); m.position.set(x + .5, .02, z + .5); m.rotation.x = -.5; S.add(m); traps.push(m); } },
  // the cup: shake it, then throw. values: what the dice show. colors: a tint for each, for dice that belong to players
  shakeCup() { shaking = true; dice.forEach(d => { d.visible = false; }); cup.visible = true; },
  async throwDice(values, colors) {
    if (!shaking) { this.shakeCup(); await wait(.55); } shaking = false; const s = cupAt(), t = view === 'tray', c = cup.position.clone(), o = t ? null : P[on].o.position, lim = (v, m) => Math.max(-m, Math.min(m, v));
    anim(.3, u => { cup.rotation.set(-u * 1.5, 0, s * u * .7); }).then(() => { cup.visible = false; cup.rotation.set(0, 0, 0); }); await wait(.13);
    await Promise.all(values.map((v, k) => { tint(dice[k], colors && colors[k]); const to = t ? new T.Vector3(TX + (k - (values.length - 1) / 2) * 1.6 + rand(-.12, .12), 0, rand(-.45, .2)) : new T.Vector3(lim(lim(o.x - s * 1.5, 4.2) - s * k * 1.35, 5.6), 0, o.z + 1.45 + (k ? .5 : 0)); return toss(dice[k], v, new T.Vector3(c.x - s * k * .4, 1.9, c.z - .6), to, t ? -.1 : 0); }));
  },
  // a special space's badge as a picture, the same one that is printed on the board
  badge: kind => canvas(100, 100, g => { g.fillStyle = PATHC[kind]; g.strokeStyle = '#fff3dc'; g.lineWidth = 5; g.beginPath(); g.arc(50, 50, 46, 0, 7); g.fill(); g.stroke(); g.translate(50, 50); BADGE[kind](g); }),
  hideCup() { shaking = false; cup.visible = false; },
  hideDice() { dice.forEach(d => { d.visible = false; }); },
  // the wheel stops on game k
  async spin(k) { const n = GAMES.length, two = Math.PI * 2, a0 = disc.rotation.z % two, a1 = k / n * two + rand(-.3, .3) - two * 6; let peg = null; await anim(calm ? 1.2 : 5, t => { const e = 1 - (1 - t) ** 3.2; disc.rotation.z = mix(a0, a1, e); const q = Math.floor(disc.rotation.z / (two / n) + .5); if (peg !== null && q !== peg) { pivot.rotation.z = .5; thud(330, .22, .03); } peg = q; }); },
  // how much of the screen the panels cover, so the action stays in the middle of what is left
  margin: { top: 100, bottom: 190 }, wide: 2,
};
let drag = null; gl.onpointerdown = e => { drag = [e.clientX, e.clientY]; }; gl.onpointerup = () => { drag = null; };
gl.onpointermove = e => { if (!drag || !e.buttons) return; look.x = Math.max(-1, Math.min(1, look.x - (e.clientX - drag[0]) / 260)); look.z = Math.max(-1, Math.min(1, look.z - (e.clientY - drag[1]) / 260)); drag = [e.clientX, e.clientY]; };
const eye = new T.Vector3(0, 30, 26), aim = new T.Vector3(0, 0, 2), wantE = new T.Vector3(), wantA = new T.Vector3(); let vw = 0, vh = 0, last = 0, off = 0;
function frame(now) {
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000)), w = innerWidth, h = innerHeight; last = now; if (w !== vw || h !== vh) { vw = w; vh = h; R.setSize(w, h, false); cam.aspect = w / h; }
  const step = dt * 1.7 / K.pause(); for (const a of [...acts]) { a.t = Math.min(1, a.t + step / a.dur); a.fn(a.t); if (a.t >= 1) { acts.delete(a); a.r(); } }
  if (document.body.dataset.cover !== '1' && K.FAST < 5) {
    const free = Math.max(.14, 1 - (TB.margin.top + TB.margin.bottom) / h), tall = Math.max(1, .62 / cam.aspect) * Math.max(1, .6 / Math.max(.4, free)), p = P[on] && P[on].o.position;
    if (view === 'wheel') { const d = Math.max(1, .7 / cam.aspect, .82 / free); wantA.set(WX, 3.9, 0); wantE.set(WX - 1.2, 5, 12.4 * d); } else if (view === 'tray') { const u = 2 * Math.tan(cam.fov * Math.PI / 360) * 10.3, d = Math.max((TB.wide > 2 ? 7.2 : 4.4) / (u * cam.aspect), 2.7 / (u * free), .5); wantA.set(TX, 0, 0); wantE.set(TX, 8.8 * d, 4.4 * d); }
    else if (view === 'whole' || !p) { const d = Math.max(1, .56 / cam.aspect, .74 / free); wantA.set(0, 0, .2); wantE.set(look.x * 4, 28 * d, 17 * d); } else { wantA.set(p.x * .92, .6, p.z + .4); wantE.set(p.x * .92 + look.x * 6, (6.6 + look.z * 2.5) * tall, p.z + .4 + 9 * tall); }
    const k = calm || eye.distanceTo(wantE) > 45 ? 1 : 1 - Math.exp(-dt * 3.4); eye.lerp(wantE, k); aim.lerp(wantA, k); cam.position.copy(eye); cam.lookAt(aim); key.target.position.set(aim.x, 0, aim.z); key.position.set(aim.x - 7, 16, aim.z + 7);
    off = mix(off, (TB.margin.bottom - TB.margin.top) / 2, 1 - Math.exp(-dt * 6)); cam.setViewOffset(w, h, 0, off, w, h);
    if (shaking) { cupAt(); const t = now / 1000; cup.position.x += Math.sin(t * 34) * .16; cup.position.y += Math.abs(Math.sin(t * 27)) * .28; cup.rotation.z = Math.sin(t * 31) * .3; if (Math.random() < dt * 16) thud(rand(260, 420), .16, .04); }
    pivot.rotation.z *= Math.exp(-dt * 13); const fl = calm ? 1 : 1 + Math.sin(now / 90) * .05 + Math.sin(now / 37) * .04; glow.intensity = 70 * fl; flame.scale.y = 1.9 * fl; R.render(S, cam);
  }
  requestAnimationFrame(frame);
}
await Promise.race([document.fonts.load('900 40px Cinzel'), new Promise(r => setTimeout(r, 1500))]).catch(() => {}); await trapArt.decode().catch(() => {}); requestAnimationFrame(frame);
