import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';
import { enter, launch, leave } from './enter';
import { roomReady } from './room';

const SCREENS: { name: string; width: number; height: number; touch?: boolean }[] = [
  { name: 'laptop', width: 1366, height: 768 },
  { name: 'HP', width: 375, height: 667 },
];

async function goToDesktop(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem('booted', '1');
    // Balonnya datang dan pergi sendiri, bisa tepat di antara dua gambar layar. Ia diukur di tesnya sendiri.
    sessionStorage.setItem('balloon', '1');
  });
  await page.goto('id/');
  await enter(page);
}

/**
 * Teks yang kontrasnya di bawah 4,5:1. Diukur dari gambar layar: teks dibuat transparan,
 * lalu warnanya dibandingkan dengan piksel di belakangnya (5% terburuk diabaikan).
 * Nama ikon, dan nama akun, tombol, serta pilihan bahasa di login punya garis tepi gelap, dan menurut WCAG garis itu ikut dihitung sebagai latarnya,
 * jadi di sana yang diukur hanya piksel yang menempel pada huruf. Label tombol Power juga begitu:
 * labelnya kecil dan miring, jadi kotak yang mengelilingi tulisannya memuat casing di luar label.
 * Tinta poster di Power ikut digelapkan cahaya ruangan bersama kertasnya, jadi warnanya juga diambil
 * dari gambar layar, saat latar tulisannya diisi warna tintanya.
 * "Selamat datang" juga punya tepi gelap, tetapi tepinya hilang bersama hurufnya. Jadi hurufnya diisi hitam dan putih:
 * piksel yang tidak berubah di sekeliling hurufnya adalah tepinya.
 */
