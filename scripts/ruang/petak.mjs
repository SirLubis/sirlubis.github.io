import * as g from './ruang.mjs'; const w0 = Math.hypot(...[0, 1, 2].map((i) => g.onDesk(1215, 1865)[i] - g.onDesk(1748, 1785)[i])); g.setH(0.2 / w0);
/** Daerah dinding di sekitar kertas `x, y, pw, ph`, untuk `datar=` di ruang.js. */
export function flat(x, y, pw, ph, m = 50) {
  const c = g.onWall(x, y, -2.06 + 0.001); const depth = -(c[0] * g.R[2] - c[1] * g.D[2] + c[2] * g.N[2]); const px = depth / g.F;
  return [c[0] - m * px, c[1] - (ph + m) * px, c[0] + (pw + m) * px, c[1] + m * px].map((v) => v.toFixed(5)).join();
}
