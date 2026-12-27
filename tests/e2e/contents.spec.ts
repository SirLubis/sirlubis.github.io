import { expect, test, type Locator, type Page } from '@playwright/test';

const LAPTOPS = [
  { width: 1366, height: 650 },
  { width: 1440, height: 810 },
  { width: 1920, height: 950 },
];
const PHONE = { width: 390, height: 844 };
const GITHUB = 'https://github.com/SirLubis';
const EMAIL = 'rafielubis@gmail.com';

const win = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const content = (page: Page, name: string) => win(page, name).locator('.window-content');
const works = (page: Page) => content(page, 'Proyek').locator('[data-file] strong').filter({ visible: true });

async function openWindow(page: Page, name: string) {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto('id/');
  await page.locator('[data-event="sign-in"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
  await page.keyboard.press('Escape');
  await page.locator('.icons').getByRole('button', { name, exact: true }).click();
  await expect(win(page, name)).toBeVisible();
}

const boxOf = async (element: Locator) => (await element.boundingBox())!;

/** Hanya airnya yang memakai WebGL2, jadi berapa kali ia digambar bisa dihitung. */
async function countDraws(page: Page) {
  await page.addInitScript(() => {
    const { prototype } = WebGL2RenderingContext;
    const { drawArrays } = prototype;
    const counter = window as unknown as { draws: number };
    counter.draws = 0;
    prototype.drawArrays = function (...args) {
      // Hanya airnya: pemandangan di gadget cuaca juga digambar terus.
      if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest('[data-water]')) counter.draws++;
      drawArrays.apply(this, args);
    };
  });
}

const draws = (page: Page) => page.evaluate(() => (window as unknown as { draws: number }).draws);