async function lowContrast(page: Page, mayBeEmpty = false): Promise<string[]> {
  const texts = await page.evaluate(() => {
    type Box = [number, number, number, number];
    const found: { text: string; color: string; outlined: boolean; printed: boolean; edged: boolean; box: Box }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || !node.textContent?.trim()) continue;
      if (parent.closest('script, style, .visually-hidden')) continue;
      // Batas yang terlihat: isi jendela yang bisa digulir memotong teksnya.
      let [clipTop, clipBottom] = [0, innerHeight];
      for (let el: Element | null = parent; el; el = el.parentElement) {
        if (getComputedStyle(el).overflowY === 'visible') continue;
        const clip = el.getBoundingClientRect();
        [clipTop, clipBottom] = [Math.max(clipTop, clip.top), Math.min(clipBottom, clip.bottom)];
      }
      // Yang lewat di bawah rak HP masih bisa digulir keluar dari bayangannya.
      const shelf = document.querySelector('.desktop[data-app] > .shelf');
      if (shelf?.getClientRects().length && !shelf.contains(parent)) clipBottom = Math.min(clipBottom, shelf.getBoundingClientRect().top - 16);
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const { x, y, width, height } of range.getClientRects()) {
        const right = Math.min(x + width, innerWidth);
        if (width < 4 || x < 0 || right - x < 4 || y < clipTop || y + height > clipBottom) continue;
        // Terpotong, tertutup sebagian oleh jendela lain, atau sedang tidak tampil.
        const seen = [x + 1, (x + right) / 2, right - 1].every((px) =>
          [y + 1, y + height / 2, y + height - 1].every((py) => {
            const top = document.elementFromPoint(px, py);
            return top && (parent.contains(top) || top.contains(parent));
          }),
        );
        if (!seen) continue;
        found.push({
          text: node.textContent.trim().slice(0, 40),
          color: getComputedStyle(parent).color,
          outlined: parent.matches('.icons .label, .account-text *, .account-go, .login .languages a, .home-icon, .phone-face *, .phone-lock *'),
          printed: parent.matches('.sheet *, .room-name *, .room-glass *'),
          edged: Boolean(parent.closest('.message')),
          box: [Math.ceil(x), Math.ceil(y), Math.floor(right - x), Math.floor(height)],
        });
      }
    }
    return found;
  });
  if (!texts.length && mayBeEmpty) return [];
  expect(texts.length).toBeGreaterThan(0);

  const capture = async () => (await page.screenshot({ scale: 'css', timeout: 15_000 })).toString('base64');
  const edgedOnly = texts.every(({ edged }) => edged);
  let [withText, image] = ['', ''];
  if (!edgedOnly) {
    withText = await capture();
    const style = await page.addStyleTag({ content: '* { color: transparent !important; } .site-title { background: none !important; }' });
    image = await capture();
    await style.evaluate((element) => (element as Element).remove());
  }
  let [ink, black, white] = [image, image, image];
  if (texts.some(({ printed }) => printed)) {
    const fill = async (color: string) => {
      const filled = await page.addStyleTag({ content: `:is(.sheet-name, .sheet-lead, .sheet-heading, .sheet-label, .sheet-work :is(b, i), .room-name :is(h1, p), .room-hint) { background: ${color} !important; }` });
      const shot = await capture();
      await filled.evaluate((element) => (element as Element).remove());
      return shot;
    };
    ink = await fill('currentColor');
    // Selisih keduanya menunjukkan piksel mana yang terisi penuh, tanpa celah tipis di antara dua barisnya.
    [black, white] = [await fill('#000'), await fill('#fff')];
  } else if (edgedOnly) {
    // Hurufnya diisi hitam dan putih, dan hanya dua gambar itu yang diperlukan.
    const fill = async (color: string) => {
      const filled = await page.addStyleTag({ content: `.message { background-image: none !important; background-color: ${color} !important; animation: none !important; }` });
      const shot = await capture();
      await filled.evaluate((element) => (element as Element).remove());
      return shot;
    };
    [black, white] = [await fill('#000'), await fill('#fff')];
    [withText, image, ink] = [black, black, black];
  }

  return page.evaluate(
    async ({ texts, image, withText, ink, black, white }) => {
      const draw = async (png: string) => {
        const bitmap = new Image();
        bitmap.src = `data:image/png;base64,${png}`;
        await bitmap.decode();
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext('2d', { willReadFrequently: true })!;
        context.drawImage(bitmap, 0, 0);
        return context;
      };
      const [background, original, inked, dark, bright] = await Promise.all([image, withText, ink, black, white].map(draw));

      const luminance = (r: number, g: number, b: number) => {
        const [x, y, z] = [r, g, b].map((value) => {
          const c = value / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * x + 0.7152 * y + 0.0722 * z;
      };
      const contrast = (a: number, b: number) =>
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

      return texts.flatMap(({ text, color, outlined, printed, edged, box }) => {
        const [r, g, b] = color.match(/[\d.]+/g)!.map(Number);
        const own = luminance(r, g, b);
        const { data } = background.getImageData(...box);
        const letters = original.getImageData(...box).data;
        const inks = inked.getImageData(...box).data;
        const width = box[2];
        const isLetter = (pixel: number) =>
          [0, 1, 2].some((c) => Math.abs(letters[pixel * 4 + c] - data[pixel * 4 + c]) > 40);
        const touchesLetter = (pixel: number) =>
          [-width, 0, width].some((row) => [-1, 0, 1].some((x) => isLetter(pixel + row + x)));

        // Kotak di sekeliling tulisan yang miring juga memuat piksel di luar daerah yang diisi tinta.
        const [low, high] = [dark, bright].map((shot) => shot.getImageData(...box).data);
        const cover = Array.from({ length: data.length / 4 }, (_, pixel) => high[pixel * 4 + 1] - low[pixel * 4 + 1]);
        const full = cover.reduce((most, value) => Math.max(most, value), 0);
        const isInk = (pixel: number) => full > 0 && cover[pixel] > full * 0.7;
        const near = box[3] > 14 ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
        const onEdge = (pixel: number) =>
          cover[pixel]! < 6 && [-2, -1, 0, 1, 2].some((row) => [-2, -1, 0, 1, 2].some((x) => cover[pixel + row * width + x]! > 200));
        const insideInk = (pixel: number) => near.every((row) => near.every((x) => isInk(pixel + row * width + x)));

        const ratios: number[] = [];
        for (let i = 0; i < data.length; i += 4) {
          if (printed && !insideInk(i / 4)) continue;
          if (outlined && !touchesLetter(i / 4)) continue;
          if (edged) {
            if (onEdge(i / 4)) ratios.push(contrast(own, luminance(low![i]!, low![i + 1]!, low![i + 2]!)));
            continue;
          }
          const letter = printed ? luminance(inks[i], inks[i + 1], inks[i + 2]) : own;
          ratios.push(contrast(letter, luminance(data[i], data[i + 1], data[i + 2])));
        }
        ratios.sort((x, y) => x - y);
        const ratio = ratios[Math.floor(ratios.length * 0.05)] ?? 0;
        return ratio < 4.5 ? [`${text}: ${ratio.toFixed(2)}`] : [];
      });
    },
    { texts, image, withText, ink, black, white },
  );
}

for (const { name, ...viewport } of [...SCREENS, { name: 'HP miring', width: 667, height: 375 }]) {
  test.describe(`kontras teks di ${name}`, () => {
    test.use({ viewport, contextOptions: { reducedMotion: 'reduce' } });

    test('Power pada siang, senja, dan malam, juga saat lampunya padam', async ({ page }) => {
      const lamp = page.locator('.lamp-switch');
      for (const hour of [12, 18, 21]) {
        await page.clock.setFixedTime(new Date(2026, 11, 25, hour));
        await page.goto('id/');
        await roomReady(page);
        expect(await lowContrast(page), `pukul ${hour}`).toEqual([]);
        if ((await lamp.getAttribute('aria-pressed')) === 'false') continue;
        await lamp.dispatchEvent('click');
        expect(await lowContrast(page), `pukul ${hour}, lampu padam`).toEqual([]);
      }
    });

    if (viewport.width <= 767) {
      test('layar kunci, saat malam dan selagi mataharinya terbit', async ({ page }) => {
        await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
        // Panjang tanggalnya menentukan awan mana yang ada di belakangnya, jadi harinya tetap: yang pendek dan yang panjang.
        for (const [lang, date] of LOCALES.flatMap((lang) => [[lang, new Date(2027, 0, 2, 12, 38)], [lang, new Date(2027, 8, 29, 20, 38)]] as const)) {
          await page.clock.setFixedTime(date);
          await page.goto(`${lang}/`, { waitUntil: 'networkidle' });
          await expect(page.locator('body')).toHaveAttribute('data-stage', 'login');
          expect(await lowContrast(page), `${lang}, ${date.toDateString()}`).toEqual([]);
        }
        await page.locator('#lock-language').click();
        expect(await lowContrast(page), 'daftar bahasa').toEqual([]);
      });
    }

    if (viewport.width > 767) test('login dan layar pesan', async ({ page }) => {
      await page.goto('id/');
      await page.getByRole('button', { name: 'Nyalakan', exact: true }).click();
      await expect(page.locator('body')).toHaveAttribute('data-stage', 'login');
      await expect(page.locator('body')).toHaveClass(/has-lake/);
      await page.waitForTimeout(200);
      expect(await lowContrast(page)).toEqual([]);
      for (const account of await page.locator('.account, .account-guest').all()) {
        await account.hover();
        expect(await lowContrast(page), 'akun yang ditunjuk').toEqual([]);
      }
      // Selamat datang hanya lewat sebentar, jadi waktunya dihentikan. Kacanya digambar bersama danaunya.
      await page.evaluate(() => (window.setTimeout = (() => 0) as unknown as typeof window.setTimeout));
      await page.locator('.account').first().click();
      await expect(page.locator('body')).toHaveAttribute('data-stage', 'welcome');
      expect(await lowContrast(page), 'selamat datang').toEqual([]);
      await page.evaluate(() => {
        document.body.dataset.stage = 'shutdown';
        document.querySelector<HTMLElement>('[data-screen="shutdown"]')!.inert = false;
      });
      expect(await lowContrast(page), 'mematikan').toEqual([]);
    });

    test('login tanpa kartu grafis', async ({ page }) => {
      await page.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null;
        sessionStorage.setItem('booted', '1');
      });
      await page.goto('id/', { waitUntil: 'networkidle' });
      await expect(page.locator('body')).toHaveAttribute('data-stage', 'login');
      expect(await lowContrast(page)).toEqual([]);
    });

    test('"Selamat datang" terbaca sepanjang matahari terbit', async ({ page }) => {
      // Mataharinya digambar tanpa kartu grafis di sini, jadi tiap gambar layarnya lama.
      test.slow();
      await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.clock.install();
      await page.goto('id/', { waitUntil: 'networkidle' });
      await page.clock.pauseAt(Date.now() + 60_000);
      // Foto paginya disiapkan di belakang layar login, dan itu butuh waktu sungguhan.
      for (let i = 0; i < 8; i++) {
        await page.clock.runFor(600);
        await page.waitForTimeout(300);
      }
      // Yang diukur pemandangan di belakangnya, bukan saat tulisannya datang dan pergi.
      await page.addStyleTag({ content: '.message { animation: none !important; }' });
      await page.locator('.account').first().evaluate((account: HTMLElement) => account.click());
      for (let ms = 300; ms <= 2100; ms += 300) {
        await page.clock.runFor(300);
        await expect(page.locator('body')).toHaveAttribute('data-stage', 'welcome');
        await expect(page.locator('body')).toHaveClass(/is-dawning/);
        expect(await lowContrast(page), `${ms} ms`).toEqual([]);
      }
    });

    test('tulisan di Power, walaupun gambarnya gagal dimuat', async ({ page }) => {
      const failed: string[] = [];
      page.on('requestfailed', (request) => failed.push(request.url()));
      await page.route(/\/(meja|meja-tegak|lembar|lembar-hp|kertas|kertas-hp|tombol)\./, (route) => route.abort());
      await page.goto('id/');
      await roomReady(page);
      expect(await lowContrast(page)).toEqual([]);
      expect(failed.filter((url) => url.includes('/_astro/'))).toHaveLength(4);
    });
  });
}

