import { expect, test } from 'vitest';
import { createGlow } from '../../src/lib/glow';
import { createRipples } from '../../src/lib/ripples';

const run = (steps: number, drop?: [number, number]) => {
  const water = createRipples(60, 40, 0.985);
  const glow = createGlow(water);
  if (drop) water.drop(...drop, 3, 0.8);
  for (let i = 0; i < steps; i++) {
    water.step();
    glow.step();
  }
  return { water, glow, at: (x: number, y: number) => glow.light[y * 60 + x]! };
};

test('air yang diam tetap gelap', () => {
  expect(Math.max(...run(20).glow.light)).toBe(0);
});

test('air yang terusik menyala di sana saja, paling terang 1', () => {
  const { glow, at } = run(5, [0.5, 0.5]);
  expect(at(30, 20)).toBeGreaterThan(0.4);
  expect(at(3, 3)).toBe(0);
  expect(Math.max(...glow.light)).toBeLessThanOrEqual(1);
});

test('cahayanya padam perlahan, lebih lama daripada riaknya', () => {
  expect(run(40, [0.5, 0.5]).at(30, 20)).toBeGreaterThan(0.08);
  const later = run(800, [0.5, 0.5]);
  expect(Math.max(...later.glow.light)).toBe(0);
  expect(later.glow.dark).toBe(true);
});
