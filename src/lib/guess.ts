import type { LocalizedText } from './i18n';

/** Game Tebak Letak: menunjuk letak sebuah tempat di peta satelit yang tidak ada tulisannya. */

export interface Place {
  name: LocalizedText;
  lat: number;
  lon: number;
}

export interface Bounds {
  west: number;
  east: number;
  north: number;
  south: number;
}

/** Letak di peta: 0 kiri atau atas, 1 kanan atau bawah. */
export interface Spot {
  x: number;
  y: number;
}

/** Batas gambar `tebak.webp`, dalam derajat. Sama dengan di scripts/foto.mjs. */
export const MAP: Bounds = { west: 94, east: 140, north: 9, south: -14 };
/** Batas gambar `dunia.webp`. */
export const WORLD: Bounds = { west: -180, east: 180, north: 90, south: -90 };
export const ROUNDS = 5;
/** Nilai tertinggi satu kota. */
export const FULL = 1000;
/** Kotanya sendiri lebarnya puluhan kilometer, jadi sedekat ini sudah tepat. */
export const CLOSE_KM = 40;

/** Aturan nilai: sampai `close` km masih penuh, lalu separuhnya hilang tiap `half` km. */
export interface Rule {
  close: number;
  half: number;
}
export const NEAR_RULE: Rule = { close: CLOSE_KM, half: 280 };
/** Di peta dunia satu piksel saja sudah 40 km. */
export const FAR_RULE: Rule = { close: 180, half: 1600 };

const place = (id: string, lat: number, lon: number, ja: string, zh: string, hi: string): Place => ({
  name: { id, ja, zh, hi },
  lat,
  lon,
});

type Names = [id: string, en: string, ja: string, zh: string, es: string, pt: string, hi: string];
const named = (lat: number, lon: number, ...[id, en, ja, zh, es, pt, hi]: Names): Place => ({ name: { id, en, ja, zh, es, pt, hi }, lat, lon });

export const NATURE: Place[] = [
  named(3.76, 97.17, 'Gunung Leuser', 'Mount Leuser', 'ルセル山', '勒塞尔火山', 'Monte Leuser', 'Monte Leuser', 'माउंट ल्यूसर'),
  named(2.64, 98.85, 'Danau Toba', 'Lake Toba', 'トバ湖', '多巴湖', 'Lago Toba', 'Lago Toba', 'तोबा झील'),
  named(1.1, 97.6, 'Pulau Nias', 'Nias Island', 'ニアス島', '尼亚斯岛', 'Isla de Nías', 'Ilha de Nias', 'नियास द्वीप'),
  named(-1.7, 101.26, 'Gunung Kerinci', 'Mount Kerinci', 'クリンチ山', '葛林芝火山', 'Monte Kerinci', 'Monte Kerinci', 'माउंट केरिंची'),
  named(-2.87, 107.93, 'Pulau Belitung', 'Belitung Island', 'ブリトゥン島', '勿里洞岛', 'Isla de Belitung', 'Ilha de Belitung', 'बेलितुंग द्वीप'),
  named(-6.1, 105.42, 'Krakatau', 'Krakatoa', 'クラカタウ', '喀拉喀托', 'Krakatoa', 'Krakatoa', 'क्राकाटोआ'),
  named(-7.54, 110.45, 'Gunung Merapi', 'Mount Merapi', 'ムラピ山', '默拉皮火山', 'Monte Merapi', 'Monte Merapi', 'माउंट मेरापी'),
  named(-7.94, 112.95, 'Gunung Bromo', 'Mount Bromo', 'ブロモ山', '布罗莫火山', 'Monte Bromo', 'Monte Bromo', 'माउंट ब्रोमो'),
  named(-8.06, 114.24, 'Kawah Ijen', 'Ijen crater', 'イジェン火口', '宜珍火山口', 'Cráter del Ijen', 'Cratera do Ijen', 'इजेन क्रेटर'),
  named(-8.41, 116.46, 'Gunung Rinjani', 'Mount Rinjani', 'リンジャニ山', '林贾尼火山', 'Monte Rinjani', 'Monte Rinjani', 'माउंट रिंजानी'),
  named(-8.25, 118, 'Gunung Tambora', 'Mount Tambora', 'タンボラ山', '坦博拉火山', 'Monte Tambora', 'Monte Tambora', 'माउंट तंबोरा'),
  named(-8.57, 119.47, 'Pulau Komodo', 'Komodo Island', 'コモド島', '科莫多岛', 'Isla de Komodo', 'Ilha de Komodo', 'कोमोडो द्वीप'),
  named(-8.77, 121.82, 'Danau Kelimutu', 'Kelimutu lakes', 'クリムトゥ湖', '克里穆图湖', 'Lagos del Kelimutu', 'Lagos do Kelimutu', 'केलिमुतु झीलें'),
  named(2.28, 118.24, 'Kepulauan Derawan', 'Derawan Islands', 'デラワン諸島', '德拉旺群岛', 'Islas Derawan', 'Ilhas Derawan', 'डेरावन द्वीपसमूह'),
  named(-1.92, 120.6, 'Danau Poso', 'Lake Poso', 'ポソ湖', '波索湖', 'Lago Poso', 'Lago Poso', 'पोसो झील'),
  named(-5.5, 123.8, 'Wakatobi', 'Wakatobi', 'ワカトビ', '瓦卡托比', 'Wakatobi', 'Wakatobi', 'वाकाटोबी'),
  named(-0.5, 130.5, 'Raja Ampat', 'Raja Ampat', 'ラジャ・アンパット', '拉贾安帕特', 'Raja Ampat', 'Raja Ampat', 'राजा अम्पत'),
  named(-4.08, 137.16, 'Puncak Jaya', 'Puncak Jaya', 'プンチャック・ジャヤ', '查亚峰', 'Puncak Jaya', 'Puncak Jaya', 'पुंचक जया'),
];

