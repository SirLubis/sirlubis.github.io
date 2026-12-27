/** Jenis karya di Galeri, sesuai urutan tampilnya. */
export const CATEGORIES = ['website', 'game', 'peta', 'foto-udara', 'lapangan', 'poster', 'desain'] as const;

export type Category = (typeof CATEGORIES)[number];

/** Isi Galeri per jenis. Jenis yang kosong tidak ikut. */
export function byCategory<T extends { category: Category }>(items: readonly T[]): { category: Category; items: T[] }[] {
  return CATEGORIES.map((category) => ({
    category,
    items: items.filter((item) => item.category === category),
  })).filter(({ items }) => items.length > 0);
}
