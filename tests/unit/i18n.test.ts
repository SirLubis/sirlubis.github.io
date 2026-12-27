import { describe, expect, test } from 'vitest';
import { htmlLang, localePath, pickLocale, switchLocale, t, keepTogether } from '../../src/lib/i18n';

describe('pickLocale', () => {
  test('mencocokkan varian bahasa ke bahasa dasarnya', () => {
    expect(pickLocale(['zh-TW'])).toBe('zh');
    expect(pickLocale(['pt-PT'])).toBe('pt');
  });

  test('melewati bahasa yang tidak didukung dan memakai pilihan berikutnya', () => {
    expect(pickLocale(['fr-FR', 'ja'])).toBe('ja');
  });

  test('memakai bahasa Inggris jika tidak ada yang cocok', () => {
    expect(pickLocale(['fr'])).toBe('en');
    expect(pickLocale([])).toBe('en');
  });

  test('mendahulukan bahasa yang pernah dipilih pengunjung', () => {
    expect(pickLocale(['ja'], 'id')).toBe('id');
  });

  test('mengabaikan pilihan tersimpan yang tidak dikenal', () => {
    expect(pickLocale(['ja'], 'xx')).toBe('ja');
  });
});

describe('t', () => {
  test('memakai teks Inggris jika terjemahan tidak ada', () => {
    expect(t({ id: 'Halo', en: 'Hello' }, 'ja')).toBe('Hello');
  });

  test('memakai teks Indonesia jika teks Inggris juga tidak ada', () => {
    expect(t({ id: 'Halo' }, 'ja')).toBe('Halo');
  });

  test('menganggap terjemahan kosong sebagai tidak ada', () => {
    expect(t({ id: 'Halo', en: '' }, 'en')).toBe('Halo');
  });
});

describe('htmlLang', () => {
  test('memakai kode lengkap untuk Mandarin sederhana dan Portugis Brasil', () => {
    expect(htmlLang('zh')).toBe('zh-CN');
    expect(htmlLang('pt')).toBe('pt-BR');
  });

  test('memakai kode dasar untuk bahasa lain', () => {
    expect(htmlLang('id')).toBe('id');
  });
});

describe('localePath', () => {
  test('menaruh bahasa setelah alamat dasar', () => {
    expect(localePath('/portofolio', 'ja')).toBe('/portofolio/ja/');
    expect(localePath('/portofolio', 'ja', 'ringkas/')).toBe('/portofolio/ja/ringkas/');
  });

  test('tidak menggandakan garis miring', () => {
    expect(localePath('/portofolio/', 'ja')).toBe('/portofolio/ja/');
    expect(localePath('/', 'ja')).toBe('/ja/');
  });
});

describe('switchLocale', () => {
  test('mengganti bahasa dan tetap di halaman yang sama', () => {
    expect(switchLocale('/portofolio/id/proyek/peta/', '/portofolio', 'ja')).toBe(
      '/portofolio/ja/proyek/peta/',
    );
    expect(switchLocale('/id/ringkas/', '/', 'pt')).toBe('/pt/ringkas/');
  });

  test('dari halaman akar menuju halaman utama bahasa itu', () => {
    expect(switchLocale('/portofolio/', '/portofolio', 'ja')).toBe('/portofolio/ja/');
    expect(switchLocale('/portofolio', '/portofolio', 'ja')).toBe('/portofolio/ja/');
  });
});

test('keepTogether menjaga angka sebaris dengan satuannya', () => {
  expect(keepTogether('naik 94 m, 23,8 menit (r = −0,11)')).toBe('naik 94\u00a0m, 23,8\u00a0menit (r\u00a0=\u00a0−0,11)');
  expect(keepTogether('66 kos, 13 gedung, 2 mobil')).toBe('66 kos, 13 gedung, 2 mobil');
});
