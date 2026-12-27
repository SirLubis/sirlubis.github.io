import { LAMP, SCREEN, type Mood } from '../lib/daylight';
import { createShader } from './shader';

// Peta cahaya: empat gambar abu-abu dalam satu berkas, dibuat scripts/ruang. Tiap gambar memuat
// terangnya ruangan jika hanya satu sumber cahaya yang menyala.
const FRAGMENT = `precision highp float;
uniform sampler2D map;
uniform vec2 size;
uniform vec3 daylight;
uniform vec3 bounce;
uniform vec3 room;
uniform vec3 lamp;
uniform vec3 glow;
out vec4 color;

float source(vec2 at, vec2 tile) {
  vec2 edge = 1.0 / vec2(textureSize(map, 0));
  return pow(texture(map, (clamp(at, edge, 1.0 - edge) + tile) * 0.5).r, 2.2);
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  float sun = source(at, vec2(0, 0));
  vec3 light = sun * daylight + (1.0 - sun) * bounce + source(at, vec2(1, 0)) * room
    + source(at, vec2(0, 1)) * lamp + source(at, vec2(1, 1)) * glow;
  // Sama dengan expose() di src/lib/daylight.ts.
  light = pow(min(1.12 * (1.0 - exp(-1.25 * light)), 1.0), vec3(1.0 / 2.2));
  // Butiran halus, supaya cahaya yang redup tidak tampak bergaris.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  color = vec4(light + grain / 170.0, 1.0);
}`;

/** Cahaya ruangan, dikalikan ke foto meja dan semua benda di atasnya. `null` tanpa WebGL2. */
export function createLight(canvas: HTMLCanvasElement, map: HTMLImageElement) {
  const shader = createShader(canvas, FRAGMENT);
  if (!shader) return null;
  canvas.width = map.naturalWidth / 2;
  canvas.height = map.naturalHeight / 2;
  shader.image('map', map);
  shader.set('size', canvas.width, canvas.height);

  return {
    /** `lamp` dan `screen`: 0 padam, 1 menyala. */
    draw({ window, bounce, room }: Mood, lamp: number, screen: number): void {
      shader.set('daylight', ...window);
      shader.set('bounce', ...bounce);
      shader.set('room', ...room);
      shader.set('lamp', ...LAMP.map((value) => value * lamp));
      shader.set('glow', ...SCREEN.map((value) => value * screen));
      shader.draw();
    },
  };
}
