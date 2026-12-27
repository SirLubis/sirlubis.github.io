/** Satu baris di layar teks saat komputer menyala. */
export interface PostLine {
  /** Milidetik sejak tombol Power ditekan. */
  at: number;
  row: number;
  text: string;
  color?: string;
  /** Diikuti titik-titik dan "OK". */
  ok?: boolean;
  /** Didahului angka yang dihitung naik. */
  counts?: boolean;
}

/** Saat layar teks berganti menjadi lambang website. */
export const POST_END = 1380;

interface PostInfo {
  title: string;
  name: string;
  /** Paling banyak tiga judul karya. */
  works: readonly string[];
  locales: readonly string[];
  loading: string;
}

/** Yang diperiksa komputernya adalah isi website ini sendiri. */
export function postLines({ title, name, works, locales, loading }: PostInfo): PostLine[] {
  return [
    { at: 470, row: 0, text: `${title} BIOS` },
    { at: 500, row: 1, text: name, color: '#8fdcff' },
    { at: 540, row: 3, text: 'KB', counts: true },
    ...works.map((text, i) => ({ at: 800 + i * 95, row: 5 + i, text, ok: true })),
    { at: 1100, row: 9, text: locales.join(' ').toUpperCase(), ok: true },
    { at: 1200, row: 12, text: loading },
  ];
}

/** Pemeriksaan yang sama, ditambah nama yang diketik pengunjung. */
export function withVisitor(lines: readonly PostLine[], name: string): PostLine[] {
  const last = lines.at(-1)!;
  return [...lines.slice(0, -1), { at: last.at - 40, row: last.row - 2, text: name, color: '#ffd98a', ok: true }, last];
}

/** Memotong teks yang lebih lebar dari `limit`, lalu mengakhirinya dengan "…". */
export function clip(text: string, limit: number, width: (text: string) => number): string {
  if (width(text) <= limit) return text;
  const letters = [...text];
  let short: string;
  do {
    letters.pop();
    // Tanda baca gabungan dan spasi tidak boleh tertinggal tanpa huruf berikutnya.
    short = `${letters.join('').replace(/[\p{M}\u200d\s]+$/u, '')}…`;
  } while (letters.length && width(short) > limit);
  return short;
}
