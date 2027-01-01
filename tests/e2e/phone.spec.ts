import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';

const SIZES = [
  [320, 568],
  [360, 620],
  [390, 664],
  [390, 844],
  [430, 932],
  [636, 674],
  [667, 375],
  [640, 360],
] as const;

const body = (page: Page) => page.locator('body');
const desktop = (page: Page) => page.locator('.desktop');
const win = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);
const icon = (page: Page, id: string) => page.locator(`:is(.home-grid, .shelf) [data-open="${id}"]`);
const orb = (page: Page) => page.locator('#phone-orb');
const menu = (page: Page) => page.locator('#start-menu');
const back = (page: Page, id: string) => win(page, id).locator('[data-phone-back]');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function goToLock(page: Page, lang = 'id', hash = '') {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto(`${lang}/${hash}`);
  await expect(body(page)).toHaveAttribute('data-stage', 'login');
}

async function goHome(page: Page, lang = 'id') {
  await page.addInitScript(() => sessionStorage.setItem('desktop', '1'));
  await page.goto(`${lang}/`);
  await expect(body(page)).toHaveAttribute('data-stage', 'desktop');
}

/** Jari yang turun di `from`, lalu bergeser ke atas sejauh `part` tinggi layar. Dilepas setelah `hold`. */
async function swipe(page: Page, part: number, hold: () => Promise<void> = async () => {}) {
  const { width, height } = page.viewportSize()!;
  const [x, y] = [width / 2, height * 0.8];
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(x, y - (height * part * i) / 10);
    await page.waitForTimeout(16);
  }
  // Berhenti sebentar, supaya yang dinilai jaraknya, bukan sentakannya.
  await page.waitForTimeout(160);
  await hold();
  await page.mouse.up();
}

/** Bagian yang keluar layar, terpotong, atau saling menimpa. */
const crowded = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    const found: string[] = [];
    const parts = [...document.querySelectorAll<HTMLElement>(selector)].filter((part) => part.getClientRects().length > 0);
    if (parts.length === 0) found.push('kosong');
    // Yang isinya hanya tulisan diukur selebar tulisannya, bukan kotaknya yang bisa selebar layar.
    const ink = (part: HTMLElement) => {
      const box = part.getBoundingClientRect();
      if (!part.matches('time, .face-time span, .face-weather')) return box;
      const range = document.createRange();
      range.selectNodeContents(part);
      const { left, width } = range.getBoundingClientRect();
      return new DOMRect(left, box.top, width, box.height);
    };
    const boxes = parts.map((part) => ({ name: (part.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24) || part.className, part, box: ink(part) }));
    boxes.forEach(({ name, part, box }, i) => {
      if (box.left < 0 || box.top < 0 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) found.push(`${name} keluar layar`);
      if (part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline') found.push(`${name} terpotong`);
      for (const other of boxes.slice(0, i)) {
        const apart = box.right <= other.box.left + 1 || other.box.right <= box.left + 1 || box.bottom <= other.box.top + 1 || other.box.bottom <= box.top + 1;
        if (!apart) found.push(`${name} menimpa ${other.name}`);
      }
    });
    return found;
  }, selector);