for (const { name, touch = false, ...viewport } of [...SCREENS, { name: 'HP miring', width: 844, height: 390, touch: true }]) {
  test.describe(`kontras teks di ${name}`, () => {
    test.use({ viewport, hasTouch: touch, isMobile: touch, contextOptions: { reducedMotion: 'reduce' } });

    if (name !== 'laptop') {
      test('layar utama, menu bola bumi, dan semua aplikasinya', async ({ page }) => {
        await goToDesktop(page);
        expect(await lowContrast(page), 'halaman pertama').toEqual([]);
        await page.locator('[data-home-dot]').nth(1).click();
        expect(await lowContrast(page), 'halaman kedua').toEqual([]);
        await page.locator('[data-home-dot]').first().click();
        await page.locator('#phone-clock').click();
        expect(await lowContrast(page), 'kalender').toEqual([]);
        await page.keyboard.press('Escape');
        await page.locator('#phone-orb').click();
        expect(await lowContrast(page), 'menu').toEqual([]);
        for (const query of ['pdf', 'rendang']) {
          await page.locator('#start-menu').getByRole('searchbox').fill(query);
          expect(await lowContrast(page), `menu: ${query}`).toEqual([]);
        }
        // Yang pertama mengosongkan pencariannya, yang kedua menutup menunya.
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        for (const id of ['galeri', 'unggulan', 'tentang', 'kontak', 'tebak', 'proyek']) {
          await launch(page, id);
          expect(await lowContrast(page), id).toEqual([]);
          if (id === 'proyek') {
            await page.locator('[data-window="proyek"]').getByRole('searchbox').fill('rendang');
            expect(await lowContrast(page), 'hasil kosong').toEqual([]);
          }
          await leave(page, id);
        }
      });
    }

    if (name === 'laptop') test('desktop, jendela, dan menu Start', async ({ page }) => {
      test.setTimeout(90_000);
      await goToDesktop(page);
      await page.keyboard.press('Escape');
      expect(await lowContrast(page)).toEqual([]);
      const icons = ['Galeri', 'Proyek', 'Karya Unggulan', 'Tentang Saya', 'Kontak', 'Tebak Letak', 'Ganti Latar', 'Tempat Sampah'];
      for (const icon of icons) {
        const picture = page.locator('.icons').getByRole('button', { name: icon });
        // Yang tidak punya ikon di desktop dibuka dari menu Start.
        if (!(await picture.isVisible())) await page.getByRole('button', { name: 'Mulai', exact: true }).click();
        const opener = picture.or(page.locator('.start-side').getByRole('button', { name: icon }));
        // Tempat Sampah di pojok bisa tertutup jendela yang sudah terbuka.
        if (icon === 'Tempat Sampah') await opener.dispatchEvent('click');
        else await opener.click();
        expect(await lowContrast(page), icon).toEqual([]);
      }
      await page.locator('.taskbar').getByRole('button', { name: 'Proyek' }).click();
      await page.getByRole('dialog', { name: 'Proyek' }).getByRole('searchbox').fill('rendang');
      expect(await lowContrast(page), 'hasil kosong').toEqual([]);
      await page.getByRole('button', { name: 'Mulai', exact: true }).click();
      expect(await lowContrast(page), 'menu Start').toEqual([]);
      for (const query of ['pdf', 'rendang']) {
        await page.locator('#start-menu').getByRole('searchbox').fill(query);
        expect(await lowContrast(page), `menu Start: ${query}`).toEqual([]);
      }
      await page.locator('.taskbar').getByRole('button', { name: /Pilih bahasa/ }).click();
      expect(await lowContrast(page), 'daftar bahasa').toEqual([]);
    });

    if (name === 'laptop') {
      test('balon "Mencari magang"', async ({ page }) => {
        await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
        await page.goto('id/');
        await page.getByRole('button', { name: /^Masuk/ }).click();
        const balloon = page.locator('[data-balloon]');
        await expect(balloon).toBeVisible();
        // Selama ditunjuk, balonnya tidak pergi.
        await balloon.hover();
        expect(await lowContrast(page)).toEqual([]);
      });
    }

    test('nama ikon dan menu klik kanan di setiap latar', async ({ page }) => {
      await goToDesktop(page);
      await page.keyboard.press('Escape');
      for (const photo of ['senja', 'malam', 'aurora', 'air']) {
        await page.locator(`[data-wallpaper="${photo}"]`).evaluate((button: HTMLElement) => button.click());
        await expect(page.locator('.desktop')).toHaveAttribute('data-latar', photo);
        await page.waitForLoadState('networkidle');
        expect(await lowContrast(page), photo).toEqual([]);
      }
      if (name !== 'laptop') return;
      await page.mouse.click(560, 200, { button: 'right' });
      expect(await lowContrast(page), 'menu klik kanan').toEqual([]);
    });
  });
}

