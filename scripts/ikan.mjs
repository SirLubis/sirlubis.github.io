// Memotong ikan dari foto penyelam (asalnya di docs/kredit-foto.md), lalu menyusunnya di satu lembar untuk akuarium.
//
//   node scripts/ikan.mjs <folder berisi foto aslinya>
//
// Garis tepinya digambar kasar dengan tangan. Tepi yang teliti dicari dari warnanya: tiap piksel di sekitar garis
// itu ikut ke ikan atau ke latarnya menurut tetangga yang warnanya paling mirip.
import path from 'node:path';
import sharp from 'sharp';

const folder = process.argv[2];
if (!folder) throw new Error('Tulis folder fotonya: node scripts/ikan.mjs <folder>');
const CELL = [512, 320];
const COLUMNS = 4;

/** `crop`: x, y, lebar, tinggi di foto asli. Titik lainnya di potongan yang sudah dipaskan ke 900x600. */
const FISH = {
  regal: {
    crop: [150, 60, 640, 500], mouth: [40, 485], tail: [690, 130],
    line: '38,480 60,455 75,445 78,410 100,385 125,320 175,270 240,222 300,188 370,145 440,100 500,70 560,48 598,45 606,90 612,140 622,110 640,75 668,54 690,65 725,95 728,140 705,195 670,212 700,225 735,255 736,300 700,350 640,385 575,420 500,430 440,455 365,497 395,540 428,574 390,578 350,565 318,540 300,525 240,527 170,525 120,518 60,510 42,495',
  },
  tang: {
    crop: [130, 270, 900, 550], mouth: [860, 385], tail: [110, 110],
    line: '20,35 60,40 110,60 160,80 205,97 225,70 240,50 290,28 350,28 420,42 480,60 520,62 560,80 620,112 680,150 730,195 775,245 810,300 835,340 860,365 862,390 850,420 800,455 755,490 690,520 620,528 560,520 500,500 450,470 400,430 350,410 300,360 260,310 225,260 205,210 195,170 170,155 140,165 100,172 75,165 70,120 50,75',
  },
  kaisar: {
    crop: [80, 160, 1860, 980], mouth: [880, 360], tail: [60, 160],
    line: '125,12 160,35 215,58 300,80 400,105 500,140 590,165 650,190 700,215 730,238 770,250 795,285 830,305 865,330 882,360 870,385 830,410 780,430 730,445 660,458 590,458 530,450 480,430 430,400 370,382 300,365 220,340 170,315 140,285 135,255 150,222 165,212 125,235 85,240 45,215 22,175 15,130 28,95 45,82 85,90 108,105 103,60 110,20',
  },
  kuning: {
    crop: [130, 830, 760, 470], mouth: [845, 345], tail: [60, 420],
    line: '845,335 838,362 800,365 760,375 720,400 660,425 600,430 520,430 495,450 460,440 420,425 330,430 270,432 225,410 215,385 195,395 165,425 130,470 105,510 85,490 60,450 35,395 45,370 90,350 150,330 215,318 230,270 228,215 225,170 245,130 300,98 370,88 440,92 510,110 560,135 610,165 660,172 700,200 725,245 770,285 820,315',
  },
  rakun: {
    crop: [70, 60, 590, 410], mouth: [820, 215], tail: [90, 430],
    line: '825,215 820,235 790,250 740,280 700,315 650,355 600,385 550,415 490,450 440,475 430,470 420,455 350,490 280,530 210,567 190,540 170,490 160,440 150,470 140,520 125,495 90,460 55,420 35,395 30,370 60,372 110,375 140,368 110,340 85,300 75,250 85,205 120,160 170,120 230,85 300,50 370,30 440,22 510,25 560,35 600,65 625,95 655,125 690,150 720,178 770,188 810,200',
  },
  idola: {
    crop: [270, 60, 960, 660], mouth: [850, 385], tail: [280, 350], gain: [1.32, 1.04, 1.12], dark: 34, band: 6,
    // Ujung sirip panjangnya terlalu tipis untuk dipotong, jadi dipendekkan.
    line: '400,100 440,104 470,110 530,125 590,165 640,205 690,230 725,262 755,290 770,290 775,310 765,330 790,352 850,370 848,395 800,405 785,405 770,400 758,440 740,470 700,500 640,530 570,560 525,575 540,555 570,532 500,540 440,555 390,573 355,570 370,520 370,470 358,420 340,400 315,410 290,430 255,435 275,400 285,350 270,300 245,268 280,285 330,320 355,340 400,305 450,265 500,215 520,180 495,145 440,118 400,104',
  },
  badut: {
    crop: [790, 120, 570, 340], mouth: [45, 200], tail: [840, 410],
    line: '45,195 60,160 85,125 110,110 155,108 185,95 215,92 260,82 300,80 330,55 380,38 420,40 455,60 465,100 455,140 500,168 550,160 600,172 635,215 648,260 643,300 640,340 680,330 740,328 800,325 835,345 858,385 862,425 830,460 795,490 755,470 700,455 655,445 620,430 585,415 565,455 545,505 510,512 470,500 430,475 395,440 350,420 315,410 325,440 310,480 280,500 240,500 210,475 200,440 180,415 178,370 140,335 105,300 65,260 50,230',
    // Dua lengan anemon di depan ekornya. Yang satu menutupi jingga, yang lain menutupi putih lalu jingga.
    fill: [
      { over: '468,345 505,330 545,345 590,385 640,440 700,510 640,530 550,480 480,410', colour: () => [236, 112, 14] },
      { over: '585,300 640,284 685,330 740,415 815,520 730,515 645,425 585,350', colour: (x) => (x < 676 ? [232, 232, 238] : [240, 120, 14]) },
    ],
  },
  harlequin: {
    crop: [120, 250, 1280, 600], mouth: [850, 215], tail: [70, 200], gain: [1.06, 1.06, 1], band: 5,
    line: '28,117 60,121 100,128 160,142 215,151 240,125 270,99 300,79 340,62 400,47 460,39 520,35 560,38 600,46 640,59 680,74 720,92 760,112 790,136 815,159 838,184 851,208 849,232 830,253 800,271 760,281 720,297 680,312 640,326 600,339 560,351 520,353 495,345 504,332 450,328 430,335 390,342 350,343 320,331 290,306 265,279 240,258 225,251 190,262 140,281 100,296 82,298 78,250 72,205 56,163 28,121',
  },
  picasso: {
    crop: [420, 300, 1280, 800], mouth: [14, 318], tail: [850, 245], gain: [1.24, 1.18, 1.14], dark: 14, band: 6,
    line: '12,318 25,293 60,267 110,240 160,219 200,197 225,170 260,160 300,153 360,143 430,140 490,143 508,122 535,98 565,84 600,82 625,97 645,125 665,155 690,188 722,215 750,218 775,192 800,160 825,142 850,138 856,160 862,200 878,250 893,305 890,335 880,354 855,335 825,308 795,285 762,280 728,290 728,345 700,352 650,350 610,346 580,362 540,382 500,400 450,415 400,428 350,434 300,430 250,420 200,408 150,402 100,392 60,374 30,350',
  },
  buntal: {
    crop: [80, 180, 1880, 1180], mouth: [862, 185], tail: [120, 440], gain: [1.05, 1.02, 1], band: 6,
    line: '860,147 868,165 862,185 863,208 846,236 820,270 795,293 760,306 700,319 652,338 690,364 690,380 672,391 645,381 618,371 588,379 540,391 480,409 420,426 360,435 292,434 272,465 246,500 221,525 205,516 200,470 199,437 155,447 140,480 120,520 90,543 55,540 25,515 10,470 15,430 40,405 80,402 145,400 165,385 206,352 209,320 203,270 200,230 215,205 240,208 262,235 280,262 304,262 315,240 360,205 410,172 452,146 478,125 450,106 435,90 460,80 495,90 522,104 560,90 620,75 680,66 730,72 780,95 815,130',
  },
};

