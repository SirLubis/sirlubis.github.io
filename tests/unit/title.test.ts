import { describe, expect, test } from 'vitest';
import { FLIGHT_AT, flight } from '../../src/lib/orbit';
import { TIMED } from '../../src/lib/stage';
import { brightSpots, FORMED, GATHER, gathering, onGlobe, places, project } from '../../src/lib/title';
import { TUNES } from '../../src/lib/tunes';

const SCREEN = { width: 1440, height: 810 };
/** Bilangan acak yang selalu sama. */
const dice = () => {
  let seed = 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};

describe('lampu kota yang menjadi judul', () => {
  test('hanya mengambil tempat yang terang, lebih sering yang paling terang', () => {
    const light = new Uint8Array(100);
    light[12] = 255;
    light[57] = 120;
    const spots = brightSpots(light, 10, 400, dice());
    const cells = spots.map(([x, y]) => Math.floor(y) * 10 + Math.floor(x));
    expect(new Set(cells)).toEqual(new Set([12, 57]));
    expect(cells.filter((cell) => cell === 12).length).toBeGreaterThan(cells.filter((cell) => cell === 57).length);
    expect(brightSpots(new Uint8Array(100), 10, 5, dice())).toEqual([]);
  });

  test('titik tepat di tepi Bumi ada di cakrawala layarnya', () => {
    const orbit = flight(2400);
    const dip = Math.acos(1 / (1 + orbit.high));
    const at = project(onGlobe([orbit.east - (dip * 180) / Math.PI + 0.0001, -5.2]), orbit, SCREEN)!;
    expect(at[0]).toBeCloseTo(SCREEN.width / 2, 0);
    expect(at[1]).toBeCloseTo(SCREEN.height * orbit.limb, 0);
  });

  test('yang di utara ada di kanan, yang di balik Bumi tidak terlihat', () => {
    const orbit = flight(2400);
    expect(project(onGlobe([112, -2]), orbit, SCREEN)![0]).toBeGreaterThan(project(onGlobe([112, -8]), orbit, SCREEN)![0]);
    expect(project(onGlobe([orbit.east - 90, -5.2]), orbit, SCREEN)).toBeNull();
  });

  test('setiap titik berangkat dari kotanya dan tiba di hurufnya sebelum judulnya terbentuk', () => {
    for (const seed of [0, 0.3, 0.99]) {
      expect(gathering(GATHER, seed).share).toBe(0);
      expect(gathering(FORMED, seed).share).toBe(1);
      const shares = Array.from({ length: 40 }, (_, i) => gathering(GATHER + ((FORMED - GATHER) * i) / 39, seed).share);
      expect(shares).toEqual([...shares].sort((a, b) => a - b));
    }
  });

  test('berlangsung selagi terbang, bersamaan dengan dentingnya', () => {
    expect(GATHER).toBeGreaterThan(FLIGHT_AT);
    expect(FORMED).toBeLessThan(TIMED.boot!.ms);
    expect(TUNES.boot.some((note) => Math.abs(note.at * 1000 - FORMED) < 1)).toBe(true);
  });

  test('huruf memberi tempat bagi semua titiknya, merata di tintanya', () => {
    const ink = new Uint8Array(200).fill(0);
    for (let i = 40; i < 80; i++) ink[i] = 255;
    const spots = places(ink, 20, 60, dice());
    expect(spots).toHaveLength(60);
    for (const [, y] of spots) expect(Math.floor(y)).toBeGreaterThanOrEqual(2);
    expect(new Set(spots.map(([x]) => Math.floor(x))).size).toBeGreaterThan(12);
  });
});
