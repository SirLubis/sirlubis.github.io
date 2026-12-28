// Mengolah foto asli menjadi gambar website di src/images/foto.
//
//   node scripts/foto.mjs <folder foto asli> [nama gambar ...]
//
// Tanpa nama: semua gambar diolah ulang.
// Cukup dijalankan kalau fotonya mau diganti. Asal tiap foto ada di docs/kredit-foto.md.
import { mkdirSync, statSync } from 'node:fs';
import sharp from 'sharp';
import { CLEAR_SKY, landscape } from './latar.mjs';

const [source, ...only] = process.argv.slice(2);
if (!source) throw new Error('Tulis folder foto aslinya: node scripts/foto.mjs <folder>');
const out = 'src/images/foto';
mkdirSync(out, { recursive: true });

const want = (...names) => only.length === 0 || names.some((name) => only.includes(name));
const photo = (name) => sharp(`${source}/${name}.jpg`);
const svg = (width, height, inside) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${inside}</svg>`);
async function save(image, name, quality = 78) {
  await image.webp({ quality, alphaQuality: 90, effort: 5 }).toFile(`${out}/${name}.webp`);
  console.log(`${name}: ${Math.round(statSync(`${out}/${name}.webp`).size / 1024)} KB`);
}

/** Lebih ringan daripada WebP, untuk browser yang bisa membacanya. */
async function saveSmall(image, name, quality) {
  await image.avif({ quality, effort: 7 }).toFile(`${out}/${name}.avif`);
  console.log(`${name}: ${Math.round(statSync(`${out}/${name}.avif`).size / 1024)} KB`);
}

// Desktop: pemandangan yang disusun dari enam foto, lihat latar.mjs. Untuk HP diambil sisi kotanya,
// tanpa matahari karena di sana letaknya di belakang ikon.
const field = want('rumput', 'gelembung') ? await landscape(photo) : null;
if (want('rumput')) await save(sharp(field).resize(2200), 'rumput', 66);
if (want('rumput-hp')) {
  const cityside = await landscape(photo, { withSun: false });
  await save(sharp(cityside).extract({ left: 1475, top: 0, width: 880, height: 1500 }), 'rumput-hp', 66);
}
// Pilihan di Ganti Latar: pemandangan yang sama saat senja dan malam.
for (const mood of ['senja', 'malam']) {
  if (!want(mood)) continue;
  const view = await landscape(photo, { mood });
  // Yang malam juga latar login, jadi harus ringan. Langitnya gelap dan halus: bedanya tidak terlihat.
  const quality = mood === 'malam' ? 55 : 62;
  await save(sharp(view).resize(2200), mood, quality);
  // Di HP bulannya digambar CSS di pojok layar, supaya tidak pernah di belakang angka jamnya.
  const tall = mood === 'malam' ? await landscape(photo, { mood, withMoon: false }) : view;
  await save(sharp(tall).extract({ left: 1475, top: 0, width: 880, height: 1500 }), `${mood}-hp`, quality);
}
// `malam.webp` yang dipakai sekarang dikompres sekali lagi (kualitas 62), supaya gambar sampai login tetap di bawah 400 KB.
// Siluet kota, pohon, dan rumputnya, dan langit di belakangnya: di antaranya aurora login bergerak dan mataharinya terbit.
if (want('siluet')) {
  const sky = await landscape(photo, { part: 'sky' });
  await save(sharp(sky).resize(1100), 'langit', 58);
  const front = await landscape(photo, { part: 'front' });
  await save(sharp(front).resize(1100), 'siluet', 60);
  // Di layar kunci HP mataharinya terbit di balik kotanya: topengnya hanya melewatkan langit.
  const { data, info } = await sharp(front).extract({ left: 1475, top: 0, width: 880, height: 1500 }).resize(528).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const open = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) open[i * 4 + 3] = 255 - data[i];
  await save(sharp(open, { raw: { width: info.width, height: info.height, channels: 4 } }), 'topeng-hp', 60);
}

// Kepala versi ringkas dan halaman proyek: pemandangan yang sama, dengan langit kosong di belakang
// tulisannya. Versi kecilnya tercetak di lembaran yang ditempel di dinding layar Power.
if (want('ringkas')) {
  const view = await landscape(photo, { clear: true });
  const top = () => sharp(view).extract({ left: 0, top: 262, width: 2400, height: 900 });
  await save(top().resize(2000), 'ringkas', 68);
  await save(top().resize(480), 'lembar', 70);
}
if (want('ringkas-hp')) {
  const view = await landscape(photo, { clear: true, withSun: false });
  // Langitnya disambung ke atas, supaya nama dan bidang magangnya muat di layar tegak tanpa menimpa awan.
  const tall = await sharp(view).extend({ top: 585, background: CLEAR_SKY }).png().toBuffer();
  const side = () => sharp(tall).extract({ left: 1450, top: 1, width: 950, height: 1745 });
  await save(side().resize(860), 'ringkas-hp', 66);
  await save(side().resize(300), 'lembar-hp', 70);
}

// Pilihan Aurora di Ganti Latar, dan layar Pemutar Musik. Bagian bawah foto tidak dipakai karena ada coretan lampu mobil.
const aurora = (left, width) => photo('aurora').extract({ left, top: 0, width, height: 1305 }).modulate({ saturation: 1.15 });
if (want('aurora')) await save(aurora(0, 2600).resize(1920), 'aurora', 76);
if (want('aurora-hp')) await save(aurora(1560, 760).resize(820), 'aurora-hp', 64);

// Jendela Tentang Saya: setetes embun. Jendela Kontak: air kolam, bintik kotorannya dihilangkan.
if (want('embun')) await save(photo('embun').extract({ left: 400, top: 215, width: 1600, height: 700 }).resize(1400), 'embun', 70);
if (want('air')) await save(photo('air').median(3).resize(1400).modulate({ saturation: 1.2 }), 'air', 66);

// Bola dunia: peta satelit NASA. Lebarnya kelipatan dua, syarat tekstur WebGL yang halus.
if (want('bumi-satelit')) await save(photo('bumi-datar').resize(2048, 1024, { fit: 'fill' }), 'bumi-satelit', 70);
// Lampu kota pada malam hari: hanya terangnya, warna lautnya dibuang.
if (want('lampu-kota')) {
  const lamps = photo('bumi-malam').resize(2048, 1024, { fit: 'fill' }).extractChannel('red').linear(1.25, -26);
  await save(lamps, 'lampu-kota', 62);
}
// Penerbangan di layar menyala: peta siang, awan sungguhan, dan lampu kota Indonesia, bertumpuk dalam satu
// gambar. Letaknya sama dengan MAP di src/scripts/orbit.ts: bujur 92 sampai 134, lintang 10 sampai -15.
if (want('nusantara', 'nusantara-hp')) {
  const [W, H] = [1176, 700];
  // Foto aslinya bujur 88 sampai 140, lintang 12 sampai -18, 50 piksel per derajat.
  const read = (name, soft) => {
    const part = photo(name).extract({ left: 200, top: 100, width: 2100, height: 1250 }).resize(W, H, { kernel: 'lanczos3' });
    return (soft ? part.blur(soft) : part).removeAlpha().raw().toBuffer();
  };
  const [day, night, sky] = await Promise.all([read('nusantara-siang'), read('nusantara-malam'), read('nusantara-awan', 0.7)]);
  const ramp = (from, to, value) => Math.min(1, Math.max(0, (value - from) / (to - from)));
  const pixels = Buffer.alloc(W * H * 9);
  for (let i = 0; i < W * H; i++) {
    const [r, g, b] = day.subarray(i * 3, i * 3 + 3);
    // Laut dangkal hijau toska, laut dalam biru. Daratannya dicerahkan.
    const sea = ramp(-6, 14, b - Math.max(r, g));
    const shallow = ramp(20, 132, b) ** 1.25;
    const water = [8 + 26 * shallow, 62 + 138 * shallow, 128 + 86 * shallow];
    const land = [r * 1.5 + 16, g * 1.72 + 26, b * 1.3 + 14];
    for (let c = 0; c < 3; c++) pixels[i * 3 + c] = Math.min(255, land[c] + (water[c] - land[c]) * sea);
    // Awan itu putih, jadi yang dihitung warna tergelapnya. Pantulan matahari di laut tidak ikut.
    const cloud = 255 * ramp(96, 236, Math.min(...sky.subarray(i * 3, i * 3 + 3)));
    const lamp = 255 * ramp(34, 235, night[i * 3]);
    pixels.fill(cloud, (W * H + i) * 3, (W * H + i) * 3 + 3);
    pixels.fill(lamp, (W * H * 2 + i) * 3, (W * H * 2 + i) * 3 + 3);
  }
  const all = () => sharp(pixels, { raw: { width: W, height: H * 3, channels: 3 } });
  for (const [name, width, quality] of [['nusantara', W, 32], ['nusantara-hp', 800, 26]]) {
    if (want(name)) await saveSmall(all().resize(width), name, quality);
  }
}
// Peta di game Tebak Letak: bujur 94 sampai 140, lintang 9 sampai -14. Sama dengan MAP di src/lib/guess.ts.
if (want('tebak')) {
  await brighten(photo('nusantara-siang').extract({ left: 300, top: 150, width: 2300, height: 1150 }), 'tebak', 66);
}
// Peta dunianya dari foto Jelajah Bumi, supaya foto aslinya tidak perlu diunduh lagi.
if (want('dunia')) await brighten(sharp(`${out}/bumi-lebar.webp`), 'dunia', 70, 0.8);
async function brighten(image, name, quality, gain = 1) {
  const [W, H] = [1840, 920];
  const day = await image.resize(W, H, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer();
  const ramp = (from, to, value) => Math.min(1, Math.max(0, (value - from) / (to - from)));
  const pixels = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const [r, g, b] = day.subarray(i * 3, i * 3 + 3);
    const sea = ramp(-6, 14, b - Math.max(r, g));
    const shallow = ramp(20, 132, b) ** 1.25;
    const water = [8 + 34 * shallow, 66 + 120 * shallow, 136 + 84 * shallow];
    const land = [r * 1.45 * gain + 26, g * 1.62 * gain + 36, b * 1.2 * gain + 22];
    for (let c = 0; c < 3; c++) pixels[i * 3 + c] = Math.min(255, land[c] + (water[c] - land[c]) * sea);
  }
  await save(sharp(pixels, { raw: { width: W, height: H, channels: 3 } }).sharpen({ sigma: 0.8 }), name, quality);
}
// Indonesia dari dekat: atas siang, bawah lampu kota. Batasnya sama dengan NEAR di src/scripts/globe.ts.
if (want('indonesia')) {
  const [west, east, north, south] = [94, 142, 10, -20];
  const [width, height] = [(east - west) * 15, (north - south) * 15];
  const part = async (image, full) => {
    const scale = full / 360;
    const box = { left: (west + 180) * scale, top: (90 - north) * scale, width: (east - west) * scale, height: (north - south) * scale };
    return image.extract(box).resize(width, height, { kernel: 'lanczos3' }).removeAlpha().toColourspace('srgb').png().toBuffer();
  };
  const lamps = await sharp(await part(photo('bumi-malam'), 3600)).extractChannel('red').linear(1.25, -26).png().toBuffer();
  const both = sharp({ create: { width, height: height * 2, channels: 3, background: '#000' } }).composite([
    { input: await part(photo('bumi-dekat'), 5400), left: 0, top: 0 },
    { input: lamps, left: 0, top: height },
  ]);
  await save(sharp(await both.png().toBuffer()), 'indonesia', 78);
}
// Di belakang gambar akunnya: padang rumput di desktop, dilihat sekilas.
if (want('akun')) {
  const view = await sharp(`${out}/rumput.webp`).extract({ left: 1290, top: 380, width: 760, height: 760 }).resize(240, 240).blur(1.1).toBuffer();
  await save(sharp(view).resize(160), 'akun', 60);
}
if (want('bumi-satelit-hp')) await save(photo('bumi-datar').resize(1024, 512, { fit: 'fill' }), 'bumi-satelit-hp', 72);

// Gelembung sabun: dihitung seperti gelembung sungguhan. Lapisannya memantulkan foto desktop,
// sekali di sisi depan dan sekali terbalik di sisi belakang, dan makin kuat di tepi.
if (want('gelembung')) {
  const [W, H] = [512, 384];
  const { data: room } = await sharp(field).resize(W, H, { fit: 'fill' }).blur(2).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const look = (x, y, z) => {
    const u = Math.min(W - 1, Math.floor((Math.sin(Math.atan2(x, z)) / 2 + 0.5) * W));
    const v = Math.min(H - 1, Math.floor((0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI) * H));
    return [0, 1, 2].map((i) => room[(v * W + u) * 3 + i] / 255);
  };
  const smooth = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // Jendela terang yang melengkung mengikuti bola.
  const lamp = (x, y, cx, cy, w, h) => {
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    const [a, b] = [Math.atan2(x, z) - cx, Math.asin(y) - cy];
    return smooth(w, w * 0.8, Math.abs(a)) * smooth(h, h * 0.8, Math.abs(b));
  };
  const size = 320;
  const pixels = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (((px + 0.5) / size) * 2 - 1) * 1.01;
      const y = -(((py + 0.5) / size) * 2 - 1) * 1.01;
      const r = Math.hypot(x, y);
      if (r >= 1) continue;
      const z = Math.sqrt(1 - r * r);
      const mirror = 0.05 + 0.95 * (1 - z) ** 3;
      const front = look(2 * z * x, 2 * z * y, 2 * z * z - 1);
      const back = look(-1.6 * z * x, -1.6 * z * y, 0.6);
      // Warna pelangi tipis dari tebal lapisan sabun: lebih tebal di bawah.
      const film = (1.5 - 0.7 * y + 0.25 * Math.sin(3 * x + 2 * y)) * (0.55 + 0.45 * z);
      const tint = [1, 1.18, 1.42].map((k) => 0.72 + 0.28 * Math.cos(2 * Math.PI * film * k));
      const light = Math.min(1, lamp(x, y, -0.62, 0.66, 0.26, 0.2) * 0.95 + lamp(x, y, 0.66, -0.7, 0.16, 0.1) * 0.6);
      const edge = smooth(1, 0.985, r);
      const film_ = Math.min(1, mirror * 1.15 + 0.05);
      const alpha = 1 - (1 - film_) * (1 - light);
      const at = (py * size + px) * 4;
      for (let i = 0; i < 3; i++) {
        const shine = Math.min(1, (front[i] * 0.65 + back[i] * 0.45) * tint[i] + 0.22);
        pixels[at + i] = Math.round(255 * ((shine * film_ * (1 - light) + light) / alpha));
      }
      pixels[at + 3] = Math.round(255 * alpha * edge);
    }
  }
  await save(sharp(pixels, { raw: { width: size, height: size, channels: 4 } }), 'gelembung', 86);
}

// Lambang tombol Start: foto Bumi dari Apollo 17 di dalam bola kaca.
if (want('start')) {
  const size = 256;
  const earth = await photo('bola').extract({ left: 287, top: 65, width: 896, height: 896 }).resize(216).linear(1.5, -8).recomb([[0.86, 0.08, 0], [0.04, 0.94, 0.04], [0, 0.22, 1]]).modulate({ saturation: 1.35 }).toBuffer();
  const disc = svg(216, 216, '<circle cx="108" cy="108" r="108"/>');
  const ball = await sharp(earth).ensureAlpha().composite([{ input: disc, blend: 'dest-in' }]).png().toBuffer();
  const ring = svg(size, size, '<defs><linearGradient id="a" x2="0" y2="1"><stop offset="0" stop-color="#f4fbff"/><stop offset=".48" stop-color="#8fb4d0"/><stop offset=".54" stop-color="#3c6789"/><stop offset="1" stop-color="#cfe8f8"/></linearGradient></defs><circle cx="128" cy="128" r="125" fill="url(#a)" stroke="#06274a" stroke-width="4"/><circle cx="128" cy="128" r="110" fill="#03142c"/>');
  const glass = svg(size, size, '<defs><radialGradient id="e"><stop offset=".62" stop-color="#021a3d" stop-opacity="0"/><stop offset="1" stop-color="#021a3d" stop-opacity=".85"/></radialGradient><radialGradient id="b" cx=".5" cy="1" r=".6"><stop offset="0" stop-color="#7fe6ff" stop-opacity=".95"/><stop offset="1" stop-color="#7fe6ff" stop-opacity="0"/></radialGradient><linearGradient id="t" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".92"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient></defs><circle cx="128" cy="128" r="108" fill="url(#e)"/><circle cx="128" cy="128" r="108" fill="url(#b)"/><path d="M128 24c50 0 90 34 96 80-26-14-60-20-96-20s-70 6-96 20c6-46 46-80 96-80z" fill="url(#t)"/>');
  const made = await sharp(ring).composite([{ input: ball, left: 20, top: 20 }, { input: glass }]).png().toBuffer();
  await save(sharp(made).resize(208), 'start', 66);
}

// Langit pemandangan 3D: separuh atas panorama. Separuh bawahnya tertutup tanah, jadi tidak dipakai.
if (want('langit-terbang')) {
  await save(sharp(`${source}/langit-terbang.jpg`, { limitInputPixels: false }).resize(6144, 3072).extract({ left: 0, top: 0, width: 6144, height: 1536 }), 'langit-terbang', 66);
}
