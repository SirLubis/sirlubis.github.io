// Menggambar peta dan bukti langkah kerja batimetri HID43 dari data dan grid aslinya.
//
//   node scripts/peta-batimetri.mjs "C:/.../Tugas Sudro Mengolah Data"
//
// Foldernya hanya dibaca. Yang disimpan hanya hasilnya: gambar di src/content/gambar dan angka untuk grafik di
// src/content/temuan/peta-batimetri.json. Tulisan di gambarnya hanya angka dan satuan, supaya cocok untuk semua bahasa.
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const SOURCE = process.argv[2];
if (!SOURCE) throw new Error('Tulis folder datanya: node scripts/peta-batimetri.mjs "<folder>"');
const [WIDTH, HEIGHT] = [1600, 900];

const table = (name) => {
  const [head, ...rows] = readFileSync(`${SOURCE}/${name}`, 'utf8').trim().split(/\r?\n/);
  const names = head.split(',');
  return rows.map((row) => {
    const cells = row.split(',');
    return Object.fromEntries(names.map((key, i) => [key, cells[i] !== '' && !isNaN(cells[i]) ? Number(cells[i]) : cells[i]]));
  });
};
/** Grid QGIS berformat teks (Arc/Info ASCII). Baris pertama ada di utara. */
const grid = (name) => {
  const lines = readFileSync(`${SOURCE}/04_raster/${name}.tif`, 'latin1').trim().split(/\r?\n/);
  const head = Object.fromEntries(lines.slice(0, 7).map((line) => line.trim().split(/\s+/)).map(([key, value]) => [key, Number(value)]));
  const values = Float64Array.from(lines.slice(7).join(' ').trim().split(/\s+/), Number);
  if (values.length !== head.NCOLS * head.NROWS || values.includes(head.NODATA_VALUE)) throw new Error(`Grid ${name} tidak utuh`);
  return { cols: head.NCOLS, rows: head.NROWS, west: head.XLLCORNER, south: head.YLLCORNER, dx: head.DX, dy: head.DY, values };
};

const fixes = table('03_qgis/HID43_perum_terkoreksi.csv');
const crossings = table('02_excel/HID43_titik_potong.csv');
const hidden = table('02_excel/HID43_validasi_silang.csv');
const [tin, idw] = [grid('HID43_TIN'), grid('HID43_IDW')];
const { west, south } = tin;
const [wide, tall] = [tin.cols * tin.dx, tin.rows * tin.dy];

/** Kedalaman di sebuah titik, dihaluskan (B-spline kubik) supaya garis konturnya tidak bergerigi sebesar selnya. */
const weights = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
function smooth({ cols, rows, dx, dy, values }, x, y) {
  const [gx, gy] = [x / dx - 0.5, rows - y / dy - 0.5];
  const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
  const [wx, wy] = [weights(gx - ix), weights(gy - iy)];
  let sum = 0;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) sum += wy[j] * wx[i] * values[clamp(iy + j - 1, 0, rows - 1) * cols + clamp(ix + i - 1, 0, cols - 1)];
  return sum;
}

