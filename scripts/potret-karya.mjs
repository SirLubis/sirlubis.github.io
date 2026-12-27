// Memotret Kost For You dan LAero PDF dari alamat aslinya, untuk gambar tambahan di halaman karyanya.
//
//   node scripts/potret-karya.mjs            semuanya
//   node scripts/potret-karya.mjs zona gabung   hanya yang disebut
//
// Butuh internet. Jalankan lagi kalau tampilan website itu berubah.
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const OUT = 'src/content/gambar/';
const KOST = 'https://sirlubis.github.io/kost-for-you-undip/#/';
const LAERO = 'https://sirlubis.github.io/laero-pdf/';
const SIZE = { width: 1280, height: 720 };

const browser = await chromium.launch({ channel: 'msedge' });

async function open(url, viewport = SIZE) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1.5, locale: 'id-ID' });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'networkidle', timeout: 45_000 });
  await page.waitForTimeout(1500);
  return page;
}

async function save(name, png) {
  const file = `${OUT}${name}.jpg`;
  await sharp(png).resize(1600, 900).jpeg({ quality: 84, mozjpeg: true }).toFile(file);
  console.log(`${file} ${Math.round(statSync(file).size / 1024)} KB`);
}

/** Halaman petanya dari dekat, untuk gambar kecil: layarnya lebih sempit, jadi tulisan dan titiknya lebih besar. */
async function near() {
  const page = await open(`${KOST}peta`, { width: 1040, height: 585 });
  await page.locator('.leaflet-control-zoom-in, [title*="erbesar"], [aria-label*="erbesar"]').first().click();
  await page.waitForTimeout(900);
  // Kampus dan kosnya digeser ke atas bagan harganya.
  await page.mouse.move(940, 420);
  await page.mouse.down();
  await page.mouse.move(960, 330, { steps: 12 });
  await page.waitForTimeout(300);
  await page.mouse.up();
  await page.mouse.move(250, 20);
  await page.waitForTimeout(2200);
  await save('kost-for-you-dekat', await page.screenshot());
}

/** Pembukaan berandanya, saat nama fakultas yang berganti-ganti itu berhenti di satu nama. */
async function opening() {
  const page = await open(KOST, { width: 1120, height: 630 });
  await page.getByText('FIB.', { exact: true }).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(700);
  await save('kost-for-you-beranda', await page.screenshot());
}

/** Berhenti di atas daftar kos: foto kamarnya milik pemilik iklan, jadi tidak ikut dipotret. */
async function ranking() {
  const page = await open(`${KOST}ideal`);
  await page.evaluate(() => scrollTo(0, 125));
  await page.waitForTimeout(600);
  await save('kost-for-you-peringkat', await page.screenshot());
}

async function statistics() {
  const page = await open(`${KOST}statistik`);
  // Grafiknya baru digambar setelah terlihat.
  for (let y = 0; y < 2400; y += 300) {
    await page.evaluate((top) => scrollTo(0, top), y);
    await page.waitForTimeout(250);
  }
  await page.evaluate(() => scrollTo(0, 585));
  await page.waitForTimeout(900);
  await save('kost-for-you-statistik', await page.screenshot());
}

/** Kos tanpa foto, digulir sampai grafik ketinggian rutenya terlihat. */
async function climb() {
  const page = await open(`${KOST}peta`);
  await page.getByText('Daftar', { exact: false }).first().click();
  await page.locator('.kos-card:has(.kosong)').first().click();
  await page.waitForTimeout(2500);
  await page.locator('.prof-svg').scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await save('kost-for-you-tanjakan', await page.screenshot());
}

/** Zona 5, 10, dan 15 menit jalan kaki dari sebuah gedung. */
async function zones() {
  const page = await open(`${KOST}peta`);
  await page.getByText('Layer & Legenda').first().click();
  await page.waitForTimeout(600);
  await page.locator('label', { hasText: 'Zona jangkauan jalan kaki' }).locator('input').check({ force: true });
  await page.locator('.leaflet-control-zoom-in, [title*="erbesar"], [aria-label*="erbesar"]').first().click();
  await page.waitForTimeout(2500);
  await save('kost-for-you-zona', await page.screenshot());
}

/** PDF contohnya halaman LAero PDF sendiri, supaya tidak ada berkas orang lain di gambarnya. */
async function tool(name, file, pdf, { offline = false } = {}) {
  const page = await open(offline ? LAERO : `${LAERO}${name}/`);
  if (offline) {
    // Berkas situsnya sudah tersimpan di browser, lalu internetnya diputus dan alatnya dibuka.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.waitForTimeout(4000);
    await page.context().setOffline(true);
    await page.goto(`${LAERO}${name}/`);
  }
  await page.locator('input[type=file]').first().setInputFiles(name === 'gabung' ? [pdf, short] : pdf);
  await page.waitForTimeout(4500);
  await save(file, await page.screenshot());
}

const pdf = join(mkdtempSync(join(tmpdir(), 'karya-')), 'laero-pdf.pdf');
const source = await open(LAERO, { width: 1100, height: 1500 });
await source.emulateMedia({ media: 'screen' });
await source.pdf({ path: pdf, width: '1100px', height: '1500px', printBackground: true });

const short = join(dirname(pdf), 'cara-pakai.pdf');
await source.pdf({ path: short, width: '1100px', height: '1500px', printBackground: true, pageRanges: '2' });

const shots = {
  beranda: opening,
  dekat: near,
  peringkat: ranking,
  statistik: statistics,
  tanjakan: climb,
  zona: zones,
  atur: () => tool('atur', 'laero-pdf-atur', pdf),
  kompres: () => tool('kompres', 'laero-pdf-kompres', pdf),
  gabung: () => tool('gabung', 'laero-pdf-gabung', pdf),
  luring: () => tool('watermark', 'laero-pdf-luring', pdf, { offline: true }),
  'tanda-tangan': () => tool('tanda-tangan', 'laero-pdf-tanda-tangan', pdf),
};
const wanted = process.argv.slice(2);
await Promise.all((wanted.length ? wanted : Object.keys(shots)).map((name) => shots[name]()));
await browser.close();
