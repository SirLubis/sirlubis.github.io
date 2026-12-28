import { dawning, SHORE, viewOf } from '../lib/lake';
import type { Box } from '../lib/paper';
import { createRipples, type Ripples } from '../lib/ripples';
import { WELCOME_MS, type Stage } from '../lib/stage';
import { createShaderSoon, NOISE, type Layer, type Shader } from './shader';

/** Lebar satu kotak air, dalam piksel, dan paling banyak kolomnya. */
const CELL = 5;
const MOST_COLUMNS = 320;
/** Airnya dilihat dari samping: riaknya tampak segini kali lebih pipih. */
const FLAT = 3;
/** Satu langkah riaknya, dan sisa tingginya setelah itu. */
const WAVE_MS = 1000 / 60;
const LASTING = 0.984;
/** Paling banyak piksel yang dihitung, untuk pemandangannya dan untuk auroranya. Aurora lembut, jadi cukup kecil. */
const MOST_PIXELS = 1.7e6;
const AURORA_PIXELS = 1.5e5;
/** Aurora bergerak pelan, jadi lebih dari ±70 gambar per detik hanya memboroskan baterai. */
const FRAME_MS = 12;
/** Jarak antargambar yang dianggap terlambat, dan berapa kali berturut-turut sebelum gambarnya dibuat lebih ringan. */
const LATE_MS = 34;
const LATE_LIMIT = 24;
/** Setelah layar Power tampil, sampai danaunya disiapkan. */
const SOON_MS = 2600;
/** Setelah login tampil, sampai foto paginya dikirim ke kartu grafis. Gerakannya sudah selesai. */
const DAY_MS = 1500;
/** Letak bulan di foto malamnya, dan jari-jari cahayanya, dalam bagian lebarnya. */
const MOON = { x: 0.7455, y: 0.2, glow: 0.05 };
/** Gelombang cahaya dari langit yang ditekan bergerak selama ini, dalam detik. */
const WAVE_SECONDS = 3.2;

/**
 * Auroranya: tirai-tirai cahaya yang berdiri tegak di langit, dilihat dari tepi danau. Setiap piksel ditelusuri menjauh,
 * dan di setiap jarak dilihat seberapa dekat ia dengan salah satu tirainya.
 */
const AURORA = `precision highp float;
uniform vec2 size;
uniform float wide;
uniform float time;
uniform vec3 hand;
uniform vec3 wave;
out vec4 color;
${NOISE}

const float FOCAL = 1.05;
const int STEPS = 48;

void main() {
  vec2 v = gl_FragCoord.xy / size;
  v.x = (v.x - 0.5) * wide;

  // Penunjuk menyingkap tirainya: cahayanya berkumpul dan condong ke sana.
  vec2 near = v - hand.xy;
  float touch = hand.z * exp(-dot(near, near) * 11.0);
  v.x -= near.x * touch * 0.42;
  // Gelombang dari langit yang ditekan, melebar seperti di air.
  vec2 apart = v - wave.xy;
  float reach = length(apart);
  float ring = exp(-pow((reach - wave.z * 0.75) * 6.5, 2.0)) * exp(-wave.z * 0.9) * smoothstep(0.0, 0.1, wave.z);
  v -= apart / max(reach, 0.05) * ring * 0.045;

  vec3 ray = vec3(v.x / FOCAL, (v.y + 0.035) / FOCAL, 1.0);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec3 light = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    float z = 1.25 * pow(7.4, (float(i) + 0.5 + jitter * 0.8) / float(STEPS));
    float stride = z * 0.0418;
    vec2 p = vec2(ray.x * z, z);
    float height = ray.y * z;
    if (height < 0.9) continue;

    // Lipatan besar, lipatan sedang, dan kerut kecilnya. Semuanya bergeser dengan kecepatan sendiri.
    float broad = noise(vec2(p.x * 0.42 + time * 0.021, time * 0.03)) - 0.5;
    float middle = noise(vec2(p.x * 1.35 - time * 0.045, 7.0 + time * 0.05)) - 0.5;
    float small = noise(vec2(p.x * 4.6 + time * 0.12, 13.0 + time * 0.09)) - 0.5;
    vec3 place = vec3(2.5 + broad * 2.6 + middle * 0.9 + small * 0.2,
                      4.1 - broad * 2.2 + middle * 1.7 - small * 0.3,
                      6.9 + broad * 3.0 - middle * 1.4 + small * 0.35);
    vec3 thick = vec3(0.06, 0.09, 0.14) + stride * 0.62;
    vec3 off = (z - place) / thick;
    vec3 on = exp(-off * off) * stride / thick * vec3(1.0, 0.95, 0.8);
    float sheet = on.x + on.y + on.z;
    if (sheet < 0.002) continue;

    // Garis-garis tegak di tirainya, dan bagian yang sedang lebih terang.
    float strand = noise(vec2(p.x * 13.0 + small * 3.0, time * 0.4));
    float fine = noise(vec2(p.x * 41.0, 5.0 + time * 0.9));
    float bright = smoothstep(0.18, 0.85, noise(vec2(p.x * 0.55 - time * 0.06, 21.0 + time * 0.035)));
    float line = (0.14 + 1.2 * strand * strand + 0.45 * strand * fine) * (0.26 + 1.0 * bright);

    // Bawahnya tajam, atasnya memudar jauh ke atas, dan tinggi tiap garisnya berbeda.
    float up = height - 1.0 - small * 0.1 - middle * 0.12;
    float tall = 0.2 + 0.95 * strand * bright + 0.2 * middle;
    float body = smoothstep(-0.03, 0.09, up) * exp(-max(0.0, up) / tall);
    vec3 tint = mix(vec3(0.16, 1.0, 0.36), vec3(0.03, 0.66, 0.6), smoothstep(0.05, 0.7, up));
    tint = mix(tint, vec3(0.34, 0.22, 0.85), smoothstep(0.55, 1.5, up));
    tint += vec3(0.42, 0.3, 0.28) * exp(-max(0.0, up) * 20.0) * bright;
    light += tint * sheet * line * body * (1.0 + 0.9 * touch + 2.6 * ring);
  }

  // Udara di sekitarnya ikut bercahaya tipis.
  float around = noise(vec2(v.x * 1.1 + time * 0.03, v.y * 1.6 - time * 0.02));
  light += vec3(0.005, 0.085, 0.06) * around * smoothstep(0.02, 0.35, v.y) * (1.2 - v.y);
  light = 1.0 - exp(-light * 1.25);
  color = vec4(sqrt(light) + jitter / 255.0, 1.0);
}`;

