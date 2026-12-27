import { describe, expect, test } from 'vitest';
import { firstDay, monthGrid, zoneGap } from '../../src/lib/calendar';

const days = (grid: Date[][]) => grid.map((week) => week.map((day) => day.getDate()).join(' '));

describe('kalender', () => {
  test('Desember 2026 mulai Senin: tanggal 1 di hari Selasa, dan selalu enam baris', () => {
    const grid = monthGrid(2026, 11, 1);
    expect(days(grid)).toEqual(['30 1 2 3 4 5 6', '7 8 9 10 11 12 13', '14 15 16 17 18 19 20', '21 22 23 24 25 26 27', '28 29 30 31 1 2 3', '4 5 6 7 8 9 10']);
    expect(grid[0]![0]!.getMonth()).toBe(10);
  });

  test('mulai Minggu, dan bulan di luar 0 sampai 11 pindah tahun', () => {
    expect(days(monthGrid(2026, 1, 0))[0]).toBe('1 2 3 4 5 6 7');
    expect(monthGrid(2026, 12, 1)[1]![0]!.getFullYear()).toBe(2027);
    expect(monthGrid(2026, -1, 1)[1]![0]!.getFullYear()).toBe(2025);
  });

  test('hari pertama seminggu mengikuti bahasanya', () => {
    expect(firstDay('es')).toBe(1);
    expect(firstDay('en')).toBe(0);
    expect(firstDay('ja')).toBe(0);
    expect(firstDay('id')).toBe(1);
  });

  test('selisih jam dengan tempat lain', () => {
    const winter = new Date('2026-12-26T12:00:00Z');
    expect(zoneGap(winter, 'Asia/Jakarta', 'Asia/Jakarta')).toBe(0);
    expect(zoneGap(winter, 'Asia/Jakarta', 'Europe/London')).toBe(7);
    expect(zoneGap(winter, 'Asia/Jakarta', 'Asia/Kolkata')).toBe(1.5);
    expect(zoneGap(winter, 'Asia/Jakarta', 'Asia/Tokyo')).toBe(-2);
  });
});
