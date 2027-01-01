import { BLANK, isSolved, push, toward, type Board } from '../../src/lib/slide';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { LOCALES } from '../../src/lib/i18n';

const LAPTOPS = [
  { width: 1366, height: 650 },
  { width: 1440, height: 810 },
  { width: 1920, height: 950 },
];

const win = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const icons = (page: Page) => page.locator('.icons');
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Gadget' });
const globe = (page: Page) => sidebar(page).getByRole('slider', { name: 'Putar bola dunia' });
const pin = (page: Page) => sidebar(page).locator('[data-pin][data-project="kost-for-you"]');
const campus = (page: Page) => sidebar(page).locator('[data-pin][data-open="tentang"]');
/** Terang rata-rata Australia di bola dunia, 0 sampai 255. */
const brightness = async (page: Page) => {
  const ball = sharp(await globe(page).locator('canvas').screenshot());
  const { width, height } = await ball.metadata();
  const part = (x: number, y: number, w: number, h: number) => ({
    left: Math.round(x * width),
    top: Math.round(y * height),
    width: Math.round(w * width),
    height: Math.round(h * height),
  });
  const { channels } = await sharp(await ball.extract(part(0.58, 0.62, 0.14, 0.1)).png().toBuffer()).stats();
  return (channels[0].mean + channels[1].mean + channels[2].mean) / 3;
};

async function goToDesktop(page: Page, lang = 'id') {
  await page.addInitScript(() => {
    sessionStorage.setItem('booted', '1');
    // Balonnya muncul di atas bilah gadget, dan sudah diuji di seeking.spec.ts.
    sessionStorage.setItem('balloon', '1');
  });
  await page.goto(`${lang}/`);
  await page.locator('[data-event="sign-in"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop', { timeout: 10_000 });
}

/** Cuaca buatan, supaya tesnya tidak bergantung pada jaringan. */
async function answerWeather(page: Page, temperature = 30) {
  await page.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: {
        current: { temperature_2m: temperature, weather_code: 2, wind_speed_10m: 8, is_day: 1 },
        daily: {
          time: ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'],
          weather_code: [2, 61, 0, 95],
          temperature_2m_max: [31, 30, 32, 29],
          temperature_2m_min: [24, 23, 24, 22],
        },
      },
    }),
  );
}

/** Karya yang judulnya berada di bagian atas isi jendela Proyek. */
async function expectWorkAtTop(page: Page, slug: string) {
  await expect(win(page, 'Proyek')).toBeVisible();
  await expect
    .poll(() =>
      page.locator(`#proyek-${slug}`).evaluate((work) => {
        const content = work.closest('.window-content')!;
        const [a, b] = [work.getBoundingClientRect(), content.getBoundingClientRect()];
        const atEnd = content.scrollTop + content.clientHeight >= content.scrollHeight - 1;
        return a.top >= b.top - 1 && a.top < b.bottom - 40 && (a.top < b.top + 40 || atEnd);
      }),
    )
    .toBe(true);
}

