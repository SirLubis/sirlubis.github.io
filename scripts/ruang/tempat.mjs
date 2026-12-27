// Folder kerja: bahan dari luar, dan gambar sementara. Isinya dijelaskan di buat.mjs.
import path from 'node:path';

const folder = process.argv[2];
if (!folder) throw new Error('Tulis folder kerjanya: node scripts/ruang/buat.mjs <folder>');
/** Selalu diakhiri garis miring. */
export const O = path.resolve(folder).replaceAll('\\', '/') + '/';
