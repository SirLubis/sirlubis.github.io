import { ENTER_MS, LEAVE_MS } from '../lib/camera';
import { handAngles, SPIN_MS, spun } from '../lib/clock';
import { dimmed } from '../lib/curtain';
import {
  hoursOf, LAMP_MS, lampLevel, lightOn, moodAt, moonPhase, screenLevel, type Color, type Mood, type Spot,
} from '../lib/daylight';
import { HANGING, HANGING_TALL, TALL, WIDE } from '../lib/photo';
import { POST_END, withVisitor, type PostLine } from '../lib/post';
import type { Stage } from '../lib/stage';
import { between, flashAt, weathered, type Weather } from '../lib/weather';
import { createCamera } from './camera';
import { createCurtain } from './curtain';
import { setupDesk } from './desk';
import { createLight } from './light';
import { createPost } from './post';
import { createScenery } from './scenery';
import type { Sound, SoundName } from './sound';
import { setupStray } from './stray';

/** Pemandangan jendela cukup digambar sekitar 30 kali per detik. */
const FRAME_MS = 28;
/** Jarak antargambar yang dianggap terlambat, dan berapa kali berturut-turut sebelum menyerah. */
const LATE_MS = 50;
const LATE_LIMIT = 30;
/** Lampu mejanya menyala sendiri saat hari mulai gelap, atau mendungnya tebal. */
const DARK = 0.3;
/** Lama pergantian cuaca di jendela. */
const SHIFT_MS = 2600;
/** Cahaya kilat yang masuk dari jendela. */
const FLASH: Color = [1.5, 1.7, 2.3];
/** Terang tiap sumber cahaya di poster, dari peta cahayanya: di sebelah jendela, dan di atasnya. */
const POSTER: Spot = { window: 0.32, room: 0.55, lamp: 0.005, screen: 0.018 };
/** Di udara di depan mejanya. */
const MIDAIR: Spot = { window: 0.34, room: 0.54, lamp: 0.13, screen: 0.12 };
const POSTER_ABOVE: Spot = { window: 0.13, room: 0.47, lamp: 0.003, screen: 0.028 };
/** Tata letak yang memperlihatkan monitornya. Sama dengan di aero.css. */
/** Kameranya keluar dari layar monitor, kembali ke meja. */
const LEAVING: readonly Stage[] = ['shutdown', 'sleep'];
const MONITOR_SHOWN = window.matchMedia('(max-aspect-ratio: 27/25), (min-width: 30.01rem)');

function find<T extends HTMLElement>(selector: string): T {
  return document.querySelector<T>(selector)!;
}

/** Besar semua berkas yang sudah diunduh, atau 0 kalau browser tidak memberi angkanya. */
function loadedKilobytes(): number {
  const files = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  return files.reduce((sum, { encodedBodySize }) => sum + (encodedBodySize || 0), 0) / 1024;
}

/** Sejak desktopnya tampil sampai ruangannya disiapkan untuk nanti, saat komputernya dimatikan. */
const LATER_MS = 6000;
/** Petunjuk di monitornya bergantian selama ini. */
const TURN_MS = 4200;
/** Setelah layar Power tampil, sampai rekaman ketukannya diunduh. */
const KEYS_MS = 1800;

/** Tidak ada di Safari. */
const whenIdle = window.requestIdleCallback ?? ((work: () => void) => setTimeout(work, 200));

/**
 * Meja komputer di layar Power: cahayanya menurut jam pengunjung, benda yang bisa diklik, dan
 * perjalanan kameranya saat komputer menyala dan dimatikan.
 */
