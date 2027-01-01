import { expect, test } from '@playwright/test';

test('alamat yang salah: bahasanya mengikuti alamatnya, dan tombolnya kembali ke website', async ({ page }) => {
  const response = await page.goto('ja/tidak-ada/');
  expect(response!.status()).toBe(404);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ページが見つかりません');
  await expect(page).toHaveTitle(/^ページが見つかりません/);
  await expect(page.locator('[data-missing-path]:visible')).toHaveText('/portofolio/ja/tidak-ada/');
  await expect(page.getByRole('link', { name: 'デスクトップを開く' })).toHaveAttribute('href', '/portofolio/ja/');
  await page.locator('.missing-actions:visible a').nth(1).click();
  await expect(page).toHaveURL(/\/portofolio\/ja\/ringkas\/$/);
});

test('alamat tanpa bahasa memakai bahasa yang tersimpan, dan muat di layar kecil', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('locale', 'hi'));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(`${'panjang-sekali-'.repeat(8)}%3Cb%3E`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('पेज नहीं मिला');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect(await page.locator('[data-missing-path] b').count()).toBe(0);
});

test.describe('tanpa JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('tetap terbaca dalam bahasa Inggris', async ({ page }) => {
    await page.goto('tidak-ada/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  });
});

test('judul desain dicari di menu Start: gambarnya langsung tampil di Galeri, dan menunya menutup', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('desktop', '1'));
  for (const size of [{ width: 1440, height: 810 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.goto('id/');
    await page.locator(size.width > 767 ? '[aria-controls="start-menu"]:visible' : '#phone-orb').first().click();
    const menu = page.locator('#start-menu');
    await menu.getByRole('searchbox').fill('arti logo');
    await menu.locator('[data-photo-open]:visible').click();
    await expect(page.locator('[data-photo-text]:visible strong')).toHaveText('Arti logo IMAHAGI');
    await expect(menu).toBeHidden();
  }
});
