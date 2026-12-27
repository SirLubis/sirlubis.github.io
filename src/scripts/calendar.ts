import { firstDay, monthGrid, zoneGap } from '../lib/calendar';

/** Tempat tinggal pemilik website, supaya pengunjung dari jauh tahu jamnya. */
const HOME = 'Asia/Jakarta';

/** Kalender dan jam yang dibuka dari bilah tugas. */
export function setupCalendar(panel: HTMLElement): void {
  const { lang } = document.documentElement;
  const find = (name: string) => panel.querySelector<HTMLElement>(`[data-calendar-${name}]`)!;
  const [today, month, names, days, far] = ['today', 'month', 'names', 'days', 'far'].map(find) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang, options);
  const long = format({ dateStyle: 'full' });
  const title = format({ month: 'long', year: 'numeric' });
  const narrow = format({ weekday: 'short' });
  const wide = format({ weekday: 'long' });
  const first = firstDay(lang);
  /** Bulan yang tampil, dihitung dari bulan ini. */
  let away = 0;

  function cell(tag: 'td' | 'th', text: string): HTMLTableCellElement {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }

  function draw(): void {
    const now = new Date();
    today.textContent = long.format(now);
    const shown = new Date(now.getFullYear(), now.getMonth() + away, 1);
    month.textContent = title.format(shown);
    const grid = monthGrid(shown.getFullYear(), shown.getMonth(), first);
    names.replaceChildren(
      ...grid[0]!.map((day) => {
        const name = cell('th', narrow.format(day));
        name.scope = 'col';
        name.abbr = wide.format(day);
        return name;
      }),
    );
    days.replaceChildren(
      ...grid.map((week) => {
        const row = document.createElement('tr');
        row.append(
          ...week.map((day) => {
            const box = cell('td', String(day.getDate()));
            box.toggleAttribute('data-other', day.getMonth() !== shown.getMonth());
            if (day.toDateString() === now.toDateString()) box.ariaCurrent = 'date';
            return box;
          }),
        );
        return row;
      }),
    );
    showHome(now);
  }

  /** "Di Jakarta pukul 21.30, 3 jam lebih dulu". Tidak ada kalau jamnya sama. */
  function showHome(now: Date): void {
    const gap = zoneGap(now, HOME, Intl.DateTimeFormat().resolvedOptions().timeZone);
    far.hidden = gap === 0;
    if (gap === 0) return;
    const time = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', timeZone: HOME }).format(now);
    const hours = new Intl.NumberFormat(lang).format(Math.abs(gap));
    far.textContent = (gap > 0 ? panel.dataset.ahead! : panel.dataset.behind!).replace('{time}', time).replace('{hours}', hours);
  }

  panel.addEventListener('popup-open', () => {
    away = 0;
    draw();
  });
  for (const button of panel.querySelectorAll<HTMLElement>('[data-calendar-by]')) {
    button.addEventListener('click', () => {
      const by = Number(button.dataset.calendarBy);
      away = by === 0 ? 0 : away + by;
      draw();
    });
  }
}
