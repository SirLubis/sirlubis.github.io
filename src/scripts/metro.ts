import { COVERS, paintOf, type Cover } from '../lib/covers';
import { TRACKS } from '../lib/music';

/** Detik lagu per satu putaran piringannya. */
export const TURN = 4;
const BARS = 72;
const STRIPES = 5;
/** Banyaknya titik di sepanjang pitanya. */
const ALONG = 56;
const MOST_BITS = 90;

export interface Metro {
  /** `poster`: panggung HP yang tegak, piringannya besar di tengah dan judulnya di atasnya. */
  resize(width: number, height: number, poster?: boolean): void;
  /** `level`: kerasnya tiap pita nada. `turned`: detik lagunya, untuk putaran piringannya. */
  draw(now: number, level: Float32Array, turned: number, playing: boolean): void;
  /** Lagu lain: warna dan sampulnya ikut berganti. */
  dress(track: number): void;
  /** Ketukan: piringannya berdenyut dan melempar not. */
  hit(strength: number): void;
  /** Ledakan bentuk di titik itu. */
  burst(x: number, y: number): void;
  /** Kursornya. Gedung di dekatnya ikut naik. `null` kalau sudah pergi. */
  point(x: number | null, y?: number): void;
  /** Sudut titik itu dilihat dari tengah piringannya, atau `null` kalau di luar piringan. */
  angle(x: number, y: number): number | null;
}

/** Bentuk yang terlempar: dibuat sekali, digambar di mana saja. Kira-kira selebar 2. */
const BITS = [
  // Not seperdelapan, dan dua not yang bersambung.
  'M-.15 .5a.42 .34 -20 1 1-.16-.33V-1.3c.5 .2 .95 .55 .7 1.25 0-.35-.25-.5-.54-.55z',
  'M-.62 .75a.36 .29 -20 1 1-.14-.27V-1l1.5-.34V.45a.36 .29 -20 1 1-.16-.27V-.62l-1.2 .28z',
  // Panah, tambah, bintang, dan lingkaran.
  'M.1-1 1 0 .1 1V.4H-.9V-.4H.1z',
  'M-.28-.9h.56v.62h.62v.56h-.62v.62h-.56v-.62h-.62v-.56h.62z',
  'M0-1 .26-.32.95-.31.41.13.59.81 0 .42-.59.81-.41.13-.95-.31-.26-.32z',
  'M0-.72a.72 .72 0 1 0 0 1.440a.72 .72 0 1 0 0-1.440zm0 .3a.42 .42 0 1 1 0 .84a.42 .42 0 1 1 0-.84z',
];

interface Bit {
  shape: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  turn: number;
  paint: number;
  born: number;
  life: number;
}

interface Ripple {
  x: number;
  y: number;
  from: number;
  to: number;
  born: number;
  paint: number;
  /** Gelombang ketukan ada di balik pitanya, yang dari klik di depan. */
  behind: boolean;
}

interface Tower {
  x: number;
  wide: number;
  tall: number;
  band: number;
  roof: number;
  seed: number;
}

