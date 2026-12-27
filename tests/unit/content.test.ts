import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  accountNote,
  contactsOf,
  cvPath,
  featured,
  isVisible,
  hasText,
  kindsOf,
  located,
  missingText,
  schoolLine,
  toolsOf,
  visibleIcons,
  visibleProfile,
  worksOf,
  pictureFor,
} from '../../src/lib/content';

describe('isVisible', () => {
  const base = { published: true, group: false, groupPermission: false, sample: false };

  test('menampilkan karya pribadi yang sudah terbit', () => {
    expect(isVisible(base, false)).toBe(true);
  });

  test('menyembunyikan karya yang belum terbit', () => {
    expect(isVisible({ ...base, published: false }, false)).toBe(false);
  });

  test('menyembunyikan karya kelompok sampai teman sekelompok mengizinkan', () => {
    expect(isVisible({ ...base, group: true }, false)).toBe(false);
    expect(isVisible({ ...base, group: true, groupPermission: true }, false)).toBe(true);
  });

  test('menampilkan contoh hanya saat diminta', () => {
    expect(isVisible({ ...base, sample: true }, false)).toBe(false);
    expect(isVisible({ ...base, sample: true }, true)).toBe(true);
  });

  test('tetap menyembunyikan contoh yang belum terbit', () => {
    expect(isVisible({ ...base, sample: true, published: false }, true)).toBe(false);
  });
});

describe('featured', () => {
  test('mengambil tiga karya pertama menurut featuredOrder', () => {
    const projects = [4, 2, 1, 3].map((featuredOrder) => ({ featuredOrder }));
    expect(featured(projects).map((p) => p.featuredOrder)).toEqual([1, 2, 3]);
    expect(projects.map((p) => p.featuredOrder)).toEqual([4, 2, 1, 3]);
  });

  test('melewati karya tanpa featuredOrder', () => {
    expect(featured([{ slug: 'biasa' }, { slug: 'unggulan', featuredOrder: 1 }])).toEqual([
      { slug: 'unggulan', featuredOrder: 1 },
    ]);
  });
});

describe('isi bilah gadget', () => {
  test('hanya karya yang punya lokasi', () => {
    const location = { place: { id: 'Semarang' }, lat: -7.05, lon: 110.44 };
    const without: { slug: string; location?: typeof location } = { slug: 'tanpa' };
    expect(located([without, { slug: 'ada', location }])).toEqual([{ slug: 'ada', location }]);
    expect(located([without])).toEqual([]);
  });

  test('catatan tanpa isi dianggap tidak ada', () => {
    expect(hasText(undefined)).toBe(false);
    expect(hasText({ id: '  ' })).toBe(false);
    expect(hasText({ id: 'Pengembangan web dan AI' })).toBe(true);
  });
});

describe('kindsOf dan toolsOf', () => {
  const projects = [
    { kind: 'peta' as const, tools: ['Python', 'Leaflet'] },
    { kind: 'website' as const, tools: ['Astro', 'Python'] },
    { kind: 'website' as const, tools: [] },
    { tools: ['Astro'] },
  ];

  test('hanya jenis yang ada karyanya, dengan urutan tetap', () => {
    expect(kindsOf(projects)).toEqual(['website', 'peta']);
    expect(kindsOf([{}])).toEqual([]);
  });

  test('tiap alat disebut sekali, sesuai urutan karya', () => {
    expect(toolsOf(projects)).toEqual(['Python', 'Leaflet', 'Astro']);
  });
});

const emptyProfile = {
  about: { id: '' },
  education: [],
  skills: [],
  experience: [],
  certificates: [],
};

describe('accountNote', () => {
  const headline = { id: 'Membuat website.', en: 'I build websites.' };
  const school = { institution: 'Universitas Indonesia', program: { id: 'Geografi', en: 'Geography' } };

  test('menyebut pendidikan pertama dalam bahasa pengunjung', () => {
    const later = { institution: 'Kampus lain', program: { id: 'Lain' } };
    expect(accountNote({ headline, education: [school, later] }, 'en')).toBe('Geography, Universitas Indonesia');
  });

  test('tanpa pendidikan memakai kalimat perkenalan', () => {
    expect(accountNote({ headline, education: [] }, 'id')).toBe('Membuat website.');
  });
});

describe('visibleIcons', () => {
  const full = {
    profile: {
      about: { id: 'Halo' },
      education: [{}],
      skills: [{}],
      experience: [{}],
      certificates: [{}],
      email: 'nama@example.com',
    },
    projects: [{ featuredOrder: 1 }],
    gallery: [{}],
  };

  test('menampilkan semua ikon berurutan jika semuanya berisi', () => {
    expect(visibleIcons(full)).toEqual([
      'unggulan',
      'tentang',
      'pengalaman',
      'proyek',
      'galeri',
      'keahlian',
      'sertifikat',
      'kontak',
    ]);
  });

  test('menyembunyikan galeri yang kosong', () => {
    const icons = visibleIcons({
      ...full,
      gallery: [],
    });
    expect(icons).not.toContain('galeri');
    expect(icons).toContain('proyek');
  });

  test('menyembunyikan semua ikon jika belum ada isi', () => {
    expect(visibleIcons({ profile: emptyProfile, projects: [], gallery: [] })).toEqual([]);
  });

  test('menampilkan Proyek tanpa Karya Unggulan jika tidak ada yang diunggulkan', () => {
    expect(visibleIcons({ profile: emptyProfile, projects: [{}], gallery: [] })).toEqual([
      'proyek',
    ]);
  });

  test('menampilkan Kontak jika salah satu alamatnya ada', () => {
    const profile = { ...emptyProfile, github: 'https://github.com/contoh' };
    expect(visibleIcons({ profile, projects: [], gallery: [] })).toEqual(['kontak']);
  });
});

