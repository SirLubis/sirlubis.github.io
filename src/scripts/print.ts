import { cropped, pack, twins, within, type Box } from '../lib/paper';
import { drawMark, marksOf, type Mark } from './marks';
import type { PhotoMix, Piece, Print, Shown } from './paper';

/** Letak kedua foto kepala di pemandangan yang sama. Sama dengan potongannya di scripts/foto.mjs. */
const WIDE_AREA: Box = { left: 0, top: 262, width: 2400, height: 900 };
const TALL_AREA: Box = { left: 1450, top: -584, width: 950, height: 1745 };

const ATLAS = 2048;
/** Ruang di sekeliling tiap kata, dalam tinggi hurufnya, untuk ekor huruf yang keluar dari kotaknya. */
const MARGIN = 0.14;
/** Jarak antargambar di atlasnya, supaya tidak saling merembes saat diperkecil. */
const GAP = 8;

const canvasOf = (width: number, height: number): CanvasRenderingContext2D => {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  return canvas.getContext('2d')!;
};

/** Lengkung putih di bawah foto kepalanya. */
function drawSwoosh(swoosh: SVGElement): HTMLCanvasElement {
  const context = canvasOf(1024, 128);
  context.scale(1.024, 1.28);
  context.fillStyle = '#fff';
  for (const path of swoosh.querySelectorAll('path')) {
    context.globalAlpha = Number(path.getAttribute('opacity') ?? 1);
    context.fill(new Path2D(path.getAttribute('d')!));
  }
  return context.canvas;
}

/** Selotip dan lengkung kertasnya, tanpa bayangannya di dinding: yang ini mengikuti kertasnya. */
function drawBase(base: HTMLImageElement, paper: Box, box: Box): HTMLCanvasElement {
  const context = canvasOf(base.naturalWidth, base.naturalHeight);
  const { width, height } = context.canvas;
  context.drawImage(base, 0, 0);
  const pixels = context.getImageData(0, 0, width, height);
  const [sx, sy] = [width / box.width, height / box.height];
  const [left, top] = [(paper.left - box.left) * sx, (paper.top - box.top) * sy];
  const [right, bottom] = [left + paper.width * sx, top + paper.height * sy];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const outside = x < left || x >= right || y < top || y >= bottom;
      const at = (y * width + x) * 4 + 3;
      if (outside && (y > height * 0.22 || pixels.data[at]! < 150)) pixels.data[at] = 0;
    }
  }
  context.putImageData(pixels, 0, 0);
  return context.canvas;
}

const isWide = (image: HTMLImageElement) => image.naturalWidth > image.naturalHeight;
const ready = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;

/**
 * Isi poster `sheet`, siap digambar di kertasnya. `page`: salinan halamannya yang sudah disusun, kalau sudah
 * ada. `null` kalau gambarnya belum dimuat.
 */
