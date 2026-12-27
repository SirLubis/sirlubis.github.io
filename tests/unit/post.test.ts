import { describe, expect, test } from 'vitest';
import { LOCALES } from '../../src/lib/i18n';
import { clip, POST_END, postLines, withVisitor } from '../../src/lib/post';

const lines = (works: string[]) =>
  postLines({ title: 'Portofolio', name: 'Budi Santoso', works, locales: LOCALES, loading: 'Memuat portofolio...' });

describe('postLines', () => {
  test.each([0, 1, 2, 3])('%i karya: barisnya urut, tidak bertumpuk, dan sempat tampil', (count) => {
    const found = lines(['Satu', 'Dua', 'Tiga'].slice(0, count));
    const times = found.map(({ at }) => at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(Math.max(...times)).toBeLessThan(POST_END - 100);

    const rows = found.map(({ row }) => row);
    expect(new Set(rows).size).toBe(rows.length);
    // Layar teksnya setinggi 14 baris.
    expect(Math.max(...rows)).toBeLessThan(14);
  });

  test('isinya data website yang sebenarnya', () => {
    const texts = lines(['KosAtlas', 'LAero PDF']).map(({ text }) => text);
    expect(texts).toEqual([
      'Portofolio BIOS',
      'Budi Santoso',
      'KB',
      'KosAtlas',
      'LAero PDF',
      'ID EN JA ZH ES PT HI',
      'Memuat portofolio...',
    ]);
  });

  test('yang diberi OK hanya karya dan bahasa', () => {
    const checked = lines(['KosAtlas']).filter(({ ok }) => ok);
    expect(checked.map(({ text }) => text)).toEqual(['KosAtlas', 'ID EN JA ZH ES PT HI']);
  });
});

describe('clip', () => {
  const width = (text: string) => [...text].length * 8;

  test('teks yang muat tidak berubah', () => {
    expect(clip('LAero PDF', 72, width)).toBe('LAero PDF');
    expect(clip('', 72, width)).toBe('');
  });

  test('teks yang kepanjangan dipotong dan diberi titik-titik', () => {
    expect(clip('KosAtlas Undip', 80, width)).toBe('KosAtlas…');
    expect(clip('KosAtlas Undip', 96, width)).toBe('KosAtlas Un…');
  });

  test('tidak memotong di tengah huruf Hindi atau emoji', () => {
    // Tanda vokal di akhir potongan ikut dibuang, bukan ditinggal tanpa huruf berikutnya.
    expect(clip('परियोजना', 32, width)).toBe('पर…');
    expect(clip('a👩‍💻bc', 32, width)).toBe('a👩…');
  });

  test('ruang yang sangat sempit tetap menghasilkan teks yang muat', () => {
    expect(clip('KosAtlas', 8, width)).toBe('…');
  });
});

test('nama pengunjung diperiksa tepat sebelum baris terakhir, tanpa menimpa baris lain', () => {
  const usual = lines(['Satu', 'Dua', 'Tiga']);
  const found = withVisitor(usual, 'Rafie');
  expect(found).toHaveLength(usual.length + 1);
  expect(found.at(-2)).toMatchObject({ text: 'Rafie', ok: true });
  const [rows, times] = [found.map(({ row }) => row), found.map(({ at }) => at)];
  expect(new Set(rows).size).toBe(rows.length);
  expect(times).toEqual([...times].sort((a, b) => a - b));
});
