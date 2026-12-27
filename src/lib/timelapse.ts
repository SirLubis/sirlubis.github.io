/** Jam desktop yang jarumnya diputar pengunjung, dan langit yang mengikutinya. */

export const HOUR_MS = 3_600_000;
const HOME_MS = 1500;

/** Terangnya foto senja dan malam di atas foto siang: 0 tidak tampak, 1 penuh. */
export interface Sky {
  dusk: number;
  night: number;
}

/** Naik halus dari 0 ke 1 selama `from` sampai `to`. */
function rise(hour: number, from: number, to: number): number {
  const t = Math.max(0, Math.min(1, (hour - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** `hour`: 0 sampai 24, boleh pecahan. Waktunya sama dengan di daylight.ts. */
export function skyAt(hour: number): Sky {
  const evening = hour >= 12;
  return {
    // Selagi malam senjanya tetap ada di balik foto malam, jadi tidak ada siang yang tembus di antaranya.
    dusk: evening ? rise(hour, 15.6, 17.5) : 1 - rise(hour, 6, 7.4),
    night: evening ? rise(hour, 17.8, 19.4) : 1 - rise(hour, 4.5, 5.9),
  };
}

/** Selisih dua sudut dalam derajat, lewat jalan terdekat: -180 sampai 180. */
export function turned(from: number, to: number): number {
  return ((((to - from + 180) % 360) + 360) % 360) - 180;
}

/** Sisa selisih jamnya, `ms` milidetik setelah mulai pulang ke jam sebenarnya. */
export function homeward(ms: number, away: number): number {
  return away * (1 - rise(ms, 0, HOME_MS)) || 0;
}
