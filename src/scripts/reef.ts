import { KINDS } from '../lib/aquarium';
import { POINTS } from '../lib/surface';
import { NOISE } from './shader';

/** Penghuni yang digambar sekali jalan, dan kotak-kotak jaring badannya. */
export const BATCH = 72;
export const MESH = [14, 8] as const;

// Jaring cahaya di dasar laut: jarak ke titik terdekat yang bergerak, terang di batas antartitik.
const LIGHT = `
float cells(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p);
  float near = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 o = 0.5 + 0.42 * sin(t + 6.283 * vec2(hash(i + g), hash(i + g + 57.0)));
    near = min(near, length(g + o - f));
  }
  return near;
}
float web(vec2 p) {
  p += 0.35 * vec2(noise(p * 0.8 + time * 0.2), noise(p * 0.8 + 9.0 - time * 0.17));
  float a = cells(p, time * 0.9), b = cells(p * 1.37 + 4.0, -time * 0.75);
  return pow(min(a, b) * 1.35, 3.0) * 1.9;
}`;

const LEVEL = `
// Naiknya permukaan air di x.
float level(float x) {
  return texture(line, vec2((x / wide * ${POINTS - 1}.0 + 0.5) / ${POINTS}.0, 0.5)).r;
}`;

const FRAME = `
// Perbandingan sisi foto pemandangannya, lalu bagian mana yang tetap terlihat kalau terpotong.
uniform vec3 photo;
// Tinggi udara di atas airnya. Di bawah 0 kameranya di dalam air.
uniform float air;

vec2 frame(vec2 uv) {
  vec2 part = vec2(min(1.0, wide / photo.x), min(1.0, photo.x / wide));
  vec2 at = photo.yz * (1.0 - part) + uv * part;
  // Kameranya ikut terayun pelan oleh arus.
  return (at - 0.5) * 0.975 + 0.5 + vec2(0.008 * sin(time * 0.21), 0.006 * sin(time * 0.27 + 1.0));
}`;

/**
 * Cahaya di dalam airnya: jaringnya di dasar (merah), berkas sinarnya (hijau), dan permukaannya dilihat dari bawah (biru).
 * Berat tetapi lembut, jadi dihitung kecil lalu dibesarkan. Foto terumbunya tetap tajam.
 */
export const GLOW = `
precision highp float;
uniform vec2 size;
uniform float time, wide, horizon;
out vec4 color;
${NOISE}
${LIGHT}
${FRAME}

// Sinar matahari dari permukaan, menyebar dari satu titik di atas.
float beams(vec2 p) {
  vec2 d = p - vec2(wide * 0.66, -0.75);
  float angle = d.x / d.y;
  float rays = noise(vec2(angle * 13.0, time * 0.16)) * noise(vec2(angle * 29.0 + 5.0, time * 0.23));
  return smoothstep(0.16, 0.75, rays) * smoothstep(0.95, 0.0, p.y);
}

void main() {
  float unit = (1.0 + air) / size.y;
  vec2 p = vec2(gl_FragCoord.x * unit, (size.y - gl_FragCoord.y) * unit - air);
  if (p.y < -0.06) { color = vec4(0.0); return; }
  vec2 at = frame(vec2(p.x / wide, p.y));
  // Lantainya makin jauh makin dekat ke cakrawala.
  float down = at.y - horizon;
  float ground = smoothstep(0.02, 0.16, down);
  float depth = 1.0 / max(down, 0.02);
  float lit = ground > 0.0 ? web(vec2((at.x - 0.5) * depth * 3.4, depth * 2.1)) * ground : 0.0;
  float roof = max(p.y, 0.0);
  float glass = 0.0;
  if (roof < 0.17) {
    float far = 1.0 / (roof + 0.02);
    glass = noise(vec2(p.x * (3.0 + far * 0.16), far * 0.34 + time * 0.5)) * 0.65 + 0.35 * noise(vec2(p.x * (7.0 + far * 0.4) + 9.0, far * 0.7 - time * 0.4));
    glass = smoothstep(0.42, 0.78, glass) * smoothstep(0.17, 0.01, roof);
  }
  color = vec4(lit * 0.5, beams(p), glass, 1.0);
}`;

/**
 * Pandangan terbelah: langit dan laut lepas di atas, terumbu di bawah. Langit dan terumbunya foto asli. Yang dihitung:
 * garis airnya, permukaan yang dilihat dari bawah, cahaya matahari yang menari di dasar laut, dan malamnya.
 */
