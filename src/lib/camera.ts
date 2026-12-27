import { mapCorners, mapQuad, type Point, type Quad } from './homography';

/** Lebar foto meja. Semua letak di foto memakai pikselnya. */
export const PHOTO_WIDTH = 4240;

/** Sudut kaca monitor di foto. */
export const GLASS: Quad = [
  [2261.5, 594],
  [3028, 528],
  [3069, 1124],
  [2324, 1231],
];

/** Monitornya di foto, dengan sedikit jarak di sekelilingnya. */
const MONITOR = { left: 2080, top: 409, right: 3180, bottom: 1401 };

/** Letak kamera. `pan`: 0 di tempat awal, 1 di depan monitor. `zoom`: 1 di dalam layar monitor. */
export interface Shot {
  pan: number;
  zoom: number;
}

/** Ukuran dan letak di jendela sebelum kamera bergerak, dalam piksel CSS. */
export interface Scene {
  view: { width: number; height: number };
  /** Kotak seukuran foto meja. */
  room: { x: number; y: number; width: number };
  /** Layar tabung saat memenuhi jendela. */
  tube: { x: number; y: number; width: number; height: number };
}

/** Titik foto di tengah jendela, dan besar satu piksel foto. */
interface View {
  x: number;
  y: number;
  k: number;
}

export const ENTER_MS = 1560;
export const LEAVE_MS = 2000;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const topEdge = ([a, b]: Quad) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Pelan di awal dan di akhir. */
function ease(value: number): number {
  const t = clamp(value);
  return t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
}

/** Komputer menyala: kamera menghadap monitor, lalu masuk ke layarnya. */
export function entering(ms: number): Shot {
  return { pan: ease((ms - 60) / 1000), zoom: ease((ms - 520) / (ENTER_MS - 520)) };
}

/** Komputer mati: kamera keluar dari layar, lalu kembali ke tempat awal. */
export function leaving(ms: number): Shot {
  return { pan: 1 - ease((ms - 1050) / (LEAVE_MS - 1050)), zoom: 1 - ease((ms - 420) / 1180) };
}

/** Sudut pandang di depan monitor. Di laptop monitornya sudah terlihat utuh, jadi kameranya tidak bergeser. */
function facing({ width, height }: Scene['view'], start: View): View {
  const { left, top, right, bottom } = MONITOR;
  const [reachX, reachY] = [width / 2 / start.k, height / 2 / start.k];
  const seen =
    start.x - reachX <= left && start.x + reachX >= right && start.y - reachY <= top && start.y + reachY >= bottom;
  if (seen) return start;

  // Tinggi foto 2400 piksel, dan tepinya tidak boleh terlihat.
  const k = Math.max(Math.min(width / (right - left), height / (bottom - top)), height / 2400);
  return { x: (left + right) / 2, y: Math.max((top + bottom) / 2, height / 2 / k), k };
}

/** Satu gambar: `transform` untuk foto dan layar tabung, dan `near` dari 0 (jauh) sampai 1 (di dalam layar). */
export function film({ view, room, tube }: Scene, { pan, zoom }: Shot): { room: string; tube: string; near: number } {
  const k = room.width / PHOTO_WIDTH;
  const start = { x: (view.width / 2 - room.x) / k, y: (view.height / 2 - room.y) / k, k };
  const end = facing(view, start);
  // Skalanya dikalikan, bukan ditambah, supaya kecepatan mendekatnya terasa tetap.
  const scale = start.k * (end.k / start.k) ** pan;
  const [x, y] = [mix(start.x, end.x, pan), mix(start.y, end.y, pan)];
  const glass = mapCorners(GLASS, ([px, py]) => [
    (px - x) * scale + view.width / 2,
    (py - y) * scale + view.height / 2,
  ]);

  const box: Quad = [
    [0, 0],
    [tube.width, 0],
    [tube.width, tube.height],
    [0, tube.height],
  ];
  const [small, large] = [topEdge(glass), tube.width];
  const share = (small * (large / small) ** zoom - small) / (large - small);
  const now = mapCorners(glass, ([px, py], i) => [
    mix(px, box[i][0] + tube.x, share),
    mix(py, box[i][1] + tube.y, share),
  ]);
  const from = (left: number, top: number) => ([px, py]: Point): Point => [px - left, py - top];

  const t = clamp((zoom - 0.25) / 0.6);
  return {
    room: mapQuad(
      mapCorners(GLASS, ([px, py]) => [px * k, py * k]),
      mapCorners(now, from(room.x, room.y)),
    ),
    tube: zoom >= 1 ? 'none' : mapQuad(box, mapCorners(now, from(tube.x, tube.y))),
    near: t * t * (3 - 2 * t),
  };
}
