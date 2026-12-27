import { describe, expect, test } from 'vitest';
import { createSurface, POINTS } from '../../src/lib/surface';

const run = (surface: ReturnType<typeof createSurface>, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) surface.step(1 / 60);
};
const rough = (surface: ReturnType<typeof createSurface>) => Math.max(...surface.heights.map(Math.abs));

describe('createSurface', () => {
  test('awalnya tenang, dan yang didorong bergelombang ke samping', () => {
    const surface = createSurface(1.8);
    expect(rough(surface)).toBe(0);
    surface.push(0.9, 0.05, 0.05);
    expect(surface.at(0.9)).toBeGreaterThan(0.03);
    expect(Math.abs(surface.at(0.3))).toBeLessThan(0.001);
    let far = 0;
    for (let i = 0; i < 180; i++) {
      surface.step(1 / 60);
      far = Math.max(far, Math.abs(surface.at(0.3)));
    }
    expect(far).toBeGreaterThan(0.002);
  });

  test('tetap wajar di semua lebar, dan akhirnya tenang lagi', () => {
    for (const width of [0.35, 0.6, 1.8, 4]) {
      const surface = createSurface(width);
      for (let i = 0; i < 40; i++) {
        surface.push((i / 40) * width, i % 2 ? 0.08 : -0.08, 0.05);
        surface.step(1 / 60);
      }
      expect(rough(surface)).toBeLessThan(0.13);
      run(surface, 9);
      expect(rough(surface)).toBeLessThan(0.004);
    }
  });

  test('dorongan di luar airnya tidak merusak apa pun', () => {
    const surface = createSurface(1);
    surface.push(-3, 0.1, 0.05);
    surface.push(9, 0.1, 0.05);
    surface.resize(2);
    surface.step(0.05);
    expect(surface.heights).toHaveLength(POINTS);
    expect(surface.heights.every(Number.isFinite)).toBe(true);
    expect(Number.isFinite(surface.at(99))).toBe(true);
  });
});
