import { mix, ROOM, type Color, type Mood } from './daylight';
import type { Place } from './zones';

/** Pengaruh sebuah cuaca, semuanya dari 0 (tidak ada) sampai 1 (penuh), selain `light`. */
interface Sky {
  /** Awan yang menutup langit. */
  cloud: number;
  fog: number;
  rain: number;
  snow: number;
  storm: number;
  /** Matahari yang menyengat. */
  sun: number;
  /** Bagian cahaya jendela yang masih masuk ke ruangan. */
  light: number;
}

const CALM: Sky = { cloud: 0, fog: 0, rain: 0, snow: 0, storm: 0, sun: 0, light: 1 };
const SKIES = {
  clear: CALM,
  hot: { ...CALM, sun: 1, light: 1.16 },
  cloudy: { ...CALM, cloud: 0.5, light: 0.9 },
  overcast: { ...CALM, cloud: 1, light: 0.62 },
  fog: { ...CALM, cloud: 1, fog: 1, light: 0.66 },
  drizzle: { ...CALM, cloud: 1, fog: 0.2, rain: 0.3, light: 0.5 },
  rain: { ...CALM, cloud: 1, fog: 0.28, rain: 0.65, light: 0.42 },
  downpour: { ...CALM, cloud: 1, fog: 0.45, rain: 1, light: 0.34 },
  snow: { ...CALM, cloud: 1, fog: 0.3, snow: 1, light: 0.72 },
  storm: { ...CALM, cloud: 1, fog: 0.35, rain: 0.9, storm: 1, light: 0.28 },
} satisfies Record<string, Sky>;

export type Kind = keyof typeof SKIES;
export const KINDS = Object.keys(SKIES) as Kind[];

export interface Weather extends Sky {
  kind: Kind;
  /** Derajat Celsius. */
  temperature: number;
  /** 0 tenang, 1 kencang. */
  wind: number;
}

/** Suhu yang dianggap terik saat langitnya cerah. */
const HOT = 30;

export function weatherOf(kind: Kind, temperature: number, wind = 0.25): Weather {
  return { kind, temperature, wind, ...SKIES[kind] };
}

/** Macam cuaca dari kode WMO yang dipakai Open-Meteo. */
export function kindOf(code: number): Kind | undefined {
  if (code === 0 || code === 1) return 'clear';
  if (code === 2) return 'cloudy';
  if (code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 65 || code === 67 || code === 82) return 'downpour';
  if ((code >= 61 && code <= 66) || code === 80 || code === 81) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'storm';
  return undefined;
}

/** Letak yang dikirim ke layanan cuaca: dibulatkan 0,1 derajat, sekitar 11 km. */
export function roughly({ latitude, longitude }: Place): Place {
  return { latitude: Number(latitude.toFixed(1)), longitude: Number(longitude.toFixed(1)) };
}

export function forecastUrl(place: Place): string {
  const { latitude, longitude } = roughly(place);
  const query = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'temperature_2m,weather_code,wind_speed_10m,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    forecast_days: '4',
    timezone: 'auto',
  });
  return `https://api.open-meteo.com/v1/forecast?${query}`;
}

/** Jawaban Open-Meteo, atau `undefined` kalau isinya tidak seperti yang diharapkan. */
/** Cuaca, ketinggian, dan jam di sebuah titik yang ditunjuk di peta. Itu bukan letak pengunjungnya, jadi cukup dibulatkan ke 1 km. */
export function pointUrl({ lat, lon }: { lat: number; lon: number }): string {
  const query = new URLSearchParams({ latitude: lat.toFixed(2), longitude: lon.toFixed(2), current: 'temperature_2m,weather_code,is_day', timezone: 'auto' });
  return `https://api.open-meteo.com/v1/forecast?${query}`;
}

export function readWeather(answer: unknown): Weather | undefined {
  const now = (answer as { current?: Record<string, unknown> } | null | undefined)?.current;
  if (!now) return undefined;
  const { temperature_2m: degrees, weather_code: code, wind_speed_10m: speed, is_day: day } = now;
  if (typeof degrees !== 'number' || Math.abs(degrees) > 90 || typeof code !== 'number') return undefined;
  const kind = kindOf(code);
  if (!kind) return undefined;
  const wind = typeof speed === 'number' ? Math.min(1, Math.max(0, speed / 45)) : 0.25;
  // `|| 0` mengubah -0 menjadi 0.
  const temperature = Math.round(degrees) || 0;
  return weatherOf(kind === 'clear' && day === 1 && degrees >= HOT ? 'hot' : kind, temperature, wind);
}

export interface Day {
  /** Tahun-bulan-tanggal di tempat itu. */
  date: string;
  kind: Kind;
  high: number;
  low: number;
}

