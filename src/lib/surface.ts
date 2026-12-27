/** Banyaknya titik di garis airnya. */
export const POINTS = 192;

export interface Surface {
  /** Naik turunnya tiap titik, positif ke atas, dalam satuan tinggi air akuariumnya. */
  readonly heights: Float32Array;
  at(x: number): number;
  /** Mendorong airnya naik (positif) atau turun di sekitar `x`. */
  push(x: number, much: number, reach: number): void;
  resize(width: number): void;
  step(seconds: number): void;
}

const SPEED = 0.55;
const SLICE = 1 / 240;
const MOST = 0.12;

/** Permukaan air dilihat dari samping: tiap titik ditarik tetangganya, jadi dorongannya merambat sebagai gelombang. */
export function createSurface(wide: number): Surface {
  let width = wide;
  let left = 0;
  const heights = new Float32Array(POINTS);
  const speeds = new Float32Array(POINTS);

  function slice(): void {
    // Di air yang sangat sempit gelombangnya melambat, supaya hitungannya tidak meledak.
    const pull = Math.min(0.8, ((SPEED * SLICE * (POINTS - 1)) / width) ** 2) / SLICE;
    const calm = Math.exp(-1.1 * SLICE);
    for (let i = 0; i < POINTS; i++) {
      const [a, b] = [heights[Math.max(0, i - 1)]!, heights[Math.min(POINTS - 1, i + 1)]!];
      speeds[i] = (speeds[i]! + (a + b - 2 * heights[i]!) * pull - heights[i]! * 6 * SLICE) * calm;
    }
    for (let i = 0; i < POINTS; i++) heights[i] = Math.max(-MOST, Math.min(MOST, heights[i]! + speeds[i]! * SLICE));
  }

  return {
    heights,
    at(x) {
      const place = Math.max(0, Math.min(1, x / width)) * (POINTS - 1);
      const i = Math.min(POINTS - 2, Math.floor(place));
      return heights[i]! + (heights[i + 1]! - heights[i]!) * (place - i);
    },
    push(x, much, reach) {
      for (let i = 0; i < POINTS; i++) {
        const away = ((i / (POINTS - 1)) * width - x) / reach;
        if (Math.abs(away) < 3) heights[i] = Math.max(-MOST, Math.min(MOST, heights[i]! + much * Math.exp(-away * away)));
      }
    },
    resize(next) {
      width = next;
    },
    step(seconds) {
      left = Math.min(left + seconds, 0.1);
      for (; left >= SLICE; left -= SLICE) slice();
    },
  };
}