export const CITIES: Place[] = [
  named(35.68, 139.69, 'Tokyo', 'Tokyo', '東京', '东京', 'Tokio', 'Tóquio', 'टोक्यो'),
  named(37.57, 126.98, 'Seoul', 'Seoul', 'ソウル', '首尔', 'Seúl', 'Seul', 'सियोल'),
  named(39.9, 116.41, 'Beijing', 'Beijing', '北京', '北京', 'Pekín', 'Pequim', 'बीजिंग'),
  named(13.76, 100.5, 'Bangkok', 'Bangkok', 'バンコク', '曼谷', 'Bangkok', 'Bangkok', 'बैंकॉक'),
  named(1.35, 103.82, 'Singapura', 'Singapore', 'シンガポール', '新加坡', 'Singapur', 'Singapura', 'सिंगापुर'),
  named(14.6, 120.98, 'Manila', 'Manila', 'マニラ', '马尼拉', 'Manila', 'Manila', 'मनीला'),
  named(28.61, 77.21, 'New Delhi', 'New Delhi', 'ニューデリー', '新德里', 'Nueva Delhi', 'Nova Délhi', 'नई दिल्ली'),
  named(25.2, 55.27, 'Dubai', 'Dubai', 'ドバイ', '迪拜', 'Dubái', 'Dubai', 'दुबई'),
  named(21.42, 39.83, 'Makkah', 'Mecca', 'メッカ', '麦加', 'La Meca', 'Meca', 'मक्का'),
  named(41.01, 28.98, 'Istanbul', 'Istanbul', 'イスタンブール', '伊斯坦布尔', 'Estambul', 'Istambul', 'इस्तांबुल'),
  named(30.04, 31.24, 'Kairo', 'Cairo', 'カイロ', '开罗', 'El Cairo', 'Cairo', 'काहिरा'),
  named(-1.29, 36.82, 'Nairobi', 'Nairobi', 'ナイロビ', '内罗毕', 'Nairobi', 'Nairóbi', 'नैरोबी'),
  named(6.52, 3.38, 'Lagos', 'Lagos', 'ラゴス', '拉各斯', 'Lagos', 'Lagos', 'लागोस'),
  named(-33.92, 18.42, 'Cape Town', 'Cape Town', 'ケープタウン', '开普敦', 'Ciudad del Cabo', 'Cidade do Cabo', 'केप टाउन'),
  named(55.76, 37.62, 'Moskwa', 'Moscow', 'モスクワ', '莫斯科', 'Moscú', 'Moscou', 'मॉस्को'),
  named(41.9, 12.5, 'Roma', 'Rome', 'ローマ', '罗马', 'Roma', 'Roma', 'रोम'),
  named(48.86, 2.35, 'Paris', 'Paris', 'パリ', '巴黎', 'París', 'Paris', 'पेरिस'),
  named(51.51, -0.13, 'London', 'London', 'ロンドン', '伦敦', 'Londres', 'Londres', 'लंदन'),
  named(40.42, -3.7, 'Madrid', 'Madrid', 'マドリード', '马德里', 'Madrid', 'Madri', 'मैड्रिड'),
  named(64.15, -21.94, 'Reykjavik', 'Reykjavik', 'レイキャビク', '雷克雅未克', 'Reikiavik', 'Reykjavik', 'रेक्जाविक'),
  named(40.71, -74.01, 'New York', 'New York', 'ニューヨーク', '纽约', 'Nueva York', 'Nova York', 'न्यूयॉर्क'),
  named(34.05, -118.24, 'Los Angeles', 'Los Angeles', 'ロサンゼルス', '洛杉矶', 'Los Ángeles', 'Los Angeles', 'लॉस एंजिल्स'),
  named(19.43, -99.13, 'Mexico City', 'Mexico City', 'メキシコシティ', '墨西哥城', 'Ciudad de México', 'Cidade do México', 'मेक्सिको सिटी'),
  named(-12.05, -77.04, 'Lima', 'Lima', 'リマ', '利马', 'Lima', 'Lima', 'लीमा'),
  named(-22.91, -43.17, 'Rio de Janeiro', 'Rio de Janeiro', 'リオデジャネイロ', '里约热内卢', 'Río de Janeiro', 'Rio de Janeiro', 'रियो डी जनेरियो'),
  named(-34.6, -58.38, 'Buenos Aires', 'Buenos Aires', 'ブエノスアイレス', '布宜诺斯艾利斯', 'Buenos Aires', 'Buenos Aires', 'ब्यूनस आयर्स'),
  named(-33.87, 151.21, 'Sydney', 'Sydney', 'シドニー', '悉尼', 'Sídney', 'Sydney', 'सिडनी'),
  named(-36.85, 174.76, 'Auckland', 'Auckland', 'オークランド', '奥克兰', 'Auckland', 'Auckland', 'ऑकलैंड'),
  named(21.31, -157.86, 'Honolulu', 'Honolulu', 'ホノルル', '檀香山', 'Honolulu', 'Honolulu', 'होनोलूलू'),
];

