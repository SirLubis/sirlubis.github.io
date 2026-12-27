import { matches } from '../lib/search';

/** Pencarian di menu Start: hasilnya menggantikan daftar di kiri selama kotaknya terisi. */
export function setupStartSearch(menu: HTMLElement) {
  const form = menu.querySelector<HTMLFormElement>('[data-start-search]')!;
  const input = form.querySelector('input')!;
  const status = menu.querySelector<HTMLElement>('[data-start-status]')!;
  const panel = menu.querySelector<HTMLElement>('[data-start-results]')!;
  const heading = menu.querySelector<HTMLElement>('[data-start-heading]')!;
  const ideas = menu.querySelector<HTMLElement>('[data-start-ideas]')!;
  const rows = [...menu.querySelectorAll<HTMLElement>('[data-keywords]')];

  function update(): void {
    const searching = input.value.trim() !== '';
    let count = 0;
    for (const row of rows) {
      row.hidden = !searching || !matches(input.value, row.dataset.keywords ?? '');
      if (!row.hidden) count++;
    }
    const { found = '', empty = '' } = status.dataset;
    const text = count > 0 ? found.replace('{count}', String(count)) : empty;
    status.textContent = searching ? text : '';
    heading.textContent = text;
    ideas.hidden = count > 0;
    panel.hidden = !searching;
    menu.toggleAttribute('data-searching', searching);
  }

  function search(query: string): void {
    input.value = query;
    update();
  }

  /** Yang bisa dipilih sekarang: hasil pencarian, atau daftar biasa. */
  const choices = () => [
    ...menu.querySelectorAll<HTMLElement>(
      panel.hidden ? '.programs :is(.start-item, .start-apps button)' : 'li:not([hidden]) > .start-item:not(.programs *)',
    ),
  ];

  input.addEventListener('input', update);
  menu.addEventListener('popup-open', () => search(''));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!panel.hidden) choices()[0]?.click();
  });

  ideas.addEventListener('click', ({ target }) => {
    const idea = target instanceof Element && target.closest('[data-start-idea]');
    if (!idea) return;
    search(idea.textContent?.trim() ?? '');
    input.focus();
  });

  menu.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    // Papan ketik Jepang atau Mandarin sedang menampilkan pilihan kata.
    if (event.isComposing) return;
    const stops = [input, ...choices()];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    event.preventDefault();
    stops.at((at + (event.key === 'ArrowDown' ? 1 : -1)) % stops.length)?.focus();
  });

  return {
    /** Kembali ke daftar biasa. `false` jika memang tidak sedang mencari. */
    dismiss(): boolean {
      if (input.value === '') return false;
      search('');
      input.focus();
      return true;
    },
  };
}
