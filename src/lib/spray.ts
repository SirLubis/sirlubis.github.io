/** Paling banyak gelembung, percikan, dan cahaya plankton sekaligus. */
export const MOST_BITS = 210;

export interface Bit {
  readonly kind: 'bubble' | 'drop' | 'glow';
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly size: number;
  readonly life: number;
  age: number;
}

export interface Spray {
  readonly bits: readonly Bit[];
  bubble(x: number, y: number, size: number): void;
  /** Plankton yang menyala karena airnya terusik. */
  glow(x: number, y: number): void;
  /** Sesuatu menembus permukaan air. `strength` 0 sampai 1. */
  splash(x: number, strength: number): void;
  /** Memecahkan gelembung di titik itu. `false`: tidak ada. */
  pop(x: number, y: number): boolean;
  /** `level`: naiknya air di `x`. `hit`: yang jatuh ke air atau pecah di permukaannya. */
  step(seconds: number, level: (x: number) => number, hit: (x: number, much: number) => void): void;
}

/** Yang kecil-kecil di Akuarium. Satuannya tinggi airnya, y dihitung dari permukaan ke bawah. */
export function createSpray(random: () => number = Math.random): Spray {
  let bits: Bit[] = [];
  const between = (a: number, b: number) => a + (b - a) * random();
  const add = (kind: Bit['kind'], x: number, y: number, vx: number, vy: number, size: number, life: number) => {
    if (bits.length < MOST_BITS) bits.push({ kind, x, y, vx, vy, size, life, age: 0 });
  };
  const bubble = (x: number, y: number, size: number) => add('bubble', x, y, 0, 0, size, 30);

  return {
    get bits() {
      return bits;
    },
    bubble,
    glow: (x, y) => add('glow', x + between(-0.03, 0.03), y + between(-0.03, 0.03), between(-0.02, 0.02), between(-0.02, 0.01), between(0.004, 0.011), between(1.4, 3.2)),
    splash(x, strength) {
      for (let i = 0; i < 6 + strength * 30; i++) {
        const side = between(-1, 1);
        add('drop', x + side * 0.05 * strength, -0.004, side * between(0.1, 0.42) * strength, -between(0.35, 1) * (0.35 + 0.65 * strength), between(0.0025, 0.0045 + 0.005 * strength), 4);
      }
      for (let i = 0; i < 3 + strength * 14; i++) bubble(x + between(-0.09, 0.09) * strength, between(0.03, 0.06 + 0.2 * strength), between(0.003, 0.008));
    },
    pop(x, y) {
      const one = bits.find((bit) => bit.kind === 'bubble' && Math.hypot(bit.x - x, bit.y - y) < bit.size + 0.012);
      bits = bits.filter((bit) => bit !== one);
      return Boolean(one);
    },
    step(seconds, level, hit) {
      bits = bits.filter((bit) => {
        bit.age += seconds;
        if (bit.kind === 'drop') bit.vy += 2.6 * seconds;
        else if (bit.kind === 'bubble') {
          // Yang besar naik lebih cepat, dan semuanya bergoyang.
          bit.vy += (-0.09 - bit.size * 7 - bit.vy) * Math.min(1, seconds * 5);
          bit.vx = 0.035 * Math.sin(bit.age * 5 + bit.size * 900);
        }
        bit.x += bit.vx * seconds;
        bit.y += bit.vy * seconds;
        const surface = -level(bit.x);
        if (bit.kind === 'drop' && bit.vy > 0 && bit.y >= surface) {
          hit(bit.x, -bit.size * 0.8);
          return false;
        }
        if (bit.kind === 'bubble' && bit.y <= surface + bit.size) {
          hit(bit.x, bit.size * 0.35);
          return false;
        }
        return bit.age < bit.life;
      });
    },
  };
}
