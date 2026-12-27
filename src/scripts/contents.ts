/** Sedekat apa judul ke tepi atas isinya sampai dianggap sedang dibaca, dalam piksel. */
const NEAR = 72;

/**
 * Daftar isi di sisi kiri jendela. Yang diklik digulirkan di jendela yang sama, dan bagian yang sedang dibaca ditandai,
 * jadi pengunjung tahu ada di mana tanpa pernah pindah jendela.
 */
export function setupContents(frame: HTMLElement, still: () => boolean): void {
  const content = frame.querySelector<HTMLElement>('[data-window-content]')!;
  const parts = [...frame.querySelectorAll<HTMLElement>('[data-jump]')].flatMap((button) => {
    const target = content.querySelector<HTMLElement>(`#${button.dataset.jump}`);
    return target ? [{ button, target }] : [];
  });
  if (parts.length === 0) return;
  /** Pilihan pengunjung bertahan sampai ia menggulir sendiri: bagian terakhir tidak selalu bisa sampai ke tepi atas. */
  let chosen = false;

  const top = (target: HTMLElement) => target.getBoundingClientRect().top - content.getBoundingClientRect().top;

  function mark(current: HTMLElement): void {
    for (const { button } of parts) {
      if (button === current) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
  }

  function follow(): void {
    if (chosen) return;
    const atEnd = content.scrollTop > 0 && content.scrollTop + content.clientHeight >= content.scrollHeight - 2;
    // Dua bagian yang bersebelahan sama tingginya, jadi yang pertama yang ditandai.
    const passed = parts.filter(({ target }) => top(target) <= (atEnd ? content.clientHeight : NEAR));
    const highest = Math.max(...passed.map(({ target }) => top(target)));
    mark((passed.find(({ target }) => Math.abs(top(target) - highest) < 4) ?? parts[0]!).button);
  }

  for (const { button, target } of parts) {
    button.addEventListener('click', () => {
      chosen = true;
      mark(button);
      content.scrollTo({ top: content.scrollTop + top(target) - 12, behavior: still() ? 'auto' : 'smooth' });
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      // Dimulai ulang kalau diklik dua kali.
      target.classList.remove('is-found');
      void target.offsetWidth;
      target.classList.add('is-found');
    });
    target.addEventListener('animationend', () => target.classList.remove('is-found'));
  }

  for (const event of ['wheel', 'pointerdown', 'touchmove', 'keydown']) {
    content.addEventListener(event, () => (chosen = false), { passive: true });
  }
  content.addEventListener('scroll', follow, { passive: true });
  frame.addEventListener('window-show', () => {
    chosen = false;
    follow();
  });
  mark(parts[0]!.button);
}
