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
  /** Nada kedua yang menggetarkan nada ini, seperti di kartu suara lama: `ratio` kali tingginya, sekuat `depth`, lalu hilang selama `fade` detik. */
  fm?: { ratio: number; depth: number; fade: number };
  /** Nada di atas sekian Hz diredam, dan terbuka sampai `to` selagi nadanya mengembang. */
  soft?: { from: number; to: number };
}

/** Disusun dari nada di file ini. */
export type Tune =
  | 'power' | 'boot' | 'login' | 'click' | 'back' | 'shutdown' | 'sleep' | 'wake' | 'lamp' | 'clock' | 'right' | 'wrong'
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

/** Piano listrik dan lonceng dari kartu suara tahun 90-an: satu nada menggetarkan nada lain. */
const keys = (at: number, pitch: number, length: number, loudness = 0.34): Note[] => [
  { at, pitch, length, wave: 'sine', loudness, fm: { ratio: 1, depth: 1.1, fade: length * 0.45 } },
  { at, pitch: pitch * 1.004, length: length * 0.8, wave: 'sine', loudness: loudness * 0.45, fm: { ratio: 14, depth: 0.32, fade: 0.16 } },
];
const chime = (at: number, pitch: number, length: number, loudness: number): Note[] => [
  { at, pitch, length, wave: 'sine', loudness, fm: { ratio: 3.5, depth: 1.7, fade: length * 0.6 } },
];

/** Alat gesek tiruan yang mengembang: tiga gigi gergaji yang sedikit sumbang, diredam seperti pita kaset. */
const strings = (at: number, pitch: number, length: number, loudness: number, rise: number): Note[] =>
  [0.9945, 1, 1.0055].map((off) => ({ at, pitch: pitch * off, length, wave: 'sawtooth', loudness: loudness / 2, rise, soft: { from: 420, to: 2100 } }));

/** Gema yang sama dua kali, makin pelan. */
const echo = (notes: Note[], apart: number): Note[] => [
  ...notes,
  ...[1, 2].flatMap((turn) => notes.map((note) => ({ ...note, at: note.at + apart * turn, loudness: note.loudness * 0.3 ** turn }))),
];

