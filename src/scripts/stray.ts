import { ENTER_MS } from '../lib/camera';
import type { Color } from '../lib/daylight';
import { AWAY_S, bodyAt, HOME_S, LENGTH, OUT_S, placeAt, POND, speedAt, TRIP_S, type Slice } from '../lib/stray';

/** Kanvasnya, dalam piksel foto meja. Cukup untuk ikannya, bayangannya, dan percikannya. */
const WIDTH = 640;
const HEIGHT = 560;
/** Sejak layar Power tampil sampai ia melompat keluar. */
const SOON_MS = 2600;
/** Selama ini ia kembali ke sampulnya begitu komputernya dinyalakan. */
const DIVE_MS = 480;
/** Yang diklik di dekatnya membuatnya kabur, dan sejauh apa. */
const SCARE = 280;
const FAR_LEFT = Math.PI - 0.3;
/** Airnya mulai terlihat sebelum ia keluar, dan hilang sesudah ia masuk. Dalam detik. */
const WET_S = 0.9;
/** Lebar terbesar kanvas di dalam tabungnya. Kameranya sudah sibuk, jadi gambarnya jangan berat. */
const AHEAD_MOST = 960;

/** Setetes air yang terlempar, dalam piksel foto. */
interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
}

interface Pose {
  slices: Slice[];
  /** Panjang badannya di kanvas. */
  length: number;
}

