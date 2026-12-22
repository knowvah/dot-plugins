// Measures the viewer on the real graphs. See "Measuring speed" in the README.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { parseArgs } from 'node:util';
import { buildScript } from '../test-page/build-page.mjs';
import { GRAPHS_DIR_VARIABLE, REAL_GRAPHS, type RealGraph, realGraphPath } from '../test/helpers/graphs.ts';
import { waitForLowLoad } from './load.ts';
import { measure, type Measured } from './measure.ts';
import {
  bestInteraction, bestOf, findInteractionProblems, findProblems, formatInteraction, formatRow, INTERACTION_HEAD,
  lastRecorded, TABLE_HEAD,
} from './report.ts';

const { values: options } = parseArgs({
  options: {
    /** Wait up to 30 minutes for a quiet machine. */
    wait: { type: 'boolean', default: false },
    /** One run each at any load, saved nowhere. Shows that the benchmark works, not how fast the viewer is. */
    trial: { type: 'boolean', default: false },
  },
});

/** Runs per graph. */
const RUNS = options.trial ? 1 : 5;
const PATIENCE_MS = 30 * 60_000;
const RESULTS = new URL('results/m2.md', import.meta.url);
const NEWEST = '<!-- newest first -->\n';

function graphFile(graph: RealGraph): string {
  const path = realGraphPath(graph);
  if (!path) throw new Error(`Set ${GRAPHS_DIR_VARIABLE} to the folder that holds 4elt.gv and world.gv`);
  if (!existsSync(path)) throw new Error(`${graph}.gv is not in the folder that ${GRAPHS_DIR_VARIABLE} names`);
  return path;
}

/** Reads package.json from the folder pnpm links, because packages need not export it. */
function versionOf(name: string): string {
  const manifest = new URL(`../node_modules/${name}/package.json`, import.meta.url);
  return (JSON.parse(readFileSync(manifest, 'utf8')) as { version: string }).version;
}

async function measureGraph(script: string, graph: RealGraph, file: string): Promise<Measured[]> {
  const measured: Measured[] = [];
  for (let i = 0; i < RUNS; i++) {
    // Only the first run may be refused. Later ones wait for the load that the benchmark itself made.
    const patience = options.wait || i > 0 ? PATIENCE_MS : 0;
    const load = options.trial ? loadavg()[0]! : await waitForLowLoad(patience);
    measured.push(await measure({ script, graph, file, load }));
    console.log(formatRow(graph, measured.at(-1)!.run));
    console.log(formatInteraction(graph, measured.at(-1)!.interaction));
  }
  return measured;
}

function describeSetup({ display, chrome }: Measured): string {
  const { hz, pixelRatio, size } = display;
  const packages = ['@deck.gl/core', '@knowvah/dot-engine'].map((name) => `${name} ${versionOf(name)}`);
  return `${cpus()[0]!.model}, Chrome ${chrome}, ${packages.join(', ')}. ` +
    `Drawing area ${size} at ${pixelRatio}x on a ${hz} Hz display. Best of ${RUNS}.`;
}

async function main(): Promise<void> {
  const files = REAL_GRAPHS.map(({ name }) => ({ name, file: graphFile(name) }));
  const script = await buildScript();
  const recorded = readFileSync(RESULTS, 'utf8');
  console.log(TABLE_HEAD);
  const rows: string[] = [];
  const interactionRows: string[] = [];
  const problems: string[] = [];
  let setup = '';
  for (const { name, file } of files) {
    const measured = await measureGraph(script, name, file);
    const best = bestOf(measured.map(({ run }) => run));
    rows.push(formatRow(name, best));
    problems.push(...findProblems(name, best, lastRecorded(recorded, name)));
    const interaction = bestInteraction(measured.map((each) => each.interaction));
    interactionRows.push(formatInteraction(name, interaction));
    problems.push(...findInteractionProblems(name, interaction));
    setup = describeSetup(measured[0]!);
  }
  const date = new Date().toISOString().slice(0, 10);
  const entry = `## ${date}\n\n${setup}\n\n${TABLE_HEAD}\n${rows.join('\n')}\n\n${INTERACTION_HEAD}\n${interactionRows.join('\n')}\n`;
  console.log(`\n${entry}`);
  if (options.trial) return console.log('This was a trial, so nothing was judged or saved.');
  if (problems.length > 0) throw new Error(`Not saved:\n${problems.join('\n')}`);
  writeFileSync(RESULTS, recorded.replace(NEWEST, `${NEWEST}\n${entry}`));
  console.log('Every target was met. Saved to bench/results/m2.md');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