test.describe('isi jendela', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test.describe('Proyek', () => {
    test('kepala tiap karya berisi gambar, keterangan singkat, dan tautannya', async ({ page }) => {
      await openWindow(page, 'Proyek');
      const folder = win(page, 'Proyek').locator('[data-files]');
      await folder.getByRole('link', { name: 'Kost For You' }).click();
      const work = page.locator('#proyek-kost-for-you');
      await expect(work.getByRole('img', { name: /^Halaman peta Kost For You/ })).toBeVisible();
      await expect(work.getByText('WebGIS pencari kos', { exact: true })).toBeVisible();
      await expect(work.getByRole('link', { name: 'Buka demo' })).toHaveAttribute(
        'href',
        'https://sirlubis.github.io/kost-for-you-undip/',
      );
      await expect(work.getByRole('link', { name: 'Lihat kode' })).toHaveAttribute(
        'href',
        `${GITHUB}/kost-for-you-undip`,
      );
      await expect(work.locator('dt')).toHaveText(['Tujuan', 'Peran', 'Hasil', 'Kendala yang diselesaikan', 'Alat']);
      // Karya kelompok tetap ditandai.
      await expect(work.getByText('Karya kelompok')).toHaveCount(0);
      await page.keyboard.press('Backspace');
      await folder.locator('[data-project="contoh-proyek"]').click();
      await expect(page.locator('#proyek-contoh-proyek').getByText('Karya kelompok')).toBeVisible();
    });

    test('gambarnya di sebelah judul, dan di atas judul di HP', async ({ page }) => {
      await page.setViewportSize(LAPTOPS[0]!);
      await openWindow(page, 'Proyek');
      await win(page, 'Proyek').locator('[data-files]').getByRole('link', { name: 'Kost For You' }).click();
      const work = page.locator('#proyek-kost-for-you');
      const boxes = async () => ({ image: await boxOf(work.locator('.work-stage img[alt^="Halaman"]')), title: await boxOf(work.locator('h3')) });

      const laptop = await boxes();
      expect(laptop.title.x).toBeGreaterThanOrEqual(laptop.image.x + laptop.image.width);
      expect(laptop.title.y).toBeLessThan(laptop.image.y + laptop.image.height);

      await page.setViewportSize(PHONE);
      const phone = await boxes();
      expect(phone.title.y).toBeGreaterThanOrEqual(phone.image.y + phone.image.height);
      expect(phone.image.width).toBeGreaterThan(PHONE.width * 0.7);
    });

    test('keterangan singkat ikut dicari', async ({ page }) => {
      await openWindow(page, 'Proyek');
      await win(page, 'Proyek').getByRole('searchbox').fill('webgis pencari');
      await expect(works(page)).toHaveText(['Kost For You: Undip Edition']);
    });
  });

  test.describe('Tentang Saya', () => {
    test('nama, foto, perkenalan, dan fakta dari data', async ({ page }) => {
      await openWindow(page, 'Tentang Saya');
      const about = content(page, 'Tentang Saya');
      await expect(about.locator('.photo-frame')).toBeVisible();
      await expect(about.getByRole('heading', { name: 'Muhammad Rafie Nasir Lubis' })).toBeVisible();
      await expect(about.getByText('Saya mahasiswa Geografi di Universitas Indonesia')).toBeVisible();
      const fact = (name: string) =>
        about.locator('.facts > div').filter({ has: page.locator('dt', { hasText: name }) }).locator('dd');
      await expect(fact('Pendidikan').first().locator('strong')).toHaveText('Universitas Indonesia');
      await expect(fact('Pendidikan').first().locator('span')).toHaveText(['Geografi', '2024 - sekarang', /lulus 2028$/]);
      await expect(fact('Pendidikan').nth(1)).toContainText('SMA Ibnu Hajar Boarding School');
      await expect(fact('Alat dalam karya')).toContainText('Python');
      await expect(fact('Sedang belajar')).toHaveText('Pengembangan web dan AI');

      const commands = win(page, 'Tentang Saya').locator('.commands');
      await expect(commands.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', GITHUB);
      await expect(commands.getByRole('link', { name: 'Versi ringkas' })).toHaveAttribute('href', '/portofolio/id/ringkas/');
    });

    test('jenis karya membuka Proyek yang sudah tersaring', async ({ page }) => {
      await openWindow(page, 'Tentang Saya');
      await content(page, 'Tentang Saya').getByRole('button', { name: 'Peta dan data' }).click();
      await expect(works(page)).toHaveText(['Kost For You: Undip Edition', 'Peta Batimetri', 'Jangkauan Mal Slawi', 'Peta Rawan Banjir']);
    });
  });

  test.describe('Kontak', () => {
    test('kartu nama berisi nama dan tautan', async ({ page }) => {
      await openWindow(page, 'Kontak');
      const card = content(page, 'Kontak');
      await expect(card.getByRole('heading', { name: 'Muhammad Rafie Nasir Lubis' })).toBeVisible();
      await expect(card.getByText('Geografi, Universitas Indonesia')).toBeVisible();
      await expect(card.getByRole('link', { name: 'Buka GitHub github.com/SirLubis' })).toHaveAttribute('href', GITHUB);
      await expect(card.getByRole('link', { name: `Kirim email ${EMAIL}` })).toHaveAttribute('href', `mailto:${EMAIL}`);
    });

    // Keluhan pemilik: isinya lebih banyak tautan bergaris bawah daripada tombol.
    test('semua yang bisa diklik berupa tombol yang tingginya cukup untuk jari', async ({ page }) => {
      await openWindow(page, 'Kontak');
      const controls = content(page, 'Kontak').locator('a, button');
      expect(await controls.count()).toBeGreaterThanOrEqual(4);
      for (const control of await controls.all()) {
        await expect(control).toHaveCSS('text-decoration-line', 'none');
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
    });

    test('alamatnya bisa disalin', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await openWindow(page, 'Kontak');
      const card = content(page, 'Kontak');
      await card.getByRole('button', { name: 'Salin alamat: Email' }).click();
      await expect(card.getByRole('status')).toHaveText('Tersalin');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(EMAIL);
    });

    test('alamatnya disorot jika browser menolak menyalin', async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: () => Promise.reject(new Error('ditolak')) },
        });
      });
      await openWindow(page, 'Kontak');
      const card = content(page, 'Kontak');
      await card.getByRole('button', { name: 'Salin alamat: Email' }).click();
      await expect.poll(() => page.evaluate(() => String(getSelection()))).toBe(EMAIL);
      await expect(card.getByRole('status')).toHaveText('');
    });
  });

  // Keluhan pemilik: jendela ini dulu menyisakan bidang putih kosong yang besar.
  for (const size of LAPTOPS) {
    test(`Tentang Saya dan Kontak tidak menyisakan ruang kosong di ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      for (const name of ['Tentang Saya', 'Kontak']) {
        await openWindow(page, name);
        const filled = await content(page, name).evaluate((box) => {
          const { top, height } = box.getBoundingClientRect();
          const bottoms = [...box.querySelectorAll('*')].map((element) => element.getBoundingClientRect().bottom);
          return (Math.max(...bottoms) - top) / height;
        });
        expect(filled, name).toBeGreaterThan(0.8);
      }
    });
  }

  test('air di Kontak diam jika pengunjung mengurangi gerakan', async ({ page }) => {
    await countDraws(page);
    await openWindow(page, 'Kontak');
    await page.locator('[data-water]').click({ position: { x: 20, y: 20 } });
    await page.waitForTimeout(400);
    expect(await draws(page)).toBe(0);
    await expect(page.locator('[data-water]')).toHaveCSS('background-image', /air/);
  });
});

test('air di Kontak bergerak, dan berhenti digambar saat jendelanya ditutup', async ({ page }) => {
  await countDraws(page);
  await openWindow(page, 'Kontak');
  const pool = page.locator('[data-water]');
  await expect(pool.locator('canvas')).toBeVisible();
  const before = await pool.screenshot();
  await page.waitForTimeout(400);
  expect((await pool.screenshot()).equals(before)).toBe(false);

  expect(await draws(page)).toBeGreaterThan(0);
  await win(page, 'Kontak').getByRole('button', { name: 'Tutup' }).click();
  await expect(win(page, 'Kontak')).toBeHidden();
  await page.waitForTimeout(200);
  const stopped = await draws(page);
  await page.waitForTimeout(300);
  expect(await draws(page)).toBe(stopped);
});
