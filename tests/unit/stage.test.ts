import { describe, expect, test } from 'vitest';
import { initialStage, nextStage } from '../../src/lib/stage';

describe('nextStage', () => {
  test('berjalan dari Power sampai desktop', () => {
    expect(nextStage('power', 'press-power')).toBe('boot');
    expect(nextStage('boot', 'boot-done')).toBe('login');
    expect(nextStage('login', 'sign-in')).toBe('welcome');
    expect(nextStage('welcome', 'welcome-done')).toBe('desktop');
  });

  test('booting bisa dilewati', () => {
    expect(nextStage('boot', 'skip')).toBe('login');
  });

  test('bisa dimatikan dari desktop dan login, lalu kembali ke Power', () => {
    expect(nextStage('desktop', 'shut-down')).toBe('shutdown');
    expect(nextStage('login', 'shut-down')).toBe('shutdown');
    expect(nextStage('shutdown', 'shutdown-done')).toBe('power');
  });

  test('dimulai ulang: mati, lalu menyala lagi sendiri sampai login', () => {
    expect(nextStage('desktop', 'restart')).toBe('restart');
    expect(nextStage('login', 'restart')).toBe('restart');
    expect(nextStage('restart', 'restart-done')).toBe('boot');
  });

  test('tidur, lalu bangun di layar yang ditinggalkan', () => {
    expect(nextStage('desktop', 'sleep')).toBe('sleep');
    expect(nextStage('login', 'sleep')).toBe('sleep');
    expect(nextStage('sleep', 'wake')).toBe('waking');
    expect(nextStage('waking', 'woken', 'desktop')).toBe('desktop');
    expect(nextStage('waking', 'woken', 'login')).toBe('login');
  });

  test('HP: dari layar kunci langsung ke layar utama, dan bisa dikunci lagi', () => {
    expect(nextStage('login', 'unlock')).toBe('desktop');
    expect(nextStage('desktop', 'lock')).toBe('login');
    expect(nextStage('desktop', 'unlock')).toBe('desktop');
    expect(nextStage('power', 'lock')).toBe('power');
  });

  test('mengabaikan event yang tidak berlaku, misalnya klik ganda', () => {
    expect(nextStage('login', 'press-power')).toBe('login');
    expect(nextStage('desktop', 'boot-done')).toBe('desktop');
  });
});

describe('initialStage', () => {
  test('mulai dari Power pada kunjungan pertama', () => {
    expect(initialStage({ getItem: () => null })).toBe('power');
  });

  test('mulai dari login jika sudah pernah booting', () => {
    expect(initialStage({ getItem: (key) => (key === 'booted' ? '1' : null) })).toBe('login');
  });

  test('mulai dari Power jika penyimpanan tidak tersedia atau diblokir', () => {
    expect(initialStage(null)).toBe('power');
    expect(
      initialStage({
        getItem: () => {
          throw new Error('diblokir');
        },
      }),
    ).toBe('power');
  });
});

test('setelah ganti bahasa dari desktop, langsung kembali ke desktop', () => {
  const items: Record<string, string> = { booted: '1', desktop: '1' };
  expect(initialStage({ getItem: (key) => items[key] ?? null })).toBe('desktop');
});
