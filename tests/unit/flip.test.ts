import { describe, expect, test } from 'vitest';
import { bringToFront, slot } from '../../src/lib/flip';

describe('slot', () => {
  test('yang di depan 0, sisanya berbaris ke belakang', () => {
    expect([0, 1, 2, 3].map((i) => slot(i, 1, 4))).toEqual([3, 0, 1, 2]);
  });

  test('di tengah putaran, yang tadinya di depan terbang melewati pengunjung', () => {
    expect(slot(1, 1.25, 4)).toBeCloseTo(-0.25);
    expect(slot(0, 1.25, 4)).toBeCloseTo(2.75);
    expect(slot(2, 1.25, 4)).toBeCloseTo(0.75);
  });

  test('putaran mundur dan berkali-kali tetap di barisan yang sama', () => {
    expect(slot(0, -7, 4)).toBe(3);
    expect(slot(0, 0, 1)).toBe(0);
  });
});

describe('bringToFront', () => {
  test('yang dipilih maju, dan yang dilewatinya berputar ke belakang', () => {
    expect(bringToFront(['a', 'b', 'c', 'd'], 'c')).toEqual(['c', 'd', 'a', 'b']);
  });

  test('yang sudah di depan atau tidak ada membuat urutannya tetap', () => {
    expect(bringToFront(['a', 'b'], 'a')).toEqual(['a', 'b']);
    expect(bringToFront(['a', 'b'], 'x')).toEqual(['a', 'b']);
    expect(bringToFront([], 'x')).toEqual([]);
  });
});
