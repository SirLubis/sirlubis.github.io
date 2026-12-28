import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';
import { roomReady } from './room';

const stage = (page: Page) => page.locator('body');
const power = (page: Page) => page.getByRole('button', { name: 'Nyalakan', exact: true });
const screen = (page: Page) => page.locator('[data-screen="power"]');
const sheet = (page: Page) => screen(page).getByRole('link', { name: 'Lihat versi ringkas' });
const clock = (page: Page) => screen(page).getByRole('button', { name: 'Putar jam 12 jam, siang jadi malam' });
const thermometer = (page: Page) => screen(page).getByRole('button', { name: 'Suhu dan cuaca di luar' });
const lamp = (page: Page) => screen(page).getByRole('button', { name: 'Lampu meja' });
const curtain = (page: Page) => screen(page).getByRole('button', { name: 'Tutup gordennya' });
const speaker = (page: Page) => screen(page).getByRole('button', { name: /suara$/ });

/** Jam perangkat pengunjung. Hitungan waktu lain di halaman tetap berjalan. */
const at = (page: Page, hour: number, minute = 0) =>
  page.clock.setFixedTime(new Date(2026, 11, 25, hour, minute, 10));

test('posternya tetap membuka versi ringkas walaupun kertasnya gagal digambar', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  await page.goto('id/');
  await roomReady(page);
  await page.evaluate(() => {
    CanvasRenderingContext2D.prototype.getImageData = () => {
      throw new Error('Kanvasnya diblokir');
    };
  });
  await sheet(page).hover();
  await sheet(page).click({ noWaitAfter: true });
  await expect(page).toHaveURL(/\/id\/ringkas\/$/);
  expect(errors).toEqual([]);
});

test('ruangan dan posternya diseret: tidak ada bayangan gambar dari browser', async ({ page }) => {
  await page.goto('id/');
  await roomReady(page);
  await page.evaluate(() => {
    window.addEventListener('dragstart', (event) => {
      document.body.dataset.dragged = `${document.body.dataset.dragged ?? ''}${event.defaultPrevented ? 'dicegah ' : 'terseret '}`;
    });
  });
  const poster = (await sheet(page).boundingBox())!;
  const casing = await onScreen(page, 1150, 1450);
  for (const [x, y] of [casing, [poster.x + poster.width / 2, poster.y + poster.height / 2]] as const) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y + 40, { steps: 8 });
    await page.mouse.move(5, 5);
    await page.mouse.up();
  }
  await expect(stage(page)).toHaveAttribute('data-dragged', 'dicegah dicegah ');
});

/** Letak sebuah titik foto meja (4240 x 2400 piksel) di layar. */
const onScreen = (page: Page, x: number, y: number) =>
  page.locator('.room').evaluate(
    (room, [x, y]) => {
      const box = room.getBoundingClientRect();
      const scale = box.width / 4240;
      return [box.x + x * scale, box.y + y * scale] as const;
    },
    [x, y],
  );

async function clickPhoto(page: Page, x: number, y: number): Promise<void> {
  await page.mouse.click(...(await onScreen(page, x, y)));
}

/**
 * Tulisan yang terpotong, tertutup, atau keluar dari tempatnya, dan benda yang keluar layar.
 * `scrolls`: halamannya boleh digulir ke bawah.
 */