interface Options {
  still: () => boolean;
  /** Cahaya ruangan yang jatuh ke badannya sekarang. */
  light: () => Color;
  /** Bunyi menembus air. */
  dip: () => void;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Seekor ikan badut yang tinggal di sampul CD di atas meja. Jendela sampulnya menjadi air, ia melompat keluar, menunggu
 * di sebelah tombol daya, berputar di depan casing, lalu pulang. Sampulnya yang diketuk memanggilnya lebih cepat.
 */
export function setupStray(room: HTMLElement, tube: HTMLElement, { still, light, dip }: Options) {
  const canvas = room.querySelector<HTMLCanvasElement>('.stray')!;
  const pond = room.querySelector<HTMLElement>('.pond')!;
  const sleeve = room.querySelector<HTMLButtonElement>('.sleeve')!;
  const ahead = document.createElement('canvas');
  ahead.className = 'stray-ahead';
  ahead.setAttribute('aria-hidden', 'true');
  const [body, lit] = [document.createElement('canvas'), document.createElement('canvas')];
  let skin: HTMLImageElement | undefined;
  let frame = 0;
  let soon: number | undefined;
  let last = 0;
  /** Detik perjalanannya (di bawah 0: airnya baru terlihat), dan sisa detik kagetnya. */
  let [at, scared, phase, heading] = [0, 0, 0, Math.PI];
  let here = placeAt(0);
  let drops: Drop[] = [];

  /** Badannya di kanvas sendiri yang pas seukurannya, diwarnai cahaya di sekelilingnya. */
  function dress({ slices, length }: Pose, color: Color): HTMLCanvasElement {
    const [width, height] = [Math.ceil((length * 1.3) / 16) * 16, Math.ceil(length / 16) * 16];
    const [raw, out] = [body.getContext('2d')!, lit.getContext('2d')!];
    for (const [each, ink] of [
      [body, raw],
      [lit, out],
    ] as const) {
      if (each.width !== width || each.height !== height) [each.width, each.height] = [width, height];
      ink.setTransform(1, 0, 0, 1, 0, 0);
      ink.clearRect(0, 0, width, height);
    }
    const { naturalWidth: w, naturalHeight: h } = skin!;
    const tall = (length * h) / w;
    for (const { from, to, x, width: wide, tall: scale, light: shade, flipped } of [...slices].sort((a, b) => a.near - b.near)) {
      const [across, high] = [wide * length + 1, tall * scale];
      raw.setTransform(flipped ? -1 : 1, 0, 0, 1, width / 2 + x * length, height / 2);
      raw.drawImage(skin!, from * w, 0, (to - from) * w, h, -across / 2, -high / 2, across, high);
      raw.globalCompositeOperation = 'source-atop';
      raw.fillStyle = `rgb(20 6 0 / ${1 - shade})`;
      raw.fillRect(-across / 2, -high / 2, across, high);
      raw.globalCompositeOperation = 'source-over';
    }
    // Punggungnya terang, perutnya teduh.
    raw.setTransform(1, 0, 0, 1, 0, 0);
    raw.globalCompositeOperation = 'source-atop';
    const round = raw.createLinearGradient(0, (height - tall) / 2, 0, (height + tall) / 2);
    round.addColorStop(0.1, 'rgb(255 250 230 / 0.22)');
    round.addColorStop(0.42, 'rgb(255 250 230 / 0)');
    round.addColorStop(0.95, 'rgb(20 6 20 / 0.42)');
    raw.fillStyle = round;
    raw.fillRect(0, 0, width, height);
    raw.globalCompositeOperation = 'source-over';

    out.drawImage(body, 0, 0);
    out.globalCompositeOperation = 'multiply';
    out.fillStyle = `rgb(${color.map((one) => Math.round(clamp(one) * 255)).join(' ')})`;
    out.fillRect(0, 0, width, height);
    out.globalCompositeOperation = 'destination-in';
    out.drawImage(body, 0, 0);
    out.globalCompositeOperation = 'source-over';
    return lit;
  }

  function fit(target: HTMLCanvasElement, most = Infinity): number {
    const dense = Math.min(window.devicePixelRatio, 2, most / Math.max(1, target.clientWidth));
    const [w, h] = [Math.round(target.clientWidth * dense), Math.round(target.clientHeight * dense)];
    if (target.width !== w || target.height !== h) [target.width, target.height] = [w, h];
    return w;
  }

  /** Di fotonya. `crossing`: sebagian badannya masih di dalam air, jadi terpotong tepi jendela sampulnya. */
  function paint(crossing: boolean, swing: number, turn: number, pitch: number, size: number): void {
    const ink = canvas.getContext('2d')!;
    const w = fit(canvas);
    if (!w) return;
    const h = canvas.height;
    const k = w / WIDTH;
    const [left, top] = [here.x - WIDTH / 2, here.y - HEIGHT / 2];
    canvas.style.transform = `translate(calc(${left.toFixed(1)} * var(--k)), calc(${top.toFixed(1)} * var(--k)))`;
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, w, h);
    const [px, py, rx, ry] = [(POND.x - left) * k, (POND.y - top) * k, POND.wide * k, POND.tall * k];

    const picture = dress({ slices: bodyAt(heading, phase, swing, turn), length: LENGTH * size * k }, light());
    ink.save();
    if (crossing) {
      ink.beginPath();
      ink.ellipse(px, py, rx, ry, 0, 0, Math.PI);
      ink.lineTo(px - rx, py - 4 * h);
      ink.lineTo(px + rx, py - 4 * h);
      ink.clip();
    } else {
      ink.shadowColor = 'rgb(12 8 4 / 0.36)';
      ink.shadowBlur = 30 * k;
      ink.shadowOffsetX = 30 * k;
      ink.shadowOffsetY = 44 * k;
    }
    ink.translate(w / 2, h / 2);
    ink.rotate(pitch);
    ink.drawImage(picture, -picture.width / 2, -picture.height / 2);
    ink.restore();

    for (const { x, y, size: wide, vx, vy } of drops) {
      ink.save();
      ink.translate((x - left) * k, (y - top) * k);
      ink.rotate(Math.atan2(vy, vx));
      const round = ink.createRadialGradient(-wide * 0.3 * k, -wide * 0.3 * k, 0, 0, 0, wide * k);
      round.addColorStop(0, 'rgb(255 255 255 / 0.95)');
      round.addColorStop(0.45, 'rgb(190 232 250 / 0.55)');
      round.addColorStop(1, 'rgb(60 130 170 / 0.75)');
      ink.fillStyle = round;
      ink.beginPath();
      ink.ellipse(0, 0, wide * k * (1 + Math.min(0.7, Math.hypot(vx, vy) / 1400)), wide * k * 0.8, 0, 0, 7);
      ink.fill();
      ink.restore();
    }
  }

