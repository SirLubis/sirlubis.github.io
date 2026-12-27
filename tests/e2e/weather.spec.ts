import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';
import { roomReady } from './room';

const screen = (page: Page) => page.locator('[data-screen="power"]');
const thermometer = (page: Page) => screen(page).locator('.thermometer');
const tip = (page: Page) => screen(page).locator('.weather-tip');
const credit = (page: Page) => screen(page).locator('.weather-credit');

/** Menjawab sebagai Open-Meteo. Isinya alamat yang diminta. */
async function weather(page: Page, code: number, temperature: number): Promise<URL[]> {
  const asked: URL[] = [];
  await page.route('https://api.open-meteo.com/**', (route) => {
    asked.push(new URL(route.request().url()));
    const current = { temperature_2m: temperature, weather_code: code, wind_speed_10m: 9, is_day: 1 };
    return route.fulfill({ json: { current }, headers: { 'access-control-allow-origin': '*' } });
  });
  return asked;
}

/** Warna rata-rata daerah foto `x, y, lebar, tinggi` di layar, 0 sampai 255. */
async function colorOf(page: Page, [x, y, width, height]: readonly [number, number, number, number]) {
  const room = (await page.locator('.room').boundingBox())!;
  const scale = room.width / 4240;
  const clip = { x: room.x + x * scale, y: room.y + y * scale, width: width * scale, height: height * scale };
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const context = new OffscreenCanvas(1, 1).getContext('2d')!;
    context.drawImage(image, 0, 0, 1, 1);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return { red, green, blue, light: (red + green + blue) / 3 };
  }, png);
}
const SKY = [2500, 60, 200, 60] as const;
const TREES = [1850, 400, 200, 60] as const;
const WALL = [1020, 300, 100, 200] as const;

test.use({ timezoneId: 'Asia/Jakarta', viewport: { width: 1440, height: 810 } });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-25T12:00:10+07:00'));
});

test('cuaca kota di zona waktunya tampil tanpa meminta lokasi', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = () => void (document.documentElement.dataset.located = '1');
  });
  const asked = await weather(page, 63, 24);
  await page.goto('id/');
  await roomReady(page);
  await expect(thermometer(page)).toHaveAccessibleName('Suhu dan cuaca di luar: Hujan, 24°C');
  expect(asked.map(({ searchParams }) => [searchParams.get('latitude'), searchParams.get('longitude')])).toEqual([['-6.2', '106.8']]);
  await expect(credit(page).getByRole('link', { name: 'Open-Meteo.com' })).toBeVisible();

  await thermometer(page).click();
  await expect(tip(page)).toContainText('Hujan, 24°C');
  await expect(tip(page)).toContainText('Perkiraan untuk Jakarta, dari zona waktu perangkat ini.');
  await expect(page.locator('html')).not.toHaveAttribute('data-located');
  await page.keyboard.press('Escape');
  await expect(tip(page)).toBeHidden();
  await expect(thermometer(page)).toBeFocused();
});

test('hujan: langitnya kelabu, dan ruangannya lebih gelap dengan lampu meja menyala', async ({ page }) => {
  await page.goto('id/');
  await roomReady(page);
  const clear = [await colorOf(page, SKY), await colorOf(page, WALL)];
  expect(clear[0].blue - clear[0].red).toBeGreaterThan(60);

  await weather(page, 65, 22);
  await page.reload();
  await roomReady(page);
  await expect(screen(page).getByRole('button', { name: 'Lampu meja' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await colorOf(page, WALL)).light).toBeLessThan(clear[1].light - 30);
  const sky = await colorOf(page, SKY);
  expect(sky.blue - sky.red).toBeLessThan(40);
});

test('salju memutihkan pohonnya', async ({ page }) => {
  await weather(page, 73, -4);
  await page.goto('id/');
  await roomReady(page);
  await expect
    .poll(async () => {
      const { red, green, blue } = await colorOf(page, TREES);
      return Math.max(red, green, blue) - Math.min(red, green, blue);
    })
    .toBeLessThan(25);
});

test('jawabannya dipakai lagi selama 15 menit', async ({ page }) => {
  const asked = await weather(page, 3, 27);
  await page.goto('id/');
  await roomReady(page);
  await expect(thermometer(page)).toHaveAccessibleName(/Mendung, 27°C$/);
  await page.reload();
  await roomReady(page);
  await expect(thermometer(page)).toHaveAccessibleName(/Mendung, 27°C$/);
  expect(asked).toHaveLength(1);

  await page.clock.setFixedTime(new Date('2026-12-25T12:16:10+07:00'));
  await page.reload();
  await roomReady(page);
  expect(asked).toHaveLength(2);
});

test('lokasi tepat dipakai setelah diminta, dan dibulatkan', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -7.0312, longitude: 110.4581 });
  const asked = await weather(page, 1, 28);
  await page.goto('id/');
  await roomReady(page);
  await thermometer(page).click();
  await tip(page).getByRole('button', { name: 'Pakai lokasi saya' }).click();
  await expect(tip(page)).toContainText('Di sekitar lokasi perangkat ini.');
  expect(asked).toHaveLength(2);
  expect([...asked[1].searchParams.values()].slice(0, 2)).toEqual(['-7', '110.5']);
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }))).not.toMatch(/7\.03|110\.45/);
});