function layoutProblems(page: Page, scrolls: boolean): Promise<string[]> {
  return page.evaluate(async (scrolls) => {
    await document.fonts.ready;
    const problems: string[] = [];
    const get = (selector: string) => document.querySelector<HTMLElement>(`.power ${selector}`)!;
    const page = document.documentElement;
    if (page.scrollWidth > innerWidth || (!scrolls && page.scrollHeight > innerHeight)) {
      problems.push(`halaman bisa digulir: ${page.scrollWidth}x${page.scrollHeight}`);
    }

    const height = scrolls ? page.scrollHeight : innerHeight;
    /** Di layar tegak monitornya terlalu kecil, jadi yang tampak hanya nama di posternya. */
    const printed = get('.room-name').offsetWidth <= 1;
    const outside = ({ left, right, top, bottom }: DOMRect) =>
      left < 0 || right > innerWidth || top + scrollY < -4 || bottom + scrollY > height;
    if (outside(get('.sheet-paper').getBoundingClientRect())) problems.push('lembaran keluar layar');
    const light = get('.power-light').getBoundingClientRect();
    if (light.top + light.height / 2 + scrollY > height - 4) problems.push('tombol Power di luar layar');

    // Di layar yang besar semua benda ini ada di layar.
    if (innerHeight > 480 && innerWidth / innerHeight < 2.3) {
      for (const item of ['.wall-clock', '.thermometer']) {
        if (outside(get(item).getBoundingClientRect())) problems.push(`${item} keluar layar`);
      }
    }

    const lead = printed ? '.sheet-lead' : '.room-lead';
    const noLead = getComputedStyle(get(lead)).display === 'none';
    /** Jendela kecil yang tidak setinggi HP: posternya pendek, jadi tanpa perkenalan. */
    const short = innerHeight <= 480 || (innerWidth <= 560 && innerWidth / innerHeight > 5 / 8);
    if (noLead && !short) problems.push('perkenalannya hilang');
    /** Laptop yang diperbesar 400%: monitornya di luar layar. */
    const noMonitor = innerWidth <= 480 && innerWidth / innerHeight > 27 / 25;
    // Isi posternya berurutan dari atas, dan berhenti sebelum ajakan di tepi bawahnya.
    const label = get('.sheet-label');
    for (const part of document.querySelectorAll<HTMLElement>('.sheet-paper > :not(.sheet-label)')) {
      if (part.offsetHeight && part.offsetTop + part.offsetHeight > label.offsetTop + 1) {
        problems.push(`isi poster menimpa ajakannya: ${part.textContent!.trim().slice(0, 20)}`);
      }
    }
    // Pinggir kanan lembarannya tidak menutupi casing.
    const print = get('.sheet-paper').getBoundingClientRect();
    get('.sheet').scrollIntoView({ block: 'nearest' });
    for (let part = 0.05; part < 1; part += 0.1) {
      for (let x = print.x; x < print.right; x += 2) {
        const stack = document.elementsFromPoint(x, print.y + print.height * part);
        if (['.sheet', '.power-button'].every((item) => stack.some((element) => element.closest(item)))) {
          problems.push('lembaran menutupi casing');
          [x, part] = [Infinity, 1];
        }
      }
    }
    scrollTo(0, 0);

    for (const [selector, owner] of [
      [printed ? '.sheet-name' : 'h1', printed ? '.sheet' : '.room-name'],
      [lead, printed ? '.sheet' : '.room-name'],
      ['.room-hint', '.room-glass'],
      ['.sheet-label', '.sheet'],
    ]) {
      if ((selector === lead && noLead) || (selector === '.room-hint' && noMonitor)) continue;
      const text = get(selector);
      // Tulisannya miring mengikuti dindingnya, jadi yang diukur tiap hurufnya.
      const node = [...text.childNodes].find((child) => child instanceof Text && child.data.trim()) as Text;
      const letters = () =>
        [...node.data].flatMap((_, i) => {
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const box = range.getBoundingClientRect();
          return box.width ? [box] : [];
        });
      if (!letters().length) problems.push(`${selector} hilang`);
      if (letters().some(outside)) problems.push(`${selector} keluar layar`);
      if (text.scrollWidth > text.offsetWidth + 1) problems.push(`${selector} terlalu lebar`);
      const rows = printed ? 3 : 2;
      if (/h1|name/.test(selector) && text.offsetHeight > parseFloat(getComputedStyle(text).lineHeight) * (rows + 0.1)) {
        problems.push(`nama lebih dari ${rows} baris`);
      }
      if (owner !== '.sheet') {
        // Isinya tidak melebihi layar monitornya, atau tempat nama di posternya.
        const box = text.parentElement!;
        const last = [...box.children].findLast((child) => (child as HTMLElement).offsetHeight) as HTMLElement;
        const end = box.offsetHeight - parseFloat(getComputedStyle(box).paddingBottom);
        if (last.offsetTop + last.offsetHeight > end + 1) problems.push(`${selector} tidak muat`);
        continue;
      }

      text.scrollIntoView({ block: 'nearest' });
      const seen = letters().every(({ x, y, width, height }) =>
        document.elementFromPoint(x + width / 2, y + height / 2)?.closest(owner),
      );
      if (!seen) problems.push(`${selector} terpotong atau tertutup`);
      scrollTo(0, 0);
    }
    return problems;
  }, scrolls);
}

