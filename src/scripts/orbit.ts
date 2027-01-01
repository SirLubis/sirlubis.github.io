import { FLIGHT_AT, FLIGHT_MS, flight, LAND_MS, landing, type Orbit } from '../lib/orbit';
import type { Stage } from '../lib/stage';
import { onPhone } from './on-phone';
import { createShaderSoon, NOISE, type Shader } from './shader';
import { createTitle } from './title';

/** Paling banyak piksel yang dihitung. */
const MOST_PIXELS = 1.5e6;
/** Setelah layar Power tampil, sampai pemandangannya disiapkan. */
const SOON_MS = 2000;

const FRAGMENT = `precision highp float;
uniform sampler2D map;
uniform vec2 size;
uniform vec2 origin;
uniform float scale;
uniform float tall;
uniform float limb;
uniform float high;
uniform float east;
uniform float night;
uniform float landed;
uniform float time;
uniform float grain;
out vec4 color;
${NOISE}

/** Letak petanya: bujur dan lintang kiri atas, lalu lebar dan tingginya. Isinya siang, awan, dan lampu. */
const vec4 MAP = vec4(92.0, 10.0, 42.0, 25.0);
const float NORTH = -5.2;

vec2 spot(vec2 place) { return vec2(place.x - MAP.x, MAP.y - place.y) / MAP.zw; }

vec3 layer(vec2 uv, float index) {
  return texture(map, vec2(uv.x, (clamp(uv.y, 0.006, 0.994) + index) / 3.0)).rgb;
}

/** Di luar petanya awannya bersambung sebagai cerminnya. */
float cloudAt(vec2 place) {
  vec2 uv = spot(place);
  return layer(1.0 - abs(1.0 - mod(uv, 2.0)), 1.0).r;
}

float star(vec2 p) {
  vec2 cell = floor(p / 13.0);
  float chance = hash(cell + 3.0);
  if (chance < 0.86) return 0.0;
  vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + 11.0), hash(cell + 29.0))) * 13.0;
  return smoothstep(1.3, 0.2, length(p - at)) * pow((chance - 0.86) / 0.14, 3.0);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x / scale, tall - gl_FragCoord.y / scale) + origin;
  float focal = max(size.y, size.x * 0.52) * 0.98;
  float far = 1.0 + high;
  // Sudut tepi Bumi di bawah garis mendatar kameranya, dan kemiringan kamera supaya tepi itu ada di limb.
  float dip = acos(1.0 / far);
  float tilt = dip - atan((limb - size.y * 0.5) / focal);
  vec2 at = (p - size * 0.5) / focal;
  // x: ke utara, y: ke atas, z: ke barat.
  vec3 ray = normalize(vec3(at.x, -at.y * cos(tilt) - sin(tilt), cos(tilt) - at.y * sin(tilt)));
  float b = far * ray.y;
  float inside = b * b - (far * far - 1.0);
  bool ground = inside > 0.0 && b < 0.0;
  // Siang atau malamnya di tepi Bumi yang ada di depan.
  float ahead = east - degrees(dip);
  float bright = smoothstep(-9.0, 9.0, ahead - night);
  float beside = abs(at.x);

  // Udara di tepi Bumi, diukur dari sudutnya di atas tepi itu, supaya tebalnya tetap selagi kameranya turun.
  float up = ground ? 0.0 : max(0.0, asin(clamp(ray.y, -1.0, 1.0)) + dip) * 0.52;
  vec3 dayAir = vec3(0.55, 0.92, 1.0) * exp(-up / 0.012) + vec3(0.05, 0.42, 0.95) * exp(-up / 0.05) * 0.8;
  vec3 nightAir = vec3(0.16, 0.85, 1.0) * exp(-up / 0.0055) * 0.62 + vec3(0.03, 0.34, 0.62) * exp(-up / 0.021) * 0.75;
  float golden = exp(-pow((ahead - night) / 8.0, 2.0));
  vec3 air = mix(nightAir, dayAir, bright) + vec3(1.0, 0.5, 0.16) * exp(-up / 0.008) * golden * 0.8;
  // Tirai aurora, dilihat dari atas. Di danau nanti ia memenuhi langit.
  float curtain = noise(vec2(at.x * 7.0 + time * 0.25, 3.0));
  curtain = curtain * curtain * (0.5 + 0.7 * noise(vec2(at.x * 80.0 + time, up * 26.0)));
  float height = smoothstep(0.005, 0.014, up) * exp(-max(0.0, up - 0.014) / mix(0.028, 0.09, landed));
  air += vec3(0.12, 1.0, 0.55) * curtain * height * (1.0 - bright) * smoothstep(0.75, 1.0, 1.0 - golden) * mix(1.5, 0.7, landed);
  air *= 1.0 - 0.45 * landed;

  vec3 c;
  if (ground) {
    float reach = -b - sqrt(inside);
    vec3 hit = vec3(0.0, far, 0.0) + ray * reach;
    float edge = clamp(reach / sqrt(far * far - 1.0), 0.0, 1.0);
    vec2 place = vec2(east - degrees(atan(hit.z, hit.y)), NORTH + degrees(asin(clamp(hit.x, -1.0, 1.0))));
    vec2 uv = spot(place);
    vec2 rim = smoothstep(vec2(0.0), vec2(0.07), uv) * smoothstep(vec2(0.0), vec2(0.07), 1.0 - uv);
    float known = rim.x * rim.y;

    float cloud = cloudAt(place);
    // Petanya di HP lebih kecil. Dari dekat tepi awan dan daratannya diberi serat halus, supaya tidak buram.
    float fine = (noise(place * 9.0) * 0.55 + noise(place * 23.0 + 5.0) * 0.45 - 0.5) * grain * (1.0 - smoothstep(0.35, 0.8, edge));
    cloud = clamp(cloud + fine * 5.0 * cloud * (1.0 - cloud), 0.0, 1.0);
    // Awannya punya tebal: sisi yang menghadap matahari terang, sisi lainnya biru, dan bayangannya jatuh ke laut.
    float relief = clamp(0.5 + (cloud - cloudAt(place + vec2(0.16, 0.05))) * 1.1, 0.0, 1.0);
    float shade = cloudAt(place + vec2(0.22, 0.08));
    vec3 land = mix(vec3(0.03, 0.27, 0.56), layer(uv, 0.0), known);
    land *= 1.0 + fine * 0.9 * known * smoothstep(0.0, 0.1, land.g - land.b);
    land *= 1.0 - 0.38 * shade * (1.0 - cloud);

    float s = (place.x - night) / 7.0;
    float day = smoothstep(-0.9, 1.0, s);
    float dawn = exp(-pow(s * 1.15 - 0.25, 2.0));
    vec3 lit = mix(vec3(1.12), vec3(1.25, 0.72, 0.42), dawn * 0.75);
    vec3 dark = land * vec3(0.05, 0.13, 0.2) + vec3(0.002, 0.018, 0.04);
    c = mix(dark, land * lit, day);
    vec3 white = mix(vec3(0.62, 0.78, 0.94), vec3(1.05), relief) * lit;
    c = mix(c, mix(vec3(0.05, 0.14, 0.22) * (0.6 + 0.8 * relief), white, day), cloud * mix(0.7, 0.95, day));

    // Lampu kotanya menyala begitu gelap. Dari dekat terlihat sebagai titik-titik.
    float town = layer(uv, 2.0).r * known * (1.0 - landed);
    float points = pow(noise(place * 60.0), 2.0) * noise(place * 140.0 + 7.0) * 5.0;
    float light = town * mix(0.5 + points, 1.0, smoothstep(0.35, 0.8, edge)) + textureLod(map, vec2(uv.x, (clamp(uv.y, 0.02, 0.98) + 2.0) / 3.0), 3.5).r * known * 0.9 * (1.0 - landed);
    c += mix(vec3(1.0, 0.5, 0.15), vec3(1.0, 0.86, 0.6), town) * light * 1.5 * (1.0 - day) * (1.0 - 0.6 * cloud);

    // Udara di antara kamera dan permukaannya.
    float haze = pow(edge, 5.0);
    vec3 veil = mix(vec3(0.02, 0.13, 0.24), mix(vec3(0.4, 0.8, 1.0), vec3(1.0, 0.62, 0.36), golden), bright);
    c = mix(c, veil, haze * mix(0.75, 0.9, bright));
    float slant = max(0.0, dot(-ray, hit));
    c += air * exp(-slant * 11.0) * 0.8;
  } else {
    c = air + star(p) * vec3(0.8, 0.9, 1.0) * (1.0 - bright) * smoothstep(0.01, 0.05, up);
  }

  // Kabut tipis saat menembus awan, tepat sebelum danaunya terlihat.
  float mist = smoothstep(0.25, 0.7, landed) * (1.0 - smoothstep(0.7, 1.0, landed));
  float wisps = noise(vec2(at.x * 3.0, at.y * 9.0 + time * 5.0)) * 0.6 + noise(vec2(at.x * 9.0, at.y * 24.0 + time * 11.0)) * 0.4;
  c = mix(c, vec3(0.1, 0.36, 0.42), mist * wisps * 0.55);

  c = mix(c, 1.0 - exp(-c * 1.35), 0.55);
  color = vec4(c + (hash(p + fract(time)) - 0.5) * 0.012, 1.0);
}`;

