// Browser bisa memblokir penyimpanan, bahkan saat baru dibuka. Website harus tetap jalan.

export function openStorage(name: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return window[name];
  } catch {
    return null;
  }
}

export function readItem(store: Storage | null, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Menyimpan nilai, atau menghapusnya jika `value` null. */
export function saveItem(store: Storage | null, key: string, value: string | null): void {
  try {
    if (value === null) store?.removeItem(key);
    else store?.setItem(key, value);
  } catch {
    // Tidak tersimpan: pengunjung hanya perlu memilih atau booting lagi.
  }
}
