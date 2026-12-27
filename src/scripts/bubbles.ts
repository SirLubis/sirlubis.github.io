/** Gelembung meletus saat disentuh. Yang baru muncul dari bawah pada putaran berikutnya. */
export function setupBubbles(layer: HTMLElement): void {
  layer.addEventListener('pointerdown', ({ target }) => {
    if (target instanceof HTMLElement && target !== layer) target.dataset.popped = '';
  });
  layer.addEventListener('animationiteration', ({ target, animationName }) => {
    if (target instanceof HTMLElement && animationName === 'rise') delete target.dataset.popped;
  });
}
