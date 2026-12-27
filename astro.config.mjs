// @ts-check
import process from 'node:process';
import { defineConfig } from 'astro/config';
import { LOCALES } from './src/lib/i18n.ts';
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
});
