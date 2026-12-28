/** Letak catatan tempel di desktop, dalam piksel. */
export interface Spot {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

/** Jarak antarcatatan, dan dari bilah gadget di sebelahnya. */
export const APART = 14;

/**
 * Susunan awal: berderet ke bawah di sisi kanan, tanpa menutupi yang ada di `taken` atau catatan lain. Yang tidak muat pindah ke sebelah
 * kirinya. `right`: tepi kanan catatannya.
 * `null`: tidak ada ruang kosong untuknya.
 */
export function stack(sizes: readonly Size[], right: number, room: Size, taken: readonly (Spot & Size)[] = []): (Spot | null)[] {
  const full = [...taken];
  return sizes.map((size) => {
    // Tempat yang mungkin: di pojok awalnya, atau tepat di kiri atau di bawah sesuatu.
    const xs = [right, ...full.map(({ x }) => x - APART)].map((edge) => edge - size.width).filter((x) => x >= 0 && x + size.width <= right);
    const ys = [APART, ...full.map(({ y, height }) => y + height + APART)].filter((y) => y >= APART && y + size.height <= room.height);
    const free = (x: number, y: number) => full.every((box) => x >= box.x + box.width || box.x >= x + size.width || y >= box.y + box.height || box.y >= y + size.height);
    for (const x of xs.sort((a, b) => b - a)) {
      const y = ys.sort((a, b) => a - b).find((y) => free(x, y));
      if (y === undefined) continue;
      full.push({ x, y, ...size });
      return { x, y };
    }
    return null;
  });
}

/** Seluruh catatannya tetap di dalam desktop. Yang lebih tinggi dari desktopnya terlihat dari atas. */
export function keepInside({ x, y }: Spot, { width, height }: Size, room: Size): Spot {
  return { x: Math.round(Math.max(0, Math.min(x, room.width - width))), y: Math.round(Math.max(0, Math.min(y, room.height - height))) };
}
