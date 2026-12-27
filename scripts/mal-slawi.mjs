// Menghitung ulang angka Jangkauan Mal Slawi dari catatan wawancaranya, lalu membuat petanya di QGIS dan
// grafiknya di Microsoft Excel.
//
//   node scripts/mal-slawi.mjs "<folder KKL 2>"
//
// Perlu Windows dengan QGIS 3.40 dan Microsoft Excel. Folder KKL-nya hanya dibaca: datanya disalin dulu ke folder
// .malslawi di folder pengguna, lalu salinannya dihapus. Nama, pekerjaan, dan foto narasumber tidak dipakai.
// Hasilnya ada di src/content/gambar, src/content/gambar/grafik-mal, dan src/content/temuan/mal-slawi.json.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const [TASK] = process.argv.slice(2);
if (!TASK) throw new Error('Tulis foldernya: node scripts/mal-slawi.mjs "<folder KKL 2>"');
const QGIS = process.env.QGIS ?? 'C:/Program Files/QGIS 3.40.0';
const PICTURES = 'src/content/gambar';
const RAW = join(TASK, readdirSync(TASK).find((name) => /^Jurnal dan Data Mentah.*\d$/.test(name)), 'Data Mentah', 'Data Hasil Wawancara Mall Di Slawi.xlsx');

