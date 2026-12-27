// Menggambar dua peta Kost For You dari datanya sendiri: relief dengan letak kos, dan semua rutenya.
//
//   node scripts/peta-kos.mjs
//
// Butuh internet: datanya diambil dari repository Kost For You. Yang disimpan hanya hasilnya, yaitu dua gambar di
// src/content/gambar dan angka untuk grafik di src/content/temuan/kost-for-you.json.
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const SOURCE = 'https://raw.githubusercontent.com/SirLubis/kost-for-you-undip/HEAD/data/';
const [WIDTH, HEIGHT] = [1600, 900];

const read = async (name) => (await fetch(SOURCE + name)).json();
const [dem, kos, buildings, routes] = await Promise.all(
  ['dem_grid.json', 'kos.geojson', 'fakultas.geojson', 'rute.json'].map(read),
);

// Bingkainya: semua rute, dengan ruang di sekelilingnya. Lintangnya kecil, jadi derajatnya hampir persegi.
const MIDDLE = [110.4397, -7.0517];
const TALL = 0.0247;
const squeeze = Math.cos((MIDDLE[1] * Math.PI) / 180);
const wide = (TALL * WIDTH) / HEIGHT / squeeze;
const [west, north] = [MIDDLE[0] - wide / 2, MIDDLE[1] + TALL / 2];
const at = ([lon, lat]) => [((lon - west) / wide) * WIDTH, ((north - lat) / TALL) * HEIGHT];
const METRES = (TALL * 111_320) / HEIGHT;

/** Ketinggian di sebuah titik gambar, dihaluskan (B-spline kubik) karena datanya hanya tiap ±120 m. */
const weights = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6];
function height(x, y) {
  const lon = west + (x / WIDTH) * wide;
  const lat = north - (y / HEIGHT) * TALL;
  const gx = ((lon - dem.W) / (dem.E - dem.W)) * (dem.NX - 1);
  const gy = ((lat - dem.S) / (dem.N - dem.S)) * (dem.NY - 1);
  const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
  const [wx, wy] = [weights(gx - ix), weights(gy - iy)];
  let sum = 0;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) sum += wy[j] * wx[i] * dem.elev[(iy + j - 1) * dem.NX + ix + i - 1];
  return sum;
}

/** Warna peta relief: lembah hijau, punggung bukit kekuningan. */
const TINTS = [
  [60, [126, 178, 132]],
  [120, [165, 203, 143]],
  [170, [205, 222, 160]],
  [210, [238, 233, 188]],
  [260, [240, 217, 170]],
  [310, [226, 192, 148]],
];
function tint(value) {
  const next = Math.min(TINTS.length - 1, Math.max(1, TINTS.findIndex(([level]) => level > value) === -1 ? TINTS.length - 1 : TINTS.findIndex(([level]) => level > value)));
  const [[low, a], [high, b]] = [TINTS[next - 1], TINTS[next]];
  const share = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return a.map((part, i) => part + (b[i] - part) * share);
}

const levels = new Float32Array((WIDTH + 2) * (HEIGHT + 2));
for (let y = 0; y < HEIGHT + 2; y++) for (let x = 0; x < WIDTH + 2; x++) levels[y * (WIDTH + 2) + x] = height(x - 1, y - 1);
const level = (x, y) => levels[(y + 1) * (WIDTH + 2) + x + 1];

const relief = Buffer.alloc(WIDTH * HEIGHT * 3);
const LIGHT = [-0.55, -0.55, 0.63];
for (let y = 0; y < HEIGHT; y++) {
  for (let x = 0; x < WIDTH; x++) {
    const here = level(x, y);
    const [dx, dy] = [(level(x + 1, y) - level(x - 1, y)) / (2 * METRES), (level(x, y + 1) - level(x, y - 1)) / (2 * METRES)];
    // Lerengnya dilebihkan tiga kali di bayangannya, seperti lazimnya peta relief.
    const [nx, ny] = [-dx * 3, -dy * 3];
    const shade = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / Math.hypot(nx, ny, 1);
    const slope = Math.hypot(dx, dy) || 1e-6;
    // Garis kontur tiap 10 m, dan yang tebal tiap 50 m.
    const line = (step, thick) => {
      const away = Math.abs(here / step - Math.round(here / step)) * step;
      return Math.max(0, 1 - away / slope / METRES / thick);
    };
    const contour = Math.max(line(10, 0.9) * 0.2, line(50, 1.5) * 0.4);
    tint(here).forEach((part, i) => {
      const lit = part * (0.52 + 0.74 * shade);
      relief[(y * WIDTH + x) * 3 + i] = Math.max(0, Math.min(255, lit + ([112, 78, 44][i] - lit) * contour));
    });
  }
}

/** Jalan yang dilewati, dan berapa rute yang melewatinya. */
const passes = new Map();
for (const targets of Object.values(routes)) {
  for (const path of Object.values(targets)) {
    for (let i = 1; i < path.length; i++) {
      const ends = [path[i - 1], path[i]].map(([lon, lat]) => `${lon},${lat}`).sort();
      passes.set(ends.join(' '), (passes.get(ends.join(' ')) ?? 0) + 1);
    }
  }
}
const segments = [...passes].sort((a, b) => a[1] - b[1]).map(([key, count]) => {
  const [a, b] = key.split(' ').map((point) => at(point.split(',').map(Number)).map((part) => part.toFixed(1)).join(' '));
  return { path: `M${a}L${b}`, count };
});
const most = segments.at(-1).count;
/** Makin sering dilewati, makin tebal dan makin tua birunya. */
const strokes = (grow, base, color) =>
  segments
    .map(({ path, count }) => {
      const share = count / most;
      return `<path d="${path}" stroke="${color ?? `hsl(208 78% ${(56 - 33 * share ** 0.7).toFixed(0)}%)`}" stroke-width="${(base + grow * share ** 0.8).toFixed(1)}"/>`;
    })
    .join('');

