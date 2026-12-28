import { EXTRAS, type WindowId } from '../lib/content';
import { entered, HOME, left, opened, shut, target, type Path } from '../lib/phone-path';
import { onPhone } from './on-phone';
import type { createWindowManager } from './window-manager';

/** Aplikasi yang punya tingkat di dalamnya, dan tombol kembali miliknya sendiri. */
const INNER: Partial<Record<WindowId, string>> = { proyek: '[data-file-bar]', bumi: '[data-earth-back]', musik: '[data-music-back]', tebak: '[data-guess-back]' };
const INSIDE = 'dalam';
/** Tautan yang diklik diberi waktu sebanyak ini untuk pindah halaman, tanpa diganggu riwayatnya. */
const LEAVING_MS = 3000;

interface Options {
  /** Menu bola bumi dan panel jam: selagi terbuka, kembali menutupnya dulu. */
  panels: { panel: HTMLElement; dismiss(): boolean }[];
  still: () => boolean;
  play: (name: 'back') => void;
}

/**
 * Layar utama HP dan aplikasinya. Satu aplikasi memenuhi layar, dan kembali selalu naik satu tingkat, lewat tombol di
 * kepalanya maupun lewat tombol kembali milik HP-nya: tiap tingkat punya satu entri di riwayat browser.
 */
