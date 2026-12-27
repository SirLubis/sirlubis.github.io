/** Hari sejak 1 Januari 1900, lalu lintang, bujur, dan magnitudo dikali sepuluh, lalu kedalaman dalam km (-1: tidak diketahui). Dibuat scripts/gempa.mjs. */
export type Quake = [day: number, lat: number, lon: number, magnitude: number, depth: number];

export const dateOf = (day: number): Date => new Date(Date.UTC(1900, 0, 1 + day));
export const FIRST_DAY = 0;
export const LAST_DAY = Math.floor((Date.UTC(2026, 11, 1) - Date.UTC(1900, 0, 1)) / 86_400_000);

/** Pembagian yang umum: dangkal sampai 70 km, sedang sampai 300 km, sisanya dalam. */
export const depthKind = (depth: number): 0 | 1 | 2 => (depth > 300 ? 2 : depth > 70 ? 1 : 0);

/** Jari-jari titiknya. Tiap satu magnitudo berarti sekitar 32 kali energinya, jadi yang besar jauh lebih besar. */
export const dotSize = (magnitude: number): number => 1.5 + Math.max(0, magnitude - 7) ** 1.7 * 2.1;

/** Yang diumumkan selama diputar. */
export const GREAT = 85;
/** Negara di dekat gempa terbesar, menurut nama gempanya di USGS. Yang di wilayah sengketa sengaja tidak disebut. */
export const COUNTRIES: Record<string, string> = {
  '1906-01-31': 'EC', '1922-11-11': 'CL', '1938-02-01': 'ID', '1946-04-01': 'US', '1952-11-04': 'RU', '1957-03-09': 'US', '1960-05-22': 'CL', '1964-03-28': 'US',
  '1965-02-04': 'US', '2004-12-26': 'ID', '2005-03-28': 'ID', '2010-02-27': 'CL', '2011-03-11': 'JP', '2012-04-11': 'ID', '2025-07-29': 'RU',
};

/** Banyaknya gempa sampai hari itu. Datanya sudah urut waktu. */
export function until(quakes: readonly Quake[], day: number): number {
  let [low, high] = [0, quakes.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (quakes[middle]![0] <= day) low = middle + 1;
    else high = middle;
  }
  return low;
}
