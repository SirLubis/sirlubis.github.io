import type { LocalizedText } from './i18n';

/** Game Tebak Letak: menunjuk letak sebuah tempat di peta satelit yang tidak ada tulisannya. */

export interface Place {
  name: LocalizedText;
  lat: number;
  lon: number;
}

export interface Bounds {
  west: number;
  east: number;
  north: number;
  south: number;
}

/** Letak di peta: 0 kiri atau atas, 1 kanan atau bawah. */
export interface Spot {
  x: number;
  y: number;
}

/** Batas gambar `tebak.webp`, dalam derajat. Sama dengan di scripts/foto.mjs. */
export const MAP: Bounds = { west: 94, east: 140, north: 9, south: -14 };
/** Batas gambar `dunia.webp`. */
export const WORLD: Bounds = { west: -180, east: 180, north: 90, south: -90 };
export const ROUNDS = 5;
/** Nilai tertinggi satu kota. */
export const FULL = 1000;
/** Kotanya sendiri lebarnya puluhan kilometer, jadi sedekat ini sudah tepat. */
export const CLOSE_KM = 40;

/** Aturan nilai: sampai `close` km masih penuh, lalu separuhnya hilang tiap `half` km. */
export interface Rule {
  close: number;
  half: number;
}
export const NEAR_RULE: Rule = { close: CLOSE_KM, half: 280 };
/** Di peta dunia satu piksel saja sudah 40 km. */
export const FAR_RULE: Rule = { close: 180, half: 1600 };
/** Untuk negara dihitung dari perbatasannya, jadi di dalamnya selalu nol. */
export const NATION_RULE: Rule = { close: 100, half: 1200 };

export const toSpot = ({ lat, lon }: { lat: number; lon: number }, map = MAP): Spot => ({
  x: (lon - map.west) / (map.east - map.west),
  y: (map.north - lat) / (map.north - map.south),
});

export const fromSpot = ({ x, y }: Spot, map = MAP): { lat: number; lon: number } => ({
  lat: map.north - y * (map.north - map.south),
  lon: map.west + x * (map.east - map.west),
});

/** Jarak di permukaan bumi, dalam kilometer. */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const half = (from: number, to: number) => Math.sin(((to - from) * rad) / 2) ** 2;
  const h = half(a.lat, b.lat) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * half(a.lon, b.lon);
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Tepat di tempatnya nilainya penuh, lalu separuhnya hilang tiap sekian kilometer. */
export function points(km: number, { close, half } = NEAR_RULE): number {
  return Math.round(FULL * 0.5 ** (Math.max(0, km - close) / half));
}

/** Bonus menjawab cepat: penuh sampai 2 detik, lalu habis di detik ke-14. Sesudahnya tetap boleh menjawab. */
export const QUICK = 200;
const QUICK_MS = 14_000;
export const quick = (ms: number): number => Math.round((QUICK * Math.min(1, Math.max(0, (QUICK_MS - ms) / 12_000))) / 10) * 10;
/** Detik yang tersisa sebelum bonusnya habis. */
export const secondsLeft = (ms: number): number => Math.max(0, Math.ceil((QUICK_MS - ms) / 1000));

/** Dari nilai ini tebakannya dihitung bagus. */
export const GOOD = 600;
/** Bonus tebakan bagus yang beruntun, mulai dari yang kedua. */
export const streak = (count: number): number => Math.min(300, Math.max(0, count - 1) * 100);

export type Medal = 'emas' | 'perak' | 'perunggu';
export const MEDALS: [Medal, number][] = [['emas', 4500], ['perak', 3250], ['perunggu', 1750]];
export const medal = (score: number): Medal | null => MEDALS.find(([, least]) => score >= least)?.[0] ?? null;

/** Lingkaran petunjuk: tempatnya pasti di dalamnya, tetapi jarang tepat di tengah. `radius` = bagian dari lebar peta. */
export function clue(there: Spot, radius: number, random: () => number): Spot {
  const [angle, away] = [random() * Math.PI * 2, Math.sqrt(random()) * radius * 0.8];
  // Petanya dua kali lebih lebar daripada tingginya.
  return { x: there.x + Math.cos(angle) * away, y: there.y + Math.sin(angle) * away * 2 };
}

/** Kota yang berbeda-beda untuk satu permainan. */
export function draw<T>(places: readonly T[], count: number, random: () => number): T[] {
  const left = [...places];
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0]!);
}

/** Jarak titik kotanya dari tepi layar, supaya bulatannya tidak terpotong. */
const DOT = 12;

/**
 * Di HP petanya lebih lebar dari layarnya: `left` = guliran yang memperlihatkan tebakan dan kotanya. Kalau
 * keduanya tidak muat, kota dan namanya yang diutamakan. `flip` = namanya ditulis di kiri titiknya.
 */
export function reveal(guess: number, city: number, wide: number, view: number, label: number): { left: number; flip: boolean } {
  const at = city * wide;
  const flip = at > label && (at + label > wide || (wide > view && city > guess));
  const middle = ((guess + city) / 2) * wide - view / 2;
  const shown = Math.max(at + (flip ? DOT : label) - view, Math.min(at - (flip ? label : DOT), middle));
  return { left: Math.max(0, Math.min(wide - view, shown)), flip };
}
