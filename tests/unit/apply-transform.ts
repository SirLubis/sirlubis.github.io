import type { Point } from '../../src/lib/homography';

/** Letak titik `x`, `y` setelah `transform` diterapkan browser, dengan titik asal di 0, 0. */
export function applyTransform(transform: string, [x, y]: Point): Point {
  if (transform === 'none') return [x, y];
  const m = /^matrix3d\((.+)\)$/.exec(transform)![1].split(',').map(Number);
  const w = m[3] * x + m[7] * y + m[15];
  return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w];
}
