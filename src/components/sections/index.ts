import type { IconId } from '../../lib/content';
import Galeri from './Galeri.astro';
import Keahlian from './Keahlian.astro';
import Kontak from './Kontak.astro';
import Pengalaman from './Pengalaman.astro';
import Proyek from './Proyek.astro';
import Sertifikat from './Sertifikat.astro';
import Tentang from './Tentang.astro';
import Unggulan from './Unggulan.astro';

/** Isi tiap bagian di versi ringkas. Jendela desktop memakainya juga, kecuali yang ada di `windows/`. */
export const SECTIONS = {
  unggulan: Unggulan,
  tentang: Tentang,
  proyek: Proyek,
  galeri: Galeri,
  keahlian: Keahlian,
  pengalaman: Pengalaman,
  sertifikat: Sertifikat,
  kontak: Kontak,
} satisfies Record<IconId, unknown>;
