import { describe, expect, test } from 'vitest';
import {
  activeId,
  alone,
  cascade,
  clampAll,
  close,
  dock,
  edgeAt,
  focus,
  minimize,
  move,
  only,
  open,
  placement,
  replace,
  resize,
  tile,
  toggleDesktop,
  toggleMaximize,
  type Win,
} from '../../src/lib/windows';

const laptop = { width: 1366, height: 768 };
const phone = { width: 360, height: 640 };
const find = (ws: Win[], id: Win['id']) => ws.find((win) => win.id === id)!;

describe('open', () => {
  test('membuka jendela baru di paling depan', () => {
    const ws = open(open([], 'unggulan'), 'proyek');
    expect(ws).toHaveLength(2);
    expect(find(ws, 'proyek').z).toBeGreaterThan(find(ws, 'unggulan').z);
  });

  test('tidak menggandakan jendela yang sudah terbuka, hanya membawanya ke depan', () => {
    const ws = open(open(open([], 'unggulan'), 'proyek'), 'unggulan');
    expect(ws).toHaveLength(2);
    expect(find(ws, 'unggulan').z).toBeGreaterThan(find(ws, 'proyek').z);
  });

  test('memulihkan jendela yang diperkecil', () => {
    const ws = open(minimize(open([], 'sertifikat'), 'sertifikat'), 'sertifikat');
    expect(find(ws, 'sertifikat').minimized).toBe(false);
  });
});

describe('close, minimize, toggleMaximize', () => {
  test('menutup hanya jendela yang diminta', () => {
    const ws = close(open(open([], 'unggulan'), 'proyek'), 'unggulan');
    expect(ws.map((win) => win.id)).toEqual(['proyek']);
  });

  test('memperbesar lalu memulihkan', () => {
    const besar = toggleMaximize(open([], 'proyek'), 'proyek');
    expect(find(besar, 'proyek').maximized).toBe(true);
    expect(find(toggleMaximize(besar, 'proyek'), 'proyek').maximized).toBe(false);
  });
});

describe('menyusun jendela', () => {
  const area = { left: 100, top: 10, right: 1100, bottom: 610 };
  const three = open(open(open([], 'tentang'), 'proyek'), 'kontak');

  test('bertumpuk: tiap jendela bergeser sedikit, urutannya tetap', () => {
    const ws = cascade(three, area, { width: 700, height: 400 });
    const [a, b, c] = (['tentang', 'proyek', 'kontak'] as const).map((id) => find(ws, id));
    expect([a!.x, a!.y]).toEqual([100, 10]);
    expect(b!.x - a!.x).toBe(c!.x - b!.x);
    expect(b!.y).toBeGreaterThan(a!.y);
    expect(c!.x + 700).toBeLessThanOrEqual(1100);
    expect(activeId(ws)).toBe('kontak');
  });

  test('berdampingan: memenuhi ruangnya tanpa bertindihan', () => {
    const pair = tile(close(three, 'kontak'), area);
    expect(pair.map(({ x, y, size }) => [x, y, size!.width, size!.height])).toEqual([[100, 10, 500, 600], [600, 10, 500, 600]]);
    const ws = tile(three, area);
    const spread = ws.reduce((sum, { size }) => sum + size!.width * size!.height, 0);
    expect(spread).toBe(1000 * 600);
  });

  test('yang diperkecil tidak ikut disusun', () => {
    const ws = tile(minimize(three, 'proyek'), area);
    expect(find(ws, 'proyek').size).toBeUndefined();
    expect(find(ws, 'tentang').size).toEqual({ width: 500, height: 600 });
  });

  test('menempel di separuh layar, lalu kembali seperti semula saat digeser', () => {
    const ws = dock(open([], 'proyek'), 'proyek', 'right', { width: 1366, height: 602 });
    expect(find(ws, 'proyek')).toMatchObject({ x: 683, y: 0, size: { width: 683, height: 602 }, docked: 'right' });
    const moved = find(move(ws, 'proyek', 400, 50, laptop), 'proyek');
    expect([moved.size, moved.docked]).toEqual([undefined, undefined]);
  });
});

