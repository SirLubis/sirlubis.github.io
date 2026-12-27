// Mengambil huruf judul dari Google Fonts, hanya aksara yang dipakai `site.title`, lalu menyimpannya di src/fonts.
// Dijalankan lagi kalau judulnya berubah. Sesudahnya cocokkan `unicode-range` di src/styles/aero.css.
//
//   node scripts/huruf.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

/** Peramban biasa mendapat berkas woff2, yang lain mendapat ttf. */
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' };
const FONTS = [
  ['judul-latin', 'Comfortaa:wght@600', ['id', 'en', 'es', 'pt']],
  ['judul-cjk', 'M PLUS Rounded 1c:wght@500', ['ja', 'zh']],
  ['judul-hindi', 'Baloo 2:wght@500', ['hi']],
];

mkdirSync('src/fonts', { recursive: true });
for (const [name, family, languages] of FONTS) {
  const titles = languages.map((lang) => JSON.parse(readFileSync(`src/i18n/ui/${lang}.json`, 'utf8'))['site.title']);
  const letters = [...new Set(titles.join(''))].sort();
  const url = `https://fonts.googleapis.com/css2?family=${family.replaceAll(' ', '+')}&text=${encodeURIComponent(letters.join(''))}`;
  const css = await (await fetch(url, { headers: HEADERS })).text();
  const font = Buffer.from(await (await fetch(css.match(/url\((https:[^)]+)\)/)[1])).arrayBuffer());
  writeFileSync(`src/fonts/${name}.woff2`, font);
  console.log(name, font.length, letters.map((letter) => `U+${letter.codePointAt(0).toString(16)}`).join(', '));
}