test('izin lokasi ditolak: tetap memakai cuaca kotanya', async ({ page }) => {
  await weather(page, 2, 29);
  await page.goto('id/');
  await roomReady(page);
  await thermometer(page).click();
  await tip(page).getByRole('button', { name: 'Pakai lokasi saya' }).click();
  await expect(tip(page)).toContainText('Browser tidak memberi izin lokasi');
  await expect(tip(page)).toContainText('Berawan, 29°C');
});

test('tanpa jaringan: langitnya cerah seperti biasa, tanpa suhu dan tanpa kredit', async ({ page }) => {
  await page.goto('id/');
  await roomReady(page);
  await thermometer(page).click();
  await expect(tip(page)).toContainText('Cuacanya belum bisa dimuat.');
  await expect(thermometer(page)).toHaveAccessibleName('Suhu dan cuaca di luar');
  await expect(credit(page)).toBeHidden();
  const sky = await colorOf(page, SKY);
  expect(sky.blue - sky.red).toBeGreaterThan(60);
});

test('jawaban yang aneh diabaikan', async ({ page }) => {
  await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: { current: { weather_code: 'x' } } }));
  await page.goto('id/');
  await roomReady(page);
  await expect(credit(page)).toBeHidden();
  await expect(thermometer(page)).toHaveAccessibleName('Suhu dan cuaca di luar');
});

test('cuaca lain bisa dicoba dengan keyboard, lalu kembali ke yang sebenarnya', async ({ page }) => {
  await weather(page, 63, 24);
  await page.goto('id/');
  await roomReady(page);
  await thermometer(page).press('Enter');
  const next = tip(page).getByRole('button', { name: 'Coba cuaca lain' });
  const seen = new Set<string>();
  for (let i = 0; i < 6; i++) {
    await next.press('Enter');
    seen.add((await tip(page).locator('.weather-now').textContent())!);
    await expect(tip(page)).toContainText('Hanya contoh, bukan cuaca sebenarnya.');
  }
  expect([...seen]).toEqual(['Badai petir, 24°C', 'Salju, -3°C', 'Hujan deras, 22°C', 'Terik, 35°C', 'Berkabut, 14°C', 'Mendung, 25°C']);
  await tip(page).getByRole('button', { name: 'Cuaca sebenarnya' }).press('Enter');
  await expect(tip(page)).toContainText('Hujan, 24°C');
  await expect(next).toBeFocused();
});

test.describe('gerakan dikurangi', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('hujannya diam', async ({ page }) => {
    await weather(page, 95, 24);
    await page.goto('id/');
    await roomReady(page);
    const first = await screen(page).screenshot();
    await page.waitForTimeout(700);
    expect((await screen(page).screenshot()).equals(first)).toBe(true);
  });

  for (const [width, height] of [
    [1366, 650],
    [1920, 700],
    [1024, 768],
    [960, 870],
    [768, 1024],
    [636, 674],
    [390, 664],
    [320, 568],
    [844, 390],
    [667, 375],
  ]) {
    test(`balon cuacanya muat di ${width}x${height}, semua bahasa`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await weather(page, 65, 24);
      const problems: string[] = [];
      for (const lang of LOCALES) {
        await page.goto(`${lang}/`);
        await expect(credit(page)).toBeVisible();
        await thermometer(page).click();
        await tip(page).locator('[data-weather-sample]').click();
        const outside = await tip(page).evaluate((panel) =>
          [panel, ...panel.querySelectorAll<HTMLElement>('p, a, button:not([hidden])')].flatMap((element) => {
            const { left, right, top, bottom } = element.getBoundingClientRect();
            const inside = left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight;
            return inside && (element === panel || element.scrollWidth <= element.clientWidth + 1 || !element.clientWidth) ? [] : [element.className || element.textContent];
          }),
        );
        if (outside.length) problems.push(`${lang}: ${outside.join(', ')}`);
      }
      expect(problems).toEqual([]);
    });
  }
});
