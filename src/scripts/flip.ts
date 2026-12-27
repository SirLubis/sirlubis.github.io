import { bringToFront } from '../lib/flip';

/** Jendela karya di kepala versi ringkas: yang di belakang diklik untuk maju, yang terdepan membuka karyanya. */
export function setupFlip(): void {
  const stack = document.querySelector<HTMLElement>('[data-flips]');
  const next = stack?.querySelector<HTMLButtonElement>('[data-flip-next]');
  if (!stack || !next) return;

  let order = [...stack.querySelectorAll<HTMLElement>('.flip')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  function show(picked: HTMLElement): void {
    const passed = order.indexOf(picked);
    if (passed < 1) return;
    stack!.classList.add('is-ready');
    order = bringToFront(order, picked);
    order.forEach((flip, i) => {
      const from = getComputedStyle(flip).transform;
      flip.style.setProperty('--i', String(i));
      flip.style.setProperty('--at', String(order.length - i));
      if (calm.matches || i < order.length - passed) return;
      // Yang dilewati keluar ke arah pengunjung, lalu muncul lagi di belakang.
      const to = getComputedStyle(flip).transform;
      flip.animate(
        [
          { transform: from, opacity: 1, zIndex: 20 },
          { transform: `${from} translate3d(-14%, 16%, 12rem)`, opacity: 0, zIndex: 20, offset: 0.45 },
          { transform: `${to} translate3d(0, 0, -8rem)`, opacity: 0, zIndex: 0, offset: 0.5 },
          { transform: to, opacity: 1, zIndex: 0 },
        ],
        { duration: 560, easing: 'ease-out' },
      );
    });
  }

  next.hidden = false;
  next.addEventListener('click', () => show(order[1]!));
  stack.addEventListener('click', (event) => {
    const flip = (event.target as Element).closest<HTMLElement>('.flip');
    // Ctrl/Shift+klik tetap membuka halamannya di tab lain. Enter di papan ketik langsung membuka karyanya.
    if (!flip || flip === order[0] || event.ctrlKey || event.metaKey || event.shiftKey || event.detail === 0) return;
    event.preventDefault();
    show(flip);
  });
  // Dengan Tab, yang dipilih selalu terlihat utuh di depan.
  stack.addEventListener('focusin', (event) => {
    const flip = (event.target as Element).closest<HTMLElement>('.flip');
    if (flip?.matches(':focus-visible')) show(flip);
  });
}
