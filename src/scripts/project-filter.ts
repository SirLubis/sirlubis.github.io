import { matches } from '../lib/search';

export interface ProjectFilter {
  /** Yang tidak disebut tidak berubah. `kind: null` melepas saringan jenis. */
  set(filter: { query?: string; kind?: string | null }): void;
}

/** Menyaring karya di jendela Proyek dengan kata dan jenisnya sekaligus. */
export function createProjectFilter(section: HTMLElement): ProjectFilter {
  const find = (selector: string) => section.querySelector<HTMLElement>(selector);
  const input = section.querySelector<HTMLInputElement>('[data-search] input');
  const status = find('[data-search-status]');
  const count = find('[data-search-count]');
  const empty = find('[data-search-empty]');
  const kindButtons = section.querySelectorAll<HTMLElement>('[data-kind][aria-pressed]');
  const works = [...section.querySelectorAll<HTMLElement>('article')].map((article) => ({
    article,
    link: find(`.commands [data-project="${article.dataset.work}"]`),
    kind: article.dataset.workKind,
    // Isinya saja: tulisan seperti "Tujuan" dan "Hasil" ada di semua karya.
    texts: [...article.querySelectorAll('h3, .work-summary, dd')].map((part) => part.textContent ?? ''),
    kindName: article.dataset.kindName ?? '',
  }));

  let query = '';
  let kind: string | null = null;

  function update(): void {
    let shown = 0;
    for (const work of works) {
      const fits =
        (!kind || work.kind === kind) && matches(query, ...work.texts, work.kindName);
      work.article.hidden = !fits;
      if (work.link) work.link.hidden = !fits;
      if (fits) shown++;
    }
    for (const button of kindButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
    }
    const filtered = kind !== null || query.trim() !== '';
    status?.toggleAttribute('data-filtered', filtered);
    if (count) {
      count.textContent = filtered
        ? (count.dataset.template ?? '')
            .replace('{shown}', String(shown))
            .replace('{total}', String(works.length))
        : '';
    }
    if (empty) empty.hidden = shown > 0;
  }

  function set(filter: { query?: string; kind?: string | null }): void {
    if (filter.query !== undefined) {
      query = filter.query;
      if (input && input.value !== query) input.value = query;
    }
    if (filter.kind !== undefined) kind = filter.kind;
    update();
  }

  input?.addEventListener('input', () => set({ query: input.value }));
  section.addEventListener('click', ({ target }) => {
    if (!(target instanceof Element)) return;
    const pressed = target.closest<HTMLElement>('[data-kind]')?.dataset.kind;
    if (pressed) set({ kind: pressed === kind ? null : pressed });
    if (target.closest('[data-search-clear]')) set({ query: '', kind: null });
    const idea = target.closest<HTMLElement>('[data-search-idea]')?.dataset.searchIdea;
    if (idea) set({ query: idea, kind: null });
  });

  return { set };
}
