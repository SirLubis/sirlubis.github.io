/** Kisi ikon desktop: letak awal, letak yang dipindah pengunjung, dan ikon yang menyingkir. */

export interface Cell {
  column: number;
  row: number;
}

export interface Grid {
  columns: number;
  rows: number;
}

interface Size {
  width: number;
  height: number;
}

export type Layout = Record<string, Cell>;
/** Letak yang disimpan: kolom dan baris dari tepi terdekat. Yang negatif dihitung dari kanan atau bawah. */
export type Anchor = [column: number, row: number];
export type Arrow = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

/** Kisi yang memenuhi ruangnya rata. Tiap kotaknya paling sedikit seukuran `cell`. */
export function gridFor(room: Size, cell: Size): Grid & Size {
  const columns = Math.max(1, Math.floor(room.width / cell.width));
  const rows = Math.max(1, Math.floor(room.height / cell.height));
  return { columns, rows, width: room.width / columns, height: room.height / rows };
}

const same = (a: Cell, b: Cell) => a.column === b.column && a.row === b.row;
const clamp = (value: number, most: number) => Math.max(0, Math.min(value, most));

/** Kotak kosong yang paling dekat dengan `wanted`. Kalau semuanya terisi, `wanted` sendiri. */
function nearestFree(wanted: Cell, taken: Cell[], { columns, rows }: Grid): Cell {
  let best = wanted;
  let shortest = Infinity;
  for (let column = 0; column < columns; column++) {
    for (let row = 0; row < rows; row++) {
      const far = Math.hypot(column - wanted.column, row - wanted.row);
      if (far >= shortest || taken.some((cell) => same(cell, { column, row }))) continue;
      best = { column, row };
      shortest = far;
    }
  }
  return best;
}

/** Susunan awal: tiap kelompok di kolomnya sendiri, dan `corner` di pojok kanan bawah. Di layar pendek menyambung. */
export function flow(groups: string[][], grid: Grid, corner?: string): Layout {
  const { columns, rows } = grid;
  const layout: Layout = {};
  if (corner) layout[corner] = { column: columns - 1, row: rows - 1 };
  const split = groups.every((group) => group.length <= rows);
  const place = (id: string, column: number, row: number) => {
    const cell = { column: clamp(column, columns - 1), row };
    const taken = Object.values(layout);
    layout[id] = taken.some((other) => same(other, cell)) ? nearestFree(cell, taken, grid) : cell;
  };
  if (split) groups.forEach((group, column) => group.forEach((id, row) => place(id, column, row)));
  else groups.flat().forEach((id, i) => place(id, Math.floor(i / rows), i % rows));
  return layout;
}

export function anchor({ column, row }: Cell, { columns, rows }: Grid): Anchor {
  return [column < columns / 2 ? column : column - columns, row < rows / 2 ? row : row - rows];
}

export function resolve([column, row]: Anchor, { columns, rows }: Grid): Cell {
  return {
    column: clamp(column < 0 ? columns + column : column, columns - 1),
    row: clamp(row < 0 ? rows + row : row, rows - 1),
  };
}

/** Letak semua ikon: yang pernah dipindah di tempatnya, yang lain di susunan awal, tanpa ada yang bertumpuk. */
export function arrange(start: Layout, moved: Record<string, Anchor>, grid: Grid): Layout {
  const layout: Layout = {};
  const free = (cell: Cell) => !Object.values(layout).some((other) => same(other, cell));
  const crowded: [string, Cell][] = [];
  const ids = Object.keys(start);
  for (const id of [...ids.filter((id) => moved[id]), ...ids.filter((id) => !moved[id])]) {
    const cell = moved[id] ? resolve(moved[id], grid) : start[id]!;
    if (free(cell)) layout[id] = cell;
    else crowded.push([id, cell]);
  }
  // Belakangan, supaya yang menyingkir tidak merebut tempat ikon lain.
  for (const [id, cell] of crowded) layout[id] = nearestFree(cell, Object.values(layout), grid);
  return layout;
}

/** Memindahkan satu atau beberapa ikon sejauh `shift`. Yang tempatnya terpakai menyingkir ke kotak terdekat. */
export function drop(layout: Layout, moving: string[], shift: { columns: number; rows: number }, grid: Grid): Layout {
  const cells = moving.map((id) => layout[id]!);
  const within = (by: number, all: number[], count: number) =>
    Math.max(-Math.min(...all), Math.min(by, count - 1 - Math.max(...all)));
  const right = within(shift.columns, cells.map(({ column }) => column), grid.columns);
  const down = within(shift.rows, cells.map(({ row }) => row), grid.rows);

  const next = { ...layout };
  moving.forEach((id, i) => (next[id] = { column: cells[i]!.column + right, row: cells[i]!.row + down }));
  for (const id of Object.keys(layout)) {
    if (moving.includes(id) || !moving.some((other) => same(next[other]!, next[id]!))) continue;
    const others = Object.keys(next).filter((other) => other !== id);
    next[id] = nearestFree(next[id]!, others.map((other) => next[other]!), grid);
  }
  return next;
}

/** Ikon terdekat di arah panahnya. Yang selurus didahulukan. */
export function neighbour(layout: Layout, from: string, arrow: Arrow): string | null {
  const start = layout[from]!;
  const across = arrow === 'ArrowLeft' || arrow === 'ArrowRight';
  const sign = arrow === 'ArrowRight' || arrow === 'ArrowDown' ? 1 : -1;
  let best: string | null = null;
  let shortest = Infinity;
  for (const [id, cell] of Object.entries(layout)) {
    const [dx, dy] = [cell.column - start.column, cell.row - start.row];
    const ahead = sign * (across ? dx : dy);
    if (ahead <= 0) continue;
    const far = ahead + 3 * Math.abs(across ? dy : dx);
    if (far >= shortest) continue;
    best = id;
    shortest = far;
  }
  return best;
}

/** Banyaknya kolom yang bersambung dari tepi kiri, paling banyak sepertiga layar. Jendela baru menghindarinya. */
export function leftBlock(layout: Layout, { columns }: Grid): number {
  const used = new Set(Object.values(layout).map(({ column }) => column));
  const most = Math.floor(columns / 3);
  let count = 0;
  while (count < most && used.has(count)) count++;
  return count;
}
