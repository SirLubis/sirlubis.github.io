import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { UI } from '../../src/i18n';
import { LOCALES } from '../../src/lib/i18n';

const css = readFileSync('src/styles/aero.css', 'utf8');

test('huruf judulnya punya semua aksara yang dipakai judul dan sapaannya di setiap bahasa', () => {
  const ranges = [...css.matchAll(/font-family: Judul;[^}]+unicode-range: ([^;]+);/g)].flatMap(([, list]) => list.split(', '));
  const spans = ranges.map((range) => range.slice(2).split('-').map((code) => parseInt(code, 16)));
  const covered = (letter: string) => spans.some(([from, to = from]) => letter.codePointAt(0)! >= from! && letter.codePointAt(0)! <= to!);
  for (const lang of LOCALES) {
    for (const key of ['site.title', 'boot.hello', 'welcome', 'welcome.name'] as const) {
      for (const letter of UI[lang][key].replace('{name}', '')) expect(covered(letter), `${lang}: ${letter}`).toBe(true);
    }
  }
});

test('setiap berkas huruf tercatat asal dan lisensinya', () => {
  const credits = readFileSync('docs/kredit-huruf.md', 'utf8');
  for (const [, file] of css.matchAll(/\.\.\/fonts\/([\w-]+\.woff2)/g)) expect(credits).toContain(file);
  expect(readFileSync('public/lisensi-huruf.txt', 'utf8')).toContain('SIL OPEN FONT LICENSE Version 1.1');
});
