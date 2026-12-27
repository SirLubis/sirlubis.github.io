import { describe, expect, it } from 'vitest';
import { anchor, arrange, drop, flow, gridFor, leftBlock, neighbour, resolve, type Layout } from '../../src/lib/icons';

const grid = { columns: 10, rows: 7 };
const SECTIONS = ['a', 'b', 'c', 'd', 'e', 'f'];
const APPS = ['g', 'h', 'i', 'j', 'k', 'l'];
const cells = (layout: Layout) => Object.values(layout).map(({ column, row }) => `${column},${row}`);

describe('kisi ikon', () => {
  it('membagi ruangnya rata, tanpa sisa di tepi', () => {
    const { columns, rows, width, height } = gridFor({ width: 1390, height: 810 }, { width: 112, height: 108 });
    expect([columns, rows]).toEqual([12, 7]);
    expect(columns * width).toBeCloseTo(1390);
    expect(rows * height).toBeCloseTo(810);
  });

  it('selalu punya paling sedikit satu kotak', () => {
    expect(gridFor({ width: 50, height: 20 }, { width: 112, height: 108 })).toMatchObject({ columns: 1, rows: 1 });
  });
});

describe('susunan awal', () => {
  it('tiap kelompok mulai di kolom baru, dan Tempat Sampah di pojok kanan bawah', () => {
    const layout = flow([SECTIONS, APPS], grid, 'sampah');
    expect(layout.a).toEqual({ column: 0, row: 0 });
    expect(layout.f).toEqual({ column: 0, row: 5 });
    expect(layout.g).toEqual({ column: 1, row: 0 });
    expect(layout.sampah).toEqual({ column: 9, row: 6 });
  });

  it('di layar pendek ikonnya mengalir ke kolom berikutnya tanpa celah', () => {
    const layout = flow([SECTIONS, APPS], { columns: 9, rows: 4 }, 'sampah');
    expect(layout.e).toEqual({ column: 1, row: 0 });
    expect(layout.g).toEqual({ column: 1, row: 2 });
    expect(new Set(cells(layout)).size).toBe(13);
  });

  it('tidak bertumpuk walau kotaknya hampir habis', () => {
    const layout = flow([SECTIONS, APPS], { columns: 5, rows: 3 }, 'sampah');
    expect(new Set(cells(layout)).size).toBe(13);
  });
});

describe('letak yang diingat', () => {
  it('dihitung dari tepi yang paling dekat, jadi ikon di kanan tetap di kanan saat layarnya melebar', () => {
    const saved = anchor({ column: 9, row: 1 }, grid);
    expect(saved).toEqual([-1, 1]);
    expect(resolve(saved, { columns: 14, rows: 5 })).toEqual({ column: 13, row: 1 });
  });

  it('tidak pernah di luar kisi', () => {
    expect(resolve([4, 3], { columns: 3, rows: 2 })).toEqual({ column: 2, row: 1 });
    expect(resolve([-5, -4], { columns: 3, rows: 2 })).toEqual({ column: 0, row: 0 });
  });

  it('yang belum pernah dipindah tetap di susunan awal, dan yang tempatnya terpakai bergeser ke sebelahnya', () => {
    const start = flow([SECTIONS, APPS], grid, 'sampah');
    const layout = arrange(start, { l: [0, 0] }, grid);
    expect(layout.l).toEqual({ column: 0, row: 0 });
    expect(layout.b).toEqual(start.b);
    expect(new Set(cells(layout)).size).toBe(13);
    expect(Math.abs(layout.a!.column) + Math.abs(layout.a!.row)).toBeGreaterThan(0);
  });
});

describe('menjatuhkan ikon', () => {
  const layout = flow([SECTIONS, APPS], grid, 'sampah');

  it('di kotak kosong, hanya ikon itu yang pindah', () => {
    const next = drop(layout, ['a'], { columns: 4, rows: 3 }, grid);
    expect(next).toEqual({ ...layout, a: { column: 4, row: 3 } });
  });

  it('di atas ikon lain, ikon lain itu menyingkir ke kotak kosong terdekat', () => {
    const next = drop(layout, ['a'], { columns: 0, rows: 1 }, grid);
    expect(next.a).toEqual({ column: 0, row: 1 });
    expect(next.b).toEqual({ column: 0, row: 0 });
    expect(new Set(cells(next)).size).toBe(13);
  });

  it('beberapa ikon pindah bersama dan jaraknya tetap', () => {
    const next = drop(layout, ['a', 'b', 'g'], { columns: 5, rows: 2 }, grid);
    expect(next.a).toEqual({ column: 5, row: 2 });
    expect(next.b).toEqual({ column: 5, row: 3 });
    expect(next.g).toEqual({ column: 6, row: 2 });
  });

  it('rombongannya berhenti di tepi, tidak ada yang keluar', () => {
    const next = drop(layout, ['a', 'g'], { columns: 40, rows: -9 }, grid);
    expect(next.a).toEqual({ column: 8, row: 0 });
    expect(next.g).toEqual({ column: 9, row: 0 });
  });
});

describe('papan ketik', () => {
  const layout = flow([SECTIONS, APPS], grid, 'sampah');

  it('panah pindah ke ikon terdekat di arah itu', () => {
    expect(neighbour(layout, 'a', 'ArrowDown')).toBe('b');
    expect(neighbour(layout, 'c', 'ArrowRight')).toBe('i');
    expect(neighbour(layout, 'l', 'ArrowRight')).toBe('sampah');
    expect(neighbour(layout, 'a', 'ArrowUp')).toBeNull();
  });
});

describe('ruang untuk jendela', () => {
  it('hanya kolom yang bersambung dari kiri yang dihindari jendela', () => {
    const layout = flow([SECTIONS, APPS], grid, 'sampah');
    expect(leftBlock(layout, grid)).toBe(2);
    expect(leftBlock(drop(layout, ['a'], { columns: 5, rows: 0 }, grid), grid)).toBe(2);
    expect(leftBlock({ x: { column: 4, row: 0 } }, grid)).toBe(0);
  });

  it('tidak pernah lebih dari sepertiga layar', () => {
    const wide = Object.fromEntries(Array.from({ length: 10 }, (_, column) => [String(column), { column, row: 0 }]));
    expect(leftBlock(wide, grid)).toBe(3);
  });
});
