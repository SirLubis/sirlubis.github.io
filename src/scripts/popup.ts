/**
 * Menu yang dibuka tombol di taskbar. Ditutup oleh pilihan di dalamnya, dan oleh klik atau fokus di
 * luarnya. Isi yang bertanda `data-stay` boleh diklik tanpa menutup menunya. `ready`: tombolnya sedang berarti membuka
 * menu, bukan yang lain.
 */
export function setupPopup(button: HTMLElement, panel: HTMLElement, ready = () => true) {
  let isOpen = false;

  function setOpen(open: boolean): void {
    if (open === isOpen) return;
    isOpen = open;
    if (open) panel.dispatchEvent(new Event('popup-open'));
    panel.hidden = !open;
    if (!open) panel.dispatchEvent(new Event('popup-close'));
    button.setAttribute('aria-expanded', String(open));
    if (open) focusFirst();
  }

  /** Di layar sentuh kotak isian dilewati, supaya papan ketik tidak muncul sendiri. */
  function focusFirst(): void {
    const touch = window.matchMedia('(pointer: coarse)').matches;
    for (const element of panel.querySelectorAll<HTMLElement>('input, a, button')) {
      if (touch && element.closest('form')) continue;
      element.focus();
      if (document.activeElement === element) return;
    }
  }

  document.addEventListener('click', ({ target }) => {
    if (!(target instanceof Element)) return;
    if (button.contains(target)) setOpen(!isOpen && ready());
    else if (!panel.contains(target)) setOpen(false);
    else if (target.closest('a, button') && !target.closest('[data-stay]')) setOpen(false);
  });

  document.addEventListener('focusin', ({ target }) => {
    if (target instanceof Node && !panel.contains(target) && !button.contains(target)) {
      setOpen(false);
    }
  });

  return {
    /** Menutup menu dan mengembalikan fokus. `false` jika menunya memang tertutup. */
    dismiss(): boolean {
      if (!isOpen) return false;
      setOpen(false);
      button.focus();
      return true;
    },
  };
}