/** Ramalan mulai besok. Hari yang datanya tidak lengkap dilewati. */
export function readForecast(answer: unknown): Day[] {
  const daily = (answer as { daily?: Record<string, unknown> } | null | undefined)?.daily;
  const { time: dates, weather_code: codes, temperature_2m_max: highs, temperature_2m_min: lows } = daily ?? {};
  if (![dates, codes, highs, lows].every(Array.isArray)) return [];
  return (dates as unknown[]).slice(1).flatMap((date, i) => {
    const [code, high, low] = [codes, highs, lows].map((list) => (list as unknown[])[i + 1]);
    const kind = typeof code === 'number' ? kindOf(code) : undefined;
    if (typeof date !== 'string' || !kind || typeof high !== 'number' || typeof low !== 'number') return [];
    return [{ date, kind, high: Math.round(high) || 0, low: Math.round(low) || 0 }];
  });
}

/** Cuaca di antara dua cuaca, supaya pergantiannya halus. */
export function between(from: Weather | undefined, to: Weather, share: number): Weather {
  const start = from ?? weatherOf('clear', to.temperature, to.wind);
  const names = ['wind', 'cloud', 'fog', 'rain', 'snow', 'storm', 'sun', 'light'] as const;
  return { ...to, ...Object.fromEntries(names.map((name) => [name, mix(start[name], to[name], share)])) };
}

const shine = ([r, g, b]: Color) => r * 0.3 + g * 0.59 + b * 0.11;
const blend = (from: Color, to: Color, share: number): Color => [
  mix(from[0], to[0], share),
  mix(from[1], to[1], share),
  mix(from[2], to[2], share),
];
const times = ([r, g, b]: Color, by: number, [x, y, z]: Color = [1, 1, 1]): Color => [r * by * x, g * by * y, b * by * z];

/** Kelabunya langit mendung, sedikit kebiruan. */
const GREY: Color = [0.93, 0.985, 1.05];
const WARM: Color = [1.05, 1, 0.9];

/** Suasana jam itu di bawah cuaca `weather`. */
export function weathered(mood: Mood, weather: Weather | undefined): Mood {
  if (!weather) return mood;
  const { cloud, fog, rain, storm, sun, light } = weather;
  const veil = cloud ** 1.5;
  // Terangnya langit di jam itu, lalu makin gelap kalau awannya membawa hujan.
  const level = mix(shine(mood.skyTop), shine(mood.skyLow), 0.6) * (1 - 0.24 * rain - 0.16 * storm + 0.1 * fog);
  const grey = (by: number) => times(GREY, level * by);
  const lit = (color: Color, by: number) => times(blend(color, times(GREY, shine(color)), veil * 0.85), by, sun ? WARM : undefined);
  const dark = Math.min(1, Math.max(0, (0.6 - light) * 1.9));
  return {
    window: lit(mood.window, light),
    bounce: lit(mood.bounce, mix(1, light, 0.92)),
    // Di siang yang gelap, lampu ruangannya ikut dinyalakan.
    room: blend(mood.room, times(ROOM, 0.5), dark * (1 - mood.night)),
    skyTop: blend(mood.skyTop, grey(0.68), veil),
    skyLow: blend(mood.skyLow, grey(0.92), veil),
    cloud: blend(mood.cloud, grey(0.96), veil),
    land: times(blend(mood.land, times(GREY, shine(mood.land)), veil * 0.5), mix(1, 0.4 + 0.6 * light, veil)),
    night: mood.night,
    dim: Math.max(mood.night, dark),
  };
}

/** Panjang satu giliran petir, dalam detik. Paling banyak satu sambaran tiap giliran. */
const TURN = 8;
const random = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/**
 * Kilat pada detik ke-`seconds`: menyambar, meredup, lalu sekali lagi. Paling banyak dua kedipan dalam
 * satu detik, karena lebih dari tiga bisa memicu kejang.
 */
export function flashAt(seconds: number): { level: number; seed: number } {
  const seed = Math.floor(seconds / TURN);
  const at = seconds - seed * TURN - 1 - random(seed) * 5;
  if (at < 0 || at > 1.1 || random(seed + 0.5) > 0.72) return { level: 0, seed };
  const strike = (after: number, high: number, fade: number) =>
    after < 0 ? 0 : high * Math.min(1, after / 0.035) * Math.exp(-Math.max(0, after - 0.035) / fade);
  const level = Math.max(strike(at, 0.72, 0.05), strike(at - 0.24, 1, 0.16));
  return { level: level < 0.004 ? 0 : level, seed };
}

/** Tinggi cairan termometer untuk suhu ini: 0 di garis -20, 1 di garis 50. Berhenti sedikit di luar keduanya. */
export function levelAt(degrees: number): number {
  return Math.min(1.05, Math.max(-0.05, (degrees + 20) / 70));
}
