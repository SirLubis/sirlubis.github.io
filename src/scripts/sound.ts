import { cut } from '../lib/keys';
import { TUNES, type Note, type Tune } from '../lib/tunes';
import { readItem, saveItem } from './storage';

export type { Note } from '../lib/tunes';

/** Diputar dari rekaman. Yang lain disusun dari nada di src/lib/tunes.ts. */
export type Recording = 'paper' | 'keys';
export type SoundName = Tune | Recording;

const MUTED_KEY = 'muted';
const LEVEL_KEY = 'volume';
/** Paling keras. Nada-nadanya pelan saja, tidak sekeras musik. */
const LOUDEST = 0.4;
/** Lama desis yang disiapkan sekali, lalu diputar berulang. */
const HISS_SECONDS = 2;

const hisses = new WeakMap<AudioContext, AudioBuffer>();
function hissOf(context: AudioContext): AudioBuffer {
  let buffer = hisses.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate * HISS_SECONDS, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    hisses.set(context, buffer);
  }
  return buffer;
}

function playNote(context: AudioContext, output: AudioNode, note: Note): void {
  const start = context.currentTime + note.at;
  const end = start + note.length;
  const slide = (pitch: AudioParam) => {
    pitch.setValueAtTime(note.pitch, start);
    if (note.slideTo) pitch.exponentialRampToValueAtTime(note.slideTo, end);
  };

  // Naik cepat lalu memudar, supaya tidak ada bunyi "tek" di awal dan akhir nada.
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(note.loudness, start + (note.rise ?? 0.005));
  envelope.gain.exponentialRampToValueAtTime(0.0001, end);
  envelope.connect(output);

  let source: AudioScheduledSourceNode;
  if (note.wave === 'hiss') {
    const noise = context.createBufferSource();
    noise.buffer = hissOf(context);
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = note.narrow ?? 0.8;
    slide(filter.frequency);
    noise.connect(filter);
    filter.connect(envelope);
    source = noise;
  } else {
    const oscillator = context.createOscillator();
    oscillator.type = note.wave;
    slide(oscillator.frequency);
    if (note.fm) {
      const { ratio, depth, fade } = note.fm;
      const shaker = context.createOscillator();
      shaker.type = 'sine';
      shaker.frequency.setValueAtTime(note.pitch * ratio, start);
      const amount = context.createGain();
      amount.gain.setValueAtTime(note.pitch * ratio * depth, start);
      amount.gain.exponentialRampToValueAtTime(0.01, start + fade);
      shaker.connect(amount).connect(oscillator.frequency);
      shaker.start(start);
      shaker.stop(end);
    }
    if (note.soft) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(note.soft.from, start);
      filter.frequency.linearRampToValueAtTime(note.soft.to, start + (note.rise ?? note.length));
      oscillator.connect(filter).connect(envelope);
    } else oscillator.connect(envelope);
    source = oscillator;
  }
  source.start(start);
  source.stop(end);
}

/**
 * Suara hanya pelengkap: jika browser menolak audio, semuanya diam tanpa error.
 * `recordings`: alamat rekamannya. Baru diunduh setelah `prepare`, atau saat pertama diputar.
 */
