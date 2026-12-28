import { clue, distanceKm, fromSpot, FULL, GOOD, MAP, medal, MEDALS, points, quick, QUICK, reveal, ROUNDS, secondsLeft, streak, toSpot, WORLD, type Medal, type Spot } from '../lib/guess';
import { questions, type Mode, type Question } from '../lib/questions';
import { PEAKS, type PeakId } from '../lib/relief';
import { reliefWorks, setupRelief } from './relief';
import type { Sound } from './sound';
import { readItem, saveItem } from './storage';

/** Rekor kota sudah ada sebelum permainan lainnya. */
const bestKey = (mode: string) => (mode === 'kota' ? 'tebak-terbaik' : `tebak-terbaik-${mode}`);
const HINTS = 3;
const TICK = 100;

/** Game Tebak Letak: klik peta untuk menunjuk tempatnya. Dengan papan ketik: tombol panah, lalu Enter. */
export function setupGuess(game: HTMLElement, store: Storage | null, sound: Sound, still: () => boolean): void {
  const find = <T extends Element = HTMLElement>(name: string) => game.querySelector<T>(`[data-guess-${name}]`)!;
  const all = (name: string) => [...game.querySelectorAll<HTMLElement>(`[data-guess-${name}]`)];
  const modes = JSON.parse(game.dataset.modes!) as Record<string, Mode>;
  const texts = JSON.parse(game.dataset.texts!) as Record<string, string>;
  const medals = JSON.parse(game.dataset.medals!) as Record<Medal, string>;
  const lang = document.documentElement.lang;
  const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
  const degrees = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const [map, scroll, ask, next, aim, pin, flag, over, menu, hint, visit, plane, word, circle] = (
    ['map', 'scroll', 'ask', 'next', 'aim', 'pin', 'flag', 'over', 'menu', 'hint', 'visit', 'plane', 'word', 'clue'] as const
  ).map((name) => find(name)) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  const photo = find<HTMLImageElement>('photo');
  const line = find<SVGPathElement>('line');
  const shape = find<SVGPathElement>('shape');
  const picks = find('picks');
  const flags = all('option') as HTMLButtonElement[];
  const lamps = all('lamp');

  let current = 'kota';
  let asked: Question[] = [];
  /** Bentuk negaranya baru diambil saat permainan yang memakainya dimulai. */
  let borders: (typeof import('../lib/borders') & { shapes: Record<string, import('../lib/borders').Shape> }) | null = null;
  let done: { name: string; km?: number; won: number }[] = [];
  /** Rekor sebelum permainan ini, dan apakah babak bonusnya sudah dipakai. */
  let record = 0;
  let flown = false;
  let round = 0;
  let score = 0;
  let good = 0;
  let hints = HINTS;
  let helped = false;
  let answered = true;
  /** Lama berpikir, dihitung hanya selama jendelanya terlihat. */
  let spent = 0;
  let clock = 0;
  let flight = 0;
  let land: (() => void) | null = null;
  let cross: Spot = { x: 0.5, y: 0.5 };

  const frame = game.closest<HTMLElement>('.window');
  const [back, fresh, leave, extra] = [frame?.querySelector<HTMLButtonElement>('[data-guess-back]'), frame?.querySelector<HTMLButtonElement>('[data-guess-new]'), frame?.querySelector<HTMLButtonElement>('[data-guess-leave]'), find('extra')];
  /** Babak bonus: terbang di atas salah satu gunung. */
  const relief = setupRelief(game.querySelector<HTMLElement>('[data-relief]')!, sound, store, still, (rings) => {
    flown = true;
    const won = rings * 100;
    score += won;
    done.push({ name: texts.bonus!, won });
    find('score').textContent = number.format(score);
    finish();
  });

  const mode = () => asked[round]?.mode ?? modes[current]!;
  const bounds = () => (mode().world ? WORLD : MAP);
  const place = (element: HTMLElement, { x, y }: Spot) => {
    element.style.left = `${x * 100}%`;
    element.style.top = `${y * 100}%`;
    element.hidden = false;
  };

  function showPlace(spot: Spot | null): void {
    const { lat, lon } = fromSpot(spot ?? cross, bounds());
    find('place').textContent = spot ? `${degrees.format(lat)}, ${degrees.format(lon)}` : '';
  }

  function stopClock(): void {
    window.clearInterval(clock);
    window.cancelAnimationFrame(flight);
  }

  function showHints(): void {
    hint.textContent = texts.hint!.replace('{count}', String(hints));
    (hint as HTMLButtonElement).disabled = !hints || helped;
    hint.hidden = answered;
  }

  /** Negaranya menyala di peta. */
  function lightUp({ nation }: Question): void {
    const country = nation && borders?.shapes[nation];
    shape.setAttribute('d', country ? borders!.outline(country) : '');
  }

  /** Peta Indonesia atau peta dunia. Di HP petanya digulir: mulai dari tengahnya, atau dari negara yang ditanyakan. */
  function showMap(): void {
    const { world } = mode();
    for (const land of all('land')) land.hidden = (land.dataset.guessLand === 'world') !== world;
    for (const past of game.querySelectorAll<HTMLElement>('.guess-past')) past.hidden = (past.dataset.world === 'true') !== world;
    map.setAttribute('aria-label', world ? texts.mapWorld! : texts.map!);
  }

  function showPicks({ how, options, name }: Question): void {
    picks.hidden = how !== 'pick';
    game.classList.toggle('is-pick', how === 'pick');
    if (how !== 'pick') return;
    ask.textContent = texts.pick4!.replace('{place}', name);
    flags.forEach((button, i) => {
      const { photo } = options![i]!;
      button.className = '';
      button.disabled = false;
      button.setAttribute('aria-label', texts.option!.replace('{count}', String(i + 1)));
      button.querySelector('img')!.src = photo!;
      button.querySelector('span')!.textContent = '';
    });
  }

  function ready(): void {
    stopClock();
    // Di HP, peta yang sama tetap di tempat gulirannya.
    const moved = round === 0 || mode().world !== asked[round - 1]!.mode.world;
    [answered, helped, spent, land] = [false, false, 0, null];
    for (const element of [pin, flag, next, over, menu, aim, visit, plane, word, circle]) element.hidden = true;
    line.setAttribute('d', '');
    shape.setAttribute('d', '');
    game.classList.remove('is-answered', 'is-over', 'is-menu');
    const question = asked[round]!;
    const { name, how, lat, lon } = question;
    ask.textContent = { where: texts.where!.replace('{place}', name), clue: texts.clue!.replace('{clue}', question.clue ?? ''), photo: texts.photo!, flag: texts.flag!, pick: '' }[how];
    photo.hidden = how !== 'photo' && how !== 'flag';
    photo.classList.toggle('is-flag', how === 'flag');
    if (!photo.hidden) photo.src = question.photo!;
    showMap();
    showPicks(question);
    find('credit').textContent = how === 'photo' ? 'NASA, EOX (CC BY 4.0)' : 'NASA Blue Marble';
    if (how === 'pick') {
      lightUp(question);
      const there = toSpot({ lat, lon }, WORLD);
      place(pin, there);
      scroll.scrollLeft = there.x * scroll.scrollWidth - scroll.clientWidth / 2;
    } else if (moved) scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2;
    find('round').textContent = String(round + 1);
    find('score').textContent = number.format(score);
    lamps.forEach((lamp, i) => lamp.classList.toggle('is-now', i === round));
    showHints();
    const bar = find('quick');
    const tell = () => {
      const left = quick(spent) / QUICK;
      bar.style.setProperty('--left', String(left));
      find('seconds').textContent = texts.seconds!.replace('{count}', String(secondsLeft(spent)));
      bar.classList.toggle('is-late', left < 0.3);
    };
    bar.hidden = false;
    tell();
    clock = window.setInterval(() => {
      if (game.closest<HTMLElement>('.window')?.hidden) return;
      spent += TICK;
      tell();
    }, TICK);
  }

  function start(): void {
    [round, score, good, hints, done] = [0, 0, 0, HINTS, []];
    asked = questions(modes, current, Math.random);
    if (!borders && asked.some(({ nation }) => nation))
      void Promise.all([import('../lib/borders'), import('../data-bumi/negara.json')]).then(([lib, shapes]) => {
        borders = { ...lib, shapes: shapes.default as unknown as Record<string, import('../lib/borders').Shape> };
        if (asked[round]?.how === 'pick') lightUp(asked[round]!);
      });
    relief.close();
    flown = false;
    record = Number(readItem(store, bestKey(current))) || 0;
    if (fresh) fresh.disabled = false;
    if (back) back.hidden = false;
    cross = { x: 0.5, y: 0.5 };
    // Baru diambil sekarang, dan sudah siap sebelum tebakan pertama.
    plane.querySelector('img')!.loading = 'eager';
    for (const past of game.querySelectorAll('.guess-past')) past.remove();
    for (const lamp of lamps) lamp.className = '';
    ready();
  }

  /** Dari babak bonus ke skornya, dari permainan ke pilihannya. */
  function goBack(): void {
    if (relief.opened) return game.querySelector<HTMLElement>('[data-relief-leave]')!.click();
    openMenu();
    menu.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  function openMenu(): void {
    if (back) back.hidden = true;
    stopClock();
    relief.close();
    land = null;
    answered = true;
    if (fresh) fresh.disabled = true;
    for (const element of all('record')) {
      const best = Number(readItem(store, bestKey(element.dataset.guessRecord!))) || 0;
      const won = medal(best);
      const image = element.querySelector('img')!;
      element.hidden = !best;
      image.hidden = !won;
      if (won) image.src = medals[won];
      element.querySelector('b')!.textContent = number.format(best);
    }
    game.classList.add('is-menu');
    game.classList.remove('is-pick');
    over.hidden = true;
    picks.hidden = true;
    menu.hidden = false;
  }

  /** Bintang-bintang kecil yang terlempar dari tempatnya. */
  function burst(at: Spot): void {
    if (still()) return;
    for (let i = 0; i < 16; i++) {
      const star = document.createElement('span');
      star.className = 'guess-star';
      place(star, at);
      map.append(star);
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const far = 40 + Math.random() * 70;
      const [x, y] = [Math.cos(angle) * far, Math.sin(angle) * far];
      star.animate(
        [
          { transform: 'translate(0, 0) scale(0.2)', opacity: 1 },
          { transform: `translate(${x}px, ${y - 14}px) scale(1) rotate(120deg)`, opacity: 1, offset: 0.55, easing: 'ease-in' },
          { transform: `translate(${x * 1.15}px, ${y + 34}px) scale(0.5) rotate(220deg)`, opacity: 0 },
        ],
        { duration: 1100 + Math.random() * 400, easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)', fill: 'forwards' },
      ).onfinish = () => star.remove();
    }
  }

  /** Pesawatnya terbang melengkung dari tebakan ke tempat yang benar, lalu `arrive`. */
  function fly(from: Spot, to: Spot, arrive: () => void): void {
    const [a, b] = [{ x: from.x * 1000, y: from.y * 500 }, { x: to.x * 1000, y: to.y * 500 }];
    const far = Math.hypot(b.x - a.x, b.y - a.y);
    const lift = Math.min(far * 0.28, 110);
    // Melengkung ke tengah peta, supaya tidak keluar dari tepinya.
    const top = (a.y + b.y) / 2 > 190 ? -lift : lift;
    line.setAttribute('d', `M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + top} ${b.x} ${b.y}`);
    line.style.strokeDashoffset = '0';
    land = () => {
      land = null;
      window.cancelAnimationFrame(flight);
      line.style.strokeDashoffset = '0';
      plane.hidden = true;
      arrive();
    };
    if (still() || far < 6) return land();
    sound.play('plane');
    const whole = line.getTotalLength();
    const lasts = 750 + Math.min(1, far / 600) * 900;
    let began = 0;
    const step = (now: number) => {
      began ||= now;
      const time = Math.min(1, (now - began) / lasts);
      const share = time * time * (3 - 2 * time);
      const at = line.getPointAtLength(whole * share);
      const ahead = line.getPointAtLength(Math.min(whole, whole * share + 2));
      const before = line.getPointAtLength(Math.max(0, whole * share - 2));
      place(plane, { x: at.x / 1000, y: at.y / 500 });
      // Membesar di tengah jalan, seolah naik.
      plane.style.rotate = `${Math.atan2(ahead.y - before.y, ahead.x - before.x)}rad`;
      plane.style.scale = String(0.6 + 0.55 * Math.sin(Math.PI * share));
      line.style.strokeDashoffset = String(1 - share);
      if (time === 1) land?.();
      else flight = window.requestAnimationFrame(step);
    };
    line.style.strokeDashoffset = '1';
    flight = window.requestAnimationFrame(step);
  }

  function answer(spot: Spot): void {
    // Klik lagi selama pesawatnya terbang: langsung sampai.
    if (land) return land();
    if (answered || asked[round]!.how === 'pick') return;
    const question = asked[round]!;
    const { name, lat, lon, nation } = question;
    const country = nation && borders?.shapes[nation];
    const at = fromSpot(spot, bounds());
    const km = country ? borders!.kmToNation(at, country) : distanceKm(at, { lat, lon });
    // Sudah di dalam negaranya: benderanya ditancapkan di situ juga.
    const inside = Boolean(country) && !km;
    const there = inside ? spot : toSpot({ lat, lon }, bounds());
    const tell = settle(Math.round(points(km, mode().rule) * (helped ? 0.5 : 1)), km);

    place(pin, spot);
    aim.hidden = true;
    flag.querySelector('b')!.textContent = name;
    flag.hidden = false;
    // Namanya, jarak ke titiknya, dan sedikit ruang di tepi layar.
    const label = flag.querySelector('b')!.offsetWidth + 24;
    flag.hidden = true;
    const { left, flip } = reveal(spot.x, there.x, scroll.scrollWidth, scroll.clientWidth, label);
    flag.classList.toggle('is-left', flip);
    sound.unlock();
    scroll.scrollTo({ left, behavior: still() ? 'auto' : 'smooth' });

    fly(spot, there, () => {
      const perfect = km <= mode().rule.close;
      const text = (inside ? texts.inside! : perfect ? texts.exact! : texts.result!).replace('{place}', name).replace('{km}', number.format(km));
      place(flag, there);
      lightUp(question);
      tell(text, there, perfect ? 'perfect' : undefined);
    });
  }

  /** Menghitung nilainya, lalu mengembalikan cara menampilkannya setelah pesawatnya sampai. */
  function settle(base: number, km?: number): (text: string, there: Spot, praise?: string) => void {
    answered = true;
    window.clearInterval(clock);
    const { name, scene } = asked[round]!;
    good = base >= GOOD ? good + 1 : 0;
    // Cepat tetapi jauh dari tempatnya tidak dapat bonus.
    const fast = base >= GOOD / 2 ? quick(spent) : 0;
    const row = good ? streak(good) : 0;
    const won = base + fast + row;
    score += won;
    done.push({ name, km, won });
    game.classList.add('is-answered');
    find('quick').hidden = true;
    showHints();
    return (text, there, praise = base >= GOOD ? 'near' : base >= GOOD / 2 ? 'fair' : 'far') => {
      const told = text.replace('{points}', number.format(won));
      circle.hidden = true;
      ask.textContent = told;
      find('status').textContent = told;
      find('score').textContent = number.format(score);
      lamps[round]!.className = base >= GOOD ? 'is-good' : base >= GOOD / 2 ? 'is-fair' : 'is-far';
      word.querySelector('b')!.textContent = texts[praise]!;
      word.querySelector('span')!.textContent = [`+${number.format(base)}`, fast && texts.quick!.replace('{points}', String(fast)), row && texts.streak!.replace('{count}', String(good)).replace('{points}', String(row))].filter(Boolean).join('   ');
      // Tidak menutupi tempat yang baru ditunjukkan.
      word.classList.toggle('is-low', there.y < 0.45);
      word.hidden = false;
      next.textContent = round + 1 < ROUNDS ? texts.next! : texts.finish!;
      next.hidden = false;
      visit.hidden = !scene;
      next.focus({ preventScroll: true });
      sound.play(base >= GOOD / 2 ? 'right' : 'wrong');
      if (base >= GOOD) burst(there);
    };
  }

  /** Memilih satu dari empat bendera. */
  function pick(chosen: number): void {
    const { how, options, name, lat, lon } = asked[round]!;
    if (answered || how !== 'pick') return;
    const right = options![chosen]!.name === name;
    sound.unlock();
    const tell = settle(right ? FULL * (helped ? 0.5 : 1) : 0);
    // Semua namanya diperlihatkan, jadi yang salah pun diketahui milik siapa.
    flags.forEach((button, i) => {
      const { name: whose } = options![i]!;
      button.disabled = true;
      button.classList.toggle('is-right', whose === name);
      button.classList.toggle('is-wrong', i === chosen && !right);
      button.classList.remove('is-out');
      button.setAttribute('aria-label', whose);
      button.querySelector('span')!.textContent = whose;
    });
    tell((right ? texts.picked! : texts.missed!).replace('{place}', name), toSpot({ lat, lon }, WORLD), right ? 'right' : 'wrong');
  }

  function finish(): void {
    game.classList.add('is-over');
    const best = Math.max(score, record);
    saveItem(store, bestKey(current), String(best));
    const won = medal(score);
    const image = find<HTMLImageElement>('medal');
    image.hidden = !won;
    if (won) image.src = medals[won];
    find('total').textContent = texts.over!.replace('{score}', number.format(score));
    find('prize').textContent = won ? texts[won]! : texts.missing!.replace('{points}', number.format(MEDALS.at(-1)![1] - score));
    find('best').textContent = score > record && record ? texts.record! : texts.best!.replace('{score}', number.format(best));
    find('list').replaceChildren(
      ...done.map(({ name, km, won }) => {
        const row = document.createElement('li');
        row.append(...[name, km === undefined ? '' : `${number.format(km)} km`, number.format(won)].map((text) => Object.assign(document.createElement('span'), { textContent: text })));
        return row;
      }),
    );
    for (const element of [next, visit, word, picks]) element.hidden = true;
    game.classList.remove('is-pick');
    shape.setAttribute('d', '');
    ask.textContent = '';
    over.hidden = false;
    if (won) sound.play('medal');
    extra.hidden = flown || !reliefWorks();
    find(extra.hidden ? 'again' : 'bonus').focus({ preventScroll: true });
  }

  const spotOf = (event: MouseEvent): Spot => {
    const { left, top, width, height } = map.getBoundingClientRect();
    const share = (value: number) => Math.min(1, Math.max(0, value));
    return { x: share((event.clientX - left) / width), y: share((event.clientY - top) / height) };
  };
  const focusRound = () => (asked[round]!.how === 'pick' ? flags[0]! : map).focus({ preventScroll: true });
  const play = () => {
    start();
    focusRound();
  };

  flags.forEach((button, i) => button.addEventListener('click', () => pick(i)));

  map.addEventListener('click', (event) => answer(spotOf(event)));
  map.addEventListener('pointermove', (event) => event.pointerType === 'mouse' && showPlace(spotOf(event)));
  map.addEventListener('pointerleave', () => showPlace(null));
  map.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const [dx, dy] = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step * 2], ArrowDown: [0, step * 2] }[event.key] ?? [0, 0];
    if (event.key === 'Enter' || event.key === ' ') answer(cross);
    else if (!dx && !dy) return;
    event.preventDefault();
    if (answered) return;
    cross = { x: Math.min(1, Math.max(0, cross.x + dx!)), y: Math.min(1, Math.max(0, cross.y + dy!)) };
    place(aim, cross);
    showPlace(cross);
    aim.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  hint.addEventListener('click', () => {
    if (!hints || helped || answered) return;
    hints -= 1;
    helped = true;
    const { lat, lon, how, options, name } = asked[round]!;
    if (how === 'pick') {
      // Dua yang salah disingkirkan.
      const wrong = flags.filter((_, i) => options![i]!.name !== name);
      wrong.splice(Math.floor(Math.random() * wrong.length), 1);
      for (const button of wrong) {
        button.disabled = true;
        button.classList.add('is-out');
      }
      showHints();
      flags.find((button) => !button.disabled)?.focus({ preventScroll: true });
      return;
    }
    const radius = mode().world ? 0.09 : 0.11;
    const at = clue(toSpot({ lat, lon }, bounds()), radius, Math.random);
    circle.style.width = `${radius * 200}%`;
    place(circle, at);
    showHints();
    scroll.scrollTo({ left: at.x * scroll.scrollWidth - scroll.clientWidth / 2, behavior: still() ? 'auto' : 'smooth' });
    map.focus({ preventScroll: true });
  });
  visit.addEventListener('click', () => {
    const earth = document.querySelector<HTMLElement>('[data-earth]');
    if (!earth) return;
    earth.dataset.go = asked[round]!.scene;
    earth.dispatchEvent(new Event('earth-go'));
  });
  next.addEventListener('click', () => {
    const past = document.createElement('span');
    past.className = 'guess-past';
    past.dataset.world = String(mode().world);
    place(past, toSpot(asked[round]!, bounds()));
    map.append(past);
    if (round + 1 >= ROUNDS) return finish();
    round += 1;
    ready();
    focusRound();
  });
  find('again').addEventListener('click', play);
  find('modes').addEventListener('click', openMenu);
  for (const button of all('mode')) {
    button.addEventListener('click', () => {
      current = button.dataset.guessMode!;
      play();
    });
  }
  find('bonus').addEventListener('click', async () => {
    const ids = Object.keys(PEAKS) as PeakId[];
    if (await relief.open(ids[Math.floor(Math.random() * ids.length)]!, true)) return;
    flown = true;
    extra.hidden = true;
  });
  fresh?.addEventListener('click', play);
  back?.addEventListener('click', goBack);
  leave?.addEventListener('click', () => frame?.querySelector<HTMLElement>('[data-window-action="close"]')?.click());
  // Ditutup dengan X berarti berhenti bermain: berikutnya mulai dari pilihan permainan.
  frame?.addEventListener('window-close', openMenu);
  openMenu();
}
