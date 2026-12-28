import { expect, test, type Page } from '@playwright/test';

const win = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const icon = (page: Page, name: string) =>
  page.locator('.icons').getByRole('button', { name, exact: true });
const task = (page: Page, name: string) =>
  page.locator('.taskbar').getByRole('button', { name, exact: true });
const start = (page: Page) => task(page, 'Mulai');
const signIn = (page: Page) => page.getByRole('button', { name: /^Masuk/ });

/** Langsung ke desktop: sesi sudah pernah booting dan tanpa jeda. */
async function goToDesktop(page: Page, hash = '') {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto(`id/${hash}`);
  await signIn(page).click();
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
}

async function box(page: Page, name: string) {
  const result = await win(page, name).boundingBox();
  if (!result) throw new Error(`Jendela ${name} tidak terlihat`);
  return result;
}

async function drag(page: Page, name: string, dx: number, dy: number) {
  const { x, y } = await box(page, name);
  await page.mouse.move(x + 60, y + 15);
  await page.mouse.down();
  await page.mouse.move(x + 60 + dx, y + 15 + dy, { steps: 5 });
  await page.mouse.up();
}

test('dua klik, Power lalu Masuk, sampai ke Karya Unggulan', async ({ page }) => {
  await page.goto('id/');
  await page.getByRole('button', { name: 'Nyalakan', exact: true }).click();
  await signIn(page).click();
  await expect(win(page, 'Karya Unggulan')).toBeVisible();
  await expect(win(page, 'Karya Unggulan')).toContainText('Peta Batimetri');
});

// Keluhan pemilik: setelah Selamat datang yang muncul jendela Proyek, bukan Karya Unggulan.
test('alamat sebuah karya hanya berlaku sekali, dan tidak lagi setelah halamannya dimuat ulang', async ({ page }) => {
  await goToDesktop(page, '#proyek-peta-batimetri');
  await expect(win(page, 'Proyek')).toBeVisible();
  // Gulirannya juga benar selagi jendelanya masih bergerak membuka.
  await expect(page.locator('#proyek-peta-batimetri h3')).toBeInViewport();
  await expect(page).toHaveURL(/\/portofolio\/id\/$/);

  await page.goto('id/#proyek-peta-batimetri');
  await page.reload();
  await signIn(page).click();
  await expect(win(page, 'Karya Unggulan')).toBeVisible();
  await expect(win(page, 'Proyek')).toBeHidden();
  await expect(page).toHaveURL(/\/portofolio\/id\/$/);
});

test('dari halaman karya kembali ke desktop yang tadi, tanpa masuk lagi', async ({ page }) => {
  await goToDesktop(page);
  await page.goto('id/proyek/laero-pdf/');
  await page.getByRole('link', { name: 'Kembali ke komputer' }).first().click();
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
  await expect(page.locator('#proyek-laero-pdf h3')).toBeInViewport();
});

