import { BLANK, isSolved, push, shuffle, SIDE, SOLVED, toward, type Board } from '../lib/slide';
import type { SoundName } from './sound';

const ARROWS: Record<string, [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

interface Picture {
  name: string;
  src: string;
}

/** Puzzle geser dari foto satelit. Nama tempatnya baru disebut setelah gambarnya utuh. */
export function setupPuzzle(gadget: HTMLElement, play: (name: SoundName) => void): void {
  const find = <T extends HTMLElement>(selector: string) => gadget.querySelector<T>(selector)!;
  const [frame, title, count, peek] = [find('[data-puzzle-board]'), find('[data-puzzle-title]'), find('[data-puzzle-count]'), find<HTMLButtonElement>('[data-puzzle-peek]')];
  const tiles = [...frame.querySelectorAll<HTMLButtonElement>('[data-tile]')];
  const pictures = JSON.parse(gadget.dataset.pictures!) as Picture[];
  const usual = title.textContent!;
  let picture = 0;
  let board: Board = SOLVED;
  let moves = 0;
  let done = false;

  function draw(): void {
    board.forEach((tile, cell) => {
      tiles[tile]!.style.setProperty('--x', String(cell % SIDE));
      tiles[tile]!.style.setProperty('--y', String(Math.floor(cell / SIDE)));
    });
    gadget.toggleAttribute('data-done', done);
    title.textContent = done ? pictures[picture]!.name : usual;
    count.textContent = count.dataset.template!.replace('{n}', String(moves));
  }

  function look(on: boolean): void {
    gadget.toggleAttribute('data-peek', on);
    peek.setAttribute('aria-pressed', String(on));
  }

  function start(): void {
    board = shuffle(Math.random);
    [moves, done] = [0, false];
    frame.style.setProperty('--picture', `url("${pictures[picture]!.src}")`);
    look(false);
    draw();
  }

  function slide(cell: number | null): void {
    const next = cell === null || done ? null : push(board, cell);
    if (!next) return;
    look(false);
    board = next;
    moves++;
    done = isSolved(board);
    play(done ? 'medal' : 'gear');
    draw();
  }

  for (const tile of tiles) tile.addEventListener('click', () => slide(board.indexOf(Number(tile.dataset.tile))));
  frame.addEventListener('keydown', (event) => {
    const by = ARROWS[event.key];
    if (!by) return;
    event.preventDefault();
    slide(toward(board, ...by));
  });
  peek.addEventListener('click', () => look(peek.getAttribute('aria-pressed') !== 'true'));
  find('[data-puzzle-shuffle]').addEventListener('click', start);
  find('[data-puzzle-other]').addEventListener('click', () => {
    picture = (picture + 1) % pictures.length;
    start();
  });
  tiles[BLANK]!.inert = true;

  // Fotonya baru diambil saat gadgetnya pertama terlihat.
  const seen = new IntersectionObserver(([entry]) => {
    if (!entry!.isIntersecting) return;
    seen.disconnect();
    start();
  });
  seen.observe(gadget);
}
