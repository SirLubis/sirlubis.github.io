import { defineConfig } from '@playwright/test';

// Port dan folder sendiri, supaya tidak bentrok dengan `npm run dev` dan `dist/`.
const port = 4329;
// Langsung lewat node: lebih cepat daripada npx.
const astro = 'node node_modules/astro/bin/astro.mjs';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // Lebih dari 4 jendela Edge sekaligus justru lebih lambat dan boros memori.
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  expect: { timeout: 5_000 },
  use: {
    // Memakai Microsoft Edge yang sudah ada di Windows.
    channel: 'msedge',
    // Ruangan dan bola dunianya digambar WebGL. Tanpa kartu grafis, prosesornya kewalahan.
    launchOptions: {
      args: [
        '--enable-gpu',
        '--use-angle=d3d11',
        '--ignore-gpu-blocklist',
        // Tes tidak pernah menghubungi layanan cuacanya. Yang butuh cuaca memberi jawabannya sendiri.
        '--host-resolver-rules=MAP api.open-meteo.com ~NOTFOUND',
      ],
    },
    baseURL: `http://localhost:${port}/portofolio/`,
    locale: 'id-ID',
    actionTimeout: 5_000,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `${astro} build --outDir dist-e2e && ${astro} preview --outDir dist-e2e --port ${port} --ignore-lock`,
    url: `http://localhost:${port}/portofolio/`,
    env: { PUBLIC_SHOW_SAMPLES: '1', ASTRO_TELEMETRY_DISABLED: '1' },
  },
});
