import { expect, test, type Page } from '@playwright/test';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function goToDesktop(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem('desktop', '1');
    sessionStorage.setItem('balloon', '1');
  });
  await page.goto('id/');
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
}

const win = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);

for (const viewport of [{ width: 780, height: 360 }, { width: 844, height: 390 }, { width: 932, height: 430 }]) {
  test.describe(`HP miring ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('layar utama HP, dan tiap aplikasinya memenuhi layar tanpa melebar', async ({ page }) => {
      test.setTimeout(60_000);
      await goToDesktop(page);
      await expect(page.locator('.home-grid')).toBeVisible();
      await expect(page.locator('.taskbar')).toBeHidden();
      for (const id of ['unggulan', 'galeri', 'keahlian', 'tebak', 'lukis', 'akuarium', 'musik', 'tentang', 'proyek', 'kontak']) {
        await page.locator(`:is(.home-grid, .shelf) [data-open="${id}"]`).click();
        await expect(win(page, id)).toBeVisible();
        const wide = await page.evaluate((name) => {
          const box = document.querySelector(`[data-window="${name}"]`)!.getBoundingClientRect();
          return [Math.round(box.left), Math.round(box.width) - innerWidth, document.documentElement.scrollWidth - innerWidth];
        }, id);
        expect(wide, id).toEqual([0, 0, 0]);
        await win(page, id).locator('[data-phone-back]').click();
        await expect(page.locator('.home-grid')).toBeVisible();
      }
    });
  });
}

test.describe('HP diputar', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('aplikasinya tetap terbuka saat miring dan tegak lagi', async ({ page }) => {
    await goToDesktop(page);
    await page.locator('.shelf [data-open="proyek"]').click();
    for (const size of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await expect(win(page, 'proyek').locator('[data-phone-back]')).toBeInViewport();
    }
  });
});

test.describe('laptop dengan jendela pendek', () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test('tetap memakai desktop', async ({ page }) => {
    await goToDesktop(page);
    await expect(page.locator('.taskbar')).toBeVisible();
    await expect(page.locator('.home-grid')).toBeHidden();
  });
});

for (const viewport of [{ width: 768, height: 1024 }, { width: 820, height: 1180 }]) {
  test.describe(`tablet tegak ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('jendelanya dibuka di antara jam, catatan teratas, dan Tempat Sampah', async ({ page }) => {
      await goToDesktop(page);
      const bottom = (selector: string) => page.locator(selector).first().evaluate((item) => item.getBoundingClientRect().bottom);
      const shown = await win(page, 'unggulan').boundingBox();
      expect(shown!.y).toBeGreaterThanOrEqual(await bottom('.sidebar .clock'));
      expect(shown!.y).toBeGreaterThanOrEqual(await bottom('[data-note="salam"]'));
      const trash = await page.locator('.icons [data-icon="sampah"]').boundingBox();
      expect(shown!.y + shown!.height).toBeLessThanOrEqual(trash!.y);
    });
  });
}
