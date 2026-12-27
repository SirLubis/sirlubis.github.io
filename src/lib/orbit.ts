/** Penerbangan di layar menyala, dalam milidetik sejak tombol Power ditekan. */
export const FLIGHT_AT = 1200;
export const FLIGHT_MS = 1750;
/** Turunnya kamera ke danau, setelah layar login tampil. */
export const LAND_MS = 1050;

/** Tinggi kamera dalam jari-jari Bumi: saat berangkat, saat login mulai tampil, dan di permukaan danaunya. */
const [HIGH, CRUISE, LOW] = [0.42, 0.15, 0.0004];
/** Berangkat dari Laut Banda ke arah barat, sekian derajat bujur per detik. */
const [EAST, SPEED] = [129, 7];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => clamp(value) ** 2 * (3 - 2 * clamp(value));

export interface Orbit {
  /** Tinggi kamera, dalam jari-jari Bumi. */
  high: number;
  /** Bujur di bawah kameranya. */
  east: number;
  /** Bujur batas siang dan malam. Di sebelah baratnya malam. */
  night: number;
  /** Letak tepi Bumi, dalam bagian tinggi layarnya dari atas. */
  limb: number;
  /** 0 masih terbang, 1 sudah di danaunya. */
  landed: number;
  /** Tembus pandangnya gambar ini di atas danau. */
  shown: number;
}

const eastAt = (ms: number) => EAST - (SPEED * (ms - FLIGHT_AT)) / 1000;

/** Selama menyala: dari siang di atas laut, menyusul malam yang datang dari depan. */
export function flight(ms: number): Orbit {
  const share = clamp((ms - FLIGHT_AT) / FLIGHT_MS);
  const turn = smooth(share);
  return {
    high: HIGH * (CRUISE / HIGH) ** turn,
    east: eastAt(ms),
    night: 84 + 40 * share ** 1.25,
    limb: 0.56 * turn - 0.06,
    landed: 0,
    shown: 1,
  };
}

/** Setelah itu kameranya turun, `ms` sejak login tampil. `waited`: terbangnya lebih lama dari biasanya. Lengkung Bumi mendatar menjadi cakrawala danau. */
export function landing(ms: number, waited = 0): Orbit {
  const landed = smooth(ms / (LAND_MS * 0.85));
  return {
    ...flight(FLIGHT_AT + FLIGHT_MS),
    high: CRUISE * (LOW / CRUISE) ** landed,
    east: eastAt(FLIGHT_AT + FLIGHT_MS + waited + ms),
    night: 124 + (ms / 1000) * 34,
    landed,
    shown: 1 - smooth((ms / LAND_MS - 0.48) / 0.52),
  };
}
