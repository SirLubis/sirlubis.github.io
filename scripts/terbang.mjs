// Foto dan tekstur game terbang di Jelajah Bumi, ke src/images/relief. Ketinggian tanahnya dibuat scripts/relief.mjs.
//
//   node scripts/terbang.mjs <folder unduhan> <folder foto asli> [folder hasil]
//
// Foto satelitnya Sentinel-2 cloudless 2016 (EOX, CC BY 4.0) dan teksturnya Poly Haven (CC0), diunduh sekali ke folder unduhan.
// Awannya dipotong dari `awan-satu.jpg` di folder foto asli, foto yang sama dengan awan di latar desktop.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { SCENES } from '../src/lib/citra.ts';
import { MIDDLE, PEAKS } from '../src/lib/relief.ts';

const [folder, originals, out = 'src/images/relief'] = process.argv.slice(2);
if (!folder || !originals) throw new Error('Tulis kedua foldernya: node scripts/terbang.mjs <folder unduhan> <folder foto asli>');
for (const path of [folder, out]) mkdirSync(path, { recursive: true });

/** Di sekitar tempat ini fotonya masih berawan sedikit. */
const CLOUDY = ['bromo', 'fuji', 'tambora'];

async function fetchTo(name, url) {
  const file = `${folder}/${name}.jpg`;
  if (existsSync(file)) return file;
  const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  return file;
}

async function save(image, name, options) {
  const file = `${out}/${name}.webp`;
  await image.webp(options).toFile(file);
  console.log(name, `${Math.round(statSync(file).size / 1024)} KB`);
}

/** Awan putih kecil diganti warna tanah di sekelilingnya. */
async function withoutClouds(image) {
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  const count = info.width * info.height;
  const size = { width: info.width, height: info.height };
  const white = Buffer.alloc(count);
  for (let i = 0; i < count; i++) {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    const [low, high] = [Math.min(r, g, b), Math.max(r, g, b)];
    white[i] = Math.max(0, Math.min(255, (low - 88) * 9 - Math.max(0, high - low - 22) * 12));
  }
  const grey = (buffer) => sharp(buffer, { raw: { ...size, channels: 1 } });
  const cloud = await grey(white).blur(3).linear(2.2, 0).toColourspace('b-w').raw().toBuffer();
  const land = Buffer.alloc(count * 3);
  const weight = Buffer.alloc(count);
  for (let i = 0; i < count; i++) {
    const clear = 1 - cloud[i] / 255;
    weight[i] = clear * 255;
    for (let c = 0; c < 3; c++) land[i * 3 + c] = data[i * 3 + c] * clear;
  }
  const around = await sharp(land, { raw: { ...size, channels: 3 } }).blur(22).raw().toBuffer();
  const share = await grey(weight).blur(22).toColourspace('b-w').raw().toBuffer();
  for (let i = 0; i < count; i++) {
    const part = cloud[i] / 255;
    if (part < 0.01) continue;
    for (let c = 0; c < 3; c++) data[i * 3 + c] = data[i * 3 + c] * (1 - part) + Math.min(255, (around[i * 3 + c] * 255) / Math.max(8, share[i])) * part;
  }
  return sharp(data, { raw: { ...size, channels: 3 } });
}

async function photo(id, name, wide, asked, size, quality, cloudy) {
  const { lat, lon } = SCENES[id];
  const box = [lon - wide / 2, lat - wide / 2, lon + wide / 2, lat + wide / 2].map((v) => v.toFixed(5)).join(',');
  const file = await fetchTo(`${id}-${name}`, `https://tiles.maps.eox.at/wms?service=wms&version=1.1.1&request=getmap&layers=s2cloudless&styles=&srs=epsg:4326&bbox=${box}&width=${asked}&height=${asked}&format=image/jpeg`);
  const image = sharp(file).resize(size, size, { kernel: 'lanczos3' }).removeAlpha();
  await save((cloudy ? await withoutClouds(image) : image).sharpen({ sigma: 0.8, m1: 0.6, m2: 1.4 }), `${id}-${name}`, { quality, effort: 5 });
}

/** Lebar kedua teksturnya. */
const TILE = 512;