/** Air dangkal muda, air dalam tua. */
const TINTS = [
  [0, [236, 250, 240]],
  [2.5, [178, 232, 226]],
  [5, [104, 199, 219]],
  [7.5, [47, 148, 203]],
  [10, [22, 95, 160]],
  [13, [9, 44, 98]],
];
function tint(value) {
  const next = clamp(TINTS.findIndex(([level]) => level > value), 1, TINTS.length - 1) || 1;
  const [[low, a], [high, b]] = value >= TINTS.at(-1)[0] ? TINTS.slice(-2) : [TINTS[next - 1], TINTS[next]];
  const share = clamp((value - low) / (high - low), 0, 1);
  return a.map((part, i) => part + (b[i] - part) * share);
}
const LIGHT = [-0.5, 0.5, 0.707];
/** Warna dasar laut di satu titik, dengan bayangan dan garis kontur. `metres` adalah lebar satu piksel. */
function paint(map, x, y, metres, { contours = true, exaggerate = 9 } = {}) {
  const here = smooth(map, x, y);
  const [dx, dy] = [(smooth(map, x + 2, y) - smooth(map, x - 2, y)) / 4, (smooth(map, x, y + 2) - smooth(map, x, y - 2)) / 4];
  const [nx, ny] = [dx * exaggerate, dy * exaggerate];
  const shade = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / Math.hypot(nx, ny, 1);
  const slope = Math.hypot(dx, dy) || 1e-6;
  const line = (step, thick) => clamp(thick + 0.5 - (Math.abs(here / step - Math.round(here / step)) * step) / slope / metres, 0, 1);
  const ink = contours ? Math.max(line(0.5, 0.5) * 0.38, line(2.5, 1.3) * 0.85) : 0;
  return tint(here).map((part, i) => {
    const lit = part * (0.62 + 0.54 * shade);
    return clamp(lit + ([6, 38, 74][i] - lit) * ink, 0, 255);
  });
}

const paper = Buffer.alloc(WIDTH * HEIGHT * 3);
for (let y = 0; y < HEIGHT; y++) {
  const share = y / HEIGHT;
  for (let x = 0; x < WIDTH; x++) [250 - 28 * share, 253 - 12 * share, 255 - 4 * share].forEach((part, i) => (paper[(y * WIDTH + x) * 3 + i] = part));
}
const text = (x, y, words, more = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${more}>${words}</text>`;
const drawing = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  <defs>
    <radialGradient id="titik" cx=".4" cy=".28" r=".8"><stop offset="0" stop-color="#ffc58a"/><stop offset=".55" stop-color="#ee7413"/><stop offset="1" stop-color="#b94c00"/></radialGradient>
    <linearGradient id="dalam">${TINTS.map(([level, color]) => `<stop offset="${(level / 13).toFixed(3)}" stop-color="rgb(${color})"/>`).join('')}</linearGradient>
  </defs>
  <g font-family="Segoe UI" font-size="24" font-weight="600" fill="#123a5a" stroke-linecap="round" stroke-linejoin="round">${body}</g>
</svg>`);
async function save(name, body, base = paper) {
  const file = `src/content/gambar/${name}.jpg`;
  await sharp(base, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } }).composite([{ input: drawing(body) }]).jpeg({ quality: 86, mozjpeg: true }).toFile(file);
  console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
}

/** Bingkai peta di gambar: letak kiri atas dan lebarnya. */
function sheet(left, top, width) {
  const scale = width / wide;
  const height = tall * scale;
  const at = (x, y) => [left + x * scale, top + height - y * scale];
  const local = ({ easting_m: east, northing_m: north }) => at(east - west, north - south);
  return { left, top, width, height, scale, at, local };
}
function lay(base, map, { left, top, width, height, scale }, options) {
  for (let y = Math.round(top); y < Math.round(top + height); y++) {
    for (let x = Math.round(left); x < left + width; x++) {
      paint(map, (x + 0.5 - left) / scale, (top + height - y - 0.5) / scale, 1 / scale, options).forEach((part, i) => (base[(y * WIDTH + x) * 3 + i] = part));
    }
  }
}
const border = ({ left, top, width, height }) =>
  `<rect x="${left - 5}" y="${top - 5}" width="${width + 10}" height="${height + 10}" fill="none" stroke="#fff" stroke-width="6"/><rect x="${left - 9}" y="${top - 9}" width="${width + 18}" height="${height + 18}" fill="none" stroke="#7fa9c6" stroke-width="2"/>`;
