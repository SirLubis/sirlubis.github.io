// @ts-check
import process from 'node:process';
import { defineConfig } from 'astro/config';
import { LOCALES } from './src/lib/i18n.ts';
import { expandQuery } from './src/lib/screens.ts';
import { siteUrl } from './src/lib/site.ts';

// https://astro.build/config
export default defineConfig({
  // Alamat website di GitHub Pages: SITE_URL + BASE_PATH.
  site: siteUrl(process.env),
  base: process.env.BASE_PATH ?? '/portofolio',
  i18n: {
    locales: [...LOCALES],
    defaultLocale: 'id',
    routing: { prefixDefaultLocale: true },
  },
  vite: {
    css: {
      postcss: {
        plugins: [
          // (--hp) dan (--laptop) di @media: batasnya di src/lib/screens.ts.
          { postcssPlugin: 'layar', AtRule: { media: (rule) => void (rule.params.includes('(--') && (rule.params = expandQuery(rule.params))) } },
        ],
      },
    },
  },
});
