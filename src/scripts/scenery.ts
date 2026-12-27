import type { Mood } from '../lib/daylight';
import type { Opening } from '../lib/photo';
import type { Weather } from '../lib/weather';
import { createShaderSoon, NOISE } from './shader';

// `view` dua gambar bertumpuk: pohon dan gedung, lalu merah bentuknya, hijau awan, biru lampu kota.
// `p` di seluruh shader ini adalah letak dalam piksel foto meja.
const FRAGMENT = `precision highp float;
uniform sampler2D view;
uniform sampler2D panes;
uniform vec2 size;
uniform float grain;
uniform vec2 from;
uniform vec2 span;
uniform vec2 moonAt;
uniform float time;
uniform vec3 skyTop;
uniform vec3 skyLow;
uniform vec3 cloud;
uniform vec3 land;
uniform float night;
uniform float phase;
uniform float cloudy;
uniform float fog;
uniform float rain;
uniform float snow;
uniform float sun;
uniform float wind;
uniform float flash;
uniform float strike;
out vec4 color;
${NOISE}
float layers(vec2 p) {
  float sum = 0.0, share = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += share * noise(p);
    p = p * 2.03 + 17.0;
    share *= 0.5;
  }
  return sum;
}
// Tingkat ketajamannya dihitung sendiri. Kalau tidak, program ini jauh lebih lama disiapkan di Windows.
vec4 top(vec2 at, float soft) {
  return textureLod(view, vec2(at.x, clamp(at.y, 0.001, 0.998) * 0.5), grain + soft);
}
vec4 low(vec2 at, float soft) {
  return textureLod(view, vec2(at.x, 0.5 + clamp(at.y, 0.002, 0.999) * 0.5), grain + soft);
}

// Bulan: bagian yang terang mengikuti umurnya, dan cahayanya menyebar sedikit di sekelilingnya.
vec3 moon(vec3 sky, vec2 p) {
  vec2 d = (p - moonAt) / 31.0;
  float far = length(d);
  float turn = cos(phase * 6.28318);
  float edge = turn * sqrt(max(0.0, 1.0 - d.y * d.y));
  float lit = smoothstep(-0.07, 0.07, phase < 0.5 ? d.x - edge : -d.x - edge);
  float seas = 0.8 + 0.4 * noise(d * 2.1 + 7.0) * noise(d * 1.3 + 3.0);
  float up = smoothstep(0.55, 0.95, night) * (1.0 - cloudy);
  sky += vec3(0.75, 0.82, 1.0) * exp(-far * 0.75) * 0.12 * (1.0 - turn) * up;
  return mix(sky, vec3(0.98, 0.95, 0.86) * seas, smoothstep(1.03, 0.97, far) * lit * up);
}

// Satu lapis garis hujan. Makin besar ukurannya, makin dekat ke jendela.
float streaks(vec2 p, float wide, float speed, float seed) {
  p.x += p.y * (0.05 + 0.3 * wind);
  float column = floor(p.x / wide);
  float y = p.y / (wide * 24.0) - time * speed * (0.85 + 0.3 * hash(vec2(column, seed + 3.0))) + 9.0 * hash(vec2(column, seed));
  vec2 f = vec2(fract(p.x / wide) - 0.5, fract(y));
  float on = step(hash(vec2(column, floor(y) + seed)), 0.12 + 0.4 * rain);
  return on * smoothstep(0.3, 0.05, abs(f.x)) * smoothstep(0.0, 0.7, f.y) * smoothstep(1.0, 0.86, f.y);
}

float flakes(vec2 p, float wide, float speed, float seed) {
  p.x -= time * wind * speed * 0.7 + sin(time * 0.7 + p.y * 0.006 + seed) * wide * 0.35;
  p.y -= time * speed;
  vec2 cell = floor(p / wide);
  vec2 spot = vec2(hash(cell + seed), hash(cell + seed + 31.0)) * 0.56 + 0.22;
  float r = 0.07 + 0.11 * hash(cell + seed + 7.0);
  return step(hash(cell + seed + 13.0), 0.62 * snow) * smoothstep(r, r * 0.3, length(fract(p / wide) - spot));
}

// Yang terlihat dari jendela di titik \`at\`. \`soft\`: seberapa kabur, karena kacanya basah.
vec3 outside(vec2 at, float soft) {
  vec2 p = at * span + from;
  vec3 far = mix(skyTop, skyLow, smoothstep(from.y, 500.0, p.y));

  vec2 cell = floor(p / 21.0);
  vec2 spot = vec2(hash(cell), hash(cell + 41.0)) * 0.7 + 0.15;
  float bright = pow(hash(cell + 17.0), 7.0);
  float star = smoothstep(1.9, 0.2, length(fract(p / 21.0) - spot) * 21.0) * bright;
  star *= 0.72 + 0.28 * sin(time * (1.0 + 2.0 * hash(cell + 5.0)) + 40.0 * hash(cell + 9.0));
  far += star * smoothstep(0.75, 1.0, night) * smoothstep(420.0, 160.0, p.y) * (1.0 - cloudy);

  far = moon(far, p);

  // Awannya bergeser sangat pelan, dan berbalik arah di tepi gambarnya.
  float drift = 1.0 - abs(mod(at.x + time * (0.0011 + 0.004 * wind), 2.0) - 1.0);
  far = mix(far, cloud, low(vec2(drift, at.y), soft).g * (1.0 - cloudy * cloudy));

  // Matahari yang menyengat, sedikit di luar tepi atas jendela.
  if (sun > 0.0) {
    vec2 d = (p - vec2(from.x + span.x * 0.6, from.y - 40.0)) / vec2(span.x * 0.5, 460.0);
    far += sun * (1.0 - night) * vec3(1.0, 0.86, 0.56) * exp(-length(d) * 2.1) * 0.85;
  }

  if (cloudy > 0.0) {
    // Awan mendung: berlapis di atas, makin rapat dan rata ke arah cakrawala.
    float up = clamp((520.0 - p.y) / 700.0, 0.0, 2.4);
    vec2 q = vec2((p.x - 2400.0) * 0.0016 / (0.45 + up), 1.9 / (0.35 + up)) + vec2(time * (0.006 + 0.03 * wind), 0.0);
    float lump = layers(q * vec2(1.3, 1.7) + layers(q * 2.1 + 3.0) * 0.8);
    vec3 sheet = cloud * mix(0.66, 1.12, smoothstep(0.2, 0.78, lump));
    float x = from.x + span.x * (0.18 + 0.6 * hash(vec2(strike, 3.0)));
    sheet += flash * vec3(0.62, 0.68, 0.95) * (0.28 + 0.9 * exp(-abs(p.x - x) / 420.0)) * (0.5 + lump);
    float gap = 0.95 - cloudy * (0.75 + 0.45 * cloudy);
    float cover = smoothstep(gap, gap + 0.24, lump);
    far = mix(far, sheet, cover * min(1.0, cloudy * 2.0));
    if (flash > 0.02) {
      float path = x + (layers(vec2(p.y * 0.0052, strike)) - 0.5) * 620.0 + (noise(vec2(p.y * 0.05, strike + 9.0)) - 0.5) * 44.0;
      float d = abs(p.x - path);
      float down = smoothstep(470.0, 380.0, p.y);
      far += flash * down * (vec3(1.0, 0.97, 1.0) * smoothstep(3.6, 0.8, d) + vec3(0.5, 0.58, 1.0) * exp(-d * 0.045) * 0.42);
    }
  }

  // Makin dekat pohonnya, makin besar goyangnya. Gedung dan bukit di kejauhan diam.
  float near = smoothstep(300.0, 760.0, p.y);
  float gust = (0.55 + 0.45 * sin(time * 0.42 + sin(time * 0.19) * 2.0)) * (0.6 + 1.6 * wind);
  float pace = 1.0 + 0.8 * wind;
  vec2 branch = vec2(noise(p * 0.006 + vec2(time * 0.4 * pace, 0.0)), noise(p * 0.006 + vec2(9.0, time * 0.34 * pace))) - 0.5;
  vec2 leaf = vec2(noise(p * 0.028 + vec2(time * 1.2 * pace, 3.0)), noise(p * 0.028 + vec2(5.0, time * 1.05 * pace))) - 0.5;
  vec2 sway = at + (branch * vec2(26.0, 10.0) + leaf * vec2(8.0, 6.0)) * gust * near / span;
  // Udara yang bergetar karena panas, di atas pohon yang jauh.
  sway.x += sun * (noise(vec2(p.x * 0.02, p.y * 0.05 - time * 1.8)) - 0.5) * 5.0 * smoothstep(120.0, 260.0, p.y) * (1.0 - near) / span.x;
  float shape = low(sway, soft).r;
  vec3 leaves = top(sway, soft).rgb;
  vec3 ground = leaves * land;
  // Salju di bagian atas daun, yang di fotonya paling terang.
  float cap = smoothstep(0.2, 0.62, dot(leaves, vec3(0.3, 0.6, 0.1)) + 0.25 * noise(p * 0.05));
  ground = mix(ground, vec3(0.93, 0.97, 1.03) * dot(land, vec3(0.33)) * (0.72 + 0.4 * leaves.g), cap * snow * 0.86);
  ground *= 1.0 + flash * 1.1;
  // Kabut dan tirai hujan: makin jauh, makin pudar.
  float mist = fog * mix(0.3, 0.97, smoothstep(820.0, 240.0, p.y)) * (0.86 + 0.28 * noise(vec2(p.x * 0.0016 - time * 0.03, p.y * 0.004)));
  far = mix(far, ground, shape);
  far = mix(far, mix(skyLow, cloud, 0.4) * (0.97 + 0.4 * flash), min(1.0, mist));

  float blink = 0.8 + 0.2 * noise(vec2(p.x * 0.05 + p.y * 0.03, time * 0.9));
  // Hanya di gedung dan pohon: pemampatan gambarnya membocorkan tepi awan ke warna lampunya.
  vec4 here = low(at, soft);
  far += here.b * smoothstep(0.35, 0.85, here.r) * vec3(1.0, 0.77, 0.47) * night * blink * (1.0 - 0.6 * fog);

  float level = dot(skyLow, vec3(0.3, 0.6, 0.1));
  if (rain > 0.0) {
    float fall = streaks(p, 5.0, 3.1, 1.0) * 0.34 + streaks(p + 300.0, 8.0, 2.6, 5.0) * 0.42 + streaks(p + 700.0, 15.0, 2.2, 9.0) * 0.4;
    far = mix(far, vec3(0.86, 0.93, 1.0) * (0.16 + 0.95 * level) + 0.4 * flash, fall * (0.4 + 0.5 * rain));
  }
  if (snow > 0.0) {
    float fall = flakes(p, 26.0, 44.0, 1.0) * 0.75 + flakes(p, 44.0, 74.0, 5.0) * 0.9 + flakes(p, 84.0, 128.0, 9.0);
    far = mix(far, vec3(0.97, 0.985, 1.0) * (0.3 + 0.76 * level), min(1.0, fall) * 0.94);
  }
  return far;
}

// Air di kacanya: xy arah biasnya, z seberapa penuh titiknya, w bekas aliran yang jernih.
vec4 beads(vec2 p, float wide, float seed) {
  vec2 cell = floor(p / wide);
  float h = hash(cell + seed);
  float age = fract(time * 0.05 * (0.5 + h) + h * 7.0);
  float r = (0.1 + 0.17 * hash(cell + seed + 3.0)) * smoothstep(0.0, 0.08, age) * smoothstep(1.0, 0.75, age);
  vec2 d = fract(p / wide) - (vec2(hash(cell + seed + 11.0), hash(cell + seed + 23.0)) * 0.5 + 0.25);
  float full = step(h, 0.2 + 0.5 * rain) * smoothstep(r, r * 0.65, length(d)) * step(0.01, r);
  return vec4(d / max(r, 0.01) * full, full, 0.0);
}
vec4 runs(vec2 p, float wide, float seed) {
  float column = floor(p.x / wide);
  float h = hash(vec2(column, seed));
  float reach = wide * 10.0;
  // Alirannya tersendat: menunggu, lalu meluncur.
  float clock = time * (0.05 + 0.06 * h) * (0.5 + rain) + h * 9.0;
  float y = p.y / reach - clock - 0.045 * sin(clock * 21.0);
  float row = floor(y);
  float k = hash(vec2(column + 7.0, row + seed));
  if (k > 0.2 + 0.55 * rain) return vec4(0.0);
  float across = (fract(p.x / wide) - 0.5 - (hash(vec2(row, column + seed)) - 0.5) * 0.4) * wide - sin(p.y * 0.05 + k * 30.0) * wide * 0.07;
  float r = wide * (0.09 + 0.07 * k);
  vec2 d = vec2(across, (fract(y) - 0.86) * reach);
  float full = smoothstep(r, r * 0.6, length(d / vec2(1.0, d.y < 0.0 ? 1.7 : 1.0)));
  float trail = smoothstep(r * 0.7, r * 0.25, abs(across)) * smoothstep(-0.62 * reach, -r, d.y) * step(d.y, 0.0);
  return vec4(d / r * full, full, trail);
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  float share = textureLod(panes, at, 0.0).a;
  if (share < 0.004) {
    color = vec4(0.0);
    return;
  }
  vec2 p = at * span + from;
  vec4 water = vec4(0.0);
  if (rain > 0.0) {
    water = runs(p, 74.0, 1.0);
    vec4 more = runs(p + vec2(31.0, 200.0), 47.0, 5.0);
    if (more.z > water.z) water.xyz = more.xyz;
    water.w = max(water.w, more.w);
    for (int i = 0; i < 2; i++) {
      vec4 small = beads(p + float(i) * 13.0, i == 0 ? 30.0 : 17.0, 2.0 + float(i) * 6.0);
      if (small.z > water.z && water.w < 0.3) water.xyz = small.xyz;
    }
  }
  // Titik air membalik pemandangan di belakangnya, dan tepinya lebih gelap.
  vec3 seen = outside(at - water.xy * vec2(70.0, 90.0) / span * water.z, 2.4 * rain * (1.0 - max(water.z, water.w)));
  seen *= 1.0 - 0.34 * dot(water.xy, water.xy) * water.z;
  seen += water.z * smoothstep(0.34, 0.0, length(water.xy - vec2(-0.34, -0.42))) * (0.1 + 0.55 * dot(skyLow, vec3(0.33)));
  // Salju yang menumpuk di ambang kaca atas.
  if (snow > 0.0) {
    float above = 597.0 - (p.x - 1758.0) * 0.0747 - p.y;
    float pile = snow * (15.0 + 13.0 * noise(vec2(p.x * 0.013, 4.0)) + 4.0 * noise(vec2(p.x * 0.09, 1.0)));
    vec3 white = vec3(0.95, 0.975, 1.0) * (0.24 + 0.78 * dot(skyLow, vec3(0.33))) * (0.8 + 0.2 * smoothstep(-6.0, pile, above));
    seen = mix(seen, white, smoothstep(pile + 1.5, pile - 1.5, above) * step(-30.0, above));
  }
  color = vec4(min(seen, 1.0) * share, share);
}`;

