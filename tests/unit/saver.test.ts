import { describe, expect, it } from 'vitest';
import { createPipes, distances, following, MOST, PIPES, SAVERS, SPACE, stacked } from '../../src/lib/saver';

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('urutan screensaver', () => {
  it('berganti satu per satu, lalu kembali ke tulisannya', () => {
    let now = following(null);
    const seen = [];
    while (now) {
      seen.push(now);
      now = following(now);
    }
    expect(seen).toEqual([...SAVERS]);
  });
});

describe('pipa yang tumbuh', () => {
  const grown = (seed: number, seconds: number) => {
    const pipes = createPipes(seeded(seed));
    for (let t = 0; t < seconds; t += 1 / 60) pipes.grow(1 / 60);
    return pipes;
  };

  it('semua pipanya mulai bersamaan dan makin panjang', () => {
    const long = (seconds: number) =>
      grown(7, seconds).runs.reduce((sum, { from, to }) => sum + Math.hypot(...from.map((v, i) => v - to[i])), 0);
    expect(new Set(grown(7, 0.1).runs.map(({ pipe }) => pipe)).size).toBe(PIPES);
    expect(long(1)).toBeGreaterThan(long(0.5));
  });

  it('lurus, tetap di ruangnya, dan tidak pernah saling menembus', () => {
    for (const seed of [3, 11, 42, 99, 1234]) {
      const { runs } = grown(seed, 60);
      const seen = new Map<string, number>();
      for (const { from, to, pipe } of runs) {
        const gap = to.map((v, i) => v - from[i]);
        expect(gap.filter((v) => Math.abs(v) > 1e-9).length).toBeLessThanOrEqual(1);
        const steps = Math.round(Math.max(...gap.map(Math.abs)));
        for (let i = 0; i <= steps; i++) {
          const cell = from.map((v, k) => Math.round(v + (steps ? (gap[k] * i) / steps : 0)));
          cell.forEach((v, k) => expect(v >= 0 && v < SPACE[k]).toBe(true));
          const owner = seen.get(cell.join());
          expect(owner === undefined || owner === pipe, `${seed}: ${cell}`).toBe(true);
          seen.set(cell.join(), pipe);
        }
      }
    }
  });

  it('akhirnya penuh, dan tidak melebihi yang bisa digambar', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const pipes = grown(seed, 60);
      expect(pipes.full).toBe(true);
      expect(pipes.runs.length).toBeLessThanOrEqual(MOST);
    }
  });
});

describe('jarak ke tepi huruf', () => {
  it('negatif di dalam, positif di luar, dan nol di tepinya', () => {
    const [w, h] = [40, 30];
    const ink = Array.from({ length: w * h }, (_, i) => {
      const [x, y] = [i % w, Math.floor(i / w)];
      return x >= 10 && x < 30 && y >= 8 && y < 22 ? 255 : 0;
    });
    const far = distances(ink, w, h);
    expect(far[15 * w + 20]).toBeCloseTo(-7, 0);
    expect(far[15 * w + 2]).toBeCloseTo(8, 0);
    expect(Math.abs(far[15 * w + 10])).toBeLessThanOrEqual(1);
    expect(far[2 * w + 4]).toBeCloseTo(Math.hypot(6, 6), 0);
  });
});

describe('nama yang disusun', () => {
  it('memakai baris sebanyak yang membuat hurufnya paling besar, dan urutannya tetap', () => {
    const lines = stacked('Muhammad Rafie Nasir Lubis', 1.6);
    expect(lines).toHaveLength(3);
    expect(lines.join(' ')).toBe('Muhammad Rafie Nasir Lubis');
    expect(Math.max(...lines.map((line) => line.length))).toBe(11);
    expect(stacked('Muhammad Rafie Nasir Lubis', 20)).toHaveLength(1);
    expect(stacked('Rafie', 1.6)).toEqual(['Rafie']);
    expect(stacked('', 1.6)).toEqual([]);
  });
});
