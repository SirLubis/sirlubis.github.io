import { expect, test } from 'vitest';
import { COVERS } from '../../src/lib/covers';
import { TRACKS } from '../../src/lib/music';

/** Terang sebuah warna menurut WCAG. */
function light(colour: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(colour.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

test('tiap lagu punya sampul sendiri, dan tidak ada dua yang sama', () => {
  expect(Object.keys(COVERS).sort()).toEqual(TRACKS.map(({ file }) => file).sort());
  const drawings = Object.values(COVERS).map(({ shapes }) => shapes.map(([d]) => d).join());
  expect(new Set(drawings).size).toBe(drawings.length);
  const colours = Object.values(COVERS).map(({ hues }) => hues.join());
  expect(new Set(colours).size).toBe(colours.length);
});

test('judulnya terbaca di atas warna kertasnya', () => {
  for (const [file, { ink, paper }] of Object.entries(COVERS)) {
    for (const colour of paper) expect((light(colour) + 0.05) / (light(ink) + 0.05), file).toBeGreaterThan(4.5);
  }
});

test('gambarnya jalur SVG yang utuh', () => {
  for (const { shapes } of Object.values(COVERS)) for (const [d] of shapes) {
    expect(d).toMatch(/^M/);
    expect(d).not.toMatch(/NaN|undefined/);
  }
});
