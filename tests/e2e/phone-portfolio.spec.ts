import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';

const SECTIONS = ['unggulan', 'tentang', 'proyek', 'galeri', 'keahlian', 'kontak', 'sertifikat'];
const win = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);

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

/** Geseran jari yang sebenarnya, lewat perangkat sentuh tiruan browser. */
async function drag(page: Page, from: [number, number], to: [number, number], release = true) {
  const client = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
  await send('touchStart', [from]);
  for (let i = 1; i <= 8; i++) await send('touchMove', [[from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]]);
  if (release) await send('touchEnd', []);
  return () => send('touchEnd', []);
}

test.describe('Proyek', () => {
  test('karya pertama besar, sisanya sebaris dengan gambarnya di kiri', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'proyek');
    const faces = await win(page, 'proyek').locator('.files li:not([hidden]) .file-face').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().width));
    expect(faces[0]).toBeGreaterThan(330);
    for (const width of faces.slice(1)) {
      expect(width).toBeGreaterThanOrEqual(150);
      expect(width).toBeLessThan(200);
    }
  });

  test('disaring menurut jenisnya, dan "Semua" mengembalikannya', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'proyek');
    const app = win(page, 'proyek');
    const shown = app.locator('.files li:not([hidden])');
    const total = await shown.count();
    const all = app.locator('.sift').getByRole('button', { name: 'Semua' });
    await expect(all).toHaveAttribute('aria-pressed', 'true');
    const maps = app.locator('.sift').getByRole('button', { name: 'Peta dan data' });
    await maps.click();
    await expect(maps).toHaveAttribute('aria-pressed', 'true');
    await expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(await shown.count()).toBeLessThan(total);
    expect(await shown.evaluateAll((files) => files.every((file) => (file as HTMLElement).dataset.workKind === 'peta'))).toBe(true);
    await all.click();
    await expect(shown).toHaveCount(total);
    // Yang sudah terpilih ditekan lagi: tetap semua.
    await all.click();
    await expect(shown).toHaveCount(total);
    await expect(all).toHaveAttribute('aria-pressed', 'true');
  });

  test('selagi satu karya dibaca, karya di sebelahnya ada di kiri dan kanan bola bumi', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'proyek');
    const app = win(page, 'proyek');
    const shelf = page.locator('[data-shelf]');
    const [previous, next] = ['Sebelumnya', 'Berikutnya'].map((name) => shelf.getByRole('button', { name, exact: true }));
    await expect(next!).toBeHidden();
    const slugs = await app.locator('.files li:not([hidden]) [data-project]').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.project!));
    await app.locator(`.files [data-project="${slugs[0]}"]`).click();
    await expect(app.locator(`[data-work="${slugs[0]}"]`)).toBeVisible();
    await next!.click();
    await expect(app.locator(`[data-work="${slugs[1]}"]`)).toBeVisible();
    await previous!.click();
    await previous!.click();
    await expect(app.locator(`[data-work="${slugs.at(-1)}"]`)).toBeVisible();
    // Satu tingkat ke atas tetap daftarnya, berapa pun karya yang dilewati.
    await app.locator('[data-phone-back]').click();
    await expect(app.locator('.files')).toBeVisible();
    await expect(next!).toBeHidden();
  });

  test('gambar lain sebuah karya digeser ke samping, tanpa menggeser halamannya', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'proyek');
    const app = win(page, 'proyek');
    await app.locator('.files [data-project="kost-for-you"]').click();
    const reel = app.locator('[data-work="kost-for-you"] .reel');
    await expect(reel.locator('.cover-face')).toHaveCount(3);
    const { x, y, width, height } = (await reel.boundingBox())!;
    await drag(page, [x + width * 0.8, y + height * 0.4], [x + width * 0.15, y + height * 0.4]);
    await expect.poll(() => reel.evaluate((one) => one.scrollLeft)).toBeGreaterThan(200);
    expect(await app.locator('[data-window-content]').evaluate((one) => [one.scrollLeft, one.scrollTop])).toEqual([0, 0]);
  });
});

