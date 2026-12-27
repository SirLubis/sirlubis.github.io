import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { featured, isVisible, visibleIcons, visibleProfile } from './lib/content';

const showSamples = import.meta.env.PUBLIC_SHOW_SAMPLES === '1';

export type Project = CollectionEntry<'projects'>['data'] & { slug: string };

/** Semua isi yang boleh dilihat pengunjung. Halaman tidak membaca koleksi langsung. */
export async function loadSite() {
  const [projectEntries, galleryEntries, profileEntry] = await Promise.all([
    getCollection('projects', ({ data }) => isVisible(data, showSamples)),
    getCollection('gallery', ({ data }) => isVisible(data, showSamples)),
    getEntry('profile', 'profile'),
  ]);
  if (!profileEntry) throw new Error('src/content/profile/profile.yaml tidak ditemukan');

  const projects: Project[] = projectEntries
    .map(({ id, data }) => ({ ...data, slug: id }))
    .sort(
      (a, b) =>
        (a.featuredOrder ?? Infinity) - (b.featuredOrder ?? Infinity) ||
        a.slug.localeCompare(b.slug),
    );
  const gallery = galleryEntries.sort((a, b) => a.id.localeCompare(b.id)).map(({ data }) => data);
  const profile = visibleProfile(profileEntry.data, showSamples);
  const sections = visibleIcons({ profile, projects, gallery });

  return {
    profile,
    projects,
    gallery,
    featured: featured(projects),
    /** Bagian di versi ringkas. */
    sections,
    /** Ikon dan jendela di desktop. Pengalaman ada di dalam jendela Tentang Saya. */
    icons: sections.filter((section) => section !== 'pengalaman'),
  };
}

export type Site = Awaited<ReturnType<typeof loadSite>>;
