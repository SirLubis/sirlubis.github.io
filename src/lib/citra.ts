import type { LocalizedText } from './i18n';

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

/** Foto satelit yang hanya untuk ditebak di Tebak Letak, satu untuk tiap tempat, di src/images/satelit. `wide` lebarnya dalam derajat. */
export const SNAPS: Record<string, { lat: number; lon: number; wide: number; name: LocalizedText }> = {
  santorini: { lat: 36.4, lon: 25.4, wide: 0.24, name: { id: 'Santorini', en: 'Santorini', ja: 'サントリーニ島', zh: '圣托里尼', es: 'Santorini', pt: 'Santorini', hi: 'सैंटोरिनी' } },
  borabora: { lat: -16.505, lon: -151.74, wide: 0.165, name: { id: 'Bora Bora', en: 'Bora Bora', ja: 'ボラボラ島', zh: '波拉波拉岛', es: 'Bora Bora', pt: 'Bora Bora', hi: 'बोरा बोरा' } },
  sanfrancisco: { lat: 37.8, lon: -122.44, wide: 0.26, name: { id: 'San Francisco', en: 'San Francisco', ja: 'サンフランシスコ', zh: '旧金山', es: 'San Francisco', pt: 'São Francisco', hi: 'सैन फ्रांसिस्को' } },
  sydney: { lat: -33.855, lon: 151.235, wide: 0.2, name: { id: 'Pelabuhan Sydney', en: 'Sydney Harbour', ja: 'シドニー港', zh: '悉尼港', es: 'Bahía de Sídney', pt: 'Baía de Sydney', hi: 'सिडनी हार्बर' } },
  kilimanjaro: { lat: -3.07, lon: 37.355, wide: 0.22, name: { id: 'Kilimanjaro', en: 'Kilimanjaro', ja: 'キリマンジャロ', zh: '乞力马扎罗山', es: 'Kilimanjaro', pt: 'Kilimanjaro', hi: 'किलिमंजारो' } },
  rio: { lat: -22.93, lon: -43.18, wide: 0.24, name: { id: 'Rio de Janeiro', en: 'Rio de Janeiro', ja: 'リオデジャネイロ', zh: '里约热内卢', es: 'Río de Janeiro', pt: 'Rio de Janeiro', hi: 'रियो डी जनेरियो' } },
  bosporus: { lat: 41.05, lon: 29.02, wide: 0.24, name: { id: 'Selat Bosporus, Istanbul', en: 'The Bosphorus, Istanbul', ja: 'ボスポラス海峡', zh: '博斯普鲁斯海峡', es: 'El Bósforo, Estambul', pt: 'O Bósforo, Istambul', hi: 'बोस्फोरस, इस्तांबुल' } },
  vesuvius: { lat: 40.82, lon: 14.43, wide: 0.2, name: { id: 'Gunung Vesuvius', en: 'Mount Vesuvius', ja: 'ヴェスヴィオ山', zh: '维苏威火山', es: 'Monte Vesubio', pt: 'Monte Vesúvio', hi: 'माउंट वेसुवियस' } },
  grandcanyon: { lat: 36.1, lon: -112.1, wide: 0.4, name: { id: 'Grand Canyon', en: 'Grand Canyon', ja: 'グランドキャニオン', zh: '大峡谷', es: 'Gran Cañón', pt: 'Grand Canyon', hi: 'ग्रैंड कैन्यन' } },
  tablemountain: { lat: -33.96, lon: 18.42, wide: 0.3, name: { id: 'Table Mountain, Cape Town', en: 'Table Mountain, Cape Town', ja: 'テーブルマウンテン', zh: '桌山', es: 'Montaña de la Mesa', pt: 'Montanha da Mesa', hi: 'टेबल माउंटेन' } },
  bluehole: { lat: 17.316, lon: -87.535, wide: 0.14, name: { id: 'Great Blue Hole, Belize', en: 'Great Blue Hole, Belize', ja: 'グレート・ブルーホール', zh: '伯利兹大蓝洞', es: 'Gran Agujero Azul, Belice', pt: 'Grande Buraco Azul, Belize', hi: 'ग्रेट ब्लू होल, बेलीज़' } },
  barringer: { lat: 35.028, lon: -111.022, wide: 0.07, name: { id: 'Kawah meteor Barringer', en: 'Barringer meteor crater', ja: 'バリンジャー隕石孔', zh: '巴林杰陨石坑', es: 'Cráter Barringer', pt: 'Cratera de Barringer', hi: 'बैरिंजर उल्का क्रेटर' } },
  niagara: { lat: 43.08, lon: -79.07, wide: 0.14, name: { id: 'Air Terjun Niagara', en: 'Niagara Falls', ja: 'ナイアガラの滝', zh: '尼亚加拉瀑布', es: 'Cataratas del Niágara', pt: 'Cataratas do Niágara', hi: 'नियाग्रा जलप्रपात' } },
  rinjani: { lat: -8.41, lon: 116.42, wide: 0.2, name: { id: 'Gunung Rinjani', en: 'Mount Rinjani', ja: 'リンジャニ山', zh: '林贾尼火山', es: 'Monte Rinjani', pt: 'Monte Rinjani', hi: 'माउंट रिंजानी' } },
  suez: { lat: 29.96, lon: 32.56, wide: 0.24, name: { id: 'Terusan Suez', en: 'Suez Canal', ja: 'スエズ運河', zh: '苏伊士运河', es: 'Canal de Suez', pt: 'Canal de Suez', hi: 'स्वेज़ नहर' } },
};

/** Tempat berfoto dekat yang memuat titik ini, jika ada. */
export function sceneAt(lat: number, lon: number): SceneId | undefined {
  return (Object.keys(SCENES) as SceneId[]).find((id) => {
    const { wide, ...centre } = SCENES[id];
    return Math.abs(lat - centre.lat) < wide[2] / 2 && Math.abs(lon - centre.lon) < wide[2] / 2;
  });
}