/** Kepala disket yang mencari jalurnya: dengung pendek dari motornya. */
const seek = (at: number, pitch: number, length: number): Note => ({ at, pitch, length, wave: 'square', loudness: 0.2, rise: 0.008, soft: { from: 700, to: 500 } });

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
    // Trafonya mendengung sebentar.
    { at: 0.05, pitch: 100, length: 0.3, wave: 'sawtooth', loudness: 0.16, soft: { from: 900, to: 300 } },
    tick(0.05, 260, 0.6),
    { at: 0.2, pitch: 64, slideTo: 47, length: 0.42, wave: 'sine', loudness: 0.95 },
    hiss(0.2, 0.5, 5200, 7600, 0.16, 0.004, 0.6),
    hiss(0.06, 2.3, 170, 460, 0.42, 0.7, 0.9),
    { at: 0.12, pitch: 74, slideTo: 186, length: 1.9, wave: 'sine', loudness: 0.24, rise: 0.6 },
    { at: 0.12, pitch: 296, slideTo: 744, length: 1.7, wave: 'sine', loudness: 0.035, rise: 0.8 },
  ],
  boot: [
    // Bip dari pengeras suara kecil di casingnya, disket yang dibaca, lalu hard disk.
    { at: 0.6, pitch: 1000, length: 0.16, wave: 'square', loudness: 0.12, rise: 0.002 },
    seek(0.8, 82, 0.1),
    seek(0.93, 82, 0.1),
    seek(1.06, 123, 0.17),
    ...[0.86, 0.92, 1, 1.07, 1.13, 1.2, 1.26, 1.45, 1.5, 1.57].map((at, i) => tick(at, i % 2 ? 320 : 240, 0.2)),
    // Terbang: angin yang lewat, dan akor yang mengembang di bawahnya.
    hiss(FLY - 0.1, 2.5, 240, 1500, 0.26, 0.75, 0.55),
    { at: FLY, pitch: 49, length: 3.6, wave: 'sine', loudness: 0.5, rise: 0.8 },
    ...strings(FLY + 0.05, 98, 3.6, 0.2, 1.1),
    ...strings(FLY + 0.15, 196, 3.5, 0.16, 1.2),
    ...strings(FLY + 0.3, 293.66, 3.4, 0.13, 1.2),
    ...strings(FLY + 0.6, 440, 3.1, 0.08, 1),
    // Tulisannya terkumpul: satu denting tiap beberapa huruf, makin rapat.
    ...RISING.flatMap((pitch, i) => chime(GATHER + (FORMED - GATHER) * (i / RISING.length) ** 0.8, pitch, 0.7, 0.1)),
    // Utuh: akor piano listrik yang dipetik dari bawah.
    ...[196, 293.66, 392, 493.88, 587.33, 880].flatMap((pitch, i) => keys(FORMED + i * 0.035, pitch, 2.6, 0.2)),
    ...chime(FORMED + 0.24, 1174.66, 2.6, 0.12),
    ...strings(FORMED, 587.33, 2.6, 0.08, 0.3),
  ],
  // Akor naik: G, D, A, B. Dua nada terakhir berbunyi saat mataharinya sudah di atas cakrawala.
  login: [
    ...echo([...keys(0, 392, 1.7), ...keys(0.14, 587.33, 1.6), ...keys(0.28, 880, 1.5), ...keys(0.46, 987.77, 1.7)], 0.31),
    ...strings(0.1, 98, 3.4, 0.2, 0.8),
    ...strings(0.2, 196, 3.3, 0.18, 0.9),
    ...strings(0.35, 293.66, 3.2, 0.15, 0.9),
    ...strings(0.55, 493.88, 3, 0.1, 0.9),
    ...keys(1.35, 783.99, 1.9),
    ...keys(1.5, 1174.66, 2),
    ...chime(1.5, 1174.66, 2, 0.12),
    ...chime(1.66, 1760, 1.8, 0.06),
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
    ...keys(0, 987.77, 1),
    ...keys(0.2, 587.33, 1.1),
    ...keys(0.42, 392, 1.5),
    ...strings(0, 196, 1.9, 0.16, 0.15),
    ...strings(0, 293.66, 1.7, 0.12, 0.15),
    hiss(0.3, 1.8, 420, 130, 0.26, 0.05, 0.9),
  ],
  // Tidur: dua nada turun, tabungnya padam, lalu kipasnya melambat sampai diam.
  sleep: [
    ...keys(0, 587.33, 1.1, 0.28),
    ...keys(0.24, 392, 1.6, 0.28),
    ...strings(0, 196, 1.5, 0.12, 0.2),
    tick(1.55, 420, 0.4),
    hiss(1.55, 0.18, 6200, 1800, 0.1, 0.004, 0.6),
    hiss(0.3, 2.1, 380, 110, 0.2, 0.05, 0.9),
  ],
  // Bangun: relai dan tabungnya menyambar, hard disk berputar, lalu dua nada yang sama naik lagi.
  wake: [
    tick(0, 700, 0.5),
    tick(0.05, 260, 0.5),
    { at: 0.12, pitch: 64, slideTo: 47, length: 0.36, wave: 'sine', loudness: 0.7 },
    hiss(0.12, 0.4, 5200, 7600, 0.12, 0.004, 0.6),
    hiss(0.1, 1.7, 170, 420, 0.24, 0.5, 0.9),
    ...[0.34, 0.41, 0.5, 0.56].map((at, i) => tick(at, i % 2 ? 320 : 240, 0.16)),
    ...keys(0.8, 392, 1.4, 0.26),
    ...keys(1.02, 587.33, 1.7, 0.28),
    ...strings(0.8, 196, 1.7, 0.12, 0.4),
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
