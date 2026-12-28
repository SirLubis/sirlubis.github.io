import type { WindowId } from './content';

export type Win = {
  id: WindowId;
  x: number;
  y: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
  /** Hanya kalau ukurannya diubah pengunjung. Selain itu mengikuti ruang di desktop. */
  size?: Size;
  /** Sedang menempel di separuh layar. */
  docked?: Side;
  /** Diperkecil karena jendela lain digoyang. */
  shaken?: boolean;
};

export type Side = 'left' | 'right';

export interface Size {
  width: number;
  height: number;
}

/** Tepi yang dipegang: -1 kiri atau atas, 1 kanan atau bawah, 0 bukan keduanya. */
export interface Edge {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

type Box = Size & { x: number; y: number };

/** Ruang kosong di desktop, dalam piksel layar. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

type Viewport = Size;

/** Setebal apa tepi jendela yang bisa ditarik. */
const GRIP = 8;
/** Sudutnya lebih panjang daripada tepinya, supaya mudah dipegang walau ujungnya melengkung. */
const CORNER = 16;
const SMALLEST: Size = { width: 340, height: 240 };

function change(ws: Win[], id: WindowId, changes: Partial<Win>): Win[] {
  return ws.map((win) => (win.id === id ? { ...win, ...changes } : win));
}

function nextZ(ws: Win[]): number {
  return Math.max(0, ...ws.map((win) => win.z)) + 1;
}

/** Membuka jendela, atau memulihkannya ke depan jika sudah terbuka. */
export function open(ws: Win[], id: WindowId): Win[] {
  const z = nextZ(ws);
  if (ws.some((win) => win.id === id)) return change(ws, id, { minimized: false, shaken: false, z });
  return [...ws, { id, x: 0, y: 0, z, minimized: false, maximized: false }];
}

export function close(ws: Win[], id: WindowId): Win[] {
  return ws.filter((win) => win.id !== id);
}

export function focus(ws: Win[], id: WindowId): Win[] {
  return change(ws, id, { z: nextZ(ws) });
}

export function minimize(ws: Win[], id: WindowId): Win[] {
  return change(ws, id, { minimized: true });
}

export function toggleMaximize(ws: Win[], id: WindowId): Win[] {
  return ws.map((win) => (win.id === id ? { ...win, maximized: !win.maximized } : win));
}

/** Mengganti jendela dengan bagian lain, di tempat dan ukuran yang sama. */
export function replace(ws: Win[], id: WindowId, next: WindowId): Win[] {
  const old = ws.find((win) => win.id === id);
  if (!old || id === next) return ws;
  const { x, y, maximized, size, docked } = old;
  return change(open(close(ws, id), next), next, { x, y, maximized, size, docked });
}

/** Memperkecil semua jendela. Kalau semuanya sudah kecil: memulihkan semuanya. */
export function toggleDesktop(ws: Win[]): Win[] {
  const minimized = ws.some((win) => !win.minimized);
  return ws.map((win) => ({ ...win, minimized }));
}

/** Jendela yang digoyang: semua yang lain mengecil. Kalau sudah sendirian, yang tadi mengecil dipulihkan. */
export function alone(ws: Win[], id: WindowId): Win[] {
  const others = ws.some((win) => win.id !== id && !win.minimized);
  return ws.map((win) => {
    if (win.id === id) return win;
    if (others) return win.minimized ? win : { ...win, minimized: true, shaken: true };
    return win.shaken ? { ...win, minimized: false, shaken: false } : win;
  });
}

/** HP: satu aplikasi yang terlihat, atau layar utama kalau `null`. Yang lain mengecil, tidak ditutup. */
export function only(ws: Win[], id: WindowId | null): Win[] {
  return (id ? open(ws, id) : ws).map((win) => (win.id === id ? win : { ...win, minimized: true }));
}

/** Jendela paling depan yang terlihat. */
export function activeId(ws: Win[]): WindowId | null {
  const visible = ws.filter((win) => !win.minimized).sort((a, b) => b.z - a.z);
  return visible[0]?.id ?? null;
}

/** Menjaga title bar tetap terjangkau di dalam layar dan di atas taskbar. */
function clamp(win: Win, { width, height }: Viewport): Win {
  return {
    ...win,
    x: Math.max(-200, Math.min(win.x, width - 100)),
    y: Math.max(0, Math.min(win.y, height - 72)),
  };
}

/** Jendela yang menempel di tepi layar kembali ke ukuran biasanya begitu digeser. */
export function move(ws: Win[], id: WindowId, x: number, y: number, vp: Viewport): Win[] {
  return ws.map((win) => {
    if (win.id !== id) return win;
    return clamp({ ...win, x, y, size: win.docked ? undefined : win.size, docked: undefined }, vp);
  });
}

/** Menempelkan jendela ke separuh layar. */
export function dock(ws: Win[], id: WindowId, side: Side, { width, height }: Viewport): Win[] {
  const half = Math.round(width / 2);
  const left = side === 'left';
  return change(ws, id, {
    x: left ? 0 : half,
    y: 0,
    size: { width: left ? half : width - half, height },
    docked: side,
    maximized: false,
  });
}

/** Tepi jendela yang ada di titik `x`, `y`. `null` jika bukan di tepinya. */
export function edgeAt(box: Box, x: number, y: number): Edge | null {
  const near = (reach: number): Edge => {
    const side = (at: number, start: number, length: number) => (at < start + reach ? -1 : at >= start + length - reach ? 1 : 0);
    return { x: side(x, box.x, box.width), y: side(y, box.y, box.height) };
  };
  const edge = near(GRIP);
  if (!edge.x && !edge.y) return null;
  const corner = near(CORNER);
  return corner.x && corner.y ? corner : edge;
}

/** Ukuran dan letak baru setelah tepinya ditarik sejauh `dx`, `dy` dari `start`. */
export function resize(ws: Win[], id: WindowId, start: Box, edge: Edge, dx: number, dy: number): Win[] {
  const width = Math.max(SMALLEST.width, start.width + edge.x * dx);
  const height = Math.max(SMALLEST.height, start.height + edge.y * dy);
  return change(ws, id, {
    x: edge.x < 0 ? start.x + start.width - width : start.x,
    // Judulnya tidak pernah keluar dari atas layar.
    y: edge.y < 0 ? start.y + start.height - height : start.y,
    size: { width, height },
    docked: undefined,
  });
}

/** Jendela yang terlihat, dari yang paling belakang. */
const visible = (ws: Win[]) => ws.filter((win) => !win.minimized).sort((a, b) => a.z - b.z);

/** Semua jendela berukuran sama dan bertumpuk, masing-masing bergeser sedikit. */
export function cascade(ws: Win[], area: Area, size: Size): Win[] {
  const shown = visible(ws);
  const gaps = Math.max(1, shown.length - 1);
  const x = Math.min(32, Math.max(0, area.right - area.left - size.width) / gaps);
  const y = Math.min(36, Math.max(0, area.bottom - area.top - size.height) / gaps);
  return ws.map((win) => {
    const i = shown.indexOf(win);
    if (i < 0) return win;
    return { ...win, x: Math.round(area.left + x * i), y: Math.round(area.top + y * i), size: undefined, docked: undefined, maximized: false };
  });
}

/** Semua jendela berjajar memenuhi ruangnya tanpa bertindihan. */
export function tile(ws: Win[], area: Area): Win[] {
  const shown = visible(ws);
  const [width, height] = [area.right - area.left, area.bottom - area.top];
  /** Jumlah lajur yang membuat jendelanya paling enak dibaca. */
  const fit = (columns: number) => Math.min(width / columns / 0.9, height / Math.ceil(shown.length / columns));
  const columns = shown.map((_, i) => i + 1).reduce((best, next) => (fit(next) > fit(best) ? next : best), 1);
  const rows = Math.ceil(shown.length / columns);
  const cut = (from: number, length: number, part: number, parts: number) => Math.round(from + (length * part) / parts);
  return ws.map((win) => {
    const i = shown.indexOf(win);
    if (i < 0) return win;
    const row = Math.floor(i / columns);
    // Baris terakhir yang tidak penuh dibagi rata.
    const inRow = Math.min(columns, shown.length - row * columns);
    const [x, y] = [cut(area.left, width, i % columns, inRow), cut(area.top, height, row, rows)];
    const size = {
      width: cut(area.left, width, (i % columns) + 1, inRow) - x,
      height: cut(area.top, height, row + 1, rows) - y,
    };
    return { ...win, x, y, size, docked: undefined, maximized: false };
  });
}

/**
 * Letak jendela baru: di tengah ruangnya, sedikit bergeser untuk tiap jendela yang sudah terbuka
 * (`step`), dan tidak pernah melewati tepinya.
 */
export function placement(
  size: { width: number; height: number },
  area: Area,
  step: number,
): { x: number; y: number } {
  const freeX = Math.max(0, area.right - area.left - size.width);
  const freeY = Math.max(0, area.bottom - area.top - size.height);
  return {
    x: Math.round(area.left + Math.min(freeX, freeX / 2 + step * 24)),
    y: Math.round(area.top + Math.min(freeY, freeY / 3 + step * 32)),
  };
}

export function clampAll(ws: Win[], vp: Viewport): Win[] {
  return ws.map((win) => clamp(win, vp));
}
