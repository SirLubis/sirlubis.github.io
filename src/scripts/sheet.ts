import { PHOTO_WIDTH } from '../lib/camera';
import type { Color } from '../lib/daylight';
import { FLY_MS, fly, place, project, type Room } from '../lib/flight';
import type { Box } from '../lib/paper';
import { createPaper, type Print } from './paper';
import { createPrint } from './print';

/** Paling lama menunggu halamannya sebelum dibuka begitu saja. */
const PATIENCE_MS = 900;
/** Lama halaman yang sebenarnya muncul di atas kertasnya. Sama dengan di aero.css. */
const SETTLE_MS = 180;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Salinan halaman di `url`, disusun seperti aslinya tetapi belum terlihat. */
async function copyPage(url: string): Promise<HTMLElement> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Halaman tidak terbuka: ${response.status}`);
  const page = new DOMParser().parseFromString(await response.text(), 'text/html').querySelector('.page')!;
  // Yang di bawah layar tidak ikut, dan namanya tidak boleh sama dengan yang sudah ada di halaman ini.
  for (const section of page.querySelectorAll('main > section:nth-child(n + 3), script')) section.remove();
  // Tumpukan jendela karyanya baru masuk setelah halamannya terbuka. Tempatnya tetap ada, supaya tulisannya tidak bergeser.
  page.querySelector('.flips')?.replaceChildren();
  for (const element of page.querySelectorAll('[id]')) element.removeAttribute('id');
  for (const element of page.querySelectorAll<HTMLElement>('[style]')) element.style.viewTransitionName = '';
  const copy = document.createElement('div');
  // Halamannya digulir, jadi di laptop lebarnya berkurang selebar bilah gulirnya.
  copy.style.overflowY = 'scroll';
  document.body.append(copy);
  document.documentElement.style.setProperty('--scrollbar', `${copy.offsetWidth - copy.clientWidth}px`);
  copy.removeAttribute('style');
  copy.className = 'page-copy';
  copy.inert = true;
  copy.append(document.adoptNode(page));
  return copy;
}

/**
 * Poster versi ringkas di dinding layar Power. Ditunjuk: ujungnya terangkat dan melengkung. Diklik: lepas,
 * mendekat, dan menjadi halamannya. `light`: cahaya ruangan di posternya.
 */
export function createSheet(screen: HTMLElement, sheet: HTMLAnchorElement, light: () => Color) {
  const room = screen.querySelector<HTMLElement>('.room')!;
  const canvas = document.createElement('canvas');
  let paper: Awaited<ReturnType<typeof createPaper>> = null;
  let making: Promise<void> | undefined;
  let print: Print | null = null;
  /** Ukuran jendela saat cetakannya terakhir dibuat, dan apakah halamannya ikut dihitung. */
  let printed = '';
  let copy: Promise<HTMLElement | null> | undefined;
  let copied: HTMLElement | null = null;

  let frame = 0;
  let last = 0;
  /** Seberapa terangkat ujung kertasnya, lajunya, dan tujuannya. Begitu juga arah lengkungnya. */
  let [lift, speed, target] = [0, 0, 0];
  let [lean, leanTo] = [0.5, 0.5];
  let where: Room | undefined;
  let around: Box | undefined;
  /** Penunjuknya masih di posternya. */
  let wanted = false;
  let flight: { began: number; dim: Color; done: () => void } | undefined;

  const viewport = () => `${window.innerWidth}x${window.innerHeight}@${devicePixelRatio}`;

  function measure(): Room {
    const style = getComputedStyle(sheet);
    const read = (name: string) => Number(style.getPropertyValue(name));
    const box = room.getBoundingClientRect();
    const k = box.width / PHOTO_WIDTH;
    return {
      view: { width: copied?.clientWidth ?? document.documentElement.clientWidth, height: window.innerHeight },
      k,
      x: box.x,
      y: box.y,
      sheet: {
        x: read('--x'),
        y: read('--y'),
        width: read('--w'),
        height: read('--h'),
        edge: read('--edge'),
        landed: print ? print.size.landed / k : undefined,
      },
    };
  }

  const make = () => (making ??= createPaper(canvas).then((made) => void (paper = made)));

  /** Cetakannya di kertas. `false` kalau belum atau tidak bisa digambar: posternya tetap yang di HTML. */
  function prepare(): boolean {
    if (!paper) return false;
    const now = `${viewport()} ${Boolean(copied)}`;
    if (printed === now) return true;
    try {
      print = createPrint(screen, sheet, copied, paper.image);
    } catch {
      // Browsernya melarang membaca kanvas: seterusnya posternya yang di HTML.
      letGo();
      screen.querySelector('.sheet-flat')?.remove();
      paper = null;
      return false;
    }
    printed = print ? now : '';
    return print !== null;
  }

  /** Halamannya diambil sekali, lalu disusun di luar pandangan supaya letak tiap katanya bisa diukur. */
  function preparePage(): Promise<HTMLElement | null> {
    copy ??= (async () => {
      const page = await copyPage(sheet.href);
      const seen = [...page.querySelectorAll('img')].filter((image) => image.getBoundingClientRect().top < window.innerHeight);
      for (const image of seen) image.loading = 'eager';
      const [hero, ...others] = seen.map((image) => image.decode());
      await hero;
      await Promise.race([Promise.allSettled(others), wait(350)]);
      copied = page;
      return page;
    })().catch(() => {
      // Nanti dicoba lagi. Tanpa halamannya, tautannya tetap terbuka seperti biasa.
      document.querySelector('.page-copy')?.remove();
      copy = undefined;
      return null;
    });
    return copy;
  }

  /** Kanvasnya di dinding, di bawah cahaya ruangannya, sedikit lebih luas dari posternya. */
  function hang(): void {
    where = measure();
    const pose = fly(where, 0);
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => project(where!, place(where!, pose, u!, v!)));
    const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
    around = { left: left - width * 0.3, top: top - height * 0.12, width: width * 1.6, height: height * 1.5 };
    canvas.className = 'sheet-air';
    Object.assign(canvas.style, {
      left: `${around.left - where.x}px`,
      top: `${around.top - where.y}px`,
      width: `${around.width}px`,
      height: `${around.height}px`,
    });
    // Digambar lebih rapat dari layarnya, supaya tulisan kecilnya tetap halus.
    const density = Math.min(3, Math.max(2, devicePixelRatio));
    canvas.width = Math.round(around.width * density);
    canvas.height = Math.round(around.height * density);
    room.append(canvas);
    sheet.classList.add('is-lifted');
  }

  function letGo(): void {
    cancelAnimationFrame(frame);
    [frame, lift, speed, target] = [0, 0, 0, 0];
    flight = undefined;
    canvas.remove();
    canvas.removeAttribute('style');
    sheet.classList.remove('is-lifted');
    screen.classList.remove('is-leaving');
  }

  function step(now: number): void {
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Pegas yang sedikit melewati tujuannya, dihitung dalam langkah kecil supaya tetap stabil.
    for (let i = 0; i < 4; i++) {
      speed += ((target - lift) * 150 - speed * 15) * (seconds / 4);
      lift += speed * (seconds / 4);
    }
    lean += (leanTo - lean) * (1 - Math.exp(-seconds * 7));

    if (flight) {
      flight.began ||= now;
      const ms = now - flight.began;
      const share = Math.min(1, ms / (FLY_MS * 0.7));
      const tint = flight.dim.map((value) => value + (1 - value) * share) as unknown as Color;
      const calm = Math.max(0, 1 - ms / (FLY_MS * 0.4));
      paper!.draw(print!, where!, around!, fly(where!, 0), fly(where!, ms, lift), lean * calm, ms / 190, tint);
      screen.classList.add('is-leaving');
      if (ms >= FLY_MS) {
        flight.done();
        return;
      }
    } else {
      if (target === 0 && Math.abs(lift) < 0.004 && Math.abs(speed) < 0.05) {
        letGo();
        return;
      }
      // Sedikit bernapas, seperti kertas di dekat jendela.
      const breath = lift * 0.045 * Math.sin(now / 520);
      const pose = fly(where!, 0, Math.max(0, lift + breath));
      paper!.draw(print!, where!, around!, fly(where!, 0), pose, lean, 0, [1, 1, 1]);
    }
    frame = requestAnimationFrame(step);
  }

  function raise(): boolean {
    if (flight) return true;
    if (!prepare()) return false;
    target = 1;
    if (!frame) {
      hang();
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
    return true;
  }

  window.addEventListener('resize', () => {
    if (!flight) letGo();
  });

  return {
    /** Menyiapkan semuanya lebih awal, selagi browser menganggur. */
    warm: () => void make().then(prepare),

    /** `x`: letak penunjuknya di jendela. Tanpa itu, misalnya dengan keyboard, ujung kanannya yang terangkat. */
    point(x?: number): void {
      const { left, width } = sheet.getBoundingClientRect();
      // Selalu salah satu sudutnya yang terangkat, yang terdekat dengan penunjuknya.
      const side = x === undefined ? 0.6 : Math.min(1, Math.max(-1, ((x - left) / width) * 2 - 1));
      leanTo = (side < 0 ? -1 : 1) * (0.45 + 0.55 * Math.abs(side));
      wanted = true;
      const show = () => {
        // Cetakannya diulang dengan letak di halamannya sekarang, supaya tidak menunggu saat diklik.
        if (raise()) void preparePage().then(() => flight || prepare());
      };
      if (paper) show();
      else void make().then(() => wanted && paper && show());
    },

    lower(): void {
      wanted = false;
      target = 0;
    },

    /** Selesai saat halamannya sudah tampil di tempatnya. Kalau tidak siap juga, langsung selesai. */
    async leave(): Promise<void> {
      await Promise.race([make(), wait(PATIENCE_MS)]);
      if (!raise()) return;
      const page = await Promise.race([preparePage(), wait(PATIENCE_MS).then(() => null)]);
      if (!page || !prepare() || !frame) return;
      const dim = light();
      where = measure();
      around = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      page.classList.add('is-near');
      const density = Math.min(devicePixelRatio, 2);
      canvas.removeAttribute('style');
      canvas.className = 'sheet-flight';
      canvas.width = Math.round(around.width * density);
      canvas.height = Math.round(around.height * density);
      screen.append(canvas);
      await new Promise<void>((done) => (flight = { began: 0, dim, done }));
      page.classList.add('is-here');
      await wait(SETTLE_MS);
    },

    /** Kembali menempel di dinding. */
    rest(): void {
      letGo();
      copied?.classList.remove('is-near', 'is-here');
    },
  };
}
