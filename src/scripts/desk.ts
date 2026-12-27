import { PHOTO_WIDTH } from '../lib/camera';
import { DEGAUSS_MS, KEYS, keyAt, sway, typed, type Key } from '../lib/desk';
import type { Point } from '../lib/homography';
import { following, type Saver } from '../lib/saver';
import type { createSaver } from './saver';
import type { SoundName } from './sound';

/** Tulisan yang ditinggalkan hilang lagi setelah ini. */
const FORGET_MS = 9000;
/** Screensaver yang ditinggalkan memberi tempat lagi untuk nama dan petunjuknya. */
const SAVER_MS = 45_000;

interface Options {
  still: () => boolean;
  play: (name: SoundName) => void;
  /** Menyalakan komputernya. */
  start: () => void;
  /** Menulis di baris bawah monitornya. Kosong berarti kembali ke petunjuknya. */
  write: (text: string) => void;
  /** Terang layarnya berkedip selama milidetik ini. */
  flicker: (ms: number) => void;
}

/**
 * Komputer di foto mejanya ikut bekerja sebelum dinyalakan: mouse-nya memutar screensaver di monitornya, tutsnya bisa
 * ditekan, dan tombol kecil di monitornya menghilangkan belang layarnya.
 */
export function setupDesk(room: HTMLElement, { still, play, start, write, flicker }: Options) {
  const find = <T extends Element>(selector: string) => room.querySelector<T>(selector)!;
  const mouse = find<HTMLButtonElement>('.desk-mouse');
  const board = find<HTMLButtonElement>('.keyboard');
  const caps = [...room.querySelectorAll<HTMLElement>('.key-down')];
  const plane = find<HTMLElement>('.room-plane');

  let active = false;
  let frame = 0;
  let saver: ReturnType<typeof createSaver> | undefined;
  let showing: Saver | null = null;
  let resting: number | undefined;
  let text = '';
  let forgetting: number | undefined;
  let degaussAt = -Infinity;

  /** Titik di jendela, dalam piksel foto. */
  function photo({ clientX, clientY }: MouseEvent): Point {
    const { left, top, width } = room.getBoundingClientRect();
    const k = width / PHOTO_WIDTH;
    return [(clientX - left) / k, (clientY - top) / k];
  }

  function step(at: number): void {
    const shaking = at - degaussAt < DEGAUSS_MS;
    const { move, stretch, color } = sway(at - degaussAt);
    room.style.setProperty('--sway', `calc(${move[0].toFixed(1)} * var(--k)) calc(${move[1].toFixed(1)} * var(--k))`);
    room.style.setProperty('--stretch', stretch.toFixed(4));
    room.style.setProperty('--fringe', color.toFixed(3));
    frame = active && shaking ? requestAnimationFrame(step) : 0;
  }

  const load = () => import('./saver');
  /** Memutar `next`, atau kembali ke tulisannya. */
  async function turnTo(next: Saver | null): Promise<void> {
    showing = next;
    window.clearTimeout(resting);
    room.classList.toggle('has-saver', Boolean(next));
    if (!next) {
      saver?.stop();
      return;
    }
    resting = window.setTimeout(() => turnTo(null), SAVER_MS);
    const { createSaver } = await load();
    saver ??= createSaver(plane, { still, name: plane.dataset.name!, view: plane.dataset.view! });
    // Selagi diunduh pengunjungnya bisa sudah menyalakan komputernya.
    if (showing === next && !(await saver.show(next)) && showing === next) void turnTo(null);
  }

  mouse.addEventListener('click', () => void turnTo(following(showing)));
  // Gambarnya sudah siap saat diklik.
  for (const event of ['pointerenter', 'focus']) mouse.addEventListener(event, () => void load(), { once: true });
  // Arah terbangnya, sudut pandangnya, dan miringnya hurufnya mengikuti mouse pengunjung.
  document.addEventListener('pointermove', ({ clientX, clientY }) => {
    if (showing) saver?.point((clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2);
  });

  function say(next: string): void {
    text = next;
    write(text);
    window.clearTimeout(forgetting);
    if (text && showing) void turnTo(null);
    if (text) forgetting = window.setTimeout(() => say(''), FORGET_MS);
  }

  function press(key: Key): void {
    const cap = caps.shift()!;
    caps.push(cap);
    cap.style.left = `calc(${key.x.toFixed(1)} * var(--k))`;
    cap.style.top = `calc(${key.y.toFixed(1)} * var(--k))`;
    cap.style.width = `calc(${key.wide} * var(--k))`;
    cap.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], 210);
  }

  function type(char: string, sounding = true): void {
    const key = KEYS.find((one) => one.char === char.toLowerCase());
    if (key) press(key);
    if (sounding) play('key');
    say(typed(text, char));
  }

  board.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    const key = keyAt(photo(event));
    if (key) type(key.char, false);
  });

  document.addEventListener('keydown', (event) => {
    if (!active || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const { activeElement: focused } = document;
    // Tombol lain yang sedang difokus tetap memakai Enter dan spasinya sendiri.
    const free = !focused || focused === document.body || focused === board;
    if (event.key === 'Enter' && text && free) {
      event.preventDefault();
      start();
    } else if ((event.key.length === 1 && (event.key !== ' ' || free)) || (event.key === 'Backspace' && text)) {
      if (event.key === ' ' && !text) return;
      event.preventDefault();
      type(event.key);
    }
  });

  find('.degauss').addEventListener('click', () => {
    flicker(DEGAUSS_MS);
    if (still()) return;
    degaussAt = performance.now();
    if (!frame) frame = requestAnimationFrame(step);
  });

  return {
    /** Hanya bekerja selagi layar Power tampil. */
    show(on: boolean): void {
      active = on;
      window.clearTimeout(forgetting);
      if (on) return;
      void turnTo(null);
      cancelAnimationFrame(frame);
      frame = 0;
      text = '';
      for (const name of ['--sway', '--stretch', '--fringe']) room.style.removeProperty(name);
    },
  };
}