export const WATER = `
precision highp float;
uniform vec2 size;
uniform float time, night, wide;
uniform sampler2D reef, sky, line, glow;
out vec4 color;
${NOISE}
${LEVEL}

${FRAME}

vec3 clouds(vec2 p) {
  // Cakrawalanya di tepi bawah fotonya, dan fotonya berulang tanpa sambungan.
  vec2 at = vec2(fract((p.x - wide * 0.5) / 2.05 + 0.27 + time * 0.0016), 1.0 + (p.y + 0.05) / 0.34);
  vec3 c = textureLod(sky, at, 0.0).rgb;
  vec3 day = mix(c, vec3(0.78, 0.94, 1.0), 0.45 * smoothstep(0.6, 1.0, at.y));
  day += vec3(1.0, 0.96, 0.82) * 0.5 * exp(-dot(p - vec2(wide * 0.8, -0.27), p - vec2(wide * 0.8, -0.27)) * 60.0);
  if (night <= 0.0) return day;
  float puff = smoothstep(0.35, 0.95, c.r);
  vec3 dark = mix(vec3(0.006, 0.02, 0.085), vec3(0.03, 0.1, 0.24), smoothstep(-0.27, -0.04, p.y));
  vec2 grid = p * 34.0, id = floor(grid);
  vec2 star = fract(grid) - 0.2 - 0.6 * vec2(hash(id), hash(id + 7.0));
  float twinkle = 0.65 + 0.35 * sin(time * (1.0 + 2.0 * hash(id + 3.0)) + 40.0 * hash(id));
  dark += vec3(0.85, 0.93, 1.0) * smoothstep(0.09 * hash(id + 11.0), 0.0, length(star)) * step(0.55, hash(id + 5.0)) * twinkle;
  float moon = length(p - vec2(wide * 0.8, -0.18));
  dark += vec3(0.32, 0.5, 0.8) * 0.5 * exp(-moon * 11.0);
  dark = mix(dark, vec3(0.1, 0.17, 0.3) + 0.16 * exp(-moon * 6.0), puff * 0.75);
  dark = mix(dark, vec3(0.95, 0.96, 0.9) * (0.86 + 0.14 * noise(p * 90.0)), smoothstep(0.031, 0.028, moon));
  return mix(day, dark, night);
}

// Laut lepas di antara cakrawala dan garis airnya, memantulkan langitnya.
vec3 above(vec2 p) {
  float shore = p.y + 0.05;
  if (shore < 0.0) return clouds(p);
  float far = 1.0 / (shore + 0.006);
  float chop = noise(vec2(p.x * (6.0 + far * 0.22), far * 0.5 + time * 0.55)) - 0.5;
  vec3 mirror = clouds(vec2(p.x + chop * 0.03, -0.05 - shore * 2.4 - abs(chop) * 0.1));
  vec3 deep = mix(vec3(0.0, 0.42, 0.68), vec3(0.004, 0.04, 0.12), night);
  vec3 c = mix(deep, mirror, 0.42 + 0.3 * chop);
  float glitter = smoothstep(0.2, 0.42, chop) * exp(-abs(p.x - wide * 0.8) * 3.5);
  return c + mix(vec3(0.9), vec3(0.5, 0.62, 0.8), night) * glitter;
}

vec3 below(vec2 p) {
  vec2 at = frame(vec2(p.x / wide, p.y));
  vec2 sway = vec2(noise(at * 9.0 + time * 0.35), noise(at * 9.0 + 40.0 - time * 0.3)) - 0.5;
  vec3 c = texture(reef, at + sway * 0.0035).rgb;

  float roof = p.y + level(p.x);
  // Cahayanya ikut naik turun bersama permukaannya.
  vec3 shine = texture(glow, vec2(p.x / wide, 1.0 - (roof + air) / (1.0 + air))).rgb;
  float lit = shine.r * 2.0, glass = shine.b;
  float bright = dot(c, vec3(0.3, 0.55, 0.15));

  vec3 day = c * vec3(1.0, 1.12, 1.06) + (c * 1.25 + 0.03) * vec3(0.9, 1.0, 0.92) * lit * (0.35 + 0.6 * bright);
  day += vec3(0.42, 0.82, 0.92) * shine.g * 0.4;
  day = mix(day, vec3(0.1, 0.72, 0.9), 0.4 * smoothstep(0.3, 0.0, roof));
  day += vec3(0.5, 0.75, 0.72) * glass * 0.75;
  // Yang terlalu terang diredam pelan, supaya pasirnya tidak putih rata.
  day = mix(day, 1.0 - 0.38 * exp(-(day - 0.62) / 0.38), step(0.62, day));
  if (night <= 0.0) return day;

  vec3 dark = c * vec3(0.1, 0.27, 0.5) + vec3(0.0, 0.022, 0.075);
  // Karang ungu memang berpendar kalau disinari cahaya biru.
  float coral = smoothstep(0.012, 0.075, min(c.r, c.b) - c.g);
  float which = smoothstep(0.35, 0.65, noise(at * vec2(9.0, 7.0) + 3.0));
  vec3 neon = mix(vec3(0.1, 1.0, 0.62), vec3(1.0, 0.24, 0.72), which);
  neon = mix(neon, vec3(0.2, 0.55, 1.0), smoothstep(0.55, 0.8, noise(at * 6.0 + 20.0)));
  dark += neon * coral * (0.08 + bright * bright * 4.4) * (0.85 + 0.15 * sin(time * 0.9 + at.x * 14.0));
  dark += vec3(0.2, 0.42, 0.75) * shine.g * 0.34;
  dark += vec3(0.12, 0.3, 0.5) * glass * 0.7;
  return mix(day, dark, night);
}

void main() {
  float unit = (1.0 + air) / size.y;
  vec2 p = vec2(gl_FragCoord.x * unit, (size.y - gl_FragCoord.y) * unit - air);
  float roof = p.y + level(p.x);
  if (air < 0.0) roof = max(roof, 0.02);
  vec3 c = roof < 0.0 ? above(vec2(p.x, min(p.y, -0.0005))) : below(vec2(p.x, max(p.y, 0.0)));
  // Garis airnya: air yang menempel di kaca, tebal dan bening, dengan tepi yang menyala.
  float px = max(unit, 0.0014);
  float film = smoothstep(0.0, px, roof + 0.007) * smoothstep(px, 0.0, roof - 0.004);
  vec3 lens = mix(mix(vec3(0.45, 0.9, 1.0), vec3(0.1, 0.62, 0.84), smoothstep(-0.007, 0.004, roof)), mix(vec3(0.3, 0.5, 0.75), vec3(0.03, 0.14, 0.3), smoothstep(-0.007, 0.004, roof)), night);
  c = mix(c, lens, film * 0.8);
  c += mix(vec3(0.75), vec3(0.32, 0.45, 0.6), night) * smoothstep(1.6 * px, 0.0, abs(roof + 0.006));
  c *= 1.0 - 0.22 * smoothstep(0.022, 0.004, abs(roof - 0.012));
  color = vec4(c, 1.0);
}`;

