import { expect, test, type Page } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';
import { enter, launch, leave } from './enter';

const LAPTOPS = [
  { width: 1366, height: 650 },
  { width: 1440, height: 810 },
  { width: 1920, height: 950 },
];
const PHONE = { width: 390, height: 844 };

const win = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const unggulan = (page: Page) => win(page, 'Karya Unggulan');
const proyek = (page: Page) => win(page, 'Proyek');
const pane = (page: Page, name: string) => win(page, name).getByRole('navigation', { name: name === 'Proyek' ? 'Jenis karya' : 'Bagian' });
const icon = (page: Page, name: string) =>
  page.locator('.icons').getByRole('button', { name, exact: true });
const search = (page: Page, name: string) => win(page, name).getByRole('searchbox', { name: 'Cari karya' });
/** Nama berkas karya yang tampil di jendela Proyek. */
const shown = (page: Page) => proyek(page).locator('[data-file] strong').filter({ visible: true });

test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function goToDesktop(page: Page, lang = 'id') {
  await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
  await page.goto(`${lang}/`);
  await enter(page);
}

/** Karya Unggulan terbuka sendiri di laptop, dan dibuka dari ikonnya di HP. */
async function openWorks(page: Page, lang = 'id') {
  await goToDesktop(page, lang);
  if (!(await page.locator('[data-window="unggulan"]').isVisible())) await launch(page, 'unggulan');
}

/** Judul karya yang gambarnya berada di tengah panggung. */
async function centered(page: Page): Promise<string> {
  return page.locator('.covers').evaluate((stage) => {
    const { left, width } = stage.getBoundingClientRect();
    const middle = left + width / 2;
    const distance = (element: Element) => {
      const box = element.getBoundingClientRect();
      return Math.abs(box.left + box.width / 2 - middle);
    };
    const covers = [...stage.querySelectorAll('[data-cover]')];
    const titles = [...stage.querySelectorAll('[role="tab"]')];
    const nearest = covers.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    return titles[covers.indexOf(nearest)].textContent!.trim();
  });
}

async function expectCurrent(page: Page, title: string) {
  await expect(unggulan(page).getByRole('tab', { selected: true })).toHaveText(title);
  await expect.poll(() => centered(page)).toBe(title);
  await expect(unggulan(page).getByRole('tabpanel')).toHaveCount(1);
  await expect(unggulan(page).getByRole('tabpanel')).toContainText(title);
}

