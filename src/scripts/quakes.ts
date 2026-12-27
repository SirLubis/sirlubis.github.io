import type { Point } from '../lib/globe';
import { COUNTRIES, dateOf, depthKind, dotSize, FIRST_DAY, GREAT, LAST_DAY, until, type Quake } from '../lib/quakes';
import type { Sound } from './sound';

/** Dangkal, sedang, dalam. */
const COLOURS = ['255, 92, 48', '255, 208, 70', '110, 226, 255'] as const;
/** Lama memutar semuanya, dan lama denyut tiap gempa baru. */
const [WHOLE_MS, PULSE_MS, NEWS_MS] = [30_000, 1300, 3200];

interface Setup {
  app: HTMLElement;
  sound: Sound;
  still: () => boolean;
  /** Letaknya di layar, atau `null` kalau di balik bumi. */
  onScreen: (at: Point) => { x: number; y: number } | null;
  wake: () => void;
}

export interface Quakes {
  readonly on: boolean;
  readonly playing: boolean;
  start(): Promise<void>;
  stop(): void;
  draw(width: number, height: number, passed: number): void;
  /** Gempa terbesar di dekat titik layar itu. */
  at(x: number, y: number): Quake | null;
}

/** Gempa besar sejak 1900 di atas bola bumi, diputar menurut waktunya. */
export function setupQuakes({ app, sound, still, onScreen, wake }: Setup): Quakes {
  const find = <T extends HTMLElement = HTMLElement>(name: string) => app.querySelector<T>(`[data-earth-${name}]`)!;
  const [canvas, bar, range, year, play, news] = [find<HTMLCanvasElement>('quakes'), find('years'), find<HTMLInputElement>('day'), find('year'), find('play'), find('news')];
  const lang = document.documentElement.lang;
  const decimal = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' });
  const country = new Intl.DisplayNames(lang, { type: 'region' });
  range.min = String(FIRST_DAY);
  range.max = String(LAST_DAY);

  let data: { quakes: Quake[]; plates: number[][] } | null = null;
  let on = false;
  let playing = false;
  let day = FIRST_DAY;
  let shown = 0;
  /** Umur denyut gempa yang baru muncul, menurut urutannya. */
  const pulses = new Map<number, number>();
  let told = 0;

  function show(): void {
    range.value = String(day);
    range.style.setProperty('--level', String((day - FIRST_DAY) / (LAST_DAY - FIRST_DAY)));
    year.textContent = String(dateOf(day).getUTCFullYear());
    play.toggleAttribute('data-playing', playing);
    play.setAttribute('aria-label', play.dataset[playing ? 'pause' : 'play']!);
  }

  function announce(quake: Quake): void {
    const at = dateOf(quake[0]);
    const code = COUNTRIES[at.toISOString().slice(0, 10)];
    news.querySelector('b')!.textContent = decimal.format(quake[3] / 10);
    news.querySelector('span')!.textContent = [code && country.of(code), date.format(at)].filter(Boolean).join(', ');
    news.hidden = false;
    told = NEWS_MS;
    sound.play('quake');
  }

  const place = ([, lat, lon]: Quake): Point => ({ lat: lat / 10, lon: lon / 10 });

  function draw(width: number, height: number, passed: number): void {
    if (!on || !data) return;
    if (playing) {
      day = Math.min(LAST_DAY, day + (passed / WHOLE_MS) * (LAST_DAY - FIRST_DAY));
      const now = until(data.quakes, day);
      for (let i = shown; i < now; i++) {
        pulses.set(i, 0);
        if (data.quakes[i]![3] >= GREAT) announce(data.quakes[i]!);
      }
      shown = now;
      if (day >= LAST_DAY) playing = false;
      show();
    }
    if (told > 0 && (told -= passed) <= 0) news.hidden = true;
    const ratio = Math.min(window.devicePixelRatio, 2);
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const pen = canvas.getContext('2d')!;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);

    pen.beginPath();
    for (const line of data.plates) {
      let drawing = false;
      for (let i = 0; i < line.length; i += 2) {
        const spot = onScreen({ lat: line[i]! / 10, lon: line[i + 1]! / 10 });
        if (spot && drawing) pen.lineTo(spot.x, spot.y);
        else if (spot) pen.moveTo(spot.x, spot.y);
        drawing = Boolean(spot);
      }
    }
    pen.strokeStyle = 'rgba(255, 190, 130, 0.42)';
    pen.lineWidth = 1;
    pen.stroke();

    // Cahayanya saling menambah: tempat yang sering diguncang jadi paling terang.
    pen.globalCompositeOperation = 'lighter';
    const grow = Math.min(1.5, Math.max(0.85, Math.min(width, height) / 560));
    for (let i = 0; i < shown; i++) {
      const quake = data.quakes[i]!;
      const spot = onScreen(place(quake));
      const age = pulses.get(i);
      if (age !== undefined) {
        if (age > PULSE_MS) pulses.delete(i);
        else pulses.set(i, age + passed);
      }
      if (!spot) continue;
      const colour = COLOURS[depthKind(quake[4])];
      const size = dotSize(quake[3] / 10) * grow;
      const fresh = age === undefined ? 0 : 1 - age / PULSE_MS;
      pen.fillStyle = `rgba(${colour}, ${0.2 + 0.3 * fresh})`;
      pen.beginPath();
      pen.arc(spot.x, spot.y, size * (1.9 + fresh), 0, 7);
      pen.fill();
      pen.fillStyle = `rgba(${colour}, ${0.72 + 0.28 * fresh})`;
      pen.beginPath();
      pen.arc(spot.x, spot.y, size * (0.8 + fresh * 0.8), 0, 7);
      pen.fill();
      if (fresh > 0 && quake[3] >= 75) {
        pen.strokeStyle = `rgba(${colour}, ${fresh})`;
        pen.lineWidth = 1.5;
        pen.beginPath();
        pen.arc(spot.x, spot.y, size * 2 + (1 - fresh) * (quake[3] - 68) * 3.2 * grow, 0, 7);
        pen.stroke();
      }
    }
    pen.globalCompositeOperation = 'source-over';
  }

  function jump(to: number): void {
    day = to;
    pulses.clear();
    shown = data ? until(data.quakes, day) : 0;
    news.hidden = true;
    show();
    wake();
  }

  play.addEventListener('click', () => {
    if (!playing && day >= LAST_DAY) jump(FIRST_DAY);
    playing = !playing;
    show();
    wake();
  });
  range.addEventListener('input', () => {
    playing = false;
    jump(Number(range.value));
  });

  return {
    get on() {
      return on;
    },
    get playing() {
      return on && playing;
    },
    async start() {
      on = true;
      app.toggleAttribute('data-quakes', true);
      data ??= (await import('../data-bumi/gempa.json')).default as unknown as { quakes: Quake[]; plates: number[][] };
      if (!on) return;
      canvas.hidden = false;
      bar.hidden = false;
      // Tanpa gerak: langsung semuanya.
      playing = !still();
      jump(playing ? FIRST_DAY : LAST_DAY);
    },
    stop() {
      on = false;
      playing = false;
      app.toggleAttribute('data-quakes', false);
      for (const element of [canvas, bar, news]) element.hidden = true;
    },
    draw,
    at(x, y) {
      if (!on || !data) return null;
      let best: Quake | null = null;
      for (const quake of data.quakes.slice(0, shown)) {
        const spot = onScreen(place(quake));
        if (spot && Math.hypot(spot.x - x, spot.y - y) < 9 + dotSize(quake[3] / 10) && (!best || quake[3] > best[3])) best = quake;
      }
      return best;
    },
  };
}