test.describe('layar kunci', () => {
  for (const [width, height] of SIZES) {
    test(`semuanya muat dan tidak bertumpuk di ${width}x${height}, semua bahasa`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      for (const lang of LOCALES) {
        await goToLock(page, lang);
        expect(await crowded(page, '.phone-moon, .phone-lock .face-time time, .phone-lock .face-time span, .lock-who h1, .lock-who p, .lock-open, #lock-language, .lock-bar .sound-button, .lock-bar > a'), lang).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), lang).toBe(true);
      }
    });
  }

  test('digeser ke atas mataharinya terbit mengikuti jari, lalu terbuka', async ({ page }) => {
    await goToLock(page);
    await expect(page.locator('.phone-sky')).toHaveClass(/is-ready/);
    const look = () => page.evaluate(() => ({ dusk: Number(document.querySelector<HTMLElement>('.phone-dusk')!.style.opacity), sun: parseFloat(document.querySelector<HTMLElement>('.phone-sun i')!.style.top) }));
    const night = await look();
    expect(night.dusk).toBe(0);
    await swipe(page, 0.3, async () => {
      const dawn = await look();
      expect(dawn.dusk).toBeGreaterThan(0.6);
      expect(dawn.sun).toBeLessThan(night.sun - 15);
      await expect(body(page)).toHaveAttribute('data-stage', 'login');
    });
    await expect(body(page)).toHaveAttribute('data-stage', 'desktop');
    await expect(page.locator('.phone-day')).toHaveCSS('opacity', '1');
    // Tidak ada yang terbuka sendiri: yang tampil layar utamanya.
    await expect(desktop(page)).not.toHaveAttribute('data-app');
  });

  test('dilepas terlalu cepat, kembali malam', async ({ page }) => {
    await goToLock(page);
    await swipe(page, 0.1);
    await expect(page.locator('.phone-dusk')).toHaveCSS('opacity', '0');
    await expect(body(page)).toHaveAttribute('data-stage', 'login');
  });

  test('tombolnya terbuka dengan ketukan dan dengan Enter, dan tidak lewat layar Selamat datang', async ({ page }) => {
    await goToLock(page);
    const stages = page.evaluate(
      () =>
        new Promise<string[]>((done) => {
          const seen: string[] = [];
          new MutationObserver(() => {
            seen.push(document.body.dataset.stage!);
            if (seen.at(-1) === 'desktop') done(seen);
          }).observe(document.body, { attributeFilter: ['data-stage'] });
        }),
    );
    await page.locator('[data-lock-open]').tap();
    expect(await stages).toEqual(['desktop']);
    await page.reload();
    await page.evaluate(() => sessionStorage.removeItem('desktop'));
    await goToLock(page);
    await page.locator('[data-lock-open]').press('Enter');
    await expect(body(page)).toHaveAttribute('data-stage', 'desktop');
  });

  test('ganti bahasa di sana tetap di layar kunci', async ({ page }) => {
    await goToLock(page);
    await page.locator('#lock-language').click();
    const list = page.locator('#lock-languages');
    await expect(list.locator('a')).toHaveCount(LOCALES.length);
    for (const link of await list.locator('a').all()) await expect(link).toBeInViewport({ ratio: 1 });
    await list.getByRole('link', { name: 'Español' }).click();
    await expect(page).toHaveURL(/\/es\/$/);
    await expect(body(page)).toHaveAttribute('data-stage', 'login');
  });

  test('tautan ke satu karya membuka karyanya begitu kuncinya terbuka', async ({ page }) => {
    await goToLock(page, 'id', '#proyek-laero-pdf');
    await page.locator('[data-lock-open]').click();
    await expect(win(page, 'proyek')).toBeVisible();
    await expect(win(page, 'proyek').getByRole('heading', { name: 'LAero PDF' }).first()).toBeVisible();
    await expect(back(page, 'proyek')).toContainText('Proyek');
  });
});

test.describe('layar utama', () => {
  for (const [width, height] of SIZES) {
    test(`jam, ikon, titik, dan raknya tidak bertumpuk di ${width}x${height}, semua bahasa`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      for (const lang of LOCALES) {
        await goHome(page, lang);
        expect(await crowded(page, '.phone-home .face-time, .phone-home .face-weather, .home-grid .home-icon, .home-dots, .shelf .home-icon, #phone-orb'), lang).toEqual([]);
        const rows = await page.locator('.home-grid li').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
        expect(new Set(rows.slice(0, 4)).size, lang).toBe(1);
        expect(rows.at(-1), lang).toBeGreaterThan(rows[0]!);
      }
    });
  }

  test('halaman keduanya berisi catatan dan karya pertama, dan jamnya mengecil', async ({ page }) => {
    await goHome(page);
    await expect(page.locator('.home-star')).not.toBeInViewport();
    await page.locator('[data-home-dot]').nth(1).click();
    await expect(page.locator('.home-note')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.home-star')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('[data-home-dot]').nth(1)).toHaveAttribute('aria-current', 'true');
    await expect.poll(() => page.locator('.phone-home [data-phone-face]').evaluate((face) => face.style.getPropertyValue('--aside'))).toBe('1');
    await page.locator('.home-star').click();
    await expect(win(page, 'proyek')).toBeVisible();
    await expect(back(page, 'proyek')).toContainText('Proyek');
  });

  test('isi halaman keduanya bisa dilihat utuh di layar pendek', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const [width, height] of [[320, 568], [667, 375]] as const) {
      await page.setViewportSize({ width, height });
      for (const lang of LOCALES) {
        await goHome(page, lang);
        await page.locator('[data-home-dot]').nth(1).click();
        // Jamnya memberi tempat, dan yang tidak terlihat tidak boleh ikut tertekan.
        await expect(page.locator('#phone-clock')).toBeHidden();
        for (const part of ['.home-note', '.home-star']) {
          await page.locator(part).scrollIntoViewIfNeeded();
          await expect(page.locator(part), `${lang} ${width} ${part}`).toBeInViewport({ ratio: 0.98 });
        }
      }
    }
  });

  test('jamnya membuka kalender, dan jarumnya bisa diputar', async ({ page }) => {
    await goHome(page);
    await page.locator('#phone-clock').click();
    const panel = page.locator('#clock-panel');
    await expect(panel).toBeInViewport({ ratio: 1 });
    const time = page.locator('.phone-home [data-clock-time]');
    const before = await time.textContent();
    await panel.getByRole('slider').press('PageUp');
    await expect(time).not.toHaveText(before!);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });

  test('CV di raknya langsung membuka PDF', async ({ page }) => {
    await goHome(page);
    await expect(page.locator('.shelf a')).toHaveAttribute('href', /\.pdf$/);
  });

  test('lagu yang berjalan punya pemutar kecil di layar utama', async ({ page }) => {
    await goHome(page);
    const mini = page.locator('.phone-home .mini-player');
    await expect(mini).toBeHidden();
    await icon(page, 'musik').click();
    await win(page, 'musik').locator('[data-music="toggle"]').click();
    await back(page, 'musik').click();
    await expect(mini).toBeInViewport({ ratio: 1 });
    // Raknya naik lagi begitu pulang dari aplikasi yang memakai seluruh layar.
    await expect.poll(() => crowded(page, '.home-grid .home-icon, .phone-home .mini-player, .home-dots, #phone-orb')).toEqual([]);
    await mini.locator('.mini-title').click();
    await expect(win(page, 'musik')).toBeVisible();
  });
});

