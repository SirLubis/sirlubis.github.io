// Foto tegak untuk HP: dinding dan kusen di foto aslinya diteruskan ke atas, lalu kerai dan kusen atasnya
// dipasang. Garis tegak di ruangan bertemu di satu titik (VP), jadi tiap garis di tepi atas foto cukup
// diteruskan sepanjang garis ke titik itu. Terangnya mengikuti hitungan cahaya di dinding yang sama.
import sharp from 'sharp';
import { O } from './tempat.mjs';
import { open, save, at, lin, enc, raw, mask } from './benda.mjs';
import { TALL } from './daerah.mjs';
import { fill, erode } from '../isi.mjs';
const [L, T, R, B] = TALL, W = R - L, H = B - T, VP = [2740, 12500]; const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));

const photo = await open('polos.png'); const out = { px: new Float32Array(W * H * 3), w: W, h: H, left: L, top: T };
for (let y = 0; y < B; y++) out.px.set(photo.px.subarray(at(photo, L, y), at(photo, R, y)), at(out, L, y));

// Terang dinding putihnya di mana-mana, juga yang tertutup jendela.
const [w, h] = [650, 1175], S = W / w; const wall = await raw(sharp(O + 'r-dinding.png').resize(w, h)); const id = await mask('r-id.png', [1], w, h, 0.3);
const known = erode(Array.from(id, (v, i) => (v > 250 && ((i / w) | 0) * S + T < 380 ? 1 : 0)), w, h, 1);
const flat = Float32Array.from({ length: w * h * 3 }, (_, i) => lin[wall[i]]); const spread = fill(flat, w, h, known);
const lum = Float32Array.from({ length: w * h }, (_, i) => spread[i * 3] + spread[i * 3 + 1] + spread[i * 3 + 2]);
const light = (x, y) => { const u = clamp((x - L) / S - 0.5, 0, w - 1.001), v = clamp((y - T) / S - 0.5, 0, h - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * w + i; return (lum[k] * (1 - a) + lum[k + 1] * a) * (1 - b) + (lum[k + w] * (1 - a) + lum[k + w + 1] * a) * b; };

// Warna tiap garis tegak, dirata-ratakan dari 110 baris teratas foto, dan sisanya tepat di tepi foto.
const N = photo.w, line = new Float32Array(N * 3), rest = new Float32Array(N * 3);
const sample = (x, y, c) => { const u = clamp(x, 0, N - 2), i = u | 0, a = u - i; return photo.px[(y * N + i) * 3 + c] * (1 - a) + photo.px[(y * N + i + 1) * 3 + c] * a; };
for (let u = 0; u < N; u++) for (let c = 0; c < 3; c++) { let s = 0, e = 0; for (let y = 2; y < 112; y += 2) s += sample(VP[0] + ((u - VP[0]) * (VP[1] - y)) / VP[1], y, c); for (let y = 0; y < 4; y++) e += sample(u, y, c); line[u * 3 + c] = s / 55; rest[u * 3 + c] = e / 4 - s / 55; }
// Butiran kameranya sendiri, dari dinding yang polos.
const G = [420, 300]; const patch = sharp(O + 'polos.png').extract({ left: 720, top: 60, width: G[0], height: G[1] }); const [sharpPatch, softPatch] = [await raw(patch.clone()), await raw(patch.clone().blur(4))];
const fold = (v, n) => { const m = ((v % (2 * n)) + 2 * n) % (2 * n); return m < n ? m : 2 * n - 1 - m; };
const white = [0, 1, 2].map((c) => { let s = 0; for (let u = 1300; u < 1500; u++) s += lin[Math.round(line[u * 3 + c])]; return s / 200; }); const whiteAt = light(1400, 40);

// Kerai dan kusen atasnya, dari render, disamakan dengan dinding fotonya.
const big = await raw(sharp(O + 'r-dinding.png').resize(W, H, { kernel: 'lanczos3' })); const blind = await mask('r-id.png', [19], W, H, 0.5);
const gain = (() => { const s = [0, 0, 0]; let n = 0; for (let y = -900; y < -500; y += 5) for (let x = 760; x < 1000; x += 5) { for (let c = 0; c < 3; c++) s[c] += (white[c] * light(x, y)) / whiteAt / lin[big[at(out, x, y) + c]]; n++; } const g = s.map((v) => v / n), m = (g[0] + g[1] + g[2]) / 3; console.log('kerai', g.map((v) => v.toFixed(2)).join(' ')); return g.map((v, c) => (m * 0.6 + v * 0.4) * [0.88, 0.85, 0.76][c]); })();
/** Tepi atas jendela: di atas garis ini hanya ada dinding. */
const above = (x) => -905 + (x - 1550) * 0.055;
for (let y = T; y < 0; y++) for (let x = L; x < R; x++) {
  const u = VP[0] + ((x - VP[0]) * VP[1]) / (VP[1] - y), i = clamp(u, 0, N - 2) | 0, f = clamp(u, 0, N - 2) - i; const o = at(out, x, y), b = blind[o / 3] / 255; const [here, there] = [light(x, y), light(u, 40)];
  const plain = Math.min(1, Math.max(0, (u - 1470) / 90)) * (y < above(x) ? 1 : 0), fade = Math.exp(y / 45); const g = fold(y + 1000 + ((x / 811) | 0) * 131, G[1]) * G[0] + fold(x + ((y / 577) | 0) * 173, G[0]);
  for (let c = 0; c < 3; c++) {
    const own = line[i * 3 + c] * (1 - f) + line[i * 3 + 3 + c] * f + (rest[i * 3 + c] * (1 - f) + rest[i * 3 + 3 + c] * f) * fade;
    let v = enc(lin[Math.round(clamp(own))] * clamp(here / there, 0.6, 1.5)); if (plain) v += (enc((white[c] * here) / whiteAt) - v) * plain;
    if (b) v += (enc(lin[big[o + c]] * gain[c]) - v) * b;
    out.px[o + c] = v + sharpPatch[g * 3 + c] - softPatch[g * 3 + c];
  }
}
await save(out, 'tegak-polos.png');