/** Terang gelap batunya saja, tanpa bercak besar, supaya bisa ditumpuk ke warna mana pun. */
async function rock() {
  const file = await fetchTo('aerial_rocks_04', 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/aerial_rocks_04/aerial_rocks_04_diff_1k.jpg');
  const data = await sharp(file).resize(TILE, TILE).toColourspace('b-w').raw().toBuffer();
  // Buramnya menyambung di tepi, sama seperti gambarnya.
  const edge = 96;
  const wide = TILE + edge * 2;
  const soft = await sharp(data, { raw: { width: TILE, height: TILE, channels: 1 } }).extend({ top: edge, bottom: edge, left: edge, right: edge, extendWith: 'repeat' }).blur(24).toColourspace('b-w').raw().toBuffer();
  const grain = Float32Array.from(data, (value, i) => value - soft[(Math.floor(i / TILE) + edge) * wide + (i % TILE) + edge]);
  const spread = Math.sqrt(grain.reduce((sum, v) => sum + v * v, 0) / grain.length);
  return Buffer.from(grain.map((v) => Math.max(0, Math.min(255, 128 + (v / spread) * 42))));
}

/** Tajuk pohon dari atas: kubah-kubah berdempetan yang menyambung di tepinya. */
function trees() {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const heights = new Float32Array(TILE * TILE);
  const around = (value) => (Math.round(value) + TILE * 4) % TILE;
  for (let i = 0; i < 1300; i++) {
    const [cx, cy, radius, high, flat, turn] = [random() * TILE, random() * TILE, 7 + random() ** 2 * 13, 0.55 + random() * 0.45, 0.8 + random() * 0.4, random() * 3.14];
    const reach = Math.ceil(radius * 1.3);
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const [u, v] = [(x * Math.cos(turn) + y * Math.sin(turn)) * flat, (-x * Math.sin(turn) + y * Math.cos(turn)) / flat];
        const far = (u * u + v * v) / (radius * (1 + 0.12 * Math.sin(5 * Math.atan2(v, u) + i))) ** 2;
        if (far >= 1) continue;
        const at = around(cy + y) * TILE + around(cx + x);
        heights[at] = Math.max(heights[at], high * Math.sqrt(1 - far) * (0.94 + 0.12 * random()));
      }
    }
  }
  return Buffer.from(heights.map((v) => Math.min(255, v * 255)));
}

/** Satu awan utuh, dipotong dari langit birunya: merah langitnya hampir nol, merah awannya tidak. */
async function cloud() {
  const [width, height] = [768, 480];
  const data = await sharp(`${originals}/awan-satu.jpg`).extract({ left: 130, top: 220, width: 1340, height: 838 }).resize(width, height).removeAlpha().raw().toBuffer();
  const made = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
      const sky = 6 + 70 * Math.max(0, (x / width - 0.45) / 0.55) ** 1.3 * (0.6 + (0.5 * y) / height);
      let solid = Math.min(1, Math.max(0, (r - sky - 10) / (118 - sky)));
      solid *= Math.min(1, Math.max(0, Math.min(x, width - 1 - x, y, height - 1 - y) / 34));
      const light = Math.max(0.5, Math.min(1, Math.min(255, r * 0.6 + g * 0.3 + b * 0.1) / 205)) * 2 - 1;
      made.set([150 + 105 * light, 176 + 79 * light, 206 + 49 * light, solid * solid * (3 - 2 * solid) * 255], i * 4);
    }
  }
  return sharp(made, { raw: { width, height, channels: 4 } });
}

const tile = (data) => sharp(data, { raw: { width: TILE, height: TILE, channels: 1 } });
await Promise.all([
  ...Object.keys(PEAKS).flatMap((id) => [
    photo(id, 'dekat', SCENES[id].wide[2], 1600, 1536, 74, false),
    photo(id, 'tengah', MIDDLE, 2048, 1792, 62, CLOUDY.includes(id)),
  ]),
  rock().then((data) => save(tile(data), 'batu', { quality: 60 })),
  save(tile(trees()), 'tajuk', { quality: 50 }),
  cloud().then((image) => save(image, 'awan', { quality: 70, alphaQuality: 80 })),
]);
