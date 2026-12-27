import type { Point } from './homography';

/**
 * Jendela di foto meja. Letaknya dalam piksel foto lebar, yang berukuran 4240 x 2400. Foto tegak untuk
 * HP adalah ruangan yang sama, diteruskan 2300 piksel ke atas, jadi letak di atas foto lebarnya negatif.
 */
export interface Opening {
  /** Kotak yang mengelilingi kacanya. Sama dengan `.room-view` di aero.css. */
  area: { x: number; y: number; width: number; height: number };
  /** Kaca yang tidak tertutup monitor dan benda lain. Sama dengan di scripts/ruang/daerah.mjs. */
  panes: readonly (readonly Point[])[];
  /** Lampu meja yang berdiri di depan kaca: garis luarnya, lalu lubangnya. */
  lamp?: readonly (readonly Point[])[];
  /** Letak bulan. */
  moon: Point;
}

/** Tepi bawah kaca atas, yang tertutup monitor di kanannya. */
const UPPER: readonly Point[] = [
  [3087, -20], [3080, 425], [3064, 427], [2700, 446], [2683, 434], [2630, 434], [2614, 444],
  [2612, 457], [2137, 494], [2106, 503], [2106, 571], [1758, 597],
];
const LOWER: readonly Point[] = [
  [1769, 723], [2106, 692], [2106, 805], [2113, 953], [2131, 1046], [2164, 1105], [2172, 1159], [2053, 1172],
  [2051, 1059], [2040, 953], [2037, 789], [1989, 771], [1905, 758], [1830, 760], [1772, 768],
];
export const WIDE: Opening = {
  area: { x: 1700, y: 0, width: 1420, height: 1180 },
  panes: [[[1709, -20], ...UPPER], LOWER],
  moon: [1985, 118],
};
/** Gadget cuaca di desktop: kota yang sama dari foto tegaknya, tanpa kusen. */
export const SKYLINE: Opening = {
  area: { x: 1640, y: -800, width: 1480, height: 1980 },
  panes: [[[1600, -840], [3160, -840], [3160, 1220], [1600, 1220]]],
  moon: [2330, -20],
};
export const TALL: Opening = {
  area: { x: 1640, y: -800, width: 1480, height: 1980 },
  panes: [[[1648, -764], [3106, -716], ...UPPER], LOWER],
  // Dijiplak dari hasil render lampunya.
  lamp: [
    [
      [2946, 87], [2961, 90], [2981, 98], [3003, 111], [3009, 117], [3009, 122], [2987, 182], [2999, 156],
      [3007, 147], [3020, 144], [3030, 148], [3068, 182], [3072, 195], [3069, 208], [3070, 215], [3240, 366],
      [3240, 388], [3053, 215], [3031, 232], [3035, 239], [3046, 246], [3240, 421], [3240, 438], [3045, 262],
      [3037, 260], [3007, 242], [3001, 236], [2980, 236], [2971, 240], [2966, 245], [2967, 256], [2999, 352],
      [2999, 362], [2996, 368], [2989, 372], [2968, 369], [2935, 359], [2870, 332], [2795, 292], [2772, 276],
      [2763, 267], [2761, 257], [2770, 246], [2860, 211], [2873, 204], [2884, 192], [2940, 93],
    ],
    [
      [3015, 149], [3010, 151], [3002, 160], [2992, 183], [2992, 193], [2990, 197], [2981, 196], [2975, 216],
      [2982, 224], [3003, 225], [3020, 214], [3047, 198], [3055, 199], [3060, 206], [3065, 206], [3067, 192],
      [3063, 183], [3034, 157], [3021, 149],
    ],
  ],
  moon: [2050, -470],
};

/** Gorden di depan jendelanya. Sama seperti di atas: piksel foto lebar. */
export interface Hanging {
  /** Kotak yang mengelilingi kainnya. Sama dengan `.room-curtain` di aero.css. */
  area: Opening['area'];
  /** Garis relnya, dari kiri ke kanan. */
  rail: readonly [Point, Point];
  /** Tepi luar kiri dan kanannya: letaknya di y = 0, dan miringnya. */
  sides: readonly [readonly [x: number, slope: number], readonly [x: number, slope: number]];
  /** Bohlam lampu mejanya. */
  bulb: Point;
}

const SIDES: Hanging['sides'] = [
  [1703, 0.08],
  [3374, -0.04],
];
export const HANGING: Hanging = {
  area: { x: 1690, y: -10, width: 1710, height: 1210 },
  rail: [
    [1690, -60],
    [3400, -60],
  ],
  sides: SIDES,
  bulb: [3492, 258],
};
export const HANGING_TALL: Hanging = {
  area: { x: 1630, y: -790, width: 1610, height: 1990 },
  rail: [
    [1630, -770],
    [3240, -717],
  ],
  sides: SIDES,
  bulb: [2890, 330],
};

/** Benda di meja yang berdiri di depan gordennya. Sama dengan di scripts/ruang/daerah.mjs. */
export const BEFORE_WINDOW: readonly (readonly Point[])[] = [
  // Monitor.
  [
    [2106, 503], [2137, 494], [2612, 457], [2614, 444], [2630, 434], [2683, 434], [2700, 446], [3064, 427],
    [3101, 426], [3121, 438], [3156, 949], [3153, 1250], [2254, 1402], [2202, 1383], [2194, 1378], [2171, 1157],
    [2131, 1046], [2113, 953], [2106, 805],
  ],
  // Speaker kanan dan kiri.
  [
    [3125, 644], [3131, 632], [3211, 625], [3334, 632], [3392, 653], [3386, 807], [3363, 1014], [3338, 1228],
    [3110, 1240],
  ],
  [
    [1672, 815], [1690, 798], [1760, 774], [1830, 760], [1905, 758], [1989, 771], [2037, 789], [2040, 953],
    [2051, 1059], [2054, 1300], [1700, 1300],
  ],
  // Mejanya.
  [[1600, 1240], [2000, 1185], [2172, 1160], [2400, 1130], [3366, 991], [3500, 970], [3500, 1300], [1600, 1300]],
];
