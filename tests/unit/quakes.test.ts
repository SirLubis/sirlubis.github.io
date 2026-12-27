import { describe, expect, test } from 'vitest';
import data from '../../src/data-bumi/gempa.json';
import { COUNTRIES, dateOf, depthKind, dotSize, FIRST_DAY, GREAT, LAST_DAY, until, type Quake } from '../../src/lib/quakes';

const quakes = data.quakes as unknown as Quake[];

describe('gempa', () => {
  test('datanya urut waktu, di dalam batasnya, dan semuanya bermagnitudo 7 ke atas', () => {
    expect(quakes.length).toBeGreaterThan(1500);
    quakes.forEach(([day, lat, lon, magnitude], i) => {
      expect(day).toBeGreaterThanOrEqual(quakes[i - 1]?.[0] ?? FIRST_DAY);
      expect(day).toBeLessThanOrEqual(LAST_DAY);
      expect(Math.abs(lat)).toBeLessThanOrEqual(900);
      expect(Math.abs(lon)).toBeLessThanOrEqual(1800);
      expect(magnitude).toBeGreaterThanOrEqual(70);
    });
  });

  test('gempa Aceh 2004 ada di tempatnya', () => {
    const aceh = quakes.find(([day]) => dateOf(day).toISOString().startsWith('2004-12-26'))!;
    expect(aceh.slice(1, 4)).toEqual([33, 960, 91]);
  });

  test('negara hanya disebut untuk gempa terbesar yang memang ada', () => {
    const great = new Set(quakes.filter(([, , , magnitude]) => magnitude >= GREAT).map(([day]) => dateOf(day).toISOString().slice(0, 10)));
    for (const date of Object.keys(COUNTRIES)) expect(great.has(date), date).toBe(true);
  });

  test('dihitung sampai hari itu', () => {
    const three: Quake[] = [[1, 0, 0, 70, 1], [5, 0, 0, 70, 1], [5, 0, 0, 70, 1]];
    expect([0, 1, 4, 5, 99].map((day) => until(three, day))).toEqual([0, 1, 1, 3, 3]);
  });

  test('yang lebih kuat lebih besar, dan kedalamannya terbagi tiga', () => {
    expect(dotSize(9)).toBeGreaterThan(dotSize(8) * 1.8);
    expect([-1, 70, 71, 300, 301].map(depthKind)).toEqual([0, 0, 1, 1, 2]);
  });
});
