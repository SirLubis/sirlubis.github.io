import { createPipes, distances, MOST, PIPES, stacked, type Saver } from '../lib/saver';
import { createShaderSoon, NOISE, type Shader } from './shader';

/** Tiap screensaver menggantikan yang sebelumnya selama ini. Sama dengan `.saver` di aero.css. */
const SWAP_MS = 420;
/** Secepat apa arahnya menyusul mouse pengunjung. */
const FOLLOW_MS = 420;
/** Pipanya penuh: dilihat sebentar, lalu menyusut dan tumbuh lagi dari awal. */
const REST_S = 3;
const SHRINK_S = 0.9;
/** Gambar diamnya, bagi yang mengurangi gerakan. */
const FROZEN: Record<Saver, number> = { stars: 4, pipes: 7, name: 1.1 };
/** Kalau rata-rata gambarnya lebih lambat dari ini, dalam detik, kanvasnya diperkecil. Dihitung tiap sekian gambar. */
const SLOW_S = 0.024;
const COUNTED = 40;
/** Sehalus apa gambarnya, dan lebar terbesarnya. */
const FINE = 1.5;
const WIDEST: Record<Saver, number> = { stars: 760, pipes: 560, name: 860 };

const HEAD = `precision highp float;
uniform vec2 uSize;
uniform vec2 uAim;
uniform float uTime;
out vec4 color;`;

/** Terbang menembus bintang. Titik tujunya mengikuti mouse. */
const STARS = `${HEAD}
${NOISE}
float cloud(vec2 p) {
  float sum = 0.0, part = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += part * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    part *= 0.5;
  }
  return sum;
}
void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uSize) / uSize.y;
  float roll = uAim.x * 0.3 + sin(uTime * 0.13) * 0.12;
  p = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p - uAim * vec2(0.55, 0.42);
  float away = length(p);
  vec2 way = p / max(away, 1e-4);

  // Kabutnya membesar terus: dua lapis yang bergantian.
  float mist = 0.0, thread = 0.0;
  for (int k = 0; k < 2; k++) {
    float turn = fract(uTime * 0.035 + float(k) * 0.5);
    float share = 1.0 - abs(turn * 2.0 - 1.0);
    vec2 q = p * mix(2.1, 0.75, turn) + float(k) * 19.0 + floor(uTime * 0.035 + float(k) * 0.5) * 5.0;
    vec2 bend = vec2(cloud(q + 3.0), cloud(q + 11.0));
    mist += share * cloud(q + bend * 1.7);
    thread += share * pow(1.0 - abs(noise(q * 1.7 + bend * 3.4) * 2.0 - 1.0), 6.0);
  }
  float body = smoothstep(0.42, 0.82, mist);
  vec3 sky = mix(vec3(0.004, 0.014, 0.06), vec3(0.01, 0.07, 0.2), smoothstep(0.25, 0.6, mist));
  sky += body * mix(vec3(0.0, 0.32, 0.55), vec3(0.12, 0.62, 0.3), smoothstep(-0.5, 0.7, p.x + p.y * 0.6)) * 0.85;
  sky += thread * body * vec3(0.35, 0.75, 0.8) * 0.3;
  sky += vec3(0.25, 0.7, 1.0) * 0.1 * exp(-away * 3.0);

  vec3 light = vec3(0.0);
  float dot_ = 2.0 / uSize.y;
  for (int i = 0; i < 18; i++) {
    float layer = float(i);
    float run = uTime * 0.16 + layer / 18.0;
    float z = 1.0 - fract(run);
    float zoom = z * 7.0 + 0.22;
    // Geserannya tidak teratur. Yang teratur membuat batas kotak semua lapis bertumpuk di satu garis.
    vec2 q = p * zoom + fract(layer * layer * vec2(0.3719, 0.2371) + 0.17) * 9.0 + floor(run) * 2.3;
    vec2 id = floor(q);
    float seed = hash(id + layer * 13.1);
    if (seed < 0.52) continue;
    vec2 spot = vec2(hash(id + 4.7), hash(id + 8.9)) * 0.5 - 0.25;
    vec2 cell = abs(fract(q) - 0.5);
    vec2 off = fract(q) - 0.5 - spot;
    // Makin dekat makin panjang jejaknya.
    float trail = min(0.24, 0.32 * min(away, 1.4) * (1.0 - z) * zoom);
    float along = dot(off, way), across = dot(off, vec2(-way.y, way.x));
    float gap = length(vec2(max(abs(along) - trail, 0.0), across));
    float wide = dot_ * zoom * (0.75 + 1.7 * (1.0 - z) * seed);
    float glow = exp(-gap * gap / (wide * wide)) + 0.12 * exp(-gap / (wide * 3.2));
    glow *= smoothstep(-trail - 0.01, trail + 0.02, along) * 0.85 + 0.15;
    // Habis sebelum batas kotaknya, supaya cahayanya tidak terpotong lurus.
    glow *= smoothstep(0.5, 0.41, max(cell.x, cell.y));
    float seen = smoothstep(1.0, 0.72, z) * smoothstep(0.0, 0.1, z) * smoothstep(0.02, 0.12, away);
    vec3 tint = seed > 0.94 ? vec3(1.0, 0.82, 0.5) : mix(vec3(0.62, 0.86, 1.0), vec3(1.0), fract(seed * 17.0));
    light += tint * glow * seen * (0.65 + seed);
  }
  color = vec4(1.0 - exp(-(sky + light) * 1.35), 1.0);
}`;

