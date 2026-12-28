import { moonAge, moonLit, nextAge, phaseOn } from '../lib/moon';

const SIZE = 200;
const DAY = 86_400_000;
const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Bayangan di muka Bulan, dengan batas terang yang lembut. Utara di atas. */
export function shade(canvas: HTMLCanvasElement, age: number): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const image = context.createImageData(SIZE, SIZE);
  const [sunX, sunZ] = [Math.sin(age * 2 * Math.PI), -Math.cos(age * 2 * Math.PI)];
  for (let py = 0; py < SIZE; py++) {
    for (let px = 0; px < SIZE; px++) {
      const [x, y] = [((px + 0.5) / SIZE) * 2 - 1, ((py + 0.5) / SIZE) * 2 - 1];
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const i = (py * SIZE + px) * 4;
      image.data[i] = 5;
      image.data[i + 1] = 14;
      image.data[i + 2] = 34;
      // Sisi gelapnya masih samar terlihat, disinari pantulan Bumi.
      image.data[i + 3] = 236 * (1 - smooth(-0.06, 0.22, x * sunX + z * sunZ));
    }
  }
  context.putImageData(image, 0, 0);
}

/** Gadget Bulan: wajahnya hari ini, atau pada tanggal lain sampai sebulan ke depan. Dihitung di sini, tanpa jaringan. */
export function setupMoon(gadget: HTMLElement): void {
  const find = <T extends Element>(selector: string) => gadget.querySelector<T>(selector)!;
  const [canvas, slider] = [find<HTMLCanvasElement>('canvas'), find<HTMLInputElement>('input')];
  const [day, phase, lit, full] = ['day', 'phase', 'lit', 'full'].map((name) => find(`[data-moon-${name}]`));
  const words = JSON.parse(gadget.dataset.words!) as { phases: string[]; lit: string; full: string };
  const { lang } = document.documentElement;
  const long = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' });
  const short = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long' });
  const percent = new Intl.NumberFormat(lang, { style: 'percent' });

  function show(): void {
    const date = new Date(Date.now() + Number(slider.value) * DAY);
    const age = moonAge(date);
    const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    shade(canvas, age);
    day!.textContent = long.format(date);
    phase!.textContent = words.phases[phaseOn(date)]!;
    lit!.textContent = words.lit.replace('{share}', percent.format(moonLit(age)));
    full!.textContent = words.full.replace('{date}', short.format(nextAge(midnight, 0.5)));
    slider.style.setProperty('--level', String(Number(slider.value) / Number(slider.max)));
    slider.setAttribute('aria-valuetext', `${day!.textContent}, ${phase!.textContent}`);
  }

  slider.addEventListener('input', show);
  // Baru digambar saat pertama terlihat, dan disegarkan setiap kali tampil lagi: harinya mungkin sudah berganti.
  new IntersectionObserver(([entry]) => entry!.isIntersecting && show()).observe(gadget);
}
