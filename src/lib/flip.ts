/** Tumpukan jendela karya di kepala versi ringkas. Urutannya dari yang paling depan. */

/** Jendela `picked` maju ke depan. Yang tadinya di depannya pindah ke belakang, urutannya tetap. */
export function bringToFront<T>(order: readonly T[], picked: T): T[] {
  const at = order.indexOf(picked);
  return at < 1 ? [...order] : [...order.slice(at), ...order.slice(0, at)];
}

/**
 * Tempat kartu ke-`i` di barisan 3D kalau yang di depan adalah `at`: 0 paling depan, makin besar makin ke belakang.
 * Antara -1 dan 0: sedang terbang melewati pengunjung, sebelum muncul lagi di belakang.
 */
export function slot(i: number, at: number, count: number): number {
  const depth = (((i - at) % count) + count) % count;
  return depth > count - 1 ? depth - count : depth;
}
