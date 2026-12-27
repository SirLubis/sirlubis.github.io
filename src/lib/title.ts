import type { Orbit } from './orbit';

/** Judul di layar menyala: lampu-lampu kota di bawahnya naik, lalu menjadi huruf. Dalam milidetik sejak tombol Power ditekan. */
export const GATHER = 1950;
export const FORMED = 2620;

type Spot = [x: number, y: number];
type Place = [east: number, north: number];
type Point = [x: number, y: number, z: number];

/** Lintang yang dilintasi kameranya. Sama dengan `NORTH` di src/scripts/orbit.ts. */
const TRACK = -5.2;
const RADIANS = Math.PI / 180;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** `count` tempat acak yang terang di gambar `light`. Yang lebih terang lebih sering terpilih. */
export function brightSpots(light: ArrayLike<number>, width: number, count: number, random = Math.random): Spot[] {
  const sums: number[] = [];
  let all = 0;
  for (let i = 0; i < light.length; i++) sums.push((all += light[i] ** 2));
  if (!all) return [];
  return Array.from({ length: count }, () => {
    const mark = random() * all;
    let [low, high] = [0, sums.length - 1];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (sums[middle] > mark) high = middle;
      else low = middle + 1;
    }
    return [(low % width) + random(), Math.floor(low / width) + random()];
  });
}

/** `count` titik yang jaraknya merata di tinta hurufnya. */
export function places(ink: ArrayLike<number>, width: number, count: number, random = Math.random): Spot[] {
  const filled: number[] = [];
  for (let i = 0; i < ink.length; i++) if (ink[i] > 127) filled.push(i);
  if (!filled.length) return [];
  // Berurutan menurut kolom, supaya setiap huruf mendapat bagiannya.
  filled.sort((a, b) => (a % width) - (b % width) || a - b);
  return Array.from({ length: count }, (_, i) => {
    const cell = filled[Math.min(filled.length - 1, Math.floor(((i + random()) / count) * filled.length))];
    return [(cell % width) + random(), Math.floor(cell / width) + random()];
  });
}

/** Tempat itu di bola berjari-jari 1. Bujurnya baru diputar di `project`. */
export function onGlobe([east, north]: Place): Point {
  const up = (north - TRACK) * RADIANS;
  return [Math.sin(up), Math.cos(up), east * RADIANS];
}

/** Letaknya di layar, dengan kamera yang sama dengan pemandangannya. `null` kalau ada di balik Bumi. */
export function project([side, flat, east]: Point, { high, east: under, limb }: Orbit, screen: { width: number; height: number }): Spot | null {
  const { width, height } = screen;
  const focal = Math.max(height, width * 0.52) * 0.98;
  const far = 1 + high;
  const tilt = Math.acos(1 / far) - Math.atan((height * (limb - 0.5)) / focal);
  const turn = under * RADIANS - east;
  const [y, z] = [flat * Math.cos(turn), flat * Math.sin(turn)];
  if (y * far < 1) return null;
  const down = y - far;
  const depth = -down * Math.sin(tilt) + z * Math.cos(tilt);
  if (depth <= 0) return null;
  return [width / 2 + (side / depth) * focal, height / 2 + ((-down * Math.cos(tilt) - z * Math.sin(tilt)) / depth) * focal];
}

/** Perjalanan satu titik: `share` dari kota ke hurufnya, `lift` seberapa tinggi ia melengkung, `glow` terangnya. */
export function gathering(ms: number, seed: number): { share: number; lift: number; glow: number } {
  const start = GATHER + seed * (FORMED - GATHER) * 0.42;
  const part = clamp((ms - start) / (FORMED - start));
  const share = part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
  return { share, lift: Math.sin(Math.PI * share), glow: clamp((ms - GATHER) / 160) * (1 - 0.35 * share) };
}
