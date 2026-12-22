// SPDX-License-Identifier: MIT
// Opens the real graphs from a local Dev Container. See "Measuring speed" in the README.
// This shows that remote sessions work and how much is sent, NOT the speed of a real network.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, loadavg, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { GRAPHS_DIR_VARIABLE, REAL_GRAPHS } from '../../explorer/test/helpers/graphs.ts';
import { buildScripts, freePort, launch, ROOT } from '../test/vscode/launch.mts';
import type { RemoteJob, RemoteOutcome } from './protocol.ts';

const OUTPUT = join(ROOT, 'bench/dist');
const IMAGE = 'node:22';
const INSTALLED = join(homedir(), '.vscode/extensions');
const REMOTE_EXTENSION = 'ms-vscode-remote.remote-containers-';
/** Settings for the throwaway profile: leave no volumes behind, and copy nothing personal into the container. */
const SETTINGS = {
  'dev.containers.cacheVolume': false,
  'dev.containers.stateVolume.enabled': false,
  'dev.containers.copyGitConfig': false,
  'dev.containers.dockerCredentialHelper': false,
};

const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim();

function findRemoteExtension(): string {
  const names = existsSync(INSTALLED) ? readdirSync(INSTALLED).filter((name) => name.startsWith(REMOTE_EXTENSION)) : [];
  const newest = names.sort().at(-1);
  if (!newest) throw new Error('Install the Dev Containers extension in VS Code first');
  return newest;
}

function writeContainerConfig(folder: string, graphs: string, port: number): void {
  const job: RemoteJob = {
    graphs: REAL_GRAPHS.map(({ name, nodes, edges }) => ({ file: `/graphs/${name}.gv`, nodes, edges })),
    outFile: `/workspaces/${basename(folder)}/outcome.json`,
  };
  const config = {
    image: IMAGE,
    mounts: [
      `source=${ROOT},target=/extension,type=bind,readonly`,
      `source=${graphs},target=/graphs,type=bind,readonly`,
    ],
    remoteEnv: {
      DOT_BENCH_JOB: JSON.stringify(job),
      DOT_TEST_DEBUG_HOST: 'host.docker.internal',
      DOT_TEST_DEBUG_PORT: String(port),
    },
  };
  mkdirSync(join(folder, '.devcontainer'));
  writeFileSync(join(folder, '.devcontainer/devcontainer.json'), JSON.stringify(config));
}

/** Removes only the container VS Code made for this folder. */
function removeContainer(folder: string): void {
  const ids = docker('ps', '-aq', '--filter', `label=devcontainer.local_folder=${folder}`).split('\n').filter(Boolean);
  if (ids.length > 0) docker('rm', '-f', ...ids);
}

function report({ opened, vscode, extensionOn }: RemoteOutcome): string {
  const rows = opened.map(({ sentBytes, sendMs, firstViewMs, fps }, i) =>
    `| ${REAL_GRAPHS[i]!.name} | ${(sentBytes / 1e6).toFixed(1)} | ${sendMs.toFixed(0)} | ${firstViewMs.toFixed(0)} | ${fps.toFixed(1)} |`);
  return [
    `VS Code ${vscode}, extension on ${extensionOn} (\`${IMAGE}\`), load ${loadavg()[0]!.toFixed(2)}. One run each.`,
    '',
    '| Graph | File sent (MB) | Sending (ms) | First view (ms) | Average fps |',
    '|---|---:|---:|---:|---:|',
    ...rows,
  ].join('\n');
}

const graphs = process.env[GRAPHS_DIR_VARIABLE];
if (!graphs) throw new Error(`Set ${GRAPHS_DIR_VARIABLE} to the folder that holds 4elt.gv and world.gv`);
const remoteExtension = findRemoteExtension();
await buildScripts({ 'measure-remote': 'bench/measure-remote.ts' }, OUTPUT);
// The real path, because the container is labelled with it.
const folder = realpathSync(mkdtempSync(join(tmpdir(), 'dot-remote-')));
const extensionsDir = realpathSync(mkdtempSync(join(tmpdir(), 'dve-')));
try {
  cpSync(join(INSTALLED, remoteExtension), join(extensionsDir, remoteExtension), { recursive: true });
  const port = await freePort();
  writeContainerConfig(folder, realpathSync(graphs), port);
  const authority = `vscode-remote://dev-container+${Buffer.from(folder).toString('hex')}`;
  await launch({
    version: 'stable',
    port,
    extension: `${authority}/extension`,
    script: `${authority}/extension/bench/dist/measure-remote.js`,
    extensionsDir,
    settings: SETTINGS,
    args: ['--folder-uri', `${authority}/workspaces/${basename(folder)}`],
  });
  console.log(`\n${report(JSON.parse(readFileSync(join(folder, 'outcome.json'), 'utf8')) as RemoteOutcome)}`);
  console.log('\nNothing left this machine, so this is not the speed of a real network.');
} finally {
  removeContainer(folder);
  for (const path of [folder, extensionsDir]) rmSync(path, { recursive: true, force: true });
}
