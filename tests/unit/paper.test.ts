import { describe, expect, test } from 'vitest';
import { between, cropped, pack, twins, within } from '../../src/lib/paper';

const words = (text: string) => text.split(' ').map((word, id) => ({ text: word, id }));

describe('twins', () => {
  test('kata yang sama berpasangan menurut urutannya, juga kalau ada yang berulang', () => {
    const page = words('Membuat website dan game, dan website lain');
    expect(twins(words('website dan dan website'), page).map((word) => word?.id)).toEqual([1, 2, 4, 5]);
  });

  test('kata yang tidak ada di halamannya tidak berpasangan, dan tidak mengacaukan sesudahnya', () => {
    expect(twins(words('satu dua tiga'), words('satu tiga')).map((word) => word?.id)).toEqual([0, undefined, 1]);
    expect(twins(words('satu'), [])).toEqual([undefined]);
  });
});

test('between mulai tepat di kotak pertama dan berakhir tepat di kotak kedua', () => {
  const [a, b] = [{ left: 0, top: 10, width: 20, height: 30 }, { left: 100, top: 50, width: 40, height: 10 }];
  expect(between(a, b, 0)).toEqual(a);
  expect(between(a, b, 1)).toEqual(b);
  expect(between(a, b, 0.5)).toEqual({ left: 50, top: 30, width: 30, height: 20 });
});

describe('cropped', () => {
  const photo = { width: 2000, height: 750 };

  test('kotak yang lebih sempit memotong kiri dan kanannya, sesuai letaknya', () => {
    const box = { left: 0, top: 0, width: 750, height: 750 };
    expect(cropped(photo, box, 0)).toEqual({ left: 0, top: 0, width: 0.375, height: 1 });
    expect(cropped(photo, box, 1).left).toBeCloseTo(0.625);
  });

  test('kotak yang lebih lebar memotong atasnya, karena fotonya menempel di bawah', () => {
    const { left, top, width, height } = cropped(photo, { left: 5, top: 5, width: 4000, height: 750 }, 0.5);
    expect([left, top, width, height]).toEqual([0, 0.5, 1, 0.5]);
  });
});

test('within memindahkan potongan ke satuan pemandangannya', () => {
  const area = { left: 1450, top: -360, width: 950, height: 1520 };
  expect(within(area, { left: 0, top: 0.5, width: 1, height: 0.5 })).toEqual({ left: 1450, top: 400, width: 950, height: 760 });
});

test('pack tidak menumpuk dan tidak melewati lebarnya', () => {
  const sizes = Array.from({ length: 60 }, (_, i) => ({ width: 20 + ((i * 37) % 90), height: 10 + ((i * 13) % 40) }));
  const { boxes, height } = pack(sizes, 256);
  boxes.forEach((a, i) => {
    expect(a).toMatchObject(sizes[i]!);
    expect(a.left + a.width).toBeLessThanOrEqual(256);
    expect(a.top + a.height).toBeLessThanOrEqual(height);
    for (const b of boxes.slice(i + 1)) {
      const apart =
        a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;
      expect(apart).toBe(true);
    }
  });
});
