/** Kotak di atas kertas atau halaman, dalam piksel CSS. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const mix = (a: number, b: number, share: number) => a + (b - a) * share;

/** Di antara dua kotak. `share`: 0 di `a`, 1 di `b`. */
export function between(a: Box, b: Box, share: number): Box {
  return {
    left: mix(a.left, b.left, share),
    top: mix(a.top, b.top, share),
    width: mix(a.width, b.width, share),
    height: mix(a.height, b.height, share),
  };
}

/**
 * Pasangan tiap kata poster di halamannya: kata yang sama, dengan urutan yang sama. Letak barisnya boleh
 * berbeda. `undefined`: katanya tidak ada di halamannya.
 */
export function twins<T extends { text: string }>(poster: readonly T[], page: readonly T[]): (T | undefined)[] {
  let next = 0;
  return poster.map(({ text }) => {
    const at = page.findIndex((word, i) => i >= next && word.text === text);
    if (at < 0) return undefined;
    next = at + 1;
    return page[at];
  });
}

/** Bagian foto yang tampak dengan `object-fit: cover`, menempel di tepi bawah. Hasilnya 0 sampai 1. */
export function cropped(photo: { width: number; height: number }, box: Box, across: number): Box {
  const shown = Math.min(photo.width / box.width, photo.height / box.height);
  const [width, height] = [(box.width * shown) / photo.width, (box.height * shown) / photo.height];
  return { left: (1 - width) * across, top: 1 - height, width, height };
}

/** `inside`, yang letaknya 0 sampai 1 di dalam `area`, dalam satuan `area`. */
export const within = (area: Box, inside: Box): Box => ({
  left: area.left + inside.left * area.width,
  top: area.top + inside.top * area.height,
  width: inside.width * area.width,
  height: inside.height * area.height,
});

/** Menata kotak-kotak dalam satu gambar selebar `width`, berbaris dari yang paling tinggi. */
export function pack(sizes: readonly { width: number; height: number }[], width: number): { boxes: Box[]; height: number } {
  const boxes: Box[] = [];
  let [left, top, row] = [0, 0, 0];
  for (const i of sizes.map((_, i) => i).sort((a, b) => sizes[b]!.height - sizes[a]!.height)) {
    const size = sizes[i]!;
    if (left > 0 && left + size.width > width) [left, top, row] = [0, top + row, 0];
    boxes[i] = { left, top, ...size };
    left += size.width;
    row = Math.max(row, size.height);
  }
  return { boxes, height: top + row };
}