export function createSound(ctxFactory: () => AudioContext, store: Storage | null, recordings: Partial<Record<Recording, string>> = {}) {
  let audio: { context: AudioContext; master: GainNode } | null = null;
  let muted = readItem(store, MUTED_KEY) === '1';
  const saved = parseFloat(readItem(store, LEVEL_KEY) ?? '');
  let level = saved >= 0 && saved <= 1 ? saved : 0.5;
  const watchers: (() => void)[] = [];
  const files = new Map<string, Promise<ArrayBuffer>>();
  /** Rekaman ketukannya, sekali disiapkan lalu dipotong-potong. */
  let taps: AudioBuffer | null = null;
  let tapping: Promise<void> | undefined;

  function fetchFile(url: string): Promise<ArrayBuffer> {
    let file = files.get(url);
    if (!file) files.set(url, (file = fetch(url).then((response) => response.arrayBuffer())));
    return file;
  }

  async function playFile({ context, master }: { context: AudioContext; master: GainNode }, url: string): Promise<void> {
    // decodeAudioData mengosongkan datanya, jadi yang diberikan salinannya.
    const data = await context.decodeAudioData((await fetchFile(url)).slice(0));
    const source = context.createBufferSource();
    source.buffer = data;
    const gain = context.createGain();
    gain.gain.value = 2.4;
    source.connect(gain).connect(master);
    source.start();
  }

  function applyVolume(): void {
    if (audio) audio.master.gain.value = muted ? 0 : level * LOUDEST;
  }

  function changed(): void {
    applyVolume();
    for (const tell of watchers) tell();
  }

  return {
    /** Browser hanya mengizinkan suara jika ini dipanggil saat pengunjung mengeklik. */
    unlock(): void {
      try {
        if (!audio) {
          const context = ctxFactory();
          audio = { context, master: context.createGain() };
          audio.master.connect(context.destination);
          applyVolume();
        }
        audio.context.resume().catch(() => {});
      } catch {
        // Browser tanpa Web Audio.
      }
    },

    play(name: SoundName): void {
      if (!audio || muted) return;
      if (name in TUNES) for (const note of TUNES[name as Tune]) playNote(audio.context, audio.master, note);
      else if (recordings[name as Recording]) playFile(audio, recordings[name as Recording]!).catch(() => undefined);
    },

    /** Membunyikan nada-nada lain, misalnya percikan air. Hasilnya menghentikannya, atau memudarkannya selama `fade` detik. */
    ring(notes: readonly Note[]): (fade?: number) => void {
      if (!audio || muted) return () => {};
      const { context, master } = audio;
      const output = context.createGain();
      output.connect(master);
      for (const note of notes) playNote(context, output, note);
      return (fade) => {
        if (fade) output.gain.setTargetAtTime(0, context.currentTime, fade / 4);
        else output.disconnect();
      };
    },

    /** Satu tuts turun atau naik. Ketukan pertama menunggu rekamannya siap. */
    strike(key: string, way: 'down' | 'up'): void {
      if (!audio || muted) return;
      const { context, master } = audio;
      const url = recordings.keys;
      if (!taps) {
        if (!url) return;
        tapping ??= fetchFile(url).then((data) => context.decodeAudioData(data.slice(0))).then((buffer) => void (taps = buffer));
        tapping.then(() => this.strike(key, way), () => (tapping = undefined));
        return;
      }
      const { from, length, rate } = cut(key, way, Math.random());
      const source = context.createBufferSource();
      source.buffer = taps;
      source.playbackRate.value = rate;
      const gain = context.createGain();
      gain.gain.value = 1.05 + Math.random() * 0.25;
      source.connect(gain).connect(master);
      source.start(0, from, length);
    },

    /** Rekamannya diunduh lebih awal, supaya langsung berbunyi saat diklik. */
    prepare(name: Recording): void {
      const url = recordings[name];
      if (url && !muted) fetchFile(url).catch(() => files.delete(url));
    },

    /** Perangkat suaranya sudah disiapkan. */
    get ready(): boolean {
      return audio !== null;
    },

    get muted(): boolean {
      return muted;
    },

    setMuted(value: boolean): void {
      muted = value;
      saveItem(store, MUTED_KEY, value ? '1' : null);
      changed();
    },

    /** 0 sampai 1. */
    get level(): number {
      return level;
    },

    /** Menggeser volumenya juga membunyikan yang sedang bisu. */
    setLevel(value: number): void {
      level = Math.max(0, Math.min(1, value));
      saveItem(store, LEVEL_KEY, String(level));
      muted = false;
      saveItem(store, MUTED_KEY, null);
      changed();
    },

    /** Dipanggil setiap kali volume atau bisunya berubah. */
    watch(tell: () => void): void {
      watchers.push(tell);
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
