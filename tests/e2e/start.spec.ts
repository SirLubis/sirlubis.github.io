import { expect, test, type Page } from '@playwright/test';

const LANGUAGES = ['id', 'en', 'ja', 'zh', 'es', 'pt', 'hi'];

const win = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const taskbar = (page: Page) => page.locator('.taskbar');
const task = (page: Page, name: string) => taskbar(page).getByRole('button', { name, exact: true });
const menu = (page: Page) => page.locator('#start-menu');
const results = (page: Page) => menu(page).locator('.start-results li:visible');
const languages = (page: Page) => taskbar(page).getByRole('button', { name: /Pilih bahasa/ });

test.use({ contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1366, height: 650 } });

async function goToDesktop(page: Page, lang = 'id') {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto(`${lang}/`);
  await page.locator('[data-event="sign-in"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
}

async function openStart(page: Page, lang = 'id') {
  await goToDesktop(page, lang);
  await page.locator('#start-button').click();
  await expect(menu(page)).toBeVisible();
}

test.describe('menu Start', () => {
  test('kiri: bagian utama dan karya dengan keterangan, lalu aplikasi', async ({ page }) => {
    await openStart(page);
    const rows = menu(page).locator('.programs li:visible');
    await expect(rows).toHaveText([
      /Karya Unggulan\s*3 karya pilihan/,
      /Tentang Saya\s*Pendidikan dan latar belakang/,
      /Proyek\s*Tujuan, peran, dan hasilnya/,
      /Kontak\s*\S+/,
      /Kost For You: Undip Edition\s*WebGIS pencari kos/,
      /LAero PDF\s*9 alat PDF di browser/,
      /Website Portofolio\s*Website ini, dalam 7 bahasa/,
      'Jelajah Bumi',
      'Pemutar Musik',
      'Akuarium',
      'Lukis',
      'Tebak Letak',
    ]);
    await rows.filter({ hasText: 'LAero PDF' }).getByRole('link').click();
    await expect(win(page, 'Proyek')).toBeVisible();
    await expect(page.locator('#proyek-laero-pdf')).toBeInViewport();
    await expect(menu(page)).toBeHidden();
  });

  test('kanan: perkenalan, bagian lain yang terisi, GitHub, versi ringkas, dan bahasa', async ({ page }) => {
    await openStart(page);
    const side = menu(page).locator('.start-side');
    await expect(side).toContainText('Membuat website dan game, dengan sentuhan geografi.');
    await expect(side.getByRole('button')).toHaveText([/Galeri/, /Keahlian/, /Sertifikat/, /Ganti Latar/, /Matikan/]);
    await expect(side.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', /github\.com/);
    await expect(side.getByRole('link', { name: 'Versi ringkas' })).toHaveAttribute('href', /\/id\/ringkas\/$/);
    await expect(side.locator('.languages a')).toHaveCount(7);
  });

  test('mengetik "python" lalu Enter membuka Kost For You', async ({ page }) => {
    await openStart(page);
    // Tanpa mengeklik kotaknya dulu, seperti menu Start sungguhan.
    await page.keyboard.type('python');
    await expect(results(page)).toHaveText([/Kost For You: Undip Edition/, /Peta Batimetri/]);
    await expect(menu(page).getByRole('status')).toHaveText('Hasil: 2');
    await expect(menu(page).locator('.programs')).toBeHidden();
    await page.keyboard.press('Enter');
    await expect(win(page, 'Proyek')).toBeVisible();
    await expect(page.locator('#proyek-kost-for-you')).toBeInViewport();
    await expect(menu(page)).toBeHidden();
    // Pencarian lama tidak tertinggal saat menunya dibuka lagi.
    await page.locator('#start-button').click();
    await expect(menu(page).getByRole('searchbox')).toHaveValue('');
    await expect(menu(page).locator('.programs')).toBeVisible();
  });

  test('pencarian juga menemukan bagian', async ({ page }) => {
    await openStart(page);
    await page.keyboard.type('keahl');
    await page.keyboard.press('Enter');
    await expect(win(page, 'Keahlian')).toBeVisible();
  });

  test('hasil kosong menampilkan saran yang bisa diklik', async ({ page }) => {
    await openStart(page);
    await page.keyboard.type('rendang');
    await expect(results(page)).toHaveCount(0);
    await expect(menu(page).getByRole('status')).toContainText('Tidak ada yang cocok');
    // Enter tanpa hasil tidak melakukan apa-apa.
    await page.keyboard.press('Enter');
    await expect(menu(page)).toBeVisible();
    await menu(page).getByRole('button', { name: 'Python', exact: true }).click();
    await expect(menu(page)).toBeVisible();
    await expect(menu(page).getByRole('searchbox')).toHaveValue('Python');
    await expect(results(page)).toHaveText([/Kost For You/, /Peta Batimetri/]);
  });

  test('Escape menutup hasil dulu, lalu menu, baru jendela', async ({ page }) => {
    await openStart(page);
    await page.keyboard.type('pdf');
    await page.keyboard.press('ArrowDown');
    await expect(results(page).first().locator('a, button')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu(page).locator('.programs')).toBeVisible();
    await expect(menu(page).getByRole('searchbox')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await expect(page.locator('#start-button')).toBeFocused();
    await expect(win(page, 'Karya Unggulan')).toBeVisible();
  });

  test('panah atas dan bawah memilih dari daftar', async ({ page }) => {
    await openStart(page);
    const rows = menu(page).locator('.programs :is(a, button)');
    await page.keyboard.press('ArrowDown');
    await expect(rows.first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(rows.nth(1)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(menu(page).getByRole('searchbox')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(rows.last()).toBeFocused();
  });

  test('panah dan Escape tidak mengganggu papan ketik Jepang dan Mandarin saat memilih kata', async ({ page }) => {
    await openStart(page, 'ja');
    const input = menu(page).getByRole('searchbox');
    await input.fill('pdf');
    const press = (key: string) =>
      input.evaluate((element, key) => {
        element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, isComposing: true }));
      }, key);
    await press('ArrowDown');
    await expect(input).toBeFocused();
    await press('Escape');
    await expect(input).toHaveValue('pdf');
  });

  test('muat di 1366x650 dengan sembilan bagian terisi, dalam semua bahasa', async ({ page }) => {
    const problems: string[] = [];
    for (const lang of LANGUAGES) {
      await openStart(page, lang);
      const found = await menu(page).evaluate((menu) => {
        // CV satu-satunya bagian tanpa data contoh, jadi barisnya ditiru.
        const others = menu.querySelector('.start-others')!;
        others.append(others.firstElementChild!.cloneNode(true));
        const box = (element: Element) => element.getBoundingClientRect();
        const bad: string[] = [];
        if (box(menu.querySelector('.photo-frame')!).top < 0) bad.push('foto terpotong');
        if (box(menu).bottom > box(document.querySelector('.taskbar')!).top + 1) bad.push('menutupi taskbar');
        const programs = menu.querySelector('.programs')!;
        if (programs.scrollHeight > programs.clientHeight) bad.push('daftar kiri perlu digulir');
        const inner = box(menu);
        const parts = [...menu.querySelectorAll('.start-side > *, .start-side li')];
        for (const part of parts) {
          if (box(part).bottom > inner.bottom || box(part).right > inner.right) bad.push(`keluar: ${part.textContent!.trim()}`);
        }
        for (const text of menu.querySelectorAll<HTMLElement>('a, button, p, strong, small')) {
          if (text.offsetWidth > 0 && text.scrollWidth > text.clientWidth + 1 && getComputedStyle(text).display !== 'inline') {
            bad.push(`terpotong: ${text.textContent!.trim()}`);
          }
        }
        const blocks = [...menu.querySelectorAll('.start-side > *')].map(box);
        blocks.slice(1).forEach((next, i) => {
          if (next.top < blocks[i].bottom - 1) bad.push(`tumpang tindih di urutan ${i + 1}`);
        });
        return bad;
      });
      problems.push(...found.map((problem) => `${lang}: ${problem}`));
    }
    expect(problems).toEqual([]);
  });

  for (const height of [480, 360]) {
    test(`semua isinya tetap bisa dicapai di layar setinggi ${height}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height });
      await openStart(page);
      expect((await menu(page).boundingBox())!.y).toBeGreaterThanOrEqual(0);
      await expect(menu(page).getByRole('searchbox')).toBeInViewport({ ratio: 1 });
      await menu(page).getByRole('button', { name: 'Matikan' }).click();
      await expect(page.locator('body')).not.toHaveAttribute('data-stage', 'desktop');
    });
  }
});

test.describe('taskbar', () => {
  test('tombol bahasa membuka tujuh bahasa dan tetap di desktop setelah memilih', async ({ page }) => {
    await goToDesktop(page);
    const list = page.locator('#language-menu');
    await expect(list).toBeHidden();
    await expect(languages(page)).toContainText('ID');
    await languages(page).click();
    await expect(languages(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(list.getByRole('link')).toHaveCount(7);
    await expect(list.getByRole('link').last()).toBeInViewport({ ratio: 1 });
    await expect(list.getByRole('link').first()).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(languages(page)).toBeFocused();
    await expect(win(page, 'Karya Unggulan')).toBeVisible();

    await languages(page).click();
    await list.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/portofolio\/en\/$/);
    await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
  });

  test('hanya satu menu yang terbuka pada satu waktu', async ({ page }) => {
    await openStart(page);
    await languages(page).click();
    await expect(menu(page)).toBeHidden();
    await expect(page.locator('#language-menu')).toBeVisible();
    await page.locator('#start-button').click();
    await expect(page.locator('#language-menu')).toBeHidden();
    await expect(menu(page)).toBeVisible();
  });

  test('nama jendela di taskbar tidak terpotong selama ruangnya cukup, dalam semua bahasa', async ({ page }) => {
    for (const lang of LANGUAGES) {
      await goToDesktop(page, lang);
      const cut = await page.locator('.tasks button').evaluateAll((buttons) =>
        buttons.flatMap((button) => {
          // Satu per satu, seperti saat hanya jendela itu yang terbuka.
          for (const other of buttons) {
            (other as HTMLElement).hidden = other !== button;
            other.toggleAttribute('data-running', other === button);
          }
          const name = button.querySelector('span')!;
          return name.scrollWidth > name.clientWidth ? [name.textContent] : [];
        }),
      );
      expect(cut, lang).toEqual([]);
    }
  });

  test('banyak jendela terbuka tidak mendorong isi taskbar keluar', async ({ page }) => {
    for (const width of [1366, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await goToDesktop(page);
      for (const icon of await page.locator('.icons [data-open]').all()) {
        await icon.dispatchEvent('click');
      }
      await expect(page.locator('.tasks button:visible')).toHaveCount(13);
      const layout = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        const buttons = [...document.querySelectorAll('.tasks button:not([hidden])')];
        return {
          start: box('#start-button').width,
          tray: box('.tray').right,
          gap: box('.tray').left - box('.tasks').right,
          narrowest: Math.min(...buttons.map((button) => button.getBoundingClientRect().width)),
        };
      });
      expect(layout.start, String(width)).toBeGreaterThanOrEqual(48);
      expect(layout.tray, String(width)).toBeLessThanOrEqual(width);
      expect(layout.gap, String(width)).toBeGreaterThanOrEqual(0);
      expect(layout.narrowest, String(width)).toBeGreaterThanOrEqual(40);
    }
  });
});

test.describe('pratinjau jendela', () => {
  const preview = (page: Page) => page.locator('.task-preview');

  test('muncul saat tombolnya ditunjuk, hilang saat mouse pergi', async ({ page }) => {
    await goToDesktop(page);
    await task(page, 'Karya Unggulan').hover();
    await expect(preview(page)).toBeVisible();
    await expect(preview(page)).toContainText('Karya Unggulan');
    const box = (await preview(page).boundingBox())!;
    expect(box.width).toBeLessThan(320);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(650 - 48);

    // Salinannya hanya untuk mata: tidak ada id ganda, jendela kedua, atau fokus.
    const duplicates = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map(({ id }) => id);
      return ids.filter((id, i) => ids.indexOf(id) !== i);
    });
    expect(duplicates).toEqual([]);
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(preview(page)).toHaveAttribute('aria-hidden', 'true');
    await expect(preview(page).locator('.window')).toHaveAttribute('inert', '');
    await expect(preview(page).locator('button').first()).toHaveAttribute('tabindex', '-1');

    await page.mouse.move(600, 300);
    await expect(preview(page)).toBeHidden();
  });

  test('juga untuk jendela yang diperkecil, dan hilang saat diklik', async ({ page }) => {
    await goToDesktop(page);
    await win(page, 'Karya Unggulan').getByRole('button', { name: 'Perkecil' }).click();
    await task(page, 'Karya Unggulan').hover();
    await expect(preview(page).locator('.cover-stage img').first()).toBeVisible();
    await task(page, 'Karya Unggulan').click();
    await expect(preview(page)).toBeHidden();
    await expect(win(page, 'Karya Unggulan')).toBeVisible();
  });

  test('tidak ada di HP', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await goToDesktop(page);
    await task(page, 'Karya Unggulan').hover();
    await page.waitForTimeout(800);
    await expect(preview(page)).toBeHidden();
  });
});

test.describe('HP', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('menu Start selebar layar, pencarian di atas daftar', async ({ page }) => {
    await openStart(page);
    const box = (await menu(page).boundingBox())!;
    expect(box.width).toBeGreaterThan(370);
    expect(box.y).toBeGreaterThanOrEqual(0);
    const search = (await menu(page).getByRole('searchbox').boundingBox())!;
    const first = (await menu(page).locator('.programs li').first().boundingBox())!;
    expect(search.y).toBeLessThan(first.y);
    await menu(page).getByRole('searchbox').fill('pdf');
    await expect(results(page).first()).toBeInViewport({ ratio: 1 });
  });

  test('pintasan taskbar disembunyikan, tombol bahasa tetap ada', async ({ page }) => {
    await goToDesktop(page);
    await expect(taskbar(page).getByRole('link')).toHaveCount(0);
    await languages(page).click();
    const list = (await page.locator('#language-menu').boundingBox())!;
    expect(list.x).toBeGreaterThanOrEqual(0);
    expect(list.x + list.width).toBeLessThanOrEqual(390);
  });
});
