import { expect, test } from 'vitest';
import { FLAT, shadeOf } from '../../src/lib/shade';

const side = 40;
/** Petak 4 km dengan matahari di utara, setinggi 45 derajat. */
const shade = (heights: Float32Array) => {
  const made = shadeOf(heights, side, { x: 2, z: 2 }, [0, 1, -1]);
  const at = (part: number) => (x: number, y: number) => made[(y * side + x) * 4 + part]!;
  return { east: at(0), south: at(1), lit: at(2), open: at(3) };
};
const land = (at: (x: number, y: number) => number) => Float32Array.from({ length: side * side }, (_, i) => at(i % side, Math.floor(i / side)));

test('tanah datar terang seluruhnya', () => {
  const { lit, open } = shade(land(() => 300));
  expect(lit(20, 20)).toBe(255);
  expect(open(20, 20)).toBe(255);
});

test('lereng yang turun ke timur menghadap ke timur', () => {
  // Turun 100 meter tiap 100 meter, dan di layar dilebihkan 1,25 kali.
  const { east, south } = shade(land((x) => 5000 - x * 100));
  expect((east(20, 20) - FLAT) / 127).toBeCloseTo(1.25 / Math.hypot(1, 1.25), 1);
  expect(south(20, 20)).toBe(FLAT);
});

test('tembok membayangi sisi yang menjauhi matahari, dan bayangannya habis di kejauhan', () => {
  const { lit } = shade(land((_, y) => (y === 15 ? 800 : 0)));
  expect(lit(20, 10)).toBe(255);
  expect(lit(20, 15)).toBeGreaterThan(150);
  expect(lit(20, 18)).toBe(0);
  expect(lit(20, 35)).toBe(255);
});

test('dasar kawah lebih gelap daripada puncaknya', () => {
  const { open } = shade(land((x, y) => Math.hypot(x - 20, y - 20) * 60));
  expect(open(20, 20)).toBeLessThan(200);
  expect(open(4, 4)).toBeGreaterThan(open(20, 20));
});
