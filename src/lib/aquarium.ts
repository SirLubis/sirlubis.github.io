/**
 * Penghuninya. Urutannya sama dengan kotak di src/images/foto/ikan.webp (yang `way`-nya fish), lalu laut.webp
 * (scripts/ikan.mjs). `length`: dibanding tinggi airnya. `size`: ukuran terbesarnya di alam dalam sentimeter, dari
 * sumber di docs/kredit-foto.md. `many`: yang tinggal di sini sejak awal, sengaja sedikit supaya airnya lega. Yang 0
 * baru ada kalau ditambah pengunjung, dan yang `giant` hanya mampir sebentar.
 */
export const CREATURES = [
  { id: 'regal', latin: 'Pygoplites diacanthus', size: 25, length: 0.3, many: 1, way: 'fish' },
  { id: 'tang', latin: 'Paracanthurus hepatus', size: 31, length: 0.28, many: 1, way: 'fish' },
  { id: 'kaisar', latin: 'Pomacanthus imperator', size: 40, length: 0.4, many: 0, way: 'fish' },
  { id: 'kuning', latin: 'Zebrasoma flavescens', size: 20, length: 0.22, many: 2, way: 'fish' },
  { id: 'rakun', latin: 'Chaetodon lunula', size: 20, length: 0.24, many: 0, way: 'fish' },
  { id: 'idola', latin: 'Zanclus cornutus', size: 23, length: 0.3, many: 1, way: 'fish' },
  { id: 'badut', latin: 'Amphiprion ocellaris', size: 11, length: 0.18, many: 2, way: 'fish' },
  { id: 'harlequin', latin: 'Choerodon fasciatus', size: 30, length: 0.36, many: 0, way: 'fish' },
  { id: 'picasso', latin: 'Rhinecanthus aculeatus', size: 30, length: 0.33, many: 0, way: 'fish' },
  { id: 'buntal', latin: 'Diodon holocanthus', size: 50, length: 0.36, many: 1, way: 'fish' },
  { id: 'penyu', latin: 'Chelonia mydas', size: 120, length: 0.5, many: 0, way: 'giant' },
  { id: 'pari', latin: 'Mobula alfredi', size: 550, length: 0.7, many: 0, way: 'giant' },
  { id: 'ubur', latin: 'Chrysaora hysoscella', size: 30, length: 0.32, many: 1, way: 'jelly' },
  { id: 'lumba', latin: 'Tursiops truncatus', size: 400, length: 0.56, many: 1, way: 'dolphin' },
  { id: 'antias', latin: 'Pseudanthias squamipinnis', size: 15, length: 0.08, many: 5, way: 'school' },
  { id: 'kromis', latin: 'Chromis viridis', size: 10, length: 0.066, many: 11, way: 'school' },
  { id: 'kuda', latin: 'Hippocampus kuda', size: 30, length: 0.26, many: 1, way: 'horse' },
  { id: 'bintang', latin: 'Fromia nodosa', size: 10, length: 0.17, many: 1, way: 'star' },
] as const;

/** Jenis yang bisa ditambah, dan paling banyak berapa ekor. */
export const KINDS = CREATURES.filter(({ way }) => way === 'fish').length;
export const MOST_EACH = 4;
export const MOST_FOOD = 28;
/** Tinggi udara di atas airnya, di pemandangan yang memperlihatkan langitnya. */
export const AIR = 0.27;
/**
 * Pemandangannya. `photo`: perbandingan sisi fotonya, lalu bagian mana (0 sampai 1, mendatar dan tegak) yang tetap
 * terlihat kalau jendelanya memotongnya. `horizon`: mulai setinggi mana cahaya matahari menari di dasarnya.
 */
export const SCENES = [
  { id: 'taman', air: -0.03, photo: [2, 0.53, 0.88], horizon: 0.36, vents: [0.33, 0.58, 0.87] },
  { id: 'laut', air: AIR, photo: [4 / 3, 0.56, 0], horizon: 0.185, vents: [0.17, 0.44, 0.73] },
  { id: 'karam', air: -0.03, photo: [16 / 9, 0.77, 1], horizon: 0.84, vents: [0.2, 0.52, 0.66] },
] as const;
/** Yang mampir: berapa lama ia tinggal, dan berapa lama sampai yang berikutnya. Dalam detik. */
const STAY_S = 24;
const GUESTS = CREATURES.flatMap(({ way }, kind) => (way === 'giant' ? [kind] : []));
/** Yang mengembung kalau terancam. */
const PUFFER = CREATURES.findIndex(({ id }) => id === 'buntal');

export interface Swimmer {
  readonly kind: number;
  x: number;
  y: number;
  /** 0 di tengah depan, 1 paling jauh. Di bawah 0 dekat sekali dengan kacanya. */
  depth: number;
  /** -1 menghadap kiri, 1 kanan. Di antaranya sedang berbalik. */
  facing: number;
  /** Miringnya dalam radian, positif menukik. */
  pitch: number;
  /** Ayunan ekornya. */
  phase: number;
  bend: number;
  length: number;
  meals: number;
  /** 0 kempis, 1 bulat. Hanya buntal. */
  puff: number;
}