/** Pipa kaca berwarna yang tumbuh. Tiap potongannya sebuah kapsul, dihitung dengan sinar dan satu pantulan. */
const PIPE_GLASS = `${HEAD}
uniform vec4 uFrom[${MOST}];
uniform vec4 uTo[${MOST}];
uniform float uCount;
uniform float uWide;
uniform sampler2D uView;
const vec3 LIGHT = normalize(vec3(-0.45, 0.8, 0.55));

/** Jarak ke kapsul terdekat. "which": nomornya. */
float strike(vec3 eye, vec3 ray, float most, out int which) {
  which = -1;
  float near = most, rr = uWide * uWide;
  int count = int(uCount);
  for (int i = 0; i < count; i++) {
    vec3 ba = uTo[i].xyz - uFrom[i].xyz, oa = eye - uFrom[i].xyz;
    float baba = dot(ba, ba), bard = dot(ba, ray), baoa = dot(ba, oa), rdoa = dot(ray, oa), oaoa = dot(oa, oa);
    float a = baba - bard * bard, b = baba * rdoa - baoa * bard, c = baba * oaoa - baoa * baoa - rr * baba;
    float h = b * b - a * c;
    if (h < 0.0) continue;
    float t = (-b - sqrt(h)) / max(a, 1e-6), y = baoa + t * bard;
    if (y <= 0.0 || y >= baba || a < 1e-5) {
      vec3 oc = y <= 0.0 ? oa : eye - uTo[i].xyz;
      b = dot(ray, oc);
      h = b * b - dot(oc, oc) + rr;
      if (h < 0.0) continue;
      t = -b - sqrt(h);
    }
    if (t > 0.02 && t < near) { near = t; which = i; }
  }
  return near;
}
vec3 facing(vec3 at, int i) {
  vec3 ba = uTo[i].xyz - uFrom[i].xyz, pa = at - uFrom[i].xyz;
  float along = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return normalize(pa - ba * along);
}
vec3 paint(int i) {
  float n = uTo[i].w;
  return n < 0.5 ? vec3(0.0, 0.42, 1.0) : n < 1.5 ? vec3(0.22, 0.8, 0.0) : n < 2.5 ? vec3(1.25, 0.47, 0.0) : vec3(0.45, 0.86, 1.0);
}
/** Langit dan rumput di sekelilingnya, dari foto latar desktopnya. */
vec3 around(vec3 ray, float blur) {
  vec3 seen = textureLod(uView, vec2(0.5 + ray.x * 0.42, 0.44 - ray.y * 0.42), blur).rgb;
  return seen * seen;
}
vec3 behind(vec2 p) {
  return mix(vec3(0.0, 0.1, 0.3), vec3(0.0, 0.008, 0.05), smoothstep(0.0, 1.7, length(p - vec2(-0.3, 0.5))));
}
/** Kaca berwarna: terang dari atas, dan cahaya yang menembus sampai ke sisi bawahnya. */
vec3 body(vec3 n, vec3 ray, int i) {
  vec3 tint = paint(i);
  float up = dot(n, LIGHT), side = 1.0 - max(0.0, -dot(n, ray));
  vec3 lit = tint * (0.06 + 0.8 * pow(0.5 + 0.5 * up, 2.6));
  lit += (tint * 1.1 + 0.05) * smoothstep(0.0, 0.95, -up) * 0.9;
  return lit + tint * tint * side * side * 0.25;
}
vec3 shade(vec2 p, vec3 eye, vec3 ray, float t, int i) {
  vec3 back = behind(p);
  if (i < 0) return back;
  vec3 at = eye + ray * t, n = facing(at, i);
  vec3 lit = body(n, ray, i);
  int other;
  strike(at + n * 0.03, LIGHT, 9.0, other);
  if (other >= 0) lit *= 0.55;
  vec3 bounce = reflect(ray, n);
  int seen;
  float far = strike(at + n * 0.03, bounce, 12.0, seen);
  vec3 mirror = around(bounce, 2.0);
  if (seen >= 0) {
    vec3 there = at + bounce * far;
    mirror = body(facing(there, seen), bounce, seen);
  }
  float edge = pow(1.0 - max(0.0, -dot(n, ray)), 4.0);
  lit = mix(lit, mirror, 0.14 + 0.8 * edge);
  // Jendela studio yang memanjang di badan pipanya.
  float glint = smoothstep(0.87, 0.9, dot(bounce, normalize(vec3(-0.3, 0.86, 0.42))));
  lit += glint * (other >= 0 ? 0.12 : 1.1);
  lit = max(mix(vec3(dot(lit, vec3(0.3, 0.6, 0.1))), lit, 1.3), 0.0);
  return mix(lit, back, smoothstep(11.0, 24.0, t) * 0.72);
}
void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uSize) / uSize.y;
  float yaw = sin(uTime * 0.11) * 0.42 + uAim.x * 0.75, pitch = 0.2 + sin(uTime * 0.083) * 0.12 + uAim.y * 0.45;
  vec3 out_ = vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  vec3 eye = out_ * 13.2;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), out_));
  mat3 look = mat3(right, cross(out_, right), -out_);
  // Dua sinar tiap piksel. Kalau mengenai pipa yang sama, warnanya cukup dihitung sekali.
  vec2 off = vec2(0.45, 0.9) / uSize.y;
  vec3 one = look * normalize(vec3(p + off, 2.05)), two = look * normalize(vec3(p - off, 2.05));
  int i, j;
  float t = strike(eye, one, 90.0, i), u = strike(eye, two, 90.0, j);
  vec3 seen = shade(p, eye, one, t, i);
  if (i != j) seen = (seen + shade(p, eye, two, u, j)) * 0.5;
  color = vec4(sqrt(seen), 1.0);
}`;

