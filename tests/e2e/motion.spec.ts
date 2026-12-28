import { expect, test, type Page } from '@playwright/test';

const win = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const task = (page: Page, name: string) => page.locator('.tasks').getByRole('button', { name, exact: true });
const icon = (page: Page, name: string) =>
  page.locator('.icons').getByRole('button', { name, exact: true });

/** Gerakan jendela dihentikan begitu mulai, supaya bisa dilihat di saat mana pun. */
async function goToDesktop(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem('booted', '1');
    document.addEventListener('transitionrun', ({ target }) => {
      if (!(target instanceof Element) || !target.matches('.windows > .window')) return;
      for (const motion of target.getAnimations()) motion.pause();
    });
  });
  await page.goto('id/');
  await page.locator('[data-event="sign-in"]').click();
  // Diklik seketika: paginya menunggu gambarnya siap dulu, jadi bisa lebih dari lima detik.
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop', { timeout: 10_000 });
  await settle(page, 'unggulan');
}

const moving = (page: Page, id: string) =>
  page.locator(`.windows > [data-window="${id}"]`).evaluate((element) => element.getAnimations().length);

/** Jendela pada bagian tertentu dari gerakannya: 0 di awal, 1 di akhir. */
async function at(page: Page, id: string, part: number) {
  await expect.poll(() => moving(page, id)).toBeGreaterThan(0);
  return page.locator(`.windows > [data-window="${id}"]`).evaluate((element, part) => {
    for (const motion of element.getAnimations()) {
      const { delay, duration } = motion.effect!.getComputedTiming();
      motion.currentTime = delay! + Number(duration) * part;
    }
    const { left, top, width, height } = element.getBoundingClientRect();
    const [x, y] = [left + width / 2, top + height / 2];
    const above = document.elementFromPoint(x, y);
    return { x, y, width, opacity: Number(getComputedStyle(element).opacity), clickable: element.contains(above) };
  }, part);
}

async function settle(page: Page, id: string) {
  await expect.poll(() => moving(page, id)).toBeGreaterThan(0);
  await page.locator(`.windows > [data-window="${id}"]`).evaluate((element) => {
    for (const motion of element.getAnimations()) motion.finish();
  });
}

/** Tengah tombolnya, setelah bilah tugasnya selesai naik dan tombolnya selesai melebar. */
const middle = async (page: Page, name: string) => {
  let last = '';
  await expect
    .poll(async () => {
      const now = JSON.stringify(await task(page, name).boundingBox());
      const still = now === last;
      last = now;
      return still;
    }, { intervals: [150] })
    .toBe(true);
  const box = (await task(page, name).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test('Perkecil: jendela menyusut ke tombolnya di taskbar, lalu muncul lagi dari sana', async ({ page }) => {
  await goToDesktop(page);
  const before = (await win(page, 'Karya Unggulan').boundingBox())!;
  const button = await middle(page, 'Karya Unggulan');
  // Di ujung geraknya tersisa 12% dari jarak semula, diukur setelah animasinya digeser sepersekian piksel.
  const near = Math.hypot(before.x + before.width / 2 - button.x, before.y + before.height / 2 - button.y) * 0.13 + 4;

  await win(page, 'Karya Unggulan').getByRole('button', { name: 'Perkecil' }).click();
  const last = await at(page, 'unggulan', 0.999);
  expect(Math.hypot(last.x - button.x, last.y - button.y)).toBeLessThan(near);
  expect(last.width).toBeLessThan(before.width * 0.25);
  expect(last.opacity).toBeLessThan(0.05);
  await settle(page, 'unggulan');
  await expect(win(page, 'Karya Unggulan')).toBeHidden();

  await task(page, 'Karya Unggulan').click();
  const first = await at(page, 'unggulan', 0);
  expect(Math.hypot(first.x - button.x, first.y - button.y)).toBeLessThan(near);
  expect(first.width).toBeLessThan(before.width * 0.25);
  await settle(page, 'unggulan');
  expect(await win(page, 'Karya Unggulan').boundingBox()).toEqual(before);
});

test('Tutup: jendela memudar di tempatnya, dan tidak menghalangi klik', async ({ page }) => {
  await goToDesktop(page);
  const before = (await win(page, 'Karya Unggulan').boundingBox())!;
  await win(page, 'Karya Unggulan').getByRole('button', { name: 'Tutup' }).click();

  const half = await at(page, 'unggulan', 0.3);
  expect(half.opacity).toBeGreaterThan(0);
  expect(half.clickable).toBe(false);
  const last = await at(page, 'unggulan', 0.999);
  expect(last.opacity).toBeLessThan(0.05);
  expect(Math.abs(last.x - (before.x + before.width / 2))).toBeLessThan(8);
  expect(Math.abs(last.y - (before.y + before.height / 2))).toBeLessThan(40);
  expect(last.width).toBeLessThan(before.width);
  await settle(page, 'unggulan');
  await expect(win(page, 'Karya Unggulan')).toHaveCount(0);

  await icon(page, 'Karya Unggulan').click();
  const first = await at(page, 'unggulan', 0);
  expect(first.opacity).toBeLessThan(0.05);
  expect(first.width).toBeGreaterThan(before.width * 0.8);
});

test('jendela pertama setelah login tidak menutupi ikon dan bilah gadget yang masih meluncur masuk', async ({ page }) => {
  for (const viewport of [{ width: 1280, height: 720 }, { width: 1366, height: 650 }, { width: 1440, height: 810 }]) {
    await page.setViewportSize(viewport);
    await goToDesktop(page);
    await expect.poll(() => page.locator('.sidebar').evaluate((bar) => bar.getAnimations().length)).toBe(0);
    const first = (await win(page, 'Karya Unggulan').boundingBox())!;
    const sidebar = (await page.locator('.sidebar').boundingBox())!;
    const icons = await page.locator('.icons [data-group]').evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));
    expect(first.x, String(viewport.width)).toBeGreaterThanOrEqual(icons);
    expect(first.x + first.width, String(viewport.width)).toBeLessThanOrEqual(sidebar.x);
  }
});

test('isi jendela berganti tanpa gerakan', async ({ page }) => {
  await goToDesktop(page);
  await win(page, 'Karya Unggulan').getByRole('button', { name: 'Proyek', exact: true }).click();
  await expect(win(page, 'Proyek')).toBeVisible();
  expect(await moving(page, 'proyek')).toBe(0);
  expect(await moving(page, 'unggulan')).toBe(0);
  await expect(win(page, 'Karya Unggulan')).toBeHidden();
  await win(page, 'Proyek').getByRole('button', { name: 'Buka bagian lain' }).click();
  await win(page, 'Proyek').locator('.crumb-menu').getByRole('button', { name: 'Karya Unggulan' }).click();
  expect(await moving(page, 'unggulan')).toBe(0);
  await expect(win(page, 'Proyek')).toBeHidden();
});
