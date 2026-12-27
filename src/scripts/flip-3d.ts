import type { WindowId } from '../lib/content';
import { slot } from '../lib/flip';

export interface FlipCard {
  id: WindowId;
  element: HTMLElement;
  size: { width: number; height: number };
  /** Letaknya di desktop. `null` kalau belum terbuka, diperkecil, atau memenuhi layar. */
  at: { x: number; y: number } | null;
}

/** Yang dipakai dari pengatur jendela. */
interface Windows {
  cards(): FlipCard[];
  pick(id: WindowId): { x: number; y: number } | null;
}

const OPEN_MS = 520;
/** Jendela yang tampak bertumpuk. Sisanya menunggu di belakang. */
const DEEP = 7;
const mix = (a: number, b: number, share: number) => a + (b - a) * share;
const ease = (share: number) => share * share * (3 - 2 * share);

/**
 * Semua jendela berdiri miring dan berbaris ke belakang. Roda mouse dan panah memutar barisannya, klik atau Enter
 * membuka yang dipilih. Yang belum terbuka ikut tampil, jadi seluruh portofolionya terlihat sekaligus.
 */
export function setupFlip3d(desktop: HTMLElement, windows: Windows, still: () => boolean) {
  const layer = desktop.querySelector<HTMLElement>('[data-flip]')!;
  const label = layer.querySelector<HTMLElement>('[data-flip-name]')!;
  let cards: FlipCard[] = [];
  /** Kartu di depan. Pecahan selagi berputar, dan terus bertambah setelah satu putaran. */
  let [at, goal] = [0, 0];
  /** 0: di tempatnya di desktop. 1: berbaris. */
  let [spread, spreadTo] = [0, 0];
  let frame = 0;
  let last = 0;
  let wheel = 0;

  const front = () => ((Math.round(goal) % cards.length) + cards.length) % cards.length;

  function place(): void {
    const { clientWidth, clientHeight } = desktop;
    const share = ease(spread);
    cards.forEach(({ element, size, at: home }, i) => {
      const depth = slot(i, at, cards.length);
      const fit = Math.min(1, (clientWidth * 0.5) / size.width, (clientHeight * 0.62) / size.height);
      // Tengah layar, sedikit ke kanan dan ke bawah: barisannya memanjang ke kiri atas.
      const [cx, cy] = [(clientWidth - size.width) / 2, (clientHeight - size.height) / 2];
      const from = home ?? { x: cx, y: cy };
      const x = mix(from.x - cx, clientWidth * (0.13 - depth * 0.075), share);
      const y = mix(from.y - cy, clientHeight * (0.07 - depth * 0.052), share);
      const z = mix(home ? 0 : -900, -depth * 190, share);
      const away = depth < 0 ? 1 + depth : Math.min(1, DEEP - depth);
      element.style.transform = `translate(${x}px, ${y}px) perspective(1600px) translateZ(${z}px) rotateY(${28 * share}deg) scale(${mix(1, fit, share)})`;
      element.style.opacity = String(Math.max(0, away) * (home ? 1 : share));
      element.style.zIndex = String(500 - Math.round(depth * 10));
    });
  }

  function run(now: number): void {
    const passed = Math.min(64, now - (last || now));
    last = now;
    const quick = still();
    spread = quick ? spreadTo : Math.max(0, Math.min(1, spread + Math.sign(spreadTo - spread) * (passed / OPEN_MS)));
    if (Math.abs(spread - spreadTo) < 0.001) spread = spreadTo;
    at = quick ? goal : goal + (at - goal) * Math.exp(-passed / 95);
    if (Math.abs(at - goal) < 0.002) at = goal;
    place();
    if (spread !== spreadTo || at !== goal) frame = requestAnimationFrame(run);
    else {
      frame = 0;
      if (spread === 0) finish();
    }
  }

  function wake(): void {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(run);
  }

  function finish(): void {
    for (const { element } of cards) {
      for (const name of ['transform', 'opacity', 'left', 'top', 'width', 'height']) element.style.removeProperty(name);
      element.classList.remove('is-card');
    }
    // Letak dan urutan aslinya ditulis ulang oleh pengatur jendela.
    window.dispatchEvent(new Event('resize'));
    cards = [];
    desktop.classList.remove('is-flipping', 'is-landing');
  }

  function name(): void {
    label.textContent = cards[front()]!.element.querySelector('h2')!.textContent;
  }

  function open(): void {
    if (cards.length) return;
    cards = windows.cards();
    if (!cards.length) return;
    at = goal = wheel = 0;
    spread = 0;
    spreadTo = 1;
    const { clientWidth, clientHeight } = desktop;
    for (const { element, size } of cards) {
      element.classList.add('is-card');
      Object.assign(element.style, {
        width: `${size.width}px`,
        height: `${size.height}px`,
        left: `${(clientWidth - size.width) / 2}px`,
        top: `${(clientHeight - size.height) / 2}px`,
      });
      for (const image of element.querySelectorAll('img')) image.loading = 'eager';
    }
    desktop.classList.add('is-flipping');
    layer.hidden = false;
    layer.focus({ preventScroll: true });
    name();
    wake();
  }

  /** Barisannya kembali ke desktop. `id`: jendela yang dibuka. */
  function close(id?: WindowId): boolean {
    if (!cards.length || spreadTo === 0) return false;
    spreadTo = 0;
    layer.hidden = true;
    desktop.classList.add('is-landing');
    const card = cards.find((other) => other.id === id);
    if (id && card) {
      const chosen = card.element.style.cssText;
      card.at = windows.pick(id) ?? { x: 0, y: 0 };
      // Letaknya dihitung pengatur jendela, geraknya tetap di sini.
      card.element.style.cssText = chosen;
    }
    wake();
    return true;
  }

  function turn(by: number): void {
    goal = Math.round(goal) + by;
    name();
    wake();
  }

  layer.addEventListener('wheel', (event) => {
    event.preventDefault();
    wheel += event.deltaY;
    if (Math.abs(wheel) < 40) return;
    turn(Math.sign(wheel));
    wheel = 0;
  }, { passive: false });

  layer.addEventListener('keydown', (event) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (by) turn(by);
    else if (event.key === 'Enter' || event.key === ' ') close(cards[front()]!.id);
    else if (event.key === 'Tab') turn(event.shiftKey ? -1 : 1);
    else return;
    event.preventDefault();
  });

  // Yang diklik adalah jendela di bawah kursornya. Di luar barisannya: kembali.
  layer.addEventListener('click', ({ clientX, clientY }) => {
    const hits = cards.filter(({ element }) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return Number(element.style.opacity) > 0.5 && clientX > left && clientX < right && clientY > top && clientY < bottom;
    });
    close(hits.sort((a, b) => Number(b.element.style.zIndex) - Number(a.element.style.zIndex))[0]?.id);
  });
  for (const button of desktop.querySelectorAll('[data-flip-open]')) button.addEventListener('click', open);
  layer.addEventListener('focusout', () => close());

  return { dismiss: () => close() };
}
