import { LIFT } from './plane';

/** Rata-rata di sekitar tiap titik, sejauh `reach` titik ke tiap arah. */
function blurred(values: Float32Array, side: number, reach: number): Float32Array {
  const pass = (from: Float32Array, step: number, line: number) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < side; l++) {
      const start = l * line;
      const at = (i: number) => from[start + Math.min(side - 1, Math.max(0, i)) * step]!;
      let sum = 0;
      for (let i = -reach; i <= reach; i++) sum += at(i);
      for (let i = 0; i < side; i++) {
        to[start + i * step] = sum / (reach * 2 + 1);
        sum += at(i + reach + 1) - at(i - reach);
      }
    }
    return to;
  };
  return pass(pass(values, 1, side), side, 1);
}

/** Angka 0 di arah hadap tanahnya. */
export const FLAT = 128;

/**
 * Empat angka untuk tiap titik petak ketinggian: arah hadap tanahnya ke timur dan ke selatan, terangnya sinar matahari
 * di sana (0 di bayangan gunung), dan terangnya langit (makin gelap di lembah dan kawah).
 * `sun`: arah matahari, ke timur, ke atas, ke selatan. Mataharinya selalu di belahan utara.
 */
export function shadeOf(heights: Float32Array, side: number, half: { x: number; z: number }, sun: readonly [number, number, number]): Uint8Array {
  const [wide, tall] = [(half.x * 2) / side, (half.z * 2) / side];
  const metres = 1000 / LIFT;
  // Dari utara ke selatan: atap bayangan di baris ini turun dari atap di baris sebelahnya.
  const [across, drop] = [((sun[0] / -sun[2]) * tall) / wide, ((sun[1] * tall) / -sun[2]) * metres];
  const [step, share] = [Math.floor(across), across - Math.floor(across)];
  const soft = drop * 0.9;
  const roof = Float32Array.from(heights);
  const lit = new Float32Array(side * side);
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const here = j * side + i;
      if (j > 0) {
        const at = (k: number) => roof[(j - 1) * side + Math.min(side - 1, Math.max(0, i + step + k))]!;
        roof[here] = Math.max(heights[here]!, at(0) * (1 - share) + at(1) * share - drop);
      }
      const deep = Math.min(1, Math.max(0, (roof[here]! - heights[here]!) / soft));
      lit[here] = 1 - deep * deep * (3 - 2 * deep);
    }
  }
  const softened = blurred(lit, side, 1);
  const rounds = [3, 12].map((reach) => ({ around: blurred(heights, side, reach), far: reach * tall * metres }));
  const made = new Uint8Array(side * side * 4);
  for (let j = 0; j < side; j++) {
    for (let k = 0; k < side; k++) {
      const i = j * side + k;
      let open = 1;
      for (const { around, far } of rounds) open -= 0.8 * Math.max(0, (around[i]! - heights[i]!) / far);
      const [w, e] = [Math.max(0, k - 1), Math.min(side - 1, k + 1)];
      const [n, s] = [Math.max(0, j - 1), Math.min(side - 1, j + 1)];
      const [x, z] = [(heights[j * side + w]! - heights[j * side + e]!) / ((e - w) * wide * metres), (heights[n * side + k]! - heights[s * side + k]!) / ((s - n) * tall * metres)];
      const long = Math.hypot(x, 1, z);
      made.set([FLAT + Math.round((x / long) * 127), FLAT + Math.round((z / long) * 127), Math.round(softened[i]! * 255), Math.round(Math.max(0.35, open) * 255)], i * 4);
    }
  }
  return made;
}