export interface Pellet {
  x: number;
  y: number;
  age: number;
}

/** Sesuatu yang menembus permukaan air. */
export interface Splash {
  x: number;
  /** 0 sampai 1. */
  strength: number;
}

export interface Tank {
  /** Lebar airnya. Tingginya selalu 1, dan y dihitung dari permukaan. */
  readonly width: number;
  readonly fish: readonly Swimmer[];
  readonly food: readonly Pellet[];
  /** Permukaan airnya terlihat, jadi lumba-lumbanya bisa melompat keluar. */
  open: boolean;
  /** Ikan paling depan di titik itu. */
  at(x: number, y: number): Swimmer | null;
  /** Panjangnya di layar. Yang jauh terlihat lebih kecil. */
  seen(fish: Swimmer): number;
  feed(x: number, y: number): void;
  /** Menabur sebutir. */
  pour(x: number, y: number): void;
  /** Mengetuk kacanya: yang dekat kabur, sebagian yang jauh datang melihat. */
  knock(x: number, y: number): void;
  /** `true` kalau ia memang bisa mengembung. */
  puff(fish: Swimmer): boolean;
  /** Kursor atau jari. Yang diam membuat penasaran, yang mendadak membuat kabur. */
  point(x: number, y: number): void;
  leave(): void;
  call(kind: number): Swimmer;
  /** Menjatuhkan seekor lagi dari atas. Yang sudah banyak, atau yang hanya ada satu, dipanggil saja. */
  add(kind: number): Swimmer;
  /** Percikan sejak terakhir ditanyakan. */
  splashes(): Splash[];
  /** Isinya berbeda dari semula. */
  readonly changed: boolean;
  pack(): string;
  reset(): void;
  resize(width: number): void;
  step(seconds: number): void;
}

/** Yang diingat ikannya sendiri. */
interface Mind {
  vx: number;
  vy: number;
  home: number;
  goal: { x: number; y: number; depth: number };
  bored: number;
  called: number;
  scared: number;
  curious: boolean;
  leader: Swimmer | null;
  /** Sedang jatuh dari atas. */
  falling: boolean;
  /** Lumba-lumba: detik sejak ia mulai melintas, negatif selama ia masih jauh. */
  trip: number;
  /** Simpangannya dari tengah kawanan. */
  offset: { x: number; y: number };
  /** Yang ingin dilihatnya: mulai `wait` detik lagi, selama `left` detik. */
  peek: { x: number; y: number; wait: number; left: number } | null;
  /** Detik sampai ia mengempis lagi. */
  round: number;
  /** Tamu: sisa detiknya di sini. Setelah habis ia berenang keluar. */
  stay: number | null;
}

const TOP = 0.09;
const BOTTOM = 0.86;
const GRAVITY = 2.4;
/** Lompatan lumba-lumba: kecepatannya, jarak antarlompatan, tengahnya, dan tingginya. */
const LEAP = { speed: 0.82, every: 1.25, middle: 0.2, high: 0.37 };
/** Tanpa langit ia hanya berayun di dalam airnya. */
const GLIDE = { ...LEAP, middle: 0.36, high: 0.15 };
const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
/** Bagian jarak yang ditempuh dalam `seconds`, sama hasilnya di layar 60 maupun 144 Hz. */
const ease = (rate: number, seconds: number) => 1 - Math.exp(-rate * seconds);

