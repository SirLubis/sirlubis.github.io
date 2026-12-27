import { describe, expect, test } from 'vitest';
import { FLY_MS, fly, place, project, type Room, type Vector } from '../../src/lib/flight';

// Laptop 1440 x 810, layar tegak 390 x 844, HP miring 844 x 390, dan poster mendatar di HP.
const ROOMS: [string, Room][] = [
  ['laptop', { view: { width: 1440, height: 810 }, k: 0.3956, x: -134.5, y: 0, sheet: { x: 392, y: 812, width: 470, height: 640, edge: 20 } }],
  ['HP', { view: { width: 390, height: 844 }, k: 0.39, x: -269, y: 0, sheet: { x: 716, y: 762, width: 310, height: 530, edge: 14 } }],
  ['HP miring', { view: { width: 844, height: 390 }, k: 0.286, x: -70, y: -97, sheet: { x: 300, y: 730, width: 540, height: 740, edge: 20 } }],
  ['HP, poster mendatar', { view: { width: 390, height: 844 }, k: 0.1822, x: -192, y: 419, sheet: { x: 1130, y: -2195, width: 2120, height: 930, edge: 34, landed: 3360 } }],
];

/** Titik di layar untuk sudut lembaran (0..1), saat kertasnya tidak melengkung. */
const corner = (room: Room, ms: number, u: number, v: number) => project(room, place(room, fly(room, ms), u, v));

/** Cara browser memindahkan titik itu: `--upright` lalu `perspective` di aero.css, dalam piksel foto. */
function onWall({ k, x, y, sheet }: Room, u: number, v: number) {
  const [a, b] = [u * sheet.width, v * sheet.height];
  const point = [sheet.x + 0.92853 * a + 0.02512 * b, sheet.y - 0.14169 * a + 0.94616 * b, -0.34309 * a - 0.32278 * b];
  const scale = 3855 / (3855 - point[2]);
  return [(2440 + (point[0] - 2440) * scale) * k + x, (1200 + (point[1] - 1200) * scale) * k + y];
}

describe.each(ROOMS)('lembaran terbang di %s', (_, room) => {
  test('berangkat tepat dari tempatnya di dinding', () => {
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const [x, y] = corner(room, 0, u, v);
      const [wx, wy] = onWall(room, u, v);
      expect(Math.hypot(x - wx, y - wy)).toBeLessThan(0.6);
    }
    expect(fly(room, 0)).toMatchObject({ curl: 0, bend: 0, stretch: 1, share: 0 });
  });

  test('yang sedang ditunjuk berangkat dari lengkungnya, tanpa pindah tempat', () => {
    const [flat, lifted] = [fly(room, 0), fly(room, 0, 1)];
    expect(lifted.curl).toBeGreaterThan(1);
    expect(lifted.curl).toBeLessThan(1.9);
    expect(lifted).toEqual({ ...flat, curl: lifted.curl });
    // Tidak ada lompatan di gambar pertama setelah diklik.
    expect(Math.abs(fly(room, 16, 1).curl - lifted.curl)).toBeLessThan(0.06);
  });

  test('mendarat dengan foto kepalanya tepat selebar layar, di tepi atas', () => {
    const { width, edge } = room.sheet;
    const height = room.sheet.landed ?? room.sheet.height;
    const [left, right] = [edge / width, 1 - edge / width];
    const top = edge / height;
    const [a, b] = [corner(room, FLY_MS, left, top), corner(room, FLY_MS, right, top)];
    expect(a[0]).toBeCloseTo(0, 1);
    expect(a[1]).toBeCloseTo(0, 1);
    expect(b[0]).toBeCloseTo(room.view.width, 1);
    expect(b[1]).toBeCloseTo(0, 1);
    // Tegak lurus dan tidak gepeng.
    const [x, y] = corner(room, FLY_MS, left, 1);
    expect(x).toBeCloseTo(0, 1);
    expect(y).toBeCloseTo(((height - edge) / (width - 2 * edge)) * room.view.width, 0);
    const landed = fly(room, FLY_MS);
    expect(landed.curl).toBeCloseTo(0, 5);
    expect(landed.bend).toBeCloseTo(0, 5);
    expect(landed.share).toBe(1);
    expect(fly(room, FLY_MS + 500)).toEqual(landed);
  });

  test('makin dekat terus, dan tidak pernah lewat di belakang kamera', () => {
    let last = 0;
    for (let ms = 0; ms <= FLY_MS; ms += 10) {
      const pose = fly(room, ms);
      const reach = (pose.reach * Math.sin(pose.curl) + Math.abs(pose.bend)) * room.sheet.height * pose.stretch * room.k;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const point = place(room, pose, u, v);
        const nearest: Vector = [point[0], point[1], point[2] + reach];
        expect(nearest[2]).toBeLessThan(3855 * room.k * 0.97);
      }
      const [a, c] = [corner(room, ms, 0, 0), corner(room, ms, 1, 1)];
      const size = Math.hypot(c[0] - a[0], c[1] - a[1]);
      expect(size).toBeGreaterThan(last * 0.985);
      last = Math.max(last, size);
    }
  });
});
