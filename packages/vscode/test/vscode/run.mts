// SPDX-License-Identifier: MIT
// Runs the tests in a real VS Code: node test/vscode/run.mts [version ...]
// A version is a number, `stable` for the latest, or `oldest` for the oldest one package.json supports.
// Without a version: `oldest`, then `stable`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildScripts, launch, ROOT } from './launch.mts';

const OUTPUT = join(ROOT, 'test/vscode/dist');

function oldestSupported(): string {
  const { engines } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { engines: { vscode: string } };
  return engines.vscode.replace('^', '');
}

await buildScripts({ index: 'test/vscode/index.ts', suite: 'test/vscode/suite.ts' }, OUTPUT);
const versions = process.argv.slice(2);
for (const name of versions.length > 0 ? versions : ['oldest', 'stable']) {
  const version = name === 'oldest' ? oldestSupported() : name;
  console.log(`\n=== VS Code ${version} ===`);
  await launch({ version, script: join(OUTPUT, 'index.js') });
}
