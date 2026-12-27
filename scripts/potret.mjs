// Memotret website ini untuk pembanding rancangan lama di Tempat Sampah.
//
//   npm run build
//   node scripts/potret.mjs
//
// Jalankan lagi kalau tampilan desktop, login, atau layar awalnya berubah, lalu build sekali lagi.
import { statSync } from 'node:fs';
import sharp from 'sharp';
import { withDesktop } from './desktop.mjs';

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
