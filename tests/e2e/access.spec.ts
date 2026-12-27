import { expect, test, type Locator, type Page } from '@playwright/test';

const stage = (page: Page) => page.locator('body');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const signIn = (page: Page) => page.getByRole('button', { name: /^Masuk/ });
const win = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const icon = (page: Page, name: string) =>
  page.locator('.icons').getByRole('button', { name, exact: true });
const task = (page: Page, name: string) =>
  page.locator('.taskbar').getByRole('button', { name, exact: true });
const menu = (page: Page) => page.locator('#start-menu');

async function goToDesktop(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto('id/');
  await signIn(page).click();
  await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
}

/** Menekan Tab sampai `target` mendapat fokus. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error('Tidak bisa dijangkau dengan Tab');
}

async function expectFocusInside(container: Locator) {
  await expect
    .poll(() => container.evaluate((element) => element.contains(document.activeElement)))
    .toBe(true);
}

test('alur penuh hanya dengan Tab, Enter, dan Escape', async ({ page }) => {
  const press = (key: string) => page.keyboard.press(key);
  await page.goto('id/');
  await tabTo(page, button(page, 'Nyalakan'));
  // Layar menyalanya ditahan, jadi yang membuka login benar-benar tombol Lewati.
  await page.evaluate(() => {
    const later = window.setTimeout;
    const held = (run: TimerHandler, ms = 0) => (ms > 2500 ? 0 : later(run, ms));
    window.setTimeout = held as typeof window.setTimeout;
    Object.assign(window, { release: () => (window.setTimeout = later) });
  });
  await press('Enter');
  await expect(stage(page)).toHaveAttribute('data-stage', 'boot');
  await tabTo(page, button(page, 'Lewati'));
  await press('Enter');
  await page.evaluate(() => (window as unknown as { release: () => void }).release());

  await expect(signIn(page)).toBeFocused();
  await press('Enter');
  await expect(win(page, 'Karya Unggulan')).toBeVisible();
  await expectFocusInside(win(page, 'Karya Unggulan'));
  await press('Escape');
  await expect(win(page, 'Karya Unggulan')).toBeHidden();
  await expect(icon(page, 'Karya Unggulan')).toBeFocused();

  await tabTo(page, icon(page, 'Proyek'));
  await press('Enter');
  await expect(win(page, 'Proyek')).toBeVisible();
  await expectFocusInside(win(page, 'Proyek'));
  await press('Escape');
  await expect(icon(page, 'Proyek')).toBeFocused();

  await tabTo(page, task(page, 'Mulai'));
  await press('Enter');
  await expect(menu(page)).toBeVisible();
  await expectFocusInside(menu(page));
  await tabTo(page, menu(page).getByRole('button', { name: 'Matikan' }));
  await press('Enter');
  await expect(stage(page)).toHaveAttribute('data-stage', 'shutdown');
  await expect(button(page, 'Nyalakan')).toBeFocused();
});

test.describe('keyboard', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('Escape menutup menu Start dulu, baru jendela', async ({ page }) => {
    await goToDesktop(page);
    await task(page, 'Mulai').click();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await expect(task(page, 'Mulai')).toBeFocused();
    await expect(win(page, 'Karya Unggulan')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(win(page, 'Karya Unggulan')).toBeHidden();
  });

  test('Escape menutup jendela satu per satu dari yang paling depan', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Proyek').click();
    await page.keyboard.press('Escape');
    await expect(win(page, 'Proyek')).toBeHidden();
    await expect(win(page, 'Karya Unggulan')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(win(page, 'Karya Unggulan')).toBeHidden();
  });

  test('menu Start menutup saat fokus keluar', async ({ page }) => {
    await goToDesktop(page);
    await task(page, 'Mulai').click();
    await tabTo(page, task(page, 'Karya Unggulan'));
    await expect(menu(page)).toBeHidden();
    await expect(task(page, 'Mulai')).toHaveAttribute('aria-expanded', 'false');
  });

  test('jendela yang dicapai dengan Tab naik ke depan', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Tentang Saya').click();
    await tabTo(page, win(page, 'Karya Unggulan').getByRole('button', { name: 'Tutup' }));
    await expect(task(page, 'Karya Unggulan')).toHaveAttribute('aria-pressed', 'true');
  });

  test('jendela diperkecil dan dipulihkan tanpa kehilangan fokus', async ({ page }) => {
    await goToDesktop(page);
    await win(page, 'Karya Unggulan').getByRole('button', { name: 'Perkecil' }).click();
    await expect(task(page, 'Karya Unggulan')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(win(page, 'Karya Unggulan')).toBeVisible();
    await expectFocusInside(win(page, 'Karya Unggulan'));
  });

  test('isi jendela yang panjang bisa digulir dengan keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 400 });
    await goToDesktop(page);
    await icon(page, 'Proyek').click();
    await page.keyboard.press('PageDown');
    await expect
      .poll(() => win(page, 'Proyek').locator('.window-content').evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0);
  });

  test('hanya layar yang sedang tampil yang aktif', async ({ page }) => {
    const active = page.locator('[data-screen]:not([inert])');
    await page.goto('id/');
    await expect(active).toHaveCount(1);
    await expect(active).toHaveAttribute('data-screen', 'power');
    await goToDesktop(page);
    await expect(active).toHaveCount(1);
    await expect(active).toHaveAttribute('data-screen', 'desktop');
  });
});

test.describe('HP', () => {
  test.use({
    viewport: { width: 375, height: 667 },
    contextOptions: { reducedMotion: 'reduce' },
  });

  test('jendela selebar layar dan tidak bisa digeser', async ({ page }) => {
    await goToDesktop(page);
    const unggulan = win(page, 'Karya Unggulan');
    const full = { x: 0, y: 0, width: 375, height: 667 - 48 };
    expect(await unggulan.boundingBox()).toEqual(full);
    await expect(unggulan.getByRole('button', { name: 'Perbesar' })).toBeHidden();

    await page.mouse.move(60, 15);
    await page.mouse.down();
    await page.mouse.move(140, 200, { steps: 5 });
    await page.mouse.up();
    expect(await unggulan.boundingBox()).toEqual(full);

    // Geseran tadi juga tidak diam-diam tersimpan untuk layar yang lebih lebar.
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect.poll(async () => (await unggulan.boundingBox())?.x).toBeGreaterThan(0);
    const wide = (await unggulan.boundingBox())!;
    expect(wide.x + wide.width).toBeLessThanOrEqual(1024);
    expect(wide.y + wide.height).toBeLessThanOrEqual(768 - 48);
  });

  test('tidak ada scroll horizontal di layar mana pun', async ({ page }) => {
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.goto('id/');
    expect(await overflow()).toBe(0);
    await button(page, 'Nyalakan').click();
    await expect(stage(page)).toHaveAttribute('data-stage', 'login');
    expect(await overflow()).toBe(0);
    await signIn(page).click();
    await expect(stage(page)).toHaveAttribute('data-stage', 'desktop');
    await page.keyboard.press('Escape');

    for (const name of await page.locator('.icons [data-open]:visible').allInnerTexts()) {
      await icon(page, name.trim()).click();
      const content = win(page, name.trim()).locator('.window-content');
      await expect(content).toBeVisible();
      expect(await content.evaluate((el) => el.scrollWidth - el.clientWidth), name).toBe(0);
      expect(await overflow(), name).toBe(0);
      await win(page, name.trim()).getByRole('button', { name: 'Tutup' }).click();
    }
  });

  test('ikon tersusun kotak-kotak dan tidak tertutup jam', async ({ page }) => {
    await goToDesktop(page);
    await page.keyboard.press('Escape');
    const clock = await page.locator('.clock').boundingBox();
    const first = await page.locator('.icons button').nth(0).boundingBox();
    const second = await page.locator('.icons button').nth(1).boundingBox();
    if (!clock || !first || !second) throw new Error('Desktop tidak terlihat');
    expect(second.y).toBe(first.y);
    expect(second.x).toBeGreaterThan(first.x);
    expect(first.y).toBeGreaterThanOrEqual(clock.y + clock.height);
  });
});
