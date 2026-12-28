// Membuat ikon website sebagai benda 3D mengilap: tiap ikon disusun dari bentuk dasar,
// lalu disorot lampu studio dan dipotret oleh skrip ini. Mesinnya sama dengan LAero PDF.
//
//   node scripts/ikon.mjs [nama ikon ...]
//
// Cukup dijalankan kalau ikonnya mau diubah. Website memakai gambar jadinya di
// src/images/icons (bagian desktop), src/images/karya (ikon karya), src/images/alat (alat di Lukis), dan src/images/game (Tebak Letak).
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const only = process.argv.slice(2);
const SIZE = 192;
const AA = 3;

// ---------- Hitungan ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// ---------- Bentuk datar (x, y) dan bentuk ruang ----------
const box2 = (w, h, r = 0) => (x, y) => {
  const a = Math.abs(x) - w + r;
  const b = Math.abs(y) - h + r;
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - r;
};
const circle2 = (r, cx = 0, cy = 0) => (x, y) => Math.hypot(x - cx, y - cy) - r;
const join = (...list) => (...p) => Math.min(...list.map((f) => f(...p)));
const cut = (f, g) => (...p) => Math.max(f(...p), -g(...p));
const poly = (points) => (x, y) => {
  let d = Infinity;
  let s = 1;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    const ex = bx - ax;
    const ey = by - ay;
    const wx = x - ax;
    const wy = y - ay;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    const c = [y >= ay, y < by, ex * wy > ey * wx];
    if (c.every(Boolean) || !c.some(Boolean)) s = -s;
  }
  return s * Math.sqrt(d);
};
/** Memberi tebal pada bentuk datar, tepinya dibulatkan sebesar r sehingga menggembung seperti gel. */
const puff = (f, h, r) => ([x, y, z]) => {
  const a = f(x, y) + r;
  const b = Math.abs(z) - h;
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - r;
};
const ball = (r) => (p) => Math.hypot(p[0], p[1], p[2]) - r;
/** Bulat telur berjari-jari a, b, c. */
const egg = (a, b, c) => ([x, y, z]) => (Math.hypot(x / a, y / b, z / c) - 1) * Math.min(a, b, c) * 0.8;
/** Kerucut terpotong sepanjang sumbu x, dari x=-h (jari-jari r1) ke x=h (jari-jari r2). */
const cone = (h, r1, r2) => ([x, y, z]) => {
  const q = Math.hypot(y, z);
  const k2 = [r2 - r1, 2 * h];
  const ca = [q - Math.min(q, x < 0 ? r1 : r2), Math.abs(x) - h];
  const t = clamp(((r2 - q) * k2[0] + (h - x) * k2[1]) / (k2[0] ** 2 + k2[1] ** 2));
  const cb = [q - r2 + k2[0] * t, x - h + k2[1] * t];
  const s = cb[0] < 0 && ca[1] < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(ca[0] ** 2 + ca[1] ** 2, cb[0] ** 2 + cb[1] ** 2));
};

// ---------- Benda ----------
/** Benda = bentuk + bahan + letak. `turn` dalam derajat: [x, y, z]. `glass` = kepekatan kaca; `behind` = ditumpuk sebelum fotonya. */
function thing(shape, colour, { at = [0, 0, 0], turn = [0, 0, 0], gloss = 1, metal = 0, glow = 0.55, bend = 0, sheen, glass = 0, behind = false } = {}) {
  const [a, b, c] = turn.map((v) => (-v * Math.PI) / 180);
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  const local = (p) => {
    let x = p[0] - at[0];
    let y = p[1] - at[1];
    let z = p[2] - at[2];
    [y, z] = [y * ca - z * sa, y * sa + z * ca];
    [x, z] = [x * cb + z * sb, -x * sb + z * cb];
    [x, y] = [x * cc - y * sc, x * sc + y * cc];
    return [x, y, z - bend * (x * x + 0.6 * x * y)];
  };
  // Bola pembungkus: titik yang jauh dari benda ini tidak perlu dihitung teliti.
  let reach = 0;
  for (let i = 0; i < 14 ** 3; i++) {
    const p = [i % 14, Math.floor(i / 14) % 14, Math.floor(i / 196)].map((v) => (v / 13 - 0.5) * 3.6);
    if (shape([p[0], p[1], p[2] - bend * (p[0] * p[0] + 0.6 * p[0] * p[1])]) < 0.2) reach = Math.max(reach, Math.hypot(...p));
  }
  return {
    d: (p) => shape(local(p)),
    far: (p) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) - reach - 0.1,
    colour: typeof colour === 'function' ? (p) => colour(local(p)) : () => colour,
    sheen: sheen ? (p) => sheen(local(p)) : () => 0,
    gloss,
    metal,
    glow,
    glass,
    behind,
  };
}

/** Foto bertepi tembus yang berdiri menghadap kamera, misalnya ikan di dalam mangkuk kaca. `w` = setengah lebarnya. */
async function cutout(picture, { at, w }) {
  const { data, info } = await sharp(picture).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const h = (w * info.height) / info.width;
  return {
    at,
    pixel(x, y) {
      const u = ((x - at[0]) / w / 2 + 0.5) * info.width;
      const v = (0.5 - (y - at[1]) / h / 2) * info.height;
      if (u < 0 || v < 0 || u >= info.width || v >= info.height) return null;
      const i = (Math.floor(v) * info.width + Math.floor(u)) * 4;
      return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, data[i + 3] / 255];
    },
  };
}

/** Warna yang berangsur dari `low` di bawah ke `high` di atas benda. */
const fade = (low, high, from, to) => (p) => mix3(hex(low), hex(high), smooth(from, to, p[1]));

/** Kilap khas gel: separuh atas muka benda lebih terang, berhenti tajam di garis melengkung setinggi `line`. */
const gel = (line, top, power = 0.5) => ([x, y]) => {
  const edge = line - 0.1 * x * x + 0.06 * x;
  return smooth(edge - 0.012, edge + 0.012, y) * mix(power * 0.42, power, clamp((y - edge) / (top - edge)));
};

/** Gambar datar yang ditempel di muka benda. w dan h = setengah ukuran benda. */
async function skin(svg, w, h) {
  const { data, info } = await sharp(Buffer.from(svg)).resize(360).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return ([x, y]) => {
    const u = clamp(x / w / 2 + 0.5) * (info.width - 1);
    const v = clamp(0.5 - y / h / 2) * (info.height - 1);
    const i = (Math.round(v) * info.width + Math.round(u)) * 3;
    return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
  };
}

// ---------- Lampu studio ----------
const KEY = norm([-0.45, 0.85, 0.62]);
/** Yang dipantulkan benda: kotak lampu putih di atas dengan tepi tajam, langit biru, dan lantai terang. */
function studio(d) {
  const sky = mix3([0.5, 0.74, 0.95], [0.86, 0.95, 1], smooth(0, 0.9, d[1]));
  const floor = mix3([0.07, 0.19, 0.34], [0.6, 0.84, 1], smooth(0.02, -0.85, d[1]));
  let c = mix3(floor, sky, smooth(-0.03, 0.03, d[1]));
  const lamp = smooth(0.4, 0.45, d[1] + 0.12 * d[0]) * smooth(-0.55, -0.35, d[2]);
  c = mix3(c, [1.25, 1.27, 1.3], lamp);
  const side = smooth(0.8, 0.88, d[0]) * smooth(-0.5, 0.3, d[1]);
  return mix3(c, [1.1, 1.15, 1.2], side * 0.7);
}

const EYE = [0.25, 1.35, 7.2];
const VIEW = (() => {
  const f = norm([-EYE[0], -EYE[1] + 0.02, -EYE[2]]);
  const r = norm([-f[2], 0, f[0]]);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { f, r, u };
})();
const FLOOR = -1.22;

