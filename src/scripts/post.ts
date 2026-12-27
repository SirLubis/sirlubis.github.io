import { clip, POST_END, type PostLine } from '../lib/post';

// Layar teks komputer lama: 320 x 240 piksel yang dibesarkan browser, dengan huruf selebar 8 piksel.
const WIDTH = 320;
const HEIGHT = 240;
const CELL = 8;
const ROW = 16;
/** Tinggi potongan satu baris, termasuk ekor huruf seperti "g". */
const STRIP = 18;
const LEFT = 8;
const TOP = 6;
const LOGO = 52;
/** Kolom piksel tempat "OK", dan tempat titik-titiknya berhenti. */
const OK_AT = 294;
const DOTS_END = 288;
const COUNT_MS = 260;

const FONT = "15px Consolas, 'Lucida Console', 'DejaVu Sans Mono', monospace";
/** Huruf yang berdiri di kotak 8 piksel. Aksara lain ditulis utuh, supaya sambungannya benar. */
const FIXED = /^[\u0020-\u024f\u2010-\u2027]*$/;

/** Lebar untuk teksnya. Baris atas berbagi tempat dengan lambang, dan yang diperiksa dengan "OK". */
const space = ({ row, ok }: PostLine) => (row < 4 ? 244 : ok ? 256 : 304);

/** Semua teks di satu lembar, satu baris satu teks, tanpa gradasi di tepi hurufnya. */
function print(texts: readonly { text: string; color: string; limit?: number }[]) {
  const sheet = document.createElement('canvas');
  sheet.width = WIDTH;
  sheet.height = texts.length * STRIP;
  const ink = sheet.getContext('2d', { willReadFrequently: true });
  if (!ink) return null;

  ink.font = FONT;
  const width = (text: string) => (FIXED.test(text) ? [...text].length * CELL : ink.measureText(text).width);
  texts.forEach(({ text, color, limit = WIDTH }, i) => {
    const short = clip(text, limit, width);
    const baseline = i * STRIP + 13;
    ink.fillStyle = color;
    if (FIXED.test(short)) [...short].forEach((letter, j) => ink.fillText(letter, j * CELL, baseline));
    else ink.fillText(short, 0, baseline);
  });

  const image = ink.getImageData(0, 0, WIDTH, sheet.height);
  const { data } = image;
  // Browser yang melindungi privasi bisa mengembalikan piksel acak. Pojok ini seharusnya kosong.
  if (data[data.length - 1]) return null;
  const widths = texts.map(() => 0);
  for (let i = 3; i < data.length; i += 4) {
    const solid = data[i] > 105;
    data[i] = solid ? 255 : 0;
    if (!solid) continue;
    const pixel = (i - 3) / 4;
    const line = Math.floor(pixel / WIDTH / STRIP);
    widths[line] = Math.max(widths[line], (pixel % WIDTH) + 1);
  }
  ink.putImageData(image, 0, 0);
  return { sheet, widths };
}

/** Lambang website dengan warna yang dibatasi, seperti kartu grafis lama. */
function engrave(logo: HTMLImageElement): HTMLCanvasElement | null {
  const small = document.createElement('canvas');
  small.width = small.height = LOGO;
  const ink = small.getContext('2d', { willReadFrequently: true });
  if (!ink) return null;
  ink.drawImage(logo, 0, 0, LOGO, LOGO);
  const image = ink.getImageData(0, 0, LOGO, LOGO);
  image.data.forEach((value, i) => {
    if (i % 4 === 3) image.data[i] = value > 127 ? 255 : 0;
    else image.data[i] = Math.round(value / 51) * 51;
  });
  ink.putImageData(image, 0, 0);
  return small;
}

/** Layar teks saat komputer menyala. `null` kalau browser tidak mengizinkan kanvas. */
export function createPost(canvas: HTMLCanvasElement, lines: readonly PostLine[], logo: HTMLImageElement) {
  const screen = canvas.getContext('2d');
  const printed = print([
    ...lines.map((line) => ({ text: line.text, color: line.color ?? '#c9d2d6', limit: space(line) })),
    { text: 'OK', color: '#8df06a' },
    { text: '.'.repeat(WIDTH / CELL), color: '#66747a' },
    { text: '0123456789', color: '#fff' },
  ]);
  if (!screen || !printed) return null;

  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const { sheet, widths } = printed;
  const [ok, dots, digits] = [lines.length, lines.length + 1, lines.length + 2];
  let emblem: HTMLCanvasElement | null = null;

  /** Menempel satu baris lembar, atau sebagian lebarnya, di `x`, `y`. */
  const stamp = (line: number, x: number, y: number, from = 0, width = WIDTH) =>
    screen.drawImage(sheet, from, line * STRIP, width, STRIP, x, y, width, STRIP);

  return {
    /** Keadaan layar `ms` milidetik setelah Power ditekan. `kilobytes` 0: barisnya tidak tampil. */
    draw(ms: number, kilobytes: number): void {
      screen.clearRect(0, 0, WIDTH, HEIGHT);
      if (ms < lines[0].at || ms >= POST_END) return;

      if (logo.naturalWidth) emblem ??= engrave(logo);
      if (emblem) screen.drawImage(emblem, WIDTH - LEFT - LOGO, TOP);

      let cursor: { x: number; y: number } | undefined;
      for (const [i, line] of lines.entries()) {
        if (ms < line.at || (line.counts && !kilobytes)) continue;
        const y = TOP + line.row * ROW;
        cursor = undefined;
        if (line.counts) {
          const share = Math.min(1, (ms - line.at) / COUNT_MS);
          const value = String(Math.round(kilobytes * share)).padStart(6, '0');
          [...value].forEach((digit, j) => stamp(digits, LEFT + j * CELL, y, Number(digit) * CELL, CELL));
          stamp(i, LEFT + 7 * CELL, y);
          if (share === 1) stamp(ok, LEFT + 10 * CELL, y);
          continue;
        }

        stamp(i, LEFT, y);
        if (line.ok) {
          // Dimulai di kotak huruf berikutnya, supaya titik-titik antarbaris sejajar.
          const from = Math.ceil(widths[i] / CELL + 1) * CELL;
          if (LEFT + from < DOTS_END) stamp(dots, LEFT + from, y, from, DOTS_END - LEFT - from);
          if (ms >= line.at + 70) stamp(ok, OK_AT, y);
        } else {
          cursor = { x: LEFT + widths[i] + 4, y: y + 12 };
        }
      }
      if (cursor && ms % 360 < 200) {
        screen.fillStyle = '#c9d2d6';
        screen.fillRect(cursor.x, cursor.y, CELL, 2);
      }
    },
  };
}
