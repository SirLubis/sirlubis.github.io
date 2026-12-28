import { matches } from '../lib/search';

export interface ProjectFolder {
  /** Kembali ke foldernya dan menyaringnya. Yang tidak disebut tidak berubah. `kind: null` melepas saringan jenis. */
  set(filter: { query?: string; kind?: string | null }): void;
  /** Membuka satu karya di dalam foldernya. `null` kembali ke daftarnya. */
  open(slug: string | null): void;
}

/** Pilihan "Semua" di HP bernilai kosong. */
const kindOf = (value: string | undefined) => value || null;

/**
 * Jendela Proyek sebagai folder: karyanya berupa berkas yang bisa disaring, diurutkan, dan dilihat rinciannya
 * di panel bawah. Yang diklik dibuka di jendela yang sama. Panah kembali mengembalikannya ke daftar, dan panah maju membuka
 * lagi karya yang terakhir dibaca.
 */
export function createProjectFolder(section: HTMLElement): ProjectFolder {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => section.querySelector<T>(selector);
  const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...section.querySelectorAll<T>(selector)];
  const input = find<HTMLInputElement>('[data-search] input');
  const status = find('[data-search-status]');
  const count = find('[data-search-count]');
  const empty = find('[data-search-empty]');
  const files = find('[data-files]')!;
  const list = files.querySelector('ul')!;
  const content = find('[data-window-content]')!;
  const name = find('[data-folder-name]')!;
  const back = find<HTMLButtonElement>('[data-window-action="previous"]')!;
  const forward = find<HTMLButtonElement>('[data-window-action="next"]')!;
  const forwardTo = forward.dataset.pattern!;
  const [folderBar, fileBar] = [find('[data-folder-bar]')!, find('[data-file-bar]')!];
  const nextButton = find<HTMLButtonElement>('[data-folder-next]')!;
  const details = all('[data-file-details]');
  const kindButtons = all('[data-kind][aria-pressed]');
  /** HP: karya sebelum dan sesudahnya, di kiri dan kanan bola bumi. */
  const turns = [...document.querySelectorAll<HTMLButtonElement>('[data-folder-turn]')];
  const sortButtons = all('[data-sort]');
  const viewButtons = all('[data-view-as]');
  const works = all('[data-file]').map((file) => {
    const article = find(`article[data-work="${file.dataset.file}"]`)!;
    return {
      file,
      article,
      slug: file.dataset.file!,
      link: file.querySelector('a')!,
      title: file.querySelector('strong')!.textContent!.trim(),
      kind: file.dataset.workKind,
      // Isinya saja: tulisan seperti "Tujuan" dan "Hasil" ada di semua karya.
      texts: [
        file.querySelector('.file-kind')!.textContent ?? '',
        ...[...article.querySelectorAll('h3, .work-summary, dd')].map((part) => part.textContent ?? ''),
      ],
    };
  });

  let query = '';
  let kind: string | null = null;
  let opened: string | null = null;
  /** Karya yang terakhir dibaca, untuk panah maju. */
  let last: string | null = null;
  /** Tempat gulirannya sebelum sebuah karya dibuka. */
  let scrolled = 0;

  /** Yang tampil, menurut urutan di layarnya. */
  const shown = () => [...list.children].flatMap((file) => works.find((work) => work.file === file && !work.file.hidden) ?? []);

  /** Karya yang rinciannya tampil di panel bawah. */
  function select(slug: string | undefined): void {
    for (const { file } of works) file.toggleAttribute('data-selected', file.dataset.file === slug);
    for (const panel of details) panel.toggleAttribute('data-current', panel.dataset.fileDetails === slug);
  }

  function update(): void {
    const isOpen = opened !== null;
    for (const work of works) {
      work.file.hidden = !((!kind || work.kind === kind) && matches(query, ...work.texts));
      work.article.hidden = work.slug !== opened;
    }
    const visible = shown();
    if (!visible.some(({ file }) => file.hasAttribute('data-selected'))) select(visible[0]?.slug);
    for (const button of kindButtons) button.setAttribute('aria-pressed', String(kindOf(button.dataset.kind) === kind));

    const filtered = kind !== null || query.trim() !== '';
    status?.toggleAttribute('data-filtered', filtered && !isOpen);
    if (count) {
      count.textContent =
        filtered && !isOpen
          ? (count.dataset.template ?? '').replace('{shown}', String(visible.length)).replace('{total}', String(works.length))
          : '';
    }
    if (empty) empty.hidden = isOpen || visible.length > 0;
    files.hidden = isOpen || visible.length === 0;
    folderBar.hidden = isOpen;
    fileBar.hidden = !isOpen;
    for (const button of [nextButton, ...turns]) button.hidden = visible.length < 2;
    name.hidden = !isOpen;
    name.textContent = works.find(({ slug }) => slug === opened)?.title ?? '';
    section.toggleAttribute('data-file-open', isOpen);
    back.disabled = !isOpen;
    forward.disabled = isOpen || last === null;
  }

  function open(slug: string | null): void {
    if (slug === opened) return;
    const from = opened;
    if (from === null) scrolled = content.scrollTop;
    // Karya di luar saringannya tetap bisa dituju dari jendela lain.
    if (slug && works.find((work) => work.slug === slug)?.file.hidden) set({ query: '', kind: null });
    opened = works.some((work) => work.slug === slug) ? slug : null;
    if (opened) {
      last = opened;
      select(opened);
      const label = forwardTo.replace('{name}', works.find((work) => work.slug === opened)!.title);
      forward.setAttribute('aria-label', label);
      forward.title = label;
    }
    update();
    content.scrollTop = opened ? 0 : scrolled;
    if (!opened) works.find((work) => work.slug === from)?.link.focus({ preventScroll: true });
  }

  /** Karya di sebelahnya, menurut urutan daftarnya. Dari yang terakhir kembali ke yang pertama. */
  function turn(step: number): void {
    const visible = shown();
    const at = visible.findIndex(({ slug }) => slug === opened);
    open(visible[(at + step + visible.length) % visible.length]!.slug);
  }

  function set(filter: { query?: string; kind?: string | null }): void {
    if (filter.query !== undefined) {
      query = filter.query;
      if (input && input.value !== query) input.value = query;
    }
    if (filter.kind !== undefined) kind = filter.kind;
    opened = null;
    update();
  }

  /** Klik pertama dari A ke Z, klik berikutnya dibalik. */
  function sort(button: HTMLElement): void {
    const down = button.dataset.order === 'up';
    for (const other of sortButtons) {
      other.setAttribute('aria-pressed', String(other === button));
      delete other.dataset.order;
    }
    button.dataset.order = down ? 'down' : 'up';
    const text = (file: Element) => file.querySelector(`[data-column="${button.dataset.sort}"]`)!.textContent!.trim();
    const { compare } = new Intl.Collator(document.documentElement.lang);
    list.append(...[...list.children].sort((a, b) => compare(text(a), text(b)) * (down ? -1 : 1)));
  }

  input?.addEventListener('input', () => set({ query: input.value }));
  section.addEventListener('click', ({ target }) => {
    if (!(target instanceof Element)) return;
    const pressed = target.closest<HTMLElement>('[data-kind]')?.dataset.kind;
    if (pressed !== undefined) set({ kind: kindOf(pressed) === kind && !opened ? null : kindOf(pressed) });
    if (target.closest('[data-search-clear]')) set({ query: '', kind: null });
    const idea = target.closest<HTMLElement>('[data-search-idea]')?.dataset.searchIdea;
    if (idea) set({ query: idea, kind: null });

    const order = target.closest<HTMLElement>('[data-sort]');
    if (order) sort(order);
    const view = target.closest<HTMLElement>('[data-view-as]')?.dataset.viewAs;
    if (view) {
      files.dataset.view = view;
      for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.viewAs === view));
    }
    if (target.closest('[data-folder-back], [data-window-action="previous"]')) open(null);
    if (target.closest('[data-window-action="next"]')) {
      open(last);
      back.focus();
    }
    if (target.closest('[data-folder-next]')) turn(1);
  });
  for (const button of turns) button.addEventListener('click', () => turn(Number(button.dataset.folderTurn)));

  for (const { link, slug } of works) {
    link.addEventListener('pointerenter', ({ pointerType }) => pointerType === 'mouse' && select(slug));
    link.addEventListener('focus', () => select(slug));
  }

  section.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === 'Backspace' && opened) {
      event.preventDefault();
      open(null);
    }
    // Panah berpindah antarberkas, seperti di penjelajah berkas.
    const visible = shown();
    const at = visible.findIndex(({ link }) => link === document.activeElement);
    if (at < 0) return;
    const columns = visible.filter(({ file }) => file.offsetTop === visible[0]!.file.offsetTop).length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[event.key];
    if (!step) return;
    event.preventDefault();
    visible[at + step]?.link.focus();
  });

  update();
  return {
    set,
    open,
  };
}
