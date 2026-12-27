import { createDrape, ROWS } from '../lib/curtain';
import { LAMP, SCREEN, type Mood } from '../lib/daylight';
import { BEFORE_WINDOW, type Hanging, type Opening } from '../lib/photo';
import { createShaderSoon, NOISE } from './shader';

/** Lebar tiap sisi kainnya, dalam bagian lebar jendela: terkumpul di pinggir, dan tertutup (sedikit bertumpuk). */
const [GATHERED, CLOSED] = [0.148, 0.506];

// `folds`: lipatan kain dari foto gorden. `drape`: seberapa tertutup kainnya di tiap ketinggian.
// `front`: benda di depannya, dan kacanya di belakangnya. `p` adalah letak dalam piksel foto meja.
const FRAGMENT = `precision highp float;
uniform sampler2D folds;
uniform sampler2D front;
uniform highp sampler2D drape;
uniform vec2 size;
uniform vec2 from;
uniform vec2 span;
uniform vec4 rail;
uniform vec4 sides;
uniform vec2 bulb;
uniform float time;
uniform float breeze;
uniform vec3 bounce;
uniform vec3 room;
uniform vec3 lamp;
uniform vec3 glow;
uniform vec3 skyTop;
uniform vec3 skyLow;
uniform vec3 land;
out vec4 color;
${NOISE}
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }

void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  vec4 before = textureLod(front, at, 0.0);
  if (before.a < 0.004) {
    color = vec4(0.0);
    return;
  }
  vec2 p = at * span + from;
  float top = mix(rail.y, rail.w, (p.x - rail.x) / (rail.z - rail.x));
  if (p.y < top) {
    color = vec4(0.0);
    return;
  }
  float down = clamp((p.y - top) / (1190.0 - top), 0.0, 1.0);
  float shut = textureLod(drape, vec2((down * ${ROWS - 1}.0 + 0.5) / ${ROWS}.0, 0.5), 0.0).r;

  float left = sides.x + sides.y * p.y, right = sides.z + sides.w * p.y;
  float wide = right - left;
  float s = (p.x - left) / wide;
  float side = step(0.5, s);
  float q = mix(s, 1.0 - s, side);
  // Angin kecil: ujung bawahnya bergerak paling jauh, dan kedua sisinya tidak seirama.
  float air = (noise(vec2(time * 0.35 + side * 40.0, 2.0)) - 0.5) + 0.5 * (noise(vec2(time * 0.9 + side * 70.0, down * 1.5)) - 0.5);
  float edge = mix(${GATHERED}, ${CLOSED}, shut) + air * breeze * 0.016 * down * down;
  edge = min(edge, ${CLOSED} + 0.012 * (1.0 - side));
  // Kain yang terkumpul melebar sedikit ke bawah.
  edge += (1.0 - shut) * 0.02 * smoothstep(0.0, 1.0, down);
  float t = q / edge;
  float pixel = span.x / size.x / wide;

  // Lipatannya: makin terkumpul makin rapat dan makin dalam.
  float along = t * 1.62 + side * 0.31 + 0.012 * sin(down * 5.0 + side * 2.0) + air * breeze * 0.05 * down * t;
  float f = 1.0 - abs(1.0 - mod(along, 2.0));
  float lod = max(0.0, log2(1.62 * 640.0 * pixel / edge));
  float deep = pow(textureLod(folds, vec2(clamp(f, 0.004, 0.99), mix(0.04, 0.96, down)), lod).r * 1.5, 2.2);
  float tight = 1.0 - clamp(shut, 0.0, 1.0);
  float fold = pow(max(deep, 0.02), mix(1.0, 1.7, tight));

  // Cahaya dari luar yang menembus kainnya, dengan bayangan kusen di belakangnya.
  float glass = textureLod(front, at, 4.6).r / max(0.05, textureLod(front, at, 4.6).a);
  float sky = smoothstep(660.0, 430.0, p.y);
  vec3 outside = mix(linear(land) * vec3(0.16, 0.3, 0.09), linear(mix(skyTop, skyLow, smoothstep(from.y, 470.0, p.y))), sky);
  vec3 through = outside * glass * mix(0.16, 0.74, shut) * mix(0.72, 1.08, clamp(deep, 0.0, 1.3));

  // Dari dalam: cahaya yang memantul di ruangan, lampu ruangan, lampu meja, dan layar monitornya.
  float reach = length((p - bulb) * vec2(1.0, 0.8)) / 520.0;
  vec3 inside = bounce * 0.52 + room * 0.62 + lamp * 0.62 / (1.0 + reach * reach * 1.7) + glow * 0.4 * smoothstep(-300.0, 700.0, p.y);
  vec3 light = inside * fold + through;
  // Di bawah rel atau kerainya selalu lebih gelap.
  light *= mix(0.5, 1.0, smoothstep(0.0, 150.0, p.y - top));
  // Bersandar ke meja, dan kelim di tepi dalamnya.
  light *= mix(0.72, 1.0, smoothstep(0.0, 70.0, 1185.0 - p.y - (p.x - 2000.0) * -0.14));
  float hem = (edge - q) * wide;
  light *= 1.0 - 0.16 * smoothstep(3.5, 0.0, abs(hem - 26.0)) - 0.2 * smoothstep(7.0, 0.0, hem);

  // Sama dengan expose() di src/lib/daylight.ts.
  light = pow(min(1.12 * (1.0 - exp(-1.25 * light)), 1.0), vec3(1.0 / 2.2));
  float weave = (noise(p * vec2(0.9, 0.35)) - 0.5) * 0.02 + (hash(p + 3.0) - 0.5) * 0.022;
  vec3 cloth = vec3(0.945, 0.94, 0.915) * light * (1.0 + weave);

  float inner = smoothstep(edge + pixel, edge - pixel, q) * smoothstep(-pixel, pixel, q);
  // Bayangannya di kusen, tidak di kacanya.
  float shadow = 0.42 * exp(-max(0.0, q - edge) * wide / 34.0) * (1.0 - textureLod(front, at, 0.0).r) * step(0.0, q);
  float share = before.a;
  color = vec4(cloth * inner, inner + shadow * (1.0 - inner)) * share;
}`;

