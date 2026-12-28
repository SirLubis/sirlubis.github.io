import { t, type Locale, type LocalizedText } from './i18n';

/** Huruf besar, aksen, tanda petik, dan lebar huruf (ＰＤＦ) disamakan. Tanda baca Hindi dan Jepang tetap. */
function simplify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[‘’`´]/g, "'")
    .toLowerCase();
}

/** Benar jika semua kata di `query` ada di salah satu teks. Kueri kosong selalu cocok. */
export function matches(query: string, ...texts: string[]): boolean {
  const content = simplify(texts.join('\n'));
  return simplify(query)
    .split(/\s+/)
    .every((word) => content.includes(word));
}

/** Kata yang pasti ada hasilnya: alat pertama tiap karya, lalu judul karya. */
export function searchIdeas(
  projects: readonly { title: LocalizedText; tools: readonly string[] }[],
  lang: Locale,
): string[] {
  const tools = projects.flatMap(({ tools }) => tools.slice(0, 1));
  const titles = projects.map(({ title }) => t(title, lang));
  return [...new Set([...tools, ...titles])].slice(0, 3);
}