describe('mengubah ukuran', () => {
  const start = { x: 100, y: 100, width: 700, height: 400 };

  test('tepi mana yang dipegang', () => {
    expect(edgeAt(start, 101, 300)).toEqual({ x: -1, y: 0 });
    expect(edgeAt(start, 798, 499)).toEqual({ x: 1, y: 1 });
    expect(edgeAt(start, 400, 300)).toBeNull();
    // Sudutnya lebih mudah dipegang daripada tepinya, karena ujungnya melengkung.
    expect(edgeAt(start, 798, 486)).toEqual({ x: 1, y: 1 });
    expect(edgeAt(start, 114, 102)).toEqual({ x: -1, y: -1 });
    expect(edgeAt(start, 786, 486)).toBeNull();
  });

  test('tepi kanan bawah menambah ukuran, tepi kiri ikut menggeser letaknya', () => {
    const ws = open([], 'proyek');
    expect(find(resize(ws, 'proyek', start, { x: 1, y: 1 }, 50, 30), 'proyek')).toMatchObject({ x: 100, y: 100, size: { width: 750, height: 430 } });
    expect(find(resize(ws, 'proyek', start, { x: -1, y: 0 }, 50, 30), 'proyek')).toMatchObject({ x: 150, y: 100, size: { width: 650, height: 400 } });
  });

  test('tidak pernah terlalu kecil, dan tepi seberangnya tetap di tempat', () => {
    const win = find(resize(open([], 'proyek'), 'proyek', start, { x: -1, y: -1 }, 5000, 5000), 'proyek');
    expect(win.size!.width).toBeGreaterThan(300);
    expect(win.x + win.size!.width).toBe(800);
    expect(win.y + win.size!.height).toBe(500);
  });

  test('ukuran sendiri tetap saat digeser dan saat isinya diganti', () => {
    const ws = resize(open([], 'proyek'), 'proyek', start, { x: 1, y: 0 }, 60, 0);
    expect(find(move(ws, 'proyek', 40, 40, laptop), 'proyek').size).toEqual({ width: 760, height: 400 });
    expect(find(replace(ws, 'proyek', 'kontak'), 'kontak').size).toEqual({ width: 760, height: 400 });
  });
});

describe('activeId', () => {
  test('jendela paling depan yang tidak diperkecil', () => {
    const ws = open(open([], 'unggulan'), 'proyek');
    expect(activeId(ws)).toBe('proyek');
    expect(activeId(focus(ws, 'unggulan'))).toBe('unggulan');
    expect(activeId(minimize(ws, 'proyek'))).toBe('unggulan');
  });

  test('null jika tidak ada jendela yang terlihat', () => {
    expect(activeId([])).toBeNull();
    expect(activeId(minimize(open([], 'sertifikat'), 'sertifikat'))).toBeNull();
  });
});

describe('move', () => {
  test('memindahkan jendela', () => {
    const win = find(move(open([], 'sertifikat'), 'sertifikat', 300, 200, laptop), 'sertifikat');
    expect([win.x, win.y]).toEqual([300, 200]);
  });

  test('menahan title bar supaya tetap terjangkau', () => {
    const kanan = find(move(open([], 'sertifikat'), 'sertifikat', 9999, -50, laptop), 'sertifikat');
    expect([kanan.x, kanan.y]).toEqual([1266, 0]);
    const kiri = find(move(open([], 'sertifikat'), 'sertifikat', -9999, 9999, laptop), 'sertifikat');
    expect([kiri.x, kiri.y]).toEqual([-200, 696]);
  });
});

describe('placement', () => {
  const area = { left: 130, top: 12, right: 1190, bottom: 750 };
  const inside = (size: { width: number; height: number }, step: number) => {
    const { x, y } = placement(size, area, step);
    return (
      x >= area.left && y >= area.top && x + size.width <= area.right && y + size.height <= area.bottom
    );
  };

  test('jendela pertama di tengah ruangnya', () => {
    const { x } = placement({ width: 900, height: 640 }, area, 0);
    expect(x).toBe(210);
  });

  test('jendela tidak pernah keluar dari ruangnya, berapa pun yang terbuka', () => {
    for (let step = 0; step < 10; step++) {
      expect(inside({ width: 900, height: 640 }, step), `jendela ke-${step}`).toBe(true);
      expect(inside({ width: 1060, height: 738 }, step), `jendela penuh ke-${step}`).toBe(true);
    }
  });

  test('jendela berikutnya bergeser supaya yang di belakangnya terlihat', () => {
    const size = { width: 900, height: 640 };
    const [first, second] = [placement(size, area, 0), placement(size, area, 1)];
    expect(second.x).toBeGreaterThan(first.x);
    expect(second.y).toBeGreaterThan(first.y);
  });

  test('ruang yang lebih kecil dari jendela: mulai dari pojok kiri atasnya', () => {
    expect(placement({ width: 2000, height: 900 }, area, 3)).toEqual({ x: 130, y: 12 });
  });
});

