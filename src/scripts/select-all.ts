import type { Stage } from '../lib/stage';
import { onBlank } from './context-menu';

const TYPING = 'input, textarea, select, [contenteditable]';

/**
 * Ctrl+A seperti di komputer, bukan seperti di halaman web yang menyorot semuanya: di desktop memilih ikon-ikonnya, di
 * jendela bacaan menyorot tulisan jendela itu saja, dan di layar lain atau di aplikasi tidak melakukan apa-apa.
 */
export function setupSelectAll(desktop: HTMLElement, stage: () => Stage): void {
  /** Yang terakhir diklik desktopnya yang kosong, bukan jendelanya. */
  let blank = false;
  desktop.addEventListener('pointerdown', ({ target }) => (blank = onBlank(target)), { capture: true });
  desktop.addEventListener('window-show', () => (blank = false), { capture: true });

  document.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'a') return;
    if (event.target instanceof Element && event.target.closest(TYPING)) return;
    event.preventDefault();
    if (stage() !== 'desktop') return;

    const front = blank ? null : desktop.querySelector<HTMLElement>('.window[data-active]:not([hidden])');
    const selection = window.getSelection();
    selection?.removeAllRanges();
    if (!front) {
      for (const icon of desktop.querySelectorAll<HTMLElement>('.icons li > *')) icon.toggleAttribute('data-picked', icon.checkVisibility?.() ?? true);
    } else if (front.dataset.frame !== 'app') {
      selection?.selectAllChildren(front.querySelector('[data-window-content]')!);
    }
  });
}
