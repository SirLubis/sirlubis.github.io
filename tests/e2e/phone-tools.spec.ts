import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';

const win = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);
const TOOLS = ['musik', 'bumi', 'akuarium', 'lukis', 'tebak', 'latar', 'sampah'] as const;

test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 390, height: 844 }, hasTouch: true });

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

const boxOf = async (page: Page, id: string, selector: string) => (await win(page, id).locator(selector).first().boundingBox())!;
const back = (page: Page, id: string) => win(page, id).locator('[data-phone-back]');

test.describe('Pemutar Musik', () => {
  test('pemutarnya dulu, daftar lagunya di halaman kedua, dan kembali pulang lewat pemutarnya', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'musik');
    const musik = win(page, 'musik');
    expect((await boxOf(page, 'musik', '.player-stage')).height).toBeGreaterThan(844 * 0.45);
    expect((await boxOf(page, 'musik', '.player-play')).width).toBeGreaterThanOrEqual(72);
    await expect(musik.locator('.player-list')).toBeHidden();

    await musik.getByRole('button', { name: 'Daftar lagu' }).tap();
    await expect(musik.locator('.player-list')).toBeVisible();
    await expect(musik.getByRole('searchbox')).toBeVisible();
    await expect(musik.locator('.player-stage')).toBeHidden();
    await expect(back(page, 'musik')).toHaveText('Musik');

    await back(page, 'musik').tap();
    await expect(musik.locator('.player-stage')).toBeVisible();
    await expect(back(page, 'musik')).toHaveText('Beranda');
    await back(page, 'musik').tap();
    await expect(musik).toBeHidden();
  });

  test('tombol kembali milik HP juga lewat pemutarnya, dan lagu yang dipilih langsung dibawa ke sana', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'musik');
    const musik = win(page, 'musik');
    await musik.getByRole('button', { name: 'Daftar lagu' }).tap();
    await expect(musik.locator('.player-list')).toBeVisible();
    await page.goBack();
    await expect(musik.locator('.player-stage')).toBeVisible();

    await musik.getByRole('button', { name: 'Daftar lagu' }).tap();
    await musik.locator('[data-music-track="2"]').tap();
    await expect(musik.locator('.player-stage')).toBeVisible();
    await expect(musik.locator('[data-music-title]').first()).toHaveText((await musik.locator('[data-music-track="2"] strong').textContent())!);
    await expect(back(page, 'musik')).toHaveText('Beranda');
  });

  test('papan beatnya selebar layar, kotaknya cukup untuk jari, dan panahnya mengikuti arahnya', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'musik');
    const musik = win(page, 'musik');
    await musik.locator('[data-beat-open]').tap();
    const cells = musik.locator('.beat-board button');
    await expect(cells).toHaveCount(128);
    const box = (await cells.first().boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(36);
    expect(box.height).toBeGreaterThanOrEqual(24);
    await cells.first().focus();
    await page.keyboard.press('ArrowDown');
    await expect(cells.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(cells.nth(17)).toBeFocused();
    await back(page, 'musik').tap();
    await expect(musik.locator('.player-stage')).toBeVisible();
    await expect(musik.locator('.beat-board')).toBeHidden();
  });

  test('diputar sampai selebar laptop, daftarnya kembali di sebelah panggungnya', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'musik');
    await win(page, 'musik').getByRole('button', { name: 'Daftar lagu' }).tap();
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect(win(page, 'musik').locator('.player-stage')).toBeVisible();
    await expect(win(page, 'musik').locator('.player-list')).toBeVisible();
    await expect(win(page, 'musik').locator('[data-music-back]')).toBeHidden();
    await expect(win(page, 'musik').locator('[data-music-songs]')).toBeHidden();
  });
});

