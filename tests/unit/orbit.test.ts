import { describe, expect, test } from 'vitest';
import { FLIGHT_AT, flight, LAND_MS, landing } from '../../src/lib/orbit';
import { TIMED } from '../../src/lib/stage';

const END = TIMED.boot!.ms;

describe('penerbangan di layar menyala', () => {
  test('berangkat saat siang di bawahnya, dan sudah malam di bawahnya sebelum pindah ke login', () => {
    const [start, end] = [flight(FLIGHT_AT), flight(END)];
    expect(start.east).toBeGreaterThan(start.night + 20);
    expect(end.east).toBeLessThan(end.night);
    // Pulau Jawa, bujur 105 sampai 114,5, masih ada di depannya.
    expect(end.east).toBeGreaterThan(114.5);
  });

  test('turunnya menyambung dari tempat terakhir, lalu habis di danaunya', () => {
    const [last, first, end] = [flight(END), landing(0), landing(LAND_MS)];
    for (const key of ['high', 'east', 'night', 'limb', 'landed', 'shown'] as const) {
      expect(first[key], key).toBeCloseTo(last[key], 1);
    }
    expect(end).toMatchObject({ landed: 1, shown: 0 });
    expect(end.high).toBeLessThan(0.001);
  });
});
