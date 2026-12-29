// The picture part of the icon maker: the icon a card has, large and in its colors (before), and the finished one made small for the game (small).
// Shared by card-check (cards players made) and card-random. Nothing here talks to an AI: make.ts does.
import decode, { init as decInit } from 'npm:@jsquash/webp@1.5.0/decode.js';
import encode, { init as encInit } from 'npm:@jsquash/webp@1.5.0/encode.js';

// The large originals (tools/mint-art.py), the pictures of their parts and the two .wasm files, on the branch mint-art, at a fixed commit.
export const ART = ['https://raw.githubusercontent.com/Rustonian/pokermon/6df23d46168d6031915eacca51f4e2de10d139b9/', 'https://cdn.jsdelivr.net/gh/Rustonian/pokermon@6df23d46168d6031915eacca51f4e2de10d139b9/'];
export type Img = { data: Uint8ClampedArray; width: number; height: number };
export type Look = { icon: string; tint?: number; hair?: number; accent?: number };
export type Load = (name: string) => Promise<Uint8Array>;
export const load: Load = async name => {
  let bad = '';
  for (const at of ART) try { const r = await fetch(at + name, { signal: AbortSignal.timeout(12000) }); if (r.ok) return new Uint8Array(await r.arrayBuffer()); bad = String(r.status); } catch (e) { bad = String((e as Error).message || e); }
  throw new Error(`The original picture ${name} did not load (${bad.slice(0, 80)}).`);
};

// deno-lint-ignore no-explicit-any
const G = globalThis as any;
if (!G.ImageData) G.ImageData = class { data: Uint8ClampedArray; width: number; height: number; constructor(d: Uint8ClampedArray, w: number, h?: number) { this.data = d; this.width = w; this.height = h || d.length / 4 / w; } };
let ready: Promise<void> | null = null;
function codecs(get: Load) {
  return ready ||= (async () => {
    const [d, e] = await Promise.all(['webp_dec.wasm', 'webp_enc_simd.wasm'].map(async n => await WebAssembly.compile(await get(n) as BufferSource)));
    await decInit(d); await encInit(e);
  })().catch(e => { ready = null; throw e; });
}
const bytes = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
// deno-lint-ignore no-explicit-any
const read = async (u: Uint8Array): Promise<Img> => await decode(bytes(u)) as any;
// deno-lint-ignore no-explicit-any
const write = async (i: Img, quality: number) => new Uint8Array(await encode(i as any, { quality, method: 3 }));

const SKIN = /[\u{1F3FB}-\u{1F3FF}]/u;
// the name of an icon's picture: 1f981-mint, or 1f9b8-200d-2640-mint-4 in the fourth skin tone
export function codeOf(icon: string): { base: string; file: string } {
  const tone = SKIN.exec(icon), base = Array.from(icon.replace(/\ufe0f|[\u{1F3FB}-\u{1F3FF}]/gu, ''), c => c.codePointAt(0)!.toString(16)).join('-') + '-mint';
  return { base, file: base + (tone ? '-' + (tone[0].codePointAt(0)! - 0x1F3FA) : '') };
}

