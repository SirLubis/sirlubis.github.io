// Dipakai potret.mjs dan pratinjau.mjs: menyalakan website jadi di folder dist, lalu membuka
// desktopnya di Microsoft Edge.
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const port = 4337;
const home = `http://localhost:${port}/portofolio/id/`;

/** Cuaca untuk potretnya. Yang sebenarnya berubah-ubah, dan tidak cocok dengan jam yang dihentikan di bawah. */
const WEATHER = {
  current: { temperature_2m: 30, weather_code: 2, wind_speed_10m: 8, is_day: 1 },
  daily: {
    time: ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'],
    weather_code: [2, 61, 1, 95],
    temperature_2m_max: [31, 30, 32, 29],
    temperature_2m_min: [24, 24, 24, 23],
  },
};

/** Menjalankan `work` saat Karya Unggulan sudah terbuka di desktop, lalu menutup semuanya. */
export async function withDesktop(options, work) {
  // Server lain di port ini bisa menyajikan website yang lama.
  if (await fetch(home).catch(() => null)) throw new Error(`Port ${port} sedang dipakai. Matikan dulu programnya.`);
  const server = spawn(
    process.execPath,
    ['node_modules/astro/bin/astro.mjs', 'preview', '--port', String(port), '--ignore-lock'],
    { stdio: 'ignore' },
  );
  const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
  try {
    for (let i = 0; !(await fetch(home).catch(() => null))?.ok; i++) {
      if (i > 40) throw new Error('Pratinjau tidak menyala. Sudah menjalankan npm run build?');
      await new Promise((resolve) => setTimeout(resolve, 250));
    }

    const page = await browser.newPage({ locale: 'id-ID', timezoneId: 'Asia/Jakarta', ...options });
    await page.route('https://api.open-meteo.com/**', (route) => route.fulfill({ json: WEATHER }));
    await page.clock.setFixedTime(new Date(2026, 11, 24, 10, 9, 36));
    await page.addInitScript(() => sessionStorage.setItem('booted', '1'));
    await page.goto(home);
    await page.locator('[data-event="sign-in"]').click();
    await page.locator('[data-window="unggulan"]').waitFor();
    await work(page);
  } finally {
    await browser.close();
    server.kill();
  }
}
