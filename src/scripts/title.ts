import type { Orbit } from '../lib/orbit';
import { brightSpots, FORMED, GATHER, gathering, onGlobe, places, project } from '../lib/title';

/** Letak peta satelitnya: bujur dan lintang kiri atas, lalu lebar dan tingginya. Sama dengan `MAP` di orbit.ts. */
const [WEST, NORTH, WIDE, HIGH] = [92, 10, 42, 25];
/** Lampu kotanya ada di sepertiga terbawah petanya. */
const LAYERS = 3;
/** Setelah judulnya terbentuk, titik-titiknya memudar selama ini. */
const FADE_MS = 260;

/** Cahaya kecil yang memudar ke tepinya, digambar sekali lalu dipakai semua titik. */
function glow(color: string): HTMLCanvasElement {
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const pen = dot.getContext('2d')!;
  const light = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  light.addColorStop(0, '#fff');
  light.addColorStop(0.16, `rgb(${color} / 0.9)`);
  light.addColorStop(0.45, `rgb(${color} / 0.22)`);
  light.addColorStop(1, `rgb(${color} / 0)`);
  pen.fillStyle = light;
  pen.fillRect(0, 0, 32, 32);
  return dot;
}

/** Lampu-lampu kota di bawah kameranya naik dan menjadi `name`, di atas penerbangan `orbit.ts`. */
export function createTitle(screen: HTMLElement, name: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.className = 'title-lights';
  const pen = canvas.getContext('2d')!;
  let cities: [number, number, number][] = [];
  let dots: { city: [number, number, number]; to: [number, number]; seed: number; size: number }[] | undefined;
  let [warm, cool]: HTMLCanvasElement[] = [];

  /** Tempat lampu-lampu kota yang paling terang di petanya. */
  function read(map: HTMLImageElement): void {
    const [width, height] = [210, 125];
    const page = document.createElement('canvas');
    [page.width, page.height] = [width, height];
    const ink = page.getContext('2d', { willReadFrequently: true })!;
    const part = map.naturalHeight / LAYERS;
    ink.drawImage(map, 0, part * 2, map.naturalWidth, part, 0, 0, width, height);
    const light = ink.getImageData(0, 0, width, height).data.filter((_, i) => i % 4 === 0);
    cities = brightSpots(light, width, 1400).map(([x, y]) => onGlobe([WEST + (x / width) * WIDE, NORTH - (y / height) * HIGH]));
    [warm, cool] = [glow('255 176 88'), glow('150 226 255')];
  }

  /** Hurufnya digambar dulu di tempat judulnya, lalu tintanya dibagi kepada titik-titiknya. */
  function plan(orbit: Orbit): void {
    const box = name.getBoundingClientRect();
    const style = getComputedStyle(name);
    const page = document.createElement('canvas');
    [page.width, page.height] = [Math.ceil(box.width), Math.ceil(box.height)];
    const ink = page.getContext('2d', { willReadFrequently: true })!;
    ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ink.textAlign = 'center';
    ink.textBaseline = 'alphabetic';
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ink.measureText(name.textContent!);
    ink.fillText(name.textContent!, box.width / 2, (box.height + up - down) / 2);
    const alpha = ink.getImageData(0, 0, page.width, page.height).data.filter((_, i) => i % 4 === 3);

    // Kota yang terlihat di layar, dari kiri ke kanan, supaya titik-titiknya tidak saling menyilang jauh.
    const view = { width: innerWidth, height: innerHeight };
    const seen = cities
      .map((city) => ({ city, at: project(city, orbit, view) }))
      .filter((spot) => spot.at && spot.at[0] > -40 && spot.at[0] < innerWidth + 40 && spot.at[1] < innerHeight + 30)
      .sort((a, b) => a.at![0] - b.at![0]);
    const spots = places(alpha, page.width, seen.length ? Math.min(900, Math.max(420, Math.round(box.width * 1.3))) : 0);
    dots = spots.map(([x, y], i) => ({
      city: seen[Math.floor((i / spots.length) * seen.length)].city,
      to: [box.left + x, box.top + y],
      seed: Math.random(),
      size: 0.6 + Math.random() ** 2 * 0.9,
    }));

    const scale = Math.min(devicePixelRatio, 1.5);
    [canvas.width, canvas.height] = [Math.round(innerWidth * scale), Math.round(innerHeight * scale)];
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    screen.append(canvas);
  }

  function rest(): void {
    canvas.remove();
    dots = undefined;
  }

  return {
    read,
    rest,

    /** `ms` sejak tombol Power ditekan. */
    draw(ms: number, orbit: Orbit): void {
      if (!cities.length || ms < GATHER || ms > FORMED + FADE_MS) {
        if (dots) rest();
        return;
      }
      if (!dots) plan(orbit);
      const view = { width: innerWidth, height: innerHeight };
      const left = Math.min(1, Math.max(0, 1 - (ms - FORMED) / FADE_MS));
      pen.clearRect(0, 0, view.width, view.height);
      pen.globalCompositeOperation = 'lighter';
      const unit = Math.max(9, Math.min(17, innerHeight / 58));
      for (const { city, to, seed, size } of dots!) {
        const from = project(city, orbit, view);
        const { share, lift, glow: shine } = gathering(ms, seed);
        if (!from && share < 0.02) continue;
        const [x0, y0] = from ?? [to[0], view.height];
        // Naik dulu dari kotanya, baru membelok ke hurufnya.
        const x = x0 + (to[0] - x0) * share ** 1.35 + lift * (seed - 0.5) * 60;
        const y = y0 + (to[1] - y0) * share - lift * 26 * size;
        const wide = unit * size * (1 + lift * 0.7);
        pen.globalAlpha = shine * (1 - share) * left;
        pen.drawImage(warm, x - wide / 2, y - wide / 2, wide, wide);
        pen.globalAlpha = shine * share * left;
        pen.drawImage(cool, x - wide / 2, y - wide / 2, wide, wide);
      }
    },
  };
}