// paint() of emoji.js, which draws the same card on every device: tests/run.js checks that both give the same pixels.
export const PAINT = ['#e0282e', '#f5821f', '#f9c62b', '#3fae49', '#16a5a0', '#2f7fe6', '#8347d6', '#f060a8', '#8a5230', '#2b2830', '#8f9099', '#f3f1f6'];
// deno-lint-ignore-file no-var
function lab(r: number, g: number, b: number) { // sRGB 0 to 255 to OKLab
  var l = LIN[r], m = LIN[g], s = LIN[b], x = Math.cbrt(.4122214708 * l + .5363325363 * m + .0514459929 * s), y = Math.cbrt(.2119034982 * l + .6806995451 * m + .1073969566 * s), z = Math.cbrt(.0883024619 * l + .2817188376 * m + .6299787005 * s);
  return [.2104542553 * x + .793617785 * y - .0040720468 * z, 1.9779984951 * x - 2.428592205 * y + .4505937099 * z, .0259040371 * x + .7827717662 * y - .8086757660 * z];
}
var LIN: number[] = []; for (var li = 0; li < 256; li++) { var lv = li / 255; LIN.push(lv <= .04045 ? lv / 12.92 : Math.pow((lv + .055) / 1.055, 2.4)); }
var gam = function (v: number) { return v <= 0 ? 0 : v >= 1 ? 255 : 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055); };
// px: the picture's pixels, parts: which pixel is main color, hair or accent (red, green, blue), want: a color number for each, 0 for as it is.
// Every part keeps its light and shade and moves to the new color as a whole, so any icon can be any color, black and white too.
export function paint(px: Uint8ClampedArray, parts: Uint8ClampedArray, want: number[]) {
  var n = px.length, ok = new Float32Array(n), k, i, w;
  for (i = 0; i < n; i += 4) { var o = lab(px[i], px[i + 1], px[i + 2]); ok[i] = o[0]; ok[i + 1] = o[1]; ok[i + 2] = o[2]; }
  var to: { k: number; L: number; C: number; t: number[]; s: number }[] = [];
  for (k = 0; k < 3; k++) {
    if (!want[k]) continue;
    var W = 0, Lm = 0, Cm = 0;
    for (i = 0; i < n; i += 4) { w = parts[i + k] > 128 && px[i + 3] > 200 ? 1 : 0; if (w) { W++; Lm += ok[i]; Cm += Math.hypot(ok[i + 1], ok[i + 2]); } }
    if (!W) continue;
    var h = PAINT[want[k] - 1], t = lab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));
    to.push({ k: k, L: Lm / W, C: Cm / W, t: t, s: t[0] < .35 ? .6 : t[0] > .9 ? .75 : .9 });
  }
  for (i = 0; i < n; i += 4) {
    if (!px[i + 3]) continue;
    var L = 0, A = 0, B = 0, sum = 0;
    for (k = 0; k < to.length; k++) {
      var p = to[k]; w = parts[i + p.k] / 255; w = w < .08 ? 0 : w; if (!w) continue;
      var c = p.C > .045 ? Math.min(1.2, Math.max(.35, Math.hypot(ok[i + 1], ok[i + 2]) / p.C)) : 1;
      var nl = Math.max(.12, Math.min(.99, p.t[0] + (ok[i] - p.L) * p.s));
      L += w * nl; A += w * p.t[1] * c; B += w * p.t[2] * c; sum += w;
    }
    if (!sum) continue;
    if (sum > 1) { L /= sum; A /= sum; B /= sum; sum = 1; }
    L += (1 - sum) * ok[i]; A += (1 - sum) * ok[i + 1]; B += (1 - sum) * ok[i + 2];
    var x = L + .3963377774 * A + .2158037573 * B, y = L - .1055613458 * A - .0638541728 * B, z = L - .0894841775 * A - 1.291485548 * B; x = x * x * x; y = y * y * y; z = z * z * z;
    px[i] = gam(4.0767416621 * x - 3.3077115913 * y + .2309699292 * z); px[i + 1] = gam(-1.2684380046 * x + 2.6097574011 * y - .3413193965 * z); px[i + 2] = gam(-.0041960863 * x - .7034186147 * y + 1.707614701 * z);
  }
}
// half the picture, each pixel the average of four: painting is the slow part, and a function may only compute for two seconds
export function half(im: Img): Img {
  const W = im.width >> 1, H = im.height >> 1, s = im.data, out = new Uint8ClampedArray(W * H * 4), R = im.width * 4;
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    const a = y * 2 * R + x * 8, b = a + 4, c = a + R, d = c + 4, A = s[a + 3], B = s[b + 3], C = s[c + 3], D = s[d + 3], n = A + B + C + D;
    if (n) { for (let k = 0; k < 3; k++) out[o + k] = (s[a + k] * A + s[b + k] * B + s[c + k] * C + s[d + k] * D) / n; out[o + 3] = n / 4; }
  }
  return new G.ImageData(out, W, H);
}
// the icon as the card shows it: 1024 as it is, 512 when it has colors of its own
export async function before(d: Look, get: Load = load): Promise<Uint8Array> {
  const { base, file } = codeOf(d.icon), want = [d.tint || 0, d.hair || 0, d.accent || 0];
  const art = await get(file + '.webp');
  if (!want.some(Boolean)) return art;
  const [parts] = await Promise.all([get(base + '-parts.webp'), codecs(get)]);
  const a = half(await read(art)), p = await read(parts);
  paint(a.data, grow(p, a.width, a.height), want);
  return await write(a, 88);
}
// the small picture of the parts, stretched smoothly
export function grow(p: Img, W: number, H: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4), fx = p.width / W, fy = p.height / H, x0 = new Int32Array(W), x1 = new Int32Array(W), wx = new Float32Array(W);
  for (let x = 0; x < W; x++) { const s = Math.max(0, Math.min(p.width - 1, (x + .5) * fx - .5)); x0[x] = Math.floor(s); x1[x] = Math.min(p.width - 1, x0[x] + 1); wx[x] = s - x0[x]; }
  for (let y = 0; y < H; y++) {
    const s = Math.max(0, Math.min(p.height - 1, (y + .5) * fy - .5)), ya = Math.floor(s), yb = Math.min(p.height - 1, ya + 1), v = s - ya;
    for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, u = wx[x];
      for (let c = 0; c < 3; c++) { const f = (q: number, r: number) => p.data[(r * p.width + q) * 4 + c]; out[o + c] = (f(x0[x], ya) * (1 - u) + f(x1[x], ya) * u) * (1 - v) + (f(x0[x], yb) * (1 - u) + f(x1[x], yb) * u) * v; } }
  }
  return out;
}
// Cuts the empty edge off a finished picture, centers it in a square and makes it `size` pixels: what the game loads.
export function shrink(im: Img, size: number): Img {
  let l = im.width, r = -1, t = im.height, b = -1;
  for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) if (im.data[(y * im.width + x) * 4 + 3] > 24) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  if (r < 0) throw new Error('The picture is empty.');
  if ((r - l + 1) * (b - t + 1) === im.width * im.height && [0, im.width - 1, (im.height - 1) * im.width, im.height * im.width - 1].every(i => im.data[i * 4 + 3] > 250)) throw new Error('The picture has a background.');
  const side = Math.max(r - l + 1, b - t + 1) * 1.03, sx = (l + r + 1 - side) / 2, sy = (t + b + 1 - side) / 2, k = side / size, out = new Uint8ClampedArray(size * size * 4);
  const D = im.data, W = im.width, H = im.height;
  for (let y = 0; y < size; y++) { // the average of every pixel under this one, colors weighted by how solid they are
    const j0 = Math.floor(sy + y * k), j1 = Math.ceil(sy + (y + 1) * k), ja = Math.max(0, j0), jb = Math.min(H, j1);
    for (let x = 0; x < size; x++) {
      const i0 = Math.floor(sx + x * k), i1 = Math.ceil(sx + (x + 1) * k), ia = Math.max(0, i0), ib = Math.min(W, i1);
      let R = 0, Gr = 0, B = 0, A = 0;
      for (let q = ja; q < jb; q++) for (let i = ia, o = (q * W + ia) * 4; i < ib; i++, o += 4) { const a = D[o + 3]; if (a) { A += a; R += D[o] * a; Gr += D[o + 1] * a; B += D[o + 2] * a; } }
      if (A) { const o = (y * size + x) * 4; out[o] = R / A; out[o + 1] = Gr / A; out[o + 2] = B / A; out[o + 3] = A / ((j1 - j0) * (i1 - i0)); }
    }
  }
  return new G.ImageData(out, size, size);
}
export async function small(pic: Uint8Array, get: Load = load): Promise<Uint8Array> { await codecs(get); return await write(shrink(await read(pic), 288), 88); }

// A finished picture's name: four invisible marks that stand after the icon on the card (emoji.js finds the picture by them), and as letters its file.
const LOW = 0xE0130;
export function newName(): { marks: string; file: string } {
  const n = Array.from(crypto.getRandomValues(new Uint32Array(4)), x => x % 192);
  return { marks: n.map(x => String.fromCodePoint(LOW + x)).join(''), file: n.map(x => x.toString(16).padStart(2, '0')).join('') };
}
