import { forward, groundOf, LIFT, onPlane, RING, SIZE, type Cloud, type Plane, type Ring, type Spot3 } from '../lib/plane';
import { SIDES, type Three } from '../lib/relief';
import { FLAT } from '../lib/shade';
import { compile, NOISE, settled } from './shader';

export interface Camera extends Spot3 {
  yaw: number;
  pitch: number;
  roll: number;
}

export interface Land {
  heights: Three<Float32Array>;
  photos: Three<TexImageSource>;
  /** Arah hadap tanah, bayangan gunung, dan terangnya langit di sana, dari `shadeOf`. */
  shades: Three<Uint8Array>;
  /** Setengah lebar (ke timur) dan setengah tinggi (ke selatan) ketiga petaknya, dalam kilometer. */
  half: Three<{ x: number; z: number }>;
  scale: number;
}

export interface Pictures {
  sky: TexImageSource;
  /** Terang gelap batuan dan tajuk pohon dari atas, untuk ditumpuk ke foto satelitnya. */
  rock: TexImageSource;
  trees: TexImageSource;
  cloud: TexImageSource;
}

/** Cincin yang baru dilewati atau terlewat, `age` detik yang lalu. */
export interface Burst {
  ring: Ring;
  age: number;
}

export interface Scene3 {
  camera: Camera;
  /** Tangen separuh sudut pandang tegaknya. */
  lens: number;
  /** `above`: setinggi apa di atas tanah, untuk bayangannya. */
  plane: (Plane & { above: number }) | null;
  clouds: Cloud[];
  rings: Ring[];
  next: number;
  /** Detik, untuk ombak, awan, dan kilaunya. */
  time: number;
  bursts: Burst[];
  /** Jejak uap dari kedua ujung sayap, dari yang terlama: x, y, z, lalu tebalnya. */
  trails: number[][];
}

export interface ReliefView {
  load(land: Land): void;
  draw(width: number, height: number, scene: Scene3): void;
}

/** Matahari di foto langitnya, supaya kilaunya searah. */
const SUN = [0.375, 0.737, -0.562] as const;
/** Cahaya di tanah datang dari arah yang sama, tetapi lebih rendah, supaya lerengnya berbayangan panjang. */
export const LOW_SUN = [0.471, 0.53, -0.706] as const;
/** Separuh sudut pandang tegaknya. */
export const LENS = Math.tan((52 / 2) * (Math.PI / 180));

const SKY = `
uniform sampler2D sky;
vec3 heaven(vec3 d, float blur) {
  // Kabut kelabu di kaki langitnya dilewati, dan birunya dibuat lebih jernih.
  float up = clamp(0.1 + 0.9 * asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.1, 0.98);
  vec3 air = textureLod(sky, vec2(fract(atan(d.x, -d.z) / 6.2831853 + 0.5), 1.0 - up), blur).rgb;
  float grey = dot(air, vec3(0.3, 0.6, 0.1));
  return clamp(mix(vec3(grey), air, 1.4) * vec3(0.98, 1.07, 1.12), 0.0, 1.0);
}
vec3 haze(vec3 d) {
  return mix(heaven(vec3(d.x, 0.05, d.z), 7.0), vec3(0.6, 0.8, 0.97), 0.6);
}
float mistAt(float away, float scale) {
  return 1.0 - exp(-pow(away / (42.0 * sqrt(scale)), 1.35));
}`;