/** Baris-baris sebuah lembar Excel, tiap baris sebagai { A: …, B: … }. */
function sheet(file) {
  const read = (part) => execFileSync('C:/Windows/System32/tar.exe', ['-xOf', file, part], { maxBuffer: 1e8 }).toString();
  const plain = (xml) => xml.replace(/<[^>]+>/g, '').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
  const shared = [...read('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((item) => plain(item[1]));
  return [...read('xl/worksheets/sheet1.xml').matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)].map(([, row]) =>
    Object.fromEntries(
      [...row.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(([, column, type, cell = '']) => {
        const value = cell.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? '';
        return [column, /t="s"/.test(type) ? shared[Number(value)] : value];
      }),
    ),
  );
}

/** Warnanya sama di peta dan di grafik. Letak malnya dari Mall.txt di folder KKL. */
const MALLS = {
  yogya: { title: 'Yogya Slawi', label: 'Yogya Slawi', color: '#2a78d6', lat: -6.977239899889104, lon: 109.13925579264983 },
  mall: { title: 'Mutiara Mall Slawi', label: 'Mutiara Mall', color: '#d9480f', lat: -6.982764803798035, lon: 109.13821723802468 },
  heritage: { title: 'Mutiara Heritage', label: 'Mutiara Heritage', color: '#0f8a5f', lat: -6.983209088843874, lon: 109.1371571356585 },
};
/** Alasannya diucapkan bebas. Satu orang bisa menyebut beberapa. */
const REASONS = {
  near: /dekat|deket|akses/i,
  goods: /lengkap|cukup|penuh|butuh|hanya ada/i,
  cheap: /murah|jangkau/i,
  comfort: /nyaman|bersih|pelayanan/i,
};
const visits = [];
let mall = '';
for (const row of sheet(RAW)) {
  const title = (row.A ?? '').match(/^Tabel Hasil Wawancara (.+)$/)?.[1];
  if (title) mall = Object.keys(MALLS).find((key) => MALLS[key].title === title.trim());
  if (title || !row.F || row.E === 'Asal Daerah') continue;
  // "Kecamatan Slawi, Kelurahan Kudaile", "Kelurahan Kalisapu" (hanya ada di Slawi), "Kecamatan Pangkah", atau "Kota Tegal".
  const village = row.E.match(/Kelurahan (\w+)/)?.[1];
  const town = row.E.match(/Kecamatan (\w+)/)?.[1].replace('KedungBanteng', 'Kedungbanteng') ?? (village === 'Kalisapu' ? 'Slawi' : row.E.trim());
  visits.push({ mall, town, ...(village && { village }), purpose: row.F.trim(), reasons: Object.keys(REASONS).filter((key) => REASONS[key].test(row.H)) });
}
if (visits.length !== 25) throw new Error(`Seharusnya 25 wawancara, terbaca ${visits.length}`);

const WORK = join(homedir(), '.malslawi');
if (existsSync(WORK)) throw new Error(`Folder ${WORK} sudah ada. Periksa isinya dan hapus dulu.`);
try {
  mkdirSync(WORK);
  cpSync(join(TASK, 'Data', 'KAB TEGAL', '2022_RBI25K_KAB_TEGAL_KUGI50_20221231.gdb'), join(WORK, 'tegal.gdb'), { recursive: true });
  writeFileSync(join(WORK, 'kunjungan.json'), JSON.stringify({ malls: MALLS, visits }));
  const apps = `${QGIS}/apps`;
  try {
    execFileSync(`${apps}/Python312/python.exe`, [resolve('scripts/mal-slawi-qgis.py')], {
      timeout: 60_000,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: {
        ...process.env,
        MALSLAWI: WORK.replaceAll('\\', '/'),
        KABUPATEN: resolve(TASK, 'SHP WILAYAH ADM PER KAB 33', 'SHP_INDONESIA_KAB.shp').replaceAll('\\', '/'),
        OSGEO4W_ROOT: QGIS,
        QT_PLUGIN_PATH: `${apps}/qgis/qtplugins;${apps}/qt5/plugins`,
        QT_QPA_PLATFORM: 'offscreen',
        QT_QPA_FONTDIR: 'C:/Windows/Fonts',
        PROJ_DATA: `${QGIS}/share/proj`,
        GDAL_DATA: `${apps}/gdal/share/gdal`,
        GDAL_FILENAME_IS_UTF8: 'YES',
        PYTHONHOME: `${apps}/Python312`,
        PYTHONPATH: `${apps}/qgis/python`,
        PYTHONUTF8: '1',
        PATH: `${apps}/qgis/bin;${apps}/qt5/bin;${QGIS}/bin;${apps}/Python312;`.replaceAll('/', '\\') + process.env.PATH,
      },
    });
  } finally {
    if (existsSync(join(WORK, 'qgis.log'))) console.log(readFileSync(join(WORK, 'qgis.log'), 'utf8'));
  }
  const save = async (name, picture) => {
    const file = `${PICTURES}/${name}.jpg`;
    await picture.jpeg({ quality: 86, mozjpeg: true }).toFile(file);
    console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
  };
  await save('mal-slawi', sharp(join(WORK, 'peta.png')).flatten({ background: '#fff' }).resize({ width: 1600, height: 900, fit: 'contain', background: '#fff' }));

  // Yang disimpan hanya jumlahnya, bukan jawaban tiap orang.
  const km = JSON.parse(readFileSync(join(WORK, 'jarak.json'), 'utf8'));
  const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    return +((sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2).toFixed(1);
  };
  const count = (some, of) => some.filter(of).length;
  const data = {
    people: visits.length,
    outside: count(visits, ({ town }) => town !== 'Slawi'),
    supermarket: count(visits, ({ purpose }) => purpose === 'Supermarket'),
    malls: Object.fromEntries(
      Object.keys(MALLS).map((key) => {
        const own = visits.filter((visit) => visit.mall === key);
        const far = km.filter((_, i) => visits[i].mall === key);
        return [key, {
          people: own.length,
          outside: count(own, ({ town }) => town !== 'Slawi'),
          median: median(far),
          farthest: +Math.max(...far).toFixed(1),
          reasons: Object.fromEntries(Object.keys(REASONS).map((reason) => [reason, count(own, ({ reasons }) => reasons.includes(reason))])),
        }];
      }),
    ),
  };
  writeFileSync('src/content/temuan/mal-slawi.json', JSON.stringify(data));
  console.log(JSON.stringify(data));

  // Peta kerja aslinya, hanya bagian petanya.
  await save('mal-slawi-kerja', sharp(join(TASK, 'Peta Kerja KKL 2.jpeg')).extract({ left: 122, top: 125, width: 2430, height: 2228 }).resize({ width: 1600, height: 900, fit: 'contain', background: '#fff' }));

  // Grafiknya dari Excel, satu untuk tiap bahasa, dengan kata-kata yang sama seperti di websitenya.
  const FONTS = { ja: 'Yu Gothic UI', zh: 'Microsoft YaHei', hi: 'Nirmala UI' };
  const keys = Object.keys(MALLS);
  const charts = ['id', 'en', 'ja', 'zh', 'es', 'pt', 'hi'].flatMap((lang) => {
    const ui = JSON.parse(readFileSync(`src/i18n/ui/${lang}.json`, 'utf8'));
    const font = FONTS[lang] ?? 'Calibri';
    return [
      {
        name: `visitors-${lang}`,
        font,
        title: ui['chart.visitors'],
        stacked: true,
        series: [ui['chart.inside'], ui['chart.outside']],
        colors: ['#f4c95d', '#2a6f97'],
        rows: keys.map((key) => ({ text: MALLS[key].label, values: [data.malls[key].people - data.malls[key].outside, data.malls[key].outside] })),
      },
      {
        name: `reasons-${lang}`,
        font,
        title: ui['chart.reasons'],
        stacked: false,
        series: keys.map((key) => `${MALLS[key].label} (${data.malls[key].people})`),
        colors: keys.map((key) => MALLS[key].color),
        rows: Object.keys(REASONS).map((reason) => ({ text: ui[`chart.${reason}`], values: keys.map((key) => data.malls[key].reasons[reason]) })),
      },
    ];
  });
  const list = join(WORK, 'grafik.json');
  writeFileSync(list, JSON.stringify(charts));
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/mal-slawi-excel.ps1', '-List', list, '-Out', WORK], { stdio: 'inherit', timeout: 90_000 });
  mkdirSync(`${PICTURES}/grafik-mal`, { recursive: true });
  for (const { name } of charts) await sharp(join(WORK, `${name}.png`)).png({ palette: true }).toFile(`${PICTURES}/grafik-mal/${name}.png`);
} finally {
  if (process.env.SIMPAN !== '1') rmSync(WORK, { recursive: true, force: true });
}
