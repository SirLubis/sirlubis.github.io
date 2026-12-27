import { FLIGHT_AT } from './orbit';

export interface Note {
  /** Detik sejak suara dimulai. */
  at: number;
  /** Lama bunyi dalam detik. */
  length: number;
  /** Tinggi nada dalam Hz. Untuk desis: bagian tengah yang terdengar. */
  pitch: number;
  /** Jika ada, nada meluncur ke tinggi ini. */
  slideTo?: number;
  /** `hiss`: desis seperti angin atau kain, bukan nada. */
  wave: OscillatorType | 'hiss';
  /** 0 sampai 1, sebelum dikalikan volumenya. */
  loudness: number;
  /** Lama naiknya, dalam detik. Tanpa ini hampir seketika. */
  rise?: number;
  /** Untuk desis: makin besar makin sempit, sampai terdengar seperti siulan. */
  narrow?: number;
}

/** Disusun dari nada di file ini. */
export type Tune =
  | 'power' | 'boot' | 'login' | 'click' | 'back' | 'shutdown' | 'lamp' | 'clock' | 'right' | 'wrong'
  | 'dip' | 'curtain' | 'degauss' | 'mouse' | 'aurora' | 'gear' | 'plane' | 'medal' | 'ring' | 'quake';

const bell = (at: number, pitch: number, length: number, loudness = 0.4): Note[] => [
  { at, pitch, length, wave: 'triangle', loudness },
  { at, pitch: pitch * 2, length: length / 2, wave: 'sine', loudness: loudness * 0.3 },
];

/** Nada kaca yang tipis: lonceng tanpa nada dasar yang tebal. */
const glass = (at: number, pitch: number, length: number, loudness: number): Note[] => [
  { at, pitch, length, wave: 'sine', loudness },
  { at, pitch: pitch * 2.76, length: length * 0.35, wave: 'sine', loudness: loudness * 0.22 },
  { at: at + 0.012, pitch: pitch * 1.003, length: length * 0.9, wave: 'sine', loudness: loudness * 0.6 },
];

const tick = (at: number, pitch: number, loudness = 0.35): Note => ({
  at,
  pitch,
  slideTo: pitch / 2,
  length: 0.03,
  wave: 'triangle',
  loudness,
});

const hiss = (at: number, length: number, pitch: number, slideTo: number, loudness: number, rise = 0.02, narrow = 0.8): Note => ({
  at,
  length,
  pitch,
  slideTo,
  loudness,
  rise,
  narrow,
  wave: 'hiss',
});

/** Nada yang mengembang pelan, dua suara yang sedikit berbeda supaya terasa lebar. */
const pad = (at: number, pitch: number, length: number, loudness: number, rise: number): Note[] => [
  { at, pitch: pitch * 0.9975, length, wave: 'triangle', loudness, rise },
  { at, pitch: pitch * 1.0035, length, wave: 'sine', loudness: loudness * 0.8, rise },
];

/** Saat penerbangan di atas Buminya mulai, dalam detik sejak tombol Power ditekan. */
const FLY = FLIGHT_AT / 1000;
/** Saat tulisannya mulai terkumpul dari lampu kota, dan saat selesai. */
const GATHER = 1.95;
const FORMED = 2.62;
/** G mayor yang terbuka: naik terus tanpa pernah terdengar selesai, sampai tulisannya utuh. */
const RISING = [587.33, 739.99, 880, 987.77, 1174.66, 1479.98, 1760, 1975.53];

