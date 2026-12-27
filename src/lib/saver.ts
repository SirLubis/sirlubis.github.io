/** Screensaver di monitor meja, berurutan. Setelah yang terakhir, monitornya kembali ke tulisannya. */
export const SAVERS = ['stars', 'pipes', 'name'] as const;
export type Saver = (typeof SAVERS)[number];

export function following(now: Saver | null): Saver | null {
  return SAVERS[now ? SAVERS.indexOf(now) + 1 : 0] ?? null;
}

type Cell = [x: number, y: number, z: number];

/** Ruang tempat pipanya tumbuh, dalam jumlah kotak. */
export const SPACE: Cell = [11, 8, 6];
/** Pipa yang tumbuh bersamaan. */
export const PIPES = 4;
/** Potongan lurus yang bisa digambar sekaligus. Sama dengan di src/scripts/saver.ts. */
export const MOST = 84;
/** Kotak yang dilewati satu pipa tiap detik. */
const PACE = 8;
const WAYS: readonly Cell[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** Potongan lurus sebuah pipa. Ujungnya bisa di antara dua kotak selagi tumbuh. */
export interface Run {
  from: Cell;
  to: Cell;
  pipe: number;
}

/** Pipa-pipa yang tumbuh di ruang kosong: berbelok sesekali, dan tidak pernah menembus pipa lain. */
export function createPipes(random: () => number = Math.random) {
  const taken = new Set<string>();
  const runs: Run[] = [];
  const heads: { at: Cell; way: Cell; run: Run; part: number }[] = [];
  const free = (cell: Cell) => cell.every((v, i) => v >= 0 && v < SPACE[i]) && !taken.has(cell.join());
  const ahead = ([x, y, z]: Cell, way: Cell): Cell => [x + way[0], y + way[1], z + way[2]];

  function start(pipe: number, from: Cell, way: Cell): void {
    const run: Run = { from, to: [...from], pipe };
    runs.push(run);
    heads[pipe] = { at: from, way, run, part: 0 };
  }

  /** Arah berikutnya dari kotak itu. Lebih sering lurus, dan `null` kalau buntu. */
  function turn(at: Cell, way?: Cell): Cell | null {
    const open = WAYS.filter((one) => free(ahead(at, one)));
    if (way && open.includes(way) && random() < 0.8) return way;
    return open[Math.floor(random() * open.length)] ?? null;
  }

  /** Mulai lagi dari tempat kosong yang lain. */
  function sprout(pipe: number): boolean {
    for (let tries = 0; tries < 60; tries++) {
      const at = SPACE.map((size) => Math.floor(random() * size)) as Cell;
      const way = free(at) && turn(at);
      if (!way) continue;
      taken.add(at.join());
      taken.add(ahead(at, way).join());
      start(pipe, at, way);
      return true;
    }
    return false;
  }

  let full = false;
  for (let pipe = 0; pipe < PIPES; pipe++) sprout(pipe);

  return {
    runs,
    /** Tidak ada lagi yang bisa tumbuh. */
    get full() {
      return full;
    },
    grow(seconds: number): void {
      for (let pipe = 0; pipe < PIPES && !full; pipe++) {
        const head = heads[pipe];
        head.part += seconds * PACE;
        while (head.part >= 1) {
          head.part -= 1;
          head.at = ahead(head.at, head.way);
          const next = turn(head.at, head.way);
          if (next === head.way) {
            taken.add(ahead(head.at, next).join());
            continue;
          }
          head.run.to = head.at;
          if (runs.length >= MOST) {
            full = true;
            break;
          }
          if (next) {
            taken.add(ahead(head.at, next).join());
            const { part } = head;
            start(pipe, head.at, next);
            heads[pipe].part = part;
          } else if (!sprout(pipe)) {
            full = true;
            break;
          }
          break;
        }
        const { at, way, run, part } = heads[pipe];
        if (!full) run.to = at.map((v, i) => v + way[i] * Math.min(1, part)) as Cell;
      }
    },
  };
}

/**
 * Jarak tiap titik ke tepi hurufnya, dalam piksel: negatif di dalam, positif di luar. `ink`: 0 sampai 255.
 * Dihitung dari dua arah, lalu dihaluskan dengan tebal tintanya di tepi.
 */
export function distances(ink: ArrayLike<number>, width: number, height: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(width * height);
  const [inside, outside] = [true, false].map((within) => {
    const field = new Float64Array(width * height);
    for (let i = 0; i < field.length; i++) {
      const cover = ink[i] / 255;
      const share = within ? cover : 1 - cover;
      // Titik di tepi tahu sendiri seberapa jauh garisnya.
      field[i] = share >= 1 ? 1e12 : share <= 0 ? 0 : Math.max(0, share - 0.5) ** 2;
    }
    for (let x = 0; x < width; x++) sweep(field, x, width, height);
    for (let y = 0; y < height; y++) sweep(field, y * width, 1, width);
    return field;
  });
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(outside[i]) - Math.sqrt(inside[i]);
  return out;
}

/** Jarak kuadrat terdekat di sepanjang satu garis: selubung bawah dari parabola tiap titiknya. */
function sweep(field: Float64Array, start: number, step: number, count: number): void {
  const heights = Float64Array.from({ length: count }, (_, i) => field[start + i * step]);
  const spots = new Int32Array(count);
  const edges = new Float64Array(count + 1);
  let last = 0;
  edges[0] = -Infinity;
  edges[1] = Infinity;
  for (let i = 1; i < count; i++) {
    let cross: number;
    do {
      const spot = spots[last];
      cross = (heights[i] + i * i - heights[spot] - spot * spot) / (2 * (i - spot));
    } while (cross <= edges[last] && --last >= 0);
    spots[++last] = i;
    edges[last] = cross;
    edges[last + 1] = Infinity;
  }
  for (let i = 0, k = 0; i < count; i++) {
    while (edges[k + 1] < i) k++;
    field[start + i * step] = (i - spots[k]) ** 2 + heights[spots[k]];
  }
}

/** Semua cara membagi kata-katanya menjadi baris. */
function breaks([first, ...rest]: string[]): string[][] {
  if (!rest.length) return [[first]];
  return breaks(rest).flatMap(([line, ...lines]) => [[first, line, ...lines], [`${first} ${line}`, ...lines]]);
}

/** Nama dibagi menjadi baris-baris yang hurufnya paling besar di bidang yang lebarnya `ratio` kali tingginya. */
export function stacked(name: string, ratio: number): string[] {
  const words = name.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  // Lebar huruf rata-rata sekitar 0,55 tingginya.
  const size = (lines: string[]) => Math.min(ratio / (Math.max(...lines.map((line) => line.length)) * 0.55), 1 / lines.length);
  return breaks(words).reduce((best, lines) => (size(lines) > size(best) + 1e-9 ? lines : best));
}
