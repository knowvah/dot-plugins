import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'markdown-it/index': 'src/markdown-it.ts',
    'client/index': 'src/client.ts',
  },
  format: ['esm'],
  // tsup cannot write declarations on TypeScript 7; `build` runs tsc for them.
  dts: false,
  clean: true,
  treeshake: true,
  // The core engine is a runtime dependency; @knowvah/dot-engine is a peer; vitepress/
  // markdown-it/vue are host-provided. All resolved at the consumer, not bundled.
  external: [
    '@knowvah/dot-core',
    '@knowvah/dot-core/browser',
    '@knowvah/dot-markdown-it',
    '@knowvah/dot-engine',
    'vitepress',
    'markdown-it',
    'vue',
  ],
});
