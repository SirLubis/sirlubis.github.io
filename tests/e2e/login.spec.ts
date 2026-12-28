import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';

const signIn = (page: Page) => page.getByRole('button', { name: /^Masuk/ });
const guest = (page: Page) => page.getByRole('link', { name: /^Tamu/ });

async function goToLogin(page: Page, lang = 'id') {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto(`${lang}/`);
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'login');
}

test('akun pemilik berisi nama dan pendidikan, dan seluruh kotaknya bisa diklik', async ({ page }) => {
  await goToLogin(page);
  await expect(signIn(page)).toContainText('Muhammad Rafie Nasir Lubis');
  await expect(signIn(page)).toContainText('Geografi, Universitas Indonesia');
  await signIn(page).click({ position: { x: 6, y: 20 } });
  // Diklik seketika: paginya menunggu gambarnya siap dulu, jadi bisa lebih dari lima detik.
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop', { timeout: 10_000 });
});

test('akun Tamu langsung menuju versi ringkas', async ({ page }) => {
  await goToLogin(page);
  await expect(guest(page)).toContainText('Versi ringkas, langsung ke isi');
  await guest(page).click();
  await expect(page).toHaveURL(/\/portofolio\/id\/ringkas\/$/);
});

test('judul, akun pemilik, lalu jalan pintas tamu, berurutan ke bawah di semua layar', async ({ page }) => {
  await goToLogin(page);
  const title = page.getByRole('heading', { name: 'Portofolio' });
  for (const [width, height] of [
    [1366, 650],
    [844, 390],
    [768, 1024],
  ] as const) {
    await page.setViewportSize({ width, height });
    const [head, owner, visitor] = [
      (await title.boundingBox())!,
      (await signIn(page).boundingBox())!,
      (await guest(page).boundingBox())!,
    ];
    expect(head.y + head.height, `${width}x${height}`).toBeLessThanOrEqual(owner.y);
    expect(owner.y + owner.height, `${width}x${height}`).toBeLessThanOrEqual(visitor.y);
    // Akun pemilik yang utama: jauh lebih besar daripada jalan pintasnya.
    expect(owner.height, `${width}x${height}`).toBeGreaterThan(visitor.height * 2);
  }
});

for (const [width, height] of [
  [1366, 650],
  [1440, 810],
  [1920, 950],
  [768, 1024],
  [1024, 768],
  [844, 390],
  [780, 360],
]) {
  test(`login muat tanpa digulir di ${width}x${height}, semua bahasa`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const problems: string[] = [];
    for (const lang of LOCALES) {
      await goToLogin(page, lang);
      problems.push(
        ...(await page.evaluate((lang) => {
          const found: string[] = [];
          const { scrollWidth, scrollHeight } = document.documentElement;
          if (scrollWidth > innerWidth || scrollHeight > innerHeight) found.push(`${lang}: menggulir`);

          const login = document.querySelector('[data-screen="login"]')!;
          const parts = [...login.querySelectorAll('h1, .account, .account-guest, .languages a, .login-bar button')].filter((part) => part.getClientRects().length > 0);
          const boxes = parts.map((part) => ({ part, box: part.getBoundingClientRect() }));
          for (const { part, box } of boxes) {
            const name = `${lang}: ${part.textContent?.trim().slice(0, 20) || part.className}`;
            if (box.left < 4 || box.top < 4 || box.right > innerWidth - 4 || box.bottom > innerHeight - 4)
              found.push(`${name} keluar layar`);
            if (part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline')
              found.push(`${name} terpotong`);
            for (const other of boxes) {
              if (other.part === part) break;
              const apart =
                box.right <= other.box.left + 1 ||
                other.box.right <= box.left + 1 ||
                box.bottom <= other.box.top + 1 ||
                other.box.bottom <= box.top + 1;
              if (!apart) found.push(`${name} menimpa ${other.part.textContent?.trim().slice(0, 20)}`);
            }
          }
          return found;
        }, lang)),
      );
    }
    expect(problems).toEqual([]);
  });
}

test('login dan selamat datang memakai pemandangan desktopnya pada malam hari', async ({ page }) => {
  await goToLogin(page);
  for (const screen of ['login', 'welcome']) await expect(page.locator(`[data-screen="${screen}"]`)).toHaveCSS('background-image', /\/malam\.\w/);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator('.phone-night')).toHaveCSS('background-image', /\/malam-hp\.\w/);
});

for (const { name, width, height, limit, backgrounds } of [
  { name: 'laptop', width: 1440, height: 810, limit: 400_000, backgrounds: ['malam', 'rumput'] },
  { name: 'HP', width: 390, height: 844, limit: 250_000, backgrounds: ['malam-hp', 'rumput-hp'] },
]) {
  test(`gambar sampai login paling banyak ${limit / 1000} KB di ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('id/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Nyalakan', exact: true }).click();
    await page.getByRole('button', { name: 'Lewati' }).click();
    await expect(name === 'HP' ? page.locator('[data-lock-open]') : signIn(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    const sizes = new Map(
      await page.evaluate(() =>
        (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
          .filter(({ name }) => /\.(avif|webp|png|jpe?g|svg)$/.test(name))
          .map(({ name, encodedBodySize }) => [name.split('/').pop()!.split('.')[0], encodedBodySize]),
      ) as [string, number][],
    );
    // Latar untuk ukuran layar lain tidak ikut diunduh.
    const names = [...sizes.keys()];
    expect(names.filter((file) => /^(aurora|malam|rumput)/.test(file)).sort()).toEqual(backgrounds);
    expect([...sizes].filter(([, size]) => size === 0)).toEqual([]);

    // Latar desktop diambil lebih awal, tetapi bukan bagian layar Power atau login. Di HP senja dan batas kotanya
    // diambil setelah layar kuncinya tampil.
    const total = names.reduce((sum, file) => sum + (/^(rumput|senja-hp|topeng-hp)/.test(file) ? 0 : sizes.get(file)!), 0);
    test.info().annotations.push({ type: 'ukuran', description: String(total) });
    expect(total).toBeLessThanOrEqual(limit);
  });
}
