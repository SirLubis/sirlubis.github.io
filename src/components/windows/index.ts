import { SECTIONS } from '../sections';
import Galeri from './Galeri.astro';
import Keahlian from './Keahlian.astro';
import Kontak from './Kontak.astro';
import Proyek from './Proyek.astro';
import Tentang from './Tentang.astro';

/** Isi tiap jendela. Yang belum punya susunan sendiri memakai susunan versi ringkas. */
export const WINDOWS = { ...SECTIONS, tentang: Tentang, proyek: Proyek, galeri: Galeri, keahlian: Keahlian, kontak: Kontak };
