import { afterEach, expect, test, vi } from 'vitest';
import { createWeatherSource } from '../../src/scripts/weather-source';

const answer = (degrees: number) => ({
  json: async () => ({ current: { temperature_2m: degrees, weather_code: 1, wind_speed_10m: 5, is_day: 1 } }),
});

afterEach(() => vi.unstubAllGlobals());

test('jawaban untuk kota yang datang terlambat tidak menimpa lokasi pilihan pengunjung', async () => {
  let answerCity: (value: unknown) => void = () => undefined;
  const city = new Promise((done) => (answerCity = done));
  const fetched = vi.fn().mockReturnValueOnce(city).mockResolvedValueOnce(answer(21));
  vi.stubGlobal('fetch', fetched);
  vi.stubGlobal('window', { setInterval: () => 1, clearInterval: () => undefined });
  vi.stubGlobal('Intl', { ...Intl, DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'Asia/Jakarta' }) }) });

  const source = createWeatherSource(null);
  source.start();
  await vi.waitFor(() => expect(fetched).toHaveBeenCalledTimes(1));

  expect(await source.moveTo({ latitude: -7, longitude: 110.4 })).toBe(true);
  answerCity(answer(33));
  await new Promise((done) => setTimeout(done, 20));

  expect(source.outside?.weather.temperature).toBe(21);
  expect(source.outside?.city).toBeUndefined();
});