/** Namanya sebagai huruf kaca tebal yang melayang di atas air. Yang dibiaskannya foto latar desktopnya. */
const NAME = `${HEAD}
uniform sampler2D uShape;
uniform sampler2D uView;
uniform vec2 uInk;
uniform float uUnit;
const float DEEP = 0.12;
const float ROUND = 0.05;
/** Permukaan airnya, dan tengah hurufnya. */
const float WATER = -0.56;
const float HIGH = 0.17;

/** Jarak ke huruf datarnya. */
float flat_(vec2 q) {
  vec2 at = q * uUnit / uInk;
  vec2 kept = clamp(at, vec2(-0.498), vec2(0.498));
  float gap = length((at - kept) * uInk) / uUnit, d = texture(uShape, vec2(kept.x + 0.5, 0.5 - kept.y)).r / uUnit;
  return gap > 0.0 ? max(gap, d - gap) : d;
}
float solid(vec3 q) {
  vec2 d = vec2(flat_(q.xy) - 0.012, abs(q.z) - DEEP) + ROUND;
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - ROUND;
}
vec3 facing(vec3 q) {
  vec2 e = vec2(0.006, -0.006);
  return normalize(e.xyy * solid(q + e.xyy) + e.yyx * solid(q + e.yyx) + e.yxy * solid(q + e.yxy) + e.xxx * solid(q + e.xxx));
}
/** Fotonya, memenuhi monitornya dan bergeser pelan. */
vec3 plate(vec2 p, float blur) {
  float ratio = uSize.x / uSize.y;
  vec2 at = vec2(p.x / ratio, -p.y) * 0.5;
  at = at * vec2(ratio / 1.6, 1.0) * 0.86 + vec2(0.62 + sin(uTime * 0.05) * 0.07, 0.5) + uAim * vec2(0.035, -0.03);
  vec3 seen = textureLod(uView, at, blur).rgb;
  return seen * seen;
}
void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uSize) / uSize.y;
  // Di bawah permukaannya yang terlihat bayangannya, sedikit beriak.
  float down = WATER - p.y;
  if (down > 0.0) {
    p.y = WATER + down * 1.15;
    p.x += (sin(down * 62.0 / (0.6 + down) + uTime * 2.2) * 0.010 + sin(down * 23.0 - uTime * 1.3 + p.x * 3.0) * 0.008) * (0.4 + down * 2.4);
  }
  float yaw = sin(uTime * 0.42) * 0.36 + uAim.x * 0.42, pitch = sin(uTime * 0.31 + 1.0) * 0.14 - uAim.y * 0.36;
  mat3 turn = mat3(cos(yaw), 0.0, -sin(yaw), 0.0, 1.0, 0.0, sin(yaw), 0.0, cos(yaw))
    * mat3(1.0, 0.0, 0.0, 0.0, cos(pitch), sin(pitch), 0.0, -sin(pitch), cos(pitch));
  vec3 middle = vec3(sin(uTime * 0.23) * 0.1, HIGH + sin(uTime * 0.37) * 0.05, 0.0);
  vec3 eye = (vec3(0.0, 0.0, 4.2) - middle) * turn;
  vec3 ray = normalize(vec3(p, -4.2)) * turn;

  // Latarnya foto yang sama, buram dan malam, supaya hurufnya yang menyala.
  vec3 back = plate(p, 6.2) * vec3(0.05, 0.13, 0.3) + vec3(0.0, 0.012, 0.045);
  back += vec3(0.0, 0.16, 0.3) * exp(-dot(p, p) * 1.5);
  // Cahaya di cakrawalanya.
  back += vec3(0.1, 0.5, 0.7) * exp(-abs(p.y - WATER) * 7.0 - p.x * p.x * 0.8) * 0.55;

  float t = max(length(eye) - 1.5, 0.0);
  float dot_ = 2.0 / uSize.y, near = 1e3, best = t;
  for (int i = 0; i < 64; i++) {
    float d = solid(eye + ray * t);
    if (d < near) { near = d; best = t; }
    if (d < 0.0012 || t > 7.0) break;
    t += d * 0.92;
  }
  float cover = 1.0 - smoothstep(0.0, dot_ * 1.1, near);
  vec3 seen = back;
  if (cover > 0.0) {
    vec3 at = eye + ray * best, n = facing(at);
    float thick = clamp(-flat_(at.xy) / 0.07, 0.0, 1.0);
    // Masuk ke kaca, lalu keluar dari sisi belakangnya. Tiap warna membelok sedikit berbeda.
    vec3 wn = turn * n, wr = normalize(vec3(p, -4.2));
    vec3 through;
    for (int c = 0; c < 3; c++) {
      vec3 bent = refract(wr, wn, 1.0 / (1.36 + float(c) * 0.02));
      through[c] = plate(p * vec2(1.0, 1.25) + (bent.xy - wr.xy) * vec2(1.3, 1.9) + vec2(0.0, -0.12), mix(1.2, 3.4, thick))[c];
    }
    vec3 glass = through * vec3(1.05, 1.2, 1.25) + mix(vec3(0.03, 0.1, 0.16), vec3(0.12, 0.42, 0.5), smoothstep(-0.2, 0.7, p.y));
    glass = mix(glass, glass * 0.75 + vec3(0.12, 0.24, 0.28), thick);
    // Cahaya yang berkumpul di sisi bawahnya, dan kilau di sisi atasnya.
    glass += vec3(0.42, 0.95, 1.0) * smoothstep(0.2, 0.95, -wn.y) * 0.5;
    vec3 bounce = reflect(wr, wn);
    float edge = pow(1.0 - max(0.0, -dot(wn, wr)), 3.0);
    glass = mix(glass, plate(bounce.xy * 0.9 + vec2(0.0, 0.35), 3.0) * 1.25 + 0.06, 0.08 + 0.6 * edge);
    float lamp = smoothstep(0.80, 0.9, dot(bounce, normalize(vec3(-0.35, 0.78, 0.52))));
    glass += lamp * 0.95;
    // Kilau tipis yang lewat di muka datarnya.
    float sweep = at.x * 0.8 + at.y * 0.5 - mod(uTime * 0.75, 6.5) + 3.0;
    glass += exp(-sweep * sweep * 26.0) * 0.5 * step(0.0, wn.z) * thick;
    seen = mix(back, glass, cover);
  }
  if (down > 0.0) seen = seen * (0.62 - 0.55 * smoothstep(0.0, 0.42, down)) + vec3(0.0, 0.02, 0.05);
  color = vec4(sqrt(seen), 1.0);
}`;

