import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cut, DOWNS, LONG, UPS } from '../../src/lib/keys';

const wav = readFileSync('src/sounds/ketikan.wav');
const seconds = wav.readUInt32LE(40) / 2 / wav.readUInt32LE(24);

describe('ketukan papan ketik', () => {
  it('semua potongannya ada di dalam rekamannya', () => {
    for (const key of 'abcdefghijklmnopqrstuvwxyz0123456789 ') {
      for (const way of ['down', 'up'] as const) {
        const { from, length } = cut(key, way, 0.5);
        expect(from).toBeGreaterThanOrEqual(0);
        expect(from + length).toBeLessThanOrEqual(seconds + 0.001);
      }
    }
  });

  it('tuts yang sama selalu memakai ketukan yang sama, dan tuts-tutsnya beragam', () => {
    expect(cut('a', 'down', 0.1).from).toBe(cut('a', 'down', 0.9).from);
    const all = (way: 'down' | 'up') => new Set([...'abcdefghijklmnopqrstuvwxyz'].map((key) => cut(key, way, 0.5).from));
    expect(all('down').size).toBe(DOWNS);
    expect(all('up').size).toBe(UPS);
  });

  it('spasi dan Enter lebih berat dari tuts biasa, dan saat naik lebih pelan', () => {
    for (const key of LONG) expect(cut(key, 'down', 0.5).rate).toBeLessThan(cut('a', 'down', 0.5).rate * 0.9);
    expect(cut('a', 'up', 0.5).from).toBeGreaterThan(cut('a', 'down', 0.5).from);
  });
});