test.describe('tanpa jeda', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('ikon membuka jendelanya di paling depan', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Tentang Saya').click();
    await expect(win(page, 'Tentang Saya')).toBeVisible();
    await expect(task(page, 'Tentang Saya')).toHaveAttribute('aria-pressed', 'true');
    await expect(task(page, 'Karya Unggulan')).toHaveAttribute('aria-pressed', 'false');
  });

  test('bagian yang kosong tidak punya ikon', async ({ page }) => {
    await goToDesktop(page);
    await expect(icon(page, 'Proyek')).toBeVisible();
    await expect(icon(page, 'CV')).toHaveCount(0);
  });

  test('jendela bisa ditutup dan dibuka lagi', async ({ page }) => {
    await goToDesktop(page);
    const unggulan = win(page, 'Karya Unggulan');
    await unggulan.getByRole('button', { name: 'Tutup' }).click();
    await expect(unggulan).toBeHidden();
    // Tombolnya disematkan, jadi tetap ada, tetapi tidak lagi berbingkai.
    await expect(task(page, 'Karya Unggulan')).not.toHaveAttribute('data-running');
    await icon(page, 'Karya Unggulan').click();
    await expect(unggulan).toBeVisible();
  });

  test('jendela diperkecil lalu dipulihkan dari taskbar', async ({ page }) => {
    await goToDesktop(page);
    const unggulan = win(page, 'Karya Unggulan');
    await unggulan.getByRole('button', { name: 'Perkecil' }).click();
    await expect(unggulan).toBeHidden();
    await task(page, 'Karya Unggulan').click();
    await expect(unggulan).toBeVisible();
    await task(page, 'Karya Unggulan').click();
    await expect(unggulan).toBeHidden();
  });

  test('jendela diperbesar lalu dipulihkan ke tempat semula', async ({ page }) => {
    await goToDesktop(page);
    const unggulan = win(page, 'Karya Unggulan');
    const before = await box(page, 'Karya Unggulan');
    await unggulan.getByRole('button', { name: 'Perbesar' }).click();
    const maximized = await box(page, 'Karya Unggulan');
    expect([maximized.x, maximized.y, maximized.width]).toEqual([0, 0, 1280]);
    await expect(start(page)).toBeInViewport();
    await unggulan.getByRole('button', { name: 'Pulihkan' }).click();
    expect(await box(page, 'Karya Unggulan')).toEqual(before);
  });

  test('jendela bisa digeser, tetapi title bar tidak bisa hilang', async ({ page }) => {
    await goToDesktop(page);
    const before = await box(page, 'Karya Unggulan');
    await drag(page, 'Karya Unggulan', 80, 50);
    const after = await box(page, 'Karya Unggulan');
    expect([after.x - before.x, after.y - before.y]).toEqual([80, 50]);

    // Kursornya berhenti sebelum tepi atas, supaya jendelanya tidak ikut diperbesar.
    await drag(page, 'Karya Unggulan', 0, 8 - after.y - 15);
    expect((await box(page, 'Karya Unggulan')).y).toBe(0);
    // Dilepas sebelum tepi layar, supaya tidak menempel di separuh kanan.
    await drag(page, 'Karya Unggulan', 1250 - after.x - 60, 0);
    expect((await box(page, 'Karya Unggulan')).x).toBe(1280 - 100);
  });

  test('jendela tetap terjangkau saat layar mengecil', async ({ page }) => {
    await goToDesktop(page);
    await drag(page, 'Karya Unggulan', 1250 - (await box(page, 'Karya Unggulan')).x - 60, 0);
    await page.setViewportSize({ width: 800, height: 600 });
    await expect.poll(async () => (await box(page, 'Karya Unggulan')).x).toBe(800 - 100);
  });

  test('menu Start membuka bagian lalu menutup sendiri', async ({ page }) => {
    await goToDesktop(page);
    const menu = page.locator('#start-menu');
    await expect(menu).toBeHidden();
    await start(page).click();
    await expect(start(page)).toHaveAttribute('aria-expanded', 'true');
    await menu.getByRole('button', { name: 'Keahlian' }).click();
    await expect(win(page, 'Keahlian')).toBeVisible();
    await expect(menu).toBeHidden();
  });

  test('menu Start tertutup saat mengeklik di luar', async ({ page }) => {
    await goToDesktop(page);
    await start(page).click();
    await win(page, 'Karya Unggulan').getByRole('heading', { level: 2 }).click();
    await expect(page.locator('#start-menu')).toBeHidden();
  });

  test('mematikan dari menu Start menutup semua jendela', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Proyek').click();
    await start(page).click();
    await page.locator('#start-menu').getByRole('button', { name: 'Matikan' }).click();
    await page.getByRole('button', { name: 'Nyalakan', exact: true }).click();
    await signIn(page).click();
    await expect(win(page, 'Karya Unggulan')).toBeVisible();
    await expect(win(page, 'Proyek')).toBeHidden();
  });

  test('panah di jendela tidak pernah pindah ke jendela lain', async ({ page }) => {
    await goToDesktop(page);
    const before = await box(page, 'Karya Unggulan');
    const first = win(page, 'Karya Unggulan');
    const current = first.getByRole('tab', { selected: true });
    const name = await current.textContent();
    await first.getByRole('button', { name: 'Karya berikutnya' }).click();
    await expect(current).not.toHaveText(name!);
    await first.getByRole('button', { name: 'Karya sebelumnya' }).click();
    await expect(current).toHaveText(name!);

    // Sampai di Tentang Saya lewat daftarnya, di tempat yang sama. Panahnya menelusuri isinya sampai ke ujung.
    await first.getByRole('button', { name: 'Tentang Saya', exact: true }).click();
    const about = win(page, 'Tentang Saya');
    const after = await box(page, 'Tentang Saya');
    expect([after.x, after.y]).toEqual([before.x, before.y]);
    const [back, next] = ['Bagian sebelumnya', 'Bagian berikutnya'].map((label) => about.getByRole('button', { name: label }));
    const parts = about.locator('[data-jump]');
    const count = await parts.count();
    await expect(back!).toBeDisabled();
    for (let i = 1; i < count; i++) {
      await next!.click();
      await expect(parts.nth(i)).toHaveAttribute('aria-current', 'true');
    }
    await expect(next!).toBeDisabled();
    await back!.click();
    await expect(parts.nth(count - 2)).toHaveAttribute('aria-current', 'true');
    await expect(back!).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(about).toBeVisible();
  });

  test('jendela yang isinya satu halaman tidak punya panah', async ({ page }) => {
    await goToDesktop(page);
    for (const id of ['galeri', 'kontak', 'sampah']) {
      await expect(page.locator(`[data-window="${id}"]`), id).toHaveCount(1);
      await expect(page.locator(`[data-window="${id}"] .window-nav`), id).toHaveCount(0);
    }
  });

  test('tombol di ujung taskbar menampilkan desktop, lalu memulihkan jendela', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Tentang Saya').click();
    await task(page, 'Tampilkan desktop').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await task(page, 'Tampilkan desktop').click();
    await expect(page.getByRole('dialog')).toHaveCount(2);
  });

  test('ganti bahasa dari menu Start tetap di desktop', async ({ page }) => {
    await page.goto('id/');
    await page.getByRole('button', { name: 'Nyalakan', exact: true }).click();
    await signIn(page).click();
    await start(page).click();
    await page.locator('#start-menu').getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/portofolio\/en\/$/);
    await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
    await expect(win(page, 'Featured Work')).toBeVisible();
    // Hanya sekali: memuat ulang tetap kembali ke login.
    await page.reload();
    await expect(page.locator('body')).toHaveAttribute('data-stage', 'login');
  });

  test('alamat sebuah karya di desktop langsung membuka karyanya', async ({ page }) => {
    await goToDesktop(page, '#proyek-contoh-proyek');
    await expect(win(page, 'Proyek')).toBeVisible();
    await expect(page.locator('#proyek-contoh-proyek')).toBeInViewport();
  });

  test('karya unggulan dibuka di jendela Proyek, bukan meninggalkan desktop', async ({ page }) => {
    await goToDesktop(page);
    await win(page, 'Karya Unggulan').getByRole('tab', { name: 'LAero PDF' }).click();
    await win(page, 'Karya Unggulan').getByRole('link', { name: 'Baca detail' }).click();
    await expect(win(page, 'Proyek')).toBeVisible();
    await expect(page.locator('#proyek-laero-pdf')).toBeInViewport();
    await expect(page).toHaveURL(/\/portofolio\/id\/$/);
  });

  test('pendidikan tanpa jurusan tidak meninggalkan baris kosong', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Tentang Saya').click();
    const school = win(page, 'Tentang Saya').locator('.school').filter({ hasText: 'SMA Ibnu Hajar' });
    await expect(school.locator('span')).toHaveText(['2021 - 2024', /Science Writing Club/]);
  });

  test('karya unggulan pertama menampilkan gambarnya', async ({ page }) => {
    await goToDesktop(page);
    const shot = win(page, 'Karya Unggulan').locator('[data-current] img').first();
    await expect(shot).toBeVisible();
    await expect.poll(() => shot.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(400);
  });

  test('jam menunjukkan waktu sekarang', async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 24, 9, 5));
    await goToDesktop(page);
    await expect(page.locator('.clock')).toContainText('09.05');
    await expect(page.locator('.clock')).toContainText('Kam, 24 Des');
    await expect(page.locator('.taskbar')).toContainText('09.05');
    await expect(page.locator('.taskbar')).toContainText('24/12/2026');
  });
});

