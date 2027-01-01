import { SCENES, sceneAt, type SceneId } from '../lib/citra';
import { flight, INDONESIA, locate, opposite, project, rotate, scaleBar, shortest, sunOver, turn, type Point, type View } from '../lib/globe';
import { pointUrl, readWeather } from '../lib/weather';
import { dateOf, type Quake } from '../lib/quakes';
import { onPhone } from './on-phone';
import { setupQuakes } from './quakes';
import { reliefWorks, setupRelief } from './relief';
import { createShaderSoon, type Shader } from './shader';
import type { Sound } from './sound';

const MAP_WIDTH = 4096;
/** Jari-jari bola saat seluruhnya terlihat, dari sisi terpendek ruangnya. */
const SIZE = 0.41;
/** Tanpa foto dekat, gambarnya sudah buram kalau lebih dekat dari ini. */
const [FARTHEST, NEAREST] = [0.8, 15];
/** Lama terbang: sekian milidetik tiap satuan panjangnya. */
const [FLY_MS, SHORTEST_MS, LONGEST_MS] = [620, 900, 5200];
const FADE_MS = 450;
/** Sisi terkecil foto satelit dekatnya, dalam piksel. */
const SHOT = 1200;
/** Mulai sedekat apa tiap tingkat foto dekatnya dipasang, dan kapan penuhnya. */
const LEVELS = [
  [4, 8],
  [18, 32],
  [110, 200],
] as const;
/** Lama singgah di tiap tempat selama tur. */
const STAY_MS = 5200;
/** Derajat per detik selama belum disentuh. */
const SPIN = 2.4;
/** Selama gempanya diputar: sekali keliling sampai selesai. */
const QUAKE_SPIN = 12;
const SLOP = 4;
const RADIANS = Math.PI / 180;
const KEYS: Record<string, [lon: number, lat: number]> = { ArrowLeft: [-9, 0], ArrowRight: [9, 0], ArrowUp: [0, 9], ArrowDown: [0, -9] };

