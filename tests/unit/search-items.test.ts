import { describe, expect, test } from 'vitest';
import { matches } from '../../src/lib/search';
import { searchItems, sectionNote } from '../../src/lib/search-items';

const work = (slug: string, title: string, extra: object = {}) => ({
  slug,
  title: { id: title },
  goal: { id: `Tujuan ${title}` },
  tools: [] as string[],
  ...extra,
});
const kost = work('kost', 'Peta Kos', {
  summary: { id: 'WebGIS pencari kos', en: 'A map for finding rooms' },
  tools: ['Python', 'Leaflet'],
  kind: 'peta',
});
const pdf = work('pdf', 'Alat PDF', { tools: ['Astro'], kind: 'website' });
const site = {
  icons: ['unggulan', 'tentang', 'proyek', 'keahlian', 'kontak'] as const,
  projects: [kost, pdf, work('polos', 'Karya Polos')],
  featured: [kost, pdf],
  profile: { github: 'https://github.com/contoh', email: undefined, linkedin: undefined },
};

describe('sectionNote', () => {
  test('menghitung karya unggulan, atau menyebut judulnya jika hanya satu', () => {
    expect(sectionNote('unggulan', site, 'id')).toBe('2 karya pilihan');
    expect(sectionNote('unggulan', { ...site, featured: [kost] }, 'id')).toBe('Peta Kos');
  });

  test('kontak hanya menyebut yang sudah diisi', () => {
    expect(sectionNote('kontak', site, 'id')).toBe('GitHub');
    const profile = { ...site.profile, email: 'a@contoh.id' };
    expect(sectionNote('kontak', { ...site, profile }, 'id')).toBe('Email, GitHub');
  });

  test('bagian lain cukup namanya', () => {
    expect(sectionNote('keahlian', site, 'id')).toBe('');
  });
});

describe('searchItems', () => {
  const items = searchItems(site, 'id');
  const find = (query: string) =>
    items.filter(({ keywords }) => matches(query, keywords)).map(({ title }) => title);

  test('gambar di Galeri ditemukan dari judul dan jenisnya, sesuai urutan tampilnya', () => {
    const gallery = [
      { title: { id: 'Kartu Biro' }, category: 'desain' as const },
      { title: { id: 'Peta Lereng', en: 'Slope Map' }, category: 'peta' as const },
    ];
    const found = searchItems({ ...site, gallery }, 'id').filter(({ open }) => 'photo' in open);
    expect(found.map(({ title, open }) => [title, open])).toEqual([
      ['Peta Lereng', { photo: 0 }],
      ['Kartu Biro', { photo: 1 }],
    ]);
    expect(matches('kartu desain', found[1]!.keywords)).toBe(true);
    expect(searchItems({ ...site, gallery }, 'en').some(({ title }) => title === 'Slope Map')).toBe(true);
  });

  test('semua bagian, semua karya, lalu aplikasinya', () => {
    expect(items.map(({ open }) => ('section' in open ? open.section : 'project' in open ? open.project : open.photo))).toEqual([
      ...site.icons,
      'kost',
      'pdf',
      'polos',
      'bumi',
      'musik',
      'akuarium',
      'lukis',
      'tebak',
    ]);
    expect(find('technomania')).toEqual(['Pemutar Musik']);
    expect(find('papan beat')).toEqual(['Pemutar Musik']);
    expect(find('ikan badut')).toEqual(['Akuarium']);
    expect(find('tebak letak')).toEqual(['Tebak Letak']);
  });

  test('menemukan nama bagian, judul, tujuan, alat, dan jenis karya', () => {
    expect(find('keahlian')).toEqual(['Keahlian']);
    expect(find('alat pdf')).toEqual(['Alat PDF']);
    expect(find('tujuan karya polos')).toEqual(['Karya Polos']);
    expect(find('python')).toEqual(['Peta Kos']);
    expect(find('peta dan data')).toEqual(['Peta Kos']);
  });

  test('pengalaman ditemukan di Tentang Saya', () => {
    const experience = [{ organization: 'Himpunan', roles: [{ title: { id: 'Staf' }, unit: 'Biro Peta' }] }];
    const found = searchItems({ ...site, profile: { ...site.profile, experience } }, 'id');
    for (const query of ['pengalaman', 'himpunan', 'staf biro peta']) {
      expect(found.filter(({ keywords }) => matches(query, keywords)).map(({ title }) => title)).toEqual(['Tentang Saya']);
    }
  });

  test('CV ditemukan di Kontak, dan hanya jika ada', () => {
    const search = (all: typeof items) => all.filter(({ keywords }) => matches('cv', keywords)).map(({ title }) => title);
    expect(search(items)).toEqual([]);
    expect(search(searchItems({ ...site, profile: { ...site.profile, cvFile: { id: 'berkas.pdf' } } }, 'id'))).toEqual(['Kontak']);
  });

  test('keterangan karya: ringkasannya, lalu jenisnya, lalu kosong', () => {
    const notes = Object.fromEntries(items.map(({ title, note }) => [title, note]));
    expect(notes['Peta Kos']).toBe('WebGIS pencari kos');
    expect(notes['Alat PDF']).toBe('Website');
    expect(notes['Karya Polos']).toBe('');
    expect(searchItems(site, 'en').find(({ title }) => title === 'Peta Kos')?.note).toBe('A map for finding rooms');
  });
});
