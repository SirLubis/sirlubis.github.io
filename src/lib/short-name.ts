import { UI, type UiKey } from '../i18n';
import type { WindowId } from './content';
import type { Locale } from './i18n';

/** Nama yang muat di bawah ikon dan di tombol Kembali HP. Yang namanya sudah pendek memakai nama lengkapnya. */
export function shortName(id: WindowId, lang: Locale): string {
  const names: Partial<Record<string, string>> = UI[lang];
  return names[`phone.${id}`] ?? UI[lang][`section.${id}` as UiKey];
}
