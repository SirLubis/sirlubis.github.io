import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // tests/e2e dijalankan Playwright, bukan Vitest.
    include: ['tests/unit/**/*.test.ts'],
  },
});
