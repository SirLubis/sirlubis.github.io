/** Penerbangan di atas pemandangan 3D. Satuannya kilometer: x ke timur, y ke atas, z ke selatan. */
export interface Spot3 {
  x: number;
  y: number;
  z: number;
}

export interface Plane extends Spot3 {
  /** Arah kompas dalam radian: 0 ke utara, makin besar ke kanan. */
  yaw: number;
  pitch: number;
  /** Miringnya: positif berarti sayap kanan turun. */
  bank: number;
}

export interface Ring extends Spot3 {
  yaw: number;
}

/** Ketinggian tanah dalam kilometer di titik itu. */
export type Ground = (x: number, z: number) => number;

/** Tanah dibuat lebih tinggi dari aslinya, seperti peta timbul, supaya bentuknya terbaca. */
export const LIFT = 1.25;
export const RINGS = 8;
/** Jari-jari lubang cincinnya, dan kecepatannya tiap detik, untuk tempat selebar 14,4 km. */
export const [RING, SPEED] = [0.34, 0.46];
/** Setengah panjang pesawatnya. */
export const SIZE = 0.08;

export const forward = ({ yaw, pitch }: Pick<Plane, 'yaw' | 'pitch'>): Spot3 => ({ x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });

/** Titik di pesawatnya: ke sayap kanan, ke atas, lalu ke ekor, dalam satuan setengah panjangnya. */
export function onPlane({ x, y, z, yaw, pitch, bank }: Plane, size: number, [right, up, back]: readonly [number, number, number]): Spot3 {
  const nose = forward({ yaw, pitch });
  const [ex, ez] = [Math.cos(yaw), Math.sin(yaw)];
  const lid = { x: -ez * nose.y, y: ez * nose.x - ex * nose.z, z: ex * nose.y };
  const [c, s] = [Math.cos(bank), Math.sin(bank)];
  const [a, b] = [right * c + up * s, up * c - right * s];
  return { x: x + (ex * a + lid.x * b - nose.x * back) * size, y: y + (lid.y * b - nose.y * back) * size, z: z + (ez * a + lid.z * b - nose.z * back) * size };
}

/** Sejauh mana titiknya masih di petak itu, 1 di tengah sampai 0 di tepinya. Sama dengan `edge` di relief-view.ts. */
function inside(x: number, z: number, half: { x: number; z: number }): number {
  const share = Math.min(1, Math.max(0, (0.985 - Math.max(Math.abs(x / half.x), Math.abs(z / half.z))) / 0.125));
  return share * share * (3 - 2 * share);
}

/** Ketinggian dari petak yang bertumpuk, dari yang terdekat ke yang terjauh. Di tepinya bercampur, jadi tidak ada undakan. */
export function groundOf(heights: readonly Float32Array[], sides: readonly number[], halves: readonly { x: number; z: number }[]): Ground {
  const grounds = heights.map((part, i) => patch(part, sides[i]!, halves[i]!));
  return (x, z) => {
    let [high, left] = [0, 1];
    for (let i = 0; i < grounds.length && left > 0; i++) {
      const share = i === grounds.length - 1 ? left : left * inside(x, z, halves[i]!);
      if (share > 0) high += grounds[i]!(x, z) * share;
      left -= share;
    }
    return high;
  };
}

