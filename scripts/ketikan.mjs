// Memotong ketukan dari rekaman papan ketik asli menjadi satu berkas, untuk papan ketik di layar awal.
// Rekamannya CC0: https://freesound.org/s/546164/ (kreditnya di docs/kredit-foto.md).
//
//   node scripts/ketikan.mjs <rekaman.mp3>
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const OUT = 'src/sounds/ketikan.wav';
const RATE = 32000;
/** Detik di rekamannya: tuts yang membentur dasar, bunyinya bulat; dan tuts yang kembali naik, bunyinya tipis. */
const DOWN = [37.4928, 10.2547, 9.7538, 8.5466, 56.1963, 9.4326, 12.9087, 1.746];
const UP = [10.135, 8.0737, 53.0933, 32.4822];
/** Lama potongannya. Sama dengan di src/lib/keys.ts. */
const [DOWN_S, UP_S] = [0.14, 0.08];

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage();
const samples = await page.evaluate(
  async ({ data, RATE, DOWN, UP, DOWN_S, UP_S }) => {
    const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
    const length = DOWN.length * DOWN_S + UP.length * UP_S;
    const context = new OfflineAudioContext(1, Math.round(length * RATE), RATE);
    const recording = await context.decodeAudioData(bytes.buffer);
    const filter = (type, frequency, gain = 0) => {
      const node = context.createBiquadFilter();
      node.type = type;
      node.frequency.value = frequency;
      node.gain.value = gain;
      return node;
    };
    /** Puncaknya, supaya semua ketukan sama kerasnya. */
    const peak = (from, seconds) => {
      const wave = recording.getChannelData(0).subarray(from * recording.sampleRate, (from + seconds) * recording.sampleRate);
      return wave.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    };
    const place = (from, at, seconds, loudness, chain) => {
      const source = context.createBufferSource();
      source.buffer = recording;
      const fade = context.createGain();
      const level = loudness / peak(from, 0.03);
      fade.gain.setValueAtTime(0, at);
      fade.gain.linearRampToValueAtTime(level, at + 0.0015);
      fade.gain.setValueAtTime(level, at + seconds * 0.45);
      fade.gain.linearRampToValueAtTime(0, at + seconds - 0.004);
      [source, ...chain, fade, context.destination].reduce((a, b) => (a.connect(b), b));
      source.start(at, from - 0.003, seconds);
    };
    DOWN.forEach((from, i) => {
      const at = i * DOWN_S;
      // Badannya ditebalkan dan desisnya dihaluskan, lalu diberi sedikit renyah dari tuts yang lain.
      place(from, at, DOWN_S, 0.62, [filter('highpass', 70), filter('peaking', 210, 7), filter('highshelf', 5200, -5)]);
      place(UP[i % UP.length], at, 0.05, 0.15, [filter('highpass', 2400)]);
    });
    UP.forEach((from, i) => place(from, DOWN.length * DOWN_S + i * UP_S, UP_S, 0.2, [filter('lowpass', 6500), filter('peaking', 900, 4)]));
    return Array.from((await context.startRendering()).getChannelData(0));
  },
  { data: readFileSync(process.argv[2]).toString('base64'), RATE, DOWN, UP, DOWN_S, UP_S },
);
await browser.close();

const most = samples.reduce((top, value) => Math.max(top, Math.abs(value)), 0);
const wav = Buffer.alloc(44 + samples.length * 2);
wav.write('RIFF', 0);
wav.writeUInt32LE(36 + samples.length * 2, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(RATE, 24);
wav.writeUInt32LE(RATE * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(samples.length * 2, 40);
samples.forEach((value, i) => wav.writeInt16LE(Math.round((value / most) * 0.92 * 32767), 44 + i * 2));
writeFileSync(OUT, wav);
console.log(`${OUT} ${Math.round(wav.length / 1024)} KB, puncak ${most.toFixed(2)}`);
