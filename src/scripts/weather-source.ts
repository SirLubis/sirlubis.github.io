import { forecastUrl, readForecast, readWeather, roughly, type Day, type Weather } from '../lib/weather';
import type { Place } from '../lib/zones';
import { readItem, saveItem } from './storage';

const KEY = 'weather';
/** Cuaca yang lebih lama dari ini diambil lagi. */
const FRESH_MS = 15 * 60_000;

/** Jawaban terakhir. `city` kosong kalau letaknya dari pengunjung sendiri. */
interface Report {
  at: number;
  place: Place;
  city?: string;
  answer: unknown;
}

export interface Outside {
  weather: Weather;
  days: Day[];
  city?: string;
}

function readReport(store: Storage | null): Report | undefined {
  try {
    return (JSON.parse(readItem(store, KEY) ?? 'null') as Report | null) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Cuaca dari Open-Meteo untuk kota di zona waktu pengunjung, atau untuk letak yang ia berikan sendiri.
 * Dipakai bersama oleh termometer di layar Power dan gadget di desktop.
 */
export function createWeatherSource(store: Storage | null) {
  const watchers: ((outside: Outside | undefined) => void)[] = [];
  let report: Report | undefined;
  let outside: Outside | undefined;
  let timer: number | undefined;
  /** Berapa kali pengunjung memberi letaknya. */
  let moves = 0;

  function accept(next: Report): boolean {
    const weather = readWeather(next.answer);
    if (!weather) return false;
    report = next;
    outside = { weather, days: readForecast(next.answer), city: next.city };
    return true;
  }

  function tell(): void {
    for (const watcher of watchers) watcher(outside);
  }

  async function ask(place: Place, city?: string): Promise<boolean> {
    const asked = moves;
    try {
      const options: RequestInit = { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10_000) };
      const response = await fetch(forecastUrl(place), options);
      const fresh: Report = { at: Date.now(), place: roughly(place), city, answer: await response.json() };
      // Selagi menunggu, pengunjung memilih letak lain: jawaban ini sudah tidak dipakai.
      if (asked !== moves || !accept(fresh)) return false;
      saveItem(store, KEY, JSON.stringify(fresh));
      return true;
    } catch {
      return false;
    }
  }

  async function refresh(): Promise<void> {
    if (report && Date.now() - report.at < FRESH_MS) return;
    if (report) await ask(report.place, report.city);
    else {
      const { placeOf } = await import('../lib/zones');
      const place = placeOf(Intl.DateTimeFormat().resolvedOptions().timeZone);
      if (place) await ask(place, place.name);
    }
    tell();
  }

  return {
    get outside(): Outside | undefined {
      return outside;
    },
    /** `undefined`: cuacanya tidak bisa dimuat. */
    watch(watcher: (outside: Outside | undefined) => void): void {
      watchers.push(watcher);
    },
    /** Cuaca di letak pengunjung. `false` kalau tidak bisa dimuat. */
    async moveTo(place: Place): Promise<boolean> {
      moves++;
      const loaded = await ask(place);
      if (loaded) tell();
      return loaded;
    },
    /** Dipanggil saat layar yang menampilkan cuaca terlihat. Selama layar lain tampil, tidak ada yang diambil. */
    start(): void {
      if (timer !== undefined) return;
      const saved = readReport(store);
      if (saved && accept(saved)) tell();
      timer = window.setInterval(() => {
        if (document.visibilityState === 'visible') void refresh();
      }, FRESH_MS);
      void refresh();
    },
    stop(): void {
      window.clearInterval(timer);
      timer = undefined;
    },
  };
}

export type WeatherSource = ReturnType<typeof createWeatherSource>;