test.describe('panel kiri', () => {
  test('mengganti isi jendela di tempat dan ukuran yang sama', async ({ page }) => {
    await goToDesktop(page);
    const before = await unggulan(page).boundingBox();
    await expect(pane(page, 'Karya Unggulan').getByRole('button', { name: 'Karya Unggulan' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await pane(page, 'Karya Unggulan').getByRole('button', { name: 'Kontak', exact: true }).click();
    await expect(win(page, 'Kontak')).toBeVisible();
    await expect(unggulan(page)).toBeHidden();
    expect(await win(page, 'Kontak').boundingBox()).toEqual(before);
  });

  test('hanya menampilkan jenis yang ada karyanya', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Proyek').click();
    await expect(pane(page, 'Proyek').locator('[data-kind]')).toHaveText(['Website', 'Peta dan data']);
  });

  test('jenis karya di jendela lain membuka Proyek yang tersaring, dan bisa dilepas lagi', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Tempat Sampah').dispatchEvent('click');
    await pane(page, 'Tempat Sampah').getByRole('button', { name: 'Peta dan data' }).click();
    await expect(shown(page)).toHaveText(['Kost For You: Undip Edition', 'Peta Batimetri', 'Jangkauan Mal Slawi', 'Peta Rawan Banjir']);
    const kind = pane(page, 'Proyek').getByRole('button', { name: 'Peta dan data' });
    await expect(kind).toHaveAttribute('aria-pressed', 'true');
    await kind.click();
    await expect(kind).toHaveAttribute('aria-pressed', 'false');
    // Karya contoh tidak punya jenis, jadi baru terlihat tanpa saringan.
    await expect(shown(page)).toHaveCount(6);
  });
});

test.describe('Karya Unggulan', () => {
  test('karya pertama di tengah, dan ketiga judulnya terlihat', async ({ page }) => {
    for (const size of [...LAPTOPS, PHONE]) {
      await page.setViewportSize(size);
      await openWorks(page);
      await expectCurrent(page, 'Kost For You: Undip Edition');
      const tabs = unggulan(page).getByRole('tab');
      await expect(tabs).toHaveText(['Kost For You: Undip Edition', 'LAero PDF', 'Peta Batimetri']);
      for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 });
    }
  });

  test('klik karya samping memindahkannya ke tengah beserta rincian dan perintahnya', async ({ page }) => {
    await goToDesktop(page);
    const box = (await unggulan(page).locator('.covers').boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.93, box.y + box.height * 0.35);
    await expectCurrent(page, 'LAero PDF');
    await expect(unggulan(page).getByRole('tabpanel')).toContainText('pdf-lib');
    await expect(unggulan(page).getByRole('link', { name: 'Buka demo' })).toHaveAttribute(
      'href',
      'https://sirlubis.github.io/laero-pdf/',
    );
    await expect(unggulan(page).getByRole('link', { name: 'Lihat kode' })).toHaveAttribute(
      'href',
      'https://github.com/SirLubis/laero-pdf',
    );
  });

  test('panah keyboard memutar karya, juga setelah judulnya diklik', async ({ page }) => {
    await goToDesktop(page);
    await page.keyboard.press('ArrowRight');
    await expectCurrent(page, 'LAero PDF');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expectCurrent(page, 'Peta Batimetri');
    await unggulan(page).getByRole('tab', { name: 'LAero PDF' }).click();
    await page.keyboard.press('ArrowLeft');
    await expectCurrent(page, 'Kost For You: Undip Edition');
    await expect(unggulan(page).getByRole('tab', { selected: true })).toBeFocused();
  });

  test('perintah tanpa tautan tidak tampil', async ({ page }) => {
    await goToDesktop(page);
    await unggulan(page).getByRole('tab', { name: 'Peta Batimetri' }).click();
    await expect(unggulan(page).getByRole('link', { name: 'Baca detail' })).toBeVisible();
    await expect(unggulan(page).getByRole('link', { name: 'Buka demo' })).toHaveCount(0);
    await expect(unggulan(page).getByRole('link', { name: 'Lihat kode' })).toHaveCount(0);
  });

  test('karya di tengah dan "Baca detail" membuka karyanya di jendela Proyek', async ({ page }) => {
    await goToDesktop(page);
    await unggulan(page).getByRole('tab', { name: 'LAero PDF' }).click();
    await unggulan(page).getByRole('link', { name: 'Baca detail' }).click();
    await expect(page.locator('#proyek-laero-pdf h3')).toBeInViewport();
    await expect(page).toHaveURL(/\/portofolio\/id\/$/);
    await proyek(page).getByRole('button', { name: 'Tutup' }).click();
    await unggulan(page).locator('[data-cover][data-current] img').click();
    await expect(page.locator('#proyek-laero-pdf h3')).toBeInViewport();
  });

  for (const count of [1, 2]) {
    test(`tetap rapi dengan ${count} karya`, async ({ page }) => {
      // Karya selebihnya dibuang sebelum skrip halaman berjalan.
      await page.addInitScript((count) => {
        document.addEventListener('readystatechange', () => {
          if (document.readyState !== 'interactive') return;
          for (const part of ['[data-cover]', '[role="tab"]', '[role="tabpanel"]']) {
            for (const extra of [...document.querySelectorAll(part)].slice(count)) extra.remove();
          }
        });
      }, count);
      await goToDesktop(page);
      const stage = (await unggulan(page).locator('.covers').boundingBox())!;
      const boxes = await Promise.all((await unggulan(page).locator('[data-cover]').all()).map((c) => c.boundingBox()));
      expect(boxes).toHaveLength(count);
      // Kelompoknya tetap di tengah panggung, bukan condong ke satu sisi.
      const left = Math.min(...boxes.map((box) => box!.x)) - stage.x;
      const right = stage.x + stage.width - Math.max(...boxes.map((box) => box!.x + box!.width));
      expect(left).toBeGreaterThanOrEqual(0);
      expect(Math.abs(left - right)).toBeLessThan(stage.width * 0.08);
      await page.keyboard.press('ArrowRight');
      await expect(unggulan(page).getByRole('tab', { selected: true })).toHaveText(
        count === 1 ? 'Kost For You: Undip Edition' : 'LAero PDF',
      );
    });
  }
});

