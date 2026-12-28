import { expect, test, type Page } from '@playwright/test';
import { enter, launch } from './enter';

const LAPTOP = { width: 1366, height: 650 };
const PHONE = { width: 390, height: 844 };

const win = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const game = (page: Page) => win(page, 'Tebak Letak');
const ask = (page: Page) => page.locator('[data-guess-ask]');
const map = (page: Page) => page.locator('[data-guess-map]');
const next = (page: Page) => page.locator('[data-guess-next]');
const menu = (page: Page) => page.getByRole('menu', { name: 'Menu desktop' });
const desktop = (page: Page) => page.locator('.desktop');

test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function goToDesktop(page: Page) {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto('id/');
  await enter(page);
}

async function openGame(page: Page, mode: RegExp | null = /Kota Indonesia/) {
  // Karya Unggulan yang terbuka sendiri bisa menutupi ikonnya.
  await page.keyboard.press('Escape');
  await launch(page, 'tebak');
  if (mode) await game(page).getByRole('button', { name: mode }).click();
}

/** Latar desktopnya benar-benar terunduh, bukan alamat yang berkasnya sudah tidak ada. */
async function backdrop(page: Page, place = desktop(page)): Promise<string> {
  return place.evaluate(async (element) => {
    const url = /url\("(.+?)"\)/.exec(getComputedStyle(element).backgroundImage)![1]!;
    const photo = new Image();
    photo.src = url;
    await photo.decode();
    return url.split('/').pop()!.split('.')[0]!;
  });
}