test.describe('Jelajah Bumi', () => {
  test('langitnya sampai ke tepi dan alatnya di bawah', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'bumi');
    const fly = win(page, 'bumi').locator('[data-earth-fly]');
    await expect(fly).toBeVisible({ timeout: 20_000 });
    const sky = await boxOf(page, 'bumi', '.earth-sky');
    expect(sky.width).toBe(390);
    expect(sky.height).toBeGreaterThan(844 * 0.8);
    const bar = await boxOf(page, 'bumi', '.commands');
    expect(bar.y).toBeGreaterThanOrEqual(sky.y + sky.height - 1);
    expect(bar.y + bar.height).toBeCloseTo(844, 0);
    await expect(win(page, 'bumi').locator('.commands button:visible')).toHaveCount(7);
  });

  test('daftar tempatnya satu halaman: kembali menutupnya, memilih membawanya ke sana', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'bumi');
    const bumi = win(page, 'bumi');
    await expect(bumi.locator('[data-earth-fly]')).toBeVisible({ timeout: 20_000 });
    const fuji = bumi.locator('.earth-places').getByRole('button', { name: 'Gunung Fuji' });
    await expect(fuji).toBeHidden();
    await bumi.getByRole('button', { name: 'Tempat', exact: true }).tap();
    await expect(fuji).toBeVisible();
    await expect(bumi.locator('.earth-credit')).toBeVisible();
    await page.goBack();
    await expect(fuji).toBeHidden();
    await expect(bumi).toBeVisible();

    await bumi.getByRole('button', { name: 'Tempat', exact: true }).tap();
    await fuji.tap();
    await expect(fuji).toBeHidden();
    await expect(bumi.locator('[data-earth-name]')).toHaveText('Gunung Fuji');

    await bumi.getByRole('button', { name: 'Tempat', exact: true }).tap();
    await bumi.locator('[data-earth-place="1"]').tap();
    await expect(bumi.locator('.earth-card a:visible')).toHaveCount(1);
  });
});

test('Akuarium: airnya setinggi isi jendelanya, dan ketukan di sebelah alatnya sampai ke air', async ({ page }) => {
  await goToDesktop(page);
  await open(page, 'akuarium');
  const [glass, content] = [await boxOf(page, 'akuarium', '.tank-glass'), await boxOf(page, 'akuarium', '[data-window-content]')];
  expect(glass.height).toBeGreaterThanOrEqual(content.height - 1);
  const tool = await boxOf(page, 'akuarium', '.tank-tools');
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.tagName, [tool.x - 60, tool.y + 20]);
  expect(hit).toBe('CANVAS');
});

test('Lukis: kertasnya dari tepi ke tepi, dan menggores tidak menggulir apa pun', async ({ page }) => {
  await goToDesktop(page);
  await open(page, 'lukis');
  // Skrip lukisnya dimuat saat jendelanya dibuka, dan ia yang mengukur kertasnya.
  await expect.poll(async () => (await boxOf(page, 'lukis', '[data-paint-paper]')).width).toBeGreaterThanOrEqual(389);
  const paper = await boxOf(page, 'lukis', '[data-paint-paper]');
  expect(paper.height).toBeGreaterThan(844 * 0.55);
  await expect(win(page, 'lukis').locator('[data-paint-tool]:visible')).toHaveCount(10);
  expect(await win(page, 'lukis').locator('[data-paint-paper]').evaluate((one) => getComputedStyle(one).touchAction)).toBe('none');
});

test('Tebak Letak: permainan baru di kepalanya, dan kembali lewat menunya', async ({ page }) => {
  await goToDesktop(page);
  await open(page, 'tebak');
  const tebak = win(page, 'tebak');
  await expect(tebak.locator('[data-guess-new]')).toBeHidden();
  await tebak.locator('[data-guess-mode="kota"]').tap();
  const [button, title] = [await boxOf(page, 'tebak', '[data-guess-new]'), await boxOf(page, 'tebak', '.title-bar')];
  expect(button.y + button.height).toBeLessThanOrEqual(title.y + title.height);
  await expect(tebak.locator('[data-guess-leave]')).toBeHidden();
  await back(page, 'tebak').tap();
  await expect(tebak.locator('[data-guess-menu]')).toBeVisible();
  await back(page, 'tebak').tap();
  await expect(tebak).toBeHidden();
});