for (const { name, ...viewport } of [
  ...SCREENS,
  { name: 'HP miring', width: 667, height: 375 },
  { name: 'jendela hampir persegi', width: 636, height: 674 },
  { name: 'layar lebar', width: 1920, height: 950 },
]) {
  test.describe(`kontras teks di ${name}`, () => {
    test.use({ viewport, contextOptions: { reducedMotion: 'reduce' } });

    test('versi ringkas dan halaman proyek, dari atas sampai bawah', async ({ page }) => {
      for (const path of ['id/ringkas/', 'id/proyek/kost-for-you/']) {
        await page.goto(path);
        const bottom = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < bottom; y += viewport.height * 0.8) {
          await page.evaluate((y) => scrollTo(0, y), y);
          // Gambar yang belum terlihat memang belum dimuat.
          await page.waitForFunction(() =>
            [...document.images].every((image) => {
              const { top, bottom } = image.getBoundingClientRect();
              return image.complete || bottom < 0 || top > innerHeight;
            }),
          );
          // Di HP miring satu gambar bisa memenuhi layar.
          expect(await lowContrast(page, y > 0), `${path} ${Math.round(y)}`).toEqual([]);
        }
      }
    });

    test('kepala versi ringkas dan halaman proyek di semua bahasa', async ({ page }) => {
      // Lima belas halaman diukur piksel demi piksel, dan di layar lebar itu lama.
      test.setTimeout(60_000);
      // Judul LAero PDF hanya satu baris, jadi letaknya lebih dekat ke cakrawala.
      const paths = LOCALES.flatMap((lang) => [`${lang}/ringkas/`, `${lang}/proyek/kost-for-you/`]);
      for (const path of [...paths, 'id/proyek/laero-pdf/']) {
        await page.goto(path);
        expect(await lowContrast(page), path).toEqual([]);
      }
    });
  });
}

