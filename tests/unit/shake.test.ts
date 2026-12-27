import { expect, test } from 'vitest';
import { createShake } from '../../src/lib/shake';

/** Menggerakkan kursornya lewat titik-titik ini, 20 piksel sekali, `ms` tiap gerakan. */
function swing(points: number[], ms = 12): number {
  const feel = createShake();
  let time = 0;
  let felt = 0;
  let x = points[0]!;
  feel(x, time);
  for (const to of points.slice(1)) {
    while (x !== to) {
      x += Math.sign(to - x) * Math.min(20, Math.abs(to - x));
      time += ms;
      if (feel(x, time)) felt++;
    }
  }
  return felt;
}

test('digoyang cepat ke kiri dan ke kanan terasa sekali', () => {
  expect(swing([0, 100, 0, 100, 0, 100])).toBe(1);
});

test('digeser biasa, bolak-balik pelan, atau sedikit gemetar bukan goyangan', () => {
  expect(swing([0, 900])).toBe(0);
  expect(swing([0, 300, 40])).toBe(0);
  expect(swing([0, 100, 0, 100, 0, 100, 0], 90)).toBe(0);
  expect(swing([0, 12, 0, 12, 0, 12, 0, 12, 0])).toBe(0);
});

test('digoyang terus: terasa lagi setelah goyangan berikutnya lengkap', () => {
  expect(swing([0, 100, 0, 100, 0, 100, 0, 100, 0, 100])).toBe(2);
});