/** Penghuni yang lebih besar dan dua ikan kawanan, di lembar kedua. */
const BIG = [512, 448];
const SEA = {
  penyu: {
    crop: [300, 60, 1740, 1300], mouth: [142, 180], tail: [640, 400], gain: [1.12, 1.04, 1],
    line: '141,180 150,170 170,166 200,167 225,178 240,186 262,176 285,173 282,168 286,150 300,135 330,115 360,106 395,105 418,110 424,118 410,128 380,138 360,150 345,165 335,180 350,180 390,192 440,212 490,232 530,262 555,290 575,320 580,345 578,365 590,370 620,378 660,395 700,420 690,421 650,414 620,405 595,398 585,395 584,418 572,435 540,437 515,444 505,447 515,465 530,500 527,520 520,550 500,575 485,583 465,572 450,545 443,505 440,475 432,455 400,452 350,444 300,425 260,397 235,365 215,330 203,300 196,297 188,295 175,310 158,330 140,350 128,375 115,410 108,426 95,412 88,385 90,350 100,320 115,290 135,268 160,254 185,253 200,262 205,250 210,230 200,222 180,217 160,208 148,195',
  },
  pari: {
    crop: [0, 0, 2048, 1432], mouth: [675, 305], tail: [100, 305], gain: [1.02, 1.04, 1.12], dark: 26, band: 6, cool: true,
    line: '675,302 672,312 640,322 600,330 560,332 500,337 450,343 400,350 355,356 320,352 290,346 200,344 150,338 90,338 83,332 90,324 40,324 5,326 5,319 50,317 90,314 100,312 98,268 110,263 140,270 165,285 185,293 215,275 245,240 265,200 276,165 277,140 263,103 270,102 288,115 289,60 292,37 305,55 330,110 350,165 370,210 385,240 430,238 480,242 530,252 570,270 600,287 620,296 650,300',
  },
  ubur: { crop: [569, 0, 842, 1152], glass: '30,235 60,140 150,55 270,10 400,0 520,30 640,130 690,235 675,350 630,440 690,660 780,1000 720,1030 560,980 470,960 470,1150 400,1150 330,1010 260,930 170,820 110,740 20,580 45,370' },
  lumba: {
    crop: [340, 290, 680, 480], mouth: [738, 112], tail: [140, 335], gain: [1.06, 1.16, 1.3], band: 6,
    line: '740,108 738,120 715,123 700,122 670,138 640,155 622,168 618,180 605,215 585,245 560,259 552,255 565,235 570,210 572,190 540,202 500,218 450,234 400,248 350,265 300,285 250,300 200,318 165,332 160,350 160,385 150,430 140,440 130,420 115,400 100,375 80,362 50,352 28,350 45,335 80,322 120,317 135,325 150,310 170,285 200,255 250,225 300,185 340,150 362,125 365,105 345,92 350,82 375,75 410,77 440,90 480,70 530,53 600,45 660,50 700,68 718,85 722,95',
  },
  antias: {
    crop: [0, 0, 1199, 526], mouth: [162, 188], tail: [600, 178], gain: [1.25, 1.12, 1.1], band: 5,
    line: '162,185 170,165 190,150 215,138 260,131 330,129 400,133 460,137 520,145 570,157 610,152 660,153 700,160 730,180 745,203 725,195 700,185 670,178 640,180 625,195 645,215 670,245 700,275 728,287 700,285 675,270 645,240 615,212 595,200 560,203 510,215 450,224 400,233 350,240 320,236 280,225 230,218 200,212 175,203',
  },
  kromis: {
    crop: [380, 300, 1200, 640], mouth: [95, 78], tail: [640, 300], gain: [1, 1.2, 1.22], band: 5,
    line: '92,75 100,60 130,52 200,53 270,60 330,75 370,92 400,78 450,68 490,90 520,130 560,165 600,200 640,215 690,240 680,248 610,248 590,255 620,272 650,283 700,272 760,250 810,225 840,207 835,215 790,245 730,268 670,290 645,300 635,325 622,345 600,326 530,325 470,326 460,350 430,350 400,330 340,305 290,290 300,300 285,320 290,350 296,370 270,358 245,325 225,285 222,250 190,225 155,190 130,155 110,120',
  },
  kuda: {
    crop: [480, 380, 1520, 760], turn: 78, gain: [1.3, 1.24, 1.1], dark: 8, band: 5,
    line: '72,88 78,68 90,58 100,62 118,48 150,45 200,40 250,48 290,60 310,75 325,100 342,125 365,155 385,185 410,215 435,240 460,265 485,295 510,315 545,330 590,335 630,328 670,315 710,290 750,268 790,254 830,250 870,252 888,268 885,290 860,298 820,300 790,312 760,330 730,350 700,370 660,392 620,408 570,413 530,408 480,392 440,378 405,366 385,373 340,368 305,350 275,328 260,300 245,275 230,245 225,215 222,190 216,168 212,190 200,200 200,230 192,265 192,300 196,328 180,345 160,348 152,330 150,290 147,260 130,245 122,225 95,210 93,192 102,180 98,150 88,120',
  },
  bintang: {
    crop: [0, 0, 1928, 2048], turn: 0, gain: [1.12, 1.05, 0.98], band: 5,
    line: '50,122 58,113 80,109 100,112 135,122 165,140 190,162 215,190 240,210 255,205 270,185 290,150 310,118 335,85 355,55 368,32 380,28 392,38 394,60 388,90 372,125 355,160 338,195 322,225 310,250 330,252 370,248 420,240 470,234 510,229 535,234 540,245 532,257 500,268 460,276 430,288 395,305 365,325 330,345 305,355 303,385 303,430 305,480 312,530 318,570 312,595 298,600 288,585 275,550 258,515 240,480 228,440 228,400 226,370 200,370 165,385 125,402 90,414 65,424 52,420 50,405 65,390 90,365 120,340 150,320 175,300 180,275 172,250 165,220 145,190 115,162 85,143 60,136',
  },
};