test.describe('Karya Unggulan', () => {
  test('sampulnya mengikuti jari, lalu berganti', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'unggulan');
    const app = win(page, 'unggulan');
    const covers = app.locator('[data-cover]');
    const at = (i: number) => covers.nth(i).evaluate((one) => Number(getComputedStyle(one).getPropertyValue('--offset')));
    const { x, y, width, height } = (await app.locator('.cover-stage').boundingBox())!;
    const release = await drag(page, [x + width * 0.7, y + height / 3], [x + width * 0.45, y + height / 3], false);
    expect(await at(0)).toBeLessThan(-0.1);
    expect(await at(0)).toBeGreaterThan(-0.9);
    await expect(covers.nth(0)).toHaveAttribute('data-current');
    await release();
    await expect(covers.nth(1)).toHaveAttribute('data-current');
    expect(await at(1)).toBe(0);
    await expect(app.locator('.cover-details > [data-current] h3')).toBeVisible();
  });

  test('rinciannya langsung di bawah sampulnya, dan tombol utamanya terlihat tanpa menggulir', async ({ page }) => {
    for (const [width, height] of [[390, 844], [390, 664], [360, 800], [320, 568]] as const) {
      await page.setViewportSize({ width, height });
      await goToDesktop(page);
      await open(page, 'unggulan');
      const app = win(page, 'unggulan');
      const titles = (await app.locator('.cover-titles').boundingBox())!;
      const name = (await app.locator('.cover-details > [data-current] h3').boundingBox())!;
      expect(name.y - (titles.y + titles.height), `${width}x${height}`).toBeLessThan(24);
      const main = (await app.locator('.cover-details > [data-current] [data-project]').first().boundingBox())!;
      if (height >= 660) expect(main.y + main.height, `${width}x${height}`).toBeLessThanOrEqual(height - 52);
    }
  });
});

test.describe('Galeri', () => {
  test('gambarnya digeser dengan jari, dan keterangannya ikut berganti', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'galeri');
    const app = win(page, 'galeri');
    const picks = app.locator('[data-photo-pick]');
    await drag(page, [330, 300], [60, 300]);
    await expect(picks.nth(1)).toHaveAttribute('aria-current', 'true');
    await expect(app.locator('[data-photo-text]').nth(1)).toBeVisible();
    await expect(app.locator('[data-photo-text]').nth(0)).toBeHidden();
    // Memilih dari deretan kecilnya menggeser gambar besarnya ke sana.
    await picks.last().click();
    const left = () => app.locator('[data-photo]').last().evaluate((one) => Math.round(one.getBoundingClientRect().left));
    await expect.poll(left).toBe(0);
    await expect(picks.last()).toHaveAttribute('aria-current', 'true');
  });

  test('memenuhi layar, tanpa sisa kosong di bawahnya', async ({ page }) => {
    for (const [width, height] of [[390, 844], [320, 568], [640, 360]] as const) {
      await page.setViewportSize({ width, height });
      await goToDesktop(page);
      await open(page, 'galeri');
      await expect.poll(() => win(page, 'galeri').locator('[data-photo] img').first().evaluate((one) => (one as HTMLImageElement).naturalWidth > 0 && (one as HTMLImageElement).complete)).toBe(true);
      const box = (await win(page, 'galeri').locator('.photos').boundingBox())!;
      const content = (await win(page, 'galeri').locator('[data-window-content]').boundingBox())!;
      expect(Math.abs(box.y + box.height - (content.y + content.height)), `${width}x${height}`).toBeLessThan(2);
      const side = (await win(page, 'galeri').locator('.photo-side').boundingBox())!;
      const picture = (await win(page, 'galeri').locator('[data-photo] img').first().boundingBox())!;
      const apart = picture.y + picture.height <= side.y + 1 || picture.x + picture.width <= side.x + 1;
      expect(apart, `${width}x${height}`).toBe(true);
      expect(Math.max(picture.width, picture.height), `${width}x${height}`).toBeGreaterThan(height === 844 ? 340 : 180);
    }
  });

  test('diputar ke layar lebar dan kembali: gambar yang dipilih tetap yang tampil', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'galeri');
    const app = win(page, 'galeri');
    await app.locator('[data-photo-pick]').nth(2).click();
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(app.locator('[data-photo]:not([hidden])')).toHaveCount(1);
    await expect(app.locator('[data-photo]').nth(2)).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    const left = () => app.locator('[data-photo]').nth(2).evaluate((one) => Math.round(one.getBoundingClientRect().left));
    await expect.poll(left).toBe(0);
  });
});

