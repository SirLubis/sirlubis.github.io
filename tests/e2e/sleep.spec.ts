import { expect, test, type Page } from '@playwright/test';

const stage = (page: Page) => page.locator('body');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const win = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);
const WAKE = 'Tekan apa saja untuk membangunkan';

async function goToLogin(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto('id/');
}

async function goToDesktop(page: Page): Promise<void> {
  await goToLogin(page);
  await page.getByRole('button', { name: /^Masuk/ }).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
}

async function choose(page: Page, name: string): Promise<void> {
  await button(page, 'Mulai').click();
  await button(page, name).click();
}

/** Sampai kameranya kembali ke meja. */
async function asleep(page: Page): Promise<void> {
  await expect(stage(page)).toHaveAttribute('data-stage', 'sleep');
  await expect(button(page, WAKE)).toBeFocused();
  await page.waitForTimeout(900);
}

for (const from of ['login', 'desktop'] as const) {
  test(`dimulai ulang dari ${from}: tetap di dalam layar sampai login lagi`, async ({ page }) => {
    if (from === 'login') {
      await goToLogin(page);
      await button(page, 'Mulai Ulang').click();
    } else {
      await goToDesktop(page);
      await choose(page, 'Mulai Ulang');
    }
    await expect(stage(page)).toHaveAttribute('data-stage', 'restart');
    await expect(page.getByText('Memulai ulang...')).toBeVisible();
    await expect(page.locator('.power')).toBeHidden();
    await expect(stage(page)).toHaveAttribute('data-stage', 'boot');
    await expect(page.locator('.power')).toBeHidden();
    // Layar tabungnya langsung memenuhi jendela, dan layar teksnya tetap berjalan.
    expect(await page.locator('.boot .tube').evaluate((tube) => tube.getAttribute('style') ?? '')).not.toContain('transform');
    await expect
      .poll(() =>
        page.locator('.boot .tube-text').evaluate((text: HTMLCanvasElement) => text.getContext('2d')!.getImageData(0, 0, text.width, text.height).data.some(Boolean)),
      )
      .toBe(true);
    await expect(stage(page)).toHaveAttribute('data-stage', 'login');
  });

  test(`tidur dari ${from}, lalu bangun di layar yang sama`, async ({ page }) => {
    if (from === 'login') {
      await goToLogin(page);
      await button(page, 'Tidur').click();
    } else {
      await goToDesktop(page);
      await choose(page, 'Tidur');
    }
    await asleep(page);
    await expect(page.locator('.power')).toBeVisible();
    await page.mouse.click(300, 300);
    await expect(stage(page)).toHaveAttribute('data-stage', 'waking');
    await expect(stage(page)).toHaveAttribute('data-stage', from);
  });
}

test('setelah bangun, jendela dan isinya masih seperti ditinggalkan', async ({ page }) => {
  await goToDesktop(page);
  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
  await page.locator('.icons [data-open="kontak"]').click();
  await expect(win(page, 'kontak')).toBeVisible();
  const before = await win(page, 'kontak').evaluate((frame) => frame.getAttribute('style'));
  await choose(page, 'Tidur');
  await asleep(page);
  await page.keyboard.press('a');
  await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
  await expect(win(page, 'kontak')).toBeVisible();
  await expect(win(page, 'unggulan')).toBeHidden();
  expect(await win(page, 'kontak').evaluate((frame) => frame.getAttribute('style'))).toBe(before);
  // Jendelanya masih bisa dipakai dan ditutup.
  await page.locator('[data-window="kontak"] [data-window-action="close"]').click();
  await expect(win(page, 'kontak')).toBeHidden();
});

test('jendela yang sedang dikecilkan tetap kecil setelah bangun', async ({ page }) => {
  await goToDesktop(page);
  await page.locator('[data-window="unggulan"] [data-window-action="minimize"]').click();
  await expect(win(page, 'unggulan')).toBeHidden();
  await choose(page, 'Tidur');
  await asleep(page);
  await page.keyboard.press('Enter');
  await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
  await expect(win(page, 'unggulan')).toBeHidden();
});

test('lagunya berhenti selama tidur, dan tersambung lagi setelah bangun', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { songs: Set<HTMLMediaElement> };
    seen.songs = new Set();
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      seen.songs.add(this);
      return play.call(this);
    };
  });
  const playing = () =>
    page.evaluate(() => [...(window as unknown as { songs: Set<HTMLMediaElement> }).songs].some((song) => !song.paused));
  await goToDesktop(page);
  await page.locator('.icons [data-open="musik"]').click();
  await page.locator('[data-window="musik"] [data-music="toggle"]').first().click();
  await expect.poll(playing).toBe(true);
  await choose(page, 'Tidur');
  await asleep(page);
  expect(await playing()).toBe(false);
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
  await expect.poll(playing).toBe(true);
});

test('tangkapan layar dan tombol pengubah tidak membangunkannya', async ({ page }) => {
  await goToDesktop(page);
  await choose(page, 'Tidur');
  await asleep(page);
  for (const key of ['PrintScreen', 'Shift', 'Control+c', 'Meta']) await page.keyboard.press(key);
  await expect(stage(page)).toHaveAttribute('data-stage', 'sleep');
});

test('klik ganda di tombol Tidur tidak langsung membangunkannya', async ({ page }) => {
  await goToLogin(page);
  await button(page, 'Tidur').dblclick();
  await page.waitForTimeout(500);
  await expect(stage(page)).toHaveAttribute('data-stage', 'sleep');
});

test.describe('tanpa animasi', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('mejanya langsung tampil dengan petunjuknya, dan bangunnya langsung', async ({ page }) => {
    await goToDesktop(page);
    await choose(page, 'Tidur');
    await expect(stage(page)).toHaveAttribute('data-stage', 'sleep');
    await expect(page.locator('.power')).toBeVisible();
    await expect(page.locator('.room-hint')).toHaveText(WAKE);
    await page.waitForTimeout(800);
    await page.keyboard.press('Enter');
    await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
  });
});
