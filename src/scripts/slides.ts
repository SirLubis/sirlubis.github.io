import { onSwipe } from './swipe';

/** Lama tiap karya tampil. */
const SHOW_MS = 7000;

/**
 * Gadget karya yang bergantian sendiri. Berhenti selama ditunjuk, difokus, atau dijeda, dan tidak
 * pernah bergerak sendiri untuk pengunjung yang mengurangi gerakan.
 */
export function setupSlides(gadget: HTMLElement, still: () => boolean): void {
  const slides = [...gadget.querySelectorAll<HTMLElement>('[data-slide]')];
  const pause = gadget.querySelector<HTMLButtonElement>('[data-slide-pause]');
  const next = gadget.querySelector<HTMLButtonElement>('[data-slide-next]');
  if (slides.length < 2 || !pause || !next) return;
  let current = 0;
  let paused = false;
  let timer: number | undefined;

  function select(index: number): void {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.toggleAttribute('data-current', i === current);
      slide.inert = i !== current;
    });
    // Gambar berikutnya disiapkan lebih dulu, supaya pergantiannya tidak pernah kosong.
    const image = slides[(current + 1) % slides.length].querySelector('img');
    if (image && gadget.clientWidth > 0) image.loading = 'eager';
    schedule();
  }

  function schedule(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const busy = paused || still() || gadget.clientWidth === 0 || gadget.matches(':hover, :focus-within');
      if (busy || document.visibilityState !== 'visible') schedule();
      else select(current + 1);
    }, SHOW_MS);
  }

  pause.addEventListener('click', () => {
    paused = !paused;
    pause.toggleAttribute('data-paused', paused);
    pause.setAttribute('aria-label', (paused ? pause.dataset.labelPlay : pause.dataset.labelPause) ?? '');
  });
  next.addEventListener('click', () => select(current + 1));
  onSwipe(gadget, (step) => select(current + step));
  select(0);
}
