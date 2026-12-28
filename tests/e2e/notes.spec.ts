import { expect, test, type Page } from '@playwright/test';

const WIDE = { width: 1907, height: 870 };
const LAPTOP = { width: 1366, height: 650 };
const SHORT = { width: 844, height: 390 };
const note = (page: Page, id: string) => page.locator(`[data-note="${id}"]`);
const works = (page: Page) => page.locator('[data-window="unggulan"]');

async function open(page: Page, lang = 'id'): Promise<void> {
  await page.addInitScript(() => {
    sessionStorage.setItem('desktop', '1');
    sessionStorage.setItem('balloon', '1');
  });
  await page.goto(`${lang}/`);
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
  await expect(note(page, 'salam')).toBeVisible();
}

const box = async (page: Page, id: string) => (await note(page, id).boundingBox())!;

test.use({ viewport: WIDE, contextOptions: { reducedMotion: 'reduce' } });

test('isinya dari profil, dan terlihat di sebelah jendela yang terbuka sendiri', async ({ page }) => {
  await open(page);
  await expect(note(page, 'salam')).toContainText('Geografi di Universitas Indonesia');
  await expect(note(page, 'rencana')).toContainText('Mencari magang');
  await expect(works(page)).toBeVisible();
  const frame = (await works(page).boundingBox())!;
  for (const id of ['salam', 'rencana']) {
    const { x, width } = await box(page, id);
    expect(x).toBeGreaterThanOrEqual(frame.x + frame.width);
    expect(x + width).toBeLessThanOrEqual((await page.locator('.sidebar').boundingBox())!.x);
  }
});

test.describe('sesudah login', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  for (const viewport of [WIDE, LAPTOP]) {
    test(`tidak menimpa bilah gadget yang masih meluncur masuk, ${viewport.width}x${viewport.height}`, async ({ page }) => {
      test.slow();
      await page.setViewportSize(viewport);
      await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
      await page.goto('id/');
      await page.locator('[data-event="sign-in"]').click();
      await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop', { timeout: 12_000 });
      await expect(note(page, 'salam')).toBeVisible();
      // Bilahnya sudah diam di tempatnya.
      await page.waitForTimeout(1200);
      const bar = (await page.locator('.sidebar').boundingBox())!;
      expect(bar.x + bar.width).toBeLessThanOrEqual(viewport.width + 1);
      for (const id of ['salam', 'rencana']) {
        const { x, width } = await box(page, id);
        expect(x + width).toBeLessThanOrEqual(bar.x);
      }
    });
  }
});

test('bisa diseret, dan letaknya diingat', async ({ page }) => {
  await open(page);
  const before = await box(page, 'rencana');
  await page.mouse.move(before.x + 60, before.y + 10);
  await page.mouse.down();
  await page.mouse.move(before.x - 80, before.y + 90, { steps: 5 });
  await page.mouse.up();
  const after = await box(page, 'rencana');
  expect(Math.round(after.x - before.x)).toBe(-140);
  expect(Math.round(after.y - before.y)).toBe(80);
  await page.evaluate(() => sessionStorage.setItem('desktop', '1'));
  await page.reload();
  await expect(note(page, 'rencana')).toBeVisible();
  expect(await box(page, 'rencana')).toEqual(after);
});

test('tidak bisa diseret keluar layar, dan bisa digeser dengan papan ketik', async ({ page }) => {
  await open(page);
  const { x, y } = await box(page, 'salam');
  await page.mouse.move(x + 60, y + 10);
  await page.mouse.down();
  await page.mouse.move(-400, -400, { steps: 4 });
  await page.mouse.up();
  const corner = () => note(page, 'salam').evaluate((element) => getComputedStyle(element).translate);
  expect(await corner()).toBe('0px');
  await note(page, 'salam').getByRole('button', { name: 'Geser catatan dengan tombol panah' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  expect(await box(page, 'salam')).toBeTruthy();
  expect(await corner()).toBe('16px 16px');
});

test('ditutup, tetap tertutup, lalu dimunculkan lagi dari menu Mulai', async ({ page }) => {
  await open(page);
  await note(page, 'salam').getByRole('button', { name: 'Tutup catatan' }).click();
  await expect(note(page, 'salam')).toBeHidden();
  await expect(note(page, 'rencana')).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem('desktop', '1'));
  await page.reload();
  await expect(note(page, 'rencana')).toBeVisible();
  await expect(note(page, 'salam')).toBeHidden();
  await page.getByRole('button', { name: 'Mulai', exact: true }).click();
  await page.locator('#start-menu').getByRole('button', { name: 'Catatan tempel' }).click();
  await expect(note(page, 'salam')).toBeVisible();
});

test('catatan yang diklik maju ke depan jendela, dan kembali ke belakang saat jendelanya dipakai', async ({ page }) => {
  await open(page);
  const { x, y } = await box(page, 'salam');
  await page.mouse.move(x + 60, y + 10);
  await page.mouse.down();
  await page.mouse.move(x - 500, y + 120, { steps: 4 });
  await page.mouse.up();
  const { x: left, y: top, width, height } = await box(page, 'salam');
  const at = () => page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('.note, .window')?.className ?? '', [left + width / 2, top + height / 2]);
  expect(await at()).toContain('note');
  await works(page).locator('.title-bar').click({ position: { x: 600, y: 12 } });
  expect(await at()).toContain('window');
});

test('"Tentang Saya" di catatannya membuka jendelanya', async ({ page }) => {
  await open(page);
  await note(page, 'salam').getByRole('button', { name: 'Tentang Saya' }).click();
  await expect(page.locator('[data-window="tentang"]')).toBeVisible();
});

test('di layar pendek yang penuh catatannya mengalah, dan tetap bisa dipanggil dari menu', async ({ page }) => {
  await page.setViewportSize(SHORT);
  await page.addInitScript(() => sessionStorage.setItem('desktop', '1'));
  await page.goto('id/');
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
  await expect(note(page, 'salam')).toBeHidden();
  await page.getByRole('button', { name: 'Mulai', exact: true }).click();
  await page.locator('#start-menu').getByRole('button', { name: 'Catatan tempel' }).click();
  await expect(note(page, 'salam')).toBeInViewport();
});

test('muat di layar laptop dalam semua bahasa, tanpa menutupi ikon', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  for (const lang of ['id', 'en', 'ja', 'zh', 'es', 'pt', 'hi']) {
    await open(page, lang);
    await page.evaluate(() => document.fonts.ready);
    const problems = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('.note:not([hidden])')].map((note) => note.getBoundingClientRect());
      const icons = [...document.querySelectorAll('.icons li:not([data-icon="sampah"])')].map((icon) => icon.getBoundingClientRect()).filter(({ width }) => width);
      const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const spilled = [...document.querySelectorAll('.note')].filter((note) => note.scrollWidth > note.clientWidth + 1);
      return [
        boxes.length > 1 && hit(boxes[0]!, boxes[1]!) && 'saling menumpuk',
        boxes.some((note) => icons.some((icon) => hit(note, icon))) && 'menutupi ikon',
        boxes.some(({ left, right }) => left < 0 || right > innerWidth) && 'keluar layar',
        spilled.length > 0 && 'tulisannya keluar',
      ].filter(Boolean);
    });
    expect(problems, lang).toEqual([]);
  }
});
