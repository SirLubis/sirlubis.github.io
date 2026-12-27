// Membersihkan dan melebarkan foto meja komputer, dasar gambar layar Power. Dipakai ruang/buat.mjs.
//
//   node scripts/meja.mjs <folder foto asli> <keluaran.png>
//
// Asal fotonya ada di docs/kredit-foto.md. Butuh sekitar setengah menit.
//
// Semua angka letak di sini cocok hanya untuk foto itu. Letak benda di website memakai piksel
// foto meja yang sudah dilebarkan (4240 x 2400): lihat `.room` di aero.css dan src/lib/camera.ts.
import sharp from 'sharp';
import { erode, fill } from './isi.mjs';

const [source, output] = process.argv.slice(2);
if (!output) throw new Error('node scripts/meja.mjs <folder foto asli> <keluaran.png>');

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, value) => {
  const t = clamp((value - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Angka acak -1..1 yang selalu sama urutannya, supaya hasilnya bisa diulang. */
const randomFrom = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed / 2147483647 - 0.5) * 2;
};
const bytes = (values) => Buffer.from(Uint8ClampedArray.from(values));

const polygon = (points, dx = 0, dy = 0) =>
  `<polygon points="${points.map(([x, y]) => `${x + dx},${y + dy}`).join(' ')}"/>`;
const box = ([x0, y0, x1, y1], radius = 6, dx = 0, dy = 0) =>
  `<rect x="${x0 + dx}" y="${y0 + dy}" width="${x1 - x0}" height="${y1 - y0}" rx="${radius}"/>`;

/** Topeng 0..255 dari bentuk SVG. */
async function mask(width, height, shapes, blur = 0) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="#000"/><g fill="#fff">${shapes}</g></svg>`;
  const image = sharp(Buffer.from(svg)).removeAlpha().extractChannel(0);
  return (blur ? image.blur(blur) : image).raw().toBuffer();
}

async function pixels(image) {
  return new Float32Array(await image.removeAlpha().raw().toBuffer());
}

const [PHOTO_W, H] = [3600, 2400];
/** Dinding kiri yang ditambahkan. Semua koordinat di bawah tetap memakai piksel foto aslinya. */
const EXTRA = 640;
const W = PHOTO_W + EXTRA;

/** Sudut kaca monitor, dan cembung keempat tepinya: a + bt + ct² piksel ke luar (atas, kanan, bawah, kiri). */
const GLASS = [[1621.5, 594], [2388, 528], [2429, 1124], [1684, 1231]];
const BULGE = [
  [3.5065, 6.8888, -6.7822],
  [0.4835, 35.7853, -35.1229],
  [-0.5351, 22.3316, -20.5584],
  [1.5453, -13.1609, 13.667],
];

/** Menimpa `px` dengan `patch` lewat topeng, ditambah butiran seperti di fotonya. */
function blend(px, patch, soft, random, grain) {
  for (let i = 0; i < soft.length; i++) {
    const share = soft[i] / 255;
    if (!share) continue;
    const speck = (random() + random()) * grain;
    for (let c = 0; c < 3; c++) px[i * 3 + c] += (patch[i * 3 + c] + speck - px[i * 3 + c]) * share;
  }
}

/** Menghapus logo, papan keterangan toko, dan kabel, lalu melebarkan dinding kiri. */
async function clean() {
  const width = PHOTO_W;
  const px = await pixels(sharp(`${source}/meja.jpg`));
  const random = randomFrom(7);
  const known = (hidden, area) => hidden.map((value, i) => (!value && (!area || area[i]) ? 1 : 0));

  // Logo dan tulisan kecil di permukaan polos.
  const marks = [
    [1684, 1252, 1792, 1312], [1200, 1164, 1284, 1208], [2572, 966, 2644, 1010], [744, 1430, 860, 1492],
    [528, 1014, 588, 1056], [692, 992, 786, 1044], [854, 984, 944, 1018], [600, 1762, 678, 1842],
    [994, 1722, 1058, 1772], [2506, 1386, 2570, 1426], [733, 1068, 762, 1092], [986, 1592, 1004, 1608],
    [2430, 1428, 2452, 1446], [984, 1000, 1022, 1032],
  ];
  const inner = marks.map(([x0, y0, x1, y1]) => box([x0 + 2, y0 + 2, x1 - 2, y1 - 2])).join('');
  const marked = await mask(width, H, marks.map((mark) => box(mark)).join(''));
  blend(px, fill(px, width, H, known(marked)), await mask(width, H, inner, 1.6), random, 2.2);

  // Tulisan di tetikus: hanya piksel gelapnya, supaya lengkung kilapnya tetap.
  const light = (x, y) => {
    const i = (y * width + x) * 3;
    return px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
  };
  const ink = new Uint8Array(width * H);
  for (let y = 1390; y < 1432; y++) {
    for (let x = 2972; x < 3052; x++) {
      const near = [];
      for (let v = -16; v <= 16; v += 4) for (let u = -16; u <= 16; u += 4) near.push(light(x + u, y + v));
      near.sort((a, b) => a - b);
      if (light(x, y) >= near[Math.floor(near.length * 0.7)] - 7) continue;
      for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) ink[(y + v) * width + x + u] = 255;
    }
  }
  const inkSoft = sharp(Buffer.from(ink), { raw: { width, height: H, channels: 1 } }).blur(1.2).extractChannel(0);
  blend(px, fill(px, width, H, known(ink)), await inkSoft.raw().toBuffer(), random, 1.5);

  // Papan keterangan, kotak abu-abu, dan kabel di kanan. Dinding putih, dinding berwarna, dan meja
  // di baliknya diisi terpisah, lalu disambung di garis batasnya.
  const wallLine = (x) => 421 - 0.0658 * (x - 2726);
  const deskLine = (x) => 991 - 0.121 * (x - 2726);
  const monitorEdge = (y) => 2752 - (y - 660) * 0.094;
  const objects =
    polygon([
      [2888, 790], [2975, 780], [2990, 425], [3060, 398], [3420, 376], [3432, 322], [3500, 298], [3600, 290],
      [3600, 1462], [3420, 1440], [3240, 1368], [3099, 1313], [2950, 1344], [2868, 1361], [2800, 1335],
      [2738, 1300], [2700, 1262], [monitorEdge(1240) + 3, 1240], [monitorEdge(1180) + 3, 1180],
      [monitorEdge(1010) + 5, 1010], [2830, 1006], [2842, 950], [2895, 915],
    ]) + polygon([[3192, 0], [3258, 0], [3246, 300], [3252, 404], [3192, 404], [3186, 300]]);
  const hidden = await mask(width, H, objects);
  const [white, color, desk] = [0, 1, 2].map(() => new Uint8Array(width * H));
  for (let y = 0; y < 1700; y++) {
    for (let x = 2560; x < width; x++) {
      const i = y * width + x;
      if (y < wallLine(x) - 7 && x > 2790 - y * 0.05) white[i] = 1;
      else if (y > wallLine(x) + 7 && y < deskLine(x) - 8 && x > 2768) color[i] = 1;
      else if (
        y > deskLine(x) + 8 &&
        x > monitorEdge(Math.min(y, 1240)) + 9 &&
        !(y > 1290 && x < 2760) &&
        y < 1560 - (x - 2900) * 0.05
      )
        desk[i] = 1;
      // Alas tetikus dan kabelnya bukan warna meja.
      if (y >= 1290 && (px[i * 3] + px[i * 3 + 1] + px[i * 3 + 2]) / 3 < 175) desk[i] = 0;
    }
  }
  const [behindWhite, behindColor, behindDesk] = [white, color, desk].map((area) =>
    fill(px, width, H, known(hidden, area)),
  );
  const soft = await mask(width, H, objects, 2.2);
  const patch = new Float32Array(px.length);
  for (let i = 0; i < soft.length; i++) {
    if (!soft[i]) continue;
    const [x, y] = [i % width, Math.floor(i / width)];
    const low = smooth(-3.5, 3.5, y - wallLine(x));
    const down = smooth(-4, 4, y - deskLine(x));
    for (let c = 0; c < 3; c++) {
      patch[i * 3 + c] = mix(mix(behindWhite[i * 3 + c], behindColor[i * 3 + c], low), behindDesk[i * 3 + c], down);
    }
  }
  blend(px, patch, soft, random, 2.2);

  // Dinding kiri dilebarkan: warna di tepi foto diteruskan searah garis catnya.
  const edge = new Float32Array(H * 3);
  for (let y = 0; y < H; y++) {
    for (let c = 0; c < 3; c++) {
      for (let x = 2; x < 26; x++) edge[y * 3 + c] += px[(clamp(Math.round(y - 0.65 * x), 0, H - 1) * width + x) * 3 + c] / 24;
    }
  }
  const even = edge.map((_, i) => {
    const [y, c] = [Math.floor(i / 3), i % 3];
    // Garis batas catnya sendiri tidak ikut dihaluskan.
    const reach = Math.abs(y - 900) < 40 ? 1 : 14;
    let [sum, count] = [0, 0];
    for (let row = Math.max(0, y - reach); row <= Math.min(H - 1, y + reach); row++, count++) sum += edge[row * 3 + c];
    return sum / count;
  });
  const out = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const from = x - EXTRA;
      const speck = (random() + random()) * 2.2;
      const row = clamp(y - 0.65 * Math.max(0, 26 - from) + 0.65 * 13, 0, H - 1.001);
      const [top, t] = [Math.floor(row), row % 1];
      const share = from < 0 ? 0 : smooth(0, 40, from);
      for (let c = 0; c < 3; c++) {
        const wall = mix(even[top * 3 + c], even[(top + 1) * 3 + c], t) + speck;
        out[(y * W + x) * 3 + c] = share ? mix(wall, px[(y * width + from) * 3 + c], share) : wall;
      }
    }
  }
  return bytes(out);
}

const hue = (r, g, b) => {
  const [high, spread] = [Math.max(r, g, b), Math.max(r, g, b) - Math.min(r, g, b)];
  if (spread < 1e-6) return [0, 0];
  const turn = high === r ? ((g - b) / spread) % 6 : high === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return [(turn * 60 + 360) % 360, spread];
};
const toHsl = (r, g, b) => {
  const [angle, spread] = hue(r, g, b);
  const light = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
  return [angle, spread ? Math.min(1, spread / (1 - Math.abs(2 * light - 1) + 1e-6)) : 0, light];
};
const toRgb = (angle, saturation, light) => {
  const strong = (1 - Math.abs(2 * light - 1)) * saturation;
  const half = strong * (1 - Math.abs(((angle / 60) % 2) - 1));
  const base = light - strong / 2;
  const [r, g, b] = [
    [strong, half, 0], [half, strong, 0], [0, strong, half], [0, half, strong], [half, 0, strong], [strong, 0, half],
  ][Math.floor(angle / 60) % 6];
  return [r + base, g + base, b + base];
};

/** Dinding kuning menjadi biru, daun lebih segar, cahaya pagi, dan monitor yang mati. */
async function repaint(photo) {
  const px = new Float32Array(photo);
  const area = (shapes, blur) => mask(W, H, shapes.map((shape) => polygon(shape, EXTRA)).join(''), blur);

  // Warna cat baru. Terang gelapnya mengikuti dinding aslinya.
  const PAINT = [122, 184, 208];
  const light = (r, g, b) => r * 0.299 + g * 0.587 + b * 0.114;
  const repainted = (r, g, b) => {
    const shade = (light(r, g, b) / light(...PAINT)) ** 0.86 * 0.99;
    return PAINT.map((value) => Math.min(255, value * shade));
  };
  /** Batas cat putih dan biru, sejajar dengan yang ada di sebelah jendela. */
  const paintLine = (x) => 600.5 - 0.085 * (x - 1200);
  const deskEdge = (y) => 912 - (y - 1340) * 0.0935;
  const random = randomFrom(5);
  /** Dinding kiri dihitung utuh, beserta teduh di sekitar casing, meja, dan lantai. */
  const wallAt = (x, y) => {
    let shade = 1 + Math.max(0, 1300 - x) * 0.000035 - Math.max(0, y - 900) * 0.00003;
    if (y > 760 && y < 1330) shade *= 1 - 0.1 * Math.exp(-Math.max(0, 1082 - x) / 80) * smooth(760, 860, y);
    if (y > 1330) {
      const near = Math.exp(-Math.max(0, deskEdge(y) - x) / 170);
      shade *= 1 - 0.17 * near * smooth(1330, 1750, y) - 0.05 * smooth(1500, 2400, y);
    }
    shade *= 1 - 0.22 * smooth(2205, 2330, y) * smooth(770, 900, x);
    const speck = random() * 0.7 + Math.sin(x * 0.011 + y * 0.006) * 0.35 + Math.sin(x * 0.004 - y * 0.009 + 2) * 0.5;
    const blue = repainted(185, 153.5, 89);
    const down = smooth(paintLine(x) - 5, paintLine(x) + 7, y);
    return [185.5, 181, 180.5].map((white, c) => mix(white, blue[c], down) * shade + speck);
  };
  /** 0 = dinding yang dihitung, 1 = dinding asli yang dicat ulang. */
  const original = (x) => smooth(1150, 1420, x);

  const wall = await area([
    [[-700, 1330], [0, 880], [430, 600], [440, 590], [1040, 536], [1090, 760], [1180, 1290], [1000, 1290],
      [440, 1345], [290, 1370], [205, 2212], [180, 2420], [-700, 2420]],
    [[2690, 400], [3700, 336], [3700, 890], [2690, 1012]],
    [[180, 2262], [350, 2250], [350, 2420], [180, 2420]],
  ]);
  const monitorSide = (y) => 2750 - (y - 660) * 0.082;
  const things = await area([
    [[465, 800], [920, 755], [952, 808], [1000, 848], [1030, 1066], [1100, 1776], [1070, 1800], [700, 1880],
      [580, 1856], [554, 1730], [469, 1200], [465, 1160], [436, 915], [441, 866]],
    [[1034, 818], [1067, 790], [1400, 770], [1400, 1290], [1084, 1290], [1063, 1066]],
    [[2596, 622], [2700, 630], [2746, 652], [monitorSide(700), 700], [monitorSide(992), 992],
      [monitorSide(1290), 1290], [2400, 1290], [2400, 622]],
    [[274, 1346], [477, 1314], [600, 1300], [600, 2255], [204, 2255], [208, 2098]],
    [[191, 2208], [193, 2222], [207, 2279], [212, 2284], [222, 2283], [350, 2258], [600, 2208], [600, 2120], [230, 2196]],
  ]);

  // Di kedua daerah dinding dicari mana yang pasti cat dan mana yang pasti bukan. Pita di antaranya
  // campuran keduanya, jadi bagian cat dari campuran itu saja yang diganti warnanya.
  for (const [x0, y0, x1, y1] of [[0, 480, 1840, H], [3300, 300, W, 1030]]) {
    const [w, h] = [x1 - x0, y1 - y0];
    const part = new Float32Array(w * h * 3);
    const allowed = new Uint8Array(w * h);
    for (let j = 0; j < w * h; j++) {
      const i = (Math.floor(j / w) + y0) * W + (j % w) + x0;
      for (let c = 0; c < 3; c++) part[j * 3 + c] = px[i * 3 + c];
      allowed[j] = wall[i] > 127 && things[i] < 128 ? 1 : 0;
    }
    // Dihaluskan dulu, supaya butiran foto tidak mengganggu.
    const calm = await sharp(bytes(part), { raw: { width: w, height: h, channels: 3 } }).blur(1.6).raw().toBuffer();
    const notYellow = new Uint8Array(w * h).fill(1);
    for (let j = 0; j < w * h; j++) {
      const rgb = [calm[j * 3] / 255, calm[j * 3 + 1] / 255, calm[j * 3 + 2] / 255];
      const [angle, spread] = hue(...rgb);
      if (allowed[j] && angle > 26 && angle < 48.5 && spread / Math.max(...rgb) > 0.24) notYellow[j] = 0;
    }
    const inverse = (values) => values.map((value) => 1 - value);
    // Lubang kecil di tengah cat dianggap cat juga.
    const holes = erode(notYellow, w, h, 3);
    const painted = erode(inverse(holes), w, h, 3).map((value, j) => (value && allowed[j] ? 1 : 0));
    const surely = erode(painted, w, h, 6);
    const surelyNot = erode(inverse(painted), w, h, 5);
    const paintNear = fill(part, w, h, surely);
    const otherNear = fill(part, w, h, surelyNot);

    for (let j = 0; j < w * h; j++) {
      if (surelyNot[j]) continue;
      const [x, y] = [(j % w) + x0, Math.floor(j / w) + y0];
      const keep = x0 ? 1 : original(x);
      const at = (values) => [values[j * 3], values[j * 3 + 1], values[j * 3 + 2]];
      const [now, paint, other] = [at(part), at(paintNear), at(otherNear)];
      const fresh = repainted(...(surely[j] ? now : paint));
      if (keep < 1) {
        const plain = wallAt(x, y);
        for (let c = 0; c < 3; c++) fresh[c] = mix(plain[c], fresh[c], keep);
      }
      let share = 1;
      if (!surely[j]) {
        let [along, length] = [0, 0];
        for (let c = 0; c < 3; c++) {
          // Biru paling membedakan cat kuning dari benda lain.
          const weight = c === 2 ? 1.6 : 1;
          along += (now[c] - other[c]) * (paint[c] - other[c]) * weight;
          length += (paint[c] - other[c]) ** 2 * weight;
        }
        share = length < 60 ? 0 : clamp(along / length);
      }
      const i = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) {
        px[i + c] = surely[j] ? fresh[c] : clamp(now[c] + share * (fresh[c] - paint[c]), 0, 255);
      }
    }
  }

  // Dinding di atas batas cat yang lama diganti seluruhnya.
  for (let y = 0; y < 1420; y++) {
    for (let x = 0; x < 1420; x++) {
      const old = x < 1080 ? 1330 - (x * 730) / 1080 : paintLine(x);
      const keep = original(x);
      if (y > old + 34 || (x > 1040 && y > 740) || keep >= 1) continue;
      const plain = wallAt(x, y);
      const i = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) px[i + c] = mix(plain[c], px[i + c], keep);
    }
  }

  // Tepi kiri meja dicari di foto asli, tempat biru meja jauh lebih tinggi daripada biru dinding
  // kuning, lalu disusun ulang supaya bersih dari bintik dan pendar kuning.
  for (let y = 1322; y < 1338; y++) {
    for (let x = 890; x < 930; x++) {
      const i = (y * W + x) * 3;
      if (photo[i + 2] < 175) wallAt(x, y).forEach((value, c) => (px[i + c] = value));
    }
  }
  const [deskTop, deskBottom] = [1338, 2212];
  const found = [];
  for (let y = deskTop; y <= deskBottom; y++) {
    const guess = 903 - (y - 1370) * 0.0878;
    let [best, bestX] = [0, guess];
    for (let x = Math.round(guess) - 9; x <= guess + 9; x++) {
      let step = 0;
      for (let v = -2; v <= 2; v++) {
        const i = ((y + v) * W + x) * 3 + 2;
        step += photo[i + 9] + photo[i + 6] - photo[i - 6] - photo[i - 9];
      }
      if (step > best) [best, bestX] = [step, x];
    }
    found.push(bestX);
  }
  const around = (list, i, reach) => list.slice(Math.max(0, i - reach), i + reach + 1);
  const steady = found.map((_, i) => {
    const near = around(found, i, 24).sort((a, b) => a - b);
    return near[near.length >> 1];
  });
  const line = steady.map((_, i) => {
    const near = around(steady, i, 20);
    return near.reduce((sum, value) => sum + value, 0) / near.length;
  });
  for (let y = deskTop; y <= 2206; y++) {
    const edge = line[y - deskTop];
    /** Piksel meja terdekat ke kanan yang tidak terkena pendar kuning. */
    const cleanDesk = (from) => {
      for (let x = from; x < from + 60; x++) {
        const i = (y * W + x) * 3;
        const lit = photo[i] + photo[i + 1] > 250 && photo[i + 2] > (y < 1700 ? 185 : 132);
        if (lit && px[i] >= px[i + 2] - 4) return i;
      }
      return -1;
    };
    for (let x = Math.round(edge) - 16; x <= edge + 26; x++) {
      const from = cleanDesk(Math.max(x, Math.round(edge) + 5));
      if (from < 0) continue;
      const plain = wallAt(x, y);
      const share = smooth(edge - 2.4, edge + 2.4, x);
      const i = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) px[i + c] = mix(plain[c], px[from + c], share);
    }
  }

  // Dinding putihnya lebih terang dan netral, seperti baru dicat.
  const bright = await area([
    [[-700, -40], [970, -40], [1018, 553], [440, 603], [-700, 712]],
    [[2745, -40], [3700, -40], [3700, 336], [2712, 402]],
  ], 2.5);
  for (let i = 0; i < W * H; i++) {
    if (bright[i]) [0.05, 0.07, 0.085].forEach((lift, c) => (px[i * 3 + c] *= 1 + lift * (bright[i] / 255)));
  }

  // Daun di jendela lebih hijau, lalu cahaya pagi untuk semuanya.
  const leaves = await area([
    [[1070, -20], [2450, -20], [2440, 416], [2070, 446], [2056, 424], [1980, 426], [1966, 454], [1482, 491],
      [1464, 552], [1122, 604]],
    [[1392, 700], [1478, 690], [1556, 1150], [1412, 1175]],
  ], 2);
  for (let i = 0; i < W * H; i++) {
    let rgb = [0, 1, 2].map((c) => px[i * 3 + c] / 255);
    const share = leaves[i] / 255;
    if (share) {
      let [angle, saturation, bright] = toHsl(...rgb);
      const warm = smooth(10, 28, angle) * (1 - smooth(78, 96, angle));
      angle = mix(angle, 92, 0.62 * warm);
      saturation = Math.min(1, saturation * 1.45 + 0.04 * smooth(0.05, 0.2, saturation));
      bright = Math.min(1, bright * 1.02 + 0.05 * smooth(0.35, 0.8, bright));
      const fresh = toRgb(angle, saturation, bright);
      rgb = rgb.map((value, c) => mix(value, fresh[c], share));
    }
    [1.045, 1.06, 1.075].forEach((gain, c) => {
      const value = Math.min(1, rgb[c] * gain);
      const curve = value + 0.1 * (value * value * (3 - 2 * value) - value) + 0.035 * Math.sin(Math.PI * value);
      px[i * 3 + c] = curve * 255;
    });
  }

  await switchOff(px, area);
  return bytes(px);
}

/** Kaca monitor yang mati: abu-abu kehijauan, dengan pantulan jendela yang sangat kabur. */
async function switchOff(px, area) {
  const outline = GLASS.flatMap((from, side) => {
    const to = GLASS[(side + 1) % 4];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const [a, b, c] = BULGE[side];
    return Array.from({ length: 41 }, (_, i) => {
      const [t, out] = [i / 40, a + b * (i / 40) + c * (i / 40) ** 2];
      return [from[0] + dx * length * t + dy * out, from[1] + dy * length * t - dx * out];
    });
  });
  const [glass, inside] = [await area([outline], 0.9), await area([outline], 9)];

  const [left, top, width, height] = [1560, 460, 1000, 860];
  const view = await sharp(bytes(px), { raw: { width: W, height: H, channels: 3 } })
    .extract({ left: 1700, top: 0, width: 760, height: 480 })
    .flop()
    .resize(width, height, { fit: 'fill' })
    .blur(46)
    .raw()
    .toBuffer();
  const random = randomFrom(11);
  const [topLeft, topRight, bottomRight, bottomLeft] = GLASS;
  const middle = (a, b, axis) => (a[axis] + b[axis]) / 2;
  const [x0, x1] = [middle(topLeft, bottomLeft, 0), middle(topRight, bottomRight, 0)];
  const [y0, y1] = [middle(topLeft, topRight, 1), middle(bottomLeft, bottomRight, 1)];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y + top) * W + x + left + EXTRA;
      const share = glass[i] / 255;
      if (!share) continue;
      const [u, v] = [(x + left - x0) / (x1 - x0), (y + top - y0) / (y1 - y0)];
      const bulge = 1 - 1.1 * ((u - 0.5) ** 2 + (v - 0.5) ** 2);
      const mirror = 0.1 * (1 - smooth(0.1, 0.95, u * 0.75 + v * 0.45)) + 0.022;
      const depth = 0.25 + 0.75 * (inside[i] / 255) ** 1.4;
      const speck = random() * 1.1;
      [30, 41, 40].forEach((base, c) => {
        const color = (base * bulge * 0.92 + view[(y * width + x) * 3 + c] * mirror) * depth + speck;
        px[i * 3 + c] = mix(px[i * 3 + c], color, share);
      });
    }
  }
}

await sharp(bytes(await repaint(await clean())), { raw: { width: W, height: H, channels: 3 } }).png().toFile(output);