export function setupPhone(desktop: HTMLElement, windowManager: ReturnType<typeof createWindowManager>, { panels, still, play }: Options) {
  const home = desktop.querySelector<HTMLElement>('[data-phone-home]')!;
  const shelf = desktop.querySelector<HTMLElement>('[data-shelf]')!;
  const orb = shelf.querySelector<HTMLElement>('.orb')!;
  const turns = shelf.querySelector<HTMLElement>('[data-shelf-turn]')!;
  const layer = desktop.querySelector<HTMLElement>('.windows')!;
  const pages = home.querySelector<HTMLElement>('[data-home-pages]')!;
  const dots = [...home.querySelectorAll<HTMLElement>('[data-home-dot]')];
  const names = JSON.parse(shelf.dataset.names!) as Record<string, string>;
  const frames = new Map([...desktop.querySelectorAll<HTMLElement>('[data-window]')].map((frame) => [frame.dataset.window as WindowId, frame]));
  let path: Path = HOME;
  /** Ikon yang terakhir membuka aplikasi: aplikasinya membesar dari sana, dan fokusnya pulang ke sana. */
  let opener: HTMLElement | null = null;

  const innerOf = (app: WindowId) => (INNER[app] ? frames.get(app)?.querySelector<HTMLElement>(INNER[app]) : undefined);
  const partOf = (app: WindowId) => {
    const inner = innerOf(app);
    return inner && !inner.hidden ? INSIDE : '';
  };

  function show(): void {
    const top = path.at(-1);
    if (top) desktop.dataset.app = top.app;
    else delete desktop.dataset.app;
    home.inert = Boolean(top);
    shelf.querySelector('ul')!.inert = Boolean(top);
    const bare = Boolean(top) && (EXTRAS as readonly WindowId[]).includes(top!.app);
    shelf.inert = bare;
    turns.hidden = !(top?.app === 'proyek' && top.part);
    desktop.toggleAttribute('data-bare', bare);
    for (const [app, frame] of frames) frame.toggleAttribute('data-inside', app === top?.app && Boolean(top.part));
    orb.setAttribute('aria-label', (top ? orb.dataset.home : orb.dataset.menu)!);
    if (!top) return;
    const to = target(path);
    const back = frames.get(top.app)!.querySelector<HTMLElement>('[data-phone-back]')!;
    const name = to ? names[to.app]! : orb.dataset.home!;
    back.querySelector('span')!.textContent = name;
    back.setAttribute('aria-label', back.dataset.label!.replace('{name}', name));
  }

  function go(next: Path): void {
    if (next === path) return;
    path = next;
    show();
    align();
  }

  /** Sebuah aplikasi maju ke depan, atau semuanya mundur ke layar utama. */
  windowManager.watch((active) => {
    if (!onPhone.matches) return;
    if (active) return go(opened(path, active, partOf(active)));
    go(HOME);
    if (home.contains(opener) || shelf.contains(opener)) opener!.focus({ preventScroll: true });
  });

  /** Masuk dan keluar tingkat di dalam aplikasinya sendiri, misalnya membuka satu karya. */
  for (const app of Object.keys(INNER) as WindowId[]) {
    const inner = innerOf(app);
    if (!inner) continue;
    new MutationObserver(() => {
      if (onPhone.matches && path.at(-1)?.app === app) go(entered(path, app, partOf(app)));
    }).observe(inner, { attributeFilter: ['hidden'] });
    frames.get(app)!.addEventListener('window-close', () => onPhone.matches && go(shut(path, app)));
  }

  const openPanel = () => panels.find(({ panel }) => !panel.hidden);

  /** Naik satu tingkat: menunya, isi aplikasinya, lalu aplikasinya. */
  function up(): void {
    if (openPanel()?.dismiss()) return;
    const top = path.at(-1);
    if (!top) return;
    const to = target(path);
    if (top.part && to?.app === top.app) {
      // Aplikasinya sendiri yang tahu cara keluar, dan berbunyi sendiri. Kadang masih ada satu tingkat lagi di dalamnya.
      const inner = innerOf(top.app)!;
      (inner.querySelector('button') ?? inner).click();
      return go(entered(path, top.app, partOf(top.app)));
    }
    play('back');
    path = left(path);
    windowManager.face(to?.app ?? null);
    show();
    align();
  }

  // Riwayat browser: satu entri untuk tiap tingkat.
  const deep = () => (onPhone.matches ? path.length + (openPanel() ? 1 : 0) : 0);
  const recorded = () => (window.history.state?.phone as number | undefined) ?? 0;
  const record = (phone: number) => ({ ...window.history.state, phone });
  let queued: number | undefined;
  /** Riwayatnya sedang mundur atas permintaan sendiri, bukan karena pengunjung menekan kembali. */
  let returning = false;
  let leaving = 0;

  /** Menyamakan riwayatnya dengan yang terlihat, setelah semua yang dipicu satu ketukan selesai. */
  function align(): void {
    window.clearTimeout(queued);
    queued = window.setTimeout(() => {
      if (returning || performance.now() < leaving) return;
      const by = deep() - recorded();
      for (let i = 0; i < by; i++) window.history.pushState(record(recorded() + 1), '');
      if (by >= 0) return;
      returning = true;
      window.history.go(by);
    });
  }

  window.addEventListener('popstate', () => {
    if (returning) returning = false;
    else for (let by = deep() - recorded(); by > 0; by--) up();
    align();
  });
  // Dimuat ulang di tengah aplikasi: yang tampil layar kunci, jadi entri ini menjadi dasarnya.
  if (recorded()) window.history.replaceState(record(0), '');
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || !(event.target instanceof Element) || !event.target.closest('a[href]')) return;
    leaving = performance.now() + LEAVING_MS;
    window.setTimeout(align, LEAVING_MS + 50);
  });
  window.addEventListener('pageshow', ({ persisted }) => {
    if (!persisted) return;
    [leaving, returning] = [0, false];
    align();
  });
  for (const { panel } of panels) for (const name of ['popup-open', 'popup-close']) panel.addEventListener(name, align);

  // Aplikasinya membesar dari ikon yang diketuk.
  desktop.addEventListener(
    'click',
    ({ target: hit }) => {
      const icon = hit instanceof Element && hit.closest<HTMLElement>('[data-open], [data-project]');
      if (!icon || !onPhone.matches || path.length > 0) return;
      const { left: x, top: y, width, height } = icon.getBoundingClientRect();
      opener = icon;
      layer.style.setProperty('--from', `${x + width / 2}px ${y + height / 2}px`);
    },
    { capture: true },
  );

  // Kedua halamannya. Jamnya mengecil di halaman kedua, supaya isinya lapang.
  const faces = home.querySelectorAll<HTMLElement>('[data-phone-face]');
  function turned(): void {
    const at = pages.clientWidth ? pages.scrollLeft / pages.clientWidth : 0;
    for (const face of faces) {
      face.style.setProperty('--aside', String(Math.min(1, Math.max(0, at))));
      // Di layar pendek jamnya hilang di halaman kedua, jadi tidak boleh ikut tertekan.
      face.toggleAttribute('data-gone', at > 0.95);
    }
    dots.forEach((dot, i) => (i === Math.round(at) ? dot.setAttribute('aria-current', 'true') : dot.removeAttribute('aria-current')));
  }
  const turn = (page: number) => pages.scrollTo({ left: page * pages.clientWidth, behavior: still() ? 'auto' : 'smooth' });
  pages.addEventListener('scroll', turned, { passive: true });
  dots.forEach((dot, i) => dot.addEventListener('click', () => turn(i)));

  desktop.addEventListener('click', ({ target: hit }) => {
    if (hit instanceof Element && hit.closest('[data-phone-back]')) up();
  });

  // Diputar ke layar yang lebih lebar dan kembali: aplikasi yang di depan tetap di depan.
  onPhone.addEventListener('change', () => {
    const active = windowManager.active();
    path = onPhone.matches && active ? opened(HOME, active, partOf(active)) : HOME;
    if (onPhone.matches) windowManager.face(active);
    show();
    align();
    turned();
  });
  show();

  return {
    /** Pulang dari aplikasinya. `false` kalau memang sudah di layar utama. */
    goHome(): boolean {
      if (!onPhone.matches || path.length === 0) return false;
      windowManager.face(null);
      return true;
    },
    /** Escape di papan ketik HP. `false` kalau tidak ada yang bisa ditinggalkan. */
    back(): boolean {
      if (!onPhone.matches || deep() === 0) return false;
      up();
      return true;
    },
    /** Layar utamanya mulai lagi dari halaman pertama. */
    reset(): void {
      pages.scrollLeft = 0;
      turned();
    },
  };
}
