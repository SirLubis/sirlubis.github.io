import type { Kind } from '../lib/weather';
import type { WeatherSource } from './weather-source';

/** Pemisah kata dan tempatnya, menurut aksaranya. */
const COMMAS: Record<string, string> = { ja: '、', zh: '，' };

/** Cuaca satu baris di bawah jam HP. Selama belum ada, barisnya kosong. */
export function setupPhoneWeather(line: HTMLElement, source: WeatherSource): void {
  const words = JSON.parse(line.dataset.words!) as { kinds: Record<Kind, string>; here: string };
  const { lang } = document.documentElement;
  const degrees = new Intl.NumberFormat(lang, { style: 'unit', unit: 'celsius', unitDisplay: 'narrow' });
  const [text, credit] = [line.querySelector('span')!, line.querySelector('a')!];
  source.watch((outside) => {
    credit.hidden = !outside;
    if (!outside) return void (text.textContent = '');
    const { weather, city } = outside;
    text.textContent = `${degrees.format(weather.temperature)} ${words.kinds[weather.kind]}${COMMAS[lang.slice(0, 2)] ?? ', '}${city ?? words.here}`;
  });
}
