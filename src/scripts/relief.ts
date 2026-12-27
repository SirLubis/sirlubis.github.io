import { course, crossed, forward, groundOf, RINGS, runway, steer, type Ground, type Plane, type Ring } from '../lib/plane';
import { readHeights, SIDES, type PeakId } from '../lib/relief';
import { createReliefView, LENS, type Camera, type ReliefView } from './relief-view';
import type { Sound } from './sound';
import { readItem, saveItem } from './storage';

interface Peak {
  name: string;
  high: string;
  photos: [string, string];
  half: [{ x: number; z: number }, { x: number; z: number }];
  far: number;
}

export interface Relief {
  has(id: string | undefined): id is PeakId;
  /** `fly`: langsung terbang. Hasilnya `false` kalau tidak bisa ditampilkan di perangkat ini. */
  open(id: PeakId, fly?: boolean): Promise<boolean>;
  close(): void;
  /** Pemandangannya sekarang sebesar itu, untuk latar desktop. */
  picture(width: number, height: number): Promise<Blob | null>;
  readonly opened: boolean;
}

/** Terlalu lama mencari cincinnya: penerbangannya selesai. */
const LONGEST = 110;
const TILT_MS = 2600;
const DEGREE = Math.PI / 180;
const STICK: Record<string, [right: number, up: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], a: [-1, 0], d: [1, 0], w: [0, 1], s: [0, -1] };
const clamp = (value: number, low = -1, high = 1) => Math.min(high, Math.max(low, value));

async function picture(source: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
}

