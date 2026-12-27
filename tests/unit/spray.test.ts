import { describe, expect, test } from 'vitest';
import { createSpray, MOST_BITS } from '../../src/lib/spray';

const flat = () => 0;

describe('createSpray', () => {
  test('percikannya naik ke udara, lalu jatuh dan mengenai airnya', () => {
    const hits: number[] = [];
    const spray = createSpray(() => 0.5);
    spray.splash(1, 1);
    expect(spray.bits.length).toBeGreaterThan(10);
    let top = 0;
    for (let i = 0; i < 180; i++) {
      spray.step(1 / 60, flat, (x) => hits.push(x));
      for (const { kind, y } of spray.bits) if (kind === 'drop') top = Math.min(top, y);
    }
    expect(top).toBeLessThan(-0.08);
    expect(spray.bits.filter(({ kind }) => kind === 'drop')).toEqual([]);
    expect(hits.length).toBeGreaterThan(5);
  });

  test('gelembungnya naik dan pecah di permukaan, juga kalau airnya sedang turun', () => {
    const spray = createSpray(() => 0.5);
    spray.bubble(0.5, 0.6, 0.012);
    let highest = 1;
    for (let i = 0; i < 1200 && spray.bits.length; i++) {
      spray.step(1 / 60, () => -0.05, () => undefined);
      for (const { y } of spray.bits) highest = Math.min(highest, y);
    }
    expect(spray.bits).toEqual([]);
    expect(highest).toBeGreaterThan(0.04);
    expect(highest).toBeLessThan(0.1);
  });

  test('gelembung yang diklik pecah', () => {
    const spray = createSpray(() => 0.5);
    spray.bubble(0.5, 0.6, 0.02);
    expect(spray.pop(0.9, 0.6)).toBe(false);
    expect(spray.pop(0.51, 0.6)).toBe(true);
    expect(spray.bits).toEqual([]);
  });

  test('cahaya planktonnya memudar, dan semuanya tidak pernah menumpuk', () => {
    const spray = createSpray(Math.random);
    for (let i = 0; i < 400; i++) spray.glow(0.5, 0.5);
    expect(spray.bits.length).toBeLessThanOrEqual(MOST_BITS);
    for (let i = 0; i < 400; i++) spray.step(1 / 60, flat, () => undefined);
    expect(spray.bits).toEqual([]);
  });
});