// Bola dari foto satelit, disinari matahari menurut jamnya. NEAR: letak foto Indonesia yang lebih tajam di peta,
// bujur 88 sampai 140 dan lintang 12 sampai -18. Tiga foto dekat (shot) ditumpuk di atasnya; letaknya dihitung dari
// titik tengah pandangan, bukan dari bujur nol, supaya tetap tepat sampai beberapa meter.
const FRAGMENT = `
precision highp float;
uniform vec2 size, centre, view;
uniform float radius, lod, clouds, drift, near, low, grid;
uniform vec4 box1, box2, box3;
uniform vec3 sharp;
uniform sampler2D shot1, shot2, shot3;
uniform vec3 noon;
uniform sampler2D map, lights, region, cloud;
out vec4 color;
const vec4 NEAR = vec4(268.0 / 360.0, 78.0 / 180.0, 52.0 / 360.0, 30.0 / 180.0);
const float PI = 3.14159265;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float stars(vec2 p, float cell, float share) {
  vec2 i = floor(p / cell), f = p / cell - i;
  float seed = hash(i);
  if (seed > share) return 0.0;
  vec2 at = 0.2 + 0.6 * vec2(hash(i + 7.1), hash(i + 3.7));
  float bright = 0.25 + 0.75 * pow(hash(i + 1.3), 4.0);
  return bright * exp(-dot(f - at, f - at) * cell * cell * 0.9);
}

// Warna foto dekatnya, dengan tepi yang melebur ke foto di bawahnya.
vec4 shot(sampler2D photo, vec4 box, float level, vec2 away) {
  vec2 b = vec2(away.x - box.x, box.y - away.y) / (2.0 * box.z) + 0.5;
  vec2 e = smoothstep(0.0, 0.14, b) * (1.0 - smoothstep(0.86, 1.0, b));
  vec3 c = textureLod(photo, clamp(b, 0.001, 0.999), level).rgb;
  c = pow(c, vec3(0.84)) * 1.16;
  return vec4(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.12), e.x * e.y * box.w);
}

// atan dan asin bawaan kartu grafis meleset sekian ratus meter di dekat nol, jadi sudut kecil dihitung dengan deretnya.
vec2 angles(float across, float up) {
  return vec2(
    abs(across) < 0.12 ? across * (1.0 - across * across * (1.0 / 3.0 - across * across * 0.2)) : atan(across),
    abs(up) < 0.12 ? up * (1.0 + up * up * (1.0 / 6.0 + up * up * 0.075)) : asin(clamp(up, -1.0, 1.0))
  );
}

// Garis tiap sekian derajat, setebal satu piksel lebih sedikit.
float line(float degrees, float at, float pixel) {
  return 1.0 - smoothstep(0.6, 1.5, abs(degrees - at) / pixel);
}

void main() {
  vec2 p = gl_FragCoord.xy - centre;
  vec2 q = p / radius;
  float r = length(q);
  float s = sin(view.y), c = cos(view.y);
  // Arah matahari dilihat dari layar.
  vec3 sun = vec3(noon.x, noon.y * c - noon.z * s, noon.y * s + noon.z * c);

  vec2 far = gl_FragCoord.xy + vec2(view.x, -view.y) * 90.0;
  vec3 sky = mix(vec3(0.008, 0.022, 0.06), vec3(0.02, 0.06, 0.15), gl_FragCoord.y / size.y);
  sky += vec3(0.85, 0.93, 1.0) * (stars(far, 38.0, 0.55) + stars(far * 1.3 + 51.0, 90.0, 0.5) * 1.6);
  float lit = r > 0.0 ? smoothstep(-0.45, 0.55, dot(vec3(q / r, 0.0), sun)) : 1.0;
  float high = max(r - 1.0, 0.0) * radius / min(radius, size.y * 0.45);
  sky += vec3(0.25, 0.62, 1.0) * (exp(-high * 26.0) * 0.75 + exp(-high * 7.0) * 0.22) * (0.12 + 0.88 * lit);

  if (r > 1.0 + 1.5 / radius) {
    color = vec4(sky, 1.0);
    return;
  }

  vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r)));
  vec3 w = vec3(n.x, n.y * c + n.z * s, n.z * c - n.y * s);
  vec2 uv = vec2(fract((view.x + atan(w.x, w.z)) / (2.0 * PI) + 0.5), 0.5 - asin(clamp(w.y, -1.0, 1.0)) / PI);
  float slant = lod + log2(1.0 / max(n.z, 0.12)) * 0.6;

  vec2 b = (uv - NEAR.xy) / NEAR.zw;
  vec2 edge = smoothstep(0.0, 0.07, b) * (1.0 - smoothstep(0.93, 1.0, b));
  float close = edge.x * edge.y * near;
  vec2 inside = clamp(b, 0.002, 0.998);
  float fine = max(0.0, slant + 2.0);
  vec3 ground = mix(textureLod(map, uv, slant).rgb, textureLod(region, vec2(inside.x, inside.y * 0.5), fine).rgb, close);
  float towns = mix(textureLod(lights, uv, max(0.0, slant - 1.0)).r, textureLod(region, vec2(inside.x, 0.5 + inside.y * 0.5), fine).r, close);

  float height = dot(w, noon);
  // Dari dekat selalu siang, supaya fotonya terlihat.
  float day = mix(smoothstep(-0.12, 0.16, height), 1.0, low);
  float sea = smoothstep(0.02, 0.12, ground.b - ground.r * 1.15);
  vec3 earth = pow(ground, vec3(0.72)) * 1.2;
  earth = mix(vec3(dot(earth, vec3(0.3, 0.59, 0.11))), earth, 1.3);
  earth += vec3(0.0, 0.05, 0.13) * sea;

  // Bayangan awan jatuh menjauhi mataharinya.
  vec2 cuv = vec2(fract(uv.x + drift), uv.y);
  vec3 east = normalize(vec3(w.z, 0.0, -w.x) + 1e-4);
  vec2 slide = vec2(dot(noon, east), -noon.y) * 0.0022;
  float cover = textureLod(cloud, cuv, max(0.0, slant - 1.0)).r * clouds;
  float shade = textureLod(cloud, vec2(fract(cuv.x + slide.x), cuv.y + slide.y), max(0.0, slant - 0.5)).r * clouds;

  float beam = 0.22 + 0.9 * sqrt(clamp(height * 1.1 + 0.06, 0.0, 1.0));
  vec3 bright = earth * beam * (1.0 - shade * 0.42);
  float glint = pow(max(dot(reflect(-sun, n), vec3(0.0, 0.0, 1.0)), 0.0), 26.0);
  bright += vec3(1.0, 0.95, 0.84) * glint * sea * 0.42 * (1.0 - cover);
  bright = mix(bright, vec3(0.97, 0.985, 1.0) * (0.3 + 0.78 * sqrt(clamp(height * 1.2 + 0.08, 0.0, 1.0))), cover * 0.94);

  // Malamnya disinari bulan, jadi pulau dan lautnya tetap terlihat. Dari jauh lampu kotanya dibuat lebih terang.
  vec3 dark = earth * vec3(0.13, 0.2, 0.36) + vec3(0.09, 0.13, 0.21) * cover;
  dark += vec3(1.0, 0.76, 0.42) * pow(towns, 1.1) * mix(4.2, 1.9, near) * (1.0 - cover * 0.6);
  vec3 body = mix(dark, bright, day);
  // Senja: pita jingga tipis di batas siang dan malam.
  body += vec3(1.0, 0.42, 0.14) * exp(-pow((height - 0.03) / 0.075, 2.0)) * (0.05 + 0.26 * cover);

  float rim = pow(1.0 - n.z, 3.2) * smoothstep(9.0, 1.0, radius / size.y);
  body = mix(body, vec3(0.36, 0.72, 1.0) * (0.1 + 1.0 * day), rim * 0.82);
  body = 1.0 - exp(-body * 1.45);

  if (box1.w > 0.0) {
    float across = length(w.xz);
    vec2 away = angles(w.x / max(w.z, 0.001), q.y - s * w.x * w.x / (across + w.z));
    vec4 a = shot(shot1, box1, sharp.x, away);
    vec4 d = shot(shot2, box2, sharp.y, away);
    vec4 e = shot(shot3, box3, sharp.z, away);
    vec3 photo = mix(mix(a.rgb, d.rgb, d.a), e.rgb, e.a);
    float shown = max(a.a, max(d.a, e.a));
    vec3 dim = photo * vec3(0.16, 0.23, 0.4) + vec3(1.0, 0.76, 0.42) * pow(towns, 1.1) * 1.4;
    float full = mix(clamp(0.3 + 0.8 * sqrt(max(height, 0.0)), 0.0, 1.0), 1.0, low);
    body = mix(body, mix(dim, photo * full, day), shown);
  }

  if (grid > 0.0) {
    vec2 at = vec2(uv.x * 360.0 - 180.0, 90.0 - uv.y * 180.0);
    float pixel = 57.2958 / radius / max(n.z, 0.15);
    float wide = pixel / max(cos(at.y / 57.2958), 0.05);
    vec2 cell = abs(fract(at / 15.0 + 0.5) - 0.5) * 15.0;
    float thin = max(line(cell.y, 0.0, pixel), line(cell.x, 0.0, wide) * step(abs(at.y), 75.5)) * 0.34;
    float dash = step(0.5, fract(at.x / 3.0));
    float tropic = max(line(abs(at.y), 23.44, pixel * 1.2), line(abs(at.y), 66.56, pixel * 1.2)) * dash;
    body = mix(body, vec3(0.8, 0.94, 1.0), thin * grid);
    body = mix(body, vec3(1.0, 0.72, 0.3), tropic * grid * 0.9);
    body = mix(body, vec3(1.0, 0.86, 0.25), line(at.y, 0.0, pixel * 1.7) * grid);
  }
  color = vec4(mix(sky, body, smoothstep(1.0 + 1.0 / radius, 1.0 - 1.0 / radius, r)), 1.0);
}`;

