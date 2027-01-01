// Membuat grafik Kost For You dan Peta Batimetri di Microsoft Excel, satu gambar untuk tiap bahasa.
//
//   node scripts/grafik-karya.mjs [bahasa]
//
// Perlu Windows dengan Microsoft Excel. Angkanya dari src/content/temuan, kata-katanya sama seperti di websitenya,
// dan hasilnya ada di src/content/gambar/grafik-kos dan grafik-batimetri.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const homes = read('src/content/temuan/kost-for-you.json');
const sea = read('src/content/temuan/peta-batimetri.json');
const LANGS = process.argv[2] ? [process.argv[2]] : ['id', 'en', 'ja', 'zh', 'es', 'pt', 'hi'];
const FONTS = { ja: 'Yu Gothic UI', zh: 'Microsoft YaHei', hi: 'Nirmala UI' };
const TAGS = { zh: 'zh-Hans', pt: 'pt-BR' };

/** Warna untuk Excel: biru, hijau, lalu merah. */
const color = (hex) => parseInt(hex.match(/../g).reverse().join(''), 16);
const ORANGE = color('d9660a');
const BLUE = color('1f78c8');
const GREY = color('7f97a8');

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};

const charts = LANGS.flatMap((lang) => {
  const ui = read(`src/i18n/ui/${lang}.json`);
  const number = new Intl.NumberFormat(TAGS[lang] ?? lang);
  const money = new Intl.NumberFormat(TAGS[lang] ?? lang, { style: 'currency', currency: 'IDR', notation: 'compact', maximumFractionDigits: 2 });
  const thousand = number.format(1000).slice(1, -3);
  const metres = thousand ? `[>=1000]0"${thousand}"000;0` : '0';
  // "Rp 2 jt": angkanya dari Excel, kata di kiri dan kanannya mengikuti bahasanya.
  const [, before, million, after] = money.format(1_000_000).match(/^(\D*)(\d+)(\D*)$/);
  const unit = 1_000_000 / Number(million);
  const top = homes.price.map(([minutes, price, ac]) => ({ minutes, price: price / unit, ac }));
  const limit = Math.ceil(Math.max(...top.map(({ minutes }) => minutes)) / 5) * 5;
  const same = { font: FONTS[lang] ?? 'Calibri' };
  const route = ({ minutes, climb }) => ui['chart.route'].replace('{minutes}', number.format(minutes)).replace('{climb}', number.format(climb));
  const rooms = (ac, text, paint) => {
    const own = top.filter((home) => home.ac === ac);
    const middle = median(own.map(({ price }) => price));
    return [
      { text: text.replace('{price}', money.format(middle * unit)), color: paint, kind: 'dots', points: own.map(({ minutes, price }) => [minutes, price]) },
      { text: '', color: paint, kind: 'dash', points: [[0, middle], [limit, middle]] },
    ];
  };
  const profile = (name, deep, lines) => ({
    ...same,
    name: `${name}-${lang}`,
    folder: 'grafik-batimetri',
    x: { title: ui['chart.shore'], min: 0, max: 302, step: 100, format: '0' },
    y: { title: ui['chart.depth'], min: 0, max: deep, step: 4, format: '0', down: true },
    series: lines.map(([key, points, paint, weight = 2.25]) => ({ text: ui[`chart.${key}`], color: paint, kind: 'line', weight, points })),
  });
  const { line } = sea.hidden;
  const { slope, bank, channel } = sea.seabed;
  return [
    {
      ...same,
      name: `climb-${lang}`,
      folder: 'grafik-kos',
      x: { title: ui['chart.distance'], min: 0, max: 1650, step: 500, format: metres },
      y: { title: ui['chart.height'], min: 100, max: 220, step: 40, format: '0' },
      series: [['steep', ORANGE], ['flat', BLUE]].map(([key, paint]) => ({ text: route(homes.climb[key]), color: paint, kind: 'line', weight: 3, points: homes.climb[key].path })),
    },
    {
      ...same,
      name: `price-${lang}`,
      folder: 'grafik-kos',
      x: { title: ui['chart.walk'], min: 0, max: limit, step: 5, format: '0' },
      y: { title: ui['chart.price'], min: 0, max: 3_200_000 / unit, step: 1_000_000 / unit, format: `"${before}"0"${after}";;"${money.format(0)}"` },
      series: [...rooms(1, ui['chart.ac'], BLUE), ...rooms(0, ui['chart.noAc'], ORANGE)],
    },
    // Yang terukur lebih tebal, jadi garis TIN terlihat menempel di atasnya.
    profile('hidden', 13, [['real', line.real, GREY, 6], ['tin', line.tin, BLUE], ['idw', line.idw, ORANGE]]),
    profile('seabed', 14, [['slope', slope, GREY], ['bank', bank, ORANGE], ['channel', channel, BLUE]]),
  ];
});

for (const { name, x, y, series } of charts) {
  const out = series.flatMap(({ points }) => points).filter(([a, b]) => a < x.min || a > x.max || b < y.min || b > y.max);
  if (out.length) throw new Error(`${name}: ${out.length} titik di luar bidang grafiknya, misalnya ${out[0]}`);
}

const work = mkdtempSync(join(tmpdir(), 'grafik-'));
try {
  const list = join(work, 'grafik.json');
  writeFileSync(list, JSON.stringify(charts));
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/grafik-karya-excel.ps1', '-List', list, '-Out', work], { stdio: 'inherit', timeout: 300_000 });
  for (const { name, folder } of charts) {
    const file = `src/content/gambar/${folder}/${name}.png`;
    mkdirSync(`src/content/gambar/${folder}`, { recursive: true });
    await sharp(join(work, `${name}.png`)).png({ palette: true }).toFile(file);
    console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
