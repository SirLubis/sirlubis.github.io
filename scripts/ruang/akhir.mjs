// Menyusun kedua foto: benda baru, pemandangan siang di kaca jendela, lalu tombol dayanya.
import sharp from 'sharp';
import { O } from './tempat.mjs';
import { open, copy, save, image, at, put, button, BUTTON } from './benda.mjs';
import { PANES, PANES_TALL, AREA, AREA_TALL, TALL } from './daerah.mjs';

const mix = (a, b, t) => a + (b - a) * t;
const SKY = [[98, 174, 233], [214, 239, 251]], LAND = [1.08, 1.06, 1.1];
/** Sama dengan yang digambar src/scripts/scenery.ts pada siang yang cerah. */
async function view(photo, file, panes, [x0, y0, x1, y1]) {
  const [w, h] = [x1 - x0, y1 - y0]; let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const far = await sharp(O + file).resize(w, h * 2, { kernel: 'cubic' }).removeAlpha().raw().toBuffer();
  const glass = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%"/>${panes.map((p) => `<polygon fill="#fff" stroke="#fff" stroke-width="2.4" points="${p.map(([x, y]) => `${x - x0},${y - y0}`).join(' ')}"/>`).join('')}</svg>`)).removeAlpha().extractChannel(0).blur(0.9).raw().toBuffer();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = y * w + x, a = glass[j] / 255; if (!a) continue; const i = at(photo, x + x0, y + y0), k = j + h * w; const t = Math.min(1, y / (500 - y0)), s = t * t * (3 - 2 * t); const speck = (rnd() + rnd()) * 1.2;
    for (let q = 0; q < 3; q++) { let v = mix(SKY[0][q], SKY[1][q], s); v = mix(v, 255, far[k * 3 + 1] / 255); v = mix(v, far[j * 3 + q] * LAND[q], far[k * 3] / 255); photo.px[i + q] = mix(photo.px[i + q], Math.min(255, v + speck), a); }
  }
}
const thermometer = { with: 'b-suhu.png', without: 'b-suhu0.png', id: 'id-suhu.png', ids: [18], area: [1560, 40, 1820, 500], refs: [[1564, 60, 1600, 460]] };

const wide = await open('polos.png');
await put(wide, { with: 'b-jam.png', without: 'b-jam0.png', id: 'id-jam.png', ids: [13], area: [1080, 60, 1720, 700], refs: [[1090, 80, 1180, 500]] });
await put(wide, { with: 'b-lampu.png', without: 'b-lampu0.png', id: 'id-lampu.png', ids: [14, 15], area: [3100, 0, 4240, 1260], refs: [[3420, 20, 3700, 300], [3500, 1080, 4100, 1240]], gain: [1.02, 1, 0.96] });
await put(wide, thermometer);
await view(wide, 'jendela.png', PANES, AREA);
const pressed = copy(wide);
await button(wide, 'b-tombol.png'); await save(wide, 'isi.png');
await button(pressed, 'b-tekan.png'); await image(pressed).extract({ left: BUTTON[0], top: BUTTON[1], width: BUTTON[2] - BUTTON[0], height: BUTTON[3] - BUTTON[1] }).png().toFile(O + 'tekan.png');

const tall = await open('tegak-polos.png', TALL[0], TALL[1]);
await view(tall, 'jendela-tegak.png', PANES_TALL, AREA_TALL);
await put(tall, { with: 'b-jam-t.png', without: 'b-jam0-t.png', id: 'id-jam-t.png', ids: [13], area: [1040, -840, 1640, -200], refs: [[1050, -400, 1110, -210]] });
await put(tall, { with: 'b-lampu-t.png', without: 'b-lampu0-t.png', id: 'id-lampu-t.png', ids: [14], area: [2600, -260, 3240, 560], refs: [[2720, 470, 3040, 540]], gain: [1.02, 1, 0.96] });
await put(tall, thermometer);
await button(tall, 'b-tombol.png'); await save(tall, 'tegak.png');