const FRAGMENT = `precision highp float;
uniform sampler2D night;
uniform sampler2D front;
uniform sampler2D aurora;
uniform sampler2D day;
uniform sampler2D sky;
uniform sampler2D heights;
uniform vec2 size;
uniform float scale;
uniform vec4 box;
uniform float shore;
uniform float reach;
uniform vec2 cell;
uniform vec3 words;
uniform float time;
uniform float lit;
uniform float light;
uniform float sun;
uniform float dusk;
uniform float tide;
uniform vec4 meteor;
uniform float age;
uniform float grain;
uniform vec3 moon;
uniform vec2 moved;
uniform float roundness;
out vec4 color;
${NOISE}

/** Matahari di foto desktop laptop, dan tempatnya terbit di balik pohon. */
const vec2 SUN = vec2(0.854, 0.257);
const vec2 RISE = vec2(-0.075, 0.45);

/** Seberapa buram gambarnya diambil. Di air ditambah, supaya pantulannya lembut. */
float soft = 0.0;
vec3 pick(sampler2D photo, vec2 uv) { return textureLod(photo, uv, max(0.0, grain + soft)).rgb; }
/** Untuk gambar yang ukurannya separuh. */
vec3 half2(sampler2D photo, vec2 uv) { return textureLod(photo, uv, max(0.0, grain + soft - 1.0)).rgb; }

vec3 auroraAt(vec2 p) {
  vec2 at = vec2(p.x / size.x, clamp((shore - p.y) / reach, 0.004, 0.996));
  vec3 a = textureLod(aurora, at, 0.0).rgb;
  if (soft <= 0.0) {
    // Butirnya diratakan dengan tetangganya.
    vec2 t = 0.9 / vec2(textureSize(aurora, 0));
    a = (textureLod(aurora, at + t, 0.0).rgb + textureLod(aurora, at - t, 0.0).rgb
       + textureLod(aurora, at + vec2(t.x, -t.y), 0.0).rgb + textureLod(aurora, at - vec2(t.x, -t.y), 0.0).rgb) * 0.25;
  }
  a *= a;
  // Di belakang tulisan loginnya lebih redup, supaya tulisannya mudah dibaca.
  vec2 off = (p - vec2(size.x * 0.5, words.x)) / words.yz;
  float behind = dot(off, off);
  return a * lit * (1.0 - 0.84 * exp(-behind * behind));
}

/** Langit polos di sebelah bulan, tanpa bintang. */
vec3 besideMoon(vec2 uv) { return textureLod(night, vec2(moon.x + (moon.x > 0.5 ? -4.0 : 4.0) * moon.z, uv.y), 5.0).rgb; }

/** Langit malamnya. Bulannya (moon: letak dan jari-jari cahayanya) digeser sejauh moved, supaya tidak terpotong atau tertutup. */
vec3 darkAt(vec2 uv) {
  vec3 n = pick(night, uv);
  if (moved == vec2(0.0)) return n;
  vec2 q = uv - moved;
  float hole = 1.0 - smoothstep(moon.z, moon.z * 2.0, length((uv - moon.xy) * vec2(1.0, roundness)));
  float disc = 1.0 - smoothstep(moon.z, moon.z * 2.0, length((q - moon.xy) * vec2(1.0, roundness)));
  if (hole > 0.0) n = mix(n, besideMoon(uv), hole);
  if (disc > 0.0) n += max(vec3(0.0), pick(night, q) - besideMoon(q)) * disc;
  return n;
}

/** Merah langit malamnya di ketinggian itu, tanpa awannya. */
float darkness(float y) {
  return 0.016 + 0.1 * smoothstep(0.2, 0.6, y) + 0.18 * smoothstep(0.55, 0.72, y);
}

/** Bintang kecil yang berkelip. Yang besar sudah ada di fotonya. */
float stars(vec2 p) {
  vec2 q = floor(p / 9.0);
  float chance = hash(q + 3.0);
  if (chance < 0.93) return 0.0;
  vec2 at = (q + 0.2 + 0.6 * vec2(hash(q + 11.0), hash(q + 29.0))) * 9.0;
  float blink = 0.55 + 0.45 * sin(time * (1.0 + 3.0 * hash(q + 51.0)) + 40.0 * chance);
  return smoothstep(1.2, 0.2, length(p - at)) * blink * (chance - 0.93) * 9.0;
}

float falling(vec2 p) {
  if (age < 0.0 || age > 1.4) return 0.0;
  float head = clamp(age / 0.75, 0.0, 1.0);
  float along = clamp(dot(p - meteor.xy, meteor.zw) / dot(meteor.zw, meteor.zw), max(0.0, head - 0.42), head);
  float far = length(p - meteor.xy - meteor.zw * along);
  float tail = 1.0 - clamp((head - along) / 0.42, 0.0, 1.0);
  return exp(-far * far / (1.2 + 2.0 * tail)) * tail * tail * (1.0 - smoothstep(0.6, 1.25, age));
}

vec3 nightAt(vec2 p, vec2 uv, float solid) {
  vec3 n = darkAt(uv);
  vec3 glow = auroraAt(p);
  // Awan di foto malamnya lebih merah daripada langit di ketinggian yang sama.
  float cloud = smoothstep(0.03, 0.2, n.r - darkness(uv.y)) * (1.0 - solid);
  vec3 above = n * (0.82 + 0.3 * cloud) + n * glow * cloud * 1.6 + glow * (1.0 - 0.86 * cloud);
  above += (stars(p) * vec3(0.8, 0.92, 1.0) + falling(p) * vec3(0.8, 0.96, 1.0) * 1.4) * (1.0 - cloud) * smoothstep(0.62, 0.35, uv.y);
  // Pohon dan rumputnya ikut diterangi hijau tipis dari atas.
  vec3 ground = n * vec3(0.95, 1.12, 1.12) + n * glow * 1.4 + vec3(0.0, 0.012, 0.014) * lit;
  ground *= 1.0 - 0.6 * smoothstep(0.69, 0.75, uv.y);
  return mix(above, ground, solid);
}

/** Seberapa gelap langit atasnya di belakang tulisannya. */
float duskAt(vec2 p) {
  float down = 1.0 - smoothstep(0.26, 0.58, p.y / size.y);
  float aside = (p.x / size.x - 0.5) / 0.3;
  return dusk * down * 0.46 * (0.4 + 0.6 * exp(-aside * aside));
}

vec3 dayAt(vec2 p, vec2 uv, float solid) {
  vec3 photo = pick(day, uv);
  if (sun >= 1.0) return photo;
  float shade = duskAt(p);
  // Warna fajar: hangat di dekat cakrawala, dan benda-bendanya masih teduh.
  float low = 1.0 - sun;
  vec3 warm = mix(vec3(1.0), mix(vec3(0.62, 0.55, 0.78), vec3(1.08, 0.72, 0.5), smoothstep(0.15, 0.68, uv.y)), low * low);
  vec3 above = mix(half2(sky, uv) * warm, vec3(0.0, 0.115, 0.345), shade);
  above += vec3(1.0, 0.46, 0.16) * exp(-pow((uv.y - 0.66) / 0.16, 2.0)) * low * low * 0.4;
  // Mataharinya dipotong dari fotonya sendiri, lalu digeser ke tempatnya sekarang. Sudah sampai sebelum fotonya
  // sendiri yang tampil, jadi tidak pernah terlihat dua. Selagi rendah warnanya keemasan.
  float rest = max(0.0, (low - 0.12) / 0.88);
  vec2 q = uv - RISE * pow(rest, 1.35) * vec2(rest, 1.0);
  vec2 from = (q - SUN) * vec2(1.0, box.w / box.z);
  float inside = 1.0 - smoothstep(0.085, 0.15, length(from));
  vec3 bare = half2(sky, q);
  float disc = clamp((pick(day, q).r - bare.r) / (1.0 - bare.r), 0.0, 1.0) * inside * (1.0 - half2(front, q).r);
  float gold = min(1.0, rest * 2.4);
  // Pendarnya mengambil birunya langit, supaya keemasan, bukan merah muda. Awannya hanya ikut hangat.
  float open = 1.0 - smoothstep(0.44, 0.7, half2(sky, uv).r);
  float halo = (exp(-dot(from, from) * 60.0) * 0.6 + exp(-dot(from, from) * 420.0) * 0.4) * gold * (0.2 + 0.8 * open);
  above = mix(above, vec3(1.0, 0.77, 0.36), halo);
  above = mix(above, mix(vec3(1.0), vec3(1.0, 0.95, 0.76), gold), min(1.0, disc * (1.0 + 0.35 * gold)) * mix(1.0, open, gold));
  above = mix(above, photo, smoothstep(0.88, 1.0, sun));
  return mix(above, photo * mix(vec3(1.0), vec3(0.7, 0.5, 0.38), low), solid);
}

/** Pemandangannya tanpa danau: langit, kota, pohon, dan rumput. */
vec3 sceneAt(vec2 p) {
  vec2 uv = (p - box.xy) / box.zw;
  float solid = smoothstep(0.3, 0.7, half2(front, uv).r);
  if (light <= 0.0) return nightAt(p, uv, solid);
  vec3 c = dayAt(p, uv, solid);
  return light >= 1.0 ? c : mix(nightAt(p, uv, solid), c, light);
}

/** Titik di air: tempat yang dipantulkannya, miring riaknya, jauhnya, dan tinggi riak penunjuk di sana. */
struct Look { vec2 at; vec2 slope; float far; float unit; float here; };

Look waterAt(vec2 p) {
  float deep = p.y - shore;
  float far = clamp(deep / (size.y - shore + 1.0), 0.0, 1.0);
  float unit = size.y / 810.0;
  // Dari tepi danau: makin jauh makin rapat riaknya.
  float away = 1.0 / (far + 0.05);
  vec2 q = vec2((p.x - size.x * 0.5) / size.y * away, away);
  vec2 slope = vec2(noise(q * vec2(5.0, 9.0) + vec2(time * 0.12, time * 0.62)), noise(q * vec2(4.0, 11.0) + vec2(31.0 - time * 0.1, time * 0.5))) - 0.5;
  slope += (vec2(noise(q * vec2(13.0, 24.0) + vec2(time * 0.3, time * 1.1)), noise(q * vec2(11.0, 27.0) + vec2(9.0, time * 0.9))) - 0.5) * 0.5;
  // Riak dari penunjuknya.
  vec2 w = vec2(p.x / size.x, far);
  float here = textureLod(heights, w, 0.0).r;
  slope += vec2(textureLod(heights, w + vec2(cell.x, 0.0), 0.0).r - here, textureLod(heights, w + vec2(0.0, cell.y), 0.0).r - here) * 3.2;

  vec2 to = vec2(p.x + slope.x * (6.0 + 30.0 * far) * unit, shore - 1.0 - deep * 1.55 + slope.y * (12.0 + 90.0 * far) * unit);
  return Look(to, slope, far, unit, here);
}

vec3 finish(vec3 seen, Look look, float deep) {
  float far = look.far;
  vec3 c = seen * mix(0.86, 0.56, far) + mix(vec3(0.0, 0.016, 0.036), vec3(0.02, 0.12, 0.2), light) * (0.4 + far);
  // Puncak riaknya menangkap cahaya langit.
  c += (0.25 + dot(seen, vec3(0.5))) * vec3(0.4, 0.95, 0.9) * smoothstep(0.34, 0.62, look.slope.y) * 0.22;
  c += vec3(0.5, 0.95, 1.0) * clamp(look.here * 0.5, 0.0, 0.14);
  // Air yang dekat dilihat hampir tegak lurus, jadi lebih banyak dalamnya yang tampak daripada pantulannya.
  // Di layar pendek pilihan bahasanya memenuhi airnya, jadi di sana lebih gelap.
  float dim = size.y > 480.0 ? 0.26 : 0.56;
  c *= mix(1.0 - dim * smoothstep(0.12, 0.8, far), 1.0, light);
  // Tepi airnya: garis gelap tipis di bawah rumputnya.
  return c * (0.55 + 0.45 * smoothstep(0.0, 5.0 * look.unit, deep));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
  float unit = size.y / 810.0;
  // Tepi danaunya tidak lurus benar.
  float deep = p.y - shore - (noise(vec2(p.x * 0.011 / unit, 3.0)) + 0.4 * noise(vec2(p.x * 0.06 / unit, 8.0)) - 0.7) * 7.0 * unit;
  // Airnya surut ke arah pengunjung, dan yang ditinggalkannya rumput. wet: 0 darat, 1 air.
  float off = deep;
  float wet = step(0.0, deep);
  bool ebbing = tide > 0.0 && tide < 1.0 && deep >= 0.0;
  if (tide >= 1.0) wet = 0.0;
  if (ebbing) {
    float waves = p.x / size.x * (3.0 + 0.0045 * size.x / unit);
    float wash = (noise(vec2(waves, time * 0.4)) + noise(vec2(waves * 3.0, 5.0 + time * 0.6)) * 0.35 - 0.67) * (26.0 + 46.0 * min(1.0, size.x / 1600.0)) * unit;
    off = p.y - shore - (size.y - shore + 60.0 * unit) * tide - wash * smoothstep(0.0, 0.12, tide);
    wet = smoothstep(-16.0 * unit, 10.0 * unit, off);
  }

  Look look;
  if (wet > 0.0) look = waterAt(p);
  vec3 seen = vec3(0.0);
  vec3 land = vec3(0.0);
  // Pantulannya dilihat empat kali supaya lembut, daratnya sekali.
  for (int i = 0; i < 5; i++) {
    bool dry = i == 4;
    if (dry ? wet >= 1.0 : wet <= 0.0) continue;
    vec2 to = p;
    if (!dry) {
      float part = (float(i) + hash(p + float(i) * 7.0)) / 4.0 - 0.5;
      to = look.at + vec2(0.0, part * (5.0 + 34.0 * look.far) * unit);
      to.y = min(to.y, shore - 1.0);
    }
    soft = dry ? 0.0 : 1.3;
    vec3 one = sceneAt(to);
    if (dry) land = one;
    else seen += one * 0.25;
  }
  if (ebbing) land *= 1.0 - 0.45 * exp(min(0.0, off) / (46.0 * unit)) * (1.0 - smoothstep(0.85, 1.0, tide));
  vec3 c = wet <= 0.0 ? land : mix(land, finish(seen, look, deep), wet);
  // Kilau tipis di bibir airnya, putus-putus.
  if (ebbing) c += vec3(0.8, 0.95, 1.0) * exp(-pow((off - 5.0 * unit) / (5.0 * unit), 2.0)) * 0.3 * light * noise(vec2(p.x * 0.03 / unit, time * 1.6));
  if (light < 1.0) c += (hash(p + fract(time)) - 0.5) * 0.012 * (1.0 - light);
  color = vec4(c, 1.0);
}`;

