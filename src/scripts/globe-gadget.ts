import { fly, INDONESIA, project, rotate, turn, type View } from '../lib/globe';
import { createGlobe, GLOBE_RADIUS, type Globe } from './globe';

/** Derajat untuk sekali tekan tombol panah. */
const STEP = 10;
const KEYS: Record<string, [lon: number, lat: number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, STEP],
  ArrowDown: [0, -STEP],
};
/** Sedekat apa saat sebuah tempat ditunjuk, dan berapa lama mendekatnya. */
const CLOSE = 6;
const FLY_MS = 1100;
/** Bolanya baru disiapkan setelah desktopnya selesai muncul, supaya munculnya tidak tersendat. */
const SETTLE_MS = 1400;
/** Gerakan yang lebih pendek dari ini adalah klik, bukan putaran. */
const SLOP = 4;

/**
 * Bola dunia di bilah gadget, dengan titik di kampus dan lokasi karya. Mendekat saat nama tempatnya
 * ditunjuk, dan sisi malamnya mengikuti jam. Digambar hanya saat ada yang berubah.
 * Tanpa WebGL tampil gambar diam dengan titik di tempat yang sama.
 */
export function setupGlobeGadget(ball: HTMLElement): void {
  const canvas = ball.querySelector('canvas')!;
  const still = ball.querySelector('img')!;
  const pins = ball.querySelectorAll<HTMLElement>('[data-pin]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let globe: Globe | null = null;
  let requested = false;
  let view: View = INDONESIA;
  /** Pandangan sebelum mendekat, untuk kembali. */
  let rest: View | undefined;
  let coasting = 0;

  function draw(): void {
    globe?.draw(view, new Date());
    for (const pin of pins) {
      const at = project(Number(pin.dataset.lat), Number(pin.dataset.lon), view);
      pin.hidden = !at;
      if (!at) continue;
      pin.style.left = `${50 + at.x * GLOBE_RADIUS * 50}%`;
      pin.style.top = `${50 - at.y * GLOBE_RADIUS * 50}%`;
    }
    const lon = String(Math.round(view.lon));
    if (globe) ball.setAttribute('aria-valuenow', lon);
    if (globe) ball.setAttribute('aria-valuetext', `${lon}°`);
  }

  /** Terbang ke pandangan lain, pelan di awal dan di akhir. */
  function look(to: View): void {
    cancelAnimationFrame(coasting);
    const from = view;
    let began: number | undefined;
    const step = (now: number) => {
      began ??= now;
      const share = reducedMotion.matches ? 1 : Math.min(1, (now - began) / FLY_MS);
      view = fly(from, to, share * share * (3 - 2 * share));
      draw();
      if (share < 1) coasting = requestAnimationFrame(step);
    };
    coasting = requestAnimationFrame(step);
  }

  function visit(place: HTMLElement): void {
    rest ??= view;
    look({ lat: Number(place.dataset.lat), lon: Number(place.dataset.lon), zoom: CLOSE });
  }

  function back(): void {
    if (rest) look(rest);
    rest = undefined;
  }

  const radius = () => (ball.clientWidth / 2) * GLOBE_RADIUS;

  /** Setelah dilepas, bola masih berputar sebentar lalu berhenti. */
  function coast(speedX: number, speedY: number): void {
    let [vx, vy, before] = [speedX, speedY, performance.now()];
    const step = (now: number) => {
      const passed = now - before;
      before = now;
      view = turn(view, vx * passed, vy * passed, radius());
      draw();
      const slower = Math.exp(-passed / 350);
      [vx, vy] = [vx * slower, vy * slower];
      if (Math.hypot(vx, vy) > 0.01) coasting = requestAnimationFrame(step);
    };
    coasting = requestAnimationFrame(step);
  }

  function hold(down: PointerEvent): void {
    if (down.button !== 0) return;
    cancelAnimationFrame(coasting);
    // Yang sudah diputar sendiri tidak dikembalikan.
    rest = undefined;
    const holding = new AbortController();
    let last = down;
    let turning = false;
    let speed = { x: 0, y: 0, at: 0 };

    const move = (event: PointerEvent) => {
      const [dx, dy] = [event.clientX - last.clientX, event.clientY - last.clientY];
      if (!turning && Math.hypot(dx, dy) < SLOP) return;
      // Pointer ditangkap setelah pasti memutar, supaya klik pada titik lokasi tetap sampai.
      if (!turning) ball.setPointerCapture(event.pointerId);
      turning = true;
      const passed = Math.max(1, event.timeStamp - last.timeStamp);
      speed = { x: dx / passed, y: dy / passed, at: event.timeStamp };
      last = event;
      view = turn(view, dx, dy, radius());
      draw();
    };
    const release = (event: PointerEvent) => {
      holding.abort();
      const flicked = turning && event.timeStamp - speed.at < 60;
      // Dipegang sebelum selesai mundur: kembali ke ukuran penuhnya dulu.
      if ((view.zoom ?? 1) > 1) look({ ...view, zoom: 1 });
      else if (flicked && !reducedMotion.matches) coast(speed.x, speed.y);
    };
    const { signal } = holding;
    window.addEventListener('pointermove', move, { signal });
    window.addEventListener('pointerup', release, { signal });
    window.addEventListener('pointercancel', () => holding.abort(), { signal });
  }

  function start(): void {
    canvas.hidden = false;
    still.hidden = true;
    ball.tabIndex = 0;
    ball.role = 'slider';
    ball.ariaLabel = ball.dataset.label ?? '';
    ball.ariaValueMin = '-180';
    ball.ariaValueMax = '180';
    ball.addEventListener('pointerdown', hold);
    for (const place of ball.closest('.gadget')!.querySelectorAll<HTMLElement>('[data-place]')) {
      for (const event of ['pointerenter', 'focus']) place.addEventListener(event, () => visit(place));
      for (const event of ['pointerleave', 'blur']) place.addEventListener(event, back);
    }
    // Batas siang dan malam bergeser seperempat derajat tiap menit.
    window.setInterval(() => ball.clientWidth > 0 && draw(), 60_000);
    ball.addEventListener('keydown', (event) => {
      const by = KEYS[event.key];
      if (!by) return;
      event.preventDefault();
      cancelAnimationFrame(coasting);
      view = { ...rotate(view, ...by), zoom: 1 };
      draw();
    });
  }

  // Ukurannya berubah dari 0 saat desktop tampil: baru saat itu bolanya disiapkan.
  new ResizeObserver(async () => {
    if (ball.clientWidth === 0 || document.body.dataset.stage !== 'desktop') return;
    draw();
    if (requested) return;
    requested = true;
    await new Promise((done) => setTimeout(done, SETTLE_MS));
    globe = await createGlobe(canvas);
    if (!globe) return;
    start();
    draw();
  }).observe(ball);
}
