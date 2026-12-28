import { expect, test, type Page } from '@playwright/test';
import { GLASS, PHOTO_WIDTH } from '../../src/lib/camera';
import type { Point } from '../../src/lib/homography';

const stage = (page: Page) => page.locator('body');
const power = (page: Page) => page.getByRole('button', { name: 'Nyalakan', exact: true });
const skip = (page: Page) => page.getByRole('button', { name: 'Lewati' });
const signIn = (page: Page) => page.getByRole('button', { name: /^Masuk/ });
const start = (page: Page) => page.getByRole('button', { name: 'Mulai', exact: true });
const shutDown = (page: Page) => page.getByRole('button', { name: 'Matikan', exact: true });

/** Di HP tombol dayanya ada di menu bola bumi. */
async function shutDownPhone(page: Page): Promise<void> {
  await page.locator('#phone-orb').click();
  await page.locator('#start-menu [data-event="shut-down"]').click();
}

/** Membuka halaman dengan waktu yang berhenti: hanya maju lewat `runTo`. */
async function openFrozen(page: Page): Promise<void> {
  await page.clock.install();
  await page.goto('id/');
  await page.clock.pauseAt(Date.now() + 60_000);
}

/** Memajukan waktu dan animasi CSS dari `from` ke `to` milidetik setelah layarnya berganti. */
async function runTo(page: Page, from: number, to: number): Promise<void> {
  await page.clock.runFor(to - from);
  await page.evaluate((ms) => {
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = ms;
    }
  }, to);
}

/** Letak keempat sudut kaca monitor di foto, dan keempat sudut layar tabung, di jendela. */
function corners(page: Page, screen: 'boot' | 'shutdown'): Promise<{ glass: Point[]; tube: Point[] }> {
  return page.evaluate(
    ({ screen, GLASS, PHOTO_WIDTH }) => {
      const at = (owner: Element, left: number, top: number) => {
        const dot = document.createElement('i');
        dot.style.cssText = `position: absolute; left: ${left * 100}%; top: ${top * 100}%`;
        owner.append(dot);
        const { x, y } = dot.getBoundingClientRect();
        dot.remove();
        return [x, y] as const;
      };
      const room = document.querySelector('.room')!;
      const tube = document.querySelector(`[data-screen="${screen}"] .tube`)!;
      return {
        glass: GLASS.map(([x, y]) => at(room, x / PHOTO_WIDTH, y / 2400)),
        tube: ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([x, y]) => at(tube, x, y)),
      };
    },
    { screen, GLASS, PHOTO_WIDTH },
  );
}

/** Jarak terjauh antara dua kelompok sudut. */
const apart = (a: readonly Point[], b: readonly Point[]) =>
  Math.max(...a.map(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1])));

/** Banyaknya piksel yang tertulis di layar teks (320 x 240), di antara kolom dan baris piksel tertentu. */
function written(page: Page, { x = 0, y = 0, width = 320, height = 240 } = {}): Promise<number> {
  return page.locator('.tube-text').evaluate(
    (canvas: HTMLCanvasElement, [x, y, width, height]) => {
      const { data } = canvas.getContext('2d')!.getImageData(x, y, width, height);
      return data.filter((value, i) => i % 4 === 3 && value > 0).length;
    },
    [x, y, width, height] as const,
  );
}

/** Letak sebuah baris di layar teks. */
const row = (index: number) => ({ y: 6 + index * 16, height: 16 });

test('menyala: layar teks, lalu lambang, lalu login sebelum 3 detik', async ({ page }) => {
  await openFrozen(page);
  await power(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'boot');

  await runTo(page, 0, 1000);
  expect(await written(page)).toBeGreaterThan(500);

  await runTo(page, 1000, 1800);
  expect(await written(page)).toBe(0);
  const name = page.locator('[data-screen="boot"] .tube-name');
  await expect(name).toHaveText('Portofolio');
  await expect(name).toBeInViewport({ ratio: 1 });

  // Layarnya sudah memenuhi jendela: tidak ada bingkai monitor yang tersisa di tepinya.
  const { width, height } = page.viewportSize()!;
  const [[left, top], , [right, bottom]] = (await corners(page, 'boot')).tube;
  expect(Math.max(left, top)).toBeLessThanOrEqual(0);
  expect(right).toBeGreaterThanOrEqual(width);
  expect(bottom).toBeGreaterThanOrEqual(height);

  // Judulnya terbentuk dari titik cahaya, dan selesai 0,2 detik sebelum turun ke login.
  await runTo(page, 1800, 2750);
  await expect(page.locator('[data-screen="boot"] .tube-main')).toHaveCSS('opacity', '1');
  await expect(stage(page)).toHaveAttribute('data-stage', 'boot');
  await page.clock.runFor(249);
  await expect(stage(page)).toHaveAttribute('data-stage', 'login');
});

