import { expect, test, type Page } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const stage = (page: Page) => page.locator('body');
/** Nama persis, kecuali akun di login: di belakang "Masuk" ada nama pemiliknya. */
const button = (page: Page, name: string) =>
  page.getByRole('button', name === 'Masuk' ? { name: /^Masuk/ } : { name, exact: true });

/** Menghitung nada yang dibuat halaman. */
async function countNotes(page: Page) {
  await page.addInitScript(() => {
    const counter = window as unknown as { notes: number };
    counter.notes = 0;
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      counter.notes += 1;
      return original.call(this);
    };
  });
  return () => page.evaluate(() => (window as unknown as { notes: number }).notes);
}

test('menyala, masuk, klik, dan mati masing-masing berbunyi', async ({ page }) => {
  const notes = await countNotes(page);
  await page.goto('id/');
  let before = await notes();
  expect(before).toBe(0);

  const expectSound = async (name: string) => {
    await button(page, name).first().click();
    await expect.poll(notes, { message: name }).toBeGreaterThan(before);
    before = await notes();
  };
  await expectSound('Nyalakan');
  await expectSound('Masuk');
  await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
  await expectSound('Mulai');
  await expectSound('Matikan');
});

test('layarnya digambar dulu, baru perangkat suara disiapkan', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { frames: number; framesBefore?: number };
    seen.frames = 0;
    const count = () => {
      seen.frames += 1;
      requestAnimationFrame(count);
    };
    document.addEventListener('click', () => requestAnimationFrame(count), { capture: true, once: true });
    const Original = AudioContext;
    window.AudioContext = class extends Original {
      constructor() {
        super();
        seen.framesBefore = seen.frames;
      }
    };
  });
  await page.goto('id/');
  await button(page, 'Nyalakan').click();
  const framesBefore = () => page.evaluate(() => (window as unknown as { framesBefore?: number }).framesBefore);
  await expect.poll(framesBefore).toBeDefined();
  expect(await framesBefore()).toBeGreaterThan(0);
});

test('tombol bisu berlaku di login, taskbar, dan kunjungan berikutnya', async ({ page }) => {
  const notes = await countNotes(page);
  await page.goto('id/');
  await button(page, 'Nyalakan').click();
  await button(page, 'Matikan suara').click();
  const muted = await notes();
  await expect(button(page, 'Nyalakan suara')).toBeVisible();

  await button(page, 'Masuk').click();
  // Di bilah tugas, tombol bisunya ada di panel volume.
  await expect(page.locator('#volume-button')).toHaveAttribute('data-muted', '');
  await page.locator('#volume-button').click();
  await expect(page.locator('#volume-panel').getByRole('button', { name: 'Nyalakan suara' })).toBeVisible();
  expect(await notes()).toBe(muted);

  await page.reload();
  await expect(button(page, 'Nyalakan suara')).toBeVisible();
  await button(page, 'Nyalakan suara').click();
  await expect(button(page, 'Matikan suara')).toBeVisible();
  await expect.poll(notes).toBeGreaterThan(0);
});

test('website tetap jalan tanpa Web Audio', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'AudioContext');
  });
  await page.goto('id/');
  await button(page, 'Nyalakan').click();
  await button(page, 'Matikan suara').click();
  await button(page, 'Masuk').click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
  expect(errors).toEqual([]);
});

test('tombol kembali di halaman karya berbunyi, kecuali saat suaranya dimatikan', async ({ page }) => {
  await page.addInitScript(() => {
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      if (location.pathname.includes('/proyek/')) sessionStorage.setItem('rang', '1');
      return original.call(this);
    };
  });
  const back = async () => {
    await page.goto('id/proyek/mal-slawi/');
    await page.evaluate(() => sessionStorage.removeItem('rang'));
    await page.locator('.back-link').first().click();
    await expect(page).toHaveURL(/\/id\/(#.*)?$/);
    return page.evaluate(() => sessionStorage.getItem('rang'));
  };
  expect(await back()).toBe('1');
  await page.evaluate(() => sessionStorage.setItem('booted', '1'));
  await page.goto('id/');
  await button(page, 'Matikan suara').first().click();
  expect(await back()).toBeNull();
});
