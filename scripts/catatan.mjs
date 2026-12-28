// Membuat bahan catatan tempel dan gadget Bulan di desktop.
//
//   node scripts/catatan.mjs <folder bahan>
//
// Bahannya: `Paper003_1K-JPG_NormalGL.jpg` dari ambientCG (CC0), dan `bulan.jpg`,
// yaitu `lroc_color_poles_1k.jpg` dari CGI Moon Kit NASA. Cukup dijalankan kalau gambarnya mau diubah.
import path from 'node:path';
import sharp from 'sharp';

const [folder] = process.argv.slice(2);
const read = async (name, width, height, box) => {
  let image = sharp(path.join(folder, name));
  if (box) image = image.extract(box);
  const { data } = await image.resize(width, height, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  return data;
};
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// ---------- Kertas: kusut halus yang disinari dari kiri atas, untuk dikalikan dengan warna catatannya ----------
{
  const [W, H] = [440, 560];
  const normal = await read('Paper003_1K-JPG_NormalGL.jpg', W, H, { left: 120, top: 60, width: 740, height: 940 });
  const light = [-0.5, 0.62, 0.6];
  const out = Buffer.alloc(W * H * 3);
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < W * H; i++) {
    const n = [0, 1, 2].map((c) => normal[i * 3 + c] / 127.5 - 1);
    // Rata: 0,6. Yang menghadap cahayanya sedikit lebih terang, yang membelakangi lebih gelap.
    const lit = n[0] * light[0] + n[1] * light[1] + n[2] * light[2] - 0.6;
    const grain = (random() - 0.5) * 0.022;
    const v = clamp(0.955 + lit * 0.55 + grain, 0.7, 1);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(v * 255);
  }
  const { size } = await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 84, effort: 6 }).toFile('src/images/foto/catatan.webp');
  console.log(`catatan.webp ${(size / 1024).toFixed(1)} KB`);
}

// ---------- Bulan: sisi yang selalu menghadap Bumi, disinari penuh ----------
{
  const [MW, MH] = [1024, 512];
  const map = await read('bulan.jpg', MW, MH);
  const [S, R] = [320, 158];
  const out = Buffer.alloc(S * S * 4);
  const at = (x, y, c) => map[(clamp(y, 0, MH - 1) * MW + ((x + MW) % MW)) * 3 + c];
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      const [x, y] = [(px + 0.5 - S / 2) / R, (S / 2 - py - 0.5) / R];
      const r = Math.hypot(x, y);
      if (r > 1 + 1 / R) continue;
      const z = Math.sqrt(Math.max(0, 1 - r * r));
      // Bujur 0 di tengah petanya.
      const u = (Math.atan2(x, z) / (2 * Math.PI) + 0.5) * MW - 0.5;
      const v = (0.5 - Math.asin(clamp(y, -1, 1)) / Math.PI) * MH - 0.5;
      const [x0, y0] = [Math.floor(u), Math.floor(v)];
      const [fx, fy] = [u - x0, v - y0];
      const i = (py * S + px) * 4;
      for (let c = 0; c < 3; c++) {
        const top = at(x0, y0, c) * (1 - fx) + at(x0 + 1, y0, c) * fx;
        const low = at(x0, y0 + 1, c) * (1 - fx) + at(x0 + 1, y0 + 1, c) * fx;
        const k = ((top * (1 - fy) + low * fy) / 255) ** 1.3 * 1.55;
        out[i + c] = Math.round(clamp(k * (0.82 + 0.18 * z)) * 255);
      }
      out[i + 3] = Math.round(clamp((1 - r) * R + 0.5) * 255);
    }
  }
  const { size } = await sharp(out, { raw: { width: S, height: S, channels: 4 } }).webp({ quality: 80, effort: 6 }).toFile('src/images/foto/bulan.webp');
  console.log(`bulan.webp ${(size / 1024).toFixed(1)} KB`);
}
