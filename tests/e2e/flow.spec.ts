import { expect, test, type Page } from '@playwright/test';

const stage = (page: Page) => page.locator('body');
const power = (page: Page) => page.getByRole('button', { name: 'Nyalakan', exact: true });
const skip = (page: Page) => page.getByRole('button', { name: 'Lewati' });
const signIn = (page: Page) => page.getByRole('button', { name: /^Masuk/ });
const shutDown = (page: Page) => page.getByRole('button', { name: 'Matikan', exact: true });
const start = (page: Page) => page.getByRole('button', { name: 'Mulai', exact: true });
const compact = (page: Page) => page.getByRole('link', { name: 'Lihat versi ringkas' });

async function goToLogin(page: Page) {
  await page.goto('id/');
  await power(page).click();
  await skip(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'login');
}

async function goToDesktop(page: Page) {
  await goToLogin(page);
  await signIn(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
}

test('booting berakhir sendiri dalam 4 detik', async ({ page }) => {
  await page.goto('id/');
  await expect(stage(page)).toHaveAttribute('data-stage', 'power');
  await power(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'boot');
  await expect(stage(page)).toHaveAttribute('data-stage', 'login', { timeout: 4_000 });
});

test('klik ganda pada Power tidak melewati booting', async ({ page }) => {
  await page.goto('id/');
  await power(page).dblclick();
  await page.waitForTimeout(300);
  await expect(stage(page)).toHaveAttribute('data-stage', 'boot');
});

test('Lewati langsung menuju login', async ({ page }) => {
  await page.goto('id/');
  await power(page).click();
  await skip(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'login', { timeout: 500 });
});

test('Masuk menuju desktop', async ({ page }) => {
  await goToDesktop(page);
});

test('ikon dan gambar karya dimuat selagi layar Selamat datang tampil', async ({ page }) => {
  await page.clock.install();
  await goToLogin(page);
  // Waktu dihentikan, supaya layar Selamat datang tidak berganti sendiri.
  await page.clock.pauseAt(Date.now() + 60_000);
  await signIn(page).click();
  const pictures = page.locator('.icons img, .cover-stage img, .trash-done img');
  expect(await pictures.count()).toBeGreaterThan(8);
  await expect
    .poll(() => pictures.evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0)))
    .toBe(true);
  await expect(stage(page)).toHaveAttribute('data-stage', 'welcome');
});

test('memuat ulang halaman tidak mengulang booting', async ({ page }) => {
  await goToDesktop(page);
  await page.reload();
  await expect(stage(page)).toHaveAttribute('data-stage', 'login');
});

for (const from of ['login', 'desktop'] as const) {
  test(`dimatikan dari ${from} lalu mulai lagi dari Power`, async ({ page }) => {
    if (from === 'login') {
      await goToLogin(page);
    } else {
      await goToDesktop(page);
      await start(page).click();
    }
    await shutDown(page).click();
    await expect(stage(page)).toHaveAttribute('data-stage', 'shutdown');
    await expect(page.getByText('Mematikan...')).toBeVisible();
    await expect(stage(page)).toHaveAttribute('data-stage', 'power');
    await page.reload();
    await expect(power(page)).toBeVisible();
  });
}

test('tautan versi ringkas ada di Power dan login', async ({ page }) => {
  await page.goto('id/');
  await expect(compact(page)).toBeVisible();
  await power(page).click();
  await skip(page).click();
  await page.getByRole('link', { name: /^Tamu/ }).click();
  await expect(page).toHaveURL(/\/portofolio\/id\/ringkas\/$/);
});

test('bahasa yang dipilih di login diingat untuk kunjungan berikutnya', async ({ page }) => {
  await goToLogin(page);
  await page.getByRole('link', { name: '日本語' }).click();
  await expect(page).toHaveURL(/\/portofolio\/ja\/$/);
  await expect(stage(page)).toHaveAttribute('data-stage', 'login');
  await page.goto('./');
  await expect(page).toHaveURL(/\/portofolio\/ja\/$/);
});

test.describe('halaman akar', () => {
  for (const [locale, path] of [
    ['pt-PT', 'pt'],
    ['zh-TW', 'zh'],
    ['fr-FR', 'en'],
  ] as const) {
    test.describe(locale, () => {
      test.use({ locale });
      test(`browser ${locale} dialihkan ke /${path}/`, async ({ page }) => {
        await page.goto('./');
        await expect(page).toHaveURL(new RegExp(`/portofolio/${path}/$`));
      });
    });
  }
});

test('tetap jalan jika penyimpanan browser diblokir', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('diblokir', 'SecurityError');
        },
      });
    }
  });

  await page.goto('./');
  await expect(page).toHaveURL(/\/portofolio\/id\/$/);
  await power(page).click();
  await skip(page).click();
  await signIn(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
  await start(page).click();
  await shutDown(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'power');
  expect(errors).toEqual([]);
});

test.describe('kurangi gerakan', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('booting dan sambutan tanpa jeda', async ({ page }) => {
    await page.goto('id/');
    await power(page).click();
    await expect(stage(page)).toHaveAttribute('data-stage', 'login', { timeout: 500 });
    await signIn(page).click();
    await expect(stage(page)).toHaveAttribute('data-stage', 'desktop', { timeout: 500 });
  });
});
