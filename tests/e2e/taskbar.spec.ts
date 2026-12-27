import { expect, test, type Page } from '@playwright/test';

const win = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const box = async (page: Page, name: string) => (await win(page, name).boundingBox())!;
const LANGUAGES = ['id', 'en', 'ja', 'zh', 'es', 'pt', 'hi'];
const LAPTOP = { width: 1366, height: 650 };

async function goToDesktop(page: Page, lang = 'id') {
  await page.addInitScript(() => {
    sessionStorage.setItem('desktop', '1');
    sessionStorage.setItem('balloon', '1');
  });
  await page.goto(`${lang}/`);
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
}

const open = (page: Page, id: string) => page.locator(`.icons [data-open="${id}"]`).dispatchEvent('click');

/** Menyeret bagian judul jendela dari titik tengahnya ke `x, y`. */
async function dragTo(page: Page, name: string, x: number, y: number) {
  const { x: left, y: top, width } = await box(page, name);
  await page.mouse.move(left + width / 2, top + 14);
  await page.mouse.down();
  await page.mouse.move((left + width / 2 + x) / 2, (top + 14 + y) / 2 + 20, { steps: 4 });
  await page.mouse.move(x, y, { steps: 4 });
}

test.use({ viewport: LAPTOP });

test.describe('tanpa gerakan', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' }, timezoneId: 'Asia/Jakarta' });

  test('jam membuka kalender bulan ini, dan bulannya bisa diganti', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-26T21:15:30+07:00') });
    await goToDesktop(page);
    const panel = page.locator('#clock-panel');
    await page.getByRole('button', { name: 'Jam dan kalender' }).click();
    await expect(panel).toContainText('Sabtu, 26 Desember 2026');
    await expect(panel.locator('[aria-current="date"]')).toHaveText('26');
    await expect(panel.locator('[data-clock-time]')).toHaveText(/21\.15\.3\d/);
    await expect(panel.locator('[data-calendar-far]')).toBeHidden();

    await panel.getByRole('button', { name: 'Bulan berikutnya' }).click();
    await expect(panel).toContainText('Januari 2027');
    await expect(panel.locator('[aria-current="date"]')).toHaveCount(0);
    await panel.getByRole('button', { name: 'Januari 2027' }).click();
    await expect(panel).toContainText('Desember 2026');

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(page.locator('#clock-button')).toBeFocused();
  });

  test('kalender dan volume muat di layar, dalam semua bahasa', async ({ page }) => {
    for (const lang of LANGUAGES) {
      await goToDesktop(page, lang);
      for (const name of ['clock', 'volume']) {
        await page.locator(`#${name}-button`).click();
        const problems = await page.locator(`#${name}-panel`).evaluate((panel) => {
          const { left, right, top } = panel.getBoundingClientRect();
          const wide = [...panel.querySelectorAll('*')].filter((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display === 'block');
          return [left < 0 && 'kiri', right > innerWidth && 'kanan', top < 0 && 'atas', ...wide.map((part) => part.className)].filter(Boolean);
        });
        expect(problems, `${lang} ${name}`).toEqual([]);
      }
    }
  });

  test('volume diatur dengan penggeser, dan diingat', async ({ page }) => {
    await goToDesktop(page);
    await page.locator('#volume-button').click();
    const slider = page.getByRole('slider', { name: 'Volume' });
    await expect(slider).toHaveValue('50');
    await slider.fill('80');
    await expect(page.locator('#volume-panel')).toContainText('80%');
    await slider.fill('0');
    await expect(page.locator('#volume-button')).toHaveAttribute('data-muted', '');
    await slider.fill('30');
    await page.reload();
    await page.locator('#volume-button').click();
    await expect(slider).toHaveValue('30');
  });

  test('klik kanan di bilah tugas menyusun jendelanya', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 950 });
    await goToDesktop(page);
    await open(page, 'tentang');
    const arrange = async (name: string) => {
      await page.locator('.tasks').click({ button: 'right', position: { x: 600, y: 20 } });
      await page.getByRole('menuitem', { name }).click();
      await page.waitForTimeout(400);
    };
    await arrange('Jajarkan berdampingan');
    const [first, second] = [await box(page, 'Karya Unggulan'), await box(page, 'Tentang Saya')];
    expect(Math.min(first.x + first.width, second.x + second.width)).toBeLessThanOrEqual(Math.max(first.x, second.x));
    expect(Math.abs(first.width - second.width)).toBeLessThanOrEqual(1);

    await arrange('Susun bertumpuk');
    const [back, front] = [await box(page, 'Karya Unggulan'), await box(page, 'Tentang Saya')];
    expect(back.width).toBeGreaterThan(first.width);
    expect(back.width).toBeCloseTo(front.width, 0);
    expect(Math.abs(back.x - front.x)).toBeLessThan(80);
  });

  test('jendela menempel di tepi layar, dan lepas lagi saat ditarik', async ({ page }) => {
    await goToDesktop(page);
    const before = await box(page, 'Karya Unggulan');
    await dragTo(page, 'Karya Unggulan', 1, 300);
    await expect(page.locator('[data-snap]')).toHaveAttribute('data-snap', 'left');
    await page.mouse.up();
    await expect(page.locator('[data-snap]')).toHaveAttribute('data-snap', '');
    const docked = await box(page, 'Karya Unggulan');
    expect([docked.x, docked.y]).toEqual([0, 0]);
    expect(docked.width).toBeCloseTo(LAPTOP.width / 2, 0);
    expect(docked.height).toBeCloseTo(LAPTOP.height - 48, 0);

    await dragTo(page, 'Karya Unggulan', 700, 200);
    await page.mouse.up();
    expect((await box(page, 'Karya Unggulan')).width).toBeCloseTo(before.width, 0);

    await dragTo(page, 'Karya Unggulan', 700, 1);
    await page.mouse.up();
    await expect(win(page, 'Karya Unggulan')).toHaveAttribute('data-maximized', '');
  });

  test('sudut jendela ditarik untuk mengubah ukurannya', async ({ page }) => {
    await goToDesktop(page);
    const { x, y, width, height } = await box(page, 'Karya Unggulan');
    await page.mouse.move(x + width - 4, y + height - 4);
    await expect(win(page, 'Karya Unggulan')).toHaveCSS('cursor', 'nwse-resize');
    await page.mouse.down();
    await page.mouse.move(x + width - 154, y + height - 84, { steps: 4 });
    await page.mouse.up();
    const after = await box(page, 'Karya Unggulan');
    expect([after.x, after.y]).toEqual([x, y]);
    expect(after.width).toBeCloseTo(width - 150, 0);
    expect(after.height).toBeCloseTo(height - 80, 0);
  });

  test('jendela yang disempitkan tetap terbaca utuh', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 950 });
    await goToDesktop(page);
    await open(page, 'tentang');
    await open(page, 'proyek');
    await page.locator('.tasks').click({ button: 'right', position: { x: 700, y: 20 } });
    await page.getByRole('menuitem', { name: 'Jajarkan berdampingan' }).click();
    await page.waitForTimeout(400);
    for (const id of ['unggulan', 'tentang', 'proyek']) {
      const frame = page.locator(`[data-window="${id}"]`);
      await expect(frame.locator('.nav-pane')).toBeHidden();
      const cut = await frame.evaluate((element) =>
        [...element.querySelectorAll<HTMLElement>('.title-bar h2, .window-content')].filter((part) => part.scrollWidth > part.clientWidth + 1).map((part) => part.className || part.tagName),
      );
      expect(cut, id).toEqual([]);
    }
  });

  test('tumpukan 3D menampilkan semua bagian, dan membuka yang dipilih', async ({ page }) => {
    await goToDesktop(page);
    await page.getByRole('button', { name: 'Semua jendela dalam 3D' }).click();
    const stack = page.getByRole('dialog', { name: 'Semua jendela dalam 3D' });
    await expect(stack).toBeFocused();
    await expect(stack).toContainText('Karya Unggulan');
    const sections = await page.locator('.icons [data-group="bagian"]').count();
    await expect(page.locator('.window.is-card')).toHaveCount(sections);

    await page.keyboard.press('ArrowRight');
    await expect(stack).toContainText('Tentang Saya');
    await page.keyboard.press('Enter');
    await expect(stack).toBeHidden();
    await expect(page.locator('.window.is-card')).toHaveCount(0);
    await expect(win(page, 'Tentang Saya')).toBeVisible();
    await expect(win(page, 'Tentang Saya')).toHaveAttribute('data-active', '');
    // Yang hanya dipinjam gambarnya tidak ikut terbuka.
    await expect(win(page, 'Proyek')).toBeHidden();
    const { x, width } = await box(page, 'Tentang Saya');
    expect(x).toBeGreaterThan(0);
    expect(x + width).toBeLessThan(LAPTOP.width);
  });

  test('Escape menutup tumpukan 3D tanpa mengubah jendelanya', async ({ page }) => {
    await goToDesktop(page);
    const before = await box(page, 'Karya Unggulan');
    await page.getByRole('button', { name: 'Semua jendela dalam 3D' }).click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    await expect(page.locator('.window.is-card')).toHaveCount(0);
    expect(await box(page, 'Karya Unggulan')).toEqual(before);
    await expect(win(page, 'Tentang Saya')).toBeHidden();
  });
});

