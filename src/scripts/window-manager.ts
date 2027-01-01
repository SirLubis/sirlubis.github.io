import { EXTRAS, type WindowId } from '../lib/content';
import { createShake } from '../lib/shake';
import * as windows from '../lib/windows';
import type { FlipCard } from './flip-3d';
import type { ProjectFolder } from './folder';
import { onPhone as phone } from './on-phone';

/** Jarak jendela baru dari tepi ruangnya. */
const GAP = 12;
/** Ruang yang lebih sempit dari ini tidak cukup: jendela menutupi bilah gadget, lalu ikon. */
const MIN_ROOM = 600;
/** Lebar kolom Tempat Sampah di sebelah bilah gadget. */
const TRASH_ROOM = 108;
/** Tinggi jendela paling sedikit di tablet tegak, dalam rem, supaya jam dan catatannya layak diberi tempat di atasnya. */
const TALL_ROOM = 40;
const ALL = { query: '', kind: null };
/** Sedekat apa kursornya dari tepi layar sampai jendelanya menempel. */
const SNAP = 6;
/** Jendela besar baru lepas setelah digeser sejauh ini. */
const LOOSE = 8;
const CURSORS: Record<string, string> = { '-1,0': 'ew', '1,0': 'ew', '0,-1': 'ns', '0,1': 'ns', '-1,-1': 'nwse', '1,1': 'nwse', '1,-1': 'nesw', '-1,1': 'nesw' };

const byId = (root: ParentNode, key: 'window' | 'task' | 'open', within = '') =>
  new Map(
    [...root.querySelectorAll<HTMLElement>(`${within} [data-${key}]`)].map((element) => [
      element.dataset[key] as WindowId,
      element,
    ]),
  );