async function polygon(text, width, height) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%"/><polygon points="${text}" fill="#fff"/></svg>`;
  return sharp(Buffer.from(svg)).extractChannel(0).raw().toBuffer();
}

/** Jarak tiap piksel ke piksel terdekat yang `inside`, dihitung dua kali sapuan. */
function distance(inside, w, h) {
  const d = new Float32Array(w * h).fill(1e6);
  for (let i = 0; i < d.length; i++) if (inside(i)) d[i] = 0;
  const sweep = (step) => {
    const up = step * w;
    for (let n = 0; n < h; n++) for (let m = 0; m < w; m++) {
      const i = step > 0 ? n * w + m : (h - 1 - n) * w + (w - 1 - m);
      if (m) d[i] = Math.min(d[i], d[i - step] + 1);
      if (n) d[i] = Math.min(d[i], d[i - up] + 1);
      if (n && m) d[i] = Math.min(d[i], d[i - up - step] + 1.414);
      if (n && m < w - 1) d[i] = Math.min(d[i], d[i - up + step] + 1.414);
    }
  };
  sweep(1);
  sweep(-1);
  return d;
}

/** Mengisi yang `open` dari sekelilingnya, sampai rata. */
function spread(values, open, w, weight, rounds) {
  const list = [];
  for (let i = 0; i < open.length; i++) if (open[i]) list.push(i);
  // Bobot tiap tetangga dihitung sekali saja.
  const side = [-1, 1, -w, w];
  const share = new Float32Array(list.length * 4);
  list.forEach((i, n) => {
    const own = side.map((s) => weight(i, i + s));
    const total = own[0] + own[1] + own[2] + own[3];
    if (total) own.forEach((k, m) => (share[n * 4 + m] = k / total));
    else share[n * 4] = NaN;
  });
  for (let round = 0; round < rounds; round++) for (let m = 0; m < list.length; m++) {
    const n = round % 2 ? list.length - 1 - m : m;
    const [i, k] = [list[n], n * 4];
    if (share[k] !== share[k]) continue;
    values[i] += 1.6 * (values[i - 1] * share[k] + values[i + 1] * share[k + 1] + values[i - w] * share[k + 2] + values[i + w] * share[k + 3] - values[i]);
  }
}

