import { describe, expect, test } from 'vitest';
import { CREATURES, createTank, MOST_EACH, MOST_FOOD, type Tank } from '../../src/lib/aquarium';

/** Angka acak yang selalu sama. */
function seeded(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const swim = (tank: Tank, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    tank.step(1 / 60);
    each?.();
  }
};

const kindOf = (id: string) => CREATURES.findIndex((one) => one.id === id);
const of = (tank: Tank, id: string) => tank.fish.filter(({ kind }) => kind === kindOf(id));
/** Tamu dan lumba-lumba keluar masuk lewat tepinya. */
const passing = (kind: number) => ['giant', 'dolphin'].includes(CREATURES[kind]!.way);

describe('createTank', () => {
  test('semua penghuninya ada, dan tetap di dalam air', () => {
    for (const width of [0.5, 1.8]) {
      const tank = createTank(width, seeded());
      expect(new Set(tank.fish.map(({ kind }) => kind)).size).toBe(CREATURES.filter(({ many }) => many > 0).length);
      const out = new Set<string>();
      swim(tank, 60, () => {
        for (const { x, y, kind } of tank.fish) {
          // Yang hanya lewat memang datang dari luar.
          if (!passing(kind) && !(x > -0.05 && x < width + 0.05 && y > 0 && y < 1)) out.add(CREATURES[kind]!.id);
        }
      });
      expect([...out]).toEqual([]);
    }
  });

  test('tidak ramai: sedikit ikan besar, dan paling banyak satu tamu', () => {
    const tank = createTank(1.8, seeded());
    const solo = () => tank.fish.filter(({ kind }) => CREATURES[kind]!.way !== 'school').length;
    expect(solo()).toBeLessThanOrEqual(12);
    expect(tank.fish.length).toBeLessThanOrEqual(28);
    let most = 0;
    swim(tank, 240, () => (most = Math.max(most, tank.fish.filter(({ kind }) => CREATURES[kind]!.way === 'giant').length)));
    expect(most).toBe(1);
  });

  test('yang besar datang saat dipanggil, lalu pergi sendiri', () => {
    const tank = createTank(1.8, seeded());
    expect(of(tank, 'penyu')).toHaveLength(0);
    const one = tank.call(kindOf('penyu'));
    expect(one.x < 0 || one.x > 1.8).toBe(true);
    swim(tank, 6);
    expect(Math.abs(one.x - 0.9)).toBeLessThan(0.4);
    expect(tank.changed).toBe(false);
    swim(tank, 40);
    expect(of(tank, 'penyu')).toHaveLength(0);
  });

  test('simpanan dari akuarium yang dulu ramai tidak dipakai', () => {
    expect(createTank(1.8, seeded(), '4444444444').changed).toBe(false);
  });

  test('menghadap ke arah renangnya', () => {
    const tank = createTank(1.8, seeded());
    let [right, all] = [0, 0];
    let before = tank.fish.map(({ x }) => x);
    swim(tank, 30, () => {
      tank.fish.forEach(({ x, facing, kind }, i) => {
        if (kind >= kindOf('penyu')) return;
        const moved = x - before[i]!;
        if (Math.abs(moved) < 0.0006) return;
        all++;
        if (Math.sign(facing) === Math.sign(moved)) right++;
      });
      before = tank.fish.map(({ x }) => x);
    });
    expect(all).toBeGreaterThan(1000);
    expect(right / all).toBeGreaterThan(0.9);
  });

  test('makanannya dikejar sampai habis, dan yang makan bertambah besar', () => {
    const tank = createTank(1.8, seeded());
    const sizes = tank.fish.map(({ length }) => length);
    tank.feed(0.9, 0.2);
    const dropped = tank.food.length;
    expect(dropped).toBeGreaterThan(2);
    swim(tank, 12);
    expect(tank.food).toEqual([]);
    const eaten = tank.fish.reduce((sum, { meals }) => sum + meals, 0);
    expect(eaten).toBe(dropped);
    const eater = tank.fish.findIndex(({ meals }) => meals > 0);
    expect(tank.fish[eater]!.length).toBeGreaterThan(sizes[eater]!);
  });

  test('ikannya tidak membesar tanpa batas, dan makanannya tidak menumpuk', () => {
    const tank = createTank(1.8, seeded());
    const biggest = Math.max(...tank.fish.map(({ length }) => length));
    for (let i = 0; i < 40; i++) {
      tank.feed(0.9, 0.3);
      expect(tank.food.length).toBeLessThanOrEqual(MOST_FOOD);
      swim(tank, 2);
    }
    expect(Math.max(...tank.fish.map(({ length }) => length))).toBeLessThan(biggest * 1.35);
  });

  test('gerakan yang mendadak di dekatnya membuat ikannya kabur', () => {
    const tank = createTank(1.8, seeded());
    swim(tank, 2);
    const one = tank.fish[0]!;
    const [x, y] = [one.x, one.y];
    tank.point(x - 0.5, y);
    swim(tank, 1 / 60);
    tank.point(x - 0.02, y);
    swim(tank, 0.6);
    expect(Math.hypot(one.x - x, one.y - y)).toBeGreaterThan(0.12);
  });

  test('yang dipanggil datang ke tengah, paling depan', () => {
    const tank = createTank(1.8, seeded());
    const badut = kindOf('badut');
    const one = tank.call(badut);
    expect(one.kind).toBe(badut);
    swim(tank, 5);
    expect(Math.abs(one.x - 0.9)).toBeLessThan(0.15);
    expect(one.depth).toBeLessThan(0.05);
    expect(tank.at(one.x, one.y)).toBe(one);
  });

  test('saat jendelanya mengecil, semua ikan ikut kembali ke dalamnya', () => {
    const tank = createTank(2.2, seeded());
    swim(tank, 5);
    tank.resize(0.6);
    swim(tank, 6);
    for (const { x, kind } of tank.fish) if (!passing(kind)) expect(x).toBeLessThan(0.62);
  });

  test('ikan yang ditambah jatuh dari atas, lalu ikut berenang', () => {
    const tank = createTank(1.8, seeded());
    const before = of(tank, 'badut').length;
    const one = tank.add(kindOf('badut'));
    expect(of(tank, 'badut')).toHaveLength(before + 1);
    expect(one.y).toBeLessThan(0);
    swim(tank, 1.5);
    expect(one.y).toBeGreaterThan(0.05);
    expect(tank.splashes()).toHaveLength(1);
    expect(tank.splashes()).toEqual([]);
  });

  test('tiap jenis ada batasnya, setelah itu yang lama dipanggil', () => {
    const tank = createTank(1.8, seeded());
    for (let i = 0; i < 12; i++) tank.add(kindOf('badut'));
    expect(of(tank, 'badut')).toHaveLength(MOST_EACH);
    tank.add(kindOf('penyu'));
    expect(of(tank, 'penyu')).toHaveLength(1);
  });

  test('isinya bisa disimpan, dibuka lagi, dan dikembalikan', () => {
    const tank = createTank(1.8, seeded());
    expect(tank.changed).toBe(false);
    tank.add(kindOf('kuning'));
    expect(tank.changed).toBe(true);
    const again = createTank(1.8, seeded(), tank.pack());
    expect(of(again, 'kuning')).toHaveLength(of(tank, 'kuning').length);
    again.reset();
    expect(again.changed).toBe(false);
    expect(of(again, 'kuning')).toHaveLength(CREATURES[kindOf('kuning')]!.many);
    for (const broken of ['', 'abc', 'b9999999', '9999999999', 'b1,2', '-1111111']) {
      const { fish } = createTank(1.8, seeded(), broken);
      expect(fish).toHaveLength(CREATURES.reduce((sum, { many }) => sum + many, 0));
      expect(fish.length).toBeLessThan(90);
    }
  });

  test('lumba-lumba yang dipanggil melompat dari air, lalu pergi', () => {
    for (const width of [0.6, 1.4, 2.4]) {
      const tank = createTank(width, seeded());
      const one = tank.call(kindOf('lumba'));
      let [highest, seen] = [1, 0];
      let hits = 0;
      swim(tank, 8, () => {
        if (one.x > 0 && one.x < width) {
          seen++;
          highest = Math.min(highest, one.y);
        }
        hits += tank.splashes().length;
      });
      expect(seen).toBeGreaterThan(30);
      expect(highest).toBeLessThan(-0.08);
      expect(hits).toBeGreaterThanOrEqual(2);
      expect(one.x < 0 || one.x > width).toBe(true);
    }
  });

  test('kawanannya berenang bersama, dan membuka jalan untuk kursor', () => {
    const tank = createTank(1.8, seeded());
    swim(tank, 8);
    const school = of(tank, 'antias');
    const middle = () => [school.reduce((sum, { x }) => sum + x, 0) / school.length, school.reduce((sum, { y }) => sum + y, 0) / school.length] as const;
    const [x, y] = middle();
    const spread = school.reduce((sum, one) => sum + Math.hypot(one.x - x, one.y - y), 0) / school.length;
    expect(spread).toBeLessThan(0.3);
    swim(tank, 1.2, () => tank.point(...middle()));
    const [fx, fy] = middle();
    const close = school.filter((one) => Math.hypot(one.x - fx, one.y - fy) < 0.06);
    expect(close.length).toBeLessThan(school.length * 0.15);
  });

  test('makanan yang dijatuhkan dari udara mengenai permukaannya', () => {
    const tank = createTank(1.8, seeded());
    tank.feed(0.9, -0.2);
    expect(tank.food.every(({ y }) => y < 0)).toBe(true);
    swim(tank, 1);
    expect(tank.splashes().length).toBeGreaterThan(0);
    swim(tank, 14);
    expect(tank.food).toEqual([]);
  });

  test('ikannya menyebar, dan sesekali ada yang berenang dekat sekali dengan kaca', () => {
    const tank = createTank(1.8, seeded());
    let [near, apart, times] = [0, 0, 0];
    swim(tank, 60, () => {
      const few = tank.fish.filter(({ kind }) => kind < kindOf('penyu'));
      if (few.some((one) => tank.seen(one) > one.length * 1.12)) near++;
      const xs = few.map(({ x }) => x).sort((a, b) => a - b);
      apart += xs.at(-1)! - xs[0]!;
      times++;
    });
    expect(near / times).toBeGreaterThan(0.05);
    expect(apart / times).toBeGreaterThan(0.8);
  });

  test('kacanya diketuk: yang dekat kabur, yang jauh datang melihat', () => {
    const tank = createTank(1.8, seeded());
    swim(tank, 3);
    const fish = tank.fish.filter(({ kind }) => kind < kindOf('penyu'));
    const [x, y] = [fish[0]!.x, fish[0]!.y];
    const before = fish.map((one) => Math.hypot(one.x - x, one.y - y));
    tank.knock(x, y);
    swim(tank, 0.5);
    expect(Math.hypot(fish[0]!.x - x, fish[0]!.y - y)).toBeGreaterThan(0.1);
    let closest = before.map(() => 9);
    swim(tank, 4, () => (closest = closest.map((least, i) => Math.min(least, Math.hypot(fish[i]!.x - x, fish[i]!.y - y)))));
    const came = fish.filter((_, i) => before[i]! > 0.5 && closest[i]! < 0.36);
    expect(came.length).toBeGreaterThan(0);
  });

  test('hanya buntal yang mengembung, lalu mengempis lagi', () => {
    const tank = createTank(1.8, seeded());
    const [buntal, badut] = [of(tank, 'buntal')[0]!, of(tank, 'badut')[0]!];
    expect(tank.puff(badut)).toBe(false);
    expect(tank.puff(buntal)).toBe(true);
    swim(tank, 1);
    expect(buntal.puff).toBeGreaterThan(0.9);
    expect(badut.puff).toBe(0);
    swim(tank, 12);
    expect(buntal.puff).toBeLessThan(0.05);
  });

  test('bintang laut merayap di kaca, kuda lautnya melayang tegak', () => {
    const tank = createTank(1.8, seeded());
    const [star, horse] = [of(tank, 'bintang')[0]!, of(tank, 'kuda')[0]!];
    const from = { x: star.x, y: star.y };
    let steepest = 0;
    swim(tank, 20, () => (steepest = Math.max(steepest, Math.abs(horse.pitch))));
    const far = Math.hypot(star.x - from.x, star.y - from.y);
    expect(far).toBeGreaterThan(0.01);
    expect(far).toBeLessThan(0.3);
    expect(star.depth).toBeLessThanOrEqual(0);
    expect(steepest).toBeLessThan(0.3);
  });

  test('makanan ditabur sebutir demi sebutir selama tombolnya ditahan', () => {
    const tank = createTank(1.8, seeded());
    for (let i = 0; i < 5; i++) tank.pour(0.9, 0.1);
    expect(tank.food).toHaveLength(5);
    for (let i = 0; i < 80; i++) tank.pour(0.9, 0.1);
    expect(tank.food).toHaveLength(MOST_FOOD);
  });

  test('di pemandangan tanpa langit, lumba-lumbanya tidak keluar dari air', () => {
    const tank = createTank(1.4, seeded());
    tank.open = false;
    const one = tank.call(kindOf('lumba'));
    let highest = 1;
    swim(tank, 8, () => {
      if (one.x > 0 && one.x < 1.4) highest = Math.min(highest, one.y);
    });
    expect(highest).toBeGreaterThan(0.08);
    expect(highest).toBeLessThan(0.4);
  });

  test('ukurannya masuk akal', () => {
    for (const { id, size } of CREATURES) expect(size, id).toBeGreaterThanOrEqual(10);
    expect(CREATURES[kindOf('pari')]!.size).toBeGreaterThan(CREATURES[kindOf('badut')]!.size * 20);
  });
});
