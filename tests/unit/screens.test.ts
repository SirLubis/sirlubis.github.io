import { expect, test } from 'vitest';
import { expandQuery, PHONE_QUERY } from '../../src/lib/screens';

test('nama layar di @media diganti dengan semua kemungkinannya', () => {
  expect(expandQuery('(--hp)')).toBe(PHONE_QUERY);
  expect(expandQuery('(--hp) and (max-height: 700px)').split(', ')).toEqual(
    PHONE_QUERY.split(', ').map((part) => `${part} and (max-height: 700px)`),
  );
  expect(expandQuery('(min-width: 560px) and (--hp), (max-width: 30rem)').split(', ')).toHaveLength(3);
});

test('syarat lain tidak diubah, dan nama yang salah ketik ketahuan', () => {
  expect(expandQuery('(max-height: 34rem)')).toBe('(max-height: 34rem)');
  expect(expandQuery('(--laptop)')).not.toContain('--');
});
