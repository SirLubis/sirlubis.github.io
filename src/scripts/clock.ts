import { handAngles } from '../lib/clock';
import { DESK_TIME, deskNow } from './desk-time';

/** Jam analog, jam tulisan, dan tanggal menurut bahasa halaman. */
export function startClock(clock: HTMLElement): void {
  const { lang } = document.documentElement;
  const time = clock.querySelector<HTMLElement>('[data-clock-time]');
  /** Jam besar di HP: tanpa tulisan pagi dan malamnya. */
  const bare = time?.dataset.clockTime === 'bare';
  const timeFormat = new Intl.DateTimeFormat(lang, {
    hour: bare ? 'numeric' : '2-digit',
    minute: '2-digit',
    second: time?.dataset.clockTime === 'full' ? '2-digit' : undefined,
  });
  const date = clock.querySelector<HTMLElement>('[data-clock-date]');
  const dateFormat = new Intl.DateTimeFormat(
    lang,
    {
      short: { day: 'numeric', month: 'numeric', year: 'numeric' },
      medium: { weekday: 'short', day: 'numeric', month: 'short' },
      long: { weekday: 'long', day: 'numeric', month: 'long' },
    }[date?.dataset.clockDate ?? 'medium'] as Intl.DateTimeFormatOptions,
  );
  const timeText = (now: Date) => {
    const parts = timeFormat.formatToParts(now);
    return bare ? parts.filter(({ type }) => type !== 'dayPeriod').map(({ value }) => value).join('').trim() : parts.map(({ value }) => value).join('');
  };
  const hands = clock.querySelectorAll<SVGElement>('[data-hand]');

  function write(element: Element | null, text: string): void {
    if (element && element.textContent !== text) element.textContent = text;
  }

  function tick(): void {
    const now = deskNow();
    const angles = handAngles(now);
    for (const hand of hands) {
      hand.style.rotate = `${angles[hand.dataset.hand as keyof typeof angles]}deg`;
    }
    write(time, timeText(now));
    write(date, dateFormat.format(now));
  }

  tick();
  window.setInterval(tick, 1000);
  document.addEventListener(DESK_TIME, tick);
}