/** Koordinat UTM di tepi peta. */
const ticks = (area) => {
  const { left, top, height, at } = area;
  let marks = '';
  for (let east = 698200; east < 698700; east += 200) {
    const [x] = at(east - west, 0);
    marks += `<path d="M${x} ${top + height + 10}v9" stroke="#5d87a4" stroke-width="2"/>${text(x, top + height + 46, `${east} E`, 'text-anchor="middle" font-size="27" font-weight="400"')}`;
  }
  for (let north = 9330100; north < 9330300; north += 100) {
    const [, y] = at(0, north - south);
    marks += `<path d="M${left - 10} ${y}h-9" stroke="#5d87a4" stroke-width="2"/><text transform="translate(${left - 26} ${y}) rotate(-90)" text-anchor="middle" font-size="27" font-weight="400">${north} N</text>`;
  }
  return marks;
};
const legend = (x, y, width) =>
  `<rect x="${x}" y="${y}" width="${width}" height="26" rx="4" fill="url(#dalam)" stroke="#7fa9c6" stroke-width="1.5"/>` +
  [0, 2.5, 5, 7.5, 10, 12.5].map((level) => `<path d="M${x + (level / 13) * width} ${y + 26}v8" stroke="#5d87a4" stroke-width="2"/>${text(x + (level / 13) * width, y + 72, level ? String(level).replace('.', ',') : '0 m', 'text-anchor="middle" font-size="34"')}`).join('');
const ruler = (x, y, scale) =>
  `<g transform="translate(${x} ${y})"><rect width="${50 * scale}" height="12" fill="#173f5f"/><rect x="${50 * scale}" width="${50 * scale}" height="12" fill="#fff"/><rect width="${100 * scale}" height="12" fill="none" stroke="#173f5f" stroke-width="2"/>${text(0, 58, '0', 'text-anchor="middle" font-size="34"')}${text(50 * scale, 58, '50', 'text-anchor="middle" font-size="34"')}${text(100 * scale, 58, '100 m', 'text-anchor="middle" font-size="34"')}</g>`;
const north = (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 -36V12L-17 24z" fill="#173f5f"/><path d="M0 -36L17 24 0 12z" fill="#6f9cbd"/>${text(0, 58, 'N', 'text-anchor="middle" font-size="34"')}</g>`;

/** Angka di garis kontur tebal, miring mengikuti garisnya. */
function contourLabels(area, columns) {
  let labels = '';
  for (const east of columns) {
    for (const level of [2.5, 5, 7.5, 10]) {
      let y = 0;
      while (y < tall && smooth(tin, east, y) < level) y += 0.25;
      if (y < 12 || y > tall - 12) continue;
      const slope = [(smooth(tin, east + 8, y) - smooth(tin, east - 8, y)) / 16, (smooth(tin, east, y + 8) - smooth(tin, east, y - 8)) / 16];
      const [px, py] = area.at(east, y);
      const turn = (Math.atan2(slope[0], slope[1]) * 180) / Math.PI;
      const words = String(level).replace('.', ',');
      const back = tint(level).map((part) => Math.round(part * 0.98));
      labels += `<g transform="translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${turn.toFixed(1)})"><rect x="${-11 - words.length * 8}" y="-20" width="${22 + words.length * 16}" height="40" rx="14" fill="rgb(${back})"/>${text(0, 12, words, `text-anchor="middle" font-size="33" fill="${level > 6 ? '#fff' : '#0b2c4c'}"`)}</g>`;
    }
  }
  return labels;
}

// 1. Peta utama.
const main = sheet(100, 62, 1420);
const mapBase = Buffer.from(paper);
lay(mapBase, tin, main);
const foot = main.top + main.height + 92;
await save('peta-batimetri', border(main) + ticks(main) + contourLabels(main, [70, 545]) + legend(104, foot, 720) + ruler(980, foot + 4, main.scale) + north(1480, foot + 34), mapBase);

// 2. Lajur kapal: satu titik tiap dua detik, warnanya kedalaman.
const track = (area, radius) =>
  fixes.map((fix) => {
    const [x, y] = area.local(fix);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius}" fill="rgb(${tint(fix.median11).map(Math.round)})" stroke="#1b567f" stroke-width=".8"/>`;
  }).join('');
