import { onPhone } from './on-phone';

/**
 * Halaman kedua Pemutar Musik di HP: daftar lagunya, atau papan beatnya. Tombol Kembali membawa pulang ke pemutarnya
 * dulu, lihat INNER di phone.ts. Di laptop semuanya sudah terlihat bersebelahan.
 */
export function setupMusicPages(frame: HTMLElement): void {
  const player = frame.querySelector<HTMLElement>('[data-player]')!;
  const back = frame.querySelector<HTMLButtonElement>('[data-music-back]')!;
  const songs = frame.querySelector<HTMLButtonElement>('[data-music-songs]')!;
  const beat = frame.querySelector<HTMLButtonElement>('[data-beat-open]')!;
  const toggle = player.querySelector<HTMLElement>('[data-music="toggle"]')!;

  const show = () => (back.hidden = !player.hasAttribute('data-listing') && !player.hasAttribute('data-beating'));
  function list(open: boolean): void {
    player.toggleAttribute('data-listing', open);
    show();
  }

  songs.addEventListener('click', () => {
    list(true);
    const now = player.querySelector<HTMLElement>('[data-music-track][aria-current]');
    now?.scrollIntoView({ block: 'center' });
    now?.focus({ preventScroll: true });
  });
  beat.addEventListener('click', show);
  back.addEventListener('click', () => {
    const from = player.hasAttribute('data-beating') ? beat : songs;
    if (from === beat) beat.click();
    list(false);
    from.focus({ preventScroll: true });
  });
  for (const track of player.querySelectorAll('[data-music-track]')) {
    track.addEventListener('click', () => {
      if (!player.hasAttribute('data-listing')) return;
      list(false);
      toggle.focus({ preventScroll: true });
    });
  }
  // HP-nya diputar sampai selebar laptop: di sana daftarnya sudah terlihat.
  onPhone.addEventListener('change', () => list(false));
  frame.addEventListener('window-close', () => list(false));
}
