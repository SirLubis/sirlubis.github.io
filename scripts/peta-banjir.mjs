// Menghitung angka Peta Rawan Banjir, lalu membuat gambarnya di QGIS dan grafiknya di Microsoft Excel.
//
//   node scripts/peta-banjir.mjs "<folder Tugas Pekan 7>"
//
// Perlu Windows dengan QGIS 3.40 dan Microsoft Excel. Folder tugasnya hanya dibaca: datanya disalin dulu ke folder
// .banjir di folder pengguna (jalurnya harus pendek supaya QGIS bisa membuka peta RBI-nya), lalu salinannya dihapus.
// Hasilnya ada di src/content/gambar, src/content/gambar/grafik-banjir, dan src/content/temuan/peta-banjir.json.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const [TASK] = process.argv.slice(2);
if (!TASK) throw new Error('Tulis foldernya: node scripts/peta-banjir.mjs "<folder Tugas Pekan 7>"');
const SOURCE = join(TASK, 'Hasil Pengolahan Data Spasial', 'Hasil Olah Data Spasial');
const QGIS = process.env.QGIS ?? 'C:/Program Files/QGIS 3.40.0';
const PICTURES = 'src/content/gambar';

/** Bidang dan tabelnya dari sebuah shapefile. Cincin luar searah jarum jam, lubangnya berlawanan. */
function shapes(name) {
  const [shp, dbf] = ['shp', 'dbf'].map((kind) => readFileSync(join(SOURCE, `${name}.${kind}`)));
  const fields = [];
  for (let at = 32, from = 1; dbf[at] !== 13; at += 32) {
    fields.push([dbf.toString('latin1', at, at + 11).replace(/\0.*/s, ''), from, (from += dbf[at + 16])]);
  }
  const [head, width] = [dbf.readUInt16LE(8), dbf.readUInt16LE(10)];
  const all = [];
  for (let at = 100; at < shp.length; at += 8 + shp.readInt32BE(at + 4) * 2) {
    const body = at + 8;
    const rings = [];
    if (shp.readInt32LE(body)) {
      const [parts, points] = [shp.readInt32LE(body + 36), shp.readInt32LE(body + 40)];
      const start = (i) => (i < parts ? shp.readInt32LE(body + 44 + 4 * i) : points);
      const dot = (i) => [0, 8].map((axis) => shp.readDoubleLE(body + 44 + 4 * parts + 16 * i + axis));
      for (let i = 0; i < parts; i++) rings.push(Array.from({ length: start(i + 1) - start(i) }, (_, j) => dot(start(i) + j)));
    }
    const row = head + all.length * width;
    all.push({
      ...Object.fromEntries(fields.map(([key, from, to]) => [key, dbf.toString('latin1', row + from, row + to).trim()])),
      hectares: -rings.reduce((sum, ring) => sum + ring.slice(1).reduce((part, [x, y], i) => part + ring[i][0] * y - x * ring[i][1], 0) / 2, 0) / 1e4,
    });
  }
  return all;
}

// Kelasnya sama dengan di tugasnya: tiga selang yang sama lebar antara 0,33 dan 2,97.
const CLASSES = { high: 'Sangat Rawan', middle: 'Rawan', low: 'Cukup Rawan' };
const units = shapes('Union_Rawan_Banjir').map((unit) => ({
  ...unit,
  scores: ['SKOR_LE', 'SKOR_SU', 'SKOR_LA'].map((key) => Math.round(Number(unit[key]))),
  distance: Math.round(Number(unit.distance)),
}));
const total = (some, of = () => true) => some.filter(of).reduce((sum, { hectares }) => sum + hectares, 0);
/** Kelas sebuah bidang untuk bobot lereng, jarak sungai, dan penggunaan lahan yang jumlahnya 1. */
const classify = ({ scores }, weights) => {
  const score = scores.reduce((sum, value, i) => sum + value * weights[i], 0);
  const width = (3 - 1 / 3) / 3;
  return score > 1 / 3 + 2 * width ? 'high' : score > 1 / 3 + width ? 'middle' : 'low';
};
const WEIGHTS = { equal: [1 / 3, 1 / 3, 1 / 3], slope: [0.5, 0.25, 0.25], river: [0.25, 0.5, 0.25], land: [0.25, 0.25, 0.5] };
const wrong = units.filter((unit) => CLASSES[classify(unit, WEIGHTS.equal)] !== unit.KRW_BANJIR);
if (wrong.length) throw new Error(`${wrong.length} bidang kelasnya tidak sama dengan tugasnya`);

const all = total(units);
const percent = (hectares, of = all) => +((hectares / of) * 100).toFixed(1);
const split = (some, weights = WEIGHTS.equal) => Object.fromEntries(Object.keys(CLASSES).map((kind) => [kind, percent(total(some, (unit) => classify(unit, weights) === kind), total(some))]));
const times = (unit) => Object.values(WEIGHTS).filter((weights) => classify(unit, weights) === 'high').length;
const zones = { near: ({ distance }) => distance > 0 && distance <= 100, middle: ({ distance }) => distance > 100, far: ({ distance }) => !distance };
const data = {
  units: units.length,
  hectares: +all.toFixed(1),
  classes: Object.fromEntries(Object.entries(CLASSES).map(([kind, name]) => [kind, +total(units, (unit) => unit.KRW_BANJIR === name).toFixed(1)])),
  distance: Object.fromEntries(Object.entries(zones).map(([zone, inside]) => [zone, { hectares: +total(units, inside).toFixed(1), ...split(units.filter(inside)) }])),
  weights: Object.fromEntries(Object.entries(WEIGHTS).map(([name, weights]) => [name, { ...split(units, weights), moved: percent(total(units, (unit) => classify(unit, weights) !== classify(unit, WEIGHTS.equal))) }])),
  always: percent(total(units, (unit) => times(unit) === 4)),
  sometimes: percent(total(units, (unit) => times(unit) > 0 && times(unit) < 4)),
};
writeFileSync('src/content/temuan/peta-banjir.json', JSON.stringify(data));
console.log(JSON.stringify(data));

