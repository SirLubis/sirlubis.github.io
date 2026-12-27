// Gempa bermagnitudo 7 ke atas dan batas lempeng untuk Jelajah Bumi, ke src/data-bumi/gempa.json.
//
//   node scripts/gempa.mjs <folder unduhan>
//
// Gempa: katalog USGS (domain publik), gempa.csv dari
//   https://earthquake.usgs.gov/fdsnws/event/1/query?format=csv&starttime=1900-01-01&minmagnitude=7&orderby=time-asc
// Batas lempeng: PB2002 oleh Peter Bird, dikemas Hugo Ahlenius (Nordpil), lisensi ODC-By 1.0, lempeng.json dari
//   https://github.com/fraxen/tectonicplates (GeoJSON/PB2002_boundaries.json)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const folder = process.argv[2];
if (!folder) throw new Error('Tulis folder unduhannya: node scripts/gempa.mjs <folder>');

const [head, ...rows] = readFileSync(`${folder}/gempa.csv`, 'utf8').trim().split('\n').map((line) => [...line.matchAll(/("([^"]*)"|([^,]*))(,|$)/g)].map(([, , quoted, plain]) => quoted ?? plain));
const column = (name) => head.indexOf(name);
const DAY = 86_400_000;
/** Hari sejak 1 Januari 1900, lintang, bujur, magnitudo, kedalaman (km, -1: tidak diketahui). Derajat dan magnitudonya dikali sepuluh. */
const quakes = rows
  .filter((row) => row[column('type')] === 'earthquake')
  .map((row) => {
    const get = (name) => row[column(name)];
    const tenth = (name) => Math.round(Number(get(name)) * 10);
    return [Math.floor((Date.parse(get('time')) - Date.UTC(1900, 0, 1)) / DAY), tenth('latitude'), tenth('longitude'), tenth('mag'), get('depth') === '' ? -1 : Math.max(0, Math.round(Number(get('depth'))))];
  });

/** Titik yang menyimpang kurang dari `slack` derajat dari garis lurusnya dibuang. */
function simplify(points, slack) {
  if (points.length < 3) return points;
  const [[ax, ay], [bx, by]] = [points[0], points.at(-1)];
  const length = Math.hypot(bx - ax, by - ay);
  let [far, at] = [0, 0];
  points.forEach(([x, y], i) => {
    const away = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
    if (away > far) [far, at] = [away, i];
  });
  return far <= slack ? [points[0], points.at(-1)] : [...simplify(points.slice(0, at + 1), slack).slice(0, -1), ...simplify(points.slice(at), slack)];
}
const plates = JSON.parse(readFileSync(`${folder}/lempeng.json`, 'utf8')).features
  .flatMap(({ geometry }) => (geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates))
  .map((line) => simplify(line, 0.18).flatMap(([lon, lat]) => [Math.round(lat * 10), Math.round(lon * 10)]));

mkdirSync('src/data-bumi', { recursive: true });
const text = JSON.stringify({ quakes, plates });
writeFileSync('src/data-bumi/gempa.json', text);
console.log(`${quakes.length} gempa, ${plates.length} garis, ${Math.round(text.length / 1024)} KB`);
