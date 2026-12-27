import { expect, type Page } from '@playwright/test';

/** Cahaya dan jendelanya disiapkan di latar belakang. Tanpa WebGL, ruangannya tetap seperti di foto. */
export async function roomReady(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const drawn = document.querySelector<HTMLCanvasElement>('.room-light')!.width !== 300;
        return drawn || document.querySelector('.room')!.classList.contains('is-plain');
      }),
    )
    .toBe(true);
}
