/** Fase Bulan, dihitung dari letak Bulan dan Matahari (Meeus, Astronomical Algorithms, bab 48). Meleset paling banyak sekitar satu jam. */

const DAY = 86_400_000;
const turn = (degrees: number) => ((degrees % 360) + 360) % 360;

/** Sejauh mana Bulan sudah beredar sejak bulan baru: 0 bulan baru, 0,25 perempat pertama, 0,5 purnama. */
export function moonAge(date: Date): number {
  const T = (date.getTime() / DAY + 2440587.5 - 2451545) / 36525;
  const rad = Math.PI / 180;
  const D = turn(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T);
  const sun = turn(357.5291092 + 35999.0502909 * T) * rad;
  const moon = turn(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T) * rad;
  const d = D * rad;
  const more =
    6.289 * Math.sin(moon) - 2.1 * Math.sin(sun) + 1.274 * Math.sin(2 * d - moon) + 0.658 * Math.sin(2 * d) + 0.214 * Math.sin(2 * moon) + 0.11 * Math.sin(d);
  return turn(D + more) / 360;
}

/** Bagian muka Bulan yang terang, 0 sampai 1. */
export const moonLit = (age: number) => (1 - Math.cos(age * 2 * Math.PI)) / 2;

/** Saat berikutnya Bulan sampai di `age`, sesudah `from`. */
export function nextAge(from: Date, age: number): Date {
  const left = (time: number) => (((age - moonAge(new Date(time))) % 1) + 1) % 1;
  let low = from.getTime();
  // Maju selama masih mendekat. Begitu terlewati, sisanya melompat kembali ke hampir satu putaran.
  while (left(low + DAY / 4) < left(low)) low += DAY / 4;
  let high = low + DAY / 4;
  while (high - low > 60_000) {
    const middle = (low + high) / 2;
    if (left(middle) < left(low)) low = middle;
    else high = middle;
  }
  return new Date(high);
}

/**
 * Nama fasenya, 0 sampai 7, pada hari itu di jam perangkatnya: 0 bulan baru, 2 dan 6 perempat, 4 purnama. Keempatnya
 * hanya pada hari kejadiannya, dan yang ganjil di antaranya.
 */
export function phaseOn(date: Date): number {
  const [year, month, day] = [date.getFullYear(), date.getMonth(), date.getDate()];
  const [start, end] = [moonAge(new Date(year, month, day)), moonAge(new Date(year, month, day + 1))];
  const [from, to] = [Math.floor(start * 4), Math.floor(end * 4)];
  return from === to ? from * 2 + 1 : to * 2;
}
