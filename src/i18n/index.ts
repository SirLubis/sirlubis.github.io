import type { Locale } from '../lib/i18n';
import en from './ui/en.json';
import es from './ui/es.json';
import hi from './ui/hi.json';
import id from './ui/id.json';
import ja from './ui/ja.json';
import pt from './ui/pt.json';
import zh from './ui/zh.json';

export type UiKey = keyof typeof id;

/** Teks tombol, menu, dan judul bagian. Isi karya ada di `src/content`. */
export const UI: Record<Locale, Record<UiKey, string>> = { id, en, ja, zh, es, pt, hi };
