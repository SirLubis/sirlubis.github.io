import type { Sound } from './sound';

/** Penggeser volume, dan semua tombol bisu di halaman. */
export function setupVolume(sound: Sound): void {
  const toggles = document.querySelectorAll<HTMLElement>('[data-sound-toggle]');
  const signs = document.querySelectorAll<HTMLElement>('.sound-button');
  const sliders = document.querySelectorAll<HTMLInputElement>('[data-volume]');
  const text = document.querySelector<HTMLElement>('[data-volume-text]')!;
  const percent = new Intl.NumberFormat(document.documentElement.lang, { style: 'percent' });

  function show(): void {
    for (const { dataset, ...button } of [...toggles].map((element) => ({ dataset: element.dataset, element }))) {
      button.element.setAttribute('aria-label', (sound.muted ? dataset.labelUnmute : dataset.labelMute) ?? '');
    }
    const silent = sound.muted || sound.level === 0;
    for (const sign of signs) sign.toggleAttribute('data-muted', silent);
    const level = silent ? 0 : sound.level;
    for (const slider of sliders) {
      slider.value = String(Math.round(level * 100));
      slider.style.setProperty('--level', String(level));
      slider.setAttribute('aria-valuetext', percent.format(level));
    }
    text.textContent = percent.format(level);
  }

  for (const slider of sliders) {
    slider.addEventListener('input', () => sound.setLevel(Number(slider.value) / 100));
    // Dilepas: satu bunyi, supaya terdengar sekeras apa. Di pemutar musik lagunya sendiri yang terdengar.
    if (slider.closest('.player')) continue;
    slider.addEventListener('change', () => {
      sound.unlock();
      sound.play('right');
    });
  }
  document.addEventListener('click', ({ target }) => {
    if (target instanceof Element && target.closest('[data-sound-toggle]')) sound.setMuted(!sound.muted);
  });
  sound.watch(show);
  show();
}
