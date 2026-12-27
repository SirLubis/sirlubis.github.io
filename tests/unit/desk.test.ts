import { describe, expect, it } from 'vitest';
import { asName, KEYS, keyAt, sway, typed } from '../../src/lib/desk';

describe('papan ketik di foto', () => {
  it('punya semua huruf dan angka, masing-masing satu tuts', () => {
    for (const char of 'abcdefghijklmnopqrstuvwxyz0123456789 ') {
      expect(KEYS.filter((key) => key.char === char), char).toHaveLength(1);
    }
  });

  it('menekan tepat di sebuah tuts memilih tuts itu', () => {
    for (const { char, x, y } of KEYS) expect(keyAt([x, y])?.char).toBe(char);
  });

  it('spasinya panjang, dan jauh dari papan ketik tidak memilih apa-apa', () => {
    expect(keyAt([2540, 1690])?.char).toBe(' ');
    expect(keyAt([2800, 1640])?.char).toBe(' ');
    expect(keyAt([3620, 1460])).toBeNull();
  });
});

describe('tulisan di monitornya', () => {
  it('bertambah, terhapus, dan yang lama bergeser keluar', () => {
    expect(typed('hal', 'o')).toBe('halo');
    expect(typed('halo', 'Backspace')).toBe('hal');
    expect(typed('', ' ')).toBe('');
    const long = 'x'.repeat(40).split('').reduce(typed, '');
    expect(long.length).toBeLessThanOrEqual(22);
  });
});

describe('degauss', () => {
  it('gambarnya bergoyang keras lalu diam di tempat semula', () => {
    const size = (ms: number) => Math.hypot(...sway(ms).move);
    const early = Math.max(...Array.from({ length: 20 }, (_, i) => size(i * 10)));
    const late = Math.max(...Array.from({ length: 20 }, (_, i) => size(900 + i * 10)));
    expect(early).toBeGreaterThan(late * 4);
    expect(sway(1400)).toEqual({ move: [0, 0], stretch: 1, color: 0 });
  });
});

describe('nama yang diketik', () => {
  it('huruf depannya dibesarkan, kecuali yang sudah ditulis sendiri', () => {
    expect(asName('  rafie nasir ')).toBe('Rafie Nasir');
    expect(asName('McKenna')).toBe('McKenna');
    expect(asName('RAFIE')).toBe('RAFIE');
    expect(asName('   ')).toBe('');
  });
});
