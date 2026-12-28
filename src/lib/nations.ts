/** Negara yang benderanya ditebak. Bentuk dan gambarnya dibuat scripts/negara.mjs, hitungan jaraknya di lib/borders.ts. */
export const FLAGS = [
  'ID', 'MY', 'TH', 'VN', 'PH', 'KH', 'JP', 'KR', 'CN', 'MN', 'NP', 'IN', 'KZ', 'IR', 'SA', 'TR',
  'EG', 'KE', 'ET', 'NG', 'GH', 'SN', 'ZA', 'MG', 'DZ',
  'GB', 'FR', 'ES', 'PT', 'IT', 'DE', 'AT', 'CH', 'GR', 'PL', 'SE', 'NO', 'FI', 'IS', 'RU',
  'CA', 'US', 'MX', 'CU', 'CO', 'PE', 'BR', 'AR', 'CL', 'AU', 'NZ', 'PG',
] as const;
export type Nation = (typeof FLAGS)[number];

/** Batas negaranya diperselisihkan, jadi bentuknya tidak digambar. Benderanya tetap ditanyakan. */
export const NO_SHAPE: readonly Nation[] = ['CN', 'IN', 'RU'];

/** Bendera yang mirip satu sama lain. */
export const LOOKS: readonly (readonly Nation[])[] = [
  ['ID', 'PL', 'AT', 'PE', 'CH', 'CA', 'JP'],
  ['NO', 'IS', 'FI', 'SE', 'GR'],
  ['AU', 'NZ', 'GB', 'US', 'CL', 'CU'],
  ['GH', 'SN', 'ET', 'KE', 'ZA'],
  ['IT', 'MX', 'NG', 'IR', 'IN', 'SN'],
  ['FR', 'RU', 'TH', 'KR', 'KH'],
  ['DE', 'EG', 'CO', 'ES', 'PT'],
  ['TR', 'DZ', 'MY', 'VN', 'CN', 'SA'],
  ['BR', 'KZ', 'AR', 'MN', 'PH'],
];