test.describe('dari benua lain', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' }, timezoneId: 'Europe/London' });

  test('kalender juga menyebut jam di Jakarta', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-26T10:00:00Z') });
    await goToDesktop(page, 'en');
    await page.locator('#clock-button').click();
    await expect(page.locator('[data-calendar-far]')).toHaveText(/05:00 PM.*7/);
  });
});

test('kartu yang diklik di tumpukan 3D menjadi jendela di desktop', async ({ page }) => {
  await goToDesktop(page);
  await expect(win(page, 'Karya Unggulan')).toBeVisible();
  await page.getByRole('button', { name: 'Semua jendela dalam 3D' }).click();
  const front = page.locator('.window.is-card[data-window="unggulan"]');
  await expect.poll(() => front.evaluate((card) => card.style.transform.includes('rotateY(28deg)'))).toBe(true);
  // Kartu kedua mengintip di kiri kartu depan.
  const second = (await page.locator('.window.is-card[data-window="tentang"]').boundingBox())!;
  await page.mouse.click(second.x + 12, second.y + second.height / 2);
  await expect(page.locator('.window.is-card')).toHaveCount(0);
  await expect(win(page, 'Tentang Saya')).toHaveAttribute('data-active', '');
});

test('di HP tidak ada jam, pintasan, dan pemutar kecil, tetapi volume tetap ada', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await goToDesktop(page);
  for (const part of ['.tasks [data-task="lukis"]', '#clock-button', '[data-mini]']) await expect(page.locator(part)).toBeHidden();
  await page.locator('#volume-button').click();
  await expect(page.locator('#volume-panel')).toBeInViewport({ ratio: 1 });
});

