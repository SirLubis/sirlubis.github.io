import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import SHAPES from '../../src/data-bumi/negara.json';
import { kmToNation, outline, type Shape } from '../../src/lib/borders';
import { SNAPS } from '../../src/lib/citra';
import { FAR_RULE, NEAR_RULE, ROUNDS } from '../../src/lib/guess';
import { FLAGS, LOOKS, NO_SHAPE } from '../../src/lib/nations';
import { CITIES, NATURE, PLACES, RIDDLES } from '../../src/lib/places';
import { questions, type Mode, type Target } from '../../src/lib/questions';

const shapes = SHAPES as unknown as Record<string, Shape>;
const target = (name: string, more: Partial<Target> = {}): Target => ({ name, lat: 0, lon: 0, ...more });
const many = (prefix: string, more: Partial<Target> = {}) => Array.from({ length: 12 }, (_, i) => target(`${prefix}${i}`, more));
const nations = FLAGS.map((code) => target(code, { nation: code, photo: `${code}.webp` }));
const modes: Record<string, Mode> = {
  kota: { places: many('kota', { clue: 'petunjuk' }), rule: NEAR_RULE, world: false },
  dunia: { places: many('dunia'), rule: FAR_RULE, world: true },
  satelit: { places: many('satelit', { photo: 'foto.webp' }), rule: FAR_RULE, world: true },
  bendera: { places: nations, rule: FAR_RULE, world: true },
};

describe('pertanyaan Tebak Letak', () => {
  test('lima tempat yang berbeda, dan cara bertanyanya berselang-seling', () => {
    for (let i = 0; i < 40; i++) {
      const asked = questions(modes, 'kota', Math.random);
      expect(asked).toHaveLength(ROUNDS);
      expect(new Set(asked.map(({ name }) => name)).size).toBe(ROUNDS);
      expect(asked.map(({ how }) => how).filter((how) => how === 'clue')).toHaveLength(2);
      expect(asked.every(({ how }) => how === 'clue' || how === 'where')).toBe(true);
    }
  });

  test('tempat tanpa teka-teki ditanyakan dengan namanya, dan foto dengan fotonya', () => {
    expect(questions(modes, 'dunia', Math.random).every(({ how }) => how === 'where')).toBe(true);
    expect(questions(modes, 'satelit', Math.random).every(({ how }) => how === 'photo')).toBe(true);
  });

  test('bendera: kadang menunjuk negaranya, kadang memilih benderanya dari empat yang berbeda', () => {
    for (let i = 0; i < 40; i++) {
      const asked = questions(modes, 'bendera', Math.random);
      expect(asked.map(({ how }) => how)).toEqual(['flag', 'pick', 'flag', 'pick', 'flag']);
      for (const { how, options, name } of asked) {
        if (how !== 'pick') continue;
        expect(new Set(options!.map((option) => option.name)).size).toBe(4);
        expect(options!.filter((option) => option.name === name)).toHaveLength(1);
      }
    }
  });

  test('campuran mengambil dari semua permainan lain, dengan aturan permainannya', () => {
    const asked = questions({ ...modes, alam: { ...modes.kota!, places: many('alam') }, campuran: { places: [], rule: FAR_RULE, world: true } }, 'campuran', Math.random);
    const from = asked.map(({ name }) => (name.length === 2 ? 'bendera' : name.replace(/\d+/, '')));
    expect(from.sort()).toEqual(['alam', 'bendera', 'dunia', 'kota', 'satelit']);
    expect(asked.find(({ name }) => name.startsWith('kota'))!.mode).toBe(modes.kota);
  });

  test('tiap teka-teki punya tempatnya, terisi di semua bahasa, dan tidak membocorkan namanya', () => {
    const names = [...PLACES, ...CITIES, ...NATURE].map(({ name }) => name.id);
    for (const [id, riddle] of Object.entries(RIDDLES)) {
      expect(names, id).toContain(id);
      const texts = [riddle.id, riddle.en, riddle.ja, riddle.zh, riddle.es, riddle.pt, riddle.hi];
      expect(texts.every(Boolean), id).toBe(true);
      expect(texts[0]!.toLowerCase(), id).not.toContain(id.replace(/^(Gunung|Danau|Pulau|Kepulauan|Kawah) /, '').toLowerCase());
      expect(texts.filter((text) => /[.。?？]$/.test(text!)), id).toEqual([]);
    }
  });
});

describe('bendera dan negaranya', () => {
  test('tiap negara punya bendera dan bentuk, dan titik namanya di dalam negaranya', () => {
    expect(readdirSync('src/images/bendera')).toHaveLength(FLAGS.length);
    for (const code of FLAGS) {
      expect(existsSync(`src/images/bendera/${code.toLowerCase()}.webp`), code).toBe(true);
      const [lon, lat] = shapes[code]!.at;
      expect(kmToNation({ lat, lon }, shapes[code]!), code).toBeLessThan(60);
    }
    expect(LOOKS.flat().every((code) => FLAGS.includes(code))).toBe(true);
  });

  test('di dalam negaranya nol, di luarnya jarak ke perbatasan terdekat', () => {
    expect(kmToNation({ lat: 46.5, lon: 2.5 }, shapes.FR!)).toBe(0);
    expect(kmToNation({ lat: -2, lon: 113.5 }, shapes.ID!)).toBe(0);
    // Madrid ke perbatasan Prancis sekitar 330 km, ke perbatasan Portugal sekitar 260 km.
    expect(Math.abs(kmToNation({ lat: 40.42, lon: -3.7 }, shapes.FR!) - 330)).toBeLessThan(60);
    expect(Math.abs(kmToNation({ lat: 40.42, lon: -3.7 }, shapes.PT!) - 270)).toBeLessThan(60);
  });

  test('jarak melintasi garis tanggal dihitung lewat jalan pendeknya', () => {
    // Dari laut di timur Selandia Baru, seberang garis tanggal.
    expect(kmToNation({ lat: -38, lon: -178 }, shapes.NZ!)).toBeLessThan(500);
  });

  test('negara yang batasnya diperselisihkan tidak digambar', () => {
    for (const code of FLAGS) expect(outline(shapes[code]!) === '', code).toBe(NO_SHAPE.includes(code));
    expect(outline(shapes.CH!)).toMatch(/^M[\d.]+ [\d.]+L[\d. L]+Z$/);
  });
});

test('foto satelit yang hanya untuk ditebak punya berkasnya', () => {
  expect(readdirSync('src/images/satelit').sort()).toEqual(Object.keys(SNAPS).map((id) => `${id}.webp`).sort());
  for (const { name } of Object.values(SNAPS)) expect([name.en, name.ja, name.zh, name.es, name.pt, name.hi].every(Boolean)).toBe(true);
});
