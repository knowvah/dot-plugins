// Bundles the probe page against the packages in dot-plugins. Run with the path of packages/vscode.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const vscode = process.argv[2];
const esbuild = createRequire(join(vscode, 'package.json'))('esbuild');
const common = {
  bundle: true, format: 'iife', platform: 'browser', target: 'es2022', minify: true, logLevel: 'warning',
  absWorkingDir: vscode, nodePaths: [join(vscode, 'node_modules')],
};
const text = async (entry) =>
  (await esbuild.build({ ...common, entryPoints: [entry], write: false })).outputFiles[0].text;
const data = await text('@knowvah/dot-explorer/worker');
const layout = await text(join(here, 'layout-worker.ts'));
await esbuild.build({
  ...common,
  entryPoints: [join(here, 'main.ts')],
  outfile: join(here, '..', 'src', 'main', 'resources', 'spike', 'probe.js'),
  define: { DATA_WORKER: JSON.stringify(data), LAYOUT_WORKER: JSON.stringify(layout) },
});
// The same layouts in Node, to compare.
await esbuild.build({
  ...common, format: 'esm', platform: 'node', minify: false,
  entryPoints: [join(here, 'node-compare.ts')], outfile: join(here, 'node-compare.mjs'),
});
console.log(`data worker ${(data.length / 1e6).toFixed(1)} MB, layout worker ${(layout.length / 1e6).toFixed(1)} MB`);