const chance = (seed: number) => {
  const v = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const channel = (colour: string, i: number) => parseInt(colour.slice(1 + i * 2, 3 + i * 2), 16);
/** Campuran dua warna `#rrggbb`. */
const blend = (a: string, b: string, t: number) => `#${[0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
const soften = (t: number) => 1 - (1 - t) ** 3;

/** Panggung bergaya Frutiger Metro: piringan, batang nada, pita warna, dan kota yang tingginya mengikuti musik. */
export function createMetro(canvas: HTMLCanvasElement): Metro | null {
  const pen = canvas.getContext('2d', { alpha: false });
  if (!pen) return null;
  const shapes = BITS.map((d) => new Path2D(d));
  const label = new Map<string, readonly (readonly [Path2D, string])[]>();
  const curl = createCurl();

  let [W, H, ratio] = [0, 0, 1];
  /** Tengah piringannya dan jari-jarinya. */
  let [cx, cy, R] = [0, 0, 0];
  let near: Tower[] = [];
  let far: Tower[] = [];
  let cover: Cover = COVERS[TRACKS[0]!.file]!;
  /** Warna-warna turunannya, dihitung sekali tiap ganti lagu. */
  let shade = tones(cover);
  let bits: Bit[] = [];
  let ripples: Ripple[] = [];
  let pointer: { x: number; y: number } | null = null;
  let [kick, time] = [0, 0];
  let made = 0;

  function tones({ hues, paper, ink }: Cover) {
    return {
      back: hues.map((hue) => blend(hue, paper[1], 0.72)),
      deep: hues.map((hue) => blend(hue, ink, 0.45)),
      light: hues.map((hue) => blend(hue, '#ffffff', 0.35)),
      ring: Array.from({ length: BARS }, (_, i) => {
        const at = (i / BARS) * 4;
        return blend(hues[Math.floor(at) % 4]!, hues[(Math.floor(at) + 1) % 4]!, at % 1);
      }),
    };
  }

  function towers(step: number, tall: number, seed: number): Tower[] {
    const many = Math.max(6, Math.round(W / step));
    const each = W / many;
    return Array.from({ length: many }, (_, i) => {
      const own = chance(seed + i * 3.1);
      // Nada rendah di tengah, tinggi di kedua tepi.
      const band = Math.abs((i + 0.5) / many - 0.5) * 2;
      return { x: i * each, wide: each, tall: H * tall * (0.45 + 0.9 * own), band, roof: Math.floor(chance(seed + i * 7.7) * 5), seed: seed + i * 13 };
    });
  }

  function resize(width: number, height: number, poster = false): void {
    ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    [W, H] = [width, height];
    [canvas.width, canvas.height] = [Math.round(W * ratio), Math.round(H * ratio)];
    const flat = W / H > 1.15;
    R = Math.min(W * (flat ? 0.2 : 0.25), H * 0.25);
    cx = W * (flat ? 0.6 : 0.62);
    cy = H * 0.45;
    if (poster && W / H < 1.35) {
      R = Math.min(W * 0.31, H * 0.27);
      [cx, cy] = [W * 0.5, H * 0.56];
    }
    near = towers(Math.max(26, W / 26), 0.075, 3);
    far = towers(Math.max(34, W / 17), 0.17, 40);
  }

  /** Kerasnya nada di `at`: 0 rendah, 1 tinggi. Yang paling tinggi hampir tidak ada di musik ini. */
  function loudness(level: Float32Array, at: number): number {
    const spot = Math.min(0.999, Math.abs(at)) * 0.82 * (level.length - 1);
    const i = Math.floor(spot);
    return level[i]! + (level[i + 1]! - level[i]!) * (spot - i);
  }

  function backdrop(level: Float32Array): void {
    const sky = pen!.createLinearGradient(0, 0, W * 0.75, H);
    sky.addColorStop(0, cover.paper[0]);
    sky.addColorStop(0.35, cover.paper[0]);
    sky.addColorStop(1, cover.paper[1]);
    pen!.fillStyle = sky;
    pen!.fillRect(0, 0, W, H);
    // Sinar lebar dari piringannya.
    const glow = pen!.createRadialGradient(cx, cy, R * 0.8, cx, cy, Math.max(W, H) * 0.75);
    glow.addColorStop(0, `${cover.paper[1]}d0`);
    glow.addColorStop(1, `${cover.paper[1]}00`);
    pen!.fillStyle = glow;
    // Satu per satu, mulai dari balik piringannya: enam belas segitiga yang bertemu di satu titik
    // membuat proses gambar browser mogok di beberapa ukuran layar, dan semua WebGL ikut hilang.
    const long = W + H;
    const hidden = R * 0.8;
    for (let i = 0; i < 16; i++) {
      const a = time * 0.05 + (i * Math.PI) / 8;
      pen!.beginPath();
      for (const [far, angle] of [[hidden, a], [long, a], [long, a + 0.2], [hidden, a + 0.2]] as const) pen!.lineTo(cx + far * Math.cos(angle), cy + far * Math.sin(angle));
      pen!.fill();
    }
    // Titik raster dari pojok kanan atas, membesar bersama basnya.
    const gap = Math.max(9, Math.min(W, H) / 46);
    const reach = Math.min(W, H) * (0.62 + 0.1 * kick);
    pen!.beginPath();
    for (let row = 0; row * gap < reach; row++) for (let col = row % 2 ? 0.5 : 0; col * gap < reach; col++) {
      const [x, y] = [W - col * gap, row * gap * 0.86];
      const away = Math.hypot(W - x, y) / reach;
      const r = gap * 0.46 * (1 - away) * (0.8 + 0.5 * loudness(level, away));
      if (r < 0.5) continue;
      pen!.moveTo(x + r, y);
      pen!.arc(x, y, r, 0, 7);
    }
    pen!.fillStyle = shade.light[1]!;
    pen!.fill();
  }

  /** Satu sisi pitanya: dari kiri bawah, melewati belakang piringan, naik ke kanan atas. */
  function track(s: number): readonly [number, number, number] {
    const u = 1 - s;
    const wind = Math.sin(time * 0.5 + s * 5) * H * 0.014;
    const [ax, ay, bx, by, px, py, qx, qy] = [-0.06 * W, 0.66 * H, 0.3 * W, 1.02 * H, cx - R * 0.9, cy - R * 2.6, 1.08 * W, 0.2 * H];
    const x = u * u * u * ax + 3 * u * u * s * bx + 3 * u * s * s * px + s * s * s * qx;
    const y = u * u * u * ay + 3 * u * u * s * by + 3 * u * s * s * py + s * s * s * qy + wind;
    const dx = 3 * (u * u * (bx - ax) + 2 * u * s * (px - bx) + s * s * (qx - px));
    const dy = 3 * (u * u * (by - ay) + 2 * u * s * (py - by) + s * s * (qy - py));
    return [x, y, Math.atan2(dy, dx)];
  }

  function ribbon(level: Float32Array): void {
    const thick = Math.min(W, H) * 0.027;
    const spine = Array.from({ length: ALONG + 1 }, (_, i) => track(i / ALONG));
    const paints = [cover.hues[0], cover.hues[1], '#ffffff', cover.hues[2], cover.hues[3]];
    for (let n = 0; n < STRIPES; n++) {
      // Dua pitanya berakhir menjadi panah.
      const last = n === 1 ? Math.round(ALONG * 0.86) : n === 3 ? Math.round(ALONG * 0.94) : ALONG;
      const half = (i: number) => thick * (0.3 + 0.62 * loudness(level, 0.08 + n * 0.15 + 0.12 * Math.sin(i * 0.22 - time * 2.4)) + 0.12 * kick);
      const aside = (i: number) => (n - 2) * thick * (0.82 + 0.75 * Math.sin((i / ALONG) * 3.1 + 0.3) + 0.35 * kick);
      const at = (i: number, off: number): readonly [number, number] => {
        const [x, y, a] = spine[i]!;
        return [x - Math.sin(a) * off, y + Math.cos(a) * off];
      };
      pen!.beginPath();
      for (let i = 0; i <= last; i++) pen!.lineTo(...at(i, aside(i) - half(i)));
      if (last < ALONG) {
        const [x, y, a] = spine[last]!;
        const [mx, my] = [x - Math.sin(a) * aside(last), y + Math.cos(a) * aside(last)];
        const s = thick * 2.1;
        for (const [along, off] of [[0, -s], [s * 1.5, 0], [0, s]] as const) pen!.lineTo(mx + Math.cos(a) * along - Math.sin(a) * off, my + Math.sin(a) * along + Math.cos(a) * off);
      }
      for (let i = last; i >= 0; i--) pen!.lineTo(...at(i, aside(i) + half(i)));
      pen!.closePath();
      pen!.fillStyle = paints[n]!;
      pen!.fill();
    }
  }

  /** Sulur melingkar di tepi piringan, memanjang bersama nadanya. */
  function curls(level: Float32Array): void {
    const all = [[-2.55, 1, 0, 0.25], [-1.2, -1, 3, 0.4], [2.35, -1, 1, 0.55], [0.75, 1, 2, 0.32]] as const;
    all.forEach(([from, way, paint, band], i) => {
      const grow = R * (0.62 + 0.42 * loudness(level, band) + 0.08 * Math.sin(time * 0.8 + i));
      pen!.save();
      pen!.translate(cx + Math.cos(from) * R * 1.02, cy + Math.sin(from) * R * 1.02);
      pen!.rotate(from + Math.sin(time * 0.6 + i * 2) * 0.09);
      pen!.scale(grow, grow * way);
      pen!.fillStyle = cover.hues[paint];
      pen!.fill(curl);
      pen!.restore();
    });
  }

  function city(list: Tower[], level: Float32Array, front: boolean): void {
    const lift = (tower: Tower) => {
      const middle = tower.x + tower.wide / 2;
      const pulled = pointer && pointer.y > H * 0.5 ? 0.42 * Math.exp(-(((middle - pointer.x) / (W * 0.06)) ** 2)) : 0;
      return Math.min(1, loudness(level, tower.band) + pulled);
    };
    const gap = front ? Math.max(1.5, W * 0.003) : 0;
    const rise = H * (front ? 0.24 : 0.2);
    const walls = pen!.createLinearGradient(0, H * 0.62, 0, H);
    if (front) {
      walls.addColorStop(0, cover.hues[1]);
      walls.addColorStop(0.45, cover.hues[0]);
      walls.addColorStop(1, shade.deep[0]!);
    } else {
      walls.addColorStop(0, shade.back[3]!);
      walls.addColorStop(1, shade.back[0]!);
    }
    const lamps: [number, number, number, number][] = [];
    pen!.beginPath();
    for (const tower of list) {
      const loud = lift(tower);
      const top = H - tower.tall - rise * loud;
      const [x, w] = [tower.x + gap / 2, tower.wide - gap];
      pen!.moveTo(x, H);
      if (tower.roof === 1) {
        pen!.lineTo(x, top + w * 0.35);
        pen!.lineTo(x + w, top);
      } else if (tower.roof === 2) {
        for (const [a, b] of [[0, 0.3], [0.2, 0.3], [0.2, 0.12], [0.36, 0.12], [0.46, -0.55], [0.56, 0.12], [0.8, 0.12], [0.8, 0.3], [1, 0.3]] as const) pen!.lineTo(x + w * a, top + w * b);
      } else if (tower.roof === 3) {
        pen!.lineTo(x, top + w * 0.5);
        pen!.arc(x + w / 2, top + w * 0.5, w / 2, Math.PI, 0);
      } else {
        pen!.lineTo(x, top);
        pen!.lineTo(x + w, top);
      }
      pen!.lineTo(x + w, H);
      pen!.closePath();
      if (!front) continue;
      // Tiap lantai satu garis lampu. Makin keras, makin tinggi yang menyala.
      const floor = Math.max(7, H * 0.0165);
      const columns = w > 30 ? 3 : 2;
      const pane = (w * 0.74) / columns;
      const flicker = Math.floor(time * 1.4 + tower.seed);
      for (let k = 0, y = top + w * 0.62; y < H - 4; k++, y += floor) {
        for (let c = 0; c < columns; c++) {
          if (chance(tower.seed + k * 5.3 + c * 17 + (k % 3 ? 0 : flicker)) > 0.42 + loud * 0.5) continue;
          lamps.push([x + w * 0.13 + c * pane + pane * 0.14, y, pane * 0.72, floor * 0.46]);
        }
      }
    }
    pen!.fillStyle = walls;
    pen!.fill();
    if (!front) return;
    pen!.beginPath();
    for (const lamp of lamps) pen!.rect(...lamp);
    pen!.fillStyle = 'rgb(255 255 255 / 0.86)';
    pen!.fill();
  }

  /** Batang nada yang memancar dari piringannya, tersusun dari kotak-kotak. */
  function bars(level: Float32Array): void {
    const inside = R * (1.09 + 0.05 * kick);
    const block = Math.max(2.4, R * 0.045);
    pen!.lineWidth = ((2 * Math.PI * inside) / BARS) * 0.62;
    pen!.setLineDash([block, block * 0.5]);
    for (let i = 0; i < BARS; i++) {
      const loud = loudness(level, Math.abs((i / BARS) * 2 - 1));
      const many = Math.max(1, Math.round((R * (0.07 + 0.72 * loud)) / (block * 1.5)));
      const a = (i / BARS) * Math.PI * 2 - Math.PI / 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      pen!.beginPath();
      pen!.moveTo(cx + c * inside, cy + s * inside);
      pen!.lineTo(cx + c * (inside + many * block * 1.5 - block * 0.45), cy + s * (inside + many * block * 1.5 - block * 0.45));
      pen!.strokeStyle = shade.ring[i]!;
      pen!.stroke();
    }
    pen!.setLineDash([]);
  }

  function disc(turned: number): void {
    const r = R * (1 + 0.045 * kick);
    const round = (radius: number, paint: string | CanvasGradient) => {
      pen!.beginPath();
      pen!.arc(cx, cy, radius, 0, 7);
      pen!.fillStyle = paint;
      pen!.fill();
    };
    round(r, '#ffffff');
    round(r * 0.945, cover.ink);
    pen!.strokeStyle = 'rgb(255 255 255 / 0.13)';
    pen!.lineWidth = Math.max(0.6, r * 0.007);
    pen!.beginPath();
    for (let i = 0; i < 9; i++) {
      const g = r * (0.55 + i * 0.043);
      pen!.moveTo(cx + g, cy);
      pen!.arc(cx, cy, g, 0, 7);
    }
    pen!.stroke();
    // Kilap piringan: diam walau piringannya berputar, seperti pantulan lampu.
    pen!.beginPath();
    for (const a of [-1.15, 1.99]) {
      pen!.moveTo(cx, cy);
      pen!.arc(cx, cy, r * 0.945, a - 0.3, a + 0.3);
      pen!.lineTo(cx, cy);
      pen!.moveTo(cx, cy);
      pen!.arc(cx, cy, r * 0.945, a - 0.12, a + 0.12);
      pen!.lineTo(cx, cy);
    }
    pen!.fillStyle = 'rgb(255 255 255 / 0.13)';
    pen!.fill();

    const inner = r * 0.5;
    round(inner + r * 0.035, '#ffffff');
    pen!.save();
    pen!.translate(cx, cy);
    pen!.rotate((turned / TURN) * Math.PI * 2);
    pen!.beginPath();
    pen!.arc(0, 0, inner, 0, 7);
    pen!.clip();
    pen!.scale((inner * 2) / 46, (inner * 2) / 46);
    pen!.translate(-24, -24);
    pen!.fillStyle = cover.hues[0];
    pen!.fillRect(-2, -2, 52, 52);
    for (const [path, paint] of art()) {
      pen!.fillStyle = paint;
      pen!.fill(path);
    }
    pen!.restore();
    // Kilap kaca di separuh atas labelnya, seperti tombol-tombol lain di website ini.
    const gloss = pen!.createLinearGradient(0, cy - inner, 0, cy + inner * 0.1);
    gloss.addColorStop(0, 'rgb(255 255 255 / 0.62)');
    gloss.addColorStop(1, 'rgb(255 255 255 / 0.06)');
    pen!.beginPath();
    pen!.ellipse(cx, cy - inner * 0.43, inner * 0.8, inner * 0.48, 0, 0, 7);
    pen!.fillStyle = gloss;
    pen!.fill();
    round(r * 0.055, '#ffffff');
    round(r * 0.028, cover.ink);
  }

  function art(): readonly (readonly [Path2D, string])[] {
    const key = cover.hues.join();
    let ready = label.get(key);
    if (!ready) {
      ready = cover.shapes.map(([d, paint]) => [new Path2D(d), paintOf(cover, paint)] as const);
      label.set(key, ready);
    }
    return ready;
  }

  function waves(now: number, back: boolean): void {
    ripples = ripples.filter(({ born }) => now - born < 900);
    for (const { x, y, from, to, born, paint, behind } of ripples) {
      if (behind !== back) continue;
      const t = Math.max(0, (now - born) / 900);
      pen!.beginPath();
      pen!.arc(x, y, from + (to - from) * soften(t), 0, 7);
      pen!.lineWidth = Math.max(0.1, R * (back ? 0.2 : 0.11) * (1 - t));
      pen!.strokeStyle = paint < 0 || back ? '#ffffff' : cover.hues[paint]!;
      pen!.stroke();
    }
  }

  function flying(now: number): void {
    bits = bits.filter(({ born, life }) => now - born < life);
    for (const { shape, x, y, vx, vy, size, spin, turn, paint, born, life } of bits) {
      const t = (now - born) / life;
      const way = soften(t);
      const s = size * Math.min(1, t * 7) * Math.min(1, (1 - t) * 3.5);
      const a = turn + spin * way;
      pen!.save();
      pen!.translate(x + vx * way, y + vy * way + H * 0.05 * t * t);
      pen!.rotate(a);
      pen!.scale(s, s);
      pen!.fillStyle = paint === 4 ? cover.ink : cover.hues[paint]!;
      pen!.fill(shapes[shape]!);
      pen!.lineWidth = 0.16;
      pen!.strokeStyle = '#ffffff';
      pen!.stroke(shapes[shape]!);
      pen!.restore();
    }
  }

  function toss(shape: number, x: number, y: number, a: number, far: number, size: number, life: number): void {
    if (bits.length >= MOST_BITS) return;
    const seed = ++made;
    const tilt = shape < 2 ? 0.5 : 6;
    bits.push({ shape, x, y, vx: Math.cos(a) * far, vy: Math.sin(a) * far, size, spin: (chance(seed) - 0.5) * tilt, turn: (chance(seed + 0.4) - 0.5) * tilt * 0.6, paint: seed % 5, born: time * 1000, life });
  }

  return {
    resize,
    draw(now, level, turned, playing) {
      time = now / 1000;
      if (!W) return;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      backdrop(level);
      waves(now, true);
      city(far, level, false);
      ribbon(level);
      curls(level);
      bars(level);
      disc(turned);
      city(near, level, true);
      waves(now, false);
      flying(now);
      kick *= playing ? 0.86 : 0.8;
    },
    dress(track) {
      cover = COVERS[TRACKS[track]!.file]!;
      shade = tones(cover);
    },
    hit(strength) {
      kick = Math.max(kick, strength);
      const now = time * 1000;
      ripples.push({ x: cx, y: cy, from: R * 1.05, to: R * (1.7 + 0.9 * strength), born: now, paint: -1, behind: true });
      const many = strength > 0.7 ? 3 : 2;
      for (let i = 0; i < many; i++) {
        const a = -Math.PI * (0.05 + 0.9 * chance(made + 2.2));
        toss(made % 3 === 2 ? 4 : made % 2, cx + Math.cos(a) * R, cy + Math.sin(a) * R, a, R * (1 + chance(made + 5.5)), R * (0.12 + 0.07 * chance(made + 8.1)), 1900);
      }
    },
    burst(x, y) {
      const now = time * 1000;
      ripples.push({ x, y, from: 2, to: R * 0.9, born: now, paint: made % 4, behind: false }, { x, y, from: 2, to: R * 0.52, born: now + 90, paint: -1, behind: false });
      for (let i = 0; i < 11; i++) toss(i % BITS.length, x, y, (i / 11) * Math.PI * 2 + chance(made), R * (0.55 + 0.5 * chance(made + 3)), R * (0.08 + 0.06 * chance(made + 6)), 1100);
      kick = Math.max(kick, 0.35);
    },
    point(x, y = 0) {
      pointer = x === null ? null : { x, y };
    },
    angle(x, y) {
      return Math.hypot(x - cx, y - cy) <= R ? Math.atan2(y - cy, x - cx) : null;
    },
  };
}

/** Satu sulur: tebal di pangkalnya, menipis sambil melingkar, dengan satu cabang. Panjangnya kira-kira 1, tumbuh ke arah x. */
function createCurl(): Path2D {
  const path = new Path2D();
  const grow = (x: number, y: number, a: number, long: number, wide: number, bend: number) => {
    const [left, right]: [number, number][][] = [[], []];
    const steps = 44;
    let middle: [number, number, number] = [x, y, a];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const half = wide * (1 - t) ** 0.8 + 0.008;
      left.push([x - Math.sin(a) * half, y + Math.cos(a) * half]);
      right.push([x + Math.sin(a) * half, y - Math.cos(a) * half]);
      if (i === 16) middle = [x, y, a];
      a += (bend * (0.25 + 3.4 * t * t)) / steps;
      x += (Math.cos(a) * long * (1 - 0.62 * t)) / steps;
      y += (Math.sin(a) * long * (1 - 0.62 * t)) / steps;
    }
    [...left, ...right.reverse()].forEach(([px, py], i) => (i ? path.lineTo(px, py) : path.moveTo(px, py)));
    path.closePath();
    // Ujungnya bulat, seperti sulur di poster-poster masa itu.
    path.moveTo(x + 0.034, y);
    path.arc(x, y, 0.034, 0, 7);
    return middle;
  };
  const [bx, by, ba] = grow(0, 0, -0.35, 1.5, 0.05, 6.2);
  grow(bx, by, ba - 0.5, 0.72, 0.03, -5.4);
  return path;
}
