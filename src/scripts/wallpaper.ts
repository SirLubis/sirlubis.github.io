import { onPhone } from './on-phone';
import { readItem, saveItem } from './storage';

const KEY = 'latar';
const DAY = 'siang';

/**
 * Pilihan latar desktop. Diingat di browser pengunjung, dan gambarnya diatur di aero.css.
 * `hang` memasang lukisan pengunjung sendiri, sampai halamannya ditutup.
 */
export function setupWallpaper(desktop: HTMLElement, store: Storage | null) {
  const buttons = [...desktop.querySelectorAll<HTMLElement>('[data-wallpaper]')];
  let latest = '';
  const known = (name: string | null) => buttons.some((button) => button.dataset.wallpaper === name);

  let painting = '';

  function hang(url: string): void {
    latest = '';
    desktop.style.backgroundImage = `url("${url}")`;
    if (painting) URL.revokeObjectURL(painting);
    painting = url;
    for (const button of buttons) button.setAttribute('aria-pressed', 'false');
  }

  function choose(name: string): void {
    desktop.style.backgroundImage = '';
    if (name === DAY) delete desktop.dataset.latar;
    else desktop.dataset.latar = name;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.wallpaper === name));
  }

  for (const button of buttons) {
    button.addEventListener('click', async () => {
      const name = button.dataset.wallpaper!;
      latest = name;
      saveItem(store, KEY, name === DAY ? null : name);
      // Diganti setelah gambarnya siap, supaya desktopnya tidak sempat kosong.
      const [wide, tall] = button.dataset.backdrops!.split(' ');
      const photo = new Image();
      photo.src = onPhone.matches ? tall! : wide!;
      await photo.decode().catch(() => undefined);
      if (latest === name) choose(name);
    });
  }
  const saved = readItem(store, KEY);
  if (saved && known(saved)) choose(saved);

  return {
    hang,
    /** Latar bawaannya. Selain itu, matahari terbit di layar selamat datang tidak berakhir di desktopnya. */
    isDay: () => !desktop.dataset.latar && !desktop.style.backgroundImage,
  };
}
