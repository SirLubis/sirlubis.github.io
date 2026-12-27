// Tetikus di foto mejanya selagi tombolnya ditekan: ujung depannya turun sedikit, dan alas di belakangnya terlihat.
// Diam, yang tampak foto aslinya. Dijalankan terakhir oleh buat.mjs, atau sendiri:
//
//   node scripts/ruang/tetikus.mjs <folder kerja>   (butuh isi.png dari akhir.mjs)
import sharp from 'sharp';
import { O } from './tempat.mjs';

const OUT = 'src/images/foto/';
/** Bagian foto yang diolah: kiri, atas, lebar, tinggi. */
const [LEFT, TOP, WIDTH, HEIGHT] = [3370, 1330, 440, 240];
/** Bentuk tetikusnya, dibaca dari foto yang diperbesar empat kali. */
const SHAPE = [
  [484, 430], [487, 455], [497, 478], [515, 495], [560, 520], [620, 552], [700, 595], [780, 637], [860, 680], [930, 712],
  [1000, 738], [1060, 757], [1130, 772], [1200, 780], [1270, 785], [1340, 783], [1400, 776], [1450, 762], [1483, 742],
  [1497, 715], [1495, 680], [1485, 630], [1468, 580], [1445, 525], [1415, 465], [1380, 410], [1340, 360], [1290, 310],
  [1240, 270], [1190, 243], [1150, 228], [1080, 222], [960, 222], [850, 225], [750, 235], [670, 254], [600, 278],
  [540, 305], [500, 335], [489, 365],
].map(([x, y]) => [3380 + x / 4, 1335 + y / 4]);
/** Kabelnya, dari yang tetap di meja sampai ke tetikusnya. */
const CABLE = 'M3388 1353C3430 1348 3470 1376 3524 1412';
/** Yang disimpan. Sama dengan `.mouse-press` di aero.css. */
const BOX = [3476, 1366, 200, 140];
/** Turunnya tombolnya di ujung depan, dalam piksel foto. */
const DOWN = 8;

const svg = (inside, [left, top, width, height] = [LEFT, TOP, WIDTH, HEIGHT], scale = 1) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="${left} ${top} ${width} ${height}"><rect x="${left}" y="${top}" width="${width}" height="${height}"/>${inside}</svg>`);
const points = SHAPE.map((p) => p.join()).join(' ');
const gray = async (input, blur) => {
  const picture = sharp(input).removeAlpha().extractChannel(0);
  return (blur ? picture.blur(blur) : picture).toColourspace('b-w').raw().toBuffer();
};

/** Mengisi yang bertanda dari tepinya, sehalus kain yang ditarik. */
function stretch(px, w, h, marked, channels) {
  const spots = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (marked[y * w + x]) spots.push(y * w + x);
  for (let c = 0; c < channels; c++) {
    let [sum, n] = [0, 0];
    for (const i of spots) for (const j of [i - 1, i + 1, i - w, i + w]) if (!marked[j]) (sum += px[j * channels + c]), n++;
    for (const i of spots) px[i * channels + c] = sum / n;
    for (let round = 0; round < 1500; round++) {
      for (const i of spots) {
        const mean = (px[(i - 1) * channels + c] + px[(i + 1) * channels + c] + px[(i - w) * channels + c] + px[(i + w) * channels + c]) / 4;
        px[i * channels + c] += (mean - px[i * channels + c]) * 1.9;
      }
    }
  }
}

const photo = await sharp(O + 'isi.png').extract({ left: LEFT, top: TOP, width: WIDTH, height: HEIGHT }).removeAlpha().raw().toBuffer();
const n = WIDTH * HEIGHT;

const cover = await gray(svg(`<polygon points="${points}" fill="#fff"/>`), 0.7);
const wide = await gray(svg(`<polygon points="${points}" fill="#fff" stroke="#fff" stroke-width="22" stroke-linejoin="round"/>`));

// Alasnya tanpa tetikus.
const mat = Float32Array.from(photo);
stretch(mat, WIDTH, HEIGHT, Uint8Array.from(wide, (v) => (v > 127 ? 1 : 0)), 3);

/** Atas dan bawah tetikusnya di kolom itu. */
const spans = Array.from({ length: WIDTH }, (_, x) => {
  let [top, bottom] = [-1, -1];
  for (let y = 0; y < HEIGHT; y++) if (cover[y * WIDTH + x] > 127) [top, bottom] = [top < 0 ? y : top, y];
  return [top, bottom];
});
const smooth = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const out = Buffer.alloc(n * 4);
const patch = await gray(svg(`<polygon points="${points}" fill="#fff" stroke="#fff" stroke-width="10" stroke-linejoin="round"/>`), 2);
const cable = await gray(svg(`<path d="${CABLE}" fill="none" stroke="#fff" stroke-width="11"/>`), 1);
for (let x = 0; x < WIDTH; x++) {
  const [top, bottom] = spans[x];
  // Tombolnya berengsel di tengah punggungnya.
  const front = 1 - smooth(x + LEFT, 3520, 3655);
  for (let y = 0; y < HEIGHT; y++) {
    const i = y * WIDTH + x;
    const high = top < 0 ? 0 : Math.min(1, Math.max(0, (bottom - y) / Math.max(1, bottom - top)));
    const from = Math.min(HEIGHT - 1.001, Math.max(0, y - DOWN * front * high));
    const [row, part] = [Math.floor(from), from % 1];
    const read = (px, c, k = 3) => px[(row * WIDTH + x) * k + c] * (1 - part) + px[((row + 1) * WIDTH + x) * k + c] * part;
    const a = read(cover, 0, 1) / 255;
    const dark = 1 - 0.2 * front * high;
    // Kaki tetikusnya dan ujung kabelnya tidak bergerak.
    const back = top >= 0 && y < (top + bottom) / 2 ? 1 - Math.min(1, cable[i] / 90) : 0;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = read(photo, c) * dark * a + (mat[i * 3 + c] * back + photo[i * 3 + c] * (1 - back)) * (1 - a);
    out[i * 4 + 3] = patch[i] * (1 - smooth(x + LEFT, 3640, 3672));
  }
}
const [x, y, w, h] = BOX;
const press = await sharp(out, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } }).extract({ left: x - LEFT, top: y - TOP, width: w, height: h }).png().toBuffer();
console.log('tetikus-tekan', (await sharp(press).webp({ quality: 74, alphaQuality: 80, effort: 6 }).toFile(OUT + 'tetikus-tekan.webp')).size);
