import { expect, test } from 'vitest';
import { BLANK, isSolved, push, shuffle, SOLVED, toward } from '../../src/lib/slide';

test('keping di sebelah kotak kosong bergeser ke sana', () => {
  expect(push(SOLVED, 7)).toEqual([0, 1, 2, 3, 4, 5, 6, 8, 7]);
  expect(push(SOLVED, 5)).toEqual([0, 1, 2, 3, 4, 8, 6, 7, 5]);
});

test('keping yang lebih jauh di baris yang sama mendorong yang di antaranya', () => {
  expect(push(SOLVED, 6)).toEqual([0, 1, 2, 3, 4, 5, 8, 6, 7]);
  expect(push(SOLVED, 2)).toEqual([0, 1, 8, 3, 4, 2, 6, 7, 5]);
});

test('yang tidak sebaris tidak bergerak', () => {
  for (const cell of [0, 1, 3, 4, 8]) expect(push(SOLVED, cell)).toBeNull();
});

test('tombol panah memilih keping yang bergerak ke arah itu', () => {
  expect(toward(SOLVED, 1, 0)).toBe(7);
  expect(toward(SOLVED, 0, 1)).toBe(5);
  expect(toward(SOLVED, -1, 0)).toBeNull();
  expect(toward(SOLVED, 0, -1)).toBeNull();
});

test('acakannya tidak pernah langsung jadi, dan selalu bisa diselesaikan', () => {
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let round = 0; round < 300; round++) {
    const board = shuffle(random);
    expect([...board].sort()).toEqual([...SOLVED]);
    expect(isSolved(board)).toBe(false);
    // Di papan tiga kali tiga, bisa diselesaikan berarti jumlah pasangan yang terbaliknya genap.
    const tiles = board.filter((tile) => tile !== BLANK);
    const swapped = tiles.flatMap((a, i) => tiles.slice(i + 1).filter((b) => b < a)).length;
    expect(swapped % 2).toBe(0);
  }
});
