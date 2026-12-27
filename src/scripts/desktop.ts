import type { WindowId } from '../lib/content';
import { BOOTED_KEY, DESKTOP_KEY, initialStage, nextStage, TIMED, type Stage, type StageEvent } from '../lib/stage';
import { setupBalloon } from './balloon';
import { setupBubbles } from './bubbles';
import { setupCalendar } from './calendar';
import { startClock } from './clock';
import { onIcon, onTaskbar, setupContextMenu, setupSelection } from './context-menu';
import { setupContents } from './contents';
import { setupCopy } from './copy';
import { setupCoverFlow } from './cover-flow';
import { setupFlip3d } from './flip-3d';
import { setupGlobeGadget } from './globe-gadget';
import { setupGreeting, GREETING_MS } from './greeting';
import { setupGuess } from './guess';
import { setupIcons } from './icons';
import { setupInfotips } from './infotip';
import { setupLake } from './lake';
import { setupOrbit } from './orbit';
import { TUNES } from '../lib/tunes';
import { setupPhotos } from './photos';
import { setupPopup } from './popup';
import { setupPower } from './power';
import { createProjectFolder } from './folder';
import { rehearse } from './rehearse';
import { setupRoom } from './room';
import { setupSelectAll } from './select-all';
import { setupSlides } from './slides';
import { createSound, type SoundName } from './sound';
import { setupStartSearch } from './start-search';
import { openStorage, saveItem } from './storage';
import { setupTaskPreview } from './task-preview';
import { setupTimeTravel } from './time-travel';
import { setupTrash } from './trash';
import { setupVolume } from './volume';
import { setupWallpaper } from './wallpaper';
import { setupWater } from './water';
import { setupWeather } from './weather';
import { setupWeatherGadget } from './weather-gadget';
import { createWeatherSource } from './weather-source';
import { createWindowManager } from './window-manager';
import keys from '../sounds/ketikan.wav?url';
import paper from '../sounds/kertas.wav?url';

