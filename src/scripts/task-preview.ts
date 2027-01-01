import type { WindowId } from '../lib/content';
import { onPhone } from './on-phone';

const WIDTH = 240;
/** Lama menunjuk sampai gambar kecilnya muncul. */
const DELAY = 350;
/** Lama menunjuk gambarnya, atau tombol Tampilkan desktop, sampai jendela lain menjadi kaca. */
const PEEK = 450;
/** Waktu untuk memindahkan mouse dari tombol ke gambarnya. */
const BRIDGE = 160;

interface Windows {
  isOpen: (id: WindowId) => boolean;
  open: (id: WindowId) => void;
  close: (id: WindowId) => void;
  peek: (id: WindowId | 'desktop' | null) => void;
}

/**
 * Gambar kecil jendela saat tombolnya di taskbar ditunjuk mouse. Isinya salinan jendela itu: diklik membuka
 * jendelanya, dan bisa ditutup dari situ. Aplikasi yang belum dibuka hanya disebut namanya.
 */
export function setupTaskPreview(desktop: HTMLElement, windows: Windows): void {
  const tasks = desktop.querySelector<HTMLElement>('.tasks');
  const layer = desktop.querySelector<HTMLElement>('.windows');
  const corner = desktop.querySelector<HTMLElement>('.show-desktop');
  if (!tasks || !layer) return;
  const phone = onPhone;

  // Untuk mouse saja: tombol taskbar sudah menyebut nama jendelanya, dan semua ini juga ada di jendelanya sendiri.
  const preview = document.createElement('div');
  preview.className = 'task-preview';
  preview.ariaHidden = 'true';
  preview.hidden = true;
  desktop.append(preview);

  let current: HTMLElement | null = null;
  let timer: number | undefined;
  let peeking: number | undefined;

  /** Salinan jendelanya, diperkecil. */
  function pictureOf(original: HTMLElement): HTMLElement {
    const copy = original.cloneNode(true) as HTMLElement;
    for (const element of [copy, ...copy.querySelectorAll('[id]')]) element.removeAttribute('id');
    for (const image of copy.querySelectorAll('img')) image.loading = 'eager';
    for (const name of ['style', 'data-glass', 'data-to-task']) copy.removeAttribute(name);
    copy.hidden = false;
    copy.inert = true;

    const css = getComputedStyle(layer!);
    const full = copy.hasAttribute('data-maximized');
    // Jendela yang diperkecil tidak punya ukuran di layar, jadi dipakai yang ditulis atau yang biasa.
    const own = (side: 'width' | 'height') => parseFloat(original.style[side]) || parseFloat(css.getPropertyValue(`--window-${side}`));
    const width = full ? layer!.clientWidth : own('width');
    const height = full ? layer!.clientHeight : own('height');
    const scale = WIDTH / width;

    const page = document.createElement('div');
    page.style.cssText = `width: ${width}px; height: ${height}px; scale: ${scale};`;
    page.style.setProperty('--window-width', `${width}px`);
    page.style.setProperty('--window-height', `${height}px`);
    page.append(copy);
    const picture = document.createElement('div');
    picture.className = 'preview-picture';
    picture.style.cssText = `width: ${WIDTH}px; height: ${height * scale}px;`;
    picture.append(page);
    return picture;
  }

  function show(button: HTMLElement): void {
    const id = button.dataset.task as WindowId;
    const original = desktop.querySelector<HTMLElement>(`[data-window="${id}"]`);
    if (!original || button.hidden) return;

    const head = document.createElement('p');
    const name = document.createElement('span');
    name.textContent = button.textContent?.trim() ?? '';
    head.append(name);
    preview.replaceChildren(head);
    const running = windows.isOpen(id);
    preview.classList.toggle('is-name', !running);
    if (running) {
      const close = document.createElement('button');
      close.type = 'button';
      close.tabIndex = -1;
      close.addEventListener('click', () => {
        hide();
        windows.close(id);
      });
      const picture = pictureOf(original);
      picture.addEventListener('click', () => {
        hide();
        windows.open(id);
      });
      picture.addEventListener('pointerenter', () => peekSoon(id));
      picture.addEventListener('pointerleave', stopPeek);
      head.append(close);
      preview.append(picture);
    }
    preview.hidden = false;

    const scrolled = original.querySelector('[data-window-content]')?.scrollTop ?? 0;
    preview.querySelector('[data-window-content]')?.scrollTo(0, scrolled);
    const { left, width: buttonWidth } = button.getBoundingClientRect();
    const middle = left + buttonWidth / 2 - preview.offsetWidth / 2;
    const last = desktop.clientWidth - preview.offsetWidth - 4;
    preview.style.left = `${Math.max(4, Math.min(middle, last))}px`;
  }

  function peekSoon(id: WindowId | 'desktop'): void {
    window.clearTimeout(peeking);
    peeking = window.setTimeout(() => windows.peek(id), PEEK);
  }

  function stopPeek(): void {
    window.clearTimeout(peeking);
    windows.peek(null);
  }

  function hide(): void {
    window.clearTimeout(timer);
    stopPeek();
    current = null;
    preview.hidden = true;
    preview.replaceChildren();
  }

  function hideSoon(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, BRIDGE);
  }

  tasks.addEventListener('pointermove', ({ target, clientX, pointerType }) => {
    const button = target instanceof Element ? target.closest<HTMLElement>('[data-task]') : null;
    if (!button || pointerType !== 'mouse' || phone.matches) return;
    // Cahayanya di bawah kursor.
    button.style.setProperty('--at', `${clientX - button.getBoundingClientRect().left}px`);
    if (button === current) return;
    window.clearTimeout(timer);
    current = button;
    // Pindah ke tombol sebelahnya: langsung berganti.
    timer = window.setTimeout(() => show(button), preview.hidden ? DELAY : 0);
  });
  tasks.addEventListener('pointerleave', hideSoon);
  tasks.addEventListener('click', ({ target }) => {
    hide();
    // Tidak muncul lagi di atas jendela yang baru dibuka, sampai mousenya pergi dulu.
    current = target instanceof Element ? target.closest<HTMLElement>('[data-task]') : null;
  });
  preview.addEventListener('pointerenter', () => window.clearTimeout(timer));
  preview.addEventListener('pointerleave', hideSoon);
  document.addEventListener('keydown', hide);
  desktop.addEventListener('contextmenu', hide);

  corner?.addEventListener('pointerenter', ({ pointerType }) => {
    if (pointerType === 'mouse') peekSoon('desktop');
  });
  for (const name of ['pointerleave', 'click']) corner?.addEventListener(name, stopPeek);
}