/** Ubur-ubur bening di air biru: airnya hampir tanpa merah, jadi merahnya menunjukkan seberapa tebal badannya. */
async function clear(name, { crop: [left, top, width, height], glass }, cell) {
  const photo = await sharp(path.join(folder, `${name}.jpg`)).rotate().extract({ left, top, width, height }).removeAlpha().raw().toBuffer();
  const mask = await sharp(await polygon(glass, width, height), { raw: { width, height, channels: 1 } }).blur(9).toColourspace('b-w').raw().toBuffer();
  const out = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const [r, g, b] = [photo[i * 3], photo[i * 3 + 1], photo[i * 3 + 2]];
    const thick = Math.min(1, Math.max(0, (r - 14) / 190)) ** 0.8;
    // Warna airnya dikeluarkan lagi dari yang tembus pandang.
    [r, g - 178 * (1 - thick), b - 190 * (1 - thick)].forEach((v, k) => (out[i * 4 + k] = Math.max(0, Math.min(255, v / Math.max(0.12, thick) + (k ? 0 : 12)))));
    out[i * 4 + 3] = Math.round((thick * mask[i] * Math.min(1, (height - Math.floor(i / width)) / 160)));
  }
  return sharp(out, { raw: { width, height, channels: 4 } }).resize(cell[0] - 16, cell[1] - 12, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
}

