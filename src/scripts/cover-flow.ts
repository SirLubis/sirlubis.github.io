/** Geseran sepanjang ini, dalam piksel, sudah berganti karya. */
const TURN = 40;

/** Letak karya terhadap yang di tengah: 0, lalu 1 (kanan), dan -1 (kiri) untuk karya ketiga. `current` pecahan selagi digeser. */
function offset(index: number, current: number, count: number): number {
  const ahead = (((index - current) % count) + count) % count;
  return ahead > count / 2 ? ahead - count : ahead;
}

/**
 * Karya Unggulan yang berjajar. `root` adalah jendelanya, karena perintah dan panel rincian
 * di luar panggung ikut berganti bersama karya yang di tengah.
 */
export function setupCoverFlow(root: HTMLElement): void {
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const stage = root.querySelector<HTMLElement>('.cover-stage');
  const covers = all('[data-cover]');
  const tabs = all('[role="tab"]');
  const panels = all('[role="tabpanel"]');
  let current = 0;

  const place = (middle: number) => covers.forEach((cover, i) => cover.style.setProperty('--offset', String(offset(i, middle, covers.length))));

  function select(index: number): void {
    const hadFocus = tabs[current] === document.activeElement;
    current = (index + covers.length) % covers.length;
    place(current);
    for (const group of [covers, panels]) {
      group.forEach((element, i) => element.toggleAttribute('data-current', i === current));
    }
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === current));
      tab.tabIndex = i === current ? 0 : -1;
    });
    if (hadFocus) tabs[current].focus();
  }

  covers.forEach((cover, i) => {
    cover.addEventListener('click', () => {
      // Karya yang sudah di tengah: sama dengan "Baca detail".
      if (i === current) panels[i].querySelector<HTMLElement>('[data-project]')?.click();
      else select(i);
    });
  });
  tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i)));

  for (const [action, step] of [['previous', -1], ['next', 1]] as const) {
    root.querySelector(`[data-window-action="${action}"]`)?.addEventListener('click', () => select(current + step));
  }

  root.querySelector('[data-window-content]')?.addEventListener('keydown', (event) => {
    const { key } = event as KeyboardEvent;
    const step = { ArrowRight: 1, ArrowLeft: -1 }[key];
    if (!step) return;
    event.preventDefault();
    select(current + step);
  });

  const sections = root.querySelector<HTMLElement>('.player-tabs .nav-pane');
  sections?.addEventListener('wheel', ({ deltaY }) => (sections.scrollLeft += deltaY), { passive: true });

  // Sampulnya mengikuti jari. Geseran ke atas atau bawah tetap menggulir, lihat touch-action di CSS.
  let from: number | null = null;
  const end = (step: number) => {
    if (from === null) return;
    from = null;
    stage?.removeAttribute('data-dragging');
    select(current + step);
  };
  stage?.addEventListener('pointerdown', ({ pointerType, clientX }) => {
    from = pointerType === 'mouse' || covers.length < 2 ? null : clientX;
  });
  stage?.addEventListener('pointermove', ({ clientX }) => {
    if (from === null) return;
    const pulled = (from - clientX) / covers[current].offsetWidth;
    stage.setAttribute('data-dragging', '');
    place(current + Math.min(1, Math.max(-1, pulled)));
  });
  stage?.addEventListener('pointerup', ({ clientX }) => {
    if (from !== null) end(Math.abs(clientX - from) > TURN ? Math.sign(from - clientX) : 0);
  });
  stage?.addEventListener('pointercancel', () => end(0));
}