test.describe('Keahlian', () => {
  test('satu baris terbuka, yang lain menutup, dan yang diketuk tetap di bawah jarinya', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await goToDesktop(page);
    await open(page, 'keahlian');
    const rows = win(page, 'keahlian').locator('.skill-row');
    const evidence = win(page, 'keahlian').locator('.skill-body, .tool-list');
    await expect(rows.first()).toHaveAttribute('aria-expanded', 'true');
    await expect(evidence.first()).toBeVisible();
    await rows.nth(1).scrollIntoViewIfNeeded();
    const top = () => rows.nth(1).evaluate((row) => row.getBoundingClientRect().top);
    const before = await top();
    await rows.nth(1).click();
    await expect(rows.nth(1)).toHaveAttribute('aria-expanded', 'true');
    await expect(rows.first()).toHaveAttribute('aria-expanded', 'false');
    await expect(evidence.first()).toBeHidden();
    await expect(evidence.nth(1)).toBeVisible();
    const content = win(page, 'keahlian').locator('[data-window-content]');
    if (await content.evaluate((one) => one.scrollTop > 0)) expect(Math.abs((await top()) - before)).toBeLessThan(2);
    await rows.nth(1).click();
    await expect(rows.nth(1)).toHaveAttribute('aria-expanded', 'false');
  });

  test('di laptop semuanya tetap terbuka, tanpa barisnya', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 810 });
    await goToDesktop(page);
    await open(page, 'keahlian');
    const app = win(page, 'keahlian');
    await expect(app.locator('.skill-row').first()).toBeHidden();
    const hidden = await app.locator('.skill-body, .tool-list').evaluateAll((all) => all.filter((one) => one.getClientRects().length === 0).length);
    expect(hidden).toBe(0);
  });
});

test.describe('Kontak', () => {
  test('tiga tombol besar sebaris, dan alamat emailnya bisa disalin', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await goToDesktop(page);
    await open(page, 'kontak');
    const app = win(page, 'kontak');
    const boxes = await app.locator('.task-button:has([data-address])').evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ top, height }) => [Math.round(top), height]));
    expect(boxes).toHaveLength(3);
    expect(new Set(boxes.map(([top]) => top)).size).toBe(1);
    for (const [, height] of boxes) expect(height).toBeGreaterThan(80);
    const copy = app.locator('[data-copy]');
    const address = (await copy.getAttribute('data-copy'))!;
    await expect(copy.getByText(address)).toBeVisible();
    await copy.click();
    await expect(copy.getByText('Tersalin')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address);
  });
});

test('Tentang Saya: kontaknya tepat di bawah nama, seukuran jari', async ({ page }) => {
  await goToDesktop(page);
  await open(page, 'tentang');
  const links = win(page, 'tentang').locator('.hello-links a');
  expect(await links.count()).toBeGreaterThanOrEqual(3);
  for (const { width, height, bottom } of await links.evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ width, height, bottom }) => ({ width, height, bottom })))) {
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    expect(bottom).toBeLessThan(844 * 0.6);
  }
});

for (const [width, height] of [[320, 568], [360, 620], [390, 844], [430, 932], [640, 360], [667, 375], [500, 600]] as const) {
  test(`tidak ada yang keluar dari layarnya di ${width}x${height}, semua bahasa`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    for (const lang of LOCALES) {
      await goToDesktop(page, lang);
      for (const id of SECTIONS) {
        await open(page, id);
        const wrong = await win(page, id).evaluate((frame, wide) => {
          const clips = (one: Element) => {
            for (let up = one.parentElement; up && up !== frame; up = up.parentElement) {
              const { overflowX } = getComputedStyle(up);
              if (up.matches('.reel, .cover-stage, .photo-stage, .photo-picks') || (overflowX !== 'visible' && up.scrollWidth <= up.clientWidth + 1 && up.getBoundingClientRect().right <= wide + 1 && up.matches('.folder, .skill-thumb'))) return true;
            }
            return false;
          };
          const content = frame.querySelector('[data-window-content]')!;
          const found = content.scrollWidth > content.clientWidth + 1 ? [`gulir ${content.scrollWidth}`] : [];
          for (const one of frame.querySelectorAll('h3, h4, p, a, button, dt, dd, li, strong, td, th, img')) {
            if (one.closest('.visually-hidden') || one.getClientRects().length === 0 || clips(one)) continue;
            const { left, right } = one.getBoundingClientRect();
            if (left < -1 || right > wide + 1) found.push(`${one.tagName}.${one.className} ${Math.round(left)}..${Math.round(right)} ${one.textContent?.trim().slice(0, 30)}`);
            if (one.matches('button, a.blue-button, .hello-links a, .task-button') && !one.matches('.skill-row, .task-copy, .cover-titles button') && one.scrollWidth > one.clientWidth + 1) found.push(`terpotong ${one.textContent?.trim().slice(0, 30)}`);
          }
          return found;
        }, width);
        expect(wrong, `${lang} ${id}`).toEqual([]);
      }
    }
  });
}