/** Menghubungkan logika di `lib/windows.ts` dengan jendela yang sudah ada di HTML. */
export function createWindowManager(
  root: HTMLElement,
  openDelay: () => number,
  projects?: ProjectFolder,
  /** Tepi kanan ikon desktop, dalam piksel. */
  iconsRight = () => 0,
  /** Tepi kanan catatan tempel di sebelah ikonnya, atau 0. */
  notesLeft = () => Infinity,
) {
  const elements = byId(root, 'window');
  const taskButtons = byId(root, 'task');
  const icons = byId(root, 'open', '.icons:not(.icon-ghost)');
  const layer = root.querySelector<HTMLElement>('.windows');
  const snap = root.querySelector<HTMLElement>('[data-snap]');
  const pending = new Set<number>();
  let ws: windows.Win[] = [];
  const resting: HTMLElement[] = [];
  /** Diberi tahu setiap kali jendela terdepannya berganti. */
  let watcher: ((active: WindowId | null) => void) | undefined;

  const touch = window.matchMedia('(pointer: coarse)');
  const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });
  /** Ruang jendela: seluruh layar di atas bilah tugas. */
  const room = () => ({ width: layer?.clientWidth ?? window.innerWidth, height: layer?.clientHeight ?? window.innerHeight });
  const find = (id: WindowId) => ws.find((win) => win.id === id);

  /** Menampilkan atau menyembunyikan jendela. Geraknya sendiri ada di aero.css. */
  function reveal(id: WindowId, element: HTMLElement, old?: windows.Win, win?: windows.Win): void {
    const hidden = !win || win.minimized;
    if (element.hidden === hidden) return;

    // Mengecil ke tombolnya di taskbar dan muncul lagi dari sana. Selain itu di tempatnya.
    const button = !phone.matches && win && old?.minimized === !win.minimized && taskButtons.get(id);
    element.toggleAttribute('data-to-task', Boolean(button));
    element.style.transformOrigin = '';
    if (button) {
      const { left, top, width, height } = button.getBoundingClientRect();
      const corner = win.maximized ? { x: 0, y: 0 } : win;
      element.style.transformOrigin = `${left + width / 2 - corner.x}px ${top + height / 2 - corner.y}px`;
    }
    element.hidden = hidden;
    // Selagi memudar, jendelanya tidak lagi bisa diklik atau dicapai dengan Tab.
    element.inert = hidden;
    // Aplikasi di dalamnya berhenti menggambar selagi tidak terlihat, dan berhenti berbunyi saat ditutup.
    element.dispatchEvent(new Event(hidden ? 'window-hide' : 'window-show'));
  }

  function update(next: windows.Win[]): void {
    const before = windows.activeId(ws);
    const old = ws;
    ws = next;
    const active = windows.activeId(ws);

    for (const [id, element] of elements) {
      const win = find(id);
      const was = old.find((other) => other.id === id);
      reveal(id, element, was, win);
      if (was && !win) element.dispatchEvent(new Event('window-close'));
      element.toggleAttribute('data-active', id === active);
      if (!win) continue;
      element.toggleAttribute('data-maximized', win.maximized);
      element.style.left = `${win.x}px`;
      element.style.top = `${win.y}px`;
      element.style.zIndex = String(win.z);
      element.style.width = win.size ? `${win.size.width}px` : '';
      element.style.height = win.size ? `${win.size.height}px` : '';

      const button = element.querySelector<HTMLElement>('[data-window-action="maximize"]');
      const label = win.maximized ? button?.dataset.labelRestore : button?.dataset.labelMaximize;
      if (label) button?.setAttribute('aria-label', label);
    }

    for (const [id, button] of taskButtons) {
      const running = Boolean(find(id));
      // Yang tersemat selalu ada di bilah tugas, jadi tempat membukanya tidak berpindah.
      button.hidden = !running && !('pinned' in button.dataset);
      button.toggleAttribute('data-running', running);
      button.setAttribute('aria-pressed', String(id === active));
    }
    if (active === before) return;
    if (active) taskButtons.get(active)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    watcher?.(active);
  }

  /** Ruang di antara ikon, bilah gadget, dan taskbar. Ukuran semua jendela mengikuti ruang ini. */
  function measure(): { area: windows.Area; whole: windows.Area; size: { width: number; height: number } } {
    const width = window.innerWidth;
    const box = (element: Element | null) => element?.getBoundingClientRect();
    // Letak akhirnya: setelah login, bilah gadget masih meluncur masuk dari luar layar.
    const sidebar = root.querySelector<HTMLElement>('.sidebar');
    const area = {
      left: iconsRight() + GAP,
      top: GAP,
      right: (sidebar?.offsetLeft || width) - GAP,
      bottom: (box(layer)?.bottom ?? window.innerHeight) - GAP,
    };
    if (area.right - area.left < MIN_ROOM) area.right = width - GAP;
    if (area.right - area.left < MIN_ROOM) area.left = GAP;
    const whole = { ...area };

    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    // Tablet tegak: jendelanya menutupi bilah gadget, jadi dibuka di antara baris jam dan catatan di atas, dan Tempat Sampah di bawah.
    if (sidebar?.offsetLeft && area.right > sidebar.offsetLeft && touch.matches) {
      const row = [...root.querySelectorAll<HTMLElement>('.sidebar .clock, [data-note]')].filter((item) => item.offsetHeight && item.offsetTop < 3 * rem);
      const top = Math.max(0, ...row.map((item) => box(item)!.bottom)) + rem;
      if (area.bottom - top >= TALL_ROOM * rem) {
        area.top = top;
        const trash = box(root.querySelector('[data-icon="sampah"]:not([hidden])'));
        if (trash && trash.top > area.bottom - 8 * rem) area.bottom = trash.top - GAP;
      }
    }
    const below = area.top > whole.top;
    const [roomX, roomY] = [area.right - area.left, area.bottom - area.top];
    const size = {
      width: Math.min(roomX, Math.max(57 * rem, roomX * 0.8)),
      height: Math.min(roomY, Math.max(40 * rem, roomY * (below ? 1 : 0.86))),
    };
    // Catatan tempel dan Tempat Sampahnya tetap terlihat, selama jendelanya masih cukup lebar.
    const beside = { left: area.left, right: Math.min(notesLeft() - GAP, area.right - TRASH_ROOM) };
    if (beside.right - beside.left >= 57 * rem) {
      Object.assign(area, beside);
      size.width = Math.min(size.width, beside.right - beside.left);
    }
    layer?.style.setProperty('--window-width', `${size.width}px`);
    layer?.style.setProperty('--window-height', `${size.height}px`);
    return { area, whole, size };
  }

  function place(id: WindowId, step: number): void {
    const { area, size } = measure();
    const { x, y } = windows.placement(size, area, step);
    update(windows.move(ws, id, x, y, viewport()));
  }

  const focusContent = (id: WindowId) =>
    elements
      .get(id)
      ?.querySelector<HTMLElement>('[data-window-content]')
      ?.focus({ preventScroll: true });

  /**
   * Menggulir isi jendelanya ke `target`. Dihitung dari letaknya di halaman, bukan di layar: selagi jendelanya
   * bergerak membuka, letak di layar masih miring dan mengecil, jadi `scrollIntoView` berhenti di tempat yang salah.
   */
  function scrollTo(id: WindowId, target: HTMLElement): void {
    const content = elements.get(id)?.querySelector<HTMLElement>('[data-window-content]');
    if (!content) return;
    const top = (element: HTMLElement): number =>
      element.offsetTop + (element.offsetParent instanceof HTMLElement ? top(element.offsetParent) : 0);
    content.scrollTop = top(target) - top(content);
  }

  /** Membuka jendela dan memindahkan fokus ke isinya, lalu menggulir ke `target` jika ada. */
  function show(id: WindowId, target?: Element | null): void {
    const isNew = !find(id);
    if (phone.matches) face(id);
    else update(windows.open(ws, id));
    if (isNew) {
      place(id, ws.length - 1);
    }
    focusContent(id);
    if (target instanceof HTMLElement) scrollTo(id, target);
  }

  /** HP: `id` memenuhi layar, atau layar utama kalau `null`. Aplikasi lain tetap berjalan di belakangnya. */
  function face(id: WindowId | null): void {
    const from = windows.activeId(ws);
    update(windows.only(ws, id));
    // Dari aplikasi ke aplikasi isinya langsung berganti. Gerakan membesar hanya dari layar utama.
    if (from && id && from !== id) settle(from, id);
  }

  function close(id: WindowId): void {
    update(windows.close(ws, id));
    if (id === 'proyek') projects?.set(ALL);
    const icon = icons.get(id);
    (icon?.offsetParent ? icon : taskButtons.get(id))?.focus();
  }

  function minimize(id: WindowId): void {
    update(windows.minimize(ws, id));
    taskButtons.get(id)?.focus();
  }

  /** Isi jendela berganti di tempatnya, tanpa gerakan membuka dan menutup. */
  function replace(id: WindowId, next: WindowId): void {
    update(windows.replace(ws, id, next));
    settle(id, next);
  }

  function settle(...ids: WindowId[]): void {
    for (const id of ids) for (const motion of elements.get(id)?.getAnimations() ?? []) motion.finish();
  }

  /** Mengganti isi jendela di tempat dan ukuran yang sama. */
  function swap(id: WindowId, next: WindowId): void {
    // Di HP yang ditinggalkan tetap terbuka, supaya tombol Kembali bisa pulang ke sana.
    if (phone.matches) return show(next);
    replace(id, next);
    focusContent(next);
  }

  /** Seperti `show`, didahului kursor tunggu sebentar. */
  function open(id: WindowId, target?: Element | null): void {
    const delay = openDelay();
    if (delay === 0 || find(id)) {
      show(id, target);
      return;
    }
    document.body.dataset.busy = '';
    const timer = window.setTimeout(() => {
      pending.delete(timer);
      if (pending.size === 0) delete document.body.dataset.busy;
      show(id, target);
    }, delay);
    pending.add(timer);
  }

  /** Susunan dari klik kanan di bilah tugas. Jendelanya meluncur ke tempat barunya. */
  function arrange(order: string): void {
    const { area, whole, size } = measure();
    layer?.classList.add('is-arranging');
    window.setTimeout(() => layer?.classList.remove('is-arranging'), 350);
    update(order === 'tile' ? windows.tile(ws, whole) : windows.cascade(ws, area, size));
  }

  const windowOf = (element: Element) =>
    element.closest<HTMLElement>('[data-window]')?.dataset.window as WindowId | undefined;

  root.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const { target } = event;

    const opener = target.closest<HTMLElement>('[data-open]');
    if (opener) {
      // Ikonnya di HP selalu membuka daftarnya, bukan karya yang terakhir dibaca.
      if (phone.matches && opener.dataset.open === 'proyek') projects?.set(ALL);
      open(opener.dataset.open as WindowId);
    }

    const task = target.closest<HTMLElement>('[data-task]')?.dataset.task as WindowId | undefined;
    if (task && windows.activeId(ws) === task) minimize(task);
    else if (task) open(task);

    const id = windowOf(target);
    const action = target.closest<HTMLElement>('[data-window-action]')?.dataset.windowAction;
    if (id && action === 'close') close(id);
    if (id && action === 'minimize') minimize(id);
    if (id && action === 'maximize') update(windows.toggleMaximize(ws, id));

    const section = target.closest<HTMLElement>('[data-switch]')?.dataset.switch;
    if (id && section) swap(id, section as WindowId);

    // Di jendela Proyek sendiri, jenis karya ditangani folder.ts.
    const kind = target.closest<HTMLElement>('[data-kind]')?.dataset.kind;
    if (id && id !== 'proyek' && kind) {
      projects?.set({ query: '', kind });
      swap(id, 'proyek');
    }

    if (target.closest('[data-show-desktop]')) update(windows.toggleDesktop(ws));

    const order = target.closest<HTMLElement>('[data-arrange]')?.dataset.arrange;
    if (order) arrange(order);

    // Karya unggulan dibuka di jendela Proyek. Ctrl/Shift+klik tetap membuka halamannya.
    const project = target.closest<HTMLElement>('[data-project]');
    if (project && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      projects?.open(project.dataset.project!);
      open('proyek');
    }
  });

  // "Cari karya": Enter membuka Proyek yang sudah tersaring, di jendela yang sama.
  root.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('[data-search]')) return;
    event.preventDefault();
    const id = windowOf(form);
    const query = new FormData(form).get('cari');
    if (!id || id === 'proyek' || typeof query !== 'string') return;
    form.reset();
    projects?.set({ query: query.trim(), kind: null });
    swap(id, 'proyek');
  });

  // Jendela yang disentuh, atau dicapai dengan Tab, naik ke depan.
  for (const type of ['pointerdown', 'focusin']) {
    root.addEventListener(type, ({ target }) => {
      const id = target instanceof Element ? windowOf(target) : undefined;
      if (id && windows.activeId(ws) !== id) update(windows.focus(ws, id));
    });
  }

  for (const [id, element] of elements) {
    const titleBar = element.querySelector<HTMLElement>('[data-title-bar]');
    const onButton = (event: Event) =>
      event.target instanceof Element && event.target.closest('button, form') !== null;

    titleBar?.addEventListener('dblclick', (event) => {
      if (!onButton(event) && !phone.matches) update(windows.toggleMaximize(ws, id));
    });

    titleBar?.addEventListener('pointerdown', (event) => {
      const win = find(id);
      if (event.button !== 0 || onButton(event) || phone.matches) return;
      if (!win || grip(element, event)) return;

      const box = element.getBoundingClientRect();
      let offsetX = event.clientX - win.x;
      const offsetY = event.clientY - win.y;
      let loose = !win.maximized && !win.docked;
      let target: Target = null;
      const shaken = createShake();
      const drag = (moved: PointerEvent) => {
        if (!loose) {
          if (Math.hypot(moved.clientX - event.clientX, moved.clientY - event.clientY) < LOOSE) return;
          loose = true;
          // Jendela besar mengecil di bawah kursor, di bagian judul yang sama.
          if (find(id)?.maximized) update(windows.toggleMaximize(ws, id));
          const { size } = measure();
          offsetX = ((event.clientX - box.left) / box.width) * size.width;
        }
        update(windows.move(ws, id, moved.clientX - offsetX, moved.clientY - offsetY, viewport()));
        target = targetAt(moved);
        showSnap(target);
        if (shaken(moved.clientX, moved.timeStamp)) update(windows.alone(ws, id));
      };

      titleBar.setPointerCapture(event.pointerId);
      titleBar.addEventListener('pointermove', drag);
      titleBar.addEventListener(
        'lostpointercapture',
        () => {
          titleBar.removeEventListener('pointermove', drag);
          showSnap(null);
          if (target === 'full') update(windows.toggleMaximize(ws, id));
          else if (target) update(windows.dock(ws, id, target, room()));
        },
        { once: true },
      );
    });

    // Tepi dan sudutnya bisa ditarik untuk mengubah ukuran.
    element.addEventListener('pointermove', (event) => {
      const edge = event.buttons === 0 && event.pointerType === 'mouse' && grip(element, event);
      element.style.cursor = edge ? `${CURSORS[`${edge.x},${edge.y}`]}-resize` : '';
    });
    element.addEventListener('pointerdown', (event) => {
      const edge = event.button === 0 && grip(element, event);
      if (!edge) return;
      event.preventDefault();
      const start = { x: element.offsetLeft, y: element.offsetTop, width: element.offsetWidth, height: element.offsetHeight };
      const pull = (moved: PointerEvent) =>
        update(windows.resize(ws, id, start, edge, moved.clientX - event.clientX, moved.clientY - event.clientY));
      element.setPointerCapture(event.pointerId);
      element.addEventListener('pointermove', pull);
      element.addEventListener('lostpointercapture', () => element.removeEventListener('pointermove', pull), { once: true });
    });
  }

  type Target = windows.Side | 'full' | null;

  /** Tepi layar yang sedang disentuh kursornya. */
  function targetAt({ clientX, clientY }: PointerEvent): Target {
    if (clientY <= SNAP) return 'full';
    if (clientX <= SNAP) return 'left';
    return clientX >= window.innerWidth - SNAP ? 'right' : null;
  }

  /** Lembar kaca yang menunjukkan letak jendelanya nanti. */
  function showSnap(target: Target): void {
    if (!snap || snap.dataset.snap === (target ?? '')) return;
    snap.dataset.snap = target ?? '';
  }

  /** Tepi jendela yang ada di bawah kursor, kecuali di HP dan di jendela yang memenuhi layar. */
  function grip(element: HTMLElement, event: PointerEvent): windows.Edge | null {
    if (phone.matches || element.hasAttribute('data-maximized')) return null;
    if (event.target instanceof Element && event.target.closest('button, form')) return null;
    const { left, top, width, height } = element.getBoundingClientRect();
    return windows.edgeAt({ x: left, y: top, width, height }, event.clientX, event.clientY);
  }

  window.addEventListener('resize', () => {
    measure();
    const docked = ws.reduce((all, { id, docked }) => (docked ? windows.dock(all, id, docked, room()) : all), ws);
    update(windows.clampAll(docked, viewport()));
  });

  // Dari HP ke layar lebar, misalnya diputar: jendelanya belum punya letak yang rapi.
  phone.addEventListener('change', () => {
    if (!phone.matches) ws.forEach(({ id }, step) => place(id, step));
  });

  /** Selagi ditunjuk di bilah tugas: jendela lain menjadi kaca kosong, jadi `id` atau desktopnya terlihat. */
  function peek(id: WindowId | 'desktop' | null): void {
    const win = id !== 'desktop' && id ? find(id) : undefined;
    const on = id === 'desktop' || Boolean(win && !win.minimized);
    layer?.toggleAttribute('data-peek', on);
    for (const [name, element] of elements) element.toggleAttribute('data-glass', on && name !== id);
  }

  return {
    /** Jendela pertama: yang dituju `#...` di alamat, atau Karya Unggulan. HP mulai dari layar utamanya. */
    start(hash: string): void {
      const target = hash ? document.getElementById(hash.slice(1)) : null;
      const id = target ? windowOf(target) : undefined;
      if (id === 'proyek' && target?.dataset.work) projects?.open(target.dataset.work);
      if (id) show(id, target);
      else if (!phone.matches && elements.has('unggulan')) show('unggulan');
    },

    isOpen: (id: WindowId) => Boolean(find(id)),
    active: () => windows.activeId(ws),
    face(id: WindowId | null): void {
      face(id);
      if (id) focusContent(id);
    },
    watch(next: (active: WindowId | null) => void): void {
      watcher = next;
    },
    open,
    close,
    peek,

    closeActive(): void {
      const id = windows.activeId(ws);
      if (id) close(id);
    },

    /**
     * Semua bagian portofolio untuk tumpukan 3D: yang terbuka dulu, dari yang paling depan, lalu sisanya. Jendela
     * yang belum terbuka hanya dipinjam gambarnya.
     */
    cards(): FlipCard[] {
      const { size } = measure();
      const opened = [...ws].sort((a, b) => b.z - a.z).map(({ id }) => id);
      const others = [...elements.keys()].filter((id) => !opened.includes(id) && !(EXTRAS as readonly WindowId[]).includes(id));
      return [...opened, ...others].map((id) => {
        const win = find(id);
        const at = win && !win.minimized && !win.maximized ? { x: win.x, y: win.y } : null;
        return { id, element: elements.get(id)!, size, at };
      });
    },

    /** Membuka jendela yang dipilih di tumpukan 3D, dan memberi tahu letaknya. */
    pick(id: WindowId): { x: number; y: number } | null {
      if (!find(id)) {
        update(windows.open(ws, id));
        place(id, ws.length - 1);
      } else update(windows.open(ws, id));
      focusContent(id);
      const win = find(id);
      return win && !win.maximized ? { x: win.x, y: win.y } : null;
    },

    /** Komputernya tidur: jendela yang terbuka berhenti bekerja, dan `resume` menampilkannya lagi persis di tempatnya. */
    rest(): void {
      for (const [id, element] of elements) {
        if (element.hidden || !find(id)) continue;
        resting.push(element);
        element.hidden = true;
        element.dispatchEvent(new Event('window-hide'));
      }
    },

    resume(): void {
      for (const element of resting.splice(0)) {
        element.hidden = false;
        element.dispatchEvent(new Event('window-show'));
      }
    },

    closeAll(): void {
      for (const timer of pending) window.clearTimeout(timer);
      pending.clear();
      delete document.body.dataset.busy;
      projects?.set(ALL);
      update([]);
    },
  };
}
