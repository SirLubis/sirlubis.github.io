/** Titik yang menghadap pengunjung, dalam derajat. */
export interface View {
  lon: number;
  lat: number;
  /** Seberapa dekat. 1: seluruh bola terlihat. */
  zoom?: number;
}

export const INDONESIA: View = { lon: 116, lat: -3 };

const RADIANS = Math.PI / 180;

/** Letak sebuah tempat di bola: -1..1 dari tengah, `y` ke atas. `null` jika ada di sisi belakang atau di luar bola. */
export function project(lat: number, lon: number, view: View): { x: number; y: number } | null {
  const [phi, lambda, tilt] = [lat * RADIANS, (lon - view.lon) * RADIANS, view.lat * RADIANS];
  const up = Math.sin(phi);
  const forward = Math.cos(phi) * Math.cos(lambda);
  if (up * Math.sin(tilt) + forward * Math.cos(tilt) <= 0) return null;
  const zoom = view.zoom ?? 1;
  const x = Math.cos(phi) * Math.sin(lambda) * zoom;
  const y = (up * Math.cos(tilt) - forward * Math.sin(tilt)) * zoom;
  return Math.hypot(x, y) > 1 ? null : { x, y };
}

/** Bujur di -180 sampai 180. */
const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Memutar pandangan sekian derajat. Kutub tidak bisa terlewati, supaya bola tidak pernah terbalik. */
export function rotate(view: View, lon: number, lat: number): View {
  return {
    ...view,
    lon: wrap(view.lon + lon),
    lat: Math.max(-60, Math.min(60, view.lat + lat)),
  };
}

/** Pandangan setelah bola berjari-jari `radius` diseret sejauh `dx`, `dy` piksel. */
export function turn(view: View, dx: number, dy: number, radius: number): View {
  const reach = radius * (view.zoom ?? 1) * RADIANS;
  // Bujur makin rapat ke arah kutub, jadi putarannya makin banyak.
  return rotate(view, -dx / reach / Math.cos(view.lat * RADIANS), dy / reach);
}

/** Pandangan di antara dua pandangan. `share` 0 sampai 1. */
export function fly(from: View, to: View, share: number): View {
  if (share <= 0) return from;
  if (share >= 1) return to;
  const [near, far] = [from.zoom ?? 1, to.zoom ?? 1];
  return {
    lon: wrap(from.lon + wrap(to.lon - from.lon) * share),
    lat: from.lat + (to.lat - from.lat) * share,
    // Dikalikan, bukan ditambah, supaya mendekatnya terasa rata.
    zoom: near * (far / near) ** share,
  };
}

/** Lebar pandangan dalam radian saat `zoom` 1. */
const SPAN = 2.44;

/**
 * Perjalanan yang mulus dari satu pandangan ke pandangan lain, sedekat apa pun: naik secukupnya, melintas, lalu turun
 * (van Wijk dan Nuij, 2003). `length` panjang perjalanannya seperti yang terasa di mata.
 */
export function flight(from: View, to: View): { length: number; at(share: number): View } {
  const [start, end] = [SPAN / (from.zoom ?? 1), SPAN / (to.zoom ?? 1)];
  const [east, north] = [wrap(to.lon - from.lon), to.lat - from.lat];
  const away = Math.hypot(east * Math.cos(((from.lat + to.lat) / 2) * RADIANS), north) * RADIANS;
  const top = Math.min(0.9, from.zoom ?? 1, to.zoom ?? 1);
  const bend = 1.4;
  const near = away < start * 1e-3;
  const slope = (wide: number, sign: number) => -Math.asinh((end * end - start * start + sign * bend ** 4 * away * away) / (2 * wide * bend * bend * away));
  const [first, last] = near ? [0, 0] : [slope(start, 1), slope(end, -1)];
  const length = near ? Math.abs(Math.log(end / start)) / bend : (last - first) / bend;
  return {
    length,
    at(share) {
      if (share <= 0) return from;
      if (share >= 1) return to;
      const step = bend * length * share + first;
      const wide = near ? start * (end / start) ** share : (start * Math.cosh(first)) / Math.cosh(step);
      const passed = near ? share : (start * (Math.cosh(first) * Math.tanh(step) - Math.sinh(first))) / (bend * bend * away);
      return { lon: wrap(from.lon + east * passed), lat: from.lat + north * passed, zoom: Math.max(top, SPAN / wide) };
    },
  };
}

/** Kebalikan `project`: tempat di titik `x`, `y` bola berjari-jari 1, atau `null` di luar bolanya. */
export function locate(x: number, y: number, view: View): Point | null {
  const depth = 1 - x * x - y * y;
  if (depth < 0) return null;
  const [front, tilt] = [Math.sqrt(depth), view.lat * RADIANS];
  const [up, forward] = [y * Math.cos(tilt) + front * Math.sin(tilt), front * Math.cos(tilt) - y * Math.sin(tilt)];
  return { lat: Math.atan2(up, Math.hypot(x, forward)) / RADIANS, lon: wrap(view.lon + Math.atan2(x, forward) / RADIANS) };
}

export interface Point {
  lat: number;
  lon: number;
}

/** Titik di tepat sisi lain Bumi. */
export const opposite = ({ lat, lon }: Point): Point => ({ lat: -lat, lon: wrap(lon + 180) });

const EARTH_KM = 6371;
const toVector = ({ lat, lon }: Point) => {
  const [a, b] = [lat * RADIANS, lon * RADIANS];
  return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)] as const;
};

/** Jalur terpendek di permukaan bola: jaraknya, dan `count` + 1 titik di sepanjangnya. */
export function shortest(from: Point, to: Point, count = 64): { km: number; points: Point[] } {
  const [a, b] = [toVector(from), toVector(to)];
  const cross = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
  const angle = Math.atan2(cross, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
  const points = Array.from({ length: count + 1 }, (_, i) => {
    const share = i / count;
    if (angle < 1e-9 || share === 0) return from;
    const [p, q] = [Math.sin((1 - share) * angle) / Math.sin(angle), Math.sin(share * angle) / Math.sin(angle)];
    const [x, y, z] = [0, 1, 2].map((k) => a[k]! * p + b[k]! * q) as [number, number, number];
    return { lat: Math.atan2(z, Math.hypot(x, y)) / RADIANS, lon: Math.atan2(y, x) / RADIANS };
  });
  return { km: angle * EARTH_KM, points };
}

/** Jarak bulat untuk bilah skala (1, 2, atau 5 kali sepuluh) yang tidak lebih lebar dari `most` piksel. */
export function scaleBar(kmPerPixel: number, most: number): { km: number; pixels: number } {
  const widest = kmPerPixel * most;
  const ten = 10 ** Math.floor(Math.log10(widest));
  const km = [5, 2, 1].map((step) => step * ten).find((value) => value <= widest) ?? ten;
  return { km, pixels: km / kmPerPixel };
}

/** Tempat yang mataharinya tepat di atas kepala. Selisihnya kurang dari satu derajat. */
export function sunOver(date: Date): { lat: number; lon: number } {
  const days = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86_400_000;
  const season = (2 * Math.PI * (days - 80)) / 365.24;
  // Jam matahari tidak persis sama dengan jam biasa, paling banyak 16 menit.
  const minutes = 9.87 * Math.sin(2 * season) - 7.53 * Math.cos(season) - 1.5 * Math.sin(season);
  return { lat: 23.44 * Math.sin(season), lon: wrap(180 - (days % 1) * 360 - minutes / 4) };
}
