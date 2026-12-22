// SPDX-License-Identifier: MIT
// Runs the tests in a real VS Code: node test/vscode/run.mts [version ...]
// Without a version: the oldest one supported, then the latest.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';
import * as esbuild from 'esbuild';

const root = fileURLToPath(new URL('../..', import.meta.url));
const OUTPUT = join(root, 'test/vscode/dist');
const SETTINGS = {
  'workbench.startupEditor': 'none',
  'telemetry.telemetryLevel': 'off',
  'update.mode': 'none',
  'extensions.autoUpdate': false,
  'extensions.autoCheckUpdates': false,
  'files.hotExit': 'off',
  'chat.disableAIFeatures': true,
};

function oldestSupported(): string {
  const { engines } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { engines: { vscode: string } };
  return engines.vscode.replace('^', '');
}

const buildTests = () =>
  esbuild.build({
    absWorkingDir: root,
    entryPoints: { index: 'test/vscode/index.ts', suite: 'test/vscode/suite.ts' },
    outdir: OUTPUT,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['vscode', 'mocha'],
    sourcemap: 'inline',
    logLevel: 'warning',
  });

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

async function run(version: string): Promise<void> {
  console.log(`\n=== VS Code ${version} ===`);
  // A profile of its own, deleted afterwards. The name is short because macOS limits the length of socket paths.
  const profile = mkdtempSync(join(tmpdir(), 'dvt-'));
  const port = await freePort();
  try {
    mkdirSync(join(profile, 'u/User'), { recursive: true });
    writeFileSync(join(profile, 'u/User/settings.json'), JSON.stringify(SETTINGS));
    await runTests({
      version,
      cachePath: join(root, 'node_modules/.cache/vscode-test'),
      extensionDevelopmentPath: root,
      extensionTestsPath: join(OUTPUT, 'index.js'),
      extensionTestsEnv: { DOT_TEST_DEBUG_PORT: String(port), DOT_TEST_FILES: profile },
      launchArgs: [
        `--user-data-dir=${join(profile, 'u')}`,
        `--extensions-dir=${join(profile, 'e')}`,
        '--disable-extensions',
        `--remote-debugging-port=${port}`,
        // Otherwise a covered window stops drawing, and the explorer never finishes.
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        // CI has no GPU. Chromium's software WebGL needs this flag there.
        ...(process.platform === 'linux' ? ['--enable-unsafe-swiftshader'] : []),
      ],
    });
  } finally {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

await buildTests();
const versions = process.argv.slice(2);
for (const version of versions.length > 0 ? versions : [oldestSupported(), 'stable']) await run(version);
