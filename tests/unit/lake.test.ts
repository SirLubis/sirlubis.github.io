import { expect, test } from 'vitest';
import { coverBox, dawning, SHORE, viewOf } from '../../src/lib/lake';
import { WELCOME_MS } from '../../src/lib/stage';

const WIDE = { width: 2200, height: 1375 };
const TALL = { width: 880, height: 1500 };
const SCREENS = [
  [WIDE, { width: 1907, height: 870 }],
  [WIDE, { width: 1440, height: 810 }],
  [WIDE, { width: 1024, height: 768 }],
  [WIDE, { width: 844, height: 390 }],
  [TALL, { width: 390, height: 844 }],
] as const;

test('pemandangannya sama letaknya dengan latar CSS desktop: cover, 50% 30%', () => {
  // Jendela lebar: lebarnya pas, tingginya terpotong 30% di atas.
  expect(coverBox(WIDE, { width: 1100, height: 500 })).toEqual({ left: 0, top: -56.25, width: 1100, height: 687.5 });
  // Jendela tinggi: tingginya pas, kiri dan kanannya sama-sama terpotong.
  expect(coverBox(WIDE, { width: 400, height: 1375 })).toEqual({ left: -900, top: 0, width: 2200, height: 1375 });
});

test('di login danaunya selalu setinggi seperempat layar, dan di bawahnya tetap ada pemandangan', () => {
  for (const [photo, screen] of SCREENS) {
    const { box, lift, shore } = viewOf(photo, screen);
    expect(box).toEqual(coverBox(photo, screen));
    expect(lift).toBeGreaterThanOrEqual(0);
    expect(shore - lift).toBeCloseTo(screen.height * SHORE, 0);
    expect(shore).toBeCloseTo(box.top + box.height * SHORE, 5);
    expect(box.top + box.height - lift).toBeGreaterThanOrEqual(screen.height - 0.001);
  }
});

test('setelah masuk: fajar datang dulu, lalu mataharinya naik dan airnya surut, sampai persis menjadi desktop', () => {
  expect(dawning(0)).toEqual({ light: 0, sun: 0, tide: 0, down: 0, dusk: 1 });
  expect(dawning(WELCOME_MS)).toEqual({ light: 1, sun: 1, tide: 1, down: 1, dusk: 0 });
  for (let ms = 0; ms < WELCOME_MS; ms += 50) {
    const [now, next] = [dawning(ms), dawning(ms + 50)];
    for (const part of ['light', 'sun', 'tide', 'down'] as const) {
      expect(next[part]).toBeGreaterThanOrEqual(now[part]);
      // Tidak ada yang melompat: paling banyak seperlima belas jalannya dalam 50 milidetik.
      expect(next[part] - now[part]).toBeLessThan(1 / 15);
    }
    if (now.tide > 0.05) expect(now.light).toBeGreaterThan(0.5);
    // Langit di belakang tulisannya tetap gelap sampai tulisannya mulai pergi, 2,3 detik.
    if (ms <= 2100) expect(now.dusk).toBe(1);
    expect(next.dusk).toBeLessThanOrEqual(now.dusk);
  }
});
