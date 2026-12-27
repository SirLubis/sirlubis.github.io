import { describe, expect, test } from 'vitest';
import { sceneAt, SCENES, WONDERS } from '../../src/lib/citra';
import { flight, fly, locate, opposite, project, scaleBar, shortest, sunOver, turn } from '../../src/lib/globe';

describe('flight', () => {
  const [near, far] = [{ lat: -6, lon: 107, zoom: 8 }, { lat: 40, lon: -70, zoom: 1600 }];

  test('berangkat dan tiba persis di tujuannya, dan mulus di ujungnya', () => {
    const { at } = flight(near, far);
    expect(at(0)).toEqual(near);
    expect(at(1)).toEqual(far);
    const before = at(0.999);
    expect(before.lat).toBeCloseTo(40, 1);
    expect(before.zoom! / 1600).toBeGreaterThan(0.97);
    expect(at(0.001).zoom).toBeCloseTo(8, 0);
  });

  test('perjalanan jauh naik dulu, dan makin jauh makin lama', () => {
    const close = flight({ ...near, zoom: 1600 }, { lat: -6.01, lon: 107.01, zoom: 1600 });
    const across = flight({ ...near, zoom: 1600 }, far);
    expect(across.at(0.5).zoom!).toBeLessThan(4);
    expect(close.at(0.5).zoom!).toBeGreaterThan(400);
    expect(across.length).toBeGreaterThan(close.length * 2);
  });

  test('tanpa berpindah tempat hanya mendekat', () => {
    const { at } = flight(near, { ...near, zoom: 800 });
    expect(at(0.5)).toMatchObject({ lat: -6, lon: 107 });
    expect(at(0.5).zoom).toBeCloseTo(80);
  });
});

test('locate kebalikan project', () => {
  const view = { lat: 35, lon: 170 };
  const { x, y } = project(20, -165, view)!;
  const back = locate(x, y, view)!;
  expect(back.lat).toBeCloseTo(20);
  expect(back.lon).toBeCloseTo(-165);
  expect(locate(0.8, 0.8, view)).toBeNull();
});

describe('shortest', () => {
  test('Jakarta ke Tokyo sekitar 5.800 km, dan jalurnya mulai dan berakhir di keduanya', () => {
    const { km, points } = shortest({ lat: -6.2, lon: 106.8 }, { lat: 35.7, lon: 139.7 });
    expect(Math.abs(km - 5780)).toBeLessThan(60);
    expect(points[0]).toMatchObject({ lat: -6.2, lon: 106.8 });
    expect(points.at(-1)!.lat).toBeCloseTo(35.7);
  });

  test('sisi lain Bumi berjarak setengah keliling', () => {
    const jakarta = { lat: -6.2, lon: 106.8 };
    expect(opposite(jakarta)).toEqual({ lat: 6.2, lon: expect.closeTo(-73.2) });
    expect(shortest(jakarta, opposite(jakarta)).km).toBeCloseTo(Math.PI * 6371, 0);
  });
});

test('bilah skalanya angka bulat yang muat', () => {
  expect(scaleBar(0.01, 120)).toEqual({ km: 1, pixels: 100 });
  expect(scaleBar(13, 100).km).toBe(1000);
  expect(scaleBar(0.037, 100).km).toBe(2);
});

test('karya dan keajaiban punya foto dekat, tempat lain tidak', () => {
  expect(sceneAt(-6.3625, 106.827)).toBe('depok');
  expect(sceneAt(0, 0)).toBeUndefined();
  for (const id of WONDERS) expect(sceneAt(SCENES[id].lat, SCENES[id].lon)).toBe(id);
});

describe('project', () => {
  test('titik di tengah pandangan jatuh di tengah bola', () => {
    const point = project(-7.05, 110.44, { lat: -7.05, lon: 110.44 });
    expect(point!.x).toBeCloseTo(0);
    expect(point!.y).toBeCloseTo(0);
  });

  test('timur di kanan dan utara di atas', () => {
    expect(project(0, 140, { lat: 0, lon: 110 })!.x).toBeCloseTo(0.5);
    expect(project(30, 110, { lat: 0, lon: 110 })!.y).toBeCloseTo(0.5);
  });

  test('titik di sisi belakang tidak terlihat', () => {
    expect(project(0, -70, { lat: 0, lon: 110 })).toBeNull();
  });

  test('saat didekatkan, jaraknya membesar dan yang di luar bola hilang', () => {
    const far = project(0, 112, { lat: 0, lon: 110 })!;
    expect(project(0, 112, { lat: 0, lon: 110, zoom: 5 })!.x).toBeCloseTo(far.x * 5);
    expect(project(0, 140, { lat: 0, lon: 110, zoom: 5 })).toBeNull();
  });
});

describe('turn', () => {
  const view = { lon: 100, lat: 0 };

  test('titik yang dipegang mengikuti jari: ke kanan berarti melihat ke barat', () => {
    // Seperempat putaran = jari-jari x pi/2.
    expect(turn(view, 100 * (Math.PI / 2), 0, 100).lon).toBeCloseTo(10);
    expect(turn(view, 0, 100 * (Math.PI / 6), 100).lat).toBeCloseTo(30);
  });

  test('saat didekatkan, bolanya berputar lebih pelan', () => {
    expect(turn({ ...view, zoom: 5 }, 100 * (Math.PI / 2), 0, 100)).toMatchObject({ lon: 82, zoom: 5 });
  });

  test('bujur tetap di -180 sampai 180, dan kutub tidak terlewati', () => {
    expect(turn({ lon: 170, lat: 0 }, -100 * (Math.PI / 6), 0, 100).lon).toBeCloseTo(-160);
    expect(turn(view, 0, 9999, 100).lat).toBe(60);
    expect(turn(view, 0, -9999, 100).lat).toBe(-60);
  });
});

describe('fly', () => {
  const from = { lon: 100, lat: 0, zoom: 1 };
  const to = { lon: 110, lat: -7, zoom: 5 };

  test('mulai dan berakhir tepat', () => {
    expect(fly(from, to, 0)).toEqual(from);
    expect(fly(from, to, 1)).toEqual(to);
  });

  test('lewat jalan terdekat, juga di garis tanggal', () => {
    const half = fly({ lon: 170, lat: 0 }, { lon: -170, lat: 0 }, 0.5);
    expect(Math.abs(half.lon)).toBeCloseTo(180);
  });
});

describe('sunOver', () => {
  const at = (time: string) => sunOver(new Date(time));

  test('tengah hari di Greenwich, matahari di atas bujur nol', () => {
    expect(Math.abs(at('2026-06-21T12:00:00Z').lon)).toBeLessThan(1);
  });

  test('pukul 12.00 di Jakarta, matahari di dekat bujur Jakarta', () => {
    expect(Math.abs(at('2026-12-25T05:00:00Z').lon - 105)).toBeLessThan(2);
  });

  test('di utara pada bulan Juni, di selatan pada bulan Desember, di khatulistiwa pada bulan Maret', () => {
    expect(at('2026-06-21T12:00:00Z').lat).toBeCloseTo(23.4, 0);
    expect(at('2026-12-21T12:00:00Z').lat).toBeCloseTo(-23.4, 0);
    expect(Math.abs(at('2026-03-20T12:00:00Z').lat)).toBeLessThan(1.5);
  });
});
