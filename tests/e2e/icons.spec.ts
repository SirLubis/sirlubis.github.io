import { expect, test, type Page } from '@playwright/test';

// Tanpa gerakan, supaya letaknya bisa langsung diukur.
test.use({ viewport: { width: 1440, height: 810 }, contextOptions: { reducedMotion: 'reduce' } });

const item = (page: Page, id: string) => page.locator(`.icons > [data-icon="${id}"]`);
const center = async (page: Page, id: string) => {
  const { x, y, width, height } = (await item(page, id).boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
};
const shownWindows = (page: Page) => page.locator('[data-window]:visible');

async function goToDesktop(page: Page, lang = 'id') {
  await page.addInitScript(() => {
    sessionStorage.setItem('desktop', '1');
    sessionStorage.setItem('balloon', '1');
  });
  await page.goto(`${lang}/`);
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
  await expect(shownWindows(page)).toHaveCount(0);
}

/** Memegang ikon di tengahnya dan membawanya sejauh `by`, tanpa melepasnya. */
async function carry(page: Page, id: string, by: { x: number; y: number }) {
  const from = await center(page, id);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x / 2, from.y + by.y / 2, { steps: 4 });
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 4 });
}

async function dragTo(page: Page, id: string, x: number, y: number) {
  const from = await center(page, id);
  await carry(page, id, { x: x - from.x, y: y - from.y });
  await page.mouse.up();
}

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