const plain = (area) => `<rect x="${area.left}" y="${area.top}" width="${area.width}" height="${area.height}" fill="#fff"/>`;
await save('peta-batimetri-lajur', plain(main) + border(main) + ticks(main) + track(main, 5.2) + legend(104, foot, 720) + ruler(980, foot + 4, main.scale) + north(1480, foot + 34));

// 3. Lonjakan di satu lajur, sebelum dibuang.
const metres = (fix) => fix.northing_m - south;
const one = fixes.filter(({ lajur }) => lajur === 'L17');
const box = { left: 120, top: 70, width: 1410, height: 700 };
const deepest = Math.ceil(Math.max(...one.map(({ d_MSL }) => d_MSL)) / 5) * 5;
const put = (far, depth) => [box.left + (far / 305) * box.width, box.top + (depth / deepest) * box.height];
let profile = `<rect x="${box.left}" y="${box.top}" width="${box.width}" height="${box.height}" fill="#fff" stroke="#a9cde4" stroke-width="2"/>`;
for (let depth = 0; depth <= deepest; depth += 5) {
  const [x, y] = put(0, depth);
  profile += `<path d="M${x} ${y}H${box.left + box.width}" stroke="#dbe9f2" stroke-width="2"/>${text(x - 16, y + 9, depth ? depth : '0 m', 'text-anchor="end" font-size="34"')}`;
}
for (let far = 0; far <= 300; far += 50) profile += text(put(far, 0)[0], box.top + box.height + 48, far === 300 ? '300 m' : far, 'text-anchor="middle" font-size="34"');
const kept = one.filter(({ outlier }) => !outlier);
profile += `<path d="M${kept.map((fix) => put(metres(fix), fix.d_MSL).map((part) => part.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="#1f78c8" stroke-width="4"/>`;
profile += kept.map((fix) => put(metres(fix), fix.d_MSL)).map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="#1f78c8" stroke="#fff" stroke-width="2"/>`).join('');
for (const fix of one.filter(({ outlier }) => outlier)) {
  const [x, y] = put(metres(fix), fix.d_MSL);
  const [, bed] = put(0, fix.median11);
  profile += `<path d="M${x} ${bed}V${y}" stroke="#d9660a" stroke-width="3" stroke-dasharray="4 9"/><circle cx="${x}" cy="${y}" r="15" fill="url(#titik)" stroke="#fff" stroke-width="3"/>${text(x + (metres(fix) > 250 ? -28 : 28), y + 9, `${fix.d_MSL.toFixed(1).replace('.', ',')} m`, `text-anchor="${metres(fix) > 250 ? 'end' : 'start'}" font-size="36"`)}`;
}
await save('peta-batimetri-lonjakan', profile);

// 4. Titik potong lajur utama dan lajur silang. Makin besar titiknya, makin besar selisih kedua kedalamannya.
const lines = (area) => {
  const paths = new Map();
  for (const fix of fixes) paths.set(fix.lajur, [...(paths.get(fix.lajur) ?? []), area.local(fix).map((part) => part.toFixed(1)).join(' ')]);
  return [...paths.values()].map((points) => `<path d="M${points.join('L')}" fill="none" stroke="#6fa9d0" stroke-width="2.500"/>`).join('');
};
const size = (gap) => 5 + Math.sqrt(Math.abs(gap)) * 26;
const strict = ({ lolos_Khusus: pass }) => pass === 1;
const cross = crossings
  .map((point) => {
    const [x, y] = main.local(point);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${size(point.selisih).toFixed(1)}" fill="${strict(point) ? '#1f78c8' : 'url(#titik)'}" stroke="#fff" stroke-width="2.500"/>`;
  })
  .join('');