export function createTank(wide: number, random: () => number = Math.random, packed: string | null = null): Tank {
  let width = wide;
  let fish: Swimmer[] = [];
  let splashes: Splash[] = [];
  /** Tujuan tiap kawanan, menurut jenisnya. */
  const anchors = new Map<number, { x: number; y: number; vx: number; vy: number; depth: number; time: number }>();
  const minds = new Map<Swimmer, Mind>();
  let food: Pellet[] = [];
  let open = true;
  /** Ketukan di kacanya, untuk kawanannya. */
  let shock: { x: number; y: number; left: number } | null = null;
  /** Detik sampai tamu berikutnya datang. */
  let nextGuest = 0;
  let finger: { x: number; y: number; moved: number; rest: number } | null = null;

  const between = (a: number, b: number) => a + (b - a) * random();
  /** Di air yang sempit, seperti layar HP, ikannya lebih kecil. */
  const scale = () => 0.84 * clamp(0.16 + 0.5 * width, 0.46, 1);
  const grown = (kind: number, meals: number) => CREATURES[kind]!.length * scale() * (1 + 0.3 * (1 - Math.exp(-meals / 14)));
  const seen = (one: Swimmer) => one.length * (1 - 0.5 * one.depth);
  const way = (one: Swimmer) => CREATURES[one.kind]!.way;
  const margin = (one: Swimmer) => Math.min(width * 0.3, seen(one) * 0.5);

  function wander(one: Swimmer, mind: Mind): void {
    const { leader } = mind;
    const side = margin(one);
    const large = one.length > 0.42;
    if (leader) mind.goal = { x: leader.x + between(-0.2, 0.2), y: leader.y + between(-0.14, 0.14), depth: leader.depth + between(-0.1, 0.1) };
    else {
      // Dari beberapa tempat dipilih yang paling jauh dari tujuan yang lain, supaya tidak menumpuk di tengah.
      let most = -1;
      for (let i = 0; i < 4; i++) {
        const goal = { x: between(side, width - side), y: between(TOP + 0.05, large ? 0.6 : BOTTOM - 0.08), depth: random() < 0.2 ? between(-0.5, -0.1) : between(0, large ? 0.6 : 0.85) };
        let room = 9;
        for (const [other, { goal: theirs }] of minds) if (other !== one && way(other) !== 'school') room = Math.min(room, Math.hypot(goal.x - theirs.x, (goal.y - theirs.y) * 1.4));
        if (room > most) [mind.goal, most] = [goal, room];
      }
    }
    mind.bored = leader ? between(1.5, 4) : between(9, 20);
  }

  const splash = (x: number, strength: number) => splashes.push({ x, strength: Math.min(1, strength) });

  function join(kind: number, leader: Swimmer | null, falling = false): Swimmer {
    const one: Swimmer = {
      kind,
      x: leader ? clamp(leader.x + between(-0.15, 0.15), 0.05, width - 0.05) : between(0.12, 0.88) * width,
      y: falling ? -AIR - 0.12 : between(0.2, 0.7),
      depth: falling ? 0.1 : leader ? leader.depth : between(0, 0.8),
      facing: random() < 0.5 ? -1 : 1,
      pitch: falling ? 0.5 : 0,
      phase: between(0, 6),
      bend: 0.3,
      length: grown(kind, 0),
      meals: 0,
      puff: 0,
    };
    const { way: kindOfWay } = CREATURES[kind]!;
    const mind: Mind = {
      vx: 0,
      vy: 0,
      home: kindOfWay === 'giant' ? 0.09 : between(0.065, 0.12),
      goal: one,
      bored: 0,
      called: 0,
      scared: 0,
      curious: kindOfWay === 'fish' && random() < 0.4,
      leader: kindOfWay === 'fish' ? leader : null,
      falling,
      trip: -between(5, 9),
      offset: { x: between(-1, 1), y: between(-1, 1) },
      peek: null,
      round: 0,
      stay: null,
    };
    if (kindOfWay === 'jelly') [one.facing, one.y, one.depth] = [1, between(0.18, 0.5), between(0.15, 0.7)];
    if (kindOfWay === 'dolphin') [one.x, one.y, one.depth] = [-1, 0.5, 0.2];
    if (kindOfWay === 'horse') [one.y, one.depth] = [between(0.4, 0.65), 0.1];
    if (kindOfWay === 'star') [one.facing, one.x, one.y, one.depth, one.pitch] = [1, between(0.7, 0.9) * width, between(0.42, 0.62), -0.1, between(-0.6, 0.6)];
    fish.push(one);
    minds.set(one, mind);
    wander(one, mind);
    return one;
  }

  /** Yang besar datang dari luar kacanya, tinggal sebentar, lalu pergi lagi. */
  function visit(kind: number): Swimmer {
    const one = join(kind, null);
    one.facing = random() < 0.5 ? -1 : 1;
    [one.x, one.y, one.depth] = [one.facing > 0 ? -seen(one) * 0.6 : width + seen(one) * 0.6, between(0.3, 0.5), 0.25];
    minds.get(one)!.stay = STAY_S;
    return one;
  }

  function fill(counts: readonly number[]): void {
    nextGuest = between(16, 26);
    fish = [];
    minds.clear();
    CREATURES.forEach(({ way: kindOfWay }, kind) => {
      if (kindOfWay === 'school') anchors.set(kind, { x: between(0.2, 0.8) * width, y: between(0.25, 0.5), vx: 0, vy: 0, depth: kind % 2 ? 0.45 : 0.7, time: between(0, 60) });
      let leader: Swimmer | null = null;
      for (let i = 0; i < counts[kind]!; i++) {
        const one = join(kind, leader);
        leader ??= one;
      }
    });
    for (const [one, mind] of minds) {
      const anchor = anchors.get(one.kind);
      if (anchor) [one.x, one.y, one.depth] = [anchor.x + mind.offset.x * 0.12, anchor.y + mind.offset.y * 0.08, clamp(anchor.depth + mind.offset.y * 0.08, 0, 1)];
    }
  }
  const usual: number[] = CREATURES.map(({ many }) => many);
  const counts = () => CREATURES.map((_, kind) => fish.reduce((sum, one) => sum + (one.kind === kind ? 1 : 0), 0));
  // Diawali huruf: simpanan dari akuarium yang dulu masih ramai tidak dipakai lagi.
  const saved = new RegExp(`^b[0-9]{${KINDS}}$`).test(packed ?? '') ? [...packed!.slice(1)].map((digit) => Math.min(MOST_EACH, Number(digit))) : [];
  fill(usual.map((many, kind) => saved[kind] ?? many));

  function nearestFood(one: Swimmer): Pellet | null {
    let best: Pellet | null = null;
    let least = Infinity;
    for (const pellet of food) {
      if (pellet.y < 0.02) continue;
      const away = Math.hypot(pellet.x - one.x, pellet.y - one.y);
      if (away < least) [best, least] = [pellet, away];
    }
    return best;
  }

  function fall(one: Swimmer, mind: Mind, seconds: number): void {
    const above = one.y < 0;
    if (above) mind.vy += GRAVITY * seconds;
    else mind.vy *= Math.exp(-3.4 * seconds);
    one.y += mind.vy * seconds;
    one.phase += seconds * 16;
    one.bend = 0.6;
    if (above && one.y >= 0) splash(one.x, 0.35 + one.length * 1.6);
    if (!above && mind.vy < 0.25) {
      mind.falling = false;
      wander(one, mind);
    }
  }

  /** Datang dari satu sisi, melompat, lalu pergi di sisi lain. */
  function leap(one: Swimmer, mind: Mind, seconds: number): void {
    const before = mind.trip;
    mind.trip += seconds;
    if (mind.trip < 0) return;
    if (before < 0) one.facing = random() < 0.5 ? -1 : 1;
    const out = seen(one) * 0.75;
    const along = mind.trip * LEAP.speed - out;
    if (along > width + out) {
      mind.trip = -between(55, 90);
      one.x = -1;
      return;
    }
    const { middle, high } = open ? LEAP : GLIDE;
    const turn = (2 * Math.PI) / LEAP.every;
    // Yang sempit satu lompatan tepat di tengah, yang lebar dua.
    const angle = (along - width / 2 - (width > 1.75 ? LEAP.every / 2 : 0)) * turn;
    const y = middle - high * Math.cos(angle);
    if (Math.sign(y) !== Math.sign(one.y) && along > 0 && along < width) splash(one.facing > 0 ? along : width - along, y > 0 ? 1 : 0.6);
    one.x = one.facing > 0 ? along : width - along;
    one.y = y;
    one.pitch = clamp(Math.atan(high * turn * Math.sin(angle)), -0.95, 0.95);
    one.phase += seconds * (y < 0 ? 5 : 11);
    one.bend = y < 0 ? 0.45 : 0.75;
  }

  /** Kuda laut: tegak, hampir diam di tempat, dan ikut terayun arusnya. */
  function hover(one: Swimmer, mind: Mind, seconds: number): void {
    one.phase += seconds * 2.2;
    mind.called -= seconds;
    mind.bored -= seconds;
    if (mind.bored < 0) {
      mind.goal = { x: between(0.12, 0.88) * width, y: between(0.38, 0.7), depth: between(-0.2, 0.4) };
      mind.bored = between(10, 20);
    }
    const { x, y, depth } = mind.called > 0 ? { x: width / 2, y: 0.45, depth: -0.2 } : mind.goal;
    const pace = mind.called > 0 ? 0.4 : 0.035;
    const grip = ease(1.4, seconds);
    mind.vx += (clamp((x - one.x) * 0.7, -pace, pace) - mind.vx) * grip;
    mind.vy += (clamp((y - one.y) * 0.7, -pace, pace) + 0.018 * Math.sin(one.phase * 0.6) - mind.vy) * grip;
    one.x = clamp(one.x + mind.vx * seconds, 0.03, Math.max(width - 0.03, one.x - 0.5 * seconds));
    one.y = clamp(one.y + mind.vy * seconds, 0.2, 0.78);
    one.depth += (depth - one.depth) * ease(mind.called > 0 ? 2 : 0.3, seconds);
    const heading = Math.abs(mind.vx) > 0.008 ? Math.sign(mind.vx) : Math.sign(one.facing) || 1;
    one.facing = clamp(one.facing + clamp(heading - one.facing, -2.4 * seconds, 2.4 * seconds), -1, 1);
    one.pitch += (clamp(Math.abs(mind.vx) * 0.7, 0, 0.22) + 0.03 * Math.sin(one.phase * 0.5) - one.pitch) * ease(2, seconds);
    one.bend = 0.4;
    one.length += (grown(one.kind, 0) - one.length) * ease(2, seconds);
  }

  /** Bintang laut: menempel di kaca, merayap pelan sambil berputar sedikit. */
  function crawl(one: Swimmer, mind: Mind, seconds: number): void {
    one.phase += seconds * 1.1;
    mind.bored -= seconds;
    mind.called -= seconds;
    if (mind.bored < 0 || Math.hypot(mind.goal.x - one.x, mind.goal.y - one.y) < 0.02) {
      mind.goal = { x: between(0.08, 0.92) * width, y: between(0.3, 0.72), depth: -0.1 };
      mind.bored = between(18, 40);
    }
    const pace = mind.called > 0 ? 0.03 : 0.008;
    const [dx, dy] = [mind.goal.x - one.x, mind.goal.y - one.y];
    const far = Math.hypot(dx, dy) || 1;
    // Majunya tersendat-sendat, seperti kaki tabungnya bergantian melekat.
    const beat = 0.6 + 0.4 * Math.sin(one.phase * 2);
    one.x = clamp(one.x + (dx / far) * pace * beat * seconds, 0.03, Math.max(width - 0.05, one.x - 0.4 * seconds));
    one.y += (dy / far) * pace * beat * seconds;
    one.pitch += 0.02 * beat * seconds * Math.sign(dx);
    one.depth = -0.1;
    one.bend = 0.5;
    one.length += (grown(one.kind, 0) - one.length) * ease(2, seconds);
  }

  /** Naik tiap kali payungnya menguncup, lalu turun pelan. Kursor yang lewat mendorong airnya. */
  function drift(one: Swimmer, mind: Mind, seconds: number): void {
    one.phase += seconds * 1.9;
    mind.called -= seconds;
    mind.bored -= seconds;
    if (mind.bored < 0) {
      mind.goal = { x: between(0.1, 0.9) * width, y: between(0.16, 0.5), depth: between(0.1, 0.75) };
      mind.bored = between(9, 18);
    }
    const { x, y, depth } = mind.called > 0 ? { x: width / 2, y: 0.38, depth: 0 } : mind.goal;
    const pace = mind.called > 0 ? 0.5 : 0.05;
    const pulse = Math.max(0, Math.sin(one.phase)) ** 2;
    let wishX = clamp((x - one.x) * 0.8, -pace, pace);
    let wishY = clamp((y - one.y) * 0.8, -pace, pace) + 0.02 - pulse * 0.075;
    if (finger) {
      const [ax, ay] = [one.x - finger.x, one.y - finger.y];
      const away = Math.hypot(ax, ay) || 0.001;
      const much = Math.max(0, 1 - away / 0.28) * Math.min(1, finger.moved) * 0.5;
      wishX += (ax / away) * much;
      wishY += (ay / away) * much;
    }
    const grip = ease(1.6, seconds);
    mind.vx += (wishX - mind.vx) * grip;
    mind.vy += (wishY - mind.vy) * grip;
    one.x = clamp(one.x + mind.vx * seconds, 0.02, Math.max(width - 0.02, one.x - 0.5 * seconds));
    one.y = clamp(one.y + mind.vy * seconds, 0.13, 0.66);
    one.depth = clamp(one.depth + (depth - one.depth) * ease(mind.called > 0 ? 2 : 0.3, seconds), 0, 1);
    one.pitch += (clamp(mind.vx * 2.2, -0.45, 0.45) - one.pitch) * ease(1.5, seconds);
    one.bend = 0.5 + 0.5 * pulse;
    one.length += (grown(one.kind, 0) - one.length) * ease(2, seconds);
  }

  function lead(anchor: { x: number; y: number; vx: number; vy: number; depth: number; time: number }, seconds: number, kind: number): void {
    anchor.time += seconds;
    const t = anchor.time * 0.11 + kind * 2.4;
    const x = width * (0.5 + 0.36 * Math.sin(t) + 0.08 * Math.sin(t * 2.7));
    const y = 0.36 + 0.17 * Math.sin(t * 1.63 + 1);
    [anchor.vx, anchor.vy] = [(x - anchor.x) * 0.5, (y - anchor.y) * 0.5];
    anchor.x += anchor.vx * seconds;
    anchor.y += anchor.vy * seconds;
  }

  /** Kawanan: masing-masing menjaga jarak, ikut arah tetangganya, dan membuka jalan untuk yang besar dan untuk kursor. */
  function shoal(one: Swimmer, mind: Mind, seconds: number): void {
    const anchor = anchors.get(one.kind)!;
    const size = scale();
    const roam = 0.13 * size + 0.03;
    let wishX = (anchor.x + mind.offset.x * roam - one.x) * 1.5 + anchor.vx;
    let wishY = (anchor.y + mind.offset.y * roam * 0.6 - one.y) * 1.5 + anchor.vy;
    let fright = 0;
    const flee = (x: number, y: number, reach: number, force: number) => {
      const [ax, ay] = [one.x - x, one.y - y];
      const away = Math.hypot(ax, ay) || 0.001;
      if (away >= reach) return;
      const much = (1 - away / reach) * force;
      wishX += (ax / away) * much;
      wishY += (ay / away) * much;
      fright = Math.max(fright, much);
    };
    for (const other of fish) {
      if (other === one) continue;
      if (other.kind === one.kind) {
        const [ax, ay] = [one.x - other.x, one.y - other.y];
        const away = Math.abs(ax) + Math.abs(ay);
        if (away < one.length * 0.8) {
          wishX += ax * 2.4;
          wishY += ay * 2.4;
        }
      } else if (other.length > 0.3 && Math.abs(other.depth - one.depth) < 0.4 && way(other) !== 'jelly') flee(other.x, other.y, seen(other) * 0.6, 0.6);
    }
    if (finger) flee(finger.x, finger.y, 0.24 * size + 0.04, 1.3);
    if (shock) flee(shock.x, shock.y, 0.55, 2.2);
    const far = Math.hypot(wishX, wishY) || 1;
    const pace = Math.min(far, fright > 0.1 ? 0.75 : 0.16);
    const grip = ease(fright > 0.1 ? 9 : 2.6, seconds);
    mind.vx += ((wishX / far) * pace - mind.vx) * grip;
    mind.vy += ((wishY / far) * pace - mind.vy) * grip;
    one.x = clamp(one.x + mind.vx * seconds, 0.01, Math.max(width - 0.01, one.x - 0.5 * seconds));
    one.y = clamp(one.y + mind.vy * seconds, 0.05, BOTTOM);
    const swift = Math.hypot(mind.vx, mind.vy);
    const heading = Math.abs(mind.vx) > 0.014 ? Math.sign(mind.vx) : Math.sign(one.facing) || 1;
    one.facing = clamp(one.facing + clamp(heading - one.facing, -7 * seconds, 7 * seconds), -1, 1);
    one.pitch += (clamp(Math.atan2(mind.vy, Math.abs(mind.vx) + 0.06), -0.6, 0.6) - one.pitch) * ease(6, seconds);
    one.phase += seconds * (5 + swift * 70);
    one.bend += (clamp(0.35 + swift * 2, 0, 0.95) - one.bend) * ease(6, seconds);
    one.length += (grown(one.kind, 0) - one.length) * ease(2, seconds);
  }

  function live(one: Swimmer, mind: Mind, seconds: number): void {
    if (mind.falling) fall(one, mind, seconds);
    else if (way(one) === 'dolphin') leap(one, mind, seconds);
    else if (way(one) === 'jelly') drift(one, mind, seconds);
    else if (way(one) === 'school') shoal(one, mind, seconds);
    else if (way(one) === 'horse') hover(one, mind, seconds);
    else if (way(one) === 'star') crawl(one, mind, seconds);
    else move(one, mind, seconds);
  }

  /** Kabur dari titik itu. */
  function startle(one: Swimmer, mind: Mind, x: number, y: number, kick: number): void {
    const [ax, ay] = [one.x - x, one.y - y];
    const away = Math.hypot(ax, ay) || 0.001;
    mind.scared = 0.7;
    mind.peek = null;
    mind.vx = (Math.abs(ax) > 0.004 ? ax / away : one.facing) * kick;
    mind.vy = (ay / away) * kick * 0.6;
    // Larinya diteruskan ke arah yang sama.
    mind.goal = { x: one.x + Math.sign(mind.vx) * 0.5, y: one.y + mind.vy * 0.4, depth: 0.7 };
    mind.bored = 3;
  }

  function inflate(one: Swimmer): boolean {
    if (one.kind !== PUFFER) return false;
    minds.get(one)!.round = 5;
    return true;
  }

  function move(one: Swimmer, mind: Mind, seconds: number): void {
    const long = seen(one);
    const pellet = mind.called > 0 ? null : nearestFood(one);
    let { x, y, depth } = mind.goal;
    let speed = mind.home;
    let look = 0;

    if (mind.stay !== null && (mind.stay -= seconds) < 0) {
      mind.called = 0;
      const out = one.facing < 0 ? -1 : 1;
      mind.goal = { x: width / 2 + out * (width / 2 + long * 1.4), y: 0.4, depth: 0.4 };
      mind.bored = 9;
      speed = 0.15;
    }

    const { peek } = mind;
    if (peek && (peek.wait -= seconds) < 0 && (peek.left -= seconds) < 0) mind.peek = null;
    mind.round -= seconds;
    one.puff = one.kind === PUFFER ? clamp(one.puff + (mind.round > 0 ? 3.2 : -0.6) * seconds, 0, 1) : 0;

    if (mind.called > 0) {
      mind.called -= seconds;
      [x, y, depth, speed] = [width / 2, 0.45, -0.2, 0.5];
    } else if (pellet) {
      // Yang dituju mulutnya, bukan badannya.
      look = Math.sign(pellet.x - one.x) || 1;
      [x, y, depth, speed] = [pellet.x - look * long * 0.46, pellet.y, 0.12, 0.42 + mind.home * 2];
    } else if (peek && peek.wait < 0) {
      look = Math.sign(peek.x - one.x) || 1;
      [x, y, depth, speed] = [peek.x - look * long * 0.55, peek.y, -0.3, 0.34];
    } else if (finger && mind.curious && finger.rest > 0.5 && Math.hypot(finger.x - one.x, finger.y - one.y) < 0.8) {
      look = Math.sign(finger.x - one.x) || 1;
      [x, y, depth, speed] = [finger.x - look * long * 0.62, finger.y + 0.05 * Math.sin(one.phase * 0.2), 0.1, 0.2];
    } else {
      mind.bored -= seconds;
      if (mind.bored < 0 || Math.hypot(x - one.x, y - one.y) < 0.05) wander(one, mind);
    }

    const [dx, dy] = [x - one.x, y - one.y];
    const far = Math.hypot(dx, dy) || 1;
    // Yang sedang bulat hampir tidak bisa berenang.
    const pace = speed * Math.min(1, far / 0.12) * (1 - 0.7 * one.puff);
    const wish = { x: (dx / far) * pace, y: (dy / far) * pace };

    // Tidak saling menembus kalau sama-sama di depan atau di belakang.
    for (const other of fish) {
      if (other === one || way(other) === 'school' || way(other) === 'jelly' || Math.abs(other.depth - one.depth) > 0.3) continue;
      const [ax, ay] = [one.x - other.x, (one.y - other.y) * 1.6];
      const gap = Math.hypot(ax, ay) || 0.001;
      const room = (long + seen(other)) * 0.42;
      if (gap < room) {
        wish.x += (ax / gap) * (1 - gap / room) * 0.12;
        wish.y += (ay / gap) * (1 - gap / room) * 0.12;
      }
    }

    if (finger && finger.moved > 2.2 && mind.called <= 0 && way(one) === 'fish') {
      const away = Math.hypot(one.x - finger.x, one.y - finger.y);
      if (away < 0.26) {
        startle(one, mind, finger.x, finger.y, 0.85 * (1 - away / 0.4));
        inflate(one);
      }
    }
    mind.scared -= seconds;

    const grip = ease(mind.scared > 0 ? 1.1 : pellet ? 5 : 2.4, seconds);
    mind.vx += (wish.x - mind.vx) * grip;
    mind.vy += (wish.y - mind.vy) * grip;
    one.x += mind.vx * seconds;
    one.y += mind.vy * seconds;
    one.depth = clamp(one.depth + (depth - one.depth) * ease(pellet || mind.called > 0 || peek ? 2.2 : 0.35, seconds), -0.5, 1);

    const side = margin(one);
    // Tamu memang datang dan pergi lewat tepinya.
    if (mind.stay === null && (one.x < side || one.x > width - side)) {
      const back = one.x < side ? side : width - side;
      // Setelah jendelanya mengecil ia berenang kembali, tidak meloncat.
      one.x = Math.abs(one.x - back) < 0.02 ? back : one.x + (back - one.x) * ease(3, seconds);
      if (Math.sign(mind.vx) !== Math.sign(back - one.x)) mind.vx *= 1 - ease(6, seconds);
      if (!pellet && mind.called <= 0 && Math.abs(one.x - back) < 0.001 && Math.sign(mind.goal.x - back) === (one.x > width / 2 ? 1 : -1)) wander(one, mind);
    }
    one.y = clamp(one.y, TOP, BOTTOM + 0.05);

    const swift = Math.hypot(mind.vx, mind.vy);
    const heading = look && Math.abs(dx) < 0.1 ? look : Math.abs(mind.vx) > 0.012 ? Math.sign(mind.vx) : Math.sign(one.facing) || 1;
    const turn = seconds * (mind.scared > 0 || pellet ? 9 : 4.5);
    one.facing = clamp(one.facing + clamp(heading - one.facing, -turn, turn), -1, 1);
    const dive = clamp(Math.atan2(mind.vy, Math.abs(mind.vx) + 0.07), -0.55, 0.55);
    one.pitch += (dive - one.pitch) * ease(4, seconds);
    one.phase += seconds * (way(one) === 'giant' ? 1.3 + swift * 9 : 2.6 + (swift / Math.sqrt(one.length)) * 26);
    one.bend += (clamp(0.26 + swift * 1.7, 0, 0.95) - one.bend) * ease(5, seconds);

    if (pellet) {
      const [mx, my] = [one.x + one.facing * long * 0.46 * Math.cos(one.pitch), one.y + long * 0.46 * Math.sin(one.pitch)];
      if (Math.hypot(mx - pellet.x, my - pellet.y) < Math.max(0.03, long * 0.16)) {
        food = food.filter((other) => other !== pellet);
        one.meals++;
      }
    }
    one.length += (grown(one.kind, one.meals) - one.length) * ease(2, seconds);
  }

  return {
    get width() {
      return width;
    },
    get fish() {
      return fish;
    },
    get food() {
      return food;
    },
    seen,
    at(x, y) {
      let best: Swimmer | null = null;
      for (const one of fish) {
        const long = seen(one);
        const wide = Math.max(0.2, Math.abs(one.facing));
        // Ubur-uburnya lebih tinggi daripada lebarnya.
        const [rx, ry] = { jelly: [0.32, 0.5], horse: [0.24 * wide, 0.5], star: [0.42, 0.42] }[way(one) as string] ?? [0.5 * wide, 0.3 + 0.12 * one.puff];
        if (Math.hypot((x - one.x) / (long * rx!), (y - one.y) / (long * ry!)) < 1 && (!best || one.depth < best.depth)) best = one;
      }
      return best;
    },
    feed(x, y) {
      const add = Math.min(4, MOST_FOOD - food.length);
      for (let i = 0; i < add; i++) {
        food.push({ x: clamp(x + between(-0.05, 0.05), 0.03, width - 0.03), y: y < 0 ? Math.min(-0.01, y + between(-0.03, 0.03)) : clamp(y + between(-0.03, 0.03), 0.02, BOTTOM), age: between(0, 1) });
      }
    },
    pour(x, y) {
      if (food.length < MOST_FOOD) food.push({ x: clamp(x + between(-0.02, 0.02), 0.03, width - 0.03), y: clamp(y + between(0, 0.015), 0.02, BOTTOM), age: between(0, 1) });
    },
    knock(x, y) {
      shock = { x, y, left: 0.5 };
      for (const [one, mind] of minds) {
        if ((way(one) !== 'fish' && way(one) !== 'giant') || mind.falling) continue;
        mind.called = 0;
        const away = Math.hypot(one.x - x, one.y - y);
        if (away < 0.42) {
          startle(one, mind, x, y, 1.1 * (1 - away / 0.6));
          inflate(one);
        } else if (way(one) === 'fish' && random() < 0.6) mind.peek = { x: x + between(-0.07, 0.07), y: clamp(y + between(-0.1, 0.1), TOP, BOTTOM), wait: between(0.5, 1.1), left: between(3, 5) };
      }
    },
    puff: inflate,
    get open() {
      return open;
    },
    set open(next) {
      open = next;
    },
    point(x, y) {
      if (finger) {
        finger.moved = Math.max(finger.moved, Math.hypot(x - finger.x, y - finger.y) * 60);
        if (Math.hypot(x - finger.x, y - finger.y) > 0.004) finger.rest = 0;
        [finger.x, finger.y] = [x, y];
      } else finger = { x, y, moved: 0, rest: 0 };
    },
    leave() {
      finger = null;
    },
    call(kind) {
      const one = fish.find((other) => other.kind === kind) ?? visit(kind);
      const mind = minds.get(one)!;
      if (mind.stay !== null) mind.stay = STAY_S;
      if (way(one) === 'dolphin') {
        // Yang sedang melintas dibiarkan selesai.
        if (mind.trip < 0) mind.trip = -0.001;
        return one;
      }
      for (const other of minds.values()) other.called = 0;
      mind.called = 7;
      return one;
    },
    add(kind) {
      if (kind >= KINDS || counts()[kind]! >= MOST_EACH) return this.call(kind);
      return join(kind, null, true);
    },
    splashes() {
      const all = splashes;
      splashes = [];
      return all;
    },
    get changed() {
      return counts().some((many, kind) => kind < KINDS && many !== usual[kind]);
    },
    pack: () => `b${counts().slice(0, KINDS).join('')}`,
    reset: () => fill(usual),
    resize(next) {
      if (next === width) return;
      width = next;
      for (const [one, mind] of minds) if (mind.goal.x > width) wander(one, mind);
    },
    step(seconds) {
      for (const pellet of food) {
        pellet.age += seconds;
        if (pellet.y < 0) {
          pellet.y += (0.35 + pellet.age * 0.5) * seconds;
          if (pellet.y >= 0) splash(pellet.x, 0.12);
          continue;
        }
        pellet.y = Math.min(BOTTOM, pellet.y + 0.055 * seconds);
        pellet.x += Math.sin(pellet.age * 2.3) * 0.012 * seconds;
      }
      for (const [kind, anchor] of anchors) lead(anchor, seconds, kind);
      for (const [one, mind] of minds) live(one, mind, seconds);
      const guests = fish.filter((one) => minds.get(one)!.stay !== null);
      for (const one of guests) {
        if (minds.get(one)!.stay! > 0 || Math.abs(one.x - width / 2) < width / 2 + seen(one) * 0.7) continue;
        minds.delete(one);
        fish = fish.filter((other) => other !== one);
      }
      if (guests.length > 0) nextGuest = between(45, 80);
      else if ((nextGuest -= seconds) < 0) visit(GUESTS[Math.floor(random() * GUESTS.length)]!);
      if (shock && (shock.left -= seconds) < 0) shock = null;
      if (finger) {
        finger.rest += seconds;
        finger.moved *= Math.exp(-seconds * 9);
      }
    },
  };
}
