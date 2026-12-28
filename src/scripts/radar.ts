import type { Plane, Ring } from '../lib/plane';

export interface Radar {
  /** `dots`: titik cincin di atas layar, yang mencatat mana yang terlewati. */
  draw(plane: Plane, rings: Ring[], next: number, dots: HTMLElement[], now: number): void;
}

/** Yang terlihat di petanya: sejauh ini dari puncaknya, dalam kilometer untuk tempat selebar 14,4 km. */
const REACH = 6.4;
const INK = { in: '#ffd34d', out: '#ff8f7a', next: '#ffd34d', left: '#c8f0ff' };

/** Peta bundar: fotonya dari atas, jalur cincinnya, dan pesawatnya. */
export function createRadar(canvas: HTMLCanvasElement, photo: CanvasImageSource, half: { x: number; z: number }, scale: number): Radar | null {
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  const size = 264;
  [canvas.width, canvas.height] = [size, size];
  const reach = REACH * scale;
  const at = ({ x, z }: { x: number; z: number }): [number, number] => [(x / reach / 2 + 0.5) * size, (z / reach / 2 + 0.5) * size];

  const map = document.createElement('canvas');
  [map.width, map.height] = [size, size];
  const brush = map.getContext('2d')!;
  brush.drawImage(photo, (0.5 - half.x / reach / 2) * size, (0.5 - half.z / reach / 2) * size, (half.x / reach) * size, (half.z / reach) * size);
  // Foto satelitnya gelap. Di peta sekecil ini harus lebih terang.
  brush.globalCompositeOperation = 'color-dodge';
  brush.fillStyle = '#6f7f86';
  brush.fillRect(0, 0, size, size);

  return {
    draw(plane, rings, next, dots, now) {
      pen.drawImage(map, 0, 0);
      pen.lineJoin = 'round';
      pen.beginPath();
      for (const ring of rings) pen.lineTo(...at(ring));
      pen.setLineDash([9, 8]);
      pen.lineWidth = 4;
      pen.strokeStyle = 'rgb(255 255 255 / 0.75)';
      pen.stroke();
      pen.setLineDash([]);
      rings.forEach((ring, i) => {
        const state = i === next ? 'next' : i < next ? (dots[i]?.dataset.ring === 'in' ? 'in' : 'out') : 'left';
        const [x, y] = at(ring);
        const wide = state === 'next' ? 13 + Math.sin(now / 160) * 2 : 8;
        pen.beginPath();
        pen.arc(x, y, wide, 0, Math.PI * 2);
        pen.lineWidth = state === 'next' ? 6 : 4;
        pen.strokeStyle = 'rgb(0 26 58 / 0.7)';
        pen.stroke();
        pen.lineWidth -= 2;
        pen.strokeStyle = INK[state];
        pen.stroke();
        if (state === 'in') {
          pen.fillStyle = INK.in;
          pen.fill();
        }
      });
      // Di luar petanya, pesawatnya tetap terlihat di tepi.
      const [x, y] = at(plane);
      const [dx, dy] = [x - size / 2, y - size / 2];
      const fit = Math.min(1, (size / 2 - 22) / Math.max(1, Math.hypot(dx, dy)));
      pen.save();
      pen.translate(size / 2 + dx * fit, size / 2 + dy * fit);
      pen.rotate(plane.yaw);
      pen.beginPath();
      for (const [px, py] of [[0, -19], [13, 15], [0, 8], [-13, 15]] as const) pen.lineTo(px, py);
      pen.closePath();
      pen.fillStyle = '#fff';
      pen.strokeStyle = '#003a78';
      pen.lineWidth = 5;
      pen.stroke();
      pen.fill();
      pen.restore();
    },
  };
}
