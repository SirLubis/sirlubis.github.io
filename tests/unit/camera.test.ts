import { describe, expect, test } from 'vitest';
import { ENTER_MS, entering, film, GLASS, LEAVE_MS, leaving, PHOTO_WIDTH, type Scene } from '../../src/lib/camera';
import type { Point } from '../../src/lib/homography';
import { TIMED } from '../../src/lib/stage';
import { applyTransform } from './apply-transform';

/** Keadaan halaman seperti yang ditata aero.css. `k`: besar satu piksel foto, `x0`: tepi kirinya. */
function scene(width: number, height: number, k: number, x0: number, y = 0): Scene {
  const wide = Math.max(width, (height * 4) / 3) * 1.05;
  return {
    view: { width, height },
    room: { x: -x0 * k, y, width: PHOTO_WIDTH * k },
    tube: { x: (width - wide) / 2, y: height / 2 - wide * 0.375, width: wide, height: wide * 0.75 },
  };
}

const SCENES: [name: string, scene: Scene][] = [
  ['laptop', scene(1440, 810, 0.3956, 340)],
  ['layar pipih', scene(1920, 700, 0.4923, 250, -120)],
  ['jendela hampir persegi', scene(636, 674, 0.36, 790)],
  ['HP', scene(390, 844, 0.39, 790)],
];

/** Letak titik foto di jendela. */
function photoAt({ room }: Scene, transform: string, [x, y]: Point): Point {
  const k = room.width / PHOTO_WIDTH;
  const [left, top] = applyTransform(transform, [x * k, y * k]);
  return [left + room.x, top + room.y];
}

function tubeCorners({ tube: { x, y, width, height } }: Scene, transform: string): Point[] {
  const corners: Point[] = [[0, 0], [width, 0], [width, height], [0, height]];
  return corners.map((corner) => {
    const [left, top] = applyTransform(transform, corner);
    return [left + x, top + y];
  });
}

function expectSame(actual: readonly Point[], expected: readonly Point[]): void {
  actual.forEach(([x, y], i) => {
    expect(x).toBeCloseTo(expected[i][0], 1);
    expect(y).toBeCloseTo(expected[i][1], 1);
  });
}

const steps = (length: number) => Array.from({ length: 49 }, (_, i) => (length * i) / 48);

describe('perjalanan kamera', () => {
  test('menyala: dari meja sampai ke dalam layar, tanpa mundur', () => {
    const shots = steps(ENTER_MS).map(entering);
    expect(shots[0]).toEqual({ pan: 0, zoom: 0 });
    expect(shots.at(-1)).toEqual({ pan: 1, zoom: 1 });
    for (const part of ['pan', 'zoom'] as const) {
      const values = shots.map((shot) => shot[part]);
      expect(values).toEqual([...values].sort((a, b) => a - b));
    }
  });

  test('mematikan: dari dalam layar kembali ke meja, tanpa maju lagi', () => {
    const shots = steps(LEAVE_MS).map(leaving);
    expect(shots[0]).toEqual({ pan: 1, zoom: 1 });
    expect(shots.at(-1)).toEqual({ pan: 0, zoom: 0 });
    for (const part of ['pan', 'zoom'] as const) {
      const values = shots.map((shot) => shot[part]);
      expect(values).toEqual([...values].sort((a, b) => b - a));
    }
  });

  test('sudah sampai sebelum layarnya berganti', () => {
    expect(ENTER_MS).toBeLessThan(TIMED.boot!.ms);
    expect(LEAVE_MS).toBeLessThan(TIMED.shutdown!.ms);
  });
});

describe.each(SCENES)('film di %s', (_, scene) => {
  test('di awal fotonya tidak bergeser', () => {
    const { room, near } = film(scene, { pan: 0, zoom: 0 });
    const k = scene.room.width / PHOTO_WIDTH;
    const corners: Point[] = [[0, 0], [4240, 0], [4240, 2400], [0, 2400]];
    expectSame(
      corners.map((corner) => photoAt(scene, room, corner)),
      corners.map(([x, y]) => [x * k + scene.room.x, y * k + scene.room.y]),
    );
    expect(near).toBe(0);
  });

  test('layar tabung menempel di kaca monitor sepanjang perjalanan', () => {
    for (const shot of [...steps(ENTER_MS).map(entering), ...steps(LEAVE_MS).map(leaving)]) {
      const { room, tube } = film(scene, shot);
      expectSame(
        tubeCorners(scene, tube),
        GLASS.map((corner) => photoAt(scene, room, corner)),
      );
    }
  });

  test('di akhir layar tabung tidak diubah sama sekali', () => {
    const { tube, near } = film(scene, { pan: 1, zoom: 1 });
    expect(tube).toBe('none');
    expect(near).toBe(1);
  });

  test('seluruh monitor terlihat sebelum kamera masuk', () => {
    const { room } = film(scene, { pan: 1, zoom: 0 });
    for (const corner of [[2100, 420], [3160, 420], [3160, 1400], [2100, 1400]] as Point[]) {
      const [x, y] = photoAt(scene, room, corner);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(scene.view.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(scene.view.height);
    }
  });
});
