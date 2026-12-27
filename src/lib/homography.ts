export type Point = readonly [x: number, y: number];
/** Empat sudut, searah jarum jam dari kiri atas. */
export type Quad = readonly [Point, Point, Point, Point];
/** Matriks 3x3, dibaca per baris. */
type Matrix = readonly number[];

export function mapCorners([a, b, c, d]: Quad, move: (corner: Point, index: number) => Point): Quad {
  return [move(a, 0), move(b, 1), move(c, 2), move(d, 3)];
}

/** Memetakan persegi satuan ke sebuah segi empat. */
function fromUnit([a, b, c, d]: Quad): Matrix {
  const [dx1, dy1] = [b[0] - c[0], b[1] - c[1]];
  const [dx2, dy2] = [d[0] - c[0], d[1] - c[1]];
  const [sx, sy] = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  return [
    ...[b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0]],
    ...[b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1]],
    ...[g, h, 1],
  ];
}

function multiply(m: Matrix, n: Matrix): Matrix {
  return m.map((_, i) => {
    const [row, column] = [i - (i % 3), i % 3];
    return m[row] * n[column] + m[row + 1] * n[column + 3] + m[row + 2] * n[column + 6];
  });
}

/** Kebalikan matriks, tanpa membagi dengan determinannya: untuk homografi, skalanya tidak berpengaruh. */
function invert([a, b, c, d, e, f, g, h, i]: Matrix): Matrix {
  return [
    ...[e * i - f * h, c * h - b * i, b * f - c * e],
    ...[f * g - d * i, a * i - c * g, c * d - a * f],
    ...[d * h - e * g, b * g - a * h, a * e - b * d],
  ];
}

/** Nilai `transform` CSS yang memindahkan `from` tepat ke `to`, lengkap dengan perspektifnya. */
export function mapQuad(from: Quad, to: Quad): string {
  const matrix = multiply(fromUnit(to), invert(fromUnit(from)));
  const [a, b, c, d, e, f, g, h] = matrix.map((value) => (value / matrix[8]).toPrecision(10));
  return `matrix3d(${a},${d},0,${g},${b},${e},0,${h},0,0,1,0,${c},${f},0,1)`;
}