for (const size of [{ width: 768, height: 1024 }, { width: 1366, height: 650 }, PHONE]) {
  test(`semua nama karya di folder Proyek terlihat utuh di ${size.width}x${size.height}, dalam semua bahasa`, async ({ page }) => {
    await page.setViewportSize(size);
    for (const lang of LOCALES) {
      await goToDesktop(page, lang);
      if (await page.locator('[data-window="unggulan"]').isVisible()) await leave(page, 'unggulan');
      await launch(page, 'proyek');
      const files = page.locator('[data-window="proyek"] [data-files]');
      await expect(files).toBeVisible();
      const hidden = await files.locator('strong').evaluateAll((names) =>
        names
          .filter((name) => name.scrollWidth > name.clientWidth + 1 || name.getBoundingClientRect().right > name.closest('a')!.getBoundingClientRect().right + 1)
          .map((name) => name.textContent),
      );
      expect(hidden, lang).toEqual([]);
    }
  });
}

test.describe('Cari karya', () => {
  test('Enter membuka jendela Proyek yang sudah tersaring', async ({ page }) => {
    await goToDesktop(page);
    await search(page, 'Karya Unggulan').fill('  PYTHON ');
    await page.keyboard.press('Enter');
    await expect(proyek(page)).toBeVisible();
    await expect(shown(page)).toHaveText(['Kost For You: Undip Edition', 'Peta Batimetri']);
    await expect(search(page, 'Proyek')).toHaveValue('PYTHON');
    await expect(proyek(page).getByRole('status')).toHaveText('2 dari 6 karya');
  });

  test('menyaring sambil diketik, digabung dengan jenis karya', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Proyek').click();
    const results = shown(page);
    await search(page, 'Proyek').fill('typescript');
    await expect(results).toHaveText(['LAero PDF']);
    await pane(page, 'Proyek').getByRole('button', { name: 'Peta dan data' }).click();
    await expect(results).toHaveCount(0);
    await pane(page, 'Proyek').getByRole('button', { name: 'Website' }).click();
    await expect(results).toHaveText(['LAero PDF']);
    await search(page, 'Proyek').fill('typescript pdf');
    await expect(results).toHaveText(['LAero PDF']);
    await proyek(page).getByRole('button', { name: 'Tampilkan semua' }).click();
    await expect(results).toHaveCount(6);
    await expect(search(page, 'Proyek')).toHaveValue('');
    await expect(proyek(page).getByRole('button', { name: 'Tampilkan semua' })).toBeHidden();
  });

  test('hasil kosong menyebutkan apa yang bisa dicoba', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Proyek').click();
    await expect(proyek(page).getByText(/^Tidak ada karya yang cocok/)).toBeHidden();
    await search(page, 'Proyek').fill('masak rendang');
    await expect(proyek(page).getByText(/^Tidak ada karya yang cocok/)).toBeVisible();
    await proyek(page).getByRole('button', { name: 'Python', exact: true }).click();
    await expect(shown(page)).toHaveText(['Kost For You: Undip Edition', 'Peta Batimetri']);
    await expect(search(page, 'Proyek')).toHaveValue('Python');
  });

  test('karya yang dituju tetap terbuka walau sedang tersaring', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Proyek').click();
    await search(page, 'Proyek').fill('python');
    await page.locator('.taskbar').getByRole('button', { name: 'Karya Unggulan' }).click();
    await unggulan(page).getByRole('tab', { name: 'LAero PDF' }).click();
    await unggulan(page).getByRole('link', { name: 'Baca detail' }).click();
    await expect(page.locator('#proyek-laero-pdf h3')).toBeInViewport();
    await expect(search(page, 'Proyek')).toHaveValue('');
  });

  test('saringan dilepas saat jendela ditutup', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Proyek').click();
    await search(page, 'Proyek').fill('python');
    await proyek(page).getByRole('button', { name: 'Tutup' }).click();
    await icon(page, 'Proyek').click();
    await expect(shown(page)).toHaveCount(6);
  });

  test('Escape mengosongkan pencarian dulu, baru menutup jendela', async ({ page }) => {
    await goToDesktop(page);
    await icon(page, 'Proyek').click();
    await search(page, 'Proyek').fill('python');
    await page.keyboard.press('Escape');
    await expect(proyek(page)).toBeVisible();
    await expect(shown(page)).toHaveCount(6);
    await page.keyboard.press('Escape');
    await expect(proyek(page)).toBeHidden();
  });

  test('menyeret di kotak pencarian tidak menggeser jendela', async ({ page }) => {
    await goToDesktop(page);
    const before = await unggulan(page).boundingBox();
    const box = (await search(page, 'Karya Unggulan').boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x - 60, box.y + 80, { steps: 4 });
    await page.mouse.up();
    expect(await unggulan(page).boundingBox()).toEqual(before);
  });
});