/** Bentuk kacanya, dengan tepi yang sama halusnya dengan kusen di foto. */
function drawPanes({ area, panes, lamp }: Opening, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  const context = canvas.getContext('2d')!;
  context.scale(width / area.width, height / area.height);
  context.translate(-area.x, -area.y);
  context.lineWidth = 3;
  context.lineJoin = 'round';
  const trace = (shapes: Opening['panes']) => {
    context.beginPath();
    for (const shape of shapes) {
      shape.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
      context.closePath();
    }
  };
  trace(panes);
  context.fill();
  context.stroke();
  if (lamp) {
    context.globalCompositeOperation = 'destination-out';
    trace(lamp);
    context.fill('evenodd');
  }
  return canvas;
}

/** Yang terlihat dari jendela: langit menurut jam dan cuaca, kota, dan pohon yang bergoyang. `null` tanpa WebGL2. */
export async function createScenery(canvas: HTMLCanvasElement, view: HTMLImageElement, opening: Opening) {
  const shader = await createShaderSoon(canvas, FRAGMENT);
  if (!shader) return null;
  const { area, moon } = opening;
  shader.image('view', view);
  shader.set('from', area.x, area.y);
  shader.set('span', area.width, area.height);
  shader.set('moonAt', ...moon);
  let width = 0;

  return {
    /** `phase`: umur bulan, 0 sampai 1. `flash`: kilat, lihat `flashAt`. */
    draw(mood: Mood, phase: number, seconds: number, weather: Weather | undefined, flash = { level: 0, seed: 0 }): void {
      const wanted = Math.min(1100, Math.round(canvas.offsetWidth * Math.min(devicePixelRatio, 2)));
      if (wanted && wanted !== width) {
        width = wanted;
        canvas.width = width;
        canvas.height = Math.round((width * area.height) / area.width);
        shader.image('panes', drawPanes(opening, canvas.width, canvas.height));
        shader.set('size', canvas.width, canvas.height);
        shader.set('grain', Math.max(0, Math.log2(view.naturalWidth / canvas.width)));
      }
      if (!width) return;
      for (const name of ['skyTop', 'skyLow', 'cloud', 'land'] as const) shader.set(name, ...mood[name]);
      shader.set('night', mood.night);
      shader.set('phase', phase);
      shader.set('time', seconds);
      shader.set('cloudy', weather?.cloud ?? 0);
      for (const name of ['fog', 'rain', 'snow', 'sun'] as const) shader.set(name, weather?.[name] ?? 0);
      shader.set('wind', weather?.wind ?? 0.25);
      shader.set('flash', flash.level);
      shader.set('strike', flash.seed % 97);
      shader.draw();
    },
  };
}
