import { describe, expect, test, vi } from 'vitest';
import { FLIGHT_AT } from '../../src/lib/orbit';
import { TIMED } from '../../src/lib/stage';
import { TUNES, type Tune } from '../../src/lib/tunes';
import { createSound } from '../../src/scripts/sound';

const NAMES = Object.keys(TUNES) as Tune[];

/** AudioContext palsu yang mencatat nada dan pengatur volume yang dibuat. */
function fakeAudio(resume = () => Promise.resolve()) {
  const param = () => ({
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  });
  const oscillators: unknown[] = [];
  const hisses: { frequency: ReturnType<typeof param> }[] = [];
  const gains: { gain: ReturnType<typeof param> }[] = [];
  const context = {
    currentTime: 0,
    sampleRate: 100,
    destination: {},
    resume: vi.fn(resume),
    createOscillator() {
      const node = { frequency: param(), connect: vi.fn((next: unknown) => next), start: vi.fn(), stop: vi.fn() };
      oscillators.push(node);
      return node;
    },
    createGain() {
      const node = { gain: param(), connect: vi.fn((next: unknown) => next), disconnect: vi.fn() };
      gains.push(node);
      return node;
    },
    createBuffer: vi.fn((_: number, length: number) => ({ getChannelData: () => new Float32Array(length) })),
    createBufferSource: () => ({ connect: vi.fn(), start: vi.fn(), stop: vi.fn() }),
    createBiquadFilter() {
      const node = { frequency: param(), Q: param(), connect: vi.fn((next: unknown) => next) };
      hisses.push(node);
      return node;
    },
  };
  const factory = vi.fn(() => context as unknown as AudioContext);
  return { factory, oscillators, hisses, gains, context };
}

function memoryStore(): Storage {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  } as Storage;
}

describe('play', () => {
  test.each(NAMES)('memainkan nada untuk "%s", dan tidak ada yang terlalu keras', (name) => {
    const audio = fakeAudio();
    const sound = createSound(audio.factory, null);
    sound.unlock();
    sound.play(name);
    expect(audio.oscillators.length).toBeGreaterThan(0);
    for (const { loudness, length, at } of TUNES[name]) {
      expect(loudness).toBeLessThanOrEqual(1);
      expect(length).toBeGreaterThan(0);
      expect(at).toBeGreaterThanOrEqual(0);
    }
  });

  test('diam dan tidak menyentuh audio sebelum unlock', () => {
    const audio = fakeAudio();
    createSound(audio.factory, null).play('click');
    expect(audio.factory).not.toHaveBeenCalled();
  });

  test('unlock berkali-kali memakai satu AudioContext', () => {
    const audio = fakeAudio();
    const sound = createSound(audio.factory, null);
    sound.unlock();
    sound.unlock();
    expect(audio.factory).toHaveBeenCalledTimes(1);
  });
});

describe('nada kartu suara lama', () => {
  test('nada kedua menggetarkan nada pertamanya, lalu hilang sebelum nadanya habis', () => {
    const audio = fakeAudio();
    const sound = createSound(audio.factory, null);
    sound.unlock();
    sound.ring([{ at: 0, pitch: 100, length: 1, wave: 'sine', loudness: 0.5, fm: { ratio: 2, depth: 3, fade: 0.4 } }]);
    const [carrier, shaker] = audio.oscillators as { frequency: { setValueAtTime: unknown }; connect: unknown }[];
    expect(shaker!.frequency.setValueAtTime).toHaveBeenCalledWith(200, 0);
    const amount = audio.gains.at(-1)!;
    expect(amount.gain.setValueAtTime).toHaveBeenCalledWith(600, 0);
    expect(amount.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.01, 0.4);
    expect((amount as unknown as { connect: unknown }).connect).toHaveBeenCalledWith(carrier!.frequency);
  });

  test('nada yang diredam terbuka selagi mengembang', () => {
    const audio = fakeAudio();
    const sound = createSound(audio.factory, null);
    sound.unlock();
    sound.ring([{ at: 0, pitch: 100, length: 2, rise: 0.5, wave: 'sawtooth', loudness: 0.5, soft: { from: 400, to: 2000 } }]);
    expect(audio.hisses[0]!.frequency.linearRampToValueAtTime).toHaveBeenCalledWith(2000, 0.5);
  });
});

