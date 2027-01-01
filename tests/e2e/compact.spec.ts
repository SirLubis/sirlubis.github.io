import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';

const section = (page: Page, name: string) =>
  page.locator('main > section').filter({ has: page.getByRole('heading', { level: 2, name, exact: true }) });

test('karya unggulan tampil lengkap, dan tidak diulang di bagian Proyek', async ({ page }) => {
  await page.goto('id/ringkas/');
  const works = section(page, 'Karya Unggulan').getByRole('article');
  await expect(works).toHaveCount(3);
  const kost = works.filter({ hasText: 'Kost For You: Undip Edition' });
  await expect(kost.getByRole('link', { name: 'Kost For You: Undip Edition' }).first()).toHaveAttribute(
    'href',
    '/portofolio/id/proyek/kost-for-you/',
  );
  await expect(kost.getByRole('img', { name: /Beranda Kost For You/ })).toBeVisible();
  await expect(kost).toContainText('Membantu mahasiswa baru');
  // Cukup satu hasil. Selebihnya ada di halaman karyanya, supaya versi ringkas benar-benar ringkas.
  await expect(kost.getByRole('term')).toHaveText(['Yang ditemukan']);
  await expect(works.filter({ hasText: 'LAero PDF' }).getByRole('term')).toHaveText(['Hasil']);
  await expect(kost.getByRole('link', { name: 'Buka demo' })).toHaveAttribute('href', /kost-for-you-undip/);

  const titles = await page.locator('main article h3').allInnerTexts();
  expect(titles.length).toBeGreaterThan(3);
  expect(new Set(titles).size).toBe(titles.length);
});

test('karya unggulan menyebut angkanya', async ({ page }) => {
  await page.goto('id/ringkas/');
  const kost = section(page, 'Karya Unggulan').getByRole('article').filter({ hasText: 'Kost For You: Undip Edition' });
  await expect(kost.locator('.figures li')).toHaveText([/97\s*kos/, /13\s*gedung/, /1\.261\s*rute/, /867\s*titik/]);
  // Pemisah ribuan mengikuti bahasanya.
  await page.goto('en/ringkas/');
  await expect(page.locator('.figures').first()).toContainText('1,261');
});

test('tiap langkah kerja berdampingan dengan gambar buktinya', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto('id/proyek/kost-for-you/');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Cara kerjanya', 'Yang ditemukan', 'Yang bisa dilakukan']);
  const steps = page.locator('.steps li');
  await expect(steps).toHaveCount(4);
  for (const step of await steps.all()) {
    const picture = step.locator('img');
    await picture.scrollIntoViewIfNeeded();
    await expect(step.locator('figcaption')).not.toBeEmpty();
    await expect.poll(() => picture.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(600);
    const [words, image] = [(await step.locator('p').boundingBox())!, (await picture.boundingBox())!];
    expect(image.x).toBeGreaterThan(words.x + words.width);
    expect(image.width).toBeGreaterThan(560);
  }
});

test('grafik Kost For You dan Peta Batimetri dari Excel, dalam bahasa halamannya, dan angkanya di teks pengganti', async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 810 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport);
    for (const [path, names] of [
      ['id/proyek/kost-for-you/', ['climb-id', 'price-id']],
      ['hi/proyek/peta-batimetri/', ['hidden-hi', 'seabed-hi']],
    ] as const) {
      await page.goto(path);
      const charts = page.locator('.findings .chart-sheet img');
      await expect(charts).toHaveCount(2);
      for (const [i, name] of names.entries()) {
        await charts.nth(i).scrollIntoViewIfNeeded();
        await expect(charts.nth(i)).toHaveAttribute('src', new RegExp(name));
        await expect(charts.nth(i)).toHaveJSProperty('complete', true);
        expect((await charts.nth(i).boundingBox())!.width).toBeLessThanOrEqual(viewport.width - 32);
      }
    }
  }
  await page.goto('id/proyek/kost-for-you/');
  await expect(page.locator('.findings h3')).toHaveCount(2);
  await expect(page.getByRole('img', { name: /Grafik ketinggian.*23,8 menit, naik 94 m/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /Dengan AC, median Rp\s1,5 jt/ })).toBeVisible();
  // Karya tanpa temuan tidak menampilkan judulnya.
  await page.goto('id/proyek/laero-pdf/');
  await expect(page.getByRole('heading', { name: 'Yang ditemukan' })).toHaveCount(0);
});

