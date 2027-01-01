import {
  anchor, arrange, drop, flow, gridFor, leftBlock, neighbour,
  type Anchor, type Arrow, type Layout,
} from '../lib/icons';
import { onPhone } from './on-phone';
import { readItem, saveItem } from './storage';

const KEY = 'ikon';
const TRASH = 'sampah';
/** Digeser sejauh ini baru dianggap diseret, bukan diklik. */
const LOOSE = 5;
/** Jarak kisi dari tepi layar. */
const EDGE = 8;
const GLIDE = { duration: 300, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.15)' };
const ARROWS: Record<Arrow, { columns: number; rows: number }> = {
  ArrowUp: { columns: 0, rows: -1 },
  ArrowDown: { columns: 0, rows: 1 },
  ArrowLeft: { columns: -1, rows: 0 },
  ArrowRight: { columns: 1, rows: 0 },
};

interface Saved {
  size?: string;
  cells: Record<string, Anchor>;
  trash: string[];
}

interface Options {
  store: Storage | null;
  still: () => boolean;
  play: (name: 'click' | 'paper') => void;
}

function read(store: Storage | null, known: (id: string) => boolean): Saved {
  try {
    const { size, cells, trash } = JSON.parse(readItem(store, KEY) ?? '{}');
    const valid = ([id, at]: [string, unknown]) => known(id) && Array.isArray(at) && at.length === 2 && at.every(Number.isInteger);
    return {
      size: typeof size === 'string' ? size : undefined,
      cells: Object.fromEntries(Object.entries(cells ?? {}).filter(valid)) as Record<string, Anchor>,
      trash: Array.isArray(trash) ? trash.filter((id) => typeof id === 'string' && known(id) && id !== TRASH) : [],
    };
  } catch {
    return { cells: {}, trash: [] };
  }
}

/**
 * Ikon di kisi desktop: bisa diseret sendiri atau beberapa sekaligus, dibuang ke Tempat Sampah, dan susunannya
 * diingat di browser pengunjung. Di HP susunannya tetap, diatur aero.css.
 */
