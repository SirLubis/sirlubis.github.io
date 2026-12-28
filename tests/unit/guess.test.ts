import { describe, expect, test } from 'vitest';
import { CLOSE_KM, clue, distanceKm, draw, FAR_RULE, fromSpot, FULL, MAP, medal, points, quick, reveal, ROUNDS, secondsLeft, streak, toSpot, WORLD } from '../../src/lib/guess';
import { CITIES, NATURE, PLACES } from '../../src/lib/places';

const find = (name: string) => PLACES.find((place) => place.name.id === name)!;

describe('peta Tebak Letak', () => {
  test('semua kota ada di dalam petanya, dan namanya tidak kembar', () => {
    for (const { lat, lon, name } of PLACES) {
      expect(lon > MAP.west && lon < MAP.east && lat < MAP.north && lat > MAP.south, name.id).toBe(true);
      expect([name.ja, name.zh, name.hi].every(Boolean), name.id).toBe(true);
    }
    expect(new Set(PLACES.map(({ name }) => name.id)).size).toBe(PLACES.length);
    expect(PLACES.length).toBeGreaterThan(ROUNDS * 4);
  });

  test('tempat di alam ada di petanya, dan kota dunia terbaca di semua bahasa', () => {
    for (const { lat, lon, name } of NATURE) expect(lon > MAP.west && lon < MAP.east && lat < MAP.north && lat > MAP.south, name.id).toBe(true);
    for (const list of [NATURE, CITIES]) {
      expect(new Set(list.map(({ name }) => name.id)).size).toBe(list.length);
      for (const { name } of list) expect([name.en, name.ja, name.zh, name.es, name.pt, name.hi].every(Boolean), name.id).toBe(true);
    }
    expect(toSpot({ lat: 0, lon: 0 }, WORLD)).toEqual({ x: 0.5, y: 0.5 });
  });

  test('letak di layar dan koordinat saling berbalik', () => {
    expect(toSpot({ lat: MAP.north, lon: MAP.west })).toEqual({ x: 0, y: 0 });
    expect(toSpot({ lat: MAP.south, lon: MAP.east })).toEqual({ x: 1, y: 1 });
    const { lat, lon } = fromSpot(toSpot(find('Semarang')));
    expect(lat).toBeCloseTo(-6.99, 6);
    expect(lon).toBeCloseTo(110.42, 6);
  });
});

describe('jarak dan nilai', () => {
  test('jarak Jakarta ke Surabaya sekitar 660 km', () => {
    expect(distanceKm(find('Jakarta'), find('Surabaya'))).toBeGreaterThan(650);
    expect(distanceKm(find('Jakarta'), find('Surabaya'))).toBeLessThan(675);
    expect(distanceKm(find('Ambon'), find('Ambon'))).toBe(0);
  });

  test('tepat di kotanya penuh, lalu turun terus tanpa pernah minus', () => {
    expect(points(0)).toBe(FULL);
    expect(points(CLOSE_KM)).toBe(FULL);
    expect(points(CLOSE_KM + 280)).toBe(FULL / 2);
    expect(points(5000)).toBe(0);
  });
});

describe('bonus dan medali', () => {
  test('cepat dapat bonus, dan lambat tidak dikurangi', () => {
    expect([quick(0), quick(2000), quick(8000), quick(14_000), quick(60_000)]).toEqual([200, 200, 100, 0, 0]);
    // Detiknya habis bersamaan dengan bonusnya.
    expect([secondsLeft(0), secondsLeft(100), secondsLeft(13_100), secondsLeft(14_000), secondsLeft(60_000)]).toEqual([14, 14, 1, 0, 0]);
  });

  test('beruntun dihitung mulai tebakan bagus kedua, paling banyak 300', () => {
    expect([0, 1, 2, 3, 4, 5].map(streak)).toEqual([0, 0, 100, 200, 300, 300]);
  });

  test('medalinya sesuai skornya', () => {
    expect([0, 1749, 1750, 3250, 4499, 4500, 6600].map(medal)).toEqual([null, null, 'perunggu', 'perak', 'perak', 'emas', 'emas']);
  });

  test('di peta dunia, jarak yang sama dinilai lebih longgar', () => {
    expect(points(150, FAR_RULE)).toBe(FULL);
    expect(points(FAR_RULE.close + FAR_RULE.half, FAR_RULE)).toBe(FULL / 2);
  });

  test('tempatnya selalu di dalam lingkaran petunjuk', () => {
    const there = { x: 0.3, y: 0.6 };
    for (let i = 0; i < 200; i++) {
      const at = clue(there, 0.1, Math.random);
      expect(Math.hypot(at.x - there.x, (at.y - there.y) / 2)).toBeLessThan(0.1);
    }
  });
});

describe('draw', () => {
  test('kotanya berbeda semua dan tidak melebihi yang ada', () => {
    const picked = draw(PLACES, ROUNDS, () => 0.999);
    expect(new Set(picked).size).toBe(ROUNDS);
    expect(draw(['a', 'b'], 5, () => 0)).toEqual(['a', 'b']);
  });
});

describe('reveal', () => {
  test('kota dan namanya selalu terlihat, di mana pun tebakannya', () => {
    for (const [wide, view, label] of [[1136, 390, 130], [620, 320, 130], [560, 560, 130]] as const) {
      for (const { name, lat, lon } of PLACES) {
        const city = toSpot({ lat, lon }).x * wide;
        for (let guess = 0; guess <= 1; guess += 0.05) {
          const { left, flip } = reveal(guess, city / wide, wide, view, label);
          const [from, to] = flip ? [city - label, city] : [city, city + label];
          expect(from, `${name.id}, tebakan ${guess}`).toBeGreaterThanOrEqual(left);
          expect(to, `${name.id}, tebakan ${guess}`).toBeLessThanOrEqual(left + view);
          expect(left).toBeGreaterThanOrEqual(0);
          expect(left).toBeLessThanOrEqual(wide - view);
        }
      }
    }
  });

  test('titik kotanya tidak terpotong di tepi layar', () => {
    const [wide, view, dot] = [1136, 390, 12];
    for (const { name, lat, lon } of PLACES) {
      const city = toSpot({ lat, lon }).x * wide;
      for (const guess of [0, 0.25, 0.5, 0.75, 1]) {
        const { left } = reveal(guess, city / wide, wide, view, 130);
        expect(city - Math.min(city, dot), `${name.id}, tebakan ${guess}`).toBeGreaterThanOrEqual(left);
        expect(Math.min(wide, city + dot), `${name.id}, tebakan ${guess}`).toBeLessThanOrEqual(left + view);
      }
    }
  });

  test('kalau muat, tebakannya ikut terlihat', () => {
    const { left } = reveal(0.4, 0.5, 1136, 390, 130);
    expect(0.4 * 1136).toBeGreaterThan(left);
    expect(0.5 * 1136).toBeLessThan(left + 390);
  });
});