test.describe('tanpa gerakan', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('berkas di jendela Proyek membuka karyanya, dan bisa dibuka di tab baru', async ({ page }) => {
    await goToDesktop(page);
    await icons(page).getByRole('button', { name: 'Proyek' }).click();
    const work = (name: string) => win(page, 'Proyek').locator('[data-files]').getByRole('link', { name });
    await expect(work('LAero PDF')).toHaveAttribute('href', '/portofolio/id/proyek/laero-pdf/');
    await work('LAero PDF').click();
    await expectWorkAtTop(page, 'laero-pdf');
    await win(page, 'Proyek').getByRole('button', { name: 'Kembali' }).last().click();
    await work('Kost For You: Undip Edition').click();
    await expectWorkAtTop(page, 'kost-for-you');
  });

  test('Versi ringkas adalah tautan', async ({ page }) => {
    await goToDesktop(page);
    await icons(page).getByRole('link', { name: 'Versi ringkas' }).click();
    await expect(page).toHaveURL(/\/id\/ringkas\/$/);
  });

  test('ikon rapi di kisinya: bagian dan aplikasi berkolom sendiri, Tempat Sampah di pojok, dalam semua bahasa', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[0]);
    for (const lang of LOCALES) {
      await goToDesktop(page, lang);
      for (const size of LAPTOPS) {
        await page.setViewportSize(size);
        const problems = () => page.evaluate(() => {
          const box = (one: Element) => one.getBoundingClientRect();
          const [taskbar, sidebar] = [box(document.querySelector('.taskbar')!), box(document.querySelector('.sidebar')!)];
          const group = (name: string) => [...document.querySelectorAll(`.icons [data-group="${name}"]`)].map(box);
          const [sections, apps] = [group('bagian'), group('aplikasi')];
          const trash = box(document.querySelector('.icons [data-icon="sampah"]')!);
          const all = [...sections, ...apps, trash];
          const about = (a: number, b: number) => Math.abs(a - b) <= 1;
          const rows = Math.round((trash.top - sections[0].top) / (sections[1].top - sections[0].top)) + 1;
          const step = (trash.top - sections[0].top) / (rows - 1);
          // Kalau satu kelompok tidak muat di satu kolom, semuanya menyambung.
          const apart = sections.length <= rows && apps.length <= rows;
          const columns = apart ? [sections, apps] : [0, 1, 2, 3].map((i) => [...sections, ...apps].slice(i * rows, (i + 1) * rows)).filter(({ length }) => length);
          return [
            ...columns.flatMap((column, c) =>
              column.flatMap((one, i) =>
                about(one.left, column[0].left) && about(one.top, sections[0].top + i * step) ? [] : [`kolom ${c} ikon ${i} tidak lurus`],
              ),
            ),
            ...columns.slice(1).flatMap((column, c) => (column[0].left >= columns[c][0].right - 1 ? [] : [`kolom ${c + 1} bertumpuk`])),
            ...(all.every(({ bottom, right }) => bottom <= taskbar.top && right <= sidebar.left) ? [] : ['menabrak taskbar atau bilah gadget']),
            ...(sidebar.left - trash.right < trash.width && taskbar.top - trash.bottom < trash.height ? [] : ['Tempat Sampah tidak di pojok']),
          ];
        });
        await expect.poll(problems, `${lang} ${size.width}x${size.height}`).toEqual([]);
      }
    }
  });

  test('karya di bilah bisa diganti, dan membuka karyanya', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    const shown = page.locator('[data-slide][data-current]');
    await expect(shown).toHaveCount(1);
    const first = await shown.locator('strong').innerText();
    await sidebar(page).getByRole('button', { name: 'Karya berikutnya' }).click();
    await expect(shown.locator('strong')).not.toHaveText(first);
    const link = shown.locator('a');
    const slug = (await link.getAttribute('data-project'))!;
    await link.click();
    await expectWorkAtTop(page, slug);
  });

  test('nama lokasi dan titik di bola dunia membuka karyanya', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    await sidebar(page).getByRole('link', { name: /Semarang/ }).click();
    await expectWorkAtTop(page, 'kost-for-you');
    await win(page, 'Proyek').getByRole('button', { name: 'Tutup' }).click();
    await expect(globe(page)).toBeVisible();
    await pin(page).click();
    await expectWorkAtTop(page, 'kost-for-you');
  });

  test('kampus ada di bola dunia, dan namanya membuka Tentang Saya', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    await expect(campus(page)).toBeVisible();
    await sidebar(page).getByRole('button', { name: /Depok.*Universitas Indonesia/ }).click();
    await expect(win(page, 'Tentang Saya')).toBeVisible();
  });

  test('menunjuk nama tempat mendekatkan bola dunia ke sana, lalu kembali lagi', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    await expect(globe(page)).toBeVisible();
    const gap = async () => (await pin(page).boundingBox())!.x - (await campus(page).boundingBox())!.x;
    const far = await gap();
    const place = sidebar(page).getByRole('link', { name: /Semarang/ });

    await place.hover();
    await expect.poll(gap).toBeGreaterThan(far * 4);
    const [ball, dot] = [(await globe(page).boundingBox())!, (await pin(page).boundingBox())!];
    expect(Math.abs(dot.x + dot.width / 2 - ball.x - ball.width / 2)).toBeLessThan(2);
    expect(Math.abs(dot.y + dot.height / 2 - ball.y - ball.height / 2)).toBeLessThan(2);
    await page.mouse.move(600, 300);
    await expect.poll(gap).toBeCloseTo(far, 0);

    // Dengan keyboard juga.
    await place.focus();
    await expect.poll(gap).toBeGreaterThan(far * 4);
  });

  test('Indonesia terang pada siang hari dan gelap pada malam hari', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[1]);
    const seen: number[] = [];
    // Pukul 12.00 dan 24.00 di Jakarta.
    for (const time of ['2026-12-25T05:00:00Z', '2026-12-25T17:00:00Z']) {
      await page.clock.setFixedTime(new Date(time));
      await goToDesktop(page);
      await expect(globe(page)).toBeVisible();
      seen.push(await brightness(page));
    }
    expect(seen[0]).toBeGreaterThan(seen[1] * 1.5);
  });

  test('bola dunia bisa diputar dengan mouse, titiknya ikut, dan hilang di sisi belakang', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    const ball = (await globe(page).boundingBox())!;
    const before = (await pin(page).boundingBox())!;
    const [x, y] = [ball.x + ball.width / 2, ball.y + ball.height * 0.3];

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 30, y, { steps: 4 });
    await page.mouse.up();
    await expect.poll(async () => (await pin(page).boundingBox())!.x - before.x).toBeGreaterThan(15);
    // Memutar bukan mengklik: tidak ada karya yang terbuka.
    await expect(win(page, 'Proyek')).toBeHidden();

    await page.mouse.down();
    await page.mouse.move(x + 30 + ball.width, y, { steps: 6 });
    await page.mouse.up();
    await expect(pin(page)).toBeHidden();
  });

  test('bola dunia yang dipegang saat sedang mendekat kembali ke ukuran penuhnya', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    await expect(globe(page)).toBeVisible();
    const gap = async () => (await pin(page).boundingBox())!.x - (await campus(page).boundingBox())!.x;
    const far = await gap();
    const ball = (await globe(page).boundingBox())!;
    const [x, y] = [ball.x + ball.width / 2, ball.y + ball.height * 0.25];

    await sidebar(page).getByRole('link', { name: /Semarang/ }).hover();
    await expect.poll(gap).toBeGreaterThan(far * 4);
    // Mouse berpindah ke bola dan langsung memutarnya, sebelum bolanya sempat mundur.
    await page.evaluate(
      ([x, y]) => {
        document.querySelector('[data-place][data-project]')!.dispatchEvent(new PointerEvent('pointerleave'));
        const send = (type: string, x: number) =>
          document
            .querySelector('[data-globe]')!
            .dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y }));
        send('pointerdown', x);
        send('pointerup', x);
      },
      [x, y],
    );
    await expect.poll(gap).toBeCloseTo(far, 0);
  });

  test('bola dunia bisa diputar dengan keyboard', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    await globe(page).focus();
    const start = Number(await globe(page).getAttribute('aria-valuenow'));
    await page.keyboard.press('ArrowRight');
    expect(Number(await globe(page).getAttribute('aria-valuenow'))).toBeGreaterThan(start);
    await page.keyboard.press('ArrowLeft');
    expect(Number(await globe(page).getAttribute('aria-valuenow'))).toBe(start);
  });

  test('isi bilah tidak pernah terpotong atau melewati taskbar', async ({ page }) => {
    test.setTimeout(60_000);
    await answerWeather(page);
    const sizes = [...LAPTOPS, { width: 1024, height: 768 }, { width: 1100, height: 700 }, { width: 1440, height: 721 }, { width: 1440, height: 785 }, { width: 1600, height: 790 }, { width: 1280, height: 480 }, { width: 1280, height: 360 }];
    for (const lang of LOCALES) {
      await goToDesktop(page, lang);
      await expect(page.locator('[data-weather]')).toHaveAttribute('data-known', '');
      for (const size of sizes) {
        await page.setViewportSize(size);
        const result = await page.evaluate(() => {
          const bar = document.querySelector('.sidebar')!.getBoundingClientRect();
          const limit = document.querySelector('.taskbar')!.getBoundingClientRect().top;
          const shown = [...document.querySelectorAll<HTMLElement>('.sidebar > *')].filter((gadget) => {
            const box = gadget.getBoundingClientRect();
            return box.width > 0 && box.left < bar.right - 1;
          });
          const problems = shown.flatMap((gadget) => {
            const edge = gadget.getBoundingClientRect();
            const inside = [gadget, ...gadget.querySelectorAll<HTMLElement>('strong, span:not(.pin), a, button, .globe')]
              .filter((part) => part.getClientRects().length > 0 && !part.closest('.clock p, [inert]'))
              .every((part) => {
                const box = part.getBoundingClientRect();
                return box.bottom <= Math.min(limit, bar.bottom, edge.bottom + 1) && box.right <= edge.right + 1;
              });
            return inside ? [] : [gadget.className];
          });
          const reachable = [...document.querySelectorAll<HTMLElement>('.sidebar :is(a, button, [tabindex])')].filter(
            (part) => part.getClientRects().length > 0 && !part.closest('[inert]') && part.getBoundingClientRect().left >= bar.right,
          );
          return { problems, hidden: reachable.map((part) => `${part.getAttribute('aria-label') ?? part.textContent!.trim()} ${part.getBoundingClientRect().left}, bilah ${bar.left}-${bar.right}`), shown: shown.map((gadget) => gadget.classList[1] ?? 'clock') };
        });
        const where = `${lang} ${size.width}x${size.height}`;
        expect(result.problems, where).toEqual([]);
        expect(result.hidden, `${where}: bisa difokus tetapi tidak terlihat`).toEqual([]);
        expect(result.shown, where).toContain('gadget-works');
        if (size.height >= 650) expect(result.shown, where).toEqual(['clock', 'gadget-weather', 'gadget-works', 'gadget-map']);
      }
    }
  });

  test('halaman kedua berisi Bulan dan puzzle, jamnya diam, dan halamannya diingat', async ({ page }) => {
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    const clock = async () => (await page.locator('.clock').boundingBox())!;
    const before = await clock();
    await sidebar(page).getByRole('button', { name: 'Gadget berikutnya' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.gadget-moon')).toBeVisible();
    await expect(page.locator('.gadget-puzzle')).toBeVisible();
    await expect(page.locator('.gadget-weather')).toBeHidden();
    await expect(sidebar(page).getByRole('button', { name: 'Gadget sebelumnya' })).toBeFocused();
    expect(await clock()).toEqual(before);
    await goToDesktop(page);
    await expect(page.locator('.gadget-moon')).toBeVisible();
  });

  test('isi halaman kedua tidak terpotong, dalam semua bahasa', async ({ page }) => {
    test.setTimeout(60_000);
    const sizes = [...LAPTOPS, { width: 1024, height: 768 }, { width: 1100, height: 700 }, { width: 1280, height: 600 }, { width: 1280, height: 360 }];
    for (const lang of LOCALES) {
      await page.setViewportSize(sizes[0]!);
      await goToDesktop(page, lang);
      await page.locator('[data-gadget-page="2"]').dispatchEvent('click');
      await expect(page.locator('[data-moon-phase]')).not.toBeEmpty();
      for (const size of sizes) {
        await page.setViewportSize(size);
        const result = await page.evaluate(() => {
          const limit = document.querySelector('.taskbar')!.getBoundingClientRect().top;
          const shown = [...document.querySelectorAll<HTMLElement>('.sidebar > *')].filter((gadget) => gadget.offsetWidth);
          const cut = shown.flatMap((gadget) => {
            const edge = gadget.getBoundingClientRect();
            return [gadget, ...gadget.querySelectorAll<HTMLElement>('.moon-face, .moon-text > *, input, .puzzle-bar *, .puzzle-board, .puzzle-credit')]
              .filter((part) => part.getClientRects().length > 0)
              .filter((part) => {
                const box = part.getBoundingClientRect();
                return box.bottom > Math.min(limit, edge.bottom + 1) || box.top < edge.top - 1 || box.right > edge.right + 1;
              })
              .map((part) => part.className || part.tagName);
          });
          const face = document.querySelector('.moon-face')!.getBoundingClientRect();
          const text = document.querySelector('.moon-text')!.getBoundingClientRect();
          const touching = face.width > 0 && face.bottom > text.top + 1 && face.right > text.left + 1;
          return { cut, touching, shown: shown.map((gadget) => gadget.classList[1] ?? 'clock') };
        });
        const where = `${lang} ${size.width}x${size.height}`;
        expect(result.cut, where).toEqual([]);
        expect(result.touching, `${where}: tulisan menutupi Bulan`).toBe(false);
        expect(result.shown, where).toEqual(size.height < 500 ? expect.arrayContaining(['gadget-works']) : ['clock', 'gadget-moon', 'gadget-puzzle']);
      }
    }
  });

  test('Bulan mengikuti tanggalnya, dan tanggalnya bisa digeser', async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 24, 12));
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    await page.locator('[data-gadget-page="2"]').click();
    const moon = page.locator('.gadget-moon');
    await expect(moon.locator('[data-moon-day]')).toHaveText('Kamis, 24 Desember');
    await expect(moon.locator('[data-moon-phase]')).toHaveText('Purnama');
    await moon.getByRole('slider').focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    await expect(moon.locator('[data-moon-day]')).toHaveText('Senin, 28 Desember');
    await expect(moon.locator('[data-moon-phase]')).toHaveText('Cembung akhir');
  });

  test('puzzle bisa diselesaikan, lalu menyebut nama tempatnya', async ({ page }) => {
    // Acakan yang tetap, lalu dikembalikan dengan mencari jalan terpendeknya.
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    await page.locator('[data-gadget-page="2"]').click();
    const puzzle = page.locator('.gadget-puzzle');
    await expect(puzzle.locator('[data-puzzle-count]')).toHaveText('Langkah: 0');
    await expect(puzzle.locator('[data-puzzle-title]')).toHaveText('Puzzle geser');
    const board = await puzzle.locator('[data-tile]').evaluateAll((tiles) => {
      const cells: number[] = [];
      tiles.forEach((tile, i) => {
        const { style } = tile as HTMLElement;
        cells[Number(style.getPropertyValue('--y')) * 3 + Number(style.getPropertyValue('--x'))] = i;
      });
      return cells;
    });
    const path = solve(board);
    expect(path.length).toBeGreaterThan(0);
    await puzzle.locator('[data-tile="0"]').focus();
    for (const key of path) await page.keyboard.press(key);
    await expect(puzzle.locator('[data-puzzle-title]')).toHaveText('Bora Bora');
    await expect(puzzle.locator('[data-puzzle-count]')).toHaveText(`Langkah: ${path.length}`);
    await puzzle.getByRole('button', { name: 'Gambar lain' }).click();
    await expect(puzzle.locator('[data-puzzle-title]')).toHaveText('Puzzle geser');
  });

  test('di HP miring bilahnya tidak menutupi ikon walau semua bagian terisi', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    for (const lang of LOCALES) {
      await goToDesktop(page, lang);
      const covered = await page.evaluate(() => {
        const boxes = (selector: string) =>
          [...document.querySelectorAll(selector)].map((part) => part.getBoundingClientRect()).filter(({ width }) => width > 0);
        const gadgets = boxes('.sidebar > *');
        return boxes('.icons li').filter((icon) =>
          gadgets.some((gadget) => icon.right > gadget.left && icon.left < gadget.right && icon.top < gadget.bottom && icon.bottom > gadget.top),
        ).length;
      });
      expect(covered, lang).toBe(0);
      await expect(page.locator('.tray-clock')).toBeVisible();
    }
  });

  test('tanpa WebGL tampil gambar diam dengan titiknya, tanpa galat', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
    });
    await page.setViewportSize(LAPTOPS[1]);
    await goToDesktop(page);
    await expect(page.locator('.gadget-map .globe img')).toBeVisible();
    await expect(page.locator('.gadget-map canvas')).toBeHidden();
    await expect(pin(page)).toBeVisible();
    await expect(globe(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('Tempat Sampah', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  const trash = (page: Page) => win(page, 'Tempat Sampah');
  // Ikonnya di pojok kanan bawah, bisa tertutup jendela pertama.
  const open = (page: Page) => icons(page).getByRole('button', { name: 'Tempat Sampah' }).dispatchEvent('click');

  test('rancangan lama bisa dipilih dan dibandingkan dengan yang sekarang', async ({ page }) => {
    await goToDesktop(page);
    await open(page);
    const picks = trash(page).locator('[data-pick]');
    await expect(picks).toHaveCount(6);
    await picks.nth(1).click();
    await expect(picks.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(picks.nth(0)).toHaveAttribute('aria-pressed', 'false');
    const range = trash(page).getByRole('slider');
    await expect(range).toHaveCount(1);
    await expect(range).toHaveAccessibleName(/Bukit gambar sendiri/);

    const oldPart = () => trash(page).locator('.versus-old:visible').evaluate((image) => getComputedStyle(image).clipPath);
    const half = await oldPart();
    await range.press('End');
    await expect(range).toHaveValue('100');
    expect(await oldPart()).not.toBe(half);
  });

  test('bisa dikosongkan, lalu diurungkan', async ({ page }) => {
    await goToDesktop(page);
    await open(page);
    const picture = icons(page).locator('[data-open="sampah"] img');
    const full = await picture.getAttribute('src');

    await trash(page).getByRole('button', { name: 'Kosongkan' }).click();
    await expect(trash(page).locator('.trash')).toBeHidden();
    await expect(trash(page).getByRole('status')).toContainText('Tempat Sampah sudah kosong.');
    await expect(trash(page).getByRole('button', { name: 'Kosongkan' })).toBeDisabled();
    await expect(picture).not.toHaveAttribute('src', full!);
    await expect.poll(() => picture.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    // Fokus tidak hilang bersama tombolnya.
    const undo = trash(page).getByRole('button', { name: 'Urungkan' });
    await expect(undo).toBeFocused();
    await undo.press('Enter');
    await expect(trash(page).locator('.trash')).toBeVisible();
    await expect(trash(page).getByRole('button', { name: 'Kosongkan' })).toBeEnabled();
    await expect(trash(page).locator('[data-window-content]')).toBeFocused();
    expect(await picture.evaluate((img) => (img as HTMLImageElement).src)).toContain(full!);
  });

  test('tidak ikut daftar bagian', async ({ page }) => {
    await goToDesktop(page);
    await open(page);
    await expect(trash(page).locator('[data-switch="sampah"]')).toHaveCount(0);
    await expect(page.locator('.taskbar').getByRole('button', { name: 'Tempat Sampah' })).toBeVisible();
  });
});

test('gadget cuaca menampilkan cuaca kotanya, ramalan tiga hari, dan sumbernya', async ({ page }) => {
  await answerWeather(page);
  await page.setViewportSize(LAPTOPS[2]);
  await goToDesktop(page);
  const gadget = page.locator('[data-weather]');
  await expect(gadget.locator('[data-degree]')).toHaveText('30°C');
  await expect(gadget.locator('.weather-line [data-kind]')).toHaveText('Berawan');
  await expect(gadget.locator('[data-day]:visible')).toHaveCount(3);
  await expect(gadget.locator('[data-day]').first()).toContainText(/30°\s*23°/);
  await expect(gadget.getByRole('link', { name: 'Open-Meteo.com' })).toBeVisible();
  await expect(gadget.locator('canvas')).toBeVisible();
});

test('tanpa jaringan, gadget cuaca mengatakannya dan tidak menampilkan angka', async ({ page }) => {
  await page.setViewportSize(LAPTOPS[2]);
  await goToDesktop(page);
  const gadget = page.locator('[data-weather]');
  await expect(gadget.locator('.weather-line')).toContainText('Cuaca belum bisa dimuat');
  await expect(gadget.locator('[data-degree]')).toBeEmpty();
  await expect(gadget.locator('[data-day]:visible')).toHaveCount(0);
  await expect(gadget.locator('[data-credit]')).toBeHidden();
});

test('karya bergantian sendiri, dan berhenti saat dijeda', async ({ page }) => {
  await page.setViewportSize(LAPTOPS[1]);
  await goToDesktop(page);
  await page.keyboard.press('Escape');
  await page.mouse.move(600, 300);
  const slug = () => page.locator('[data-slide][data-current] a').getAttribute('data-project');
  const first = await slug();
  await expect.poll(slug, { timeout: 10_000 }).not.toBe(first);
  await sidebar(page).getByRole('button', { name: /^Jeda/ }).click();
  const second = await slug();
  await page.mouse.move(600, 300);
  await page.locator('body').evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.waitForTimeout(7_800);
  expect(await slug()).toBe(second);
});

test('gelembung meletus saat diklik dan tidak menerima fokus', async ({ page }) => {
  await goToDesktop(page);
  await page.keyboard.press('Escape');
  const bubbles = page.locator('.bubbles span');
  expect(await page.locator('.bubbles :is(button, a, [tabindex])').count()).toBe(0);

  /** Gelembung yang benar-benar bisa disentuh sekarang: tidak tertutup ikon atau bilah. */
  const reachable = () =>
    bubbles.evaluateAll((all) => {
      for (const [index, bubble] of all.entries()) {
        const box = bubble.getBoundingClientRect();
        const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
        if (box.width > 20 && document.elementFromPoint(x, y) === bubble) return { index, x, y };
      }
      return null;
    });
  await expect.poll(reachable, { timeout: 15_000 }).not.toBeNull();
  const target = (await reachable())!;
  await page.mouse.click(target.x, target.y);
  const popped = bubbles.nth(target.index);
  await expect(popped).toHaveAttribute('data-popped', '');
  await expect(popped).toHaveCSS('background-image', 'none');
});

/** Tombol panah terpendek sampai gambarnya utuh. */
function solve(start: Board): string[] {
  const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const;
  const seen = new Set([start.join()]);
  let edge: { board: Board; path: string[] }[] = [{ board: start, path: [] }];
  while (edge.length) {
    const done = edge.find(({ board }) => isSolved(board));
    if (done) return done.path;
    edge = edge.flatMap(({ board, path }) =>
      Object.entries(keys).flatMap(([key, [x, y]]) => {
        const cell = toward(board, x, y);
        const next = cell === null ? null : push(board, cell);
        if (!next || seen.has(next.join())) return [];
        seen.add(next.join());
        return [{ board: next, path: [...path, key] }];
      }),
    );
  }
  throw new Error(`tidak bisa diselesaikan: ${start} (kosong di ${start.indexOf(BLANK)})`);
}
