export interface Ripples {
  readonly columns: number;
  readonly rows: number;
  /** Tinggi air di tiap kotak, baris demi baris. 0 berarti datar. */
  readonly heights: Float32Array;
  /** Airnya datar, jadi belum perlu dihitung lagi. */
  readonly calm: boolean;
  /** Menekan air di titik `x`, `y` (0 sampai 1), selebar `radius` kotak. */
  drop(x: number, y: number, radius: number, strength: number): void;
  step(): void;
}

/** Sisa tinggi riak setelah tiap langkah. Makin kecil, makin cepat reda. */
const DAMPING = 0.972;
const FLAT = 5e-4;

/**
 * Permukaan air dalam kotak-kotak: tiap kotak ditarik ke tinggi rata-rata empat tetangganya.
 * `damping`: sisa tinggi riaknya setelah tiap langkah. Makin dekat ke 1, makin lama redanya.
 */
export function createRipples(columns: number, rows: number, damping = DAMPING): Ripples {
  let current = new Float32Array(columns * rows);
  let previous = new Float32Array(columns * rows);
  let calm = true;

  return {
    columns,
    rows,
    get heights() {
      return current;
    },
    get calm() {
      return calm;
    },

    drop(x, y, radius, strength) {
      const [centerX, centerY] = [x * (columns - 1), y * (rows - 1)];
      // Kotak paling tepi selalu datar, jadi riaknya memantul di sana.
      const [left, right] = [Math.max(1, Math.ceil(centerX - radius)), Math.min(columns - 2, centerX + radius)];
      const [top, bottom] = [Math.max(1, Math.ceil(centerY - radius)), Math.min(rows - 2, centerY + radius)];
      for (let row = top; row <= bottom; row++) {
        for (let column = left; column <= right; column++) {
          const distance = Math.hypot(column - centerX, row - centerY) / radius;
          if (distance >= 1) continue;
          current[row * columns + column]! -= (strength * (1 + Math.cos(Math.PI * distance))) / 2;
          calm = false;
        }
      }
    },

    step() {
      if (calm) return;
      let highest = 0;
      for (let row = 1; row < rows - 1; row++) {
        for (let i = row * columns + 1; i < (row + 1) * columns - 1; i++) {
          const around = current[i - 1]! + current[i + 1]! + current[i - columns]! + current[i + columns]!;
          const next = (around / 2 - previous[i]!) * damping;
          previous[i] = next;
          highest = Math.max(highest, Math.abs(next), Math.abs(current[i]!));
        }
      }
      [current, previous] = [previous, current];
      if (highest < FLAT) {
        current.fill(0);
        previous.fill(0);
        calm = true;
      }
    },
  };
}
