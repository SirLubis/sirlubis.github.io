import { describe, expect, test } from 'vitest';
import { matches, searchIdeas } from '../../src/lib/search';

describe('matches', () => {
  test('mengabaikan huruf besar, aksen, dan spasi berlebih', () => {
    expect(matches('PYTHON', 'Kost For You', 'Python, Leaflet')).toBe(true);
    expect(matches('  kost  undip ', 'Kost For You: Undip Edition')).toBe(true);
    expect(matches('geografia', 'Geografía')).toBe(true);
    expect(matches('Geografía', 'GEOGRAFIA')).toBe(true);
  });

  test('petik lurus dari papan ketik cocok dengan petik lengkung di judulnya', () => {
    expect(matches("can't resist", 'Can’t Resist the Groove')).toBe(true);
    expect(matches('can’t', "Can't")).toBe(true);
  });

  test('semua kata harus ada, tetapi boleh di teks yang berbeda', () => {
    expect(matches('kost python', 'Kost For You', 'Python')).toBe(true);
    expect(matches('kost astro', 'Kost For You', 'Python')).toBe(false);
  });

  test('menemukan aksara Jepang, Mandarin, dan Hindi', () => {
    expect(matches('地図', 'インタラクティブな地図、徒歩圏の表示')).toBe(true);
    expect(matches('地图', '提供交互式地图')).toBe(true);
    expect(matches('नक्शा', 'इंटरैक्टिव नक्शा')).toBe(true);
    // Lebar penuh dan spasi Jepang, seperti yang keluar dari keyboard Jepang.
    expect(matches('ＰＤＦ　ツール', 'PDF ツール')).toBe(true);
  });

  test('kueri kosong cocok dengan semuanya', () => {
    expect(matches('', 'apa saja')).toBe(true);
    expect(matches('   ')).toBe(true);
  });
});

describe('searchIdeas', () => {
  const work = (title: string, ...tools: string[]) => ({ title: { id: title }, tools });

  test('alat pertama tiap karya, lalu judulnya, tanpa pengulangan', () => {
    const projects = [work('Peta Kos', 'Python', 'Leaflet'), work('Alat PDF', 'Astro'), work('Situs', 'Astro')];
    expect(searchIdeas(projects, 'id')).toEqual(['Python', 'Astro', 'Peta Kos']);
  });

  test('tetap ada saran jika karyanya tanpa alat', () => {
    expect(searchIdeas([work('Peta Kos')], 'en')).toEqual(['Peta Kos']);
    expect(searchIdeas([], 'id')).toEqual([]);
  });
});