for (const [name, width, height] of [
  ['laptop', 1366, 650],
  ['laptop yang diperbesar 400%, setelah digulir', 341, 162],
] as const) {
  test(`fotonya tidak melompat saat Power ditekan di ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openFrozen(page);
    await power(page).scrollIntoViewIfNeeded();
    const before = (await corners(page, 'boot')).glass;
    await power(page).click();
    await page.clock.runFor(16);
    expect(apart((await corners(page, 'boot')).glass, before)).toBeLessThan(1);
  });
}

test('layar tabung menempel di monitor, juga saat ukuran jendela berubah', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await openFrozen(page);
  await power(page).click();

  let now = 0;
  for (const [ms, width, height] of [
    [900, 1366, 650],
    [1000, 900, 800],
    [1500, 390, 844],
    [1900, 844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.clock.runFor(ms - now);
    now = ms;
    const { glass, tube } = await corners(page, 'boot');
    expect(apart(glass, tube), `${ms} ms, ${width}x${height}`).toBeLessThan(1);
  }
});

test('judul karya yang sangat panjang tidak menimpa "OK"', async ({ page }) => {
  const long = 'Karya Dengan Judul Yang Sangat Panjang Sekali '.repeat(2).slice(0, 90);
  let title = '';
  await page.route(/\/id\/$/, async (route) => {
    const response = await route.fetch();
    const html = (await response.text()).replace(/(?<=data-lines=")[^"]+/, (lines) =>
      lines.replace(/(?<=&quot;row&quot;:5,&quot;text&quot;:&quot;)[^&]+/, (first) => {
        title = first;
        return long;
      }),
    );
    await route.fulfill({ response, body: html });
  });
  await openFrozen(page);
  expect(title, 'judul karya pertama').not.toBe('');
  await power(page).click();
  await runTo(page, 0, 1100);

  expect(await written(page, { ...row(5), x: 8, width: 250 })).toBeGreaterThan(300);
  expect(await written(page, { ...row(5), x: 288, width: 6 }), 'jarak sebelum OK').toBe(0);
  expect(await written(page, { ...row(5), x: 294, width: 26 }), 'OK').toBeGreaterThan(20);
});

test('besar data di layar teks hanya tampil kalau browser memberi angkanya', async ({ page }) => {
  for (const [size, shown] of [
    [0, false],
    [300_000, true],
  ] as const) {
    await openFrozen(page);
    await page.evaluate((encodedBodySize) => {
      performance.getEntriesByType = () => [{ encodedBodySize } as PerformanceResourceTiming];
    }, size);
    await power(page).click();
    await runTo(page, 0, 1000);
    // Di sebelah kanannya ada kaki lambang.
    expect((await written(page, { ...row(3), width: 200 })) > 0, `${size} byte`).toBe(shown);
    expect(await written(page, row(0))).toBeGreaterThan(0);
  }
});

test('mematikan: kamera keluar dari layar, lalu meja komputernya siap lagi', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await openFrozen(page);
  await shutDown(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'shutdown');

  await page.clock.runFor(16);
  await expect(page.getByText('Mematikan...')).toBeInViewport({ ratio: 1 });
  const { width, height } = page.viewportSize()!;
  const [topLeft, , bottomRight] = (await corners(page, 'shutdown')).tube;
  expect(Math.max(...topLeft)).toBeLessThanOrEqual(0);
  expect(bottomRight[0]).toBeGreaterThanOrEqual(width);
  expect(bottomRight[1]).toBeGreaterThanOrEqual(height);

  await runTo(page, 16, 1700);
  const { glass, tube } = await corners(page, 'shutdown');
  expect(apart(glass, tube)).toBeLessThan(1);
  // Lebar kaca monitornya di foto 767 piksel, dan fotonya mengisi sekitar seperempat jendela dengannya.
  expect(tube[1][0] - tube[0][0]).toBeLessThan(width / 3);

  await runTo(page, 1700, 2150);
  // Tabungnya sudah padam, tanpa sisa tulisan di tengahnya.
  for (const part of ['.tube-main', '.tube-beam']) {
    await expect(page.locator(`[data-screen="shutdown"] ${part}`)).toHaveCSS('opacity', '0');
  }

  await page.clock.runFor(49);
  await expect(stage(page)).toHaveAttribute('data-stage', 'shutdown');
  await page.clock.runFor(2);
  await expect(stage(page)).toHaveAttribute('data-stage', 'power');
  await expect(power(page)).toBeInViewport({ ratio: 1 });
});

test('di HP tabungnya padam di monitornya, yang masih terlihat di meja', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => sessionStorage.setItem('desktop', '1'));
  await openFrozen(page);
  await shutDownPhone(page);
  await runTo(page, 0, 1500);
  await expect(page.locator('[data-screen="shutdown"] .tube-main')).toHaveCSS('opacity', '1');
  await runTo(page, 1500, 1700);
  const { glass, tube } = await corners(page, 'shutdown');
  expect(apart(glass, tube)).toBeLessThan(1);
  for (const [x, y] of tube) {
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(390);
    expect(y).toBeLessThan(844);
  }
  await runTo(page, 1700, 2150);
  await expect(page.locator('[data-screen="shutdown"] .tube-main')).toHaveCSS('opacity', '0');
});

test('di laptop yang diperbesar 400%, tabungnya padam sebelum monitornya keluar dari pandangan', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await page.addInitScript(() => sessionStorage.setItem('desktop', '1'));
  await openFrozen(page);
  await shutDownPhone(page);
  await runTo(page, 0, 900);
  await expect(page.locator('[data-screen="shutdown"] .tube-main')).toHaveCSS('opacity', '1');

  await runTo(page, 900, 1250);
  await expect(page.locator('[data-screen="shutdown"] .tube-main')).toHaveCSS('opacity', '0');
  await expect(page.locator('[data-screen="shutdown"] .tube-beam')).toHaveCSS('opacity', '1');
  const sides = (await corners(page, 'shutdown')).tube.map(([x]) => x);
  expect(Math.min(...sides)).toBeGreaterThan(0);
  expect(Math.max(...sides)).toBeLessThan(330);
});

test.describe('browser yang kemampuannya terbatas', () => {
  for (const [name, limit] of [
    [
      'seperti Safari',
      () => {
        Reflect.deleteProperty(window, 'requestIdleCallback');
        Reflect.deleteProperty(CanvasRenderingContext2D.prototype, 'filter');
        Reflect.deleteProperty(CanvasRenderingContext2D.prototype, 'roundRect');
      },
    ],
    [
      'tanpa WebGL2',
      () => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: [string, unknown?]) {
          return args[0] === 'webgl2' ? null : Reflect.apply(original, this, args);
        } as typeof original;
      },
    ],
    [
      'tanpa kanvas',
      () => {
        HTMLCanvasElement.prototype.getContext = () => null;
      },
    ],
  ] as const) {
    test(`${name}: menyala, desktop, mati, lalu menyala lagi`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(limit);
      await page.goto('id/', { waitUntil: 'networkidle' });
      await power(page).click();
      await expect(stage(page)).toHaveAttribute('data-stage', 'login');
      await signIn(page).click();
      await start(page).click();
      await shutDown(page).click();
      await expect(stage(page)).toHaveAttribute('data-stage', 'power');
      await power(page).click();
      await expect(stage(page)).toHaveAttribute('data-stage', 'boot');
      await skip(page).click();
      await expect(stage(page)).toHaveAttribute('data-stage', 'login');
      expect(errors).toEqual([]);
    });
  }
});

test('gambar lambang yang gagal dimuat tidak mengganggu', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(/\/start\./, (route) => route.abort());
  await page.goto('id/');
  await power(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'login');
  expect(errors).toEqual([]);
});
