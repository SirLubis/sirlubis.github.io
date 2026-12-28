// Ketinggian tanah untuk pemandangan 3D di Jelajah Bumi, ke src/images/relief.
//
//   node scripts/relief.mjs <folder unduhan> [nama tempat ...]
//
// Datanya NASADEM (NASA JPL, domain publik), diambil lewat Microsoft Planetary Computer. Website tidak pernah menghubungi layanan itu.
// Tiap berkas berisi tiga petak persegi: seluas foto satelit tingkat ketiga di src/lib/citra.ts, seluas MIDDLE derajat, lalu seluas foto
// tingkat kedua. Isinya selisih tinggi (meter) dari titik di sebelah baratnya, dipisah menjadi byte rendah lalu byte tinggi, dan dimampatkan gzip. Pembacanya src/lib/relief.ts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { SCENES } from '../src/lib/citra.ts';
import { MIDDLE, PEAKS, SIDES } from '../src/lib/relief.ts';

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error('Tulis folder unduhannya: node scripts/relief.mjs <folder>');
const out = 'src/images/relief';
mkdirSync(out, { recursive: true });

const pad = (value, length) => String(Math.abs(value)).padStart(length, '0');
/** Petak NASADEM satu derajat, dinamai menurut sudut barat dayanya. */
const tile = (lat, lon) => `NASADEM_HGT_${lat < 0 ? 's' : 'n'}${pad(lat, 2)}${lon < 0 ? 'w' : 'e'}${pad(lon, 3)}`;

async function fetchPart(name, item, box, w, h) {
  const file = `${folder}/${name}.npy`;
  if (!existsSync(file)) {
    const url = `https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/${box.map((v) => v.toFixed(6)).join(',')}/${w}x${h}.npy?collection=nasadem&item=${item}&assets=elevation`;
    const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    // Petak yang seluruhnya laut memang tidak ada.
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  const data = readFileSync(file);
  const from = 10 + data.readUInt16LE(8);
  if (!data.toString('latin1', 10, from).includes("'<i2'")) throw new Error(`${name}: bukan int16`);
  return new Int16Array(data.buffer.slice(data.byteOffset + from, data.byteOffset + from + w * h * 2));
}

/** Tinggi di `side` kali `side` titik, baris pertama di utara. */
async function square(id, level, { lat, lon }, wide, side) {
  const [west, south] = [lon - wide / 2, lat - wide / 2];
  const heights = new Int16Array(side * side);
  const jobs = [];
  for (let y = Math.floor(south); y < south + wide; y++) {
    for (let x = Math.floor(west); x < west + wide; x++) {
      const box = [Math.max(west, x), Math.max(south, y), Math.min(west + wide, x + 1), Math.min(south + wide, y + 1)];
      const [w, h] = [Math.max(2, Math.round(((box[2] - box[0]) / wide) * side)), Math.max(2, Math.round(((box[3] - box[1]) / wide) * side))];
      jobs.push(
        fetchPart(`${id}-${level}-${x}-${y}`, tile(y, x), box, w, h).then((part) => {
          if (!part) return;
          for (let row = 0; row < side; row++) {
            for (let column = 0; column < side; column++) {
              const [at, up] = [west + ((column + 0.5) / side) * wide, south + wide - ((row + 0.5) / side) * wide];
              if (at < box[0] || at >= box[2] || up < box[1] || up >= box[3]) continue;
              const across = Math.min(w - 1.001, Math.max(0, ((at - box[0]) / (box[2] - box[0])) * w - 0.5));
              const down = Math.min(h - 1.001, Math.max(0, ((box[3] - up) / (box[3] - box[1])) * h - 0.5));
              const [i, j, fx, fy] = [across | 0, down | 0, across % 1, down % 1];
              const get = (a, b) => Math.max(0, part[b * w + a]);
              heights[row * side + column] = Math.round((get(i, j) * (1 - fx) + get(i + 1, j) * fx) * (1 - fy) + (get(i, j + 1) * (1 - fx) + get(i + 1, j + 1) * fx) * fy);
            }
          }
        }),
      );
    }
  }
  await Promise.all(jobs);
  return heights;
}

for (const id of only.length ? only : Object.keys(PEAKS)) {
  const { wide, ...centre } = SCENES[id];
  const parts = await Promise.all([square(id, 'dekat', centre, wide[2], SIDES[0]), square(id, 'tengah', centre, MIDDLE, SIDES[1]), square(id, 'jauh', centre, wide[1], SIDES[2])]);
  const count = parts.reduce((sum, part) => sum + part.length, 0);
  const bytes = new Uint8Array(count * 2);
  let i = 0;
  let before = 0;
  for (const part of parts) {
    for (const height of part) {
      const step = (height - before) & 0xffff;
      bytes[i] = step & 0xff;
      bytes[count + i++] = step >> 8;
      before = height;
    }
  }
  const file = gzipSync(bytes, { level: 9 });
  writeFileSync(`${out}/${id}.bin`, file);
  console.log(id, `${Math.round(file.length / 1024)} KB`, ...parts.map((part) => `${part.reduce((a, b) => Math.min(a, b))}..${part.reduce((a, b) => Math.max(a, b))} m`));
}
