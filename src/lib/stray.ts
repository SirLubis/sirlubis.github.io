/** Panjang badannya di foto meja, dalam piksel foto: ikan badut 11 cm, di sebelah sampul CD yang lebarnya 12 cm. */
export const LENGTH = 300;
/** Jendela bulat di sampul CD itu, tempat ia tinggal: tengahnya dan jari-jarinya di foto. */
export const POND = { x: 1961, y: 1698, wide: 131, tall: 60 } as const;
/** Panjang tubuhnya dibagi berapa irisan. Tiap irisan bisa menghadap arahnya sendiri. */
export const SLICES = 30;
/** Setelah kembali ke dalam sampulnya, ia baru muncul lagi sesudah ini, dalam detik. */
export const AWAY_S = 16;

/** Letaknya. `near`: 1 sejauh mejanya, lebih besar lebih dekat ke kamera. */
export interface Place {
  x: number;
  y: number;
  near: number;
}

type Key = readonly [seconds: number, x: number, y: number, near: number];

/**
 * Perjalanannya di foto meja. Melompat dari sampul CD-nya, menengok tombol daya dan menunggu di sebelahnya, lalu
 * berputar di depan casing dan pulang. Monitor, papan ketik, dan mouse-nya tidak pernah dilewati.
 */
const PATH: readonly Key[] = [
  [0, 1961, 1900, 1],
  [0.5, 1961, 1700, 1],
  [1.1, 1955, 1400, 1.02],
  [1.8, 1880, 1210, 1.05],
  [2.7, 1700, 1230, 1.08],
  [3.8, 1690, 1400, 1.08],
  [5, 1840, 1560, 1.08],
  [6.4, 1850, 1625, 1.08],
  [8.2, 1838, 1585, 1.08],
  [10, 1852, 1620, 1.08],
  [11.6, 1838, 1580, 1.08],
  [13, 1870, 1420, 1.1],
  [14.4, 1740, 1190, 1.12],
  [16, 1440, 1080, 1.14],
  [17.6, 1270, 1240, 1.14],
  [19, 1420, 1400, 1.12],
  [20.4, 1720, 1330, 1.08],
  [21.5, 1920, 1300, 1.04],
  [22.3, 1961, 1480, 1],
  [22.8, 1961, 1700, 1],
  [23.2, 1961, 1900, 1],
];
export const TRIP_S = PATH.at(-1)![0];

/** Setelah ini ekornya sudah keluar dari airnya, dan sebelum yang kedua hidungnya belum masuk. */
export const [OUT_S, HOME_S] = [1.3, 22];

/** Garis yang mulus melalui semua titiknya, dengan waktu yang tidak sama panjang. */
export function placeAt(seconds: number): Place {
  const at = Math.min(TRIP_S, Math.max(0, seconds));
  let i = 1;
  while (i < PATH.length - 1 && PATH[i]![0] < at) i++;
  const [a, b] = [PATH[i - 1]!, PATH[i]!];
  const [before, after] = [PATH[i - 2] ?? a, PATH[i + 1] ?? b];
  const span = b[0] - a[0];
  const t = (at - a[0]) / span;
  const [t2, t3] = [t * t, t * t * t];
  const along = (k: 1 | 2 | 3) => {
    const out = (b[k] - before[k]) / Math.max(0.001, b[0] - before[0]);
    const into = (after[k] - a[k]) / Math.max(0.001, after[0] - a[0]);
    return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * span * out + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * span * into;
  };
  return { x: along(1), y: along(2), near: along(3) };
}

/** Kecepatannya, dalam piksel foto per detik. */
export function speedAt(seconds: number): { x: number; y: number } {
  const [a, b] = [placeAt(seconds - 0.12), placeAt(seconds + 0.12)];
  return { x: (b.x - a.x) / 0.24, y: (b.y - a.y) / 0.24 };
}

export interface Slice {
  /** Bagian fotonya: 0 ekor, 1 hidung. */
  from: number;
  to: number;
  /** Letaknya di kanvas, dari tengah badannya. Dalam panjang badan. */
  x: number;
  width: number;
  tall: number;
  /** Seberapa jauh di depan tengah badannya. */
  near: number;
  /** 1 kalau menghadap cahaya. */
  light: number;
  /** Hidungnya di sebelah kiri. */
  flipped: boolean;
}

/**
 * Badan yang meliuk, dilihat dari samping. `heading`: 0 berenang ke kanan, setengah lingkaran penuh ke kiri, dan di
 * antaranya mendekat atau menjauh. Yang mengayun terutama ekornya, dan ayunannya merambat dari kepala.
 */
export function bodyAt(heading: number, phase: number, swing: number, turn = 0): Slice[] {
  const slices: Slice[] = [];
  let [x, near] = [0, 0];
  const step = 1 / SLICES;
  // Dihitung dari hidung ke ekor.
  for (let i = SLICES - 1; i >= 0; i--) {
    const back = 1 - (i + 0.5) * step;
    const angle = heading + swing * (0.12 + 1.15 * back * back) * Math.sin(back * 4.4 - phase) - turn * back;
    const [dx, dz] = [Math.cos(angle) * step, Math.sin(angle) * step];
    // Badannya punya tebal, jadi yang menghadap kita pun tidak setipis kertas.
    const thick = 0.16 * Math.sin(Math.PI * Math.min(1, back * 1.25)) * step * 3;
    slices.push({
      from: i * step,
      to: (i + 1) * step,
      x: x - dx / 2,
      width: Math.max(Math.abs(dx), thick * Math.abs(Math.sin(angle))),
      tall: 1 + 0.22 * near,
      near,
      light: 1 - 0.3 * Math.abs(Math.sin(angle)),
      flipped: dx < 0,
    });
    x -= dx;
    near -= dz;
  }
  const [middleX, middleZ] = [x / 2, near / 2];
  return slices.map((one) => ({ ...one, x: one.x - middleX, near: one.near - middleZ }));
}
