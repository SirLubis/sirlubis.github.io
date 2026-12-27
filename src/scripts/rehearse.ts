/** Yang dilukis bergantian, supaya tidak ada yang lama. Induknya selalu sebelum isinya. */
const FIRST = '[data-window="unggulan"]';
const PARTS = [
  '.icons',
  '.taskbar',
  '.taskbar > *',
  '.sidebar',
  '.sidebar > *',
  FIRST,
  `${FIRST} .title-bar > *`,
  `${FIRST} .player-tabs`,
  `${FIRST} .window-body`,
];
/** Jeda antarbagian, dalam milidetik. */
const PART_MS = 120;

/**
 * Pertama kali kaca, bayangan, dan gradasi desktop dilukis, kartu grafisnya harus menyiapkan belasan program, dan itu bisa
 * menahan layar sampai satu detik. Dikerjakan lebih dulu selagi login tampil: desktopnya dilukis hampir tembus pandang,
 * sebagian demi sebagian, lalu disembunyikan lagi. Mengembalikan cara menghentikannya.
 */
export function rehearse(desktop: HTMLElement): () => void {
  let timer: number | undefined;
  const parts = PARTS.flatMap((part) => [...desktop.querySelectorAll(part)]);

  function stop(): void {
    window.clearTimeout(timer);
    desktop.classList.remove('is-rehearsing');
    for (const part of parts) part.classList.remove('is-waiting');
  }

  function next(index: number): void {
    parts[index]?.classList.remove('is-waiting');
    timer = window.setTimeout(() => (index < parts.length ? next(index + 1) : stop()), PART_MS);
  }

  for (const part of parts) part.classList.add('is-waiting');
  desktop.classList.add('is-rehearsing');
  next(0);
  return stop;
}
