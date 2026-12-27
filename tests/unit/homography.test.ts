import { describe, expect, test } from 'vitest';
import { mapQuad, type Point, type Quad } from '../../src/lib/homography';
import { applyTransform } from './apply-transform';

const BOX: Quad = [
  [0, 0],
  [400, 0],
  [400, 300],
  [0, 300],
];
/** Layar monitor yang dilihat dari samping: tidak ada sisinya yang sejajar. */
const MONITOR: Quad = [
  [895, 235],
  [1198, 209],
  [1214, 445],
  [919, 487],
];

function expectAt(actual: Point, [x, y]: Point): void {
  expect(actual[0]).toBeCloseTo(x, 3);
  expect(actual[1]).toBeCloseTo(y, 3);
}

/** Titik potong kedua diagonal. */
function crossing([a, b, c, d]: Quad): Point {
  const [dx, dy, ex, ey] = [c[0] - a[0], c[1] - a[1], d[0] - b[0], d[1] - b[1]];
  const t = ((b[0] - a[0]) * ey - (b[1] - a[1]) * ex) / (dx * ey - dy * ex);
  return [a[0] + t * dx, a[1] + t * dy];
}

describe('mapQuad', () => {
  test.each([
    ['kotak ke layar monitor', BOX, MONITOR],
    ['layar monitor ke kotak', MONITOR, BOX],
  ])('%s: tiap sudut jatuh tepat di sudut tujuannya', (_, from, to) => {
    const transform = mapQuad(from, to);
    from.forEach((corner, i) => expectAt(applyTransform(transform, corner), to[i]));
  });

  test('isinya mengikuti perspektif: titik potong diagonal tetap di titik potong diagonal', () => {
    expectAt(applyTransform(mapQuad(BOX, MONITOR), crossing(BOX)), crossing(MONITOR));
  });

  test('segi empat yang sama tidak menggeser apa pun', () => {
    const transform = mapQuad(MONITOR, MONITOR);
    for (const point of [...BOX, [2000, 900]] as Point[]) expectAt(applyTransform(transform, point), point);
  });
});
