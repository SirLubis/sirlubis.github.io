/**
 * Batas layar HP, satu untuk semua berkas: HP tegak dari lebarnya, dan HP miring dari layarnya yang pendek dan disentuh.
 * Jendela laptop yang kebetulan pendek tetap laptop, karena penunjuknya mouse.
 */
const PHONE = ['(max-width: 767px)', '(min-width: 768px) and (max-width: 1000px) and (max-height: 480px) and (pointer: coarse)'];
/** Kebalikan PHONE. Ditulis terpisah karena browser lama belum mengenal `not (…)` di dalam syaratnya. */
const LAPTOP = [
  '(min-width: 1000.02px)',
  '(min-width: 768px) and (min-height: 480.02px)',
  '(min-width: 768px) and (pointer: fine)',
  '(min-width: 768px) and (pointer: none)',
];

export const PHONE_QUERY = PHONE.join(', ');

const NAMES = { '(--hp)': PHONE, '(--laptop)': LAPTOP };

/** `@media (--hp) and (max-height: 700px)` menjadi syarat yang dikenal browser, satu untuk tiap kemungkinannya. */
export function expandQuery(query: string): string {
  let parts = query.split(',').map((part) => part.trim());
  for (const [name, choices] of Object.entries(NAMES)) {
    parts = parts.flatMap((part) => (part.includes(name) ? choices.map((choice) => part.replace(name, choice)) : part));
  }
  return parts.join(', ');
}
