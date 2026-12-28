import { describe, expect, test } from 'vitest';
import { dragged, glideAt, glideMs, HORIZON, morningAt, opens } from '../../src/lib/sunrise';

describe('matahari terbit di layar kunci', () => {
  test('sebelum digeser masih malam, dan mataharinya di balik cakrawala', () => {
    const { dusk, day, near, words, sun } = morningAt(0);
    expect([dusk, day, near, words]).toEqual([0, 0, 0, 1]);
    expect(sun.y).toBeGreaterThanOrEqual(HORIZON);
  });

  test('sampai di atas sudah siang penuh, mataharinya tinggi di kanan, dan tulisannya sudah pergi', () => {
    const { dusk, day, near, words, sun } = morningAt(1);
    expect([dusk, day, near, words]).toEqual([1, 1, 1, 0]);
    expect(sun.x).toBeGreaterThan(0.75);
    expect(sun.y).toBeLessThan(0.25);
  });

  test('senja datang sebelum siang, dan semuanya bergerak satu arah', () => {
    const steps = Array.from({ length: 21 }, (_, i) => morningAt(i / 20));
    expect(steps[9]!.dusk).toBeGreaterThan(0.8);
    expect(steps[9]!.day).toBeLessThan(0.1);
    for (const [i, now] of steps.slice(1).entries()) {
      const before = steps[i]!;
      expect(now.dusk).toBeGreaterThanOrEqual(before.dusk);
      expect(now.day).toBeGreaterThanOrEqual(before.day);
      expect(now.sun.y).toBeLessThan(before.sun.y);
      expect(now.sun.x).toBeGreaterThan(before.sun.x);
      expect(now.words).toBeLessThanOrEqual(before.words);
    }
  });

  test('di luar 0 sampai 1 dianggap ujungnya', () => {
    expect(morningAt(-0.4)).toEqual(morningAt(0));
    expect(morningAt(1.7)).toEqual(morningAt(1));
  });
});

describe('jari di layar kunci', () => {
  test('setengah tinggi layar cukup untuk satu pagi penuh, dan tidak lewat dari ujungnya', () => {
    expect(dragged(0, 422, 844)).toBe(1);
    expect(dragged(0, 211, 844)).toBe(0.5);
    expect(dragged(0.2, 9999, 844)).toBe(1);
    expect(dragged(0.2, -9999, 844)).toBe(0);
  });

  test('dilepas sebelum 38 persen kembali malam, sesudahnya terbuka', () => {
    expect(opens(0.37, 0)).toBe(false);
    expect(opens(0.39, 0)).toBe(true);
  });

  test('sentakan cepat ke atas membuka walau pendek, tetapi sentuhan yang bergetar tidak', () => {
    expect(opens(0.15, 1.6)).toBe(true);
    expect(opens(0.04, 3)).toBe(false);
  });

  test('sudah jauh tetapi ditarik cepat ke bawah berarti batal', () => {
    expect(opens(0.6, -1.6)).toBe(false);
  });
});

describe('meluncur sendiri setelah dilepas', () => {
  test('makin jauh makin lama, dan tidak pernah lama', () => {
    expect(glideMs(0.4, 1)).toBeGreaterThan(glideMs(0.9, 1));
    expect(glideMs(0, 1)).toBeLessThanOrEqual(1000);
    expect(glideMs(1, 0)).toBe(glideMs(0, 1));
  });

  test('mulai dari tempatnya dan berhenti tepat di tujuannya', () => {
    expect(glideAt(0.4, 1, 0)).toBe(0.4);
    expect(glideAt(0.4, 1, 1)).toBe(1);
    expect(glideAt(0.4, 0, 1.3)).toBe(0);
    expect(glideAt(0, 1, 0.5)).toBeGreaterThan(0.5);
  });
});
