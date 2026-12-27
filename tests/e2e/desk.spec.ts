import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { roomReady } from './room';

test.use({ viewport: { width: 1440, height: 810 }, contextOptions: { reducedMotion: 'no-preference' } });

const stage = (page: Page) => page.locator('body');
const hint = (page: Page) => page.locator('[data-screen="power"] .room-hint');
const button = (page: Page, name: string | RegExp) => page.locator('[data-screen="power"]').getByRole('button', { name });

/** Mouse di mejanya, dan gambar yang sedang diputar monitornya. */
const mouse = (page: Page) => button(page, 'Klik mouse ini untuk ganti screensaver');
const savers = (page: Page) => page.locator('.room-plane .saver');
const picture = (page: Page) => page.locator('.room-plane').screenshot();

async function goToDesk(page: Page, hour = 12): Promise<void> {
  await page.clock.setFixedTime(new Date(2026, 11, 25, hour));
  await page.goto('id/');
  await roomReady(page);
}

test('gordennya ditutup lalu dibuka lagi, dan pemandangannya ikut tertutup', async ({ page }) => {
  await goToDesk(page);
  const pull = button(page, /gordennya$/);
  await expect(pull).toHaveAccessibleName('Tutup gordennya');
  const box = (await pull.boundingBox())!;
  const view = () => page.screenshot({ clip: { x: box.x + box.width * 0.4, y: box.y + 20, width: 40, height: 40 } });
  const open = await view();
  // Bagian kanannya tertutup monitor.
  await pull.click({ position: { x: box.width * 0.3, y: 30 } });
  await expect(pull).toHaveAccessibleName('Buka gordennya');
  // Kainnya sampai di ujung dan berhenti berayun.
  await expect.poll(async () => (await view()).equals(open), { timeout: 8000 }).toBe(false);
  await pull.click({ position: { x: box.width * 0.3, y: 30 } });
  await expect(pull).toHaveAccessibleName('Tutup gordennya');
});

test('mouse di meja diam, dan tiap kliknya memutar screensaver yang lain sampai kembali ke tulisannya', async ({ page }) => {
  await goToDesk(page);
  await expect(savers(page)).toHaveCount(0);
  // Menggerakkan mouse saja tidak mengubah apa pun di monitornya.
  await page.mouse.move(900, 400);
  await page.mouse.move(700, 300);
  await expect(savers(page)).toHaveCount(0);

  const seen: Buffer[] = [];
  for (let i = 0; i < 3; i++) {
    await mouse(page).click();
    // Yang lama sudah pergi, dan yang baru sudah tampil penuh.
    await expect(savers(page)).toHaveCount(1);
    await page.waitForTimeout(900);
    await expect(savers(page)).toHaveCount(1);
    const [first, second] = [await picture(page), (await page.waitForTimeout(300), await picture(page))];
    expect(first.equals(second), `screensaver ${i + 1} bergerak`).toBe(false);
    for (const other of seen) expect(first.equals(other)).toBe(false);
    seen.push(first);
  }
  await mouse(page).click();
  await expect(savers(page)).toHaveCount(0);
  await expect(page.locator('.room')).not.toHaveClass(/has-saver/);
});

test('mengetik dan menyalakan komputernya menghentikan screensaver', async ({ page }) => {
  await goToDesk(page);
  await mouse(page).focus();
  await page.keyboard.press('Enter');
  await expect(savers(page)).toHaveCount(1);
  await page.keyboard.type('hai');
  await expect(savers(page)).toHaveCount(0);
  await expect(hint(page)).toContainText('hai');

  await mouse(page).click();
  await expect(savers(page)).toHaveCount(1);
  await button(page, 'Nyalakan').click({ position: { x: 60, y: 200 } });
  await expect(stage(page)).not.toHaveAttribute('data-stage', 'power');
  await expect(savers(page)).toHaveCount(0);
});

test('klik yang cepat tidak meninggalkan dua screensaver', async ({ page }) => {
  await goToDesk(page);
  await mouse(page).evaluate((one: HTMLElement) => {
    one.click();
    one.click();
    one.click();
  });
  await page.waitForTimeout(2500);
  await expect(savers(page)).toHaveCount(1);
});

test('yang diketik muncul di monitornya, dan Enter menyalakan komputernya', async ({ page }) => {
  await goToDesk(page);
  await page.keyboard.type('halo');
  await expect(hint(page)).toContainText('halo');
  await page.keyboard.press('Backspace');
  await expect(hint(page)).not.toContainText('halo');
  await expect(hint(page)).toContainText('hal');
  await page.keyboard.press('Enter');
  await expect(stage(page)).not.toHaveAttribute('data-stage', 'power');
});

