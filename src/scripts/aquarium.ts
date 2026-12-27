import { createTank, SCENES, type Swimmer } from '../lib/aquarium';
import { createSpray } from '../lib/spray';
import { createSurface, POINTS } from '../lib/surface';
import { BATCH, BODIES, GLOW, MESH, SKINS, WATER } from './reef';
import { createShaderSoon, type Layer, type Shader } from './shader';
import type { Note, Sound } from './sound';
import { readItem, saveItem } from './storage';

/** Nomor bentuknya di SKINS. */
const SHAPES = { food: 20, bubble: 21, glow: 22, drop: 23 } as const;

const PLOP: Note[] = [{ at: 0, length: 0.13, pitch: 520, slideTo: 190, wave: 'sine', loudness: 0.3 }];
const BITE: Note[] = [{ at: 0, length: 0.05, pitch: 760, slideTo: 1180, wave: 'sine', loudness: 0.1 }];

/** Kuku di kaca akuarium: dua ketukan pendek. */
const KNOCK: Note[] = [0, 0.13].flatMap((at) => [
  { at, length: 0.09, pitch: 210, slideTo: 120, wave: 'sine' as const, loudness: 0.42 },
  { at, length: 0.025, pitch: 1900, slideTo: 900, wave: 'hiss' as const, loudness: 0.2 },
]);
const SWELL: Note[] = [{ at: 0, length: 0.42, pitch: 130, slideTo: 330, wave: 'sine', loudness: 0.2, rise: 0.05 }];
const POP: Note[] = [{ at: 0, length: 0.06, pitch: 900, slideTo: 1700, wave: 'sine', loudness: 0.14 }];
/** Byur. Yang besar lebih rendah dan lebih lama. */
const splashOf = (strength: number): Note[] => [
  { at: 0, length: 0.16 + strength * 0.5, pitch: 1500 - strength * 500, slideTo: 420, wave: 'hiss', loudness: 0.1 + strength * 0.34, rise: 0.012 },
  { at: 0.02, length: 0.12 + strength * 0.12, pitch: 330 - strength * 120, slideTo: 110, wave: 'sine', loudness: 0.12 + strength * 0.16 },
];