test('ikon menampilkan kursor tunggu sebentar', async ({ page }) => {
  await goToDesktop(page);
  await expect(win(page, 'Karya Unggulan')).toBeVisible();
  await icon(page, 'Proyek').click();
  await expect(page.locator('body')).toHaveAttribute('data-busy', '');
  await expect(win(page, 'Proyek')).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-busy');
});

test.describe('tanpa JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('versi ringkas tetap berisi nama proyek', async ({ page }) => {
    await page.goto('id/ringkas/');
    await expect(page.getByRole('link', { name: 'Peta Batimetri' }).first()).toBeVisible();
  });

  test('halaman utama menawarkan versi ringkas', async ({ page }) => {
    await page.goto('id/');
    await expect(page.getByRole('link', { name: 'Lihat versi ringkas' })).toBeVisible();
  });
});

test.describe('Ctrl+A', () => {
  const marked = (page: Page) => page.evaluate(() => getSelection()!.toString().trim());

  test('tidak menyorot apa pun sebelum desktopnya terbuka', async ({ page }) => {
    await page.goto('id/');
    await page.keyboard.press('Control+a');
    expect(await marked(page)).toBe('');
    await page.getByRole('button', { name: 'Nyalakan', exact: true }).click();
    await expect(signIn(page)).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Control+a');
    expect(await marked(page)).toBe('');
  });

  test('di jendela bacaan hanya tulisan jendela itu, di desktop kosong semua ikonnya', async ({ page }) => {
    await goToDesktop(page);
    await win(page, 'Karya Unggulan').getByRole('button', { name: 'Tutup' }).first().click();
    await icon(page, 'Kontak').click();
    await expect(win(page, 'Kontak')).toBeVisible();
    await page.keyboard.press('Control+a');
    expect(await marked(page)).toContain('rafielubis@gmail.com');
    expect(await marked(page)).not.toContain('Tempat Sampah');

    await win(page, 'Kontak').getByRole('button', { name: 'Tutup' }).first().click();
    await expect(win(page, 'Kontak')).toBeHidden();
    await page.keyboard.press('Control+a');
    expect(await marked(page)).toBe('');
    await expect(page.locator('.icons [data-picked]').first()).toBeVisible();
    expect(await page.locator('.icons li > *:visible:not([data-picked])').count()).toBe(0);
  });

  test('di kotak isian tetap memilih tulisannya', async ({ page }) => {
    await goToDesktop(page);
    await start(page).click();
    const search = page.locator('#start-menu').getByRole('searchbox');
    await search.fill('peta');
    await search.press('Control+a');
    await search.press('x');
    await expect(search).toHaveValue('x');
  });
});
