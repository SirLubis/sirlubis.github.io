import type { Scene, SceneId } from './citra';

/** Banyak titik di tiap sisi petak ketinggian: yang dekat, lalu yang jauh. */
export const SIDES = [448, 320] as const;

/** Tempat yang bisa dilihat 3D. `far`: sejauh apa dilihatnya mula-mula, 1 untuk seluruh foto dekatnya. */
export const PEAKS = {
  krakatau: { far: 0.62 },
  bromo: { far: 1 },
  tambora: { far: 1 },
  fuji: { far: 1 },
  uluru: { far: 0.9 },
} as const satisfies Partial<Record<SceneId, { far: number }>>;

export type PeakId = keyof typeof PEAKS;

/** Membalik penyimpanan di scripts/relief.mjs: byte rendah semua, byte tinggi semua, tiap angka selisih dari angka sebelumnya. */
export function readHeights(bytes: Uint8Array): [near: Float32Array, far: Float32Array] {
  const count = bytes.length / 2;
  const heights = new Float32Array(count);
  let height = 0;
  for (let i = 0; i < count; i++) {
    height = ((height + bytes[i]! + (bytes[count + i]! << 8)) << 16) >> 16;
    heights[i] = height;
  }
  const near = SIDES[0] ** 2;
  return [heights.slice(0, near), heights.slice(near)];
}

/** Setengah lebar dan setengah tinggi foto tingkat itu, dalam kilometer. */
export function halfOf({ lat, wide }: Scene, level: number): { x: number; z: number } {
  const z = (wide[level]! / 2) * 111.32;
  return { x: z * Math.cos((lat * Math.PI) / 180), z };
}
