import { createPulse } from '../lib/beat';
import { COVERS } from '../lib/covers';
import { bands, clock, evenly, fall, TRACKS } from '../lib/music';
import { setupBeat } from './beat';
import { createMetro, TURN } from './metro';
import { setupMusicPages } from './music-pages';
import { onPhone } from './on-phone';
import { createShaderSoon, NOISE, type Shader } from './shader';
import { setupSongSearch } from './song-search';
import type { Sound } from './sound';

const BANDS = 40;
const MINI = 9;

// Dua tampilan lain, selain panggung Metro (scripts/metro.ts). Aurora: tirai cahaya di langit foto yang sama dengan layar login, dengan
// pantulannya di danau. Batang: tabung kaca dengan puncak yang jatuh perlahan.
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float time, look, power;
uniform sampler2D photo, heard, peak;
out vec4 color;
${NOISE}

const float SHORE = 0.2;

float band(float x) {
  return texture(heard, vec2(clamp(abs(x), 0.0, 1.0), 0.5)).r;
}

// Satu tirai: tepi bawahnya tajam dan berombak, sinarnya memudar ke atas.
vec3 curtain(vec2 p, float layer) {
  float t = time * 0.12 + layer * 9.7;
  float x = p.x + 0.16 * sin(p.x * 2.6 + t * 1.7) + 0.05 * sin(p.x * 7.0 - t * 2.3 + p.y * 2.0);
  float sound = band(abs(x * 0.82 + 0.1 * layer));
  float base = 0.16 + 0.1 * layer + 0.13 * noise(vec2(x * 1.6 + layer * 5.0, t)) + 0.05 * sin(x * 4.0 + t * 2.0);
  float tall = 0.2 + 0.16 * noise(vec2(x * 3.0, t * 1.3)) + sound * 0.55;
  float y = (p.y - base) / tall;
  float rays = 0.45 + 0.55 * noise(vec2(x * 26.0 + layer * 40.0, t * 1.1));
  rays *= 0.7 + 0.5 * noise(vec2(x * 90.0, t * 2.0));
  float body = smoothstep(-0.16, 0.03, y) * exp(-max(y, 0.0) * 2.3);
  vec3 hue = mix(vec3(0.16, 1.0, 0.62), vec3(0.12, 0.72, 1.0), smoothstep(0.1, 0.9, y));
  hue = mix(hue, vec3(0.62, 0.32, 1.0), smoothstep(0.7, 1.9, y));
  hue = mix(hue, vec3(0.75, 1.0, 0.92), exp(-abs(y) * 9.0) * 0.55);
  return hue * body * rays * (0.22 + 1.5 * sound);
}

vec3 heaven(vec2 uv, float aspect) {
  float wide = size.x / size.y;
  vec2 at = (uv - 0.5) * vec2(min(1.0, wide / 2.0), min(1.0, 2.0 / wide)) + 0.5;
  vec3 night = texture(photo, vec2(at.x, 1.0 - at.y)).rgb;
  // Auroranya di foto diredupkan: yang terlihat tirai yang mengikuti musik.
  float glow = max(0.0, night.g - night.b * 0.75);
  night = (night - vec3(0.35, 0.9, 0.62) * glow) * 0.72;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);
  return max(night, 0.0) + curtain(p, 0.0) + curtain(p * vec2(0.8, 1.0) + vec2(0.3, 0.0), 1.0) * 0.75 + curtain(p * vec2(1.25, 1.0) - vec2(0.2, 0.0), 2.0) * 0.5;
}

vec3 lake(vec2 uv) {
  float aspect = min(size.x / size.y, 2.2) * 0.8;
  if (uv.y > SHORE) {
    vec2 sky = vec2(uv.x, (uv.y - SHORE) / (1.0 - SHORE));
    vec3 c = heaven(sky, aspect);
    // Perbukitan gelap di seberang.
    float hill = 0.035 + 0.035 * noise(vec2(uv.x * 5.0, 3.0)) + 0.012 * noise(vec2(uv.x * 40.0, 8.0));
    return mix(vec3(0.006, 0.02, 0.035), c, smoothstep(hill - 0.004, hill + 0.004, sky.y));
  }
  float down = (SHORE - uv.y) / SHORE;
  float wave = noise(vec2(uv.x * 14.0 / (0.25 + down), down * 34.0 - time * 0.9)) - 0.5;
  vec2 mirror = vec2(uv.x + wave * 0.02 * (0.3 + down), 0.05 + down * 0.62 + wave * 0.05 * down);
  return heaven(mirror, aspect) * mix(0.72, 0.4, down) + vec3(0.0, 0.012, 0.03);
}

