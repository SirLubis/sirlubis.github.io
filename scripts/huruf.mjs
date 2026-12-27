// Mengambil huruf judul dari Google Fonts, hanya aksara yang dipakai judul dan sapaannya, lalu menyimpannya di src/fonts.
// Dijalankan lagi kalau tulisannya berubah. Sesudahnya cocokkan `unicode-range` di src/styles/aero.css.
//
//   node scripts/huruf.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

/** Peramban biasa mendapat berkas woff2, yang lain mendapat ttf. */
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' };
/** Nama pengunjung ikut ditulis dengan huruf ini, jadi huruf Latinnya lengkap. */
const LATIN = [...Array(95).keys()].map((i) => String.fromCodePoint(32 + i)).join('') + [...Array(64).keys()].map((i) => String.fromCodePoint(0xc0 + i)).join('');
const KEYS = ['site.title', 'boot.hello', 'welcome', 'welcome.name'];
const FONTS = [
  ['judul-latin', 'Comfortaa:wght@600', ['id', 'en', 'es', 'pt']],
  ['judul-cjk', 'M PLUS Rounded 1c:wght@500', ['ja', 'zh']],
  ['judul-hindi', 'Baloo 2:wght@500', ['hi']],
];

mkdirSync('src/fonts', { recursive: true });
for (const [name, family, languages] of FONTS) {
  const latin = name === 'judul-latin';
  const titles = languages.flatMap((lang) => {
    const texts = JSON.parse(readFileSync(`src/i18n/ui/${lang}.json`, 'utf8'));
    return KEYS.map((key) => texts[key].replace('{name}', ''));
  });
  const letters = [...new Set((latin ? LATIN : titles.join('')).replace(/[\u0020-\u007e]/g, (letter) => (latin ? letter : '')))].sort();
  const url = `https://fonts.googleapis.com/css2?family=${family.replaceAll(' ', '+')}&text=${encodeURIComponent(letters.join(''))}`;
  const css = await (await fetch(url, { headers: HEADERS })).text();
  const font = Buffer.from(await (await fetch(css.match(/url\((https:[^)]+)\)/)[1])).arrayBuffer());
  writeFileSync(`src/fonts/${name}.woff2`, font);
  console.log(name, font.length, letters.map((letter) => `U+${letter.codePointAt(0).toString(16)}`).join(', '));
}
