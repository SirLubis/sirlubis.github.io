import type { Rest } from '../lib/stage';

/** Klik kedua dari klik ganda di tombol Tidur tidak langsung membangunkannya lagi. */
const FRESH_MS = 700;
/** Tombol yang sendirian tidak mengetik apa pun, dan tangkapan layar tidak boleh mengganti yang sedang dipotret. */
const SILENT = ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'NumLock', 'Fn', 'PrintScreen'];

export const wakes = ({ key, ctrlKey, metaKey, altKey }: KeyboardEvent): boolean =>
  !SILENT.includes(key) && !/^F\d+$/.test(key) && !ctrlKey && !metaKey && !altKey;

/**
 * Komputernya tidur: aplikasinya berhenti menggambar dan berbunyi, tetapi tidak ada yang ditutup. Layar yang
 * ditinggalkan tetap terlihat di monitornya selagi kameranya menjauh, dan lagi saat dibangunkan.
 */
export function setupNap(windowManager: { rest(): void; resume(): void }) {
  const tubes = document.querySelectorAll<HTMLElement>(':is(.doze, .rouse) .tube-main');
  let left: Rest = 'desktop';
  let began = -Infinity;

  return {
    /** Layar yang ditinggalkan. */
    get left(): Rest {
      return left;
    },

    fresh: () => performance.now() - began < FRESH_MS,

    begin(from: Rest): void {
      left = from;
      began = performance.now();
      const { backgroundImage, backgroundPosition } = getComputedStyle(document.querySelector(`.${from}`)!);
      for (const tube of tubes) Object.assign(tube.style, { backgroundImage, backgroundPosition });
      windowManager.rest();
      document.dispatchEvent(new Event('computer-sleep'));
    },

    end(): void {
      windowManager.resume();
      document.dispatchEvent(new Event('computer-wake'));
    },
  };
}