/** Tombol lain berbunyi klik, atau suara di atribut data-sound. */
const EVENT_SOUNDS: Partial<Record<StageEvent, SoundName[]>> = {
  'press-power': ['power', 'boot'],
  'sign-in': ['login'],
  'shut-down': ['shutdown'],
};

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Elemen ${selector} tidak ada di halaman`);
  return found;
}

const session = openStorage('sessionStorage');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const pause = (ms: number) => (reducedMotion.matches ? 0 : ms);

const screens = document.querySelectorAll<HTMLElement>('[data-screen]');
const projectWindow = document.querySelector<HTMLElement>('[data-window="proyek"]');
const still = () => reducedMotion.matches;
const icons = setupIcons(element('.desktop'), { store: openStorage('localStorage'), still, play: (name) => playSoon(name) });
const windowManager = createWindowManager(
  element('.desktop'),
  () => pause(300),
  projectWindow ? createProjectFolder(projectWindow) : undefined,
  icons.right,
);
/** Setelah login tampil, sampai desktopnya dilukis di baliknya. Foto paginya sudah dikirim lebih dulu. */
const REHEARSE_MS = 1700;

/** Ikon atau tombol taskbar yang diklik kanan. */
let clicked: HTMLElement | null = null;

function prepareIconMenu(target: Element): void {
  clicked = target.closest<HTMLElement>('[data-icon]');
  const isTrash = clicked?.dataset.icon === 'sampah';
  const discard = element('[data-icon-do="discard"]');
  discard.hidden = isTrash;
  (discard.previousElementSibling as HTMLElement).hidden = isTrash;
}

function prepareTaskMenu(target: Element): void {
  clicked = target.closest<HTMLElement>('[data-task]');
  const action = element('[data-task-do]');
  action.hidden = !clicked;
  (action.nextElementSibling as HTMLElement).hidden = !clicked;
  if (!clicked) return;
  const label = windowManager.isOpen(clicked.dataset.task as WindowId) ? action.dataset.closeLabel! : action.dataset.openLabel!;
  action.textContent = label.replace('{name}', clicked.textContent!.trim());
}

element('[data-icon-do="open"]').addEventListener('click', () => (clicked?.firstElementChild as HTMLElement | null)?.click());
element('[data-icon-do="discard"]').addEventListener('click', () => clicked && icons.discard([clicked.dataset.icon!]));
element('[data-task-do]').addEventListener('click', () => {
  const id = clicked?.dataset.task as WindowId | undefined;
  if (!id) return;
  if (windowManager.isOpen(id)) windowManager.close(id);
  else windowManager.open(id);
});

/** Yang ditutup Escape sebelum jendela, berurutan. */
const menus = [
  setupFlip3d(element('.desktop'), windowManager, still),
  setupContextMenu(element('.desktop'), element('[data-context-menu]')),
  setupContextMenu(element('.desktop'), element('[data-icon-menu]'), onIcon, prepareIconMenu),
  setupContextMenu(element('.desktop'), element('[data-taskbar-menu]'), onTaskbar, prepareTaskMenu),
  setupStartSearch(element('#start-menu')),
  setupPopup(element('#start-button'), element('#start-menu')),
  setupPopup(element('#language-button'), element('#language-menu')),
  setupPopup(element('#volume-button'), element('#volume-panel')),
  setupPopup(element('#clock-button'), element('#clock-panel')),
  ...[...document.querySelectorAll<HTMLElement>('[data-crumb]')].map((crumb) => setupPopup(crumb, crumb.nextElementSibling as HTMLElement)),
];
const orbit = setupOrbit(element('.boot'), element('.login'), still);
const wallpaper = setupWallpaper(element('.desktop'), openStorage('localStorage'));
const outside = createWeatherSource(session);
const sound = createSound(() => new AudioContext(), openStorage('localStorage'), { paper, keys });
/** Memudarkan bunyi menyala yang masih berjalan. */
let hush: ((fade?: number) => void) | undefined;
/**
 * Menyiapkan perangkat suara menahan halaman hampir 0,1 detik, jadi layarnya digambar dulu.
 * Safari masih menganggap setTimeout yang singkat sebagai bagian dari klik; requestAnimationFrame tidak.
 */
function playSoon(...names: SoundName[]): void {
  const play = () => {
    sound.unlock();
    for (const name of names) {
      if (name === 'boot') hush = sound.ring(TUNES.boot);
      else sound.play(name);
    }
  };
  if (sound.ready) play();
  else window.setTimeout(play, 30);
}
const lake = setupLake(element('.login'), element('[data-screen="welcome"]'), element('.desktop'), still, () => playSoon('aurora'));
const room = setupRoom(still, playSoon, sound);
const greet = setupGreeting(element('.boot .tube-name'), element('[data-screen="welcome"] .message'));
const weather = setupWeather(element('.power'), outside, room.setWeather);
// Tombol bisu diterapkan sebelum bunyi kliknya sendiri.
setupVolume(sound);

const note = document.querySelector<HTMLElement>('[data-balloon]');
const balloon = note && setupBalloon(note, session);

let stage = initialStage(session);
saveItem(session, DESKTOP_KEY, null);
let timer: number | undefined;
/** Desktopnya dilukis sekali di balik login, supaya munculnya nanti tidak tersendat. */
let rehearsal: number | undefined;
let rehearsed = false;
let stopRehearsal: (() => void) | undefined;

function rehearseSoon(next: Stage, wait: number): void {
  window.clearTimeout(rehearsal);
  stopRehearsal?.();
  if (next !== 'login' || rehearsed || still()) return;
  rehearsal = window.setTimeout(() => {
    rehearsed = true;
    stopRehearsal = rehearse(element('.desktop'));
  }, REHEARSE_MS + wait);
}

function show(next: Stage): void {
  stage = next;
  document.body.dataset.stage = next;
  for (const screen of screens) screen.inert = screen.dataset.screen !== next;

  room.show(next);
  if (next === 'boot') greet(room.visitor);
  const flying = orbit.show(next);
  lake.show(next, flying ? 420 : 0);
  rehearseSoon(next, flying ? 420 : 0);
  if (flying) orbit.land(lake.horizon() ?? window.innerHeight * 0.6);
  if (next === 'desktop') balloon?.announce();
  else balloon?.hide();
  if (next === 'power' || next === 'desktop') outside.start();
  else outside.stop();

  window.clearTimeout(timer);
  // Mataharinya terbit sampai persis menjadi latar desktop. Tanpa itu, selamat datangnya cukup sebentar.
  const sunny = lake.sunny() && wallpaper.isDay() && !still();
  if (next === 'welcome') document.body.classList.toggle('is-dawning', sunny);
  else if (next !== 'desktop') document.body.classList.remove('is-dawning');
  const timed = TIMED[next];
  // Namanya diberi waktu untuk dibaca.
  const wait = next === 'welcome' && !sunny ? (room.visitor ? 1700 : 1000) : (timed?.ms ?? 0) + (next === 'boot' && room.visitor ? GREETING_MS : 0);
  if (timed) timer = window.setTimeout(() => dispatch(timed.event), pause(wait));
}

/**
 * Karya yang dituju alamatnya, misalnya dari halaman karyanya. Hanya berlaku sekali: setelah itu, dan kalau halamannya
 * dimuat ulang, yang pertama terbuka selalu Karya Unggulan.
 */
function takeTarget(): string {
  const { hash, pathname, search } = window.location;
  if (hash) window.history.replaceState(window.history.state, '', pathname + search);
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return visit?.type === 'reload' ? '' : hash;
}

function dispatch(event: StageEvent): void {
  const next = nextStage(stage, event);
  if (next === stage) return;

  if (stage === 'boot') saveItem(session, BOOTED_KEY, '1');
  // Bunyinya mengikuti penerbangannya: dilewati, ikut memudar.
  if (event === 'skip') hush?.(0.5);
  if (next === 'shutdown') saveItem(session, BOOTED_KEY, null);
  show(next);

  // Layar lama hilang, jadi fokus dipindah ke pesan atau tombol pertama layar baru.
  element(`[data-screen="${next}"]`).querySelector<HTMLElement>('[data-focus], button')?.focus();
  if (next === 'welcome') loadDesktopImages();
  if (next === 'desktop') windowManager.start(takeTarget());
  if (next === 'shutdown') windowManager.closeAll();
}

/**
 * Latar login dan desktop diambil selagi layar Power tampil, supaya nanti langsung utuh.
 * Alamatnya dibaca dari CSS, jadi HP tidak ikut mengunduh gambar laptop.
 */
function loadBackgrounds(): void {
  for (const element of document.querySelectorAll('.login, .desktop')) {
    // Di dalam image-set hanya pilihan pertama yang dipakai. Sisanya cadangan untuk browser lama.
    const images = getComputedStyle(element).backgroundImage.replace(/image-set\((url\("[^"]+"\)).*?type\("image\/webp"\)\)/g, '$1');
    for (const [, url] of images.matchAll(/url\("(.+?)"\)/g)) {
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = url;
    }
  }
}

/** Ikon desktop dan gambar karya diambil setelah Masuk ditekan, jadi layar awal tetap ringan. */
function loadDesktopImages(): void {
  const early = '.desktop :is(.icons, .cover-stage, .trash-done, [data-current]) img';
  for (const image of document.querySelectorAll<HTMLImageElement>(early)) image.loading = 'eager';
}

/** Aplikasi baru diunduh dan disiapkan saat jendelanya pertama kali dibuka. */
function openLater(name: string, start: (frame: HTMLElement) => Promise<void>): void {
  const frame = element(`[data-window="${name}"]`);
  let early: HTMLElement | null = null;
  const remember = ({ target }: Event) => {
    early = target instanceof Element ? target.closest<HTMLElement>('.window-body button') : null;
  };
  const load = async () => {
    early = null;
    frame.toggleAttribute('data-loading', true);
    frame.addEventListener('click', remember);
    try {
      await start(frame);
    } catch {
      // Kodenya gagal diunduh. Dicoba lagi saat jendelanya dibuka lagi.
      frame.addEventListener('window-show', load, { once: true });
    }
    frame.removeEventListener('click', remember);
    frame.removeAttribute('data-loading');
    // Tombol yang ditekan sebelum aplikasinya siap dijalankan sekarang.
    (early as HTMLElement | null)?.click();
  };
  frame.addEventListener('window-show', load, { once: true });
}

// Foto dan tautannya bagian dari pemandangan: diseret tidak memunculkan bayangan gambar dari browser.
document.addEventListener('dragstart', (event) => {
  if (event.target instanceof Element) event.preventDefault();
});

document.addEventListener('click', ({ target }) => {
  const control =
    target instanceof Element && target.closest<HTMLElement>('button, [data-project]');
  if (!control) return;

  // Tombol di layar mana pun cukup diberi atribut data-event.
  const event = control.dataset.event as StageEvent | undefined;
  playSoon(...((event && EVENT_SOUNDS[event]) ?? [(control.dataset.sound ?? 'click') as SoundName]));
  if (event) dispatch(event);
});

// Yang sudah pernah melihatnya tidak perlu menunggu mataharinya.
element('[data-screen="welcome"]').addEventListener('pointerdown', () => dispatch('welcome-done'));

document.addEventListener('keydown', (event) => {
  if (stage === 'welcome' && !event.repeat) dispatch('welcome-done');
  // `isComposing`: papan ketik Jepang atau Mandarin memakai Escape untuk membatalkan kata.
  if (event.key !== 'Escape' || event.isComposing) return;
  if (stage === 'power') weather.dismiss();
  if (stage !== 'desktop') return;
  const { target } = event;
  if (target instanceof HTMLInputElement && target.value) {
    // Pencarian dikosongkan dulu, baru Escape berikutnya menutup jendela.
    event.preventDefault();
    target.value = '';
    target.dispatchEvent(new Event('input', { bubbles: true }));
  } else if (!menus.some((menu) => menu.dismiss())) {
    windowManager.closeActive();
  }
});

document.querySelectorAll<HTMLElement>('[data-photos]').forEach(setupPhotos);
document.querySelectorAll<HTMLElement>('[data-window="unggulan"]').forEach(setupCoverFlow);
document.querySelectorAll<HTMLElement>('[data-frame="panel"]').forEach((frame) => setupContents(frame, still));
document.querySelectorAll<HTMLElement>('[data-clock]').forEach(startClock);
document.querySelectorAll<HTMLElement>('[data-globe]').forEach(setupGlobeGadget);
document.querySelectorAll<HTMLElement>('[data-water]').forEach(setupWater);
document.querySelectorAll<HTMLElement>('[data-contact-card]').forEach(setupCopy);
setupBubbles(element('.bubbles'));
document.querySelectorAll<HTMLElement>('[data-weather]').forEach((gadget) => setupWeatherGadget(gadget, outside, still));
document.querySelectorAll<HTMLElement>('[data-slides]').forEach((gadget) => setupSlides(gadget, still));
setupPower(element('.power'), still, room.posterLight, sound);
setupTrash(element('.desktop'), icons);
setupSelection(element('.desktop'));
setupSelectAll(element('.desktop'), () => stage);
setupInfotips(element('.desktop'));
setupTimeTravel(element('.desktop'), { still, play: (name) => playSoon(name) });
document.querySelectorAll<HTMLElement>('[data-guess]').forEach((game) => setupGuess(game, openStorage('localStorage'), sound, still));
setupTaskPreview(element('.desktop'), windowManager);
openLater('bumi', async (frame) => (await import('./earth')).setupEarth(frame, still, wallpaper.hang, sound, openStorage('localStorage')));
openLater('musik', async (frame) => (await import('./music')).setupMusic(frame, sound, still, openStorage('localStorage')));
openLater('akuarium', async (frame) => (await import('./aquarium')).setupAquarium(frame, sound, still, openStorage('localStorage')));
openLater('lukis', async (frame) => (await import('./paint')).setupPaint(frame, wallpaper.hang));
setupCalendar(element('#clock-panel'));
loadBackgrounds();
reducedMotion.addEventListener('change', () => {
  room.show(stage);
  lake.show(stage);
});
show(stage);
if (stage === 'desktop') windowManager.start(takeTarget());
