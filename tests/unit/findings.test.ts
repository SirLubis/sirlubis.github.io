import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import data from '../../src/content/temuan/kost-for-you.json';

// Angka di kalimat temuan ditulis tangan. Tes ini memastikan semuanya masih sama dengan datanya.
const text = readFileSync('src/content/projects/kost-for-you.yaml', 'utf8').split('\nfindings:')[1];

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(half)] : (sorted[half - 1] + sorted[half]) / 2;
};

test('dua rute yang hampir sama panjang berbeda lima menit karena tanjakannya', () => {
  const { flat, steep } = data.climb;
  expect(Math.abs(flat.metres - steep.metres)).toBeLessThan(10);
  expect(steep.minutes - flat.minutes).toBeCloseTo(5, 5);
  for (const { minutes, climb } of [flat, steep]) {
    expect(text).toContain(`${climb} m`);
    expect(text).toContain(String(minutes).replace('.', ','));
  }
});

test('median harga dengan dan tanpa AC, dan kaitannya dengan waktu jalan', () => {
  const prices = (ac: number) => data.price.filter((home) => home[2] === ac).map((home) => home[1]);
  expect(data.price).toHaveLength(66);
  expect(median(prices(1))).toBe(1_500_000);
  expect(median(prices(0))).toBe(750_000);

  const mean = (index: number) => data.price.reduce((sum, home) => sum + home[index], 0) / data.price.length;
  const [x, y] = [mean(0), mean(1)];
  const sum = (term: (dx: number, dy: number) => number) =>
    data.price.reduce((total, home) => total + term(home[0] - x, home[1] - y), 0);
  const r = sum((dx, dy) => dx * dy) / Math.sqrt(sum((dx) => dx * dx) * sum((_, dy) => dy * dy));
  expect(r).toBeCloseTo(-0.11, 2);
  expect(text).toContain('−0,11');
});
