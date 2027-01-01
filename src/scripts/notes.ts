import { APART, keepInside, stack, type Spot } from '../lib/notes';
import { onPhone } from './on-phone';
import { readItem, saveItem } from './storage';

const KEY = 'catatan-tempel';
/** Digeser sejauh ini baru dianggap diseret, bukan diklik. */
const LOOSE = 4;
const STEP = 16;
const ARROWS: Record<string, Spot> = {
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
};

interface Saved {
  at: Record<string, Spot>;
  closed: string[];
}

function read(store: Storage | null): Saved {
  try {
    const { at, closed } = JSON.parse(readItem(store, KEY) ?? '{}');
    const valid = ([, spot]: [string, unknown]) => Number.isFinite((spot as Spot)?.x) && Number.isFinite((spot as Spot)?.y);
    return { at: Object.fromEntries(Object.entries(at ?? {}).filter(valid)) as Saved['at'], closed: Array.isArray(closed) ? closed : [] };
  } catch {
    return { at: {}, closed: [] };
  }
}

/**
 * Catatan tempel di desktop. Bisa diseret, ditutup, dan dimunculkan lagi; letaknya diingat di browser pengunjung.
 * Biasanya di belakang jendela. Yang diklik maju ke depan, sampai ada jendela yang dipakai lagi. Di HP letaknya tetap.
 */
export function setupNotes(
  desktop: HTMLElement,
  { store, still }: { store: Storage | null; still: () => boolean },
) {
  const layer = desktop.querySelector<HTMLElement>('[data-notes]')!;
  const notes = new Map([...layer.querySelectorAll<HTMLElement>('[data-note]')].map((note) => [note.dataset.note!, note]));
  const phone = onPhone;
  const saved = read(store);
  let spots: Record<string, Spot> = {};
  /** Dipanggil dari menu: tampil juga di layar yang tidak punya ruang kosong untuknya. */
  let called = false;

  const room = () => ({ width: layer.clientWidth, height: layer.clientHeight });
  const sizeOf = (note: HTMLElement) => ({ width: note.offsetWidth, height: note.offsetHeight });
  const front = (on: boolean) => layer.toggleAttribute('data-front', on);

  function save(): void {
    const changed = saved.closed.length > 0 || Object.keys(saved.at).length > 0;
    saveItem(store, KEY, changed ? JSON.stringify(saved) : null);
  }

  function put(id: string, spot: Spot): void {
    const note = notes.get(id)!;
    spots[id] = keepInside(spot, sizeOf(note), room());
    note.style.setProperty('--x', `${spots[id].x}px`);
    note.style.setProperty('--y', `${spots[id].y}px`);
  }

  function layout(): void {
    for (const [id, note] of notes) note.hidden = !phone.matches && saved.closed.includes(id);
    if (phone.matches || !layer.clientWidth) return;
    const loose = [...notes].filter(([id, note]) => !note.hidden && !saved.at[id]);
    const edge = layer.getBoundingClientRect();
    // Letak akhirnya, bukan yang terlihat: setelah login bilahnya masih meluncur masuk dari luar layar.
    const bar = desktop.querySelector<HTMLElement>('.sidebar');
    const right = (bar?.offsetWidth ? bar.offsetLeft - layer.offsetLeft : layer.clientWidth) - APART;
    const icons = [...desktop.querySelectorAll('.icons:not(.icon-ghost) li')].map((icon) => icon.getBoundingClientRect()).filter(({ width }) => width);
    const taken = icons.map(({ x, y, width, height }) => ({ x: x - edge.x, y: y - edge.y, width, height }));
    const start = stack(loose.map(([, note]) => sizeOf(note)), right, room(), taken);
    loose.forEach(([id, note], i) => {
      const spot = start[i];
      if (spot || called) put(id, spot ?? { x: right - note.offsetWidth, y: APART * (1 + 2 * i) });
      else note.hidden = true;
    });
    for (const [id, note] of notes) if (!note.hidden && saved.at[id]) put(id, saved.at[id]);
  }

  function move(id: string, spot: Spot): void {
    put(id, spot);
    saved.at[id] = spots[id]!;
    save();
  }

  function close(id: string): void {
    const note = notes.get(id)!;
    saved.closed.push(id);
    save();
    // Dicabut dari tepi atasnya.
    const peel = still() ? null : note.animate([{}, { rotate: '-5deg', translate: '0 -1.5rem', opacity: 0 }], { duration: 200, easing: 'ease-in' });
    const done = () => layout();
    if (peel) peel.finished.then(done, done);
    else done();
  }

  layer.addEventListener('pointerdown', (event) => {
    const note = (event.target as Element).closest<HTMLElement>('[data-note]');
    if (!note) return;
    front(true);
    // Yang terakhir disentuh paling atas.
    for (const other of notes.values()) other.toggleAttribute('data-top', other === note);
    if (phone.matches || event.button !== 0 || !event.isPrimary || (event.target as Element).closest('[data-note-close], [data-open]')) return;
    const id = note.dataset.note!;
    const [from, start] = [{ x: event.clientX, y: event.clientY }, spots[id] ?? { x: 0, y: 0 }];
    const stop = new AbortController();
    const { signal } = stop;
    let held = false;
    window.addEventListener(
      'pointermove',
      ({ clientX, clientY }) => {
        const by = { x: clientX - from.x, y: clientY - from.y };
        if (!held && Math.hypot(by.x, by.y) < LOOSE) return;
        if (!held) note.setPointerCapture(event.pointerId);
        held = true;
        note.toggleAttribute('data-held', true);
        put(id, { x: start.x + by.x, y: start.y + by.y });
      },
      { signal },
    );
    const end = () => {
      stop.abort();
      note.removeAttribute('data-held');
      if (held) move(id, spots[id]!);
    };
    for (const name of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(name, end, { signal });
  });

  layer.addEventListener('keydown', (event) => {
    const grip = (event.target as Element).closest('[data-note-grip]');
    const by = ARROWS[event.key];
    if (!grip || !by) return;
    event.preventDefault();
    const id = grip.closest<HTMLElement>('[data-note]')!.dataset.note!;
    const { x, y } = spots[id]!;
    front(true);
    move(id, { x: x + by.x, y: y + by.y });
  });
  layer.addEventListener('click', ({ target }) => {
    const closing = (target as Element).closest('[data-note-close]');
    if (closing) close(closing.closest<HTMLElement>('[data-note]')!.dataset.note!);
  });

  // Jendela yang dipakai lagi menutupi catatannya, seperti jendela lain.
  const behind = ({ target }: Event) => target instanceof Element && target.closest('.window') && front(false);
  for (const name of ['pointerdown', 'focusin', 'window-show']) desktop.addEventListener(name, behind, { capture: true });

  for (const button of desktop.querySelectorAll('[data-notes-open]')) {
    button.addEventListener('click', () => {
      saved.closed = [];
      save();
      called = true;
      layout();
      front(true);
    });
  }

  // Tingginya baru pasti setelah hurufnya dimuat, dan ruangnya berubah bersama jendela browser.
  const watch = new ResizeObserver(layout);
  for (const element of [layer, ...notes.values()]) watch.observe(element);
  phone.addEventListener('change', layout);
  layout();

  return {
    layout,
    /** Tepi kiri catatan yang masih di tempat awalnya. Jendela baru menyisakannya kalau ruangnya cukup. */
    left(): number {
      layout();
      if (phone.matches) return Infinity;
      const edges = [...notes].filter(([id, note]) => !note.hidden && !saved.at[id]).map(([id]) => spots[id]?.x ?? Infinity);
      return Math.min(...edges);
    },
  };
}