describe('clampAll', () => {
  test('menarik jendela kembali saat layar mengecil atau diputar', () => {
    const ws = clampAll(move(open([], 'sertifikat'), 'sertifikat', 1200, 690, laptop), phone);
    expect(find(ws, 'sertifikat').x).toBe(260);
    expect(find(ws, 'sertifikat').y).toBe(568);
  });

  test('tidak mendorong title bar ke atas layar yang sangat pendek', () => {
    const ws = clampAll(open([], 'sertifikat'), { width: 360, height: 50 });
    expect(find(ws, 'sertifikat').y).toBe(0);
  });
});

describe('replace', () => {
  test('menukar jendela dengan bagian lain di tempat dan ukuran yang sama', () => {
    const ws = toggleMaximize(move(open([], 'tentang'), 'tentang', 120, 80, laptop), 'tentang');
    const next = replace(ws, 'tentang', 'proyek');
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ id: 'proyek', x: 120, y: 80, maximized: true, minimized: false });
  });

  test('bagian yang sudah terbuka tidak menjadi dua', () => {
    const ws = open(open([], 'proyek'), 'tentang');
    const next = replace(ws, 'tentang', 'proyek');
    expect(next.map((win) => win.id)).toEqual(['proyek']);
    expect(activeId(next)).toBe('proyek');
  });
});

describe('toggleDesktop', () => {
  test('memperkecil semua jendela, lalu memulihkannya', () => {
    const ws = open(open([], 'unggulan'), 'proyek');
    const hidden = toggleDesktop(ws);
    expect(hidden.every((win) => win.minimized)).toBe(true);
    const shown = toggleDesktop(hidden);
    expect(shown.some((win) => win.minimized)).toBe(false);
    expect(activeId(shown)).toBe('proyek');
  });

  test('jika sebagian masih terlihat, semuanya diperkecil', () => {
    const ws = minimize(open(open([], 'unggulan'), 'proyek'), 'proyek');
    expect(toggleDesktop(ws).every((win) => win.minimized)).toBe(true);
  });
});

describe('alone', () => {
  const three = () => open(open(open([], 'unggulan'), 'proyek'), 'tentang');

  test('memperkecil semua jendela lain, lalu memulihkannya', () => {
    const lone = alone(three(), 'tentang');
    expect(lone.filter((win) => !win.minimized).map((win) => win.id)).toEqual(['tentang']);
    const back = alone(lone, 'tentang');
    expect(back.some((win) => win.minimized)).toBe(false);
    expect(activeId(back)).toBe('tentang');
  });

  test('yang sudah kecil sebelumnya tetap kecil', () => {
    const back = alone(alone(minimize(three(), 'proyek'), 'tentang'), 'tentang');
    expect(back.filter((win) => win.minimized).map((win) => win.id)).toEqual(['proyek']);
  });

  test('yang dibuka lagi sendiri tidak dianggap diperkecil goyangan', () => {
    const ws = minimize(open(alone(three(), 'tentang'), 'proyek'), 'proyek');
    const back = alone(focus(ws, 'tentang'), 'tentang');
    expect(back.filter((win) => win.minimized).map((win) => win.id)).toEqual(['proyek']);
  });
});

describe('only', () => {
  const three = () => open(open(open([], 'tentang'), 'proyek'), 'galeri');

  test('HP: satu aplikasi yang terlihat, yang lain tetap berjalan di belakangnya', () => {
    const ws = only(three(), 'tentang');
    expect(ws).toHaveLength(3);
    expect(ws.filter((win) => !win.minimized).map((win) => win.id)).toEqual(['tentang']);
    expect(activeId(ws)).toBe('tentang');
  });

  test('aplikasi yang belum terbuka ikut dibuka', () => {
    expect(activeId(only(three(), 'musik'))).toBe('musik');
  });

  test('tanpa aplikasi: layar utama, dan tidak ada yang ditutup', () => {
    const ws = only(three(), null);
    expect(ws).toHaveLength(3);
    expect(activeId(ws)).toBeNull();
  });
});
