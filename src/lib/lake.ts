import type { Box } from './paper';
import { WELCOME_MS } from './stage';

/** Garis air danaunya, di depan pohon-pohonnya, dalam bagian tinggi foto desktop. Di login juga dalam bagian tinggi layar. */
export const SHORE = 0.745;

interface Size {
  width: number;
  height: number;
}

/** Letak foto desktopnya di layar, sama dengan `center 30% / cover` di CSS. */
export function coverBox(photo: Size, screen: Size): Box {
  const scale = Math.max(screen.width / photo.width, screen.height / photo.height);
  const [width, height] = [photo.width * scale, photo.height * scale];
  return { left: (screen.width - width) / 2 || 0, top: (screen.height - height) * 0.3 || 0, width, height };
}

/**
 * Login adalah tempat yang sama dengan desktopnya, malam hari dan dengan danau di depannya. `box` letaknya di desktop,
 * `shore` garis airnya di sana, dan `lift` seberapa jauh pemandangannya dinaikkan di login supaya danaunya terlihat.
 */
export function viewOf(photo: Size, screen: Size): { box: Box; shore: number; lift: number } {
  const box = coverBox(photo, screen);
  const shore = box.top + box.height * SHORE;
  return { box, shore, lift: Math.max(0, shore - screen.height * SHORE) };
}

const smooth = (value: number) => {
  const part = Math.min(1, Math.max(0, value));
  return part * part * (3 - 2 * part);
};

/**
 * Setelah akunnya dipilih, malamnya menjadi pagi, `ms` sejak itu. Semuanya 0 sampai 1: terang langitnya, tinggi
 * mataharinya, surutnya air, turunnya pemandangan ke letaknya di desktop, dan gelapnya langit di belakang tulisannya.
 */
export function dawning(ms: number): { light: number; sun: number; tide: number; down: number; dusk: number } {
  const share = ms / WELCOME_MS;
  return {
    light: smooth((share - 0.03) / 0.6),
    sun: smooth((share - 0.1) / 0.84),
    tide: smooth((share - 0.36) / 0.56),
    down: smooth((share - 0.06) / 0.88),
    dusk: 1 - smooth((share - 0.75) / 0.18),
  };
}