describe('visibleProfile', () => {
  const profile = {
    ...emptyProfile,
    skills: [{ name: 'Asli' }, { name: 'Contoh', sample: true }],
    certificates: [{ name: 'Contoh', sample: true }],
  };

  test('membuang isi contoh dari profil', () => {
    const result = visibleProfile(profile, false);
    expect(result.skills).toEqual([{ name: 'Asli' }]);
    expect(result.certificates).toEqual([]);
  });

  test('mempertahankan isi contoh saat diminta', () => {
    expect(visibleProfile(profile, true).skills).toHaveLength(2);
  });
});

describe('missingText', () => {
  const lengkap = {
    title: { id: 'Judul' },
    goal: { id: 'Tujuan' },
    role: { id: 'Peran' },
    result: { id: 'Hasil' },
    challenge: { id: 'Kendala' },
  };

  test('kosong jika semua teks Indonesia sudah diisi', () => {
    expect(missingText(lengkap)).toEqual([]);
  });

  test('menyebut bagian yang teks Indonesianya kosong', () => {
    expect(missingText({ ...lengkap, role: { id: '' }, result: { id: '  ' } })).toEqual([
      'role',
      'result',
    ]);
  });
});

test('isi website tidak memuat NPM atau nomor telepon', () => {
  const files = readdirSync('src/content', { recursive: true, encoding: 'utf8' }).filter((file) =>
    file.endsWith('.yaml'),
  );
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const lines = readFileSync(`src/content/${file}`, 'utf8').split(/\r?\n/);
    const content = lines.filter((line) => !line.trimStart().startsWith('#')).join('\n');
    expect(content, file).not.toMatch(/\bNPM\b/);
    expect(content, file).not.toMatch(/(\+62|\b08)([\s.-]?\d){8,}/);
  }
});

test('file CV di profil ada di folder public, dengan huruf besar dan kecil yang sama', () => {
  const profile = readFileSync('src/content/profile/profile.yaml', 'utf8');
  const files = profile.split(/^cvFile:.*\r?\n/m)[1]?.match(/^( +\S.*\r?\n)+/)?.[0].match(/[^"' ]+\.pdf/g) ?? [];
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) expect(readdirSync('public')).toContain(file);
});

describe('cvPath', () => {
  const cvFile = { id: 'cv-id.pdf', en: 'cv-en.pdf' };

  test('memilih CV sesuai bahasa, dan CV Inggris untuk bahasa lain', () => {
    expect(cvPath({ cvFile }, 'id', '/portofolio')).toBe('/portofolio/cv-id.pdf');
    expect(cvPath({ cvFile }, 'ja', '/portofolio/')).toBe('/portofolio/cv-en.pdf');
    expect(cvPath({ cvFile }, 'en', '/')).toBe('/cv-en.pdf');
  });

  test('tanpa CV tidak ada tautannya', () => {
    expect(cvPath({}, 'id', '/portofolio')).toBeUndefined();
  });
});

describe('contactsOf', () => {
  test('hanya yang diisi, dengan alamat yang enak dibaca', () => {
    expect(contactsOf({ github: 'https://github.com/SirLubis' })).toEqual([
      { id: 'github', href: 'https://github.com/SirLubis', text: 'github.com/SirLubis' },
    ]);
    expect(
      contactsOf({
        email: 'nama@example.com',
        linkedin: 'https://www.linkedin.com/in/nama/',
        github: 'https://github.com/nama',
      }),
    ).toEqual([
      { id: 'email', href: 'mailto:nama@example.com', text: 'nama@example.com' },
      { id: 'linkedin', href: 'https://www.linkedin.com/in/nama/', text: 'linkedin.com/in/nama' },
      { id: 'github', href: 'https://github.com/nama', text: 'github.com/nama' },
    ]);
    expect(contactsOf({})).toEqual([]);
  });
});

describe('schoolLine', () => {
  const school = { institution: 'Universitas Indonesia', program: { id: 'Geografi', en: 'Geography' } };

  test('tahun ditulis hanya jika diisi', () => {
    expect(schoolLine(school, 'id')).toBe('Geografi, Universitas Indonesia');
    expect(schoolLine({ ...school, period: { id: '2024 - 2028' } }, 'en')).toBe(
      'Geography, Universitas Indonesia (2024 - 2028)',
    );
    // Sekolah menengah tidak punya program studi.
    expect(schoolLine({ institution: 'SMA Contoh', period: { id: '2021 - 2024' } }, 'id')).toBe('SMA Contoh (2021 - 2024)');
  });
});

describe('worksOf', () => {
  const projects = [{ slug: 'peta' }, { slug: 'situs' }];

  test('mengikuti urutan yang ditulis di keahliannya', () => {
    expect(worksOf(['situs', 'peta'], projects)).toEqual([{ slug: 'situs' }, { slug: 'peta' }]);
  });

  test('karya yang tidak tampil dilewati', () => {
    expect(worksOf(['draf', 'peta'], projects)).toEqual([{ slug: 'peta' }]);
  });
});

test('pictureFor memilih gambar untuk sebuah tempat, atau gambar pertama kalau tidak ada', () => {
  const images = [{ src: 'utama' }, { src: 'peta', place: 'ringkas' as const }];
  expect(pictureFor({ images }, 'ringkas')?.src).toBe('peta');
  expect(pictureFor({ images }, 'gadget')?.src).toBe('utama');
  expect(pictureFor({ images: [] }, 'gadget')).toBeUndefined();
});
