import { sunOver, type View } from '../lib/globe';
import { onPhone } from './on-phone';

export interface Globe {
  draw(view: View, time: Date): void;
}

/** Jari-jari bola dibanding setengah kanvas. Sisanya untuk cahaya di tepinya. */
export const GLOBE_RADIUS = 0.86;

const VERTEX = `
attribute vec2 corner;
varying vec2 at;
void main() { at = corner; gl_Position = vec4(corner, 0.0, 1.0); }`;

// Foto satelit dibungkus ke bola, disinari matahari menurut jam sebenarnya, lalu diberi pantulan kaca.
// Di sisi malam yang terlihat lampu kotanya. Saat didekatkan, Indonesia memakai foto yang lebih tajam:
// NEAR adalah letak dan ukurannya di peta (bujur 94 sampai 142, lintang 10 sampai -20).
const FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D map;
uniform sampler2D lights;
uniform sampler2D region;
uniform vec2 view;
uniform float zoom;
uniform vec3 noon;
uniform float pixel;
const vec3 AIR = vec3(0.35, 0.75, 1.0);
const vec4 NEAR = vec4(274.0 / 360.0, 80.0 / 180.0, 48.0 / 360.0, 30.0 / 180.0);
void main() {
  vec2 q = at / ${GLOBE_RADIUS};
  float r = length(q);
  float inside = smoothstep(1.0 + pixel, 1.0 - pixel, r);
  float halo = exp(-max(r - 1.0, 0.0) * 13.0) * 0.8 * smoothstep(1.0 / ${GLOBE_RADIUS}, 1.0, r);
  vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r)));
  float s = sin(view.y), c = cos(view.y);
  vec2 p = q / zoom;
  float up = sqrt(max(0.0, 1.0 - dot(p, p)));
  vec3 w = vec3(p.x, p.y * c + up * s, up * c - p.y * s);
  vec2 uv = vec2(fract((view.x + atan(w.x, w.z)) / 6.2831853 + 0.5), 0.5 - asin(clamp(w.y, -1.0, 1.0)) / 3.1415927);
  vec2 b = (uv - NEAR.xy) / NEAR.zw;
  vec2 edge = smoothstep(0.0, 0.08, b) * (1.0 - smoothstep(0.92, 1.0, b));
  float near = edge.x * edge.y * smoothstep(1.0, 3.0, zoom);
  vec3 ground = mix(texture2D(map, uv).rgb, texture2D(region, vec2(b.x, b.y * 0.5)).rgb, near);
  float towns = mix(texture2D(lights, uv).r, texture2D(region, vec2(b.x, 0.5 + b.y * 0.5)).r, near);
  vec3 earth = pow(ground, vec3(0.74)) * 1.12;
  earth /= 1.0 + max(0.0, max(earth.r, max(earth.g, earth.b)) - 0.72) * 0.9;
  earth = mix(vec3(dot(earth, vec3(0.3, 0.59, 0.11))), earth, 1.35);
  vec3 sun = normalize(vec3(-0.45, 0.6, 0.7));
  float day = smoothstep(-0.14, 0.2, dot(w, noon));
  vec3 dark = earth * vec3(0.2, 0.31, 0.56) + vec3(1.0, 0.76, 0.42) * pow(towns, 1.4) * 2.2;
  vec3 color = mix(dark, earth * clamp(dot(n, sun) * 0.75 + 0.42, 0.0, 1.15), day);
  color = mix(color, vec3(0.42, 0.78, 1.0) * (0.45 + 0.55 * day), pow(1.0 - n.z, 2.6) * 0.85);
  float gloss = smoothstep(0.02, -0.02, length((q - vec2(0.0, 0.52)) / vec2(0.76, 0.42)) - 1.0);
  color = mix(color, vec3(0.93, 0.98, 1.0), gloss * (0.1 + 0.42 * smoothstep(0.1, 0.95, q.y)));
  color += pow(max(reflect(-sun, n).z, 0.0), 60.0) * 0.3;
  gl_FragColor = vec4(color * inside + AIR * halo * (1.0 - inside), max(inside, halo));
}`;

async function load(source: string): Promise<TexImageSource> {
  const image = new Image();
  image.src = source;
  await image.decode();
  // Diurai di belakang layar, jadi mengirimnya ke kartu grafis tidak menahan halamannya.
  return 'createImageBitmap' in window ? createImageBitmap(image).catch(() => image) : image;
}

const frame = () => new Promise((done) => requestAnimationFrame(done));

/** Peta siang, peta lampu kota, dan Indonesia dari dekat. */
function loadMaps(canvas: HTMLCanvasElement): Promise<TexImageSource[]> {
  const { texture = '', textureSmall = texture, lights = '', region = '' } = canvas.dataset;
  const small = onPhone.matches;
  return Promise.all([small ? textureSmall : texture, lights, region].map(load));
}

async function link(gl: WebGLRenderingContext): Promise<WebGLProgram | null> {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  const background = gl.getExtension('KHR_parallel_shader_compile');
  while (background && !gl.isContextLost() && !gl.getProgramParameter(program, background.COMPLETION_STATUS_KHR)) await frame();
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Menyiapkan bola dunia. `null` jika browser tidak bisa menggambarnya atau petanya gagal dimuat. */
export async function createGlobe(canvas: HTMLCanvasElement): Promise<Globe | null> {
  const gl = canvas.getContext('webgl');
  const program = gl && (await link(gl));
  const maps = program && (await loadMaps(canvas).catch(() => null));
  if (!gl || !program || !maps) return null;

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  for (const [unit, name] of ['map', 'lights', 'region'].entries()) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, maps[unit]!);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    // Peta dunia bersambung di garis tanggal. Potongan Indonesia tidak, dan ukurannya bebas.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, name === 'region' ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
    // Satu peta per bingkai.
    await frame();
  }

  const viewAt = gl.getUniformLocation(program, 'view');
  const zoomAt = gl.getUniformLocation(program, 'zoom');
  const noonAt = gl.getUniformLocation(program, 'noon');
  const pixelAt = gl.getUniformLocation(program, 'pixel');
  const radians = (degrees: number) => (degrees * Math.PI) / 180;

  return {
    draw({ lon, lat, zoom = 1 }, time) {
      // Ketajaman mengikuti ukuran kanvas di layar, paling banyak dua kali.
      const size = Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio, 2));
      if (canvas.width !== size) canvas.width = canvas.height = size;
      gl.viewport(0, 0, size, size);
      gl.uniform2f(viewAt, radians(lon), radians(lat));
      gl.uniform1f(zoomAt, zoom);
      const sun = sunOver(time);
      const [height, east] = [radians(sun.lat), radians(sun.lon - lon)];
      gl.uniform3f(noonAt, Math.cos(height) * Math.sin(east), Math.sin(height), Math.cos(height) * Math.cos(east));
      gl.uniform1f(pixelAt, 2.5 / (size * GLOBE_RADIUS));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
