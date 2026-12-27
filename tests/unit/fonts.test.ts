import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { UI } from '../../src/i18n';
import { LOCALES } from '../../src/lib/i18n';

const css = readFileSync('src/styles/aero.css', 'utf8');

test('huruf judulnya punya semua aksara yang dipakai judul di setiap bahasa', () => {
  const ranges = [...css.matchAll(/unicode-range: ([^;]+);/g)].flatMap(([, list]) => list.split(', '));
  const letters = new Set(ranges.map((code) => String.fromCodePoint(parseInt(code.slice(2), 16))));
  for (const lang of LOCALES) for (const letter of UI[lang]['site.title']) expect(letters, `${lang}: ${letter}`).toContain(letter);
});

test('setiap berkas huruf tercatat asal dan lisensinya', () => {
  const credits = readFileSync('docs/kredit-huruf.md', 'utf8');
  for (const [, file] of css.matchAll(/\.\.\/fonts\/([\w-]+\.woff2)/g)) expect(credits).toContain(file);
  expect(readFileSync('public/lisensi-huruf.txt', 'utf8')).toContain('SIL OPEN FONT LICENSE Version 1.1');
});
