import { handAngles } from '../lib/clock';
import { DESK_TIME, deskNow } from './desk-time';

/** Jam analog, jam tulisan, dan tanggal menurut bahasa halaman. */
export function startClock(clock: HTMLElement): void {
  const { lang } = document.documentElement;
  const time = clock.querySelector<HTMLElement>('[data-clock-time]');
  const timeFormat = new Intl.DateTimeFormat(lang, {
    hour: '2-digit',
    minute: '2-digit',
    second: time?.dataset.clockTime === 'full' ? '2-digit' : undefined,
  });
  const date = clock.querySelector<HTMLElement>('[data-clock-date]');
  const dateFormat = new Intl.DateTimeFormat(
    lang,
    date?.dataset.clockDate === 'short'
      ? { day: 'numeric', month: 'numeric', year: 'numeric' }
      : { weekday: 'short', day: 'numeric', month: 'short' },
  );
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
    write(time, timeFormat.format(now));
    write(date, dateFormat.format(now));
  }

  tick();
  window.setInterval(tick, 1000);
  document.addEventListener(DESK_TIME, tick);
}