for (const size of [LAPTOP, PHONE]) {
  test.describe(`Tebak Letak di ${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('lima kota, lalu skor dan skor terbaiknya diingat', async ({ page }) => {
      await goToDesktop(page);
      await openGame(page);
      const names = new Set<string>();
      for (let round = 1; round <= 5; round++) {
        await expect(page.locator('[data-guess-round]')).toHaveText(String(round));
        // Babak kedua dan keempat boleh memakai teka-teki.
        await expect(ask(page)).toHaveText(round % 2 ? /^Di mana .+\? Tunjuk di peta\.$/ : /^Di mana .+\? Tunjuk di peta\.$|. Di mana letaknya\?$/);
        names.add((await ask(page).textContent())!);
        await map(page).click();
        await expect(ask(page)).toHaveText(/meleset [\d.]+ km, nilai [\d.]+$|^Tepat!/);
        await expect(page.locator('[data-guess-flag]')).toBeVisible();
        await next(page).click();
      }
      expect(names.size).toBe(5);
      const total = page.locator('[data-guess-total]');
      await expect(total).toHaveText(/^Skor: [\d.]+$/);
      await expect(page.locator('[data-guess-list] li')).toHaveCount(5);
      const best = await page.locator('[data-guess-best]').textContent();
      await page.locator('[data-guess-again]').click();
      await expect(total).toBeHidden();
      await expect(page.locator('[data-guess-score]')).toHaveText('0');
      expect(await page.evaluate(() => Number(localStorage.getItem('tebak-terbaik')))).toBe(Number(best!.replace(/\D/g, '')));
    });

    test('peta dan bilah statusnya tidak keluar dari jendela', async ({ page }) => {
      await goToDesktop(page);
      await openGame(page);
      const wide = await page.locator('[data-window="tebak"] .window-content').evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(wide).toBe(0);
      const bar = (await page.locator('.guess-bar').boundingBox())!;
      const frame = (await game(page).boundingBox())!;
      expect(bar.x + bar.width).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
      expect(bar.y + bar.height).toBeLessThanOrEqual(frame.y + frame.height + 0.5);
    });
  });
}

test('nama kotanya terlihat utuh di HP, sejauh apa pun tebakannya', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await goToDesktop(page);
  await openGame(page);
  const view = (await page.locator('[data-guess-scroll]').boundingBox())!;
  for (let round = 0; round < 5; round++) {
    await page.mouse.click(view.x + view.width * (round % 2 ? 0.95 : 0.05), view.y + view.height / 2);
    const label = page.locator('[data-guess-flag] b');
    await expect
      .poll(async () => {
        const box = (await label.boundingBox())!;
        return box.x >= view.x && box.x + box.width <= view.x + view.width;
      })
      .toBe(true);
    await next(page).click();
  }
});

test('Tebak Letak bisa dimainkan dengan papan ketik', async ({ page }) => {
  await goToDesktop(page);
  await openGame(page);
  await map(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-guess-aim]')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-guess-status]')).toHaveText(/nilai [\d.]+$/);
  await expect(next(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(map(page)).toBeFocused();
  await expect(ask(page)).toHaveText(/Di mana/);
});

test('enam permainan bisa dipilih, dan rekornya disimpan sendiri-sendiri', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tebak-terbaik-dunia', '4700'));
  await goToDesktop(page);
  await openGame(page, null);
  const modes = game(page).locator('[data-guess-mode]');
  await expect(modes).toHaveCount(6);
  await expect(page.locator('[data-guess-record="dunia"]')).toHaveText('4.700');
  await expect(page.locator('[data-guess-record="dunia"] img')).toHaveAttribute('src', /medali-emas/);
  await expect(page.locator('[data-guess-record="kota"]')).toBeHidden();
  await modes.filter({ hasText: 'Keliling dunia' }).click();
  await expect(page.locator('[data-guess-land="world"]')).toBeVisible();
  await expect(page.locator('[data-guess-land="near"]')).toBeHidden();
  await expect(map(page)).toHaveAttribute('aria-label', /dunia/);
});

for (const size of [LAPTOP, PHONE]) {
  test(`Tebak bendera: menunjuk negaranya, lalu memilih benderanya, di ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await goToDesktop(page);
    await openGame(page, /Tebak bendera/);
    const [flag, options, land] = [page.locator('[data-guess-photo]'), page.locator('[data-guess-option]'), page.locator('[data-guess-shape]')];
    for (let round = 1; round <= 5; round++) {
      if (round % 2) {
        await expect(ask(page)).toHaveText(/^Bendera negara mana ini\?/);
        await expect(flag).toBeVisible();
        expect(await flag.evaluate((image: HTMLImageElement) => image.decode().then(() => image.naturalWidth))).toBe(360);
        await expect(options.first()).toBeHidden();
        await map(page).click();
        await expect(ask(page)).toHaveText(/meleset [\d.]+ km, nilai [\d.]+$|^Tepat/);
      } else {
        const name = /^Yang mana bendera (.+)\?$/.exec((await ask(page).textContent())!)![1]!;
        await expect(flag).toBeHidden();
        await expect(options.first()).toBeFocused();
        // Sebelum dijawab, namanya tidak dibocorkan.
        for (const option of await options.all()) await expect(option).toHaveAccessibleName(/^Bendera \d$/);
        const frame = (await page.locator('[data-window="tebak"] .window-content').boundingBox())!;
        for (const option of await options.all()) {
          const box = (await option.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(frame.x);
          expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
          expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
        }
        await options.nth(round - 2).click();
        await expect(options.filter({ hasText: name })).toHaveClass(/is-right/);
        await expect(page.locator('[data-guess-status]')).toHaveText(new RegExp(`^(Benar!|Belum tepat\\.).+${name}`));
      }
      await next(page).click();
    }
    await expect(page.locator('[data-guess-total]')).toBeVisible();
    await expect(options.first()).toBeHidden();
    await expect(land).toHaveAttribute('d', '');
  });
}

test('petunjuk di pilihan bendera menyisakan dua', async ({ page }) => {
  await goToDesktop(page);
  await openGame(page, /Tebak bendera/);
  await map(page).click();
  await next(page).click();
  await page.locator('[data-guess-hint]').click();
  await expect(page.locator('[data-guess-hint]')).toBeDisabled();
  await expect(page.locator('[data-guess-option]:enabled')).toHaveCount(2);
  const name = /^Yang mana bendera (.+)\?$/.exec((await ask(page).textContent())!)![1]!;
  await page.locator('[data-guess-option]:enabled').first().click();
  // Yang benar tidak pernah ikut disingkirkan.
  await expect(page.locator('[data-guess-option].is-right')).toHaveText(name);
});

test('Campuran berpindah peta dan bisa dimainkan sampai skornya', async ({ page }) => {
  await goToDesktop(page);
  await openGame(page, /Campuran/);
  const maps = new Set<boolean>();
  for (let round = 1; round <= 5; round++) {
    maps.add(await page.locator('[data-guess-land="world"]').isVisible());
    const pick = page.locator('[data-guess-option]').first();
    await ((await pick.isVisible()) ? pick : map(page)).click();
    await next(page).click();
  }
  expect(maps.size).toBe(2);
  await expect(page.locator('[data-guess-list] li')).toHaveCount(5);
});

