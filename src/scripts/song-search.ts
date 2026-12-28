import { TRACKS } from '../lib/music';
import { matches } from '../lib/search';

/** Pencarian lagu menurut judul atau musisinya. Lagu yang sedang diputar dan urutannya tidak berubah. */
export function setupSongSearch(player: HTMLElement): void {
  const form = player.querySelector<HTMLFormElement>('[data-music-search]')!;
  const input = form.querySelector('input')!;
  const found = player.querySelector<HTMLElement>('[data-music-found]')!;
  const none = player.querySelector<HTMLElement>('[data-music-none]')!;
  const songs = [...player.querySelectorAll<HTMLButtonElement>('[data-music-track]')];
  const shown = () => songs.filter((song) => !song.parentElement!.hidden);
  /** Di layar sempit panggungnya mengalah selagi mencari, supaya hasilnya tidak tertutup papan ketik HP. */
  const making = (room: boolean) => player.toggleAttribute('data-finding', room);

  function update(): void {
    const query = input.value.trim();
    songs.forEach((song, i) => {
      const { title, composer } = TRACKS[i]!;
      song.parentElement!.hidden = !matches(query, title, composer);
    });
    const count = shown().length;
    none.hidden = count > 0;
    const text = count > 0 ? found.dataset.found!.replace('{count}', String(count)) : none.textContent!;
    found.textContent = query ? text : '';
    if (query) songs[0]!.closest('ol')!.scrollTop = 0;
    else player.querySelector('[data-music-track][aria-current]')?.scrollIntoView({ block: 'nearest' });
  }

  input.addEventListener('input', update);
  input.addEventListener('focus', () => making(true));
  input.addEventListener('blur', () => !input.value.trim() && making(false));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (input.value.trim()) shown()[0]?.click();
  });
  for (const song of songs) song.addEventListener('click', () => making(false));

  player.querySelector('.player-songs')!.addEventListener('keydown', (event) => {
    const { key, isComposing } = event as KeyboardEvent;
    // Papan ketik Jepang atau Mandarin sedang menampilkan pilihan kata.
    if ((key !== 'ArrowDown' && key !== 'ArrowUp') || isComposing) return;
    const stops = [input, ...shown()];
    const at = stops.indexOf(document.activeElement as HTMLInputElement);
    if (at < 0) return;
    event.preventDefault();
    stops[Math.max(0, Math.min(stops.length - 1, at + (key === 'ArrowDown' ? 1 : -1)))]!.focus();
  });
}
