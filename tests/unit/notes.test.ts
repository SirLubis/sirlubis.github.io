import { expect, test } from 'vitest';
import { APART, keepInside, stack } from '../../src/lib/notes';

const note = { width: 216, height: 260 };

test('catatannya berderet ke bawah menempel di sisi kanan', () => {
  expect(stack([note, note], 1500, { width: 1600, height: 800 })).toEqual([
    { x: 1284, y: APART },
    { x: 1284, y: 260 + 2 * APART },
  ]);
});

test('di layar pendek yang tidak muat pindah ke sebelah kirinya, tanpa menumpuk', () => {
  expect(stack([note, note], 1500, { width: 1600, height: 480 })).toEqual([
    { x: 1284, y: APART },
    { x: 1284 - 216 - APART, y: APART },
  ]);
});

test('catatan yang diseret tidak bisa keluar dari desktop, dan ikut masuk saat jendelanya mengecil', () => {
  const room = { width: 1000, height: 600 };
  expect(keepInside({ x: -80, y: -5 }, note, room)).toEqual({ x: 0, y: 0 });
  expect(keepInside({ x: 1500, y: 900 }, note, room)).toEqual({ x: 784, y: 340 });
  expect(keepInside({ x: 10, y: 40 }, { width: 216, height: 700 }, room)).toEqual({ x: 10, y: 0 });
});

test('yang tidak punya ruang tidak diberi tempat', () => {
  expect(stack([note, note], 200, { width: 844, height: 350 })).toEqual([null, null]);
  expect(stack([note, note], 440, { width: 480, height: 480 })).toEqual([{ x: 224, y: APART }, null]);
  expect(stack([note], 1500, { width: 1600, height: 200 })).toEqual([null]);
});

test('menghindari semua ikon, juga yang di kolom berikutnya', () => {
  // Ponsel miring: ikonnya lima kolom, dan hanya di sebelah kanannya yang kosong.
  const icons = [0, 118, 236, 354, 472].map((x) => ({ x, y: 15, width: 112, height: 312 }));
  const sizes = [{ width: 216, height: 260 }, { width: 216, height: 188 }];
  expect(stack(sizes, 830, { width: 844, height: 342 }, icons)).toEqual([{ x: 614, y: APART }, null]);
  // Ikon yang digeser pengunjung ke tengah layar juga tidak tertutup.
  expect(stack([sizes[0]!], 1200, { width: 1400, height: 700 }, [{ x: 1040, y: 100, width: 112, height: 95 }])).toEqual([{ x: 984, y: 209 }]);
});
