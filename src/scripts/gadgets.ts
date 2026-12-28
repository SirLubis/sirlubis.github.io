import { readItem, saveItem } from './storage';

const KEY = 'gadget';

/** Bilah gadgetnya dua halaman. Panah di kiri dan kanan jam menggantinya, dan halamannya diingat. Di HP hanya halaman pertama. */
export function setupGadgets(bar: HTMLElement, { store, still }: { store: Storage | null; still: () => boolean }): void {
  const arrows = [...bar.querySelectorAll<HTMLButtonElement>('[data-gadget-page]')];

  function show(page: string): void {
    bar.dataset.page = page;
    for (const arrow of arrows) arrow.disabled = arrow.dataset.gadgetPage === page;
  }

  for (const arrow of arrows) {
    arrow.addEventListener('click', () => {
      const page = arrow.dataset.gadgetPage!;
      show(page);
      saveItem(store, KEY, page === '1' ? null : page);
      // Panah yang ditekan sekarang mati, jadi fokusnya pindah ke pasangannya.
      arrows.find((other) => other !== arrow)?.focus({ preventScroll: true });
      if (still()) return;
      const from = page === '1' ? '-3rem 0' : '3rem 0';
      [...bar.querySelectorAll(`:scope > [data-on='${page}']`)].forEach((gadget, i) =>
        gadget.animate([{ translate: from, opacity: 0 }, {}], { duration: 280, delay: i * 60, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' }),
      );
    });
  }
  show(readItem(store, KEY) === '2' ? '2' : '1');
}
