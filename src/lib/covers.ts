/**
 * Sampul tiap lagu di Pemutar Musik, bergaya Frutiger Metro: bentuk datar berwarna cerah. Warnanya dipakai juga oleh panggungnya
 * (scripts/metro.ts), dan gambarnya tercetak di label piringan yang berputar. Bidangnya 48 x 48.
 */
export interface Cover {
  /** Warna kertas panggungnya, dari terang ke berwarna. */
  paper: readonly [string, string];
  hues: readonly [string, string, string, string];
  /** Warna tulisan di atas kertasnya. */
  ink: string;
  /** Jalur SVG dan warnanya: 0 sampai 3 dari `hues`, `w` putih, `k` warna tulisan. Digambar di atas `hues[0]`. */
  shapes: readonly (readonly [d: string, paint: Paint])[];
}
export type Paint = 0 | 1 | 2 | 3 | 'w' | 'k';

const n = (value: number) => String(Math.round(value * 100) / 100);
const dots = (points: readonly (readonly [number, number])[]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}z`;
const circle = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0z`;
/** Cincin: lingkaran luar dan dalamnya berlawanan arah, jadi tengahnya bolong. */
const ring = (x: number, y: number, r: number, thick: number) =>
  `${circle(x, y, r)}M${n(x - r + thick)} ${n(y)}a${n(r - thick)} ${n(r - thick)} 0 1 1 ${n((r - thick) * 2)} 0a${n(r - thick)} ${n(r - thick)} 0 1 1 ${n((thick - r) * 2)} 0z`;
const star = (x: number, y: number, r: number, inner: number, tips: number, turn = 0) =>
  dots(
    Array.from({ length: tips * 2 }, (_, i) => {
      const [a, far] = [turn + (i * Math.PI) / tips - Math.PI / 2, i % 2 ? inner : r];
      return [x + far * Math.cos(a), y + far * Math.sin(a)] as const;
    }),
  );
/** Sinar yang menyebar sampai ke luar bidangnya. */
// Sinarnya mulai sedikit dari pusatnya: belasan segitiga yang bertemu di satu titik bisa membuat kartu grafis browser mogok.
const rays = (x: number, y: number, many: number, turn = 0) =>
  Array.from({ length: many }, (_, i) => {
    const a = turn + (i * 2 * Math.PI) / many;
    const wide = Math.PI / many / 2;
    const at = (far: number, angle: number): [number, number] => [x + far * Math.cos(angle), y + far * Math.sin(angle)];
    return dots([at(1, a - wide), at(60, a - wide), at(60, a + wide), at(1, a + wide)]);
  }).join('');
/** Kelopak dari (x, y) ke arah `turn`. */
const petal = (x: number, y: number, long: number, wide: number, turn: number) => {
  const at = (along: number, aside: number) => `${n(x + along * Math.cos(turn) - aside * Math.sin(turn))} ${n(y + along * Math.sin(turn) + aside * Math.cos(turn))}`;
  return `M${at(0, 0)}C${at(long * 0.3, wide)} ${at(long * 0.75, wide)} ${at(long, 0)}C${at(long * 0.75, -wide)} ${at(long * 0.3, -wide)} ${at(0, 0)}z`;
};
const flower = (x: number, y: number, many: number, long: number, wide: number, turn = 0) =>
  Array.from({ length: many }, (_, i) => petal(x, y, long, wide, turn + (i * 2 * Math.PI) / many)).join('');
/** Panah tebal ke kanan atas. */
const arrow = (x: number, y: number, s: number) =>
  dots(([[0, 0], [-0.86, 0], [-0.5, 0.36], [-1.5, 1.36], [-1.14, 1.72], [-0.14, 0.72], [0.22, 1.08], [0.22, -0.22], [0, -0.22]] as const).slice(0, 8).map(([a, b]) => [x + a * s, y + b * s] as const));
const tower = (x: number, wide: number, tall: number, slope = 0) => dots([[x, 48], [x, 48 - tall], [x + wide, 48 - tall - slope], [x + wide, 48]]);
const wave = (y: number, tall: number, shift: number) =>
  `M-6 ${n(y)}${Array.from({ length: 4 }, (_, i) => `q${n(4 + shift)} ${n(-tall)} 8 0t8 0`).join('')}V54H-6z`;