async function cutOut(name, { crop: [left, top, wide, tall], mouth, tail, line, turn, fill = [], gain = [1, 1, 1], dark = 0, band = 9, cool = false }, cell) {
  const f = Math.min(900 / wide, 600 / tall);
  const [w, h] = [Math.round(wide * f), Math.round(tall * f)];
  const photo = await sharp(path.join(folder, `${name}.jpg`)).rotate().extract({ left, top, width: wide, height: tall }).resize(w, h).removeAlpha().raw().toBuffer();
  const rgb = [0, 1, 2].map((k) => Float32Array.from({ length: w * h }, (_, i) => photo[i * 3 + k]));
  const mask = await polygon(line, w, h);

  // Yang menutupi ikannya dihapus dulu.
  for (const { over, colour } of fill) {
    const cover = await sharp(await polygon(over, w, h), { raw: { width: w, height: h, channels: 1 } }).blur(5).toColourspace('b-w').raw().toBuffer();
    for (let i = 0; i < w * h; i++) if (cover[i]) colour(i % w).forEach((v, k) => (rgb[k][i] += ((v + (((i * 7919) % 13) - 6) * 0.6 - rgb[k][i]) * cover[i]) / 255));
  }

  const inner = distance((i) => mask[i] < 128, w, h);
  const outer = distance((i) => mask[i] > 127, w, h);
  const alpha = Float32Array.from(mask, (v) => (v > 127 ? 1 : 0));
  const open = Uint8Array.from(mask, (_, i) => {
    const x = i % w, y = (i / w) | 0;
    return x > 0 && y > 0 && x < w - 1 && y < h - 1 && inner[i] < band && outer[i] < band ? 1 : 0;
  });
  for (let i = 0; i < open.length; i++) if (open[i]) alpha[i] = 0.5;
  const like = (i, j) => Math.exp(-((rgb[0][i] - rgb[0][j]) ** 2 + (rgb[1][i] - rgb[1][j]) ** 2 + (rgb[2][i] - rgb[2][j]) ** 2) / 260) + 1e-5;
  spread(alpha, open, w, like, 500);
  const sharpAlpha = alpha.map((a) => { const t = Math.min(1, Math.max(0, (a - 0.35) / 0.4)); return t * t * (3 - 2 * t); });

  // Warna di tepinya diambil dari dalam ikan, supaya latar fotonya tidak ikut.
  const rim = sharpAlpha.map((a, i) => (a < 0.98 || inner[i] < 2.5 ? 1 : 0));
  const near = outer.map((d) => (d < band + 3 ? 1 : 0));
  const paint = rim.map((v, i) => (v && near[i] && i > w && i < w * (h - 1) ? 1 : 0));
  for (const plane of rgb) spread(plane, paint, w, (_, j) => (near[j] ? 1 : 0), 60);

  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.max(0, Math.min(255, ((rgb[k][i] - dark) * gain[k] * 255) / (255 - dark)));
    // Filmnya sudah kemerahan karena tua: punggung pari manta sebenarnya hitam kebiruan.
    if (cool) out[i * 4] = Math.min(out[i * 4], out[i * 4 + 1] * 1.02), (out[i * 4 + 1] = Math.max(out[i * 4 + 1], out[i * 4 + 2] * 0.72));
    out[i * 4 + 3] = Math.round(sharpAlpha[i] * 255);
  }
  // Semuanya menghadap ke kanan, badannya mendatar.
  const flip = turn !== undefined || mouth[0] < tail[0];
  const angle = turn !== undefined ? turn : (Math.atan2(mouth[1] - tail[1], (mouth[0] - tail[0]) * (flip ? -1 : 1)) * 180) / Math.PI;
  let image = sharp(out, { raw: { width: w, height: h, channels: 4 } });
  if (flip) image = sharp(await image.flop().png().toBuffer());
  const turned = await sharp(await image.rotate(-angle, { background: '#0000' }).png().toBuffer()).trim({ threshold: 8 }).png().toBuffer();
  return sharp(turned).resize(cell[0] - 16, cell[1] - 12, { fit: 'inside' }).toBuffer({ resolveWithObject: true });
}