/** Gambarnya diurai di belakang layar, supaya mengirimnya ke kartu grafis tidak menahan yang sedang bergerak. */
async function loadImage(url: string): Promise<{ source: TexImageSource; width: number; height: number }> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const { naturalWidth: width, naturalHeight: height } = image;
  const source = 'createImageBitmap' in window ? await createImageBitmap(image).catch(() => image) : image;
  return { source, width, height };
}

/** Fotonya sama dengan latar CSS, jadi HP tidak ikut mengunduh gambar laptop. */
async function loadPhoto(screen: HTMLElement) {
  const url = /url\("(.+?)"\)/.exec(getComputedStyle(screen).backgroundImage)?.[1];
  if (!url) throw new Error('Foto latarnya tidak ada di CSS');
  return loadImage(url);
}

/**
 * Login: pemandangan desktopnya pada malam hari, dengan aurora di langitnya dan danau di depannya. Setelah masuk
 * mataharinya terbit dan airnya surut, sampai persis menjadi latar desktop. Tanpa WebGL2 yang tampak foto malamnya.
 */
/** Paling lama menunggu mataharinya siap setelah Masuk ditekan. Hanya koneksi yang sangat lambat yang melewatinya. */
const PATIENCE_MS = 4000;
/** Danau yang baru muncul di layar selamat datang dilihat dulu sebentar, baru mataharinya terbit. */
const GLIMPSE_MS = 500;