function render(all) {
  const things = all.filter((t) => t.d && !t.glass);
  const panes = all.filter((t) => t.glass);
  const pictures = all.filter((t) => t.pixel);
  const near = (p, list = things) => {
    let d = Infinity;
    let hit = null;
    for (const t of list) {
      if (t.far(p) > d) continue;
      const v = t.d(p);
      if (v < d) [d, hit] = [v, t];
    }
    return [d, hit];
  };
  const dist = (p) => {
    let d = Infinity;
    for (const t of things) if (t.far(p) < d) d = Math.min(d, t.d(p));
    return d;
  };
  const along = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  function march(o, d, from, to, list = things) {
    let t = from;
    for (let i = 0; i < 90 && t < to; i++) {
      const [s, hit] = near(along(o, d, t), list);
      if (s < 0.0012) return [t, hit];
      t += s * 0.82;
    }
    return null;
  }
  function shade(o, l) {
    let k = 1;
    for (let i = 0, t = 0.04; i < 18 && t < 2.6; i++) {
      const s = dist(along(o, l, t));
      if (s < 0.001) return 0;
      k = Math.min(k, (7 * s) / t);
      t += clamp(s, 0.04, 0.3);
    }
    return clamp(k);
  }
  function normal(p, hit) {
    const e = 0.0015;
    return norm([0, 1, 2].map((i) => {
      const a = [...p];
      const b = [...p];
      a[i] += e;
      b[i] -= e;
      return hit.d(a) - hit.d(b);
    }));
  }
  /** Kaca di depan benda lain: warna kacanya, tepi yang lebih pekat, lalu pantulan lampunya. Hasilnya [r, g, b, a] siap ditumpuk. */
  function pane(p, hit, v) {
    const n = normal(p, hit);
    const facing = clamp(-dot(n, v));
    const r = v.map((k, i) => k - 2 * dot(v, n) * n[i]);
    const base = hit.colour(p).map((k) => clamp(k * (0.86 + 0.5 * smooth(0.5, -0.9, n[1]))));
    const body = clamp(hit.glass + 0.75 * (1 - facing) ** 2.4);
    const env = studio(r);
    const shine = clamp((0.05 + 0.75 * (1 - facing) ** 4) * env[1] + clamp((env[0] - 1) * 4) * 0.62 * hit.gloss + clamp(dot(r, KEY)) ** 160 + hit.sheen(p));
    const a = shine + body * (1 - shine);
    return [...base.map((k) => (shine + k * body * (1 - shine)) / (a || 1)), a];
  }
  function light(p, hit, v, depth) {
    const n = normal(p, hit);
    const base = hit.colour(p);
    const off = along(p, n, 0.01);
    const facing = clamp(-dot(n, v));
    const open = clamp(0.35 + dist(along(p, n, 0.16)) * 4.1);
    const key = clamp(dot(n, KEY)) * (depth ? 1 : mix(0.4, 1, shade(off, KEY)));
    const amount = 0.66 + 0.18 * n[1] + 0.6 * key;
    let c = base.map((k) => k * amount * mix(0.7, 1, open));
    // Tepi sedikit lebih gelap, bagian bawah menyala seolah cahaya menembus gel.
    c = c.map((k) => k * (1 - 0.46 * (1 - facing) ** 2));
    const under = hit.glow * smooth(0.15, -0.95, n[1]) * open;
    c = c.map((k, i) => k + under * (0.25 + base[i]) * 0.75);

    const r = v.map((k, i) => k - 2 * dot(v, n) * n[i]);
    const f = clamp((0.08 + 0.85 * (1 - facing) ** 3.6) * hit.gloss + hit.metal * 0.66);
    let mirror = studio(r);
    if (!depth && f > 0.05) {
      const again = march(off, r, 0.03, 3);
      if (again) mirror = light(along(off, r, again[0]), again[1], r, 1);
    }
    const tint = hit.metal ? mix3([1, 1, 1], base, 0.55) : [1, 1, 1];
    // Kotak lampu dibuat lebih kuat dari pantulan biasa: kilap patah khas ikon lama.
    const lamp = clamp((mirror[0] - 1) * 4) * 0.58 * hit.gloss * open;
    c = c.map((k, i) => mix(k, mirror[i] * tint[i], f));
    const face = depth ? 0 : hit.sheen(p) * smooth(0.55, 0.85, facing);
    c = c.map((k) => 1 - (1 - clamp(k)) * (1 - lamp) * (1 - face));
    const spark = clamp(dot(r, KEY)) ** 160 * hit.gloss;
    // Warna dibuat sedikit lebih pekat, seperti ikon kaca zaman itu.
    const grey = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    return c.map((k) => clamp(mix(grey, k, 1.14) + spark));
  }

  const N = SIZE * AA;
  const out = Buffer.alloc(SIZE * SIZE * 4);
  for (let py = 0; py < SIZE; py++) {
    for (let px = 0; px < SIZE; px++) {
      const sum = [0, 0, 0, 0];
      for (let s = 0; s < AA * AA; s++) {
        const x = ((px * AA + (s % AA) + 0.5) / N) * 2 - 1;
        const y = 1 - ((py * AA + Math.floor(s / AA) + 0.5) / N) * 2;
        const k = 0.204;
        const d = norm([0, 1, 2].map((i) => VIEW.f[i] + VIEW.r[i] * x * k + VIEW.u[i] * y * k));
        const hit = march(EYE, d, 5, 10);
        const over = (c, a) => {
          const under = [0, 1, 2, 3].map((i) => sample[i] * (1 - a));
          sample = [c[0] * a + under[0], c[1] * a + under[1], c[2] * a + under[2], a + under[3]];
        };
        let sample = [0, 0, 0, 0];
        if (hit) {
          const c = light(along(EYE, d, hit[0]), hit[1], d, 0);
          sample = [...c, 1];
        } else if (d[1] < 0) {
          const p = along(EYE, d, (FLOOR - EYE[1]) / d[1]);
          const a = 0.62 * (1 - smooth(0, 0.62, dist([p[0], p[1], p[2]]))) ** 1.6 * smooth(1.8, 1.1, Math.hypot(p[0], p[2] * 0.8)) * smooth(0, 0.16, 1 - Math.max(Math.abs(x), Math.abs(y)));
          sample = [0, 0.1 * a, 0.22 * a, a];
        }
        const through = (glass) => {
          const front = march(EYE, d, 5, 10, [glass]);
          if (!front || (hit && front[0] > hit[0])) return;
          const c = pane(along(EYE, d, front[0]), glass, d);
          over(c, c[3]);
        };
        panes.filter((glass) => glass.behind).forEach(through);
        for (const picture of pictures) {
          const t = (picture.at[2] - EYE[2]) / d[2];
          const p = along(EYE, d, t);
          const c = (!hit || t < hit[0]) && picture.pixel(p[0], p[1]);
          if (c) over(c, c[3]);
        }
        panes.filter((glass) => !glass.behind).forEach(through);
        for (let i = 0; i < 4; i++) sum[i] += sample[i];
      }
      const i = (py * SIZE + px) * 4;
      const a = sum[3] / (AA * AA);
      for (let n = 0; n < 3; n++) out[i + n] = Math.round(clamp(sum[3] ? sum[n] / sum[3] : 0) * 255);
      out[i + 3] = Math.round(a * 255);
    }
  }
  return out;
}

// ---------- Bahan dan potongan yang dipakai berulang ----------
const BLUE = hex('#0a7be6');
const RED = hex('#e81c0e');
const ORANGE = hex('#ff8c00');
const STEEL = hex('#b9c6d2');

const text = (rows) =>
  rows.map(([y, w, c = '#8ea6bd', h = 9]) => `<rect x="34" y="${y}" width="${w}" height="${h}" rx="3" fill="${c}"/>`).join('');
const page = (inside) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><defs><linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dce9f5"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6cc0f6"/><stop offset="1" stop-color="#1268ba"/></linearGradient><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6b57"/><stop offset="1" stop-color="#b80d04"/></linearGradient></defs><rect width="300" height="400" fill="url(#k)"/>${inside}<path d="M210 0v90h90z" fill="#b7cde2"/><path d="M210 0v90h90L214 4z" fill="#8fb0cf" opacity=".55"/></svg>`;
const lines = text([[112, 232], [140, 206], [168, 232], [196, 170], [240, 232], [268, 214], [296, 232], [324, 120]]);
const title = '<rect x="34" y="40" width="140" height="42" rx="6" fill="url(#b)"/>';
const W = 0.8;
const H = 1.06;
const sheetShape = puff(cut(box2(W, H, 0.05), poly([[W - 0.47, H + 0.1], [W + 0.1, H + 0.1], [W + 0.1, H - 0.47]])), 0.012, 0.028);
const face = await skin(page(title + lines), W, H);
const paper = (colour, place) => thing(sheetShape, colour, { gloss: 0.75, glow: 0.1, bend: 0.1, ...place });

/** Peta kecil: jalan, sungai, dan taman. */
const mapSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="340"><rect width="420" height="340" fill="#f3ecd2"/><path d="M0 0h150l-30 120L0 150z" fill="#bfe39a"/><path d="M300 340l20-120 100-40v160z" fill="#bfe39a"/><path d="M-10 250C90 210 120 300 220 250S360 90 430 70" fill="none" stroke="#6fc0ee" stroke-width="26"/><path d="M190-10L150 130 240 350M-10 190L150 130 430 210M240 -10L330 180 300 350" fill="none" stroke="#fff" stroke-width="17"/><path d="M190-10L150 130 240 350M-10 190L150 130 430 210" fill="none" stroke="#f2a33c" stroke-width="8"/></svg>';

/** Foto cetak dari foto asli website, dengan tepi putih. */
const PW = 0.92;
const PH = 0.72;
async function print(file, place) {
  const picture = await sharp(`src/images/foto/${file}.webp`).resize(328, 248).png().toBuffer();
  const framed = await sharp({ create: { width: 368, height: 288, channels: 3, background: '#fff' } }).composite([{ input: picture }]).png().toBuffer();
  return thing(puff(box2(PW, PH, 0.04), 0.03, 0.03), await skin(framed, PW, PH), { glow: 0.05, ...place });
}
const part = (f, x, y, z = 0) => (p) => f([p[0] - x, p[1] - y, p[2] - z]);

