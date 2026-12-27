import { levelAt, roughly, weatherOf, type Kind, type Weather } from '../lib/weather';
import type { Place } from '../lib/zones';
import { setupPopup } from './popup';
import type { WeatherSource } from './weather-source';

/** Cuaca untuk dicoba-coba, dengan suhu yang pantas. */
const SAMPLES: readonly (readonly [Kind, number])[] = [
  ['storm', 24],
  ['snow', -3],
  ['downpour', 22],
  ['hot', 35],
  ['fog', 14],
  ['overcast', 25],
];

interface Words {
  kinds: Record<Kind, string>;
  label: string;
  loading: string;
  city: string;
  here: string;
  waiting: string;
  denied: string;
  failed: string;
  sample: string;
}

/** Letak perangkat. Browser meminta izin pengunjung lebih dulu. */
const locate = () =>
  new Promise<Place>((done, fail) => {
    if (!navigator.geolocation) fail(new Error('Tidak ada lokasi'));
    else navigator.geolocation.getCurrentPosition(({ coords }) => done(roughly(coords)), fail, { timeout: 12_000, maximumAge: 600_000 });
  });

/**
 * Termometer di layar Power. Awalnya cuaca kota di zona waktu pengunjung, dan lokasi tepatnya hanya
 * kalau diminta di balonnya. Tanpa jaringan, jendelanya tetap langit cerah.
 */
export function setupWeather(screen: HTMLElement, source: WeatherSource, change: (weather: Weather) => void) {
  const find = <T extends HTMLElement>(selector: string) => screen.querySelector<T>(selector)!;
  const [button, panel, credit] = [find('.thermometer'), find('.weather-tip'), find('.weather-credit')];
  const [now, where] = [find('.weather-now'), find('.weather-place')];
  const [here, next, back] = ['here', 'sample', 'back'].map((name) => find<HTMLButtonElement>(`[data-weather-${name}]`));
  const words = JSON.parse(panel.dataset.words!) as Words;
  const degrees = new Intl.NumberFormat(document.documentElement.lang, { style: 'unit', unit: 'celsius' });
  const popup = setupPopup(button, panel);
  let sample = -1;

  function show({ kind, temperature }: Weather, place: string): void {
    const text = `${words.kinds[kind]}, ${degrees.format(temperature)}`;
    now.textContent = text;
    where.textContent = place;
    button.setAttribute('aria-label', `${words.label}: ${text}`);
    button.style.setProperty('--level', levelAt(temperature).toFixed(3));
    button.classList.add('is-known');
  }

  /** Kembali ke cuaca sebenarnya, kalau ada. */
  function showReal(note?: string): void {
    const { outside } = source;
    sample = -1;
    [back.hidden, here.hidden] = [true, false];
    credit.hidden = !outside;
    if (outside) {
      show(outside.weather, note ?? (outside.city ? words.city.replace('{city}', outside.city) : words.here));
      change(outside.weather);
      return;
    }
    now.textContent = note ?? words.failed;
    where.textContent = '';
    button.setAttribute('aria-label', words.label);
    button.classList.remove('is-known');
    change(weatherOf('clear', 25));
  }

  source.watch(() => {
    if (sample < 0) showReal();
  });

  here.addEventListener('click', async () => {
    here.disabled = true;
    where.textContent = words.waiting;
    try {
      const place = await locate();
      showReal((await source.moveTo(place)) || source.outside ? undefined : words.failed);
    } catch {
      showReal(words.denied);
    }
    here.disabled = false;
  });

  next.addEventListener('click', () => {
    do sample = (sample + 1) % SAMPLES.length;
    while (SAMPLES[sample][0] === source.outside?.weather.kind);
    const [kind, temperature] = SAMPLES[sample];
    const shown = weatherOf(kind, temperature, kind === 'storm' ? 0.8 : 0.3);
    show(shown, words.sample);
    [back.hidden, here.hidden] = [false, true];
    change(shown);
  });

  back.addEventListener('click', () => {
    showReal();
    next.focus();
  });

  return { dismiss: popup.dismiss };
}
