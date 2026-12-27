import { onSwipe } from './swipe';

/** Jendela Galeri: satu gambar besar, dipilih dari gambar kecilnya, tombolnya, papan ketik, atau geseran jari. */
export function setupPhotos(viewer: HTMLElement): void {
  const all = (selector: string) => [...viewer.querySelectorAll<HTMLElement>(selector)];
  const photos = all('[data-photo]');
  const texts = all('[data-photo-text]');
  const picks = all('[data-photo-pick]');
  const count = viewer.querySelector('[data-photo-count]')!;
  let current = 0;

  function select(index: number): void {
    current = (index + photos.length) % photos.length;
    for (const group of [photos, texts]) group.forEach((element, i) => (element.hidden = i !== current));
    picks.forEach((pick, i) => {
      if (i === current) pick.setAttribute('aria-current', 'true');
      else pick.removeAttribute('aria-current');
    });
    count.textContent = `${current + 1} / ${photos.length}`;
  }

  picks.forEach((pick, i) =>
    pick.addEventListener('click', () => {
      select(i);
      // Di HP gambar besarnya ada di atas gambar kecilnya.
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
  onSwipe(viewer.querySelector<HTMLElement>('.photo-stage')!, (step) => select(current + step));
}
