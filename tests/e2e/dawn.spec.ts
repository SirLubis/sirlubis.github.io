import { expect, test, type Page } from '@playwright/test';

const body = (page: Page) => page.locator('body');
const signIn = (page: Page) => page.locator('[data-event="sign-in"]');

/** Mencatat berapa lama layar selamat datangnya tampil, dan apakah mataharinya terbit. */
async function watch(page: Page): Promise<void> {
  await page.addInitScript(() => {
    sessionStorage.setItem('booted', '1');
    const seen = { from: 0, to: 0, dawn: false, plain: false };
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const { classList, dataset } = document.body;
      if (dataset.stage === 'welcome') {
        seen.from ||= performance.now();
        seen.dawn ||= classList.contains('is-dawning');
        seen.plain ||= document.querySelector('.welcome')!.classList.contains('is-plain');
      } else if (dataset.stage === 'desktop') seen.to ||= performance.now();
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class', 'data-stage'] });
  });
}

/** Mataharinya terbit, dan sempat dilihat. */
async function risen(page: Page): Promise<void> {
  await expect(body(page)).toHaveAttribute('data-stage', 'desktop', { timeout: 12_000 });
  const { from, to, dawn } = await page.evaluate(() => (window as unknown as { seen: { from: number; to: number; dawn: boolean } }).seen);
  expect(dawn).toBe(true);
  expect(to - from).toBeGreaterThan(2500);
}

test('Masuk yang ditekan secepatnya tetap disambut matahari terbit', async ({ page }) => {
  await watch(page);
  await page.goto('id/', { waitUntil: 'commit' });
  await signIn(page).click();
  await risen(page);
  // Mataharinya yang asli, bukan foto siang yang memudar di atas foto malam.
  expect(await page.evaluate(() => (window as unknown as { seen: { plain: boolean } }).seen.plain)).toBe(false);
});

test('klik melewatinya juga selagi mataharinya masih disiapkan', async ({ page }) => {
  await watch(page);
  // Foto paginya tidak pernah sampai.
  await page.route(/\.webp/, (route) => (/rumput|pagi/.test(route.request().url()) ? undefined : route.continue()));
  await page.goto('id/', { waitUntil: 'commit' });
  await signIn(page).click();
  await expect(body(page)).toHaveAttribute('data-stage', 'welcome');
  await page.waitForTimeout(1500);
  await page.mouse.click(300, 300);
  await expect(body(page)).toHaveAttribute('data-stage', 'desktop', { timeout: 1000 });
});

test('klik ganda atau Enter yang tertekan dua kali di Masuk tidak melewatinya', async ({ page }) => {
  await watch(page);
  await page.goto('id/');
  await signIn(page).dblclick();
  await page.keyboard.press('Enter');
  await risen(page);
});

for (const latar of ['aurora', 'malam']) {
  test(`dengan latar ${latar}, paginya terbit dulu lalu berganti ke latar itu`, async ({ page }) => {
    await watch(page);
    await page.addInitScript((name) => localStorage.setItem('latar', name), latar);
    await page.goto('id/');
    await signIn(page).click();
    await risen(page);
    await expect(page.locator('.desktop')).toHaveAttribute('data-latar', latar);
    await expect(page.locator('.desktop')).toHaveCSS('opacity', '1');
  });
}

test('tanpa kartu grafis, foto paginya yang muncul perlahan', async ({ page }) => {
  await watch(page);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('id/');
  await signIn(page).click();
  await expect(page.locator('.welcome')).toHaveClass(/is-plain/);
  await risen(page);
});

test('kartu grafis yang terputus tidak menghilangkan paginya', async ({ page }) => {
  await watch(page);
  await page.goto('id/');
  await expect(body(page)).toHaveClass(/has-lake/, { timeout: 12_000 });
  await page.locator('.lake').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(body(page)).not.toHaveClass(/has-lake/);
  await signIn(page).click();
  await risen(page);
});