const SOURCES: Record<Saver, string> = { stars: STARS, pipes: PIPE_GLASS, name: NAME };

/** Huruf namanya sebagai peta jarak, dan berapa pikselnya untuk satu satuan ruang. */
function shapeOf(name: string): { far: Float32Array<ArrayBuffer>; width: number; height: number; unit: number } {
  const lines = stacked(name, 1.6);
  const [size, line, pad] = [150, 158, 46];
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const font = `700 ${size}px "Segoe UI", "Noto Sans", system-ui, sans-serif`;
  pen.font = font;
  const width = Math.ceil(Math.max(...lines.map((text) => pen.measureText(text).width))) + pad * 2;
  const height = Math.ceil(size * 0.98 + line * (lines.length - 1)) + pad * 2;
  Object.assign(pen.canvas, { width, height });
  pen.font = font;
  pen.fillStyle = '#fff';
  pen.textAlign = 'center';
  lines.forEach((text, i) => pen.fillText(text, width / 2, pad + size * 0.76 + i * line));
  const { data } = pen.getImageData(0, 0, width, height);
  const ink = Uint8Array.from({ length: width * height }, (_, i) => data[i * 4 + 3]);
  return { far: distances(ink, width, height), width, height, unit: (width - pad * 2) / 2.16 };
}

