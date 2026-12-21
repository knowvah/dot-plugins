import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
  },
  format: ['esm'],
  // tsup cannot write declarations on TypeScript 7; `build` runs tsc for them.
  dts: false,
  clean: true,
  treeshake: true,
  external: ['@knowvah/dot-core', '@knowvah/dot-engine', 'markdown-it'],
});
