import { createRipples, type Ripples } from '../lib/ripples';
import { createShader, NOISE, type Shader } from './shader';

/** Lebar satu kotak riak, dalam piksel CSS. */
const CELL = 5;
/** Saat kartunya mendarat di air. Sama dengan animasi `land` di aero.css. */
const LANDING_MS = 420;

// Foto air dibelokkan oleh kemiringan riak dan ayunan pelan, lalu lereng yang menghadap cahaya
// dibuat lebih terang.
const FRAGMENT = `
precision highp float;
uniform highp sampler2D photo;
uniform highp sampler2D heights;
uniform vec2 size;
uniform vec2 cell;
uniform vec2 cover;
uniform float time;
out vec4 color;
${NOISE}
void main() {
  vec2 uv = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size;
  vec2 slope = vec2(
    texture(heights, uv - vec2(cell.x, 0)).r - texture(heights, uv + vec2(cell.x, 0)).r,
    texture(heights, uv - vec2(0, cell.y)).r - texture(heights, uv + vec2(0, cell.y)).r
  );
  vec2 p = uv * size / size.y * 3.2;
  vec2 sway = vec2(noise(p + vec2(time * 0.3, 4.0)), noise(p + vec2(9.0, -time * 0.26))) - 0.5;
  vec2 at = (uv - 0.5) * cover + 0.5 + sway * 0.022 + slope * 0.11;
  float light = dot(slope, vec2(0.55, 0.83));
  vec3 water = texture(photo, at).rgb * exp(min(light, 0.0) * 0.95);
  color = vec4(water + (1.0 - exp(-max(light, 0.0) * 1.1)) * vec3(0.62, 0.86, 0.9), 1.0);
}`;

/** Air di jendela Kontak: bergoyang pelan, beriak saat disentuh dan saat kartunya mendarat. */
export function setupWater(pool: HTMLElement): void {
  const canvas = pool.querySelector('canvas');
  const card = pool.querySelector<HTMLElement>('[data-floating]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!canvas) return;

  let shader: Promise<Shader | null> | undefined;
  let water: Ripples | undefined;
  let photoRatio = 1;
  let frame = 0;
  let landing: number | undefined;
  let visible = false;

  /** Fotonya sama dengan latar CSS, yang tetap tampil jika WebGL tidak ada. */
  async function prepare(): Promise<Shader | null> {
    const url = /url\("(.+?)"\)/.exec(getComputedStyle(pool).backgroundImage)?.[1];
    if (!url) return null;
    const photo = new Image();
    photo.src = url;
    await photo.decode();
    photoRatio = photo.naturalWidth / photo.naturalHeight;
    const created = createShader(canvas!, FRAGMENT);
    created?.image('photo', photo);
    return created;
  }

  function fit(shader: Shader): void {
    const { width, height } = pool.getBoundingClientRect();
    const density = Math.min(window.devicePixelRatio, 1.5);
    const size = [Math.round(width * density), Math.round(height * density)] as const;
    if (canvas!.width === size[0] && canvas!.height === size[1] && water) return;
    [canvas!.width, canvas!.height] = size;
    water = createRipples(Math.ceil(width / CELL), Math.ceil(height / CELL));
    const ratio = width / height;
    // Sedikit diperbesar, supaya tepi foto tidak ikut terbawa ayunan.
    shader.set('cover', 0.94 * Math.min(1, ratio / photoRatio), 0.94 * Math.min(1, photoRatio / ratio));
    shader.set('size', ...size);
    shader.set('cell', 1 / water.columns, 1 / water.rows);
  }

  function start(shader: Shader): void {
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      // Ayunan pelan cukup 30 gambar per detik, riak perlu 60.
      if (now - last < (water?.calm ? 32 : 15)) return;
      last = now;
      fit(shader);
      water!.step();
      shader.set('time', now / 1000);
      shader.field('heights', water!.columns, water!.rows, water!.heights);
      shader.draw();
      canvas!.hidden = false;
    };
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  }

  function stop(): void {
    cancelAnimationFrame(frame);
    window.clearTimeout(landing);
  }

  /** Riak berbentuk kartu, dari keempat sisinya. */
  function land(): void {
    if (!card || !water) return;
    const [outer, inner] = [pool.getBoundingClientRect(), card.getBoundingClientRect()];
    const spot = (x: number, y: number) =>
      water!.drop((x - outer.left) / outer.width, (y - outer.top) / outer.height, 4, 0.11);
    // Rapat, supaya riaknya satu garis utuh.
    for (let part = 0; part <= 1; part += CELL / inner.width) {
      for (const y of [inner.top, inner.bottom]) spot(inner.left + inner.width * part, y);
      for (const x of [inner.left, inner.right]) spot(x, inner.top + inner.height * part);
    }
  }

  /** Dibuat sekali. Butuh sekitar 0,2 detik, dan selama itu halaman tidak bergerak. */
  const load = () => (shader ??= prepare().catch(() => null));

  async function update(): Promise<void> {
    if (!visible || reducedMotion.matches) {
      stop();
      if (reducedMotion.matches) canvas!.hidden = true;
      return;
    }
    window.clearTimeout(landing);
    landing = window.setTimeout(land, LANDING_MS);
    const ready = await load();
    if (ready && visible) start(ready);
  }

  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    void update();
  }).observe(pool);
  reducedMotion.addEventListener('change', () => void update());

  // Disiapkan selama kursor tunggu, sebelum jendelanya muncul.
  const id = pool.closest<HTMLElement>('[data-window]')?.dataset.window;
  document.addEventListener('click', ({ target }) => {
    const opens = target instanceof Element && target.closest(`[data-open="${id}"], [data-switch="${id}"]`);
    if (opens && !reducedMotion.matches) void load();
  });

  let [lastX, lastY] = [0, 0];
  function touch(event: PointerEvent, radius: number, strength: number): void {
    const { left, top, width, height } = pool.getBoundingClientRect();
    water?.drop((event.clientX - left) / width, (event.clientY - top) / height, radius, strength);
    [lastX, lastY] = [event.clientX, event.clientY];
  }
  pool.addEventListener('pointerdown', (event) => touch(event, 4.5, 1));
  pool.addEventListener('pointermove', (event) => {
    const moved = Math.hypot(event.clientX - lastX, event.clientY - lastY);
    if (moved > 6) touch(event, 3, Math.min(0.32, moved / 60));
  });
}
