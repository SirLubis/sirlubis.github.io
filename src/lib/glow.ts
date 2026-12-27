import type { Ripples } from './ripples';

export interface Glow {
  /** Terangnya tiap kotak air, 0 sampai 1, baris demi baris. */
  readonly light: Float32Array;
  /** Tidak ada yang menyala, jadi belum perlu dihitung lagi. */
  readonly dark: boolean;
  step(): void;
}

/** Sisa cahayanya setelah tiap langkah. */
const FADE = 0.976;
/** Gerakan air sekecil ini belum menyalakan apa-apa. */
const LEAST = 0.042;
const GAIN = 2.6;
const DARK = 4e-3;

/** Plankton yang menyala di tempat airnya terusik, lalu padam perlahan. Dihitung setelah airnya melangkah. */
export function createGlow(water: Ripples): Glow {
  const light = new Float32Array(water.columns * water.rows);
  const before = new Float32Array(light.length);
  let dark = true;

  return {
    light,
    get dark() {
      return dark;
    },
    step() {
      if (dark && water.calm) return;
      const { heights } = water;
      let brightest = 0;
      for (let i = 0; i < light.length; i++) {
        const moved = Math.abs(heights[i]! - before[i]!) - LEAST;
        before[i] = heights[i]!;
        let next = light[i]! * FADE;
        if (moved > 0) next = Math.min(1, next + moved * GAIN * (1 - next));
        light[i] = next;
        if (next > brightest) brightest = next;
      }
      dark = brightest < DARK;
      if (dark) light.fill(0);
    },
  };
}
