import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.tsx',
  },
  format: ['esm'],
  // tsup cannot write declarations on TypeScript 7; `build` runs tsc for them.
  dts: false,
  clean: true,
  treeshake: true,
  external: [
    '@knowvah/dot-core',
    '@knowvah/dot-core/browser',
    '@knowvah/dot-engine',
    'react',
    'react/jsx-runtime',
  ],
});