// Semua nada disusun sendiri untuk website ini.
export const TUNES: Record<Tune, readonly Note[]> = {
  // Sakelar, relai di dalam casing, tabung monitornya yang menyambar, lalu kipas dan hard disk yang mulai berputar.
  power: [
    tick(0, 900, 0.5),
    tick(0.05, 260, 0.6),
    { at: 0.2, pitch: 64, slideTo: 47, length: 0.42, wave: 'sine', loudness: 0.95 },
    hiss(0.2, 0.5, 5200, 7600, 0.16, 0.004, 0.6),
    hiss(0.06, 2.3, 170, 460, 0.42, 0.7, 0.9),
    { at: 0.12, pitch: 74, slideTo: 186, length: 1.9, wave: 'sine', loudness: 0.24, rise: 0.6 },
    { at: 0.12, pitch: 296, slideTo: 744, length: 1.7, wave: 'sine', loudness: 0.035, rise: 0.8 },
  ],
  boot: [
    // Bip tanda siap, lalu hard disk membaca.
    { at: 0.6, pitch: 988, length: 0.14, wave: 'square', loudness: 0.12 },
    ...[0.86, 0.92, 1, 1.07, 1.13, 1.2, 1.26, 1.45, 1.5, 1.57].map((at, i) => tick(at, i % 2 ? 320 : 240, 0.24)),
    // Terbang: angin yang lewat, dan nada rendah di bawahnya.
    hiss(FLY - 0.1, 2.5, 240, 1500, 0.34, 0.75, 0.55),
    hiss(FLY + 0.2, 2.2, 900, 240, 0.2, 0.9, 0.7),
    { at: FLY, pitch: 49, length: 3.6, wave: 'sine', loudness: 0.55, rise: 0.8 },
    ...pad(FLY + 0.05, 146.83, 3.4, 0.17, 0.8),
    ...pad(FLY + 0.25, 196, 3.3, 0.14, 0.9),
    ...pad(FLY + 0.55, 293.66, 3.2, 0.11, 0.8),
    // Tulisannya terkumpul: satu nada kaca tiap beberapa huruf, makin rapat.
    ...RISING.flatMap((pitch, i) => glass(GATHER + (FORMED - GATHER) * (i / RISING.length) ** 0.8, pitch, 0.9, 0.13)),
    // Utuh dan berkilau.
    ...bell(FORMED, 392, 2.6, 0.3),
    ...bell(FORMED + 0.02, 587.33, 2.6, 0.24),
    ...glass(FORMED + 0.05, 1174.66, 2.8, 0.2),
    ...glass(FORMED + 0.16, 1479.98, 2.6, 0.15),
    ...glass(FORMED + 0.27, 2349.32, 2.4, 0.09),
    hiss(FORMED, 1.5, 6200, 9000, 0.05, 0.12, 1.4),
  ],
  // Akor naik: G, D, A, B. Dua nada terakhir berbunyi saat mataharinya sudah di atas cakrawala.
  login: [
    ...bell(0, 392, 1.6),
    ...bell(0.14, 587.33, 1.5),
    ...bell(0.28, 880, 1.4),
    ...bell(0.46, 987.77, 1.6),
    ...pad(0.3, 196, 2.8, 0.12, 0.9),
    ...bell(1.35, 783.99, 1.8),
    ...bell(1.5, 1174.66, 1.9),
  ],
  click: [tick(0, 1400)],
  // Kembali: klik yang turun, dengan hembusan pendek seperti lembaran yang dibalik.
  back: [tick(0, 1250, 0.4), tick(0.06, 820, 0.3), hiss(0.01, 0.12, 2600, 900, 0.1, 0.012)],
  // Sakelar lampu meja: per di dalamnya berbunyi dua kali.
  lamp: [tick(0, 620), tick(0.045, 410)],
  // Roda gigi jam dinding yang diputar cepat, lalu melambat lagi.
  clock: Array.from({ length: 22 }, (_, i) => tick(2.5 * (0.5 - Math.asin(1 - (2 * (i + 0.5)) / 22) / Math.PI), i % 2 ? 1500 : 1150)),
  // Dua nada naik, dan satu nada rendah yang pendek.
  right: [...bell(0, 783.99, 0.5), ...bell(0.09, 1174.66, 0.8)],
  wrong: [{ at: 0, pitch: 294, slideTo: 247, length: 0.22, wave: 'triangle', loudness: 0.4 }],
  // Pesawat lewat, dan medali yang diterima.
  plane: [hiss(0, 1.15, 420, 1500, 0.3, 0.45, 0.7), { at: 0, pitch: 98, slideTo: 147, length: 1.1, wave: 'triangle', loudness: 0.12 }],
  medal: [523.25, 659.25, 783.99, 1046.5].flatMap((pitch, i) => bell(i * 0.12, pitch, i === 3 ? 1.8 : 0.7)),
  // Cincin yang dilewati pesawat, dan gemuruh gempa besar.
  ring: [...bell(0, 1046.5, 0.35), ...bell(0.07, 1567.98, 0.6)],
  quake: [hiss(0, 1.5, 60, 130, 0.5, 0.2, 0.9), { at: 0, pitch: 46, slideTo: 33, length: 1.4, wave: 'triangle', loudness: 0.5 }],
  // Akor yang sama, turun, lalu kipasnya melambat.
  shutdown: [
    ...bell(0, 987.77, 0.9),
    ...bell(0.2, 587.33, 1),
    ...bell(0.42, 392, 1.3),
    hiss(0.3, 1.8, 420, 130, 0.26, 0.05, 0.9),
  ],
  // Kainnya bergeser, dan kaitnya berbunyi kecil-kecil di rel.
  /** Ikan yang menembus kaca monitornya: percikan kecil, lalu setetes. */
  dip: [hiss(0, 0.2, 2400, 700, 0.14, 0.012), { at: 0.05, pitch: 420, slideTo: 980, length: 0.09, wave: 'sine', loudness: 0.22 }, { at: 0.17, pitch: 620, slideTo: 1350, length: 0.07, wave: 'sine', loudness: 0.13 }],
  curtain: [
    hiss(0, 0.62, 900, 2300, 0.5, 0.16, 0.6),
    hiss(0.35, 0.6, 1700, 520, 0.34, 0.12, 0.6),
    ...[0.05, 0.13, 0.2, 0.26, 0.33, 0.39, 0.47, 0.56, 0.68, 0.8].map((at, i) => tick(at, 2600 + (i % 3) * 420, 0.055)),
  ],
  // Kumparan tabungnya: dengung keras yang cepat habis.
  degauss: [
    { at: 0, pitch: 50, length: 1.3, wave: 'sawtooth', loudness: 0.3 },
    { at: 0, pitch: 100, length: 1.1, wave: 'square', loudness: 0.16 },
    { at: 0, pitch: 78, slideTo: 41, length: 0.55, wave: 'sine', loudness: 1 },
    hiss(0, 0.16, 1800, 300, 0.5, 0.002, 0.5),
    tick(1.12, 520, 0.3),
  ],
  mouse: [tick(0, 1900, 0.3), tick(0.07, 1500, 0.2)],
  // Satu gerigi jam dinding yang diputar tangan.
  gear: [tick(0, 1500, 0.2), tick(0.016, 1150, 0.12)],
  // Aurora yang tersentuh: beberapa nada kaca di atas angin yang jauh.
  aurora: [
    hiss(0, 2.2, 500, 1300, 0.12, 0.6, 1),
    ...glass(0, 587.33, 1.8, 0.16),
    ...glass(0.13, 880, 1.7, 0.13),
    ...glass(0.27, 1318.51, 1.7, 0.1),
    ...glass(0.44, 1760, 1.6, 0.07),
  ],
};
