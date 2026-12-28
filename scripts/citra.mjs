// Foto satelit dekat untuk Jelajah Bumi, tiga tingkat untuk tiap tempat di src/lib/citra.ts, ke src/images/citra.
//
//   node scripts/citra.mjs <folder unduhan> [nama tempat ...]
//
// Yang di SNAPS hanya satu foto untuk ditebak di Tebak Letak, ke src/images/satelit.
//
// Hampir semuanya dari Sentinel-2 cloudless 2016 (EOX, CC BY 4.0), lapisan tahun itu saja yang bebas dipakai untuk apa pun.
// Depok dan Danau Toba di sana berawan, dan pasir Giza dan Richat terlalu terang, jadi diganti foto satu hari yang cerah: Sentinel-2 dan Landsat lewat
// Microsoft Planetary Computer. Kreditnya di docs/kredit-foto.md. Website tidak pernah menghubungi kedua layanan ini.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { SCENES, SNAPS } from '../src/lib/citra.ts';

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error('Tulis folder unduhannya: node scripts/citra.mjs <folder>');
const out = 'src/images/citra';
mkdirSync(out, { recursive: true });
mkdirSync(folder, { recursive: true });

const PIXELS = [1024, 1200, 1200];
const QUALITY = [70, 66, 68];
/** Pasir gurun di sumbernya kuning menyala, jadi diredam: merah, hijau, birunya dikali sekian. */
const DESERT = { suez: [0.78, 0.68, 0.64], giza: [0.8, 0.7, 0.66], palm: [0.92, 0.88, 0.95], richat: [0.78, 0.62, 0.55] };
const landsat = (item) => ({ collection: 'landsat-c2-l2', item, assets: 'assets=red&assets=green&assets=blue&rescale=7000,17000' });
const sentinel = (item, assets) => ({ collection: 'sentinel-2-l2a', item, assets });
const NATURAL = 'assets=B04&assets=B03&assets=B02&rescale=1200,7000';
/** Foto satu hari, untuk tingkat kedua dan ketiga. Lebih dari satu: hari yang sama, disambung. */
const CLEAR = {
  depok: [
    [landsat('LC08_L2SP_122064_20180706_02_T1'), landsat('LC08_L2SP_122065_20180706_02_T1')],
    [sentinel('S2A_MSIL2A_20260619T030151_R032_T48MXT_20260619T112216', 'assets=visual')],
  ],
  // Januari: mataharinya rendah, jadi piramidanya berbayangan panjang.
  giza: [undefined, [sentinel('S2B_MSIL2A_20240113T083219_R021_T36RUU_20240113T121520', NATURAL)]],
  richat: [undefined, [sentinel('S2A_MSIL2A_20230101T111451_R137_T28QHJ_20240806T225043', NATURAL)]],
  // Landsat 7 memuat seluruh danaunya tetapi bergaris, jadi ditimpa Landsat 8 di bagian yang dijangkaunya.
  toba: [
    [landsat('LE07_L2SP_129058_20230411_02_T1'), landsat('LC08_L2SP_129058_20211003_02_T1')],
    [landsat('LE07_L2SP_129058_20230411_02_T1'), landsat('LC08_L2SP_129058_20211003_02_T1')],
  ],
};

/** Laut lepas yang tidak dipotret satelitnya berwarna biru rata di sumbernya. Di Wayag tepinya terlihat, jadi diganti warna laut di sebelahnya. */
async function fillSea(image) {
  const { data, info } = await image.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const empty = Buffer.alloc(width * height);
  for (let i = 0; i < empty.length; i++) empty[i] = Math.hypot(data[i * 3] - 24, data[i * 3 + 1] - 44, data[i * 3 + 2] - 77) < 9 ? 255 : 0;
  const mask = await sharp(empty, { raw: { width, height, channels: 1 } }).median(9).blur(7).toColourspace('b-w').raw().toBuffer();
  for (let i = 0; i < empty.length; i++) for (let n = 0; n < 3; n++) data[i * 3 + n] += Math.min(1, mask[i] / 128) * ([11, 26, 47][n] - data[i * 3 + n]);
  return sharp(data, { raw: { width, height, channels: 3 } });
}

async function download(name, url) {
  const file = `${folder}/${name}`;
  if (existsSync(file)) return readFileSync(file);
  for (let trial = 0; ; trial++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(50_000) });
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      const data = Buffer.from(await response.arrayBuffer());
      writeFileSync(file, data);
      return data;
    } catch (error) {
      if (trial === 2) throw error;
    }
  }
}

async function make(id, level) {
  const { lat, lon, wide } = SCENES[id];
  const [half, size] = [wide[level] / 2, PIXELS[level]];
  const box = [lon - half, lat - half, lon + half, lat + half].map((value) => value.toFixed(5)).join(',');
  const clear = level ? CLEAR[id]?.[level - 1] : undefined;
  let image = sharp(await download(`${id}-${level}.jpg`, `https://tiles.maps.eox.at/wms?service=wms&version=1.1.1&request=getmap&layers=s2cloudless&styles=&srs=epsg:4326&bbox=${box}&width=${size}&height=${size}&format=image/jpeg`));
  if (clear) {
    const parts = await Promise.all(
      clear.map(({ collection, item, assets }, i) =>
        download(`${id}-${level}-${i}.png`, `https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/${box}/${size}x${size}.png?collection=${collection}&item=${item}&${assets}`),
      ),
    );
    image = sharp(await image.composite(parts.map((input) => ({ input }))).png().toBuffer());
  }
  if (DESERT[id] && !clear) image = image.linear(DESERT[id], [0, 0, 0]);
  if (id === 'wayag' && level) image = await fillSea(image);
  const file = `${out}/${id}-${level + 1}.webp`;
  await image.webp({ quality: QUALITY[level], effort: 5 }).toFile(file);
  return `${id}-${level + 1}: ${Math.round(statSync(file).size / 1024)} KB`;
}

async function snap(id) {
  const { lat, lon, wide } = SNAPS[id];
  const box = [lon - wide / 2, lat - wide / 2, lon + wide / 2, lat + wide / 2].map((value) => value.toFixed(5)).join(',');
  let image = sharp(await download(`tebak-${id}.jpg`, `https://tiles.maps.eox.at/wms?service=wms&version=1.1.1&request=getmap&layers=s2cloudless&styles=&srs=epsg:4326&bbox=${box}&width=1000&height=1000&format=image/jpeg`));
  if (DESERT[id]) image = image.linear(DESERT[id], [0, 0, 0]);
  await image.resize(700).webp({ quality: 72, effort: 5 }).toFile(`src/images/satelit/${id}.webp`);
}

mkdirSync('src/images/satelit', { recursive: true });
await Promise.all(Object.keys(SNAPS).filter((id) => !only.length || only.includes(id)).map(snap));
for (const id of only.length ? only.filter((name) => name in SCENES) : Object.keys(SCENES)) console.log((await Promise.all([0, 1, 2].map((level) => make(id, level)))).join('  '));