  /** Riak di jendela sampulnya, dan percikannya. */
  function splash(): void {
    for (const wait of [0, 160, 340]) {
      const wave = document.createElement('span');
      wave.style.animationDelay = `${wait}ms`;
      wave.addEventListener('animationend', () => wave.remove());
      pond.append(wave);
    }
    drops = Array.from({ length: 13 }, () => {
      const out = Math.random() * 2 - 1;
      return { x: POND.x + out * POND.wide * 0.6, y: POND.y, vx: out * 210, vy: -300 - Math.random() * 420, size: 4 + Math.random() ** 2 * 9 };
    });
    dip();
  }

  function rain(seconds: number): void {
    for (const drop of drops) {
      drop.vy += 1900 * seconds;
      drop.x += drop.vx * seconds;
      drop.y += drop.vy * seconds;
    }
    drops = drops.filter(({ y, vy }) => vy < 0 || y < POND.y + 20);
  }

  function step(now: number): void {
    frame = requestAnimationFrame(step);
    const passed = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    scared = Math.max(0, scared - passed);
    // Kaget hanya mempercepatnya selagi ia bebas berenang.
    const rush = at > OUT_S && at < HOME_S ? 1 + 4.5 * Math.min(1, scared * 1.6) : 1;
    const before = at;
    at += passed * rush;
    if (at > TRIP_S + AWAY_S) at = -WET_S;
    pond.classList.toggle('is-wet', at < OUT_S + 0.5 || (at > HOME_S - WET_S && at < TRIP_S + 0.3));
    for (const when of [0.32, TRIP_S - 0.62]) if (before < when && at >= when) splash();
    rain(passed);
    canvas.hidden = at < 0 || (at > TRIP_S && drops.length === 0);
    if (canvas.hidden) return;

    here = placeAt(at);
    const speed = speedAt(at);
    const fast = Math.hypot(speed.x, speed.y);
    // Menunggu di sebelah tombolnya ia tetap menghadap ke sana. Berbaliknya selalu lewat depan.
    const wanted = fast < 110 || at < OUT_S ? FAR_LEFT : Math.abs(speed.x) < 40 ? heading : speed.x < 0 ? Math.PI : 0;
    const turn = (wanted - heading) * (1 - Math.exp(-passed * rush * 5.5));
    heading += turn;
    phase += passed * (5 + Math.min(9, fast / 60) + scared * 14);
    const crossing = at < OUT_S || at > HOME_S;
    const climb = fast < 110 ? 0 : Math.atan2(speed.y, Math.abs(speed.x)) * (crossing ? 1 : 0.8);
    paint(crossing, 0.3 + Math.min(0.35, fast / 1600), Math.max(-0.9, Math.min(0.9, passed ? turn / passed / 6 : 0)), Math.cos(heading) < 0 ? -climb : climb, here.near);
  }