const LAND_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 grid;
uniform mat4 see;
uniform vec2 halfNear, halfMiddle, halfFar;
uniform float lift;
uniform sampler2D highNear, highMiddle, highFar;
out vec3 at;
float edge(vec2 p) {
  return 1.0 - smoothstep(0.86, 0.985, max(abs(p.x), abs(p.y)));
}
void main() {
  vec2 flat2 = grid * halfFar, inner = flat2 / halfNear, between = flat2 / halfMiddle;
  float high = mix(textureLod(highFar, grid * 0.5 + 0.5, 0.0).r, textureLod(highMiddle, between * 0.5 + 0.5, 0.0).r, edge(between));
  high = mix(high, textureLod(highNear, inner * 0.5 + 0.5, 0.0).r, edge(inner));
  at = vec3(flat2.x, high * lift, flat2.y);
  gl_Position = see * vec4(at, 1.0);
}`;

const LAND = `
precision highp float;
in vec3 at;
uniform vec2 halfNear, halfMiddle, halfFar;
uniform float lift, scale, time, close;
uniform vec3 eye, sun, low;
/** Bayangan pesawat: letaknya di tanah, arahnya, dan pekatnya. */
uniform vec4 shadow;
uniform sampler2D photoNear, photoMiddle, photoFar, shadeNear, shadeMiddle, shadeFar, rock, trees;
out vec4 color;
${NOISE}
${SKY}
float edge(vec2 p) {
  return 1.0 - smoothstep(0.86, 0.985, max(abs(p.x), abs(p.y)));
}
float bar(vec2 p, vec2 a, vec2 b) {
  vec2 q = p - a, d = b - a;
  return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0));
}
void main() {
  vec2 inner = at.xz / halfNear, between = at.xz / halfMiddle;
  float m1 = edge(between), m0 = edge(inner) * m1;
  vec2 near = inner * 0.5 + 0.5, middle = between * 0.5 + 0.5, far = at.xz / halfFar * 0.5 + 0.5;
  // Hanya petak yang tampak di titik itu yang dibaca.
  vec2 right = dFdx(at.xz) * 0.5, down = dFdy(at.xz) * 0.5;
  vec3 photo = vec3(0.0);
  vec4 shape = vec4(0.0);
  if (m0 > 0.0) {
    photo += m0 * textureGrad(photoNear, near, right / halfNear, down / halfNear).rgb;
    shape += m0 * textureGrad(shadeNear, near, right / halfNear, down / halfNear);
  }
  if (m1 > m0) {
    photo += (m1 - m0) * textureGrad(photoMiddle, middle, right / halfMiddle, down / halfMiddle).rgb;
    shape += (m1 - m0) * textureGrad(shadeMiddle, middle, right / halfMiddle, down / halfMiddle);
  }
  if (m1 < 1.0) {
    photo += (1.0 - m1) * textureGrad(photoFar, far, right / halfFar, down / halfFar).rgb;
    shape += (1.0 - m1) * textureGrad(shadeFar, far, right / halfFar, down / halfFar);
  }
  vec2 lean = (shape.xy * 255.0 - ${FLAT}.0) / 127.0;
  vec3 plain = normalize(vec3(lean.x, sqrt(max(0.02, 1.0 - dot(lean, lean))), lean.y));
  vec2 shade = shape.zw;
  vec3 way = at - eye;
  float away = length(way);
  way /= away;

  float leaf = smoothstep(0.008, 0.05, photo.g - photo.r) * smoothstep(-0.03, 0.02, photo.g - photo.b);
  float sea = (1.0 - smoothstep(1.0, 4.0, abs(at.y / lift))) * smoothstep(0.9992, 0.99995, plain.y);
  leaf *= 1.0 - sea;

  // Fotonya sepuluh meter tiap piksel. Yang lebih halus dari itu: pohon di hutannya, batuan di sisanya.
  vec2 fine = at.xz / scale;
  float reach = exp(-away / scale * 0.16);
  float stand = texture(trees, fine * 2.7).r;
  vec3 normal = plain;
  float cover = 1.0;
  if (reach > 0.02) {
    float tiny = 1.5 / 512.0;
    vec2 bump = vec2(texture(trees, fine * 2.7 + vec2(tiny, 0)).r - stand, texture(trees, fine * 2.7 + vec2(0, tiny)).r - stand);
    normal = normalize(plain - vec3(bump.x, 0.0, bump.y) * 5.5 * leaf * reach);
    cover = mix(1.0, 0.5 + 0.8 * stand, leaf * (0.25 + 0.75 * reach));
    vec3 wall = abs(plain);
    float steep = smoothstep(0.84, 0.62, plain.y) * close;
    float grit = texture(rock, fine * 1.9).r;
    if (steep > 0.01) grit = mix(grit, wall.x > wall.z ? texture(rock, vec2(fine.y, at.y / scale) * 2.3).r : texture(rock, vec2(fine.x, at.y / scale) * 2.3).r, steep);
    grit = grit - 0.5 + (texture(rock, fine * 7.3).r - 0.5) * 0.5;
    cover *= 1.0 + grit * 0.85 * reach * (1.0 - 0.75 * leaf) * (1.0 - sea);
  }

  vec3 ground = pow(photo, vec3(0.78)) * 1.18;
  float dull = dot(ground, vec3(0.3, 0.6, 0.1));
  // Yang warnanya sudah kuat, seperti gurun merah, tidak ditambah lagi.
  float rich = 1.0 - min(ground.r, min(ground.g, ground.b)) / max(0.05, max(ground.r, max(ground.g, ground.b)));
  ground = mix(vec3(dull), ground, mix(1.45, 0.92, rich));
  ground *= mix(vec3(1.05, 1.0, 0.95), vec3(1.06, 1.16, 0.74), leaf);
  // Bayangan awan yang bergeser pelan.
  float drift = smoothstep(0.42, 0.66, noise(fine * 0.42 + time * vec2(0.012, 0.007)) * 0.7 + noise(fine * 1.1 + time * 0.012) * 0.3);
  float lit = shade.r * (1.0 - 0.42 * drift) * max(0.0, dot(normal, low)) / low.y;
  vec3 light = shade.g * vec3(0.4, 0.47, 0.6) * (0.75 + 0.25 * normal.y) + lit * vec3(0.92, 0.82, 0.64);
  if (shadow.w > 0.0) {
    vec2 p = at.xz - shadow.xy;
    float c = cos(shadow.z), s = sin(shadow.z);
    p = vec2(abs(p.x * c + p.y * s), p.y * c - p.x * s) / (scale * ${SIZE});
    float body = min(bar(p, vec2(0, -0.95), vec2(0, 0.95)) - 0.1, min(bar(p, vec2(0, 0.0), vec2(1.0, 0.44)) - 0.13, bar(p, vec2(0, 0.86), vec2(0.36, 1.0)) - 0.07));
    light *= 1.0 - shadow.w * (1.0 - smoothstep(-0.06, 0.18, body)) * shade.r;
  }
  ground *= light * cover;
  ground = clamp(ground, 0.0, 1.0);
  ground = mix(ground, ground * ground * (3.0 - 2.0 * ground), 0.45);

  if (sea > 0.0) {
    vec2 ripple = at.xz * 14.0;
    float roll = time * 0.5;
    vec3 wave = normalize(vec3((noise(ripple + roll) + noise(ripple * 2.7 - roll) - 1.0) * 0.07, 1.0, (noise(ripple.yx + 7.0 - roll) + noise(ripple.yx * 2.7 + roll) - 1.0) * 0.07));
    wave = normalize(mix(vec3(0, 1, 0), wave, exp(-away / scale * 0.12) * 0.9 + 0.1));
    vec3 back = reflect(way, wave);
    back.y = abs(back.y);
    float skim = 0.04 + 0.8 * pow(1.0 - max(0.0, -way.y), 4.0);
    vec3 water = mix(photo * 1.2, vec3(0.015, 0.2, 0.34), 0.8);
    water = mix(water, heaven(back, 3.0), skim) + pow(max(0.0, dot(back, sun)), 260.0) * 0.8;
    ground = mix(ground, water, sea);
  }
  float mist = mistAt(away, scale);
  mist = max(mist, smoothstep(0.8, 1.0, max(abs(at.x / halfFar.x), abs(at.z / halfFar.y))));
  color = vec4(mix(ground, haze(way), mist), 1.0);
}`;

const SKY_VERTEX = `#version 300 es
precision highp float;
uniform vec3 ahead, right, over;
uniform vec2 lens;
out vec3 way;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  way = ahead + right * p.x * lens.x + over * p.y * lens.y;
  gl_Position = vec4(p, 0.9999, 1.0);
}`;
const SKY_FRAGMENT = `
precision highp float;
in vec3 way;
out vec4 color;
${SKY}
void main() {
  vec3 d = normalize(way);
  color = vec4(mix(haze(d), heaven(d, 0.0), smoothstep(-0.01, 0.09, d.y)), 1.0);
}`;

const SOLID_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 spot;
layout(location = 1) in vec3 facing;
layout(location = 2) in vec4 paint;
uniform mat4 see;
uniform vec3 place, east, up, south;
uniform float size;
out vec3 at, normal, own;
out vec4 base;
void main() {
  mat3 turn = mat3(east, up, south);
  at = place + turn * spot * size;
  normal = turn * facing;
  own = spot;
  base = paint;
  gl_Position = see * vec4(at, 1.0);
}`;
/** Pesawatnya. Badan, sayap, dan ekornya dicat di sini, supaya jendela dan garisnya tajam dari dekat. */
const CRAFT = `
precision highp float;
in vec3 at, normal, own;
in vec4 base;
uniform vec3 eye, sun;
out vec4 color;
${SKY}
float cut(float d) {
  return clamp(0.5 - d / max(fwidth(d), 1e-5), 0.0, 1.0);
}
float box(vec2 p, vec2 half2, float round1) {
  vec2 q = abs(p) - half2 + round1;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round1;
}
void main() {
  vec3 blue = vec3(0.02, 0.27, 0.72), aqua = vec3(0.06, 0.68, 0.93), lime = vec3(0.5, 0.85, 0.12);
  vec3 body = base.rgb;
  float gloss = 0.07, glass = 0.0;
  float z = own.z, y = own.y;
  if (base.a > 0.5 && base.a < 1.5) {
    // Lambung: putih, dengan ombak biru yang naik ke ekornya.
    float wave = -0.05 + 0.028 * sin(z * 3.4 + 0.6) + 0.21 * smoothstep(0.25, 0.95, z);
    body = mix(vec3(0.97, 0.985, 1.0), vec3(0.8, 0.86, 0.92), smoothstep(-0.06, -0.12, y));
    body = mix(body, lime, cut(abs(y - wave - 0.012) - 0.007));
    body = mix(body, mix(blue, aqua, smoothstep(-0.7, 0.8, z)), cut(y - wave));
    float side = smoothstep(0.03, 0.05, abs(own.x));
    float row = (fract(z * 21.0) - 0.5) / 21.0;
    float pane = cut(box(vec2(row, y - 0.032), vec2(0.0125, 0.0155), 0.009)) * step(-0.7, z) * step(z, 0.56) * side;
    float door = cut(abs(box(vec2(abs(z + 0.05) - 0.69, y - 0.016), vec2(0.022, 0.05), 0.01)) - 0.0018) * side;
    body = mix(body, vec3(0.4, 0.47, 0.55), door * 0.7);
    // Kaca depannya melingkar, dengan tiang di antaranya.
    float wind = box(vec2(z + 0.875 + y * 0.5, y - 0.052), vec2(0.036, 0.021), 0.008);
    float post = min(abs(own.x) - 0.003, abs(abs(own.x) - 0.052) - 0.003);
    glass = max(pane, cut(wind) * (1.0 - cut(post)));
  } else if (base.a > 1.5 && base.a < 2.5) {
    // Sayap: ujungnya biru, dengan garis sirip kemudinya.
    float out1 = abs(own.x);
    body = mix(vec3(0.87, 0.91, 0.95), mix(blue, aqua, smoothstep(0.8, 1.0, out1)), cut(0.8 - out1));
    body = mix(body, lime, cut(abs(out1 - 0.785) - 0.008));
    float trail = z - (0.075 + 0.36 * out1);
    body *= 1.0 - 0.3 * cut(abs(trail) - 0.0022) * step(0.14, out1) * step(out1, 0.78);
    body *= 1.0 - 0.3 * cut(min(abs(out1 - 0.46), abs(out1 - 0.76)) - 0.0022) * step(0.0, trail);
  } else if (base.a > 2.5) {
    // Ekor tegaknya.
    float wave = y - 0.27 - 0.09 * sin(z * 9.0 - 0.6);
    body = mix(mix(blue, aqua, smoothstep(0.1, 0.5, y)), vec3(0.97), cut(abs(wave) - 0.022));
    body = mix(body, lime, cut(abs(wave - 0.045) - 0.01));
  }
  if (glass > 0.0) {
    body = mix(body, vec3(0.03, 0.07, 0.13), glass);
    gloss = mix(gloss, 0.3, glass);
  }
  vec3 n = normalize(normal), way = normalize(at - eye);
  if (dot(n, way) > 0.0) n = -n;
  vec3 back = reflect(way, n);
  vec3 mirror = back.y > 0.0 ? heaven(back, 3.0) : mix(vec3(0.17, 0.25, 0.14), haze(back), 0.35 + 0.65 * smoothstep(-0.3, 0.0, back.y));
  float rim = gloss + (0.85 - gloss) * pow(1.0 - max(0.0, -dot(n, way)), 4.0);
  vec3 sheen = mix(vec3(0.22, 0.3, 0.2), vec3(0.52, 0.62, 0.78), 0.5 + 0.5 * n.y);
  vec3 lit = body * (sheen + vec3(1.0, 0.94, 0.82) * 0.72 * max(0.0, dot(n, sun)));
  lit = mix(lit, mirror, rim) + vec3(1.0, 0.97, 0.9) * (pow(max(0.0, dot(back, sun)), 90.0) * 0.9 + pow(max(0.0, dot(back, sun)), 12.0) * 0.08);
  color = vec4(lit, 1.0);
}`;
/** Cincin kaca: tepinya memantulkan langit, isinya bening berwarna. */
const HOOP = `
precision highp float;
in vec3 at, normal, own;
in vec4 base;
uniform vec3 eye, sun, tint;
uniform float time, glow, scale;
out vec4 color;
${SKY}
void main() {
  vec3 n = normalize(normal), way = at - eye;
  float away = length(way);
  way /= away;
  if (dot(n, way) > 0.0) n = -n;
  vec3 back = reflect(way, n);
  vec3 mirror = back.y > 0.0 ? heaven(back, 3.0) : tint * 0.45;
  float face = max(0.0, -dot(n, way));
  float rim = 0.1 + 0.75 * pow(1.0 - face, 3.0);
  float turn = atan(own.x, own.y);
  float run = pow(0.5 + 0.5 * cos(turn - time * 2.6), 14.0) * glow;
  vec3 body = tint * (0.5 + 0.34 * n.y + 0.45 * max(0.0, dot(n, sun))) + tint * pow(face, 2.5) * 0.35;
  vec3 lit = mix(body, mirror, rim) + mix(vec3(1.0), tint, 0.3) * run * 0.9;
  lit += vec3(1.0) * (pow(max(0.0, dot(back, sun)), 80.0) + smoothstep(0.62, 0.8, dot(n, normalize(vec3(0.0, 1.0, 0.0) - way * 0.6))) * 0.32);
  color = vec4(mix(lit, haze(way), mistAt(away, scale) * 0.7), 1.0);
}`;