async function lay(file, kinds, cell, columns, quality) {
  const names = Object.keys(kinds);
  const sheet = await Promise.all(names.map(async (name, i) => {
    const { data, info } = await (kinds[name].glass ? clear : cutOut)(name, kinds[name], cell);
    console.log(name, info.width, info.height);
    return { input: data, left: (i % columns) * cell[0] + Math.round((cell[0] - info.width) / 2), top: Math.floor(i / columns) * cell[1] + Math.round((cell[1] - info.height) / 2) };
  }));
  const paper = { width: cell[0] * columns, height: cell[1] * Math.ceil(names.length / columns), channels: 4, background: '#0000' };
  const { size } = await sharp({ create: paper }).composite(sheet).webp({ quality, alphaQuality: 85, effort: 6 }).toFile(`src/images/foto/${file}`);
  console.log(file, Math.round(size / 1024) + ' KB');
}
await Promise.all([lay('ikan.webp', FISH, CELL, COLUMNS, 80), lay('laut.webp', SEA, BIG, 3, 78)]);

// Langit di atas airnya: awan di cakrawala. Dua potongan foto yang sama dengan ukuran berbeda, saling memudar di
// sambungannya, jadi langitnya bisa berulang ke samping tanpa terlihat kembar.
const SKY = [2048, 339];
const FADE = 170;
const piece = async (left, top, width, height, turn) => {
  const wide = SKY[0] / 2 + FADE;
  const cut = sharp(path.join(folder, 'langit.jpg')).extract({ left, top, width, height }).resize(wide, SKY[1], { fit: 'fill' });
  return { wide, data: await (turn ? cut.flop() : cut).removeAlpha().raw().toBuffer() };
};
const parts = await Promise.all([piece(0, 870, 2600, 820, false), piece(930, 1190, 1670, 500, true)]);
const heaven = Buffer.alloc(SKY[0] * SKY[1] * 3);
for (let y = 0; y < SKY[1]; y++) for (let x = 0; x < SKY[0]; x++) {
  const n = x < SKY[0] / 2 ? 0 : 1;
  const own = x - n * (SKY[0] / 2);
  // Di awal tiap potongan, ujung potongan sebelumnya memudar.
  const t = Math.min(1, own / FADE);
  const [now, old] = [parts[n], parts[1 - n]];
  for (let k = 0; k < 3; k++) {
    const fresh = now.data[(y * now.wide + own) * 3 + k];
    const gone = t < 1 ? old.data[(y * old.wide + SKY[0] / 2 + own) * 3 + k] : fresh;
    heaven[(y * SKY[0] + x) * 3 + k] = gone + (fresh - gone) * t * t * (3 - 2 * t);
  }
}
const sky = await sharp(heaven, { raw: { width: SKY[0], height: SKY[1], channels: 3 } }).webp({ quality: 74, effort: 6 }).toFile('src/images/foto/langit-laut.webp');
console.log('langit-laut.webp', Math.round(sky.size / 1024) + ' KB');