test('ikon yang diseret duduk di kotak kisinya, tidak terbuka, dan tetap di sana setelah dimuat ulang', async ({ page }) => {
  await goToDesktop(page);
  await dragTo(page, 'bumi', 620, 330);
  const put = await center(page, 'bumi');
  expect(near(put, { x: 620, y: 330 })).toBeLessThan(80);
  await expect(shownWindows(page)).toHaveCount(0);
  await expect(page.locator('.icon-ghost, .icon-spot')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
  expect(near(await center(page, 'bumi'), put)).toBeLessThan(2);
  // Satu klik tetap membukanya.
  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
  await item(page, 'bumi').click();
  await expect(page.locator('[data-window="bumi"]')).toBeVisible();
});

test('ikon yang tempatnya direbut menyingkir, dan Escape membatalkan semuanya', async ({ page }) => {
  await goToDesktop(page);
  const [from, taken] = [await center(page, 'kontak'), await center(page, 'galeri')];
  await carry(page, 'kontak', { x: taken.x - from.x, y: taken.y - from.y });
  expect(near(await center(page, 'galeri'), taken)).toBeGreaterThan(60);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(near(await center(page, 'galeri'), taken)).toBeLessThan(2);
  expect(near(await center(page, 'kontak'), from)).toBeLessThan(2);

  await dragTo(page, 'kontak', taken.x, taken.y);
  expect(near(await center(page, 'kontak'), taken)).toBeLessThan(2);
  const spots = await page.locator('.icons > li').evaluateAll((all) => all.map((one) => (one as HTMLElement).style.cssText));
  expect(new Set(spots).size).toBe(spots.length);
});

test('beberapa ikon yang terpilih ikut diseret bersama', async ({ page }) => {
  await goToDesktop(page);
  const names = ['unggulan', 'tentang', 'proyek'];
  const before = await Promise.all(names.map((id) => center(page, id)));
  const last = (await item(page, 'proyek').boundingBox())!;
  // Kotak seleksi dari bawah ikon ketiga ke pojok kiri atas.
  await page.mouse.move(last.x + last.width + 4, last.y + last.height / 2);
  await page.mouse.down();
  await page.mouse.move(3, 3, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.icons [data-picked]')).toHaveCount(3);

  await dragTo(page, 'tentang', before[1]!.x + 420, before[1]!.y);
  const after = await Promise.all(names.map((id) => center(page, id)));
  after.forEach((spot, i) => {
    expect(spot.x - before[i]!.x).toBeGreaterThan(300);
    expect(Math.abs(spot.y - before[i]!.y)).toBeLessThan(2);
  });
});

test('ikon yang dijatuhkan ke Tempat Sampah hilang dari desktop dan bisa dikembalikan', async ({ page }) => {
  await goToDesktop(page);
  const bin = await center(page, 'sampah');
  await dragTo(page, 'galeri', bin.x, bin.y);
  await expect(item(page, 'galeri')).toBeHidden();
  await expect(page.locator('[data-icon-status]')).toContainText('Galeri');
  await page.reload();
  await expect(item(page, 'galeri')).toBeHidden();

  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
  await item(page, 'sampah').click();
  const trash = page.locator('[data-trash-icons]');
  await expect(trash).toContainText('Galeri');
  await trash.getByRole('button', { name: 'Kembalikan Galeri' }).click();
  await expect(item(page, 'galeri')).toBeVisible();
  await expect(trash).toBeHidden();
});

test('dengan keyboard: panah berpindah, Ctrl+panah memindahkan, Delete membuang', async ({ page }) => {
  await goToDesktop(page);
  const at = (id: string) => item(page, id).locator('button, a');
  await at('unggulan').focus();
  await page.keyboard.press('ArrowDown');
  await expect(at('tentang')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(at('musik')).toBeFocused();

  const before = await center(page, 'musik');
  await page.keyboard.press('Control+ArrowRight');
  expect((await center(page, 'musik')).x).toBeGreaterThan(before.x + 60);
  await expect(page.locator('[data-icon-status]')).toHaveText(/Pemutar Musik.*3.*2/);
  await expect(at('musik')).toBeFocused();

  await page.keyboard.press('Delete');
  await expect(item(page, 'musik')).toBeHidden();
  await expect(at('sampah')).toBeFocused();
  // Tempat Sampahnya sendiri tidak bisa dibuang.
  await page.keyboard.press('Delete');
  await expect(item(page, 'sampah')).toBeVisible();
});

test('menu klik kanan mengubah ukuran, mengurutkan, dan mengembalikan susunan ikon', async ({ page }) => {
  await goToDesktop(page);
  const menu = page.locator('[data-context-menu]');
  const choose = async (name: string) => {
    await page.mouse.click(700, 300, { button: 'right' });
    await menu.getByText(name, { exact: true }).click();
    await expect(menu).toBeHidden();
  };
  const picture = item(page, 'proyek').locator('img');
  const first = await item(page, 'proyek').boundingBox();
  const medium = (await picture.boundingBox())!.width;
  await choose('Ikon besar');
  expect((await picture.boundingBox())!.width).toBeGreaterThan(medium * 1.2);
  await choose('Ikon kecil');
  expect((await picture.boundingBox())!.width).toBeLessThan(medium * 0.9);
  await page.reload();
  expect((await picture.boundingBox())!.width).toBeLessThan(medium * 0.9);

  await page.locator('[data-window="unggulan"] [data-window-action="close"]').click();
  await choose('Urutkan menurut nama');
  const names = await page.locator('.icons > li:not([data-icon="sampah"])').evaluateAll((all) =>
    all
      .map((one) => ({ name: one.textContent!.trim(), box: one.getBoundingClientRect() }))
      .sort((a, b) => a.box.left - b.box.left || a.box.top - b.box.top)
      .map(({ name }) => name),
  );
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'id')));

  await choose('Kembalikan susunan awal');
  expect(await item(page, 'proyek').boundingBox()).toEqual(first);
  expect(await page.evaluate(() => localStorage.getItem('ikon'))).toBeNull();
});

test('klik kanan di ikon menawarkan membuka dan membuang ikon itu', async ({ page }) => {
  await goToDesktop(page);
  const menu = page.locator('[data-icon-menu]');
  await item(page, 'keahlian').click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Buka' }).click();
  await expect(page.locator('[data-window="keahlian"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await item(page, 'keahlian').click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Pindahkan ke Tempat Sampah' }).click();
  await expect(item(page, 'keahlian')).toBeHidden();

  // Tempat Sampah tidak bisa dibuang ke dirinya sendiri.
  await item(page, 'sampah').click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Buka' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Pindahkan ke Tempat Sampah' })).toBeHidden();
});

test('penunjuk ikon menyebut isinya setelah ditunjuk sebentar', async ({ page }) => {
  await goToDesktop(page);
  await item(page, 'proyek').hover();
  const tip = page.locator('.infotip');
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText((await page.locator('#tip-proyek').textContent())!);
  const { x, y, width, height } = (await tip.boundingBox())!;
  expect(x + width).toBeLessThanOrEqual(1440);
  expect(y + height).toBeLessThanOrEqual(810);
  await page.mouse.move(700, 300);
  await expect(tip).toBeHidden();
});

