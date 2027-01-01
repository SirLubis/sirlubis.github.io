import { onPhone } from './on-phone';
import { onSwipe } from './swipe';

/**
 * Jendela Galeri: satu gambar besar, dipilih dari gambar kecilnya, tombolnya, papan ketik, atau geseran jari.
 * Di HP semua gambarnya berjajar dan digeser langsung, jadi yang di sebelahnya ikut terlihat selagi digeser.
 */
export function setupPhotos(viewer: HTMLElement, still: () => boolean): void {
  const all = (selector: string) => [...viewer.querySelectorAll<HTMLElement>(selector)];
  const stage = viewer.querySelector<HTMLElement>('.photo-stage')!;
  const photos = all('[data-photo]');
  const texts = all('[data-photo-text]');
  const picks = all('[data-photo-pick]');
  const count = viewer.querySelector('[data-photo-count]')!;
  let current = 0;
  /** Gambar yang dituju gulirannya, sampai jarinya menyentuh lagi. Yang dilewati di jalan tidak ikut terpilih. */
  let goal: number | null = null;

  const at = () => Math.round(stage.scrollLeft / stage.clientWidth);
  const slide = (behavior: ScrollBehavior) => stage.scrollTo({ left: current * stage.clientWidth, behavior });

  function mark(index: number): void {
    current = (index + photos.length) % photos.length;
    photos.forEach((photo, i) => {
      photo.hidden = !onPhone.matches && i !== current;
      photo.querySelector('a')!.tabIndex = i === current ? 0 : -1;
    });
    texts.forEach((text, i) => (text.hidden = i !== current));
    picks.forEach((pick, i) => {
      if (i === current) pick.setAttribute('aria-current', 'true');
      else pick.removeAttribute('aria-current');
    });
    // Di HP gambar kecilnya sebaris. Hanya deretannya yang digeser, bukan isi jendelanya.
    for (const row of ['ul', '.photo-picks'].map((selector) => picks[current]!.closest(selector)!)) {
      const [pick, seen] = [picks[current]!, row].map((element) => element.getBoundingClientRect()) as [DOMRect, DOMRect];
      row.scrollLeft += Math.min(0, pick.left - seen.left) + Math.max(0, pick.right - seen.right);
    }
    count.textContent = `${current + 1} / ${photos.length}`;
  }

  function select(index: number): void {
    mark(index);
    if (!onPhone.matches) return;
    goal = current;
    slide(still() ? 'auto' : 'smooth');
  }

  stage.addEventListener(
    'scroll',
    () => {
      if (!onPhone.matches || stage.clientWidth === 0) return;
      if (goal === null && at() !== current) mark(at());
    },
    { passive: true },
  );
  // Gambar kecilnya diketuk selagi geseran jari masih meluncur: luncurannya mengalahkan yang dituju, jadi diulangi.
  stage.addEventListener('scrollend', () => goal !== null && at() !== goal && slide('auto'));
  stage.addEventListener('pointerdown', () => (goal = null));

  picks.forEach((pick, i) =>
    pick.addEventListener('click', () => {
      select(i);
      // Di jendela yang sempit gambar besarnya ada di atas gambar kecilnya.
      viewer.closest('[data-window-content]')?.scrollTo({ top: 0 });
    }),
  );
  for (const button of all('[data-photo-step]')) {
    button.addEventListener('click', () => select(current + Number(button.dataset.photoStep)));
  }
  viewer.closest('[data-window-content]')?.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[(event as KeyboardEvent).key];
    if (!step) return;
    event.preventDefault();
    select(current + step);
  });
  // Dari pencarian menu Start: jendelanya dibuka window-manager.ts, gambarnya dipilih di sini.
  document.addEventListener('click', ({ target }) => {
    const found = target instanceof Element && target.closest<HTMLElement>('[data-photo-open]');
    if (!found) return;
    mark(Number(found.dataset.photoOpen));
    if (onPhone.matches) slide('auto');
  });
  onSwipe(stage, (step) => !onPhone.matches && select(current + step));

  // Di HP gambarnya sampai ke belakang keterangannya, jadi fotonya sendiri perlu tahu setinggi apa.
  const side = viewer.querySelector<HTMLElement>('.photo-side')!;
  new ResizeObserver(() => viewer.style.setProperty('--side', `${side.offsetHeight}px`)).observe(side);

  // Pindah susunan, atau jendelanya baru tampil: gambarnya kembali ke tempat yang dipilih.
  const settle = () => {
    mark(current);
    if (onPhone.matches) slide('auto');
  };
  onPhone.addEventListener('change', settle);
  viewer.closest('[data-window]')?.addEventListener('window-show', settle);
  mark(0);
}
