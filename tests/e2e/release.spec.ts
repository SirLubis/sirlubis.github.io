import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { LOCALES } from '../../src/lib/i18n';

// Memeriksa hasil build seperti yang terbit: tanpa contoh, dan foldernya bukan folder bawaan.
const OUT = 'dist-rilis';
const SITE = 'https://website.test';
const BASE = '/lain/';

/** Alamat -> file di hasil build. Huruf besar dan kecil dibedakan, seperti di GitHub Pages. */
const published = new Map<string, string>();
const read = (url: string) => readFileSync(`${OUT}/${published.get(url)}`, 'utf8');
const pages = () => [...published.keys()].filter((url) => url.endsWith('/'));

// Satu kali build untuk semua tes di file ini.
test.describe.configure({ mode: 'default' });

test.beforeAll(() => {
  test.setTimeout(90_000);
  execFileSync(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build', '--outDir', OUT], {
    env: {
      ...process.env,
      SITE_URL: SITE,
      BASE_PATH: BASE,
      PUBLIC_SHOW_SAMPLES: '',
      ASTRO_TELEMETRY_DISABLED: '1',
    },
    stdio: 'pipe',
  });
  for (const entry of readdirSync(OUT, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/').slice(OUT.length + 1);
    published.set(BASE + file, file);
    if (entry.name === 'index.html') published.set(BASE + file.slice(0, -'index.html'.length), file);
  }
});

test('setiap bahasa punya desktop, versi ringkas, dan halaman proyek', () => {
  for (const lang of LOCALES) {
    for (const path of ['', 'ringkas/', 'proyek/laero-pdf/']) {
      expect([...published.keys()]).toContain(`${BASE}${lang}/${path}`);
    }
  }
});

test('semua tautan dan gambar internal ada filenya', () => {
  const broken: string[] = [];
  let checked = 0;

  const check = (link: string, from: string) => {
    const url = new URL(link.replaceAll('&amp;', '&'), SITE + from);
    if (url.hostname === 'localhost') broken.push(`${from}: ${link}`);
    if (url.origin !== SITE) return;
    checked++;
    const target = decodeURIComponent(url.pathname);
    const id = decodeURIComponent(url.hash.slice(1));
    if (!published.has(target) || (id && !read(target).includes(`id="${id}"`))) {
      broken.push(`${from}: ${link}`);
    }
  };

  for (const page of pages()) {
    const html = read(page);
    for (const [, link] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) check(link, page);
    for (const [, link] of html.matchAll(/\scontent="(https?:[^"]+)"/g)) check(link, page);
    for (const [, set] of html.matchAll(/\ssrcset="([^"]+)"/g)) {
      for (const item of set.split(',')) check(item.trim().split(' ')[0], page);
    }
  }
  for (const css of [...published.keys()].filter((url) => url.endsWith('.css'))) {
    for (const [, link] of read(css).matchAll(/url\(["']?([^"')]+)/g)) check(link, css);
  }

  expect(checked).toBeGreaterThan(200);
  expect(broken).toEqual([]);
});

// Di versi contoh tabnya lebih banyak, jadi diperiksa di hasil yang terbit.
for (const viewport of [{ width: 820, height: 1180 }, { width: 1180, height: 820 }]) {
  test.describe(`tablet ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, contextOptions: { reducedMotion: 'reduce' } });

    test('semua tab Karya Unggulan terlihat utuh di tiap bahasa', async ({ page }) => {
      test.setTimeout(60_000);
      await page.route(`${SITE}/**`, (route) => {
        const file = published.get(decodeURIComponent(new URL(route.request().url()).pathname));
        return file ? route.fulfill({ path: `${OUT}/${file}` }) : route.fulfill({ status: 404 });
      });
      await page.addInitScript(() => {
        sessionStorage.setItem('desktop', '1');
        sessionStorage.setItem('balloon', '1');
      });
      for (const lang of LOCALES) {
        await page.goto(`${SITE}${BASE}${lang}/`);
        const tabs = page.locator('[data-window="unggulan"] .player-tabs .nav-pane');
        await expect(tabs).toBeVisible();
        const cut = await tabs.evaluate((pane) => pane.querySelector('li:last-child')!.getBoundingClientRect().right - pane.getBoundingClientRect().right);
        expect(cut, lang).toBeLessThanOrEqual(0.5);
      }
    });
  });
}

test('tidak ada data pribadi, contoh, atau draf yang ikut terbit', () => {
  // Judul karya yang masih draf, contoh, atau menunggu izin kelompok.
  const hidden = ['projects', 'gallery'].flatMap((folder) =>
    readdirSync(`src/content/${folder}`)
      .map((file) => readFileSync(`src/content/${folder}/${file}`, 'utf8'))
      .filter(
        (yaml) =>
          /^published: false/m.test(yaml) ||
          /^sample: true/m.test(yaml) ||
          (/^group: true/m.test(yaml) && !/^groupPermission: true/m.test(yaml)),
      )
      .map((yaml) => yaml.match(/^title:\s+id: "(.+)"/m)![1]),
  );
  expect(hidden).toContain('[CONTOH] Judul proyek');

  const found: string[] = [];
  for (const [url, file] of published) {
    if (/contoh|sample/i.test(file)) found.push(file);
    if (!/\.(html|css|js|json|xml|txt|svg)$/.test(file)) continue;
    const content = read(url);
    const visible = content.replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]+>/g, ' ');
    for (const secret of [/\bNPM\b/, /(\+62|08)\d{8,}/, /\[(CONTOH|SAMPLE)\]/]) {
      if (secret.test(content)) found.push(`${file}: ${secret}`);
    }
    // Nomor telepon yang ditulis dengan spasi atau tanda hubung.
    if (/(\+62|\b08)(?:[\s.-]?\d){8,}/.test(visible)) found.push(`${file}: nomor telepon`);
    for (const title of hidden) if (content.includes(title)) found.push(`${file}: ${title}`);
  }
  expect(found).toEqual([]);
});
