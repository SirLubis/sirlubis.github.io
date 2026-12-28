import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const LAPTOP = { width: 1366, height: 650 };
const PHONE = { width: 390, height: 844 };
const LANGUAGES = ['id', 'en', 'ja', 'zh', 'es', 'pt', 'hi'];
const frame = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);

async function openApp(page: Page, id: string, lang = 'id') {
  await page.addInitScript(() => {
    sessionStorage.setItem('desktop', '1');
    sessionStorage.setItem('balloon', '1');
  });
  await page.goto(`${lang}/`);
  await expect(page.locator('body')).toHaveAttribute('data-stage', 'desktop');
  await page.locator(`.icons [data-open="${id}"]`).dispatchEvent('click');
  await expect(frame(page, id)).toBeVisible();
  // Kertas Lukis baru sebesar ruangnya setelah jendelanya terbuka.
  await expect(frame(page, id)).not.toHaveAttribute('data-loading');
}

test.use({ viewport: LAPTOP, contextOptions: { reducedMotion: 'reduce' }, launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

test('peta, lagu, dan kode aplikasinya baru diunduh saat dibuka', async ({ page }) => {
  const loaded: string[] = [];
  page.on('request', (request) => loaded.push(request.url()));
  const heavy = () => loaded.filter((url) => /bumi-lebar|bumi-nusantara|awan\.|\.m4a|karang|ikan\.|laut\./.test(url));
  await openApp(page, 'lukis');
  expect(heavy()).toEqual([]);
  await page.locator('.icons [data-open="bumi"]').dispatchEvent('click');
  await expect.poll(() => heavy().length).toBe(3);
  await page.locator('.icons [data-open="musik"]').dispatchEvent('click');
  await expect(frame(page, 'musik').locator('[data-player-metro]')).toBeVisible();
  expect(heavy().filter((url) => url.includes('.m4a'))).toEqual([]);
});

test('tombol yang ditekan sebelum aplikasinya selesai dimuat tetap dijalankan', async ({ page }) => {
  await page.route(/music\.[^/]+\.js/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await openApp(page, 'tebak');
  await page.locator('.icons [data-open="musik"]').dispatchEvent('click');
  const app = frame(page, 'musik');
  await expect(app).toHaveAttribute('data-loading');
  await app.getByRole('button', { name: 'Putar', exact: true }).click();
  await expect(app.getByRole('button', { name: 'Jeda' })).toBeVisible();
  await expect(app).not.toHaveAttribute('data-loading');
});

for (const size of [LAPTOP, PHONE]) {
  test(`isi semua aplikasi muat di ${size.width}x${size.height}, dalam semua bahasa`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize(size);
    for (const lang of LANGUAGES) {
      await openApp(page, 'bumi', lang);
      for (const id of ['bumi', 'musik', 'akuarium', 'lukis', 'tebak']) {
        await page.locator(`.icons [data-open="${id}"]`).dispatchEvent('click');
        const problems = await frame(page, id).evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          const parts = [...element.querySelectorAll<HTMLElement>('.commands button, .player-bar *, .beat-tools *, .player-now *, .earth-time *, .earth-zoom *, .guess-menu h3, .guess-menu strong, .guess-bar, .paint-tools *, .paint-now, .tank-hint, .tank-views button, .tank-tools button, .tank-turn, .tank-shelf, .title-bar h2')];
          return parts.flatMap((part) => {
            const { left, right, top, bottom, width } = part.getBoundingClientRect();
            if (!width || part.closest('.visually-hidden, .paint-size span')) return [];
            const outside = left < bounds.left - 1 || right > bounds.right + 1 || top < bounds.top - 1 || bottom > bounds.bottom + 1;
            const cut = part.tagName === 'BUTTON' && part.scrollWidth > part.clientWidth + 1;
            return outside || cut ? [`${part.tagName}.${part.className} ${part.textContent?.trim()}`] : [];
          });
        });
        expect(problems, `${lang} ${id}`).toEqual([]);
      }
    }
  });
}

