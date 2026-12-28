import { distanceKm } from './guess';

/** Bentuk satu negara dari src/data-bumi/negara.json. */
export interface Shape {
  /** Bujur dan lintang titik namanya. */
  at: [lon: number, lat: number];
  /** Tiap daratan: bujur dan lintang berselang-seling, dalam sepersepuluh derajat. */
  rings: number[][];
  /** Batasnya diperselisihkan: tetap dipakai untuk menilai, tetapi tidak digambar. */
  hidden?: boolean;
}

/** Kilometer ke daratan negaranya yang terdekat, atau 0 kalau sudah di dalamnya. */
export function kmToNation({ lat, lon }: { lat: number; lon: number }, { rings }: Shape): number {
  // Makin ke kutub, satu derajat bujur makin pendek.
  const shrink = Math.cos((lat * Math.PI) / 180);
  let best = { off: Infinity, lat: 0, lon: 0 };
  for (const ring of rings) {
    // Digeser satu putaran: dari seberang garis tanggal, jalan pendeknya lewat sana.
    for (const turn of [0, -360, 360]) {
      let inside = false;
      for (let i = 0, last = ring.length - 2; i < ring.length; last = i, i += 2) {
        const [ax, ay, bx, by] = [ring[last]! / 10 + turn - lon, ring[last + 1]! / 10 - lat, ring[i]! / 10 + turn - lon, ring[i + 1]! / 10 - lat];
        if (ay > 0 !== by > 0 && ax + (-ay * (bx - ax)) / (by - ay) > 0) inside = !inside;
        const [dx, dy] = [(bx - ax) * shrink, by - ay];
        const share = Math.min(1, Math.max(0, -(ax * shrink * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const [x, y] = [ax + (bx - ax) * share, ay + dy * share];
        const off = Math.hypot(x * shrink, y);
        if (off < best.off) best = { off, lat: lat + y, lon: lon + x };
      }
      if (inside) return 0;
    }
  }
  return distanceKm({ lat, lon }, best);
}

/** Garis luarnya untuk `<path>` di atas peta dunia berukuran 1000 x 500. */
export const outline = ({ rings, hidden }: Shape): string =>
  hidden
    ? ''
    : rings
        .map((ring) => {
          const spots = [];
          for (let i = 0; i < ring.length; i += 2) spots.push(`${((ring[i]! + 1800) / 3.6).toFixed(1)} ${((900 - ring[i + 1]!) / 3.6).toFixed(1)}`);
          return `M${spots.join('L')}Z`;
        })
        .join('');
