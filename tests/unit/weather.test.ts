import { describe, expect, test } from 'vitest';
import { moodAt } from '../../src/lib/daylight';
import { between, flashAt, forecastUrl, kindOf, levelAt, readForecast, readWeather, roughly, weathered } from '../../src/lib/weather';
import { placeOf } from '../../src/lib/zones';

const answer = (current: object) => ({ current: { temperature_2m: 25.7, weather_code: 0, cloud_cover: 0, precipitation: 0, wind_speed_10m: 8, is_day: 1, ...current } });
const weather = (current: object) => readWeather(answer(current))!;
const light = ([r, g, b]: readonly number[]) => (r + g + b) / 3;

describe('kota dari zona waktu', () => {
  test('ibu kota zonanya, dibulatkan', () => {
    expect(placeOf('Asia/Jakarta')).toEqual({ name: 'Jakarta', latitude: -6.2, longitude: 106.8 });
    expect(placeOf('Asia/Tokyo')).toEqual({ name: 'Tokyo', latitude: 35.7, longitude: 139.7 });
    expect(placeOf('America/Argentina/Buenos_Aires')?.name).toBe('Buenos Aires');
    expect(placeOf('Asia/Makassar')?.longitude).toBe(119.4);
  });

  test('nama lama yang masih dipakai browser', () => {
    expect(placeOf('Asia/Calcutta')).toEqual(placeOf('Asia/Kolkata'));
    expect(placeOf('Asia/Saigon')).toEqual(placeOf('Asia/Ho_Chi_Minh'));
    expect(placeOf('Europe/Kiev')).toEqual(placeOf('Europe/Kyiv'));
    expect(placeOf('America/Buenos_Aires')).toEqual(placeOf('America/Argentina/Buenos_Aires'));
  });

  test('zona tanpa tempat tidak punya kota', () => {
    for (const zone of ['UTC', 'Etc/GMT+7', '', 'Asia/Tidak_Ada', 'constructor']) expect(placeOf(zone)).toBeUndefined();
  });

  test('semua kota ada di bumi', async () => {
    const { ZONES } = await import('../../src/lib/zones');
    const all = Object.keys(ZONES).map((zone) => placeOf(zone)!);
    expect(all.length).toBeGreaterThan(300);
    for (const { latitude, longitude } of all) {
      expect(Math.abs(latitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(longitude)).toBeLessThanOrEqual(180);
    }
  });
});

describe('permintaan ke layanan cuaca', () => {
  test('lokasi pengunjung dibulatkan sebelum dikirim, sekitar 11 km', () => {
    expect(roughly({ latitude: -6.36512, longitude: 106.82431 })).toEqual({ latitude: -6.4, longitude: 106.8 });
    const url = new URL(forecastUrl({ latitude: -6.36512, longitude: 106.82431 }));
    expect(url.origin).toBe('https://api.open-meteo.com');
    expect(url.searchParams.get('latitude')).toBe('-6.4');
    expect(url.searchParams.get('longitude')).toBe('106.8');
    // Harinya dihitung menurut tempat itu, bukan menurut Greenwich.
    expect(url.searchParams.get('timezone')).toBe('auto');
  });
});

describe('ramalan tiga hari', () => {
  const daily = {
    time: ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'],
    weather_code: [3, 63, 0, 95],
    temperature_2m_max: [31.2, 30.6, 32.5, 29.4],
    temperature_2m_min: [24.1, 23.6, 24.4, 23.5],
  };

  test('mulai besok, dengan suhu tertinggi dan terendah', () => {
    expect(readForecast({ daily })).toEqual([
      { date: '2026-12-26', kind: 'rain', high: 31, low: 24 },
      { date: '2026-12-27', kind: 'clear', high: 33, low: 24 },
      { date: '2026-12-28', kind: 'storm', high: 29, low: 24 },
    ]);
  });

  test('hari yang datanya kurang dilewati', () => {
    expect(readForecast({ daily: { ...daily, weather_code: [3, null, 0, 12345] } }).map(({ date }) => date)).toEqual(['2026-12-27']);
    for (const broken of [null, undefined, {}, { daily: null }, { daily: {} }, { daily: { ...daily, temperature_2m_max: 'x' } }])
      expect(readForecast(broken)).toEqual([]);
  });
});

describe('membaca jawabannya', () => {
  test('macam cuaca dari kode WMO', () => {
    const kinds = { 0: 'clear', 1: 'clear', 2: 'cloudy', 3: 'overcast', 45: 'fog', 48: 'fog', 51: 'drizzle', 57: 'drizzle', 61: 'rain', 63: 'rain', 65: 'downpour', 71: 'snow', 77: 'snow', 80: 'rain', 82: 'downpour', 86: 'snow', 95: 'storm', 97: 'storm', 99: 'storm' };
    for (const [code, kind] of Object.entries(kinds)) expect(kindOf(Number(code)), code).toBe(kind);
  });

  test('cerah dan panas di siang hari berarti terik', () => {
    expect(weather({ temperature_2m: 33 }).kind).toBe('hot');
    expect(weather({ temperature_2m: 33, is_day: 0 }).kind).toBe('clear');
    expect(weather({ temperature_2m: 24 }).kind).toBe('clear');
    expect(weather({ temperature_2m: 33, weather_code: 3 }).kind).toBe('overcast');
  });

  test('suhu dibulatkan', () => {
    expect(weather({ temperature_2m: 25.7 }).temperature).toBe(26);
    expect(Object.is(weather({ temperature_2m: -0.3 }).temperature, 0)).toBe(true);
  });

  test('jawaban yang rusak diabaikan', () => {
    for (const broken of [null, undefined, {}, [], 'x', { current: null }, { current: {} }, answer({ temperature_2m: 'panas' }), answer({ temperature_2m: 900 }), answer({ weather_code: 12345 })])
      expect(readWeather(broken)).toBeUndefined();
  });

  test('hujan makin deras, salju tidak berair', () => {
    const [light, rain, heavy] = [51, 61, 65].map((weather_code) => weather({ weather_code }).rain);
    expect(light).toBeGreaterThan(0);
    expect(rain).toBeGreaterThan(light);
    expect(heavy).toBeGreaterThan(rain);
    expect(weather({ weather_code: 73 })).toMatchObject({ rain: 0 });
    expect(weather({ weather_code: 73 }).snow).toBeGreaterThan(0);
    expect(weather({ weather_code: 95 }).storm).toBe(1);
  });
});

describe('suasana ruangan', () => {
  const noon = moodAt(12);
  const under = (current: object, mood = noon) => weathered(mood, weather(current));

  test('tanpa kabar cuaca, sama seperti biasanya', () => {
    expect(weathered(noon, undefined)).toBe(noon);
  });

  test('makin buruk cuacanya, makin redup cahaya jendelanya', () => {
    const levels = [{}, { weather_code: 3, cloud_cover: 100 }, { weather_code: 63, cloud_cover: 100 }, { weather_code: 95, cloud_cover: 100 }].map((now) => light(under(now).window));
    expect(levels).toEqual([...levels].sort((a, b) => b - a));
    expect(levels[3]).toBeLessThan(levels[0] * 0.5);
    expect(levels[3]).toBeGreaterThan(levels[0] * 0.15);
  });

  test('langit mendung kelabu, bukan biru', () => {
    const blueness = ([r, , b]: readonly number[]) => b - r;
    expect(blueness(under({ weather_code: 3, cloud_cover: 100 }).skyTop)).toBeLessThan(blueness(noon.skyTop) * 0.4);
  });

  test('terik lebih terang daripada cerah biasa', () => {
    expect(light(under({ temperature_2m: 34 }).window)).toBeGreaterThan(light(noon.window));
  });

  test('malam yang mendung tetap gelap', () => {
    const night = moodAt(0);
    expect(light(under({ weather_code: 3, cloud_cover: 100, is_day: 0 }, night).skyTop)).toBeLessThan(0.16);
    expect(under({ weather_code: 3, is_day: 0 }, night).night).toBe(1);
  });

  test('lampu meja menyala sendiri saat hujan, juga di siang hari', () => {
    expect(under({ weather_code: 3 }).dim).toBeLessThan(0.3);
    expect(under({ weather_code: 63 }).dim).toBeGreaterThan(0.3);
    expect(under({}).dim).toBe(0);
  });
});

describe('petir', () => {
  const step = 1 / 120;
  const levels = Array.from({ length: 120 * 120 }, (_, i) => flashAt(i * step).level);

  test('jarang, dan tidak pernah berkedip lebih dari tiga kali dalam satu detik', () => {
    const rises = levels.flatMap((level, i) => (i && level > 0.1 && levels[i - 1] <= 0.1 ? [i * step] : []));
    expect(rises.length).toBeGreaterThan(5);
    expect(rises.length).toBeLessThan(40);
    for (const at of rises) expect(rises.filter((other) => other >= at && other < at + 1).length).toBeLessThanOrEqual(3);
  });

  test('di antaranya gelap, dan terangnya tidak lebih dari 1', () => {
    expect(levels.filter((level) => level === 0).length).toBeGreaterThan(levels.length * 0.8);
    expect(Math.max(...levels)).toBeLessThanOrEqual(1);
    expect(Math.max(...levels)).toBeGreaterThan(0.6);
  });
});

test('tinggi cairan termometer: dari -20 sampai 50 derajat, dan berhenti di ujung tabungnya', () => {
  expect(levelAt(-20)).toBe(0);
  expect(levelAt(50)).toBe(1);
  expect(levelAt(15)).toBeCloseTo(0.5);
  expect(levelAt(-40)).toBeLessThan(0);
  expect(levelAt(-40)).toBe(levelAt(-60));
  expect(levelAt(60)).toBe(levelAt(90));
});


test('cuaca berganti sedikit demi sedikit, dan keterangannya langsung yang baru', () => {
  const [sunny, stormy] = [weather({}), weather({ weather_code: 95 })];
  expect(between(sunny, stormy, 0)).toMatchObject({ kind: 'storm', rain: 0, cloud: 0 });
  expect(between(sunny, stormy, 0.5).rain).toBeCloseTo(stormy.rain / 2);
  expect(between(sunny, stormy, 1)).toEqual(stormy);
  expect(between(undefined, stormy, 0).cloud).toBe(0);
});
