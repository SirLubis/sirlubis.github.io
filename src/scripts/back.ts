/**
 * Panah kembali di bilah judul, untuk aplikasi yang punya beberapa layar.
 * Mengembalikan sakelarnya: menyala hanya kalau ada layar sebelumnya.
 */
export function setupBack(frame: HTMLElement | null | undefined, label: string, go: () => void): (on: boolean) => void {
  const arrow = frame?.querySelector<HTMLButtonElement>('[data-window-action="previous"]');
  if (!arrow) return () => {};
  const before = arrow.getAttribute('aria-label')!;
  arrow.addEventListener('click', go);
  return (on) => {
    arrow.disabled = !on;
    arrow.setAttribute('aria-label', on ? label : before);
  };
}