export const PLACES: Place[] = [
  place('Banda Aceh', 5.55, 95.32, 'バンダアチェ', '班达亚齐', 'बांदा आचे'),
  place('Medan', 3.59, 98.67, 'メダン', '棉兰', 'मेदान'),
  place('Padang', -0.95, 100.35, 'パダン', '巴东', 'पडांग'),
  place('Pekanbaru', 0.51, 101.45, 'プカンバル', '北干巴鲁', 'पेकनबारू'),
  place('Jambi', -1.61, 103.61, 'ジャンビ', '占碑', 'जाम्बी'),
  place('Bengkulu', -3.8, 102.26, 'ブンクル', '明古鲁', 'बेंगकुलू'),
  place('Palembang', -2.98, 104.76, 'パレンバン', '巨港', 'पालेमबांग'),
  place('Bandar Lampung', -5.43, 105.26, 'バンダルランプン', '班达楠榜', 'बंदर लाम्पुंग'),
  place('Jakarta', -6.2, 106.85, 'ジャカルタ', '雅加达', 'जकार्ता'),
  place('Bandung', -6.91, 107.61, 'バンドン', '万隆', 'बांडुंग'),
  place('Semarang', -6.99, 110.42, 'スマラン', '三宝垄', 'सेमारंग'),
  place('Yogyakarta', -7.8, 110.37, 'ジョグジャカルタ', '日惹', 'योग्याकार्ता'),
  place('Surabaya', -7.26, 112.75, 'スラバヤ', '泗水', 'सुराबाया'),
  place('Denpasar', -8.65, 115.22, 'デンパサール', '登巴萨', 'देनपसार'),
  place('Mataram', -8.58, 116.12, 'マタラム', '马塔兰', 'मातारम'),
  place('Labuan Bajo', -8.49, 119.88, 'ラブハンバジョ', '拉布汉巴焦', 'लाबुआन बाजो'),
  place('Kupang', -10.18, 123.6, 'クパン', '古邦', 'कुपांग'),
  place('Pontianak', -0.03, 109.33, 'ポンティアナック', '坤甸', 'पोंटियानक'),
  place('Palangka Raya', -2.21, 113.92, 'パランカラヤ', '帕朗卡拉亚', 'पालंका राया'),
  place('Banjarmasin', -3.32, 114.59, 'バンジャルマシン', '马辰', 'बंजारमासिन'),
  place('Balikpapan', -1.27, 116.83, 'バリクパパン', '巴厘巴板', 'बालिकपापन'),
  place('Tarakan', 3.3, 117.63, 'タラカン', '打拉根', 'ताराकान'),
  place('Makassar', -5.15, 119.43, 'マカッサル', '望加锡', 'मकास्सर'),
  place('Palu', -0.9, 119.87, 'パル', '帕卢', 'पालू'),
  place('Kendari', -3.97, 122.51, 'クンダリ', '肯达里', 'केंडारी'),
  place('Gorontalo', 0.54, 123.06, 'ゴロンタロ', '哥伦打洛', 'गोरोंतालो'),
  place('Manado', 1.47, 124.84, 'マナド', '万鸦老', 'मनाडो'),
  place('Ternate', 0.79, 127.36, 'テルナテ', '特尔纳特', 'तेर्नाते'),
  place('Ambon', -3.7, 128.18, 'アンボン', '安汶', 'अम्बोन'),
  place('Sorong', -0.88, 131.26, 'ソロン', '索龙', 'सोरोंग'),
  place('Manokwari', -0.86, 134.06, 'マノクワリ', '马诺夸里', 'मनोकवारी'),
];

