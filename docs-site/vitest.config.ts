import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';
import { installedTheme, lookOf } from './.vitepress/theme-source.ts';

export default defineConfig({
  plugins: [vue()],
  // As in the site, whose tests also run where the private theme is not installed.
  resolve: { alias: lookOf(installedTheme({})).alias },
  test: {
    name: 'docs-site',
    include: ['test/**/*.test.ts'],
  },
});