async function load(source: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
}

interface Words {
  units: Record<string, string>;
  facts: Partial<Record<SceneId, { name: string; fact: string }>>;
  weather: Record<string, string>;
  height: string;
  clock: string;
  measure: string;
  sharp: string;
  hung: string;
  quake: string;
  depth: string;
  shake: string;
  flat: string;
}

/** Aplikasi Jelajah Bumi di jendela `frame`. */
export function setupEarth(frame: HTMLElement, still: () => boolean, hang: (url: string) => void, sound: Sound, store: Storage | null): void {
  const app = frame.querySelector<HTMLElement>('[data-earth]')!;
  const find = <T extends HTMLElement = HTMLElement>(name: string) => app.querySelector<T>(`[data-earth-${name}]`)!;
  const [sky, canvas, hours, clock] = [find('sky'), find<HTMLCanvasElement>('globe'), find<HTMLInputElement>('hours'), find('clock')];
  const pins = [...app.querySelectorAll<HTMLElement>('[data-earth-pin]')];
  const buttons = [...app.querySelectorAll<HTMLElement>('[data-earth-place]')];
  const cards = [...app.querySelectorAll<HTMLElement>('[data-earth-card]')];
  const language = document.documentElement.lang;
  const words = JSON.parse(app.dataset.words!) as Words;
  const scenes = JSON.parse(app.dataset.scenes!) as Record<SceneId, string[]>;
  const [panel, mark, hint, ruler, rulerText, scale] = [find('panel'), find('mark'), find('hint'), app.querySelector<SVGPathElement>('[data-earth-ruler] path')!, find('distance'), find('scale')];
  const labels = [...app.querySelectorAll<HTMLElement>('[data-earth-line]')];
  const commands = (name: string) => frame.querySelector<HTMLElement>(`[data-earth-${name}]`)!;
  const number = (digits: number) => new Intl.NumberFormat(language, { maximumFractionDigits: digits });
  const degrees = new Intl.NumberFormat(language, { style: 'unit', unit: 'celsius' });
  const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });

  let shader: Shader | null = null;
  let view: View = { ...INDONESIA, lon: 78, zoom: 1 };
  let trip: { path: ReturnType<typeof flight>; to: View; began: number; lasts: number; scene?: SceneId } | null = null;
  /** Foto dekat yang sedang terpasang, dan kapan tiap tingkatnya siap (0: belum). */
  let scene: SceneId | null = null;
  let ready: number[] = [0, 0, 0];
  const photos = new Map<string, Promise<HTMLImageElement>>();
  /** Titik yang ditunjuk pengunjung. */
  let point: Point | null = null;
  let measuring = false;
  let ends: Point[] = [];
  let tour = 0;
  let glide = { x: 0, y: 0 };
  /** Belum disentuh: bolanya berputar sendiri. */
  let idle = true;
  let picked = -1;
  /** Menit ke berapa di Jakarta, atau `null` untuk jam sekarang. */
  let minute: number | null = null;
  let drift = 0;
  let frameId = 0;
  let last = 0;
  let [width, height] = [0, 0];

  /** Pemandangan 3D menutupi bolanya, jadi bolanya berhenti digambar sampai pengunjung kembali. */
  const relief = setupRelief(app.querySelector<HTMLElement>('[data-relief]')!, sound, store, still, () => {
    canvas.focus({ preventScroll: true });
    wake();
  });
  const quakes = setupQuakes({ app, sound, still, onScreen: (at) => onScreen(at), wake: () => wake() });

  const zoom = () => view.zoom ?? 1;
  const radius = () => Math.min(width, height) * SIZE * zoom();
  const place = (i: number): Point => ({ lat: Number(pins[i]!.dataset.lat), lon: Number(pins[i]!.dataset.lon) });
  const nearby = (a: Point, b: Point) => Math.hypot(a.lat - b.lat, ((((a.lon - b.lon + 540) % 360) - 180) * Math.cos(a.lat * RADIANS)));

  /** Sedekat apa gambarnya masih tajam di tempat itu: satu piksel foto paling besar 1,8 piksel layar. */
  function closest(at: Point): number {
    let best = NEAREST;
    for (const id of Object.keys(SCENES) as SceneId[]) {
      const { wide, ...centre } = SCENES[id];
      const away = Math.max(Math.abs(at.lat - centre.lat), Math.abs(at.lon - centre.lon));
      for (const span of wide) if (away < span * 0.46) best = Math.max(best, (1.8 * SHOT) / (span * RADIANS) / (Math.min(width, height) * SIZE || 1));
    }
    return best;
  }

  /** Memasang foto dekat yang paling cocok dengan pandangannya, dan memuat tingkat yang sudah dibutuhkan. */
  function dress(now: number): void {
    const flying = trip && now - trip.began > trip.lasts * 0.5 ? trip.scene : undefined;
    const close = (id: SceneId) => nearby(view, SCENES[id]);
    const [best] = flying ? [flying] : (Object.keys(SCENES) as SceneId[]).filter((id) => close(id) < SCENES[id].wide[0] * 0.6).sort((a, b) => close(a) - close(b));
    const next = zoom() > LEVELS[0][0] ? (best ?? null) : null;
    if (next !== scene) {
      scene = next;
      ready = [0, 0, 0];
    }
    if (!scene || !shader) return;
    const wanted = scene;
    scenes[scene].forEach((source, level) => {
      if (ready[level] || (!flying && zoom() < LEVELS[level]![0] * 0.7)) return;
      ready[level] = Infinity;
      if (!photos.has(source)) photos.set(source, load(source));
      photos.get(source)!.then(
        (photo) => {
          if (scene !== wanted || !shader) return;
          shader.image(`shot${level + 1}`, photo);
          ready[level] = performance.now();
          wake();
        },
        () => photos.delete(source),
      );
    });
  }

  function placeShots(size: number): void {
    const now = performance.now();
    const now3 = [0, 1, 2].map((level) => {
      if (!scene) return [0, 0, 1, 0, 0] as const;
      const { lat, lon, wide } = SCENES[scene];
      const [from, to] = LEVELS[level]!;
      const half = (wide[level]! / 2) * RADIANS;
      const near = Math.min(1, Math.max(0, (zoom() - from) / (to - from)));
      const fresh = ready[level] && Number.isFinite(ready[level]) ? (still() ? 1 : Math.min(1, (now - ready[level]!) / FADE_MS)) : 0;
      const east = ((((lon - view.lon + 540) % 360) + 360) % 360) - 180;
      return [east * RADIANS, (lat - view.lat) * RADIANS, half, near * fresh, Math.max(0, Math.log2((level ? SHOT : 1024) / (2 * half * size)))] as const;
    });
    // Kotak pertama juga penanda: tanpa foto dekat, shadernya melewati bagian ini.
    const any = now3.some((box) => box[3] > 0);
    now3.forEach(([x, y, half, weight], level) => shader!.set(`box${level + 1}`, x, y, half, level === 0 && any ? Math.max(1e-4, weight) : weight));
    shader!.set('sharp', now3[0]![4], now3[1]![4], now3[2]![4]);
  }

  /** Jam yang dipakai untuk mataharinya. Jakarta tujuh jam lebih dulu daripada UTC. */
  function sunTime(): Date {
    const now = new Date();
    if (minute === null) return now;
    const jakarta = new Date(now.getTime() + 7 * 3_600_000);
    return new Date(Date.UTC(jakarta.getUTCFullYear(), jakarta.getUTCMonth(), jakarta.getUTCDate(), 0, minute) - 7 * 3_600_000);
  }

  function showTime(): void {
    const at = sunTime();
    clock.textContent = app.dataset.local!.replace('{time}', time.format(at));
    if (minute === null) hours.value = String(((at.getTime() / 60_000 + 7 * 60) % 1440) | 0);
    hours.style.setProperty('--level', String(Number(hours.value) / 1439));
  }

  function draw(): void {
    if (!shader || !width) return;
    const ratio = Math.min(window.devicePixelRatio, 1.6);
    render(width * ratio, height * ratio, radius() * ratio);
    drawPins();
    drawTools();
  }

  /** Menggambar buminya saja sebesar `w` kali `h` piksel, dengan jari-jari `size`. */
  function render(across: number, tall: number, size: number): void {
    if (!shader) return;
    const [w, h] = [Math.round(across), Math.round(tall)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const sun = sunOver(sunTime());
    const [up, east] = [sun.lat * RADIANS, (sun.lon - view.lon) * RADIANS];
    shader.set('size', w, h);
    shader.set('centre', w / 2, h / 2);
    shader.set('radius', size);
    shader.set('view', view.lon * RADIANS, view.lat * RADIANS);
    // Gempanya paling jelas di sisi malam: titiknya menyala di antara lampu kota.
    if (quakes.on) shader.set('noon', -0.86, 0.34, -0.38);
    else shader.set('noon', Math.cos(up) * Math.sin(east), Math.sin(up), Math.cos(up) * Math.cos(east));
    shader.set('lod', Math.max(0, Math.log2(MAP_WIDTH / (2 * Math.PI * size))));
    shader.set('near', Math.min(1, Math.max(0, zoom() - 1.1)));
    // Dari dekat awannya menyingkir, supaya kotanya terlihat.
    shader.set('clouds', app.hasAttribute('data-clear') || quakes.on ? 0 : 1 - Math.min(1, Math.max(0, (zoom() - 2.2) / 3)));
    shader.set('drift', drift);
    shader.set('low', Math.min(1, Math.max(0, (zoom() - 14) / 20)));
    shader.set('grid', app.hasAttribute('data-grid') ? 1 : 0);
    placeShots(size);
    shader.draw();
  }

  /** Pemandangan yang sedang terlihat, digambar ulang sebesar layarnya lalu dipasang di desktop. */
  function hangView(): void {
    if (!shader || !width) return;
    const ratio = Math.min(window.devicePixelRatio, 1.6);
    const [w, h] = [window.innerWidth * ratio, window.innerHeight * ratio];
    if (relief.opened) {
      void relief.picture(w, h).then((blob) => blob && hang(URL.createObjectURL(blob)));
      return;
    }
    render(w, h, radius() * Math.max(w / width, h / height));
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        hang(URL.createObjectURL(blob));
        tell(words.hung);
      },
      'image/jpeg',
      0.92,
    );
    // Isi kanvasnya sudah disalin, jadi layarnya bisa langsung dikembalikan.
    draw();
  }

  /** Letaknya di layar, atau `null` kalau tidak terlihat. */
  function onScreen(at: Point): { x: number; y: number } | null {
    const spot = project(at.lat, at.lon, { ...view, zoom: 1 });
    return spot && { x: width / 2 + spot.x * radius(), y: height / 2 - spot.y * radius() };
  }

  function put(element: HTMLElement, at: Point | null): void {
    const spot = at && onScreen(at);
    element.hidden = !spot || spot.x < 0 || spot.y < 0 || spot.x > width || spot.y > height;
    if (spot) element.style.translate = `${spot.x}px ${spot.y}px`;
  }

  /** Penanda titik, garis ukur, nama garis lintang, dan bilah skalanya. */
  function drawTools(): void {
    // Keajaiban tidak ditandai: penandanya malah menutupi yang mau dilihat.
    put(mark, picked < 0 ? point : null);
    app.toggleAttribute('data-low', zoom() > 34);
    const { km, pixels } = scaleBar(6371 / radius(), 140);
    scale.style.width = `${pixels}px`;
    const unit = km < 1 ? [km * 1000, words.units.m] : [km, words.units.km];
    scale.textContent = `${number(0).format(unit[0] as number)} ${unit[1]}`;
    for (const label of labels) put(label, app.hasAttribute('data-grid') && zoom() < 3 ? { lat: Number(label.dataset.earthLine), lon: view.lon - 28 } : null);

    const line = ends.length > 1 ? shortest(ends[0]!, ends[1]!) : null;
    let path = '';
    let drawing = false;
    for (const at of line?.points ?? []) {
      const spot = onScreen(at);
      if (spot) path += `${drawing ? 'L' : 'M'}${spot.x.toFixed(1)} ${spot.y.toFixed(1)}`;
      drawing = Boolean(spot);
    }
    for (const at of ends) {
      const spot = onScreen(at);
      if (spot) path += `M${(spot.x - 4).toFixed(1)} ${spot.y.toFixed(1)}a4 4 0 1 0 8 0a4 4 0 1 0-8 0`;
    }
    ruler.setAttribute('d', path);
  }

  /** Nama tempat yang dipilih didahulukan. Nama lain yang akan menumpuknya tidak ditampilkan. */
  const zoomBar = app.querySelector<HTMLElement>('.earth-zoom')!;
  /** Pojok kanan atas yang ditempati tombol zoom. */
  let corner: { left: number; bottom: number } | null = null;

  function drawPins(): void {
    const dots = pins.map((pin) => {
      const at = project(Number(pin.dataset.lat), Number(pin.dataset.lon), { ...view, zoom: 1 });
      const [x, y] = at ? [width / 2 + at.x * radius(), height / 2 - at.y * radius()] : [-1, -1];
      // Sesudah fotonya memenuhi layar, titik keajaibannya hanya menutupi gambarnya.
      pin.hidden = !at || (zoom() > 40 && pin.classList.contains('is-wonder')) || x < 0 || y < 0 || x > width || y > height;
      pin.style.translate = `${x}px ${y}px`;
      return { pin, x, y };
    });
    const names: { left: number; right: number; y: number }[] = [];
    for (const { pin, x, y } of dots.sort((a, b) => Number(b.pin.hasAttribute('data-picked')) - Number(a.pin.hasAttribute('data-picked')))) {
      if (pin.hidden) continue;
      const wide = (pin.firstElementChild as HTMLElement).offsetWidth + 14;
      /** Di kanan titiknya, atau di kirinya, asal tidak menumpuk nama dan titik lain. */
      const side = [false, true].find((left) => {
        const [from, to] = left ? [x - wide, x - 6] : [x + 6, x + wide];
        return (
          from > 0 &&
          to < width &&
          // Tombol zoom di pojok kanan atas menutupi yang di baliknya.
          !(corner && to > corner.left && y - 10 < corner.bottom) &&
          !names.some((name) => from < name.right && to > name.left && Math.abs(y - name.y) < 18) &&
          !dots.some((dot) => !dot.pin.hidden && dot.x > from && dot.x < to && Math.abs(y - dot.y) < 14)
        );
      });
      pin.toggleAttribute('data-quiet', side === undefined);
      pin.toggleAttribute('data-left', side === true);
      if (side !== undefined) names.push({ left: side ? x - wide : x - 6, right: side ? x + 6 : x + wide, y });
    }
  }

  function run(now: number): void {
    const passed = Math.min(50, now - (last || now));
    last = now;
    const quiet = still();
    if (trip) {
      const share = quiet ? 1 : Math.min(1, (now - trip.began) / trip.lasts);
      view = trip.path.at(share * share * (3 - 2 * share));
      if (share === 1) trip = null;
    } else if (Math.hypot(glide.x, glide.y) > 0.012) {
      view = turn(view, glide.x * passed, glide.y * passed, Math.min(width, height) * SIZE);
      const slower = Math.exp(-passed / 380);
      glide = { x: glide.x * slower, y: glide.y * slower };
    } else if (idle && !quiet) view = rotate(view, ((quakes.playing ? QUAKE_SPIN : SPIN) * passed) / 1000, 0);
    if (!trip) {
      // Digeser keluar dari foto dekatnya: naik lagi pelan-pelan sampai gambarnya tajam.
      const most = closest(view);
      if (zoom() > most * 1.001) view = { ...view, zoom: quiet ? most : Math.max(most, zoom() * Math.exp(-passed / 260)) };
    }
    dress(now);
    if (!quiet) drift = (drift + passed * 4e-7) % 1;
    draw();
    quakes.draw(width, height, passed);
    // Diam selama gerak dimatikan: digambar lagi hanya kalau ada yang berubah.
    frameId = quiet && !trip && !quakes.playing ? 0 : requestAnimationFrame(run);
  }

  function wake(): void {
    if (frameId || !shader || frame.hidden || relief.opened) return;
    last = 0;
    frameId = requestAnimationFrame(run);
  }

  function sleep(): void {
    cancelAnimationFrame(frameId);
    frameId = 0;
  }

  const limit = (value: number, at: Point = view) => Math.min(closest(at), Math.max(FARTHEST, value));

  function travel(to: View, target?: SceneId): void {
    idle = false;
    glide = { x: 0, y: 0 };
    const path = flight(view, to);
    trip = { path, to, began: performance.now(), lasts: Math.min(LONGEST_MS, Math.max(SHORTEST_MS, path.length * FLY_MS)), scene: target };
    wake();
  }

  /** Sedekat apa supaya foto terdekatnya memenuhi jendela, kalau yang di tengah `at`. */
  function framed(id: SceneId, at: Point): number {
    const { lat, lon, wide } = SCENES[id];
    const room = (away: number) => (wide[2] * 0.43 - Math.abs(away)) * RADIANS;
    const size = Math.max(width / 2 / Math.cos(lat * RADIANS) / room(at.lon - lon), height / 2 / room(at.lat - lat));
    return limit(size / (Math.min(width, height) * SIZE), at);
  }

  let hiding = 0;
  function tell(text: string, lasts = 3200): void {
    hint.textContent = text;
    hint.hidden = false;
    window.clearTimeout(hiding);
    if (lasts) hiding = window.setTimeout(() => (hint.hidden = true), lasts);
  }

  /** Mendekat ke titik `x`, `y` di layar: tempat di bawah penunjuknya tetap di sana. */
  function zoomAt(x: number, y: number, by: number): void {
    const at = (): Point | null => locate((x - width / 2) / radius(), (height / 2 - y) / radius(), view);
    const before = at();
    const wanted = zoom() * by;
    view = { ...view, zoom: limit(wanted, before ?? view) };
    if (by > 1 && zoom() < wanted * 0.98 && zoom() < 60) tell(words.sharp);
    const after = before && at();
    if (before && after && zoom() > 1.2) view = rotate(view, ((before.lon - after.lon + 540) % 360) - 180, before.lat - after.lat);
  }

  function stopTour(): void {
    window.clearTimeout(tour);
    tour = 0;
    commands('tour').setAttribute('aria-pressed', 'false');
  }

  /** Papan kaca berisi nama atau koordinat, lalu cuaca dan jamnya sekarang. */
  function describe(at: Point, id?: SceneId): void {
    const known = id && words.facts[id];
    const [name, fact, facts] = [find('name'), find('fact'), find('facts')];
    const side = (value: number, [plus, minus]: [string, string]) => `${number(2).format(Math.abs(value))}° ${words.units[value < 0 ? minus : plus]}`;
    const where = `${side(at.lat, ['n', 's'])}, ${side(at.lon, ['e', 'w'])}`;
    name.textContent = known ? known.name : where;
    fact.textContent = known ? known.fact : '';
    fact.hidden = !known;
    facts.textContent = '';
    find('source').hidden = true;
    find('near').hidden = Boolean(known);
    find('through').hidden = false;
    find('relief').hidden = !relief.has(id);
    panel.hidden = false;
    fetch(pointUrl(at), { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(8000) })
      .then((response) => response.json())
      .then((answer: { elevation?: number; utc_offset_seconds?: number }) => {
        const weather = readWeather(answer);
        if (!weather || point !== at) return;
        const here = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.now() + (answer.utc_offset_seconds ?? 0) * 1000));
        const lines = [`${words.weather[weather.kind]}, ${degrees.format(weather.temperature)}`, words.clock.replace('{time}', here)];
        if (!known && answer.elevation) lines.push(words.height.replace('{height}', number(0).format(answer.elevation)));
        facts.replaceChildren(...lines.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
        find('source').hidden = false;
      })
      .catch(() => undefined);
  }

  /** Papan yang sama untuk satu gempa. */
  function describeQuake([day, , , magnitude, depth]: Quake): void {
    find('name').textContent = words.quake.replace('{magnitude}', new Intl.NumberFormat(language, { minimumFractionDigits: 1 }).format(magnitude / 10));
    const lines = [new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(dateOf(day))];
    if (depth >= 0) lines.push(words.depth.replace('{depth}', number(0).format(depth)));
    find('facts').replaceChildren(...lines.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
    for (const name of ['fact', 'source', 'near', 'through', 'relief']) find(name).hidden = true;
    panel.hidden = false;
  }

  function closePanel(): void {
    panel.hidden = true;
    point = null;
    wake();
  }

  /** Bolanya diklik di sebuah titik. */
  function tap(x: number, y: number): void {
    const at = locate((x - width / 2) / radius(), (height / 2 - y) / radius(), view);
    if (!at) return closePanel();
    const quake = quakes.at(x, y);
    if (quakes.on) {
      if (!quake) return closePanel();
      point = { lat: quake[1] / 10, lon: quake[2] / 10 };
      describeQuake(quake);
    } else if (!measuring) {
      point = at;
      describe(at);
    } else {
      ends = ends.length === 1 ? [ends[0]!, at] : [at];
      rulerText.hidden = ends.length < 2;
      if (ends.length > 1) {
        const { km } = shortest(ends[0]!, ends[1]!);
        rulerText.textContent = km < 10 ? `${number(2).format(km)} ${words.units.km}` : `${number(0).format(km)} ${words.units.km}`;
        hint.hidden = true;
      }
    }
    wake();
  }

  function touch(): void {
    stopTour();
    idle = false;
    trip = null;
    glide = { x: 0, y: 0 };
  }

  // Tombol kembali: dari terbang ke pemandangannya, lalu ke bola bumi.
  const back = frame.querySelector<HTMLButtonElement>('[data-earth-back]')!;
  const screen = app.querySelector<HTMLElement>('[data-relief]')!;
  const leave = screen.querySelector<HTMLElement>('[data-relief-leave]')!;
  /** Di HP daftar tempatnya satu halaman sendiri, di atas langitnya. */
  const listing = (open: boolean) => void app.toggleAttribute('data-listing', open);
  back.addEventListener('click', () => {
    if (relief.opened) return leave.click();
    if (app.hasAttribute('data-listing')) {
      listing(false);
      return find('list').focus({ preventScroll: true });
    }
    stopQuakes();
    canvas.focus({ preventScroll: true });
    wake();
  });
  const changed = new MutationObserver(() => (back.hidden = screen.hidden && !app.hasAttribute('data-quakes') && !app.hasAttribute('data-listing')));
  changed.observe(screen, { attributeFilter: ['hidden'] });
  changed.observe(app, { attributeFilter: ['data-quakes', 'data-listing'] });
  find('list').addEventListener('click', () => {
    listing(true);
    (buttons[picked] ?? buttons[0])?.focus();
  });
  onPhone.addEventListener('change', () => listing(false));

  function stopQuakes(): void {
    if (!quakes.on) return;
    quakes.stop();
    commands('shake').setAttribute('aria-pressed', 'false');
    closePanel();
  }

  async function lookAround(id: SceneId | undefined, fly = false): Promise<void> {
    stopTour();
    if (relief.has(id) && (await relief.open(id, fly))) return;
    tell(words.flat);
  }

  function pick(i: number): void {
    stopQuakes();
    if (app.hasAttribute('data-listing')) {
      listing(false);
      canvas.focus({ preventScroll: true });
    }
    picked = picked === i ? -1 : i;
    buttons.forEach((button, n) => button.setAttribute('aria-pressed', String(n === picked)));
    pins.forEach((pin, n) => pin.toggleAttribute('data-picked', n === picked));
    cards.forEach((card, n) => (card.hidden = n !== picked));
    if (picked < 0) {
      relief.close();
      return closePanel();
    }
    if (measuring) commands('measure').click();
    hint.hidden = true;
    const at = place(i);
    const id = sceneAt(at.lat, at.lon);
    buttons[i]!.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    cards[i]?.scrollIntoView({ block: 'nearest' });
    if (id && words.facts[id] && !cards[i]) {
      point = at;
      describe(at, id);
    } else closePanel();
    const inside = relief.opened;
    if (inside && !relief.has(id)) relief.close();
    travel({ ...at, zoom: id ? framed(id, at) : NEAREST }, id);
    if (inside && relief.has(id)) void lookAround(id);
  }

  function visit(i: number): void {
    picked = -1;
    pick(i);
    commands('tour').setAttribute('aria-pressed', 'true');
    const next = i + 1 < buttons.length ? i + 1 : cards.length;
    tour = window.setTimeout(() => visit(next), STAY_MS + (still() ? 0 : (trip?.lasts ?? 0)));
  }

  // Diseret untuk memutar, dicubit untuk mendekat.
  const fingers = new Map<number, PointerEvent>();
  /** Jari pertama, selama belum menyeret: dilepas berarti menunjuk titik. */
  let began: PointerEvent | null = null;
  let speed = { x: 0, y: 0, at: 0 };
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    touch();
    if (!fingers.size) began = event;
    else began = null;
    fingers.set(event.pointerId, event);
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const before = fingers.get(event.pointerId);
    if (!before) return;
    const [dx, dy] = [event.clientX - before.clientX, event.clientY - before.clientY];
    if (fingers.size === 1 && speed.at === 0 && Math.hypot(dx, dy) < SLOP) return;
    began = null;
    const gap = spread();
    fingers.set(event.pointerId, event);
    if (fingers.size > 1) {
      const [a, b] = [...fingers.values()];
      const box = canvas.getBoundingClientRect();
      zoomAt((a!.clientX + b!.clientX) / 2 - box.left, (a!.clientY + b!.clientY) / 2 - box.top, spread() / (gap || 1));
    }
    else {
      const passed = Math.max(1, event.timeStamp - before.timeStamp);
      speed = { x: dx / passed, y: dy / passed, at: event.timeStamp };
      view = turn(view, dx, dy, Math.min(width, height) * SIZE);
    }
    wake();
  });
  for (const name of ['pointerup', 'pointercancel'] as const) {
    canvas.addEventListener(name, (event) => {
      if (!fingers.delete(event.pointerId) || fingers.size) return;
      if (began && name === 'pointerup') tap(event.offsetX, event.offsetY);
      began = null;
      if (speed.at && event.timeStamp - speed.at < 60 && !still()) glide = { x: speed.x, y: speed.y };
      speed = { x: 0, y: 0, at: 0 };
      wake();
    });
  }
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    touch();
    zoomAt(event.offsetX, event.offsetY, Math.exp(-event.deltaY * 0.0022));
    wake();
  }, { passive: false });
  canvas.addEventListener('dblclick', () => {
    if (point && !measuring) travel({ ...point, zoom: limit(zoom() * 3, point) });
  });
  canvas.addEventListener('keydown', (event) => {
    const by = KEYS[event.key];
    const scale = { '+': 1.35, '=': 1.35, '-': 1 / 1.35 }[event.key];
    if (event.key === 'Enter') tap(width / 2, height / 2);
    if (!by && !scale) return;
    event.preventDefault();
    touch();
    if (by) view = rotate(view, by[0] / zoom(), by[1] / zoom());
    if (scale) zoomAt(width / 2, height / 2, scale);
    wake();
  });

  for (const button of app.querySelectorAll<HTMLElement>('[data-earth-zoom]')) {
    const by = Number(button.dataset.earthZoom);
    button.addEventListener('click', () => stopTour());
    button.addEventListener('click', () => travel(by ? { ...(trip?.to ?? view), zoom: limit(((trip?.to ?? view).zoom ?? 1) * by, trip?.to ?? view) } : { ...view, zoom: 1 }));
  }
  for (const list of [buttons, pins]) {
    list.forEach((button, i) =>
      button.addEventListener('click', () => {
        stopTour();
        pick(i);
      }),
    );
  }
  find('close').addEventListener('click', () => {
    stopTour();
    closePanel();
    canvas.focus({ preventScroll: true });
  });
  find('near').addEventListener('click', () => point && travel({ ...point, zoom: closest(point) }));
  find('through').addEventListener('click', () => {
    if (!point) return;
    stopTour();
    if (picked >= 0) pick(picked);
    const at = opposite(point ?? view);
    point = at;
    describe(at);
    travel({ ...at, lat: Math.max(-60, Math.min(60, at.lat)), zoom: 1.6 });
  });
  find('relief').addEventListener('click', () => void lookAround(point ? sceneAt(point.lat, point.lon) : undefined));
  commands('fly').addEventListener('click', () => {
    stopQuakes();
    const at = picked < 0 ? null : place(picked);
    const id = at ? sceneAt(at.lat, at.lon) : undefined;
    void lookAround(relief.has(id) ? id : 'bromo', true);
  });
  commands('shake').addEventListener('click', () => {
    if (quakes.on) {
      stopQuakes();
      return wake();
    }
    stopTour();
    relief.close();
    if (measuring) commands('measure').click();
    if (picked >= 0) pick(picked);
    closePanel();
    commands('shake').setAttribute('aria-pressed', 'true');
    travel({ lon: 118, lat: 2, zoom: 1 });
    idle = true;
    tell(words.shake, 6000);
    void quakes.start();
  });
  commands('hang').addEventListener('click', hangView);
  commands('grid').addEventListener('click', () => {
    commands('grid').setAttribute('aria-pressed', String(app.toggleAttribute('data-grid')));
    wake();
  });
  commands('measure').addEventListener('click', () => {
    measuring = app.toggleAttribute('data-measuring');
    commands('measure').setAttribute('aria-pressed', String(measuring));
    [ends, rulerText.hidden, hint.hidden] = [[], true, true];
    if (measuring) {
      relief.close();
      stopQuakes();
      stopTour();
      closePanel();
      tell(words.measure, 0);
    }
    wake();
  });
  commands('tour').addEventListener('click', () => {
    relief.close();
    if (tour) stopTour();
    // Karyanya sudah punya tombol sendiri; turnya hanya keajaiban, yang ditulis sesudahnya.
    else visit(cards.length);
  });
  hours.addEventListener('input', () => {
    minute = Number(hours.value);
    showTime();
    wake();
  });
  find('now').addEventListener('click', () => {
    minute = null;
    showTime();
    wake();
  });
  for (const button of frame.querySelectorAll<HTMLElement>('[data-earth-clouds]')) {
    button.addEventListener('click', () => {
      const clear = app.toggleAttribute('data-clear');
      button.setAttribute('aria-pressed', String(!clear));
      wake();
    });
  }

  const sizes = new ResizeObserver(() => {
    [width, height] = [sky.clientWidth, sky.clientHeight];
    const [box, frame] = [zoomBar.getBoundingClientRect(), sky.getBoundingClientRect()];
    corner = box.width ? { left: box.left - frame.left, bottom: box.bottom - frame.top } : null;
    // Tanpa menunggu bingkai berikutnya, supaya tidak berkedip saat jendelanya ditarik.
    draw();
    quakes.draw(width, height, 0);
  });
  // Tombol zoomnya baru tampil setelah bolanya siap.
  for (const part of [sky, zoomBar]) sizes.observe(part);
  /** Dari Tebak Letak: langsung terbang ke tempat yang barusan ditebak. */
  const visitScene = () =>
    window.setTimeout(() => {
      const id = app.dataset.go;
      const i = pins.findIndex((_, n) => sceneAt(place(n).lat, place(n).lon) === id);
      if (!id || i < 0 || !shader || !width) return;
      delete app.dataset.go;
      stopTour();
      picked = -1;
      pick(i);
    }, 60);
  app.addEventListener('earth-go', visitScene);
  frame.addEventListener('window-show', visitScene);
  frame.addEventListener('window-show', wake);
  frame.addEventListener('window-hide', () => {
    stopTour();
    sleep();
  });
  // Ditutup dengan X: berikutnya mulai lagi dari awal.
  frame.addEventListener('window-close', () => {
    listing(false);
    relief.close();
    stopQuakes();
    if (measuring) commands('measure').click();
    if (picked >= 0) pick(picked);
    closePanel();
    trip = null;
    view = { ...INDONESIA, zoom: 1 };
    idle = true;
  });
  window.setInterval(() => {
    if (frame.hidden || minute !== null) return;
    showTime();
    wake();
  }, 30_000);

  async function start(): Promise<void> {
    const { map, region, lights, clouds } = app.dataset;
    const [made, ...images] = await Promise.all([createShaderSoon(canvas, FRAGMENT), ...[map!, region!, lights!, clouds!].map(load)]);
    if (!made) return;
    (['map', 'region', 'lights', 'cloud'] as const).forEach((name, i) => made.image(name, images[i]!));
    shader = made;
    canvas.hidden = false;
    find('still').hidden = true;
    commands('fly').toggleAttribute('data-missing', !reliefWorks());
    for (const tools of [...app.querySelectorAll<HTMLElement>('[data-earth-tools]'), ...frame.querySelectorAll<HTMLElement>('.commands button:not(.go-back)')]) tools.hidden = tools.hasAttribute('data-missing');
    showTime();
    travel({ ...INDONESIA, zoom: 1 });
    // Sampai di Indonesia lalu berputar lagi pelan-pelan, sampai disentuh.
    idle = true;
    draw();
    visitScene();
  }
  start().catch(() => undefined);
}
