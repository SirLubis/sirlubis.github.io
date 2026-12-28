import { describe, expect, test } from 'vitest';
import { entered, HOME, left, opened, shut, target, type Path } from '../../src/lib/phone-path';

const names = (path: Path) => path.map(({ app, part }) => (part ? `${app}/${part}` : app)).join(' > ');

describe('jalan yang sudah ditempuh di HP', () => {
  test('dari layar utama ke aplikasi, lalu kembali ke layar utama', () => {
    const inside = opened(HOME, 'galeri');
    expect(names(inside)).toBe('galeri');
    expect(target(inside)).toBeNull();
    expect(left(inside)).toEqual(HOME);
  });

  test('dari daftar ke satu karya: kembali naik ke daftarnya dulu', () => {
    const work = entered(opened(HOME, 'proyek'), 'proyek', 'kost-for-you');
    expect(names(work)).toBe('proyek > proyek/kost-for-you');
    expect(target(work)).toEqual({ app: 'proyek', part: '' });
    expect(names(left(work))).toBe('proyek');
  });

  test('karya yang dibuka langsung dari layar utama tetap punya daftar di atasnya', () => {
    expect(names(opened(HOME, 'proyek', 'kost-for-you'))).toBe('proyek > proyek/kost-for-you');
  });

  test('karya yang dibuka dari aplikasi lain kembali ke aplikasi itu, bukan ke daftar yang belum pernah dilihat', () => {
    const work = opened(opened(HOME, 'unggulan'), 'proyek', 'kost-for-you');
    expect(names(work)).toBe('unggulan > proyek/kost-for-you');
    expect(target(work)).toEqual({ app: 'unggulan', part: '' });
  });

  test('karya berikutnya menggantikan yang sekarang, jadi kembalinya tetap sekali', () => {
    const next = entered(opened(HOME, 'proyek', 'kost-for-you'), 'proyek', 'laero-pdf');
    expect(names(next)).toBe('proyek > proyek/laero-pdf');
  });

  test('isinya menutup sendiri: jalannya ikut naik satu tingkat', () => {
    expect(names(entered(opened(HOME, 'tebak', 'dalam'), 'tebak', ''))).toBe('tebak');
    // Karya dari Unggulan yang ditutup menjadi daftar proyek biasa.
    const work = opened(opened(HOME, 'unggulan'), 'proyek', 'kost-for-you');
    expect(names(entered(work, 'proyek', ''))).toBe('unggulan > proyek');
  });

  test('kembali ke aplikasi yang sudah dilewati memotong jalannya, tidak berputar-putar', () => {
    const far = opened(opened(opened(HOME, 'tentang'), 'proyek'), 'kontak');
    expect(names(far)).toBe('tentang > proyek > kontak');
    expect(names(opened(far, 'tentang'))).toBe('tentang');
  });

  test('membuka lagi aplikasi yang sedang di depan tidak mengubah apa pun', () => {
    const work = opened(HOME, 'proyek', 'kost-for-you');
    expect(opened(work, 'proyek', 'kost-for-you')).toBe(work);
  });

  test('perubahan di aplikasi yang tidak di depan diabaikan', () => {
    const inside = opened(HOME, 'galeri');
    expect(entered(inside, 'tebak', 'dalam')).toBe(inside);
  });

  test('aplikasi yang ditutup hilang dari jalannya', () => {
    const far = opened(opened(HOME, 'tentang'), 'tebak', 'dalam');
    expect(names(far)).toBe('tentang > tebak/dalam');
    expect(names(shut(far, 'tebak'))).toBe('tentang');
    expect(shut(HOME, 'tebak')).toBe(HOME);
  });

  test('di layar utama tidak bisa naik lagi', () => {
    expect(left(HOME)).toEqual(HOME);
  });
});
