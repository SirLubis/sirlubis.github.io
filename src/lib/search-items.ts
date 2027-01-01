import { UI } from '../i18n';
import { CREATURES } from './aquarium';
import { APPS, roleLine, type IconId, type Kind, type WindowId } from './content';
import { byCategory, type Category } from './gallery';
import { t, type Locale, type LocalizedText } from './i18n';
import { TRACKS } from './music';

interface Work {
  slug: string;
  title: LocalizedText;
  summary?: LocalizedText;
  goal: LocalizedText;
  tools: readonly string[];
  kind?: Kind;
}

interface Contacts {
  email?: string;
  linkedin?: string;
  github?: string;
  cvFile?: LocalizedText;
  experience?: readonly { organization: string; roles: readonly { title: LocalizedText; unit?: string }[] }[];
}

/** Satu baris di menu Start: sebuah bagian portofolio, sebuah karya, atau sebuah gambar di Galeri. */
export interface SearchItem {
  title: string;
  /** Keterangan satu baris. Boleh kosong. */
  note: string;
  /** Semua teks yang ikut dicari. */
  keywords: string;
  open: { section: WindowId } | { project: string } | { photo: number };
}

/** Keterangan bagian utama di menu Start. Bagian lain cukup namanya. */
export function sectionNote(
  section: IconId,
  { featured, profile }: { featured: readonly Pick<Work, 'title'>[]; profile: Contacts },
  lang: Locale,
): string {
  const ui = UI[lang];
  switch (section) {
    case 'unggulan':
      return featured.length === 1
        ? t(featured[0].title, lang)
        : ui['start.featured'].replace('{count}', String(featured.length));
    case 'tentang':
      return ui['start.about'];
    case 'proyek':
      return ui['start.projects'];
    case 'kontak':
      return [
        profile.email && ui['contact.email'],
        profile.linkedin && 'LinkedIn',
        profile.github && 'GitHub',
      ]
        .filter(Boolean)
        .join(', ');
    default:
      return '';
  }
}

/** Semua yang bisa dicari di menu Start: bagian yang terisi, semua karya, aplikasinya, lalu isi Galeri. */
export function searchItems(
  site: {
    icons: readonly IconId[];
    projects: readonly Work[];
    featured: readonly Pick<Work, 'title'>[];
    profile: Contacts;
    gallery?: readonly { title: LocalizedText; note?: LocalizedText; category: Category }[];
  },
  lang: Locale,
): SearchItem[] {
  const ui = UI[lang];
  return [
    ...site.icons.map((section) => {
      const title = ui[`section.${section}`];
      const note = sectionNote(section, site, lang);
      // Pengalaman dan CV tidak punya jendela sendiri.
      const jobs = (section === 'tentang' && site.profile.experience) || [];
      const inside = jobs.flatMap(({ organization, roles }) => [
        ui['section.pengalaman'],
        organization,
        ...roles.map((role) => roleLine(role, lang)),
      ]);
      if (section === 'kontak' && site.profile.cvFile) inside.push('CV', ui['section.cv']);
      return { title, note, keywords: [title, note, ...inside].join('\n'), open: { section } };
    }),
    ...site.projects.map(({ slug, title, summary, goal, tools, kind }) => {
      const name = t(title, lang);
      const kindName = kind ? ui[`kind.${kind}`] : '';
      const note = (summary && t(summary, lang)) || kindName;
      const keywords = [name, note, kindName, t(goal, lang), ...tools].join('\n');
      return { title: name, note, keywords, open: { project: slug } };
    }),
    ...APPS.map((app) => {
      const title = ui[`section.${app}`];
      const note = ui[({ bumi: 'earth.note', musik: 'music.note', akuarium: 'tank.note', lukis: 'paint.note', tebak: 'guess.note' } as const)[app]];
      const more = {
        bumi: [],
        musik: [...TRACKS.flatMap((track) => [track.title, track.composer]), ui['beat.title']],
        akuarium: CREATURES.flatMap(({ id, latin }) => [ui[`fish.${id}`], latin]),
        lukis: [],
        tebak: [ui['kind.game']],
      }[app];
      return { title, note, keywords: [title, note, ui['apps.title'], ...more].join('\n'), open: { section: app } };
    }),
    // Nomornya sama dengan urutan gambarnya di jendela Galeri.
    ...byCategory(site.gallery ?? [])
      .flatMap(({ items }) => items)
      .map(({ title, note, category }, photo) => {
        const [name, kind] = [t(title, lang), ui[`gallery.${category}`]];
        return { title: name, note: kind, keywords: [name, kind, note ? t(note, lang) : ''].join('\n'), open: { photo } };
      }),
  ];
}
