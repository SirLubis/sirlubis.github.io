import { describe, expect, it } from 'vitest';
import { createDrape, dimmed, ROWS } from '../../src/lib/curtain';
import { moodAt } from '../../src/lib/daylight';

const run = (drape: ReturnType<typeof createDrape>, ms: number, target: number, seen?: () => void) => {
  for (let at = 0; at < ms; at += 16) {
    drape.step(16, target);
    seen?.();
  }
};

describe('gorden', () => {
  it('terbuka di awal, dan menutup rapat dari rel sampai ujung bawahnya', () => {
    const drape = createDrape();
    expect([...drape.shut]).toEqual(Array(ROWS).fill(0));
    run(drape, 5000, 1);
    for (const row of drape.shut) expect(row).toBeCloseTo(1, 2);
    expect(drape.calm).toBe(true);
  });

  it('ujung bawahnya tertinggal selagi ditarik, lalu berayun melewatinya', () => {
    const drape = createDrape();
    run(drape, 300, 1);
    expect(drape.shut[0]).toBeGreaterThan(drape.shut[ROWS - 1]! + 0.05);
    let furthest = 0;
    run(drape, 3000, 1, () => (furthest = Math.max(furthest, drape.shut[ROWS - 1]!)));
    expect(furthest).toBeGreaterThan(1.004);
    expect(furthest).toBeLessThan(1.12);
  });

  it('berhenti di tengah kalau dilepas di tengah', () => {
    const drape = createDrape();
    run(drape, 5000, 0.4);
    for (const row of drape.shut) expect(row).toBeCloseTo(0.4, 2);
  });

  it('tetap tenang walaupun browser tersendat satu detik', () => {
    const drape = createDrape();
    drape.step(1000, 1);
    drape.step(1000, 0);
    for (const row of drape.shut) expect(Math.abs(row)).toBeLessThan(1.2);
  });

  it('bisa langsung diletakkan, untuk pengunjung yang mematikan animasi', () => {
    const drape = createDrape();
    drape.rest(1);
    expect([...drape.shut]).toEqual(Array(ROWS).fill(1));
    expect(drape.calm).toBe(true);
  });
});

describe('cahaya ruangan di balik gorden', () => {
  it('siang hari jauh lebih redup, dan cukup gelap untuk menyalakan lampu mejanya', () => {
    const day = moodAt(12);
    const shut = dimmed(day, 1);
    expect(shut.window[1]).toBeLessThan(day.window[1] * 0.35);
    expect(shut.bounce[1]).toBeLessThan(day.bounce[1] * 0.5);
    expect(shut.dim).toBeGreaterThan(0.3);
  });

  it('tidak mengubah apa-apa kalau terbuka', () => {
    expect(dimmed(moodAt(12), 0)).toEqual(moodAt(12));
  });

  it('langit di luarnya tidak ikut berubah, dan lampu ruangannya tetap', () => {
    const night = moodAt(23);
    const shut = dimmed(night, 1);
    expect([shut.skyTop, shut.skyLow, shut.land, shut.room, shut.night]).toEqual([night.skyTop, night.skyLow, night.land, night.room, night.night]);
    expect(shut.dim).toBe(1);
  });
});