// ---------- Ikon ----------
/** Keranjang sampah kaca biru, dengan atau tanpa kertas remas di dalamnya. */
function bin(filled) {
  const basket = ([x, y, z]) => {
    const r = Math.hypot(x, z);
    const w = mix(0.6, 0.86, clamp((y + 0.95) / 1.6));
    const outside = Math.max(r - w, Math.abs(y + 0.15) - 0.8);
    return Math.max(outside, -Math.max(r - w + 0.07, -(y + 0.85))) * 0.8 - 0.02;
  };
  const ribs = (q) => 0.5 + 0.5 * Math.cos(Math.atan2(q[2], q[0]) * 22);
  const paint = (q) =>
    q[1] > 0.5 ? hex('#3d86bd') : mix3(hex('#5b9fce'), hex('#c4e4f7'), smooth(0.3, 0.8, ribs(q)));
  const rim = (q) => Math.hypot(Math.hypot(q[0], q[2]) - 0.86, q[1]) - 0.045;
  // Kertas remas: bola dengan bidang-bidang datar yang jaraknya tidak sama dari tengah.
  const crumple = (radius, seed) => {
    const random = (i) => Math.abs(Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1;
    const planes = Array.from({ length: 64 }, (_, i) => {
      const y = 1 - (2 * i + 1) / 64;
      const turn = i * 2.39996 + seed;
      const side = Math.sqrt(1 - y * y);
      const jitter = (k) => (random(i * 3 + k) - 0.5) * 0.5;
      const n = norm([side * Math.cos(turn) + jitter(0), y + jitter(1), side * Math.sin(turn) + jitter(2)]);
      return [n, radius * (0.84 + 0.2 * random(i + 90))];
    });
    return (q) => Math.max(...planes.map(([n, away]) => dot(q, n) - away)) * 0.9;
  };
  const sheet = (radius, seed, at) => thing(crumple(radius, seed), [0.97, 0.985, 1], { at, gloss: 0.1, glow: 0 });
  return [
    thing(basket, paint, { at: [0, -0.1, 0], turn: [14, 0, 0], glow: 0.35, sheen: ([x]) => smooth(-0.62, -0.5, x) * smooth(-0.2, -0.32, x) * 0.45 }),
    thing(rim, STEEL, { at: [0, 0.56, 0.16], turn: [14, 0, 0], metal: 0.7, glow: 0.2 }),
    ...(filled
      ? [sheet(0.42, 1, [-0.34, 0.6, -0.1]), sheet(0.4, 2, [0.36, 0.62, -0.02]), sheet(0.38, 3, [0.02, 0.86, -0.12])]
      : []),
  ];
}

const icons = {
  async unggulan() {
    const points = Array.from({ length: 10 }, (_, k) => {
      const a = Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? 0.52 : 1.1;
      return [r * Math.cos(a), r * Math.sin(a) - 0.05];
    });
    const edge = poly(points);
    // Menggembung ke tengah seperti kaca tiup, dengan ujung yang membulat.
    const star = ([x, y, z]) => {
      const d = edge(x, y) - 0.09;
      const dome = 0.06 + 0.36 * Math.sqrt(1 - (1 - clamp(-d / 0.6)) ** 2);
      return Math.max(d, Math.abs(z) - dome) * 0.55;
    };
    return [thing(star, fade('#ffcf1f', '#ff9a00', -0.9, 0.9), { turn: [-8, -16, 5], glow: 0.95, sheen: gel(0.12, 1.1, 0.6) })];
  },
  async tentang() {
    const chest = ([x, y, z]) => Math.max(egg(1.0, 1.0, 0.56)([x, y + 1.06, z]), -(y + 1.06)) - 0.03;
    // Kemeja putih terlihat di kerah jas birunya.
    const suit = ([x, y]) => mix3([0.97, 0.985, 1], BLUE, smooth(-0.015, 0.015, Math.abs(x) - (y + 0.62) * 0.52));
    const skull = egg(0.47, 0.51, 0.47);
    const hair = ([x, y, z]) => Math.max(egg(0.54, 0.57, 0.56)([x, y - 0.03, z]), 0.03 + 0.42 * z - y - 0.55 * x * x + 0.1 * x) * 0.8;
    const turn = [-4, -14, 0];
    return [
      thing(chest, suit, { at: [0, 0, 0], turn, glow: 0.7, sheen: ([x, y]) => smooth(1, 0.95, Math.hypot(x / 0.8, (y + 0.36) / 0.3)) * 0.3 }),
      thing(([x, y, z]) => cone(0.16, 0.2, 0.18)([y, x, z]), hex('#f0a873'), { at: [0, -0.06, 0.02], turn, glow: 0.4 }),
      thing(skull, hex('#ffc793'), { at: [0, 0.5, 0.06], turn, glow: 0.6 }),
      thing(hair, hex('#3b2010'), { at: [0, 0.5, 0.03], turn, gloss: 0.42, glow: 0.3 }),
    ];
  },
  async proyek() {
    const back = join(box2(1.06, 0.76, 0.07), (x, y) => box2(0.4, 0.2, 0.08)(x + 0.6, y - 0.76));
    const map = await skin(mapSvg, 0.86, 0.68);
    return [
      thing(puff(back, 0.02, 0.05), fade('#d98200', '#f3a913', -0.7, 0.9), { at: [0, -0.18, -0.35], turn: [-6, 14, 0] }),
      paper(face, { at: [-0.16, 0.2, -0.14], turn: [-8, 14, 6] }),
      thing(puff(box2(0.86, 0.68, 0.03), 0.012, 0.022), map, { at: [0.22, 0.32, 0.04], turn: [-8, 14, -7], gloss: 0.8, glow: 0.12 }),
      thing(puff(box2(1.12, 0.66, 0.1), 0.02, 0.075), fade('#ff9c00', '#ffd042', -0.6, 0.62), { at: [0.04, -0.42, 0.42], turn: [-20, 14, 0], glow: 0.6, sheen: gel(0.16, 0.9, 0.34) }),
    ];
  },
  async galeri() {
    return [
      await print('aurora', { at: [0.24, 0.3, -0.35], turn: [-6, -14, -10] }),
      await print('rumput', { at: [-0.16, -0.32, 0.4], turn: [-10, 14, 6] }),
    ];
  },
  /** Versi ringkas: dua lembar kertas. */
  async ringkas() {
    return [
      paper(face, { at: [0.12, 0.06, -0.3], turn: [-8, 16, -7] }),
      paper(face, { at: [-0.08, -0.04, 0.1], turn: [-8, 16, 4] }),
    ];
  },
  /** Game Tebak Letak: kompas krom dengan jarum merah dan biru. */
  async tebak() {
    const ticks = Array.from({ length: 24 }, (_, i) => {
      const main = i % 6 === 0;
      return `<rect x="${200 - (main ? 5 : 2.5)}" y="22" width="${main ? 10 : 5}" height="${main ? 40 : 22}" fill="${main ? '#0f3f6e' : '#7d95ab'}" transform="rotate(${i * 15} 200 200)"/>`;
    }).join('');
    const dial = await skin(
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><defs><radialGradient id="k" cy=".35"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c9e2f4"/></radialGradient></defs><rect width="400" height="400" fill="url(#k)"/>${ticks}</svg>`,
      0.96,
      0.96,
    );
    const turn = [-16, -16, 0];
    const lean = [-16, -16, -34];
    const half = (s) => poly([[0, 0.76 * s], [0.17, 0], [-0.17, 0]]);
    return [
      thing(puff(circle2(1.12), 0.08, 0.1), STEEL, { at: [0, 0, -0.12], turn, metal: 0.8, glow: 0.15 }),
      thing(puff(circle2(0.95), 0.01, 0.02), dial, { at: [0.01, 0.01, 0.09], turn, gloss: 0.35, glow: 0.1 }),
      thing(puff(half(1), 0.03, 0.05), RED, { at: [0.02, 0.03, 0.26], turn: lean, glow: 0.6 }),
      thing(puff(half(-1), 0.03, 0.05), BLUE, { at: [0.02, 0.03, 0.26], turn: lean, glow: 0.6 }),
      thing(ball(0.12), hex('#ffd35a'), { at: [0.03, 0.04, 0.36], metal: 0.4, glow: 0.4 }),
      thing(egg(0.98, 0.98, 0.4), hex('#bfe6fb'), { at: [0, 0, 0.1], turn, glass: 0.02, gloss: 0.4 }),
    ];
  },
  /** Ganti Latar: layar lebar yang menampilkan pemandangan desktopnya. */
  async latar() {
    const picture = await sharp('src/images/foto/rumput.webp').resize(400, 250, { position: 'right' }).png().toBuffer();
    const view = await skin(picture, 1.02, 0.64);
    const turn = [-4, 18, 0];
    return [
      thing(puff(circle2(0.5), 0.02, 0.05), hex('#24323f'), { at: [0, -1.02, 0.05], turn: [-82, 0, 0] }),
      thing(puff(box2(0.16, 0.26, 0.04), 0.04, 0.05), hex('#33424f'), { at: [0, -0.78, -0.12], turn }),
      thing(puff(box2(1.14, 0.76, 0.06), 0.03, 0.06), hex('#1d2a36'), { at: [0, 0.18, 0], turn, gloss: 1.1, glow: 0.2 }),
      thing(part(puff(box2(1.02, 0.64, 0.02), 0.004, 0.014), 0, 0, 0.085), view, { at: [0, 0.18, 0], turn, gloss: 0.55, glow: 0.3, sheen: gel(0.1, 0.64, 0.4) }),
    ];
  },
  /** Jelajah Bumi: bola dunia dari foto satelit, di busur krom dengan kakinya. */
  async bumi() {
    const width = 720;
    const { data, info } = await sharp('src/images/foto/bumi-satelit.webp').resize(width, width / 2).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const earth = ([x, y, z]) => {
      const r = Math.hypot(x, y, z);
      const lon = (Math.atan2(x, z) * 180) / Math.PI + 112;
      const u = Math.floor((((lon + 180) / 360) % 1) * info.width);
      const v = Math.min(info.height - 1, Math.floor((0.5 - Math.asin(clamp(y / r, -1, 1)) / Math.PI) * info.height));
      const i = (v * info.width + u) * 3;
      const c = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255].map((k) => k ** 0.7 * 1.12);
      return mix3(c, [0.12, 0.52, 0.95], c[2] > c[0] * 1.15 ? 0.45 : 0);
    };
    const tilt = [4, 0, -20];
    const arc = ([x, y, z]) => Math.max(Math.hypot(Math.hypot(x, y) - 1.12, z) - 0.055, x - 0.22);
    return [
      thing(ball(0.95), earth, { at: [0.05, 0.2, 0], turn: tilt, glow: 0.35, sheen: ([x, y]) => smooth(1, 0.9, Math.hypot((x + 0.06) / 0.66, (y - 0.5) / 0.36)) * 0.42 }),
      thing(arc, STEEL, { at: [0.05, 0.2, 0], turn: tilt, metal: 0.8, glow: 0.15 }),
      thing(([x, y, z]) => cone(0.09, 0.62, 0.42)([y, x, z]), STEEL, { at: [-0.06, -1.1, 0], metal: 0.75, glow: 0.15 }),
      thing(([x, y, z]) => cone(0.12, 0.1, 0.08)([y, x, z]), STEEL, { at: [-0.06, -0.96, 0], metal: 0.75, glow: 0.15 }),
    ];
  },
  /** Pemutar Musik: not gel hijau di depan keping perak yang berpendar. */
  async musik() {
    const slant = (cx, cy, a, b) => (x, y) => {
      const [u, v] = [(x - cx) * 0.94 + (y - cy) * 0.34, -(x - cx) * 0.34 + (y - cy) * 0.94];
      return (Math.hypot(u / a, v / b) - 1) * b * 0.9;
    };
    const stem = (x0, bottom, top) => (x, y) => box2(0.095, (top - bottom) / 2)(x - x0, y - (top + bottom) / 2);
    const beam = poly([[-0.495, 0.56], [0.895, 0.84], [0.895, 1.22], [-0.495, 0.94]]);
    const note = join(slant(-0.7, -0.72, 0.38, 0.28), slant(0.6, -0.46, 0.38, 0.28), stem(-0.4, -0.7, 0.88), stem(0.8, -0.44, 1.14), beam);
    // Keping perak: warnanya berpendar menurut arah, seperti alur keping sungguhan.
    const wheel = (t) => [0, 1, 2].map((i) => 0.5 + 0.5 * Math.cos(2 * Math.PI * (t - i / 3)));
    const disc = ([x, y]) => {
      const r = Math.hypot(x, y);
      if (r < 0.34) return r < 0.3 ? [0.9, 0.95, 1] : [0.62, 0.7, 0.78];
      const a = Math.atan2(y, x);
      const beamed = Math.abs(Math.cos(a - 0.7)) ** 7 + 0.7 * Math.abs(Math.cos(a - 2.1)) ** 12;
      return mix3([0.72, 0.8, 0.88], wheel(r * 1.15 + a * 0.12), 0.72 * clamp(beamed)).map((k) => k * (0.9 + 0.35 * beamed));
    };
    return [
      thing(puff(cut(circle2(1.36), circle2(0.19)), 0.014, 0.03), disc, { at: [0, 0, -0.5], turn: [-8, 18, 0], gloss: 0.9, glow: 0.2 }),
      thing(puff(note, 0.09, 0.1), fade('#7fe01a', '#1fa300', -0.9, 1.1), { at: [-0.06, -0.08, 0.42], turn: [-6, -14, 0], glow: 0.95, sheen: gel(0.76, 1.2, 0.5) }),
    ];
  },
  /** Lukis: palet kayu dengan lima warna gel dan sebuah kuas. */
  async lukis() {
    const turn = [-34, -10, 6];
    const board = cut((x, y) => (Math.hypot(x / 1.18, y / 0.88) - 1) * 0.86, circle2(0.17, 0.62, -0.36));
    const wood = ([x, y]) => mix3(hex('#e2a55c'), hex('#c47f38'), 0.5 + 0.5 * Math.sin(y * 26 + Math.sin(x * 4) * 1.6));
    const lean = (p) => {
      const [cx, sx, cz, sz] = [Math.cos(0.594), Math.sin(0.594), Math.cos(0.1), Math.sin(0.1)];
      const [x, y] = [p[0] * cz - p[1] * sz, p[0] * sz + p[1] * cz];
      return [x, y * cx + p[2] * sx, -y * sx + p[2] * cx];
    };
    const blob = (x, y, colour) =>
      thing(([a, b, c]) => (Math.hypot(a / 0.24, b / 0.21, c / 0.13) - 1) * 0.12, hex(colour), { at: lean([x, y, 0.1]).map((v, i) => v + [0, -0.16, 0][i]), turn, glow: 0.7 });
    const brush = [-20, 24, 52];
    const along = (t) => {
      const [a, b] = [52, 24].map((v) => (v * Math.PI) / 180);
      return [Math.cos(a) * Math.cos(b) * t + 0.42, Math.sin(a) * t + 0.36, 0.72 - Math.sin(b) * t * 0.6];
    };
    return [
      thing(puff(board, 0.03, 0.05), wood, { at: [0, -0.16, 0], turn, gloss: 0.8, glow: 0.15 }),
      blob(-0.72, 0.12, '#e81c0e'),
      blob(-0.34, 0.52, '#ffb300'),
      blob(0.2, 0.6, '#4fbf12'),
      blob(0.72, 0.28, '#0a7be6'),
      blob(-0.52, -0.38, '#8a2be2'),
      thing(cone(0.62, 0.05, 0.09), hex('#0a7be6'), { at: along(0.45), turn: brush, glow: 0.5 }),
      thing(cone(0.14, 0.12, 0.1), STEEL, { at: along(-0.28), turn: brush, metal: 0.8, glow: 0.1 }),
      thing(cone(0.16, 0.015, 0.12), hex('#e81c0e'), { at: along(-0.56), turn: brush, glow: 0.5 }),
    ];
  },
  /** Catatan tempel: setumpuk kertas kuning bergaris yang ujungnya terangkat, dan paku payung merah. */
  async catatan() {
    const shape = puff(box2(0.92, 0.92, 0.03), 0.014, 0.024);
    const rows = [104, 146, 188, 230, 272, 314].map((y) => `<path d="M0 ${y}h360" stroke="#d9b64a" stroke-width="3"/>`).join('');
    const words = [[92, 150], [134, 250], [176, 218], [218, 262], [260, 130]]
      .map(([y, w]) => `<path d="M44 ${y}q${w / 8} -14 ${w / 4} 0t${w / 4} 0t${w / 4} 0t${w / 4} 0" fill="none" stroke="#2c4f9e" stroke-width="8" stroke-linecap="round"/>`).join('');
    const written = await skin(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360"><rect width="360" height="360" fill="#ffe969"/><rect width="360" height="50" fill="#f7d53c"/>${rows}${words}</svg>`, 0.92, 0.92);
    const sheet = (colour, place) => thing(shape, colour, { gloss: 0.5, glow: 0.12, bend: 0.13, ...place });
    return [
      sheet(hex('#f2cf3a'), { at: [0.05, -0.16, -0.16], turn: [-12, 16, -7] }),
      sheet(hex('#ffe05a'), { at: [0.02, -0.13, -0.08], turn: [-12, 16, -2] }),
      sheet(written, { at: [0, -0.1, 0], turn: [-12, 16, 4] }),
      ...pin(0.66, [0.02, 0.72, 0.36]),
    ];
  },
  sampah: () => bin(true),
  'sampah-kosong': () => bin(false),
  async keahlian() {
    const gear = (r, teeth, hole) => {
      const rim = (x, y) => {
        const a = Math.atan2(y, x);
        const step = (2 * Math.PI) / teeth;
        const b = a - step * Math.round(a / step);
        const d = Math.hypot(x, y);
        return Math.min(d - r, box2(r * 0.26, r * 0.19, 0.04)(d * Math.cos(b) - r, d * Math.sin(b)));
      };
      return cut(rim, circle2(hole));
    };
    return [
      thing(puff(gear(0.7, 9, 0.28), 0.12, 0.08), fade('#5f7f9c', '#c3d3e2', -0.8, 0.8), { at: [-0.24, 0.2, -0.1], turn: [-8, 20, 6], metal: 0.6, glow: 0.3, sheen: gel(0.1, 0.9, 0.4) }),
      thing(puff(gear(0.42, 8, 0.16), 0.12, 0.08), ORANGE, { at: [0.66, -0.56, 0.45], turn: [-8, 14, 12], sheen: gel(0.02, 0.5, 0.5) }),
    ];
  },
  async pengalaman() {
    const turn = [-6, 18, 0];
    const brown = hex('#a4561c');
    return [
      thing(puff(cut(box2(0.4, 0.26, 0.14), box2(0.25, 0.14, 0.08)), 0.05, 0.06), hex('#4a2a12'), { at: [0, 0.56, 0], turn }),
      thing(puff(box2(1.08, 0.7, 0.14), 0.22, 0.1), brown, { at: [0, -0.24, 0], turn, sheen: gel(0.1, 0.68, 0.45) }),
      thing(part(puff(box2(1.1, 0.055, 0.02), 0.26, 0.02), 0, 0.02), hex('#5d3014'), { at: [0, -0.24, 0], turn, gloss: 0.6 }),
      thing(part(puff(box2(0.17, 0.15, 0.04), 0.05, 0.04), 0, 0, 0.32), hex('#f5c33b'), { at: [0, -0.24, 0], turn, metal: 0.5, glow: 0.3 }),
    ];
  },
  async sertifikat() {
    const award = await skin(
      '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="320"><defs><linearGradient id="k" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e6eef6"/></linearGradient></defs><rect width="440" height="320" fill="url(#k)"/><rect x="18" y="18" width="404" height="284" fill="none" stroke="#c99a2e" stroke-width="9"/><rect x="118" y="58" width="204" height="24" rx="5" fill="#1b6fbf"/><rect x="76" y="112" width="288" height="11" rx="4" fill="#8ea6bd"/><rect x="104" y="140" width="232" height="11" rx="4" fill="#8ea6bd"/><rect x="76" y="168" width="160" height="11" rx="4" fill="#8ea6bd"/><path d="M70 250c20-34 30-34 30-12s24-30 34-30-6 30 14 30 20-14 46-16" fill="none" stroke="#0b3fae" stroke-width="7" stroke-linecap="round"/></svg>',
      1.14,
      0.83,
    );
    const place = { turn: [-8, -10, 0] };
    const tail = (s) => poly([[0.02 * s, 0], [0.32 * s, -0.04], [0.42 * s, -0.7], [0.25 * s, -0.58], [0.12 * s, -0.74]]);
    const seal = (x, y) => Math.hypot(x, y) - 0.36 - 0.03 * Math.cos(14 * Math.atan2(y, x));
    return [
      thing(puff(box2(1.14, 0.83, 0.03), 0.012, 0.028), award, { at: [-0.04, 0.2, -0.2], turn: [-6, 12, 3], gloss: 0.75, glow: 0.1, bend: 0.05 }),
      thing(puff(tail(1), 0.01, 0.03), RED, { at: [0.6, -0.5, 0.42], ...place }),
      thing(puff(tail(-1), 0.01, 0.03), hex('#c31408'), { at: [0.6, -0.5, 0.4], ...place }),
      thing(puff(seal, 0.05, 0.07), hex('#ffbe1a'), { at: [0.6, -0.42, 0.55], ...place, metal: 0.3, glow: 0.5 }),
      thing(puff(circle2(0.22), 0.05, 0.08), hex('#ffd35a'), { at: [0.58, -0.42, 0.66], ...place, glow: 0.5, sheen: gel(0.02, 0.2, 0.6) }),
    ];
  },
  async cv() {
    const lead = { at: [0.34, 0, 0.62], turn: [0, 0, 52] };
    const body = ([x, y, z]) => {
      const a = Math.abs(y);
      const b = Math.abs(z);
      return Math.max(Math.max(a * 0.866 + b * 0.5, b) - 0.17, Math.abs(x - 0.1) - 0.78) - 0.02;
    };
    const resume = await skin(
      page(`<rect x="34" y="40" width="92" height="108" rx="4" fill="url(#b)"/><circle cx="80" cy="80" r="21" fill="#ffe0c2"/><path d="M42 148c2-30 16-40 38-40s36 10 38 40z" fill="#fff"/>${text([[62, 66], [88, 50], [178, 232], [206, 206], [234, 232], [276, 232], [304, 170], [332, 216]]).replace(/x="34" y="(62|88)"/g, 'x="142" y="$1"')}`),
      W,
      H,
    );
    return [
      paper(resume, { at: [-0.18, 0.02, -0.2], turn: [-6, 14, 5] }),
      thing(body, hex('#ffbe00'), lead),
      thing((p) => cone(0.24, 0.03, 0.18)([p[0] + 0.9, p[1], p[2]]) - 0.01, (p) => (p[0] < -1.02 ? [0.12, 0.16, 0.22] : [0.98, 0.84, 0.62]), { ...lead, gloss: 0.5, glow: 0.2 }),
      thing((p) => cone(0.09, 0.19, 0.19)([p[0] - 0.97, p[1], p[2]]) - 0.015, STEEL, { ...lead, metal: 0.8, glow: 0.1 }),
      thing((p) => cone(0.09, 0.16, 0.16)([p[0] - 1.13, p[1], p[2]]) - 0.04, hex('#f0607c'), lead),
    ];
  },
  async kontak() {
    const turn = [-8, 16, 4];
    const at = [0, -0.3, 0];
    const pocket = await skin(
      '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="300"><defs><linearGradient id="k" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#a9cdec"/></linearGradient><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#dcebf8"/><stop offset="1" stop-color="#8fb9de"/></linearGradient></defs><rect width="440" height="300" fill="url(#k)"/><path d="M0 0L200 168Q220 182 240 168L440 0V300H0z" fill="url(#s)"/><path d="M0 300L190 138Q220 114 250 138L440 300z" fill="url(#k)"/><path d="M0 300L190 138Q220 114 250 138L440 300" fill="none" stroke="#6f9cc6" stroke-width="5"/><path d="M4 0L186 150" stroke="#7fa9d0" stroke-width="4"/><path d="M436 0L254 150" stroke="#7fa9d0" stroke-width="4"/></svg>',
      1.12,
      0.74,
    );
    const front = cut(box2(1.12, 0.74, 0.07), poly([[-1.3, 0.84], [1.3, 0.84], [1.12, 0.7], [0.1, -0.06], [-0.1, -0.06], [-1.12, 0.7]]));
    const lid = poly([[-1.1, 0.6], [1.1, 0.6], [0.16, 1.4], [-0.16, 1.4]]);
    return [
      thing(part(puff(box2(1.12, 0.74, 0.07), 0.02, 0.03), 0, 0, -0.12), hex('#2f8fdc'), { at, turn }),
      thing(part(puff(lid, 0.012, 0.03), 0, 0, -0.14), fade('#1673c4', '#58b7f5', 0.6, 1.4), { at, turn, glow: 0.6 }),
      thing((p) => Math.max(sheetShape([p[0], p[1] + 0.06, p[2]]), -0.6 - p[1]), (q) => face([q[0], q[1] + 0.06, q[2]]), { at, turn, gloss: 0.6, glow: 0.1 }),
      thing(part(puff(front, 0.02, 0.05), 0, 0, 0.14), pocket, { at, turn, gloss: 1, glow: 0.3 }),
    ];
  },
};

// Lonceng dan akuarium.
Object.assign(icons, {
  /** Lonceng kuning yang sedang berayun. */
  async lonceng() {
    const turn = [-8, 0, -16];
    const profile = (y) => mix(0.3, 0.62, smooth(0.95, 0.1, y)) + 0.36 * smooth(-0.15, -0.72, y) ** 1.6;
    const shell = ([x, y, z]) => Math.max((Math.hypot(x, z) - profile(y)) * 0.75, Math.abs(y - 0.08) - 0.78) - 0.05;
    const gold = hex('#ffb31a');
    return [
      thing(shell, gold, { at: [0, 0.05, 0], turn, glow: 0.8, sheen: ([x, y]) => smooth(0.3, 0.12, Math.abs(x + 0.2)) * smooth(-0.5, 0.2, y) * 0.35 }),
      thing(ball(0.24), hex('#e07a10'), { at: [-0.27, -0.88, 0], glow: 0.6 }),
      thing(ball(0.17), gold, { at: [0.27, 1.0, 0], glow: 0.7 }),
    ];
  },
  /** Mangkuk kaca dengan ikan badut dari foto akuariumnya. */
  async akuarium() {
    const at = [0, -0.04, 0];
    const fish = await sharp('src/images/foto/ikan.webp').extract({ left: 1024, top: 320, width: 512, height: 320 }).trim().modulate({ saturation: 1.25, brightness: 1.08 }).toBuffer();
    // Mangkuk kaca berisi air. Bagian atasnya terbuka, dan bibirnya tebal.
    const bowl = ([x, y, z]) => Math.max(egg(1.24, 1.12, 1.05)([x, y, z]), y - 0.8);
    const water = ([x, y, z]) => Math.max(egg(1.17, 1.05, 0.98)([x, y, z]), y - 0.52 - 0.02 * Math.sin(x * 7)) * 0.9;
    const lip = ([x, y, z]) => Math.hypot((Math.hypot(x / 0.9, z / 0.76) - 1) * 0.8, y - 0.82) - 0.06;
    const sand = ([x, y, z]) => Math.max(egg(1.14, 1.02, 0.95)([x, y, z]), y + 0.62 - 0.05 * Math.sin(x * 4 + 1)) * 0.8;
    const weed = (x0, z0, height, lean) => ([x, y, z]) => {
      const t = clamp((y + 0.75) / height);
      const cx = x0 + lean * t * t + 0.05 * Math.sin(t * 9);
      return (Math.max(Math.hypot(x - cx, (z - z0) * 1.6) - 0.085 * Math.sin(Math.PI * clamp(0.12 + 0.85 * t)), y + 0.75 - height, -0.75 - y) - 0.01) * 0.6;
    };
    const green = fade('#0d8a3a', '#8be33a', -0.8, 0.3);
    return [
      thing(sand, fade('#c98d45', '#ffe2a8', -0.85, -0.45), { at, gloss: 0.2, glow: 0.2 }),
      thing(weed(-0.72, -0.3, 1.1, -0.08), green, { at, glow: 0.7 }),
      thing(weed(-0.5, -0.4, 0.8, 0.12), green, { at, glow: 0.7 }),
      thing(weed(0.72, -0.3, 1.0, 0.04), green, { at, glow: 0.7 }),
      await cutout(fish, { at: [0.04, -0.1, 0.1], w: 0.84 }),
      thing(ball(0.07), hex('#e9fbff'), { at: [0.84, 0.2, 0.3], glass: 0.25 }),
      thing(ball(0.045), hex('#e9fbff'), { at: [0.76, 0.36, 0.3], glass: 0.25 }),
      thing(water, fade('#0059c4', '#19b4f2', -0.9, 0.5), { at, glass: 0.52, gloss: 0, behind: true }),
      thing(bowl, hex('#4fb4ea'), { at, glass: 0.02, gloss: 0.75 }),
      thing(lip, hex('#c9ecfb'), { at, glass: 0.35, gloss: 1.2 }),
    ];
  },
});

// Ikon tautan kode di Kontak.
icons.kode = async () => {
  const turn = [-6, -16, 0];
  const stroke = (ax, ay, bx, by) => (x, y) => {
    const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
    return Math.hypot(x - mix(ax, bx, t), y - mix(ay, by, t)) - 0.095;
  };
  const sign = join(stroke(-0.36, 0.34, -0.7, 0), stroke(-0.7, 0, -0.36, -0.34), stroke(0.36, 0.34, 0.7, 0), stroke(0.7, 0, 0.36, -0.34), stroke(0.14, 0.44, -0.14, -0.44));
  return [
    thing(puff(box2(1.08, 1.02, 0.3), 0.1, 0.2), fade('#0a63d6', '#1c9bf2', -0.9, 0.9), { at: [0, 0, -0.1], turn, glow: 0.95, sheen: gel(0.12, 1, 0.5) }),
    thing(puff(sign, 0.03, 0.05), [1, 1, 1], { at: [0.05, 0, 0.24], turn, glow: 0.3 }),
  ];
};

// Ikon karya, dipakai lewat kolom `icon` di src/content/projects.
const works = {
  /** Kost For You: peta terlipat dengan pin rumah. */
  async kost() {
    const map = await skin(
      mapSvg,
      1.16,
      0.92,
    );
    const fold = (f) => ([x, y, z]) => f([x, y, z - 0.09 * Math.abs((((x + 1.16) / 0.773) % 2) - 1)]) * 0.92;
    // Bola di atas kerucut, disambung halus.
    const drop = ([x, y, z]) => {
      const r = Math.hypot(x, z);
      const head = Math.hypot(x, y - 0.42, z) - 0.5;
      const t = clamp((y + 0.82) / 1.02);
      const tip = Math.max(r - mix(0.02, 0.44, t ** 1.1), Math.abs(y + 0.31) - 0.51);
      const k = clamp(0.5 + (0.5 * (tip - head)) / 0.08);
      return (mix(tip, head, k) - 0.08 * k * (1 - k)) * 0.8;
    };
    const house = [[-0.25, -0.2], [0.25, -0.2], [0.25, 0.04], [0.33, 0.04], [0, 0.32], [-0.33, 0.04], [-0.25, 0.04]];
    return [
      thing(fold(puff(box2(1.16, 0.92, 0.03), 0.02, 0.025)), map, { at: [0, -0.28, -0.25], turn: [-34, 12, 6], gloss: 0.7, glow: 0.12 }),
      thing(drop, RED, { at: [0.1, 0.12, 0.62], glow: 0.75, sheen: ([x, y]) => smooth(1, 0.94, Math.hypot(x / 0.34, (y - 0.66) / 0.2)) * 0.6 }),
      thing(puff(poly(house), 0.02, 0.03), [1, 1, 1], { at: [0.12, 0.54, 1.13], turn: [-4, 0, 0], glow: 0.2 }),
    ];
  },
  /** Peta Batimetri: balok air bening dengan bukit di dasar lautnya. */
  async batimetri() {
    const place = { at: [0, 0.02, 0], turn: [27, 36, 0] };
    const bed = (x, z) => -0.46 + 0.78 * Math.exp(-((x + 0.22) ** 2 + (z + 0.12) ** 2) / 0.14) + 0.36 * Math.exp(-((x - 0.5) ** 2 + (z - 0.3) ** 2) / 0.07) + 0.05 * Math.sin(x * 5 + z * 3);
    const depth = [[-0.75, '#0a2f86'], [-0.42, '#0d58c0'], [-0.24, '#12b4d8'], [-0.06, '#7be06a'], [0.12, '#ffd23d'], [0.3, '#ff7a1a']].map(([y, c]) => [y, hex(c)]);
    const tone = ([, y]) => {
      const i = Math.max(1, depth.findIndex(([level]) => y < level));
      const [[a, from], [b, to]] = y >= 0.3 ? depth.slice(-2) : [depth[i - 1], depth[i]];
      return mix3(from, to, clamp((y - a) / (b - a)));
    };
    const block = (w, y0, y1) => ([x, y, z]) => Math.max(Math.abs(x) - w, Math.abs(z) - w, y0 - y, y - y1);
    return [
      thing(([x, y, z]) => (Math.max(block(0.86, -0.78, 0.5)([x, y, z]), y - bed(x, z)) - 0.01) * 0.6, tone, { ...place, gloss: 0.35, glow: 0.6 }),
      thing((p) => block(0.87, -0.8, 0.5)(p) - 0.03, fade('#0f7fe0', '#5fd0ff', -0.7, 0.5), { ...place, glass: 0.1, gloss: 0.7 }),
    ];
  },
  /** Jangkauan Mal Slawi: tas belanja dengan pin peta. */
  async slawi() {
    const turn = [-8, -24, 0];
    const handle = ([x, y, z]) => Math.hypot(Math.hypot(x, Math.max(y, 0) * 0.86) - 0.36, z) - 0.05;
    const arc = (z) => thing((p) => Math.max(handle([p[0], p[1] - 0.72, p[2] - z]), 0.56 - p[1]), [1, 1, 1], { at: [0, -0.24, 0], turn, glow: 0.3 });
    const pin = join(cut(circle2(0.33, 0, 0.12), circle2(0.13, 0, 0.12)), cut(poly([[-0.3, 0], [0.3, 0], [0, -0.52]]), circle2(0.2, 0, 0.12)));
    return [
      arc(-0.24),
      thing(puff(poly([[-0.92, -0.86], [0.92, -0.86], [0.8, 0.72], [-0.8, 0.72]]), 0.28, 0.07), fade('#f2380f', '#ff9a2e', -0.9, 0.8), { at: [0, -0.24, 0], turn, glow: 0.8, sheen: gel(0.1, 0.8, 0.42) }),
      thing(part(puff(pin, 0.012, 0.03), 0, -0.02, 0.36), [1, 1, 1], { at: [0, -0.24, 0], turn, glow: 0.3 }),
      arc(0.24),
    ];
  },
  /** Peta Rawan Banjir: rumah yang tergenang air. */
  async banjir() {
    const place = { at: [0, -0.02, 0], turn: [16, 32, 0] };
    const walls = ([x, y, z]) => Math.max(Math.abs(x) - 0.56, Math.abs(z) - 0.5, Math.abs(y + 0.25) - 0.6, y + Math.abs(x) * 0.8 - 0.78) - 0.02;
    const wall = ([x, y, z]) => (z > 0.49 && Math.abs(x) < 0.17 && y < 0.22 ? hex('#1d6fb8') : hex('#fff4dd'));
    const roof = (s) => thing(([x, y, z]) => { const [u, v] = [(x * s) * 0.78 + (0.86 - y) * 0.62, (y - 0.86) * 0.78 + x * s * 0.62]; return Math.max(Math.abs(u - 0.5) - 0.56, Math.abs(v) - 0.06, Math.abs(z) - 0.66) - 0.03; }, fade('#c81a08', '#ff5a36', 0, 0.9), { ...place, glow: 0.6 });
    const wave = (x, z) => -0.3 + 0.045 * Math.sin(x * 7 + z * 2) + 0.03 * Math.sin(z * 8 - x * 3);
    return [
      thing(walls, wall, { ...place, gloss: 0.5, glow: 0.3 }),
      roof(1),
      roof(-1),
      thing(([x, y, z]) => (Math.max(Math.hypot(x, z) - 1.12 + 0.25 * clamp(-0.45 - y), y - wave(x, z), -0.86 - y) - 0.03) * 0.7, fade('#0058c8', '#2ec4f7', -0.85, -0.3), { ...place, glass: 0.5, gloss: 0.55 }),
    ];
  },
  /** LAero PDF: lembar PDF di atas tombol gel biru. */
  async laero() {
    const grey = '#8ea6bd';
    const lines = [[150, 232], [184, 206], [218, 232], [252, 170], [286, 232], [320, 140]];
    const doc = await skin(
      page(`<rect x="34" y="34" width="150" height="86" rx="8" fill="#e2231a"/><text x="109" y="98" font-family="Arial" font-weight="700" font-size="58" text-anchor="middle" fill="#fff">PDF</text>${text(lines.map(([y, width]) => [y, width, grey, 14]))}`),
      W,
      H,
    );
    const s = 0.72;
    const small = (f) => ([x, y, z]) => f([x / s, y / s, z / s]);
    return [
      thing(puff(circle2(1.12), 0.08, 0.22), BLUE, { at: [0, 0, -0.2], turn: [-6, -12, 0], glow: 0.85, sheen: ([x, y]) => smooth(-0.02, 0.02, y - 0.02 + 0.12 * x * x) * mix(0.25, 0.62, clamp(y)) }),
      thing((p) => small(sheetShape)(p) * s, small(doc), { at: [0.02, -0.02, 0.42], turn: [-6, -12, 0], gloss: 0.7, glow: 0.1, bend: 0.05 }),
    ];
  },
};

// Alat di aplikasi Lukis, semuanya miring ke kanan atas seperti pensil yang dipegang. Tampil kecil, jadi bentuknya gemuk.
/** Titik di sumbu alatnya: `t` dari ujung bawah (-1) ke atas (1). */
const onAxis = (t, x = 0, y = 0) => [Math.cos((48 * Math.PI) / 180) * t + x, Math.sin((48 * Math.PI) / 180) * t + y, 0];
const rod = (from, to, r1, r2, colour, more = {}) => thing((p) => cone((to - from) / 2 - 0.03, r1 - 0.03, r2 - 0.03)(p) - 0.03, colour, { at: onAxis((from + to) / 2), turn: [0, 0, 48], ...more });
const stripe = ([, y]) => smooth(0.02, 0.08, y) * smooth(0.26, 0.2, y) * 0.55;
const tools = {
  /** Tube gel yang baru dipencet. */
  gel: () => [
    thing(([x, y, z]) => { const half = mix(0.4, 0.07, clamp((x + 0.62) / 1.35)); return (Math.max(Math.hypot(y, z / Math.max(0.2, half / 0.4)) - 0.4, Math.abs(x - 0.05) - 0.72) - 0.04) * 0.6; }, ([x]) => (x > 0.56 ? hex('#cfe9fa') : hex('#19a0ee')), { at: onAxis(0.4), turn: [0, 0, 48], glow: 0.8, sheen: stripe }),
    rod(-0.62, -0.32, 0.15, 0.27, [1, 1, 1], { glow: 0.2 }),
    thing(egg(0.62, 0.24, 0.42), hex('#ff4d8d'), { at: [-0.52, -0.88, 0.1], glow: 0.9 }),
    thing(ball(0.2), hex('#ff4d8d'), { at: [-0.56, -0.7, 0.12], glow: 0.9 }),
  ],
  brush: () => [
    rod(-0.02, 1.4, 0.13, 0.07, hex('#e8480c'), { glow: 0.6, sheen: stripe }),
    rod(-0.5, 0, 0.27, 0.16, STEEL, { metal: 0.85, glow: 0.1 }),
    thing(([x, y, z]) => { const s = clamp((x + 0.52) / 1); return (Math.max(Math.hypot(y, z) - 0.3 * Math.sin(Math.PI * (0.1 + 0.62 * s)) - 0.02, Math.abs(x) - 0.5) - 0.02) * 0.6; }, ([x]) => (x < 0.12 ? hex('#1c8fe6') : hex('#8a5a2c')), { at: onAxis(-0.92), turn: [0, 0, 48], glow: 0.6 }),
  ],
  marker: () => [
    rod(-0.35, 1.25, 0.34, 0.34, hex('#a6e01a'), { glow: 0.9, sheen: stripe }),
    rod(0.5, 1.3, 0.37, 0.37, hex('#5fae06'), { glow: 0.7, sheen: stripe }),
    rod(-0.78, -0.33, 0.17, 0.31, hex('#24323d'), { glow: 0.2 }),
    thing((p) => Math.max(cone(0.2, 0.13, 0.13)(p), -p[0] - p[1] * 0.8 - 0.13) - 0.01, hex('#d3ff3a'), { at: onAxis(-0.92), turn: [0, 0, 48], glow: 1 }),
  ],
  spray: () => {
    const turn = [-6, -20, -8];
    const tin = (r, h) => ([x, y, z]) => { const a = Math.hypot(x, z) - r + 0.06; const b = Math.abs(y) - h + 0.06; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - 0.06; };
    const shine = ([x]) => smooth(-0.42, -0.36, x) * smooth(-0.14, -0.2, x) * 0.6;
    return [
      thing(tin(0.52, 0.78), ([, y]) => (Math.abs(y + 0.05) < 0.3 ? [1, 1, 1] : hex('#ee2c86')), { at: [0.24, -0.42, 0], turn, glow: 0.6, sheen: shine }),
      thing(tin(0.36, 0.12), STEEL, { at: [0.36, 0.48, 0], turn, metal: 0.8, glow: 0.1 }),
      thing(tin(0.2, 0.18), [1, 1, 1], { at: [0.4, 0.76, 0], turn, glow: 0.2 }),
      ...[[-0.42, 0.9, 0.13], [-0.72, 1.12, 0.1], [-0.78, 0.76, 0.12], [-1.1, 0.98, 0.09], [-1.08, 0.58, 0.08]].map(([x, y, r]) => thing(ball(r), hex('#ff5fa8'), { at: [x, y, 0], glow: 1 })),
    ];
  },
  /** Busur pelangi dari tiga tabung gel. */
  rainbow: () => [['#ff3d3d', 1.02], ['#ffb400', 0.76], ['#35c21a', 0.5], ['#1c8fe6', 0.24]].map(([colour, r]) =>
    thing(([x, y, z]) => { const above = y > 0 ? Math.hypot(Math.hypot(x, y) - r, z) : Math.hypot(Math.abs(x) - r, Math.max(0, -y - 0.42), z); return above - 0.135; }, hex(colour), { at: [0, -0.3, 0], turn: [-8, -16, 0], glow: 0.8 })),
  shape: () => [
    thing(puff((x, y) => Math.abs(box2(0.62, 0.62, 0.12)(x, y)) - 0.1, 0.06, 0.08), hex('#1c8fe6'), { at: [-0.34, -0.34, -0.1], turn: [-6, -18, 0], glow: 0.8 }),
    thing(puff((x, y) => Math.abs(circle2(0.6)(x, y)) - 0.1, 0.06, 0.08), hex('#ff8c00'), { at: [0.42, 0.36, 0.3], turn: [-6, -18, 0], glow: 0.8 }),
  ],
  /** Cap karet bergagang, dengan bintang yang baru dicetaknya. */
  stamp: () => {
    const profile = (y) => (y > 0.42 ? Math.sqrt(Math.max(0, 0.36 ** 2 - (y - 0.62) ** 2)) + 0.02 : mix(0.44, 0.17, smooth(-0.35, 0.12, y)));
    const star = poly(Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 + Math.PI / 2; const r = i % 2 ? 0.25 : 0.54; return [r * Math.cos(a), r * Math.sin(a)]; }));
    return [
      thing(([x, y, z]) => (Math.max(Math.hypot(x, z) - profile(y), Math.abs(y - 0.3) - 0.72) - 0.02) * 0.6, hex('#b5651d'), { at: [0.34, 0.24, 0], turn: [0, 0, -14], glow: 0.35, sheen: ([x]) => smooth(-0.2, -0.16, x) * smooth(-0.02, -0.08, x) * 0.5 }),
      thing(([x, y, z]) => puff(circle2(0.56), 0.08, 0.05)([x, z, y]), hex('#2a3a46'), { at: [0.22, -0.26, 0], turn: [0, 0, -14], glow: 0.2 }),
      thing(([x, y, z]) => puff(star, 0.03, 0.06)([x, z, y]), hex('#ffc21a'), { at: [-0.5, -1.02, 0.3], turn: [22, 14, 0], glow: 0.9 }),
    ];
  },
  fill: () => {
    const turn = [10, 0, 38];
    const pail = ([x, y, z]) => { const r = Math.hypot(x, z); const w = mix(0.5, 0.66, clamp((y + 0.6) / 1.2)); return Math.max(Math.max(r - w, Math.abs(y) - 0.6), -Math.max(r - w + 0.07, -(y + 0.5))) * 0.8 - 0.02; };
    const handle = ([x, y, z]) => Math.hypot(Math.hypot(x, y - 0.5) - 0.72, z) - 0.04;
    return [
      thing(pail, ([, y]) => (Math.abs(y - 0.02) < 0.2 ? hex('#ffffff') : hex('#b9cddc')), { at: [0.26, 0.06, 0], turn, metal: 0.35, glow: 0.2 }),
      thing(handle, STEEL, { at: [0.26, 0.06, 0], turn: [48, 0, 38], metal: 0.8, glow: 0.1 }),
      thing(([x, y, z]) => (Math.hypot(x, z) - 0.6) * 0.8 > Math.abs(y) ? (Math.hypot(x, z) - 0.6) * 0.8 : Math.abs(y) - 0.05, hex('#14a5f0'), { at: [-0.02, 0.42, 0], turn, glow: 0.9 }),
      thing(([x, y, z]) => (Math.hypot(x / mix(0.24, 0.13, clamp((y + 0.6) / 1.2)), y / 0.7, z / 0.2) - 1) * 0.12, hex('#14a5f0'), { at: [-0.62, -0.3, 0.12], glow: 0.9 }),
      thing(egg(0.6, 0.15, 0.4), hex('#14a5f0'), { at: [-0.56, -1.02, 0.12], glow: 0.9 }),
    ];
  },
  picker: () => [
    rod(-0.72, 0.42, 0.1, 0.16, hex('#cdeefb'), { glow: 1, sheen: stripe }),
    rod(-0.66, -0.12, 0.115, 0.15, hex('#ff4d8d'), { glow: 1 }),
    rod(0.36, 0.56, 0.33, 0.33, hex('#22303b'), { glow: 0.2 }),
    thing(egg(0.46, 0.3, 0.3), hex('#e8240f'), { at: onAxis(0.92), turn: [0, 0, 48], glow: 0.7 }),
    thing(([x, y, z]) => (Math.hypot(x / mix(0.16, 0.05, clamp((y + 0.2) / 0.5)), y / 0.24, z / 0.16) - 1) * 0.1, hex('#ff4d8d'), { at: [-0.74, -0.98, 0], glow: 1 }),
  ],
  eraser: () => {
    const turn = [-28, -18, 24];
    const body = (p) => puff(box2(0.98, 0.42, 0.16), 0.2, 0.1)(p);
    return [
      thing(body, ([x]) => (x < -0.3 ? hex('#ff8fb4') : [1, 1, 1]), { at: [0.06, 0.1, 0], turn, glow: 0.5 }),
      thing((p) => puff(box2(0.62, 0.45, 0.14), 0.22, 0.1)([p[0] - 0.36, p[1], p[2]]), ([x]) => (Math.abs(x - 0.36) < 0.2 ? hex('#ffffff') : hex('#1c7fd6')), { at: [0.06, 0.1, 0], turn, glow: 0.5, sheen: gel(0.06, 0.45, 0.5) }),
      ...[[-0.98, -0.94, 0.09], [-0.66, -1.04, 0.07], [-1.12, -0.72, 0.06]].map(([x, y, r]) => thing(ball(r), hex('#ff8fb4'), { at: [x, y, 0.2], glow: 0.6 })),
    ];
  },
};