test.describe('tombol taskbar', () => {
  const button = (page: Page, id: string) => page.locator(`.tasks [data-task="${id}"]`);
  const visible = (page: Page) => page.locator('[data-window]:visible').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.window));

  test('yang disematkan selalu ada, yang lain hanya selagi jendelanya terbuka', async ({ page }) => {
    await goToDesktop(page);
    const shown = () => page.locator('.tasks button:visible').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.task));
    const pinned = ['unggulan', 'proyek', 'bumi', 'musik', 'akuarium', 'lukis'];
    expect(await shown()).toEqual(pinned);
    await expect(button(page, 'unggulan')).toHaveAttribute('data-running', '');
    await expect(button(page, 'bumi')).not.toHaveAttribute('data-running');

    await open(page, 'kontak');
    await expect.poll(shown).toEqual([...pinned, 'kontak']);
    await button(page, 'bumi').click();
    await expect(win(page, 'Jelajah Bumi')).toBeVisible();
    await win(page, 'Kontak').locator('[data-window-action="close"]').dispatchEvent('click');
    await expect.poll(shown).toEqual(pinned);
  });

  test('klik kanan di tombolnya menutup jendela itu', async ({ page }) => {
    await goToDesktop(page);
    await button(page, 'unggulan').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Tutup Karya Unggulan' }).click();
    await expect(win(page, 'Karya Unggulan')).toBeHidden();
    await expect(button(page, 'unggulan')).toBeVisible();
  });

  test('gambar kecilnya mengintip jendela, membukanya, dan menutupnya', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'proyek');
    await button(page, 'unggulan').hover();
    const preview = page.locator('.task-preview');
    await expect(preview.locator('.preview-picture')).toBeVisible();
    // Menunjuk gambarnya: jendela lain menjadi kaca.
    await preview.locator('.preview-picture').hover();
    await expect(page.locator('.windows [data-window="proyek"]')).toHaveAttribute('data-glass', '');
    await expect(page.locator('.windows [data-window="unggulan"]')).not.toHaveAttribute('data-glass');
    await preview.locator('.preview-picture').click();
    await expect(preview).toBeHidden();
    await expect(page.locator('[data-glass]')).toHaveCount(0);
    await expect(button(page, 'unggulan')).toHaveAttribute('aria-pressed', 'true');

    await page.mouse.move(600, 300);
    await button(page, 'proyek').hover();
    await page.locator('.task-preview > p > button').click();
    await expect(win(page, 'Proyek')).toBeHidden();
    // Yang belum dibuka hanya disebut namanya.
    await page.mouse.move(600, 300);
    await button(page, 'lukis').hover();
    await expect(preview).toHaveText('Lukis');
    await expect(preview.locator('.preview-picture')).toHaveCount(0);
  });

  test('jendela yang digoyang menyisakan dirinya sendiri, digoyang lagi semuanya kembali', async ({ page }) => {
    await goToDesktop(page);
    await open(page, 'proyek');
    await open(page, 'tentang');
    await expect.poll(() => visible(page)).toHaveLength(3);
    const all = await visible(page);
    const { x, y, width } = await box(page, 'Tentang Saya');
    const shake = async () => {
      await page.mouse.move(x + width / 2, y + 14);
      await page.mouse.down();
      for (let i = 1; i <= 7; i++) await page.mouse.move(x + width / 2 + (i % 2 ? 60 : -60), y + 14, { steps: 3 });
      await page.mouse.move(x + width / 2, y + 14);
      await page.mouse.up();
    };
    await shake();
    await expect.poll(() => visible(page)).toEqual(['tentang']);
    await shake();
    await expect.poll(() => visible(page)).toEqual(all);
  });
});
