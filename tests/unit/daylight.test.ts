import { describe, expect, test } from 'vitest';
import { expose, hoursOf, lampLevel, lightOn, moodAt, moonPhase, screenLevel, type Color, type Spot } from '../../src/lib/daylight';

const brightness = ([r, g, b]: Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** Poster versi ringkas di dinding, dari peta cahayanya. */
const POSTER: Spot = { window: 0.32, room: 0.55, lamp: 0.005, screen: 0.018 };
const HOURS = Array.from({ length: 24 * 12 }, (_, i) => i / 12);

describe('cahaya ruangan menurut jam', () => {
  test('siang hari fotonya hampir tidak berubah', () => {
    for (const hour of [9, 12, 15]) {
      for (const value of lightOn(POSTER, moodAt(hour))) expect(value).toBeCloseTo(0.97, 1);
    }
  });

  test('malam gelap dan hangat, dan langitnya hitam kebiruan', () => {
    for (const hour of [20, 0, 3]) {
      const mood = moodAt(hour);
      const [r, g, b] = lightOn(POSTER, mood);
      expect(r).toBeGreaterThan(g);
      expect(g).toBeGreaterThan(b);
      expect(r).toBeLessThan(0.75);
      expect(brightness(mood.skyLow)).toBeLessThan(0.2);
      expect(mood.night).toBe(1);
    }
  });

  test('senja: jendelanya jingga, dan lampu kota mulai menyala', () => {
    const { window, night } = moodAt(18);
    expect(window[0]).toBeGreaterThan(window[2] * 1.8);
    expect(night).toBeGreaterThan(0.2);
    expect(night).toBeLessThan(1);
  });

  test('berubah halus sepanjang hari, juga saat lewat tengah malam', () => {
    const levels = HOURS.map((hour) => brightness(lightOn(POSTER, moodAt(hour))));
    levels.forEach((level, i) => expect(Math.abs(level - levels.at(i - 1)!), `${HOURS[i]}`).toBeLessThan(0.06));
  });

  test('tulisan di poster selalu cukup terang, walaupun lampu meja padam', () => {
    // Kontras 4,5:1 antara tinta dan kertas butuh cahaya sekurangnya 0,24 dari cahaya siang.
    for (const hour of HOURS) {
      const light = lightOn(POSTER, moodAt(hour)).map((value) => value ** 2.2) as unknown as Color;
      expect(brightness(light), `${hour}`).toBeGreaterThan(0.24);
    }
  });

  test('lampu meja menambah cahaya di dekatnya saja', () => {
    const night = moodAt(22);
    const near: Spot = { window: 0.2, room: 0.1, lamp: 0.6, screen: 0 };
    expect(lightOn(near, night, { lamp: 1 })[0]).toBeGreaterThan(lightOn(near, night)[0] * 1.8);
    expect(lightOn(POSTER, night, { lamp: 1 })[0]).toBeCloseTo(lightOn(POSTER, night)[0], 1);
  });

  test('cahaya tidak pernah lebih dari fotonya', () => {
    expect(expose(0)).toBe(0);
    expect(expose(100)).toBe(1);
  });
});

test('jam sebagai angka pecahan', () => {
  expect(hoursOf(new Date(2026, 11, 25, 18, 30))).toBe(18.5);
  expect(hoursOf(new Date(2026, 11, 25, 0, 0, 36))).toBeCloseTo(0.01);
});

describe('bulan', () => {
  test.each([
    ['bulan baru', '2024-01-11T11:57Z', 0],
    ['purnama', '2024-01-25T17:54Z', 0.5],
    ['purnama', '2026-12-24T01:28Z', 0.5],
    ['separuh pertama', '2024-02-16T15:01Z', 0.25],
  ])('%s pada %s', (_, date, expected) => {
    const away = Math.abs(moonPhase(new Date(date)) - expected);
    // Bulan tidak mengelilingi bumi dengan laju tetap, jadi bisa meleset sampai setengah hari lebih.
    expect(Math.min(away, 1 - away)).toBeLessThan(0.03);
  });
});

describe('lampu meja', () => {
  test('menyala sambil berkedip, lalu tetap', () => {
    expect(lampLevel(0, true)).toBe(0);
    expect(lampLevel(150, true)).toBeLessThan(lampLevel(70, true));
    expect(lampLevel(600, true)).toBe(1);
    expect(lampLevel(60_000, true)).toBe(1);
  });

  test('padam tanpa berkedip', () => {
    expect(lampLevel(0, false)).toBe(1);
    expect(lampLevel(400, false)).toBe(0);
  });
});

test('layar monitor menyambar saat komputer dinyalakan, lalu cahayanya tetap', () => {
  expect(screenLevel(100)).toBe(0);
  expect(screenLevel(280)).toBeGreaterThan(screenLevel(900) * 2);
  expect(screenLevel(5000)).toBe(screenLevel(1500));
  expect(screenLevel(5000)).toBeGreaterThan(1);
});