describe('desis', () => {
  test('memakai satu rekaman desis untuk semuanya, dan nadanya meluncur seperti nada biasa', () => {
    const audio = fakeAudio();
    const sound = createSound(audio.factory, null);
    sound.unlock();
    sound.play('curtain');
    sound.play('curtain');
    expect(audio.hisses).toHaveLength(4);
    expect(audio.context.createBuffer).toHaveBeenCalledTimes(1);
    expect(audio.hisses[0]!.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(2300, expect.any(Number));
  });
});

describe('suara layar menyala', () => {
  const end = TIMED.boot!.ms / 1000;

  test('kipasnya sudah berbunyi sebelum terbang, dan tulisannya utuh sebelum loginnya tampil', () => {
    expect(TUNES.power.some(({ at, wave }) => wave === 'hiss' && at * 1000 < FLIGHT_AT)).toBe(true);
    const last = Math.max(...TUNES.boot.map(({ at }) => at));
    expect(last).toBeGreaterThan(FLIGHT_AT / 1000 + 1);
    expect(last).toBeLessThan(end);
  });

  test('gemanya habis tidak lama setelah loginnya tampil', () => {
    expect(Math.max(...TUNES.boot.map(({ at, length }) => at + length))).toBeLessThan(end + 3);
  });

  test('dilewati: suaranya memudar, tidak terpotong', () => {
    const audio = fakeAudio();
    const sound = createSound(audio.factory, null);
    sound.unlock();
    const stop = sound.ring(TUNES.boot);
    stop(0.4);
    const output = audio.gains[1]!;
    expect(output.gain.setTargetAtTime).toHaveBeenCalledWith(0, 0, 0.1);
  });
});

describe('bisu', () => {
  test('tidak membuat nada saat bisu, dan kembali berbunyi setelahnya', () => {
    const audio = fakeAudio();
    const sound = createSound(audio.factory, null);
    sound.unlock();
    sound.setMuted(true);
    for (const name of NAMES) sound.play(name);
    expect(audio.oscillators).toHaveLength(0);

    sound.setMuted(false);
    sound.play('click');
    expect(audio.oscillators.length).toBeGreaterThan(0);
  });

  test('langsung mendiamkan nada yang sedang berbunyi', () => {
    const audio = fakeAudio();
    const sound = createSound(audio.factory, null);
    sound.unlock();
    sound.play('login');
    const [master] = audio.gains;
    expect(master.gain.value).toBeGreaterThan(0);
    sound.setMuted(true);
    expect(master.gain.value).toBe(0);
  });

  test('pilihan tersimpan dan dibaca instance baru', () => {
    const store = memoryStore();
    createSound(fakeAudio().factory, store).setMuted(true);
    const next = createSound(fakeAudio().factory, store);
    expect(next.muted).toBe(true);
    next.setMuted(false);
    expect(createSound(fakeAudio().factory, store).muted).toBe(false);
  });
});

describe('volume', () => {
  test('digeser, tersimpan, dan membunyikan yang sedang bisu', () => {
    const [audio, store] = [fakeAudio(), memoryStore()];
    const sound = createSound(audio.factory, store);
    const told = vi.fn();
    sound.watch(told);
    sound.unlock();
    const [master] = audio.gains;
    const usual = master!.gain.value;
    sound.setMuted(true);
    sound.setLevel(1);
    expect(sound.muted).toBe(false);
    expect(master!.gain.value).toBeCloseTo(usual * 2);
    expect(told).toHaveBeenCalledTimes(2);
    expect(createSound(fakeAudio().factory, store).level).toBe(1);
  });

  test('di luar batas dibulatkan, dan simpanan yang rusak diabaikan', () => {
    const store = memoryStore();
    const sound = createSound(fakeAudio().factory, store);
    sound.setLevel(7);
    expect(sound.level).toBe(1);
    store.setItem('volume', 'keras');
    expect(createSound(fakeAudio().factory, store).level).toBe(0.5);
  });
});

describe('jika browser menolak', () => {
  test('penyimpanan yang melempar error tidak membuat crash', () => {
    const fail = () => {
      throw new Error('diblokir');
    };
    const store = { getItem: fail, setItem: fail, removeItem: fail } as unknown as Storage;
    const sound = createSound(fakeAudio().factory, store);
    expect(sound.muted).toBe(false);
    sound.setMuted(true);
    expect(sound.muted).toBe(true);
  });

  test('tanpa Web Audio, play hanya diam', () => {
    const sound = createSound(() => {
      throw new Error('tidak didukung');
    }, null);
    expect(() => {
      sound.unlock();
      sound.play('power');
      sound.setMuted(true);
    }).not.toThrow();
  });

  test('resume yang ditolak tidak menjadi error', async () => {
    const audio = fakeAudio(() => Promise.reject(new Error('ditolak')));
    const sound = createSound(audio.factory, null);
    expect(() => sound.unlock()).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve));
  });
});

test('suara kertas diputar dari rekamannya, diunduh sekali, dan diam saat dibisukan', async () => {
  const audio = fakeAudio();
  const starts = vi.fn();
  const source = { buffer: null, connect: vi.fn((next: unknown) => next), start: starts };
  Object.assign(audio.factory(), {});
  const context = audio.factory() as unknown as Record<string, unknown>;
  context.decodeAudioData = vi.fn(async () => ({}));
  context.createBufferSource = () => source;
  const gain = context.createGain as () => { connect: (next: unknown) => unknown };
  context.createGain = () => {
    const node = gain();
    node.connect = vi.fn((next: unknown) => next);
    return node;
  };
  const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(new ArrayBuffer(8)));

  const sound = createSound(audio.factory, null, { paper: '/kertas.wav' });
  sound.prepare('paper');
  sound.unlock();
  sound.play('paper');
  await vi.waitFor(() => expect(starts).toHaveBeenCalledTimes(1));
  sound.play('paper');
  await vi.waitFor(() => expect(starts).toHaveBeenCalledTimes(2));
  expect(fetched).toHaveBeenCalledTimes(1);
  expect(audio.oscillators).toHaveLength(0);

  sound.setMuted(true);
  sound.play('paper');
  await Promise.resolve();
  expect(starts).toHaveBeenCalledTimes(2);
  fetched.mockRestore();
});