test.describe('letak dan ukuran jendela', () => {
  for (const size of LAPTOPS) {
    test(`muat di atas taskbar, tidak menutupi ikon dan bilah gadget di ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await goToDesktop(page);
      const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
      const taskbar = await box('.taskbar');
      const sidebar = await box('.sidebar');
      const icons = await Promise.all((await page.locator('.icons [data-group]').all()).map((li) => li.boundingBox()));
      const iconsRight = Math.max(...icons.map((li) => li!.x + li!.width));

      for (const name of ['Karya Unggulan', 'Proyek', 'Tentang Saya']) {
        if (name !== 'Karya Unggulan') await icon(page, name).click();
        const window = (await win(page, name).boundingBox())!;
        expect(window.y, name).toBeGreaterThanOrEqual(0);
        expect(window.y + window.height, name).toBeLessThanOrEqual(taskbar.y);
        expect(window.x, name).toBeGreaterThanOrEqual(iconsRight);
        expect(window.x + window.width, name).toBeLessThanOrEqual(sidebar.x);
      }
    });
  }

  test('di layar yang lebih sempit, jendela boleh menutupi bilah tetapi tidak taskbar', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await goToDesktop(page);
    const box = (await unggulan(page).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(600);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(1024);
    expect(box.y + box.height).toBeLessThanOrEqual(768 - 48);
  });

  test('jendela menyesuaikan diri saat layar mengecil', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 950 });
    await goToDesktop(page);
    await page.setViewportSize({ width: 1024, height: 600 });
    await expect
      .poll(async () => {
        const { width, height } = (await unggulan(page).boundingBox())!;
        return width <= 1024 && height <= 600 - 48;
      })
      .toBe(true);
  });

  test('jendela yang dibuka di HP tertata rapi saat layarnya melebar', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openWorks(page);
    await page.setViewportSize({ width: 1366, height: 650 });
    await expect
      .poll(async () => {
        const box = (await unggulan(page).boundingBox())!;
        return box.x > 100 && box.y > 0 && box.y + box.height <= 650 - 48;
      })
      .toBe(true);
  });
});

test('tidak ada tulisan yang terpotong, dalam semua bahasa', async ({ page }) => {
  test.setTimeout(60_000);
  for (const lang of LOCALES) {
    for (const size of [LAPTOPS[0], PHONE]) {
      await page.setViewportSize(size);
      await openWorks(page, lang);
      const problems = await page.locator('[data-window="unggulan"]').evaluate((window) => {
        const frame = window.getBoundingClientRect();
        const found: string[] = [];
        const parts = window.querySelectorAll<HTMLElement>(
          '.nav-pane button, .cover-links a, [role="tab"], .title-bar h2, .cover-details h3, .cover-details dd',
        );
        for (const part of parts) {
          if (!part.offsetParent) continue;
          // Tab bagian yang tidak muat boleh digeser, asal bisa dicapai.
          if (part.closest('.player-tabs')) part.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          const box = part.getBoundingClientRect();
          const text = part.textContent!.trim().slice(0, 30);
          if (part.scrollWidth > part.clientWidth + 1) found.push(`terpotong: ${text}`);
          if (box.left < frame.left - 1 || box.right > frame.right + 1) found.push(`keluar samping: ${text}`);
          if (!part.closest('.nav-pane') && box.bottom > frame.bottom + 1) found.push(`keluar bawah: ${text}`);
        }
        // Judul semua jendela, juga yang sedang tertutup.
        for (const other of document.querySelectorAll<HTMLElement>('.window')) {
          const { hidden } = other;
          other.hidden = false;
          const title = other.querySelector('.title-bar h2')!;
          if (title.scrollWidth > title.clientWidth + 1) found.push(`judul terpotong: ${title.textContent}`);
          other.hidden = hidden;
        }
        return found;
      });
      expect(problems, `${lang} ${size.width}`).toEqual([]);
    }
  }
});

test('pantulan karya ada di dalam lapisan 3D-nya, jadi cukup digambar sekali', async ({ page }) => {
  // Di elemen 3D-nya sendiri, pantulan digambar ulang setiap ada gerakan di layar: 73 lawan 144 gambar per detik.
  await goToDesktop(page);
  const covers = await unggulan(page).locator('[data-cover]').evaluateAll((covers) => {
    const reflects = (element: Element) => getComputedStyle(element).getPropertyValue('-webkit-box-reflect') !== 'none';
    return covers.map((cover) => ({ cover: reflects(cover), inside: [...cover.children].some(reflects) }));
  });
  expect(covers).toEqual(Array(3).fill({ cover: false, inside: true }));
});

test('hanya judul karya yang panjang yang dilipat, judul pendek tetap satu baris', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 585 });
  await goToDesktop(page);
  const lines = await unggulan(page).getByRole('tab').evaluateAll((tabs) =>
    tabs.map((tab) => {
      const range = document.createRange();
      range.selectNodeContents(tab);
      return new Set([...range.getClientRects()].map((line) => Math.round(line.top))).size;
    }),
  );
  expect(lines[0]).toBeLessThanOrEqual(2);
  expect(lines.slice(1)).toEqual([1, 1]);
});

/** Tinggi layar HP yang sebenarnya, setelah dipotong bilah alamat browser. */
const SHORT_PHONES = [
  { width: 390, height: 664, cover: 305 },
  { width: 360, height: 620, cover: 280 },
  { width: 320, height: 568, cover: 250 },
  { width: 667, height: 331, cover: 140 },
  { width: 568, height: 320, cover: 140 },
];

test.describe('HP', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test('gambar karya tetap besar di layar yang terpotong bilah browser, dalam semua bahasa', async ({ page }) => {
    test.setTimeout(60_000);
    const problems: string[] = [];
    for (const lang of LOCALES) {
      await openWorks(page, lang);
      for (const { cover: least, ...size } of SHORT_PHONES) {
        await page.setViewportSize(size);
        const found = await page.locator('[data-window="unggulan"]').evaluate((window, least) => {
          const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
          const bad: string[] = [];
          const cover = box('[data-cover][data-current]');
          if (cover.width < least) bad.push(`gambar hanya selebar ${Math.round(cover.width)}`);
          if (cover.top < box('[data-window="unggulan"] .title-bar').bottom) bad.push('gambar tertutup kepalanya');
          if (cover.bottom > box('.cover-titles').top + 1) bad.push('gambar tertutup judul');
          for (const title of window.querySelectorAll('.cover-titles button')) {
            if (title.getBoundingClientRect().bottom > box('.shelf').top + 1) bad.push(`judul terpotong: ${title.textContent!.trim()}`);
          }

          // Rinciannya boleh di bawah, asal bisa digulir sampai habis.
          const last = window.querySelector<HTMLElement>('.cover-details [data-current] .cover-links')!;
          if (last.offsetParent) {
            last.scrollIntoView({ block: 'end' });
            if (last.getBoundingClientRect().bottom > box('.shelf').top + 1) bad.push('rincian tidak bisa dicapai');
            window.querySelector('.window-body')!.scrollTop = 0;
          }
          return bad;
        }, least);
        problems.push(...found.map((problem) => `${lang} ${size.width}x${size.height}: ${problem}`));
      }
    }
    expect(problems).toEqual([]);
  });

  test('karya digeser dengan jari', async ({ page }) => {
    await openWorks(page);
    const stage = (await unggulan(page).locator('.covers').boundingBox())!;
    const y = stage.y + stage.height * 0.4;
    const client = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
    const swipe = async (from: number, to: number) => {
      await touch('touchStart', from);
      for (let i = 1; i <= 5; i++) await touch('touchMove', from + ((to - from) * i) / 5);
      await touch('touchEnd');
    };
    await swipe(300, 90);
    await expectCurrent(page, 'LAero PDF');
    await swipe(90, 300);
    await expectCurrent(page, 'Kost For You: Undip Edition');
  });

  test('karyanya juga berganti lewat titiknya, dan pencariannya ada di Proyek', async ({ page }) => {
    await openWorks(page);
    await expect(page.locator('[data-window="unggulan"] .nav-pane')).toBeHidden();
    await unggulan(page).getByRole('tab', { name: 'LAero PDF' }).click();
    await expectCurrent(page, 'LAero PDF');
    await page.locator('.shelf [data-open="proyek"]').dispatchEvent('click');
    await search(page, 'Proyek').fill('peta');
    await page.keyboard.press('Enter');
    await expect(shown(page).first()).toHaveText('Kost For You: Undip Edition');
  });
});