test.describe('tata letak', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const [width, height] of [
    [1366, 650],
    [1440, 810],
    [1920, 950],
    [1920, 700],
    [1024, 768],
    [960, 870],
    [900, 844],
    [820, 1106],
    [768, 1024],
    [636, 674],
    [500, 600],
    [430, 932],
    [390, 844],
    // HP yang bilah alamatnya sedang tampil.
    [390, 664],
    [375, 553],
    [360, 800],
    [360, 620],
    [320, 568],
    [844, 390],
    [780, 360],
    [667, 375],
    // HP miring dengan bilah alamat, dan jendela yang sangat pipih.
    [844, 340],
    [1280, 520],
    [2560, 950],
    // Laptop yang halamannya diperbesar 400%.
    [320, 256],
    [341, 162],
  ]) {
    test(`semua tulisan muat dan tidak tertutup di ${width}x${height}, semua bahasa`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const problems: Record<string, string[]> = {};
      for (const lang of LOCALES) {
        await page.goto(`${lang}/`);
        const found = await layoutProblems(page, height < 300 || width === 500);
        if (found.length) problems[lang] = found;
      }
      expect(problems).toEqual({});
    });
  }
});

// Sudut kaca monitor di foto, searah jarum jam dari kiri atas.
const GLASS = [
  [2261.5, 594],
  [3028, 528],
  [3069, 1124],
  [2324, 1231],
];

for (const [width, height] of [
  [1440, 810],
  [900, 844],
]) {
  test(`benda menempel tepat pada fotonya di ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('id/');
    await roomReady(page);
    await page.addStyleTag({ content: '.room > :not(picture) { visibility: hidden !important; }' });
    const [cx, cy] = [0, 1].map((axis) => GLASS.reduce((sum, corner) => sum + corner[axis], 0) / 4);
    // Kacanya gelap dan bingkainya terang, jadi titik di kedua sisi tepinya mudah dibedakan.
    const around = (reach: number) =>
      Promise.all(GLASS.map(([x, y]) => onScreen(page, cx + (x - cx) * reach, cy + (y - cy) * reach)));
    const shown = ([x, y]: readonly [number, number]) => x > 0 && x < width && y > 0 && y < height;
    const [glass, frame] = [(await around(0.96)).filter(shown), (await around(1.05)).filter(shown)];
    expect(Math.min(glass.length, frame.length)).toBe(4);

    const png = (await page.screenshot({ scale: 'css', animations: 'disabled' })).toString('base64');
    const brightness = await page.evaluate(
      async ({ png, points }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${png}`;
        await image.decode();
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
        context.drawImage(image, 0, 0);
        return points.map(([x, y]) => {
          const [r, g, b] = context.getImageData(Math.round(x), Math.round(y), 1, 1).data;
          return Math.round((r + g + b) / 3);
        });
      },
      { png, points: [...glass, ...frame] },
    );
    for (const value of brightness.slice(0, glass.length)) expect(value, 'kaca').toBeLessThan(70);
    for (const value of brightness.slice(glass.length)) expect(value, 'bingkai').toBeGreaterThan(85);
  });
}

