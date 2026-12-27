export type Stage = 'power' | 'boot' | 'login' | 'welcome' | 'desktop' | 'shutdown';

export type StageEvent =
  | 'press-power'
  | 'boot-done'
  | 'skip'
  | 'sign-in'
  | 'welcome-done'
  | 'shut-down'
  | 'shutdown-done';

const NEXT: Record<Stage, Partial<Record<StageEvent, Stage>>> = {
  power: { 'press-power': 'boot' },
  boot: { 'boot-done': 'login', skip: 'login' },
  login: { 'sign-in': 'welcome', 'shut-down': 'shutdown' },
  welcome: { 'welcome-done': 'desktop' },
  desktop: { 'shut-down': 'shutdown' },
  shutdown: { 'shutdown-done': 'power' },
};

/** Tahap berikutnya. Event yang tidak berlaku di tahap ini diabaikan. */
export function nextStage(stage: Stage, event: StageEvent): Stage {
  return NEXT[stage][event] ?? stage;
}

/** Lama matahari terbit di layar selamat datang. Klik atau tombol apa pun melewatinya. */
export const WELCOME_MS = 2800;

/** Tahap yang berpindah sendiri setelah beberapa saat. */
export const TIMED: Partial<Record<Stage, { event: StageEvent; ms: number }>> = {
  boot: { event: 'boot-done', ms: 2950 },
  welcome: { event: 'welcome-done', ms: WELCOME_MS },
  shutdown: { event: 'shutdown-done', ms: 2200 },
};

/** Penanda di sessionStorage bahwa tab ini sudah pernah booting. */
export const BOOTED_KEY = 'booted';

/** Penanda sekali pakai: halaman berikutnya langsung ke desktop, karena hanya ganti bahasa atau kembali dari halaman karya. */
export const DESKTOP_KEY = 'desktop';

export function initialStage(store: Pick<Storage, 'getItem'> | null): Stage {
  try {
    if (store?.getItem(DESKTOP_KEY) === '1') return 'desktop';
    return store?.getItem(BOOTED_KEY) === '1' ? 'login' : 'power';
  } catch {
    return 'power';
  }
}
