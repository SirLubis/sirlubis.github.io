import { expect, test, type Page } from '@playwright/test';

/** Tiap jendela punya susunannya sendiri, dan Proyek adalah folder yang isinya bisa dibuka. */
const PHONE = { width: 390, height: 844 };
const folder = (page: Page) => page.locator('[data-window="proyek"]');
const files = (page: Page) => folder(page).locator('[data-file] strong').filter({ visible: true });
const file = (page: Page, slug: string) => folder(page).locator(`[data-file="${slug}"] a`);
const work = (page: Page, slug: string) => folder(page).locator(`article[data-work="${slug}"]`);
const previous = (page: Page) => folder(page).locator('[data-window-action="previous"]');

test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function openWindow(page: Page, id: string) {
  await page.addInitScript(() => {
    sessionStorage.setItem('booted', '1');
    sessionStorage.setItem('balloon', '1');
  });
  await page.goto('id/');
  await page.locator('[data-event="sign-in"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
  await page.locator(`.icons [data-open="${id}"]`).dispatchEvent('click');
  await expect(page.locator(`[data-window="${id}"]`)).toBeVisible();
}

test('sebuah karya dibuka di dalam folder, dan panah, Backspace, serta "Kembali" mengembalikannya', async ({ page }) => {
  await openWindow(page, 'proyek');
  const ways = [
    () => previous(page).click(),
    () => page.keyboard.press('Backspace'),
    () => folder(page).locator('[data-folder-back]').click(),
  ];
  for (const goBack of ways) {
    await file(page, 'laero-pdf').click();
    await expect(work(page, 'laero-pdf')).toBeVisible();
    await expect(folder(page).locator('article').filter({ visible: true })).toHaveCount(1);
    await expect(folder(page).locator('.address')).toContainText('LAero PDF');
    await expect(previous(page)).toHaveAccessibleName('Kembali');
    await goBack();
    await expect(files(page)).toHaveCount(6);
    await expect(work(page, 'laero-pdf')).toBeHidden();
    await expect(file(page, 'laero-pdf')).toBeFocused();
    await expect(previous(page)).toHaveAccessibleName('Bagian sebelumnya');
  }
});

test('"Karya berikutnya" mengikuti saringan yang sedang dipakai, lalu berputar ke awal', async ({ page }) => {
  await openWindow(page, 'proyek');
  await folder(page).getByRole('searchbox').fill('python');
  await file(page, 'kost-for-you').click();
  const next = folder(page).getByRole('button', { name: 'Karya berikutnya' });
  await next.click();
  await expect(work(page, 'peta-batimetri')).toBeVisible();
  await next.click();
  await expect(work(page, 'kost-for-you')).toBeVisible();
});

test('mengetik di pencarian menutup karya yang terbuka dan menampilkan hasilnya', async ({ page }) => {
  await openWindow(page, 'proyek');
  await file(page, 'laero-pdf').click();
  await folder(page).getByRole('searchbox').fill('python');
  await expect(files(page)).toHaveText(['Kost For You: Undip Edition', 'Peta Batimetri']);
});

test('kolomnya mengurutkan dua arah, dan tampilannya bisa diganti', async ({ page }) => {
  await openWindow(page, 'proyek');
  const byName = folder(page).getByRole('button', { name: 'Nama', exact: true });
  await byName.click();
  const up = await files(page).allTextContents();
  expect(up).toEqual([...up].sort(new Intl.Collator('id').compare));
  await byName.click();
  expect(await files(page).allTextContents()).toEqual([...up].reverse());

  await expect(folder(page).locator('.file-tools').first()).toBeHidden();
  await folder(page).getByRole('button', { name: 'Rincian' }).click();
  await expect(folder(page).locator('.file-tools').first()).toBeVisible();
  // Satu karya satu baris, sejajar dengan kepala kolomnya.
  const lefts = await folder(page).locator('[data-column="kind"], [data-sort="kind"]').evaluateAll((cells) =>
    cells.filter((cell) => cell.textContent!.trim()).map((cell) => Math.round(cell.getBoundingClientRect().left)),
  );
  expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThanOrEqual(2);
});

test('panel bawah mengikuti berkas yang ditunjuk, dan panah keyboard berpindah antarberkas', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await openWindow(page, 'proyek');
  await page.mouse.move(2, 2);
  await file(page, 'kost-for-you').hover();
  const details = folder(page).locator('[data-file-details][data-current]');
  await expect(details).toContainText('Kost For You: Undip Edition');
  await file(page, 'laero-pdf').hover();
  await expect(details).toContainText('LAero PDF');
  await file(page, 'kost-for-you').focus();
  await page.keyboard.press('ArrowRight');
  await expect(file(page, 'laero-pdf')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(details).toContainText('Peta Batimetri');
  await page.keyboard.press('Enter');
  await expect(work(page, 'peta-batimetri')).toBeVisible();
});

test('folder yang ditutup kembali ke daftarnya', async ({ page }) => {
  await openWindow(page, 'proyek');
  await file(page, 'laero-pdf').click();
  await folder(page).locator('[data-window-action="close"]').click();
  await page.locator('.icons [data-open="proyek"]').dispatchEvent('click');
  await expect(files(page)).toHaveCount(6);
});

test('di HP karyanya satu baris satu, dan bisa dibuka lalu ditinggalkan', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openWindow(page, 'proyek');
  const boxes = await folder(page).locator('[data-file]').evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON()));
  for (const [i, box] of boxes.slice(1).entries()) {
    expect(box.top).toBeGreaterThanOrEqual(boxes[i].bottom - 1);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await file(page, 'laero-pdf').click();
  await expect(work(page, 'laero-pdf')).toBeVisible();
  await folder(page).locator('[data-folder-back]').click();
  await expect(files(page)).toHaveCount(6);
});

test('game dan aplikasi tidak memakai bingkai portofolio', async ({ page }) => {
  await openWindow(page, 'bumi');
  for (const id of ['bumi', 'musik', 'akuarium', 'lukis', 'tebak', 'latar']) {
    const app = page.locator(`[data-window="${id}"]`);
    await expect(app, id).toHaveAttribute('data-frame', 'app');
    await expect(app.locator('.address, .nav-pane, .search-box'), id).toHaveCount(0);
    await expect(app.locator('.caption h2'), id).toHaveCount(1);
  }
});

test('panel kiri Tentang Saya berisi tugas dan tautan ke bagian lain', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await openWindow(page, 'tentang');
  const panel = page.locator('[data-window="tentang"] .side-panel');
  const content = (await page.locator('[data-window="tentang"] .window-content').boundingBox())!;
  const box = (await panel.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(content.x + 1);
  await expect(panel.getByRole('heading', { name: 'Tugas' })).toBeVisible();
  await panel.getByRole('button', { name: 'Keahlian' }).click();
  await expect(page.locator('[data-window="keahlian"]')).toBeVisible();
});
