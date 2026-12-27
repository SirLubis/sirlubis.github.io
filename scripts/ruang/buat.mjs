// Membuat semua gambar layar Power dari foto aslinya: benda 3D yang disinari seperti fotonya, foto
// tegaknya untuk HP, peta cahaya, dan pemandangan jendela. Cukup dijalankan kalau ruangannya mau diubah.
//
//   node scripts/ruang/buat.mjs <folder kerja>
//
// Isi folder kerjanya (asal semuanya ada di docs/kredit-foto.md):
//   foto/      foto asli
//   model/     wall_clock (4k), desk_lamp_arm_01 (2k), potted_plant_04 (2k) dari Poly Haven, format glTF
//   tekstur/   jam-bersih.jpg (gambar muka jam tanpa merek), lampu-cat.jpg (cat lampu jadi krem)
//   bahan-3d/  three, three-gpu-pathtracer, three-mesh-bvh, oidn-webgpu di node_modules, dan rt_hdr_alb_nrm.tza
//
// Butuh Edge dan kartu grafis yang mendukung WebGPU, sekitar sepuluh menit. Hasilnya di src/images/foto.
import { execFileSync } from 'node:child_process';
import { O } from './tempat.mjs';
import { TALL } from './daerah.mjs';
import { flat } from './petak.mjs';
import { render } from './render.mjs';

execFileSync(process.execPath, ['scripts/meja.mjs', O + 'foto', O + 'polos.png'], { stdio: 'inherit' });

// Letak bendanya di foto lebar, dan di foto tegak: jamnya lebih tinggi, dan lampunya masuk ke layar.
const WIDE = 'cat=1&slampu=0.72&lampu=1.57,-1.93&rlampu=1.55&pot=1.33,-1.66&spot=.7&jam=1395,372&sjam=0.62';
const UPRIGHT = 'cat=1&slampu=0.72&lampu=1.2,-1.95&rlampu=1.05&jam=1322,-520&sjam=0.62&atas=0.36';
const [BUTTON, HEAT] = ['1500,1490,1760,1710', '1560,40,1820,500'];
/** Tiap sumber cahaya sendirian: matahari, langit, lampu ruangan, lampu meja, lalu layar monitor. */
const SOURCES = [
  ['W', 'exp=1&s=90'],
  ['F', 'exp=2.6&s=90'],
  ['H', 'exp=2.4&dihangat=-0.75,0.55,-0.35&s=90'],
  ['P', 'exp=2.2&s=130'],
  ['C', 'exp=2&s=90'],
];

for (const { tail, room, things, view, id, clock, lamp } of [
  { tail: '', room: WIDE, things: 'jam,lampu,pot', view: 'w=1526', id: ['id.png', 3052], clock: '1080,60,1720,700', lamp: '3100,0,4240,1260' },
  { tail: '-t', room: UPRIGHT, things: 'jam,lampu', view: `w=936&area=${TALL}`, id: ['r-id.png', 2600], clock: '1040,-840,1640,-200', lamp: '2600,-260,3240,560' },
]) {
  const all = `benda=${things}`;
  const lamps = things.replace('jam,', '');
  // Nomor benda di tiap piksel, lalu terang tiap sumber cahaya.
  await render(id[0], `id=1&${all}&w=${id[1]}${tail && `&area=${TALL}`}&${room}`);
  for (const [name, light] of SOURCES) await render(`L-${name}${tail}.png`, `hanya=${name}&${light}&${view}&${all}&${room}`, 120);
  // Tiap benda, dan tempatnya tanpa benda itu, untuk bayangannya.
  for (const [name, own, others, area, width] of [['jam', 'jam', lamps, clock, 640], ['lampu', lamps, 'jam', lamp, 1140]]) {
    await render(`b-${name}${tail}.png`, `${all}&w=${width}&area=${area}&s=140&exp=1.4&${room}`, 120);
    await render(`b-${name}0${tail}.png`, `benda=${others}&w=${width}&area=${area}&s=100&exp=1.4&${room}`, 120);
    await render(`id-${name}${tail}.png`, `id=1&benda=${own}&w=${width * 2}&area=${area}&${room}`);
  }
}
// Dinding kosong untuk meneruskan fotonya ke atas, termometer, dan tombol dayanya.
await render('r-dinding.png', `benda=kosong&w=1300&s=60&exp=1.4&area=${TALL}&${UPRIGHT}`, 120);
await render('b-suhu.png', `benda=suhu&w=520&s=120&exp=1.4&area=${HEAT}`);
await render('b-suhu0.png', `benda=kosong&w=520&s=90&exp=1.4&area=${HEAT}`);
await render('id-suhu.png', `id=1&benda=suhu&w=1040&area=${HEAT}`);
await render('b-tombol.png', `benda=tombol&w=1040&area=${BUTTON}&s=160&exp=2.4`);
await render('b-tombol0.png', `benda=kosong&w=1040&area=${BUTTON}&s=90&exp=2.4`);
await render('b-tekan.png', `benda=tombol&tekan=0.0016&w=1040&area=${BUTTON}&s=160&exp=2.4`);
await render('b-led.png', `benda=tombol&hanya=L&w=1040&area=${BUTTON}&s=200&exp=1`);
await render('id-tombol.png', `id=1&benda=tombol&w=2080&area=${BUTTON}`);
// Kertas posternya: yang tegak, dan yang mendatar untuk HP.
for (const [name, at, width, more] of [['k', [340, 300, 590, 760], 1380, ''], ['kl', [340, -1500, 1640, 820], 1740, '&atas=-0.5']]) {
  const wall = `datar=${flat(...at)}${more}`;
  await render(`${name}1.png`, `benda=kertas&kertas=${at}&${wall}&w=${width}&s=130&exp=2.2`, 120);
  await render(`${name}0.png`, `benda=kosong&${wall}&w=${width}&s=80&exp=2.2`, 120);
  await render(`${name}-id.png`, `id=1&benda=kertas&kertas=${at}&${wall}&w=${name === 'k' ? 2760 : width}`);
}

await import('./tegak.mjs');
await import('./jendela.mjs');
await import('./akhir.mjs');
await import('./cahaya.mjs');
await import('./berkas.mjs');
await import('./tetikus.mjs');
