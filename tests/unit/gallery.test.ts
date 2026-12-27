import { expect, test } from 'vitest';
import { byCategory } from '../../src/lib/gallery';

test('isi Galeri berkelompok menurut jenis, tanpa jenis yang kosong', () => {
  const items = [
    { category: 'desain', title: 'a' },
    { category: 'peta', title: 'b' },
    { category: 'desain', title: 'c' },
  ] as const;
  expect(byCategory(items)).toEqual([
    { category: 'peta', items: [items[1]] },
    { category: 'desain', items: [items[0], items[2]] },
  ]);
  expect(byCategory([])).toEqual([]);
});
