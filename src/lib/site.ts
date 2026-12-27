interface Env {
  SITE_URL?: string;
  /** Diisi otomatis oleh GitHub saat menerbitkan. */
  CI?: string;
}

/**
 * Alamat website dari SITE_URL. Di komputer sendiri boleh kosong, tetapi saat terbit wajib ada:
 * tanpa alamat, gambar pratinjau tautan dan pilihan bahasa di mesin pencari menunjuk ke localhost.
 */
export function siteUrl({ SITE_URL, CI }: Env): string | undefined {
  const value = SITE_URL?.trim();
  if (!value) {
    if (CI) throw new Error('SITE_URL kosong. Isi alamat website, misalnya https://nama.github.io');
    return undefined;
  }
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !/^https?:$/.test(url.protocol) || url.pathname !== '/') {
    throw new Error(
      `SITE_URL "${value}" salah. Tulis lengkap tanpa nama folder, misalnya https://nama.github.io`,
    );
  }
  return url.origin;
}
