// Peta untuk aplikasi Jelajah Bumi, dari foto satelit NASA (domain publik, lihat docs/kredit-foto.md).
// Cara pakai: node scripts/bumi.mjs <folder foto asli>
import path from 'node:path';
import sharp from 'sharp';

const folder = process.argv[2];
if (!folder) throw new Error('Tulis folder foto aslinya: node scripts/bumi.mjs <folder>');
const from = (name) => path.join(folder, `${name}.jpg`);
const to = (name) => `src/images/foto/${name}.webp`;
const report = async (name, image) => console.log(name, `${((await image.toFile(to(name))).size / 1024).toFixed(0)} KB`);

/** Seluruh dunia. */
await report('bumi-lebar', sharp(from('bumi-dekat')).resize(4096, 2048).webp({ quality: 58, effort: 6 }));

/** Indonesia dari dekat: siang di atas, lampu kota di bawah. Bujur 88 sampai 140, lintang 12 sampai -18. */
const [width, height] = [2400, 1385];
const day = await sharp(from('nusantara-siang')).resize(width, height, { fit: 'fill' }).toBuffer();
const night = await sharp(from('nusantara-malam')).resize(width, height, { fit: 'fill' }).greyscale().linear(1.5, -62).toBuffer();
await report(
  'bumi-nusantara',
  sharp({ create: { width, height: height * 2, channels: 3, background: '#000' } })
    .composite([{ input: day, left: 0, top: 0 }, { input: night, left: 0, top: height }])
    .webp({ quality: 60, effort: 6 }),
);

/**
 * Awan sehari: dua satelit digabung supaya celah di antara lintasannya tertutup, lalu warna tanahnya dikurangi.
 * Es di kutub sama putihnya dengan awan, jadi di sana awannya dihilangkan.
 */
const [w, h] = [2048, 1024];
const read = (name) => sharp(from(name)).resize(w, h).removeAlpha().raw().toBuffer();
const [a, b, ground] = await Promise.all(['awan-snpp', 'awan-n20', 'awan-dasar'].map(read));
const smooth = (low, high, value) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
const white = (data, i) => Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
const clouds = Buffer.alloc(w * h);
for (let i = 0; i < w * h; i++) {
  const [p, q, below] = [white(a, i), white(b, i), white(ground, i)];
  const seen = p < 6 ? q : q < 6 ? p : Math.min(p, q) * 0.6 + Math.max(p, q) * 0.4;
  const row = Math.floor(i / w);
  const pole = Math.abs(90 - ((row + 0.5) * 180) / h);
  const edge = row > h / 2 ? smooth(52, 64, pole) : smooth(70, 82, pole);
  clouds[i] = 255 * smooth(26, 250, seen - below * 0.5) ** 0.9 * (1 - smooth(110, 190, below)) * (1 - edge);
}
await report('awan', sharp(clouds, { raw: { width: w, height: h, channels: 1 } }).blur(0.7).toColourspace('b-w').webp({ quality: 62 }));
