/** Merah, hijau, biru. Untuk cahaya, 1 kira-kira cahaya siang di fotonya. */
export type Color = readonly [number, number, number];

/** Suasana pada satu saat: cahaya yang masuk ke ruangan, dan yang terlihat di luar jendela. */
export interface Mood {
  /** Cahaya dari jendela, dan cahaya yang sudah memantul di seluruh ruangan. */
  window: Color;
  bounce: Color;
  /** Lampu ruangan, di luar foto. */
  room: Color;
  skyTop: Color;
  skyLow: Color;
  cloud: Color;
  land: Color;
  /** Bintang dan lampu kota: 0 siang, 1 malam. */
  night: number;
  /** Gelapnya ruangan, karena malam atau karena cuacanya. Lampu mejanya menyala menurut angka ini. */
  dim: number;
}

/** Bagian tiap sumber cahaya di satu tempat, dari peta cahaya buatan scripts/ruang. */
export interface Spot {
  window: number;
  room: number;
  lamp: number;
  screen: number;
}

/** Lampu meja dan layar monitor, saat menyala penuh. */
export const LAMP: Color = [2.1, 1.12, 0.46];
export const SCREEN: Color = [0.09, 0.17, 0.3];

const OFF: Color = [0, 0, 0];
export const ROOM: Color = [0.83, 0.395, 0.146];

/** Warna langit ditulis 0..255, seperti di CSS. */
const rgb = (r: number, g: number, b: number): Color => [r / 255, g / 255, b / 255];

type Key = Omit<Mood, 'dim'>;

const NIGHT: Key = {
  window: [0.02, 0.034, 0.07],
  bounce: [0.008, 0.008, 0.012],
  room: ROOM,
  skyTop: rgb(6, 11, 30),
  skyLow: rgb(24, 36, 72),
  cloud: rgb(36, 47, 78),
  land: [0.06, 0.095, 0.13],
  night: 1,
};

const DAY: Key = {
  window: [1.42, 1.42, 1.42],
  bounce: [1.42, 1.42, 1.42],
  room: OFF,
  skyTop: rgb(98, 174, 233),
  skyLow: rgb(214, 239, 251),
  cloud: rgb(255, 255, 255),
  land: [1.08, 1.06, 1.1],
  night: 0,
};

const DAWN: Key = {
  window: [0.72, 0.5, 0.52],
  bounce: [0.2, 0.2, 0.28],
  room: [0.5, 0.23, 0.08],
  skyTop: rgb(62, 92, 158),
  skyLow: rgb(255, 188, 146),
  cloud: rgb(236, 170, 162),
  land: [0.34, 0.31, 0.38],
  night: 0.4,
};

const MORNING: Key = {
  window: [1.75, 1.42, 1.08],
  bounce: [1.18, 1.1, 1.08],
  room: OFF,
  skyTop: rgb(112, 172, 224),
  skyLow: rgb(255, 230, 194),
  cloud: rgb(255, 243, 226),
  land: [1, 0.94, 0.88],
  night: 0,
};

const GOLDEN: Key = {
  window: [1.95, 1.2, 0.62],
  bounce: [0.98, 0.78, 0.66],
  room: OFF,
  skyTop: rgb(92, 142, 198),
  skyLow: rgb(255, 206, 134),
  cloud: rgb(255, 219, 174),
  land: [0.9, 0.72, 0.52],
  night: 0,
};

const DUSK: Key = {
  window: [1.05, 0.52, 0.24],
  bounce: [0.34, 0.25, 0.27],
  room: [0.42, 0.19, 0.07],
  skyTop: rgb(66, 82, 140),
  skyLow: rgb(255, 158, 84),
  cloud: rgb(255, 176, 138),
  land: [0.42, 0.3, 0.3],
  night: 0.6,
};

/** Jam matahari di daerah tropis, tempat pemiliknya tinggal. */
const KEYS: readonly (readonly [hour: number, mood: Key])[] = [
  [0, NIGHT],
  [4.6, NIGHT],
  [5.6, DAWN],
  [6.7, MORNING],
  [8.5, DAY],
  [15.5, DAY],
  [17, GOLDEN],
  [18, DUSK],
  [19.2, NIGHT],
  [24, NIGHT],
];

export const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** `hour`: 0 sampai 24, boleh pecahan. */
export function moodAt(hour: number): Mood {
  const next = Math.max(1, KEYS.findIndex(([at]) => at >= hour));
  const [[start, before], [end, after]] = [KEYS[next - 1], KEYS[next]];
  const share = (hour - start) / (end - start);
  const color = (name: Exclude<keyof Key, 'night'>): Color => {
    const [a, b] = [before[name], after[name]];
    return [mix(a[0], b[0], share), mix(a[1], b[1], share), mix(a[2], b[2], share)];
  };
  const night = mix(before.night, after.night, share);
  return {
    window: color('window'),
    bounce: color('bounce'),
    room: color('room'),
    skyTop: color('skyTop'),
    skyLow: color('skyLow'),
    cloud: color('cloud'),
    land: color('land'),
    night,
    dim: night,
  };
}

export function hoursOf(date: Date): number {
  return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
}

/** Cahaya yang ditangkap kamera, seperti film: yang terang tidak bertambah terus. Sama dengan di light.ts. */
export function expose(light: number): number {
  return Math.min(1, 1.12 * (1 - Math.exp(-1.25 * light)));
}

/** Pengali warna fotonya di satu tempat. `lamp` dan `screen`: 0 padam, 1 menyala. */
export function lightOn(spot: Spot, mood: Mood, { lamp = 0, screen = 0 } = {}): Color {
  const at = (i: 0 | 1 | 2) => {
    const sun = spot.window * mood.window[i] + (1 - spot.window) * mood.bounce[i];
    const inside = spot.room * mood.room[i] + spot.lamp * lamp * LAMP[i] + spot.screen * screen * SCREEN[i];
    return expose(sun + inside) ** (1 / 2.2);
  };
  return [at(0), at(1), at(2)];
}

/** Umur bulan: 0 bulan baru, 0,5 purnama. */
export function moonPhase(date: Date): number {
  const days = (date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000;
  return (((days / 29.530588853) % 1) + 1) % 1;
}

/** Kedipan bohlam yang baru dinyalakan: waktu dalam ms, dan terangnya. */
const FLICKER = [
  [0, 0],
  [60, 0.8],
  [130, 0.15],
  [210, 0.2],
  [250, 0.75],
  [560, 1],
] as const;
const FADE_MS = 160;
export const LAMP_MS = 560;

/** Terang lampu meja `ms` milidetik setelah sakelarnya ditekan. */
export function lampLevel(ms: number, on: boolean): number {
  if (!on) return Math.max(0, 1 - ms / FADE_MS) ** 2;
  const next = FLICKER.findIndex(([at]) => at > ms);
  if (next === -1) return 1;
  const [[start, from], [end, to]] = [FLICKER[next - 1], FLICKER[next]];
  return mix(from, to, (ms - start) / (end - start));
}

/** Terang layar monitor `ms` milidetik setelah komputernya dinyalakan: padam, menyambar, lalu tetap. */
export function screenLevel(ms: number): number {
  if (ms < 260) return 0;
  return 1.3 + 2.2 * Math.max(0, 1 - (ms - 260) / 700) ** 2;
}