test.describe('menu bola bumi', () => {
  for (const [width, height] of SIZES) {
    test(`semua isinya terlihat di ${width}x${height}, semua bahasa`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      for (const lang of LOCALES) {
        await goHome(page, lang);
        await orb(page).click();
        await expect(menu(page)).toBeVisible();
        expect(await crowded(page, '#start-menu .search-box, .start-others button, .start-side > ul:not(.start-others) a, .start-side .languages a, .start-sound input, .start-side .power-buttons button'), lang).toEqual([]);
        expect(await menu(page).evaluate((panel) => panel.scrollHeight - panel.clientHeight), lang).toBeLessThanOrEqual(1);
        for (const event of ['lock', 'restart', 'shut-down']) await expect(menu(page).locator(`[data-event="${event}"]`)).toBeVisible();
        await expect(menu(page).locator('[data-event="sleep"]')).toBeHidden();
      }
    });
  }

  test('mencari sesuatu: hasilnya di atas papan ketik, dan yang dipilih terbuka', async ({ page }) => {
    await goHome(page);
    await orb(page).click();
    await menu(page).getByRole('searchbox').fill('batimetri');
    const first = menu(page).locator('[data-start-results] :is(a, button):visible').first();
    await expect(first).toContainText('Batimetri');
    // Papan ketik HP menutup kira-kira separuh bawah layarnya.
    expect((await first.boundingBox())!.y).toBeLessThan(200);
    await first.click();
    await expect(win(page, 'proyek')).toBeVisible();
    await expect(menu(page)).toBeHidden();
  });

  test('Kunci menurunkan malam, dan aplikasinya masih di tempat setelah dibuka lagi', async ({ page }) => {
    await goHome(page);
    await icon(page, 'lukis').click();
    await expect(win(page, 'lukis')).toBeVisible();
    await back(page, 'lukis').click();
    await orb(page).click();
    await menu(page).locator('[data-event="lock"]').click();
    await expect(body(page)).toHaveAttribute('data-stage', 'login');
    await expect(menu(page)).toBeHidden();
    await expect(page.locator('.phone-dusk')).toHaveCSS('opacity', '0');
    await page.locator('[data-lock-open]').click();
    await expect(body(page)).toHaveAttribute('data-stage', 'desktop');
    await expect(orb(page)).toBeInViewport({ ratio: 1 });
  });

  test('ganti bahasa di sana kembali ke layar utama', async ({ page }) => {
    await goToLock(page);
    await page.locator('[data-lock-open]').click();
    await expect(body(page)).toHaveAttribute('data-stage', 'desktop');
    await orb(page).click();
    await menu(page).getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/en\/$/);
    await expect(body(page)).toHaveAttribute('data-stage', 'desktop');
  });
});