/**
 * Layar menyala: terbang melintasi Indonesia dari siang ke malam, dengan peta, awan, dan lampu kota dari satelit.
 * Setelah itu kameranya turun dan lengkung Buminya menjadi cakrawala danau di layar login. Tanpa WebGL2 yang tampil lambangnya.
 */
export function setupOrbit(boot: HTMLElement, login: HTMLElement, still: () => boolean) {
  const tube = boot.querySelector<HTMLElement>('.tube')!;
  const name = boot.querySelector<HTMLElement>('.tube-name')!;
  const title = login.querySelector<HTMLElement>('h1')!;
  const canvas = document.createElement('canvas');
  canvas.className = 'orbit';
  const lights = createTitle(boot, name);

  let shader: Shader | null = null;
  let preparing: Promise<void> | undefined;
  let soon: number | undefined;
  let frame = 0;
  let began = 0;
  let place = '';

  async function load(): Promise<void> {
    const map = new Image();
    const small = onPhone.matches;
    map.src = (small ? tube.dataset.mapSmall : tube.dataset.map)!;
    const font = document.fonts.load('1em Judul', name.textContent!).catch(() => undefined);
    const [created] = await Promise.all([createShaderSoon(canvas, FRAGMENT), map.decode(), font]);
    if (!created) return;
    lights.read(map);
    created.image('map', map);
    created.set('grain', small ? 1 : 0);
    // Gambar pertama selalu yang paling lama. Dikerjakan sekarang, selagi belum ada yang bergerak.
    created.draw();
    shader = created;
  }
  const prepare = () => (preparing ??= load().catch(() => undefined));

  /** Ukuran kanvasnya, dan letaknya di jendela sebelum dibesarkan kamera. */
  function measure(): void {
    const [width, height] = [canvas.offsetWidth, canvas.offsetHeight];
    const next = [width, height, innerWidth, innerHeight, canvas.parentElement?.className].join();
    if (next === place || !width) return;
    place = next;
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(MOST_PIXELS / (width * height)));
    [canvas.width, canvas.height] = [Math.round(width * scale), Math.round(height * scale)];
    const [left, top] = canvas.parentElement === tube ? [tube.offsetLeft, tube.offsetTop] : [0, 0];
    shader!.set('size', innerWidth, innerHeight);
    shader!.set('origin', left, top);
    shader!.set('scale', scale);
    shader!.set('tall', height);
  }

  function draw({ high, east, night, limb, landed, shown }: Orbit, horizon: number, seconds: number): void {
    measure();
    const edge = innerHeight * limb;
    shader!.set('high', high);
    shader!.set('east', east);
    shader!.set('night', night);
    shader!.set('landed', landed);
    shader!.set('limb', edge + (horizon - edge) * landed);
    shader!.set('time', seconds);
    canvas.style.opacity = shown < 1 ? String(shown) : '';
    shader!.draw();
  }

  function rest(): void {
    cancelAnimationFrame(frame);
    canvas.remove();
    canvas.style.opacity = '';
    lights.rest();
    place = '';
    boot.classList.remove('has-orbit');
  }

  function rise(now: number): void {
    const ms = now - began;
    if (ms >= FLIGHT_AT) {
      // Belum siap pada waktunya: lambangnya yang tampil, sampai selesai.
      if (!shader) return;
      if (!canvas.isConnected) {
        tube.querySelector('.tube-main')!.before(canvas);
        boot.classList.add('has-orbit');
      }
      const orbit = flight(ms);
      draw(orbit, 0, (ms - FLIGHT_AT) / 1000);
      lights.draw(ms, orbit);
    }
    frame = requestAnimationFrame(rise);
  }

  /** Judulnya berpindah dari layar menyala ke tempatnya di login, tanpa hilang. */
  function carry(from: DOMRect, helloSize: string): void {
    const to = title.getBoundingClientRect();
    if (!to.height || !from.height) return;
    // Namanya tinggal di langit lalu memudar, dan judulnya terbit di bawahnya.
    if (name.textContent !== title.textContent) {
      const hello = name.cloneNode(true) as HTMLElement;
      hello.classList.add('title-hello');
      Object.assign(hello.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, fontSize: helloSize });
      login.append(hello);
      hello.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0, translate: '0 -0.6em' }], { duration: LAND_MS, easing: 'ease-in', fill: 'forwards' }).onfinish = () => hello.remove();
      title.animate([{ opacity: 0, translate: '0 0.3em' }, { opacity: 0, offset: 0.55 }, { opacity: 1, translate: '0 0' }], { duration: LAND_MS * 1.3, easing: 'ease-out' });
      return;
    }
    const size = from.height / to.height;
    const [x, y] = [from.left + from.width / 2 - (to.left + to.width / 2), from.top + from.height / 2 - (to.top + to.height / 2)];
    title.animate([{ transform: `translate(${x}px, ${y}px) scale(${size})` }, { transform: 'none' }], {
      duration: LAND_MS * 0.85,
      easing: 'cubic-bezier(0.45, 0, 0.2, 1)',
    });
  }

  // Kartu grafisnya terputus: kembali ke lambangnya.
  canvas.addEventListener('webglcontextlost', () => {
    shader = null;
    rest();
  });

  return {
    /** `true` kalau kameranya sedang turun ke danau, jadi danaunya menunggu sebentar. */
    show(next: Stage): boolean {
      const flying = next === 'login' && canvas.isConnected && canvas.parentElement === tube && !still();
      const from = flying ? name.getBoundingClientRect() : undefined;
      const size = flying ? getComputedStyle(name).fontSize : '';
      if (!flying) rest();
      // Baru dilepas setelah loginnya ditinggalkan: kalau dilepas saat mendarat, loginnya muncul dari gelap lagi.
      if (next !== 'welcome') login.classList.remove('is-landing');
      cancelAnimationFrame(frame);
      window.clearTimeout(soon);
      if (still()) return false;
      if (next === 'power') soon = window.setTimeout(() => void prepare(), SOON_MS);
      if (next === 'boot') {
        void prepare();
        began = performance.now();
        frame = requestAnimationFrame(rise);
      }
      if (from) {
        login.classList.add('is-landing');
        carry(from, size);
      }
      return flying;
    },

    /** Kameranya turun sampai tepi Bumi berada di `horizon`, dalam piksel dari atas layar. */
    land(horizon: number): void {
      const start = performance.now();
      const seconds = (start - began - FLIGHT_AT) / 1000;
      const waited = Math.max(0, start - began - FLIGHT_AT - FLIGHT_MS);
      login.append(canvas);
      const step = (now: number) => {
        const ms = Math.max(0, now - start);
        if (ms >= LAND_MS) return rest();
        draw(landing(ms, waited), horizon, seconds + ms / 1000);
        frame = requestAnimationFrame(step);
      };
      step(start);
    },
  };
}
