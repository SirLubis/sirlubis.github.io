/** Berbalik arah sebanyak ini baru disebut goyangan. */
const TURNS = 4;
/** Sejauh ini bergerak balik baru dihitung satu kali berbalik, dalam piksel. */
const SWING = 24;
/** Semua balikannya terjadi dalam waktu ini, dalam milidetik. */
const WITHIN = 900;

/** Merasakan goyangan dari letak mendatar kursornya. `true` sekali di tiap goyangan. */
export function createShake(): (x: number, time: number) => boolean {
  let edge: number | undefined;
  let heading = 0;
  let turns: number[] = [];

  return (x, time) => {
    edge ??= x;
    const back = x - edge;
    if (heading && Math.sign(back) !== -heading) {
      edge = x;
      return false;
    }
    if (Math.abs(back) < SWING) return false;
    if (heading) turns.push(time);
    heading = Math.sign(back);
    edge = x;
    turns = turns.filter((at) => time - at <= WITHIN);
    if (turns.length < TURNS) return false;
    turns = [];
    return true;
  };
}
