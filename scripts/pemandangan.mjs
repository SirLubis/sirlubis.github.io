// Menyusun dua pemandangan Akuarium dari foto (asalnya di docs/kredit-foto.md): taman karang dan kapal karam.
// Pemandangan ketiga, laut lepas, disusun scripts/ikan.mjs.
//
//   node scripts/pemandangan.mjs <folder berisi foto aslinya>
import path from 'node:path';
import sharp from 'sharp';

const folder = process.argv[2];
if (!folder) throw new Error('Tulis folder fotonya: node scripts/pemandangan.mjs <folder>');
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Punggung karangnya digambar tangan pada foto setinggi 1000, supaya air di belakangnya terlihat. */
const RIDGES = {
  warna: {
    wide: 1500,
    line: '112,1010 104,420 92,340 84,268 105,208 150,193 200,166 268,155 330,178 380,190 412,236 440,243 468,212 486,186 500,140 520,102 556,82 612,82 640,108 648,160 648,192 700,204 735,232 745,268 790,262 832,243 850,232 840,172 836,120 860,82 900,66 934,88 943,130 934,172 965,176 985,200 984,232 1010,250 1045,268 1040,215 1028,175 1020,112 1060,76 1130,52 1200,48 1258,70 1290,108 1328,160 1346,222 1362,234 1372,190 1400,152 1440,142 1510,146 1510,1010',
  },
  anemon: {
    wide: 1500,
    line: '-10,436 40,398 78,346 98,322 148,312 162,292 214,290 236,312 284,314 304,344 350,350 360,310 394,298 376,242 400,214 440,200 456,150 500,146 552,146 602,150 650,160 700,184 750,208 800,240 846,266 890,308 912,342 950,390 990,410 1002,384 1050,356 1070,350 1100,368 1150,384 1200,358 1250,374 1300,380 1340,408 1392,442 1424,492 1466,545 1472,600 1472,652 1438,690 1458,730 1482,780 1492,840 1500,1010 -10,1010',
  },
  taman: {
    wide: 1333,
    line: '-10,532 40,548 90,532 150,540 200,542 260,545 302,548 318,520 345,488 400,460 440,449 520,448 600,447 640,470 700,500 760,520 800,546 834,574 834,602 802,636 788,700 772,770 720,860 690,1010 -10,1010',
  },
};

/**
 * Menaruh karang di depan airnya. `haze`: seberapa tertutup birunya air, paling tebal di punggungnya karena di sana ia
 * paling jauh dari kaca.
 */
async function plant(out, [W, H], back, { name, at, scale, haze, light = 1.12 }) {
  const { wide, line } = RIDGES[name];
  const [w, h] = [Math.round(wide * scale), Math.round(1000 * scale)];
  const photo = await sharp(path.join(folder, `${name}.jpg`)).rotate().resize(w, h, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${wide} 1000" preserveAspectRatio="none"><rect width="100%" height="100%"/><polygon points="${line}" fill="#fff"/></svg>`;
  const cover = (soft) => sharp(Buffer.from(svg)).blur(soft).extractChannel(0).raw().toBuffer();
  const [edge, rim, deep] = await Promise.all([cover(2.2), cover(15 * scale), cover(36 * scale)]);
  for (let y = 0; y < h; y++) {
    const v = y + at[1];
    if (v < 0 || v >= H) continue;
    for (let x = 0; x < w; x++) {
      const u = x + at[0];
      if (u < 0 || u >= W) continue;
      const [i, o] = [y * w + x, (v * W + u) * 3];
      const [r, g, b] = [photo[i * 3], photo[i * 3 + 1], photo[i * 3 + 2]];
      // Sela gelap di antara tentakel di tepinya adalah latar fotonya, jadi ikut dibuang.
      const gap = smooth(26, 74, r * 0.5 + g * 0.8) + smooth(0.8, 0.98, rim[i] / 255);
      const a = smooth(0.35, 0.8, edge[i] / 255) * Math.min(1, gap);
      if (a < 0.004) continue;
      const far = haze * (1.25 - smooth(0.5, 1, deep[i] / 255));
      [r, g, b].forEach((c, k) => (out[o + k] += (c * (1 - far) * light + back[o + k] * far - out[o + k]) * a));
    }
  }
}

async function save(out, [width, height], file, quality) {
  const { size } = await sharp(Buffer.from(Uint8ClampedArray.from(out)), { raw: { width, height, channels: 3 } }).webp({ quality, effort: 6 }).toFile(`src/images/foto/${file}`);
  console.log(file, Math.round(size / 1024) + ' KB');
}

async function garden() {
  const size = [2400, 1200];
  const [W, H] = size;
  const water = await sharp(path.join(folder, 'taman.jpg')).extract({ left: 0, top: 0, width: 2400, height: 560 }).blur(16).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const out = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    // Air foto aslinya gelap: dicerahkan, paling terang di dekat permukaan.
    const top = smooth(0.62, 0, Math.floor(i / W) / H);
    const grain = (Math.random() - 0.5) * 2;
    out[i * 3] = water[i * 3] * 0.7 + 12 * top + grain;
    out[i * 3 + 1] = water[i * 3 + 1] * (1.46 + 0.62 * top) + 6 + grain;
    out[i * 3 + 2] = water[i * 3 + 2] * (1.32 + 0.52 * top) + 10 + grain;
  }
  const back = Float32Array.from(out);
  for (const one of [
    { name: 'taman', at: [560, 268], scale: 0.86, haze: 0.5, light: 1.3 },
    { name: 'warna', at: [930, 440], scale: 1, haze: 0.3 },
    { name: 'anemon', at: [-24, 486], scale: 0.95, haze: 0.1 },
  ]) await plant(out, size, back, one);
  await save(out, size, 'taman-karang.webp', 74);
}

