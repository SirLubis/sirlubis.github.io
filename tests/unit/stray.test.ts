import { describe, expect, it } from 'vitest';
import { GLASS } from '../../src/lib/camera';
import { bodyAt, HOME_S, LENGTH, OUT_S, placeAt, POND, SLICES, speedAt, TRIP_S } from '../../src/lib/stray';

const times = (from: number, to: number) => Array.from({ length: Math.round((to - from) / 0.1) }, (_, i) => from + i * 0.1);

describe('ikan yang tinggal di sampul CD', () => {
  it('keluar dan pulang tegak lurus lewat jendela sampulnya', () => {
    for (const at of [0, 0.3, 0.5, TRIP_S - 0.5, TRIP_S - 0.2, TRIP_S]) expect(Math.abs(placeAt(at).x - POND.x), String(at)).toBeLessThan(12);
    // Di kedua ujungnya seluruh badannya di bawah air.
    for (const at of [0, TRIP_S]) expect(placeAt(at).y - LENGTH / 2).toBeGreaterThan(POND.y);
    for (const at of [OUT_S, HOME_S]) expect(placeAt(at).y + LENGTH / 2, String(at)).toBeLessThan(POND.y + POND.tall);
  });

  it('tidak pernah menutupi monitor, papan ketik, atau mouse-nya', () => {
    const left = Math.min(...GLASS.map(([x]) => x));
    for (const at of times(OUT_S, HOME_S)) {
      const { x, near } = placeAt(at);
      expect(x + (LENGTH * near) / 2, String(at)).toBeLessThan(left - 100);
    }
  });

  it('menunggu di sebelah tombol dayanya tanpa menutupinya', () => {
    for (const at of times(6, 11.6)) {
      const { x, y } = placeAt(at);
      expect(Math.hypot(x - 1630, y - 1620)).toBeGreaterThan(185);
      expect(Math.hypot(x - 1630, y - 1620)).toBeLessThan(290);
    }
  });

  it('bergerak mulus, tanpa meloncat', () => {
    for (let at = 0.1; at < TRIP_S - 0.1; at += 0.05) {
      const [a, b] = [placeAt(at), placeAt(at + 0.05)];
      expect(Math.hypot(b.x - a.x, b.y - a.y), String(at)).toBeLessThan(40);
    }
    expect(speedAt(0.8).y).toBeLessThan(0);
    expect(speedAt(TRIP_S - 0.4).y).toBeGreaterThan(0);
  });

  it('badannya utuh dari ekor ke hidung ke arah mana pun, dan tidak pernah setipis kertas', () => {
    for (const heading of [0, 0.8, Math.PI / 2, 2.4, Math.PI]) {
      const body = bodyAt(heading, 1, 0.5);
      expect(body).toHaveLength(SLICES);
      const [least, most] = [Math.min(...body.map(({ x, width }) => x - width / 2)), Math.max(...body.map(({ x, width }) => x + width / 2))];
      expect(most - least).toBeGreaterThan(0.05);
      expect(most - least).toBeLessThan(1.1);
    }
    const right = bodyAt(0, 0, 0);
    expect(right.find(({ to }) => to === 1)!.x).toBeGreaterThan(right.find(({ from }) => from === 0)!.x);
  });
});