vec3 tubes(vec2 uv) {
  const float FLOOR = 0.24;
  float count = size.x < 700.0 ? 20.0 : 32.0;
  vec2 at = vec2((uv.x - 0.04) / 0.92 * count, (uv.y - FLOOR) / (1.0 - FLOOR) / 0.74);
  float shine = 1.0;
  if (at.y < 0.0) {
    at.y = -at.y * 2.2;
    shine = 0.34 * exp(-at.y * 5.0);
  }
  vec3 back = mix(vec3(0.01, 0.07, 0.17), vec3(0.03, 0.27, 0.5), smoothstep(1.1, 0.0, length((uv - vec2(0.5, FLOOR)) * vec2(1.0, 1.35))));
  back *= uv.y < FLOOR ? 0.62 + 0.25 * smoothstep(FLOOR, 0.0, uv.y) : 1.0;
  if (at.x < 0.0 || at.x > count) return back;
  float i = (floor(at.x) + 0.5) / count, x = fract(at.x) * 2.0 - 1.0;
  // Nada paling tinggi hampir tidak ada di musik ini, jadi tidak ikut digambar.
  float loud = max(0.015, texture(heard, vec2(i * 0.8, 0.5)).r), top = texture(peak, vec2(i * 0.8, 0.5)).r;
  float edge = 0.055 * count / 32.0;
  float side = smoothstep(0.84, 0.76, abs(x));
  vec3 hue = mix(vec3(0.0, 0.42, 0.95), vec3(0.18, 0.95, 0.9), smoothstep(0.0, 0.55, at.y));
  hue = mix(hue, vec3(0.62, 1.0, 0.3), smoothstep(0.5, 1.0, at.y));
  float round = sqrt(max(0.0, 1.0 - x * x / 0.72));
  vec3 tube = hue * (0.42 + 0.72 * round) + vec3(1.0) * smoothstep(0.24, 0.12, abs(x + 0.36)) * 0.5;
  float body = side * smoothstep(loud, loud - 0.012, at.y);
  float cap = side * smoothstep(0.011, 0.006, abs(at.y - top - 0.022));
  float halo = exp(-max(0.0, at.y - loud) * 9.0) * exp(-x * x * 1.6) * loud * 0.32;
  return mix(back + hue * halo * shine, tube, body * shine) + vec3(0.85, 0.97, 1.0) * cap * shine;
}