/** Not seperdelapan: kepala, tangkai, dan benderanya. */
const note = (x: number, y: number, s: number) =>
  `M${n(x)} ${n(y)}c${n(-1.2 * s)} ${n(-0.5 * s)} ${n(-3 * s)} ${n(0.2 * s)} ${n(-3.2 * s)} ${n(1.7 * s)}c${n(-0.2 * s)} ${n(1.5 * s)} ${n(1.3 * s)} ${n(2.2 * s)} ${n(2.7 * s)} ${n(1.6 * s)}c${n(1 * s)} ${n(-0.4 * s)} ${n(1.6 * s)} ${n(-1.2 * s)} ${n(1.6 * s)} ${n(-2.4 * s)}v${n(-6.6 * s)}c${n(1.6 * s)} ${n(0.6 * s)} ${n(2.4 * s)} ${n(1.8 * s)} ${n(1.7 * s)} ${n(3.8 * s)}c${n(1.9 * s)} ${n(-2.8 * s)} ${n(0.7 * s)} ${n(-5 * s)} ${n(-1.7 * s)} ${n(-7 * s)}h${n(-1.1 * s)}z`;

export const COVERS: Readonly<Record<string, Cover>> = {
  // Pintu lift yang terbuka, dengan panah naiknya.
  elevator: {
    paper: ['#ffffff', '#c9f0ff'], hues: ['#12a9e2', '#ffc21a', '#7ac70c', '#ff5fa8'], ink: '#05456b',
    shapes: [[rays(24, 48, 12), 'w'], ['M8 10h32v38H8z', 'k'], ['M10.500 12.500h9V48h-9zM28.500 12.500h9V48h-9z', 1], ['M19.500 12.500h9V48h-9z', 'w'], [dots([[24, 18], [29.500, 25], [18.500, 25]]) + dots([[24, 27], [29.500, 34], [18.500, 34]]) + dots([[24, 36], [29.500, 43], [18.500, 43]]), 3], [circle(18, 5.5, 2) + circle(24, 5.5, 2) + circle(30, 5.5, 2), 2]],
  },
  // Ubur-ubur yang naik ke cahaya.
  underwater: {
    paper: ['#ffffff', '#a6f0ee'], hues: ['#007f9e', '#3fe0d0', '#ff7ab8', '#ffe45c'], ink: '#023f52',
    shapes: [[rays(24, -8, 11, 0.1), 1], [[13, 19, 25, 31].map((x, i) => `M${x} 23q${i % 2 ? 6 : -6} 6 0 12t0 12h3.500q${i % 2 ? -5 : 5}-6 0-12t0-12z`).join(''), 'w'], ['M8 24C8 12 15 6 24 6s16 6 16 18c-3 3-5 3-8 0-3 3-5 3-8 0-3 3-5 3-8 0-3 3-5 3-8 0z', 2], ['M13 19c1-5 4-8 8-9-3 3-4 6-4.500 9z', 'w'], [ring(41, 34, 3.400, 1.200) + ring(6, 38, 2.600, 1), 3]],
  },
  // Dua kaus kaki, dua-duanya kiri.
  socks: {
    paper: ['#ffffff', '#ffe0ec'], hues: ['#ff5c93', '#22b8e6', '#ffd21a', '#7ac70c'], ink: '#6b0f36',
    shapes: [[rays(24, 24, 12), 'w'], ['M9 6h11v20c0 5 1 6 4 9 3 4-3 8-8 5-5-3-7-7-7-13z', 1], ['M9 6h11v4.500H9zM9 15h11v3.500H9z', 'w'], ['M9 23h11v3.500H9z', 2], ['M28 6h11v20c0 5 1 6 4 9 3 4-3 8-8 5-5-3-7-7-7-13z', 3], ['M28 6h11v4.500H28zM28 15h11v3.500H28z', 'w'], ['M28 23h11v3.500H28z', 2]],
  },
  // Botol mustar di rak toko.
  mustard: {
    paper: ['#ffffff', '#fff0b8'], hues: ['#ffb400', '#e8322b', '#2aa84a', '#1b8fd6'], ink: '#5c3600',
    shapes: [[rays(24, 20, 16), 'w'], ['M0 41h48v7H0z', 'k'], ['M22.500 4h3l1.500 7h-6z', 1], ['M17 11h14v3.500H17z', 'k'], ['M17 14.500h14c3 4 4 7 4 12V41H13V26.500c0-5 1-8 4-12z', 0], ['M13 24h22v11H13z', 'w'], [star(24, 29.500, 4.500, 2, 5), 1], ['M2 27h8v14H2zM38 27h8v14h-8z', 2], ['M2 31h8v5H2zM38 31h8v5h-8z', 'w']],
  },
  // Bunyi yang terlihat sebagai warna.
  synesthesia: {
    paper: ['#ffffff', '#e6dcff'], hues: ['#6a35d9', '#ff3f9a', '#19c8e8', '#c4f01e'], ink: '#2c0f66',
    shapes: [[circle(17, 18, 13), 1], [circle(31, 18, 13), 2], [circle(24, 31, 13), 3], [circle(24, 23, 6.500), 'w'], [note(25.500, 24, 1.500), 'k'], [circle(5, 41, 2.500) + circle(43, 41, 3.500) + circle(43, 4, 2), 'w']],
  },
  // Kepingan salju bersayap.
  snowfield: {
    paper: ['#ffffff', '#d5e8ff'], hues: ['#2f6fd6', '#8fd0ff', '#ff9d3c', '#0a3f86'], ink: '#0a2f66',
    shapes: [[wave(38, 6, 0.8), 'w'], [flower(24, 21, 6, 19, 2.200, Math.PI / 6), 'w'], [Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 6 + (i * Math.PI) / 3; return petal(24 + 9 * Math.cos(a), 21 + 9 * Math.sin(a), 7, 1.500, a + 0.8) + petal(24 + 9 * Math.cos(a), 21 + 9 * Math.sin(a), 7, 1.500, a - 0.8); }).join(''), 1], [circle(24, 21, 4), 2], [wave(43, 5, -0.6), 3]],
  },
  // Lumba-lumba yang menyelam di antara gelembung.
  deepdive: {
    paper: ['#ffffff', '#a9e4ff'], hues: ['#0867bd', '#25bfe6', '#0a3f86', '#c9f02a'], ink: '#04305e',
    shapes: [[wave(16, 7, 0), 1], [`M-6 -6h60v14${Array.from({ length: 4 }, () => 'q-4 6-8 0t-8 0').join('')}z`, 3], [wave(43, 6, 1), 2], ['M9 17c10-3 20 1 25 10 2 4 2.500 7 5.500 11-3-1.500-6-2-8-5C22 34 12 29 9 17z', 'w'], ['M9 17c-4-1-6-4-6-8 3 1 5 2 6.500 4 2-2 5-2.500 8-1-1.500 3-4.500 5-8.500 5zM24 19.500c3-3 6-4 10-3.500-2 2-3 4.500-3 8z', 'w'], [ring(39, 23, 4, 1.4) + ring(43, 14, 2.8, 1.1) + ring(13, 36, 3.2, 1.2), 3]],
  },
  // Kristal yang tumbuh di pantai.
  crystal: {
    paper: ['#ffffff', '#d6f7ee'], hues: ['#1cc4b4', '#ffe08a', '#7f6bf0', '#ff7fb0'], ink: '#064a52',
    shapes: [[rays(24, 34, 14, 0.2), 'w'], [dots([[24, 4], [31, 13], [29, 38], [19, 38], [17, 13]]), 2], [dots([[24, 4], [31, 13], [24, 16]]) + dots([[24, 16], [29, 38], [24, 38]]), 'w'], [dots([[10, 17], [16, 23], [18, 39], [11, 39], [6, 24]]), 3], [dots([[39, 14], [43, 22], [37, 39], [30, 39], [33, 21]]), 1], [dots([[39, 14], [43, 22], [37, 39], [37, 22]]), 'k'], [wave(39, 5, 0), 'k'], [wave(44, 4, 1), 'w']],
  },
  // Kepik di atas bunga.
  insect: {
    paper: ['#ffffff', '#e2f7a8'], hues: ['#86cc12', '#ffd21a', '#ff4b2b', '#0f9ad6'], ink: '#2c4a02',
    shapes: [[flower(24, 25, 10, 27, 7), 'w'], [flower(24, 25, 10, 21, 4.5, Math.PI / 10), 1], [circle(24, 14.500, 6), 'k'], [circle(24, 27, 13), 2], ['M23.200 14h1.600v26h-1.600z', 'k'], [circle(17.500, 22, 2.600) + circle(30.500, 22, 2.600) + circle(17, 31, 2.300) + circle(31, 31, 2.300), 'k'], [circle(21.500, 12.500, 1.300) + circle(26.500, 12.500, 1.300), 'w']],
  },
  // Empat keping yang saling mengunci.
  cozy: {
    paper: ['#ffffff', '#ffe2cc'], hues: ['#ff8a1f', '#1fb3e8', '#ffd21a', '#e8337a'], ink: '#6b2a00',
    shapes: [['M0 0h24v48H0z', 0], ['M24 0h24v24H24z', 1], ['M0 24h24v24H0z', 2], ['M24 24h24v24H24z', 3], [circle(26.500, 12, 4.500), 0], [circle(36, 26.500, 4.500), 1], [circle(21.500, 36, 4.500), 3], [circle(12, 21.500, 4.500), 2], [note(23.500, 30, 1.900), 'w']],
  },
  voyage: {
    paper: ['#ffffff', '#9fe3fb'], hues: ['#0a7fd0', '#8fd516', '#ff9d0a', '#f0307c'], ink: '#063a6b',
    shapes: [[rays(24, 26, 12), 'k'], [circle(24, 25, 12), 2], [`M12.6 21.4a12 12 0 0 1 22.8 0z`, 'w'], ['M3 34c6 4 34-7 42-19-1 8-10 16-20 20S5 40 3 34zm5-1c5 1 24-5 32-13-5 7-13 11-19 13.500S10 36 8 33z', 1], [star(9, 10, 4, 1.2, 4), 'w'], [star(40, 40, 3, 0.9, 4), 'w']],
  },
  popcity: {
    paper: ['#ffffff', '#ffd9ec'], hues: ['#f2408d', '#19b5ea', '#ffc414', '#7ac70c'], ink: '#6a0f45',
    shapes: [[circle(33, 16, 9), 2], [tower(2, 9, 20) + tower(20, 8, 26, 5) + tower(38, 9, 17), 'w'], [tower(10, 10, 32) + tower(29, 9, 23, -4), 1], [[14, 21, 28, 35].map((y) => `M13 ${y}h4v3h-4z`).join('') + [31, 37].map((y) => `M32 ${y}h3v3h-3z`).join(''), 'w'], [arrow(43, 6, 8), 'k']],
  },
  shining: {
    paper: ['#ffffff', '#ffeeb0'], hues: ['#ff9a00', '#ffd21a', '#ff5a36', '#12a5c9'], ink: '#6b2c00',
    shapes: [[rays(24, 24, 14), 1], [circle(24, 24, 11), 'w'], [circle(24, 24, 8.5), 2], [star(24, 24, 7, 3, 5), 'w']],
  },
  alive: {
    paper: ['#ffffff', '#d3f7a4'], hues: ['#58b80a', '#c6ec1c', '#00a7d8', '#ff7a14'], ink: '#1d4a02',
    shapes: [[circle(24, 58, 34), 1], [arrow(24, 20, 11), 'k'], [arrow(33, 13, 11), 'w'], [arrow(43, 5, 11), 3], [circle(11, 11, 4), 2]],
  },
  trance: {
    paper: ['#ffffff', '#d8d0ff'], hues: ['#5a35d6', '#ff3d9a', '#22c8f0', '#c9f02a'], ink: '#2a1478',
    shapes: [[ring(24, 24, 32, 5), 'k'], [ring(24, 24, 24, 4.5), 1], [ring(24, 24, 16.5, 4), 2], [ring(24, 24, 9.5, 3.5), 3], [circle(24, 24, 3.4), 'w']],
  },
  utopian: {
    paper: ['#ffffff', '#bdf3dc'], hues: ['#00a98f', '#a6e22e', '#1c8fe0', '#ffd21a'], ink: '#03453b',
    shapes: [[circle(24, 24, 18), 2], [flower(24, 24, 8, 17, 5), 'w'], [flower(24, 24, 8, 12, 3.4, Math.PI / 8), 1], [circle(24, 24, 4.6), 3]],
  },
  coexistenz: {
    paper: ['#ffffff', '#ffd8c2'], hues: ['#ff6a2b', '#1aa7e0', '#ffd21a', '#d8246e'], ink: '#6e1e00',
    shapes: [[circle(17, 24, 13), 1], [circle(31, 24, 13), 2], ['M24 13.040a13 13 0 0 1 0 21.920a13 13 0 0 1 0-21.920z', 'w']],
  },
  ocean: {
    paper: ['#ffffff', '#a8ecf5'], hues: ['#1bb9d8', '#0a67b4', '#e8f7a0', '#ff8a3c'], ink: '#043f63',
    shapes: [[circle(33, 15, 8), 3], [wave(25, 9, 0), 'w'], [wave(31, 9, 1.4), 1], [wave(39, 9, -0.6), 'k']],
  },
  brazil: {
    paper: ['#ffffff', '#fff0a0'], hues: ['#ffc90a', '#1d9e3a', '#0d74c8', '#ff6a14'], ink: '#114d1c',
    shapes: [[circle(24, 24, 13), 3], [[-2.7, -2.1, -1.5, -0.95, -0.4].map((a) => petal(20, 44, 32, 4, a + 0.2)).join(''), 1], [petal(48, 50, 30, 6, -2.2) + petal(48, 50, 26, 5, -2.8), 2]],
  },
  roller: {
    paper: ['#ffffff', '#ffd0dc'], hues: ['#e5264f', '#ff8a14', '#ffd21a', '#22b8d8'], ink: '#6c0820',
    shapes: [[ring(4, 48, 42, 7), 1], [ring(4, 48, 35, 7), 2], [ring(4, 48, 28, 7), 'w'], [ring(4, 48, 21, 7), 3], [star(38, 10, 7, 3, 5, 0.3), 'w']],
  },
  technomania: {
    paper: ['#ffffff', '#c9f0ff'], hues: ['#0095dc', '#ff2f8e', '#b8e61c', '#ffc414'], ink: '#043a63',
    shapes: [[rays(8, 42, 18), 'k'], [ring(27, 22, 15, 5), 1], [ring(27, 22, 8.5, 3.500), 2], [circle(27, 22, 2.6), 'w'], [arrow(43, 5, 8), 'w'], [[4, 10, 16].map((x) => `M${x} 41h3.500v3.500h-3.500z`).join(''), 2]],
  },
  oceantrance: {
    paper: ['#ffffff', '#b4e6ff'], hues: ['#0068c4', '#19c3e6', '#e6f51e', '#7a4be0'], ink: '#062f6a',
    shapes: [[ring(24, 27, 21, 3), 3], [ring(24, 27, 15.5, 3), 1], [circle(24, 27, 10), 2], [wave(29, 7, 0.6), 'w'], [wave(35, 8, -0.8), 1], [wave(41, 7, 0.9), 'k']],
  },
  funkyhouse: {
    paper: ['#ffffff', '#ffdcb0'], hues: ['#ff7a00', '#7b2bd0', '#ffcf1a', '#1fb6a6'], ink: '#5a2400',
    shapes: [[rays(24, 48, 14), 2], [dots([[24, 9], [43, 26], [38, 26], [38, 48], [10, 48], [10, 26], [5, 26]]), 1], [[14.5, 21.5, 28.5].map((x, i) => `M${x} ${[34, 28, 31][i]}h5V44h-5z`).join(''), 'w']],
  },
  skytrance: {
    paper: ['#ffffff', '#cdeeff'], hues: ['#38b0f0', '#0a6fd0', '#ffd21a', '#ff5fa8'], ink: '#0b4574',
    shapes: [[circle(35, 13, 8), 2], [[0, 1, 2].map((i) => `M-4 ${46 - i * 7}C14 ${46 - i * 7} 22 ${30 - i * 5} 52 ${12 - i * 6}v5C24 ${35 - i * 5} 14 ${50 - i * 7} -4 ${50 - i * 7}z`).join(''), 3], [circle(12, 21, 5) + circle(18, 18, 6.5) + circle(25, 21, 5) + 'M12 20v6h13v-6z', 'w'], [circle(28, 40, 4.5) + circle(34, 37, 6) + circle(41, 40, 5) + 'M28 39v5.500h13V39z', 'w']],
  },
  disco: {
    paper: ['#ffffff', '#f6c9ff'], hues: ['#c21fb0', '#ffd21a', '#5fe0ff', '#ff7ad0'], ink: '#57064e',
    shapes: [[rays(24, 26, 10, 0.2), 3], ['M23.300 0h1.400v13h-1.400z', 'w'], [circle(24, 26, 14), 2], [[17, 23, 29, 35].map((y) => `M9 ${y - 0.6}h30v1.200H9z`).join('') + ring(24, 26, 14, 1.4) + 'M23.300 12h1.400v28h-1.400z', 'k'], ['M24 12a7.500 14 0 0 0 0 28v-1.500a6 12.500 0 0 1 0-25zM24 12a7.500 14 0 0 1 0 28v-1.500a6 12.500 0 0 0 0-25z', 'k'], [star(16, 18, 5, 1.2, 4) + star(38, 40, 5, 1.2, 4), 1]],
  },
  trancecity: {
    paper: ['#ffffff', '#cfd4ff'], hues: ['#2b2fa8', '#ff9a1e', '#28d0e8', '#ff4f7a'], ink: '#191c6e',
    shapes: [[circle(24, 30, 17), 1], [[24, 29, 34].map((y, i) => `M0 ${y}h48v${1.2 + i * 0.6}H0z`).join(''), 0], [tower(3, 8, 18) + tower(12, 6, 27, 4) + tower(30, 7, 23, -5) + tower(39, 7, 15), 'k'], [tower(19, 10, 21), 3], ['M22 31h4v3h-4zM22 37h4v3h-4z', 'w'], [star(9, 9, 4, 1.2, 4) + star(39, 7, 3, 0.9, 4), 2]],
  },
  nova: {
    paper: ['#ffffff', '#d6f0ff'], hues: ['#12306e', '#ff6fb5', '#7fe3ff', '#ffe04a'], ink: '#12285c',
    shapes: [[flower(24, 24, 6, 26, 4), 1], [flower(24, 24, 6, 20, 3.4, Math.PI / 6), 2], [star(24, 24, 12, 4.4, 8), 'w'], [circle(24, 24, 3.6), 3], [circle(8, 9, 1.6) + circle(41, 38, 2) + circle(38, 8, 1.2) + circle(7, 37, 1.3), 3]],
  },
  groove: {
    paper: ['#ffffff', '#d8f5a8'], hues: ['#8cc90a', '#ff5a1e', '#0fa3d8', '#ffc81a'], ink: '#2f4a00',
    shapes: [[ring(24, 24, 21, 1.5) + ring(24, 24, 17, 1.2) + ring(24, 24, 13.5, 1.2), 'w'], [circle(24, 24, 9), 2], [circle(24, 24, 2), 'w'], [note(33, 21, 3.4), 1]],
  },
  liquid: {
    paper: ['#ffffff', '#ffd3c4'], hues: ['#e63214', '#ffb01a', '#ffe86a', '#ff7a2a'], ink: '#650f00',
    shapes: [[circle(24, 40, 26), 3], ['M24 4c3 8 13 13 13 25a13 13 0 0 1-26 0c0-6 3-9 5-13 1 3 2 5 4 6 1-7 1-12 4-18z', 1], ['M25 18c1 5 7 8 7 14a8 8 0 0 1-16 0c0-3 2-5 3-7 1 2 2 3 3 3 0-4 1-7 3-10z', 2], ['M24.500 29c1 3 3.500 4 3.500 7a3.800 3.800 0 0 1-7.600 0c0-3 3-4 4.100-7z', 'w']],
  },
};

export const paintOf = ({ hues, ink }: Cover, paint: Paint): string => (paint === 'w' ? '#ffffff' : paint === 'k' ? ink : hues[paint]);
