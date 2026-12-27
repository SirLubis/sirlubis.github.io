import { expect, test } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { bands, clock, evenly, fall, TRACKS } from '../../src/lib/music';

test('dua puluh empat rekaman, masing-masing dengan pembuat, lama, dan berkasnya', () => {
  expect(TRACKS).toHaveLength(24);
  for (const { file, title, composer, seconds } of TRACKS) {
    expect([title, composer].every(Boolean)).toBe(true);
    expect(seconds).toBeGreaterThan(60);
    expect(existsSync(`src/music/${file}.m4a`), file).toBe(true);
  }
  expect(readdirSync('src/music')).toHaveLength(TRACKS.length);
});

test('semua lagu berbunyi sama kerasnya, dan tidak ada yang pecah', () => {
  for (const track of TRACKS) {
    const shift = 20 * Math.log10(evenly(track));
    expect(Math.abs(track.loud + shift + 19), track.title).toBeLessThan(1.5);
    expect(track.peak * evenly(track), track.title).toBeLessThanOrEqual(1);
  }
});

test('waktu ditulis menit dan detik', () => {
  expect([0, 7, 65, 229.2, Number.NaN].map(clock)).toEqual(['0:00', '0:07', '1:05', '3:49', '0:00']);
});

test('pita suara: nada rendah di kiri, tinggi di kanan, semuanya 0 sampai 1', () => {
  const quiet = bands(new Uint8Array(512), 24);
  expect(quiet).toHaveLength(24);
  expect(Math.max(...quiet)).toBe(0);
  const low = new Uint8Array(512).map((_, i) => (i < 6 ? 255 : 0));
  const high = new Uint8Array(512).map((_, i) => (i > 200 ? 255 : 0));
  const loudest = (values: Float32Array) => values.indexOf(Math.max(...values));
  expect(loudest(bands(low, 24))).toBeLessThan(6);
  expect(loudest(bands(high, 24))).toBeGreaterThan(18);
  expect(Math.max(...bands(new Uint8Array(512).fill(255), 24))).toBeLessThanOrEqual(1);
});

test('naik seketika, turun perlahan', () => {
  expect(fall(0.2, 0.9, 16)).toBe(0.9);
  const later = fall(0.9, 0.2, 100);
  expect(later).toBeLessThan(0.9);
  expect(later).toBeGreaterThan(0.6);
});