test('layar lebar dan layar tegak masing-masing hanya memuat gambarnya', async ({ browser }) => {
  for (const [viewport, wanted, other] of [
    [{ width: 1440, height: 810 }, ['meja', 'cahaya', 'jendela', 'kertas', 'lembar'], ['meja-tegak', 'cahaya-tegak', 'jendela-tegak', 'kertas-hp', 'lembar-hp']],
    [{ width: 390, height: 844 }, ['meja-tegak', 'cahaya-tegak', 'jendela-tegak', 'kertas-hp', 'lembar'], ['meja', 'cahaya', 'jendela', 'kertas', 'lembar-hp']],
    [{ width: 768, height: 1024 }, ['meja-tegak', 'cahaya-tegak', 'jendela-tegak', 'kertas', 'lembar-hp'], ['meja', 'cahaya', 'jendela', 'kertas-hp', 'lembar']],
  ] as const) {
    const page = await browser.newPage({ viewport });
    const loaded: string[] = [];
    page.on('response', (response) => loaded.push(response.url()));
    await page.goto('id/');
    await roomReady(page);
    const has = (name: string) => loaded.some((url) => url.includes(`/${name}.`));
    expect(wanted.filter((name) => !has(name)), 'belum dimuat').toEqual([]);
    expect(other.filter(has), 'tidak perlu dimuat').toEqual([]);
    await page.close();
  }
});

test('tombol dayanya, muka casing, dan monitornya menyalakan komputer', async ({ page }) => {
  for (const [part, x, y] of [
    ['tombol daya', 1633, 1592],
    ['muka casing', 1180, 1000],
    ['kaki casing', 1400, 1760],
    ['monitor', 2640, 900],
  ] as const) {
    await page.goto('id/');
    await clickPhoto(page, x, y);
    await expect(stage(page), part).toHaveAttribute('data-stage', 'boot');
  }
});

test('dinding dan benda lain di meja tidak menyalakan komputer', async ({ page }) => {
  await page.goto('id/');
  for (const [x, y] of [
    [600, 1450],
    [1040, 1000],
    [1900, 900],
    [1395, 372],
    [3500, 230],
    [900, 1150],
    [1668, 260],
    [2700, 1700],
    [1100, 2000],
  ]) {
    await clickPhoto(page, x, y);
  }
  await expect(stage(page)).toHaveAttribute('data-stage', 'power');
});

test('Tab menuju tombol Power, poster, lalu benda lain, dengan garis fokus yang terlihat', async ({ page }) => {
  await page.goto('id/');
  for (const [item, ring] of [
    [power(page), '.power-button'],
    [sheet(page), '.sheet'],
    [clock(page), '.wall-clock'],
    [thermometer(page), '.thermometer'],
    [lamp(page), '.lamp-switch'],
    [speaker(page), '.speaker'],
  ] as const) {
    const outline = () => page.locator(ring).evaluate((element) => getComputedStyle(element, '::after').outlineStyle);
    expect(await outline()).toBe('none');
    await page.keyboard.press('Tab');
    await expect(item).toBeFocused();
    expect(await outline()).toBe('solid');
  }
  // Yang tertutup benda lain memakai garis di dalamnya, supaya tetap terlihat.
  for (const name of ['Tutup gordennya', 'Ketuk sampul CD ini', /^Ketik apa saja/, /^Klik mouse ini/, 'Hilangkan belang di layarnya']) {
    const item = screen(page).getByRole('button', { name });
    await expect(item).toHaveCSS('box-shadow', 'none');
    await page.keyboard.press('Tab');
    await expect(item).toBeFocused();
    await expect(item).toHaveCSS('box-shadow', /inset/);
  }
});

test('benda yang diklik mouse tidak bergaris saat papan ketik ditekan, dan spasinya tetap untuk nama', async ({ page }) => {
  await page.goto('id/');
  const curtain = page.locator('.curtain-pull');
  await expect(page.locator('.room')).toHaveClass(/has-curtain/);
  // Di sela atas jendelanya, yang tidak tertutup benda lain.
  const box = (await curtain.boundingBox())!;
  for (const item of ['gorden', '.wall-clock', '.lamp-switch', '.speaker']) {
    if (item === 'gorden') await page.mouse.click(box.x + box.width / 2, Math.max(box.y, 0) + 40);
    else await page.locator(item).first().click();
    await page.keyboard.press('Shift');
    expect(await page.evaluate(() => document.querySelector('.room :focus-visible')?.className ?? ''), item).toBe('');
  }
  await expect(curtain).toHaveAccessibleName('Buka gordennya');
  await page.keyboard.type('Budi S');
  await expect(page.locator('.room-hint')).toHaveText('> Budi S');
  await expect(curtain).toHaveAccessibleName('Buka gordennya');
});

