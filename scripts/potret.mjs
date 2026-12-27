// Memotret website ini untuk gambar proyek "Website Portofolio", dan untuk pembanding di Tempat Sampah.
//
//   npm run build
//   node scripts/potret.mjs
//
// Jalankan lagi kalau tampilan desktop, profil, atau daftar karya berubah, lalu build sekali lagi.
import { statSync } from 'node:fs';
import sharp from 'sharp';
import { withDesktop } from './desktop.mjs';

const OUT = 'src/content/gambar/website-portofolio';

async function save(page, name) {
  const file = `${OUT}${name}.jpg`;
  await sharp(await page.screenshot()).resize(1600, 900).jpeg({ quality: 84, mozjpeg: true }).toFile(file);
  console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
}

/** Menunggu tumpukan jendela di versi ringkas selesai bergerak. */
async function calm(page) {
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => document.getAnimations().every(({ playState, effect }) => playState !== 'running' || effect.getComputedTiming().iterations === Infinity));
}

await withDesktop({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }, async (page) => {
  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
  // Langit di gadget cuaca baru digambar setelah fotonya siap.
  await page.locator('[data-weather] canvas').waitFor();
  await page.locator('#start-button').click();
  await page.mouse.move(640, 600);
  await page.waitForTimeout(1000);

  await save(page, '');

  const home = page.url();
  await page.goto(`${home}ringkas/`, { waitUntil: 'networkidle' });
  await calm(page);
  await save(page, '-ringkas');

  await page.goto(home, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await save(page, '-login');

  // Layar awal pukul tujuh malam. Tanda "sudah menyala" dihapus supaya tidak langsung ke login.
  await page.clock.setFixedTime(new Date(2026, 11, 24, 19, 3, 12));
  await page.addInitScript(() => sessionStorage.clear());
  await page.goto(home, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await save(page, '-malam');

  await page.clock.setFixedTime(new Date(2026, 11, 24, 13, 0, 12));
  await page.goto(home, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3500);
  await save(page, '-siang');
});

/** Jelajah Bumi memenuhi layar: Bromo 3D, setelah kameranya selesai merebah. */
await withDesktop({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.25 }, async (page) => {
  // Balonnya menutupi daftar tempatnya.
  await page.locator('.balloon').getByRole('button', { name: 'Tutup' }).click();
  await page.locator('.icons [data-open="bumi"]').dispatchEvent('click');
  const app = page.locator('[data-window="bumi"]');
  await app.locator('[data-earth-globe]').waitFor();
  await app.locator('[data-window-action="maximize"]').click();
  await app.getByRole('button', { name: 'Bromo' }).click();
  await app.locator('[data-earth-relief]').click();
  await app.locator('[data-relief][data-mode="look"]').waitFor();
  await page.waitForTimeout(9000);
  await save(page, '-bumi');
});

/** Empat layar HP berjajar: menyala, login, desktop, dan versi ringkas. */
const PHONE = { width: 390, height: 844 };
await withDesktop({ viewport: PHONE, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, async (page) => {
  const home = page.url().replace(/#.*/, '');
  await page.waitForTimeout(800);
  const desktop = await page.screenshot();
  await page.goto(`${home}ringkas/`, { waitUntil: 'networkidle' });
  await calm(page);
  const compact = await page.screenshot();
  await page.goto(home, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const login = await page.screenshot();
  await page.addInitScript(() => sessionStorage.clear());
  await page.goto(home, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3500);
  const shots = [await page.screenshot(), login, desktop, compact];

  const [height, gap] = [740, 40];
  const width = Math.round((height * PHONE.width) / PHONE.height);
  const left = Math.round((1600 - 4 * width - 3 * gap) / 2);
  const corner = Buffer.from(`<svg width="${width}" height="${height}"><rect width="100%" height="100%" rx="22"/></svg>`);
  const file = `${OUT}-hp.jpg`;
  await sharp(Buffer.from('<svg width="1600" height="900"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#0b3d74"/><stop offset=".7" stop-color="#57acdb"/><stop offset="1" stop-color="#d5f0fc"/></linearGradient></defs><rect width="1600" height="900" fill="url(#a)"/></svg>'))
    .composite(await Promise.all(shots.map(async (shot, i) => ({
      input: await sharp(await sharp(shot).resize(width, height).png().toBuffer()).composite([{ input: corner, blend: 'dest-in' }]).png().toBuffer(),
      left: left + i * (width + gap),
      top: (900 - height) / 2,
    }))))
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(file);
  console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
});

/** Ukuran layarnya sama dengan potret rancangan lama di folder ini, supaya keduanya bisa ditumpuk. */
async function saveNow(page, name) {
  const file = `src/images/rancangan/sekarang-${name}.webp`;
  await sharp(await page.screenshot()).resize(1280, 720).webp({ quality: 74 }).toFile(file);
  console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
}

await withDesktop({ viewport: { width: 1440, height: 810 } }, async (page) => {
  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
  await page.mouse.move(700, 400);
  await page.waitForTimeout(1500);
  await saveNow(page, 'desktop');

  const home = page.url();
  await page.goto(home, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await saveNow(page, 'login');

  await page.clock.setFixedTime(new Date(2026, 11, 24, 13, 0, 12));
  await page.addInitScript(() => sessionStorage.clear());
  await page.goto(home, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3500);
  await saveNow(page, 'power');
});
