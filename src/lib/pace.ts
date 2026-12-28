/** Milidetik pertama tidak dihitung: gambar dan programnya masih dimuat. */
const WARM = 2000;
/** Rata-rata di atas ini terasa tersendat, dan di bawah ini lancar. */
const [SLOW, SMOOTH] = [26, 20];
const [LEAST, STEP] = [0.66, 0.88];

/**
 * Ketajaman gambar yang masih mulus di perangkat itu, dari 0,66 sampai 1. Dipanggil tiap gambar dengan lamanya gambar sebelumnya.
 * Yang keberatan turun setahap demi setahap. Kalau lancar lagi dicoba naik, dan tahap yang ternyata tidak kuat tidak dicoba lagi.
 */
export function createPace(): (gap: number) => number {
  let [sharp, most, average, warm, smooth] = [1, 1, 16, 0, 0];
  let raised = false;
  return (gap) => {
    // Jeda panjang berarti jendelanya tadi tersembunyi.
    if (gap <= 0 || gap > 250) return sharp;
    warm += gap;
    if (warm < WARM) return sharp;
    average += (gap - average) * 0.06;
    smooth = average < SMOOTH ? smooth + gap : 0;
    if (average > SLOW && sharp > LEAST) {
      const lower = Math.max(LEAST, sharp * STEP);
      if (raised) most = lower;
      [sharp, average, raised] = [lower, 18, false];
    } else if (smooth > 2500 && sharp < most) {
      [sharp, smooth, raised] = [Math.min(most, sharp / STEP), 0, true];
      if (sharp > 0.99) sharp = 1;
    } else if (smooth > 5000) raised = false;
    return sharp;
  };
}
