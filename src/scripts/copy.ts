/** Tombol "Salin alamat". Setelah berhasil, tulisannya berganti sebentar. */
export function setupCopy(card: HTMLElement): void {
  const status = card.querySelector<HTMLElement>('[role="status"]');
  let timer: number | undefined;

  function show(done: HTMLElement | null): void {
    window.clearTimeout(timer);
    for (const button of card.querySelectorAll('[data-copy]')) {
      button.toggleAttribute('data-done', button === done);
    }
    if (status) status.textContent = done ? (status.dataset.text ?? '') : '';
    if (done) timer = window.setTimeout(() => show(null), 2500);
  }

  card.addEventListener('click', async ({ target }) => {
    const button = target instanceof Element && target.closest<HTMLElement>('[data-copy]');
    if (!button) return;
    try {
      await navigator.clipboard.writeText(button.dataset.copy ?? '');
      show(button);
    } catch {
      // Browser menolak: alamatnya disorot, pengunjung tinggal menekan Ctrl+C.
      show(null);
      const address = button.parentElement?.querySelector('[data-address]');
      if (address) window.getSelection()?.selectAllChildren(address);
    }
  });
}