/** Alfa: tempat kainnya terlihat, tidak tertutup benda di depannya. Merah: kaca di belakangnya. */
function drawFront({ area }: Hanging, { panes, lamp }: Opening, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  const context = canvas.getContext('2d')!;
  context.scale(width / area.width, height / area.height);
  context.translate(-area.x, -area.y);
  const trace = (shapes: Opening['panes']) => {
    context.beginPath();
    for (const shape of shapes) {
      shape.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
      context.closePath();
    }
  };
  context.fillStyle = '#000';
  context.fillRect(area.x, area.y, area.width, area.height);
  context.globalCompositeOperation = 'destination-out';
  for (const shape of BEFORE_WINDOW) {
    trace([shape]);
    context.fill();
  }
  // Tepi kacanya mengikuti benda di depannya lebih teliti, jadi semua kaca tertutup sampai habis.
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = context.strokeStyle = '#f00';
  context.lineJoin = 'round';
  context.lineWidth = 5;
  trace(panes);
  context.fill();
  context.stroke();
  context.globalCompositeOperation = 'destination-out';
  if (lamp) {
    trace(lamp);
    context.fill('evenodd');
  }
  return canvas;
}

/** Yang dibutuhkan untuk satu gambar. */
export interface CurtainLight {
  mood: Mood;
  lamp: number;
  screen: number;
  seconds: number;
  wind: number;
}

/** Gorden di depan jendela meja komputernya. `null` tanpa WebGL2. */
export async function createCurtain(canvas: HTMLCanvasElement, folds: HTMLImageElement, hanging: Hanging, opening: Opening) {
  const shader = await createShaderSoon(canvas, FRAGMENT);
  if (!shader) return null;
  const { area, rail, sides, bulb } = hanging;
  shader.image('folds', folds);
  shader.set('from', area.x, area.y);
  shader.set('span', area.width, area.height);
  shader.set('rail', ...rail[0], ...rail[1]);
  shader.set('sides', ...sides[0], ...sides[1]);
  shader.set('bulb', ...bulb);
  const drape = createDrape();
  let width = 0;

  return {
    drape,

    draw({ mood, lamp, screen, seconds, wind }: CurtainLight): void {
      const wanted = Math.min(1300, Math.round(canvas.offsetWidth * Math.min(devicePixelRatio, 2)));
      if (wanted && wanted !== width) {
        width = wanted;
        canvas.width = width;
        canvas.height = Math.round((width * area.height) / area.width);
        shader.image('front', drawFront(hanging, opening, canvas.width, canvas.height), true);
        shader.set('size', canvas.width, canvas.height);
      }
      if (!width) return;
      for (const name of ['bounce', 'room', 'skyTop', 'skyLow', 'land'] as const) shader.set(name, ...mood[name]);
      shader.set('lamp', ...LAMP.map((value) => value * lamp));
      shader.set('glow', ...SCREEN.map((value) => value * screen));
      shader.set('time', seconds);
      shader.set('breeze', wind);
      shader.field('drape', ROWS, 1, drape.shut as Float32Array);
      shader.draw();
    },
  };
}