/** Medali di Tebak Letak: cakram logam berbintang dengan pita biru putih. */
const medal = (metal, star) => () => {
  const points = poly(Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 + Math.PI / 2; const r = i % 2 ? 0.2 : 0.46; return [r * Math.cos(a), r * Math.sin(a)]; }));
  const ribbon = ([x]) => (Math.abs(x) < 0.09 ? [1, 1, 1] : hex('#1479dc'));
  const turn = [-6, -16, 0];
  return [
    ...[[-0.36, 26], [0.36, -26]].map(([x, lean], i) => thing(puff(box2(0.25, 0.66, 0.02), 0.03, 0.03), ribbon, { at: [x, 0.72, -0.2 - i * 0.1], turn: [-6, -16, lean], glow: 0.7 })),
    thing(puff((x, y) => Math.hypot(x, y) - 0.8 - 0.035 * Math.cos(Math.atan2(y, x) * 24), 0.07, 0.07), hex(metal), { at: [0, -0.36, 0.08], turn, metal: 0.55, glow: 0.5 }),
    thing(puff((x, y) => Math.abs(Math.hypot(x, y) - 0.62) - 0.05, 0.03, 0.04), hex(star), { at: [0.03, -0.35, 0.2], turn, metal: 0.4, glow: 0.7 }),
    thing(puff(points, 0.03, 0.06), hex(star), { at: [0.04, -0.35, 0.23], turn, metal: 0.25, glow: 0.8 }),
  ];
};
/** Paku payung merah mengilap yang miring, sebesar `s`, ujungnya di sekitar `at`. */
function pin(s, [x, y, z]) {
  const [c, k] = [Math.cos((62 * Math.PI) / 180), Math.sin((62 * Math.PI) / 180)];
  const part = (from, to, r1, r2, colour, more = {}) => {
    const middle = ((from + to) / 2) * s;
    const round = Math.min(0.05, r1 * 0.6, r2 * 0.6) * s;
    return thing((p) => cone(((to - from) / 2) * s - round, r1 * s - round, r2 * s - round)(p) - round, colour, {
      at: [x + c * middle, y + k * middle, z],
      turn: [0, 0, 62],
      ...more,
    });
  };
  return [
    part(-0.62, 0.05, 0.02, 0.045, STEEL, { metal: 1, glow: 0 }),
    part(0, 0.2, 0.46, 0.4, RED, { glow: 0.8 }),
    part(0.12, 0.72, 0.2, 0.26, RED, { glow: 0.8 }),
    part(0.62, 0.86, 0.38, 0.42, RED, { glow: 0.8 }),
  ];
}

