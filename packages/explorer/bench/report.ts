import type { RealGraph } from '../test/helpers/graphs.ts';

export interface Run {
  /** From choosing the file to the first frame that shows the graph. */
  firstViewMs: number;
  fps: number;
  /** Mean of the slowest 1% of frames. */
  slowestMs: number;
  /** Peak for all of Chrome. */
  memoryMB: number;
  /** 1-minute system load when the run started. */
  load: number;
}
export type Best = Run;

/** From docs/dot-explorer/design.md. A 60 Hz display never averages quite 60, so 59.5 counts. */
export const TARGETS: Record<RealGraph, { firstViewMs: number; fps: number }> = {
  '4elt': { firstViewMs: 2_000, fps: 59.5 },
  world: { firstViewMs: 8_000, fps: 30 },
};
const MAX_WORSE = 0.2;

/** `times` are requestAnimationFrame timestamps in milliseconds. */
export function frameStats(times: readonly number[]): Pick<Run, 'fps' | 'slowestMs'> {
  const durations = times.slice(1).map((time, i) => time - times[i]!).sort((a, b) => b - a);
  const slowest = durations.slice(0, Math.max(1, Math.floor(durations.length / 100)));
  return {
    fps: durations.length / ((times.at(-1)! - times[0]!) / 1000),
    slowestMs: slowest.reduce((sum, ms) => sum + ms, 0) / slowest.length,
  };
}

export function bestOf(runs: readonly Run[]): Best {
  const all = (key: keyof Run) => runs.map((run) => run[key]);
  return {
    firstViewMs: Math.min(...all('firstViewMs')),
    fps: Math.max(...all('fps')),
    slowestMs: Math.min(...all('slowestMs')),
    memoryMB: Math.max(...all('memoryMB')),
    load: Math.max(...all('load')),
  };
}

function missedTargets(graph: RealGraph, { firstViewMs, fps }: Best): string[] {
  const target = TARGETS[graph];
  const missed: string[] = [];
  if (firstViewMs > target.firstViewMs) {
    missed.push(`first view ${(firstViewMs / 1000).toFixed(2)} s misses the target of ${target.firstViewMs / 1000} s`);
  }
  if (fps < target.fps) missed.push(`${fps.toFixed(1)} fps misses the target of ${target.fps}`);
  return missed;
}

function regressions(now: Best, last: Best): string[] {
  const worse: [string, number][] = [
    ['first view', now.firstViewMs / last.firstViewMs - 1],
    ['average fps', 1 - now.fps / last.fps],
    ['slowest 1% of frames', now.slowestMs / last.slowestMs - 1],
    ['peak memory', now.memoryMB / last.memoryMB - 1],
  ];
  return worse
    .filter(([, share]) => share > MAX_WORSE)
    .map(([name, share]) => `${name} is ${Math.round(share * 100)}% worse than the last recorded result`);
}

/** One message per missed target or large step back. Empty if all is well. */
export function findProblems(graph: RealGraph, now: Best, last: Best | undefined): string[] {
  return [...missedTargets(graph, now), ...(last ? regressions(now, last) : [])].map((text) => `${graph}: ${text}`);
}

export const TABLE_HEAD = [
  '| Graph | First view (ms) | Average fps | Slowest 1% of frames (ms) | Peak memory (MB) | Highest load |',
  '|---|---:|---:|---:|---:|---:|',
].join('\n');

export function formatRow(graph: RealGraph, { firstViewMs, fps, slowestMs, memoryMB, load }: Best): string {
  const cells = [firstViewMs.toFixed(0), fps.toFixed(1), slowestMs.toFixed(1), memoryMB.toFixed(0), load.toFixed(2)];
  return `| ${graph} | ${cells.join(' | ')} |`;
}

/** The first row for this graph, because the newest results come first. */
export function lastRecorded(markdown: string, graph: RealGraph): Best | undefined {
  const row = markdown.split('\n').find((line) => line.startsWith(`| ${graph} |`));
  if (!row) return undefined;
  const [firstViewMs, fps, slowestMs, memoryMB, load] = row.split('|').slice(2, -1).map(Number);
  return { firstViewMs: firstViewMs!, fps: fps!, slowestMs: slowestMs!, memoryMB: memoryMB!, load: load! };
}

/** Searching and selecting. `fps` and `slowestMs` are for the usual path with every node highlighted. */
export interface Interaction extends Pick<Run, 'fps' | 'slowestMs'> {
  searchMs: number;
  pickMs: number;
}

/** From docs/dot-explorer/roadmap.md, for both graphs. */
export const MAX_ANSWER_MS = 100;

export function bestInteraction(all: readonly Interaction[]): Interaction {
  const values = (key: keyof Interaction) => all.map((each) => each[key]);
  return {
    searchMs: Math.min(...values('searchMs')),
    pickMs: Math.min(...values('pickMs')),
    fps: Math.max(...values('fps')),
    slowestMs: Math.min(...values('slowestMs')),
  };
}

export function findInteractionProblems(graph: RealGraph, { searchMs, pickMs, fps }: Interaction): string[] {
  const slow = Object.entries({ search: searchMs, click: pickMs })
    .filter(([, ms]) => ms > MAX_ANSWER_MS)
    .map(([name, ms]) => `${graph}: a ${name} took ${ms.toFixed(0)} ms, over the target of ${MAX_ANSWER_MS} ms`);
  const target = TARGETS[graph].fps;
  if (fps >= target) return slow;
  return [...slow, `${graph}: ${fps.toFixed(1)} fps with every node highlighted misses the target of ${target}`];
}

export const INTERACTION_HEAD = [
  '| Graph | Slowest search (ms) | Slowest click (ms) | Average fps, all highlighted | Slowest 1% of frames (ms) |',
  '|---|---:|---:|---:|---:|',
].join('\n');

export const formatInteraction = (graph: RealGraph, { searchMs, pickMs, fps, slowestMs }: Interaction): string =>
  `| ${graph} | ${[searchMs.toFixed(0), pickMs.toFixed(0), fps.toFixed(1), slowestMs.toFixed(1)].join(' | ')} |`;
