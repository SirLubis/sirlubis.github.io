/** Sudut jarum jam dalam derajat, dihitung dari angka 12. */
export function handAngles(now: Date) {
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();
  return {
    hour: (now.getHours() % 12) * 30 + minutes * 0.5,
    minute: minutes * 6 + seconds * 0.1,
    second: seconds * 6,
  };
}

/** Lama jarum jam dinding berputar saat jamnya diklik. */
export const SPIN_MS = 2600;

/** Jam yang sudah dilewati `ms` milidetik setelah jamnya diklik: dari 0 sampai 12, supaya siang jadi malam. */
export function spun(ms: number): number {
  const t = Math.min(1, ms / SPIN_MS);
  return 12 * t * t * (3 - 2 * t);
}