export function setupAquarium(frame: HTMLElement, sound: Sound, still: () => boolean, store: Storage | null): void {
  const tankBox = frame.querySelector<HTMLElement>('[data-tank]')!;
  const scene = tankBox.querySelector<HTMLCanvasElement>('[data-tank-water]')!;
  const canvas = tankBox.querySelector<HTMLCanvasElement>('[data-tank-life]')!;
  const tag = tankBox.querySelector<HTMLElement>('[data-tank-tag]')!;
  const spot = tankBox.querySelector<HTMLElement>('[data-tank-spot]')!;
  const hint = tankBox.querySelector<HTMLElement>('[data-tank-hint]')!;
  const card = tankBox.querySelector<HTMLElement>('[data-tank-card]')!;
  const wallClock = tankBox.querySelector<HTMLTimeElement>('[data-tank-clock]')!;
  const row = tankBox.querySelector<HTMLElement>('[data-tank-row]')!;
  const turns = [...tankBox.querySelectorAll<HTMLButtonElement>('[data-tank-turn]')];
  const buttons = [...tankBox.querySelectorAll<HTMLButtonElement>('[data-tank-fish]')];
  const tools = [...tankBox.querySelectorAll<HTMLButtonElement>('[data-tank-tool]')];
  const views = [...frame.querySelectorAll<HTMLButtonElement>('[data-tank-scene]')];
  const nightButton = frame.querySelector<HTMLButtonElement>('[data-tank-night]')!;
  const fullButton = frame.querySelector<HTMLButtonElement>('[data-tank-full]')!;
  const resetButton = frame.querySelector<HTMLButtonElement>('[data-tank-reset]')!;
  const tell = JSON.parse(tankBox.dataset.tell!) as { name: string; latin: string; size: string; fact: string; sprite: { class: string; style: string } }[];
  const photosOf = JSON.parse(tankBox.dataset.scenes!) as string[];

  /** Pemandangan yang sedang terlihat, yang baru dipilih, dan alat yang sedang dipegang. */
  let place = Math.max(0, SCENES.findIndex(({ id }) => id === readItem(store, 'akuarium-tempat')));
  let chosen = place;
  let tool: 'food' | 'knock' | 'air' = 'food';
  const air = () => SCENES[place]!.air;

  /** Lebar airnya. Tingginya 1, dan di atasnya masih ada udara. */
  const ratio = () => (canvas.clientWidth / Math.max(1, canvas.clientHeight)) * (1 + air()) || 1.6;
  const tank = createTank(ratio(), Math.random, readItem(store, 'akuarium'));
  tank.open = air() > 0;
  const surface = createSurface(tank.width);
  const spray = createSpray();
  /** Tinggi permukaannya: gelombang dari yang menyentuhnya, ditambah riak yang selalu ada. */
  const line = new Float32Array(POINTS);
  let water: Shader | null = null;
  let life: Shader | null = null;
  let glow: Layer | null = null;
  let [frameId, last, clock, night, eaten, breath] = [0, 0, 20, 0, 0, 1];
  /** Airnya dihitung lebih kasar di kartu grafis yang lambat. Penghuninya tetap tajam. */
  let [fine, pace, since] = [1, 1 / 60, -1];
  let dark = false;
  let named: Swimmer | null = null;
  let namedUntil = 0;
  let finger: { x: number; y: number; down: boolean } | null = null;
  /** Titik yang digerakkan tombol panah. */
  const own = { x: 0.5, y: 0.45 };
  resetButton.hidden = !tank.changed;

  function ripple(): void {
    for (let i = 0; i < POINTS; i++) {
      const x = (i / (POINTS - 1)) * tank.width;
      line[i] = surface.heights[i]! + 0.0045 * Math.sin(x * 6.5 + clock * 1.25) + 0.003 * Math.sin(x * 14 - clock * 1.9);
    }
  }

  function advance(seconds: number): void {
    tank.step(seconds);
    clock += seconds;
    for (const { x, strength } of tank.splashes()) {
      surface.push(x, -0.075 * strength, 0.03 + 0.03 * strength);
      spray.splash(x, strength);
      if (!frame.hidden) sound.ring(splashOf(strength));
    }
    // Dari celah karangnya sesekali keluar gelembung.
    breath -= seconds;
    if (breath < 0) {
      breath = Math.random() < 0.7 ? 0.12 : 2 + Math.random() * 3;
      const from = SCENES[place]!.vents[Math.floor(clock / 6) % 3]!;
      spray.bubble(tank.width * from + (Math.random() - 0.5) * 0.02, 0.82, 0.004 + Math.random() ** 3 * 0.011);
    }
    if (finger?.down && !still()) hold(seconds);
    spray.step(seconds, (x) => surface.at(x), (x, much) => surface.push(x, much, 0.012));
    surface.step(seconds);
    if (!dark) return;
    // Plankton menyala di belakang yang berenang cepat.
    for (const one of tank.fish) {
      if (one.y > 0.02 && Math.random() < Math.max(0, one.bend - 0.42) * seconds * 26 * Math.min(1, one.length * 4)) spray.glow(one.x - one.facing * tank.seen(one) * 0.4, one.y);
    }
  }

  function placeTag(): void {
    if (!named) return;
    // Yang sedang di luar layar tidak ditunjuk.
    tag.style.visibility = named.x < 0 || named.x > tank.width ? 'hidden' : '';
    const long = tank.seen(named);
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const down = (y: number) => ((y + air()) / (1 + air())) * h;
    const half = tag.offsetWidth / 2;
    const x = Math.min(w - half - 6, Math.max(half + 6, (named.x / tank.width) * w));
    const above = down(named.y - long * 0.33) - tag.offsetHeight;
    const y = above > 4 ? above : down(named.y + long * 0.33);
    tag.style.transform = `translate(${Math.round(x - half)}px, ${Math.round(y)}px)`;
  }

  /** Menggambar sebanyak apa pun, sekelompok demi sekelompok. */
  function bodies(list: readonly (readonly number[])[], columns: number, rows: number): void {
    if (!list.length) return;
    life!.set('grid', columns, rows);
    for (let i = 0; i < list.length; i += BATCH) {
      const some = list.slice(i, i + BATCH);
      life!.set('body', ...some.flatMap((one) => one.slice(0, 4)));
      life!.set('pose', ...some.flatMap((one) => one.slice(4)));
      life!.draw(some.length * columns * rows * 6);
    }
  }

  function draw(): void {
    const [cw, ch] = [canvas.clientWidth, canvas.clientHeight];
    if (!water || !life || !glow || frame.hidden || !cw || !ch) return;
    // Di layar yang sangat besar gambarnya dihitung lebih kasar, supaya tetap lancar.
    const dense = Math.min(window.devicePixelRatio, 1.5, Math.sqrt(1_500_000 / (cw * ch)));
    const [w, h] = [Math.round(cw * dense), Math.round(ch * dense)];
    const [sw, sh] = [Math.round(w * fine), Math.round(h * fine)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    if (scene.width !== sw || scene.height !== sh) [scene.width, scene.height] = [sw, sh];
    ripple();
    for (const each of [water, life]) {
      each.set('time', clock);
      each.set('night', night);
      each.set('wide', tank.width);
      each.set('air', air());
      each.field('line', POINTS, 1, line);
    }
    const [gw, gh] = [Math.min(420, Math.round(cw / 2.5)), Math.min(300, Math.round(ch / 2.5))];
    const { photo, horizon } = SCENES[place]!;
    glow.draw(gw, gh, { size: [gw, gh], time: [clock], wide: [tank.width], air: [air()], photo: [...photo], horizon: [horizon] });
    water.set('photo', ...photo);
    water.set('size', sw, sh);
    water.draw();

    life.clear();
    const order = tank.fish.filter(({ x, length }) => x > -length && x < tank.width + length).sort((a, b) => b.depth - a.depth);
    bodies(order.map((one) => [one.x, one.y, tank.seen(one), one.kind * 2 + Math.min(0.999, Math.max(0, one.depth)), one.facing, one.pitch, one.phase, Math.round(one.puff * 50) + Math.min(0.99, one.bend)]), ...MESH);
    const crumb = Math.max(0.013, 7 / ch);
    bodies(
      [
        ...tank.food.map(({ x, y }) => [x, y, crumb, SHAPES.food * 2, 0, 0, 0, 0]),
        ...spray.bits.map(({ kind, x, y, vx, vy, size, age, life: most }) => {
          const fade = kind === 'glow' ? Math.min(1, age * 6, (most - age) * 1.2) * 0.999 * night : 0;
          return [x, y, size * (kind === 'glow' ? 3.2 : 2), SHAPES[kind] * 2 + Math.max(0, fade), vx, vy, 0, 0];
        }),
      ],
      1,
      1,
    );
    placeTag();
  }

  function bite(): void {
    const meals = tank.fish.reduce((sum, one) => sum + one.meals, 0);
    if (meals > eaten) sound.ring(BITE);
    eaten = meals;
  }

  function run(now: number): void {
    const passed = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    // Yang tersendat sekali karena hal lain tidak dihitung.
    if (passed < 0.045) pace += (passed - pace) * 0.05;
    since += passed;
    if (since > 1.5 && pace > 1 / 48 && fine > 0.7) [fine, since] = [fine * 0.82, 0];
    advance(passed);
    bite();
    night += ((dark ? 1 : 0) - night) * (1 - Math.exp(-passed * 2.6));
    if (Math.abs((dark ? 1 : 0) - night) < 0.004) night = dark ? 1 : 0;
    if (named && now > namedUntil) name(null);
    draw();
    frameId = frame.hidden || still() ? 0 : requestAnimationFrame(run);
  }

  /** `ahead`: berapa detik airnya dimajukan kalau gerakannya dimatikan pengunjung. */
  function wakeUp(ahead = 0): void {
    if (still()) {
      for (let i = 0; i < ahead * 30; i++) advance(1 / 30);
      bite();
      night = dark ? 1 : 0;
      draw();
      return;
    }
    if (frameId || frame.hidden) return;
    last = 0;
    frameId = requestAnimationFrame(run);
  }

  function name(one: Swimmer | null, seconds = 2.5): void {
    if (one) namedUntil = performance.now() + seconds * 1000;
    if (one === named) return;
    named = one;
    tag.hidden = !one;
    if (one) {
      tag.textContent = tell[one.kind]!.name;
      placeTag();
    }
  }

  /** Kartu kenalannya, seperti balon keterangan di Windows lama. */
  function meet(one: Swimmer): void {
    const { name: called, latin, size, fact, sprite } = tell[one.kind]!;
    const photo = card.querySelector('i')!;
    photo.className = sprite.class;
    photo.style.cssText = sprite.style;
    card.querySelector('strong')!.textContent = called;
    card.querySelector('em')!.textContent = latin;
    card.querySelectorAll('span').forEach((line, i) => (line.textContent = [size, fact][i]!));
    card.hidden = false;
    hint.hidden = true;
  }

  function feed(x: number, y: number): void {
    const before = tank.food.length;
    tank.feed(x, y);
    if (tank.food.length > before && y > 0) {
      sound.ring(PLOP);
      for (let i = 0; i < 3; i++) spray.bubble(x + (Math.random() - 0.5) * 0.04, Math.max(0.04, y), 0.003 + Math.random() * 0.004);
    }
    hint.hidden = true;
    wakeUp(4);
  }

  function knock(x: number, y: number): void {
    tank.knock(x, y);
    sound.ring(KNOCK);
    hint.hidden = true;
    surface.push(x, -0.02, 0.06);
    // Getarannya di kaca: dua cincin yang melebar.
    if (!still()) {
      const ring = document.createElement('span');
      ring.className = 'tank-ring';
      ring.style.left = `${(x / tank.width) * 100}%`;
      ring.style.top = `${((y + air()) / (1 + air())) * 100}%`;
      ring.addEventListener('animationend', () => ring.remove(), { once: true });
      canvas.after(ring);
    }
    wakeUp(1);
  }

  function blow(x: number, y: number, many: number): void {
    for (let i = 0; i < many; i++) spray.bubble(x + (Math.random() - 0.5) * 0.03, Math.max(0.05, y + (Math.random() - 0.5) * 0.03), 0.003 + Math.random() ** 2.4 * 0.017);
    hint.hidden = true;
    wakeUp(1);
  }

  /** Alatnya dipakai di titik itu. */
  function use(x: number, y: number): void {
    if (tool === 'food') feed(x, y);
    else if (tool === 'knock') knock(x, y);
    else blow(x, y, 9);
  }

  /** Berkenalan dengan yang ada di titik itu. */
  function greet(x: number, y: number): boolean {
    const one = tank.at(x, y);
    if (!one) return false;
    name(one, 3);
    meet(one);
    if (tank.puff(one)) sound.ring(SWELL);
    return true;
  }

  /** Selama tombolnya ditahan makanannya terus tertabur, atau gelembungnya terus keluar. */
  let held = 0;
  function hold(seconds: number): void {
    const { x, y } = finger!;
    held += seconds;
    if (held < 0.32) return;
    held -= 0.09;
    if (tool === 'food') tank.pour(x, y);
    else if (tool === 'air') blow(x, y, 2);
  }

  const point = ({ clientX, clientY }: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return [((clientX - box.left) / box.width) * tank.width, ((clientY - box.top) / box.height) * (1 + air()) - air()] as const;
  };

  /** Kursor atau jari berpindah: airnya terdorong, di permukaan menjadi ombak, di dalam menjadi gelembung atau cahaya. */
  function stroke(x: number, y: number): void {
    const from = finger;
    finger = { x, y, down: from?.down ?? false };
    if (!from) return;
    const [dx, dy] = [x - from.x, y - from.y];
    const far = Math.hypot(dx, dy);
    if (Math.abs(y + surface.at(x)) < 0.055) surface.push(x, Math.min(0.03, Math.abs(dx) * 0.4) + Math.max(-0.03, Math.min(0.03, -dy * 0.5)), 0.035);
    if (Math.sign(from.y) !== Math.sign(y) && far > 0.03) spray.splash(x, Math.min(0.4, far * 1.5));
    if (y < 0.03) return;
    if (dark && Math.random() < 0.25 + far * 30) spray.glow(x, y);
    if (from.down && tool !== 'air' && Math.random() < 0.2 + far * 14) spray.bubble(x, y, 0.003 + Math.random() ** 2 * 0.011);
  }

  canvas.addEventListener('pointerdown', (event) => {
    const [x, y] = point(event);
    finger = { x, y, down: true };
    held = 0;
  });
  canvas.addEventListener('pointermove', (event) => {
    const [x, y] = point(event);
    if (y > 0) tank.point(x, y);
    else tank.leave();
    stroke(x, y);
    const one = tank.at(x, y);
    if (one) name(one, 1.2);
    if (still()) draw();
  });
  const away = () => {
    finger = null;
    tank.leave();
  };
  canvas.addEventListener('pointerleave', away);
  canvas.addEventListener('pointerup', (event) => {
    if (finger) finger.down = false;
    if (event.pointerType !== 'mouse') away();
  });
  canvas.addEventListener('pointercancel', away);
  canvas.addEventListener('click', (event) => {
    const [x, y] = point(event as PointerEvent);
    if (spray.pop(x, y)) {
      sound.ring(POP);
      return;
    }
    if (tool === 'knock' || !greet(x, y)) use(x, y);
  });

  canvas.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (step) {
      own.x = Math.min(0.96, Math.max(0.04, own.x + step[0]! * 0.04));
      own.y = Math.min(0.9, Math.max(0.04, own.y + step[1]! * 0.04));
      const [x, y] = [own.x * tank.width, own.y * (1 + air()) - air()];
      if (y > 0) tank.point(x, y);
      stroke(x, y);
      const one = tank.at(x, y);
      if (one) name(one, 3);
    } else if (event.key === ' ' || event.key === 'Enter') {
      const [x, y] = [own.x * tank.width, own.y * (1 + air()) - air()];
      if (event.key === ' ' || !greet(x, y)) use(x, y);
    } else return;
    event.preventDefault();
    spot.style.left = `${own.x * 100}%`;
    spot.style.top = `${own.y * 100}%`;
    spot.hidden = false;
  });
  canvas.addEventListener('blur', () => {
    spot.hidden = true;
    away();
  });

  function keep(): void {
    saveItem(store, 'akuarium', tank.changed ? tank.pack() : null);
    resetButton.hidden = !tank.changed;
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const one = tank.add(Number(button.dataset.tankFish));
      name(one, 7);
      meet(one);
      keep();
      wakeUp(3);
    });
  }
  resetButton.addEventListener('click', () => {
    tank.reset();
    name(null);
    keep();
    card.hidden = true;
    // Tombolnya baru saja hilang.
    nightButton.focus();
    wakeUp();
  });
  card.querySelector('[data-tank-card-close]')!.addEventListener('click', () => {
    card.hidden = true;
    canvas.focus({ preventScroll: true });
  });

  for (const button of tools) {
    button.addEventListener('click', () => {
      tool = button.dataset.tankTool as typeof tool;
      for (const each of tools) each.setAttribute('aria-pressed', String(each === button));
      tankBox.dataset.tool = tool;
    });
  }

  // Rak hewannya bisa digulir: dengan roda mouse, diseret, lewat bilahnya, atau panahnya. Panahnya hanya ada kalau isinya
  // tidak muat.
  const shelve = () => {
    const spare = row.scrollWidth - row.clientWidth;
    row.parentElement!.toggleAttribute('data-long', spare > 4);
    turns.forEach((button) => (button.disabled = button.dataset.tankTurn === '1' ? row.scrollLeft > spare - 4 : row.scrollLeft < 4));
  };
  row.addEventListener('scroll', shelve, { passive: true });
  row.addEventListener('wheel', (event) => {
    if (row.scrollWidth <= row.clientWidth || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    row.scrollBy({ left: event.deltaY * (event.deltaMode === 1 ? 32 : 1), behavior: Math.abs(event.deltaY) > 50 && !still() ? 'smooth' : 'auto' });
  }, { passive: false });
  row.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.offsetY > row.clientHeight) return;
    const [from, began] = [event.clientX, row.scrollLeft];
    const stop = new AbortController();
    const { signal } = stop;
    let dragged = false;
    window.addEventListener('pointermove', ({ clientX }) => {
      if (Math.abs(clientX - from) > 5) dragged = true;
      if (dragged) row.scrollLeft = began + from - clientX;
    }, { signal });
    window.addEventListener('pointerup', () => {
      stop.abort();
      // Ikan yang kebetulan di bawah mouse-nya tidak ikut dipilih.
      if (!dragged) return;
      const hush = new AbortController();
      window.addEventListener('click', (click) => click.stopPropagation(), { capture: true, signal: hush.signal });
      window.setTimeout(() => hush.abort());
    }, { signal });
    for (const name of ['pointercancel', 'blur']) window.addEventListener(name, () => stop.abort(), { signal });
  });
  for (const button of turns) button.addEventListener('click', () => row.scrollBy({ left: Number(button.dataset.tankTurn) * row.clientWidth * 0.7, behavior: still() ? 'auto' : 'smooth' }));

  // Layar penuh: seperti screensaver, lengkap dengan jamnya. Tombol-tombolnya menghilang kalau tidak disentuh, kecuali
  // tombol keluarnya, yang hanya meredup.
  let rest = 0;
  let ticking = 0;
  const show = () => {
    tankBox.removeAttribute('data-idle');
    window.clearTimeout(rest);
    if (document.fullscreenElement === tankBox) rest = window.setTimeout(() => tankBox.toggleAttribute('data-idle', true), 3500);
  };
  const tick = () => {
    const now = new Date();
    wallClock.textContent = now.toLocaleTimeString(document.documentElement.lang, { hour: '2-digit', minute: '2-digit' });
    wallClock.dateTime = `${now.getHours()}`.padStart(2, '0') + ':' + `${now.getMinutes()}`.padStart(2, '0');
  };
  fullButton.hidden = !document.fullscreenEnabled;
  fullButton.addEventListener('click', () => tankBox.requestFullscreen().catch(() => undefined));
  tankBox.querySelector('[data-tank-leave]')!.addEventListener('click', () => {
    if (document.fullscreenElement) void document.exitFullscreen();
  });
  document.addEventListener('fullscreenchange', () => {
    window.clearInterval(ticking);
    if (document.fullscreenElement === tankBox) {
      tick();
      ticking = window.setInterval(tick, 1000);
    }
    show();
  });
  for (const kind of ['pointermove', 'pointerdown', 'keydown']) tankBox.addEventListener(kind, show);
  nightButton.addEventListener('click', () => {
    dark = !dark;
    nightButton.setAttribute('aria-pressed', String(dark));
    tankBox.toggleAttribute('data-night', dark);
    wakeUp();
  });
  frame.addEventListener('window-show', () => wakeUp());
  new ResizeObserver(() => {
    shelve();
    tank.resize(ratio());
    surface.resize(tank.width);
    draw();
  }).observe(canvas);

  const load = async (src: string) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  };
  const mark = () => {
    views.forEach((button, i) => button.setAttribute('aria-pressed', String(i === chosen)));
  };

  async function visit(next: number): Promise<void> {
    if (next === chosen) return;
    chosen = next;
    mark();
    saveItem(store, 'akuarium-tempat', next ? SCENES[next]!.id : null);
    tankBox.toggleAttribute('data-moving', true);
    try {
      // Airnya memudar dulu, baru pemandangannya diganti.
      const [photo] = await Promise.all([load(photosOf[next]!), new Promise((done) => setTimeout(done, still() ? 0 : 260))]);
      if (chosen !== next) return;
      water?.image('reef', photo);
      place = next;
    } catch {
      if (chosen !== next) return;
      chosen = place;
      mark();
    }
    tankBox.dataset.place = SCENES[place]!.id;
    tank.open = air() > 0;
    tank.resize(ratio());
    surface.resize(tank.width);
    tankBox.toggleAttribute('data-moving', false);
    draw();
    wakeUp();
  }
  views.forEach((button, i) => button.addEventListener('click', () => void visit(i)));
  mark();
  tankBox.dataset.place = SCENES[place]!.id;

  async function start(): Promise<void> {
    const { sky, shoal, sea } = tankBox.dataset;
    const begin = place;
    const [first, second, ...photos] = await Promise.all([createShaderSoon(scene, WATER), createShaderSoon(canvas, SKINS, BODIES, false), load(photosOf[place]!), load(sky!), load(shoal!), load(sea!)]);
    if (!first || !second) return;
    first.image('reef', photos[0]!);
    first.image('sky', photos[1]!);
    second.image('shoal', photos[2]!);
    second.image('sea', photos[3]!);
    glow = await first.layer('glow', GLOW);
    if (!glow) return;
    [water, life] = [first, second];
    // Pemandangannya keburu diganti saat yang pertama masih dimuat.
    if (place !== begin) first.image('reef', await load(photosOf[place]!));
    tankBox.toggleAttribute('data-ready', true);
    // Saat pertama terlihat, ikannya sudah berenang ke mana-mana.
    for (let i = 0; i < 90; i++) tank.step(1 / 30);
    wakeUp();
  }
  start().catch(() => undefined);
}
