import { expect, test } from 'vitest';
import { moonAge, moonLit, nextAge, phaseOn } from '../../src/lib/moon';

const HOUR = 3_600_000;

test('bulan baru dan purnama jatuh pada saat yang sebenarnya', () => {
  // Gerhana: Bulan baru 12 Agustus 2026 17.37 UTC dan purnama 28 Agustus 2026 04.19 UTC.
  const dark = nextAge(new Date('2026-08-01T00:00Z'), 0);
  const full = nextAge(new Date('2026-08-15T00:00Z'), 0.5);
  expect(Math.abs(dark.getTime() - Date.UTC(2026, 7, 12, 17, 37))).toBeLessThan(2 * HOUR);
  expect(Math.abs(full.getTime() - Date.UTC(2026, 7, 28, 4, 19))).toBeLessThan(2 * HOUR);
});

test('bagian yang terang: gelap saat bulan baru, separuh di perempat, penuh saat purnama', () => {
  expect(moonLit(0)).toBeCloseTo(0);
  expect(moonLit(0.25)).toBeCloseTo(0.5);
  expect(moonLit(0.5)).toBeCloseTo(1);
  expect(moonLit(0.75)).toBeCloseTo(0.5);
});

test('umurnya maju terus sepanjang bulan', () => {
  for (let day = 0; day < 60; day++) {
    const [now, next] = [0, 1].map((more) => moonAge(new Date(Date.UTC(2027, 0, 1 + day + more))));
    const step = (next! - now! + 1) % 1;
    expect(step).toBeGreaterThan(0.029);
    expect(step).toBeLessThan(0.042);
  }
});

test('nama fasenya berurutan, dan tiap fase utama hanya sehari', () => {
  const names = Array.from({ length: 60 }, (_, i) => phaseOn(new Date(2026, 7, 1 + i, 20)));
  for (let i = 1; i < names.length; i++) {
    expect([0, 1, 2]).toContain((names[i]! - names[i - 1]! + 8) % 8);
    if (names[i]! % 2 === 0) expect(names[i - 1]).not.toBe(names[i]);
  }
  expect(names).toContain(4);
});
