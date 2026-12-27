import { copies, fill, history, outline, rainbow, stampPath, type Mirror, type Shape, type Spot, type Stamp, type Tool } from '../lib/paint';

const STEPS = 24;
/** Titik kertas untuk sekali tekan tombol panah. */
const NUDGE = 12;
const ARROWS: Record<string, Spot> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
/** `share` di bawah 0 ke hitam, di atas 0 ke putih. */
const shade = (colour: string, share: number) => `color-mix(in srgb, ${share < 0 ? '#000' : '#fff'} ${Math.abs(share) * 100}%, ${colour})`;
/** Lebar kuasnya di layar dibanding penggesernya. */
const REACH: Record<Tool, number> = { gel: 1, brush: 1, marker: 1.5, rainbow: 1, shape: 1, spray: 2.2, stamp: 3.2, eraser: 1.4, fill: 0, picker: 0 };
/** Tetap terlihat rapi walau digores cepat: potongan pelangi sepanjang ini. */
const CHUNK = 7;

/** Aplikasi Lukis di jendela `frame`. `useAsWallpaper` memasang gambarnya sebagai latar desktop. */
export function setupPaint(frame: HTMLElement, useAsWallpaper: (url: string) => void): void {
  const app = frame.querySelector<HTMLElement>('[data-paint]')!;
  const find = <T extends HTMLElement = HTMLElement>(name: string) => app.querySelector<T>(`[data-paint-${name}]`)!;
  const [desk, paper, cross] = [find('desk'), find<HTMLCanvasElement>('paper'), find('cross')];
  const dot = find('dot');
  const [size, mix] = [find<HTMLInputElement>('size'), find<HTMLInputElement>('mix')];
  const tools = [...app.querySelectorAll<HTMLElement>('[data-paint-tool]')];
  const wells = [...app.querySelectorAll<HTMLElement>('[data-paint-colour]')];
  const pen = paper.getContext('2d', { willReadFrequently: true })!;
  /** Gambarnya sebelum goresan yang sedang dibuat. */
  const before = document.createElement('canvas');
  const steps = history<ImageData>(STEPS);

  const mirrors = [...app.querySelectorAll<HTMLElement>('[data-paint-mirror]')];
  const kinds = [...app.querySelectorAll<HTMLElement>('[data-paint-kinds]')];

  let tool: Tool = 'gel';
  let shape: Shape = 'line';
  let stamp: Stamp = 'star';
  let mirror: Mirror = 1;
  /** Alat gambar yang terakhir dipakai. Kembali ke sini setelah pipet, atau setelah memilih warna selagi menghapus. */
  let drawer: Tool = 'gel';
  let colour = mix.value;
  let stroke: Spot[] = [];
  let hand: Spot = { x: 0, y: 0 };

  function blank(): void {
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, paper.width, paper.height);
  }

  function keep(): void {
    steps.push(pen.getImageData(0, 0, paper.width, paper.height));
    showSteps();
  }

  function showSteps(): void {
    frame.querySelector<HTMLButtonElement>('[data-paint-do="undo"]')!.disabled = !steps.canUndo;
    frame.querySelector<HTMLButtonElement>('[data-paint-do="redo"]')!.disabled = !steps.canRedo;
  }

  const twins = () => copies(mirror, paper.width, paper.height);

  /** Semua garisnya sekali gores, jadi tiruannya menyatu di tempat bertemu. `sharp`: sudutnya tidak dihaluskan. */
  function trace(lines: Spot[][], width: number, style: string, dx = 0, dy = 0, sharp = false): void {
    pen.beginPath();
    pen.lineCap = pen.lineJoin = 'round';
    pen.lineWidth = width;
    pen.strokeStyle = style;
    for (const twin of twins()) {
      for (const line of lines) {
        const points = line.map(twin);
        pen.moveTo(points[0]!.x + dx, points[0]!.y + dy);
        for (let i = 1; i < points.length - 1; i++) {
          const [a, b] = [points[i]!, points[i + 1]!];
          if (sharp) pen.lineTo(a.x + dx, a.y + dy);
          else pen.quadraticCurveTo(a.x + dx, a.y + dy, (a.x + b.x) / 2 + dx, (a.y + b.y) / 2 + dy);
        }
        const end = points.at(-1)!;
        pen.lineTo(end.x + dx, end.y + dy + (points.length === 1 ? 0.01 : 0));
      }
    }
    pen.stroke();
  }

  function withShadow(width: number, paint: () => void): void {
    pen.save();
    pen.shadowColor = 'rgb(3 30 66 / .35)';
    pen.shadowBlur = width * 0.3;
    pen.shadowOffsetY = width * 0.14;
    paint();
    pen.restore();
  }

  /** Tabung gel: tepi gelap, badan, cahaya yang menembus dari bawah, lalu kilap di atasnya. */
  function tube(lines: Spot[][], width: number, sharp = false): void {
    withShadow(width, () => trace(lines, width, shade(colour, -0.38), 0, 0, sharp));
    trace(lines, width * 0.86, colour, 0, 0, sharp);
    trace(lines, width * 0.5, shade(colour, 0.28), 0, width * 0.13, sharp);
    trace(lines, width * 0.2, 'rgb(255 255 255 / .82)', -width * 0.05, -width * 0.2, sharp);
  }

  /** Tabung gel yang warnanya berputar sepanjang goresannya. */
  function band(width: number): void {
    const pieces: { line: Spot[]; hue: string }[] = [];
    let along = 0;
    let line: Spot[] = [stroke[0]!];
    stroke.forEach((spot, i) => {
      const last = stroke[i - 1];
      if (last) {
        along += Math.hypot(spot.x - last.x, spot.y - last.y);
        line.push(spot);
      }
      if (i < stroke.length - 1 && Math.hypot(spot.x - line[0]!.x, spot.y - line[0]!.y) < CHUNK) return;
      pieces.push({ line, hue: rainbow(along, paper.width * 0.55) });
      line = [spot];
    });
    withShadow(width, () => trace([stroke], width, 'rgb(40 30 90)', 0, 0, true));
    for (const { line, hue } of pieces) trace([line], width, shade(hue, -0.34), 0, 0, true);
    for (const { line, hue } of pieces) trace([line], width * 0.86, hue, 0, 0, true);
    for (const { line, hue } of pieces) trace([line], width * 0.5, shade(hue, 0.3), 0, width * 0.13, true);
    trace([stroke], width * 0.2, 'rgb(255 255 255 / .82)', -width * 0.05, -width * 0.2, true);
  }

  /** Cap gel yang tebal. Ditarik keluar supaya lebih besar, dan ikut berputar. */
  function press(width: number): void {
    const [from, to] = [stroke[0]!, stroke.at(-1)!];
    const pull = Math.hypot(to.x - from.x, to.y - from.y);
    const size = Math.max(width * 1.6, pull);
    const lean = pull > width ? Math.atan2(to.x - from.x, from.y - to.y) : 0;
    const shapeOf = new Path2D(stampPath(stamp));
    const at = (spot: Spot, big: number, dy: number, style: string | CanvasGradient, cut = false) => {
      const path = new Path2D();
      path.addPath(shapeOf, new DOMMatrix().translateSelf(spot.x, spot.y + dy).rotateSelf((lean * 180) / Math.PI).scaleSelf(big));
      pen.fillStyle = pen.strokeStyle = style;
      pen.lineJoin = 'round';
      pen.lineWidth = size * 0.14;
      if (cut) return pen.clip(path);
      pen.fill(path);
      pen.stroke(path);
    };
    for (const spot of twins().map((twin) => twin(from))) {
      withShadow(size * 0.5, () => at(spot, size, 0, shade(colour, -0.4)));
      const body = pen.createLinearGradient(0, spot.y - size, 0, spot.y + size);
      body.addColorStop(0, shade(colour, 0.12));
      body.addColorStop(0.55, colour);
      body.addColorStop(1, shade(colour, 0.42));
      at(spot, size * 0.92, 0, body);
      // Kilapnya berhenti di garis lengkung setengah badannya.
      pen.save();
      at(spot, size * 0.9, 0, '#fff', true);
      const gloss = pen.createLinearGradient(0, spot.y - size, 0, spot.y);
      gloss.addColorStop(0, 'rgb(255 255 255 / .85)');
      gloss.addColorStop(1, 'rgb(255 255 255 / .18)');
      pen.fillStyle = gloss;
      pen.beginPath();
      pen.ellipse(spot.x, spot.y - size * 0.82, size * 1.25, size * 0.86, 0, 0, Math.PI * 2);
      pen.fill();
      pen.restore();
    }
  }

  /** Goresan digambar ulang utuh, supaya kilapnya menyambung dari awal sampai ujung. */
  function draw(): void {
    const width = Number(size.value);
    if (tool === 'spray') return;
    pen.drawImage(before, 0, 0);
    if (tool === 'eraser') trace([stroke], width * 1.4, '#fff');
    if (tool === 'brush') trace([stroke], width, colour);
    if (tool === 'gel') tube([stroke], width);
    if (tool === 'rainbow') band(width);
    if (tool === 'stamp') press(width);
    if (tool === 'shape') tube(outline(shape, stroke[0]!, stroke.at(-1)!, width), width, shape !== 'oval');
    if (tool !== 'marker') return;
    // Stabilo: tembus pandang, jadi tulisan di bawahnya tetap terbaca.
    pen.save();
    pen.globalCompositeOperation = 'multiply';
    pen.globalAlpha = 0.55;
    trace([stroke], width * 1.5, colour);
    pen.restore();
  }

  function spray(at: Spot): void {
    const reach = Number(size.value) * 1.1;
    pen.fillStyle = colour;
    const all = twins();
    for (let i = 0; i < 26; i++) {
      const [turn, away] = [Math.random() * Math.PI * 2, reach * Math.random() ** 0.7];
      for (const twin of all) {
        const { x, y } = twin({ x: at.x + Math.cos(turn) * away, y: at.y + Math.sin(turn) * away });
        pen.fillRect(x, y, 1.6, 1.6);
      }
    }
  }

  function begin(at: Spot): void {
    if (tool === 'fill') {
      const image = pen.getImageData(0, 0, paper.width, paper.height);
      const done = twins().map((twin) => {
        const { x, y } = twin(at);
        return fill(image, Math.floor(x), Math.floor(y), [...rgb(colour), 255]);
      });
      if (!done.some(Boolean)) return;
      pen.putImageData(image, 0, 0);
      keep();
      return;
    }
    if (tool === 'picker') {
      const [r, g, b] = pen.getImageData(Math.floor(at.x), Math.floor(at.y), 1, 1).data;
      choose(`#${[r!, g!, b!].map((value) => value.toString(16).padStart(2, '0')).join('')}`);
      return pick(drawer);
    }
    before.getContext('2d')!.drawImage(paper, 0, 0);
    stroke = [at];
    if (tool === 'spray') spray(at);
    else draw();
  }

  function extend(at: Spot): void {
    const last = stroke.at(-1);
    if (!last || Math.hypot(at.x - last.x, at.y - last.y) < 1.5) return;
    stroke.push(at);
    if (tool === 'spray') spray(at);
  }

  function finish(): void {
    if (!stroke.length) return;
    draw();
    stroke = [];
    keep();
  }

  function choose(next: string): void {
    colour = next;
    mix.value = next;
    app.style.setProperty('--colour', next);
    for (const well of wells) well.setAttribute('aria-pressed', String(well.dataset.paintColour === next));
    if (tool === 'eraser') pick(drawer);
    showBrush();
  }

  function pick(next: Tool): void {
    tool = next;
    if (next !== 'eraser' && next !== 'picker') drawer = next;
    for (const button of tools) button.setAttribute('aria-pressed', String(button.dataset.paintTool === next));
    find('name').textContent = tools.find((button) => button.dataset.paintTool === next)!.title;
    for (const group of kinds) group.hidden = group.dataset.paintKinds !== next;
    showBrush();
  }

  /** Lingkaran sebesar kuasnya, mengikuti kursor atau tombol panah. */
  function showBrush(): void {
    const scale = paper.clientWidth / paper.width;
    const across = Number(size.value) * scale * REACH[tool];
    // Contohnya di bilah, sebesar goresannya di kertas.
    dot.style.width = dot.style.height = `${Math.min(48, Math.max(3, Number(size.value) * scale))}px`;
    cross.style.width = cross.style.height = `${Math.max(6, across)}px`;
    cross.style.left = `${paper.offsetLeft + hand.x * scale}px`;
    cross.style.top = `${paper.offsetTop + hand.y * scale}px`;
  }

  function spot({ clientX, clientY }: MouseEvent): Spot {
    const { left, top, width, height } = paper.getBoundingClientRect();
    return { x: ((clientX - left) / width) * paper.width, y: ((clientY - top) / height) * paper.height };
  }

  let drawing: number | null = null;
  paper.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drawing !== null) return;
    drawing = event.pointerId;
    paper.setPointerCapture(event.pointerId);
    begin(spot(event));
  });
  paper.addEventListener('pointermove', (event) => {
    hand = spot(event);
    cross.hidden = event.pointerType !== 'mouse';
    showBrush();
    if (drawing !== event.pointerId || !stroke.length) return;
    // Mouse dan pena mengirim lebih banyak titik daripada yang digambar layar.
    const between = event.getCoalescedEvents?.() ?? [];
    for (const point of between.length ? between : [event]) extend(spot(point));
    draw();
  });
  for (const name of ['pointerup', 'pointercancel'] as const) {
    paper.addEventListener(name, (event) => {
      if (drawing !== event.pointerId) return;
      drawing = null;
      finish();
    });
  }
  paper.addEventListener('pointerleave', () => (cross.hidden = true));

  // Dengan papan ketik: panah menggeser kuasnya, spasi yang ditahan menggambar.
  let pressed = false;
  paper.addEventListener('keydown', (event) => {
    const by = ARROWS[event.key];
    if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) {
        pressed = true;
        begin(hand);
      }
      return;
    }
    if (!by) return;
    event.preventDefault();
    const limit = (value: number, most: number) => Math.max(0, Math.min(most - 1, value));
    hand = { x: limit(hand.x + by.x * NUDGE, paper.width), y: limit(hand.y + by.y * NUDGE, paper.height) };
    cross.hidden = false;
    showBrush();
    if (pressed && stroke.length) {
      extend(hand);
      draw();
    }
  });
  const release = () => {
    if (!pressed) return;
    pressed = false;
    finish();
  };
  paper.addEventListener('keyup', (event) => event.key === ' ' && release());
  paper.addEventListener('blur', release);

  function restore(step: ImageData | undefined): void {
    if (step) pen.putImageData(step, 0, 0);
    showSteps();
  }

  const jobs: Record<string, () => void> = {
    clear() {
      blank();
      keep();
    },
    undo: () => restore(steps.undo()),
    redo: () => restore(steps.redo()),
    save() {
      paper.toBlob((blob) => {
        if (!blob) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${frame.querySelector('h2')!.textContent}.png`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      });
    },
    use: () => paper.toBlob((blob) => blob && useAsWallpaper(URL.createObjectURL(blob))),
  };
  for (const button of frame.querySelectorAll<HTMLElement>('[data-paint-do]')) {
    button.addEventListener('click', () => jobs[button.dataset.paintDo!]?.());
  }
  frame.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || !['z', 'y'].includes(event.key.toLowerCase())) return;
    event.preventDefault();
    restore(event.key.toLowerCase() === 'y' || event.shiftKey ? steps.redo() : steps.undo());
  });
  for (const button of tools) button.addEventListener('click', () => pick(button.dataset.paintTool as Tool));
  const mark = (group: HTMLElement[], chosen: HTMLElement) => {
    for (const button of group) button.setAttribute('aria-pressed', String(button === chosen));
  };
  for (const button of mirrors) {
    button.addEventListener('click', () => {
      mirror = Number(button.dataset.paintMirror) as Mirror;
      mark(mirrors, button);
      desk.dataset.mirror = String(mirror);
    });
  }
  for (const group of kinds) {
    const buttons = [...group.querySelectorAll<HTMLElement>('[data-paint-kind]')];
    for (const button of buttons) {
      button.addEventListener('click', () => {
        if (group.dataset.paintKinds === 'stamp') stamp = button.dataset.paintKind as Stamp;
        else shape = button.dataset.paintKind as Shape;
        mark(buttons, button);
      });
    }
  }
  for (const well of wells) well.addEventListener('click', () => choose(well.dataset.paintColour!));
  mix.addEventListener('input', () => choose(mix.value));
  size.addEventListener('input', () => {
    size.style.setProperty('--level', String((Number(size.value) - 2) / 68));
    showBrush();
  });

  // Kertasnya sebesar ruang yang ada saat dibuka pertama kali. Setelah itu ikut mengecil dan membesar bersama jendela.
  new ResizeObserver((_, observer) => {
    if (!desk.clientWidth) return;
    observer.disconnect();
    const scale = Math.min(2, Math.max(1, window.devicePixelRatio));
    const { paddingLeft, paddingTop } = getComputedStyle(desk);
    paper.width = before.width = Math.round((desk.clientWidth - 2 * parseFloat(paddingLeft)) * scale);
    paper.height = before.height = Math.round((desk.clientHeight - 2 * parseFloat(paddingTop)) * scale);
    size.max = String(Math.round(70 * scale));
    size.value = String(Math.round(22 * scale));
    hand = { x: paper.width / 2, y: paper.height / 2 };
    blank();
    keep();
    choose(colour);
    size.dispatchEvent(new Event('input'));
  }).observe(desk);
}