test.describe('aplikasi', () => {
  test('tiap aplikasi memenuhi layar, dan tombol Kembali di kiri atasnya menyebut tujuannya', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await goHome(page);
    const ids = await page.locator(':is(.home-grid, .shelf) [data-open]').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.open!));
    expect(ids.length).toBeGreaterThanOrEqual(11);
    for (const id of ids) {
      await icon(page, id).click();
      await expect(win(page, id)).toBeVisible();
      expect(await win(page, id).evaluate((frame: HTMLElement) => [frame.offsetWidth, frame.offsetHeight]), id).toEqual([390, 844]);
      await expect(back(page, id), id).toBeInViewport({ ratio: 1 });
      await expect(back(page, id)).toHaveText('Beranda');
      expect((await back(page, id).boundingBox())!.x, id).toBeLessThan(16);
      await expect(page.locator('.window:visible')).toHaveCount(1);
      // Game dan alat memakai seluruh layarnya. Bagian portofolio punya bola bumi untuk pulang.
      const tool = ['tebak', 'bumi', 'musik', 'akuarium', 'lukis'].includes(id);
      await expect(orb(page), id).toBeVisible({ visible: !tool });
      await back(page, id).click();
      await expect(desktop(page)).not.toHaveAttribute('data-app');
      await expect(icon(page, id)).toBeFocused();
    }
  });

  test('tombol kembali milik HP naik satu tingkat, sama dengan tombol di kepalanya', async ({ page }) => {
    await goToLock(page);
    await page.locator('[data-lock-open]').click();
    await icon(page, 'proyek').click();
    await win(page, 'proyek').getByRole('link', { name: /LAero PDF/ }).first().click();
    await expect(back(page, 'proyek')).toHaveText('Proyek');
    await page.goBack();
    await expect(back(page, 'proyek')).toHaveText('Beranda');
    await expect(win(page, 'proyek').getByRole('link', { name: /LAero PDF/ }).first()).toBeVisible();
    await page.goBack();
    await expect(desktop(page)).not.toHaveAttribute('data-app');
    await expect(body(page)).toHaveAttribute('data-stage', 'desktop');
    // Menu yang terbuka ditutup dulu.
    await orb(page).click();
    await expect(menu(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => history.state?.phone)).toBe(1);
    await page.goBack();
    await expect(menu(page)).toBeHidden();
    await expect(body(page)).toHaveAttribute('data-stage', 'desktop');
  });

  test('kembali lewat tombol di kepalanya tidak meninggalkan entri riwayat yang harus ditekan dua kali', async ({ page }) => {
    await goToLock(page);
    await page.locator('[data-lock-open]').click();
    for (const id of ['unggulan', 'galeri']) {
      await icon(page, id).click();
      await expect.poll(() => page.evaluate(() => history.state?.phone)).toBe(1);
      await back(page, id).click();
      await expect.poll(() => page.evaluate(() => history.state?.phone ?? 0)).toBe(0);
    }
  });

  test('bola bumi di dalam aplikasi langsung pulang, dan ikon Proyek membuka daftarnya lagi', async ({ page }) => {
    await goHome(page);
    await icon(page, 'proyek').click();
    await win(page, 'proyek').getByRole('link', { name: /LAero PDF/ }).first().click();
    await expect(back(page, 'proyek')).toHaveText('Proyek');
    await orb(page).click();
    await expect(desktop(page)).not.toHaveAttribute('data-app');
    await expect(menu(page)).toBeHidden();
    await icon(page, 'proyek').click();
    await expect(back(page, 'proyek')).toHaveText('Beranda');
  });

  test('tidak ada bilah tugas, ikon desktop, dan gadget laptopnya', async ({ page }) => {
    await goHome(page);
    for (const part of ['.taskbar', '.icons', '.sidebar', '.notes']) await expect(page.locator(part)).toBeHidden();
  });

  test('Escape di papan ketik HP juga naik satu tingkat', async ({ page }) => {
    await goHome(page);
    await icon(page, 'kontak').click();
    await expect(win(page, 'kontak')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(desktop(page)).not.toHaveAttribute('data-app');
  });

  test('HP diputar selagi aplikasinya terbuka: tetap terbuka, di layar lebar maupun tegak', async ({ page }) => {
    await goHome(page);
    await icon(page, 'galeri').click();
    await expect(win(page, 'galeri')).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(win(page, 'galeri')).toBeVisible();
    await expect(page.locator('.taskbar')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(win(page, 'galeri')).toBeVisible();
    await expect(back(page, 'galeri')).toHaveText('Beranda');
    await back(page, 'galeri').click();
    await expect(icon(page, 'galeri')).toBeVisible();
  });

  test('kepala aplikasinya muat di layar 320, semua bahasa', async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 568 });
    for (const lang of LOCALES) {
      await goHome(page, lang);
      for (const id of await page.locator(':is(.home-grid, .shelf) [data-open]').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.open!))) {
        await icon(page, id).click();
        expect(await crowded(page, `[data-window="${id}"] :is([data-phone-back], .title-bar h2)`), `${lang} ${id}`).toEqual([]);
        await back(page, id).click();
        // Riwayatnya mundur sebentar setelahnya, dan itu membatalkan `goto` yang terlalu cepat.
        await page.waitForFunction(() => !window.history.state?.phone);
      }
    }
  });
});
