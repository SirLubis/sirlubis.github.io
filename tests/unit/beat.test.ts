import { describe, expect, test } from 'vitest';
import { BEATS, blank, createPulse, notesOf, pack, ROWS, stepLength, STEPS, toggle, unpack } from '../../src/lib/beat';

describe('papan beat', () => {
  test('delapan baris, enam belas ketukan, dan kosong saat dimulai', () => {
    expect(ROWS).toHaveLength(8);
    expect(STEPS).toBe(16);
    expect(blank()).toHaveLength(8 * 16);
    expect(blank().some(Boolean)).toBe(false);
  });

  test('satu kotak dinyalakan dan dimatikan lagi, papan lamanya tidak berubah', () => {
    const empty = blank();
    const one = toggle(empty, 2, 5);
    expect(one.filter(Boolean)).toHaveLength(1);
    expect(notesOf(one, 5)).toEqual([2]);
    expect(notesOf(one, 4)).toEqual([]);
    expect(empty.some(Boolean)).toBe(false);
    expect(toggle(one, 2, 5)).toEqual(empty);
  });

  test('enam belas ketukan itu satu birama: 120 ketukan per menit berarti 2 detik', () => {
    expect(stepLength(120) * STEPS).toBeCloseTo(2);
    expect(stepLength(174)).toBeLessThan(stepLength(90));
  });

  test('disimpan sebagai tulisan pendek, dan yang rusak diabaikan', () => {
    const { board, tempo } = { board: toggle(toggle(blank(), 0, 0), 7, 15), tempo: 132 };
    expect(unpack(pack(board, tempo))).toEqual({ board, tempo });
    expect(pack(board, tempo).length).toBeLessThan(48);
    for (const broken of [null, '', 'abc', '132:zz', '9000:' + '0'.repeat(32), '132:' + '0'.repeat(31)]) expect(unpack(broken), String(broken)).toBeNull();
  });

  test('contoh yang sudah jadi punya drum dan nada, dengan tempo yang masuk akal', () => {
    expect(BEATS.length).toBeGreaterThanOrEqual(3);
    for (const { name, board, tempo } of BEATS) {
      expect(board, name).toHaveLength(8 * 16);
      expect(board.slice(5 * STEPS).some(Boolean), name).toBe(true);
      expect(board.slice(0, 4 * STEPS).some(Boolean), name).toBe(true);
      expect(tempo).toBeGreaterThanOrEqual(70);
      expect(tempo).toBeLessThanOrEqual(180);
    }
  });
});

describe('pencari ketukan', () => {
  /** Bas berbunyi 60 ms tiap setengah detik, dibaca 60 kali sedetik. */
  const count = (loud: (ms: number) => number, seconds = 6) => {
    const pulse = createPulse();
    let hits = 0;
    for (let i = 0; i < seconds * 60; i++) if (pulse(loud((i * 1000) / 60), i * (1000 / 60)) > 0) hits++;
    return hits;
  };

  test('menemukan tiap ketukan sekali saja', () => {
    const hits = count((ms) => (ms % 500 < 60 ? 0.9 : 0.3));
    expect(hits).toBeGreaterThanOrEqual(11);
    expect(hits).toBeLessThanOrEqual(12);
  });

  test('diam atau rata bukan ketukan', () => {
    expect(count(() => 0)).toBe(0);
    expect(count(() => 0.6)).toBeLessThanOrEqual(1);
  });
});
