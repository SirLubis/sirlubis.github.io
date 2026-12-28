/** Bagian desktop yang bukan latar kosong. */
const BUSY = 'button, a, input, .note, .window, .sidebar, .taskbar, .start-menu, .flyout, .phone-home, .shelf, .context-menu, [data-balloon]';

export const onBlank = (target: EventTarget | null) => target instanceof Element && !target.closest(BUSY);

/** Bagian bilah tugas yang kosong, dan tombol jendelanya. */
export const onTaskbar = (target: EventTarget | null) =>
  target instanceof Element && target.closest('.taskbar') !== null && !target.closest('.start-button, .language-menu');

export const onIcon = (target: EventTarget | null) => target instanceof Element && target.closest('[data-icon]') !== null;

/**
 * Menu klik kanan, di latar desktop atau di tempat lain yang disetujui `accepts`. `prepare` menyiapkan isinya untuk
 * yang diklik.
 */
export function setupContextMenu(
  desktop: HTMLElement,
  menu: HTMLElement,
  accepts = onBlank,
  prepare?: (target: Element) => void,
) {
  const all = [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
  const icons = desktop.querySelector<HTMLElement>('.icons');
  let items = all;

  function close(): boolean {
    if (menu.hidden) return false;
    menu.hidden = true;
    return true;
  }

  desktop.addEventListener('contextmenu', (event) => {
    close();
    if (!accepts(event.target)) return;
    event.preventDefault();
    prepare?.(event.target as Element);
    menu.hidden = false;
    items = all.filter((item) => item.offsetParent !== null);
    // Tidak keluar dari layar: di dekat tepi, menunya terbuka ke arah sebaliknya.
    const { width, height } = menu.getBoundingClientRect();
    const [right, bottom] = [desktop.clientWidth, desktop.clientHeight];
    menu.style.left = `${Math.max(0, event.clientX + width > right ? event.clientX - width : event.clientX)}px`;
    menu.style.top = `${Math.max(0, event.clientY + height > bottom ? event.clientY - height : event.clientY)}px`;
    items[0]?.focus({ preventScroll: true });
  });

  menu.addEventListener('keydown', (event) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + by + items.length) % items.length]?.focus();
  });
  menu.addEventListener('contextmenu', (event) => event.preventDefault());
  // Klik di mana pun menutupnya, termasuk di pilihannya sendiri.
  document.addEventListener('click', close);
  document.addEventListener('focusin', ({ target }) => target instanceof Node && !menu.contains(target) && close());

  // Segarkan: ikonnya berkedip sekali, persis seperti di komputer lama.
  menu.querySelector('[data-refresh]')?.addEventListener('click', () => {
    icons?.classList.add('is-refreshing');
    window.setTimeout(() => icons?.classList.remove('is-refreshing'), 160);
  });

  return { dismiss: close };
}

/** Kotak seleksi biru: ikon yang tersentuh kotaknya ikut terpilih. Hanya untuk mouse. */
export function setupSelection(desktop: HTMLElement): void {
  const icons = [...desktop.querySelectorAll<HTMLElement>('.icons li > *')];
  const box = document.createElement('div');
  box.className = 'selection';

  desktop.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    // Ikon yang sudah terpilih tetap terpilih: mungkin semuanya akan diseret bersama.
    if (event.target instanceof Element && event.target.closest('[data-picked]')) return;
    for (const icon of icons) icon.removeAttribute('data-picked');
    if (!onBlank(event.target)) return;
    const from = { x: event.clientX, y: event.clientY };
    const stop = new AbortController();
    const { signal } = stop;
    // Tulisan di bawah kotaknya tidak ikut tersorot.
    document.addEventListener('selectstart', (selecting) => selecting.preventDefault(), { signal });

    window.addEventListener(
      'pointermove',
      ({ clientX, clientY }) => {
        const [left, top] = [Math.min(from.x, clientX), Math.min(from.y, clientY)];
        const [width, height] = [Math.abs(clientX - from.x), Math.abs(clientY - from.y)];
        if (!box.isConnected && width + height < 6) return;
        if (!box.isConnected) desktop.querySelector('.surface')?.append(box);
        Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
        for (const icon of icons) {
          const other = icon.getBoundingClientRect();
          const touched = other.left < left + width && other.right > left && other.top < top + height && other.bottom > top;
          icon.toggleAttribute('data-picked', touched);
        }
      },
      { signal },
    );
    const end = () => {
      box.remove();
      stop.abort();
    };
    for (const name of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(name, end, { signal });
  });
}