test('petunjuk melingkari tempatnya, dan jumlahnya terbatas', async ({ page }) => {
  await goToDesktop(page);
  await openGame(page);
  const hint = page.locator('[data-guess-hint]');
  for (const left of [2, 1, 0]) {
    await hint.click();
    await expect(hint).toHaveText(`Petunjuk (${left})`);
    await expect(hint).toBeDisabled();
    const circle = (await page.locator('[data-guess-clue]').boundingBox())!;
    await map(page).focus();
    await page.keyboard.press('Enter');
    const flag = (await page.locator('[data-guess-flag]').boundingBox())!;
    expect(Math.hypot(flag.x + flag.width / 2 - circle.x - circle.width / 2, flag.y + flag.height / 2 - circle.y - circle.height / 2)).toBeLessThan(circle.width / 2 + 1);
    await next(page).click();
  }
  await expect(hint).toBeDisabled();
});

test('foto satelit yang ditebak bisa dilihat di Jelajah Bumi', async ({ page }) => {
  await page.route(/open-meteo/, (route) => route.abort());
  await goToDesktop(page);
  await openGame(page, null);
  // Hanya sebagian fotonya punya tempat di Jelajah Bumi; yang pertama di daftarnya punya.
  await page.evaluate(() => (Math.random = () => 0));
  await game(page).getByRole('button', { name: /Foto satelit/ }).click();
  await expect(page.locator('[data-guess-photo]')).toBeVisible();
  await expect(ask(page)).toHaveText(/^Foto ini diambil di mana/);
  await map(page).click();
  const name = (await page.locator('[data-guess-flag] b').textContent())!;
  await page.locator('[data-guess-visit]').click();
  await expect(win(page, 'Jelajah Bumi')).toBeVisible();
  await expect(page.locator('[data-earth-name]')).toHaveText(name);
});

test('pesawatnya terbang dulu, dan klik kedua melewatinya', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await goToDesktop(page);
  await openGame(page);
  await map(page).click({ position: { x: 20, y: 20 } });
  await expect(page.locator('[data-guess-plane] img')).toBeVisible();
  await expect(next(page)).toBeHidden();
  await map(page).click({ position: { x: 20, y: 20 } });
  await expect(next(page)).toBeVisible();
  await expect(page.locator('[data-guess-plane] img')).toBeHidden();
  await expect(page.locator('[data-guess-round]')).toHaveText('1');
});

test('"Permainan baru" mulai lagi dari babak pertama', async ({ page }) => {
  await goToDesktop(page);
  await openGame(page);
  await map(page).click();
  await next(page).click();
  await expect(page.locator('[data-guess-round]')).toHaveText('2');
  await game(page).getByRole('button', { name: 'Permainan baru' }).click();
  await expect(page.locator('[data-guess-round]')).toHaveText('1');
});

