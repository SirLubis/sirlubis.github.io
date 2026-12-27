/** Ketukan di src/sounds/ketikan.wav: dulu yang turun, lalu yang naik. Lamanya sama dengan di scripts/ketikan.mjs. */
export const DOWNS = 8;
export const UPS = 4;
const DOWN_S = 0.14;
const UP_S = 0.08;

/** Tuts panjang, yang bunyinya lebih berat. */
export const LONG: readonly string[] = [' ', 'Enter', 'Backspace', 'Shift', 'Tab'];

export interface Cut {
  /** Detik di rekamannya. */
  from: number;
  length: number;
  rate: number;
}

/** Potongan untuk satu tuts. `chance` 0 sampai 1 membuat dua ketukan tidak pernah persis sama. */
export function cut(key: string, way: 'down' | 'up', chance: number): Cut {
  const code = [...key.toLowerCase()].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0);
  const rate = (LONG.includes(key) ? 0.76 : 1) * (0.97 + chance * 0.06);
  if (way === 'down') return { from: (code % DOWNS) * DOWN_S, length: DOWN_S, rate };
  return { from: DOWNS * DOWN_S + (code % UPS) * UP_S, length: UP_S, rate };
}
