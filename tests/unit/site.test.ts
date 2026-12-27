import { describe, expect, test } from 'vitest';
import { siteUrl } from '../../src/lib/site';

describe('siteUrl', () => {
  test('memakai alamat yang diisi, tanpa garis miring di akhir', () => {
    expect(siteUrl({ SITE_URL: 'https://nama.github.io/' })).toBe('https://nama.github.io');
  });

  test('boleh kosong di komputer sendiri', () => {
    expect(siteUrl({})).toBeUndefined();
    expect(siteUrl({ SITE_URL: '' })).toBeUndefined();
  });

  test('menghentikan penerbitan otomatis jika kosong', () => {
    expect(() => siteUrl({ CI: 'true' })).toThrow('SITE_URL');
  });

  test.each(['nama.github.io', 'https://nama.github.io/portofolio', 'ftp://nama.github.io'])(
    'menolak alamat yang salah: %s',
    (SITE_URL) => {
      expect(() => siteUrl({ SITE_URL })).toThrow('https://nama.github.io');
    },
  );
});
