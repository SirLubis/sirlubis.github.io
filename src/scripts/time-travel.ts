import { hoursOf } from '../lib/daylight';
import { HOUR_MS, homeward, skyAt, turned } from '../lib/timelapse';
import { deskNow, setOffset } from './desk-time';

/** Jarum pendek berputar penuh dalam 12 jam. */
const MS_PER_DEGREE = HOUR_MS / 30;
/** Lama jamnya dibiarkan di waktu pilihan pengunjung, sejak terakhir dipegang. */
const STAY_MS = 7000;
const KEYS: Record<string, number> = {
  ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, PageUp: 3, PageDown: -3,
};

interface Options {
  still: () => boolean;
  play: (name: 'gear') => void;
}

/**
 * Jarum jam di bilah gadget dan di panel jam bisa diputar. Selama itu semua jam desktop ikut maju atau mundur, dan latarnya berganti
 * siang, senja, dan malam. Setelah dilepas jamnya pulang sendiri ke waktu sebenarnya.
 */
export function setupTimeTravel(desktop: HTMLElement, { still, play }: Options): void {
  const wheels = desktop.querySelectorAll<HTMLElement>('[data-time-wheel]');
  const skies = desktop.querySelector<HTMLElement>('[data-skies]');
  if (!skies) return;
  const [, dusk, night] = skies.children as unknown as HTMLElement[];
  const spoken = new Intl.DateTimeFormat(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' });
  let away = 0;
  let timer: number | undefined;
  let frame = 0;
  let hourHeard = 0;

  /** Fotonya baru diunduh saat jamnya disentuh. */
  const prepare = () => void (skies.hidden = false);

  function show(): void {
    setOffset(away);
    const now = deskNow();
    const hour = hoursOf(now);
    const sky = skyAt(hour);
    dusk!.style.opacity = String(sky.dusk);
    night!.style.setProperty('--night', sky.night.toFixed(3));
    for (const wheel of wheels) {
      wheel.setAttribute('aria-valuenow', String(Math.floor(hour * 60)));
      wheel.setAttribute('aria-valuetext', spoken.format(now));
    }
  }

  function turn(ms: number): void {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    prepare();
    away += ms;
    show();
    desktop.toggleAttribute('data-travelling', true);
    // Satu bunyi gerigi tiap jam yang lewat.
    const hour = Math.floor((Date.now() + away) / HOUR_MS);
    if (hour !== hourHeard) play('gear');
    hourHeard = hour;
  }

  function goHome(): void {
    desktop.removeAttribute('data-travelling');
    const from = away;
    const start = performance.now();
    const step = (now: number) => {
      away = still() ? 0 : homeward(now - start, from);
      setOffset(away);
      if (away) frame = requestAnimationFrame(step);
      else show();
    };
    frame = requestAnimationFrame(step);
  }

  function leave(): void {
    window.clearTimeout(timer);
    if (away) timer = window.setTimeout(goHome, STAY_MS);
  }

  function attach(wheel: HTMLElement): void {
    wheel.addEventListener('pointerenter', prepare);
    wheel.addEventListener('focus', () => {
      prepare();
      show();
    });
    wheel.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      wheel.focus({ preventScroll: true });
      const { left, top, width, height } = wheel.getBoundingClientRect();
      const angleOf = ({ clientX, clientY }: PointerEvent) =>
        (Math.atan2(clientX - left - width / 2, top + height / 2 - clientY) * 180) / Math.PI;
      let last = angleOf(event);
      const drag = (moved: PointerEvent) => {
        const next = angleOf(moved);
        turn(turned(last, next) * MS_PER_DEGREE);
        last = next;
      };
      hourHeard = Math.floor((Date.now() + away) / HOUR_MS);
      wheel.setPointerCapture(event.pointerId);
      wheel.toggleAttribute('data-held', true);
      wheel.addEventListener('pointermove', drag);
      wheel.addEventListener(
        'lostpointercapture',
        () => {
          wheel.removeEventListener('pointermove', drag);
          wheel.removeAttribute('data-held');
          leave();
        },
        { once: true },
      );
    });
    wheel.addEventListener('keydown', (event) => {
      if (event.key === 'Home' && away) {
        event.preventDefault();
        goHome();
        return;
      }
      const hours = KEYS[event.key];
      if (!hours || event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      turn(hours * HOUR_MS);
      leave();
    });
  }

  wheels.forEach(attach);
  show();
}