const game = {
  /** Paku payung di catatan tempel. */
  paku: () => pin(1.5, [-0.45, -0.55, 0]),
  'medali-emas': medal('#ffb612', '#ffe27a'),
  'medali-perak': medal('#b9c8d6', '#f4faff'),
  'medali-perunggu': medal('#c4682a', '#f3b078'),
  /** Pesawat dilihat dari atas, terbang ke kanan. */
  pesawat: () => {
    const wing = (s) => poly([[0.26, 0.1 * s], [-0.3, 1.12 * s], [-0.54, 1.12 * s], [-0.24, 0.1 * s]]);
    const tail = (s) => poly([[-0.72, 0.06 * s], [-1.02, 0.44 * s], [-1.18, 0.44 * s], [-1.06, 0.04 * s]]);
    const blue = hex('#1a86e8');
    return [
      ...[1, -1].map((s) => thing(puff(wing(s), 0.02, 0.05), ([, y]) => (Math.abs(y) > 0.86 ? blue : hex('#dcebf6')), { at: [0, 0, 0], glow: 0.5 })),
      ...[1, -1].map((s) => thing(puff(tail(s), 0.02, 0.04), blue, { at: [0, 0, 0.02], glow: 0.6 })),
      ...[1, -1].map((s) => thing(egg(0.2, 0.09, 0.09), hex('#9fb8cb'), { at: [0.02, 0.48 * s, 0.06], glow: 0.3 })),
      thing(([x, y, z]) => { const s = clamp((x + 1.2) / 2.4); return (Math.max(Math.hypot(y, z) - 0.19 * Math.min(1, Math.sqrt(Math.sin(Math.PI * clamp(0.1 + 0.88 * s)) * 1.9)), Math.abs(x) - 1.18) - 0.02) * 0.6; }, ([x]) => (x > 0.86 && x < 1 ? hex('#17364f') : [1, 1, 1]), { at: [0, 0, 0.08], glow: 0.35 }),
    ];
  },
};

const all = { ...icons, ...works, ...game, ...Object.fromEntries(Object.entries(tools).map(([name, make]) => [`alat-${name}`, make])) };
for (const name of only.length ? only : Object.keys(all)) {
  const image = render(await all[name]());
  // Pesawatnya diputar ke segala arah dan pakunya menancap di kertas, jadi keduanya tanpa bayangan di lantai.
  if (['pesawat', 'paku'].includes(name)) for (let i = 0; i < image.length; i += 4) if (image[i + 3] < 230 && image[i] + image[i + 1] + image[i + 2] < 150) image[i + 3] = 0;
  const tool = name.startsWith('alat-');
  const folder = tool ? 'src/images/alat' : name in game ? 'src/images/game' : name in works ? 'src/images/karya' : 'src/images/icons';
  mkdirSync(folder, { recursive: true });
  const target = path.join(folder, `${name.replace('alat-', '')}.webp`);
  const info = await sharp(image, { raw: { width: SIZE, height: SIZE, channels: 4 } }).resize(tool ? 96 : SIZE).webp({ quality: 88, alphaQuality: 90, effort: 5 }).toFile(target);
  console.log(`${name}: ${(info.size / 1024).toFixed(1)} KB`);
}
