// Memasang benda 3D ke foto, lengkap dengan bayangannya. Semua letak dalam piksel foto 4240 x 2400.
import sharp from 'sharp';
import { O } from './tempat.mjs';

export const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
export const enc = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055);
export const raw = (image) => image.removeAlpha().raw().toBuffer();
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;

/** Foto yang sedang disusun: nilai 0..255 yang belum dibulatkan. `left`, `top`: letak pojoknya. */
export async function open(file, left = 0, top = 0) {
  const { data, info } = await sharp(O + file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { px: Float32Array.from(data), w: info.width, h: info.height, left, top };
}
export const image = ({ px, w, h }) => sharp(Buffer.from(Uint8ClampedArray.from(px)), { raw: { width: w, height: h, channels: 3 } });
export const save = (photo, file) => image(photo).png({ compressionLevel: 1 }).toFile(O + file);
export const copy = (photo) => ({ ...photo, px: photo.px.slice() });
export const at = (photo, x, y) => ((y - photo.top) * photo.w + x - photo.left) * 3;

/** Bagian gambar yang milik benda bernomor `ids`, dari hasil render `id=1`. Nomornya: IDS di ruang.js. */
export async function mask(file, ids, w, h, blur = 0.55) {
  const { data, info } = await sharp(O + file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = Buffer.alloc(info.width * info.height);
  const colors = ids.map((i) => [Math.min(255, i * 14), ((i * 5) % 18) * 14, ((i * 7) % 18) * 14]);
  for (let i = 0; i < m.length; i++) if (colors.some((c) => Math.abs(data[i * 3] - c[0]) + Math.abs(data[i * 3 + 1] - c[1]) + Math.abs(data[i * 3 + 2] - c[2]) < 9)) m[i] = 255;
  return sharp(m, { raw: { width: info.width, height: info.height, channels: 1 } }).resize(w, h, { kernel: 'mitchell' }).blur(blur).extractChannel(0).raw().toBuffer();
}

/**
 * Satu benda: `with` rendernya, `without` tempat yang sama tanpa benda itu, `id` nomor bendanya.
 * Terangnya disamakan dengan foto di `refs`, bagian dinding atau meja di dekatnya.
 */
export async function put(photo, { with: a, without: b, id, ids, area: [x0, y0, x1, y1], refs, gain = [1, 1, 1] }) {
  const { px } = photo, [w, h] = [x1 - x0, y1 - y0]; const fit = async (f) => raw(sharp(O + f).resize(w, h, { kernel: 'lanczos3' }));
  const A = await fit(a), B = await fit(b), m = await mask(id, ids, w, h);
  const sum = [[0, 0, 0], [0, 0, 0]]; for (const [u0, v0, u1, v1] of refs) for (let y = v0; y < v1; y += 3) for (let x = u0; x < u1; x += 3) for (let c = 0; c < 3; c++) { sum[0][c] += lin[Math.max(0, Math.min(255, Math.round(px[at(photo, x, y) + c])))]; sum[1][c] += lin[B[((y - y0) * w + x - x0) * 3 + c]]; }
  const g = [0, 1, 2].map((c) => sum[0][c] / sum[1][c]); const mean = (g[0] + g[1] + g[2]) / 3; const k = g.map((v, c) => (mean * 0.75 + v * 0.25) * gain[c]); console.log(a, 'penyama', g.map((v) => v.toFixed(2)).join(' '));
  const soft = await raw(sharp(A, { raw: { width: w, height: h, channels: 3 } }).blur(0.7));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = y * w + x, i = at(photo, x + x0, y + y0), s = m[j] / 255; const speck = (rnd() + rnd()) * 2.1; const edge = Math.min(1, x / 24, (w - 1 - x) / 24, y0 ? y / 24 : 1, (h - 1 - y) / 24);
    // Bayangan: dihitung dari terang rata-rata, warnanya mengikuti foto.
    const la = lin[A[j * 3]] + lin[A[j * 3 + 1]] + lin[A[j * 3 + 2]], lb = lin[B[j * 3]] + lin[B[j * 3 + 1]] + lin[B[j * 3 + 2]]; const shade = 1 + (Math.min(1.04, la / Math.max(lb, 1e-4)) - 1) * edge;
    for (let c = 0; c < 3; c++) { const back = enc(lin[Math.max(0, Math.min(255, Math.round(px[i + c])))] * shade), front = enc(lin[soft[j * 3 + c]] * k[c]); px[i + c] = back + (front + speck - back) * s; }
  }
}

/** Daerah tombol daya di casing. Sama dengan `.power-light` di aero.css. */
export const BUTTON = [1500, 1490, 1760, 1710];
/** Tombol daya: lekukan casingnya dihitung sebagai bayangan di foto, plastiknya sendiri langsung. */
export async function button(photo, file) {
  const { px } = photo, [x0, y0, x1, y1] = BUTTON, [w, h] = [x1 - x0, y1 - y0];
  const get = async (f) => raw(sharp(O + f).resize(w, h, { kernel: 'lanczos3' })); const A = await get(file), B = await get('b-tombol0.png');
  const hole = await mask('id-tombol.png', [5], w, h, 0.4), plastic = await mask('id-tombol.png', [12], w, h, 0.4);
  // Tombol asli di foto dihapus: tempatnya diisi warna casing di sekelilingnya.
  const [cx, cy] = [1633 - x0, 1592 - y0]; const near = (r0, r1) => { const s = [0, 0, 0]; let n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = Math.hypot(x - cx, y - cy); if (r < r0 || r > r1) continue; const i = at(photo, x + x0, y + y0); for (let c = 0; c < 3; c++) s[c] += px[i + c]; n++; } return s.map((v) => v / n); };
  const plain = near(36, 44);
  const sum = [0, 0]; for (let y = 60; y < 190; y += 2) for (let x = 20; x < 90; x += 2) { const i = at(photo, x + x0, y + y0), j = (y * w + x) * 3; for (let c = 0; c < 3; c++) { sum[0] += lin[Math.round(px[i + c])]; sum[1] += lin[B[j + c]]; } }
  const gain = sum[0] / sum[1]; console.log(file, 'penyama', gain.toFixed(2));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = y * w + x, i = at(photo, x + x0, y + y0), s = plastic[j] / 255; const r = Math.hypot(x - cx, y - cy), clean = Math.max(0, Math.min(1, (38 - r) / 6)); const edge = Math.max(0, Math.min(1, (60 - r) / 20)); if (edge <= 0) continue; const speck = (rnd() + rnd()) * 1.9;
    const l = [0, 1, 2].map((c) => lin[A[j * 3 + c]] / Math.max(lin[B[j * 3 + c]], 1e-3)); const shade = 1 + (Math.min(1.6, (l[0] + l[1] + l[2]) / 3) - 1) * edge;
    for (let c = 0; c < 3; c++) { const base = px[i + c] * (1 - clean) + (plain[c] + speck) * clean; const back = enc(lin[Math.max(0, Math.min(255, Math.round(base)))] * (hole[j] || r < 60 ? shade : 1)), front = enc(lin[A[j * 3 + c]] * gain * [1.02, 1, 1.02][c]); px[i + c] = back + (front + speck - back) * s; }
  }
}