/** Gambar datar di pemandangannya: awan, pendar cincin, cahaya lampu, dan percikan. */
const CARD_VERTEX = `#version 300 es
precision highp float;
uniform mat4 see;
uniform vec3 place, east, up;
uniform vec2 size;
out vec2 uv;
out vec3 at;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  at = place + east * uv.x * size.x + up * uv.y * size.y;
  gl_Position = see * vec4(at, 1.0);
}`;
const CLOUD = `
precision highp float;
in vec2 uv;
in vec3 at;
uniform vec3 eye;
uniform sampler2D cloud;
uniform float flip, scale;
out vec4 color;
${SKY}
void main() {
  vec4 puff = texture(cloud, vec2(uv.x * flip, -uv.y) * 0.5 + 0.5);
  vec3 way = at - eye;
  float away = length(way);
  // Yang ditembus menipis di depan mata, dan yang sangat jauh menyatu dengan udaranya.
  float seen = puff.a * smoothstep(0.12, 1.1, away / scale) * 0.94;
  vec3 lit = puff.rgb / max(puff.a, 0.01) * mix(vec3(0.8, 0.87, 0.96), vec3(1.03, 1.02, 1.0), smoothstep(-0.7, 0.5, uv.y));
  color = vec4(mix(min(lit, 1.0), haze(way / away), mistAt(away, scale) * 0.85) * seen, seen);
}`;
/** `kind` 0: pendar dan selaput cincinnya, 1: cahaya bulat, 2: gelombang saat cincinnya dilewati. */
const GLOW = `
precision highp float;
in vec2 uv;
in vec3 at;
uniform vec3 tint;
uniform float kind, power, time;
out vec4 color;
void main() {
  float r = length(uv);
  float light;
  vec3 hue = tint;
  if (kind < 0.5) {
    r *= 1.7;
    float inside = smoothstep(0.35, 1.0, r) * step(r, 1.03);
    float sheen = pow(max(0.0, 1.0 - abs(uv.x + uv.y * 0.5 - 0.0 - 2.4 * (fract(time * 0.28) * 2.0 - 1.0))), 6.0) * step(r, 1.0);
    light = exp(-abs(r - 1.07) * 8.0) * 0.6 * smoothstep(1.7, 1.3, r) + inside * 0.14 + sheen * 0.14;
    hue = mix(tint, vec3(1.0), 0.35 * sheen);
  } else if (kind < 1.5) {
    light = pow(max(0.0, 1.0 - r), 2.4);
    hue = mix(tint, vec3(1.0), pow(max(0.0, 1.0 - r), 6.0));
  } else light = (exp(-abs(r - 0.86) * 16.0) + 0.1 * smoothstep(0.0, 0.86, r)) * smoothstep(1.0, 0.9, r);
  color = vec4(hue * light * power, 0.0);
}`;
/** Percikan dari cincin yang dilewati. Tiap titiknya dihitung dari nomornya, jadi tidak ada yang disimpan. */
const SPARK_VERTEX = `#version 300 es
precision highp float;
uniform mat4 see;
uniform vec3 place, east, south, eye;
uniform float size, age, tall;
out float bright;
float pick(float n) {
  return fract(sin(n * 91.345 + 3.7) * 47453.53);
}
void main() {
  float id = float(gl_VertexID);
  float turn = (id + pick(id)) * 0.0654498, quick = pick(id + 40.0), wide = pick(id + 80.0) - 0.5;
  float grown = 1.0 - exp(-age * (1.6 + quick * 2.0));
  vec3 out1 = east * sin(turn) + vec3(0, 1, 0) * cos(turn);
  vec3 at = place + (out1 * (1.05 + grown * (0.25 + quick * 0.85)) + south * (wide * grown * 1.5 - grown * 0.9)) * size;
  at.y -= age * age * 0.32 * size;
  bright = pow(max(0.0, 1.0 - age / (0.7 + quick * 0.7)), 1.4);
  gl_Position = see * vec4(at, 1.0);
  gl_PointSize = clamp(tall * size * (0.05 + 0.07 * pick(id + 120.0)) / max(0.02, distance(at, eye)), 1.0, 26.0);
}`;
const SPARK = `
precision highp float;
in float bright;
uniform vec3 tint;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  // Kilau berujung empat.
  float star = max(0.0, 1.0 - r) * 0.8 + max(0.0, 1.0 - abs(p.x) * 9.0) * max(0.0, 1.0 - abs(p.y)) + max(0.0, 1.0 - abs(p.y) * 9.0) * max(0.0, 1.0 - abs(p.x));
  color = vec4(mix(tint, vec3(1.0), 0.45 * max(0.0, 1.0 - r)) * star * bright, 0.0);
}`;
const TRAIL_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 spot;
layout(location = 1) in vec2 part;
uniform mat4 see;
out vec2 uv;
void main() {
  uv = part;
  gl_Position = see * vec4(spot, 1.0);
}`;
const TRAIL = `
precision highp float;
in vec2 uv;
out vec4 color;
void main() {
  float thick = (1.0 - uv.x * uv.x) * uv.y;
  color = vec4(vec3(0.96, 0.985, 1.0) * thick, thick);
}`;

type Vec = [number, number, number];
interface Mesh {
  spots: number[];
  order: number[];
}

/** Kisinya digambar per petak selebar ini, supaya yang di luar layar bisa dilewati. */
const TILE = 32;

/** Kisi yang rapat di tengah dan makin renggang ke tepi. `centre`: bagian tengahnya, dari seluruh lebarnya. */
function gridOf(side: number, centre: number): { spots: Float32Array; order: Uint32Array; line: number[] } {
  const line = Array.from({ length: side + 1 }, (_, i) => {
    const s = (i / side) * 2 - 1;
    const [dense, inside] = [0.64, centre * 1.02];
    const far = Math.max(0, Math.abs(s) - dense) / (1 - dense);
    // Di batasnya jarak antargarisnya sama, lalu melebar perlahan.
    const pace = (inside / dense) * (1 - dense);
    return Math.sign(s) * (Math.min(1, Math.abs(s) / dense) * inside + pace * far + (1 - inside - pace) * far ** 3);
  });
  const spots = new Float32Array((side + 1) ** 2 * 2);
  const order = new Uint32Array(side * side * 6);
  let [i, k] = [0, 0];
  for (const z of line) for (const x of line) [spots[i++], spots[i++]] = [x, z];
  for (let tile = 0; tile < (side / TILE) ** 2; tile++) {
    const [top, left] = [Math.floor((tile * TILE) / side) * TILE, (tile * TILE) % side];
    for (let row = top; row < top + TILE; row++) {
      for (let column = left; column < left + TILE; column++) {
        const a = row * (side + 1) + column;
        for (const corner of [a, a + side + 1, a + 1, a + 1, a + side + 1, a + side + 2]) order[k++] = corner;
      }
    }
  }
  return { spots, order, line };
}

const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec): Vec => {
  const long = Math.hypot(...v) || 1;
  return [v[0] / long, v[1] / long, v[2] / long];
};
const less = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Permukaan melengkung dari `at(u, v)`, dengan arah hadap yang halus. `kind`: cat mana yang dipakai di `CRAFT`. */
function sheet(mesh: Mesh, across: number, along: number, at: (u: number, v: number) => Vec, paint: (u: number, v: number) => Vec, kind = 0): void {
  const first = mesh.spots.length / 10;
  const tiny = 1e-3;
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      const [u, v] = [i / across, j / along];
      const side = Math.min(1 - tiny, Math.max(tiny, v));
      const facing = unit(cross(less(at(u + tiny, side), at(u - tiny, side)), less(at(u, side + tiny), at(u, side - tiny))));
      mesh.spots.push(...at(u, v), ...facing, ...paint(u, v), kind);
    }
  }
  for (let j = 0; j < along; j++) {
    for (let i = 0; i < across; i++) {
      const a = first + j * (across + 1) + i;
      mesh.order.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
    }
  }
}

const TURN = Math.PI * 2;
/** Ujung sayap kanannya, tempat lampu dan jejak uapnya. */
export const WING_TIP = [1.03, 0.18, 0.48] as const;

/** Pesawat penumpang yang menghadap utara, panjangnya dua satuan. */
function planeMesh(): Mesh {
  const mesh: Mesh = { spots: [], order: [] };
  const [white, dark, steel, chrome]: Vec[] = [[0.95, 0.97, 1], [0.04, 0.05, 0.07], [0.55, 0.6, 0.66], [0.82, 0.86, 0.9]];
  const nose = 0.13;
  /** Jari-jari badannya: hidung lonjong, lurus, lalu meruncing ke ekor. */
  const thick = (v: number) => 0.118 * (v < nose ? Math.sqrt(Math.max(0, 1 - (1 - v / nose) ** 2)) ** 0.92 : v > 0.64 ? 1 - 0.88 * ((v - 0.64) / 0.36) ** 1.55 : 1);
  // Hidungnya sedikit turun, ekornya naik.
  const rise = (v: number) => (v < nose ? -0.03 * (1 - v / nose) ** 2 : v > 0.64 ? 0.085 * ((v - 0.64) / 0.36) ** 1.5 : 0);
  sheet(mesh, 40, 72, (u, v) => {
    // Titiknya dirapatkan di hidungnya, yang paling melengkung.
    const s = v < 0.35 ? (v / 0.35) ** 2 * nose : nose + ((v - 0.35) / 0.65) * (1 - nose);
    return [Math.sin(u * TURN) * thick(s), Math.cos(u * TURN) * thick(s) * 1.04 + rise(s), -1 + s * 2];
  }, () => white!, 1);
  /** Sayap tipis dari pangkal ke ujung. Depannya tumpul, belakangnya tajam. */
  const wing = (root: Vec, tip: Vec, wide: [number, number], fat: number, up: Vec, kind: number, bend = 0) =>
    sheet(mesh, 24, 18, (u, v) => {
      const chord = wide[0] + (wide[1] - wide[0]) * v ** 0.85;
      const [c, s] = [Math.cos(u * TURN), Math.sin(u * TURN)];
      const deep = fat * chord * s * Math.sqrt(Math.max(0, (1 + c) / 2 + 0.02)) * (0.5 + 0.5 * (1 - c)) * (v > 0.98 ? 0.3 : 1);
      return [0, 1, 2].map((i) => root[i]! + (tip[i]! - root[i]!) * v + (i === 2 ? chord * -0.5 * c : 0) + up[i]! * (deep + bend * v * v)) as Vec;
    }, () => white!, kind);
  for (const s of [1, -1]) {
    wing([0.05 * s, -0.055, -0.02], [0.97 * s, 0.03, 0.4], [0.42, 0.12], 0.13, [0, 1, 0], 2, 0.05);
    // Ujungnya menekuk ke atas.
    wing([0.965 * s, 0.078, 0.4], [1.03 * s, 0.2, 0.49], [0.12, 0.05], 0.1, [-0.8 * s, 0.5, 0], 2);
    wing([0.02 * s, 0.07, 0.83], [0.37 * s, 0.105, 1.0], [0.21, 0.09], 0.1, [0, 1, 0], 0);
    // Mesin: bibir krom, kipas gelap di dalamnya, dan gantungannya di sayap.
    const [ex, ey] = [0.36 * s, -0.115];
    const pod = (v: number) => (v < 0.1 ? 0.052 + 0.012 * Math.sqrt(v / 0.1) : v < 0.6 ? 0.064 : 0.064 - 0.028 * ((v - 0.6) / 0.4) ** 1.4);
    sheet(mesh, 26, 20, (u, v) => [ex + Math.sin(u * TURN) * pod(v), ey + Math.cos(u * TURN) * pod(v), -0.21 + v * 0.31], (_, v) => (v < 0.09 ? chrome! : v > 0.86 ? steel! : [0.03, 0.3, 0.74]));
    sheet(mesh, 26, 2, (u, v) => [ex + Math.sin(u * TURN) * 0.053 * (1.001 - v), ey + Math.cos(u * TURN) * 0.053 * (1.001 - v), -0.19 - 0.02 * v * v], (_, v) => (v > 0.9 ? chrome! : dark!));
    sheet(mesh, 26, 2, (u, v) => [ex + Math.sin(u * TURN) * 0.036 * (1.001 - v), ey + Math.cos(u * TURN) * 0.036 * (1.001 - v), 0.1 + 0.05 * v], () => steel!);
    wing([ex, ey + 0.055, -0.06], [ex, -0.02, 0.09], [0.2, 0.2], 0.09, [1, 0, 0], 0);
  }
  wing([0, 0.1, 0.78], [0, 0.44, 1.0], [0.34, 0.14], 0.09, [1, 0, 0], 3);
  return mesh;
}

/** Cincin tegak yang dilewati ke arah utara. */
function ringMesh(): Mesh {
  const mesh: Mesh = { spots: [], order: [] };
  sheet(mesh, 20, 96, (u, v) => {
    const far = 1.06 + Math.cos(u * TURN) * 0.06;
    return [Math.sin(v * TURN) * far, Math.cos(v * TURN) * far, Math.sin(u * TURN) * 0.06];
  }, () => [1, 1, 1]);
  return mesh;
}

const GOLD: Vec = [1.0, 0.7, 0.1];
const AQUA: Vec = [0.16, 0.66, 0.98];
/** Banyaknya titik di tiap jejak uap, dan percikan di tiap cincin. */
export const TRAIL_LONG = 46;
const SPARKS = 96;

/** Pemandangan 3D dari foto satelit dan data ketinggian. `null` jika WebGL2 tidak didukung. */
export async function createReliefView(canvas: HTMLCanvasElement, pictures: Pictures, fine: boolean): Promise<ReliefView | null> {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const programs = [
    compile(gl, LAND, LAND_VERTEX),
    compile(gl, SKY_FRAGMENT, SKY_VERTEX),
    compile(gl, CRAFT, SOLID_VERTEX),
    compile(gl, HOOP, SOLID_VERTEX),
    compile(gl, CLOUD, CARD_VERTEX),
    compile(gl, GLOW, CARD_VERTEX),
    compile(gl, SPARK, SPARK_VERTEX),
    compile(gl, TRAIL, TRAIL_VERTEX),
  ];
  for (const program of programs) {
    if (!program) return null;
    await settled(gl, program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  }
  const [ground, heaven, metal, hoops, puffs, glows, sparks, vapour] = programs as WebGLProgram[] as [WebGLProgram, WebGLProgram, WebGLProgram, WebGLProgram, WebGLProgram, WebGLProgram, WebGLProgram, WebGLProgram];

  const TEXTURES = ['sky', 'highNear', 'highMiddle', 'highFar', 'photoNear', 'photoMiddle', 'photoFar', 'shadeNear', 'shadeMiddle', 'shadeFar', 'rock', 'trees', 'cloud'];
  const REPEATED = ['sky', 'rock', 'trees'];
  const textures = TEXTURES.map(() => gl.createTexture());
  const slanted = gl.getExtension('EXT_texture_filter_anisotropic');
  const bind = (name: string) => {
    const unit = TEXTURES.indexOf(name);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, textures[unit]!);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, REPEATED.includes(name) ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, name !== 'sky' && REPEATED.includes(name) ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  };
  const most = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number, fine ? 8192 : 3072);
  /** Langitnya selebar 6144 piksel. HP mendapat separuhnya, dan ada yang memang tidak sanggup lebih. */
  const fit = (source: TexImageSource): TexImageSource => {
    if (!(source instanceof HTMLImageElement) || source.naturalWidth <= most) return source;
    const small = document.createElement('canvas');
    [small.width, small.height] = [most, Math.round((source.naturalHeight * most) / source.naturalWidth)];
    small.getContext('2d')!.drawImage(source, 0, 0, small.width, small.height);
    return small;
  };
  const photo = (name: string, source: TexImageSource) => {
    bind(name);
    // Tepi awannya tidak berpinggiran gelap kalau warnanya dikalikan alfanya lebih dulu.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, name === 'cloud');
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fit(source));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (slanted && name !== 'sky' && name !== 'cloud') gl.texParameteri(gl.TEXTURE_2D, slanted.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  };
  const heights = (name: string, side: number, values: Float32Array) => {
    bind(name);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, side, side, 0, gl.RED, gl.FLOAT, values);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  };
  const shades = (name: string, side: number, values: Uint8Array) => {
    bind(name);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, side, side, 0, gl.RGBA, gl.UNSIGNED_BYTE, values);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
  photo('sky', pictures.sky);
  photo('rock', pictures.rock);
  photo('trees', pictures.trees);
  photo('cloud', pictures.cloud);

  const known = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  let current = ground;
  const spot = (name: string) => {
    const places = known.get(current) ?? new Map<string, WebGLUniformLocation | null>();
    known.set(current, places);
    if (!places.has(name)) places.set(name, gl.getUniformLocation(current, name));
    return places.get(name)!;
  };
  const use = (program: WebGLProgram) => {
    current = program;
    gl.useProgram(program);
    TEXTURES.forEach((name, unit) => gl.uniform1i(spot(name), unit));
  };

  const shape = (spots: Float32Array, order: Uint32Array, parts: number[]) => {
    const array = gl.createVertexArray();
    const buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]!);
    gl.bufferData(gl.ARRAY_BUFFER, spots, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]!);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    const stride = parts.reduce((a, b) => a + b, 0) * 4;
    let from = 0;
    parts.forEach((count, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, count, gl.FLOAT, false, stride, from);
      from += count * 4;
    });
    return { array, count: order.length, buffers };
  };
  const solidShape = ({ spots, order }: Mesh) => shape(new Float32Array(spots), new Uint32Array(order), [3, 3, 4]);
  const [craft, hoop] = [solidShape(planeMesh()), solidShape(ringMesh())];

  // Pita jejak uapnya diisi ulang tiap gambar.
  const ribbon = { array: gl.createVertexArray(), buffer: gl.createBuffer(), values: new Float32Array(TRAIL_LONG * 2 * 5) };
  gl.bindVertexArray(ribbon.array);
  gl.bindBuffer(gl.ARRAY_BUFFER, ribbon.buffer);
  gl.bufferData(gl.ARRAY_BUFFER, ribbon.values.byteLength, gl.DYNAMIC_DRAW);
  for (const [i, count, from] of [[0, 3, 0], [1, 2, 12]] as const) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, count, gl.FLOAT, false, 20, from);
  }
  gl.bindVertexArray(null);

  let land: Land | null = null;
  let field: ReturnType<typeof shape> | null = null;
  /** Kotak pembungkus tiap petak kisinya. */
  let tiles: { from: number; low: Vec; high: Vec }[] = [];

  /** Petak yang tampak di layar, yang terdekat lebih dulu: yang tertutup gunung di depannya tidak perlu dihitung warnanya. */
  function visible(see: Float32Array, eye: Vec) {
    const seen = tiles.filter(({ low, high }) => {
      // Di luar layar kalau kedelapan sudutnya di luar sisi yang sama.
      let out = 31;
      for (let corner = 0; corner < 8 && out; corner++) {
        const [x, y, z] = [corner & 1 ? high[0] : low[0], corner & 2 ? high[1] : low[1], corner & 4 ? high[2] : low[2]];
        const [cx, cy, w] = [0, 1, 3].map((row) => see[row]! * x + see[row + 4]! * y + see[row + 8]! * z + see[row + 12]!) as Vec;
        out &= (cx < -w ? 1 : 0) | (cx > w ? 2 : 0) | (cy < -w ? 4 : 0) | (cy > w ? 8 : 0) | (w < 0 ? 16 : 0);
      }
      return !out;
    });
    const far = ({ low, high }: (typeof tiles)[number]) => Math.hypot(...[0, 2].map((axis) => Math.max(0, low[axis]! - eye[axis]!, eye[axis]! - high[axis]!)));
    return seen.map((tile) => ({ from: tile.from, away: far(tile) })).sort((p, q) => p.away - q.away);
  }

  return {
    load(next) {
      land = next;
      const names = ['Near', 'Middle', 'Far'];
      names.forEach((name, i) => {
        heights(`high${name}`, SIDES[i]!, next.heights[i]!);
        photo(`photo${name}`, next.photos[i]!);
      });
      next.shades.forEach((shade, i) => shades(`shade${names[i]}`, SIDES[i]!, shade));
      if (field) {
        gl.deleteVertexArray(field.array);
        for (const buffer of field.buffers) gl.deleteBuffer(buffer);
      }
      const side = fine ? 640 : 352;
      const { spots, order, line } = gridOf(side, next.half[0].x / next.half[2].x);
      field = shape(spots, order, [2]);
      const ground = groundOf(next.heights, SIDES, next.half);
      tiles = Array.from({ length: (side / TILE) ** 2 }, (_, tile) => {
        const [row, column] = [Math.floor((tile * TILE) / side) * TILE, (tile * TILE) % side];
        const [xs, zs] = [column, row].map((start, axis) => [0, 4, 8, 12, 16, 20, 24, 28, 32].map((i) => line[start + i]! * (axis ? next.half[2].z : next.half[2].x))) as [number[], number[]];
        const highs = zs.flatMap((z) => xs.map((x) => ground(x, z)));
        // Dilonggarkan, karena puncaknya bisa ada di antara titik yang diperiksa.
        return { from: tile * TILE * TILE * 24, low: [xs[0]!, Math.min(...highs) - 0.2, zs[0]!], high: [xs[8]!, Math.max(...highs) + 0.2, zs[8]!] };
      });
      gl.bindVertexArray(null);
    },

    draw(width, height, { camera, lens: narrow, plane, clouds, rings, next, time, bursts, trails }) {
      if (!land || !field) return;
      if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
      gl.viewport(0, 0, width, height);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      const ahead = forward(camera);
      const a: Vec = [ahead.x, ahead.y, ahead.z];
      const flat: Vec = [Math.cos(camera.yaw), 0, Math.sin(camera.yaw)];
      const top = cross(flat, a);
      const [c, s] = [Math.cos(camera.roll), Math.sin(camera.roll)];
      const right = flat.map((value, i) => value * c - top[i]! * s) as Vec;
      const over = flat.map((value, i) => value * s + top[i]! * c) as Vec;
      const eye: Vec = [camera.x, camera.y, camera.z];
      const lens: [number, number] = [(narrow * width) / height, narrow];
      const { half, scale } = land;
      const [close, distant] = [0.03 * scale, 260];
      const dot = (v: Vec) => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
      const [m, n] = [(distant + close) / (distant - close), (2 * distant * close) / (distant - close)];
      const see = new Float32Array([
        right[0] / lens[0], over[0] / lens[1], a[0] * m, a[0],
        right[1] / lens[0], over[1] / lens[1], a[1] * m, a[1],
        right[2] / lens[0], over[2] / lens[1], a[2] * m, a[2],
        dot(right) / lens[0], dot(over) / lens[1], dot(a) * m - n, dot(a),
      ]);
      const begin = (program: WebGLProgram) => {
        use(program);
        gl.uniformMatrix4fv(spot('see'), false, see);
        gl.uniform3fv(spot('eye'), eye);
        gl.uniform3fv(spot('sun'), SUN);
        gl.uniform1f(spot('scale'), scale);
        gl.uniform1f(spot('time'), time);
      };

      begin(ground);
      (['halfNear', 'halfMiddle', 'halfFar'] as const).forEach((name, i) => gl.uniform2f(spot(name), half[i]!.x, half[i]!.z));
      gl.uniform1f(spot('lift'), LIFT / 1000);
      gl.uniform1f(spot('close'), fine ? 1 : 0);
      gl.uniform3fv(spot('low'), LOW_SUN);
      // Bayangannya jatuh menjauhi matahari, dan memudar kalau terbangnya tinggi.
      const drop = plane ? Math.max(0, plane.above) : 0;
      gl.uniform4f(spot('shadow'), (plane?.x ?? 0) - (SUN[0] / SUN[1]) * drop, (plane?.z ?? 0) - (SUN[2] / SUN[1]) * drop, plane?.yaw ?? 0, plane ? 0.62 * Math.exp(-drop / scale / 0.9) : 0);
      gl.bindVertexArray(field.array);
      for (const { from } of visible(see, eye)) gl.drawElements(gl.TRIANGLES, TILE * TILE * 6, gl.UNSIGNED_INT, from);

      const put = (at: Spot3, { yaw, pitch, roll }: { yaw: number; pitch: number; roll: number }, size: number, { array, count }: typeof craft) => {
        const nose = forward({ yaw, pitch });
        const front: Vec = [nose.x, nose.y, nose.z];
        const level: Vec = [Math.cos(yaw), 0, Math.sin(yaw)];
        const lid = cross(level, front);
        const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
        gl.uniform3f(spot('place'), at.x, at.y, at.z);
        gl.uniform3fv(spot('east'), level.map((value, i) => value * cr - lid[i]! * sr));
        gl.uniform3fv(spot('up'), level.map((value, i) => value * sr + lid[i]! * cr));
        gl.uniform3fv(spot('south'), front.map((value) => -value));
        gl.uniform1f(spot('size'), size);
        gl.bindVertexArray(array);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
      };
      const wide = RING * scale;
      begin(hoops);
      rings.forEach((ring, i) => {
        if (i < next) return;
        gl.uniform3fv(spot('tint'), i === next ? GOLD : AQUA);
        gl.uniform1f(spot('glow'), i === next ? 1 : 0.25);
        put(ring, { yaw: ring.yaw, pitch: 0, roll: 0 }, wide, hoop);
      });
      if (plane) {
        begin(metal);
        put(plane, { yaw: plane.yaw, pitch: plane.pitch, roll: plane.bank }, SIZE * scale, craft);
      }

      use(heaven);
      gl.uniform3fv(spot('ahead'), a);
      gl.uniform3fv(spot('right'), right);
      gl.uniform3fv(spot('over'), over);
      gl.uniform2f(spot('lens'), lens[0], lens[1]);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Yang tembus pandang, dari yang terjauh.
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const far2 = (at: Spot3) => (at.x - eye[0]) ** 2 + (at.y - eye[1]) ** 2 + (at.z - eye[2]) ** 2;
      const card = (at: Spot3, east: Vec, up: Vec, w: number, h: number) => {
        gl.uniform3f(spot('place'), at.x, at.y, at.z);
        gl.uniform3fv(spot('east'), east);
        gl.uniform3fv(spot('up'), up);
        gl.uniform2f(spot('size'), w, h);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      begin(puffs);
      for (const cloud of [...clouds].sort((p, q) => far2(q) - far2(p))) {
        // Menghadap ke mata, tetapi tetap tegak.
        const [dx, dz] = [cloud.x - eye[0], cloud.z - eye[2]];
        const long = Math.hypot(dx, dz) || 1;
        gl.uniform1f(spot('flip'), cloud.flip ? -1 : 1);
        card(cloud, [-dz / long, 0, dx / long], [0, 1, 0], cloud.size, cloud.size * 0.625);
      }

      if (trails.length) {
        begin(vapour);
        gl.bindVertexArray(ribbon.array);
        gl.bindBuffer(gl.ARRAY_BUFFER, ribbon.buffer);
        for (const trail of trails) {
          const count = trail.length / 4;
          if (count < 2) continue;
          const { values } = ribbon;
          const at = (i: number): Vec => [trail[i * 4]!, trail[i * 4 + 1]!, trail[i * 4 + 2]!];
          for (let i = 0; i < count; i++) {
            const here = at(i);
            const side = unit(cross(less(at(Math.min(count - 1, i + 1)), at(Math.max(0, i - 1))), less(here, eye)));
            // Melebar dan menipis makin ke belakang.
            const age = 1 - i / (count - 1);
            const w = scale * (0.0022 + 0.009 * age);
            const seen = trail[i * 4 + 3]! * (1 - age) ** 1.3;
            [-1, 1].forEach((sign, j) => values.set([here[0] + side[0] * w * sign, here[1] + side[1] * w * sign, here[2] + side[2] * w * sign, sign, seen], (i * 2 + j) * 5));
          }
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, values, 0, count * 10);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
        }
        gl.bindVertexArray(null);
      }

      const shine = (kind: number, tint: Vec, power: number) => {
        gl.uniform1f(spot('kind'), kind);
        gl.uniform3fv(spot('tint'), tint);
        gl.uniform1f(spot('power'), power);
      };
      const across = (yaw: number): Vec => [Math.cos(yaw), 0, Math.sin(yaw)];
      begin(glows);
      const target = rings[next];
      if (target) {
        shine(0, GOLD, 0.9);
        card(target, across(target.yaw), [0, 1, 0], wide * 1.7, wide * 1.7);
      }
      for (const { ring, age } of bursts) {
        const grown = 1 + 0.9 * (1 - Math.exp(-age * 3));
        shine(2, GOLD, Math.max(0, 1 - age / 0.8) ** 1.5 * 1.1);
        card(ring, across(ring.yaw), [0, 1, 0], wide * 1.16 * grown, wide * 1.16 * grown);
      }
      if (plane) {
        const size = SIZE * scale;
        const [tx, ty, tz] = WING_TIP;
        const lamp = (at: Spot3, tint: Vec, power: number, big: number) => {
          shine(1, tint, power);
          card(at, right, over, size * big, size * big);
        };
        lamp(onPlane(plane, size, [-tx, ty, tz]), [1, 0.16, 0.1], 0.9, 0.1);
        lamp(onPlane(plane, size, WING_TIP), [0.2, 1, 0.35], 0.9, 0.1);
        // Lampu kilatnya dua kali berkedip, lalu diam.
        const beat = time % 1.4;
        if (beat < 0.07 || (beat > 0.18 && beat < 0.25)) lamp(onPlane(plane, size, [0, 0.46, 1.06]), [0.85, 0.95, 1], 1, 0.3);
      }
      if (bursts.length) {
        begin(sparks);
        gl.uniform1f(spot('tall'), height / 2 / narrow);
        gl.uniform1f(spot('size'), wide);
        gl.uniform3fv(spot('tint'), GOLD);
        for (const { ring, age } of bursts) {
          gl.uniform3f(spot('place'), ring.x, ring.y, ring.z);
          gl.uniform3fv(spot('east'), across(ring.yaw));
          gl.uniform3f(spot('south'), -Math.sin(ring.yaw), 0, Math.cos(ring.yaw));
          gl.uniform1f(spot('age'), age);
          gl.drawArrays(gl.POINTS, 0, SPARKS);
        }
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
  };
}