test.describe('Jelajah Bumi', () => {
  test('memilih tempat mendekatkan bolanya, lalu membuka karyanya', async ({ page }) => {
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    await expect(app.locator('[data-earth-globe]')).toBeVisible();
    const place = app.getByRole('button', { name: /Semarang/ }).filter({ hasText: 'Kost For You' });
    await place.click();
    await expect(place).toHaveAttribute('aria-pressed', 'true');
    const pin = app.locator('.earth-pin[data-picked]');
    await expect(pin).toContainText('Semarang');
    // Tempatnya tepat di tengah bolanya.
    const [sky, dot] = [(await app.locator('[data-earth-sky]').boundingBox())!, (await pin.boundingBox())!];
    expect(Math.abs(dot.x + dot.width / 2 - sky.x - sky.width / 2)).toBeLessThan(3);
    expect(Math.abs(dot.y + dot.height / 2 - sky.y - sky.height / 2)).toBeLessThan(3);

    await app.getByRole('link', { name: 'Buka karyanya' }).click();
    await expect(page.getByRole('dialog', { name: 'Proyek', exact: true })).toBeVisible();
    await expect(page.locator('#proyek-kost-for-you')).toBeInViewport();
  });

  test('siang dan malam mengikuti jam yang digeser', async ({ page }) => {
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    const globe = app.locator('[data-earth-globe]');
    await expect(globe).toBeVisible();
    const light = async (minute: number) => {
      await app.locator('[data-earth-hours]').fill(String(minute));
      await page.waitForTimeout(250);
      const image = await globe.screenshot();
      return page.evaluate(async (bytes) => {
        const picture = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        const pen = new OffscreenCanvas(40, 40).getContext('2d')!;
        pen.drawImage(picture, picture.width * 0.4, picture.height * 0.4, picture.width * 0.2, picture.height * 0.2, 0, 0, 40, 40);
        return pen.getImageData(0, 0, 40, 40).data.reduce((sum, value, i) => sum + (i % 4 < 3 ? value : 0), 0) / 4800;
      }, [...image]);
    };
    const [noon, night] = [await light(720), await light(60)];
    await expect(app.locator('[data-earth-clock]')).toHaveText('01.00 di Jakarta');
    expect(noon).toBeGreaterThan(night * 1.8);
    await app.getByRole('button', { name: 'Sekarang' }).click();
    await expect(app.locator('[data-earth-clock]')).not.toHaveText('01.00 di Jakarta');
  });

  test('bisa diputar dan didekatkan dengan papan ketik dan mouse', async ({ page }) => {
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    const globe = app.locator('[data-earth-globe]');
    await expect(globe).toBeVisible();
    const pin = app.locator('.earth-pin').first();
    const left = async () => (await pin.boundingBox())!.x;
    const start = await left();
    await globe.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(left).toBeLessThan(start - 5);

    const { x, y, width, height } = (await globe.boundingBox())!;
    const before = await left();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + 60, y + height / 2, { steps: 5 });
    await page.mouse.up();
    await expect.poll(left).toBeGreaterThan(before + 20);
    // Diseret jauh ke samping, tempatnya pindah ke sisi belakang.
    for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowLeft');
    await expect(pin).toBeHidden();
    await app.getByRole('button', { name: 'Seluruh Bumi' }).click();
    await expect(pin).toBeHidden();
  });

  const POINT = { elevation: 1204, utc_offset_seconds: 0, current: { temperature_2m: 21.6, weather_code: 0, is_day: 1 } };
  const answerPoint = (page: Page, asked: string[] = []) =>
    page.route(/open-meteo/, (route) => {
      const url = route.request().url();
      if (url.includes('forecast_days')) return route.abort();
      asked.push(url);
      return route.fulfill({ json: POINT });
    });

  test('titik yang diklik menampilkan koordinat, cuaca, dan ketinggiannya', async ({ page }) => {
    const asked: string[] = [];
    await answerPoint(page, asked);
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    const globe = app.locator('[data-earth-globe]');
    await expect(globe).toBeVisible();
    await globe.click();
    await expect(app.locator('[data-earth-name]')).toHaveText(/^[\d,]+° L[US], [\d,]+° BT$/);
    await expect(app.locator('[data-earth-facts]')).toContainText('Cerah, 22°C');
    await expect(app.locator('[data-earth-facts]')).toContainText('Ketinggian 1.204 m');
    await expect(app.getByRole('link', { name: 'Open-Meteo' })).toBeVisible();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/latitude=-?\d+\.\d\d&longitude=\d+\.\d\d&/);

    await app.getByRole('button', { name: 'Tembus ke sisi lain Bumi' }).click();
    await expect(app.locator('[data-earth-name]')).toHaveText(/° BB$/);
    await app.getByRole('button', { name: 'Tutup' }).last().click();
    await expect(app.locator('[data-earth-panel]')).toBeHidden();
  });

  test('keajaiban didekatkan sampai foto satelitnya', async ({ page }) => {
    await answerPoint(page);
    const photos: string[] = [];
    page.on('request', (request) => /palm-[123]\./.test(request.url()) && photos.push(request.url()));
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    await expect(app.locator('[data-earth-globe]')).toBeVisible();
    await app.getByRole('button', { name: 'Palm Jumeirah' }).click();
    await expect(app.locator('[data-earth-fact]')).toContainText('Pulau buatan di Dubai');
    await expect.poll(() => photos.filter((url) => url.endsWith('.webp')).length).toBeGreaterThanOrEqual(3);
    await expect(app.locator('[data-earth-scale]')).toHaveText(/^(500 m|1 km|2 km)$/);
    await expect(app.locator('.earth-time')).toBeHidden();
    // Pasirnya terang di atas laut yang gelap: fotonya benar-benar tergambar.
    await expect
      .poll(async () => {
        const { channels } = await sharp(await app.locator('[data-earth-globe]').screenshot()).stats();
        return channels[0]!.stdev;
      })
      .toBeGreaterThan(30);
  });

  test('jarak diukur dari dua klik, dan garis lintangnya bernama', async ({ page }) => {
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    const globe = app.locator('[data-earth-globe]');
    await expect(globe).toBeVisible();
    const ruler = app.getByRole('button', { name: 'Ukur jarak' });
    await ruler.click();
    const { width, height } = (await globe.boundingBox())!;
    await globe.click({ position: { x: width / 2 - 40, y: height / 2 } });
    await globe.click({ position: { x: width / 2 + 40, y: height / 2 } });
    await expect(app.locator('[data-earth-distance]')).toHaveText(/^[\d.]+ km$/);
    await expect(app.locator('[data-earth-panel]')).toBeHidden();
    // Memilih tempat mengakhiri pengukurannya.
    await app.getByRole('button', { name: 'Bromo' }).click();
    await expect(app.locator('[data-earth-distance]')).toBeHidden();

    await expect(ruler).toHaveAttribute('aria-pressed', 'false');
    await app.getByRole('button', { name: 'Seluruh Bumi' }).click();
    await app.getByRole('button', { name: 'Garis lintang' }).click();
    await expect(app.getByText('Khatulistiwa')).toBeVisible();
    await app.getByRole('button', { name: 'Garis lintang' }).click();
    await expect(app.getByText('Khatulistiwa')).toBeHidden();
  });

  test('tur singgah di keajaiban pertama, dan berhenti saat bolanya disentuh', async ({ page }) => {
    await answerPoint(page);
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    const tour = app.getByRole('button', { name: 'Tur keliling' });
    await tour.click();
    await expect(app.locator('[data-earth-name]')).toHaveText('Krakatau');
    await expect(tour).toHaveAttribute('aria-pressed', 'true');
    await expect(app.locator('[data-earth-name]')).toHaveText('Bromo', { timeout: 9000 });
    await app.locator('[data-earth-globe]').hover();
    await page.mouse.wheel(0, 100);
    await expect(tour).toHaveAttribute('aria-pressed', 'false');
  });

  test('pemandangannya bisa jadi latar desktop', async ({ page }) => {
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    await app.getByRole('button', { name: 'Jadikan latar' }).click();
    await expect(page.locator('.desktop')).toHaveCSS('background-image', /blob:/);
    await expect(app.locator('[data-earth-hint]')).toHaveText('Latar desktop sudah diganti.');
  });

  test('gunungnya bisa dilihat 3D, diterbangi, lalu kembali ke peta', async ({ page }) => {
    await answerPoint(page);
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    await expect(app.locator('[data-earth-globe]')).toBeVisible();
    const see = app.getByRole('button', { name: 'Lihat 3D' });
    await app.getByRole('button', { name: 'Venesia' }).click();
    await expect(see).toBeHidden();
    await app.getByRole('button', { name: 'Bromo' }).click();
    await see.click();
    const relief = app.locator('[data-relief]');
    await expect(relief).toHaveAttribute('data-mode', 'look', { timeout: 15_000 });
    await expect(relief.locator('[data-relief-name]')).toHaveText('Bromo');
    await relief.getByRole('button', { name: 'Terbangkan pesawat' }).click();
    await expect(relief).toHaveAttribute('data-mode', 'fly');
    const clock = relief.locator('[data-relief-clock]');
    await expect.poll(async () => Number((await clock.textContent())!.replace(',', '.'))).toBeGreaterThan(0.2);
    // Esc keluar dari terbang dulu, baru dari pemandangannya. Jendelanya tetap terbuka.
    await relief.locator('[data-relief-view]').press('Escape');
    await expect(relief).toHaveAttribute('data-mode', 'look');
    const back = app.locator('[data-earth-back]');
    await back.click();
    await expect(relief).toBeHidden();
    await expect(back).toBeHidden();
    await expect(app.locator('[data-earth-globe]')).toBeVisible();
  });

  test('gempa sejak 1900 tampil di bola bumi, dan titiknya bisa diklik', async ({ page }) => {
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    await expect(app.locator('[data-earth-globe]')).toBeVisible();
    const shake = app.getByRole('button', { name: 'Gempa', exact: true });
    await shake.click();
    // Tanpa gerak, semuanya langsung tampil.
    await expect(app.locator('[data-earth-year]')).toHaveText('2026');
    const lit = () =>
      app.locator('[data-earth-quakes]').evaluate((canvas: HTMLCanvasElement) => {
        const { data, width } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
        let [count, best, spot] = [0, 0, 0];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3]! > 150) count++;
          // Garis lempengnya tembus pandang; yang dicari titik gempanya.
          if (data[i + 3]! > 200 && data[i]! + data[i + 1]! + data[i + 2]! > best) [best, spot] = [data[i]! + data[i + 1]! + data[i + 2]!, i / 4];
        }
        const ratio = canvas.width / canvas.clientWidth;
        return { count, x: (spot % width) / ratio, y: Math.floor(spot / width) / ratio };
      });
    await expect.poll(async () => (await lit()).count).toBeGreaterThan(300);
    const { count, x, y } = await lit();
    await app.locator('[data-earth-globe]').click({ position: { x, y } });
    await expect(app.locator('[data-earth-name]')).toHaveText(/^Gempa magnitudo \d,\d$/);

    await app.locator('[data-earth-day]').press('Home');
    await expect(app.locator('[data-earth-year]')).toHaveText('1900');
    await expect.poll(async () => (await lit()).count).toBeLessThan(count / 2);
    await shake.click();
    await expect(app.locator('[data-earth-quakes]')).toBeHidden();
    await expect(app.locator('.earth-time')).toBeVisible();
  });

  test('ditutup dengan X, Jelajah Bumi mulai lagi dari awal', async ({ page }) => {
    await answerPoint(page);
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    await expect(app.locator('[data-earth-globe]')).toBeVisible();
    await app.getByRole('button', { name: 'Terbang', exact: true }).click();
    await expect(app.locator('[data-relief]')).toHaveAttribute('data-mode', 'fly', { timeout: 15_000 });
    await app.locator('[data-window-action="close"]').click();
    await expect(app).toBeHidden();
    await page.locator('.icons [data-open="bumi"]').dispatchEvent('click');
    await expect(app.locator('[data-relief]')).toBeHidden();
    await expect(app.locator('[data-earth-panel]')).toBeHidden();
  });

  test('tanpa WebGL tampil gambar diam dan daftar tempatnya', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply: (target, canvas, args) => (String(args[0]).startsWith('webgl') ? null : Reflect.apply(target, canvas, args)),
      });
    });
    await openApp(page, 'bumi');
    const app = frame(page, 'bumi');
    await expect(app.locator('[data-earth-still]')).toBeVisible();
    await expect(app.locator('[data-earth-hours]')).toBeHidden();
    await app.getByRole('button', { name: /Semarang/ }).click();
    await expect(app.getByRole('link', { name: 'Buka karyanya' })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('Pemutar Musik', () => {
  test('memutar, menjeda, dan pindah lagu, juga dari bilah tugas', async ({ page }) => {
    await openApp(page, 'musik');
    const app = frame(page, 'musik');
    const mini = page.locator('.taskbar [data-mini]');
    await expect(mini).toBeHidden();
    await app.getByRole('button', { name: 'Putar', exact: true }).click();
    await expect(app.locator('[data-music-passed]')).toHaveText(/0:0[1-9]/);
    await expect(mini).toBeVisible();

    // Diperkecil: lagunya jalan terus, dan pemutar kecilnya mengendalikannya.
    await app.getByRole('button', { name: 'Perkecil' }).click();
    await mini.getByRole('button', { name: 'Lagu berikutnya' }).click();
    await expect(mini).toContainText('Pop City');
    await mini.getByRole('button', { name: 'Jeda' }).click();
    await expect(mini.getByRole('button', { name: 'Putar', exact: true })).toBeVisible();
    await mini.getByRole('button', { name: /Pop City/ }).click();
    await expect(app).toBeVisible();
    await expect(app.locator('[aria-current="true"]')).toContainText('Pop City');

    await app.getByRole('button', { name: /Utopian/ }).click();
    await expect(app.getByRole('button', { name: 'Jeda' })).toBeVisible();
    await app.getByRole('button', { name: 'Tutup' }).click();
    await expect(mini).toBeHidden();
  });

  test('volumenya diatur dari pemutarnya, juga di papan beat', async ({ page }) => {
    await openApp(page, 'musik');
    const app = frame(page, 'musik');
    const slider = app.getByRole('slider', { name: 'Volume' });
    await expect(slider).toHaveValue('50');
    await slider.fill('80');
    await app.getByRole('button', { name: 'Matikan suara' }).click();
    await expect(slider).toHaveValue('0');
    await app.getByRole('button', { name: 'Nyalakan suara' }).click();
    await expect(slider).toHaveValue('80');
    await app.getByRole('button', { name: 'Buat beat' }).click();
    await expect(slider).toHaveValue('80');
    await slider.fill('30');
    await page.locator('#volume-button').click();
    await expect(page.locator('#volume-panel')).toContainText('30%');
  });

  test('gagal dimuat: pemutarnya mengatakannya', async ({ page }) => {
    await page.route('**/*.m4a', (route) => route.abort());
    await openApp(page, 'musik');
    const app = frame(page, 'musik');
    await app.getByRole('button', { name: 'Putar', exact: true }).click();
    await expect(app.locator('[data-music-note]')).toContainText('Lagunya tidak bisa dimuat');
    await expect(app.getByRole('button', { name: 'Putar', exact: true })).toBeVisible();
  });
});

test.describe('Mencari lagu', () => {
  test('menurut judul atau musisi, dan Enter memutar yang pertama', async ({ page }) => {
    await openApp(page, 'musik');
    const app = frame(page, 'musik');
    const box = app.getByRole('searchbox', { name: 'Cari judul atau musisi' });
    const songs = app.locator('[data-music-track]').filter({ visible: true });
    await expect(songs).toHaveCount(29);
    await box.fill('mintodog');
    await expect(songs.locator('strong')).toHaveText(['Ocean Trance', 'Sky Trance', 'Cozy Puzzle', 'Trance City']);
    await expect(app.locator('[data-music-found]')).toHaveText('4 lagu ditemukan');
    await box.fill('trance city');
    await box.press('Enter');
    await expect(app.locator('[data-music-title]')).toHaveText('Trance City');
    // Urutan lagunya tetap seluruh daftarnya.
    await app.locator('[data-music="next"]').click();
    await expect(app.locator('[data-music-title]')).toHaveText('Roller Fever');
  });

  test('panah turun ke hasilnya, Escape mengosongkan, dan yang tidak ada diberi tahu', async ({ page }) => {
    await openApp(page, 'musik');
    const app = frame(page, 'musik');
    const box = app.getByRole('searchbox');
    const songs = app.locator('[data-music-track]').filter({ visible: true });
    await box.fill('funky');
    await box.press('ArrowDown');
    await expect(songs.first()).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(box).toBeFocused();
    await box.fill('zzz');
    await expect(songs).toHaveCount(0);
    await expect(app.locator('[data-music-none]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(box).toHaveValue('');
    await expect(songs).toHaveCount(29);
    await expect(app).toBeVisible();
  });

  test('di HP hasilnya di bagian atas selagi mencari, lalu panggungnya kembali', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, 'musik');
    const app = frame(page, 'musik');
    await app.locator('[data-music-songs]').click();
    await app.getByRole('searchbox').fill('underwater');
    const song = app.locator('[data-music-track]').filter({ visible: true });
    await expect(app.locator('.player-stage')).toBeHidden();
    // Papan ketik HP menutupi separuh bawah layarnya.
    const box = (await song.boundingBox())!;
    expect(box.y + box.height).toBeLessThan(422);
    await song.click();
    await expect(app.locator('.player-stage')).toBeVisible();
    await expect(app.locator('[data-music-title]')).toHaveText('Underwater');
  });
});

test.describe('Musik bergaya Metro', () => {
  test('piringannya diketuk untuk memutar, dan digesek untuk maju', async ({ page }) => {
    await openApp(page, 'musik');
    const app = frame(page, 'musik');
    const stage = (await app.locator('[data-player-metro]').boundingBox())!;
    const disc = { x: stage.x + stage.width * 0.6, y: stage.y + stage.height * 0.45 };
    await page.mouse.click(disc.x + 20, disc.y);
    await expect(app.getByRole('button', { name: 'Jeda' })).toBeVisible();
    await app.getByRole('button', { name: 'Jeda' }).click();
    const seconds = async () => {
      const [minute, second] = (await app.locator('[data-music-passed]').textContent())!.split(':').map(Number);
      return minute! * 60 + second!;
    };
    const before = await seconds();
    // Tiga putaran penuh searah jarum jam.
    await page.mouse.move(disc.x + 45, disc.y);
    await page.mouse.down();
    for (let i = 1; i <= 36; i++) await page.mouse.move(disc.x + 45 * Math.cos((i * Math.PI) / 6), disc.y + 45 * Math.sin((i * Math.PI) / 6));
    await page.mouse.up();
    await expect.poll(seconds).toBeGreaterThan(before + 8);
  });

  test('papan beat: menggantikan lagunya, bisa diisi dengan papan ketik, dan tersimpan', async ({ page }) => {
    await openApp(page, 'musik');
    const app = frame(page, 'musik');
    await app.getByRole('button', { name: 'Putar', exact: true }).click();
    const board = app.locator('[data-beat-board]');
    const open = app.getByRole('button', { name: 'Buat beat' });
    await open.click();
    await expect(open).toHaveAttribute('aria-pressed', 'true');
    await expect(board).toBeVisible();
    await expect(app.locator('.player-list')).toBeHidden();

    // Beat dan lagunya tidak berbunyi bersamaan.
    await app.locator('[data-beat-play]').click();
    await expect(app.locator('[data-beat-play]')).toHaveAttribute('data-playing');
    await expect(app.locator('[data-music="toggle"]')).not.toHaveAttribute('data-playing');
    await expect(board.locator('[data-now]').first()).toBeVisible();

    await app.getByRole('button', { name: 'Kosongkan' }).click();
    const filled = board.locator('button[aria-pressed="true"]');
    await expect(filled).toHaveCount(0);
    const kick = board.locator('[data-row="kick"] button');
    await kick.first().focus();
    await page.keyboard.press(' ');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press(' ');
    await expect(kick.nth(4)).toHaveAttribute('aria-pressed', 'true');
    await expect(filled).toHaveCount(2);

    // Jendelanya ditutup: beatnya ikut berhenti.
    await app.locator('[data-window-action="close"]').click();
    await expect(app.locator('[data-beat-play]')).not.toHaveAttribute('data-playing');
    await openApp(page, 'musik');
    await open.click();
    await expect(filled).toHaveCount(2);
  });

  test('tampilan Aurora dan Batang nada tetap bisa dipilih', async ({ page }) => {
    await openApp(page, 'musik');
    const app = frame(page, 'musik');
    for (const name of ['Aurora', 'Batang nada']) {
      await app.getByRole('button', { name, exact: true }).click();
      await expect(app.locator('[data-player-view]')).toBeVisible();
      await expect(app.locator('[data-player-metro]')).toBeHidden();
    }
    await app.getByRole('button', { name: 'Metro', exact: true }).click();
    await expect(app.locator('[data-player-metro]')).toBeVisible();
  });
});

test.describe('Akuarium', () => {
  /** Terangnya airnya, 0 sampai 255. */
  const brightness = async (page: Page) => {
    const { channels } = await sharp(await frame(page, 'akuarium').locator('.tank-glass').screenshot()).stats();
    return (channels[0]!.mean + channels[1]!.mean + channels[2]!.mean) / 3;
  };

  test('diberi makan, ikannya dipanggil, dan malamnya gelap', async ({ page }) => {
    await openApp(page, 'akuarium');
    const app = frame(page, 'akuarium');
    await expect(app.locator('[data-tank]')).toHaveAttribute('data-ready');
    const hint = app.locator('[data-tank-hint]');
    await expect(hint).toBeVisible();
    const life = app.locator('[data-tank-life]');
    const before = await life.screenshot();
    await life.click({ position: { x: 200, y: 160 } });
    await expect(hint).toBeHidden();
    expect((await life.screenshot()).equals(before)).toBe(false);

    await app.getByRole('button', { name: 'Ikan badut' }).click();
    await expect(app.getByRole('status')).toContainText('Ikan badut Amphiprion ocellaris');

    // Kartunya putih, jadi ditutup dulu sebelum terangnya diukur.
    await app.locator('[data-tank-card-close]').click();
    const day = await brightness(page);
    await app.getByRole('button', { name: 'Malam' }).click();
    await expect(app.getByRole('button', { name: 'Malam' })).toHaveAttribute('aria-pressed', 'true');
    expect(await brightness(page)).toBeLessThan(day * 0.6);
  });

  test('ikan yang ditambah tersimpan, dan bisa dikembalikan', async ({ page }) => {
    await openApp(page, 'akuarium');
    const app = frame(page, 'akuarium');
    await expect(app.locator('[data-tank]')).toHaveAttribute('data-ready');
    const reset = app.getByRole('button', { name: 'Isi semula' });
    await expect(reset).toBeHidden();
    await app.getByRole('group', { name: 'Tambah' }).getByRole('button', { name: 'Yellow tang' }).click();
    await expect(reset).toBeVisible();
    await openApp(page, 'akuarium');
    await expect(app.locator('[data-tank]')).toHaveAttribute('data-ready');
    await expect(reset).toBeVisible();
    await reset.click();
    await expect(reset).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('akuarium'))).toBeNull();
  });

  test('daftar ikannya bisa digulir dengan roda mouse, diseret, dan dengan panahnya', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 700 });
    await openApp(page, 'akuarium');
    const app = frame(page, 'akuarium');
    await expect(app.locator('[data-tank]')).toHaveAttribute('data-ready');
    const row = app.locator('[data-tank-row]');
    const at = () => row.evaluate((element) => Math.round(element.scrollLeft));
    const { x, y, width } = (await row.boundingBox())!;
    await page.mouse.move(x + width / 2, y + 20);
    await page.mouse.wheel(0, 240);
    await expect.poll(at).toBeGreaterThan(150);

    // Diseret balik: daftarnya bergeser, dan tidak ada ikan yang ikut ditambah.
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + 400, y + 20, { steps: 6 });
    await page.mouse.up();
    await expect.poll(at).toBe(0);
    await expect(app.locator('[data-tank-tag]')).toBeHidden();

    await app.getByRole('button', { name: 'Hewan berikutnya' }).click();
    await expect.poll(at).toBeGreaterThan(150);
  });

  test('lumba-lumba dan penyu datang saat dipanggil', async ({ page }) => {
    await openApp(page, 'akuarium');
    const app = frame(page, 'akuarium');
    await expect(app.locator('[data-tank]')).toHaveAttribute('data-ready');
    for (const [name, latin] of [['Penyu hijau', 'Chelonia mydas'], ['Lumba-lumba hidung botol', 'Tursiops truncatus']]) {
      await app.getByRole('group', { name: 'Panggil' }).getByRole('button', { name }).click();
      await expect(app.locator('[data-tank-tag]')).toHaveText(name!);
      await expect(app.getByRole('status')).toContainText(`${name} ${latin}`);
    }
  });

  test('pemandangannya bisa diganti, dan pilihannya diingat', async ({ page }) => {
    await openApp(page, 'akuarium');
    const app = frame(page, 'akuarium');
    const tank = app.locator('[data-tank]');
    await expect(tank).toHaveAttribute('data-ready');
    const wreck = app.getByRole('group', { name: 'Pemandangan' }).getByRole('button', { name: 'Kapal karam' });
    await wreck.click();
    await expect(tank).toHaveAttribute('data-place', 'karam');
    await expect(tank).not.toHaveAttribute('data-moving');
    await openApp(page, 'akuarium');
    await expect(wreck).toHaveAttribute('aria-pressed', 'true');
    await expect(tank).toHaveAttribute('data-place', 'karam');
  });

  test('hewannya diklik: kartunya bercerita, dan bisa ditutup', async ({ page }) => {
    await openApp(page, 'akuarium');
    const app = frame(page, 'akuarium');
    await expect(app.locator('[data-tank]')).toHaveAttribute('data-ready');
    await app.getByRole('group', { name: 'Tambah' }).getByRole('button', { name: 'Buntal duri' }).click();
    const card = app.locator('[data-tank-card]');
    await expect(card).toContainText('Bisa sampai 50 cm');
    await expect(card).toContainText('menelan air');
    await card.getByRole('button', { name: 'Tutup' }).click();
    await expect(card).toBeHidden();
  });

  test('kacanya diketuk: getarannya terlihat sebentar', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openApp(page, 'akuarium');
    const app = frame(page, 'akuarium');
    await expect(app.locator('[data-tank]')).toHaveAttribute('data-ready');
    const knock = app.getByRole('group', { name: 'Alat' }).getByRole('button', { name: 'Ketuk kaca' });
    await knock.click();
    await expect(knock).toHaveAttribute('aria-pressed', 'true');
    await app.locator('[data-tank-life]').evaluate((canvas) => {
      const added = new MutationObserver((changes) => changes.some(({ addedNodes }) => [...addedNodes].some((node) => (node as Element).className === 'tank-ring')) && canvas.setAttribute('data-rang', ''));
      added.observe(canvas.parentElement!, { childList: true });
    });
    await app.locator('[data-tank-life]').click({ position: { x: 120, y: 120 } });
    await expect(app.locator('[data-tank-life]')).toHaveAttribute('data-rang');
    await expect(app.locator('.tank-ring')).toHaveCount(0);
  });

  test('bisa diberi makan dengan papan ketik', async ({ page }) => {
    await openApp(page, 'akuarium');
    const app = frame(page, 'akuarium');
    await expect(app.locator('[data-tank]')).toHaveAttribute('data-ready');
    await app.getByRole('application').focus();
    await page.keyboard.press('ArrowRight');
    await expect(app.locator('[data-tank-spot]')).toBeVisible();
    await page.keyboard.press(' ');
    await expect(app.locator('[data-tank-hint]')).toBeHidden();
  });

  test('tanpa kartu grafis terumbunya tetap terlihat', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', ({ message }) => errors.push(message));
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await openApp(page, 'akuarium');
    await expect(frame(page, 'akuarium').locator('.tank-glass')).toHaveCSS('background-image', /taman-karang/);
    expect(await brightness(page)).toBeGreaterThan(60);
    expect(errors).toEqual([]);
  });
});

