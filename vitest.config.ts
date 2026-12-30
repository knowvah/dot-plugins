import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Repo root. '.' because this config sits at the root.
const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  test: {
    projects: ['packages/*', 'docs-site'],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**', 'docs-site/.vitepress/**/*.{ts,vue}', 'docs-site/scripts/**/*.mts'],
      exclude: ['**/*.test.*', '**/fixtures/**', '**/dist/**', '**/*.d.ts'],
      reporter: ['text', 'json-summary', ['cobertura', { projectRoot }]],
      // Ratchet (D5): measured coverage floored to integers. Never lower.
      thresholds: {
        lines: 94,
        branches: 92,
        functions: 90,
        statements: 93,
        // Each part on its own, too: the site's tests cannot make up for a package.
        'packages/*/src/**': { lines: 94, branches: 92, functions: 90, statements: 93 },
        // `.vitepress` by name, because `**` skips folders that start with a dot.
        'docs-site/{.vitepress,scripts}/**': { lines: 95, branches: 95, functions: 95, statements: 95 },
      },
    },
  },
});
