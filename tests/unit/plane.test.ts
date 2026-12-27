import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { SCENES } from '../../src/lib/citra';
import { course, crossed, forward, groundOf, RINGS, runway, steer, type Ring } from '../../src/lib/plane';
import { halfOf, PEAKS, readHeights, SIDES, type PeakId } from '../../src/lib/relief';

const ids = Object.keys(PEAKS) as PeakId[];
const landOf = (id: PeakId) => {
  const [near, far] = readHeights(new Uint8Array(gunzipSync(readFileSync(`src/images/relief/${id}.bin`))));
  const [inner, outer] = [halfOf(SCENES[id], 2), halfOf(SCENES[id], 1)];
  const [close, wide] = [groundOf(near, SIDES[0], inner), groundOf(far, SIDES[1], outer)];
  const ground = (x: number, z: number) => (Math.abs(x) < inner.x * 0.92 && Math.abs(z) < inner.z * 0.92 ? close(x, z) : wide(x, z));
  return { near, far, ground, scale: inner.z / 7.24 };
};

describe('data ketinggian', () => {
  test('puncaknya setinggi yang sebenarnya', () => {
    // Sedikit lebih rendah dari puncak resminya, karena tiap petaknya puluhan meter.
    for (const [id, low, high] of [['fuji', 3680, 3790], ['uluru', 830, 880], ['krakatau', 740, 830], ['tambora', 2600, 2870]] as const) {
      const { near } = landOf(id);
      const top = near.reduce((a, b) => Math.max(a, b));
      expect(top, id).toBeGreaterThan(low);
      expect(top, id).toBeLessThan(high);
    }
  });

  test('petaknya utuh dan ringan', () => {
    for (const id of ids) {
      const { near, far } = landOf(id);
      expect([near.length, far.length]).toEqual(SIDES.map((side) => side * side));
      expect(readFileSync(`src/images/relief/${id}.bin`).length, id).toBeLessThan(260_000);
    }
  });
});

describe('penerbangan', () => {
  /** Pilot biasa: mengarah ke cincinnya, dengan kemudi yang sama seperti pengunjung. */
  function flyAll(id: PeakId) {
    const { ground, scale } = landOf(id);
    const rings = course(ground, scale);
    let plane = runway(rings, ground, scale);
    let [next, through, spent, lowest] = [0, 0, 0, Infinity];
    while (next < RINGS && spent < 110) {
      const ring = rings[next]!;
      const [dx, dy, dz] = [ring.x - plane.x, ring.y - plane.y, ring.z - plane.z];
      const turn = Math.atan2(dx, -dz) - plane.yaw;
      const off = Math.atan2(Math.sin(turn), Math.cos(turn));
      const up = Math.atan2(dy, Math.hypot(dx, dz)) - plane.pitch;
      const before = plane;
      plane = steer(plane, Math.max(-1, Math.min(1, off * 2.2)), Math.max(-1, Math.min(1, plane.pitch / 0.62 + up * 3)), 1 / 60, ground, scale);
      spent += 1 / 60;
      lowest = Math.min(lowest, plane.y - ground(plane.x, plane.z));
      const result = crossed(before, plane, ring, scale);
      if (result) next++;
      if (result === 'in') through++;
    }
    return { through, spent, lowest };
  }

  test.each(ids)('semua cincin di %s bisa dilewati tanpa menabrak tanah', (id) => {
    const { through, spent, lowest } = flyAll(id);
    expect(through).toBe(RINGS);
    expect(spent).toBeGreaterThan(30);
    expect(spent).toBeLessThan(80);
    expect(lowest).toBeGreaterThan(0);
  });

  test('menukik terus pun tidak menembus tanah', () => {
    const { ground, scale } = landOf('fuji');
    let plane = runway(course(ground, scale), ground, scale);
    for (let i = 0; i < 1200; i++) {
      plane = steer(plane, 0.4, -1, 1 / 30, ground, scale);
      expect(plane.y).toBeGreaterThan(ground(plane.x, plane.z));
    }
  });

  test('kemudi ke kanan berbelok ke timur, dan ke atas menanjak', () => {
    const flat = () => 0;
    let plane = { x: 0, y: 2, z: 0, yaw: 0, pitch: 0, bank: 0 };
    for (let i = 0; i < 60; i++) plane = steer(plane, 1, 1, 1 / 60, flat, 1);
    expect(plane.x).toBeGreaterThan(0);
    expect(plane.z).toBeLessThan(0);
    expect(plane.y).toBeGreaterThan(2);
    expect(forward({ yaw: Math.PI / 2, pitch: 0 }).x).toBeCloseTo(1);
  });

  test('lewat di luar lubangnya tidak dihitung, dan dari belakang juga tidak', () => {
    const ring: Ring = { x: 0, y: 1, z: 0, yaw: 0 };
    const at = (x: number, z: number) => ({ x, y: 1, z });
    expect(crossed(at(0.1, 0.1), at(0.1, -0.1), ring, 1)).toBe('in');
    expect(crossed(at(0.6, 0.1), at(0.6, -0.1), ring, 1)).toBe('out');
    expect(crossed(at(0.1, -0.1), at(0.1, 0.1), ring, 1)).toBeNull();
    expect(crossed(at(0.1, 0.3), at(0.1, 0.1), ring, 1)).toBeNull();
  });
});