export const toSpot = ({ lat, lon }: { lat: number; lon: number }, map = MAP): Spot => ({
  x: (lon - map.west) / (map.east - map.west),
  y: (map.north - lat) / (map.north - map.south),
});

export const fromSpot = ({ x, y }: Spot, map = MAP): { lat: number; lon: number } => ({
  lat: map.north - y * (map.north - map.south),
  lon: map.west + x * (map.east - map.west),
});

/** Jarak di permukaan bumi, dalam kilometer. */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const half = (from: number, to: number) => Math.sin(((to - from) * rad) / 2) ** 2;
  const h = half(a.lat, b.lat) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * half(a.lon, b.lon);
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Tepat di tempatnya nilainya penuh, lalu separuhnya hilang tiap sekian kilometer. */
export function points(km: number, { close, half } = NEAR_RULE): number {
  return Math.round(FULL * 0.5 ** (Math.max(0, km - close) / half));
}

/** Bonus menjawab cepat: penuh sampai 2 detik, lalu habis di detik ke-14. Sesudahnya tetap boleh menjawab. */
export const QUICK = 200;
const QUICK_MS = 14_000;
export const quick = (ms: number): number => Math.round((QUICK * Math.min(1, Math.max(0, (QUICK_MS - ms) / 12_000))) / 10) * 10;
/** Detik yang tersisa sebelum bonusnya habis. */
export const secondsLeft = (ms: number): number => Math.max(0, Math.ceil((QUICK_MS - ms) / 1000));

/** Dari nilai ini tebakannya dihitung bagus. */
export const GOOD = 600;
/** Bonus tebakan bagus yang beruntun, mulai dari yang kedua. */
export const streak = (count: number): number => Math.min(300, Math.max(0, count - 1) * 100);

export type Medal = 'emas' | 'perak' | 'perunggu';
export const MEDALS: [Medal, number][] = [['emas', 4500], ['perak', 3250], ['perunggu', 1750]];
export const medal = (score: number): Medal | null => MEDALS.find(([, least]) => score >= least)?.[0] ?? null;

/** Lingkaran petunjuk: tempatnya pasti di dalamnya, tetapi jarang tepat di tengah. `radius` = bagian dari lebar peta. */
export function clue(there: Spot, radius: number, random: () => number): Spot {
  const [angle, away] = [random() * Math.PI * 2, Math.sqrt(random()) * radius * 0.8];
  // Petanya dua kali lebih lebar daripada tingginya.
  return { x: there.x + Math.cos(angle) * away, y: there.y + Math.sin(angle) * away * 2 };
}

/** Kota yang berbeda-beda untuk satu permainan. */
export function draw<T>(places: readonly T[], count: number, random: () => number): T[] {
  const left = [...places];
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0]!);
}

/** Jarak titik kotanya dari tepi layar, supaya bulatannya tidak terpotong. */
const DOT = 12;

/**
 * Di HP petanya lebih lebar dari layarnya: `left` = guliran yang memperlihatkan tebakan dan kotanya. Kalau
 * keduanya tidak muat, kota dan namanya yang diutamakan. `flip` = namanya ditulis di kiri titiknya.
 */
export function reveal(guess: number, city: number, wide: number, view: number, label: number): { left: number; flip: boolean } {
  const at = city * wide;
  const flip = at > label && (at + label > wide || (wide > view && city > guess));
  const middle = ((guess + city) / 2) * wide - view / 2;
  const shown = Math.max(at + (flip ? DOT : label) - view, Math.min(at - (flip ? label : DOT), middle));
  return { left: Math.max(0, Math.min(wide - view, shown)), flip };
}