export function setupRoom(still: () => boolean, play: (name: SoundName) => void, sound: Pick<Sound, 'unlock' | 'strike' | 'prepare' | 'ready'>) {
  const room = find('.room');
  const camera = createCamera(room);
  const text = find<HTMLCanvasElement>('.tube-text');
  const [map, view] = [find<HTMLImageElement>('.room-map img'), find<HTMLImageElement>('.room-far img')];
  const [lampSwitch, hint, enter] = [find('.lamp-switch'), find('.room-hint'), find('.room-enter')];
  const hands = room.querySelectorAll<SVGElement>('[data-hand]');
  let post: ReturnType<typeof createPost> = null;
  /** Nama yang diketik sebelum komputernya dinyalakan. */
  let visitor = '';
  let light: ReturnType<typeof createLight> = null;
  let scenery: Awaited<ReturnType<typeof createScenery>> = null;
  const pull = find<HTMLButtonElement>('.curtain-pull');
  const cloth = find<HTMLCanvasElement>('.room-curtain');
  let curtain: Awaited<ReturnType<typeof createCurtain>> = null;
  /** Seberapa tertutup gordennya diminta: 0 terbuka, 1 tertutup. */
  let shut = 0;

  let stage: Stage = 'power';
  let stageAt = 0;
  let frame = 0;
  let sceneryAt = 0;
  let lightAt = 0;
  /** Jam yang ditambahkan dengan memutar jam dinding, dan saat jamnya terakhir diklik. */
  let turned = 0;
  let spinAt: number | undefined;
  /** Pilihan pengunjung. Tanpa pilihan, lampunya mengikuti hari. */
  let lampChoice: boolean | undefined;
  let lampOn = false;
  let lampAt = 0;
  /** Layar monitornya berkedip sampai saat ini. */
  let flickerTo = -Infinity;
  /** Gambar yang terlambat berturut-turut. Di komputer yang kewalahan, pemandangannya berhenti bergerak. */
  let late = 0;
  let lastStep = 0;
  /** Cuaca yang sedang dituju jendelanya, cuaca sebelumnya, dan saat pergantiannya dimulai. */
  let sky: Weather | undefined;
  let before: Weather | undefined;
  let skyAt = -Infinity;
  let tall = false;
  /** Berapa kali cahayanya disiapkan. Yang dipakai hanya yang terakhir. */
  let prepared = 0;

  const clock = (now: number) =>
    new Date(Date.now() + (turned + (spinAt === undefined ? 0 : spun(now - spinAt))) * 3_600_000);
  function weather(now: number): Weather | undefined {
    const share = (now - skyAt) / SHIFT_MS;
    if (!sky || share >= 1 || still()) return sky;
    return between(before, sky, share * share * (3 - 2 * share));
  }
  function flash(now: number): ReturnType<typeof flashAt> {
    const { level, seed } = flashAt(now / 1000);
    return { level: still() ? 0 : level * (weather(now)?.storm ?? 0), seed };
  }
  /** Suasana di luar jendela, dan di ruangannya di balik gorden. */
  const suited = (now: number) => weathered(moodAt(hoursOf(clock(now))), weather(now));
  const indoors = (mood: Mood) => dimmed(mood, curtain?.drape.shut[2] ?? 0);
  const lamp = (now: number) => (still() ? Number(lampOn) : lampLevel(Math.max(0, now - lampAt), lampOn));

  function screen(now: number): number {
    if (stage === 'boot') return still() ? 0 : screenLevel(now - stageAt);
    if (stage === 'waking') return still() ? 0 : Math.min(1.3, screenLevel(now - stageAt));
    if (LEAVING.includes(stage)) return still() || now - stageAt > (MONITOR_SHOWN.matches ? 1500 : 900) ? 0 : 1.3;
    if (!MONITOR_SHOWN.matches) return 0;
    return now < flickerTo && !still() ? 1 + Math.sin(now * 0.11) * 0.85 * ((flickerTo - now) / 1300) : 1;
  }

  function setHands(now: number): void {
    const { hour, minute } = handAngles(clock(now));
    const time = new Date();
    // Dihitung sejak tengah malam, supaya jarumnya tidak berputar balik setiap menit.
    const second = (time.getHours() * 3600 + time.getMinutes() * 60 + time.getSeconds()) * 6;
    for (const hand of hands) {
      const name = hand.dataset.hand as 'hour' | 'minute' | 'second';
      hand.style.rotate = `${{ hour, minute, second }[name]}deg`;
    }
  }

  function paintLight(now: number, outside: Mood): void {
    const mood = indoors(outside);
    const wanted = lampChoice ?? mood.dim > DARK;
    if (wanted !== lampOn) {
      lampOn = wanted;
      lampAt = now;
      lampSwitch.setAttribute('aria-pressed', String(lampOn));
    }
    const level = lamp(now);
    const bright = flash(now).level * (1 - 0.8 * (curtain?.drape.shut[2] ?? 0));
    const lit = (color: Color, by: number): Color => [
      color[0] + FLASH[0] * by,
      color[1] + FLASH[1] * by,
      color[2] + FLASH[2] * by,
    ];
    light?.draw(
      bright ? { ...mood, window: lit(mood.window, bright), bounce: lit(mood.bounce, bright * 0.18) } : mood,
      level,
      screen(now),
    );
    room.style.setProperty('--lamp', level.toFixed(3));
    lightAt = now;
  }

  function paintScenery(now: number, mood: Mood): void {
    scenery?.draw(mood, moonPhase(clock(now)), still() ? 0 : now / 1000, weather(now), flash(now));
    paintCurtain(now, mood);
  }

  function paintCurtain(now: number, mood: Mood): void {
    curtain?.draw({
      mood: { ...mood, bounce: indoors(mood).bounce },
      lamp: lamp(now),
      screen: screen(now),
      seconds: still() ? 0 : now / 1000,
      wind: still() ? 0 : 0.5 + (weather(now)?.wind ?? 0.25) * 1.6,
    });
  }

  /** Menarik gordennya sejauh itu. Tanpa animasi langsung sampai. */
  function draw(to: number): void {
    shut = Math.max(0, Math.min(1, to));
    const label = shut > 0.5 ? pull.dataset.labelOpen! : pull.dataset.labelShut!;
    pull.setAttribute('aria-label', label);
    if (!still()) return;
    curtain?.drape.rest(shut);
    paint();
  }

  /** Satu gambar utuh, untuk saat ruangannya tidak bergerak. */
  function paint(): void {
    const now = performance.now();
    const mood = suited(now);
    setHands(now);
    paintLight(now, mood);
    paintScenery(now, mood);
  }

  /** Sudah tidur dan kameranya sudah kembali ke meja: ruangannya digambar seperti saat menunggu dinyalakan. */
  const settled = (now: number) => stage === 'power' || (stage === 'sleep' && now - stageAt > LEAVE_MS + 300);

  function step(now: number): void {
    frame = requestAnimationFrame(step);
    if (late < LATE_LIMIT) late = now - lastStep > LATE_MS ? late + 1 : 0;
    const pulling = curtain !== null && !(curtain.drape.calm && curtain.drape.shut[0] === shut);
    if (pulling) curtain!.drape.step(now - lastStep, shut);
    lastStep = now;
    if (spinAt !== undefined && now - spinAt >= SPIN_MS) {
      turned = (turned + 12) % 24;
      spinAt = undefined;
      lightAt = -Infinity;
    }
    const mood = suited(now);
    setHands(now);
    // Cahayanya hanya digambar ulang selagi berubah, atau sesekali karena harinya berjalan.
    // Yang dibandingkan gambar terakhirnya, supaya keadaan akhirnya tergambar walaupun browser tersendat.
    const changing =
      pulling || spinAt !== undefined || lightAt - lampAt < LAMP_MS || lightAt - skyAt < SHIFT_MS || lightAt < flickerTo ||
      !settled(now);
    // Kilatnya sampai ke dinding, dan sesudahnya sekali lagi tanpa kilat.
    const flashing = flash(now).level > 0 || flash(lightAt).level > 0;
    if (changing || flashing || now - lightAt > 10_000) paintLight(now, mood);
    const pause = late < LATE_LIMIT || changing ? FRAME_MS : 10_000;
    if (settled(now) && now - sceneryAt >= pause) {
      sceneryAt = now;
      paintScenery(now, mood);
    } else if (pulling || !settled(now)) {
      paintCurtain(now, mood);
    }
  }

  /** Dipanggil lagi kalau gambarnya berganti, misalnya setelah HP diputar. */
  async function prepare(): Promise<void> {
    const turn = ++prepared;
    try {
      await Promise.all([map.decode(), view.decode()]);
      // Layar tegak memakai foto yang lebih tinggi, dengan jendela yang lebih tinggi juga.
      const upright = map.naturalWidth < 2000;
      const next = await createScenery(find<HTMLCanvasElement>('.room-view'), view, upright ? TALL : WIDE);
      if (turn !== prepared) return;
      tall = upright;
      light = next && createLight(find<HTMLCanvasElement>('.room-light'), map);
      scenery = light && next;
      if (scenery) void hang(upright, turn);
    } catch {
      if (turn !== prepared) return;
      [light, scenery] = [null, null];
    }
    // Tanpa WebGL2 atau gambarnya, ruangannya tetap seperti di foto: siang hari.
    room.classList.toggle('is-plain', !scenery);
    if (stage === 'power' || LEAVING.includes(stage)) paint();
    room.classList.remove('is-dark');
  }

  /** Gordennya menyusul setelah ruangannya tampil. */
  async function hang(upright: boolean, turn: number): Promise<void> {
    const folds = new Image();
    folds.src = cloth.dataset.folds!;
    await folds.decode();
    const next = await createCurtain(cloth, folds, upright ? HANGING_TALL : HANGING, upright ? TALL : WIDE);
    if (turn !== prepared) return;
    curtain = next;
    curtain?.drape.rest(shut);
    room.classList.toggle('has-curtain', Boolean(curtain));
    if (stage === 'power' || LEAVING.includes(stage)) paint();
  }

  /** Pengunjung yang langsung ke login atau desktop tidak ikut menunggu ruangannya. */
  function start(): void {
    if (!prepared) void prepare();
  }

  let postFor: string | undefined;
  /** Yang mengetik namanya ikut diperiksa komputernya. */
  function preparePost(): void {
    if (postFor === visitor) return;
    postFor = visitor;
    const lines = JSON.parse(text.dataset.lines!) as PostLine[];
    post = createPost(text, visitor ? withVisitor(lines, visitor) : lines, find('.boot .tube-main img'));
  }

  /** Setelah Mulai Ulang kameranya tetap di dalam layar, jadi yang digambar hanya layar teksnya. */
  function restart(kilobytes: number): void {
    const began = performance.now();
    const step = (now: number) => {
      const ms = Math.max(0, now - began);
      post?.draw(ms, kilobytes);
      if (ms < POST_END) frame = requestAnimationFrame(step);
    };
    step(began);
  }

  // Benda yang ditekan dengan mouse atau jari tidak ikut terpilih. Kalau terpilih, tuts apa pun sesudahnya memunculkan garis
  // fokus di sekelilingnya, dan spasi untuk nama malah menekannya lagi. Dengan Tab tetap terpilih seperti biasa.
  room.addEventListener('mousedown', (event) => {
    if (!(event.target as Element).closest('button')) return;
    event.preventDefault();
    if (room.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  });
  lampSwitch.addEventListener('click', () => {
    lampChoice = !lampOn;
    paint();
  });
  // Diklik: menutup atau membuka. Ditarik: mengikuti tangan, dari sisi mana pun.
  let hold: { from: number; at: number; way: number; reach: number; moved: boolean } | undefined;
  pull.addEventListener('pointerdown', ({ button, clientX, pointerId }) => {
    if (button) return;
    const { left, width } = pull.getBoundingClientRect();
    hold = { from: clientX, at: shut, way: clientX < left + width / 2 ? 1 : -1, reach: width * 0.36, moved: false };
    pull.setPointerCapture(pointerId);
  });
  pull.addEventListener('pointermove', ({ clientX }) => {
    if (!hold) return;
    const along = clientX - hold.from;
    hold.moved ||= Math.abs(along) > 6;
    if (hold.moved) draw(hold.at + (along * hold.way) / hold.reach);
  });
  pull.addEventListener('pointercancel', () => (hold = undefined));
  pull.addEventListener('click', () => {
    if (!hold?.moved) draw(shut > 0.5 ? 0 : 1);
    hold = undefined;
  });
  find('.wall-clock').addEventListener('click', () => {
    if (still()) turned = (turned + 12) % 24;
    else spinAt ??= performance.now();
    paint();
  });

  // Monitornya memberi tahu kegunaan benda yang sedang ditunjuk, atau tulisan yang sedang diketik.
  const invites = [hint.textContent!, hint.dataset.try!];
  let turn = 0;
  /** Kosong: tidak ada benda yang ditunjuk. */
  let [told, written] = ['', ''];
  const say = () => {
    if (stage === 'sleep') hint.textContent = hint.dataset.wake!;
    else hint.textContent = written ? `> ${written}` : told || invites[turn % invites.length];
    enter.hidden = !written;
  };
  window.setInterval(() => {
    if (stage !== 'power' || told || written || document.hidden) return;
    turn += 1;
    say();
  }, TURN_MS);
  const desk = setupDesk(room, {
    still,
    play,
    strike: (key, way) => {
      const ring = () => {
        sound.unlock();
        sound.strike(key, way);
      };
      // Menyiapkan perangkat suara menahan halaman sebentar, jadi hurufnya tampil dulu.
      if (sound.ready) ring();
      else window.setTimeout(ring, 30);
    },
    start: () => find('.power-button').click(),
    write: (text) => {
      written = text;
      say();
    },
    flicker: (ms) => (flickerTo = performance.now() + ms),
  });
  const stray = setupStray(room, find('.boot .tube'), {
    still,
    light() {
      const now = performance.now();
      return lightOn(MIDAIR, indoors(suited(now)), { lamp: lamp(now), screen: screen(now) });
    },
    // Sebelum pengunjungnya menyentuh apa pun, browser belum mengizinkan suara.
    dip: () => sound.ready && play('dip'),
  });
  for (const thing of room.querySelectorAll<HTMLElement>('[data-hint]')) {
    const tell = () => {
      told = thing.dataset.hint || thing.getAttribute('aria-label')!;
      say();
    };
    const forget = () => {
      told = '';
      say();
    };
    for (const event of ['pointerenter', 'focus']) thing.addEventListener(event, tell);
    // Nama tombol suara baru berganti setelah kliknya selesai ditangani.
    thing.addEventListener('click', () => window.setTimeout(tell));
    for (const event of ['pointerleave', 'blur']) thing.addEventListener(event, forget);
  }

  map.addEventListener('load', () => light && void prepare());
  window.setInterval(() => {
    if (still() && (stage === 'power' || stage === 'sleep')) paint();
  }, 20_000);

  return {
    show(next: Stage): void {
      const again = stage === 'restart' && next === 'boot';
      stage = next;
      stageAt = performance.now();
      cancelAnimationFrame(frame);
      camera.rest();
      const shown = next === 'power' || (next === 'boot' && !again) || next === 'waking' || LEAVING.includes(next);
      if (next === 'boot') visitor = desk.name;
      desk.show(next === 'power');
      stray.show(next === 'power' && MONITOR_SHOWN.matches, next === 'boot' && !again);
      written = '';
      turn = 0;
      say();
      room.style.visibility = '';
      if (shown) start();
      else if (next === 'desktop') window.setTimeout(() => whenIdle(start), LATER_MS);
      if (next === 'power' || LEAVING.includes(next)) paint();
      if (still()) return;

      if (next === 'power') {
        whenIdle(preparePost);
        window.setTimeout(() => {
          if (stage !== 'power') return;
          sound.prepare('keys');
          desk.prepare();
        }, KEYS_MS);
      }
      if (next === 'boot') {
        preparePost();
        const kilobytes = loadedKilobytes();
        if (again) return restart(kilobytes);
        camera.enter(find('.boot .tube'), (ms) => {
          if (room.style.visibility) return;
          post?.draw(ms, kilobytes);
          stray.lead(ms);
          // Kameranya sudah di dalam layar: ruangannya tidak perlu digambar lagi.
          if (ms < ENTER_MS) return;
          room.style.visibility = 'hidden';
          cancelAnimationFrame(frame);
        });
      } else if (next === 'waking') {
        camera.enter(find('.rouse .tube'));
      } else if (LEAVING.includes(next)) {
        camera.leave(find(`[data-screen="${next}"] .tube`));
      }
      if (shown) frame = requestAnimationFrame(step);
    },

    /** Nama yang diketik sebelum menyala, atau kosong. */
    get visitor(): string {
      return visitor;
    },

    /** Cuaca di jendela berganti sedikit demi sedikit. */
    setWeather(next: Weather): void {
      const now = performance.now();
      before = weather(now);
      // Selama jendelanya belum tergambar, tidak ada yang perlu diperhalus.
      skyAt = scenery ? now : -Infinity;
      sky = next;
      paint();
    },

    /** Cahaya di poster sekarang, supaya kertas yang terbang tidak tiba-tiba terang. */
    posterLight(): Color {
      const now = performance.now();
      if (!light) return [1, 1, 1];
      return lightOn(tall ? POSTER_ABOVE : POSTER, indoors(suited(now)), { lamp: lamp(now), screen: screen(now) });
    },
  };
}
