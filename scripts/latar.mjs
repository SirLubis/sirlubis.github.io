// Pemandangan desktop: disusun dari beberapa foto menjadi satu, dipakai oleh foto.mjs.
// Langit biru pekat, awan, kota di kanan, deretan pohon, dan rumput luas.
import sharp from 'sharp';

const [W, H] = [2400, 1500];
const clamp = (x) => Math.max(0, Math.min(1, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Tepi atas rumput: melandai ke tengah, naik lagi ke kanan. */
const horizon = (x) => {
  const t = x / W;
  return 1062 + 26 * Math.sin(t * Math.PI * 1.15) - 70 * smooth(0.62, 1.05, t);
};

const pixels = async (image) => {
  const { data, info } = await image.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};

const layer = (data, width, height) => sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();

/**
 * Memotong benda dari langitnya. Hanya langit yang tersambung ke tepi atas yang dibuang.
 * `sides`: lebar sisi kiri dan kanan yang memudar, supaya sambungannya tidak terlihat.
 */
export async function cutout(image, skyness, color, sides = 0) {
  const { data, w, h } = await pixels(image);
  const sky = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) sky[i] = skyness(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
  const open = new Uint8Array(w * h);
  const queue = [];
  for (let x = 0; x < w; x++) queue.push(x);
  while (queue.length) {
    const i = queue.pop();
    if (open[i]) continue;
    open[i] = 1;
    // Titik tepi ikut dibuka supaya potongannya halus, tetapi tidak diteruskan.
    if (sky[i] < 0.5) continue;
    const x = i % w;
    if (x > 0) queue.push(i - 1);
    if (x < w - 1) queue.push(i + 1);
    if (i >= w) queue.push(i - w);
    if (i < w * (h - 1)) queue.push(i + w);
  }
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const rgb = color([data[i * 3], data[i * 3 + 1], data[i * 3 + 2]], Math.floor(i / w) / h);
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.max(0, Math.min(255, rgb[c]));
    const x = (i % w) / w;
    const side = sides ? smooth(0, sides, x) * smooth(0, sides, 1 - x) : 1;
    out[i * 4 + 3] = Math.round(255 * (open[i] ? 1 - sky[i] : 1) * side);
  }
  return layer(out, w, h);
}

/**
 * Awan: makin putih makin tampak. Sisi potongannya dan bagian bawahnya memudar.
 * `tone`: terang paling gelap dan paling putih di foto itu, supaya lekuk awannya tetap terlihat.
 */
export async function cloud(image, [from, to], tone, fade = 0) {
  const { data, w, h } = await pixels(image);
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    const light = clamp(((r * 0.4 + g * 0.35 + b * 0.25) / 255 - tone[0]) / (tone[1] - tone[0]));
    // Bayangan awan dijadikan biru muda, bukan abu-abu.
    [172, 208, 238].forEach((shade, c) => (out[i * 4 + c] = shade + (255 - shade) * light));
    const [x, y] = [(i % w) / w, Math.floor(i / w) / h];
    const sides = smooth(0, 0.06, x) * smooth(0, 0.06, 1 - x) * smooth(0, 0.04, y);
    out[i * 4 + 3] = 255 * smooth(from, to, r / Math.max(b, 1)) * sides * (fade ? 1 - smooth(1 - fade, 1, y) : 1);
  }
  return layer(out, w, h);
}

