import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';
import { enter, launch, leave } from './enter';

const PHONE = { width: 390, height: 844 };
const galeri = (page: Page) => page.locator('[data-window="galeri"]');
const picture = (page: Page) => galeri(page).locator('.photo img').filter({ visible: true });
const title = (page: Page) => galeri(page).locator('.photo-text strong').filter({ visible: true });
// Di HP semua gambarnya berjajar dan bisa digeser, jadi yang dinilai yang sedang di panggung.
const staged = (page: Page, pick: number) => galeri(page).locator('.photo img').nth(pick);
const thumbs = (page: Page) => galeri(page).locator('[data-photo-pick]');

test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function openGallery(page: Page, lang = 'id') {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto(`${lang}/`);
  await enter(page);
  // Di laptop Karya Unggulan terbuka sendiri, dan bisa menutupi ikonnya.
  if (await page.locator('[data-window="unggulan"]').isVisible()) await leave(page, 'unggulan');
  await launch(page, 'galeri');
}

test('satu desain tampil besar, dan gambar kecilnya memilih yang lain', async ({ page }) => {
  await openGallery(page);
  // Tujuh desain, ditambah dua contoh untuk pengujian.
  await expect(thumbs(page)).toHaveCount(9);
  await expect(galeri(page).locator('.photo-picks h3')).toHaveText(['Peta', 'Poster', 'Desain']);
  await thumbs(page).filter({ hasText: 'burnout' }).click();
  await expect(title(page)).toHaveText(['Cakrawala Geo: burnout mahasiswa']);
  await expect(picture(page)).toHaveCount(1);
  await expect.poll(() => picture(page).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(400);
  await expect(galeri(page).locator('[aria-current="true"]')).toHaveText(['Cakrawala Geo: burnout mahasiswa']);
});

test('tombol, papan ketik, dan jari berpindah ke desain sebelah, dan berputar di ujungnya', async ({ page }) => {
  await openGallery(page);
  await thumbs(page).last().click();
  await expect(title(page)).toHaveText(['Kartu Biro Piramid']);
  await galeri(page).getByRole('button', { name: 'Gambar berikutnya' }).click();
  await expect(title(page)).toHaveText(['[CONTOH] Judul peta']);
  await galeri(page).getByRole('button', { name: 'Gambar sebelumnya' }).click();
  await expect(title(page)).toHaveText(['Kartu Biro Piramid']);
  await page.keyboard.press('ArrowLeft');
  await expect(title(page)).toHaveText(['Arti logo IMAHAGI']);
  const stage = (await galeri(page).locator('.photo-stage').boundingBox())!;
  await galeri(page).locator('.photo-stage').evaluate((stage, x) => {
    const fire = (type: string, clientX: number) =>
      stage.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', clientX, bubbles: true }));
    fire('pointerdown', x);
    fire('pointerup', x - 120);
  }, stage.x + stage.width / 2);
  await expect(title(page)).toHaveText(['Kartu Biro Piramid']);
});

test('gambarnya bisa dibuka dalam ukuran penuh', async ({ page, request }) => {
  await openGallery(page);
  await thumbs(page).filter({ hasText: 'Arti logo' }).click();
  const link = galeri(page).locator('.photo a').filter({ visible: true });
  await expect(link).toHaveAttribute('target', '_blank');
  const response = await request.get(new URL((await link.getAttribute('href'))!, page.url()).href);
  expect(response.headers()['content-type']).toContain('image/');
});

for (const size of [
  { width: 1366, height: 650 },
  { width: 1920, height: 950 },
  { width: 768, height: 1024 },
  { width: 844, height: 390 },
  PHONE,
  { width: 320, height: 568 },
]) {
  test(`desainnya utuh, besar, dan semua keterangannya terbaca di ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    for (const lang of size === PHONE ? LOCALES : (['id', 'hi'] as const)) {
      await openGallery(page, lang);
      for (const pick of [2, 5, 8]) {
        await thumbs(page).nth(pick).click();
        await expect.poll(() => staged(page, pick).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeTruthy();
        await expect(staged(page, pick)).toBeInViewport({ ratio: 0.95 });
        const found = await galeri(page).evaluate((window, pick) => {
          const box = (element: Element) => element.getBoundingClientRect();
          const bad: string[] = [];
          const content = window.querySelector('[data-window-content]')!;
          const stage = box(window.querySelector('.photo-stage')!);
          const shown = window.querySelectorAll<HTMLImageElement>('.photo img')[pick];
          const image = box(shown);
          // Di HP panggungnya berlanjut di belakang keterangannya, jadi yang dihitung hanya yang tidak tertutup.
          const side = box(window.querySelector('.photo-side')!);
          const covers = side.left < stage.right && side.top > stage.top && side.top < stage.bottom;
          const room = (covers ? side.top : stage.bottom) - stage.top;
          if (covers && image.bottom > side.top + 1) bad.push('tertutup keterangannya');
          if (content.scrollWidth > content.clientWidth) bad.push('melebar');
          if (image.top < stage.top || image.bottom > stage.bottom + 1 || image.left < stage.left || image.right > stage.right + 1) bad.push('keluar panggung');
          // Tanpa bingkai putihnya.
          const { clientWidth, clientHeight, naturalWidth, naturalHeight } = shown;
          if (Math.abs((clientWidth * naturalHeight) / (clientHeight * naturalWidth) - 1) > 0.03) bad.push(`gepeng: ${clientWidth}x${clientHeight}`);
          const bar = box(window.querySelector('.photo-bar')!);
          if (bar.bottom > box(content).bottom + 1) bad.push('tombolnya terpotong');
          if (Math.max(image.width / stage.width, image.height / room) < 0.8) bad.push(`kecil: ${Math.round(image.width)}x${Math.round(image.height)}`);
          if (stage.height < innerHeight * 0.35) bad.push(`panggungnya hanya setinggi ${Math.round(stage.height)}`);
          for (const thumb of window.querySelectorAll('[data-photo-pick]')) {
            if (box(thumb).width < 40 || box(thumb).height < 40) bad.push('gambar kecilnya sulit disentuh');
          }
          return bad;
        }, pick);
        expect(found, `${lang}, gambar ${pick}`).toEqual([]);
      }
    }
  });
}

test('versi ringkas menampilkan semua desain, tanpa JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: PHONE });
  const page = await context.newPage();
  await page.goto('id/ringkas/');
  await expect(page.locator('#galeri figure')).toHaveCount(9);
  await expect(page.locator('#galeri figcaption').filter({ hasText: 'Mengenal IMAHAGI' })).toBeVisible();
  // Semua desainnya tidak boleh memenuhi beberapa layar HP.
  expect((await page.locator('#galeri').boundingBox())!.height).toBeLessThan(844 * 2);
  await context.close();
});
