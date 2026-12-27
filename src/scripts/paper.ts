import type { Color } from '../lib/daylight';
import type { Pose, Room, Vector } from '../lib/flight';
import { between, type Box } from '../lib/paper';
import { createShaderSoon } from './shader';

const VERTEX = `#version 300 es
uniform vec3 corner;
uniform vec3 across;
uniform vec3 along;
uniform vec3 facing;
uniform vec2 paper;
uniform vec4 area;
uniform vec2 cells;
uniform vec2 fold;
uniform float start;
uniform float reach;
uniform float curl;
uniform float bend;
uniform float phase;
uniform vec3 wallAt;
uniform vec3 wallFacing;
uniform vec3 eye;
uniform vec4 frame;
uniform float shadow;
out vec2 part;
out vec2 at;
out vec3 slope;
out float lift;
out float seen;

const float NODES[5] = float[5](0.0469, 0.2308, 0.5, 0.7692, 0.9531);
const float SHARES[5] = float[5](0.1185, 0.2393, 0.2844, 0.2393, 0.1185);

/** Kemiringan kertasnya sejauh s dari awal lengkungnya. */
float turned(float s) {
  return curl * pow(clamp(s / reach, 0.0, 1.4), 1.3);
}

void main() {
  int cell = gl_VertexID / 6;
  int point = gl_VertexID % 6;
  vec2 step = vec2(point == 1 || point == 2 || point == 4 ? 1 : 0, point == 2 || point == 4 || point == 5 ? 1 : 0);
  part = (vec2(cell % int(cells.x), cell / int(cells.x)) + step) / cells;
  // Bayangannya dilebihkan, supaya tepinya bisa dihaluskan di fragment shader.
  part = (part - 0.5) * (1.0 + 0.3 * shadow) + 0.5;
  vec2 q = area.xy + part * area.zw;
  at = q / paper;

  // Melengkung tanpa memanjang: jaraknya di sepanjang kertas tetap.
  float s = dot(q, fold) - start;
  float angle = 0.0;
  float height = 0.0;
  if (s > 0.0) {
    vec2 gone = vec2(0.0);
    for (int i = 0; i < 5; i++) {
      float a = turned(s * NODES[i]);
      gone += SHARES[i] * vec2(cos(a), sin(a));
    }
    gone *= s;
    q += fold * (gone.x - s);
    height = gone.y;
    angle = turned(s);
  }
  float wave = at.y * 3.4 + at.x * 1.6 - phase;
  height += bend * paper.y * sin(wave);
  slope = vec3(-sin(angle) * fold, cos(angle));
  slope.xy -= bend * cos(wave) * vec2(1.6 * paper.y / paper.x, 3.4);

  vec3 world = corner + across * q.x + along * q.y + facing * height;
  seen = dot(across * slope.x + along * slope.y + facing * slope.z, eye - world);
  lift = max(0.0, dot(world - wallAt, wallFacing));
  if (shadow > 0.0) {
    // Jatuh ke dinding, menjauhi jendela di kanan atas.
    world += -wallFacing * lift + vec3(-0.3, 0.34, 0.0) * lift;
    lift /= paper.y;
  }
  float w = 1.0 - world.z / eye.z;
  vec2 screen = eye.xy * w + world.xy - eye.xy - frame.xy * w;
  gl_Position = vec4(screen.x * 2.0 / frame.z - w, w - screen.y * 2.0 / frame.w, 0.0, w);
}`;

