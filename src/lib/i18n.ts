export const LOCALES = ['id', 'en', 'ja', 'zh', 'es', 'pt', 'hi'] as const;

export type Locale = (typeof LOCALES)[number];

/** Teks Indonesia wajib ada karena menjadi sumber dan cadangan terakhir. */
export type LocalizedText = { id: string } & Partial<Record<Exclude<Locale, 'id'>, string>>;

function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/**
 * Memilih bahasa awal: pilihan tersimpan, lalu urutan bahasa browser, lalu Inggris.
 * Varian seperti `zh-TW` dicocokkan ke bahasa dasarnya (`zh`).
 */
export function pickLocale(preferred: readonly string[], saved?: string | null): Locale {
  if (saved && isLocale(saved)) return saved;

  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }

  return 'en';
}

/** Teks dalam bahasa yang diminta. Jika kosong: Inggris, lalu Indonesia. */
export function t(text: LocalizedText, locale: Locale): string {
  return text[locale] || text.en || text.id;
}

const HTML_LANG: Partial<Record<Locale, string>> = { zh: 'zh-CN', pt: 'pt-BR' };

/** Kode bahasa untuk atribut `lang` dan `hreflang`. */
export function htmlLang(locale: Locale): string {
  return HTML_LANG[locale] ?? locale;
}

/** Alamat halaman dalam satu bahasa, misalnya `/portofolio/ja/ringkas/`. */
export function localePath(base: string, locale: Locale, rest = ''): string {
  return `${base.replace(/\/$/, '')}/${locale}/${rest}`;
}

/** Alamat halaman yang sama dalam bahasa lain. */
export function switchLocale(pathname: string, base: string, to: Locale): string {
  const path = pathname.slice(base.replace(/\/$/, '').length).replace(/^\//, '');
  const [first, ...rest] = path.split('/');
  return localePath(base, to, isLocale(first) ? rest.join('/') : '');
}

/** Angka tetap sebaris dengan satuannya, dan "r = −0,11" tidak terbelah. */
export function keepTogether(text: string): string {
  return text.replace(/(\d) (?=(k?m|menit|minutes|minutos|मिनट|मी|किमी|लाख|juta|million|millones|milhão)(?![\p{L}\p{M}]))/gu, '$1\u00a0').replace(/r = (?=\S)/g, 'r\u00a0=\u00a0');
}