for (const [size, day, night] of [[LAPTOP, 'rumput', 'malam'], [PHONE, 'rumput-hp', 'malam-hp']] as const) {
  test(`latar pilihan dipakai dan diingat di ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await goToDesktop(page);
    // Siangnya di HP adalah pemandangan yang diterbitkan dari layar kuncinya.
    const start = page.locator(size === PHONE ? '#phone-orb' : '#start-button');
    expect(await backdrop(page, size === PHONE ? page.locator('.phone-day') : desktop(page))).toBe(day);
    await start.click();
    await page.locator('.start-menu [data-open="latar"]').click();
    await win(page, 'Ganti Latar').getByRole('button', { name: 'Malam' }).click();
    await expect(desktop(page)).toHaveAttribute('data-latar', 'malam');
    expect(await backdrop(page)).toBe(night);

    await page.reload();
    await expect(desktop(page)).toHaveAttribute('data-latar', 'malam');
    await enter(page);
    await start.click();
    await page.locator('.start-menu [data-open="latar"]').click();
    await win(page, 'Ganti Latar').getByRole('button', { name: 'Siang' }).click();
    await expect(desktop(page)).not.toHaveAttribute('data-latar');
  });
}

test('semua pilihan latar punya gambarnya', async ({ page }) => {
  await goToDesktop(page);
  for (const [name, file] of [['senja', 'senja'], ['aurora', 'aurora'], ['air', 'air'], ['siang', 'rumput']] as const) {
    await page.locator(`[data-wallpaper="${name}"]`).evaluate((button: HTMLElement) => button.click());
    await expect.poll(() => backdrop(page)).toBe(file);
  }
});

test.describe('menu klik kanan', () => {
  test.use({ viewport: LAPTOP });

  test('terbuka di latar kosong, bisa dipakai dengan panah, dan ditutup Escape', async ({ page }) => {
    await goToDesktop(page);
    await page.keyboard.press('Escape');
    await page.mouse.click(700, 200, { button: 'right' });
    await expect(menu(page)).toBeVisible();
    await expect(menu(page).getByRole('menuitem', { name: 'Segarkan' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(menu(page).getByRole('menuitem', { name: 'Versi ringkas' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
  });

  test('membuka jendela, dan tidak keluar dari layar di pojok', async ({ page }) => {
    await goToDesktop(page);
    await page.keyboard.press('Escape');
    // Di kiri Tempat Sampah.
    await page.mouse.click(980, 590, { button: 'right' });
    const box = (await menu(page).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(LAPTOP.width);
    expect(box.y + box.height).toBeLessThanOrEqual(LAPTOP.height);
    await menu(page).getByRole('menuitem', { name: 'Ganti Latar' }).click();
    await expect(win(page, 'Ganti Latar')).toBeVisible();
    await expect(menu(page)).toBeHidden();
  });

  test('di jendela tetap menu browser biasa', async ({ page }) => {
    await goToDesktop(page);
    await win(page, 'Karya Unggulan').click({ button: 'right', position: { x: 300, y: 200 } });
    await expect(menu(page)).toBeHidden();
  });

  test('menyeret di latar memilih ikon yang tersentuh, tanpa menyorot tulisan', async ({ page }) => {
    await goToDesktop(page);
    await page.keyboard.press('Escape');
    await page.mouse.move(900, 90);
    await page.mouse.down();
    await page.mouse.move(30, 330, { steps: 5 });
    await expect(page.locator('.selection')).toBeVisible();
    expect(await page.locator('.icons [data-picked]').count()).toBeGreaterThanOrEqual(3);
    expect(await page.evaluate(() => String(getSelection()))).toBe('');
    await page.mouse.up();
    await expect(page.locator('.selection')).toHaveCount(0);
    await page.mouse.click(900, 300);
    await expect(page.locator('.icons [data-picked]')).toHaveCount(0);
  });
});

test.describe('tumpukan jendela karya di versi ringkas', () => {
  const flips = (page: Page) => page.locator('.flip');

  test('yang di belakang maju dulu, yang paling depan membuka karyanya', async ({ page }) => {
    await page.setViewportSize(LAPTOP);
    await page.goto('id/ringkas/');
    const front = page.locator('.flip[style*="--i: 0"]');
    const first = await front.textContent();
    await page.getByRole('button', { name: 'Tampilkan karya berikutnya' }).click();
    await expect(front).not.toHaveText(first!);
    await expect(page).toHaveURL(/ringkas\/$/);
    await front.click();
    await expect(page).toHaveURL(/proyek\/[a-z-]+\/$/);
  });

  test('tidak menutupi tombol kontak di layar kecil', async ({ page }) => {
    for (const size of [{ width: 320, height: 568 }, { width: 360, height: 620 }, PHONE, { width: 667, height: 375 }, { width: 768, height: 1024 }, LAPTOP]) {
      await page.setViewportSize(size);
      await page.goto('id/ringkas/');
      const clash = await page.evaluate(() => {
        const boxes = (selector: string) => [...document.querySelectorAll(selector)].map((element) => element.getBoundingClientRect());
        const windows = boxes('.flip');
        return boxes('.hero-text .actions a, .hero h1, .hero .seeking').some((a) =>
          windows.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
        );
      });
      expect(clash, `${size.width}x${size.height}`).toBe(false);
    }
  });

  test.describe('tanpa JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('semuanya tautan ke karyanya', async ({ page }) => {
      await page.goto('id/ringkas/');
      const links = await flips(page).evaluateAll((all) => all.map((link) => link.getAttribute('href')));
      expect(links.length).toBeGreaterThan(2);
      for (const link of links) expect(link).toMatch(/\/id\/proyek\/[a-z-]+\/$/);
    });
  });
});

test('folder di Tentang Saya membuka karya sejenis', async ({ page }) => {
  await goToDesktop(page);
  await page.locator('.icons').getByRole('button', { name: 'Tentang Saya' }).click();
  await win(page, 'Tentang Saya').locator('.folders [data-kind="peta"]').click();
  await expect(win(page, 'Proyek')).toBeVisible();
  await expect(win(page, 'Proyek').locator('[data-file] strong').filter({ visible: true })).toHaveText([/^Kost For You/, 'Peta Batimetri', 'Jangkauan Mal Slawi', 'Peta Rawan Banjir']);
});

test.describe('layar Selamat datang', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('desktopnya dilukis lebih dulu di balik login, dan langsung utuh saat masuk di tengah-tengahnya', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
    await page.goto('id/');
    const desktop = page.locator('.desktop');
    await expect(desktop).toHaveClass(/is-rehearsing/);
    // Tidak terlihat dan tidak bisa dijangkau selagi dilukis.
    expect(Number(await desktop.evaluate((element) => getComputedStyle(element).opacity))).toBeLessThan(0.01);
    await expect(desktop).toHaveJSProperty('inert', true);
    await page.locator('[data-event="sign-in"]').click();
    await page.keyboard.press('Space');
    await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
    await expect(desktop).not.toHaveClass(/is-rehearsing/);
    await expect(desktop).toHaveCSS('opacity', '1');
    await expect(page.locator('.is-waiting')).toHaveCount(0);
  });

  for (const way of ['klik', 'tombol'] as const) {
    test(`bisa dilewati dengan ${way}`, async ({ page }) => {
      await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
      await page.goto('id/');
      await page.locator('[data-event="sign-in"]').click();
      await expect(page.locator('body')).toHaveClass(/is-dawning/);
      await page.waitForTimeout(800);
      if (way === 'klik') await page.mouse.click(400, 300);
      else await page.keyboard.press('Space');
      await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop', { timeout: 700 });
    });
  }
});

test('"Kembali" ke pilihan permainan, "Keluar" menutup jendelanya', async ({ page }) => {
  await goToDesktop(page);
  await openGame(page);
  await map(page).click();
  const back = page.locator('[data-guess-back]');
  await expect(back).toHaveAccessibleName('Kembali');
  await back.click();
  await expect(page.locator('[data-guess-menu]')).toBeVisible();
  await expect(back).toBeHidden();
  await expect(game(page).getByRole('button', { name: 'Permainan baru' })).toBeDisabled();
  await game(page).getByRole('button', { name: /Kota Indonesia/ }).click();
  await back.click();
  await expect(page.locator('[data-guess-menu]')).toBeVisible();
  await game(page).getByRole('button', { name: 'Keluar' }).click();
  await expect(game(page)).toBeHidden();
});

test('ditutup dengan X berarti berhenti bermain, diperkecil tidak', async ({ page }) => {
  await goToDesktop(page);
  await openGame(page);
  await map(page).click();
  await next(page).click();
  await expect(page.locator('[data-guess-round]')).toHaveText('2');
  await game(page).locator('[data-window-action="minimize"]').click();
  await expect(game(page)).toBeHidden();
  await page.locator('.taskbar').getByRole('button', { name: 'Tebak Letak' }).click();
  await expect(page.locator('[data-guess-round]')).toHaveText('2');
  await expect(page.locator('[data-guess-menu]')).toBeHidden();

  await game(page).locator('[data-window-action="close"]').click();
  await expect(game(page)).toBeHidden();
  await openGame(page, null);
  await expect(page.locator('[data-guess-menu]')).toBeVisible();
});

test('babak bonus terbang sekali saja, lalu kembali ke skornya', async ({ page }) => {
  await goToDesktop(page);
  await openGame(page);
  for (let i = 0; i < 5; i++) {
    await map(page).click();
    await next(page).click();
  }
  const total = await page.locator('[data-guess-total]').textContent();
  const relief = page.locator('[data-guess] [data-relief]');
  await page.locator('[data-guess-bonus]').click();
  await expect(relief).toBeVisible({ timeout: 15_000 });
  await expect(relief).toHaveAttribute('data-mode', 'fly');
  await expect(relief.locator('[data-relief-count]')).toHaveText('Cincin 0 / 8');
  await expect(page.locator('[data-guess-over]')).toBeVisible();
  await relief.locator('[data-relief-leave]').click();
  await expect(relief).toBeHidden();
  await expect(page.locator('[data-guess-total]')).toHaveText(total!);
  await expect(page.locator('[data-guess-list] li')).toHaveCount(6);
  await expect(page.locator('[data-guess-bonus]')).toBeHidden();
});
