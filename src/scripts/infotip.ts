const DELAY = 550;

/** Keterangan kecil saat sebuah ikon ditunjuk agak lama, seperti di komputer lama. */
export function setupInfotips(desktop: HTMLElement): void {
  // Untuk mata saja: pembaca layar mendapat keterangannya dari aria-describedby.
  const tip = document.createElement('div');
  tip.className = 'infotip';
  tip.ariaHidden = 'true';
  tip.hidden = true;
  desktop.append(tip);
  let timer: number | undefined;

  function hide(): void {
    window.clearTimeout(timer);
    tip.hidden = true;
  }

  function show(owner: HTMLElement, x: number, y: number): void {
    if (!owner.isConnected || 'dragging' in document.body.dataset) return;
    const name = document.createElement('strong');
    name.textContent = owner.dataset.tipName ?? '';
    const text = document.createElement('span');
    text.textContent = owner.dataset.tip!;
    tip.replaceChildren(...(name.textContent ? [name] : []), text);
    tip.hidden = false;
    const { width, height } = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(4, Math.min(x, desktop.clientWidth - width - 4))}px`;
    tip.style.top = `${y + height > desktop.clientHeight - 4 ? y - height - 28 : y}px`;
  }

  let owner: HTMLElement | null = null;
  let spot = { x: 0, y: 0 };
  desktop.addEventListener('pointermove', ({ target, clientX, clientY, pointerType }) => {
    const next = target instanceof Element && pointerType === 'mouse' ? target.closest<HTMLElement>('[data-tip]') : null;
    spot = { x: clientX + 10, y: clientY + 20 };
    if (next === owner) return;
    owner = next;
    hide();
    if (next) timer = window.setTimeout(() => show(next, spot.x, spot.y), DELAY);
  });
  for (const name of ['pointerdown', 'pointerleave', 'keydown', 'wheel']) {
    desktop.addEventListener(name, hide, { passive: true });
  }
}
