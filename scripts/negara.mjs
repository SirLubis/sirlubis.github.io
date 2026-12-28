// Bendera dan bentuk negara untuk game Tebak Letak, ke src/images/bendera dan src/data-bumi/negara.json.
//
//   node scripts/negara.mjs <folder unduhan>
//
// Bentuknya dari Natural Earth 1:50 juta, benderanya dari flagcdn.com. Dua-duanya domain publik (docs/kredit-foto.md).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { FLAGS, NO_SHAPE } from '../src/lib/nations.ts';

const folder = process.argv[2];
if (!folder) throw new Error('Tulis folder unduhannya: node scripts/negara.mjs <folder>');
const out = 'src/images/bendera';
mkdirSync(out, { recursive: true });

async function download(name, url) {
  const file = `${folder}/${name}`;
  if (!existsSync(file)) {
    const response = await fetch(url, { signal: AbortSignal.timeout(50_000) });
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  return readFileSync(file);
}

/** Titik yang nyaris segaris dibuang (Douglas-Peucker), dalam derajat. */
function thin(points, off) {
  if (points.length < 3) return points;
  const [[ax, ay], [bx, by]] = [points[0], points.at(-1)];
  const long = Math.hypot(bx - ax, by - ay);
  let [far, at] = [0, 0];
  points.forEach(([x, y], i) => {
    const away = long ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / long : Math.hypot(x - ax, y - ay);
    if (away > far) [far, at] = [away, i];
  });
  if (far <= off) return [points[0], points.at(-1)];
  return [...thin(points.slice(0, at + 1), off).slice(0, -1), ...thin(points.slice(at), off)];
}
const area = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0)) / 2;

/** Titik nama yang di sumbernya jatuh di laut. */
const AT = { NZ: [175.6, -38.8] };
const { features } = JSON.parse(await download('negara50.json', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson'));
const shapes = {};
for (const code of FLAGS) {
  const { properties, geometry } = features.find(({ properties: { ISO_A2_EH } }) => ISO_A2_EH === code);
  const rings = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates).map(([outer]) => outer).sort((a, b) => area(b) - area(a));
  const kept = rings.filter((ring, i) => i < 1 || area(ring) > Math.max(0.12, area(rings[0]) * 0.0004));
  shapes[code] = {
    at: (AT[code] ?? [properties.LABEL_X, properties.LABEL_Y]).map((value) => Math.round(value * 10) / 10),
    // Bujur dan lintang berselang-seling, dalam sepersepuluh derajat.
    rings: kept.map((ring) => thin(ring.slice(0, -1), 0.13).flatMap(([x, y]) => [Math.round(x * 10), Math.round(y * 10)])).filter((ring) => ring.length > 5),
    ...(NO_SHAPE.includes(code) && { hidden: true }),
  };
}
writeFileSync('src/data-bumi/negara.json', JSON.stringify(shapes) + '\n');

const queue = [...FLAGS];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let code; (code = queue.shift()?.toLowerCase()); ) {
      const image = await download(`${code}.png`, `https://flagcdn.com/w640/${code}.png`);
      await sharp(image).resize({ width: 360 }).webp({ quality: 82, effort: 6 }).toFile(`${out}/${code}.webp`);
    }
  }),
);

// Gambar dua kartu di pilihan permainan, 640 x 400.
const cut = (file, width, height) => sharp(file).resize(width, height, { fit: 'cover' }).toBuffer();
const card = (name, parts) => sharp({ create: { width: 640, height: 400, channels: 3, background: '#ffffff' } }).composite(parts).webp({ quality: 80, effort: 6 }).toFile(`src/images/game/${name}.webp`);
const wall = ['id', 'br', 'jp', 'gb', 'ke', 'ca', 'se', 'za', 'kr', 'mx', 'gr', 'pg', 'in', 'us', 'cl', 'np'].filter((code) => code !== 'np').concat('tr');
await card('bendera', await Promise.all(wall.map(async (code, i) => ({ input: await cut(`${out}/${code}.webp`, 157, 97), left: (i % 4) * 161, top: Math.floor(i / 4) * 101 }))));
await card('campuran', await Promise.all(
  [['src/images/foto/tebak.webp', 0, 0], ['src/images/citra/bromo-3.webp', 322, 0], [`${out}/br.webp`, 0, 202], ['src/images/satelit/borabora.webp', 322, 202]].map(async ([file, left, top]) => ({ input: await cut(file, 318, 198), left, top })),
));