void main() {
  vec2 uv = gl_FragCoord.xy / size;
  vec3 c = look < 1.5 ? lake(uv) : tubes(uv);
  c = 1.0 - exp(-c * 1.25);
  color = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
}`;

/** Pemutar Musik di jendela `frame`, bersama pemutar kecilnya di bilah tugas. */
export function setupMusic(frame: HTMLElement, sound: Sound, still: () => boolean, store: Storage | null): void {
  const player = frame.querySelector<HTMLElement>('[data-player]')!;
  const urls = JSON.parse(player.dataset.urls!) as string[];
  const stage = player.querySelector<HTMLElement>('[data-player-stage]')!;
  const canvas = player.querySelector<HTMLCanvasElement>('[data-player-view]')!;
  const poster = player.querySelector<HTMLCanvasElement>('[data-player-metro]')!;
  const hint = player.querySelector<HTMLElement>('[data-player-hint]')!;
  const seek = player.querySelector<HTMLInputElement>('[data-music-seek]')!;
  const note = player.querySelector<HTMLElement>('[data-music-note]')!;
  /** Pemutar kecilnya ada di bilah tugas, dan di layar utama HP. */
  const minis = [...document.querySelectorAll<HTMLElement>('[data-mini]')];
  const showMinis = (on: boolean) => minis.forEach((mini) => (mini.hidden = !on));
  const all = (name: string) => document.querySelectorAll<HTMLElement>(`[data-music${name}]`);

  const audio = new Audio();
  audio.preload = 'none';
  let analyser: AnalyserNode | null = null;
  /** Menyamakan kerasnya lagu, sebelum dibaca gambarnya. Setelah itu keras suara pilihan pengunjung. */
  let even: GainNode | null = null;
  let output: GainNode | null = null;
  let context: AudioContext | null = null;
  let current = 0;
  let loaded = -1;
  const passedNow = () => (loaded === current ? audio.currentTime : 0);

  const metro = createMetro(poster);
  const beat = setupBeat(frame, store, {
    /** Papannya berbunyi lewat jalur yang sama dengan lagunya, jadi panggungnya ikut bergerak. */
    begin() {
      audio.pause();
      connect();
      context?.resume().catch(() => undefined);
      return context && analyser ? { context, output: analyser } : null;
    },
    changed: () => wake(),
  });

  /** Dibuat saat pertama diputar: browser baru mengizinkannya setelah ada klik. */
  function connect(): void {
    if (context) return;
    try {
      context = new AudioContext();
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      analyser.maxDecibels = -33;
      even = context.createGain();
      output = context.createGain();
      context.createMediaElementSource(audio).connect(even).connect(analyser).connect(output).connect(context.destination);
    } catch {
      // Tanpa Web Audio lagunya tetap berbunyi, hanya gambarnya yang tidak mengikuti.
      analyser = even = output = null;
    }
    setVolume();
  }

  function setVolume(): void {
    const level = sound.muted ? 0 : sound.level;
    const same = evenly(TRACKS[current]!);
    if (output && even) [output.gain.value, even.gain.value] = [level, same];
    else audio.volume = Math.min(1, level * same);
  }

  function show(): void {
    const track = TRACKS[current]!;
    for (const title of all('-title')) title.textContent = track.title;
    for (const by of all('-by')) by.textContent = track.composer;
    all('-length')[0]!.textContent = clock(track.seconds);
    seek.max = String(track.seconds);
    all('-track').forEach((button, i) => {
      if (i !== current) return button.removeAttribute('aria-current');
      button.setAttribute('aria-current', 'true');
      // Sedang mencari lagu lain.
      if (button.parentElement!.hidden) return;
      // Daftarnya digulir sendiri, tanpa menggeser jendelanya.
      const [row, list] = [button.parentElement!, button.closest('ol')!];
      const top = row.offsetTop - list.offsetTop;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + row.offsetHeight - list.clientHeight;
    });
    const { ink, paper } = COVERS[track.file]!;
    for (const [name, colour] of [['--song-ink', ink], ['--song-paper', paper[1]]] as const) player.style.setProperty(name, colour);
    metro?.dress(current);
    showState();
    showTime();
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.composer });
    }
  }

  function showState(): void {
    const playing = !audio.paused;
    for (const button of document.querySelectorAll<HTMLElement>('[data-music="toggle"]')) {
      button.toggleAttribute('data-playing', playing);
      button.setAttribute('aria-label', (playing ? button.dataset.pause : button.dataset.play)!);
    }
    player.toggleAttribute('data-playing', playing);
    if (playing) showMinis(true);
  }

  function showTime(): void {
    const at = passedNow();
    all('-passed')[0]!.textContent = clock(at);
    if (document.activeElement !== seek || !seek.matches(':active')) seek.value = String(Math.floor(at));
    seek.style.setProperty('--level', String(Number(seek.value) / Number(seek.max)));
    seek.setAttribute('aria-valuetext', clock(at));
  }

  function play(): void {
    beat.stop();
    connect();
    context?.resume().catch(() => undefined);
    setVolume();
    note.textContent = '';
    if (loaded !== current) {
      audio.src = urls[current]!;
      loaded = current;
      setVolume();
    }
    audio.play().catch((error: DOMException) => {
      // Dibatalkan karena lagunya diganti atau dijeda bukan kesalahan.
      if (error.name === 'AbortError') return;
      loaded = -1;
      // Walau gagal, browser masih menganggapnya sedang diputar.
      audio.pause();
      note.textContent = player.dataset.failed!;
      showState();
    });
  }

  function choose(i: number, start: boolean): void {
    current = (i + TRACKS.length) % TRACKS.length;
    audio.pause();
    if (start) play();
    show();
    wake();
  }

  const actions: Record<string, () => void> = {
    toggle: () => (audio.paused ? play() : audio.pause()),
    next: () => choose(current + 1, !audio.paused),
    // Di tengah lagu kembali ke awal dulu, seperti pemutar musik lain.
    previous: () => (audio.currentTime > 4 && loaded === current ? void (audio.currentTime = 0) : choose(current - 1, !audio.paused)),
  };
  setupSongSearch(player);
  setupMusicPages(frame);
  document.addEventListener('click', ({ target }) => {
    if (!(target instanceof Element)) return;
    const action = target.closest<HTMLElement>('[data-music]')?.dataset.music;
    if (action) actions[action]?.();
    const track = target.closest<HTMLElement>('[data-music-track]')?.dataset.musicTrack;
    if (track !== undefined) choose(Number(track), true);
  });
  seek.addEventListener('input', () => {
    if (loaded === current) audio.currentTime = Number(seek.value);
    showTime();
  });
  audio.addEventListener('timeupdate', showTime);
  for (const name of ['play', 'pause'] as const) {
    audio.addEventListener(name, () => {
      showState();
      wake();
    });
  }
  audio.addEventListener('ended', () => choose(current + 1, current + 1 < TRACKS.length));
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('nexttrack', actions.next!);
    navigator.mediaSession.setActionHandler('previoustrack', actions.previous!);
  }
  sound.watch(setVolume);
  // Komputernya tidur: lagunya ikut berhenti, dan tersambung lagi saat bangun.
  let resumes: (() => void) | undefined;
  document.addEventListener('computer-sleep', () => {
    resumes = beat.playing ? beat.start : audio.paused ? undefined : play;
    audio.pause();
    beat.stop();
  });
  document.addEventListener('computer-wake', () => {
    resumes?.();
    resumes = undefined;
  });
  frame.addEventListener('window-close', () => {
    audio.pause();
    beat.stop();
    showMinis(false);
  });

  // Gambarnya.
  const level = new Float32Array(BANDS);
  const peaks = new Float32Array(BANDS);
  let spectrum = new Uint8Array(1024);
  let shader: Shader | null = null;
  let look = 0;
  let [frameId, last, began] = [0, 0, performance.now()];
  const pulse = createPulse();
  /** Putaran tangan pada piringannya, dalam detik lagu. Dipakai selama lagunya belum dimuat. */
  let loose = 0;

  const sounding = () => !audio.paused || beat.playing;

  function listen(passed: number, now: number): void {
    if (analyser && sounding()) {
      if (spectrum.length !== analyser.frequencyBinCount) spectrum = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(spectrum);
    } else spectrum.fill(0);
    bands(spectrum, BANDS).forEach((loud, i) => {
      level[i] = fall(level[i]!, loud, passed * 1.6);
      peaks[i] = fall(peaks[i]!, level[i]!, passed * 0.16);
    });
    // Nada paling rendah dibaca langsung dari spektrumnya: di sana bas drumnya.
    const strike = pulse((spectrum[2]! + spectrum[3]! + spectrum[4]!) / 765, now);
    if (strike && look === 0) metro?.hit(strike);
  }

  function drawMini(mini: HTMLElement): void {
    const miniBars = mini.querySelector('canvas')!;
    const pen = miniBars.getContext('2d')!;
    const { width, height } = miniBars;
    pen.clearRect(0, 0, width, height);
    const step = width / MINI;
    const paint = pen.createLinearGradient(0, 0, 0, height);
    paint.addColorStop(0, '#e6ffb0');
    paint.addColorStop(0.45, '#8df05a');
    paint.addColorStop(1, '#2fb4ea');
    pen.fillStyle = paint;
    for (let i = 0; i < MINI; i++) {
      const tall = Math.max(3, level[Math.floor((i + 0.5) * (BANDS / MINI) * 0.86)]! * height);
      pen.fillRect(i * step + 1, height - tall, step - 2, tall);
    }
  }

  /** Saat diam pun kotanya bernapas pelan. */
  const calm = new Float32Array(BANDS);

  function draw(now: number): void {
    if (frame.hidden || !stage.clientWidth) return;
    const time = still() ? 8000 : now - began;
    if (look === 0) {
      level.forEach((loud, i) => (calm[i] = Math.max(loud, 0.13 + 0.07 * Math.sin(time / 900 + i * 0.55) + 0.04 * Math.sin(time / 430 - i * 1.3))));
      metro?.draw(time, calm, (loaded === current ? audio.currentTime : 0) + loose, sounding());
      return;
    }
    if (!shader) return;
    const ratio = Math.min(window.devicePixelRatio, 1.25);
    const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    shader.field('heard', BANDS, 1, level);
    shader.field('peak', BANDS, 1, peaks);
    shader.set('size', w, h);
    shader.set('time', time / 1000);
    shader.set('look', look);
    shader.draw();
  }

  function run(now: number): void {
    const passed = Math.min(60, now - (last || now));
    last = now;
    if (still()) level.forEach((_, i) => (level[i] = sounding() ? 0.3 + 0.2 * Math.sin(i * 1.3) : 0.12));
    else listen(passed, now);
    draw(now);
    minis.forEach((mini) => mini.offsetParent && drawMini(mini));
    const resting = !sounding() && Math.max(...level) < 0.01;
    frameId = still() || (frame.hidden && resting) ? 0 : requestAnimationFrame(run);
  }

  function wake(): void {
    if (frameId) return;
    last = 0;
    frameId = requestAnimationFrame(run);
  }

  const looks = [...frame.querySelectorAll<HTMLElement>('[data-music-look]')];
  looks.forEach((button, i) =>
    button.addEventListener('click', () => {
      look = i;
      player.dataset.look = String(i);
      looks.forEach((other, n) => other.setAttribute('aria-pressed', String(n === i)));
      poster.hidden = i > 0;
      canvas.hidden = i === 0;
      if (i > 0) paintGlass().catch(() => undefined);
      wake();
    }),
  );
  frame.addEventListener('window-show', wake);

  // Panggungnya bisa disentuh: piringannya diputar untuk mencari bagian lagu, di tempat lain muncul ledakan bentuk.
  const spot = ({ clientX, clientY }: MouseEvent) => {
    const box = poster.getBoundingClientRect();
    return [clientX - box.left, clientY - box.top] as const;
  };
  let grip: { angle: number; moved: number; resume: boolean } | null = null;
  poster.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    hint.hidden = true;
    const [x, y] = spot(event);
    const angle = metro?.angle(x, y) ?? null;
    if (angle === null) {
      metro?.burst(x, y);
      wake();
      return;
    }
    grip = { angle, moved: 0, resume: false };
    poster.setPointerCapture(event.pointerId);
  });
  poster.addEventListener('pointermove', (event) => {
    const [x, y] = spot(event);
    if (!grip) {
      metro?.point(x, y);
      poster.toggleAttribute('data-grab', (metro?.angle(x, y) ?? null) !== null);
      if (still()) wake();
      return;
    }
    const angle = metro!.angle(x, y);
    // Tangannya boleh keluar dari piringan, asal kembali lagi.
    if (angle === null) return;
    const turned = Math.atan2(Math.sin(angle - grip.angle), Math.cos(angle - grip.angle));
    grip.angle = angle;
    grip.moved += Math.abs(turned);
    if (grip.moved < 0.08) return;
    const seconds = (turned / (2 * Math.PI)) * TURN;
    if (loaded === current && audio.duration) {
      if (!audio.paused) {
        grip.resume = true;
        audio.pause();
      }
      audio.currentTime = Math.min(audio.duration - 0.2, Math.max(0, audio.currentTime + seconds));
      showTime();
    } else loose += seconds;
    wake();
  });
  const release = () => {
    if (!grip) return;
    const { moved, resume } = grip;
    grip = null;
    // Ditekan tanpa diputar: sama dengan tombol putar.
    if (moved < 0.08) actions.toggle!();
    else if (resume) play();
  };
  poster.addEventListener('pointerup', release);
  poster.addEventListener('pointercancel', () => {
    if (grip) grip.moved = 1;
    release();
  });
  poster.addEventListener('pointerleave', () => metro?.point(null));

  const fit = () => {
    if (!stage.clientWidth) return;
    metro?.resize(stage.clientWidth, stage.clientHeight, onPhone.matches);
    draw(performance.now());
  };
  new ResizeObserver(fit).observe(stage);

  // Aurora dan batang nada baru disiapkan saat pertama dipilih.
  let glass: Promise<void> | null = null;
  function paintGlass(): Promise<void> {
    return (glass ??= (async () => {
      const photo = new Image();
      photo.src = player.dataset.photo!;
      const [made] = await Promise.all([createShaderSoon(canvas, FRAGMENT), photo.decode()]);
      if (!made) return;
      made.image('photo', photo);
      shader = made;
      wake();
    })());
  }
  audio.addEventListener('timeupdate', () => still() && wake());
  show();
  fit();
  wake();
}
