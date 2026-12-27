import { readItem, saveItem } from './storage';

/** Tanda bahwa balonnya sudah pernah muncul, supaya tidak mengganggu dua kali. */
const SEEN_KEY = 'balloon';
const DELAY_MS = 1800;
const STAY_MS = 12_000;
/** Di HP balonnya akan menutupi isi, dan keterangannya sudah ada di jendela Tentang Saya. */
const ROOMY = '(min-width: 768px) and (min-height: 30.0625rem)';

/** Balon pemberitahuan di desktop. Hilang sendiri, kecuali sedang ditunjuk atau dipilih. */
export function setupBalloon(balloon: HTMLElement, session: Storage | null) {
  let timer: number | undefined;

  const hide = () => {
    window.clearTimeout(timer);
    balloon.hidden = true;
  };
  const wait = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, STAY_MS);
  };
  const hold = () => window.clearTimeout(timer);

  balloon.addEventListener('pointerenter', hold);
  balloon.addEventListener('focusin', hold);
  balloon.addEventListener('pointerleave', wait);
  balloon.addEventListener('focusout', wait);
  balloon.addEventListener('click', ({ target }) => {
    if (target instanceof Element && target.closest('button')) hide();
  });

  return {
    /** Dipanggil saat desktop tampil. */
    announce(): void {
      if (readItem(session, SEEN_KEY) || !window.matchMedia(ROOMY).matches) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        saveItem(session, SEEN_KEY, '1');
        balloon.hidden = false;
        wait();
      }, DELAY_MS);
    },
    hide,
  };
}
