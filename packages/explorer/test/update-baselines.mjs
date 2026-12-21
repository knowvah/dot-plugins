// SPDX-License-Identifier: MIT
// Draws the screenshot baselines with the same system and Chromium as CI, in a container.
// With --check it compares with the saved ones instead.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

/** Ubuntu 26.04, which `ubuntu-latest` means in ci.yml. Change it when that moves on. */
const UBUNTU = 'resolute';
const PORT = 3000;
const START_TIMEOUT_MS = 90_000;

const root = fileURLToPath(new URL('..', import.meta.url));
const manifest = createRequire(import.meta.url).resolve('playwright/package.json');
/** @type {string} */
const version = JSON.parse(readFileSync(manifest, 'utf8')).version;

/** @param {string[]} args */
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();

function startServer() {
  // --unsafe lets the tests choose how Chromium draws. Only this machine can reach the port.
  const serve = `npx -y playwright@${version} run-server --unsafe --port ${PORT} --host 0.0.0.0`;
  return docker(
    'run', '--detach', '--rm', '--init', '--platform', 'linux/amd64', '--publish', `127.0.0.1::${PORT}`,
    '--user', 'pwuser', '--workdir', '/home/pwuser',
    `mcr.microsoft.com/playwright:v${version}-${UBUNTU}`, '/bin/sh', '-c', serve,
  );
}

/** @param {string} container */
async function waitForServer(container) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!docker('logs', container).includes('Listening on')) {
    if (Date.now() > deadline) throw new Error('The Playwright server did not start in time');
    await sleep(500);
  }
  return `ws://${docker('port', container, String(PORT))}/`;
}

const isCheck = process.argv.includes('--check');
const container = startServer();
try {
  const server = await waitForServer(container);
  execFileSync('pnpm', ['exec', 'vitest', 'run', 'test/browser/screenshots.test.ts'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, EXPLORER_BROWSER_SERVER: server, EXPLORER_UPDATE_BASELINES: isCheck ? '0' : '1' },
  });
} finally {
  docker('stop', '--time', '2', container);
}