// Tiap penghuni sebidang foto berjaring, yang jaringnya dilengkungkan sesuai cara renangnya.
export const BODIES = `#version 300 es
uniform vec4 body[${BATCH}];
uniform vec4 pose[${BATCH}];
uniform vec2 grid;
uniform float wide, air;
flat out int what;
out vec2 skinAt, spot, world;
out float lean, far, high;

void main() {
  int each = int(grid.x * grid.y) * 6;
  int n = gl_VertexID / each, rest = gl_VertexID % each;
  int square = rest / 6, corner = rest % 6;
  vec2 cell = vec2(square % int(grid.x), square / int(grid.x));
  vec2 st = (cell + vec2(corner == 1 || corner == 2 || corner == 4 ? 1 : 0, corner == 2 || corner == 4 || corner == 5 ? 1 : 0)) / grid;
  vec4 b = body[n], m = pose[n];
  // Bulatnya buntal ditumpangkan di depan koma ayunannya.
  float puff = floor(m.w) / 50.0;
  m.w = fract(m.w);
  what = int(floor(b.w / 2.0));
  far = b.w - 2.0 * float(what);
  lean = 0.0;
  high = st.y;
  spot = st * 2.0 - 1.0;
  vec2 d = (st - 0.5) * b.z;
  if (what < 20) {
    float w = 1.0 - st.x, t = st.y;
    bool little = what < ${KINDS};
    float tall = little ? 0.625 : 0.875;
    float span = b.z;
    vec2 at = vec2(st.x - 0.5, t - 0.5);
    if (what == ${KINDS}) {
      // Penyu: sirip depan dan belakangnya mengepak, tempurungnya diam.
      float over = max(0.0, abs(at.y) - 0.21);
      float front = smoothstep(-0.1, 0.3, at.x);
      at.y = sign(at.y) * (min(abs(at.y), 0.21) + over * (0.8 + 0.28 * cos(m.z) * mix(0.5, 1.0, front)));
      at.x += over * sin(m.z) * mix(-0.35, 0.8, front);
      lean = over * cos(m.z);
    } else if (what == ${KINDS + 1}) {
      // Pari: sayapnya terangkat lalu turun, ujungnya menyusul.
      float over = max(0.0, 0.62 - t);
      at.y = 0.12 - over * (0.74 + 0.4 * sin(m.z)) + max(0.0, t - 0.62);
      at.x -= over * (0.25 + 0.3 * cos(m.z - 0.4));
      at.y += 0.02 * sin(m.z - 2.0 - w * 3.0) * w;
      lean = over * 0.5 * cos(m.z);
    } else if (what == ${KINDS + 2}) {
      // Ubur-ubur: payungnya menguncup, tentakelnya menyusul.
      span = b.z / tall;
      float squeeze = (m.w - 0.5) * 2.0;
      at.x *= 1.0 - 0.2 * squeeze * smoothstep(0.05, 0.4, t);
      at.x += 0.16 * t * t * sin(t * 5.0 - m.z * 0.8);
      at.y *= 1.0 + 0.07 * squeeze;
    } else if (what == ${KINDS + 6}) {
      // Kuda laut berdiri tegak. Ekornya terayun arus.
      span = b.z / tall;
      at.x += 0.05 * t * t * sin(m.z * 0.8 - t * 4.0);
    } else if (what == ${KINDS + 7}) {
      // Ujung lengan bintang lautnya terangkat bergantian.
      span = b.z / tall;
      float reach = length(at) * 2.0;
      at *= 1.0 + 0.05 * reach * sin(atan(at.y, at.x) * 2.0 + m.z);
    } else if (what == ${KINDS + 3}) {
      // Lumba-lumba mengayun ekornya naik turun, bukan ke samping.
      at.y += 0.13 * m.w * w * w * sin(w * 3.4 - m.z);
    } else {
      // Ekor ikan mengayun ke arah kaca dan menjauh: dari samping badannya memendek, membesar, dan berubah terang.
      float swing = m.w * w * w;
      lean = swing * sin(w * 4.2 - m.z);
      at.x = 0.5 - w / (1.0 + 0.2 * lean * lean);
      at.y /= 1.0 + 0.126 * swing * sin(w * 4.2 - m.z + 0.9);
      // Buntal mengembung: badannya membulat, ekornya tidak.
      float middle = (st.x - 0.62) / 0.36;
      float bulge = puff * sqrt(max(0.0, 1.0 - middle * middle));
      at.y = at.y * (1.0 + 0.95 * bulge) + 0.05 * bulge;
      at.x *= 1.0 - 0.1 * puff;
    }
    at.x *= max(abs(m.x), 0.2);
    at.y *= tall;
    float c = cos(m.y), s = sin(m.y);
    at = vec2(c * at.x - s * at.y, s * at.x + c * at.y);
    at.x *= m.x < 0.0 ? -1.0 : 1.0;
    d = at * span;
    int k = little ? what : what - ${KINDS};
    vec2 sheet = little ? vec2(4, 3) : vec2(3, 3);
    skinAt = (vec2(k % int(sheet.x), k / int(sheet.x)) + st) / sheet;
  } else if (what == 23) {
    // Percikan memanjang searah geraknya.
    float s = min(1.6, length(m.xy) * 1.6);
    vec2 to = normalize(m.xy + vec2(0.0001, 0.0));
    vec2 q = d * vec2(1.0 + s, 1.0 - 0.2 * s);
    d = vec2(to.x * q.x - to.y * q.y, to.y * q.x + to.x * q.y);
  }
  world = b.xy + d;
  gl_Position = vec4(world.x / wide * 2.0 - 1.0, 1.0 - (world.y + air) / (1.0 + air) * 2.0, 0.0, 1.0);
}`;

