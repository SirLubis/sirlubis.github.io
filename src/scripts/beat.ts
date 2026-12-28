import { BEATS, blank, notesOf, pack, ROWS, stepLength, STEPS, toggle, unpack, type Board, type Row } from '../lib/beat';
import { readItem, saveItem } from './storage';

const KEY = 'beat';
/** Bunyinya dijadwalkan lebih dulu, supaya ketukannya tepat walau browsernya sedang sibuk. */
const AHEAD = 0.12;
/** Tab yang tidak dilihat hanya dibangunkan sedetik sekali. */
const AHEAD_HIDDEN = 1.3;

export interface Beat {
  readonly playing: boolean;
  start(): void;
  stop(): void;
}

interface Stage {
  /** Menghentikan lagunya dan menyiapkan jalur suaranya. `null` kalau browsernya tidak punya Web Audio. */
  begin(): { context: AudioContext; output: AudioNode } | null;
  /** Mulai atau berhenti. */
  changed(): void;
}

// Tangga nada pentatonik: susunan mana pun terdengar serasi.
const PITCH: Partial<Record<Row, number>> = { bell1: 440, bell2: 523.25, bell3: 659.25, bell4: 783.99, bass: 55 };

let noise: AudioBuffer | null = null;
function noiseOf(context: AudioContext): AudioBuffer {
  if (noise?.sampleRate === context.sampleRate) return noise;
  noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** Satu bunyi, disusun dari gelombang dasar. Tidak ada rekaman. */
function strike(context: AudioContext, output: AudioNode, row: Row, at: number): void {
  const fade = (loud: number, long: number) => {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
    gain.connect(output);
    return gain;
  };
  const tone = (type: OscillatorType, pitch: number, loud: number, long: number, to?: number, through?: BiquadFilterNode) => {
    const wave = context.createOscillator();
    wave.type = type;
    wave.frequency.setValueAtTime(pitch, at);
    if (to) wave.frequency.exponentialRampToValueAtTime(to, at + Math.min(long, 0.11));
    const gain = fade(loud, long);
    if (through) wave.connect(through).connect(gain);
    else wave.connect(gain);
    wave.start(at);
    wave.stop(at + long);
  };
  const filter = (type: BiquadFilterType, pitch: number, narrow = 0.7) => {
    const made = context.createBiquadFilter();
    made.type = type;
    made.frequency.setValueAtTime(pitch, at);
    made.Q.value = narrow;
    return made;
  };
  const hiss = (type: BiquadFilterType, pitch: number, loud: number, long: number) => {
    const source = context.createBufferSource();
    source.buffer = noiseOf(context);
    source.connect(filter(type, pitch)).connect(fade(loud, long));
    source.start(at, Math.random() * 0.2);
    source.stop(at + long);
  };
  if (row === 'kick') tone('sine', 165, 0.95, 0.32, 46);
  else if (row === 'snare') {
    hiss('bandpass', 1900, 0.6, 0.17);
    tone('triangle', 230, 0.3, 0.1, 150);
  } else if (row === 'hat') hiss('highpass', 8200, 0.22, 0.055);
  else if (row === 'bass') {
    const low = filter('lowpass', 900, 5);
    low.frequency.exponentialRampToValueAtTime(130, at + 0.2);
    tone('sawtooth', PITCH.bass!, 0.42, 0.26, undefined, low);
  } else {
    // Lonceng kaca: nada dasar, oktafnya, dan kilau yang cepat hilang.
    const pitch = PITCH[row]!;
    tone('sine', pitch, 0.24, 0.55);
    tone('triangle', pitch * 2, 0.07, 0.3);
    tone('sine', pitch * 5.4, 0.035, 0.09);
  }
}

/** Papan beat di Pemutar Musik: delapan bunyi, enam belas ketukan yang berulang. */
export function setupBeat(frame: HTMLElement, store: Storage | null, stage: Stage): Beat {
  const box = frame.querySelector<HTMLElement>('[data-beat]')!;
  const grid = box.querySelector<HTMLElement>('[data-beat-board]')!;
  const open = frame.querySelector<HTMLButtonElement>('[data-beat-open]')!;
  const play = box.querySelector<HTMLButtonElement>('[data-beat-play]')!;
  const tempoSlide = box.querySelector<HTMLInputElement>('[data-beat-tempo]')!;
  const speed = box.querySelector<HTMLElement>('[data-beat-speed]')!;
  const names = JSON.parse(box.dataset.rows!) as string[];

  const kept = unpack(readItem(store, KEY));
  let board: Board = kept?.board ?? BEATS[0].board;
  let tempo: number = kept?.tempo ?? BEATS[0].tempo;
  let cells: HTMLButtonElement[] = [];
  let voice: { context: AudioContext; output: GainNode } | null = null;
  let [timer, step, due, lit, seen] = [0, 0, 0, -1, 0];
  /** Ketukan yang sudah dijadwalkan tetapi belum terlihat di papannya. */
  let queue: { step: number; at: number }[] = [];

  function build(): void {
    if (cells.length) return;
    names.forEach((name, row) => {
      const line = document.createElement('div');
      line.setAttribute('role', 'row');
      line.dataset.row = ROWS[row]!.replace(/\d/, '');
      const title = document.createElement('span');
      title.setAttribute('role', 'rowheader');
      title.textContent = name;
      line.append(title);
      for (let i = 0; i < STEPS; i++) {
        const holder = document.createElement('div');
        holder.setAttribute('role', 'gridcell');
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.tabIndex = row || i ? -1 : 0;
        cell.setAttribute('aria-label', `${name}, ${i + 1}`);
        holder.append(cell);
        line.append(holder);
        cells.push(cell);
      }
      grid.append(line);
    });
    show();
  }

  function show(): void {
    cells.forEach((cell, i) => cell.setAttribute('aria-pressed', String(board[i])));
    tempoSlide.value = String(tempo);
    tempoSlide.style.setProperty('--level', String((tempo - Number(tempoSlide.min)) / (Number(tempoSlide.max) - Number(tempoSlide.min))));
    speed.textContent = String(tempo);
  }

  function change(next: Board, pace = tempo): void {
    [board, tempo] = [next, pace];
    show();
    saveItem(store, KEY, pack(board, tempo));
  }

  function ready(): typeof voice {
    // Selalu dipanggil: lagunya harus berhenti dulu, juga kalau jalur suaranya sudah pernah dibuat.
    const line = stage.begin();
    if (!line) return null;
    if (voice) return voice;
    const output = line.context.createGain();
    output.gain.value = 0.32;
    output.connect(line.output);
    return (voice = { context: line.context, output });
  }

  function schedule(): void {
    if (!voice) return;
    const { context, output } = voice;
    const until = context.currentTime + (document.hidden ? AHEAD_HIDDEN : AHEAD);
    // Tertinggal jauh, misalnya laptopnya baru dibuka: mulai lagi dari sekarang.
    if (due < context.currentTime - 0.3) due = context.currentTime + 0.03;
    while (due < until) {
      for (const row of notesOf(board, step)) strike(context, output, ROWS[row]!, Math.max(due, context.currentTime));
      queue.push({ step, at: due });
      due += stepLength(tempo);
      step = (step + 1) % STEPS;
    }
  }

  function light(next: number): void {
    if (next === lit) return;
    for (let row = 0; row < ROWS.length; row++) {
      if (lit >= 0) cells[row * STEPS + lit]!.removeAttribute('data-now');
      if (next >= 0) cells[row * STEPS + next]!.setAttribute('data-now', '');
    }
    lit = next;
  }

  function follow(): void {
    if (!voice || !timer) return;
    let now = -1;
    while (queue.length && queue[0]!.at <= voice.context.currentTime) now = queue.shift()!.step;
    if (now >= 0) light(now);
    seen = requestAnimationFrame(follow);
  }

  function showPlaying(): void {
    play.toggleAttribute('data-playing', Boolean(timer));
    play.setAttribute('aria-label', (timer ? play.dataset.pause : play.dataset.play)!);
  }

  function start(): void {
    if (!ready()) return;
    [step, due, queue] = [0, voice!.context.currentTime + 0.06, []];
    timer = window.setInterval(schedule, 25);
    schedule();
    follow();
    showPlaying();
    stage.changed();
  }

  function stop(): void {
    if (!timer) return;
    clearInterval(timer);
    cancelAnimationFrame(seen);
    timer = 0;
    light(-1);
    showPlaying();
    stage.changed();
  }

  open.addEventListener('click', () => {
    const opened = Boolean(box.hidden);
    if (opened) build();
    else stop();
    box.hidden = !opened;
    box.closest('[data-player]')!.toggleAttribute('data-beating', opened);
    open.setAttribute('aria-pressed', String(opened));
  });
  play.addEventListener('click', () => (timer ? stop() : start()));
  tempoSlide.addEventListener('input', () => change(board, Number(tempoSlide.value)));
  for (const button of box.querySelectorAll<HTMLElement>('[data-beat-sample]')) {
    button.addEventListener('click', () => {
      const sample = BEATS[Number(button.dataset.beatSample)]!;
      change(sample.board, sample.tempo);
      if (!timer) start();
    });
  }
  box.querySelector('[data-beat-clear]')!.addEventListener('click', () => change(blank()));

  const cellOf = (target: EventTarget | null) => (target instanceof HTMLButtonElement ? cells.indexOf(target) : -1);
  /** Menyeret mengisi atau menghapus banyak kotak sekaligus, mengikuti kotak pertamanya. */
  let brush: boolean | null = null;
  function paint(i: number): void {
    if (i < 0 || board[i] === brush) return;
    const [row, at] = [Math.floor(i / STEPS), i % STEPS];
    change(toggle(board, row, at));
    if (!board[i] || timer) return;
    // Saat papannya diam, bunyinya diperdengarkan.
    const line = ready();
    if (line) strike(line.context, line.output, ROWS[row]!, line.context.currentTime + 0.01);
    stage.changed();
  }
  grid.addEventListener('pointerdown', (event) => {
    const i = cellOf(event.target);
    if (i < 0 || event.button !== 0) return;
    brush = !board[i];
    paint(i);
    cells.forEach((cell, n) => (cell.tabIndex = n === i ? 0 : -1));
    (event.target as Element).releasePointerCapture?.(event.pointerId);
  });
  grid.addEventListener('pointermove', ({ clientX, clientY, buttons }) => {
    if (brush === null || !buttons) return;
    paint(cellOf(document.elementFromPoint(clientX, clientY)));
  });
  for (const name of ['pointerup', 'pointercancel'] as const) window.addEventListener(name, () => (brush = null));
  grid.addEventListener('click', (event) => {
    // Dari papan ketik atau pembaca layar. Klik biasa sudah ditangani saat ditekan.
    if (event.detail > 0) return;
    const i = cellOf(event.target);
    if (i < 0) return;
    brush = !board[i];
    paint(i);
    brush = null;
  });
  grid.addEventListener('keydown', (event) => {
    const i = cellOf(event.target);
    const [row, at] = [Math.floor(i / STEPS), i % STEPS];
    // Di HP yang tegak ketukannya berjalan ke bawah, jadi panahnya bertukar arah.
    const turned = cells[1]!.getBoundingClientRect().left === cells[0]!.getBoundingClientRect().left;
    const [back, on, above, below] = turned ? ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] : ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    const next = {
      [back!]: [row, Math.max(0, at - 1)],
      [on!]: [row, Math.min(STEPS - 1, at + 1)],
      [above!]: [Math.max(0, row - 1), at],
      [below!]: [Math.min(ROWS.length - 1, row + 1), at],
      Home: [row, 0],
      End: [row, STEPS - 1],
    }[event.key];
    if (i < 0 || !next) return;
    event.preventDefault();
    cells[i]!.tabIndex = -1;
    const cell = cells[next[0]! * STEPS + next[1]!]!;
    cell.tabIndex = 0;
    cell.focus();
  });
  show();
  return {
    get playing() {
      return timer > 0;
    },
    start,
    stop,
  };
}
