// SPDX-License-Identifier: MIT
// Measures the explorer on the real graphs in VS Code. See "Measuring speed" in the README.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { waitForLowLoad } from '../../explorer/bench/load.ts';
import {
  bestInteraction, bestOf, findInteractionProblems, findProblems, formatInteraction, formatRow, INTERACTION_HEAD,
  lastRecorded, type Run, TABLE_HEAD,
} from '../../explorer/bench/report.ts';
import { GRAPHS_DIR_VARIABLE, REAL_GRAPHS, type RealGraph, realGraphPath } from '../../explorer/test/helpers/graphs.ts';
import { buildScripts, launch, ROOT } from '../test/vscode/launch.mts';
import type { Job, Outcome } from './protocol.ts';

const { values: options } = parseArgs({
  options: {
    /** Wait up to 30 minutes for a quiet machine. */
    wait: { type: 'boolean', default: false },
    /** One run each at any load, saved nowhere. Shows that the benchmark works, not how fast the explorer is. */
    trial: { type: 'boolean', default: false },
  },
});

const RUNS = options.trial ? 1 : 5;
const PATIENCE_MS = 30 * 60_000;
const OUTPUT = join(ROOT, 'bench/dist');
const RESULTS = new URL('results/m3.md', import.meta.url);
const NEWEST = '<!-- newest first -->\n';
const COST_HEAD = [
  '| Graph | File sent (MB) | Sending (ms) | Memory kept by a hidden explorer (MB) |',
  '|---|---:|---:|---:|',
].join('\n');

type Measured = Outcome & { run: Run };

async function measureOnce(graph: Omit<Job, 'outFile' | 'measureHidden'>, isFirst: boolean): Promise<Measured> {
  // Only the first run may be refused. Later ones wait for the load that the benchmark itself made.
  const load = options.trial ? loadavg()[0]! : await waitForLowLoad(options.wait || !isFirst ? PATIENCE_MS : 0);
  const outFile = join(OUTPUT, 'outcome.json');
  rmSync(outFile, { force: true });
  const job: Job = { ...graph, outFile, measureHidden: isFirst };
  await launch({ version: 'stable', script: join(OUTPUT, 'measure.js'), env: { DOT_BENCH_JOB: JSON.stringify(job) } });
  const outcome = JSON.parse(readFileSync(outFile, 'utf8')) as Outcome;
  return { ...outcome, run: { ...outcome.run, load } };
}

function costRow(name: RealGraph, measured: Measured[]): string {
  const sendMs = Math.min(...measured.map((each) => each.sendMs));
  return `| ${name} | ${(measured[0]!.sentBytes / 1e6).toFixed(1)} | ${sendMs.toFixed(0)} | ${measured[0]!.keptMB!.toFixed(0)} |`;
}

function describeSetup({ display, vscode }: Measured): string {
  return `${cpus()[0]!.model}, VS Code ${vscode}. ` +
    `Drawing area ${display.size} at ${display.pixelRatio}x on a ${display.hz} Hz display. Best of ${RUNS}.`;
}

async function main(): Promise<void> {
  if (!process.env[GRAPHS_DIR_VARIABLE]) throw new Error(`Set ${GRAPHS_DIR_VARIABLE} to the folder that holds 4elt.gv and world.gv`);
  await buildScripts({ measure: 'bench/measure.ts' }, OUTPUT);
  const recorded = readFileSync(RESULTS, 'utf8');
  const [rows, interactions, costs, problems]: string[][] = [[], [], [], []];
  let setup = '';
  for (const { name, nodes, edges } of REAL_GRAPHS) {
    const measured: Measured[] = [];
    while (measured.length < RUNS) {
      measured.push(await measureOnce({ file: realGraphPath(name)!, nodes, edges }, measured.length === 0));
      console.log(formatRow(name, measured.at(-1)!.run));
      console.log(formatInteraction(name, measured.at(-1)!.interaction));
    }
    const best = bestOf(measured.map(({ run }) => run));
    rows!.push(formatRow(name, best));
    const interaction = bestInteraction(measured.map((each) => each.interaction));
    interactions!.push(formatInteraction(name, interaction));
    problems!.push(...findInteractionProblems(name, interaction));
    costs!.push(costRow(name, measured));
    problems!.push(...findProblems(name, best, lastRecorded(recorded, name)));
    setup = describeSetup(measured[0]!);
  }
  const date = new Date().toISOString().slice(0, 10);
  const entry = `## ${date}\n\n${setup}\n\n${TABLE_HEAD}\n${rows!.join('\n')}\n\n${INTERACTION_HEAD}\n${interactions!.join('\n')}\n\n${COST_HEAD}\n${costs!.join('\n')}\n`;
  console.log(`\n${entry}`);
  if (options.trial) return console.log('This was a trial, so nothing was judged or saved.');
  if (problems!.length > 0) throw new Error(`Not saved:\n${problems!.join('\n')}`);
  writeFileSync(RESULTS, recorded.replace(NEWEST, `${NEWEST}\n${entry}`));
  console.log('Every target was met. Saved to bench/results/m3.md');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
