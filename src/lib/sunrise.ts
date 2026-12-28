/** Garis cakrawala di foto HP, dalam bagian tingginya. Di CSS fotonya dipasang di letak yang sama. */
export const HORIZON = 0.665;
/** Sejauh ini mataharinya harus naik supaya HP-nya terbuka saat dilepas. */
const OPENS_AT = 0.38;
/** Satu pagi penuh sepanjang ini, dalam bagian tinggi layar. */
const REACH = 0.5;
/** Sentakan, dalam pagi per detik, dan perjalanan paling pendek supaya tidak terpicu sentuhan biasa. */
const FLICK = 1.1;
const FLICK_FROM = 0.08;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ramp = (value: number, from: number, to: number) => {
  const part = clamp((value - from) / (to - from));
  return part * part * (3 - 2 * part);
};

/**
 * Pemandangan layar kunci setelah mataharinya digeser sejauh `progress`. Semuanya 0 sampai 1: foto senja, foto siang,
 * letak dan terang mataharinya dalam bagian layar, seberapa dekat pemandangannya, dan tulisan di depannya.
 */
export function morningAt(progress: number) {
  const p = clamp(progress);
  return {
    dusk: ramp(p, 0.02, 0.5),
    day: ramp(p, 0.42, 0.95),
    sun: { x: 0.37 + 0.5 * p * p, y: HORIZON - 0.5 * p, light: 0.35 + 0.65 * ramp(p, 0, 0.12) },
    near: ramp(p, 0.1, 1),
    words: 1 - ramp(p, 0.08, 0.55),
  };
}

/** Letaknya setelah jarinya naik `up` piksel dari `start`. */
export const dragged = (start: number, up: number, height: number) => clamp(start + up / (height * REACH));

/** Terbuka atau kembali malam saat dilepas. `speed`: pagi per detik, ke atas positif. */
export function opens(progress: number, speed: number): boolean {
  if (Math.abs(speed) > FLICK && progress > FLICK_FROM) return speed > 0;
  return progress > OPENS_AT;
}

/** Lama meluncur sendiri ke tujuannya, dalam milidetik. */
export const glideMs = (from: number, to: number) => 260 + 620 * Math.abs(to - from);

/** Letaknya setelah `share` bagian waktunya: cepat di awal, pelan di akhir. */
export const glideAt = (from: number, to: number, share: number) => (share >= 1 ? to : from + (to - from) * (1 - (1 - clamp(share)) ** 3));