/** Membaca satu petak ketinggian (meter), baris pertama di utara. `half`: setengah lebar dan setengah tinggi petaknya. */
function patch(heights: Float32Array, side: number, half: { x: number; z: number }): Ground {
  const share = (value: number, most: number) => Math.min(side - 1.001, Math.max(0, ((value / most + 1) / 2) * side - 0.5));
  return (x, z) => {
    const [across, down] = [share(x, half.x), share(z, half.z)];
    const [i, j] = [Math.floor(across), Math.floor(down)];
    const [fx, fy] = [across - i, down - j];
    const at = (a: number, b: number) => heights[(j + b) * side + i + a]!;
    return (((at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy) / 1000) * LIFT;
  };
}

/** Cincin-cincin yang mengitari puncaknya, makin lama makin dekat. `scale`: 1 untuk tempat selebar 14,4 km. */
export function course(ground: Ground, scale: number): Ring[] {
  const spots = Array.from({ length: RINGS }, (_, i) => {
    const turn = Math.PI * (1 + 0.235 * (i + 1));
    const far = scale * (4.6 - 0.24 * i + (i % 2 ? 0.45 : 0));
    return { x: Math.sin(turn) * far, z: -Math.cos(turn) * far };
  });
  let before = -Infinity;
  return spots.map(({ x, z }, i) => {
    const next = spots[i + 1] ?? { x: 0, z: 0 };
    // Tidak ada lereng di antara cincin ini dan cincin berikutnya.
    const highest = Math.max(...[0, 0.25, 0.5, 0.75].map((share) => ground(x + (next.x - x) * share, z + (next.z - z) * share)));
    const y = Math.max(highest + scale * (0.5 + (i % 3) * 0.14), before - 0.7 * scale);
    before = y;
    const last = spots[i - 1] ?? { x: x + 0.4 * (x - next.x), z: z + 0.4 * (z - next.z) };
    return { x, y, z, yaw: Math.atan2(next.x - last.x, last.z - next.z) };
  });
}

/** Mulai di belakang cincin pertama, menghadap ke sana. */
export function runway([first]: Ring[], ground: Ground, scale: number): Plane {
  const back = 2.6 * scale;
  const [x, z] = [first!.x - Math.sin(first!.yaw) * back, first!.z + Math.cos(first!.yaw) * back];
  return { x, z, y: Math.max(first!.y, ground(x, z) + 0.4 * scale), yaw: first!.yaw, pitch: 0, bank: 0 };
}

/** Pesawatnya `seconds` kemudian. `right` dan `up`: kemudinya, -1 sampai 1. Tanah tidak pernah tertabrak: pesawatnya terangkat. */
export function steer(plane: Plane, right: number, up: number, seconds: number, ground: Ground, scale: number): Plane {
  const ease = (rate: number) => 1 - Math.exp(-seconds * rate);
  const bank = plane.bank + (right * 0.95 - plane.bank) * ease(3.4);
  const yaw = plane.yaw + bank * 0.78 * seconds;
  let pitch = plane.pitch + (up * 0.62 - plane.pitch) * ease(3.2);
  const ahead = forward({ yaw, pitch });
  const go = SPEED * scale * seconds;
  const [x, z] = [plane.x + ahead.x * go, plane.z + ahead.z * go];
  let y = plane.y + ahead.y * go;
  const low = Math.max(ground(x, z), ground(x + ahead.x * 0.3 * scale, z + ahead.z * 0.3 * scale)) + 0.13 * scale;
  if (y < low) {
    y += (low - y) * ease(6);
    y = Math.max(y, ground(x, z) + 0.05 * scale);
    pitch = Math.max(pitch, 0.12);
  }
  return { x, y, z, yaw, pitch, bank };
}

/** Cincinnya sudah dilewati di antara kedua letak itu: `in` lewat lubangnya, `out` di luarnya, atau belum. */
export function crossed(from: Spot3, to: Spot3, ring: Ring, scale: number): 'in' | 'out' | null {
  const [nx, nz] = [Math.sin(ring.yaw), -Math.cos(ring.yaw)];
  const side = (at: Spot3) => (at.x - ring.x) * nx + (at.z - ring.z) * nz;
  const [a, b] = [side(from), side(to)];
  if (a > 0 || b <= 0) return null;
  const share = a / (a - b);
  const away = Math.hypot(from.x + (to.x - from.x) * share - ring.x, from.y + (to.y - from.y) * share - ring.y, from.z + (to.z - from.z) * share - ring.z);
  return away < RING * scale ? 'in' : 'out';
}

export interface Cloud extends Spot3 {
  /** Setengah lebarnya. Tingginya sekitar setengah dari itu. */
  size: number;
  flip: boolean;
}

/** Awan di sekeliling jalur cincinnya: dekat dilewati, tetapi tidak menutupi cincinnya. */
export function cloudsOver(rings: Ring[], ground: Ground, scale: number): Cloud[] {
  // Acak yang selalu sama untuk tempat yang sama, dan berbeda di tiap tempat.
  let seed = 11 + Math.round(Math.abs(rings[0]!.y) * 1000);
  const pick = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const middle = rings.reduce((sum, ring) => sum + ring.y, 0) / rings.length;
  const path = rings.flatMap((ring, i) => {
    const next = rings[i + 1] ?? ring;
    return [0, 0.25, 0.5, 0.75].map((share) => ({ x: ring.x + (next.x - ring.x) * share, z: ring.z + (next.z - ring.z) * share }));
  });
  const clouds: Cloud[] = [];
  for (let i = 0; i < 90 && clouds.length < 20; i++) {
    const [turn, far, size] = [pick() * Math.PI * 2, scale * (1.2 + 13 * pick() ** 0.8), scale * (0.5 + 0.9 * pick())];
    const [x, z, flip] = [Math.sin(turn) * far, Math.cos(turn) * far, pick() > 0.5];
    const y = Math.max(middle + scale * (0.1 + 1.1 * pick()), ground(x, z) + size * 0.75);
    if (path.some((spot) => Math.hypot(spot.x - x, spot.z - z) < size * 1.15)) continue;
    if (clouds.some((other) => Math.hypot(other.x - x, other.z - z) < size + other.size)) continue;
    clouds.push({ x, y, z, size, flip });
  }
  return clouds;
}

/** Medali untuk banyaknya cincin yang dilewati. */
export const medalOf = (rings: number): 'emas' | 'perak' | 'perunggu' | null => (rings >= RINGS ? 'emas' : rings >= 6 ? 'perak' : rings >= 4 ? 'perunggu' : null);