test.describe('Lukis', () => {
  const ink = (page: Page) =>
    page.locator('[data-paint-paper]').evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i]! + data[i + 1]! + data[i + 2]! < 740) count++;
      return count;
    });

  async function stroke(page: Page) {
    const { x, y } = (await page.locator('[data-paint-paper]').boundingBox())!;
    await page.mouse.move(x + 80, y + 80);
    await page.mouse.down();
    await page.mouse.move(x + 260, y + 160, { steps: 8 });
    await page.mouse.up();
  }

  test('goresannya bisa diurungkan, diulangi, dan dijadikan latar', async ({ page }) => {
    await openApp(page, 'lukis');
    const app = frame(page, 'lukis');
    const undo = app.getByRole('button', { name: 'Urungkan' });
    await expect(undo).toBeDisabled();
    await stroke(page);
    const drawn = await ink(page);
    expect(drawn).toBeGreaterThan(1000);
    await undo.click();
    expect(await ink(page)).toBe(0);
    await app.getByRole('button', { name: 'Ulangi' }).click();
    expect(await ink(page)).toBe(drawn);

    await app.getByRole('button', { name: 'Jadikan latar' }).click();
    await expect(page.locator('.desktop')).toHaveCSS('background-image', /blob:/);
    await page.locator('.start-others [data-open="latar"]').dispatchEvent('click');
    await page.locator('.wallpapers button').nth(1).click();
    await expect(page.locator('.desktop')).not.toHaveCSS('background-image', /blob:/);
  });

  test('capnya tercetak, dan cermin menggandakan goresannya', async ({ page }) => {
    await openApp(page, 'lukis');
    const app = frame(page, 'lukis');
    const paper = page.locator('[data-paint-paper]');
    await app.getByRole('button', { name: 'Cap', exact: true }).click();
    await app.getByRole('button', { name: 'Hati' }).click();
    await paper.click({ position: { x: 90, y: 90 } });
    const once = await ink(page);
    expect(once).toBeGreaterThan(200);

    await app.getByRole('button', { name: 'Kertas baru' }).click();
    await app.getByRole('button', { name: 'Cermin kiri dan kanan' }).click();
    await paper.click({ position: { x: 90, y: 90 } });
    const twice = await ink(page);
    expect(twice).toBeGreaterThan(once * 1.8);
    expect(twice).toBeLessThan(once * 2.2);
  });

  test('pipet mengambil warna dari kertasnya', async ({ page }) => {
    await openApp(page, 'lukis');
    const app = frame(page, 'lukis');
    const paper = page.locator('[data-paint-paper]');
    const mix = app.locator('[data-paint-mix]');
    await app.locator('[data-paint-colour]').nth(3).click();
    const colour = await mix.inputValue();
    await app.getByRole('button', { name: 'Ember cat' }).click();
    await paper.click({ position: { x: 60, y: 60 } });
    await app.locator('[data-paint-colour]').nth(8).click();
    await expect(mix).not.toHaveValue(colour);
    await app.getByRole('button', { name: 'Pipet warna' }).click();
    await paper.click({ position: { x: 60, y: 60 } });
    await expect(mix).toHaveValue(colour);
  });

  test('gambarnya bisa disimpan sebagai berkas', async ({ page }) => {
    await openApp(page, 'lukis');
    const [file] = await Promise.all([page.waitForEvent('download'), frame(page, 'lukis').getByRole('button', { name: 'Simpan gambar' }).click()]);
    expect(file.suggestedFilename()).toBe('Lukis.png');
  });

  test('bisa menggambar dengan papan ketik', async ({ page }) => {
    await openApp(page, 'lukis');
    await page.locator('[data-paint-paper]').focus();
    await page.keyboard.down(' ');
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.up(' ');
    expect(await ink(page)).toBeGreaterThan(500);
  });
});

test('Akuarium di layar penuh selalu punya tombol keluar yang menyebut Esc', async ({ page }) => {
  await openApp(page, 'akuarium');
  const app = frame(page, 'akuarium');
  await expect(app.locator('[data-tank]')).toHaveAttribute('data-ready');
  const leave = app.locator('[data-tank-leave]');
  const full = () => page.evaluate(() => document.fullscreenElement !== null);
  await expect(leave).toBeHidden();
  await app.locator('[data-tank-full]').click();
  await expect.poll(full).toBe(true);
  await expect(leave).toBeVisible();
  await expect(leave).toContainText('Keluar layar penuh');
  await expect(leave.locator('kbd')).toHaveText('Esc');
  // Tombol lainnya menghilang kalau tidak disentuh, yang ini tidak.
  await expect(app.locator('[data-tank]')).toHaveAttribute('data-idle', '', { timeout: 10_000 });
  await expect(leave).toBeVisible();
  await leave.click();
  await expect.poll(full).toBe(false);
  await expect(app).toBeVisible();
});