async function unpack(source: string): Promise<Uint8Array> {
  const response = await fetch(source);
  if (!response.ok || !response.body) throw new Error(String(response.status));
  return new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export const reliefWorks = () => typeof DecompressionStream === 'function' && typeof WebGL2RenderingContext === 'function';

/** Pemandangan 3D di dalam `root`. `left` dipanggil saat pengunjung keluar, dengan banyaknya cincin yang dilewati. */
export function setupRelief(root: HTMLElement, sound: Sound, store: Storage | null, still: () => boolean, left: (rings: number) => void): Relief {
  const find = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-relief-${name}]`)!;
  const canvas = find<HTMLCanvasElement>('view');
  const [fly, leave, way, pop, help, card, count, clock] = [find('fly'), find('leave'), find('way'), find('pop'), find('help'), find('card'), find('count'), find('clock')];
  const peaks = JSON.parse(root.dataset.peaks!) as Record<PeakId, Peak>;
  const texts = JSON.parse(root.dataset.texts!) as Record<string, string>;
  const bonus = root.dataset.bonus !== undefined;
  const lang = document.documentElement.lang;
  const tenth = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const seconds = (value: number) => texts.time!.replace('{time}', tenth.format(value));

  let view: Promise<ReliefView | null> | null = null;
  let shown: ReliefView | null = null;
  let id: PeakId = 'bromo';
  let ask = 0;
  let ground: Ground = () => 0;
  let scale = 1;
  let mode: 'look' | 'fly' | 'done' = 'look';
  /** Berputar mengelilingi titik tengahnya. */
  let orbit = { turn: 0, tilt: 0.42, far: 1 };
  let middle = 0;
  let opened = 0;
  let touched = false;
  let camera: Camera = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  let plane: Plane | null = null;
  let rings: Ring[] = [];
  let next = 0;
  let through = 0;
  let spent = 0;
  let stick = { right: 0, up: 0 };
  const held = new Set<string>();
  let frame = 0;
  let last = 0;
  let slow = 0;
  let sharp = 1;
  let hiding = 0;

  function say(text: string, lasts = 4500): void {
    help.textContent = text;
    help.hidden = false;
    window.clearTimeout(hiding);
    hiding = window.setTimeout(() => (help.hidden = true), lasts);
  }

  function shout(text: string): void {
    pop.textContent = text;
    pop.hidden = false;
    if (!still()) pop.animate([{ scale: 0.5, opacity: 0 }, { scale: 1.08, opacity: 1, offset: 0.25 }, { scale: 1, opacity: 1, offset: 0.7 }, { scale: 1, opacity: 0, translate: '0 -1.2rem' }], { duration: 1100, fill: 'forwards' }).onfinish = () => (pop.hidden = true);
    else window.setTimeout(() => (pop.hidden = true), 1100);
  }

  /** Kamera yang mengitari gunungnya. Awalnya tepat dari atas seperti di peta, lalu merebah. */
  function lookFrom(now: number): Camera {
    const share = still() ? 1 : clamp((now - opened) / TILT_MS, 0, 1);
    const eased = share * share * (3 - 2 * share);
    const tilt = 89 * DEGREE + (orbit.tilt - 89 * DEGREE) * eased;
    const far = scale * 7.4 * (1.9 + (orbit.far - 1.9) * eased);
    const yaw = orbit.turn * eased;
    const at = forward({ yaw, pitch: -tilt });
    const [x, z] = [-at.x * far, -at.z * far];
    return { x, z, y: Math.max(middle - at.y * far, ground(x, z) + 0.25 * scale), yaw, pitch: -tilt, roll: 0 };
  }

  function follow(plane: Plane, passed: number): Camera {
    const nose = forward({ yaw: plane.yaw, pitch: plane.pitch * 0.6 });
    const back = 0.46 * scale;
    const goal = { x: plane.x - nose.x * back, y: plane.y - nose.y * back + 0.13 * scale, z: plane.z - nose.z * back };
    const ease = (rate: number) => 1 - Math.exp((-passed / 1000) * rate);
    // Awalnya kameranya menyusul dari jauh, lalu makin rapat di belakang pesawatnya.
    const rate = still() ? 30 : 1.6 + Math.min(1, spent / 1.6) * 7;
    const near = ease(rate);
    const turned = ((((plane.yaw - camera.yaw + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    const y = camera.y + (goal.y - camera.y) * near;
    const [x, z] = [camera.x + (goal.x - camera.x) * near, camera.z + (goal.z - camera.z) * near];
    return { x, z, y: Math.max(y, ground(x, z) + 0.06 * scale), yaw: camera.yaw + turned * ease(rate * 0.75), pitch: camera.pitch + (plane.pitch * 0.6 - 0.1 - camera.pitch) * ease(rate * 0.7), roll: camera.roll + (plane.bank * 0.3 - camera.roll) * ease(4) };
  }

  /** Panah ke cincin berikutnya: di atas cincinnya, atau di tepi layar kalau cincinnya tidak terlihat. */
  function pointWay(): void {
    const ring = rings[next];
    way.hidden = mode !== 'fly' || !ring;
    if (!ring || way.hidden) return;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const [dx, dy, dz] = [ring.x - camera.x, ring.y - camera.y, ring.z - camera.z];
    const ahead = forward(camera);
    const [c, s] = [Math.cos(camera.yaw), Math.sin(camera.yaw)];
    const deep = dx * ahead.x + dy * ahead.y + dz * ahead.z;
    const across = dx * c + dz * s;
    const over = (dy - deep * ahead.y) / Math.max(0.2, Math.cos(camera.pitch));
    const size = h / 2 / LENS / Math.max(0.01, Math.abs(deep));
    let [x, y] = [across * size, -over * size];
    if (deep < 0) [x, y] = [Math.sign(across || 1) * w, y];
    const [mx, my] = [w / 2 - 34, h / 2 - 64];
    const seen = deep > 0 && Math.abs(x) < mx && Math.abs(y) < my;
    if (!seen) {
      const fit = Math.min(mx / Math.max(1, Math.abs(x)), my / Math.max(1, Math.abs(y)));
      [x, y] = [x * Math.min(1, fit), y * Math.min(1, fit)];
    }
    way.toggleAttribute('data-seen', seen);
    const above = seen ? Math.min(150, 0.5 * scale * size) + 16 : 0;
    way.style.translate = `${w / 2 + x}px ${h / 2 + y - above}px`;
    way.style.rotate = seen ? '180deg' : `${Math.atan2(x, -y)}rad`;
  }

  function finish(): void {
    mode = 'done';
    root.dataset.mode = mode;
    const all = through === RINGS;
    const key = `terbang-${id}`;
    const before = Number(readItem(store, key)) || Infinity;
    if (all && spent < before) saveItem(store, key, String(spent));
    find('total').textContent = all ? texts.all! : texts.done!.replace('{count}', String(through)).replace('{all}', String(RINGS));
    find('note').textContent = bonus ? texts.points!.replace('{points}', String(through * 100)) : [seconds(spent), all && Number.isFinite(before) ? texts.best!.replace('{time}', tenth.format(Math.min(before, spent))) : ''].filter(Boolean).join('  ');
    card.hidden = false;
    help.hidden = true;
    fly.hidden = bonus;
    if (all) sound.play('medal');
    (bonus ? leave : fly).focus({ preventScroll: true });
  }

  function move(passed: number): void {
    if (!plane) return;
    const time = passed / 1000;
    let { right, up } = stick;
    for (const key of held) {
      const [x, y] = STICK[key]!;
      [right, up] = [clamp(right + x), clamp(up + y)];
    }
    // Sesudah selesai pesawatnya berputar pelan sendiri.
    if (mode === 'done') [right, up] = [0.35, plane.y < rings.at(-1)!.y + 0.6 * scale ? 0.2 : 0];
    const before = plane;
    plane = steer(plane, right, up, time, ground, scale);
    // Di tepi petanya berbelok pulang.
    const away = Math.hypot(plane.x, plane.z) / scale;
    if (away > 11) plane = { ...plane, x: (plane.x * 11) / away, z: (plane.z * 11) / away };
    if (mode !== 'fly') return;
    spent += time;
    clock.textContent = tenth.format(spent);
    const ring = rings[next];
    const result = ring && Math.hypot(plane.x - ring.x, plane.z - ring.z) < 2.4 * scale ? crossed(before, plane, ring, scale) : null;
    if (result) {
      next += 1;
      if (result === 'in') {
        through += 1;
        find('rings').textContent = String(through);
        shout(bonus ? '+100' : `${through} / ${RINGS}`);
      }
      sound.play(result === 'in' ? 'ring' : 'wrong');
    }
    if (next >= RINGS || spent > LONGEST) finish();
  }

  function run(now: number): void {
    frame = 0;
    const passed = Math.min(60, now - (last || now));
    // Laptop yang keberatan mendapat gambar yang sedikit lebih kasar, supaya tetap mulus.
    if (last && now - last < 200) slow = slow * 0.94 + (now - last) * 0.06;
    if (slow > 27 && sharp > 0.55) [sharp, slow] = [sharp * 0.85, 16];
    last = now;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!shown || root.hidden || !w) return;
    if (mode === 'look') {
      if (!touched && !still()) orbit.turn += (passed / 1000) * 0.07;
      camera = lookFrom(now);
    } else {
      move(passed);
      camera = follow(plane!, passed);
    }
    const ratio = Math.min(window.devicePixelRatio, 1.6) * sharp;
    shown.draw(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)), camera, mode === 'look' ? null : plane, mode === 'look' ? [] : rings, next);
    pointWay();
    if (mode !== 'look' || !still()) wake();
  }

  function wake(): void {
    if (!frame && shown && !root.hidden && !root.closest<HTMLElement>('.window')?.hidden) frame = requestAnimationFrame(run);
  }

  function takeOff(): void {
    mode = 'fly';
    root.dataset.mode = mode;
    [next, through, spent, stick, slow] = [0, 0, 0, { right: 0, up: 0 }, 0];
    held.clear();
    plane = runway(rings, ground, scale);
    for (const element of [card, fly, pop]) element.hidden = true;
    for (const element of [count, clock]) element.hidden = false;
    find('rings').textContent = '0';
    say(matchMedia('(pointer: coarse)').matches ? texts.touch! : texts.help!);
    sound.play('plane');
    canvas.focus({ preventScroll: true });
    wake();
  }

  function look(): void {
    mode = 'look';
    root.dataset.mode = mode;
    plane = null;
    touched = false;
    orbit = { turn: 0.5, tilt: 0.36, far: peaks[id].far };
    opened = performance.now();
    for (const element of [card, pop, way, count, clock]) element.hidden = true;
    fly.hidden = false;
    say(texts.look!);
    wake();
  }

  async function open(wanted: PeakId, flying = false): Promise<boolean> {
    if (!reliefWorks()) return false;
    const mine = ++ask;
    const peak = peaks[wanted];
    root.dataset.loading = '';
    try {
      view ??= picture(root.dataset.sky!).then((sky) => createReliefView(canvas, sky, window.innerWidth > 767));
      const [ready, bytes, near, far] = await Promise.all([view, unpack(peak.high), picture(peak.photos[0]), picture(peak.photos[1])]);
      if (mine !== ask) return true;
      if (!ready) return false;
      const [high, wide] = readHeights(bytes);
      id = wanted;
      scale = peak.half[0].z / 7.24;
      const [inner, outer] = [groundOf(high, SIDES[0], peak.half[0]), groundOf(wide, SIDES[1], peak.half[1])];
      ground = (x, z) => (Math.abs(x) < peak.half[0].x * 0.92 && Math.abs(z) < peak.half[0].z * 0.92 ? inner(x, z) : outer(x, z));
      middle = ground(0, 0);
      ready.load({ near: high, far: wide, photos: [near, far], half: peak.half, scale });
      rings = course(ground, scale);
      shown = ready;
      find('name').textContent = peak.name;
      const was = root.hidden;
      root.hidden = false;
      look();
      if (flying) {
        camera = { ...lookFrom(opened + TILT_MS), roll: 0 };
        takeOff();
      }
      if (was && !still()) root.animate([{ opacity: 0 }, { opacity: 1 }], 450);
      canvas.focus({ preventScroll: true });
      return true;
    } catch {
      view = null;
      return false;
    } finally {
      delete root.dataset.loading;
    }
  }

  function close(): void {
    ask += 1;
    root.hidden = true;
    delete root.dataset.mode;
    cancelAnimationFrame(frame);
    frame = 0;
  }

  /** Keluar: dari terbang ke pemandangannya, dari pemandangannya ke peta. Di babak bonus langsung selesai. */
  function back(): void {
    if (mode === 'look' || bonus) {
      close();
      left(through);
    } else look();
  }

  fly.addEventListener('click', takeOff);
  leave.addEventListener('click', back);
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    back();
  });
  canvas.addEventListener('keydown', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const by = STICK[key];
    const nearer = { '+': 0.85, '=': 0.85, '-': 1 / 0.85 }[key];
    if (!by && !nearer) return;
    event.preventDefault();
    if (mode !== 'look') {
      if (by) held.add(key);
      return;
    }
    touched = true;
    if (by) orbit = { ...orbit, turn: orbit.turn - by[0] * 0.12, tilt: clamp(orbit.tilt + by[1] * 0.08, 0.08, 1.5) };
    if (nearer) orbit.far = clamp(orbit.far * nearer, 0.45, 2.2);
    wake();
  });
  canvas.addEventListener('keyup', (event) => held.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  canvas.addEventListener('blur', () => held.clear());

  let from: { x: number; y: number } | null = null;
  const fingers = new Map<number, { x: number; y: number }>();
  const gap = () => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  canvas.addEventListener('pointerdown', (event) => {
    fingers.set(event.pointerId, { x: event.offsetX, y: event.offsetY });
    from = { x: event.offsetX, y: event.offsetY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const [x, y] = [event.offsetX, event.offsetY];
    if (mode !== 'look') {
      const calm = (value: number) => (Math.abs(value) < 0.07 ? 0 : clamp(value));
      if (event.pointerType === 'mouse') stick = { right: calm((x / canvas.clientWidth - 0.5) * 2.6), up: calm((0.5 - y / canvas.clientHeight) * 2.6) };
      else if (from) stick = { right: calm((x - from.x) / 70), up: calm((from.y - y) / 70) };
      return;
    }
    const before = fingers.get(event.pointerId);
    if (!before) return;
    const wide = gap();
    fingers.set(event.pointerId, { x, y });
    touched = true;
    if (fingers.size > 1) orbit.far = clamp((orbit.far * (wide || 1)) / (gap() || 1), 0.45, 2.2);
    else orbit = { ...orbit, turn: orbit.turn - (x - before.x) * 0.006, tilt: clamp(orbit.tilt + (y - before.y) * 0.005, 0.08, 1.5) };
    wake();
  });
  for (const name of ['pointerup', 'pointercancel'] as const) {
    canvas.addEventListener(name, (event) => {
      fingers.delete(event.pointerId);
      from = null;
      if (event.pointerType !== 'mouse') stick = { right: 0, up: 0 };
    });
  }
  canvas.addEventListener('pointerleave', () => (stick = { right: 0, up: 0 }));
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (mode !== 'look') return;
    touched = true;
    orbit.far = clamp(orbit.far * Math.exp(event.deltaY * 0.0012), 0.45, 2.2);
    wake();
  }, { passive: false });
  root.closest('.window')?.addEventListener('window-show', () => {
    last = 0;
    wake();
  });
  new ResizeObserver(wake).observe(canvas);

  return {
    has: (name): name is PeakId => reliefWorks() && Boolean(name && name in peaks),
    open,
    close,
    picture(width, height) {
      shown?.draw(Math.round(width), Math.round(height), camera, mode === 'look' ? null : plane, [], 0);
      const made = new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
      wake();
      return made;
    },
    get opened() {
      return !root.hidden;
    },
  };
}
