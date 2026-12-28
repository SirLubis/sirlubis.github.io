import { expect, test } from 'vitest';
import { createPace } from '../../src/lib/pace';

/** Ketajaman setelah `seconds` detik, kalau tiap gambarnya selama itu. */
const run = (pace: ReturnType<typeof createPace>, gap: number, seconds: number) => {
  let sharp = 1;
  for (let t = 0; t < seconds * 1000; t += gap) sharp = pace(gap);
  return sharp;
};

test('perangkat yang lancar selalu mendapat gambar paling tajam', () => {
  expect(run(createPace(), 17, 20)).toBe(1);
});

test('tersendat sebentar saat dimuat tidak menurunkan ketajamannya', () => {
  const pace = createPace();
  expect(run(pace, 90, 1)).toBe(1);
  expect(run(pace, 17, 5)).toBe(1);
});

test('perangkat yang keberatan mendapat gambar lebih kasar, tetapi tidak pernah buram', () => {
  const sharp = run(createPace(), 40, 30);
  expect(sharp).toBeLessThan(0.7);
  expect(sharp).toBeGreaterThanOrEqual(0.66);
});

test('setelah lancar lagi ketajamannya kembali, dan tidak naik turun terus', () => {
  const pace = createPace();
  run(pace, 17, 3);
  expect(run(pace, 40, 3)).toBeLessThan(1);
  expect(run(pace, 17, 40)).toBe(1);

  // Laptop yang hanya sanggup di bawah 0,8: naiknya dicoba, lalu berhenti dicoba.
  const weak = createPace();
  let [sharp, changes] = [1, 0];
  for (let t = 0; t < 120_000; ) {
    const gap = sharp > 0.8 ? 36 : 17;
    const next = weak(gap);
    if (t > 60_000 && next !== sharp) changes++;
    [sharp, t] = [next, t + gap];
  }
  expect(changes).toBe(0);
});