let sizes = '';
[0.05, 0.2, 0.5].forEach((gap, i) => {
  const x = 130 + i * 220;
  sizes += `<circle cx="${x}" cy="${foot + 26}" r="${size(gap)}" fill="${i === 2 ? 'url(#titik)' : '#1f78c8'}" stroke="#fff" stroke-width="2.500"/>${text(x + 36, foot + 38, `${gap * 100} cm`, 'font-size="34"')}`;
});
await save('peta-batimetri-titik-potong', plain(main) + border(main) + ticks(main) + lines(main) + cross + sizes + ruler(980, foot + 4, main.scale) + north(1480, foot + 34));

// 5. Dua metode berdampingan, warnanya sama.
const [upper, lower] = [sheet(330, 34, 900), sheet(330, 484, 900)];
const pair = Buffer.from(paper);
lay(pair, idw, upper, { contours: false, exaggerate: 14 });
lay(pair, tin, lower, { contours: false, exaggerate: 14 });
const side = (area, name) => text(area.left - 44, area.top + area.height / 2 + 16, name, 'text-anchor="end" font-size="56"');
const tower = `<g transform="translate(1300 830) rotate(-90)"><rect width="760" height="28" rx="4" fill="url(#dalam)" stroke="#7fa9c6" stroke-width="1.500"/></g>` + [0, 2.5, 5, 7.5, 10, 12.5].map((level) => text(1346, 842 - (level / 13) * 760, `${String(level).replace('.', ',')} m`, 'font-size="34"')).join('');
await save('peta-batimetri-metode', border(upper) + border(lower) + side(upper, 'IDW') + side(lower, 'TIN') + tower, pair);

// 6. Balok tiga dimensi dilihat dari laut (utara) ke arah pantai. Tegaknya dilebihkan 13 kali.
const TALLER = 13;
const FLOOR = -16 * TALLER;
const surface = (x, y) => -smooth(tin, x, y) * TALLER;
const FINE = 1;
const [fw, fh] = [Math.ceil(wide / FINE) + 2, Math.ceil(tall / FINE) + 2];
const fine = new Float32Array(fw * fh);
for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) fine[y * fw + x] = surface(Math.min(x * FINE, wide), Math.min(y * FINE, tall));
const level = (x, y) => {
  const [ix, iy] = [clamp(Math.floor(x), 0, fw - 2), clamp(Math.floor(y), 0, fh - 2)];
  const [tx, ty] = [x - ix, y - iy];
  const i = iy * fw + ix;
  return (fine[i] * (1 - tx) + fine[i + 1] * tx) * (1 - ty) + (fine[i + fw] * (1 - tx) + fine[i + fw + 1] * tx) * ty;
};
const unit = (v) => v.map((part) => part / Math.hypot(...v));
const eye = [wide * 0.5, tall + 640, 330];
const target = [wide * 0.5, tall * 0.5, -128];
const ahead = unit(target.map((part, i) => part - eye[i]));
const right = unit([ahead[1], -ahead[0], 0]);
const up = [right[1] * ahead[2] - right[2] * ahead[1], right[2] * ahead[0] - right[0] * ahead[2], right[0] * ahead[1] - right[1] * ahead[0]];
const FOCAL = 1.95;
const SS = 2;
function look(px, py) {
  const [sx, sy] = [(px / WIDTH - 0.5) * 2, (0.5 - py / HEIGHT) * 2 * (HEIGHT / WIDTH)];
  const ray = unit(ahead.map((part, i) => part * FOCAL + right[i] * sx + up[i] * sy));
  // Bagian sinar yang ada di dalam kotaknya.
  let [near, far, face] = [0, Infinity, -1];
  [[0, wide], [0, tall], [FLOOR, 0]].forEach(([low, high], axis) => {
    const [a, b] = [(low - eye[axis]) / ray[axis], (high - eye[axis]) / ray[axis]].sort((m, n) => m - n);
    if (a > near) [near, face] = [a, axis];
    far = Math.min(far, b);
  });
  if (near >= far) return undefined;
  const point = (t) => eye.map((part, i) => part + ray[i] * t);
  const above = (t) => { const [x, y, z] = point(t); return z - level(x, y); };
  if (above(near + 1e-6) < 0) {
    // Dinding baloknya: lapisan pasir yang makin gelap ke bawah.
    const [x, y, z] = point(near);
    const top = level(x, y);
    const share = clamp((top - z) / (top - FLOOR), 0, 1);
    const light = face === 1 ? 1 : 0.84;
    const rim = clamp(1 - (top - z) / 3, 0, 1) * 0.5;
    return [226 - 62 * share, 205 - 70 * share, 168 - 66 * share].map((part) => clamp(part * light + (255 - part) * rim, 0, 255));
  }
  let t = near;
  while (t < far) {
    const next = Math.min(far, t + 2);
    if (above(next) < 0) {
      let [low, high] = [t, next];
      for (let i = 0; i < 8; i++) above((low + high) / 2) > 0 ? (low = (low + high) / 2) : (high = (low + high) / 2);
      const [x, y] = point(high);
      return paint(tin, x, y, high / FOCAL / (WIDTH / 2) / Math.max(0.35, -ray[2]) ** 0.5, { exaggerate: 9 });
    }
    t = next + 1e-9;
    if (next === far) break;
  }
  return undefined;
}
const block = Buffer.from(paper);
for (let y = 0; y < HEIGHT; y++) {
  for (let x = 0; x < WIDTH; x++) {
    const sum = [0, 0, 0];
    const back = (y * WIDTH + x) * 3;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) (look(x + (i + 0.5) / SS, y + (j + 0.5) / SS) ?? [paper[back], paper[back + 1], paper[back + 2]]).forEach((part, k) => (sum[k] += part));
    sum.forEach((part, k) => (block[back + k] = part / SS ** 2));
  }
}
await save('peta-batimetri-balok', legend(490, 802, 620), block);

