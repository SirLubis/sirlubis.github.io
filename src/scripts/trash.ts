interface Icons {
  discarded: () => { id: string; name: string; picture: string }[];
  restore: (id: string) => void;
  onTrash: (watcher: () => void) => void;
}

/**
 * Tempat Sampah: ikon desktop yang dibuang pengunjung, dan rancangan lama website ini. Tiap rancangan bisa digeser untuk dibandingkan dengan yang
 * sekarang, dan pengosongannya bisa diurungkan.
 */
export function setupTrash(desktop: HTMLElement, icons: Icons): void {
  const trash = desktop.querySelector<HTMLElement>('[data-window="sampah"]');
  const content = trash?.querySelector<HTMLElement>('[data-trash]');
  const empty = trash?.querySelector<HTMLButtonElement>('[data-trash-empty]');
  const undo = trash?.querySelector<HTMLButtonElement>('[data-trash-undo]');
  const done = trash?.querySelector<HTMLElement>('[data-trash-done]');
  const thrown = trash?.querySelector<HTMLElement>('[data-trash-icons]');
  if (!trash || !content || !empty || !undo || !done || !thrown) return;
  /** Isinya sudah dikosongkan. Ikon yang dibuang sesudahnya tetap masuk. */
  let emptied = false;
  let gone: string[] = [];

  const designs = [...content.querySelectorAll<HTMLElement>('[data-design]')];
  const picks = [...content.querySelectorAll<HTMLElement>('[data-pick]')];
  picks.forEach((pick, chosen) =>
    pick.addEventListener('click', () => {
      picks.forEach((other, i) => other.setAttribute('aria-pressed', String(i === chosen)));
      designs.forEach((design, i) => (design.hidden = i !== chosen));
      trash.querySelector('[data-window-content]')?.scrollTo({ top: 0 });
    }),
  );
  for (const design of designs) {
    const range = design.querySelector('input')!;
    range.addEventListener('input', () => design.style.setProperty('--cut', `${range.value}%`));
  }

  const full = desktop.querySelector<HTMLImageElement>('[data-open="sampah"] img')?.src;
  const bare = done.querySelector('img')?.src;
  /** Ikonnya ikut kosong atau terisi di desktop, taskbar, dan jendelanya. */
  function show(): void {
    const inside = icons.discarded().filter(({ id }) => !gone.includes(id));
    const isEmpty = emptied && inside.length === 0;
    if (full && bare) {
      for (const icon of desktop.querySelectorAll('img')) {
        if (!done!.contains(icon) && icon.src === (isEmpty ? full : bare)) icon.src = isEmpty ? bare : full;
      }
    }
    thrown!.hidden = inside.length === 0;
    thrown!.querySelector('ul')!.replaceChildren(
      ...inside.map(({ id, name, picture }) => {
        const row = document.createElement('li');
        const image = document.createElement('img');
        Object.assign(image, { src: picture, alt: '', width: 48, height: 48 });
        const label = document.createElement('span');
        label.textContent = name;
        const back = document.createElement('button');
        back.type = 'button';
        back.textContent = thrown!.dataset.back!;
        back.ariaLabel = thrown!.dataset.restore!.replace('{name}', name);
        back.addEventListener('click', () => icons.restore(id));
        row.append(image, label, back);
        return row;
      }),
    );
    content!.hidden = emptied;
    done!.hidden = !isEmpty;
    empty!.disabled = isEmpty;
  }

  function setEmpty(isEmpty: boolean): void {
    emptied = isEmpty;
    gone = isEmpty ? icons.discarded().map(({ id }) => id) : [];
    show();
    (isEmpty ? undo : trash!.querySelector<HTMLElement>('[data-window-content]'))?.focus({ preventScroll: true });
  }
  empty.addEventListener('click', () => setEmpty(true));
  undo.addEventListener('click', () => setEmpty(false));
  icons.onTrash(() => {
    const hadFocus = thrown.contains(document.activeElement);
    show();
    if (hadFocus) trash.querySelector<HTMLElement>('[data-window-content]')?.focus({ preventScroll: true });
  });
  show();
}