test('semua gambar di desktop termuat', async ({ page }) => {
  const failed: string[] = [];
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(response.url());
  });
  await goToDesktop(page);
  const icons = page.locator('.icons img');
  await expect(icons).toHaveCount(await page.locator('.icons li').count());
  await expect
    .poll(() => icons.evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0)))
    .toBe(true);
  await expect(page.locator('.desktop')).toHaveCSS('background-image', /\/rumput\./);
  await page.setViewportSize({ width: 375, height: 667 });
  await expect(page.locator('.phone-day')).toHaveCSS('background-image', /\/rumput-hp\./);
  expect(failed).toEqual([]);
});

test('gambar tombol Start tetap ada saat ditunjuk dan saat menunya terbuka', async ({ page }) => {
  await goToDesktop(page);
  const start = page.locator('#start-button');
  await start.hover();
  await expect(start).toHaveCSS('background-image', /start/);
  await start.click();
  await page.mouse.move(600, 600);
  await expect(start).toHaveAttribute('aria-expanded', 'true');
  await expect(start).toHaveCSS('background-image', /start/);
});

test('gambar meja di Power dan gambar akun di login termuat', async ({ page }) => {
  await page.goto('id/');
  const loaded = async (stage: string, count: number) => {
    const pictures = page.locator(`[data-screen="${stage}"] img`);
    await expect(pictures).toHaveCount(count);
    await expect
      .poll(() => pictures.evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0)))
      .toBe(true);
  };
  // Meja dan peta cahayanya, pemandangan jendela, dua gambar tombol, mouse yang ditekan, dan poster dengan tiga karyanya.
  await loaded('power', 11);
  await page.getByRole('button', { name: 'Nyalakan', exact: true }).click();
  await page.getByRole('button', { name: 'Lewati' }).click();
  // Foto akunnya, dan ikon versi ringkasnya.
  await loaded('login', 2);
});

test('jam analog menunjuk waktu yang sama dengan jam tulisan', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 24, 15, 0, 0));
  await goToDesktop(page);
  await expect(page.locator('.clock')).toContainText('15.00');
  const angle = (hand: string) =>
    page.locator(`.clock [data-hand="${hand}"]`).evaluate((element) => (element as SVGElement).style.rotate);
  expect(await angle('hour')).toBe('90deg');
  expect(await angle('minute')).toBe('0deg');
});

test('tautan yang dibagikan punya gambar pratinjau', async ({ page, request }) => {
  for (const path of ['id/', 'id/ringkas/', 'id/proyek/laero-pdf/']) {
    await page.goto(path);
    const url = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(url, path).toMatch(/^https?:\/\//);
    const response = await request.get(`http://localhost:4329${new URL(url!).pathname}`);
    expect(response.headers()['content-type'], path).toContain('image/');
  }
});

test('gelembung bergerak, kecuali jika pengunjung mengurangi gerakan', async ({ page }) => {
  const running = () => page.evaluate(() => document.getAnimations().length);
  await goToDesktop(page);
  expect(await running()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(running).toBe(0);
});