export function createPrint(
  screen: HTMLElement,
  sheet: HTMLElement,
  page: HTMLElement | null,
  send: (name: string, source: TexImageSource) => void,
): Print | null {
  const own = [...sheet.querySelectorAll('img')];
  const [ownPhoto, ownBase] = ['.sheet-view img', '.sheet-base'].map((name) => sheet.querySelector<HTMLImageElement>(name)!);
  if (!ready(ownPhoto!) || !ready(ownBase!)) return null;

  // Poster yang asli miring mengikuti dindingnya. Yang diukur salinannya, yang rata.
  const flat = sheet.cloneNode(true) as HTMLElement;
  flat.classList.remove('is-lifted');
  flat.classList.add('sheet-flat');
  screen.append(flat);
  const paperBox = flat.querySelector('.sheet-paper')!.getBoundingClientRect();
  const copies = [...flat.querySelectorAll('img')];
  const { width, height } = paperBox;
  const edge = parseFloat(getComputedStyle(flat.querySelector('.sheet-paper')!).paddingLeft);
  const boxOf = (selector: string, root: HTMLElement = flat, origin = paperBox): Box => {
    const { left, top, width, height } = root.querySelector(selector)!.getBoundingClientRect();
    return { left: left - origin.left, top: top - origin.top, width, height };
  };

  const pageBox = page?.getBoundingClientRect();
  const zoom = pageBox ? (width - 2 * edge) / pageBox.width : 1;
  const landed = pageBox ? Math.max(height, pageBox.height * zoom + 2 * edge) : height;
  const onPaper = ({ left, top, width, height }: Box): Box => ({
    left: edge + left * zoom,
    top: edge + top * zoom,
    width: width * zoom,
    height: height * zoom,
  });

  const pairs: { mark: Mark; twin?: Mark; shown?: Shown }[] = [];
  for (const element of flat.querySelectorAll<HTMLElement>('[data-twin], .sheet-label')) {
    const marks = marksOf(element, paperBox);
    for (const mark of marks) if (mark.image) mark.image = own[copies.indexOf(mark.image)];
    const twin = element.dataset.twin && page?.querySelector<HTMLElement>(element.dataset.twin);
    const there = twin ? marksOf(twin, pageBox!) : [];
    const found = twins(marks, there);
    const line = (mark: Mark | undefined, all: (Mark | undefined)[]) => {
      const tops = [...new Set(all.flatMap((one) => (one ? [Math.round(one.box.top)] : [])))].sort((a, b) => a - b);
      return mark ? tops.indexOf(Math.round(mark.box.top)) : -1;
    };
    marks.forEach((mark, i) => {
      const twin = found[i];
      const jumps = twin && line(mark, marks) !== line(twin, found);
      pairs.push({ mark, twin, shown: jumps ? 'jumps' : page && !twin ? 'poster' : undefined });
    });
    // Tidak tercetak di poster yang mendatar, tetapi ada di halamannya.
    if (!marks.length) for (const mark of there) pairs.push({ mark, twin: mark, shown: 'page' });
  }

  // Tiap kata digambar sebesar di halamannya, supaya di akhir sama tajamnya.
  const density = Math.min(devicePixelRatio, 2);
  const inks = pairs.flatMap(({ mark, twin, shown }) => {
    const lands = twin && twin.box.top < pageBox!.height * 1.2;
    if (shown === 'page' && !lands) return [];
    const drawn = { ...(lands ? twin : mark) };
    if (drawn.image && !ready(drawn.image)) drawn.image = mark.image;
    if (drawn.image && !ready(drawn.image)) return [];
    const scale = drawn.image ? Math.min(density, 640 / drawn.box.width) : lands ? density : 3;
    const pad = drawn.size * MARGIN;
    const size = {
      width: Math.min(ATLAS, Math.ceil((drawn.box.width + 2 * pad) * scale) + 2 * GAP),
      height: Math.ceil((drawn.box.height + 2 * pad) * scale) + 2 * GAP,
    };
    return [{ mark, twin, shown, drawn, scale, pad, size }];
  });
  const { boxes, height: tall } = pack(inks.map(({ size }) => size), ATLAS);
  const ink = canvasOf(ATLAS, Math.max(1, Math.ceil(tall)));
  const pieces: Piece[] = inks.map(({ mark, twin, shown, drawn, scale, pad }, i) => {
    const spot = boxes[i]!;
    ink.save();
    ink.translate(spot.left + GAP, spot.top + GAP);
    ink.scale(scale, scale);
    ink.translate(pad, pad);
    drawMark(ink, drawn);
    // Garis tepi gambar karya, sama dengan .sheet-work img di aero.css.
    if (mark.image?.parentElement?.className === 'sheet-work') {
      ink.strokeStyle = '#b4cfe0';
      ink.lineWidth = drawn.box.width / 120;
      ink.strokeRect(0, 0, drawn.box.width, drawn.box.height);
    }
    ink.restore();
    const [across, down] = [drawn.box.width + 2 * pad, drawn.box.height + 2 * pad];
    const grow = ({ box, size }: Mark): Box => {
      const by = size * MARGIN;
      return { left: box.left - by, top: box.top - by, width: box.width + 2 * by, height: box.height + 2 * by };
    };
    const to = twin ? onPaper(grow(twin)) : grow(mark);
    return {
      art: 'ink',
      from: shown === 'page' ? to : grow(mark),
      to,
      source: {
        left: (spot.left + GAP) / ATLAS,
        top: (spot.top + GAP) / ink.canvas.height,
        width: (across * scale) / ATLAS,
        height: (down * scale) / ink.canvas.height,
      },
      shown,
      cells: drawn.image ? [8, 6] : [3, 2],
    };
  });
  send('ink', ink.canvas);

  const view = flat.querySelector<HTMLElement>('.sheet-view')!;
  const style = getComputedStyle(view);
  const read = (name: string, otherwise = 0) => Number(style.getPropertyValue(name)) || otherwise;
  const heroPhoto = page?.querySelector<HTMLImageElement>('.hero-photo');
  const areaOf = (photo: HTMLImageElement) => (isWide(photo) ? WIDE_AREA : TALL_AREA);
  const seen = (photo: HTMLImageElement, box: Box, across: number) =>
    within(areaOf(photo), cropped({ width: photo.naturalWidth, height: photo.naturalHeight }, box, across));
  const weights = (photo: HTMLImageElement) => (isWide(photo) ? [1, 0] : [0, 1]) as readonly [number, number];
  send(isWide(ownPhoto!) ? 'wide' : 'tall', ownPhoto!);
  if (heroPhoto) send(isWide(heroPhoto) ? 'wide' : 'tall', heroPhoto);

  const [viewBox, swooshBox] = [boxOf('.sheet-view'), boxOf('.swoosh')];
  const heroBox = page && boxOf('.hero', page, pageBox);
  const heroAt = Number(getComputedStyle(document.documentElement).getPropertyValue('--hero-at'));
  const photo: PhotoMix = {
    wideArea: WIDE_AREA,
    tallArea: TALL_AREA,
    from: weights(ownPhoto!),
    to: weights(heroPhoto ?? ownPhoto!),
    shade: [read('--shade', 1), read('--strength'), read('--across')],
  };
  const fromView = seen(ownPhoto!, viewBox, read('--photo-at', 1));
  const whole: Box = { left: 0, top: 0, width: 1, height: 1 };
  const baseBox = boxOf('.sheet-base');
  send('swoosh', drawSwoosh(flat.querySelector<SVGElement>('.swoosh')!));
  send('base', drawBase(ownBase!, { left: 0, top: 0, width, height }, baseBox));
  const print: Print = {
    size: { width, height, landed },
    photo,
    pieces: [
      {
        art: 'photo',
        from: viewBox,
        to: heroBox ? onPaper(heroBox) : viewBox,
        source: fromView,
        sourceTo: heroPhoto && heroBox ? seen(heroPhoto, heroBox, heroAt) : fromView,
        cells: [20, 20],
      },
      {
        art: 'swoosh',
        from: swooshBox,
        to: page ? onPaper(boxOf('.hero > .swoosh', page, pageBox)) : swooshBox,
        source: whole,
        cells: [20, 6],
      },
      ...pieces,
      { art: 'base', from: baseBox, to: baseBox, source: whole, shown: 'poster', loose: true, cells: [24, 32] },
    ],
  };
  flat.remove();
  return print;
}
