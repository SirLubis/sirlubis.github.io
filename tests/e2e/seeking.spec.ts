import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const FIELDS = /pengembangan web, analisis data, serta desain UI dan grafis/i;
const balloon = (page: Page) => page.locator('[data-balloon]');

async function signIn(page: Page, lang = 'id') {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto(`${lang}/`);
  await page.locator('[data-event="sign-in"]').click();
}

test('balon pemberitahuan muncul sekali, dan mengantar ke Kontak', async ({ page }) => {
  await signIn(page);
  await expect(balloon(page)).toBeVisible();
  await expect(balloon(page)).toContainText('Mencari magang');
  await expect(balloon(page)).toContainText(FIELDS);
  await balloon(page).getByRole('button', { name: /Mencari magang/ }).click();
  await expect(page.locator('[data-window="kontak"]')).toBeVisible();
  await expect(balloon(page)).toBeHidden();

  await page.reload();
  await page.locator('[data-event="sign-in"]').click();
  await expect(page.locator('.desktop')).toBeVisible();
  await page.waitForTimeout(3000);
  await expect(balloon(page)).toBeHidden();
});

test('balonnya bisa ditutup, dan hilang sendiri kalau tidak sedang ditunjuk', async ({ page }) => {
  await page.clock.install();
  await signIn(page);
  await page.clock.runFor(5000);
  await expect(balloon(page)).toBeVisible();
  await balloon(page).hover();
  await page.clock.runFor(30_000);
  await expect(balloon(page)).toBeVisible();
  await page.mouse.move(300, 300);
  await page.clock.runFor(15_000);
  await expect(balloon(page)).toBeHidden();

  await page.evaluate(() => sessionStorage.clear());
  await page.evaluate(() => sessionStorage.setItem('booted', '1'));
  await signIn(page);
  await page.clock.runFor(5000);
  await balloon(page).getByRole('button', { name: 'Tutup' }).click();
  await expect(balloon(page)).toBeHidden();
});

for (const [width, height, shown] of [
  [1366, 650, true],
  [768, 1024, true],
  [844, 390, false],
  [390, 844, false],
] as const) {
  test(`balonnya ${shown ? 'utuh di layar' : 'tidak menutupi layar kecil'} di ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const lang of ['id', 'es', 'hi']) {
      await page.addInitScript(() => sessionStorage.removeItem('balloon'));
      await signIn(page, lang);
      if (!shown) {
        await page.waitForTimeout(3500);
        await expect(balloon(page)).toBeHidden();
        continue;
      }
      await expect(balloon(page)).toBeVisible();
      await page.waitForTimeout(500);
      const box = (await balloon(page).boundingBox())!;
      const bar = (await page.locator('.taskbar').boundingBox())!;
      expect(box.x, lang).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, lang).toBeLessThanOrEqual(width);
      expect(box.y + box.height, lang).toBeLessThanOrEqual(bar.y + 1);
    }
  });
}

/** Kontras tulisan putih terhadap latar tepat di balik hurufnya, di titik yang hampir paling terang. */
async function contrastBehind(page: Page, selector: string): Promise<number> {
  const clip = (await page.locator(selector).boundingBox())!;
  const shot = async () => sharp(await page.screenshot({ clip, fullPage: true })).removeAlpha().raw().toBuffer();
  const written = await shot();
  await page.addStyleTag({ content: `${selector}, ${selector} * { color: transparent !important }` });
  const behind = await shot();
  const linear = (value: number) => (value <= 10 ? value / 3294 : ((value / 255 + 0.055) / 1.055) ** 2.4);
  const found: number[] = [];
  for (let i = 0; i < behind.length; i += 3) {
    if (Math.abs(written[i]! - behind[i]!) <= 24) continue;
    const light = 0.2126 * linear(behind[i]!) + 0.7152 * linear(behind[i + 1]!) + 0.0722 * linear(behind[i + 2]!);
    found.push(1.05 / (light + 0.05));
  }
  // Tanpa satu huruf pun yang tampak beda dari latarnya, kontrasnya dianggap nol.
  return found.sort((a, b) => a - b)[Math.floor(found.length * 0.01)] ?? 0;
}

for (const [width, height] of [
  [320, 568],
  [360, 620],
  [390, 844],
  [430, 932],
  [768, 1024],
  [844, 390],
  [1366, 650],
] as const) {
  test(`bidang magang di versi ringkas tidak menimpa awan di ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const lang of ['id', 'en', 'ja', 'zh', 'es', 'pt', 'hi']) {
      await page.goto(`${lang}/ringkas/`, { waitUntil: 'load' });
      expect(await contrastBehind(page, '.hero .seeking'), lang).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('Tentang Saya dan Kontak menyebut magang yang dicari, email, dan LinkedIn', async ({ page }) => {
  await signIn(page);
  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
  for (const id of ['tentang', 'kontak']) {
    await page.locator(`.icons [data-open="${id}"]`).click();
    const window = page.locator(`[data-window="${id}"]`);
    await expect(window).toContainText('Mencari magang');
    await expect(window).toContainText(FIELDS);
    await expect(window.locator('a[href^="mailto:"]')).toBeVisible();
    await expect(window.locator('a[href*="linkedin.com/in/"]')).toBeVisible();
    await window.locator('[data-window-action="close"]').click();
  }
});

test.describe('tanpa JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('versi ringkas menyebutnya di kepala halaman, dengan email dan LinkedIn', async ({ page }) => {
    await page.goto('id/ringkas/');
    const hero = page.locator('.hero');
    await expect(hero).toContainText('Mencari magang');
    await expect(hero).toContainText(FIELDS);
    await expect(hero.getByRole('link', { name: 'Email' })).toHaveAttribute('href', /^mailto:/);
    await expect(hero.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', /linkedin\.com\/in\//);
  });
});
