import type { WindowId } from './content';

/** Satu tingkat: sebuah aplikasi, atau `part` di dalamnya, misalnya satu karya. */
export interface Level {
  app: WindowId;
  part: string;
}

/** Yang sudah dibuka di HP, dari yang pertama. Yang terakhir yang terlihat. */
export type Path = readonly Level[];

/** Layar utama: belum ada yang dibuka. */
export const HOME: Path = [];

/**
 * Sebuah aplikasi tampil di depan, mungkin langsung di `part`-nya. Dari layar utama, bagian itu tetap punya daftarnya di
 * atasnya. Dari aplikasi lain, kembalinya ke aplikasi itu.
 */
export function opened(path: Path, app: WindowId, part = ''): Path {
  const at = path.findIndex((level) => level.app === app);
  if (at >= 0) {
    const last = path.findLastIndex((level) => level.app === app);
    return entered(last === path.length - 1 ? path : path.slice(0, last + 1), app, part);
  }
  if (part && path.length === 0) return [{ app, part: '' }, { app, part }];
  return [...path, { app, part }];
}

/** Aplikasi yang di depan masuk ke `part`, berganti, atau keluar lagi (`part` kosong). */
export function entered(path: Path, app: WindowId, part: string): Path {
  const top = path.at(-1);
  if (top?.app !== app || top.part === part) return path;
  const above = path.at(-2);
  if (part) return top.part ? [...path.slice(0, -1), { app, part }] : [...path, { app, part }];
  return above?.app === app ? path.slice(0, -1) : [...path.slice(0, -1), { app, part: '' }];
}

/** Aplikasinya ditutup. */
export const shut = (path: Path, app: WindowId): Path =>
  path.some((level) => level.app === app) ? path.filter((level) => level.app !== app) : path;

/** Naik satu tingkat. */
export const left = (path: Path): Path => path.slice(0, -1);

/** Tujuan tombol Kembali. `null`: layar utama. */
export const target = (path: Path): Level | null => path.at(-2) ?? null;