// Terumbu karangnya. Ikan yang ikut terfoto ditutup dengan bagian foto di dekatnya, karena ikan yang diam terlihat aneh.
// Tiap baris: tengah ikannya, jari-jari lonjongnya, lalu geseran ke bagian penggantinya (di foto 1600x1200).
const HIDE = [
  [353, 540, 26, 50, -64, 6], [182, 617, 60, 32, 6, -62], [20, 641, 34, 26, 4, -44], [282, 667, 24, 28, -34, -34], [412, 636, 52, 32, 96, 6],
  [397, 439, 32, 27, -62, -4], [396, 512, 24, 22, 44, 26], [712, 438, 46, 66, 82, -8], [700, 492, 44, 22, 52, 34], [1244, 402, 38, 60, -72, 2], [1296, 426, 18, 30, 40, 6],
];
const REEF = [1600, 1200];
const reef = await sharp(path.join(folder, 'karang.jpg')).rotate().resize(...REEF).removeAlpha().raw().toBuffer();
for (const [cx, cy, rx, ry, dx, dy] of HIDE) {
  const from = Buffer.from(reef);
  for (let y = Math.max(0, cy - ry * 1.4 | 0); y < Math.min(REEF[1], cy + ry * 1.4); y++) for (let x = Math.max(0, cx - rx * 1.4 | 0); x < Math.min(REEF[0], cx + rx * 1.4); x++) {
    const t = Math.min(1, Math.max(0, (1.36 - Math.hypot((x - cx) / rx, (y - cy) / ry)) / 0.36));
    const [a, b] = [Math.min(REEF[0] - 1, Math.max(0, x + dx)), Math.min(REEF[1] - 1, Math.max(0, y + dy))];
    for (let k = 0; k < 3; k++) reef[(y * REEF[0] + x) * 3 + k] += (from[(b * REEF[0] + a) * 3 + k] - reef[(y * REEF[0] + x) * 3 + k]) * t * t * (3 - 2 * t);
  }
}
const water = await sharp(reef, { raw: { width: REEF[0], height: REEF[1], channels: 3 } }).webp({ quality: 66, effort: 6 }).toFile('src/images/foto/karang.webp');
console.log('karang.webp', Math.round(water.size / 1024) + ' KB');

// Ikan badut yang keluar dari monitor di layar menyalakan komputer. Sendiri, supaya layar pertamanya tetap ringan.
const stray = await sharp('src/images/foto/ikan.webp').extract({ left: 1024, top: 320, width: 512, height: 320 }).trim().resize(320).webp({ quality: 72, alphaQuality: 70, effort: 6 }).toFile('src/images/foto/ikan-badut.webp');
console.log('ikan-badut.webp', Math.round(stray.size / 1024) + ' KB', stray.width, stray.height);
