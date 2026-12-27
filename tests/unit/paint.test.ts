import { describe, expect, test } from 'vitest';
import { copies, fill, history, MIRRORS, outline, rainbow, stampPath, STAMPS } from '../../src/lib/paint';

const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const RED = [255, 0, 0, 255] as const;

/** Gambar dari huruf: `#` garis hitam, `.` kertas. */
function drawing(rows: string[]) {
  const data = new Uint8ClampedArray(rows.join('').split('').flatMap((cell) => (cell === '#' ? BLACK : WHITE)));
  return { data, width: rows[0]!.length, height: rows.length };
}
const shown = ({ data, width }: { data: Uint8ClampedArray; width: number }) =>
  Array.from({ length: data.length / 4 / width }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const [r, g] = data.subarray((y * width + x) * 4);
      return r === 255 && g === 0 ? 'r' : r === 0 ? '#' : '.';
    }).join(''),
  );

test('ember mengisi sampai ke garisnya, tidak menembus sudut', () => {
  const image = drawing(['.....', '.###.', '.#.#.', '.###.', '.....']);
  expect(fill(image, 2, 2, RED)).toBe(true);
  expect(shown(image)).toEqual(['.....', '.###.', '.#r#.', '.###.', '.....']);
  expect(fill(image, 0, 0, RED)).toBe(true);
  expect(shown(image)).toEqual(['rrrrr', 'r###r', 'r#r#r', 'r###r', 'rrrrr']);
});

test('tidak berubah kalau warnanya sudah sama atau di luar kertas', () => {
  const image = drawing(['...']);
  fill(image, 0, 0, RED);
  expect(fill(image, 1, 0, RED)).toBe(false);
  expect(fill(image, 9, 0, RED)).toBe(false);
});

test('urungkan dan ulangi, dengan jumlah langkah yang dibatasi', () => {
  const steps = history<string>(3);
  for (const step of ['a', 'b', 'c', 'd', 'e']) steps.push(step);
  expect(steps.undo()).toBe('d');
  expect(steps.undo()).toBe('c');
  expect(steps.undo()).toBeUndefined();
  expect(steps.redo()).toBe('d');
  steps.push('x');
  expect(steps.redo()).toBeUndefined();
  expect(steps.undo()).toBe('d');
  expect([steps.canUndo, steps.canRedo]).toEqual([true, true]);
});

describe('cermin', () => {
  test('sebanyak pilihannya, dan yang pertama titiknya sendiri', () => {
    for (const many of MIRRORS) {
      const all = copies(many, 200, 100).map((twin) => twin({ x: 30, y: 20 }));
      expect(all).toHaveLength(many);
      expect(all[0]).toEqual({ x: 30, y: 20 });
      expect(new Set(all.map(({ x, y }) => `${x.toFixed(3)} ${y.toFixed(3)}`)).size).toBe(many);
    }
  });

  test('kiri dan kanan berhadapan, dan kaleidoskopnya sama jauh dari tengah', () => {
    expect(copies(2, 200, 100)[1]!({ x: 30, y: 20 })).toEqual({ x: 170, y: 20 });
    for (const twin of copies(12, 200, 100)) {
      const { x, y } = twin({ x: 30, y: 20 });
      expect(Math.hypot(x - 100, y - 50)).toBeCloseTo(Math.hypot(70, 30));
    }
  });
});

test('bentuknya selebar tarikannya', () => {
  const [from, to] = [{ x: 10, y: 20 }, { x: 110, y: 80 }];
  for (const shape of ['box', 'oval'] as const) {
    const points = outline(shape, from, to, 8).flat();
    expect([Math.min(...points.map(({ x }) => x)), Math.max(...points.map(({ x }) => x))].map(Math.round)).toEqual([10, 110]);
    expect([Math.min(...points.map(({ y }) => y)), Math.max(...points.map(({ y }) => y))].map(Math.round)).toEqual([20, 80]);
  }
  expect(outline('arrow', from, to, 8)[1]![1]).toEqual(to);
});

test('tiap cap punya jalurnya sendiri, dan pelanginya berputar', () => {
  expect(new Set(STAMPS.map(stampPath)).size).toBe(STAMPS.length);
  for (const stamp of STAMPS) expect(stampPath(stamp)).toMatch(/^M[-.\d]/);
  expect(rainbow(0, 100)).toBe(rainbow(100, 100));
  expect(rainbow(0, 100)).not.toBe(rainbow(50, 100));
});
