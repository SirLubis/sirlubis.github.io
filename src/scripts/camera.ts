import { entering, film, leaving, type Scene, type Shot } from '../lib/camera';

/**
 * Kamera di meja komputer. Yang digerakkan kotak fotonya (`room`) dan layar tabung (`tube`), yang
 * selalu menempel di kaca monitornya. Berjalan terus sampai `rest` dipanggil.
 */
export function createCamera(room: HTMLElement) {
  let frame = 0;
  let tube: HTMLElement | undefined;

  function straighten(): void {
    room.style.transform = '';
    tube?.style.removeProperty('transform');
  }

  function measure(tube: HTMLElement): Scene {
    straighten();
    return {
      view: { width: window.innerWidth, height: window.innerHeight },
      room: room.getBoundingClientRect(),
      tube: tube.getBoundingClientRect(),
    };
  }

  function rest(): void {
    cancelAnimationFrame(frame);
    straighten();
    tube?.style.removeProperty('--near');
  }

  function run(screen: HTMLElement, path: (ms: number) => Shot, each?: (ms: number) => void): void {
    rest();
    tube = screen;
    let scene = measure(screen);
    const began = performance.now();
    const step = (now: number) => {
      const { width, height } = scene.view;
      if (width !== window.innerWidth || height !== window.innerHeight) scene = measure(screen);
      const ms = Math.max(0, now - began);
      const picture = film(scene, path(ms));
      room.style.transform = picture.room;
      screen.style.transform = picture.tube;
      screen.style.setProperty('--near', picture.near.toFixed(3));
      each?.(ms);
      frame = requestAnimationFrame(step);
    };
    step(began);
  }

  return {
    /** Dari meja ke dalam layar monitor. `each` dipanggil tiap gambar. */
    enter: (tube: HTMLElement, each?: (ms: number) => void) => run(tube, entering, each),
    /** Dari dalam layar monitor kembali ke meja. */
    leave: (tube: HTMLElement) => run(tube, leaving),
    rest,
  };
}