interface Options {
  still: () => boolean;
  name: string;
  /** Foto latar desktopnya, yang dipantulkan dan dibiaskan. */
  view: string;
}

interface Running {
  kind: Saver;
  canvas: HTMLCanvasElement;
  draw: (seconds: number, step: number) => void;
  /** Mengecilkan kanvasnya, untuk komputer yang kewalahan. */
  lighten: () => void;
}

/** Screensaver di monitor meja. `glass`: bidang kaca monitornya. */
export function createSaver(glass: HTMLElement, { still, name, view }: Options) {
  let running: Running | null = null;
  let turn = 0;
  let frame = 0;
  let [startedAt, last] = [0, 0];
  let [spent, frames] = [0, 0];
  let photo: Promise<HTMLImageElement> | undefined;
  const goal = [0, 0];
  const aim = [0, 0];

  function photograph(): Promise<HTMLImageElement> {
    photo ??= (async () => {
      const image = new Image();
      image.src = view;
      await image.decode();
      return image;
    })();
    return photo;
  }

  async function prepare(kind: Saver): Promise<Running | null> {
    const canvas = document.createElement('canvas');
    canvas.className = 'saver';
    const wide = Math.min(WIDEST[kind], Math.round(glass.clientWidth * FINE));
    const shader = await createShaderSoon(canvas, SOURCES[kind]);
    if (!shader) return null;
    const resize = (width: number) => {
      canvas.width = Math.max(2, Math.round(width));
      canvas.height = Math.max(2, Math.round((width * glass.clientHeight) / glass.clientWidth));
      shader.set('uSize', canvas.width, canvas.height);
    };
    resize(wide);
    if (kind !== 'stars') shader.image('uView', await photograph());
    if (kind === 'name') {
      const shape = shapeOf(name);
      shader.field('uShape', shape.width, shape.height, shape.far);
      shader.set('uInk', shape.width, shape.height);
      shader.set('uUnit', shape.unit);
    }
    const extra = kind === 'pipes' ? plumbing(shader) : undefined;
    return {
      kind,
      canvas,
      draw(seconds, step) {
        shader.set('uTime', seconds);
        shader.set('uAim', aim[0], aim[1]);
        extra?.(step);
        shader.draw();
      },
      lighten: () => canvas.width > 260 && resize(canvas.width * 0.78),
    };
  }

  function drop({ canvas }: Running): void {
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  }

  function tick(now: number): void {
    frame = requestAnimationFrame(tick);
    const step = Math.min(0.1, (now - last) / 1000);
    last = now;
    spent += step;
    if (++frames === COUNTED) {
      if (spent / COUNTED > SLOW_S) running?.lighten();
      spent = frames = 0;
    }
    const share = 1 - Math.exp((-step * 1000) / FOLLOW_MS);
    for (const i of [0, 1]) aim[i] += (goal[i] - aim[i]) * share;
    running?.draw((now - startedAt) / 1000, step);
  }

  return {
    /** Memutar `kind`. Hasilnya `false` kalau WebGL2 atau fotonya tidak ada. */
    async show(kind: Saver): Promise<boolean> {
      const mine = ++turn;
      const next = await prepare(kind).catch(() => null);
      if (mine !== turn) {
        if (next) drop(next);
        return true;
      }
      if (!next) return false;
      const before = running;
      cancelAnimationFrame(frame);
      running = next;
      startedAt = last = performance.now();
      spent = frames = 0;
      if (still()) {
        aim.fill(0);
        next.draw(FROZEN[kind], FROZEN[kind]);
      } else {
        next.draw(0, 0);
      }
      glass.prepend(next.canvas);
      if (before) {
        glass.prepend(before.canvas);
        window.setTimeout(() => drop(before), still() ? 0 : SWAP_MS);
      }
      if (!still()) frame = requestAnimationFrame(tick);
      return true;
    },

    /** Arah yang dituju mouse pengunjung, -1 sampai 1. */
    point(x: number, y: number): void {
      goal[0] = x;
      goal[1] = y;
    },

    stop(): void {
      turn++;
      cancelAnimationFrame(frame);
      const before = running;
      running = null;
      if (!before) return;
      before.canvas.classList.add('is-leaving');
      window.setTimeout(() => drop(before), still() ? 0 : SWAP_MS);
    },
  };
}

