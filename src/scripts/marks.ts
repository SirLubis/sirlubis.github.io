import type { Box } from '../lib/paper';

/** Satu kata atau satu gambar, dengan letaknya. */
export interface Mark {
  text: string;
  box: Box;
  size: number;
  image?: HTMLImageElement;
  font?: string;
  color?: string;
}

/** Semua kata dan gambar di dalam `element`, dihitung dari pojok `origin`. */
export function marksOf(element: HTMLElement, origin: DOMRect): Mark[] {
  const place = ({ left, top, width, height }: DOMRect): Box => ({ left: left - origin.left, top: top - origin.top, width, height });
  const marks: Mark[] = [];
  const images = element instanceof HTMLImageElement ? [element] : [...element.querySelectorAll('img')];
  for (const image of images) {
    const box = place(image.getBoundingClientRect());
    if (box.width) marks.push({ text: '<img>', box, size: 0, image });
  }
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.parentElement!.closest('.visually-hidden')) continue;
    const style = getComputedStyle(node.parentElement!);
    // Bahasa Jepang dan Mandarin boleh dipotong di antara huruf mana pun, jadi tiap hurufnya sendiri.
    for (const { 0: text, index } of node.data.matchAll(/[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+/g)) {
      range.setStart(node, index);
      range.setEnd(node, index + text.length);
      const box = place(range.getBoundingClientRect());
      if (!box.width) continue;
      const size = parseFloat(style.fontSize);
      marks.push({ text, box, size, font: `${style.fontWeight} ${size}px ${style.fontFamily}`, color: style.color });
    }
  }
  return marks;
}

/** Menggambar kata atau gambarnya dengan pojok kiri atas di titik nol. */
export function drawMark(context: CanvasRenderingContext2D, { image, text, font, color, box }: Mark): void {
  if (image) {
    context.drawImage(image, 0, 0, box.width, box.height);
    return;
  }
  context.font = font!;
  context.fillStyle = color!;
  const { width, fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText(text);
  context.scale(box.width / width, 1);
  context.fillText(text, 0, (box.height - up - down) / 2 + up);
}
