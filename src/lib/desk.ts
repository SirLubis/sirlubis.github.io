import type { Point } from './homography';

export interface Key {
  char: string;
  /** Tengah tutsnya di foto. */
  x: number;
  y: number;
  /** Lebarnya. */
  wide: number;
}

/** Tengah tuts pertama, sebuah tuts di tengah, dan tuts terakhir tiap baris. Dibaca dari foto yang diperbesar. */
const ROWS: readonly [chars: string, first: Point, middle: number, at: Point, last: Point][] = [
  ['1234567890-=', [2312, 1602], 6, [2595, 1545.5], [2817.5, 1509]],
  ['qwertyuiop[]', [2354, 1625], 6, [2635, 1569], [2859, 1530]],
  ["asdfghjkl;'", [2379.5, 1648.5], 5, [2612, 1600.5], [2838, 1560]],
  ['zxcvbnm,./', [2422, 1671.5], 5, [2660, 1623], [2844.5, 1588.5]],
];
const KEY_WIDE = 37;
const SPACE: Key = { char: ' ', x: 2671, y: 1664, wide: 330 };

/** Kurva lewat tiga titik, karena jarak tutsnya mengecil ke kanan. */
function along(i: number, count: number, middle: number, a: number, b: number, c: number): number {
  const last = count - 1;
  return (
    (a * (i - middle) * (i - last)) / (middle * last) +
    (b * i * (i - last)) / (middle * (middle - last)) +
    (c * i * (i - middle)) / (last * (last - middle))
  );
}

export const KEYS: readonly Key[] = [
  ...ROWS.flatMap(([chars, first, middle, at, last]) =>
    [...chars].map((char, i) => ({
      char,
      x: along(i, chars.length, middle, first[0], at[0], last[0]),
      y: along(i, chars.length, middle, first[1], at[1], last[1]),
      wide: KEY_WIDE,
    })),
  ),
  SPACE,
];

/** Kemiringan baris tutsnya. */
const TILT = -0.2;

/** Tuts yang ditekan di titik foto itu. */
export function keyAt([x, y]: Point): Key | null {
  let [best, near] = [null as Key | null, 34];
  for (const key of KEYS) {
    const across = Math.max(0, Math.abs(x - key.x) - (key.wide - KEY_WIDE) / 2);
    const off = Math.hypot(across, y - (key.y + (x - key.x) * TILT));
    if (off < near) [best, near] = [key, off];
  }
  return best;
}

/** Yang muat di satu baris monitornya. */
const LINE = 22;

/** Tulisan di monitornya setelah satu tuts ditekan. */
export function typed(text: string, key: string): string {
  if (key === 'Backspace') return text.slice(0, -1);
  return (text + key).trimStart().slice(-LINE);
}

export const DEGAUSS_MS = 1300;

/** Gambar monitor selama kumparan penghilang magnetnya bekerja: bergoyang, melebar, dan warnanya tercerai. */
export function sway(ms: number): { move: [x: number, y: number]; stretch: number; color: number } {
  if (ms >= DEGAUSS_MS) return { move: [0, 0], stretch: 1, color: 0 };
  const left = 1 - ms / DEGAUSS_MS;
  const strong = left ** 2.4;
  return {
    move: [Math.sin(ms * 0.115) * 26 * strong, Math.sin(ms * 0.163 + 1) * 11 * strong],
    stretch: 1 + Math.sin(ms * 0.09) * 0.035 * strong,
    color: left ** 1.4,
  };
}

/** Nama yang diketik huruf kecil semua diberi huruf depan besar. Yang sudah punya huruf besar dibiarkan. */
export function asName(text: string): string {
  const name = text.trim();
  if (name !== name.toLowerCase()) return name;
  return name.replace(/(^|\s)(\S)/gu, (_, space: string, letter: string) => space + letter.toUpperCase());
}