/** Pipanya tumbuh, penuh, menyusut, lalu mulai lagi. */
function plumbing(shader: Shader): (step: number) => void {
  let pipes = createPipes();
  let done = 0;
  const [from, to] = [new Array<number>(MOST * 4).fill(0), new Array<number>(MOST * 4).fill(0)];
  return (step) => {
    // Langkah yang panjang (gambar diam) dibagi, supaya pertumbuhannya sama.
    for (let left = step; left > 0; left -= 0.05) pipes.grow(Math.min(0.05, left));
    if (pipes.full) done += step;
    if (done > REST_S + SHRINK_S) {
      pipes = createPipes();
      done = 0;
    }
    const shrink = Math.max(0, (done - REST_S) / SHRINK_S);
    pipes.runs.forEach(({ from: a, to: b, pipe }, i) => {
      for (let k = 0; k < 3; k++) {
        const middle = [5, 3.5, 2.5][k];
        from[i * 4 + k] = (a[k] - middle) * 1.05;
        to[i * 4 + k] = (b[k] - middle) * 1.05;
      }
      to[i * 4 + 3] = pipe % PIPES;
    });
    shader.set('uFrom', ...from);
    shader.set('uTo', ...to);
    shader.set('uCount', pipes.runs.length);
    shader.set('uWide', 0.36 * (1 - shrink * shrink));
  };
}
