import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import data from '../../src/content/temuan/peta-banjir.json';

// Angka di kalimat karya ditulis tangan. Tes ini memastikan semuanya masih sama dengan datanya.
const yaml = readFileSync('src/content/projects/peta-banjir.yaml', 'utf8');
const [top, bottom] = yaml.split('\nfindings:');
const whole = (value: number) => `${Math.round(value)}%`;

test('luas tiap kelas', () => {
  const { high, middle, low } = data.classes;
  expect(high + middle + low).toBeCloseTo(data.hectares, 0);
  for (const part of [high, middle, low]) expect(top).toContain(whole((part / data.hectares) * 100));
  expect(top).toContain(`value: ${Math.round(data.hectares)}`);
  expect(top).toContain(`value: ${data.units}`);
});

test('kerawanan menurut jarak dari sungai', () => {
  const { near, middle, far } = data.distance;
  expect(near.hectares + middle.hectares + far.hectares).toBeCloseTo(data.hectares, 0);
  expect(bottom).toContain(whole(near.high));
  expect(bottom).toContain(whole(middle.high));
  // Lahan yang jauh dari sungai skornya paling tinggi 0 + 3 + 3, di bawah batas kelas tertinggi.
  expect(far.high).toBe(0);
});

test('uji bobot', () => {
  const { equal, ...others } = data.weights;
  expect(equal.moved).toBe(0);
  const moved = Object.values(others).map((weights) => weights.moved);
  expect(bottom).toContain(`${Math.round(Math.min(...moved))}–${whole(Math.max(...moved))}`);
  expect(bottom).toContain(whole(data.always));
  expect(data.always).toBeLessThan(equal.high);
});

test('tiap baris grafiknya berjumlah 100%', () => {
  for (const { high, middle, low } of [...Object.values(data.distance), ...Object.values(data.weights)]) {
    expect(Math.abs(high + middle + low - 100)).toBeLessThan(0.2);
  }
});
