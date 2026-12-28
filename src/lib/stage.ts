export type Stage = 'power' | 'boot' | 'login' | 'welcome' | 'desktop' | 'shutdown' | 'restart' | 'sleep' | 'waking';

/** Layar yang bisa ditinggal tidur. */
export type Rest = 'login' | 'desktop';

export type StageEvent =
  | 'press-power'
  | 'boot-done'
  | 'skip'
  | 'sign-in'
  | 'welcome-done'
  | 'unlock'
  | 'lock'
  | 'shut-down'
  | 'shutdown-done'
  | 'restart'
  | 'restart-done'
  | 'sleep'
  | 'wake'
  | 'woken';

const NEXT: Record<Stage, Partial<Record<StageEvent, Stage>>> = {
  power: { 'press-power': 'boot' },
  boot: { 'boot-done': 'login', skip: 'login' },
  // Di HP loginnya layar kunci, dan mataharinya sudah terbit di sana.
  login: { 'sign-in': 'welcome', unlock: 'desktop', 'shut-down': 'shutdown', restart: 'restart', sleep: 'sleep' },
  welcome: { 'welcome-done': 'desktop' },
  desktop: { lock: 'login', 'shut-down': 'shutdown', restart: 'restart', sleep: 'sleep' },
  shutdown: { 'shutdown-done': 'power' },
  restart: { 'restart-done': 'boot' },
  sleep: { wake: 'waking' },
  waking: { woken: 'desktop' },
};

/** Tahap berikutnya. Event yang tidak berlaku di tahap ini diabaikan. `left`: layar yang ditinggal tidur. */
export function nextStage(stage: Stage, event: StageEvent, left: Rest = 'desktop'): Stage {
  if (stage === 'waking' && event === 'woken') return left;
  return NEXT[stage][event] ?? stage;
}

/** Lama matahari terbit di layar selamat datang. Klik atau tombol apa pun melewatinya. */
export const WELCOME_MS = 2800;

/** Tahap yang berpindah sendiri setelah beberapa saat. */
export const TIMED: Partial<Record<Stage, { event: StageEvent; ms: number }>> = {
  boot: { event: 'boot-done', ms: 2950 },
  welcome: { event: 'welcome-done', ms: WELCOME_MS },
  shutdown: { event: 'shutdown-done', ms: 2200 },
  restart: { event: 'restart-done', ms: 2200 },
  waking: { event: 'woken', ms: 1600 },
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
