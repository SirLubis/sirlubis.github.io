import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { SCENES } from '../../src/lib/citra';
import type { WindowId } from '../../src/lib/content';
import { TOOLS } from '../../src/lib/paint';

const ICONS: Record<'cv' | WindowId | 'ringkas' | 'sampah-kosong' | 'lonceng', true> = {
  unggulan: true,
  tentang: true,
  proyek: true,
  galeri: true,
  keahlian: true,
  pengalaman: true,
  sertifikat: true,
  cv: true,
  kontak: true,
  sampah: true,
  'sampah-kosong': true,
  ringkas: true,
  tebak: true,
  bumi: true,
  musik: true,
  lukis: true,
  akuarium: true,
  lonceng: true,
  latar: true,
};

describe('gambar', () => {
  test.each(Object.keys(ICONS))('ikon "%s" punya gambar, juga jika bagiannya masih kosong', (id) => {
    expect(existsSync(`src/images/icons/${id}.webp`)).toBe(true);
  });

  test('setiap foto ringan dan tercatat asal serta pembuatnya', () => {
    const credits = readFileSync('docs/kredit-foto.md', 'utf8');
    const photos = readdirSync('src/images/foto');
    expect(photos.length).toBeGreaterThan(0);
    for (const photo of photos) {
      expect(statSync(`src/images/foto/${photo}`).size, photo).toBeLessThan(450_000);
      expect(credits, photo).toContain(`\`${photo}\``);
    }
  });

  test('foto satelit dekat lengkap, ringan, dan sumbernya tercatat', () => {
    const credits = readFileSync('docs/kredit-foto.md', 'utf8');
    for (const id of Object.keys(SCENES)) {
      for (const level of [1, 2, 3]) expect(statSync(`src/images/citra/${id}-${level}.webp`).size, `${id}-${level}`).toBeLessThan(450_000);
    }
    expect(readdirSync('src/images/citra')).toHaveLength(Object.keys(SCENES).length * 3);
    expect(credits).toContain('EOX IT Services GmbH');
  });

  test('setiap alat Lukis punya gambar', () => {
    for (const tool of TOOLS) expect(existsSync(`src/images/alat/${tool}.webp`), tool).toBe(true);
  });

  test('gambar pratinjau tautan berupa PNG 1200x630 yang ringan', () => {
    const png = readFileSync('public/images/pratinjau.png');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(600_000);
  });
});
