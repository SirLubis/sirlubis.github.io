import { expect, test, type Page } from '@playwright/test';

// Pengunjung berbahasa Indonesia mendapat CV Indonesia, yang lain CV Inggris.
const FILES = {
  id: '/portofolio/CV-Muhammad-Rafie-Nasir-Lubis-ID.pdf',
  en: '/portofolio/CV-Muhammad-Rafie-Nasir-Lubis-EN.pdf',
  ja: '/portofolio/CV-Muhammad-Rafie-Nasir-Lubis-EN.pdf',
};

async function openDesktop(page: Page, lang: string) {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto(`${lang}/`);
  await page.locator('[data-event="sign-in"]').click();
  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
}

async function openWindow(page: Page, id: string) {
  await page.locator(`.icons [data-open="${id}"]`).click();
  await expect(page.locator(`[data-window="${id}"]`)).toBeVisible();
}

for (const [lang, file] of Object.entries(FILES)) {
  test(`CV sesuai bahasa pengunjung di mana pun tautannya: ${lang}`, async ({ page, request }) => {
    const answer = await request.get(file);
    expect(answer.status()).toBe(200);
    expect(answer.headers()['content-type']).toContain('application/pdf');
    expect((await answer.body()).subarray(0, 5).toString()).toBe('%PDF-');

    for (const path of [`${lang}/`, `${lang}/ringkas/`]) {
      await page.goto(path);
      const links = page.locator('a[href$=".pdf"]');
      expect(await links.count(), path).toBeGreaterThan(1);
      for (const href of await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')))) expect(href).toBe(file);
    }
  });
}

test('CV ada di Kontak dan bisa diunduh, tanpa ikon sendiri di desktop', async ({ page }) => {
  await openDesktop(page, 'id');
  await expect(page.locator('.icons [data-open="cv"]')).toHaveCount(0);
  await openWindow(page, 'kontak');
  const card = page.locator('[data-window="kontak"]');
  await expect(card.getByRole('link', { name: 'Lihat CV' })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), card.getByRole('link', { name: 'Unduh CV' }).click()]);
  expect(download.suggestedFilename()).toBe('CV-Muhammad-Rafie-Nasir-Lubis-ID.pdf');
});

test('mencari CV di menu Start membuka Kontak', async ({ page }) => {
  await openDesktop(page, 'id');
  await page.locator('#start-button').click();
  await page.locator('#start-menu input').first().fill('cv');
  await page.locator('#start-menu [data-start-results] [data-open="kontak"]').click();
  await expect(page.locator('[data-window="kontak"]').getByRole('link', { name: 'Lihat CV' })).toBeVisible();
});

for (const [width, height] of [
  [1366, 650],
  [768, 1024],
  [844, 390],
  [390, 844],
  [320, 568],
]) {
  test(`tautan CV terlihat utuh di Tentang Saya dan Kontak: ${width}x${height}`, async ({ page }) => {
    // Tiga kali melewati layar login dan "Selamat datang".
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    for (const lang of ['id', 'es', 'hi']) {
      await openDesktop(page, lang);
      for (const id of ['tentang', 'kontak']) {
        await openWindow(page, id);
        const links = page.locator(`[data-window="${id}"] a[href$=".pdf"]`);
        await expect(links.first()).toBeVisible();
        for (const link of await links.all()) {
          await link.scrollIntoViewIfNeeded();
          const bad = await link.evaluate((a) => {
            const box = a.getBoundingClientRect();
            const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            return [
              (box.left < 0 || box.right > innerWidth) && 'terpotong',
              a.scrollWidth > a.clientWidth + 1 && getComputedStyle(a).display !== 'inline' && 'teksnya meluber',
              !(hit && (a === hit || a.contains(hit))) && 'tertutup',
            ].filter(Boolean);
          });
          expect(bad, `${lang} ${id}`).toEqual([]);
        }
        await page.locator(`[data-window="${id}"] [data-window-action="close"]`).click();
      }
    }
  });
}
