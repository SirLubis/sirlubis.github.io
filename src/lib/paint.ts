/** Hitungan untuk aplikasi Lukis. */

export const TOOLS = ['gel', 'brush', 'marker', 'spray', 'rainbow', 'shape', 'stamp', 'fill', 'picker', 'eraser'] as const;
export const SHAPES = ['line', 'arrow', 'box', 'oval'] as const;
export const STAMPS = ['star', 'heart', 'flower', 'leaf', 'cloud', 'drop'] as const;
/** Berapa goresan sekaligus: satu, kiri dan kanan, keempat sudut, atau berputar seperti kaleidoskop. */
export const MIRRORS = [1, 2, 4, 12] as const;
export type Tool = (typeof TOOLS)[number];
export type Shape = (typeof SHAPES)[number];
export type Stamp = (typeof STAMPS)[number];
export type Mirror = (typeof MIRRORS)[number];

export interface Spot {
  x: number;
  y: number;
}

/** Tiruan sebuah titik untuk cerminnya, yang pertama titik itu sendiri. */
export function copies(many: Mirror, width: number, height: number): ((spot: Spot) => Spot)[] {
  const [cx, cy] = [width / 2, height / 2];
  const flips = many === 1 ? [[1, 1]] : many === 4 ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [[1, 1], [-1, 1]];
  const turns = many === 12 ? 6 : 1;
  return Array.from({ length: turns }, (_, i) => (i * 2 * Math.PI) / turns).flatMap((turn) =>
    flips.map(([fx, fy]) => ({ x, y }: Spot) => {
      const [dx, dy] = [(x - cx) * fx!, (y - cy) * fy!];
      if (!turn) return { x: cx + dx, y: cy + dy };
      return { x: cx + dx * Math.cos(turn) - dy * Math.sin(turn), y: cy + dx * Math.sin(turn) + dy * Math.cos(turn) };
    }),
  );
}

/** Garis-garis sebuah bentuk yang ditarik dari `from` ke `to`. */
export function outline(shape: Shape, from: Spot, to: Spot, thick: number): Spot[][] {
  if (shape === 'line') return [[from, to]];
  if (shape === 'box') return [[from, { x: to.x, y: from.y }, to, { x: from.x, y: to.y }, from]];
  if (shape === 'arrow') {
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const head = Math.min(long * 0.5, thick * 2.4);
    const way = Math.atan2(to.y - from.y, to.x - from.x);
    const barb = (turn: number) => ({ x: to.x - head * Math.cos(way + turn), y: to.y - head * Math.sin(way + turn) });
    return [[from, to], [barb(0.7), to, barb(-0.7)]];
  }
  const [cx, cy, rx, ry] = [(from.x + to.x) / 2, (from.y + to.y) / 2, (to.x - from.x) / 2, (to.y - from.y) / 2];
  return [Array.from({ length: 61 }, (_, i) => ({ x: cx + rx * Math.cos((i * Math.PI) / 30), y: cy + ry * Math.sin((i * Math.PI) / 30) }))];
}

const spoke = (turn: number, away: number) => `${(Math.sin(turn) * away).toFixed(3)} ${(-Math.cos(turn) * away).toFixed(3)}`;

/** Jalur SVG sebuah cap, berjari-jari 1 di sekitar titik 0, 0. */
export function stampPath(stamp: Stamp): string {
  switch (stamp) {
    case 'star':
      return `M${Array.from({ length: 10 }, (_, i) => spoke((i * Math.PI) / 5, i % 2 ? 0.46 : 1)).join('L')}z`;
    case 'heart':
      return 'M0 .92C-.4 .56-1 .2-1-.3-1-.68-.72-.9-.46-.9-.24-.9-.08-.78 0-.58.08-.78.24-.9.46-.9.72-.9 1-.68 1-.3 1 .2.4 .56 0 .92z';
    case 'flower':
      return Array.from({ length: 6 }, (_, i) => {
        const turn = (i * Math.PI) / 3;
        return `M0 0C${spoke(turn - 0.75, 0.75)} ${spoke(turn - 0.42, 1.08)} ${spoke(turn, 1)}C${spoke(turn + 0.42, 1.08)} ${spoke(turn + 0.75, 0.75)} 0 0z`;
      }).join('');
    case 'leaf':
      return 'M-.86 .9C-.98 .1-.5-.86.94-.94.96 .4.1 .96-.62 .66L-.78 .96z';
    case 'cloud':
      return 'M-.56 .56A.4 .4 0 0 1-.62-.22A.56 .56 0 0 1 .42-.36A.46 .46 0 1 1 .54 .56z';
    case 'drop':
      return 'M0-1C.16-.56.68-.1.68 .34.68 .72.38 1 0 1S-.68 .72-.68 .34C-.68-.1-.16-.56 0-1z';
  }
}

/** Warna pelangi di jarak `along` dari awal goresannya, sekali putar tiap `round`. */
export function rainbow(along: number, round: number): string {
  return `hsl(${Math.round(((along / round) * 360) % 360)} 92% 54%)`;
}

type Pixels = Pick<ImageData, 'data' | 'width' | 'height'>;
type Colour = readonly [r: number, g: number, b: number, a: number];

/** Sebeda apa warnanya masih dianggap daerah yang sama, supaya tepi garis yang halus ikut terisi. */
const NEAR = 48;

/** Ember: mewarnai daerah yang warnanya sama dengan titik `x`, `y`. `false` kalau tidak ada yang berubah. */
export function fill({ data, width, height }: Pixels, x: number, y: number, colour: Colour): boolean {
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const start = (y * width + x) * 4;
  const from = [...data.subarray(start, start + 4)];
  if (from.every((value, i) => value === colour[i])) return false;

  const done = new Uint8Array(width * height);
  const same = (at: number) =>
    done[at] === 0 && [0, 1, 2, 3].every((i) => Math.abs(data[at * 4 + i]! - from[i]!) <= NEAR);
  // Sebaris demi sebaris: jauh lebih cepat daripada titik demi titik.
  const rows = [y * width + x];
  while (rows.length) {
    let at = rows.pop()!;
    if (!same(at)) continue;
    const left = at - (at % width);
    while (at > left && same(at - 1)) at -= 1;
    let [above, below] = [false, false];
    for (; at < left + width && same(at); at++) {
      done[at] = 1;
      data.set(colour, at * 4);
      const [up, down] = [at >= width && same(at - width), at + width < done.length && same(at + width)];
      if (up && !above) rows.push(at - width);
      if (down && !below) rows.push(at + width);
      [above, below] = [up, down];
    }
  }
  return true;
}

/** Langkah yang bisa diurungkan, paling banyak `most`. Yang pertama didorong adalah keadaan awalnya. */
export function history<T>(most: number) {
  let steps: T[] = [];
  let at = -1;
  return {
    push(step: T): void {
      steps = [...steps.slice(0, at + 1), step].slice(-most);
      at = steps.length - 1;
    },
    undo: (): T | undefined => (at > 0 ? steps[(at -= 1)] : undefined),
    redo: (): T | undefined => (at < steps.length - 1 ? steps[(at += 1)] : undefined),
    get canUndo(): boolean {
      return at > 0;
    },
    get canRedo(): boolean {
      return at < steps.length - 1;
    },
  };
}