test('Peta Batimetri: lima langkah berbukti, dua grafik, dan asal datanya disebut', async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 810 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.goto('id/proyek/peta-batimetri/');
    await expect(page.locator('.steps li')).toHaveCount(5);
    await expect(page.locator('.steps li img')).toHaveCount(5);
    await expect(page.getByRole('img', { name: /Grafik kedalaman/ })).toHaveCount(2);
    await expect(page.getByText('bukan hasil pengukuran saya di laut')).toBeVisible();
  }
});

test('Peta Rawan Banjir: lima langkah berbukti, dua grafik, dan batas modelnya disebut', async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 810 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport);
    await page.goto('id/proyek/peta-banjir/');
    await expect(page.locator('.steps li img')).toHaveCount(5);
    // Grafiknya gambar dari Excel dalam bahasa halamannya, dan angkanya juga ada di teks penggantinya.
    const charts = page.locator('.findings .chart-sheet img');
    await expect(charts).toHaveCount(2);
    for (const [i, name] of ['distance-id', 'weights-id'].entries()) {
      await charts.nth(i).scrollIntoViewIfNeeded();
      await expect(charts.nth(i)).toHaveAttribute('src', new RegExp(name));
      await expect(charts.nth(i)).toHaveJSProperty('complete', true);
      expect((await charts.nth(i).boundingBox())!.width).toBeLessThanOrEqual(viewport.width - 32);
    }
    await expect(charts.first()).toHaveAttribute('alt', /0–100 m: Sangat rawan 83%, Rawan 16%, Cukup rawan 0%/);
    await expect(page.getByText('belum dibandingkan dengan lokasi banjir')).toBeVisible();
    await expect(page.getByText('Badan Informasi Geospasial')).toBeVisible();
  }
});

test('Jangkauan Mal Slawi: grafiknya terbaca, dan karyanya bukan karya kelompok', async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 810 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport);
    await page.goto('id/proyek/mal-slawi/');
    await expect(page.getByText('Karya kelompok')).toHaveCount(0);
    const charts = page.locator('.findings .chart-sheet img');
    await expect(charts).toHaveCount(2);
    for (const [i, name] of ['visitors-id', 'reasons-id'].entries()) {
      await charts.nth(i).scrollIntoViewIfNeeded();
      await expect(charts.nth(i)).toHaveAttribute('src', new RegExp(name));
      await expect(charts.nth(i)).toHaveJSProperty('complete', true);
      expect((await charts.nth(i).boundingBox())!.width).toBeLessThanOrEqual(viewport.width - 32);
    }
    await expect(charts.first()).toHaveAttribute('alt', /Mutiara Mall: Kecamatan Slawi 3, Luar Slawi 6/);
    await expect(page.getByText('bukan ukuran pangsa pasar')).toBeVisible();
  }
});

test('tiap tempat memakai gambar karya yang berbeda', async ({ page }) => {
  const names = async (selector: string) =>
    page.locator(selector).evaluateAll((images) =>
      images.map((img) => (img as HTMLImageElement).src.split('/').pop()!.split('.')[0]).filter((name) => name.startsWith('kost')),
    );
  await page.goto('id/ringkas/');
  const compact = [...(await names('.exhibit .cover-face img')), ...(await names('.skills .cover-face img'))];
  await page.goto('id/');
  const desktop = [
    ...(await names('.covers .cover-face img')),
    ...(await names('.gadget-works img')),
    ...(await names('.work-stage .cover-face:not(.reel-more) img')),
  ];
  expect(compact).toHaveLength(3);
  expect(desktop).toHaveLength(3);
  expect(new Set([...compact, ...desktop]).size).toBe(6);
});

test('tiap keahlian menyebut buktinya, dan tautannya menuju karya itu', async ({ page }) => {
  await page.goto('id/ringkas/');
  const skill = section(page, 'Keahlian').getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Analisis spasial' }) });
  await expect(skill).toContainText('Python');
  await expect(skill).toContainText('tingkat dasar');
  await skill.getByRole('link', { name: 'Kost For You: Undip Edition' }).click();
  await expect(page).toHaveURL(/\/id\/proyek\/kost-for-you\/$/);
});

