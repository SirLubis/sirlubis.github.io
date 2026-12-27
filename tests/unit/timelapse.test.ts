import { describe, expect, test } from 'vitest';
import { HOUR_MS, homeward, skyAt, turned } from '../../src/lib/timelapse';

describe('langit menurut jam', () => {
  test('siang tanpa senja dan malam, tengah malam sepenuhnya malam', () => {
    for (const hour of [8, 12, 15]) expect(skyAt(hour)).toEqual({ dusk: 0, night: 0 });
    for (const hour of [0, 2, 21, 23.9]) expect(skyAt(hour).night).toBe(1);
  });

  test('senja di antara siang dan malam, sore maupun pagi', () => {
    for (const hour of [17.7, 5.9]) {
      expect(skyAt(hour).dusk).toBeGreaterThan(0.9);
      expect(skyAt(hour).night).toBeLessThan(0.2);
    }
  });

  test('tidak pernah melompat dari menit ke menit, juga saat lewat tengah malam', () => {
    for (let minute = 0; minute < 24 * 60; minute++) {
      const [now, next] = [skyAt(minute / 60), skyAt(((minute + 1) % (24 * 60)) / 60)];
      expect(Math.abs(next.dusk - now.dusk)).toBeLessThan(0.03);
      expect(Math.abs(next.night - now.night)).toBeLessThan(0.03);
    }
  });
});

describe('jarum yang diputar', () => {
  test('selisih sudutnya lewat jalan terdekat, juga saat melewati angka 12', () => {
    expect(turned(10, 40)).toBe(30);
    expect(turned(350, 10)).toBe(20);
    expect(turned(10, 350)).toBe(-20);
  });

  test('pulang ke jam sebenarnya: mulai dari selisihnya, berakhir tepat di nol, tidak pernah melewatinya', () => {
    const away = 7 * HOUR_MS;
    expect(homeward(0, away)).toBe(away);
    expect(homeward(10_000, away)).toBe(0);
    let last = away;
    for (let ms = 0; ms <= 2000; ms += 20) {
      const left = homeward(ms, away);
      expect(left).toBeLessThanOrEqual(last);
      expect(left).toBeGreaterThanOrEqual(0);
      last = left;
    }
    expect(homeward(500, -away)).toBeCloseTo(-homeward(500, away));
  });
});
