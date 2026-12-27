import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import data from '../../src/content/temuan/mal-slawi.json';

// Angka di kalimat karya ditulis tangan. Tes ini memastikan semuanya masih sama dengan catatan wawancaranya.
const yaml = readFileSync('src/content/projects/mal-slawi.yaml', 'utf8').replaceAll('\r\n', '\n');
const [top, bottom] = yaml.split('\nfindings:') as [string, string];
const { yogya, mall, heritage } = data.malls;
const both = (part: (one: typeof yogya) => number) => part(mall) + part(heritage);

test('jumlah pengunjung dan yang datang dari luar Slawi', () => {
  expect(yogya.people + both(({ people }) => people)).toBe(data.people);
  expect(yogya.outside + both(({ outside }) => outside)).toBe(data.outside);
  for (const value of [data.people, 3, data.outside, Math.round(mall.farthest)]) expect(top).toContain(`value: ${value}\n`);
  expect(top).toContain(`Peta asal ${data.people} pengunjung. ${data.outside} orang datang dari luar`);
  expect(bottom).toContain(`Mutiara Mall paling banyak, ${mall.outside} dari ${mall.people} orang`);
  expect(yogya.outside).toBe(heritage.outside);
  expect(bottom).toContain(`Yogya dan Mutiara Heritage masing-masing ${yogya.outside} dari ${yogya.people}`);
});

test('yang terjauh memang ke Mutiara Mall', () => {
  expect(mall.farthest).toBeGreaterThan(Math.max(yogya.farthest, heritage.farthest));
  expect(top).toContain(`sekitar ${Math.round(mall.farthest)} km`);
});

test('alasan memilih tiap mal', () => {
  expect(bottom).toContain(`mudah dijangkau, disebut ${heritage.reasons.near} dari ${heritage.people} orang. Di Yogya, itu hanya disebut ${yogya.reasons.near} dari ${yogya.people}`);
  expect(yogya.reasons.comfort).toBe(Math.max(...Object.values(yogya.reasons)));
  expect(bottom).toContain(`pelayanannya baik, ${yogya.reasons.comfort} dari ${yogya.people}`);
  expect(bottom).toContain(`Harga murah disebut ${both(({ reasons }) => reasons.cheap)} dari ${both(({ people }) => people)} pengunjung kedua Mutiara`);
  expect(yogya.reasons.cheap).toBe(0);
});

test('tidak ada jawaban perorangan di datanya', () => {
  expect(Object.keys(data)).toEqual(['people', 'outside', 'supermarket', 'malls']);
});