test.describe('lembaran versi ringkas', () => {
  const compact = /\/id\/ringkas\/$/;
  const flying = (page: Page) => page.locator('.power.is-leaving .sheet-flight');
  /** Halamannya sudah diambil saat posternya ditunjuk, untuk disalin. Yang ditahan hanya perpindahannya. */
  const hold = (page: Page, answer?: number) =>
    page.route(compact, (route) => {
      if (!route.request().isNavigationRequest()) return route.continue();
      return answer ? route.fulfill({ status: answer }) : undefined;
    });
  /**
   * Lembarannya disiapkan begitu ditunjuk. Selagi ruangannya masih disiapkan, itu bisa lebih lama daripada
   * kliknya, dan versi ringkasnya langsung terbuka tanpa terbang.
   */
  const pointAt = async (page: Page) => {
    await roomReady(page);
    await sheet(page).hover();
    await expect(page.locator('.page-copy')).toBeAttached();
    await page.waitForLoadState('networkidle');
  };

  for (const way of ['klik', 'Enter']) {
    test(`${way}: lembarannya terbang, lalu versi ringkas terbuka sekali`, async ({ page }) => {
      const opened: string[] = [];
      page.on('request', (request) => {
        if (request.isNavigationRequest() && compact.test(request.url())) opened.push(request.url());
      });
      await page.goto('id/');
      await pointAt(page);
      const flight = flying(page).waitFor({ state: 'attached' });
      if (way === 'klik') await sheet(page).dblclick();
      else await sheet(page).press('Enter');
      await flight;
      await expect(page).toHaveURL(compact);
      expect(opened).toHaveLength(1);

      await page.goBack();
      await expect(flying(page)).toHaveCount(0);
      await expect(sheet(page)).toBeVisible();
    });
  }

  for (const [width, height] of [
    [1440, 810],
    [1920, 700],
    [636, 674],
    [390, 844],
    [844, 390],
  ]) {
    test(`mendarat tepat di halamannya di ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      // Jawaban 204: browser tetap di halaman ini, jadi akhir penerbangannya bisa dipotret.
      await hold(page, 204);
      await page.goto('id/');
      await pointAt(page);
      await Promise.all([
        page.waitForRequest((request) => compact.test(request.url()) && request.isNavigationRequest()),
        sheet(page).click({ noWaitAfter: true }),
      ]);
      const landed = await page.screenshot({ scale: 'css' });

      const target = await page.context().newPage();
      await target.setViewportSize({ width, height });
      await target.goto('id/ringkas/', { waitUntil: 'networkidle' });
      // Tumpukan jendela karyanya baru masuk setelah halamannya terbuka.
      await target.addStyleTag({ content: '.flips { visibility: hidden }' });
      const page2 = await target.screenshot({ scale: 'css' });
      const difference = await target.evaluate(
        async (shots) => {
          const [a, b] = await Promise.all(
            shots.map(async (png) => {
              const image = new Image();
              image.src = `data:image/png;base64,${png}`;
              await image.decode();
              const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
              // Diperkecil dulu: yang dibandingkan letaknya, bukan ketajamannya.
              context.drawImage(image, 0, 0, image.width / 4, image.height / 4);
              return context.getImageData(0, 0, image.width / 4, image.height / 4).data;
            }),
          );
          return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
        },
        [landed, page2].map((png) => png.toString('base64')),
      );
      expect(difference).toBeLessThan(4);
    });
  }

  test('ada di tempatnya lagi saat halaman dipulihkan dari ingatan browser', async ({ page }) => {
    // Browser uji selalu memuat ulang halaman, jadi pemulihannya ditirukan.
    await hold(page);
    await page.goto('id/');
    await pointAt(page);
    await sheet(page).click({ noWaitAfter: true });
    await expect(flying(page)).toHaveCount(1);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await expect(flying(page)).toHaveCount(0);
    await expect(sheet(page)).toBeVisible();
  });

  test('fotonya gagal dimuat: halamannya tetap terbuka, tanpa lembaran terbang', async ({ page }) => {
    await page.route(/\/ringkas\.\w+\.webp/, (route) => route.abort());
    await page.goto('id/');
    await page.evaluate(() => {
      new MutationObserver(() => sessionStorage.setItem('terbang', '1')).observe(document.querySelector('.power')!, {
        attributeFilter: ['class'],
      });
    });
    await sheet(page).click();
    await expect(page).toHaveURL(compact);
    expect(await page.evaluate(() => sessionStorage.getItem('terbang'))).toBeNull();
  });

  test('Ctrl+klik membuka tab baru', async ({ page, context }) => {
    await page.goto('id/');
    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      sheet(page).click({ modifiers: ['ControlOrMeta'] }),
    ]);
    await expect(tab).toHaveURL(compact);
    await expect(flying(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/id\/$/);
  });

  test.describe('tanpa JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('tetap membuka versi ringkas', async ({ page }) => {
      await page.goto('id/');
      await sheet(page).click();
      await expect(page).toHaveURL(compact);
    });
  });
});

/** Apakah potretnya berubah dalam 400 ms. */
async function moves(page: Page, selector: string): Promise<boolean> {
  const first = await page.locator(selector).screenshot();
  await page.waitForTimeout(400);
  return !(await page.locator(selector).screenshot()).equals(first);
}

test('pohon di jendela bergoyang', async ({ page }) => {
  await page.goto('id/');
  await roomReady(page);
  await expect.poll(() => moves(page, '.room-view')).toBe(true);
});

/** Warna rata-rata daerah foto `x, y, lebar, tinggi` di layar, 0 sampai 255. */
async function colorOf(page: Page, [x, y, width, height]: readonly [number, number, number, number]) {
  const [left, top] = await onScreen(page, x, y);
  const [right, bottom] = await onScreen(page, x + width, y + height);
  const clip = { x: left, y: top, width: right - left, height: bottom - top };
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const context = new OffscreenCanvas(1, 1).getContext('2d')!;
    context.drawImage(image, 0, 0, 1, 1);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return { red, green, blue, light: (red + green + blue) / 3 };
  }, png);
}
/** Langit di jendela, dinding di dekat lampu meja, dan dinding di sebelah poster. */
const SKY = [2500, 60, 200, 60] as const;
const LAMP_WALL = [3440, 480, 120, 120] as const;
const WALL = [1020, 300, 100, 200] as const;

test.describe('suasana menurut jam pengunjung', () => {
  test.use({ viewport: { width: 1440, height: 810 } });

  test('siang terang, malam gelap dan hangat dengan lampu meja menyala', async ({ page }) => {
    await at(page, 12);
    await page.goto('id/');
    await roomReady(page);
    await expect(lamp(page)).toHaveAttribute('aria-pressed', 'false');
    const day = [await colorOf(page, SKY), await colorOf(page, WALL)];
    expect(day[0].blue).toBeGreaterThan(200);
    expect(day[1].light).toBeGreaterThan(180);

    await at(page, 21);
    await page.reload();
    await roomReady(page);
    await expect(lamp(page)).toHaveAttribute('aria-pressed', 'true');
    const night = [await colorOf(page, SKY), await colorOf(page, WALL)];
    expect(night[0].light).toBeLessThan(60);
    expect(night[1].light).toBeLessThan(150);
    expect(night[1].red).toBeGreaterThan(night[1].blue * 1.3);
  });

  test('senja: langitnya jingga di bawah', async ({ page }) => {
    await at(page, 18);
    await page.goto('id/');
    await roomReady(page);
    const low = await colorOf(page, [3000, 220, 60, 40]);
    expect(low.red).toBeGreaterThan(low.blue * 1.2);
  });

  test('lampu meja bisa dipadamkan dan dinyalakan', async ({ page }) => {
    await at(page, 21);
    await page.goto('id/');
    await roomReady(page);
    await expect.poll(async () => (await colorOf(page, LAMP_WALL)).green).toBeGreaterThan(110);
    await clickPhoto(page, 3480, 230);
    await expect(lamp(page)).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await colorOf(page, LAMP_WALL)).green).toBeLessThan(90);
    await lamp(page).press('Enter');
    await expect(lamp(page)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await colorOf(page, LAMP_WALL)).green).toBeGreaterThan(110);
    await expect(stage(page)).toHaveAttribute('data-stage', 'power');
  });

  test('jarum jam menunjuk waktu sebenarnya, dan memutarnya mengganti siang dengan malam', async ({ page }) => {
    await at(page, 14, 30);
    await page.goto('id/');
    await roomReady(page);
    const hand = (name: string) =>
      clock(page).locator(`[data-hand="${name}"]`).last().evaluate((element) => (element as SVGElement).style.rotate);
    const hands = async () => [await hand('hour'), await hand('minute')];
    await expect.poll(hands).toEqual(['75deg', '181deg']);

    await clickPhoto(page, 1395, 372);
    await expect.poll(async () => (await hands())[0]).not.toBe('75deg');
    await expect.poll(hands).toEqual(['75deg', '181deg']);
    await expect.poll(async () => (await colorOf(page, SKY)).light).toBeLessThan(60);
    await expect(lamp(page)).toHaveAttribute('aria-pressed', 'true');

    await clock(page).press('Enter');
    await expect.poll(async () => (await colorOf(page, SKY)).blue).toBeGreaterThan(200);
    await expect(lamp(page)).toHaveAttribute('aria-pressed', 'false');
  });

  test('monitor memberi tahu kegunaan benda yang ditunjuk', async ({ page }) => {
    await page.goto('id/');
    await roomReady(page);
    const hint = screen(page).locator('.room-hint');
    await expect(hint).toHaveText('Tekan tombol daya untuk masuk');
    for (const [x, y, text] of [
      [3480, 230, 'Lampu meja'],
      [1395, 372, 'Putar jam 12 jam, siang jadi malam'],
      [1668, 260, 'Suhu dan cuaca di luar'],
      [1900, 900, 'Matikan suara'],
      [600, 600, 'Lihat versi ringkas'],
    ] as const) {
      await page.mouse.move(...(await onScreen(page, x, y)));
      await expect(hint).toHaveText(text);
    }
    await page.mouse.move(...(await onScreen(page, 600, 1500)));
    await expect(hint).toHaveText('Tekan tombol daya untuk masuk');
  });

  test('speakernya mematikan suara', async ({ page }) => {
    await page.goto('id/');
    await clickPhoto(page, 1900, 900);
    await expect(speaker(page)).toHaveAccessibleName('Nyalakan suara');
    await expect(screen(page).locator('.room-hint')).toHaveText('Nyalakan suara');
  });
});

test('tanpa WebGL ruangannya tetap seperti di foto, tanpa sakelar lampu', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl2' ? null : Reflect.apply(original, this, [type, ...rest]);
    } as typeof original;
  });
  await at(page, 21);
  await page.goto('id/');
  await roomReady(page);
  await expect(screen(page).locator('.lamp-switch')).toBeHidden();
  expect((await colorOf(page, WALL)).light).toBeGreaterThan(180);
  await sheet(page).click();
  await expect(page).toHaveURL(/\/ringkas\/$/);
});

test.describe('gerakan dikurangi', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('jam diputar dan lampu dinyalakan tanpa gerakan', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 810 });
    await at(page, 12);
    await page.goto('id/');
    await roomReady(page);
    await clock(page).click();
    expect((await colorOf(page, SKY)).light).toBeLessThan(60);
    await expect(lamp(page)).toHaveAttribute('aria-pressed', 'true');
  });

  test('ruangannya diam, dan lembarannya langsung membuka versi ringkas', async ({ page }) => {
    await page.goto('id/');
    await roomReady(page);
    await expect(curtain(page)).toBeVisible();
    await page.mouse.move(100, 400);
    const first = await screen(page).screenshot();
    await page.mouse.move(1200, 600);
    await page.waitForTimeout(400);
    expect((await screen(page).screenshot()).equals(first)).toBe(true);

    await page.evaluate(() => {
      new MutationObserver(() => sessionStorage.setItem('masuk', '1')).observe(document.querySelector('.power')!, {
        attributeFilter: ['class'],
      });
    });
    await sheet(page).click();
    await expect(page).toHaveURL(/\/id\/ringkas\/$/);
    expect(await page.evaluate(() => sessionStorage.getItem('masuk'))).toBeNull();
  });
});

test.describe('HP', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('tombolnya bisa disentuh', async ({ page }) => {
    await page.goto('id/');
    await power(page).tap();
    await expect(stage(page)).toHaveAttribute('data-stage', 'boot');
  });
});

test.describe('nama yang diketik di meja', () => {
  test('disapa saat menyala dan di Selamat datang, lalu login seperti biasa', async ({ page }) => {
    await page.goto('id/');
    await page.keyboard.type('rafie nasir', { delay: 20 });
    await expect(page.locator('.room-hint')).toHaveText('> rafie nasir');
    await expect(page.locator('.room-enter')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('body')).toHaveAttribute('data-stage', 'boot');
    await expect(page.locator('.boot .tube-name')).toHaveText('Halo, Rafie Nasir');
    await expect(page.locator('body')).toHaveAttribute('data-stage', 'login');
    await expect(page.locator('.login .site-title')).toHaveText('Portofolio');
    await page.getByRole('button', { name: /^Masuk/ }).click();
    await expect(page.locator('.message')).toHaveText('Selamat datang, Rafie Nasir');
  });

  test('tanpa nama, tulisannya seperti biasa', async ({ page }) => {
    await page.goto('id/');
    await page.getByRole('button', { name: 'Nyalakan', exact: true }).click();
    await expect(page.locator('.boot .tube-name')).toHaveText('Portofolio');
    await expect(page.locator('.message')).toHaveText('Selamat datang');
  });

  test('nama yang panjang tetap muat satu baris', async ({ page }) => {
    for (const size of [{ width: 390, height: 844 }, { width: 1366, height: 650 }]) {
      await page.setViewportSize(size);
      await page.goto('id/');
      await page.evaluate(() => sessionStorage.clear());
      await page.reload();
      await page.keyboard.type('wwwwwwwwwwwwwwwwwwwwww', { delay: 5 });
      await page.keyboard.press('Enter');
      const { left, right } = await page.locator('.boot .tube-name').evaluate((name) => {
        const range = document.createRange();
        range.selectNodeContents(name);
        const { left, right } = range.getBoundingClientRect();
        return { left, right };
      });
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(size.width);
    }
  });

  test('tutsnya turun selama ditahan, dan naik lagi saat dilepas', async ({ page }) => {
    await page.goto('id/');
    await page.keyboard.down('a');
    await page.keyboard.down('s');
    await expect(page.locator('.key-down.is-down')).toHaveCount(2);
    await page.keyboard.up('a');
    await page.keyboard.up('s');
    await expect(page.locator('.key-down.is-down')).toHaveCount(0);
  });

  test('di layar sentuh, menyentuh papan ketiknya membuka papan ketik HP', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto('http://localhost:4329/portofolio/id/');
    await page.locator('.keyboard').tap();
    await expect(page.locator('.desk-input')).toBeFocused();
    await page.keyboard.type('Sari');
    await expect(page.locator('.room-hint')).toHaveText('> Sari');
    await page.keyboard.press('Enter');
    await expect(page.locator('.boot .tube-name')).toHaveText('Halo, Sari');
    await context.close();
  });
});