test('tombol kecil di monitornya menggoyang layarnya sebentar saja', async ({ page }) => {
  await goToDesk(page);
  const stretch = () => page.locator('.room').evaluate((room: HTMLElement) => Number(room.style.getPropertyValue('--stretch') || 1));
  await button(page, 'Hilangkan belang di layarnya').click();
  await expect.poll(async () => Math.abs((await stretch()) - 1)).toBeGreaterThan(0.002);
  await expect.poll(stretch, { timeout: 6000 }).toBeCloseTo(1, 3);
});

test.describe('gerakan dikurangi', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('gorden, keyboard, dan tombol monitornya tetap bisa dipakai', async ({ page }) => {
    await goToDesk(page, 21);
    const pull = button(page, /gordennya$/);
    await pull.focus();
    await page.keyboard.press('Enter');
    await expect(pull).toHaveAccessibleName('Buka gordennya');
    await button(page, 'Hilangkan belang di layarnya').click();
    expect(await page.locator('.room').evaluate((room: HTMLElement) => Number(room.style.getPropertyValue('--stretch') || 1))).toBe(1);
  });

  test('screensaver-nya menjadi gambar diam', async ({ page }) => {
    await goToDesk(page);
    await mouse(page).click();
    await expect(savers(page)).toHaveCount(1);
    await page.waitForTimeout(600);
    const pixels = async () => sharp(await savers(page).screenshot()).removeAlpha().raw().toBuffer();
    const first = await pixels();
    await page.mouse.move(300, 200);
    await page.waitForTimeout(400);
    const second = await pixels();
    // Browser bisa membulatkan warnanya satu tingkat lain. Gambar yang bergerak bedanya puluhan tingkat.
    expect(first.reduce((most, value, i) => Math.max(most, Math.abs(value - second[i])), 0)).toBeLessThanOrEqual(2);
  });
});

test.describe('ikan yang tinggal di sampul CD', () => {
  const fish = (page: Page) => page.locator('.stray');

  test('muncul sendiri, keluar dari sampulnya, dan menunggu di sebelah tombol daya', async ({ page }) => {
    test.slow();
    await page.goto('id/');
    await expect(fish(page)).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.pond')).toHaveClass(/is-wet/);
    const gap = () =>
      page.evaluate(() => {
        const middle = (selector: string) => {
          const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect();
          return [x + width / 2, y + height / 2, width] as const;
        };
        const [[fx, fy], [bx, by, wide]] = [middle('.stray'), middle('.power-press')];
        return Math.hypot(fx - bx, fy - by) / wide;
      });
    await expect.poll(gap, { timeout: 15_000 }).toBeLessThan(1.2);
    // Tombolnya tetap bisa ditekan, dan ikannya pulang ke sampulnya.
    await page.getByRole('button', { name: 'Nyalakan', exact: true }).click();
    await expect(page.locator('.stray-ahead')).toHaveCount(1);
    await expect(page.locator('body')).not.toHaveAttribute('data-stage', 'power');
    await expect(page.locator('.stray-ahead')).toHaveCount(0, { timeout: 10_000 });
    await expect(fish(page)).toBeHidden();
  });

  test('tidak mengganggu mouse: klik di mouse-nya tetap mengganti screensaver', async ({ page }) => {
    await page.goto('id/');
    await expect(fish(page)).toBeVisible({ timeout: 10_000 });
    const mouse = page.getByRole('button', { name: 'Klik mouse ini untuk ganti screensaver' });
    await mouse.click();
    await expect(page.locator('.room')).toHaveClass(/has-saver/);
    await expect(page.locator('.saver')).toHaveCount(1);
    await expect(fish(page)).toBeVisible();
    await mouse.click();
    await expect(page.locator('.saver')).toHaveCount(1);
  });

  test('sampul yang diketuk memanggilnya saat itu juga', async ({ page }) => {
    await page.goto('id/');
    await page.getByRole('button', { name: 'Ketuk sampul CD ini' }).click();
    await expect(fish(page)).toBeVisible({ timeout: 2500 });
  });

  test('tidak muncul jika pengunjung mengurangi gerakan', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('id/');
    await page.waitForTimeout(4500);
    await expect(fish(page)).toBeHidden();
    await expect(page.getByRole('button', { name: 'Ketuk sampul CD ini' })).toBeHidden();
  });
});
