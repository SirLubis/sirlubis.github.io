import { t, type Locale, type LocalizedText } from './i18n';

export interface Visibility {
  published: boolean;
  group: boolean;
  groupPermission: boolean;
  sample: boolean;
}

/** Karya kelompok baru tampil setelah teman sekelompok mengizinkan. */
export function isVisible(entry: Visibility, showSamples: boolean): boolean {
  if (!entry.published) return false;
  if (entry.group && !entry.groupPermission) return false;
  return !entry.sample || showSamples;
}

/** Paling banyak tiga karya, urut `featuredOrder`. */
export function featured<T extends { featuredOrder?: number }>(projects: readonly T[]): T[] {
  return projects
    .filter((project) => project.featuredOrder !== undefined)
    .sort((a, b) => a.featuredOrder! - b.featuredOrder!)
    .slice(0, 3);
}

/** Jenis karya di panel kiri jendela, sesuai urutan tampilnya. */
export const KINDS = ['website', 'game', 'peta'] as const;

export type Kind = (typeof KINDS)[number];

/** Grafik temuan. Gambarnya ada di components/FindingChart.astro. */
export const CHARTS = ['climb', 'price', 'hidden', 'seabed', 'distance', 'weights', 'visitors', 'reasons'] as const;

export type Chart = (typeof CHARTS)[number];

/** Jenis yang ada karyanya. */
export function kindsOf(projects: readonly { kind?: Kind }[]): Kind[] {
  return KINDS.filter((kind) => projects.some((project) => project.kind === kind));
}

/** Semua alat yang dipakai di karya, masing-masing sekali. */
export function toolsOf(projects: readonly { tools: readonly string[] }[]): string[] {
  return [...new Set(projects.flatMap(({ tools }) => tools))];
}

/** Karya yang menjadi bukti sebuah keahlian. Yang tidak tampil dilewati. */
export function worksOf<T extends { slug: string }>(slugs: readonly string[], projects: readonly T[]): T[] {
  return slugs.flatMap((slug) => projects.find((project) => project.slug === slug) ?? []);
}

/** Karya yang lokasinya diisi, untuk bola dunia di bilah gadget. */
export function located<T extends { location?: object }>(
  projects: readonly T[],
): (T & { location: NonNullable<T['location']> })[] {
  return projects.filter(
    (project): project is T & { location: NonNullable<T['location']> } =>
      project.location !== undefined,
  );
}

/** Tempat yang memakai gambar karyanya sendiri, supaya gambar yang sama tidak berulang di mana-mana. */
export const PLACES = ['unggulan', 'ringkas', 'gadget'] as const;

export type Place = (typeof PLACES)[number];

/** Gambar karya untuk sebuah tempat. Tanpa pilihan khusus, yang dipakai gambar pertama. */
export function pictureFor<T extends { place?: Place }>({ images }: { images: readonly T[] }, place?: Place): T | undefined {
  return (place && images.find((image) => image.place === place)) ?? images[0];
}

/** Teks opsional yang benar-benar diisi. */
export function hasText(text: LocalizedText | undefined): text is LocalizedText {
  return Boolean(text?.id.trim());
}

interface Sampled {
  sample?: boolean;
}

interface ProfileLists {
  education: readonly Sampled[];
  skills: readonly Sampled[];
  experience: readonly Sampled[];
  certificates: readonly Sampled[];
}

/** Profil tanpa isi contoh, kecuali contoh memang diminta. */
export function visibleProfile<T extends ProfileLists>(profile: T, showSamples: boolean): T {
  const keep = <Item extends Sampled>(items: readonly Item[]) =>
    items.filter((item) => showSamples || !item.sample);

  return {
    ...profile,
    education: keep(profile.education),
    skills: keep(profile.skills),
    experience: keep(profile.experience),
    certificates: keep(profile.certificates),
  };
}

interface School {
  institution: string;
  program?: LocalizedText;
  period?: LocalizedText;
}

