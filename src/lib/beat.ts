/** Papan beat di Pemutar Musik: tiap baris satu bunyi, tiap kolom satu ketukan. Urutannya dari atas ke bawah papannya. */
export const ROWS = ['bell4', 'bell3', 'bell2', 'bell1', 'bass', 'hat', 'snare', 'kick'] as const;
export type Row = (typeof ROWS)[number];
export const STEPS = 16;
export const SLOWEST = 70;
export const FASTEST = 180;

export type Board = readonly boolean[];

export const blank = (): Board => Array<boolean>(ROWS.length * STEPS).fill(false);
export const toggle = (board: Board, row: number, step: number): Board => board.map((on, i) => (i === row * STEPS + step ? !on : on));

/** Baris yang berbunyi di ketukan itu. */
export function notesOf(board: Board, step: number): number[] {
  return ROWS.flatMap((_, row) => (board[row * STEPS + step] ? [row] : []));
}

/** Detik per kotak. Empat kotak satu ketukan. */
export const stepLength = (tempo: number): number => 60 / tempo / 4;

const read = (rows: string): Board => [...rows.replace(/\s/g, '')].map((mark) => mark === 'x');

/** Contoh yang disusun sendiri untuk website ini. */
export const BEATS = [
  {
    name: 'House',
    tempo: 124,
    board: read(`
      ..x..... ..x.....
      x.....x. ....x...
      ...x.... x.....x.
      x..x..x. ......x.
      ..x...x. ..x..xx.
      ..x...x. ..x...x.
      ....x... ....x...
      x...x... x...x...`),
  },
  {
    name: 'Breakbeat',
    tempo: 136,
    board: read(`
      ........ x..x....
      ...x..x. ......x.
      x..x.... ...x....
      x....... x.......
      x..x.... ..x..x..
      x.x.x.x. x.x.x.xx
      ....x..x .x..x..x
      x.x..... ..xx....`),
  },
  {
    name: 'Drum and bass',
    tempo: 172,
    board: read(`
      ......x. ........
      ..x..... ..x...x.
      x....... x.......
      ....x... .....x..
      x.....x. ..x.....
      x.x.x.x. x.x.x.x.
      ....x... ....x...
      x....... ..x.....`),
  },
] as const satisfies readonly { name: string; tempo: number; board: Board }[];

/** Tempo, lalu isi papannya empat kotak per huruf heksadesimal. */
export function pack(board: Board, tempo: number): string {
  let marks = '';
  for (let i = 0; i < board.length; i += 4) marks += parseInt(board.slice(i, i + 4).map(Number).join(''), 2).toString(16);
  return `${tempo}:${marks}`;
}

export function unpack(saved: string | null): { board: Board; tempo: number } | null {
  const [, speed, marks] = saved?.match(/^(\d{2,3}):([0-9a-f]{32})$/) ?? [];
  const tempo = Number(speed);
  if (!marks || tempo < SLOWEST || tempo > FASTEST) return null;
  return { tempo, board: [...marks].flatMap((mark) => [...parseInt(mark, 16).toString(2).padStart(4, '0')].map((bit) => bit === '1')) };
}

/**
 * Pencari ketukan: hasilnya kerasnya pukulan 0 sampai 1 tepat saat basnya melonjak di atas rata-ratanya, selain itu 0.
 * Dipanggil tiap gambar dengan kerasnya nada rendah dan waktunya dalam milidetik.
 */
export function createPulse(): (loud: number, now: number) => number {
  let [usual, before, last] = [0, 0, -Infinity];
  return (loud, now) => {
    const rise = loud - before;
    const hit = loud > usual * 1.12 + 0.05 && rise > 0.045 && now - last > 190;
    usual += (loud - usual) * 0.045;
    before = loud;
    if (!hit) return 0;
    last = now;
    return Math.min(1, 0.45 + rise * 1.6);
  };
}
