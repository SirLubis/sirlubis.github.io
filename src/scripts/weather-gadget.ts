import { hoursOf, moodAt, moonPhase, type Color, type Mood } from '../lib/daylight';
import { SKYLINE } from '../lib/photo';
import { flashAt, weathered, type Kind } from '../lib/weather';
import { DESK_TIME, deskNow } from './desk-time';
import { createScenery } from './scenery';
import type { Outside, WeatherSource } from './weather-source';

/** Pemandangannya cukup digambar sekitar 30 kali per detik. */
const FRAME_MS = 30;
/** Jarak antargambar yang dianggap terlambat, dan berapa kali berturut-turut sebelum menyerah. */
const LATE_MS = 60;
const LATE_LIMIT = 40;

/**
 * Gambarnya kecil dan dikelilingi desktop yang terang, jadi malamnya dibuat biru, bukan hitam, dan
 * lampu kotanya lebih menyala daripada di jendela kamar.
 */
function brighter(mood: Mood): Mood {
  const { night } = mood;
  const add = ([r, g, b]: Color, [x, y, z]: Color): Color => [r + x * night, g + y * night, b + z * night];
  return {
    ...mood,
    skyTop: add(mood.skyTop, [0.015, 0.06, 0.17]),
    skyLow: add(mood.skyLow, [0.07, 0.15, 0.3]),
    cloud: add(mood.cloud, [0.07, 0.12, 0.21]),
    land: add(mood.land, [0.05, 0.1, 0.13]),
    night: night * 2.6,
  };
}

interface Words {
  kinds: Record<Kind, string>;
  here: string;
  failed: string;
}

/**
 * Gadget cuaca di desktop: kota yang sama dengan di jendela layar Power, dengan langit menurut jam dan
 * cuaca sebenarnya. Digambar hanya selama terlihat.
 */
export function setupWeatherGadget(gadget: HTMLElement, source: WeatherSource, still: () => boolean): void {
  const find = <T extends Element>(selector: string) => gadget.querySelector<T>(selector)!;
  const [canvas, view] = [find<HTMLCanvasElement>('canvas'), find<HTMLImageElement>('img')];
  const [degree, kind, city] = [find('[data-degree]'), find('[data-kind]'), find('[data-city]')];
  const [days, credit] = [gadget.querySelectorAll<HTMLElement>('[data-day]'), find<HTMLElement>('[data-credit]')];
  const words = JSON.parse(gadget.dataset.words!) as Words;
  const { lang } = document.documentElement;
  const degrees = new Intl.NumberFormat(lang, { style: 'unit', unit: 'celsius', unitDisplay: 'narrow' });
  const weekday = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' });
  let scenery: Awaited<ReturnType<typeof createScenery>> = null;
  let requested = false;
  let seen = false;
  let frame = 0;
  let paintedAt = 0;
  let checkedAt = 0;
  let covered = false;
  let late = 0;

  function paint(now: number): void {
    const date = deskNow();
    const weather = source.outside?.weather;
    const { level, seed } = flashAt(now / 1000);
    const flash = { level: still() ? 0 : level * (weather?.storm ?? 0), seed };
    scenery?.draw(brighter(weathered(moodAt(hoursOf(date)), weather)), moonPhase(date), still() ? 0 : now / 1000, weather, flash);
  }

  /** Tertutup jendela, misalnya di HP yang jendelanya selalu penuh. */
  function isCovered(): boolean {
    const { left, top, width, height } = canvas.parentElement!.getBoundingClientRect();
    const above = document.elementFromPoint(left + width / 2, Math.max(0, top) + Math.max(0, height + Math.min(0, top)) / 2);
    return above !== null && !gadget.contains(above) && above.closest('[data-window]') !== null;
  }

  function step(now: number): void {
    frame = requestAnimationFrame(step);
    if (now - checkedAt > 700) {
      checkedAt = now;
      covered = isCovered();
    }
    if (covered || now - paintedAt < FRAME_MS) return;
    // Di komputer yang kewalahan pemandangannya berhenti bergerak, bukan ikut memberatkan.
    if (now - paintedAt < 1000) late = now - paintedAt > LATE_MS ? late + 1 : 0;
    if (late > LATE_LIMIT) return stop();
    paintedAt = now;
    paint(now);
  }

  function stop(): void {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function run(): void {
    stop();
    if (!seen || !scenery) return;
    paint(performance.now());
    if (!still() && late <= LATE_LIMIT) frame = requestAnimationFrame(step);
  }

  async function prepare(): Promise<void> {
    requested = true;
    try {
      view.loading = 'eager';
      await view.decode();
      scenery = await createScenery(canvas, view, SKYLINE);
    } catch {
      scenery = null;
    }
    // Tanpa WebGL2, yang tampil potongan foto desktopnya.
    canvas.hidden = !scenery;
    canvas.parentElement!.classList.toggle('is-plain', !scenery);
    run();
  }

  function write(outside: Outside | undefined): void {
    gadget.toggleAttribute('data-known', Boolean(outside));
    degree.textContent = outside ? degrees.format(outside.weather.temperature) : '';
    kind.textContent = outside ? words.kinds[outside.weather.kind] : words.failed;
    city.textContent = outside ? (outside.city ?? words.here) : '';
    credit.hidden = !outside;
    days.forEach((day, i) => {
      const next = outside?.days[i];
      day.hidden = !next;
      if (!next) return;
      const [name, high, low] = day.querySelectorAll('span, b');
      name.textContent = weekday.format(new Date(next.date));
      [high.textContent, low.textContent] = [`${next.high}°`, `${next.low}°`];
      day.querySelector('use')!.setAttribute('href', `#cuaca-${next.kind}`);
      day.querySelector('svg')!.setAttribute('aria-label', words.kinds[next.kind]);
    });
    if (seen) paint(performance.now());
  }

  source.watch(write);
  new IntersectionObserver(([{ isIntersecting }]) => {
    seen = isIntersecting;
    if (seen && !requested) void prepare();
    run();
  }).observe(gadget);
  // Yang diam pun langitnya tetap mengikuti jam.
  const follow = () => {
    if (seen && !frame) paint(performance.now());
  };
  window.setInterval(follow, 60_000);
  document.addEventListener(DESK_TIME, follow);
}
