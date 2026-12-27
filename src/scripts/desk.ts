import { PHOTO_WIDTH } from '../lib/camera';
import { asName, DEGAUSS_MS, KEYS, keyAt, sway, typed, type Key } from '../lib/desk';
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
  /** Bunyi satu tuts. */
  strike: (key: string, way: 'down' | 'up') => void;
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
export function setupDesk(room: HTMLElement, { still, play, strike, start, write, flicker }: Options) {
  const find = <T extends Element>(selector: string) => room.querySelector<T>(selector)!;
  const mouse = find<HTMLButtonElement>('.desk-mouse');
  const board = find<HTMLButtonElement>('.keyboard');
  const cap = find<HTMLElement>('.key-down');
  const phone = find<HTMLInputElement>('.desk-input');
  const plane = find<HTMLElement>('.room-plane');

  let active = false;
  let frame = 0;
  let saver: ReturnType<typeof createSaver> | undefined;
  let showing: Saver | null = null;
  let resting: number | undefined;
  let text = '';
  let forgetting: number | undefined;
  let degaussAt = -Infinity;
  /** Tuts yang sedang tertekan, dan bayangannya di foto. */
  const held = new Map<string, HTMLElement | undefined>();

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

  /** Tutsnya turun dan tetap di bawah sampai `lift`. */
  function press(id: string, key: Key | undefined): void {
    if (held.has(id)) return;
    let sunk: HTMLElement | undefined;
    if (key) {
      sunk = cap.cloneNode() as HTMLElement;
      sunk.style.left = `calc(${key.x.toFixed(1)} * var(--k))`;
      sunk.style.top = `calc(${key.y.toFixed(1)} * var(--k))`;
      sunk.style.width = `calc(${key.wide} * var(--k))`;
      sunk.classList.add('is-down');
      cap.after(sunk);
    }
    held.set(id, sunk);
    strike(id, 'down');
  }

  function lift(id: string): void {
    if (!held.has(id)) return;
    const sunk = held.get(id);
    held.delete(id);
    strike(id, 'up');
    if (!sunk) return;
    sunk.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, delay: 40, fill: 'both' }).onfinish = () => sunk.remove();
  }
  const liftAll = () => [...held.keys()].forEach(lift);

  const keyOf = (char: string) => KEYS.find((one) => one.char === char.toLowerCase());
  /** Diketik tanpa tuts yang ditahan: dari papan ketik HP. */
  function tap(char: string): void {
    press(char, keyOf(char));
    window.setTimeout(() => lift(char), 70);
  }

  // Ditekan dengan mouse. Digeser selagi ditekan, tuts-tuts yang dilewati ikut berbunyi.
  let under: string | undefined;
  function slide(event: PointerEvent): void {
    const char = keyAt(photo(event))?.char;
    if (char === under) return;
    if (under) lift(under);
    under = char;
    if (!char) return;
    press(char, keyOf(char));
    say(typed(text, char));
  }
  board.addEventListener('pointerdown', (event) => {
    if (event.button || event.pointerType === 'touch') return;
    board.setPointerCapture(event.pointerId);
    slide(event);
  });
  board.addEventListener('pointermove', (event) => board.hasPointerCapture(event.pointerId) && slide(event));
  for (const event of ['pointerup', 'pointercancel'] as const) {
    board.addEventListener(event, () => {
      if (under) lift(under);
      under = undefined;
    });
  }

  // Di layar sentuh tuts di fotonya terlalu kecil untuk jari, jadi yang muncul papan ketik HP-nya sendiri.
  board.addEventListener('click', (event) => {
    if ((event as PointerEvent).pointerType !== 'touch') return;
    phone.value = text;
    phone.focus({ preventScroll: true });
  });
  phone.addEventListener('input', () => {
    const next = phone.value.trimStart().slice(0, phone.maxLength);
    if (next.length < text.length) tap('Backspace');
    else if (next !== text) tap([...next].at(-1)!);
    say(next);
  });
  phone.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    phone.blur();
    start();
  });

  document.addEventListener('keyup', ({ key }) => lift(key.length === 1 ? key.toLowerCase() : key));
  window.addEventListener('blur', liftAll);
  document.addEventListener('keydown', (event) => {
    if (!active || event.target === phone || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const { activeElement: focused } = document;
    // Tombol lain yang sedang difokus tetap memakai Enter dan spasinya sendiri.
    const free = !focused || focused === document.body || focused === board;
    if (event.key === 'Enter' && text && free) {
      event.preventDefault();
      press('Enter', undefined);
      start();
    } else if ((event.key.length === 1 && (event.key !== ' ' || free)) || (event.key === 'Backspace' && text)) {
      if (event.key === ' ' && !text) return;
      event.preventDefault();
      const id = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      press(id, keyOf(event.key));
      say(typed(text, event.key));
    }
  });

  find('.degauss').addEventListener('click', () => {
    flicker(DEGAUSS_MS);
    if (still()) return;
    degaussAt = performance.now();
    if (!frame) frame = requestAnimationFrame(step);
  });

  return {
    /** Yang sedang tertulis di monitornya, sebagai nama. */
    get name(): string {
      return asName(text);
    },

    /** Screensaver-nya diunduh lebih dulu, supaya klik pertama di mouse-nya langsung terlihat. */
    prepare: () => void load(),

    /** Hanya bekerja selagi layar Power tampil. */
    show(on: boolean): void {
      active = on;
      window.clearTimeout(forgetting);
      if (on) return;
      liftAll();
      phone.blur();
      phone.value = '';
      void turnTo(null);
      cancelAnimationFrame(frame);
      frame = 0;
      text = '';
      for (const name of ['--sway', '--stretch', '--fringe']) room.style.removeProperty(name);
    },
  };
}
