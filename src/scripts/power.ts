import type { Color } from '../lib/daylight';
import { createSheet } from './sheet';
import type { Sound } from './sound';

/** Setelah layar Power tampil, sampai kertas posternya disiapkan. */
const LATER_MS = 1800;

/** Versi ringkas di layar Power: posternya melengkung saat ditunjuk, dan menjadi halamannya saat diklik. */
export function setupPower(screen: HTMLElement, still: () => boolean, light: () => Color, sound: Sound): void {
  const link = screen.querySelector<HTMLAnchorElement>('.sheet')!;
  const sheet = createSheet(screen, link, light);
  let leaving = false;

  const point = ({ clientX }: PointerEvent) => {
    if (still() || leaving) return;
    sound.prepare('paper');
    sheet.point(clientX);
  };
  const lower = () => {
    if (!leaving) sheet.lower();
  };
  link.addEventListener('pointerenter', point);
  link.addEventListener('pointermove', point);
  link.addEventListener('pointerdown', point);
  link.addEventListener('pointerleave', lower);
  link.addEventListener('pointercancel', lower);
  link.addEventListener('focus', () => {
    if (!still() && link.matches(':focus-visible')) sheet.point();
  });
  link.addEventListener('blur', lower);
  window.setTimeout(() => {
    if (!still() && document.body.dataset.stage === 'power') sheet.warm();
  }, LATER_MS);

  link.addEventListener('click', async (event) => {
    // Membuka di tab baru dan sejenisnya tetap urusan browser.
    if (still() || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (leaving) return;
    leaving = true;
    // Sama dengan tombol lain: gerakannya mulai dulu, baru perangkat suaranya disiapkan.
    window.setTimeout(() => {
      sound.unlock();
      sound.play('paper');
    }, 30);
    // Animasinya boleh gagal, tautannya tidak.
    await sheet.leave().catch(() => undefined);
    window.location.assign(link.href);
  });

  // Tombol Back bisa menampilkan halaman yang masih diingat browser, dengan lembaran yang sudah terbang.
  window.addEventListener('pageshow', () => {
    leaving = false;
    sheet.rest();
  });
}