// Salinan proyek dan datanya, dengan susunan folder yang diharapkan file proyeknya.
const WORK = join(homedir(), '.banjir');
if (existsSync(WORK)) throw new Error(`Folder ${WORK} sudah ada. Periksa isinya dan hapus dulu.`);
try {
  const layers = join(WORK, 'proyek', 'Hasil Pengolahan Data Spasial', 'Hasil Pengolahan Data Spasial');
  mkdirSync(layers, { recursive: true });
  for (const file of readdirSync(SOURCE).filter((name) => /_(Clip|Banjir)\.\w+(\.xml)?$/.test(name))) cpSync(join(SOURCE, file), join(layers, file));
  const rbi = 'KotaDepok/RBI25K_KOTA_DEPOK_KUGI50_20221231.gdb';
  cpSync(join(TASK, rbi), join(WORK, 'proyek', rbi), { recursive: true });
  execFileSync('C:/Windows/System32/tar.exe', ['-xf', resolve(TASK, 'Tugas Olah Data Pekan 7.qgz'), '-C', join(WORK, 'proyek')]);

  // Peta dan potret jendelanya dari QGIS. Profilnya sementara, dan jendelanya tidak muncul di layar.
  const apps = `${QGIS}/apps`;
  execFileSync(`${QGIS}/bin/qgis-bin.exe`, ['--nologo', '--noversioncheck', '--noplugins', '--profiles-path', join(WORK, 'profil'), '--code', resolve('scripts/peta-banjir-qgis.py')], {
    timeout: 100_000,
    stdio: 'ignore',
    env: {
      ...process.env,
      BANJIR: WORK.replaceAll('\\', '/'),
      OSGEO4W_ROOT: QGIS,
      QGIS_PREFIX_PATH: `${apps}/qgis`,
      QT_PLUGIN_PATH: `${apps}/qgis/qtplugins;${apps}/qt5/plugins`,
      QT_QPA_PLATFORM: 'offscreen',
      QT_QPA_FONTDIR: 'C:/Windows/Fonts',
      PROJ_DATA: `${QGIS}/share/proj`,
      GDAL_DATA: `${apps}/gdal/share/gdal`,
      GDAL_FILENAME_IS_UTF8: 'YES',
      PYTHONHOME: `${apps}/Python312`,
      PYTHONUTF8: '1',
      PATH: `${apps}/qgis/bin;${apps}/qt5/bin;${QGIS}/bin;${apps}/Python312;${process.env.PATH}`,
    },
  });
  const save = async (name, picture) => {
    const file = `${PICTURES}/${name}.jpg`;
    await picture.jpeg({ quality: 86, mozjpeg: true }).toFile(file);
    console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
  };
  const FRAME = { width: 1600, height: 900, fit: 'contain', background: '#fff' };
  for (const [name, from] of [['peta-banjir', 'utama'], ['peta-banjir-faktor', 'faktor'], ['peta-banjir-lapisan', 'jendela'], ['peta-banjir-tabel', 'tabel'], ['peta-banjir-bobot', 'bobot']]) {
    await save(name, sharp(join(WORK, `${from}.png`)).flatten({ background: '#fff' }).resize(FRAME));
  }
  await save('peta-banjir-asli', sharp(join(SOURCE, 'Peta Kerawanan Banjir.jpg')).resize(FRAME));

  // Grafiknya dari Excel, satu untuk tiap bahasa, dengan kata-kata yang sama seperti di websitenya.
  const FONTS = { ja: 'Yu Gothic UI', zh: 'Microsoft YaHei', hi: 'Nirmala UI' };
  const row = (text, { high, middle, low }) => ({ text, values: [high, middle, low] });
  const charts = ['id', 'en', 'ja', 'zh', 'es', 'pt', 'hi'].flatMap((lang) => {
    const ui = JSON.parse(readFileSync(`src/i18n/ui/${lang}.json`, 'utf8'));
    const same = { font: FONTS[lang] ?? 'Calibri', series: [ui['chart.high'], ui['chart.middle'], ui['chart.low']] };
    const { distance, weights } = data;
    return [
      { ...same, name: `distance-${lang}`, title: ui['chart.zones'], rows: [row('0–100 m', distance.near), row('100–200 m', distance.middle), row('> 200 m', distance.far)] },
      { ...same, name: `weights-${lang}`, title: ui['chart.weights'], rows: [row(ui['chart.equal'], weights.equal), row(ui['chart.weighSlope'], weights.slope), row(ui['chart.weighRiver'], weights.river), row(ui['chart.weighLand'], weights.land)] },
    ];
  });
  const list = join(WORK, 'grafik.json');
  writeFileSync(list, JSON.stringify(charts));
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/peta-banjir-excel.ps1', '-List', list, '-Out', WORK], { stdio: 'inherit', timeout: 180_000 });
  mkdirSync(`${PICTURES}/grafik-banjir`, { recursive: true });
  for (const { name } of charts) await sharp(join(WORK, `${name}.png`)).png({ palette: true }).toFile(`${PICTURES}/grafik-banjir/${name}.png`);
} finally {
  if (process.env.SIMPAN !== '1') rmSync(WORK, { recursive: true, force: true });
}
