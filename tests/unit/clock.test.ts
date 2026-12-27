import { describe, expect, test } from 'vitest';
import { handAngles, SPIN_MS, spun } from '../../src/lib/clock';

describe('jarum jam', () => {
  test('menunjuk sudut yang benar pada pukul tiga tepat', () => {
    expect(handAngles(new Date(2026, 11, 24, 3, 0, 0))).toEqual({ hour: 90, minute: 0, second: 0 });
  });

  test('bergeser pelan mengikuti menit dan detik', () => {
    expect(handAngles(new Date(2026, 11, 24, 18, 30, 15))).toEqual({
      hour: 195,
      minute: 181.5,
      second: 90,
    });
  });
});

describe('jam dinding yang diputar', () => {
  test('mulai dan berakhir pelan, dan berhenti tepat setelah 12 jam', () => {
    expect(spun(0)).toBe(0);
    expect(spun(SPIN_MS / 2)).toBeCloseTo(6);
    expect(spun(SPIN_MS)).toBe(12);
    expect(spun(SPIN_MS * 9)).toBe(12);
    expect(spun(100) - spun(0)).toBeLessThan(spun(SPIN_MS / 2 + 50) - spun(SPIN_MS / 2 - 50));
  });

  test('sesudah diputar jarumnya tetap menunjuk jam yang benar', () => {
    const now = new Date(2026, 11, 25, 19, 42, 10);
    const turned = new Date(now.getTime() + spun(SPIN_MS) * 3_600_000);
    expect(handAngles(turned)).toEqual(handAngles(now));
  });
});