/** `kind`: 0 kertas polos, 1 gambar atau tulisan, 2 foto kepalanya. */
const FRAGMENT = `precision highp float;
uniform sampler2D art;
uniform sampler2D wide;
uniform sampler2D tall;
uniform vec4 source;
uniform vec4 wideArea;
uniform vec4 tallArea;
uniform vec2 weights;
uniform vec4 shade;
uniform float kind;
uniform float alpha;
uniform float loose;
uniform float shadow;
uniform vec3 tint;
in vec2 part;
in vec2 at;
in vec3 slope;
in float lift;
in float seen;
out vec4 color;

/** Foto di titik pemandangan p, dan apakah titik itu ada di fotonya. */
vec4 look(sampler2D photo, vec4 spot, vec2 p) {
  vec2 uv = (p - spot.xy) / spot.zw;
  vec2 inside = smoothstep(-0.004, 0.004, min(uv, 1.0 - uv));
  return vec4(texture(photo, clamp(uv, 0.0, 1.0)).rgb, inside.x * inside.y);
}

void main() {
  if (shadow > 0.0) {
    // Makin jauh kertasnya dari dinding, makin lembut dan makin pudar.
    float blur = min(0.14, 0.012 + lift * 0.34);
    vec2 edge = smoothstep(-blur, blur, min(part, 1.0 - part));
    float dark = mix(0.24, 0.5, smoothstep(0.0, 0.08, lift)) / (1.0 + lift);
    color = vec4(vec3(0.02, 0.1, 0.16) * dark, dark) * edge.x * edge.y;
    return;
  }
  if (loose < 0.5 && (min(at.x, at.y) < 0.0 || max(at.x, at.y) > 1.0) && kind > 0.5) discard;
  if (seen < 0.0 && kind > 0.5) discard;

  vec2 uv = source.xy + part * source.zw;
  vec4 paint = vec4(1.0);
  if (kind > 1.5) {
    vec4 a = look(wide, wideArea, uv), b = look(tall, tallArea, uv);
    vec2 share = max(weights * vec2(a.a, b.a), weights * 0.0001);
    paint.rgb = (a.rgb * share.x + b.rgb * share.y) / max(share.x + share.y, 0.00001);
    // Langit yang dibuat lebih tua di belakang tulisannya. Sama dengan .sheet-view di aero.css.
    float reached = (shade.z > 0.5 ? part.x : part.y) / shade.x;
    float deep = shade.y * clamp((1.0 - reached) / 0.38, 0.0, 1.0);
    if (shade.z > 0.5) deep *= clamp((0.84 - part.y) / 0.1, 0.0, 1.0);
    paint.rgb = mix(paint.rgb, vec3(4.0, 48.0, 128.0) / 255.0, deep * shade.w);
  } else if (kind > 0.5) {
    paint = texture(art, uv);
  }

  // Bagian dalam lengkungnya makin teduh. Kertas yang rata tidak berubah warnanya.
  vec3 n = normalize(slope);
  float light = mix(0.6, 1.0, smoothstep(-0.25, 1.0, n.z + 0.16 * n.x));
  // Kertas foto yang mengilap: pita terang yang bergeser mengikuti lengkungnya.
  const vec3 WINDOW = vec3(0.12, -0.42, 0.9);
  float gloss = pow(max(0.0, dot(n, WINDOW)), 60.0) - pow(WINDOW.z, 60.0);
  if (seen < 0.0) light = mix(0.8, 0.98, smoothstep(0.0, -0.5, n.z));
  else paint.rgb += paint.a * 0.15 * max(0.0, gloss);
  paint.rgb = clamp(paint.rgb * light, 0.0, paint.a) * tint;
  color = paint * alpha;
}`;

/**
 * `poster`: hanya ada di posternya, jadi memudar. `page`: hanya ada di halamannya, jadi muncul. `jumps`: pindah
 * ke baris lain, jadi hilang sebentar di tengah jalan supaya tidak bertumpuk dengan kata lain.
 */
export type Shown = 'poster' | 'page' | 'jumps';

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const seen = {
  poster: (share: number) => clamp(1 - share * 3.2),
  page: (share: number) => clamp((share - 0.55) / 0.35),
  jumps: (share: number) => clamp((Math.abs(2 * share - 1) - 0.55) / 0.4),
};

/** Satu bagian isi kertasnya: letaknya di poster, dan letaknya di halamannya. Satuannya piksel CSS poster. */
export interface Piece {
  /** Gambar yang dipakai. `photo`: foto kepalanya, dan `source` dalam satuan pemandangannya. */
  art: string;
  from: Box;
  to: Box;
  source: Box;
  sourceTo?: Box;
  /** Bagian yang tidak selalu terlihat (lihat `seen`). */
  shown?: Shown;
  /** Boleh melewati tepi kertas: selotipnya. */
  loose?: boolean;
  cells?: readonly [columns: number, rows: number];
}

