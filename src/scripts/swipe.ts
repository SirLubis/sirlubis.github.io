/** Geseran jari ke kiri atau kanan. Geseran ke atas atau bawah tetap menggulir, lihat touch-action di CSS. */
export function onSwipe(area: HTMLElement, turn: (step: -1 | 1) => void): void {
  let from: number | null = null;
  area.addEventListener('pointerdown', ({ pointerType, clientX }) => {
    from = pointerType === 'mouse' ? null : clientX;
  });
  area.addEventListener('pointerup', ({ clientX }) => {
    if (from !== null && Math.abs(clientX - from) > 40) turn(clientX < from ? 1 : -1);
    from = null;
  });
  area.addEventListener('pointercancel', () => {
    from = null;
  });
}
