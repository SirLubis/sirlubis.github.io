export type Vector = readonly [x: number, y: number, z: number];

/** Keadaan halaman sebelum lembarannya terbang. */
export interface Room {
  /** Ukuran jendela, dalam piksel CSS. */
  view: { width: number; height: number };
  /** Besar satu piksel foto meja, dan letak pojok fotonya di jendela. */
  k: number;
  x: number;
  y: number;
  /**
   * Letak lembaran di foto. `edge`: tepi putih di sekeliling cetakannya. `landed`: tingginya sebagai
   * halaman, kalau posternya terlalu pendek untuk itu.
   */
  sheet: { x: number; y: number; width: number; height: number; edge: number; landed?: number };
}

/** Letak dan bentuk lembaran pada satu saat. Titiknya dalam piksel CSS; z positif mendekati pengunjung. */
export interface Pose {
  center: Vector;
  right: Vector;
  down: Vector;
  normal: Vector;
  /** Sudut lengkung di ujung bawahnya, dalam radian. Bagian `reach` dari tinggi kertasnya ikut melengkung. */
  curl: number;
  reach: number;
  /** Lengkungan kertas yang melawan udara, dalam bagian tinggi kertas. */
  bend: number;
  /** Tinggi kertasnya dibanding di dinding. Poster yang mendatar terbuka ke bawah seperti gulungan. */
  stretch: number;
  /** 0: isinya di letak poster, 1: di letak halamannya. */
  share: number;
}

export const FLY_MS = 1200;
/** Lengkung kertas yang sedang ditunjuk, dan saat lepas dari dinding. */
const HOVER_CURL = 1.55;
const PEEL_CURL = 1.7;

/** Kamera foto meja, dalam piksel foto. Sama dengan `perspective` di `.room` dan `--upright` di aero.css. */
const EYE: Vector = [2440, 1200, 3855];
const WALL_RIGHT: Vector = [0.92853, -0.14169, -0.34309];
const WALL_DOWN: Vector = [0.02512, 0.94616, -0.32278];

const add = (a: Vector, b: Vector, share = 1): Vector => [a[0] + b[0] * share, a[1] + b[1] * share, a[2] + b[2] * share];
const scale = (a: Vector, by: number): Vector => [a[0] * by, a[1] * by, a[2] * by];
const mix = (a: Vector, b: Vector, share: number): Vector => add(scale(a, 1 - share), b, share);
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vector) => scale(a, 1 / Math.sqrt(dot(a, a)));

const clamp = (value: number) => Math.min(1, Math.max(0, value));
function smooth(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}
/** Naik lalu turun lagi ke nol, dengan ujung yang halus. */
const swell = (t: number) => Math.sin(Math.PI * clamp(t)) ** 2;

/** Mata kamera di jendela. */
const eyeOf = ({ k, x, y }: Room): Vector => [EYE[0] * k + x, EYE[1] * k + y, EYE[2] * k];

export function project(room: Room, point: Vector): readonly [x: number, y: number] {
  const [ex, ey, ez] = eyeOf(room);
  const near = ez / (ez - point[2]);
  return [ex + (point[0] - ex) * near, ey + (point[1] - ey) * near];
}

/** Titik di lembaran yang rata. `u` dan `v` dari 0 sampai 1, dari pojok kiri atas. */
export function place({ k, sheet }: Room, { center, right, down, stretch }: Pose, u: number, v: number): Vector {
  return add(add(center, right, (u - 0.5) * sheet.width * k), down, (v - 0.5) * sheet.height * stretch * k);
}

/**
 * Dari dinding ke depan mata pengunjung. Di akhir, foto di lembarannya tepat selebar jendela.
 * `lift`: seberapa terangkat ujungnya karena ditunjuk, 0 sampai 1.
 */
export function fly(room: Room, ms: number, lift = 0): Pose {
  const { k, x, y, view, sheet } = room;
  const [ex, ey, ez] = eyeOf(room);
  const [width, height, edge] = [sheet.width * k, sheet.height * k, sheet.edge * k];
  const t = clamp(ms / FLY_MS);
  const flight = clamp((t - 0.13) / 0.87);

  const corner: Vector = [sheet.x * k + x, sheet.y * k + y, 0];
  const from = add(add(corner, WALL_RIGHT, width / 2), WALL_DOWN, height / 2);
  const grown = view.width / (width - 2 * edge);
  const away = 1 / grown;
  const to: Vector = [
    ex + (view.width / 2 - ex) * away,
    ey + (grown * (height / 2 - edge) - ey) * away,
    ez * (1 - away),
  ];

  // Lintasannya lurus, dan besarnya di layar dikalikan, bukan ditambah, supaya mendekatnya rata.
  const eased = flight < 0.5 ? 4 * flight ** 3 : 1 - (2 - 2 * flight) ** 3 / 2;
  const start = 1 - from[2] / ez;
  const depth = start * (away / start) ** eased;
  const travelled = (start - depth) / (start - away);

  const turned = smooth(0, 0.85, eased);
  const right = unit(mix(WALL_RIGHT, [1, 0, 0], turned));
  const level = mix(WALL_DOWN, [0, 1, 0], turned);
  const upright = unit(add(level, right, -dot(level, right)));
  const facing = cross(right, upright);
  // Bagian atasnya mendahului, seperti kertas yang ditarik.
  const tilt = 0.38 * swell(flight);
  const down = add(scale(upright, Math.cos(tilt)), facing, -Math.sin(tilt));
  const share = smooth(0.04, 0.96, eased);
  const stretch = 1 + (Math.max(1, (sheet.landed ?? 0) / sheet.height) - 1) * share;
  const loose = smooth(0, 0.2, t);

  return {
    // Tepi atasnya tetap di lintasannya selama kertasnya memanjang.
    center: add(mix(from, to, travelled), down, ((stretch - 1) * height) / 2),
    right,
    down,
    normal: add(scale(facing, Math.cos(tilt)), upright, Math.sin(tilt)),
    curl: (HOVER_CURL * lift * (1 - loose) + PEEL_CURL * loose) * (1 - smooth(0.2, 0.74, t)),
    reach: 0.58 + 0.34 * loose,
    bend: 0.07 * swell((flight - 0.04) / 0.96),
    stretch,
    share,
  };
}
