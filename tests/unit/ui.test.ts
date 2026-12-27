import { describe, expect, test } from 'vitest';
import { UI } from '../../src/i18n';
import { LOCALES } from '../../src/lib/i18n';

describe.each(LOCALES)('teks antarmuka %s', (locale) => {
  test('punya key yang sama dengan teks Indonesia', () => {
    expect(Object.keys(UI[locale]).sort()).toEqual(Object.keys(UI.id).sort());
  });

  test('tidak punya nilai kosong', () => {
    const kosong = Object.entries(UI[locale]).filter(([, value]) => !value.trim());
    expect(kosong).toEqual([]);
  });
});
