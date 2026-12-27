import { describe, expect, test } from 'vitest';
import { createRipples } from '../../src/lib/ripples';

const run = (water: ReturnType<typeof createRipples>, steps: number) => {
  for (let i = 0; i < steps; i++) water.step();
};
const at = (water: ReturnType<typeof createRipples>, x: number, y: number) =>
  water.heights[y * water.columns + x]!;

describe('riak air', () => {
  test('air yang tidak disentuh tetap datar', () => {
    const water = createRipples(40, 30);
    run(water, 10);
    expect(water.calm).toBe(true);
    expect(water.heights.every((height) => height === 0)).toBe(true);
  });

  test('sentuhan menyebar sama rata ke kiri dan kanan', () => {
    const water = createRipples(41, 41);
    water.drop(0.5, 0.5, 3, 1);
    expect(water.calm).toBe(false);
    expect(at(water, 32, 20)).toBe(0);
    run(water, 14);
    expect(Math.abs(at(water, 32, 20))).toBeGreaterThan(0.001);
    expect(at(water, 32, 20)).toBeCloseTo(at(water, 8, 20), 5);
    expect(at(water, 20, 32)).toBeCloseTo(at(water, 20, 8), 5);
  });

  test('riaknya reda sampai air kembali datar', () => {
    const water = createRipples(60, 40);
    water.drop(0.3, 0.6, 3, 1);
    run(water, 700);
    expect(water.calm).toBe(true);
    expect(water.heights.every((height) => height === 0)).toBe(true);
  });

  test('air yang lebih tenang beriak lebih lama', () => {
    const [pool, lake] = [createRipples(60, 40), createRipples(60, 40, 0.99)];
    for (const water of [pool, lake]) {
      water.drop(0.5, 0.5, 3, 1);
      run(water, 90);
    }
    const highest = ({ heights }: typeof pool) => Math.max(...heights.map(Math.abs));
    expect(highest(lake)).toBeGreaterThan(highest(pool) * 3);
  });

  test('sentuhan di tepi atau di luar tidak merusak hitungan', () => {
    const water = createRipples(30, 20);
    for (const [x, y] of [[0, 0], [1, 1], [-0.4, 0.5], [0.5, 1.7]] as const) water.drop(x, y, 4, 2);
    run(water, 60);
    expect(water.heights.every(Number.isFinite)).toBe(true);
    expect(Math.max(...water.heights)).toBeLessThan(4);
  });
});
