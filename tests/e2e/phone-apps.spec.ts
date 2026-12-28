import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';

const win = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);

test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 390, height: 844 } });

async function goToDesktop(page: Page, lang = 'id') {
  await page.addInitScript(() => {
    sessionStorage.setItem('desktop', '1');
    sessionStorage.setItem('balloon', '1');
  });
  await page.goto(`${lang}/`);
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
}

async function open(page: Page, id: string) {
  await page.locator(`#start-menu [data-open="${id}"], .icons [data-open="${id}"]`).first().dispatchEvent('click');
  await expect(win(page, id)).toBeVisible();
}

test('Ganti Latar: tulisan dan gambarnya tidak menempel ke tepi layar', async ({ page }) => {
  await goToDesktop(page);
  await open(page, 'latar');
  const edges = await win(page, 'latar').locator('.wallpapers p, .wallpapers button').evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ left, right }) => [left, right]));
  for (const [left, right] of edges) {
    expect(left).toBeGreaterThanOrEqual(8);
    expect(right).toBeLessThanOrEqual(382);
  }
});

test('Galeri: gambar kecilnya sebaris, dan yang terpilih digeser ke dalam layar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await goToDesktop(page);
  await open(page, 'galeri');
  const picks = win(page, 'galeri').locator('[data-photo-pick]');
  const tops = await picks.evaluateAll((all) => new Set(all.map((one) => Math.round(one.getBoundingClientRect().top))).size);
  expect(tops).toBe(1);
  await picks.first().focus();
  await page.keyboard.press('ArrowLeft');
  await expect(picks.last()).toHaveAttribute('aria-current', 'true');
  const inside = () => picks.last().evaluate((one) => one.getBoundingClientRect().right <= innerWidth);
  await expect.poll(inside).toBe(true);
});

test('Tebak Letak: tombol-tombolnya muat dan berjarak dari tepi layar, dalam tujuh bahasa', async ({ page }) => {
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 700 });
    for (const lang of LOCALES) {
      await goToDesktop(page, lang);
      await open(page, 'tebak');
      await win(page, 'tebak').locator('.guess-menu button').first().click();
      const buttons = win(page, 'tebak').locator('.commands button:visible');
      await expect(buttons.first()).toBeVisible();
      const boxes = await buttons.evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ left, right, top }) => ({ left, right, top })));
      expect(Math.min(...boxes.map(({ left }) => left)), `${lang} ${width}`).toBeGreaterThanOrEqual(6);
      expect(Math.max(...boxes.map(({ right }) => right)), `${lang} ${width}`).toBeLessThanOrEqual(width - 6);
      expect(new Set(boxes.map(({ top }) => Math.round(top))).size, `${lang} ${width}`).toBe(1);
    }
  }
});

test('Akuarium: raknya satu kaca utuh, tanpa kotak putih di tengahnya', async ({ page }) => {
  await goToDesktop(page);
  await open(page, 'akuarium');
  const shelf = win(page, 'akuarium').locator('.tank-shelf');
  await expect(shelf).toBeVisible();
  const own = await shelf.locator('.tank-turn').evaluateAll((all) => all.map((one) => getComputedStyle(one).backgroundImage));
  expect(own).toEqual(['none', 'none']);
});