const homes = kos.features.map(({ geometry, properties }) => ({ point: at(geometry.coordinates), priced: Boolean(properties.harga_bulan) }));
const dots = (radius) => homes.map(({ point: [x, y] }) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius}" fill="url(#kos)" stroke="#fff" stroke-width="2"/>`).join('');

/** Letak label tiap gedung, supaya tidak saling menimpa. */
const LEFT = new Set(['SV', 'FH', 'FKM', 'FPP', 'FEB']);
const ABOVE = new Set(['FSM', 'FPSI', 'REKTORAT']);
const signs = buildings.features
  .map(({ geometry, properties: { kode } }) => {
    const [x, y] = at(geometry.coordinates);
    const name = kode === 'REKTORAT' ? 'Widya Puraya' : kode;
    const side = ABOVE.has(kode)
      ? { x, y: y - 19, anchor: 'middle' }
      : LEFT.has(kode)
        ? { x: x - 19, y: y + 9, anchor: 'end' }
        : { x: x + 19, y: y + 9, anchor: 'start' };
    return `<rect x="${x - 10}" y="${y - 10}" width="20" height="20" rx="5" fill="url(#gedung)" stroke="#fff" stroke-width="2.5"/>
      <text x="${side.x}" y="${side.y}" text-anchor="${side.anchor}">${name}</text>`;
  })
  .join('');

const bar = 500 / METRES;
const frame = `
  <g transform="translate(44 ${HEIGHT - 48})">
    <path d="M0 -9V0H${bar}V-9" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M0 -9V0H${bar}V-9" fill="none" stroke="#173f5f" stroke-width="3.5"/>
    <text x="${bar / 2}" y="-14" text-anchor="middle">500 m</text>
  </g>
  <text x="${WIDTH - 26}" y="${HEIGHT - 26}" text-anchor="end" font-size="19">© OpenStreetMap contributors, Copernicus DEM</text>
  <g transform="translate(${WIDTH - 62} 74)">
    <path d="M0 -40L17 22 0 10-17 22z" fill="#fff" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>
    <path d="M0 -40V10L-17 22z" fill="#173f5f"/><path d="M0 -40L17 22 0 10z" fill="#6f9cbd"/>
  </g>`;

const drawing = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  <defs>
    <radialGradient id="kos" cx=".4" cy=".28" r=".8"><stop offset="0" stop-color="#ffc58a"/><stop offset=".55" stop-color="#ee7413"/><stop offset="1" stop-color="#b94c00"/></radialGradient>
    <linearGradient id="gedung" x2="0" y2="1"><stop offset="0" stop-color="#5fb1ea"/><stop offset=".5" stop-color="#1767ac"/><stop offset="1" stop-color="#0b4177"/></linearGradient>
  </defs>
  <g font-family="Segoe UI" font-size="25" font-weight="600" fill="#0f3553" stroke-linecap="round" stroke-linejoin="round">${body}</g>
</svg>`);
/** Pinggiran putih di belakang tulisan, supaya terbaca di atas garis dan bayangan. */
const halo = (markup) => `<g stroke="#fff" stroke-width="7" fill="#fff" opacity=".88">${markup.replace(/<(rect|path|circle)[^>]*\/>/g, '')}</g>${markup}`;

async function save(name, body) {
  const file = `src/content/gambar/${name}.jpg`;
  await sharp(relief, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } })
    .composite([{ input: drawing(body) }])
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(file);
  console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
}

await save('kost-for-you-relief', dots(9.5) + halo(signs + frame));
await save(
  'kost-for-you-rute',
  strokes(11, 4.6, '#fff') + strokes(10, 1.8) + dots(6.5) + halo(signs + frame),
);

// Angka untuk grafiknya.
const nearest = ({ ke_fakultas: trips }) => Math.min(...Object.values(trips).map(({ jalan_menit: minutes }) => minutes));
const priced = kos.features.map(({ properties }) => properties).filter(({ harga_bulan: price }) => price);
const route = (from) => {
  const path = routes[from].FPSI;
  const trip = kos.features.find(({ properties: { id } }) => id === from).properties.ke_fakultas.FPSI;
  return { minutes: trip.jalan_menit, metres: trip.jarak_m, climb: trip.naik_m, path: path.map(([, , level, far]) => [far, level]) };
};
mkdirSync('src/content/temuan', { recursive: true });
writeFileSync(
  'src/content/temuan/kost-for-you.json',
  JSON.stringify({
    // Dua rute ke Fakultas Psikologi yang hampir sama panjang. Nama kosnya tidak perlu disebut.
    climb: { flat: route('K13'), steep: route('K08') },
    price: priced.map((home) => [nearest(home), home.harga_bulan, home.ac ? 1 : 0]),
  }),
);
console.log(`${passes.size} ruas jalan, paling ramai dilewati ${most} rute, ${priced.length} kos berharga`);