/** Satu baris pendidikan. Tahunnya boleh belum diisi. */
export function schoolLine({ institution, program, period }: School, lang: Locale): string {
  const line = program ? `${t(program, lang)}, ${institution}` : institution;
  return period ? `${line} (${t(period, lang)})` : line;
}

export interface Contact {
  id: 'email' | 'linkedin' | 'github';
  href: string;
  /** Alamat tanpa `https://www.`, supaya enak dibaca. */
  text: string;
}

/** Cara menghubungi yang sudah diisi. */
export function contactsOf(profile: { email?: string; linkedin?: string; github?: string }): Contact[] {
  const { email, linkedin, github } = profile;
  const site = (id: Contact['id'], href: string): Contact => ({
    id,
    href,
    text: href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''),
  });
  return [
    ...(email ? [{ id: 'email' as const, href: `mailto:${email}`, text: email }] : []),
    ...(linkedin ? [site('linkedin', linkedin)] : []),
    ...(github ? [site('github', github)] : []),
  ];
}

/** Alamat file CV. Bahasa yang tidak punya CV sendiri mendapat CV Inggris. */
export function cvPath({ cvFile }: { cvFile?: LocalizedText }, lang: Locale, base: string): string | undefined {
  return cvFile && `${base.replace(/\/$/, '')}/${t(cvFile, lang)}`;
}

/** Keterangan di bawah nama akun: pendidikan pertama, atau kalimat perkenalan jika belum diisi. */
export function accountNote(
  profile: {
    headline: LocalizedText;
    education: readonly School[];
  },
  lang: Locale,
): string {
  const [school] = profile.education;
  return school ? schoolLine({ ...school, period: undefined }, lang) : t(profile.headline, lang);
}

/** Peran beserta bagiannya di organisasi, misalnya "Staf, Biro Morena". */
export function roleLine({ title, unit }: { title: LocalizedText; unit?: string }, lang: Locale): string {
  const comma = { ja: '、', zh: '，' }[lang as string] ?? ', ';
  return unit ? `${t(title, lang)}${comma}${unit}` : t(title, lang);
}

export type IconId =
  | 'unggulan'
  | 'tentang'
  | 'proyek'
  | 'galeri'
  | 'keahlian'
  | 'pengalaman'
  | 'sertifikat'
  | 'kontak';

/** Aplikasi di desktop. */
export const APPS = ['bumi', 'musik', 'akuarium', 'lukis', 'tebak'] as const;

/** Jendela yang bukan bagian portofolio: tidak ikut dilewati panah di jendela lain. */
export const EXTRAS = [...APPS, 'latar', 'sampah'] as const;

export type WindowId = IconId | (typeof EXTRAS)[number];

interface SiteData {
  profile: ProfileLists & {
    about: LocalizedText;
    email?: string;
    linkedin?: string;
    github?: string;
  };
  projects: readonly { featuredOrder?: number }[];
  gallery: readonly unknown[];
}

/** Bagian yang ada isinya. `data` harus sudah disaring dengan `isVisible`. */
export function visibleIcons({ profile, projects, gallery }: SiteData): IconId[] {
  const filled: [IconId, boolean][] = [
    ['unggulan', featured(projects).length > 0],
    ['tentang', profile.about.id !== '' || profile.education.length > 0],
    ['pengalaman', profile.experience.length > 0],
    ['proyek', projects.length > 0],
    ['galeri', gallery.length > 0],
    ['keahlian', profile.skills.length > 0],
    ['sertifikat', profile.certificates.length > 0],
    ['kontak', Boolean(profile.email || profile.linkedin || profile.github)],
  ];
  return filled.filter(([, hasContent]) => hasContent).map(([icon]) => icon);
}

const REQUIRED_TEXT = ['title', 'goal', 'role', 'result', 'challenge'] as const;

/** Bagian proyek yang teks Indonesianya masih kosong. */
export function missingText(
  project: Record<(typeof REQUIRED_TEXT)[number], LocalizedText>,
): string[] {
  return REQUIRED_TEXT.filter((field) => !project[field].id.trim());
}