test('Ganti Latar: gambarnya setegak layar HP, dua sebaris', async ({ page }) => {
  await goToDesktop(page);
  await open(page, 'latar');
  const boxes = await win(page, 'latar').locator('.wallpapers img').evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ width, height, top }) => ({ width, height, top })));
  for (const { width, height } of boxes) expect(height / width).toBeGreaterThan(1.5);
  expect(boxes[0]!.top).toBe(boxes[1]!.top);
  expect(boxes[2]!.top).toBeGreaterThan(boxes[1]!.top);
  await win(page, 'latar').locator('[data-wallpaper="senja"]').tap();
  await expect(win(page, 'latar').locator('[data-wallpaper="senja"]')).toHaveAttribute('aria-pressed', 'true');
});

test('Tempat Sampah: tombol kosongkannya di bawah, selebar layar', async ({ page }) => {
  await goToDesktop(page);
  await open(page, 'sampah');
  const button = win(page, 'sampah').locator('[data-trash-empty]');
  const box = (await button.boundingBox())!;
  expect(box.width).toBeGreaterThan(330);
  expect(box.y).toBeGreaterThan(700);
  await button.tap();
  await expect(win(page, 'sampah').locator('[data-trash-done]')).toBeVisible();
  await expect(button).toBeHidden();
});

for (const size of [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
  { width: 667, height: 375 },
]) {
  test(`semua tombol game dan alat utuh di layar, dalam tujuh bahasa, di ${size.width}x${size.height}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(size);
    for (const lang of LOCALES) {
      await goToDesktop(page, lang);
      for (const id of TOOLS) {
        await open(page, id);
        const bad = await win(page, id).evaluate((frame) => {
          const found: string[] = [];
          for (const one of frame.querySelectorAll<HTMLElement>('.title-bar button, .commands button, .player-bar button, .paint-bar button, .tank-tools button, .tank-views button, .earth-list, .earth-zoom button, .earth-time button')) {
            if (!one.checkVisibility({ visibilityProperty: true }) || !one.getClientRects().length) continue;
            const { left, right, top, bottom, width, height } = one.getBoundingClientRect();
            const name = one.textContent!.trim() || one.getAttribute('aria-label') || one.className;
            if (left < -0.5 || right > innerWidth + 0.5 || top < -0.5 || bottom > innerHeight + 0.5) found.push(`keluar: ${name}`);
            if (width < 24 || height < 24) found.push(`kecil: ${name} ${Math.round(width)}x${Math.round(height)}`);
            if (one.scrollWidth > one.clientWidth + 1 || one.scrollHeight > one.clientHeight + 2) found.push(`terpotong: ${name}`);
          }
          return found;
        });
        expect.soft(bad, `${lang} ${id}`).toEqual([]);
        await back(page, id).evaluate((one: HTMLElement) => one.click());
        await expect(win(page, id)).toBeHidden();
      }
    }
  });
}

for (const [width, height, deviceScaleFactor] of [
  [430, 932, 2],
  [360, 620, 1.5],
] as const) {
  test(`Pemutar Musik: gambarnya tidak membuat proses gambar browser mogok di ${width}x${height}`, async ({ browser }) => {
    // Kalau mogok, semua WebGL di halaman itu hilang dan Jelajah Bumi tidak pernah siap.
    const system = await browser.newBrowserCDPSession();
    const painter = async () => (await system.send('SystemInfo.getProcessInfo')).processInfo.find(({ type }) => type === 'GPU')?.id;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await goToDesktop(page);
    const before = await painter();
    await open(page, 'musik');
    await page.waitForTimeout(700);
    await win(page, 'musik').locator('[data-music-songs]').tap();
    await page.waitForTimeout(500);
    await page.screenshot();
    expect(await painter()).toBe(before);
    await context.close();
  });
}