for (const [name, viewport] of [
  ['laptop', { width: 1440, height: 810 }],
  ['HP', { width: 390, height: 844 }],
] as const) {
  test(`dari halaman ringkas dan halaman karya bisa kembali ke komputer, di ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const path of ['id/ringkas/', 'id/proyek/laero-pdf/']) {
      await page.goto(path);
      const back = page.getByRole('link', { name: 'Kembali ke komputer' });
      await expect(back.first()).toBeInViewport({ ratio: 1 });
      await expect(back.first()).toHaveAttribute('href', /^\/portofolio\/id\/(#proyek-laero-pdf)?$/);
      // Sampai di bawah pun jalan pulangnya masih terlihat.
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await expect.poll(async () => page.locator('.back-link').evaluateAll((links) =>
        links.some((link) => { const box = link.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight; }),
      )).toBe(true);
    }
    await page.locator('.back-link').last().click();
    await expect(page).toHaveURL(/\/portofolio\/id\/(#.*)?$/);
  });
}

// Keluhan pemilik: daftar tautan polos yang patah di tengah alamat, dengan separuh layar kosong.
for (const [width, height] of [
  [1366, 650],
  [1920, 950],
  [768, 1024],
  [735, 842],
  [722, 842],
  [390, 844],
  [320, 568],
]) {
  test(`Kontak rapi dan mengisi lebarnya: ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const lang of ['id', 'es', 'hi']) {
      await page.goto(`${lang}/ringkas/`);
      const panel = page.locator('#kontak .contact-panel');
      await expect(panel.locator('li a')).toHaveCount(3);
      await panel.scrollIntoViewIfNeeded();
      await expect.poll(() => panel.locator('img[data-cv]').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      const bad = await panel.evaluate((box) => {
        const edge = box.getBoundingClientRect();
        const style = getComputedStyle(box.parentElement!);
        const room = box.parentElement!.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const out: string[] = edge.width < room * 0.95 ? ['separuhnya kosong'] : [];
        for (const line of box.querySelectorAll('li strong, li span')) {
          if (line.getClientRects().length > 1 || line.getBoundingClientRect().height > parseFloat(getComputedStyle(line).lineHeight) * 1.5) out.push(`patah: ${line.textContent}`);
        }
        for (const part of box.querySelectorAll('a, img, strong, span')) {
          const { left, right, top, bottom } = part.getBoundingClientRect();
          if (left < edge.left || right > edge.right || top < edge.top || bottom > edge.bottom) out.push(`keluar panel: ${part.textContent || 'gambar'}`);
        }
        return out;
      });
      expect(bad, lang).toEqual([]);
    }
  });
}

test('kontak langsung ada di kepala halaman', async ({ page }) => {
  await page.goto('id/ringkas/');
  await expect(page.locator('.hero').getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/SirLubis',
  );
});

for (const [width, height] of [
  [1366, 650],
  [1920, 950],
  [2560, 950],
  [1024, 768],
  [768, 1024],
  [636, 674],
  [390, 844],
  [320, 568],
  [844, 390],
  [667, 375],
  // Laptop yang halamannya diperbesar 400%.
  [341, 162],
]) {
  test(`kepala halaman muat dan tidak ada yang keluar ke samping di ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const problems: string[] = [];
    for (const lang of LOCALES) {
      for (const path of ['ringkas/', 'proyek/kost-for-you/']) {
        await page.goto(`${lang}/${path}`);
        problems.push(
          ...(await page.evaluate((path) => {
            const found: string[] = [];
            const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
            const page = document.documentElement;
            if (page.scrollWidth > page.clientWidth) found.push(`${path}: lebar ${page.scrollWidth}`);
            if (box('.hero-bar').bottom > box('.hero-text').top + 0.5) found.push(`${path}: bilah menutupi nama`);
            // Tulisannya selesai sebelum lengkungan putih.
            if (box('.hero-text > :last-child').bottom > box('.hero > .swoosh').top + 1) {
              found.push(`${path}: tulisan mengenai lengkungan`);
            }
            return found;
          }, `${lang}/${path}`)),
        );
      }
    }
    expect(problems).toEqual([]);
  });
}

test('layar lebar dan HP masing-masing hanya memuat foto kepalanya', async ({ browser }) => {
  for (const [viewport, wanted, other] of [
    [{ width: 1440, height: 810 }, /\/ringkas\.\w/, /\/ringkas-hp\.\w/],
    [{ width: 390, height: 844 }, /\/ringkas-hp\.\w/, /\/ringkas\.\w/],
  ] as const) {
    const page = await browser.newPage({ viewport });
    const loaded: string[] = [];
    page.on('response', (response) => loaded.push(response.url()));
    await page.goto('id/ringkas/', { waitUntil: 'networkidle' });
    expect(loaded.some((url) => wanted.test(url))).toBe(true);
    expect(loaded.some((url) => other.test(url))).toBe(false);
    await page.close();
  }
});
