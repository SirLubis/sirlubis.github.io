import type { Scene, SceneId } from './citra';

export type Three<T> = [near: T, middle: T, far: T];
type Half = { x: number; z: number };

/** Banyak titik di tiap sisi petak ketinggian: yang dekat, di sekelilingnya, lalu yang jauh. */
export const SIDES = [448, 384, 320] as const;
/** Lebar petak tengahnya dalam derajat, 42 km. Yang dekat dan yang jauh selebar foto tingkat ketiga dan kedua di citra.ts. */
export const MIDDLE = 0.38;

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
export function readHeights(bytes: Uint8Array): Three<Float32Array> {
  const count = bytes.length / 2;
  const heights = new Float32Array(count);
  let height = 0;
  for (let i = 0; i < count; i++) {
    height = ((height + bytes[i]! + (bytes[count + i]! << 8)) << 16) >> 16;
    heights[i] = height;
  }
  const [near, middle] = [SIDES[0] ** 2, SIDES[0] ** 2 + SIDES[1] ** 2];
  return [heights.slice(0, near), heights.slice(near, middle), heights.slice(middle)];
}

/** Setengah lebar dan setengah tinggi ketiga petaknya, dalam kilometer. */
export function areasOf({ lat, wide }: Scene): Three<Half> {
  const half = (degrees: number): Half => {
    const z = (degrees / 2) * 111.32;
    return { x: z * Math.cos((lat * Math.PI) / 180), z };
  };
  return [half(wide[2]), half(MIDDLE), half(wide[1])];
}
