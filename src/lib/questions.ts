import { draw, ROUNDS, type Rule } from './guess';
import { LOOKS, type Nation } from './nations';

/** Yang ditebak di Tebak Letak. */
export interface Target {
  name: string;
  lat: number;
  lon: number;
  /** Tempatnya di Jelajah Bumi, jika ada. */
  scene?: string;
  /** Foto satelitnya, atau benderanya. */
  photo?: string;
  /** Sebutan lain tanpa namanya. */
  clue?: string;
  nation?: Nation;
}

export interface Mode {
  places: Target[];
  rule: Rule;
  world: boolean;
}

/** `where` menyebut namanya, `clue` sebutan lainnya, `photo` fotonya, `flag` benderanya, `pick` memilih bendera dari empat. */
export type How = 'where' | 'clue' | 'photo' | 'flag' | 'pick';
export interface Question extends Target {
  mode: Mode;
  how: How;
  options?: Target[];
}

/** Empat bendera: yang benar, dan yang mirip didahulukan supaya tidak terlalu mudah. */
function options(right: Target, all: readonly Target[], random: () => number): Target[] {
  const like = LOOKS.filter((group) => group.includes(right.nation!)).flat();
  const others = draw(all.filter((other) => other !== right), all.length, random);
  const close = others.filter(({ nation }) => like.includes(nation!)).slice(0, 2);
  return draw([right, ...[...new Set([...close, ...others])].slice(0, 3)], 4, random);
}

/** Lima pertanyaan untuk satu permainan. "Campuran" mengambil satu dari tiap permainan lain. */
export function questions(modes: Record<string, Mode>, current: string, random: () => number): Question[] {
  const from =
    current === 'campuran'
      ? draw(Object.keys(modes).filter((id) => id !== current), ROUNDS, random).map((id) => ({ mode: modes[id]!, target: draw(modes[id]!.places, 1, random)[0]! }))
      : draw(modes[current]!.places, ROUNDS, random).map((target) => ({ mode: modes[current]!, target }));
  return from.map(({ mode, target }, round) => {
    // Tiap babak kedua ditanyakan dengan cara lain.
    const other = round % 2 === 1;
    if (target.nation) return other ? { ...target, mode, how: 'pick', options: options(target, mode.places, random) } : { ...target, mode, how: 'flag' };
    if (target.photo) return { ...target, mode, how: 'photo' };
    return { ...target, mode, how: other && target.clue ? 'clue' : 'where' };
  });
}
