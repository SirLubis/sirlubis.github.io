// Peta cahaya: seberapa terang tiap sumber cahaya dibanding terang siang di fotonya.
import sharp from 'sharp';
import { fill, erode } from '../isi.mjs';
import { REGIONS, PANES, PANES_TALL, TALL } from './daerah.mjs'; import fs from 'node:fs';
import { O } from './tempat.mjs';
const S = 0.36;
const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
/** `tail`: akhiran nama rendernya. `left`, `top`: pojok fotonya. `scale`: terang yang ditulis sebagai putih. */
async function build(tail, [left0, top0, right0, bottom0], panes, scale) {
const w = Math.round((right0 - left0) * S), h = Math.round((bottom0 - top0) * S), n = w * h;
const EXP = { W: 1, F: 2.6, H: 2.4, P: 2.2, C: 2 };
const lum = {}; for (const k in EXP) { const d = await sharp(O + `L-${k}${tail}.png`).resize(w, h, { fit: 'fill' }).removeAlpha().raw().toBuffer(); lum[k] = Float32Array.from({ length: n }, (_, i) => (lin[d[i * 3]] * 0.3 + lin[d[i * 3 + 1]] * 0.45 + lin[d[i * 3 + 2]] * 0.25) / EXP[k]); }
const IDS = ['kosong', 'dinding', 'kusen', 'meja', 'lantai', 'casing', 'speaker1', 'speaker2', 'monitor', 'leher', 'papan', 'alas', 'tetikus', 'jam', 'lampu', 'pot', 'kertas', 'kaca', 'suhu', 'kerai'];
const color = (i) => [Math.min(255, i * 14), ((i * 5) % 18) * 14, ((i * 7) % 18) * 14];
const idImg = await sharp(O + (tail ? 'r-id.png' : 'id.png')).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const iw = idImg.info.width, ih = idImg.info.height; const big = new Uint8Array(iw * ih); const keys = new Map(IDS.map((_, i) => [color(i).join(), i])); for (let i = 0; i < big.length; i++) big[i] = keys.get([idImg.data[i * 3], idImg.data[i * 3 + 1], idImg.data[i * 3 + 2]].join()) ?? 0;
const share = async (id) => { const m = Buffer.from(big.map((v) => (v === id ? 255 : 0))); return new Uint8Array(await sharp(m, { raw: { width: iw, height: ih, channels: 1 } }).resize(w, h, { fit: 'fill', kernel: 'mitchell' }).extractChannel(0).raw().toBuffer()); };
const poly = async (list, blur = 0.45) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%"/>${list.map((p) => `<polygon fill="#fff" points="${p.map(([x, y]) => `${(x - left0) * S},${(y - top0) * S}`).join(' ')}"/>`).join('')}</svg>`)).removeAlpha().extractChannel(0).blur(blur).raw().toBuffer();
const D = lum.W.map((v, i) => v + lum.F[i]);
const names = ['W', 'H', 'P', 'C']; const ratio = Object.fromEntries(names.map((k) => [k, lum[k].map((v, i) => Math.min(12, v / Math.max(D[i], 0.004)))]));
const out = Object.fromEntries(names.map((k) => [k, new Float32Array(n)])); const left = new Float32Array(n).fill(1);
const paint = async (name, id, soft) => {
  // Hanya bagian yang benar-benar milik benda ini di hitungan yang dipakai; sisanya disebar dari sana.
  const mine = await share(id); const known = erode(Array.from(mine, (v) => (v > 250 ? 1 : 0)), w, h, 2); for (let i = 0; i < n; i++) if (D[i] < 0.006) known[i] = 0;
  const px = new Float32Array(n * 3), px2 = new Float32Array(n * 3); for (let i = 0; i < n; i++) { px[i * 3] = ratio.W[i]; px[i * 3 + 1] = ratio.H[i]; px[i * 3 + 2] = ratio.P[i]; px2[i * 3] = ratio.C[i]; }
  const a = fill(px, w, h, known), b = fill(px2, w, h, known);
  for (let i = 0; i < n; i++) { const s = left[i] * (soft ? soft[i] / 255 : 1); if (!s) continue; left[i] -= s; const use = known[i]; out.W[i] += s * (use ? ratio.W[i] : a[i * 3]); out.H[i] += s * (use ? ratio.H[i] : a[i * 3 + 1]); out.P[i] += s * (use ? ratio.P[i] : a[i * 3 + 2]); out.C[i] += s * (use ? ratio.C[i] : b[i * 3]); }
};
// Benda baru dulu (paling tepat), lalu benda di foto dari depan ke belakang.
for (const id of [19, 15, 14, 13]) { const s = await share(id); await paint(IDS[id], id, s); }
for (const name of Object.keys(REGIONS)) await paint(name, IDS.indexOf(name), await poly([REGIONS[name]]));
await paint('dinding', 1, null);
const glass = await poly(panes);
const top = (a, p) => { const s = Array.from(a.filter((_, i) => i % 7 === 0)).sort((x, y) => x - y); return s[Math.floor(s.length * p)]; };
for (const k of names) console.log(k, 'p50', top(out[k], 0.5).toFixed(3), 'p90', top(out[k], 0.9).toFixed(3), 'p99', top(out[k], 0.99).toFixed(3), 'maks', top(out[k], 0.9999).toFixed(2));
scale ??= { W: 1, H: top(out.H, 0.995), P: 0.9, C: 0.55 }; console.log(scale);
const tile = {}; for (const k of names) { tile[k] = Buffer.from(Uint8ClampedArray.from(out[k], (v) => 255 * Math.min(1, v / scale[k]) ** (1 / 2.2))); }
tile.G = glass;
fs.writeFileSync(O + `peta${tail}.bin`, Buffer.concat([tile.W, tile.H, tile.P, tile.C, tile.G]));
await sharp({ create: { width: w * 2, height: h * 2, channels: 3, background: '#000' } }).composite(await Promise.all(names.map(async (k, i) => ({ input: await sharp(tile[k], { raw: { width: w, height: h, channels: 1 } }).png().toBuffer(), left: (i % 2) * w, top: (i >> 1) * h })))).resize(1600).png().toFile(O + `peta${tail}.png`);
return scale;
}
// Lampu yang sama harus sama terangnya di kedua foto, jadi skalanya dipakai bersama.
const shared = await build('', [0, 0, 4240, 2400], PANES);
await build('-t', TALL, PANES_TALL, shared);
