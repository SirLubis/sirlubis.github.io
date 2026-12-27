import type { Color, Mood } from './daylight';

/** Banyaknya baris kain yang dihitung, dari rel (0) sampai ujung bawahnya. */
export const ROWS = 12;

/** Relnya mengikuti tangan: secepat apa, dan paling cepat berapa bagian per detik. */
const PULL = 9;
const FASTEST = 1.2;
/** Ayunan tiap baris terhadap relnya, dalam radian per detik: makin ke bawah makin lambat. */
const [QUICK, SLOW] = [34, 6.2];
/** 1 langsung berhenti, 0 berayun terus. */
const DAMP = 0.5;
/** Satu langkah hitungan, dan paling lama yang disusul sekaligus. */
const STEP = 1 / 240;
const MOST = 0.1;

/**
 * Kain gorden yang ditarik sepanjang relnya. `shut`: seberapa tertutup tiap barisnya, 0 sampai 1. Bagian bawahnya
 * menyusul dan berayun, jadi bisa sedikit lewat.
 */
export function createDrape() {
  const shut = new Float32Array(ROWS);
  const speed = new Float32Array(ROWS);
  let calm = true;

  return {
    shut: shut as Readonly<Float32Array>,

    /** Sudah diam di tempatnya. */
    get calm(): boolean {
      return calm;
    },

    step(ms: number, target: number): void {
      for (let left = Math.min(MOST, ms / 1000); left > 0; left -= STEP) {
        const pull = Math.max(-FASTEST, Math.min(FASTEST, (target - shut[0]!) * PULL));
        // Tangan tidak langsung cepat.
        speed[0]! += (pull - speed[0]!) * Math.min(1, 14 * STEP);
        shut[0]! += speed[0]! * STEP;
        for (let row = 1; row < ROWS; row++) {
          const swing = QUICK * (SLOW / QUICK) ** Math.sqrt(row / (ROWS - 1));
          speed[row]! += ((shut[0]! - shut[row]!) * swing - speed[row]! * 2 * DAMP) * swing * STEP;
          shut[row]! += speed[row]! * STEP;
        }
      }
      calm = shut.every((value, row) => Math.abs(value - target) < 0.0006 && Math.abs(speed[row]!) < 0.003);
      if (calm) this.rest(target);
    },

    /** Langsung di tempatnya, tanpa gerakan. */
    rest(target: number): void {
      shut.fill(target);
      speed.fill(0);
      calm = true;
    },
  };
}

const less = ([r, g, b]: Color, keep: Color, shut: number): Color => [
  r * (1 - shut * (1 - keep[0])),
  g * (1 - shut * (1 - keep[1])),
  b * (1 - shut * (1 - keep[2])),
];

/** Cahaya di ruangan kalau gordennya tertutup sejauh `shut`. Yang menembus kainnya tinggal sedikit, dan lebih hangat. */
export function dimmed(mood: Mood, shut: number): Mood {
  if (shut <= 0) return mood;
  const by = Math.min(1, shut);
  return {
    ...mood,
    window: less(mood.window, [0.2, 0.18, 0.155], by),
    bounce: less(mood.bounce, [0.27, 0.25, 0.225], by),
    dim: Math.max(mood.dim, 0.52 * by),
  };
}
