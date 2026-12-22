// SPDX-License-Identifier: MIT
/** Starts a real VS Code with a temporary profile and runs a bundled script in its extension host. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';
import * as esbuild from 'esbuild';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SETTINGS = {
  'workbench.startupEditor': 'none',
  'telemetry.telemetryLevel': 'off',
  'update.mode': 'none',
  'extensions.autoUpdate': false,
  'extensions.autoCheckUpdates': false,
  'files.hotExit': 'off',
  'chat.disableAIFeatures': true,
};

/** `entryPoints` are relative to the extension's folder. */
export const buildScripts = (entryPoints: Record<string, string>, outdir: string) =>
  esbuild.build({
    absWorkingDir: ROOT,
    entryPoints,
    outdir,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['vscode', 'mocha'],
    sourcemap: 'inline',
    logLevel: 'warning',
  });

export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

export interface Launch {
  version: string;
  /** The bundled script. It must export `run`. */
  script: string;
  env?: Record<string, string>;
  /** The extension's folder, if not this one. May be a `vscode-remote:` address. */
  extension?: string;
  /** A folder of other extensions to load. Without it, only this one runs. */
  extensionsDir?: string;
  settings?: Record<string, unknown>;
  /** More arguments for VS Code. */
  args?: string[];
  /** For Chromium's debugger. */
  port?: number;
}

/** Rejects if the script fails. */
export async function launch(options: Launch): Promise<void> {
  // Deleted afterwards. The name is short because macOS limits the length of socket paths.
  const profile = mkdtempSync(join(tmpdir(), 'dvt-'));
  const port = options.port ?? (await freePort());
  try {
    mkdirSync(join(profile, 'u/User'), { recursive: true });
    writeFileSync(join(profile, 'u/User/settings.json'), JSON.stringify({ ...SETTINGS, ...options.settings }));
    await runTests({
      version: options.version,
      cachePath: join(ROOT, 'node_modules/.cache/vscode-test'),
      extensionDevelopmentPath: options.extension ?? ROOT,
      extensionTestsPath: options.script,
      extensionTestsEnv: { DOT_TEST_DEBUG_PORT: String(port), DOT_TEST_FILES: profile, ...options.env },
      launchArgs: [
        `--user-data-dir=${join(profile, 'u')}`,
        ...(options.extensionsDir
          ? [`--extensions-dir=${options.extensionsDir}`]
          : [`--extensions-dir=${join(profile, 'e')}`, '--disable-extensions']),
        `--remote-debugging-port=${port}`,
        // Otherwise a covered window stops drawing, and the explorer never finishes.
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        // CI has no GPU. Chromium's software WebGL needs this flag there.
        ...(process.platform === 'linux' ? ['--enable-unsafe-swiftshader'] : []),
        ...(options.args ?? []),
      ],
    });
  } finally {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