/** Matahari: silau bulat dengan sinar tipis yang memudar, seperti di foto yang menghadap cahaya. */
const sun = (x, y) => {
  const rays = [15, 75, 135]
    .map((angle) => `<ellipse rx="185" ry="7" transform="rotate(${angle})" fill="url(#r)"/>`)
    .join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <radialGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset=".12" stop-color="#fff" stop-opacity=".92"/>
    <stop offset=".2" stop-color="#d9f5ff" stop-opacity=".5"/><stop offset=".45" stop-color="#9adcff" stop-opacity=".16"/>
    <stop offset="1" stop-color="#8fd8ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="r"><stop offset=".2" stop-color="#fff"/><stop offset="1" stop-color="#e6f8ff" stop-opacity="0"/></radialGradient>
    <filter id="b" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="2.5"/></filter></defs>
    <g transform="translate(${x} ${y})"><circle r="360" fill="url(#g)"/><g filter="url(#b)">${rays}</g></g></svg>`);
};

/** Bintang, makin jarang ke arah cakrawala, dan bulan sabit tipis. Letaknya selalu sama. */
const stars = (moon) => {
  const random = (i) => Math.abs(Math.sin(i * 127.1) * 43758.5453) % 1;
  const dots = Array.from({ length: 620 }, (_, i) => {
    const [x, y, big] = [random(i) * W, random(i + 0.37) ** 1.25 * 900, random(i + 0.71)];
    const r = 0.7 + 2 * big ** 9;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" opacity="${((0.25 + 0.75 * big) * (1 - (y / 960) ** 2)).toFixed(2)}"/>`;
  }).join('');
  if (!moon) return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g fill="#eaf4ff">${dots}</g></svg>`);
  const [x, y] = moon;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <radialGradient id="g"><stop offset=".1" stop-color="#cfe6ff" stop-opacity=".42"/><stop offset=".4" stop-color="#8fc0f5" stop-opacity=".12"/><stop offset="1" stop-color="#8fc0f5" stop-opacity="0"/></radialGradient>
    <mask id="m"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="${x - 24}" cy="${y - 12}" r="50" fill="#000"/></mask>
    <filter id="b"><feGaussianBlur stdDeviation="1.2"/></filter></defs>
    <g fill="#eaf4ff">${dots}</g><circle cx="${x}" cy="${y}" r="300" fill="url(#g)"/>
    <circle cx="${x}" cy="${y}" r="54" fill="#fdfbee" mask="url(#m)" filter="url(#b)"/></svg>`);
};

/**
 * Suasana lain untuk pemandangan yang sama. Tiap benda diwarnai sendiri: `sky` warna langit dari atas ke cakrawala,
 * `cloud` warna bayangan dan terangnya awan, sisanya pengali merah, hijau, dan biru.
 */
const MOODS = {
  senja: {
    sky: [[0, '#233a86'], [0.2, '#56539f'], [0.38, '#a8659f'], [0.52, '#ee8468'], [0.62, '#ffb562'], [0.7, '#ffe6a6']],
    cloud: [[142, 88, 138], [255, 204, 160]],
    city: [0.74, 0.5, 0.56],
    trees: [0.5, 0.36, 0.3],
    lawn: [0.92, 0.6, 0.4],
    haze: '#ffd79a',
    lamps: 0.16,
  },
  malam: {
    sky: [[0, '#040a24'], [0.25, '#081a45'], [0.45, '#0f3468'], [0.6, '#1d5a8c'], [0.7, '#4a93b4']],
    cloud: [[16, 34, 74], [92, 130, 180]],
    city: [0.17, 0.24, 0.42],
    trees: [0.1, 0.17, 0.26],
    lawn: [0.13, 0.23, 0.42],
    haze: '#4d93b8',
    lamps: 0.3,
  },
};

/** Mengalikan warna sebuah gambar. Untuk awan, terangnya dipetakan ke antara dua warna. */
async function tint(input, [r, g, b], lamps = 0) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const random = (x, y) => Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const bright = (data[i] + data[i + 1] + data[i + 2]) / 765;
      data[i] *= r;
      data[i + 1] *= g;
      data[i + 2] *= b;
      // Jendela yang lampunya menyala: petak kecil di muka gedungnya, tidak di tepi atau di langitnya.
      if (!lamps || data[i + 3] < 250) continue;
      const [column, floor] = [Math.floor(x / 6), Math.floor(y / 7)];
      const lit = random(column, floor) < lamps * (0.35 + 0.65 * random(Math.floor(x / 42), Math.floor(y / 90)));
      if (!lit || x % 6 > 3 || y % 7 > 3 || bright < 0.16) continue;
      const warm = 0.55 + 0.45 * random(floor, column);
      data[i] = Math.max(data[i], 255 * warm);
      data[i + 1] = Math.max(data[i + 1], 208 * warm);
      data[i + 2] = Math.max(data[i + 2], 122 * warm);
    }
  }
  return layer(data, width, height);
}