/** Bagian foto kepala: kedua potongannya, dan yang dipakai di poster dan di halaman (`wide` lalu `tall`). */
export interface PhotoMix {
  wideArea: Box;
  tallArea: Box;
  from: readonly [number, number];
  to: readonly [number, number];
  /** Panjang dan pekat langit yang dibuat lebih tua, dan arahnya: 1 dari kiri, 0 dari atas. */
  shade: readonly [reach: number, strength: number, across: number];
}

export interface Print {
  /** Ukuran kertasnya di dinding, dan tingginya sebagai halaman. */
  size: { width: number; height: number; landed: number };
  pieces: readonly Piece[];
  photo: PhotoMix;
}

const four = ({ left, top, width, height }: Box) => [left, top, width, height] as const;

/** Kertas yang bisa melengkung. Semua isinya digambar di permukaan yang sama. `null` tanpa WebGL2. */
export async function createPaper(canvas: HTMLCanvasElement) {
  const shader = await createShaderSoon(canvas, FRAGMENT, VERTEX);
  if (!shader) return null;
  const vector = (name: string, value: Vector) => shader.set(name, ...value);

  function patch(area: Box, cells: readonly [number, number]): void {
    shader!.set('area', ...four(area));
    shader!.set('cells', ...cells);
    shader!.draw(cells[0] * cells[1] * 6);
  }

  return {
    image: shader.image,

    /**
     * `frame`: bagian jendela yang ditutupi kanvasnya. `wall`: kertasnya saat menempel di dinding.
     * `lean`: arah lengkungnya, -1 ke kiri bawah sampai 1 ke kanan bawah.
     */
    draw(print: Print, room: Room, frame: Box, wall: Pose, pose: Pose, lean: number, phase: number, tint: Color): void {
      const { k } = room;
      const [width, height] = [print.size.width, print.size.height * pose.stretch];
      const corner = ({ center, right, down }: Pose, tall: number): Vector =>
        [0, 1, 2].map((i) => center[i]! - (right[i]! * width) / 2 - (down[i]! * tall) / 2) as unknown as Vector;
      vector('corner', corner(pose, height));
      vector('across', pose.right);
      vector('along', pose.down);
      vector('facing', pose.normal);
      vector('wallAt', wall.center);
      vector('wallFacing', wall.normal);
      vector('eye', [2440 * k + room.x, 1200 * k + room.y, 3855 * k]);
      vector('tint', tint);
      shader.set('frame', ...four(frame));
      shader.set('paper', width, height);
      shader.set('curl', pose.curl);
      shader.set('bend', pose.bend);
      shader.set('phase', phase);

      // Lipatannya miring ke arah penunjuk, dan ujung terjauhnya yang paling melengkung.
      const angle = lean * 0.8;
      const [x, y] = [Math.sin(angle), Math.cos(angle)];
      const reach = pose.reach * print.size.height * (1 + 0.25 * Math.abs(lean));
      shader.set('fold', x, y);
      shader.set('reach', reach);
      shader.set('start', Math.max(0, x) * width + y * height - reach);

      shader.set('kind', 0);
      shader.set('loose', 0);
      shader.set('alpha', 1);
      const whole: Box = { left: 0, top: 0, width, height };
      shader.clear();
      shader.set('shadow', 1);
      patch(whole, [24, 32]);
      shader.set('shadow', 0);
      patch(whole, [24, 32]);

      const { share } = pose;
      for (const { art, from, to, source, sourceTo, shown, loose, cells } of print.pieces) {
        const alpha = shown ? seen[shown](share) : 1;
        const area = between(from, to, share);
        if (alpha === 0 || area.top > height) continue;
        shader.set('alpha', alpha);
        shader.set('loose', Number(loose ?? false));
        shader.set('source', ...four(sourceTo ? between(source, sourceTo, share) : source));
        if (art === 'photo') {
          const { photo } = print;
          shader.set('kind', 2);
          shader.set('wideArea', ...four(photo.wideArea));
          shader.set('tallArea', ...four(photo.tallArea));
          shader.set('weights', ...([0, 1].map((i) => photo.from[i]! * (1 - share) + photo.to[i]! * share) as [number, number]));
          shader.set('shade', ...photo.shade, 1 - share);
        } else {
          shader.set('kind', 1);
          shader.show('art', art);
        }
        patch(area, cells ?? [3, 2]);
      }
    },
  };
}
