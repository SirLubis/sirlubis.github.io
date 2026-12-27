import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import data from '../../src/content/temuan/peta-batimetri.json';

// Angka di kalimat karya ditulis tangan. Tes ini memastikan semuanya masih sama dengan datanya.
const yaml = readFileSync('src/content/projects/peta-batimetri.yaml', 'utf8');
const text = yaml.split('\nfindings:')[1];
const comma = (value: number, digits: number) => value.toFixed(digits).replace('.', ',');

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};
/** Median kedalaman sebuah lajur dalam 10 m dari suatu jarak, sama seperti Tabel 3.5 di laporannya. */
const depthAt = (line: number[][], metres: number) =>
  median(line.filter(([far]) => Math.abs(far - metres) <= 10).map(([, depth]) => depth));

test('penampangnya sama dengan Tabel 3.5 di laporan', () => {
  const table = { bank: [2.17, 2.88, 3.18, 4.25, 7.41], channel: [2.52, 4.76, 6.6, 8.26, 10.59], slope: [2.59, 4.36, 5.96, 7.5, 9.57] };
  for (const [name, depths] of Object.entries(table)) {
    depths.forEach((depth, i) => {
      expect(Math.abs(depthAt(data.seabed[name as keyof typeof table], 50 * (i + 1)) - depth), name).toBeLessThan(0.011);
    });
  }
});

test('galat TIN dan IDW di titik yang disembunyikan', () => {
  const { points, tin, idw } = data.hidden;
  expect(points).toBe(301);
  expect(tin).toBeCloseTo(0.1736, 3);
  expect(idw).toBeCloseTo(1.1742, 3);
  for (const part of ['301', `${comma(tin, 2)} m`, `${comma(idw, 2)} m`]) expect(text).toContain(part);
});

test('IDW terlalu dalam di air dangkal dan terlalu dangkal di air dalam', () => {
  const { real, idw } = data.hidden.line;
  expect(idw[0][1] - real[0][1]).toBeGreaterThan(1);
  expect(real.at(-1)![1] - idw.at(-1)![1]).toBeGreaterThan(1);
});

test('gosong jauh lebih dangkal daripada alur di sebelahnya', () => {
  const [bank, channel] = [depthAt(data.seabed.bank, 150), depthAt(data.seabed.channel, 150)];
  expect(text).toContain(`${comma(bank, 1)} m`);
  expect(text).toContain(`${comma(channel, 1)} m`);
  expect(channel - bank).toBeGreaterThan(3);
});

test('selisih di titik potong, dengan dan tanpa koreksi pasang surut', () => {
  const { points, bias, raw, special, order1 } = data.crossings;
  expect(points).toBe(116);
  expect(text).toContain(`${comma(raw * 100, 0)} cm`);
  expect(text).toContain(`${comma(bias * 100, 1)} cm`);
  expect(text).toContain(`${comma(order1 * 100, 1)}%`);
  expect(text).toContain(`${comma(special * 100, 1)}%`);
});

test('jumlah titik dan lonjakan', () => {
  expect(data.fixes).toBe(3865);
  expect(yaml).toContain('value: 3865');
  expect(yaml).toContain(`${data.spikes} lonjakan`);
});