async function recolor(input, [dark, light]) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const light01 = clamp((data[i] - 172) / 83);
    for (let c = 0; c < 3; c++) data[i + c] = dark[c] + (light[c] - dark[c]) * light01;
  }
  return layer(data, info.width, info.height);
}

/** Langit di tepi atas foto kepala, supaya bisa disambung ke atas. */
export const CLEAR_SKY = '#0b4aaf';

/**
 * `clear`: langitnya kosong dan tetap pekat sampai dekat cakrawala, untuk tulisan putih di kiri.
 * `part`: `front` hanya kota, pohon, dan rumputnya, sebagai siluet putih di atas hitam. `sky` hanya langit dan awannya.
 * Keduanya untuk matahari terbit di src/scripts/lake.ts.
 */
export async function landscape(photo, { withSun = true, withMoon = true, clear = false, part = 'all', mood } = {}) {
  const look = MOODS[mood];
  const crop = (name, left, top, width, height) => photo(name).extract({ left, top, width, height });

  const stops = (
    look
      ? look.sky
      : clear
      ? [[0, CLEAR_SKY], [0.3, '#0f56bd'], [0.48, '#1565c4'], [0.6, '#2173cc'], [0.645, '#5cb0e6'], [0.69, '#c9ecfb']]
      : [[0, '#0b4fb8'], [0.22, '#1263cb'], [0.42, '#2f97e2'], [0.58, '#7accf3'], [0.7, '#e2f6ff']]
  )
    .map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`)
    .join('');
  const sky = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <linearGradient id="a" x2="0" y2="1">${stops}</linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#a)"/></svg>`);

  const bank = await cloud(crop('awan', 0, 1010, 2600, 723).resize(1750), [0.5, 0.86], [0.8, 1], 0.4);
  const heap = await cloud(crop('gumpal', 40, 500, 1800, 833).resize(1350), [0.42, 0.8], [0.5, 0.95], 0.35);
  const single = await cloud(crop('awan-satu', 130, 240, 1380, 800).resize(560), [0.56, 0.86], [0.45, 0.85]);

  const city = await cutout(
    crop('gedung', 330, 520, 2180, 1040).resize(860),
    (r, _g, b) => smooth(55, 105, b - r) * smooth(120, 165, b),
    ([r, g, b], y) => {
      const haze = 0.08 + 0.22 * y;
      return [r, g, b].map((v, i) => v * 1.08 * (1 - haze) + [214, 238, 250][i] * haze);
    },
  );

  const green = ([r, g, b]) => [r * 1.4 + g * 0.3, g * 1.5 + 10, Math.min(b, g * 0.6) * 0.9];
  const leaves = (_r, g, b) => smooth(-6, 26, b - g) + (1 - smooth(-6, 26, b - g)) * smooth(150, 200, b);
  const row = (width) => cutout(crop('pohon', 0, 1090, 2600, 385).resize(width), leaves, green, 0.05);
  const trees = await row(1130);
  const treesBack = await sharp(await row(960)).flop().toBuffer();

  // Rumput: tepi atasnya mengikuti lengkung cakrawala, paling terang di kejauhan.
  const { data: lawn, w, h } = await pixels(crop('halaman', 0, 980, 2600, 753).resize(W, 560, { fit: 'fill' }));
  const field = Buffer.alloc(W * H * 4);
  for (let x = 0; x < W; x++) {
    const top = horizon(x);
    for (let y = Math.floor(top); y < H; y++) {
      const v = clamp((y - top) / (H - top));
      const from = (Math.min(h - 1, Math.floor(v * h)) * w + x) * 3;
      const to = (y * W + x) * 4;
      const [r, g, b] = [lawn[from], lawn[from + 1], lawn[from + 2]];
      const glow = 0.32 * (1 - smooth(0, 0.35, v));
      const depth = 1 - 0.16 * smooth(0.45, 1, v);
      field[to] = Math.min(255, (r * 0.72 * depth) * (1 - glow) + 190 * glow);
      field[to + 1] = Math.min(255, (g * 1.02 * depth) * (1 - glow) + 232 * glow);
      field[to + 2] = Math.min(255, (b * 0.75 * depth) * (1 - glow) + 60 * glow);
      field[to + 3] = Math.round(255 * clamp(y - top + 0.5));
    }
  }

  // Kabut putih tipis di cakrawala, supaya awan dan kotanya menyatu.
  const hazeTop = clear ? 930 : 800;
  const haze = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
    <linearGradient id="h" x2="0" y2="1"><stop offset="0" stop-color="${look?.haze ?? '#f4fcff'}" stop-opacity="0"/><stop offset="1" stop-color="${look?.haze ?? '#f4fcff'}" stop-opacity=".9"/></linearGradient></defs>
    <rect y="${hazeTop}" width="${W}" height="${1030 - hazeTop}" fill="url(#h)"/></svg>`);

  const near = [
    { input: city, left: 1470, top: 655 },
    { input: treesBack, left: -330, top: 945 },
    { input: treesBack, left: 560, top: 955 },
    { input: treesBack, left: 1460, top: 925 },
    { input: trees, left: -30, top: 935 },
    { input: trees, left: 880, top: 955 },
    { input: trees, left: 1840, top: 885 },
    { input: await layer(field, W, H), left: 0, top: 0 },
  ];
  if (part === 'front') {
    const empty = sharp({ create: { width: W, height: H, channels: 4, background: '#0000' } });
    return sharp(await empty.composite(near).png().toBuffer()).extractChannel('alpha').png().toBuffer();
  }

  if (look) {
    const [bankTint, heapTint, singleTint] = await Promise.all([bank, heap, single].map((input) => recolor(input, look.cloud)));
    const sunset = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
      <radialGradient id="g"><stop offset="0" stop-color="#fffbe6"/><stop offset=".07" stop-color="#fff3c4"/><stop offset=".1" stop-color="#ffdf8e" stop-opacity=".75"/>
      <stop offset=".35" stop-color="#ffb35c" stop-opacity=".34"/><stop offset="1" stop-color="#ff8a4a" stop-opacity="0"/></radialGradient></defs>
      <circle cx="1120" cy="905" r="820" fill="url(#g)"/></svg>`);
    const tinted = [];
    for (const [i, { input, left, top }] of near.entries()) {
      const colour = i === 0 ? look.city : i === near.length - 1 ? look.lawn : look.trees;
      tinted.push({ input: await tint(input, colour, i === 0 ? look.lamps : 0), left, top });
    }
    return sharp(sky)
      .composite([
        ...(mood === 'malam' ? [{ input: stars(withMoon && [1780, 300]), left: 0, top: 0 }] : []),
        { input: singleTint, left: 330, top: 210 },
        { input: bankTint, left: -210, top: 640 },
        { input: heapTint, left: 1130, top: 505 },
        { input: haze, left: 0, top: 0 },
        ...(mood === 'senja' ? [{ input: sunset, left: 0, top: 0 }] : []),
        ...tinted,
      ])
      .png()
      .toBuffer();
  }

  return sharp(sky)
    .composite([
      ...(clear ? [] : [{ input: single, left: 330, top: 210 }, { input: bank, left: -210, top: 640 }]),
      { input: heap, left: 1130, top: 505 },
      { input: haze, left: 0, top: 0 },
      ...(withSun && part !== 'sky' ? [{ input: sun(2050, 385), left: 0, top: 0 }] : []),
      ...(part === 'sky' ? [] : near),
    ])
    .png()
    .toBuffer();
}