// Angka untuk grafik dan kalimatnya.
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const rmse = (name) => Math.sqrt(mean(hidden.map((point) => point[name] ** 2)));
const round = (value, digits = 2) => +value.toFixed(digits);
const along = (rows, value) => rows.map((row) => [round(metres(row), 1), round(value(row))]);
const lineOf = (name) => along(fixes.filter(({ lajur, outlier }) => lajur === name && !outlier), ({ d_MSL }) => d_MSL);
const shown = hidden.filter(({ lajur }) => lajur === 'L15');
mkdirSync('src/content/temuan', { recursive: true });
writeFileSync(
  'src/content/temuan/peta-batimetri.json',
  JSON.stringify({
    fixes: fixes.length,
    spikes: fixes.filter(({ outlier }) => outlier).length,
    hidden: {
      points: hidden.length,
      tin: round(rmse('galat_TIN'), 4),
      idw: round(rmse('galat_IDW'), 4),
      line: { real: along(shown, (row) => row.d_MSL), tin: along(shown, (row) => row.m2_1), idw: along(shown, (row) => row.m1_1) },
    },
    seabed: { bank: lineOf('L10'), channel: lineOf('L13'), slope: lineOf('L21') },
    crossings: {
      points: crossings.length,
      bias: round(mean(crossings.map(({ selisih }) => selisih)), 4),
      raw: round(mean(crossings.map(({ selisih_tp }) => selisih_tp)), 4),
      special: round(mean(crossings.map(({ lolos_Khusus }) => lolos_Khusus)), 4),
      order1: round(mean(crossings.map(({ lolos_Orde1 }) => lolos_Orde1)), 4),
    },
  }),
);
const { hidden: h, crossings: c } = JSON.parse(readFileSync('src/content/temuan/peta-batimetri.json', 'utf8'));
console.log({ ...h, line: h.line.real.length }, c);
