import { expect, test, type Page } from '@playwright/test';

const ROLES = [
  ['2026', 'Staf Ahli, Biro Morena'],
  ['2025', 'Staf, Biro Morena'],
  ['2024', 'Magang, Departemen Iklim'],
];

async function openAbout(page: Page, lang: string) {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto(`${lang}/`);
  await page.locator('[data-event="sign-in"]').click();
  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
  await page.locator('.icons [data-open="tentang"]').click();
  await expect(page.locator('[data-window="tentang"]')).toBeVisible();
}

test('pengalaman tampil di Tentang Saya, dari yang terbaru, tanpa ikon sendiri', async ({ page }) => {
  await openAbout(page, 'id');
  const job = page.locator('[data-window="tentang"] .job').filter({ hasText: 'HMD Geografi UI' });
  for (const [i, [year, title]] of ROLES.entries()) {
    await expect(job.locator('.role').nth(i)).toContainText(year);
    await expect(job.locator('.role').nth(i)).toContainText(title);
  }
  await expect(job).toContainText('program kerja website');
  await expect(job.locator('.role').first()).toContainText('desain konten');
  await expect(page.locator('.icons [data-open="pengalaman"]')).toHaveCount(0);
});

test('mencari pengalaman atau nama organisasinya membuka Tentang Saya', async ({ page }) => {
  await openAbout(page, 'id');
  for (const word of ['pengalaman', 'HMD', 'Morena']) {
    await page.locator('#start-button').click();
    await page.locator('#start-menu').getByRole('searchbox').or(page.locator('#start-menu input')).first().fill(word);
    await expect(page.locator('#start-menu [data-open="tentang"]:visible').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  }
});

for (const [width, height] of [
  [1366, 650],
  [768, 1024],
  [844, 390],
  [390, 844],
  [320, 568],
]) {
  test(`pengalaman tidak terpotong dan tidak bertabrakan di ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const lang of ['id', 'es', 'hi']) {
      await openAbout(page, lang);
      const bad = await page.locator('[data-window="tentang"] .facts').evaluate((facts) => {
        const blocks = [...facts.children].map((block) => block.getBoundingClientRect());
        const out: string[] = facts.querySelector('.job') ? [] : ['tidak ada pengalaman'];
        blocks.forEach((a, i) =>
          blocks.slice(i + 1).forEach((b) => {
            if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push('bertabrakan');
          }),
        );
        const edge = facts.getBoundingClientRect().right;
        for (const part of facts.querySelectorAll('.job, .job *')) if (part.getBoundingClientRect().right > edge + 1) out.push(part.textContent!);
        return out;
      });
      expect(bad, lang).toEqual([]);
    }
  });
}

test.describe('tanpa JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('versi ringkas menampilkan pengalaman sesudah Tentang Saya', async ({ page }) => {
    await page.goto('id/ringkas/');
    await expect(page.locator('#tentang + #pengalaman').getByRole('heading', { level: 2 })).toHaveText('Pengalaman');
    await expect(page.locator('#pengalaman').getByRole('heading', { name: 'HMD Geografi UI' })).toBeVisible();
    await expect(page.locator('#pengalaman .role').first()).toContainText('Staf Ahli');
  });
});
