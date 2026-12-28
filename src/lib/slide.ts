/** Puzzle geser tiga kali tiga. `board[kotak]` adalah keping di kotak itu; keping terakhir adalah kotak kosongnya. */
export const SIDE = 3;
const CELLS = SIDE * SIDE;
export const BLANK = CELLS - 1;
export type Board = readonly number[];

export const SOLVED: Board = Array.from({ length: CELLS }, (_, i) => i);
export const isSolved = (board: Board) => board.every((tile, cell) => tile === cell);

const spot = (cell: number) => [cell % SIDE, Math.floor(cell / SIDE)] as const;

/** Mendorong keping di `cell`, beserta yang di antaranya, ke kotak kosong. `null` kalau tidak sebaris dengannya. */
export function push(board: Board, cell: number): Board | null {
  const gap = board.indexOf(BLANK);
  const [[x, y], [gx, gy]] = [spot(cell), spot(gap)];
  if (cell === gap || (x !== gx && y !== gy)) return null;
  const step = y === gy ? Math.sign(x - gx) : Math.sign(y - gy) * SIDE;
  const next = [...board];
  for (let at = gap; at !== cell; at += step) next[at] = next[at + step]!;
  next[cell] = BLANK;
  return next;
}

/** Kotak yang kepingnya bergerak ke arah itu kalau tombol panahnya ditekan. */
export function toward(board: Board, dx: number, dy: number): number | null {
  const [x, y] = spot(board.indexOf(BLANK));
  const [fx, fy] = [x - dx, y - dy];
  return fx < 0 || fy < 0 || fx >= SIDE || fy >= SIDE ? null : fy * SIDE + fx;
}

/** Diacak dengan langkah yang sah, jadi selalu bisa diselesaikan. */
export function shuffle(random: () => number, steps = 60): Board {
  let board = SOLVED;
  let last = -1;
  for (let i = 0; i < steps || isSolved(board); i++) {
    const gap = board.indexOf(BLANK);
    const choices = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => toward(board, x!, y!)).filter((cell) => cell !== null && cell !== last) as number[];
    board = push(board, choices[Math.floor(random() * choices.length)]!)!;
    last = gap;
  }
  return board;
}