async function wreck() {
  const size = [2048, 1152];
  const [W, H] = size;
  // Bagian kiri foto aslinya berisi penyelam. Airnya di sana diganti dengan rata-rata air kosong di sebelahnya.
  const { data, info } = await sharp(path.join(folder, 'kapal.jpg')).extract({ left: 1290, top: 0, width: 1910, height: 1798 }).resize({ height: H }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const room = W - w;
  const SAND = 1010;
  const plain = Array.from({ length: H }, (_, y) => {
    const sum = [0, 0, 0, 0];
    // Bayangan kapalnya di air tidak ikut, jadi di atas pasirnya dirata-rata lebih lebar.
    const wide = 14 + 90 * smooth(1030, 960, y);
    for (let v = Math.round(Math.max(0, y - wide)); v <= Math.min(H - 1, y + wide); v += 2) for (let x = 90; x < 210; x += 3) {
      for (let k = 0; k < 3; k++) sum[k] += data[(v * w + x) * 3 + k];
      sum[3]++;
    }
    return sum.slice(0, 3).map((s) => s / sum[3]);
  });
  const out = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const own = smooth(room + 80, room + 230, x);
    // Pasirnya dicerminkan dari yang di depan kapal.
    const floor = smooth(1012, 1046, y);
    const turn = 2 * SAND - x;
    const mirror = x < SAND ? (turn > 1490 ? 2 * 1490 - turn : turn) - room : x - room;
    const p = plain[y].map((flat, k) => {
      const base = floor ? flat + (data[(y * w + mirror) * 3 + k] - flat) * floor : flat;
      return own ? base + (data[(y * w + Math.max(0, x - room)) * 3 + k] - base) * own : base;
    });
    // Fotonya biru semua. Hijaunya diangkat dan gelapnya ditarik, supaya kapalnya terbaca.
    const flat = smooth(0.05, 0.72, plain[y][1] / 255);
    const seen = smooth(0.05, 0.72, p[1] / 255);
    const c = Math.min(1, Math.max(0, seen + (seen - Math.min(0.5, flat)) * 0.55 * own * (1 - floor)));
    const top = smooth(0.9, 0, y / H);
    const grain = (1 - own) * (1 - floor) * (Math.random() - 0.5) * 3;
    [c * 62 + c * c * 60, 16 + c * 196 + 30 * top, 82 + c * 150 + 44 * top].forEach((v, k) => (out[(y * W + x) * 3 + k] = v + grain));
  }
  await plant(out, size, Float32Array.from(out), { name: 'taman', at: [-30, 392], scale: 0.98, haze: 0.22, light: 1.3 });
  await save(out, size, 'kapal-karam.webp', 72);
}
await Promise.all([garden(), wreck()]);