  /** Melompat pulang ke dalam sampulnya. */
  function dive(): void {
    const [from, began, facing] = [here, performance.now(), heading];
    const target = from.x < POND.x ? 0 : Math.PI;
    const [over, end] = [Math.min(from.y, POND.y - 330) - 60, POND.y + LENGTH * 0.62];
    pond.classList.add('is-wet');
    let [splashed, then] = [false, began];
    const run = (now: number) => {
      const t = clamp((now - began) / DIVE_MS);
      const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      here = { x: a * from.x + (b + c) * POND.x, y: a * from.y + b * over + c * end, near: from.near + (1 - from.near) * t };
      const [vx, vy] = [2 * (1 - t) * (POND.x - from.x), 2 * (1 - t) * (over - from.y) + 2 * t * (end - over)];
      heading = facing + (target - facing) * clamp(t * 3);
      phase += 0.42;
      const climb = Math.atan2(vy, Math.abs(vx) + 1);
      if (!splashed && here.y > POND.y - LENGTH * 0.45 && vy > 0) {
        splashed = true;
        splash();
      }
      rain(Math.min(0.05, (now - then) / 1000));
      then = now;
      paint(t > 0.6, 0.6, 0, (Math.cos(heading) < 0 ? -climb : climb) * clamp(t * 4), here.near);
      if (t < 1) frame = requestAnimationFrame(run);
      else {
        canvas.hidden = true;
        pond.classList.remove('is-wet');
      }
    };
    frame = requestAnimationFrame(run);
  }

  async function begin(): Promise<void> {
    if (!skin) {
      const image = new Image();
      image.src = canvas.dataset.fish!;
      await image.decode();
      skin = image;
    }
    if (document.body.dataset.stage !== 'power' || still() || frame) return;
    [at, last, scared, heading, drops] = [-WET_S, 0, 0, FAR_LEFT, []];
    frame = requestAnimationFrame(step);
  }
  const call = () => void begin().catch(() => undefined);

  sleeve.addEventListener('click', () => {
    if (!frame) call();
    else if (at > TRIP_S + 0.5) at = -WET_S;
  });

  room.addEventListener('pointerdown', ({ clientX, clientY }) => {
    if (canvas.hidden || !frame) return;
    const box = canvas.getBoundingClientRect();
    const away = Math.hypot(clientX - box.left - box.width / 2, clientY - box.top - box.height / 2);
    if (away < (SCARE / WIDTH) * box.width) scared = 1.1;
  });

  return {
    /** `true` selama layar Power tampil. `lit`: komputernya baru dinyalakan. */
    show(on: boolean, started: boolean): void {
      window.clearTimeout(soon);
      cancelAnimationFrame(frame);
      frame = 0;
      ahead.remove();
      sleeve.hidden = !on || still();
      if (!started) pond.classList.remove('is-wet');
      if (on && !still()) {
        canvas.hidden = true;
        soon = window.setTimeout(call, SOON_MS);
      } else if (started && skin && !still()) {
        if (!canvas.hidden) dive();
        tube.append(ahead);
      } else canvas.hidden = true;
    },

    /** Di dalam tabungnya, di depan kamera yang menyusulnya. `ms` sejak tombolnya ditekan. */
    lead(ms: number): void {
      if (!skin || !ahead.isConnected) return;
      // Baru sesudah yang di fotonya habis, supaya tidak pernah ada dua.
      const share = (ms - DIVE_MS) / (ENTER_MS - 120 - DIVE_MS);
      if (share >= 1) {
        ahead.remove();
        return;
      }
      const w = fit(ahead, AHEAD_MOST);
      if (share <= 0 || !w) return;
      const h = ahead.height;
      const [gone, ink] = [share * share, ahead.getContext('2d')!];
      ink.setTransform(1, 0, 0, 1, 0, 0);
      ink.clearRect(0, 0, w, h);
      const pose = { slices: bodyAt(-0.35 - 0.75 * share, ms / 62, 0.62), length: w * (0.36 - 0.27 * gone) };
      const picture = dress(pose, [0.8, 0.95, 1]);
      ink.globalAlpha = Math.min(1, share * 7, (1 - share) * 5);
      ink.translate(w * (0.24 + 0.34 * share), h * (0.64 - 0.16 * share));
      ink.rotate(-0.16 * (1 - share));
      ink.drawImage(picture, -picture.width / 2, -picture.height / 2);
    },
  };
}