test('simpanan yang rusak tidak merusak desktop', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await goToDesktop(page);
  const all = await page.locator('.icons > li').count();
  for (const broken of ['bukan json', 'null', '{"cells":{"bumi":[9999,-9999],"hantu":[1,1]},"trash":["sampah","hantu",3],"size":"raksasa"}']) {
    await page.addInitScript((value) => localStorage.setItem('ikon', value), broken);
    await goToDesktop(page);
    await expect(page.locator('.icons > li:visible')).toHaveCount(all);
    const out = await page.locator('.icons > li').evaluateAll((all) =>
      all.filter((one) => one.getBoundingClientRect().right > innerWidth || one.getBoundingClientRect().left < 0).length,
    );
    expect(out).toBe(0);
  }
  expect(errors).toEqual([]);
});

test.describe('di HP', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('susunannya tetap empat kolom dan tidak bisa diseret', async ({ page }) => {
    await goToDesktop(page);
    const boxes = () => page.locator('.icons > li:visible').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON()));
    const before = await boxes();
    expect(new Set(before.map(({ left }) => Math.round(left))).size).toBe(4);
    await dragTo(page, 'proyek', 60, 600);
    await expect(page.locator('.icon-ghost')).toHaveCount(0);
    expect(await boxes()).toEqual(before);
    expect(await page.evaluate(() => localStorage.getItem('ikon'))).toBeNull();
  });
});

test.describe('jam yang bisa diputar', () => {
  test.use({ timezoneId: 'Asia/Jakarta', contextOptions: { reducedMotion: 'no-preference' } });
  const wheel = (page: Page) => page.getByRole('slider', { name: 'Putar waktu desktop' });
  const opacity = (page: Page) => page.locator('[data-skies]').evaluate((one) => Number(getComputedStyle(one).opacity));

  test('jarumnya diputar: semua jam ikut maju, langitnya menjadi malam, lalu pulang sendiri', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-26T12:00:00+07:00') });
    await goToDesktop(page);
    const { x, y, width, height } = (await wheel(page).boundingBox())!;
    const [middle, radius] = [{ x: x + width / 2, y: y + height / 2 }, width * 0.35];
    const point = (degrees: number) => {
      const a = (degrees * Math.PI) / 180;
      return [middle.x + radius * Math.sin(a), middle.y - radius * Math.cos(a)] as const;
    };
    await page.mouse.move(...point(0));
    await page.mouse.down();
    // Sembilan jam ke depan: tiga perempat putaran.
    for (let degrees = 15; degrees <= 270; degrees += 15) await page.mouse.move(...point(degrees));
    await expect(page.locator('#clock-button time')).toHaveText(/^2[01]\.\d\d$/);
    await expect(wheel(page)).toHaveAttribute('aria-valuetext', /^2[01]\.\d\d$/);
    await expect(page.locator('.desktop')).toHaveAttribute('data-travelling', '');
    await expect.poll(() => opacity(page)).toBe(1);
    expect(await page.locator('[data-skies] > :nth-child(3)').evaluate((one) => getComputedStyle(one).getPropertyValue('--night'))).toBe('1.000');
    await page.mouse.up();

    await page.clock.runFor(8000);
    await expect(page.locator('.desktop')).not.toHaveAttribute('data-travelling');
    await expect(page.locator('#clock-button time')).toHaveText(/^12\.0\d$/);
  });

  test('dengan panah dan Page Up jamnya maju, Home mengembalikannya', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-26T12:00:00+07:00') });
    await goToDesktop(page);
    await wheel(page).focus();
    await page.keyboard.press('PageUp');
    await page.keyboard.press('PageUp');
    await page.keyboard.press('ArrowRight');
    await expect(wheel(page)).toHaveAttribute('aria-valuetext', /^18\.1\d$/);
    await page.keyboard.press('Home');
    await page.clock.runFor(100);
    await expect(wheel(page)).toHaveAttribute('aria-valuetext', /^12\.0\d$/);
    // Tidak mengubah latar pilihan pengunjung.
    expect(await page.locator('.desktop').getAttribute('data-latar')).toBeNull();
  });

  test('foto langitnya baru diunduh setelah jamnya disentuh', async ({ page }) => {
    const photos: string[] = [];
    page.on('request', (request) => {
      if (/senja/.test(request.url())) photos.push(request.url());
    });
    await goToDesktop(page);
    await expect(page.locator('[data-skies]')).toBeHidden();
    const before = photos.length;
    await wheel(page).hover();
    await expect.poll(() => photos.length).toBeGreaterThan(before);
  });
});
