/** Tempat yang punya foto satelit dekat untuk Jelajah Bumi. Fotonya dibuat scripts/citra.mjs. */
export interface Scene {
  lat: number;
  lon: number;
  /** Lebar ketiga fotonya dalam derajat, dari yang terluas. Tingginya sama. */
  wide: readonly [number, number, number];
}

export const SCENES = {
  depok: { lat: -6.386, lon: 106.815, wide: [7, 1.1, 0.11] },
  semarang: { lat: -7.03, lon: 110.42, wide: [7, 1.1, 0.11] },
  slawi: { lat: -6.985, lon: 109.14, wide: [7, 1.1, 0.11] },
  krakatau: { lat: -6.102, lon: 105.423, wide: [7, 1.1, 0.13] },
  bromo: { lat: -7.942, lon: 112.953, wide: [7, 1.1, 0.13] },
  tambora: { lat: -8.247, lon: 118, wide: [7, 1.1, 0.13] },
  toba: { lat: 2.64, lon: 98.85, wide: [7, 1.02, 0.5] },
  wayag: { lat: 0.165, lon: 130.035, wide: [7, 1.1, 0.13] },
  fuji: { lat: 35.361, lon: 138.727, wide: [7, 1.1, 0.13] },
  uluru: { lat: -25.345, lon: 131.036, wide: [7, 1.1, 0.1] },
  palm: { lat: 25.117, lon: 55.135, wide: [7, 1.1, 0.1] },
  venesia: { lat: 45.434, lon: 12.339, wide: [7, 1.1, 0.12] },
  giza: { lat: 29.9765, lon: 31.1325, wide: [7, 1.1, 0.055] },
  richat: { lat: 21.124, lon: -11.402, wide: [7, 1.4, 0.5] },
  manaus: { lat: -3.13, lon: -59.93, wide: [7, 1.2, 0.3] },
} as const satisfies Record<string, Scene>;

export type SceneId = keyof typeof SCENES;

/** Yang dipilih karena indah dari atas, urut dari yang terdekat ke Jakarta. */
export const WONDERS = ['krakatau', 'bromo', 'tambora', 'toba', 'wayag', 'uluru', 'fuji', 'palm', 'giza', 'venesia', 'richat', 'manaus'] as const satisfies readonly SceneId[];

/** Tempat berfoto dekat yang memuat titik ini, jika ada. */
export function sceneAt(lat: number, lon: number): SceneId | undefined {
  return (Object.keys(SCENES) as SceneId[]).find((id) => {
    const { wide, ...centre } = SCENES[id];
    return Math.abs(lat - centre.lat) < wide[2] / 2 && Math.abs(lon - centre.lon) < wide[2] / 2;
  });
}
