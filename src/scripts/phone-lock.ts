import { moonAge } from '../lib/moon';
import { dragged, glideAt, glideMs, HORIZON, morningAt, opens } from '../lib/sunrise';
import type { Stage } from '../lib/stage';
import { shade } from './moon';
import { onPhone } from './on-phone';

/** Digeser sejauh ini baru dianggap menggeser, bukan mengetuk. */
const LOOSE = 6;
/** Layar utamanya muncul selagi mataharinya menyelesaikan terbitnya: paling lama selambat ini setelah dilepas. */
const OPEN_MS = 380;
/** Sebanyak ini pemandangannya mendekat, jadi rumputnya naik ke belakang ikon. */
const CLOSER = 0.14;
/** Layar utama yang ditinggalkan memudar selama ini. Sama dengan di phone.css. */
const LEAVE_MS = 260;

interface Options {
  still: () => boolean;
  /** Mulai terbuka: saatnya berbunyi. */
  onRise: () => void;
  /** Layar utamanya tampil. */
  onOpen: () => void;
}

/**
 * Layar kunci HP. Jari yang bergeser ke atas menerbitkan mataharinya: malam, senja, lalu siang di foto yang sama. Dilepas
 * terlalu cepat, kembali malam. Tombolnya melakukan hal yang sama untuk yang tidak bisa menggeser.
 */
export function setupPhoneLock({ still, onRise, onOpen }: Options) {
  const sky = document.querySelector<HTMLElement>('[data-phone-sky]')!;
  const lock = document.querySelector<HTMLElement>('[data-phone-lock]')!;
  const button = lock.querySelector<HTMLElement>('[data-lock-open]')!;
  const words = lock.querySelectorAll<HTMLElement>('[data-lock-words]');
  const faces = document.querySelectorAll<HTMLElement>('[data-phone-face]');
  const scene = sky.querySelector<HTMLElement>('.phone-scene')!;
  const [dusk, day, sun] = ['.phone-dusk', '.phone-day', '.phone-sun'].map((name) => sky.querySelector<HTMLElement>(name)!) as [HTMLElement, HTMLElement, HTMLElement];
  const disc = sun.firstElementChild as HTMLElement;
  let stage: Stage | undefined;
  let progress = 0;
  let frame = 0;
  let opening: number | undefined;

  function paint(next: number): void {
    progress = next;
    const morning = morningAt(next);
    dusk.style.opacity = String(morning.dusk);
    day.style.opacity = String(morning.day);
    scene.style.transform = `scale(${1 + CLOSER * morning.near})`;
    sun.style.opacity = String(morning.sun.light);
    disc.style.left = `${morning.sun.x * 100}%`;
    disc.style.top = `${morning.sun.y * 100}%`;
    for (const part of words) part.style.opacity = String(morning.words);
    for (const face of faces) face.style.setProperty('--risen', String(next));
  }

  function glide(to: number): void {
    cancelAnimationFrame(frame);
    if (still()) return paint(to);
    const [from, start] = [progress, performance.now()];
    const long = glideMs(from, to);
    const step = (now: number) => {
      const share = Math.max(0, now - start) / long;
      paint(glideAt(from, to, share));
      if (share < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function open(): void {
    if (opening !== undefined || stage !== 'login') return;
    onRise();
    const wait = still() ? 0 : OPEN_MS * (1 - progress);
    glide(1);
    opening = window.setTimeout(() => {
      opening = undefined;
      onOpen();
    }, wait);
  }

  lock.addEventListener('pointerdown', (event) => {
    if (opening !== undefined || event.button !== 0 || !event.isPrimary) return;
    if (event.target instanceof Element && event.target.closest('a, [data-lock-bar]')) return;
    cancelAnimationFrame(frame);
    const [from, start] = [event.clientY, progress];
    let last = { y: from, at: event.timeStamp };
    let speed = 0;
    let moved = false;
    const stop = new AbortController();
    const { signal } = stop;
    lock.addEventListener(
      'pointermove',
      ({ clientY, timeStamp }) => {
        if (!moved && Math.abs(from - clientY) < LOOSE) return;
        // Baru ditahan setelah bergeser, supaya ketukan di tombolnya tetap menjadi klik.
        if (!moved) lock.setPointerCapture(event.pointerId);
        moved = true;
        const passed = timeStamp - last.at;
        if (passed > 0) speed = speed * 0.4 + (((last.y - clientY) / (lock.clientHeight / 2)) * 1000 * 0.6) / passed;
        last = { y: clientY, at: timeStamp };
        paint(dragged(start, from - clientY, lock.clientHeight));
      },
      { signal },
    );
    const end = ({ type, timeStamp }: PointerEvent) => {
      stop.abort();
      if (!moved) return progress > 0 && progress < 1 ? glide(0) : undefined;
      // Berhenti dulu sebelum dilepas bukan sentakan.
      const flick = type === 'pointerup' && timeStamp - last.at < 80 ? speed : 0;
      if (type === 'pointerup' && opens(progress, flick)) open();
      else glide(0);
    };
    lock.addEventListener('pointerup', end, { signal });
    lock.addEventListener('pointercancel', end, { signal });
  });
  button.addEventListener('click', open);

  return {
    /** Garis cakrawalanya, dalam piksel dari atas layar. Bumi mendarat di sini. */
    horizon: () => window.innerHeight * HORIZON,

    show(next: Stage): void {
      const before = stage;
      stage = next;
      if (!onPhone.matches) return;
      if (next !== 'login' && next !== 'desktop') {
        cancelAnimationFrame(frame);
        window.clearTimeout(opening);
        opening = undefined;
        return paint(0);
      }
      // Foto senjanya dan batas kotanya diambil setelah layar kuncinya tampil.
      window.setTimeout(() => sky.classList.add('is-ready'), 50);
      if (next === 'desktop') {
        if (before !== 'login') paint(1);
        return;
      }
      // Bulannya malam ini, dengan fasenya yang sebenarnya.
      shade(sky.querySelector('canvas')!, moonAge(new Date()));
      if (before !== 'desktop' || still()) return paint(0);
      // Dikunci: layar utamanya memudar, dan malamnya turun lagi.
      document.body.classList.add('is-locking');
      window.setTimeout(() => document.body.classList.remove('is-locking'), LEAVE_MS);
      glide(0);
    },
  };
}