export function setupIcons(desktop: HTMLElement, { store, still, play }: Options) {
  const list = desktop.querySelector<HTMLElement>('.icons')!;
  const sidebar = desktop.querySelector<HTMLElement>('.sidebar');
  const status = desktop.querySelector<HTMLElement>('[data-icon-status]');
  const phone = onPhone;
  const items = new Map([...list.querySelectorAll<HTMLElement>('[data-icon]')].map((item) => [item.dataset.icon!, item]));
  const ids = [...items.keys()];
  const groups = ['bagian', 'aplikasi'].map((name) => ids.filter((id) => items.get(id)!.dataset.group === name));
  const saved = read(store, (id) => items.has(id));
  const watchers: (() => void)[] = [];
  let grid = { columns: 1, rows: 1, width: 112, height: 108 };
  let cells: Layout = {};

  const control = (id: string) => items.get(id)!.firstElementChild as HTMLElement;
  const nameOf = (id: string) => items.get(id)?.querySelector('.label')?.textContent?.trim() ?? '';
  const spot = (id: string, { column, row }: { column: number; row: number }) => {
    const { offsetWidth, offsetHeight } = items.get(id)!;
    return {
      x: Math.round(EDGE + column * grid.width + (grid.width - offsetWidth) / 2),
      y: Math.round(EDGE + row * grid.height + (grid.height - offsetHeight) / 2),
    };
  };

  function save(): void {
    const changed = saved.size || saved.trash.length > 0 || Object.keys(saved.cells).length > 0;
    saveItem(store, KEY, changed ? JSON.stringify(saved) : null);
  }

  /** Menggambar letaknya. Yang berpindah meluncur, kalau `glide`. */
  function draw(next: Layout, glide = false): void {
    list.classList.toggle('is-gliding', glide && !still());
    for (const [id, cell] of Object.entries(next)) {
      const { x, y } = spot(id, cell);
      items.get(id)!.style.setProperty('--x', `${x}px`);
      items.get(id)!.style.setProperty('--y', `${y}px`);
    }
  }

  function layout(glide = false): void {
    for (const [id, item] of items) item.hidden = saved.trash.includes(id);
    if (phone.matches || list.clientWidth === 0) return;
    const sample = items.get(TRASH)!;
    const room = { width: (sidebar?.offsetLeft || list.clientWidth) - 2 * EDGE, height: list.clientHeight - 2 * EDGE };
    grid = gridFor(room, { width: sample.offsetWidth, height: sample.offsetHeight });
    const start = flow(groups, grid, TRASH);
    for (const id of saved.trash) delete start[id];
    cells = arrange(start, saved.cells, grid);
    draw(cells, glide);
  }

  /** Memakai susunan baru dan mengingat ikon yang letaknya berubah. */
  function keep(next: Layout, moved: string[] = []): void {
    for (const [id, cell] of Object.entries(next)) {
      const old = cells[id];
      if (moved.includes(id) || !old || old.column !== cell.column || old.row !== cell.row) saved.cells[id] = anchor(cell, grid);
    }
    cells = next;
    save();
  }

  const say = (text: string | undefined) => {
    if (status && text) status.textContent = text;
  };

  function discard(names: string[]): void {
    const gone = names.filter((id) => id !== TRASH && !saved.trash.includes(id));
    if (gone.length === 0) return;
    saved.trash.push(...gone);
    for (const id of gone) delete saved.cells[id];
    save();
    layout(true);
    play('paper');
    say(status?.dataset.discarded?.replace('{name}', gone.map(nameOf).join(', ')));
    if (!still()) {
      items.get(TRASH)!.animate([{ scale: '1' }, { scale: '1.16 0.84' }, { scale: '0.94 1.08' }, { scale: '1' }], { duration: 380, easing: 'ease-out' });
    }
    for (const watcher of watchers) watcher();
  }

  function restore(id: string): void {
    saved.trash = saved.trash.filter((other) => other !== id);
    save();
    layout(true);
    for (const watcher of watchers) watcher();
  }

  /** Bayangan ikon yang sedang dibawa, di depan semua jendela. */
  function lift(names: string[]): { ghost: HTMLElement; copies: Map<string, HTMLElement> } {
    const ghost = document.createElement('div');
    ghost.className = 'icons icon-ghost';
    ghost.ariaHidden = 'true';
    if (list.dataset.size) ghost.dataset.size = list.dataset.size;
    const copies = new Map<string, HTMLElement>();
    for (const id of names) {
      const copy = items.get(id)!.cloneNode(true) as HTMLElement;
      copy.removeAttribute('data-icon');
      copies.set(id, copy);
      ghost.append(copy);
    }
    desktop.append(ghost);
    return { ghost, copies };
  }

  list.addEventListener('pointerdown', (event) => {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-icon]') : null;
    if (!item || event.button !== 0 || !event.isPrimary || phone.matches) return;
    const held = item.dataset.icon!;
    const picked = ids.filter((id) => !items.get(id)!.hidden && control(id).hasAttribute('data-picked'));
    const moving = picked.includes(held) ? picked : [held];
    const from = { x: event.clientX, y: event.clientY };
    const trash = items.get(TRASH)!;
    const spots = moving.map(() => {
      const mark = document.createElement('span');
      mark.className = 'icon-spot';
      return mark;
    });
    const stop = new AbortController();
    const { signal } = stop;
    let carried: ReturnType<typeof lift> | undefined;
    let target = cells;
    let hungry = false;
    let last = event.clientX;
    let lean = 0;
    let at = { x: 0, y: 0 };

    /** Yang ada di bawah kursornya: Tempat Sampah, desktop, atau bukan tempat menaruh ikon. */
    function look(x: number, y: number): 'trash' | 'desktop' | null {
      const under = document.elementFromPoint(x, y);
      if (!under) return null;
      if (!moving.includes(TRASH) && under.closest('[data-icon="sampah"], [data-window="sampah"]')) return 'trash';
      return under.closest('.window, .taskbar, .sidebar, .start-menu') ? null : 'desktop';
    }

    function move(moved: PointerEvent): void {
      at = { x: moved.clientX - from.x, y: moved.clientY - from.y };
      if (!carried) {
        if (Math.hypot(at.x, at.y) < LOOSE) return;
        carried = lift(moving);
        list.setPointerCapture(event.pointerId);
        list.append(...spots);
        list.classList.add('is-dragging');
        for (const id of moving) items.get(id)!.toggleAttribute('data-away', true);
        document.body.dataset.dragging = '';
      }
      lean = lean * 0.7 + (moved.clientX - last) * 0.3;
      last = moved.clientX;
      const { style } = carried.ghost;
      style.translate = `${at.x}px ${at.y}px`;
      style.setProperty('--lean', still() ? '0deg' : `${Math.max(-9, Math.min(9, lean * 0.9)).toFixed(1)}deg`);

      const under = look(moved.clientX, moved.clientY);
      hungry = under === 'trash';
      trash.toggleAttribute('data-hungry', hungry);
      const shift = { columns: Math.round(at.x / grid.width), rows: Math.round(at.y / grid.height) };
      target = under === 'desktop' ? drop(cells, moving, shift, grid) : cells;
      // Yang ditempati menyingkir selagi ikonnya masih dipegang.
      draw(Object.fromEntries(Object.entries(target).filter(([id]) => !moving.includes(id))), true);
      moving.forEach((id, i) => {
        const { x, y } = spot(id, target[id]!);
        spots[i]!.hidden = under !== 'desktop';
        spots[i]!.style.translate = `${x}px ${y}px`;
      });
    }

    function end(put: boolean): void {
      stop.abort();
      if (!carried) return;
      const { ghost } = carried;
      const boxes = moving.map((id) => carried!.copies.get(id)!.getBoundingClientRect());
      ghost.remove();
      for (const mark of spots) mark.remove();
      list.classList.remove('is-dragging');
      trash.removeAttribute('data-hungry');
      delete document.body.dataset.dragging;
      for (const id of moving) items.get(id)!.removeAttribute('data-away');
      // Klik yang menyusul lepasnya mouse tidak ikut membuka ikonnya.
      const swallow = (click: Event) => {
        click.preventDefault();
        click.stopImmediatePropagation();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }));

      if (put && hungry) {
        const mouth = trash.getBoundingClientRect();
        if (!still()) moving.forEach((id, i) => swallowed(id, boxes[i]!, mouth));
        discard(moving);
        return;
      }
      const next = put ? target : cells;
      if (next !== cells) {
        keep(next, moving);
        play('click');
      }
      draw(next, true);
      if (still()) return;
      // Dari tempat dilepas, meluncur ke kotaknya.
      moving.forEach((id, i) => {
        const { x, y } = spot(id, next[id]!);
        const box = list.getBoundingClientRect();
        items.get(id)!.animate([{ translate: `${boxes[i]!.left - box.left}px ${boxes[i]!.top - box.top}px` }, { translate: `${x}px ${y}px` }], GLIDE);
      });
    }

    window.addEventListener('pointermove', move, { signal });
    window.addEventListener('pointerup', () => end(true), { signal });
    for (const name of ['pointercancel', 'blur']) window.addEventListener(name, () => end(false), { signal });
    window.addEventListener(
      'keydown',
      (key) => {
        if (key.key !== 'Escape' || !carried) return;
        key.stopImmediatePropagation();
        end(false);
      },
      { signal, capture: true },
    );
  });

  /** Ikonnya tersedot ke mulut Tempat Sampah. */
  function swallowed(id: string, from: DOMRect, mouth: DOMRect): void {
    const { ghost, copies } = lift([id]);
    const copy = copies.get(id)!;
    const box = desktop.getBoundingClientRect();
    const start = { x: from.left - box.left, y: from.top - box.top };
    const to = { x: mouth.left + (mouth.width - from.width) / 2 - box.left, y: mouth.top - box.top - from.height * 0.18 };
    copy
      .animate(
        [
          { translate: `${start.x}px ${start.y}px`, scale: 1, opacity: 1 },
          { translate: `${to.x}px ${to.y - 14}px`, scale: 0.6, opacity: 1, offset: 0.55 },
          { translate: `${to.x}px ${to.y + 10}px`, scale: 0.12, opacity: 0.3, rotate: '40deg' },
        ],
        { duration: 340, easing: 'ease-in', fill: 'forwards' },
      )
      .finished.finally(() => ghost.remove());
  }

  // Tab tetap bisa dipakai. Panah pindah ke ikon di sebelahnya, Ctrl+panah memindahkannya.
  list.addEventListener('keydown', (event) => {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-icon]') : null;
    if (!item || phone.matches || event.altKey) return;
    const id = item.dataset.icon!;
    if (event.key === 'Delete' && id !== TRASH) {
      event.preventDefault();
      discard([id]);
      control(TRASH).focus();
      return;
    }
    const by = ARROWS[event.key as Arrow];
    if (!by) return;
    event.preventDefault();
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
      const next = neighbour(cells, id, event.key as Arrow);
      if (next) control(next).focus();
      return;
    }
    const next = drop(cells, [id], by, grid);
    keep(next, [id]);
    draw(next, true);
    const { column, row } = next[id]!;
    say(status?.dataset.moved?.replace('{name}', nameOf(id)).replace('{column}', String(column + 1)).replace('{row}', String(row + 1)));
  });

  const sizes = [...desktop.querySelectorAll<HTMLElement>('[data-icon-size]')];
  function showSize(): void {
    const size = saved.size ?? '';
    if (size) list.dataset.size = size;
    else delete list.dataset.size;
    for (const button of sizes) button.setAttribute('aria-checked', String(button.dataset.iconSize === size));
  }
  for (const button of sizes) {
    button.addEventListener('click', () => {
      saved.size = button.dataset.iconSize || undefined;
      showSize();
      save();
      layout(true);
    });
  }
  if (!sizes.some((button) => button.dataset.iconSize === saved.size)) saved.size = undefined;
  showSize();

  desktop.querySelector('[data-icon-sort]')?.addEventListener('click', () => {
    const { lang } = document.documentElement;
    const shown = ids.filter((id) => id !== TRASH && !saved.trash.includes(id));
    shown.sort((a, b) => nameOf(a).localeCompare(nameOf(b), lang));
    const sorted = flow([shown], { columns: grid.columns, rows: Math.min(grid.rows, 6) }, undefined);
    keep({ ...sorted, [TRASH]: { column: grid.columns - 1, row: grid.rows - 1 } }, shown);
    layout(true);
  });
  desktop.querySelector('[data-icon-reset]')?.addEventListener('click', () => {
    saved.cells = {};
    saved.trash = [];
    saved.size = undefined;
    showSize();
    save();
    layout(true);
    for (const watcher of watchers) watcher();
  });

  new ResizeObserver(() => layout()).observe(list);
  phone.addEventListener('change', () => layout());
  layout();

  return {
    layout: () => layout(),
    /** Tepi kanan ikon di sebelah kiri. Jendela baru tidak menutupinya. */
    right(): number {
      layout();
      return phone.matches ? 0 : Math.ceil(EDGE + leftBlock(cells, grid) * grid.width);
    },
    discard,
    restore,
    discarded: () => saved.trash.map((id) => ({ id, name: nameOf(id), picture: control(id).querySelector('img')?.src ?? '' })),
    onTrash: (watcher: () => void) => void watchers.push(watcher),
  };
}
