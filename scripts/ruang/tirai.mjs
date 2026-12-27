// Lipatan gorden untuk src/scripts/curtain.ts, dari foto gorden asli (sumbernya di docs/kredit-foto.md): diluruskan,
// terang besarnya diratakan, lalu tinggal terang dan gelap lipatannya. Cukup dijalankan kalau kainnya mau diganti.
//
//   node scripts/ruang/tirai.mjs <foto gorden.jpg>
import sharp from 'sharp';

const [W, H] = [640, 320];
const file = process.argv[2];
const { width, height } = await sharp(file).metadata();
const gray = await sharp(file).greyscale().toColourspace('b-w').raw().toBuffer();

// Tepi kain di fotonya, dalam bagian lebarnya. Yang kanan melebar ke bawah.
const cloth = new Float32Array(W * H);
for (let y = 0; y < H; y++) {
  const down = y / (H - 1);
  const [left, right] = [0.1456 * width, (0.8267 + 0.0333 * down ** 1.2) * width];
  for (let x = 0; x < W; x++) {
    const at = left + ((right - left) * (x + 0.5)) / W;
    const [a, share] = [Math.floor(at), at % 1];
    let sum = 0;
    for (let d = -2; d <= 2; d++) {
      const row = Math.max(0, Math.min(height - 1, Math.round(down * (height - 1)) + d)) * width;
      sum += gray[row + a] * (1 - share) + gray[row + a + 1] * share;
    }
    cloth[y * W + x] = (sum / 5 / 255) ** 2.2;
  }
}

// Terang rata-rata tiap kolom, dihaluskan: itu cahaya kamarnya, bukan lipatannya.
const column = Float32Array.from({ length: W }, (_, x) => {
  let sum = 0;
  for (let y = 0; y < H; y++) sum += cloth[y * W + x];
  return sum / H;
});
const light = column.map((_, x) => {
  let [sum, all] = [0, 0];
  for (let d = -240; d <= 240; d++) {
    const share = Math.exp(-(d * d) / (2 * 90 * 90));
    sum += share * column[Math.max(0, Math.min(W - 1, x + d))];
    all += share;
  }
  return sum / all;
});
const out = Buffer.from(Uint8ClampedArray.from(cloth, (value, i) => 170 * (value / light[i % W]) ** (1 / 2.2)));
const { size } = await sharp(out, { raw: { width: W, height: H, channels: 1 } }).webp({ quality: 75, effort: 6 }).toFile('src/images/foto/tirai.webp');
console.log('tirai', size);
