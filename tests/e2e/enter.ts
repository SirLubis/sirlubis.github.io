import { expect, type Page } from '@playwright/test';
import { PHONE_QUERY } from '../../src/lib/screens';

const onPhone = (page: Page) => page.evaluate((query) => matchMedia(query).matches, PHONE_QUERY);

/** Dari login ke desktop: akunnya di laptop, layar kuncinya di HP. */
export async function enter(page: Page): Promise<void> {
  await page.locator((await onPhone(page)) ? '[data-lock-open]' : '[data-event="sign-in"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop', { timeout: 12_000 });
}

/** Membuka jendela lewat ikonnya, di desktop atau di layar utama HP. */
export async function launch(page: Page, id: string): Promise<void> {
  await page.locator(`${(await onPhone(page)) ? ':is(.home-grid, .shelf)' : '.icons'} [data-open="${id}"]`).click();
  await expect(page.locator(`[data-window="${id}"]`)).toBeVisible();
}

/** Meninggalkan jendela: ditutup di laptop, pulang ke layar utama di HP. */
export async function leave(page: Page, id: string): Promise<void> {
  await page.locator(`[data-window="${id}"] ${(await onPhone(page)) ? '[data-phone-back]' : '[data-window-action="close"]'}`).click();
}