export function setupLake(login: HTMLElement, welcome: HTMLElement, desktop: HTMLElement, still: () => boolean, onWave: () => void) {
  let canvas = blank();

  let shader: Shader | null = null;
  let aurora: Layer | null = null;
  let preparing: Promise<void> | undefined;
  let stage: Stage | undefined;
  let frame = 0;
  let last = 0;
  /** Detik sejak danaunya pertama digambar. Berhenti selagi tidak terlihat. */
  let clock = 20;
  let quality = 1;
  let late = 0;
  let soon: number | undefined;
  let photo = { width: 2200, height: 1375 };
  let fetching: Promise<void> | undefined;
  let morning = false;
  /** Selama login masih menyala perlahan, foto paginya belum dikirim ke kartu grafis. Dipanggil saat boleh. */
  let allow: () => void = () => undefined;
  let calm = Promise.resolve();

  /** Kanvasnya. Kalau kartu grafisnya terputus, kembali ke foto malamnya, dan login berikutnya memakai kanvas baru. */
  function blank(): HTMLCanvasElement {
    const next = document.createElement('canvas');
    next.className = 'lake';
    next.addEventListener('webglcontextlost', () => {
      stop();
      [shader, aurora, water, morning] = [null, null, undefined, false];
      preparing = fetching = undefined;
      next.remove();
      canvas = blank();
      document.body.classList.remove('has-lake');
      if (stage === 'welcome') welcome.classList.add('is-plain');
    });
    return next;
  }

  let size = { width: 1, height: 1 };
  let view: { box: Box; shore: number; lift: number } = { box: { left: 0, top: 0, width: 1, height: 1 }, shore: 1, lift: 0 };
  let layer = { width: 1, height: 1 };
  /** Tempat tulisannya: auroranya lebih redup di sana. Pusatnya, setengah lebarnya, dan setengah tingginya. */
  let words = [0, 1, 1];
  let wordsTo = words;
  /** Sampai saat ini danaunya masih tertutup gambar lain, jadi tidak perlu digambar ulang. */
  let coveredUntil = 0;
  /** Kapan auroranya mulai menyala, dan kapan akunnya dipilih. */
  let litAt = -Infinity;
  let enteredAt: number | undefined;
  /** Penunjuk di langit, dan seberapa terang auroranya di sana. */
  const hand = { x: 0, y: 0, glow: 0, seen: -Infinity };
  let wave = { x: 0, y: 0, at: -Infinity };
  let meteor = { x: 0, y: 0, dx: 0, dy: 0, at: Infinity };
  let water: Ripples | undefined;
  /** Sisa waktu yang belum menjadi satu langkah riak, dalam milidetik. */
  let waiting = 0;

  async function load(): Promise<void> {
    const night = await loadPhoto(login);
    const [created, front] = await Promise.all([createShaderSoon(canvas, FRAGMENT), loadImage(login.dataset.front!)]);
    aurora = (await created?.layer('aurora', AURORA)) ?? null;
    if (!created || !aurora) return;
    photo = night;
    created.image('night', night.source);
    created.image('front', front.source);
    // Gambar pertama selalu yang paling lama. Dikerjakan sekarang, selagi belum ada yang bergerak.
    aurora.draw(8, 8, { size: [8, 8], wide: [1], time: [0], hand: [0, 0, 0], wave: [0, 0, 9] });
    created.draw();
    shader = created;
    document.body.classList.add('has-lake');
  }
  const prepare = () => (preparing ??= load().catch(() => undefined));

  /** Pagi di desktop: foto latarnya, dan langitnya tanpa matahari. */
  async function loadDay(): Promise<void> {
    // Foto siangnya sendiri, bukan latar pilihan pengunjung.
    const photo = loadPhoto(desktop.querySelector<HTMLElement>('.skies > div')!);
    const [day, sky] = await Promise.all([photo, calm.then(() => loadImage(login.dataset.sky!))]);
    if (!shader) return;
    shader.image('sky', sky.source);
    // Satu gambar per bingkai, supaya auroranya tidak tersendat.
    await new Promise((done) => setTimeout(done, 60));
    if (!shader) return;
    shader.image('day', day.source);
    morning = true;
  }
  const prepareDay = () => (fetching ??= loadDay().catch(() => void (fetching = undefined)));

  const shoreNow = (down = 0) => view.shore - view.lift * (1 - down);

  /** Mengusik airnya di titik itu, sekuat `force`. */
  function drop(x: number, y: number, force: number): void {
    const shore = shoreNow();
    if (water && y > shore + 3) water.drop(x / size.width, (y - shore) / (size.height - shore), 2.6, force);
  }

  function layout(): void {
    const { width, height } = (stage === 'welcome' ? welcome : login).getBoundingClientRect();
    if (!shader || !width) return;
    size = { width, height };
    view = viewOf(photo, size);
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(MOST_PIXELS / (width * height))) * quality;
    const [across, down] = [Math.round(width * scale), Math.round(height * scale)];
    // Menulis ukuran yang sama pun menghapus gambarnya.
    if (canvas.width !== across || canvas.height !== down) [canvas.width, canvas.height] = [across, down];
    const small = Math.min(1, Math.sqrt(AURORA_PIXELS / (width * view.shore))) * quality;
    layer = { width: Math.round(width * small), height: Math.round(view.shore * small) };
    shader.set('size', width, height);
    shader.set('scale', scale);
    shader.set('reach', view.shore);
    const { box, lift } = view;
    shader.set('roundness', box.height / box.width);
    shader.set('grain', Math.log2(photo.width / (box.width * scale)));
    const columns = Math.min(MOST_COLUMNS, Math.ceil(width / CELL));
    const rows = Math.max(8, Math.round((((height - shoreNow()) * FLAT) / width) * columns));
    if (water?.columns !== columns || water.rows !== rows) {
      water = createRipples(columns, rows, LASTING);
      shader.set('cell', 1 / columns, 1 / rows);
    }
    const main = login.querySelector('.login-main')!.getBoundingClientRect();
    if (!main.height) {
      wordsTo = [height * 0.16, Math.min(width * 0.46, 330), height * 0.12];
      return;
    }
    wordsTo = [main.top + main.height * 0.52, Math.min(width * 0.62, Math.max(300, width * 0.19)), Math.max(120, main.height * 0.6)];
    const [x, y] = [box.left + box.width * MOON.x, box.top - lift + box.height * MOON.y];
    // Tidak terpotong tepi layar.
    const to = { x: Math.min(x, width * 0.93), y: Math.max(y, height * 0.115) };
    shader.set('moon', MOON.x, MOON.y, MOON.glow);
    shader.set('moved', (to.x - x) / box.width, (to.y - y) / box.height);
  }

  function draw(now: number): void {
    const passed = Math.min(100, now - last);
    clock += passed / 1000;
    last = now;
    if (!still()) {
      waiting = Math.min(waiting + passed, WAVE_MS * 3);
      for (; waiting >= WAVE_MS; waiting -= WAVE_MS) water!.step();
    }

    const ms = enteredAt === undefined || !morning ? 0 : still() ? WELCOME_MS : now - enteredAt;
    const { light, sun, tide, down, dusk } = dawning(ms);
    const { box, shore } = view;
    const lift = view.lift * (1 - down);
    shader!.set('box', box.left, box.top - lift, box.width, box.height);
    shader!.set('shore', shore - lift);
    shader!.set('light', light);
    shader!.set('sun', sun);
    shader!.set('dusk', dusk);
    shader!.set('tide', tide);

    hand.glow += ((now - hand.seen < 1100 ? 1 : 0) - hand.glow) * 0.05;
    if (clock > meteor.at + 1.4) meteor = { ...meteor, at: clock + 6 + Math.random() * 8 };
    if (clock < meteor.at) {
      const way = Math.random() < 0.5 ? -1 : 1;
      const tall = shoreNow();
      Object.assign(meteor, { x: size.width * (0.5 - way * (0.12 + Math.random() * 0.3)), y: tall * (0.04 + Math.random() * 0.25) });
      Object.assign(meteor, { dx: way * tall * 0.6, dy: tall * (0.14 + Math.random() * 0.2) });
    }
    shader!.set('meteor', meteor.x, meteor.y, meteor.dx, meteor.dy);
    shader!.set('age', still() ? -1 : clock - meteor.at);
    words = words.map((value, i) => value + (wordsTo[i]! - value) * (still() ? 1 : 0.07));
    shader!.set('words', ...words);
    shader!.set('time', clock);
    shader!.set('lit', still() ? 1 : Math.min(1, Math.max(0, (now - litAt) / 1600)) ** 0.7);
    shader!.field('heights', water!.columns, water!.rows, water!.heights);
    // Setelah terang auroranya tidak terlihat lagi.
    if (light < 1) {
      const unit = view.shore;
      aurora!.draw(layer.width, layer.height, {
        size: [layer.width, layer.height],
        wide: [size.width / unit],
        time: [clock],
        hand: [(hand.x - size.width / 2) / unit, (shore - lift - hand.y) / unit, hand.glow],
        wave: [(wave.x - size.width / 2) / unit, (shore - lift - wave.y) / unit, Math.min(9, clock - wave.at)],
      });
    }
    shader!.draw();
  }

  function step(now: number): void {
    frame = requestAnimationFrame(step);
    const gap = now - last;
    if (gap < FRAME_MS) return;
    if (now < coveredUntil) {
      clock += gap / 1000;
      last = now;
      return;
    }
    late = gap > LATE_MS ? late + 1 : 0;
    if (late > LATE_LIMIT && quality > 0.5) {
      [quality, late] = [quality * 0.75, 0];
      layout();
    }
    draw(now);
  }

  function stop(): void {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function start(): void {
    if (!shader || !(stage === 'login' || stage === 'welcome')) return;
    (stage === 'welcome' ? welcome : login).prepend(canvas);
    stop();
    last = performance.now();
    layout();
    words = wordsTo;
    draw(last);
    if (!still()) frame = requestAnimationFrame(step);
  }

  window.addEventListener('resize', () => {
    if (canvas.isConnected && shader && (stage === 'login' || stage === 'welcome')) {
      layout();
      draw(performance.now());
    }
  });

  let [lastX, lastY] = [0, 0];
  login.addEventListener('pointermove', ({ clientX: x, clientY: y }) => {
    // Cahayanya menyusul penunjuknya, tidak melompat.
    const first = hand.glow < 0.02;
    hand.x += (x - hand.x) * (first ? 1 : 0.3);
    hand.y += (y - hand.y) * (first ? 1 : 0.3);
    if (y < shoreNow()) hand.seen = performance.now();
    const [dx, dy] = [x - lastX, y - lastY];
    const moved = Math.hypot(dx, dy);
    if (moved < 4) return;
    [lastX, lastY] = [x, y];
    if (moved > 240) return;
    // Jejaknya di air tidak putus walau penunjuknya cepat.
    for (let share = 1; share > 0; share -= 9 / moved) drop(x - dx * share, y - dy * share, Math.min(0.42, 0.08 + moved / 120));
  });

  // Langit yang ditekan mengirim gelombang cahaya di sepanjang tirainya, dan air yang ditekan beriak.
  login.addEventListener('pointerdown', ({ clientX: x, clientY: y, target }) => {
    if (still() || !shader || (target instanceof Element && target.closest('a, button'))) return;
    if (y > shoreNow()) return drop(x, y, 1.5);
    if (clock - wave.at < WAVE_SECONDS / 4) return;
    wave = { x, y, at: clock };
    onWave();
  });

  return {
    /** Tepi danaunya, dalam piksel dari atas layar. Belum ada kalau danaunya belum siap. */
    horizon: () => (shader && canvas.isConnected ? shoreNow() : undefined),

    /** Menerbitkan mataharinya. Selesai saat mulai terbit, digambar di danaunya atau, kalau tidak bisa, dari fotonya. */
    async dawn(): Promise<void> {
      allow();
      // Ditekan sebelum danaunya siap: tulisannya tampil di atas foto malamnya, lalu danaunya menyusul.
      const reveal = async () => {
        await prepare();
        if (stage !== 'welcome' || !shader) return;
        const shown = canvas.parentElement === welcome && frame ? 0 : performance.now();
        if (shown) {
          canvas.classList.add('is-late');
          start();
        }
        await prepareDay();
        const left = shown + GLIMPSE_MS - performance.now();
        if (shown && left > 0) await new Promise((done) => setTimeout(done, left));
      };
      await Promise.race([reveal(), new Promise((done) => setTimeout(done, PATIENCE_MS))]);
      if (stage !== 'welcome') return;
      if (!shader || !morning) return welcome.classList.add('is-plain');
      enteredAt = performance.now();
    },

    /** `wait`: jeda sebelum auroranya menyala, dalam milidetik, selagi kameranya masih turun ke danau. */
    show(next: Stage, wait = 0): void {
      const before = stage;
      stage = next;
      window.clearTimeout(soon);
      if (next !== 'welcome') welcome.classList.remove('is-plain');
      // Disiapkan setelah ruangannya selesai, jauh sebelum komputernya dinyalakan.
      if (next === 'power') soon = window.setTimeout(() => void prepare(), SOON_MS);
      if (next === 'boot') void prepare();
      if (next === 'login') {
        enteredAt = undefined;
        if (before !== 'login') {
          meteor.at = clock + 4;
          litAt = performance.now() + wait;
          coveredUntil = performance.now() + wait;
        }
        calm = new Promise((done) => (allow = done));
        soon = window.setTimeout(allow, DAY_MS + wait);
        void prepare().then(prepareDay);
        if (shader) start();
        else {
          // Belum siap: foto malamnya tampil dulu, lalu danau dan auroranya muncul perlahan di atasnya.
          void prepare().then(() => {
            if (stage !== 'login') return;
            canvas.classList.add('is-late');
            litAt = performance.now();
            start();
          });
        }
      } else if (next === 'welcome' && shader) {
        // Mataharinya menunggu `dawn`. Tanpa animasi langsung pagi.
        enteredAt = still() ? performance.now() : undefined;
        canvas.classList.remove('is-late');
        welcome.prepend(canvas);
        layout();
        if (still()) draw(performance.now());
        else if (!frame) start();
      } else if (next !== 'boot') {
        stop();
        enteredAt = undefined;
        canvas.classList.remove('is-late');
      }
    },
  };
}