export const SKINS = `
precision highp float;
precision highp int;
uniform float time, night, wide;
uniform sampler2D shoal, sea, line;
flat in int what;
in vec2 skinAt, spot, world;
in float lean, far, high;
out vec4 color;
${NOISE}
// Jaring cahaya yang murah untuk punggung ikan: dua lapis garis yang berjalan berlawanan.
float dapple(vec2 p) {
  float a = 1.0 - abs(2.0 * noise(p + vec2(time * 0.5, -time * 0.3)) - 1.0);
  float b = 1.0 - abs(2.0 * noise(p * 1.4 + vec2(7.0 - time * 0.45, time * 0.35)) - 1.0);
  return pow(a * b, 3.0) * 1.6;
}
${LEVEL}

void main() {
  float roof = world.y + level(world.x);
  float under = smoothstep(-0.003, 0.003, roof);
  if (what >= 20) {
    float r = length(spot);
    if (r > 1.0) discard;
    if (what == 20) {
      vec3 crumb = mix(vec3(0.62, 0.24, 0.05), vec3(1.0, 0.72, 0.34), smoothstep(0.7, -0.7, spot.y + spot.x * 0.4));
      color = vec4(crumb * mix(1.0, 0.6, night), 1.0) * smoothstep(1.0, 0.72, r);
    } else if (what == 21) {
      // Gelembung udara: bening di tengah, terang di tepi, langitnya terpantul di atas.
      float rim = smoothstep(0.55, 0.95, r) * smoothstep(1.0, 0.92, r);
      float shine = smoothstep(0.34, 0.05, length(spot - vec2(-0.34, -0.4))) + 0.4 * smoothstep(0.3, 0.0, length(spot - vec2(0.36, 0.42)));
      float a = clamp(0.1 + rim * 0.62 + shine, 0.0, 1.0) * smoothstep(1.0, 0.92, r);
      color = vec4(mix(vec3(0.82, 0.97, 1.0), vec3(0.35, 0.62, 0.95), night) * a, a);
    } else if (what == 22) {
      float a = pow(1.0 - r, 2.2) * far;
      color = vec4(mix(vec3(0.1, 0.72, 1.0), vec3(0.8, 1.0, 1.0), smoothstep(0.35, 0.0, r)) * a * 1.5, a * 0.25);
    } else {
      float a = smoothstep(1.0, 0.7, r) * (0.55 + 0.45 * smoothstep(0.5, -0.6, spot.y));
      color = vec4(mix(vec3(0.94, 0.99, 1.0), vec3(0.45, 0.62, 0.86), night) * a, a);
    }
    return;
  }
  vec4 skin = what < ${KINDS} ? texture(shoal, skinAt) : texture(sea, skinAt);
  if (skin.a < 0.01) discard;
  vec3 hue = skin.rgb;
  vec3 water = mix(vec3(0.04, 0.5, 0.78), vec3(0.01, 0.075, 0.19), night);
  if (what == ${KINDS + 2}) {
    // Badannya bening, jadi cahayanya tembus. Malamnya ia sendiri yang menyala.
    hue = mix(hue * mix(vec3(1.08), vec3(0.72, 0.95, 1.05), far), hue * vec3(0.42, 0.72, 1.1) + vec3(0.1, 0.32, 0.6) * skin.a * (0.55 + 0.25 * sin(time * 1.4 + high * 4.0)), night);
    color = vec4(hue, skin.a) * (1.0 - 0.35 * far);
    return;
  }
  // Punggungnya kena sinar dari atas, perutnya lebih teduh.
  float light = (1.0 + 0.38 * lean) * mix(1.18, 0.76, smoothstep(0.2, 0.85, high));
  if (night < 1.0 && under > 0.0) light += 0.55 * dapple(world * 13.0) * smoothstep(0.66, 0.2, high) * (1.0 - night) * under;
  vec3 lit = hue * light;
  if (what == ${KINDS + 7}) lit = hue * mix(1.05, 1.0, high);
  if (what == ${KINDS + 3}) lit += vec3(0.1, 0.16, 0.2) * skin.a * smoothstep(0.75, 0.3, high);
  lit = mix(lit, lit * vec3(0.36, 0.52, 0.82) + hue * hue * 0.3, night);
  color = vec4(mix(lit, water * skin.a, (0.04 + far * 0.32) * under), skin.a);
}`;
